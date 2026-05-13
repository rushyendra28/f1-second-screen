"""
Deterministic F1 race simulator for the demo.
Pre-scripts key beats so demos always play the same way.

Scenario: Monaco GP, starts at lap 35.
- Lap 38: Verstappen pit window opens (engineer agent triggers)
- Lap 40: Strategist decision window for Norris (user makes call)
- Lap 41: Safety car deployed (commentary trigger, reactions spike)
- Lap 43: Leclerc overtakes Russell at hairpin (reactions trigger)
- Lap 50: Prediction window resolves
"""
import asyncio
import time
from dataclasses import dataclass, field, asdict
from typing import Callable

TYRE_DEG = {"S": 0.12, "M": 0.08, "H": 0.05}  # sec/lap of degradation
TEAM_COLORS = {
    "MCL": "#FF8000", "RBR": "#1E3A8A", "FER": "#DC2626",
    "MER": "#06B6D4", "AST": "#065F46", "ALP": "#0EA5E9",
}

@dataclass
class Driver:
    code: str
    name: str
    team: str
    position: int
    gap_to_leader: float  # seconds
    tyre: str  # S / M / H
    tyre_age: int  # laps on current set
    last_lap_time: float  # seconds
    pitted_this_window: bool = False

@dataclass
class RaceState:
    track: str = "Monaco"
    lap: int = 35
    total_laps: int = 78
    drivers: list = field(default_factory=list)
    safety_car: bool = False
    flag: str = "green"
    last_event: str = ""
    circuit_layout: list = field(default_factory=list)

    def to_dict(self):
        return {
            "track": self.track,
            "lap": self.lap,
            "total_laps": self.total_laps,
            "drivers": [asdict(d) for d in self.drivers],
            "safety_car": self.safety_car,
            "flag": self.flag,
            "last_event": self.last_event,
            "circuit_layout": self.circuit_layout,
        }

    def driver(self, code: str) -> Driver:
        for d in self.drivers:
            if d.code == code:
                return d
        raise KeyError(code)


def initial_state() -> RaceState:
    drivers = [
        Driver("NOR", "Norris", "MCL", 1, 0.0, "M", 18, 78.4),
        Driver("VER", "Verstappen", "RBR", 2, 4.2, "H", 22, 78.6),
        Driver("LEC", "Leclerc", "FER", 3, 7.8, "M", 16, 78.5),
        Driver("RUS", "Russell", "MER", 4, 12.1, "M", 17, 78.7),
        Driver("SAI", "Sainz", "FER", 5, 18.4, "H", 24, 79.1),
        Driver("HAM", "Hamilton", "MER", 6, 22.7, "M", 19, 79.0),
        Driver("PIA", "Piastri", "MCL", 7, 26.3, "H", 22, 79.2),
        Driver("ALO", "Alonso", "AST", 8, 31.5, "M", 18, 79.3),
    ]
    return RaceState(drivers=drivers)


