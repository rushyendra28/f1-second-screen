# F1 Second Screen — Handoff Document

This document gives a complete picture of the codebase for any agent picking up work in a new session.

---

## What This App Is

An AI-powered second-screen companion for F1 fans. During a race (or demo mode), it provides:
- Real-time driver grid with live telemetry commentary
- Circuit map with animated driver dots
- Oracle predictions the user locks in for points
- Fan reaction buttons with sentiment analysis
- "Be the strategist" pit-stop decision window
- Team radio feed from an AI engineer agent
- Ask-anything Q&A with a commentary agent
- Historical data vault (2020–2024 sessions, telemetry charts, YouTube highlights)
- Season schedule

---

## Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18 + Vite, vanilla CSS (glassmorphism), Recharts for telemetry charts |
| Backend | Python 3.11, FastAPI, uvicorn |
| AI | Google Gemini 2.5 Flash via `google-genai==0.3.0` |
| F1 Data | FastF1 library (>=3.4.0) + pandas |
| Real-time | Server-Sent Events (sse-starlette) |
| Deployment | Docker (multi-stage Node→Python), Google Cloud Run |

---

## Directory Structure

```
f1-second-screen/
├── Dockerfile                    # Multi-stage: Node 20 builds frontend, Python 3.11 serves all
├── .dockerignore
├── README.md
├── handoff.md                    # This file
├── backend/
│   ├── main.py                   # FastAPI app — SSE stream + all API routes + FastF1 endpoints
│   ├── agents.py                 # 4 Gemini agents (Engineer, Commentary, Strategist, Oracle)
│   ├── race_sim.py               # Deterministic race simulator (Monaco GP demo, starts lap 35)
│   ├── requirements.txt          # Python deps (includes python-dotenv after fix)
│   ├── .env                      # GEMINI_API_KEY (not in git — set in Cloud Run env vars)
│   └── prompts/                  # Versioned agent system prompts loaded at startup
│       ├── engineer_v1.txt
│       ├── commentary_v1.txt
│       ├── strategist_v1.txt
│       └── oracle_v1.txt
└── frontend/
    ├── package.json
    ├── vite.config.js            # manualChunks: react-vendor split, target es2020
    ├── src/
    │   ├── main.jsx
    │   ├── App.jsx               # Root: 6-tab layout, SSE state, score header, reconnect banner
    │   ├── index.css             # All styles — F1 branding, glassmorphic cards, animations
    │   ├── hooks/
    │   │   └── useRaceStream.js  # SSE hook with exponential-backoff reconnect + api client
    │   └── components/
    │       ├── ErrorBoundary.jsx # React error boundary wrapping each tab's pillar
    │       ├── LiveGrid.jsx      # Driver table; tap driver → Commentary agent
    │       ├── CircuitMap.jsx    # Live SVG track with animated driver dots (FastF1 GPS data)
    │       ├── Predict.jsx       # Lock Oracle predictions for points
    │       ├── React.jsx         # 5-emoji fan reactions + sentiment bars
    │       ├── Strategist.jsx    # Box/stay-out decision window + verdict card
    │       ├── RadioFeed.jsx     # Scrolling engineer radio calls
    │       ├── Ask.jsx           # Free-text Q&A with Commentary agent
    │       ├── Historical.jsx    # Year+location picker, results grid, telemetry charts, YouTube embed
    │       └── Schedule.jsx      # 2026 race calendar, next-race highlight
```

---

## How It Works End-to-End

### Startup sequence
1. FastAPI starts; creates `/tmp/fastf1_cache` dir, enables FastF1 cache
2. `startup()` event fires two background tasks:
   - `init_simulator()`: loads Monaco 2023 fastest-lap GPS from FastF1 → sets `sim.state.circuit_layout`, then starts `sim.run()`
   - After 5 s: `oracle_generate(sim)` → broadcasts `predictions` event
3. Frontend connects SSE at `/stream`, fetches `/state` for `is_live_real_life` flag

### Race simulation (demo mode)
`race_sim.py` runs a **deterministic** Monaco GP starting at lap 35/78, ticking every 2 real seconds. Scripted beats:
- Lap 38: `pit_window_open` → Engineer agent callout
- Lap 40: `strategy_decision` → strategy_prompt broadcast → user makes Box/Stay-out call
- Lap 41: `safety_car` → Engineer + Commentary trigger
- Lap 43: Safety car ends; LEC overtakes RUS → reactions trigger
- Lap 50: `prediction_resolve` → Oracle predictions settled, scores awarded

### Real-life mode
When `/state` returns `is_live_real_life: true` (a real race is on today per FastF1 schedule), the app still runs the deterministic simulator but could be wired to real data in future. The demo banner is hidden.

