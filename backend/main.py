"""
FastAPI backend wiring agents to the React frontend.
Single SSE stream pushes everything; POST endpoints handle user actions.
"""
import asyncio
import json
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from race_sim import RaceSimulator
from agents import engineer_callout, commentary_answer, strategist_score, oracle_generate
import fastf1
import os
import traceback

# Configure FastF1 cache to use /tmp for Cloud Run compatibility
CACHE_DIR = "/tmp/fastf1_cache"
if not os.path.exists(CACHE_DIR):
    os.makedirs(CACHE_DIR)
fastf1.Cache.enable_cache(CACHE_DIR)

from fastapi.staticfiles import StaticFiles

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Production: Serve static files from the built frontend
# In Docker, we will place the build in /app/frontend/dist
frontend_path = os.path.join(os.path.dirname(__file__), "../frontend/dist")
if os.path.exists(frontend_path):
    app.mount("/", StaticFiles(directory=frontend_path, html=True), name="static")

sim = RaceSimulator()
event_queue: asyncio.Queue = asyncio.Queue()
predictions: list = []
user_predictions: dict = {}  # prediction_id -> True if locked
reaction_counts: dict = {"fire": 0, "shock": 0, "clap": 0, "boo": 0, "goat": 0}
user_score: int = 0


async def broadcast(event_type: str, payload: dict):
    await event_queue.put({"type": event_type, "data": payload})


async def on_sim_event(event_type: str, payload: dict):
    """Bridge: simulator events -> SSE + agent triggers."""
    await broadcast("race", {"event": event_type, **payload, "state": sim.state.to_dict()})

    if event_type in ("pit_window_open", "safety_car", "overtake"):
        callout = await engineer_callout(sim, f"{event_type}: {payload}")
        await broadcast("radio", {"text": callout, "lap": sim.state.lap})

    if event_type == "strategy_decision":
        await broadcast("strategy_prompt", {"driver": payload["driver"], "lap": payload["lap"]})

    if event_type == "prediction_resolve":
        await resolve_predictions()


async def resolve_predictions():
    """Settles locked predictions by checking actual race outcomes."""
    global user_score
    results = []
    for p in predictions:
        if p["id"] not in user_predictions:
            continue
        check = p["check"]
        won = False
        if check["type"] == "position":
            d = sim.state.driver(check["driver"])
            won = d.position <= check.get("max_position", 1)
        elif check["type"] == "safety_car":
            won = sim.state.safety_car or sim.state.lap >= check.get("by_lap", 50)
        if won:
            user_score += p["points"]
        results.append({"id": p["id"], "won": won, "points": p["points"] if won else 0})
    await broadcast("predictions_settled", {"results": results, "total_score": user_score})


sim.on_event(on_sim_event)


@app.on_event("startup")
async def startup():
    # Load Monaco track layout for the live simulator in the background
    # to prevent blocking the startup health check in Cloud Run
    async def init_simulator():
        def load_monaco():
            try:
                session = fastf1.get_session(2023, 'Monaco', 'Race')
                session.load(telemetry=True, weather=False, messages=False)
                fastest = session.laps.pick_fastest()
                tel = fastest.get_telemetry()
                x_vals = tel['X'].tolist()[::3]
                y_vals = tel['Y'].tolist()[::3]
                return [{"x": x, "y": y} for x, y in zip(x_vals, y_vals)]
            except Exception as e:
                print(f"Startup: Failed to load Monaco layout: {e}")
                return []
                
        layout = await asyncio.to_thread(load_monaco)
        sim.state.circuit_layout = layout
        asyncio.create_task(sim.run())
        
        # generate initial predictions after a brief delay so state is ready
        async def gen():
            await asyncio.sleep(5)
            predictions.extend(json.loads(await oracle_generate(sim)))
            await broadcast("predictions", {"items": predictions})
            
        asyncio.create_task(gen())

    asyncio.create_task(init_simulator())


@app.get("/stream")
async def stream():
    async def event_gen():
        # send initial state
        yield f"data: {json.dumps({'type': 'race', 'data': {'event': 'init', 'state': sim.state.to_dict()}})}\n\n"
        while True:
            evt = await event_queue.get()
            yield f"data: {json.dumps(evt)}\n\n"
    return StreamingResponse(event_gen(), media_type="text/event-stream")


