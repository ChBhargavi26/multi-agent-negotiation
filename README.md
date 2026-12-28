# Multi-Agent Negotiation Training and Simulation Platform (Pactora)

Pactora is an AI-powered negotiation simulator and training workspace. Autonomous Buyer and Seller agents powered by Google Gemini negotiate under configurable goals, hard price limits, communication styles, and personalities, while users can also practise live against an AI opponent, inspect/break deadlocks visually, and export structured outcome reports.

## Features

- **Authentication & Guest Mode:** Sign up / sign in with salted `scrypt` password hashing and JWT tokens, or use **Continue as Guest (Instant Demo)**.
- **MongoDB + Automatic Local Fallback:** Stores users, saved runs, custom agents, and scenarios in MongoDB (`MONGODB_URI`) with seamless fallback to `backend/data/local_db.json` when MongoDB is not connected.
- **Three Built-In Scenarios:** *Vendor Pricing Negotiation*, *Job Offer Negotiation*, and *Project Budget Allocation*, plus custom scenario creation in **Scenario Studio**.
- **Configurable Agents:** Configure Buyer and Seller targets, hard limits, communication styles, and personalities (*Aggressive*, *Collaborative*, *Risk-Averse*, *Balanced*) in **Agent Configuration**.
- **AI vs AI Studio (`/ai-simulation`):** Step-by-step setup with ZOPA feasibility preview, live Price Tug-of-War meter, round-by-round replay, offer convergence chart, and Gemini token usage tracking.
- **Practice Mode (`/practice`):** Play as **Buyer** or **Seller** against a Gemini-powered AI (or offline rule-based practice bot) with automatic offer extraction as you type in chat, Gemini token usage tracking, live deadlock warnings, and in-chat **Apply Compromise** resolution.
- **Deadlock Lab (`/deadlock`):** Visual story cards (*Stubborn Standoff*, *Ping-Pong Loop*, *Tiny Concessions*, *Impossible Budget*, *Healthy Deal*), ZOPA analysis, and 1-click **Apply & Recheck** compromise proposals that persist back into active Practice sessions and Outcome Reports.
- **Outcome Report (`/results`):** Final agreement terms, per-agent objective satisfaction scores, concession timeline, and downloadable `.md` summary reports, `.txt` transcripts, `.json` exports, and print-ready PDF output.

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite, Recharts, Lucide Icons |
| Backend | Python, FastAPI, Uvicorn |
| Database | MongoDB (`pymongo`) with local JSON fallback |
| Auth | `scrypt` password hashing + HS256 JWT |
| LLM | Google Gemini (`google-genai`) |
| Tests | `pytest`, `oxlint`, `vite build` |

## Project Structure

```
.
├── src/
│   ├── components/         Header, Sidebar, TugOfWarMeter, ZopaBar, OfferConvergenceChart
│   ├── context/            AuthContext (JWT + Guest session)
│   ├── pages/              LoginPage, Dashboard, ScenarioStudio, AgentConfiguration,
│   │                       AiSimulationStudio, PracticeStudio, DeadlockLab, ResultsDashboard
│   ├── utils/              negotiationHelpers (ZOPA, satisfaction scoring, report formatters)
│   └── api.js              API client (/api proxy in dev)
├── backend/
│   ├── main.py             FastAPI app (/health, /status, /negotiate/run, /deadlock/check, /history)
│   ├── auth.py             JWT & scrypt auth (/auth/register, /auth/login, /auth/guest, /auth/me)
│   ├── db.py               MongoDB + LocalJsonStore persistence layer
│   ├── orchestrator.py     Turn order, history, rounds, deadlock intervention
│   ├── agents.py           Buyer and Seller agents
│   ├── prompts.py          Prompt templates and personality profiles
│   ├── evaluator.py        ACCEPT / COUNTER / REJECT checks
│   ├── concession.py       Concession strategies, DeadlockDetector, resolution proposals
│   ├── practice.py         Human vs AI Practice Mode (/practice/turn)
│   ├── llm_service.py      Gemini connection, retries, JSON parsing
│   ├── config.py           Settings loaded from backend/.env
│   ├── token_tracker.py    Token usage tracking
│   ├── tests/              Unit, API, Auth/DB, Deadlock, and Milestone 4 E2E tests
│   ├── requirements.txt
│   └── .env.example
└── vite.config.js          Vite dev server with /api -> 127.0.0.1:8000 proxy
```