### SSE message types
| Type | Payload | Consumer |
|------|---------|----------|
| `race` | full `state` dict on every tick | App.jsx → LiveGrid, CircuitMap |
| `radio` | `{text, lap}` | RadioFeed |
| `predictions` | `{items: [...]}` | Predict |
| `reactions` | `{counts: {...}}` | React_ |
| `strategy_prompt` | `{driver, lap}` | Strategist |
| `strategy_verdict` | `{verdict, points, reasoning, total_score}` | Strategist |
| `moment_explained` | `{text}` | React_ |
| `predictions_settled` | `{results, total_score}` | Predict |

---

## The Four AI Agents (`backend/agents.py`)

All use Google Gemini 2.5 Flash with tool-use loops. Shared tool layer:
- `get_race_state` — returns full sim state JSON
- `get_driver_history` — last N lap times for a driver
- `simulate_strategy` — counterfactual: pit vs stay out for N laps ahead

| Agent | Trigger | Output | Max turns |
|-------|---------|--------|-----------|
| **Engineer** | `pit_window_open`, `safety_car`, `overtake` events | <15-word radio call | 3 |
| **Commentary** | User question, driver tap, reaction spike (every 10 reactions) | 2-sentence expert analysis | 4 |
| **Strategist** | User pit decision | `{verdict, points, reasoning}` JSON | 5 |
| **Oracle** | Once at startup (after 5 s) | 4 predictions as JSON array | 4 |

Fallback responses are returned if Gemini returns 429/503 (quota/service errors).

**Note**: `client.models.generate_content()` is a synchronous call inside async handlers. It blocks the event loop while waiting for Gemini. Acceptable for a demo; for production scale use `asyncio.to_thread()`.

---

## API Endpoints (`backend/main.py`)

| Endpoint | Method | Body | Purpose |
|----------|--------|------|---------|
| `/stream` | GET | — | SSE stream |
| `/state` | GET | — | Full state snapshot + `is_live_real_life` |
| `/ask` | POST | `{question}` | Commentary agent Q&A |
| `/explain-driver` | POST | `{driver_code}` | Commentary on specific driver |
| `/strategy` | POST | `{driver, action}` | Strategist scores pit decision |
| `/predict` | POST | `{prediction_id}` | Lock a prediction |
| `/react` | POST | `{reaction}` | Fan emoji reaction |
| `/historical/session` | POST | `{year, location, session_type}` | Real F1 session results + circuit layout + YouTube video ID |
| `/historical/telemetry` | POST | `{year, location, driver_code, session_type}` | Fastest-lap telemetry for driver |
| `/schedule` | GET | — | Full year race calendar |

In production (Docker), FastAPI also serves the React build from `./frontend/dist` via `StaticFiles`. API routes take priority over the static file mount.

---

## Environment Variables

| Variable | Where set | Purpose |
|----------|-----------|---------|
| `GEMINI_API_KEY` | `backend/.env` (local) / Cloud Run env vars (prod) | Gemini API access |
| `PORT` | Dockerfile `ENV` | Port uvicorn binds to (default 8080) |
| `PYTHONUNBUFFERED` | Dockerfile `ENV` | Stream Python logs in Cloud Run |

Frontend auto-detects environment:
- `import.meta.env.PROD === true` → API base = `""` (same origin)
- Development → API base = `http://localhost:8000`

---

## Running Locally

```bash
# Backend (from /backend)
pip install -r requirements.txt
echo "GEMINI_API_KEY=your_key_here" > .env
uvicorn main:app --reload --port 8000

# Frontend (from /frontend, in a second terminal)
npm install
npm run dev   # starts at http://localhost:5173
```

---

## Docker / Cloud Run

```bash
# Build
docker build -t f1-second-screen .

# Run locally
docker run -p 8080:8080 -e GEMINI_API_KEY=your_key f1-second-screen

# Deploy to Cloud Run
gcloud run deploy f1-second-screen \
  --source . \
  --set-env-vars GEMINI_API_KEY=your_key \
  --port 8080
```

---

## Changes Log

### Session 1 — Bug Fixes (2026-05-13)

| # | File | Issue | Fix |
|---|------|-------|-----|
| 1 | `backend/requirements.txt` | `python-dotenv` missing — `agents.py` imports `from dotenv import load_dotenv` but the package wasn't listed, causing `ModuleNotFoundError` in Docker | Added `python-dotenv>=1.0.0` |
| 2 | `backend/main.py` lines 221–225 | Duplicate `import os`, `import fastf1`, `import traceback` and a second `fastf1.Cache.enable_cache()` call already done at lines 18–22 | Removed the duplicates |
| 3 | `frontend/src/index.css` | `--f1-green` CSS variable missing — `Historical.jsx` uses it for position-gained color, rendered black (invisible) without it | Added `--f1-green: #00ff64` to `:root` |
| 4 | `backend/main.py` YouTube scraper | SSL certificate verification disabled (`ctx.check_hostname = False; ctx.verify_mode = ssl.CERT_NONE`) — security vulnerability | Removed custom SSL context; uses system default; wrapped in `except Exception` |