class AskRequest(BaseModel):
    question: str

@app.post("/ask")
async def ask(req: AskRequest):
    answer = await commentary_answer(sim, req.question)
    return {"answer": answer}


class ExplainRequest(BaseModel):
    driver_code: str

@app.post("/explain-driver")
async def explain_driver(req: ExplainRequest):
    q = f"What is {req.driver_code}'s situation right now? Pace, tyres, position, what to watch."
    answer = await commentary_answer(sim, q)
    return {"answer": answer}


class StrategyRequest(BaseModel):
    driver: str
    action: str  # "box" or "stay_out"

@app.post("/strategy")
async def strategy(req: StrategyRequest):
    global user_score
    verdict = await strategist_score(sim, req.driver, req.action)
    user_score += verdict.get("points", 0)
    if req.action == "box":
        sim.apply_pit_stop(req.driver, "H")
    await broadcast("strategy_verdict", {**verdict, "total_score": user_score})
    return verdict


class PredictionRequest(BaseModel):
    prediction_id: str

@app.post("/predict")
async def predict(req: PredictionRequest):
    user_predictions[req.prediction_id] = True
    return {"locked": True}


class ReactRequest(BaseModel):
    reaction: str

@app.post("/react")
async def react(req: ReactRequest):
    if req.reaction in reaction_counts:
        reaction_counts[req.reaction] += 1
    await broadcast("reactions", {"counts": dict(reaction_counts)})

    # Spike detection: if a single reaction crosses a threshold, wake commentary
    total = sum(reaction_counts.values())
    if total > 0 and total % 10 == 0:  # demo: every 10 reactions triggers explanation
        explanation = await commentary_answer(sim, "What just happened that fans are reacting to?")
        await broadcast("moment_explained", {"text": explanation})

    return {"counts": dict(reaction_counts)}


@app.get("/state")
async def get_state():
    import datetime
    now = datetime.datetime.now()
    
    # Check if a race is happening today in real life
    try:
        schedule = fastf1.get_event_schedule(now.year)
        today_str = str(now.date())
        # We consider it "live" if any session date matches today
        is_live_real_life = any(str(row['EventDate'].date() if hasattr(row['EventDate'], 'date') else row['EventDate']).startswith(today_str) for _, row in schedule.iterrows() if row['EventFormat'] != 'testing')
    except Exception:
        is_live_real_life = False

    return {
        "race": sim.state.to_dict(),
        "predictions": predictions,
        "user_predictions": list(user_predictions.keys()),
        "reactions": reaction_counts,
        "score": user_score,
        "is_live_real_life": is_live_real_life
    }


# --- HISTORICAL F1 DATA via FastF1 ---

import os
import fastf1
import traceback
os.makedirs('/tmp/fastf1_cache', exist_ok=True)
fastf1.Cache.enable_cache('/tmp/fastf1_cache')

class HistoricalRequest(BaseModel):
    year: int
    location: str
    session_type: str = "Race"

