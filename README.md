# Multi-Agent Negotiation Training and Simulation Platform (Pactora)

Pactora is a negotiation training simulator. A Buyer agent and a Seller agent, each powered by Google Gemini, negotiate with each other under their own goals, price limits and personality. The user configures the scenario and agents in a React interface and watches the negotiation play out turn by turn.

## Features

- **Three scenario templates:** vendor pricing, job offer and project budget.
- **Configurable agents:** each agent has a role, goal, minimum and maximum value, communication style and a personality (aggressive, collaborative or risk-averse).
- **AI vs AI negotiation:** an orchestrator controls turn order, keeps the conversation history, tracks rounds and ends the negotiation on agreement, rejection or the round limit.
- **Rule-based evaluation:** each reply is checked against the agent's limits, so an agent cannot accept a deal outside its range. Concession logic controls how fast each personality gives ground.
- **Reliable Gemini connection:** retries on errors such as 503, a fallback model, JSON parsing and reply validation.
- **Token tracker:** counts Gemini tokens per call, per turn and per run.
- **Negotiation Arena:** shows the Buyer and Seller conversation, round progress and the final outcome.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite |
| Backend | Python, FastAPI, Uvicorn |
| LLM | Google Gemini (`google-genai`) |
| Tests | pytest and the test scripts in `backend/` |

## Project structure

```
.
├── src/                    React frontend (pages, components, data)
├── public/
├── index.html
├── package.json
└── backend/
    ├── main.py             FastAPI app and /negotiate/run endpoint
    ├── orchestrator.py     Turn order, history, rounds, termination
    ├── agents.py           Buyer and Seller agents
    ├── prompts.py          Prompt templates and personality profiles
    ├── evaluator.py        ACCEPT / COUNTER / REJECT checks
    ├── concession.py       Concession strategies
    ├── llm_service.py      Gemini connection, retries, validation
    ├── config.py           Settings read from .env
    ├── token_tracker.py    Token usage tracking
    ├── tests/              Unit tests
    ├── test_llm.py         Offline and live Gemini tests
    ├── requirements.txt
    └── .env.example
```

## Getting started

### Prerequisites

- Python 3.10 or newer
- Node.js 18 or newer
- A Google Gemini API key from Google AI Studio

### 1. Clone the repository

```bash
git clone https://github.com/ChBhargavi26/multi-agent-negotiation.git
cd multi-agent-negotiation
```

### 2. Set up the backend

```bash
cd backend
python -m pip install -r requirements.txt
copy .env.example .env        # on macOS/Linux: cp .env.example .env
```

Open `backend/.env` and fill in your values, with no quotes and no `#` at the start of the lines:

```
GEMINI_API_KEY=your_key_here
GEMINI_MODEL=gemini-3.8-flash
GEMINI_FALLBACK_MODEL=gemini-3.5-flash-lite
```

Never commit `.env`. It is listed in `.gitignore`. Model names change over time, so if you get a 404, check the current names in Google AI Studio.

Start the API:

```bash
python -m uvicorn main:app --reload --port 8000
```

Open http://127.0.0.1:8000/docs to try the API.

### 3. Set up the frontend

In a second terminal, from the project root:

```bash
npm install
npm run dev
```

Open the address Vite prints, usually http://localhost:5173. The backend allows requests from that address.

## Using the app

1. Open **Agent Configuration** and review the agents. Each agent has a minimum and maximum value.
2. Open the **Negotiation Arena**.
3. In the **AI vs AI (Gemini)** card, choose a Buyer and a Seller, then click **Run AI Negotiation**.
4. A run makes several Gemini calls, so it can take up to a minute. The conversation, final offer and status then appear.

For an agreement to be possible, the Buyer's and Seller's ranges must overlap. The Buyer's minimum is its target price and its maximum is its budget. The Seller's maximum is its asking price and its minimum is its price floor.

## API

| Method | Path | Description |
|---|---|---|
| GET | `/health` | Health check |
| POST | `/negotiate/run` | Run a full Buyer vs Seller negotiation |

Example request body for `POST /negotiate/run`:

```json
{
  "scenario": "Laptop negotiation: buyer targets 40000-45000; seller asks 60000, minimum 40000.",
  "buyer": { "target_price": 40000, "max_budget": 45000, "personality": "aggressive" },
  "seller": { "asking_price": 60000, "min_price": 40000, "personality": "collaborative" },
  "max_rounds": 5
}
```

The response contains the final `status` (for example `AGREEMENT_REACHED`), the `history` of turns with each speaker's offer, message and action, the `final_offer` and the `termination_reason`.

## Testing

From the `backend` folder:

```bash
python test_llm.py          # offline tests, no key needed
python test_llm.py live     # one real Gemini call, needs a valid key
python -m pytest            # unit tests
```

A `503 UNAVAILABLE` from Gemini means Google's servers are busy. Wait a few minutes and try again once.

## Current status

- The AI vs AI negotiation runs through the FastAPI backend and the Negotiation Arena.
- The Human vs AI chat in the arena is still simulated locally and does not use Gemini.
- The score shown on the results pages is a placeholder, not a real evaluation score.

## Security notes

- The Gemini key lives only in `backend/.env` and is never sent to the browser.
- Each developer uses their own key. Do not share keys or paste them into chats or screenshots.