### Session 2 — Production Hardening (2026-05-13)

Changes align the codebase with `f1-production-prompt.txt` phases 2.4, 2.6, 3.3, 3.5, 4.2, 4.4, 4.5, 4.6.

| # | File(s) | Change | Production-prompt ref |
|---|---------|--------|-----------------------|
| 1 | `backend/main.py` | Added `/healthz` liveness endpoint (returns `{"status":"ok"}`) — Cloud Run uses this for rolling updates | Phase 3.5 |
| 2 | `backend/main.py` | `AskRequest.question` now uses `Field(min_length=1, max_length=500)` | Phase 3.3 |
| 3 | `backend/prompts/` | Created 4 versioned prompt files (`engineer_v1.txt`, `commentary_v1.txt`, `strategist_v1.txt`, `oracle_v1.txt`) loaded at startup via `_load_prompt()` in `agents.py`; inline strings serve as fallback | Phase 2.4 / 2.6 |
| 4 | `frontend/src/components/ErrorBoundary.jsx` | New class component; wraps each tab pillar in `App.jsx` — unhandled render errors show a friendly reload card instead of a blank screen | Phase 4.2 |
| 5 | `frontend/src/hooks/useRaceStream.js` | SSE reconnect now uses exponential backoff (1 s → 30 s max); exposes `connectionState` (`connecting`/`connected`/`reconnecting`) | Phase 4.4 |
| 6 | `frontend/src/App.jsx` | Shows a fixed `.f1-reconnect-banner` when `connectionState === 'reconnecting'` | Phase 4.4 |
| 7 | `frontend/src/index.css` | Added `.f1-reconnect-banner` styles; added `prefers-reduced-motion` media query disabling all animations | Phase 4.6 |
| 8 | `frontend/vite.config.js` | Added `build.target: 'es2020'` and `manualChunks: { 'react-vendor': ['react','react-dom'] }` for smaller initial bundle | Phase 4.5 |

---

## Known Limitations / Future Work

### Demo / simulator
1. **Simulator is deterministic** — always replays the same Monaco GP lap 35–78 beats. Does not consume real-time F1 data from a live timing feed.
2. **Race ends at lap 78** — simulator stops; state freezes. No reset mechanism. Reconnecting after race ends shows a frozen lap-78 state.

### Backend
3. **Blocking Gemini calls** — `client.models.generate_content()` is synchronous, blocking the asyncio event loop during agent calls. Wrap in `asyncio.to_thread()` for production scale.
4. **No rate limiting** — `/ask`, `/strategy`, `/react` have no per-client limits. Spam will exhaust Gemini quota quickly. Requires Redis for sliding-window counters (production-prompt Phase 3.2).
5. **Global state** — `predictions`, `user_predictions`, `reaction_counts`, `user_score` are module-level globals. Multiple browser tabs share the same state. Needs a database + session layer for multi-user (production-prompt Phase 1.2 + 3.1).
6. **No authentication** — all endpoints are open. Firebase Auth integration described in production-prompt Phase 3.1.
7. **`google-genai==0.3.0` is pinned old** — pinned to avoid API-breaking changes. Upgrade with care; `generate_content` signature changed in v1.x.
8. **No structured logging** — app uses `print()`. Replace with `structlog` (production-prompt Phase 1.3) for Cloud Logging integration.

### Frontend
9. **YouTube scraper is fragile** — scrapes YouTube search HTML with regex; YouTube frequently changes its HTML structure. Fails silently; historical highlights may not appear.
10. **Design system not migrated** — production-prompt Phase 4.1 specifies an editorial light-mode design (FT/Linear aesthetic) with `tokens.css` / `global.css` / `layout.css`. Current UI remains dark glassmorphism. This is a full visual redesign and should be a dedicated pass.

### Infrastructure (not yet done)
11. **No database** — PostgreSQL + Alembic (Phase 1.2) not implemented. Needed for score persistence, agent cost tracking, multi-user sessions.
12. **No Redis** — caching, rate limiting, SSE pub/sub fan-out (Phases 1.2, 2.5, 3.2) not implemented.
13. **No CI/CD** — GitHub Actions deploy pipeline (Phase 5.4) not set up.
14. **No tests** — pytest suite for backend, Vitest for frontend, Playwright E2E (Phase 6) not written.
