"""
Four agents for the F1 second-screen experience.
Each uses the Anthropic SDK with tool-use loops.
"""
import os
import json
from pathlib import Path
from dotenv import load_dotenv
from google import genai
from google.genai import types
from race_sim import RaceSimulator

load_dotenv()

# Load versioned prompts from files; fall back to empty string if file missing
_PROMPT_DIR = Path(__file__).parent / "prompts"

def _load_prompt(name: str) -> str:
    try:
        return (_PROMPT_DIR / name).read_text()
    except OSError:
        return ""

client = genai.Client(api_key=os.environ.get("GEMINI_API_KEY"))
MODEL = "gemini-2.5-flash"

TOOLS = [{"function_declarations": [
    {
        "name": "get_race_state",
        "description": "Get the current race state including all driver positions, gaps, tyres, and tyre ages.",
        "parameters": {"type": "OBJECT", "properties": {}},
    },
    {
        "name": "get_driver_history",
        "description": "Get the last N lap times for a specific driver to analyze pace and degradation.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "driver_code": {"type": "STRING", "description": "3-letter driver code, e.g. NOR, VER"},
                "laps": {"type": "INTEGER", "description": "Number of recent laps to fetch"},
            },
            "required": ["driver_code"],
        },
    },
    {
        "name": "simulate_strategy",
        "description": "Run a counterfactual simulation: what would happen if driver took action at this point in the race? Returns predicted finishing position and gap.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "driver_code": {"type": "STRING"},
                "action": {"type": "STRING"},
            },
            "required": ["driver_code", "action"],
        },
    },
]}]

def handle_tool_call(sim: RaceSimulator, tool_name: str, tool_input: dict) -> str:
    """Execute a tool call against the live simulator and return JSON."""
    if tool_name == "get_race_state":
        return json.dumps(sim.state.to_dict())
    if tool_name == "get_driver_history":
        code = tool_input["driver_code"]
        n = tool_input.get("laps", 5)
        history = sim.lap_history.get(code, [])[-n:]
        return json.dumps({"driver": code, "recent_lap_times": history})
    if tool_name == "simulate_strategy":
        result = sim.simulate_counterfactual(tool_input["driver_code"], tool_input["action"])
        return json.dumps(result)
    return json.dumps({"error": f"unknown tool {tool_name}"})


def fallback_for_system(system_prompt: str) -> str:
    if "engineer" in system_prompt.lower():
        return "Copy that. We are checking. Keep pushing."
    elif "commentary" in system_prompt.lower():
        return "Incredible action out there on the track! The telemetry looks solid."
    elif "strategist" in system_prompt.lower():
        return json.dumps({"verdict": "neutral", "points": 5, "reasoning": "Data connection lost, but it's a safe call."})
    elif "oracle" in system_prompt.lower():
        return json.dumps([
            {"id": "p1", "text": "VER finishes Top 2", "points": 10, "resolves_at_lap": 70, "check": {"type": "position", "driver": "VER", "max_position": 2}},
            {"id": "p2", "text": "Safety Car deployed", "points": 15, "resolves_at_lap": 70, "check": {"type": "safety_car", "by_lap": 70}}
        ])
    return "API limit reached. Waiting for quota refresh."

async def run_agent(sim: RaceSimulator, system: str, user_message: str, max_turns: int = 5, tools: list = None) -> str:
    """Generic agent runner with tool-use loop."""
    messages = [types.Content(role="user", parts=[types.Part.from_text(text=user_message)])]
    tools_to_use = tools if tools is not None else TOOLS

    for _ in range(max_turns):
        config = types.GenerateContentConfig(
            system_instruction=system,
            tools=tools_to_use,
            temperature=0.0
        )
        
        try:
            response = client.models.generate_content(
                model=MODEL,
                contents=messages,
                config=config
            )
        except Exception as e:
            if "503" in str(e) or "429" in str(e):
                import asyncio
                await asyncio.sleep(2)
                try:
                    response = client.models.generate_content(
                        model=MODEL,
                        contents=messages,
                        config=config
                    )
                except Exception as inner_e:
                    return fallback_for_system(system)
            else:
                return fallback_for_system(system)

        function_calls = []
        if response.candidates and response.candidates[0].content and response.candidates[0].content.parts:
            for part in response.candidates[0].content.parts:
                if getattr(part, 'function_call', None):
                    function_calls.append(part.function_call)

        if function_calls:
            # Add assistant's response to messages
            messages.append(response.candidates[0].content)
            
            parts = []
            for function_call in function_calls:
                result = handle_tool_call(sim, function_call.name, function_call.args)
                
                try:
                    res_dict = json.loads(result)
                except Exception:
                    res_dict = {"result": result}
                
                parts.append(
                    types.Part.from_function_response(
                        name=function_call.name,
                        response=res_dict
                    )
                )
            
            messages.append(types.Content(role="user", parts=parts))
            continue

        return response.text if response.text else ""

    return "[agent exceeded turn limit]"