## Getting Started

### Prerequisites

- Python 3.10 or newer
- Node.js 18 or newer
- A Google Gemini API key from Google AI Studio (optional if using Practice Mode's offline bot or Deadlock Lab)
- Optional: MongoDB Atlas URI or local MongoDB (falls back to `backend/data/local_db.json` automatically if omitted)

### 1. Clone the repository

```bash
git clone https://github.com/ChBhargavi26/multi-agent-negotiation.git
cd multi-agent-negotiation
```

### 2. Set up the backend

```bash
cd backend
python -m venv venv
venv\Scripts\activate          # macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
copy .env.example .env         # macOS/Linux: cp .env.example .env
```

Open `backend/.env` and configure your keys (with no quotes):

```env
GEMINI_API_KEY=your_key_here
GEMINI_MODEL=gemini-3.8-flash
GEMINI_FALLBACK_MODEL=gemini-3.5-flash-lite
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
MONGODB_DB_NAME=pactora
JWT_SECRET=change_this_to_a_long_random_secret
```

Never commit `.env`. It is listed in `.gitignore`.

- **MongoDB Atlas Note:** If using MongoDB Atlas (`mongodb+srv://`), ensure your IP (or `0.0.0.0/0` for dynamic IPs) is allowed under **Network Access → IP Access List**; `certifi` TLS verification is preconfigured in `backend/db.py`.

Start the API:

```bash
python -m uvicorn main:app --reload --port 8000
# Windows PowerShell (no activation needed):
.\venv\Scripts\python.exe -m uvicorn main:app --reload --port 8000
```

Open http://127.0.0.1:8000/docs to view the interactive API documentation.

### 3. Set up the frontend

In a second terminal, from the project root:

```bash
npm install
npm run dev
```

Open the URL Vite prints (typically http://localhost:5173). Vite automatically proxies `/api/*` requests to `http://127.0.0.1:8000`.

## Using the App

1. **Sign In:** Create an account, sign in, or click **Continue as Guest (Instant Demo)**.
2. **Scenario Studio & Agent Configuration:** Review or create scenarios and customize Buyer/Seller bounds and personalities.
3. **AI vs AI Studio (`/ai-simulation`):** Pick a preset or custom Buyer/Seller bounds, check the ZOPA feasibility bar, and click **Start Simulation** to watch autonomous rounds, the Price Tug-of-War, and token usage.
4. **Practice Mode (`/practice`):** Choose to play as **Buyer** or **Seller**, type offers naturally in chat (prices update the offer field automatically), toggle the offline rule-based practice bot if desired, and click **Apply Compromise** or open **Deadlock Lab** if a stall is detected.
5. **Deadlock Lab (`/deadlock`):** Select a standoff story card (e.g., *Stubborn Standoff*, *Ping-Pong Loop*) or import your active Practice/Outcome run, and click **Apply & Recheck** to test automated resolution and sync back.
6. **Outcome Report (`/results`):** View final agreement terms, per-agent objective satisfaction scores, the concession timeline, and download `.md`, `.txt`, `.json`, or Print/PDF reports.

## API Overview

| Method | Path | Description |
|---|---|---|
| GET | `/health` | Basic health check |
| GET | `/status` | Backend status and active DB (`mongodb` or `local_fallback`) |
| POST | `/auth/register`, `/auth/login`, `/auth/guest` | Authentication endpoints |
| GET | `/auth/me` | Current authenticated user |
| POST | `/negotiate/run` | Run a full AI vs AI Buyer vs Seller negotiation |
| POST | `/practice/turn` | Execute one Human vs AI Practice Mode turn |
| POST | `/deadlock/check` | Inspect turn history for deadlock & propose resolution |
| GET / POST / DELETE | `/history`, `/user-agents`, `/user-scenarios` | Persist and retrieve user records |

## Testing

From the project root:

```bash
# Backend unit, API, Auth/DB, Deadlock, and Milestone 4 E2E tests
backend\venv\Scripts\python.exe -m pytest backend\tests -v

# Frontend lint & production build
npm run lint
npm run build
```

## Security Notes

- `GEMINI_API_KEY`, `MONGODB_URI`, and `JWT_SECRET` live only in `backend/.env` and are never exposed to the browser or committed to Git.
- Never share `.env` files or paste secret keys into screenshots or chats.