class RaceSimulator:
    """Owns the race state and ticks it forward. Emits events on key beats."""

    def __init__(self):
        self.state = initial_state()
        self.lap_history: dict[str, list[float]] = {d.code: [] for d in self.state.drivers}
        self.listeners: list[Callable] = []
        self.running = False
        self._tick_seconds = 2.0  # 1 lap every 2 real seconds for demo

    def on_event(self, fn: Callable):
        self.listeners.append(fn)

    async def emit(self, event_type: str, payload: dict):
        for fn in self.listeners:
            try:
                result = fn(event_type, payload)
                if asyncio.iscoroutine(result):
                    await result
            except Exception as e:
                print(f"listener error: {e}")

    async def run(self):
        self.running = True
        while self.running and self.state.lap < self.state.total_laps:
            await asyncio.sleep(self._tick_seconds)
            await self.advance_one_lap()

    async def advance_one_lap(self):
        s = self.state
        s.lap += 1

        # tyre degradation widens lap times
        for d in s.drivers:
            d.tyre_age += 1
            deg = TYRE_DEG[d.tyre] * (d.tyre_age - 10) if d.tyre_age > 10 else 0
            d.last_lap_time = round(78.3 + deg + (d.position - 1) * 0.05, 3)
            self.lap_history[d.code].append(d.last_lap_time)

        # update gaps based on lap time deltas vs leader
        leader = s.drivers[0]
        for d in s.drivers[1:]:
            d.gap_to_leader = round(d.gap_to_leader + (d.last_lap_time - leader.last_lap_time), 2)
        leader.gap_to_leader = 0.0

        # Scripted beats
        if s.lap == 38:
            s.last_event = "Verstappen pit window opens"
            await self.emit("pit_window_open", {"driver": "VER", "lap": s.lap})

        if s.lap == 40:
            s.last_event = "Norris strategy decision window"
            await self.emit("strategy_decision", {"driver": "NOR", "lap": s.lap})

        if s.lap == 41 and not s.safety_car:
            s.safety_car = True
            s.flag = "yellow"
            s.last_event = "Safety car deployed — debris at turn 6"
            await self.emit("safety_car", {"lap": s.lap})

        if s.lap == 43 and s.safety_car:
            s.safety_car = False
            s.flag = "green"
            # swap Leclerc and Russell positions
            lec = s.driver("LEC")
            rus = s.driver("RUS")
            lec.position, rus.position = rus.position, lec.position
            lec.gap_to_leader, rus.gap_to_leader = rus.gap_to_leader, lec.gap_to_leader
            s.drivers.sort(key=lambda d: d.position)
            s.last_event = "Leclerc overtakes Russell at hairpin"
            await self.emit("overtake", {"attacker": "LEC", "defender": "RUS", "lap": s.lap})

        if s.lap == 50:
            await self.emit("prediction_resolve", {"lap": s.lap})

        await self.emit("tick", {"lap": s.lap})

    def apply_pit_stop(self, driver_code: str, new_tyre: str):
        d = self.state.driver(driver_code)
        d.tyre = new_tyre
        d.tyre_age = 0
        d.gap_to_leader += 22.0  # pit loss
        d.pitted_this_window = True
        # resort positions
        self.state.drivers.sort(key=lambda d: d.gap_to_leader)
        for i, dr in enumerate(self.state.drivers):
            dr.position = i + 1

    def simulate_counterfactual(self, driver_code: str, action: str, laps_ahead: int = 15) -> dict:
        """Used by Strategist agent as a tool. Returns finish position estimate."""
        import copy
        sim_state = copy.deepcopy(self.state)
        sim_history = {c: list(h) for c, h in self.lap_history.items()}

        if action == "box":
            d = next(x for x in sim_state.drivers if x.code == driver_code)
            d.tyre = "H"
            d.tyre_age = 0
            d.gap_to_leader += 22.0
            sim_state.drivers.sort(key=lambda x: x.gap_to_leader)

        target = next(x for x in sim_state.drivers if x.code == driver_code)
        # advance laps_ahead, applying degradation
        cumulative_time = {d.code: 0.0 for d in sim_state.drivers}
        for _ in range(laps_ahead):
            for d in sim_state.drivers:
                d.tyre_age += 1
                deg = TYRE_DEG[d.tyre] * (d.tyre_age - 10) if d.tyre_age > 10 else 0
                cumulative_time[d.code] += 78.3 + deg

        leader_code = min(cumulative_time, key=cumulative_time.get)
        leader_time = cumulative_time[leader_code]
        final = sorted(cumulative_time.items(), key=lambda x: x[1])
        position = [i for i, (c, _) in enumerate(final, 1) if c == driver_code][0]
        gap = round(cumulative_time[driver_code] - leader_time, 2)

        return {
            "driver": driver_code,
            "action": action,
            "predicted_position": position,
            "predicted_gap_to_leader": gap,
            "laps_simulated": laps_ahead,
        }