ENGINEER_SYS = _load_prompt("engineer_v1.txt") or """You are the race engineer agent for an F1 second-screen app. You produce short, urgent radio-style calls.

Style: like a real F1 engineer talking to a driver. Under 15 words. No fluff. Use driver codes (NOR, VER, LEC). Refer to gaps in seconds.

Use get_race_state and get_driver_history tools to gather facts before speaking. Don't speculate without data."""


async def engineer_callout(sim: RaceSimulator, trigger: str) -> str:
    """Called when the simulator emits a key event. Returns a radio-style call."""
    prompt = f"Race event: {trigger}. Read the race state and produce ONE short radio call (under 15 words) for the fan."
    return await run_agent(sim, ENGINEER_SYS, prompt, max_turns=3)


COMMENTARY_SYS = _load_prompt("commentary_v1.txt") or """You are an F1 commentary agent like Sky Sports' Crofty + Brundle combined. You answer fan questions in 2 sentences max.

Style: knowledgeable, conversational, specific. Cite actual numbers (lap times, gaps, tyre ages) from the tools. Avoid generic answers.

Always call get_race_state first. Use get_driver_history when the question is about pace or form."""


async def commentary_answer(sim: RaceSimulator, question: str) -> str:
    """Answers a fan question about the live race."""
    return await run_agent(sim, COMMENTARY_SYS, question, max_turns=4)


STRATEGIST_SYS = _load_prompt("strategist_v1.txt") or """You are the chief strategist agent. The user has made a pit-stop decision and you must judge it.

Process:
1. Read the current race state.
2. Run simulate_strategy with the user's choice.
3. Run simulate_strategy with the OPPOSITE choice (the counterfactual).
4. Compare outcomes. Award points: +30 if the user's call gains 2+ positions vs counterfactual, +20 if 1 position, +10 if same outcome with small gain, -15 if user loses 1+ positions.
5. Return a JSON object: {"verdict": "good"|"neutral"|"bad", "points": int, "reasoning": "two-sentence explanation citing the simulated positions"}

Output ONLY the JSON object, nothing else."""


async def strategist_score(sim: RaceSimulator, driver: str, user_action: str) -> dict:
    """Scores a user strategy decision."""
    prompt = f"The user chose action '{user_action}' for driver {driver}. Evaluate this against the counterfactual and return your JSON verdict."
    raw = await run_agent(sim, STRATEGIST_SYS, prompt, max_turns=5)
    try:
        # extract JSON if wrapped in code fence or prose
        start = raw.find("{")
        end = raw.rfind("}") + 1
        return json.loads(raw[start:end])
    except Exception:
        return {"verdict": "neutral", "points": 0, "reasoning": raw[:200]}


ORACLE_SYS = _load_prompt("oracle_v1.txt") or """You are the Oracle agent. You generate 4 predictions a fan can lock in for the next 10 laps of an F1 race.

Process:
1. Read current race state.
2. Optionally read driver histories to spot trends.
3. Generate exactly 4 predictions that are SPECIFIC to this moment in this race. Mix safe (likely) and bold (long-shot) calls.
4. Assign point values: 10-15 for likely calls, 25-35 for medium, 50+ for long shots.
5. Each prediction must be settleable by checking race state at a specific lap.

Return ONLY a JSON array of 4 objects with shape: {"id": "p1", "text": "human-readable prediction", "points": int, "resolves_at_lap": int, "check": {"type": "position"|"pit"|"safety_car"|"overtake", ...specifics...}}.

Example checks:
- {"type": "position", "driver": "VER", "max_position": 2} = VER finishes top 2
- {"type": "pit", "driver": "LEC", "by_lap": 45} = LEC pits by lap 45
- {"type": "safety_car", "by_lap": 50} = SC deployed before lap 50"""


async def oracle_generate(sim: RaceSimulator) -> list:
    """Generates 4 contextual predictions."""
    raw = await run_agent(sim, ORACLE_SYS, "Generate 4 predictions for the next 10 laps.", max_turns=4)
    try:
        start = raw.find("[")
        end = raw.rfind("]") + 1
        return json.loads(raw[start:end])
    except Exception:
        return []
