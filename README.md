# F1 Second Screen — agent-powered

Four pillars (Live grid, Predict, React, Strategist) powered by four Gemini agents
(Commentary, Oracle, Engineer, Strategist) sharing a live race simulator.

## 🚀 Deployment (Google Cloud Run)

This application is containerized and ready for Google Cloud Run.

### 1. Build and Deploy
Run the following command from the root directory:
```bash
gcloud run deploy f1-second-screen \
  --source . \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars="GEMINI_API_KEY=your_api_key_here"
```

### 2. Architecture
The application uses a multi-stage Docker build:
- **Stage 1**: Builds the Vite/React frontend.
- **Stage 2**: Sets up the Python FastAPI environment and serves the built frontend files as static assets.
- This allows the entire "Second Screen" experience to run from a single Cloud Run service URL.

## Architecture

- Backend: FastAPI + Gemini SDK + Python asyncio race simulator
- Frontend: React + Vite + Vanilla CSS (F1 UI Theme), single SSE stream from backend
- Agents: 4 specialist agents with shared tool layer (get_race_state, get_driver_history, simulate_strategy)

## Setup (5 min)

### Backend
```bash
cd backend
pip install -r requirements.txt
# Configure your Gemini API key in backend/.env
# GEMINI_API_KEY=your_api_key_here
uvicorn main:app --reload --port 8000
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.

## Demo script (deterministic — plays the same every run)

The race starts at lap 35/78 and ticks once every 2 seconds (~90s for the full demo).

| Lap | What happens | Which agent fires |
|-----|--------------|-------------------|
| 35  | Race begins, Oracle generates 4 predictions | Oracle |
| 38  | Verstappen pit window opens | Engineer (radio call) |
| 40  | Strategy decision opens for user | Engineer + Strategist on click |
| 41  | Safety car deployed | Engineer + reactions spike |
| 43  | Leclerc passes Russell at hairpin | Engineer + Commentary on reaction spike |
| 50  | Predictions settle | (settlement code, no agent) |

Throughout: user can tap any driver row to invoke Commentary, or ask any question
in the Ask box.

## What each agent does

**Engineer** — proactive, terse F1-radio-style calls on lap events. Single-turn
with `get_race_state` access.

**Commentary** — answers fan questions and explains tapped drivers. Single-turn
with `get_race_state` + `get_driver_history`.

**Strategist** — multi-turn tool loop. Reads state, runs counterfactual on both
the user's choice AND the alternative, then scores and explains.

**Oracle** — generates 4 contextual predictions calibrated to current race state.
Runs once at race start, could re-run at intervals.

## Why this is interesting

Every pillar feels alive because something is *thinking* about the race in real time,
not just reading from a table. The Strategist's counterfactual is the killer feature:
you make a call, the agent runs the simulation both ways, scores you against the
better outcome, and tells you why in two sentences.