@app.post("/historical/session")
async def get_historical_session(req: HistoricalRequest):
    def fetch_session():
        session = fastf1.get_session(req.year, req.location, req.session_type)
        session.load(telemetry=False, weather=False, messages=False)
        
        drivers_data = []
        for drv in session.drivers:
            d_info = session.get_driver(drv)
            drivers_data.append({
                "code": d_info.get('Abbreviation', str(drv)),
                "name": d_info.get('BroadcastName', d_info.get('LastName', '')),
                "team": d_info.get('TeamName', ''),
                "position": d_info.get('Position', 0),
                "grid": d_info.get('GridPosition', 0),
                "points": d_info.get('Points', 0)
            })
        
        drivers_data = sorted([d for d in drivers_data if str(d['position']).isdigit() or isinstance(d['position'], float)], key=lambda x: float(x['position']))
        
        # Get youtube highlights video id
        import urllib.request
        import urllib.parse
        import re
        import ssl
        video_id = None
        try:
            query = urllib.parse.quote(f"F1 {req.year} {req.location} Race Highlights Formula 1")
            url = f"https://www.youtube.com/results?search_query={query}"
            ctx = ssl.create_default_context()
            ctx.check_hostname = False
            ctx.verify_mode = ssl.CERT_NONE
            req_yt = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
            html = urllib.request.urlopen(req_yt, context=ctx).read().decode('utf-8')
            video_ids = re.findall(r"watch\?v=([a-zA-Z0-9_-]{11})", html)
            if video_ids:
                video_id = video_ids[0]
        except:
            pass
            
        # Get circuit layout (fastest lap X, Y coordinates)
        circuit_layout = []
        try:
            fastest_lap = session.laps.pick_fastest()
            tel = fastest_lap.get_telemetry()
            # Downsample slightly to reduce payload size, e.g. every 3rd point
            x_vals = tel['X'].tolist()[::3]
            y_vals = tel['Y'].tolist()[::3]
            circuit_layout = [{"x": x, "y": y} for x, y in zip(x_vals, y_vals)]
        except Exception as e:
            print("Failed to load circuit layout:", e)

        return {
            "event": session.event['EventName'],
            "date": str(session.event['EventDate']),
            "drivers": drivers_data,
            "video_id": video_id,
            "circuit_layout": circuit_layout
        }
    
    try:
        data = await asyncio.to_thread(fetch_session)
        return data
    except Exception as e:
        traceback.print_exc()
        return {"error": str(e)}

class TelemetryRequest(BaseModel):
    year: int
    location: str
    session_type: str = "Race"
    driver_code: str

@app.post("/historical/telemetry")
async def get_historical_telemetry(req: TelemetryRequest):
    def fetch_telemetry():
        session = fastf1.get_session(req.year, req.location, req.session_type)
        session.load(weather=False, messages=False)
        
        laps = session.laps.pick_driver(req.driver_code)
        fastest_lap = laps.pick_fastest()
        
        if fastest_lap is None or len(fastest_lap) == 0:
            return {"error": "No fastest lap found for this driver"}
            
        tel = fastest_lap.get_telemetry()
        
        # We sample the telemetry to avoid sending too much data (e.g. every 5th point)
        tel_sampled = tel.iloc[::5]
        
        # Lap by lap times
        lap_times = []
        for _, lap in laps.iterrows():
            if lap['LapTime'] is not None and str(lap['LapTime']) != 'NaT':
                lap_times.append({
                    "lap": lap['LapNumber'],
                    "time": lap['LapTime'].total_seconds(),
                    "compound": lap['Compound']
                })
        
        return {
            "fastest_lap_time": fastest_lap['LapTime'].total_seconds() if fastest_lap['LapTime'] else 0,
            "lap_by_lap": lap_times,
            "telemetry": {
                "distance": tel_sampled['Distance'].tolist(),
                "speed": tel_sampled['Speed'].tolist(),
                "throttle": tel_sampled['Throttle'].tolist(),
                "brake": tel_sampled['Brake'].tolist(),
                "gear": tel_sampled['nGear'].tolist(),
                "rpm": tel_sampled['RPM'].tolist()
            }
        }
        
    try:
        data = await asyncio.to_thread(fetch_telemetry)
        return data
    except Exception as e:
        traceback.print_exc()
        return {"error": str(e)}

@app.get("/schedule")
async def get_schedule():
    def fetch_schedule():
        import datetime
        now = datetime.datetime.now()
        schedule = fastf1.get_event_schedule(now.year)
        
        events = []
        for _, row in schedule.iterrows():
            if row['EventFormat'] == 'testing':
                continue
                
            # Convert pandas timestamp to standard ISO or string
            event_date = row['EventDate'].to_pydatetime() if hasattr(row['EventDate'], 'to_pydatetime') else row['EventDate']
            
            # Check if event is in the future
            is_upcoming = event_date > now
            
            events.append({
                "round": row['RoundNumber'],
                "country": row['Country'],
                "location": row['Location'],
                "name": row['EventName'],
                "date": str(event_date.date()) if hasattr(event_date, 'date') else str(event_date),
                "is_upcoming": is_upcoming
            })
            
        return {"year": now.year, "events": events}

    try:
        data = await asyncio.to_thread(fetch_schedule)
        return data
    except Exception as e:
        traceback.print_exc()
        return {"error": str(e)}
