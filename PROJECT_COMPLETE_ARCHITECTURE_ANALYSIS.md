# PROJECT COMPLETE ARCHITECTURE ANALYSIS.

**Project:** Multi-Agent Negotiation Training & Simulation Platform  
**Product name in the UI:** Pactora  
**Repository:** `E:\Multiagent`  
**Analysis date:** 2026-11-30  
**Git state at analysis time:** `main` at `2bc60a6` (`Merge branch 'vishnu' into main`), `origin/main` at the same commit, `vishnu` at `34ec0ae`; working tree clean before this report was created.  
**Scope:** all tracked source, configuration, documentation, and test files; generated directories (`node_modules`, `dist`, `.git`, caches) were not analyzed as source.  
**Source changes:** none. This report is the only file created.  
**Verification performed:** `python -m pytest -q` from both the repository root and `backend/` returned `10 passed`; `python backend/test_llm.py` returned `Offline tests passed`; `python backend/run_orchestrator.py` completed with `AGREEMENT_REACHED`; `python test_negotiation.py` printed its evaluator/concession demo. Frontend build/lint was **not** run because `node_modules` is absent and installing dependencies was explicitly out of scope.

> **Evidence rule used in this report:** statements marked **Verified** come directly from the repository. Statements marked **Documented intent** come from README/docstrings but are not proof of implementation. Statements marked **Not discoverable** cannot be established from the repository. No HTTP endpoints, database tables, authentication providers, or deployment platforms have been invented.

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Project Overview](#2-project-overview)
3. [Technology Stack](#3-technology-stack)
4. [Complete Folder Structure](#4-complete-folder-structure)
5. [Frontend Architecture](#5-frontend-architecture)
6. [Backend Architecture](#6-backend-architecture)
7. [Database Architecture](#7-database-architecture)
8. [API Documentation](#8-api-documentation)
9. [Authentication and Authorization](#9-authentication-and-authorization)
10. [Application Data Flow](#10-application-data-flow)
11. [Feature Inventory](#11-feature-inventory)
12. [External Integrations](#12-external-integrations)
13. [Security Audit](#13-security-audit)
14. [Deployment Architecture](#14-deployment-architecture)
15. [Dependencies](#15-dependencies)
16. [Code Quality Analysis](#16-code-quality-analysis)
17. [Existing Bugs and Limitations](#17-existing-bugs-and-limitations)
18. [Technical Debt](#18-technical-debt)
19. [Missing or Incomplete Features](#19-missing-or-incomplete-features)
20. [Recommendations](#20-recommendations)
21. [Architecture Diagrams](#21-architecture-diagrams)
22. [Local Setup Instructions](#22-local-setup-instructions)
23. [Glossary of Important Technical Terms](#23-glossary-of-important-technical-terms)

---

## 1. Executive Summary

### 1.1 What this project is

The repository is a React 19 + Vite single-page application for negotiation training and simulation, branded **Pactora**. It contains eight routed pages, a sidebar/header shell, reusable dashboard cards, custom CSS, and browser-storage-backed demo state.

The repository also contains a separate Python codebase with:

- a working `NegotiationOrchestrator`;
- a working Gemini service with JSON parsing, validation, retries, and a fallback model;
- root-level evaluator and concession prototypes;
- several placeholder backend modules, including a `main.py` that contains only a docstring.

The frontend and backend are **not connected**. There is no `fetch`, Axios, WebSocket, API base URL, FastAPI app object, route decorator, database, or authentication implementation in the repository.

### 1.2 Verified high-level facts

| Area | Finding | Evidence |
|---|---|---|
| Frontend framework | React 19.3.1 with Vite | `package.json:12-28`, `src/main.jsx:1-10` |
| Routing | React Router DOM 7.18.6, eight routes under one layout | `src/App.jsx:20-74` |
| Shared components | 5: Header, Sidebar, AgentCard, ScenarioCard, StatCard | `src/components/` |
| Pages | 8: Dashboard, ScenarioStudio, AgentConfiguration, SimulationMode, NegotiationArena, ResultsDashboard, StrategyComparison, LearningCenter | `src/pages/` |
| Frontend API calls | **None found** | no `fetch`, Axios, WebSocket, or API URL in `src/` |
| Frontend persistence | 3 `localStorage` keys and 3 `sessionStorage` keys | see §7 |
| Backend server | **No FastAPI app or HTTP routes** | `backend/main.py:1-5` |
| Backend implemented modules | `orchestrator.py`, `llm_service.py`, `config.py`; root `evaluator.py`, `concession.py` | see §6 |
| Backend placeholders | `agents.py`, `prompts.py`, `backend/evaluator.py`, `backend/concession.py`, `main.py` | see §6 |
| Database | **None** | no ORM, driver, schema, migration, or connection string |
| Authentication | **None** | no login, token, session, guard, or role check |
| Automated tests | 10 backend orchestrator tests pass; offline LLM script passes; no frontend tests | `backend/tests/test_orchestrator.py`, `backend/test_llm.py` |
| Build/test scripts | `dev`, `build`, `lint`, `preview`; no frontend `test` script | `package.json:6-10` |
| Deployment assets | No Dockerfile, compose file, CI workflow, or hosting config | repository scan |
| CSS size | `App.css` 4,890 lines; `SimulationMode.css` 768 lines; `index.css` 280 lines | file inspection |

### 1.3 Readiness assessment

| Dimension | Assessment |
|---|---|
| Visual/demo frontend | **Ready for a local demo.** All eight pages render; navigation, forms, local persistence, and the mock negotiation flow are present. |
| Real negotiation training | **Not ready.** The Arena uses canned text, ignores most user input beyond a numeric offer, and has no real AI agent loop. |
| Backend service | **Not ready.** The core Python logic exists, but there is no server, API contract, controller layer, or frontend client. |
| Multi-user/product use | **Not ready.** No database, authentication, authorization, tenant isolation, or deployment configuration. |
| Test confidence | **Partial.** The orchestrator has meaningful unit tests; the frontend and integration paths are untested. |
| Maintainability | **Mixed.** Clear page/component layout, but duplicated data, duplicate backend modules, and a very large duplicated CSS surface. |

### 1.4 Top findings

1. **The frontend is a local demo, not a connected application.** No HTTP client exists anywhere in `src/`.
2. **The scenario handoff is broken.** `ScenarioStudio` writes `active-negotiation-scenario`, but `SimulationMode` never reads it.
3. **“AI vs AI” is not autonomous.** The Arena still requires the user to type messages; it only changes the speaker label.
4. **The Arena's “maximum rounds” state contradicts its own UI.** The warning tells the user to accept, but the accept handler returns early and the button is disabled once the status is no longer “in progress.”
5. **The backend is not runnable as a service.** `backend/main.py` has no `app`, no routes, no middleware, and no schemas.
6. **The evaluator and orchestrator do not share an interface.** The root evaluator expects a numeric offer; the orchestrator calls `evaluator.evaluate(response_dict)`.
7. **Sensitive demo data is stored in plaintext browser storage.** Agent private information, limits, scenarios, and conversations are readable by any JavaScript on the origin.
8. **There is no database, auth, deployment, or CI/CD.** The README's future-enhancement list is not evidence that those features exist.
9. **The CSS is heavily duplicated.** `App.css` has two `:root` blocks, 24 media-query blocks, repeated selectors, and multiple theme layers.
10. **Several dependencies and assets are unused.** `framer-motion`, `recharts`, three `src/assets` files, and public SVGs are not referenced by application code.

### 1.5 Bottom line

This is a **well-presented frontend prototype with promising but disconnected Python building blocks**. It is suitable for demonstrating the intended user experience and for continuing development. It is not a functioning multi-agent negotiation service today. The most important next step is not adding more UI; it is deciding whether the product is a local demo or a real service, then either removing misleading controls or building the API/agent/data boundary deliberately.

---

## 2. Project Overview

### 2.1 Purpose

The README describes the project as an interactive platform for learning, practising, and analysing negotiation strategies through configurable scenarios and AI-agent simulation concepts. Its stated objectives include:

- interactive negotiation practice;
- demonstration of negotiation strategies;
- configurable scenarios;
- offer/counteroffer/agreement workflows;
- performance evaluation;
- structured learning.

**Verified:** the UI supports the visual shape of these goals. **Documented intent:** the README explicitly says the current version provides the frontend experience with demonstration data and simulated interactions, while live LLM-powered agents and backend integrations are planned. That statement is consistent with the code.

### 2.2 The intended user journey

The README documents this sequence:

```text
Dashboard
  → Scenario Studio
  → Agent Configuration
  → Simulation Mode
  → Negotiation Arena
  → Results Dashboard
  → Strategy Comparison
  → Learning Center
```

The sidebar exposes the same eight destinations (`src/components/Sidebar.jsx:11-20`), and `App.jsx` defines matching routes.

### 2.3 What actually works today

- All eight pages load under a shared `MainLayout`.
- Sidebar navigation works, including responsive open/close behavior.
- Header search filters the eight page names and navigates to them.
- Scenario Studio loads three templates, edits fields, adds/removes objectives and issues, saves a scenario to `localStorage`, and starts a handoff.
- Agent Configuration performs create/edit/delete against `localStorage` and shows a success message.
- Simulation Mode captures mode, scenario, selected agents, and round limit in `sessionStorage`, then offers a “Continue to Negotiation Arena” button.
- Negotiation Arena reads the simulation configuration, displays a local conversation, accepts a numeric offer, writes a result to `sessionStorage`, and links to Results.
- Results Dashboard reads the result/simulation and displays a report.
- Strategy Comparison displays static strategy metrics and tabs.
- Learning Center displays four lessons and persists completion indices.
- The Python orchestrator runs a buyer/seller/evaluator loop and has 10 passing tests.
- The Gemini service parses and validates JSON, retries, and has offline tests.

### 2.4 What does not work as a real system

- No page calls a backend.
- No page uses the configured agents from Agent Configuration.
- Scenario Studio's saved scenarios are never listed or read back.
- The Scenario Studio → Simulation Mode handoff is ignored.
- The Arena does not use Gemini, the orchestrator, the evaluator, or the concession module.
- The Results Dashboard does not calculate a score; it displays a stored demo score or a fallback.
- The Strategy Comparison is static sample data.
- There is no login, user account, database, server deployment, or API.
- The README's future items such as real-time multi-agent communication, replay, deadlock detection, and personalised coaching are not implemented.

### 2.5 Why the architecture looks this way

This is best understood as an **incremental student/team prototype**:

1. The initial commit established the frontend experience and demo data.
2. Later commits added the evaluator/concession prototype, the Gemini service, and the orchestrator with tests.
3. The backend modules were developed independently, with docstrings referring to “Member 2”, “Member 3”, “Member 4”, and “Member 5”.
4. No integration commit connected those modules to the React application.

That history is visible in Git:

```text
e9a3504 Initial commit: Multi-Agent Negotiation Training and Simulation Platform
cb3b50b Add negotiation evaluator and tests
85e4241 Implement Gemini LLM service
34ec0ae Implement negotiation orchestrator controller and tests
2bc60a6 Merge branch 'vishnu' into main
```

The README's “frontend now, backend later” framing is therefore consistent with the code, but the later backend work stopped short of a service boundary.

### 2.6 Verified vs. inferred vs. not discoverable

| Category | Items |
|---|---|
| **Verified** | Routes, components, storage keys, local demo behavior, Python modules, function signatures, tests, dependencies, absence of API/DB/auth/deployment files. |
| **Documented intent** | The README's product goals and future-enhancement list; backend docstrings describing expected interfaces; the desired buyer/seller/evaluator roles. |
| **Inferred** | The team intended to integrate the modules later; the UI was designed as a demo-first prototype; the Gemini service was meant to supply agent decisions. These are reasonable but not proven by a running integration. |
| **Not discoverable** | Production hosting, real user data, real Gemini account/model availability, intended database vendor, intended auth provider, deployment region, service-level objectives, and whether the project is coursework, a startup prototype, or a portfolio demo. |

### 2.7 Repository state

- **Tracked files:** 51.
- **Frontend source files:** 25 under `src/`.
- **Backend files:** 14 under `backend/`.
- **Current branch:** `main`.
- **Merge state:** `vishnu` was merged into `main`.
- **Working tree before report:** clean.
- **Generated/untracked local artifacts observed:** `backend/__pycache__`, `backend/tests/__pycache__`, `backend/.pytest_cache`; these are ignored by `backend/.gitignore`.
- **No actual `.env` file** was present at the root or in `backend/` at analysis time.

---

## 3. Technology Stack

### 3.1 Frontend

| Technology | Declared version / range | Lockfile resolution | Role | Evidence |
|---|---:|---:|---|---|
| React | `^19.3.1` | 19.3.1 | UI runtime | `package.json:16`, `package-lock.json` |
| React DOM | `^19.3.1` | 19.3.1 | Browser renderer | `package.json:17` |
| React Router DOM | `^7.18.6` | 7.18.6 | Client-side routing | `package.json:18` |
| Vite | `^8.3.6` | 8.3.8 | Dev server/build | `package.json:27`, `vite.config.js` |
| `@vitejs/plugin-react` | `^6.1.2` | 6.3.0 | React Fast Refresh/build plugin | `vite.config.js:2,6` |
| Tailwind CSS | `^4.3.5` | 4.3.5 | CSS framework import | `src/index.css:2` |
| `@tailwindcss/vite` | `^4.3.5` | 4.3.5 | Tailwind Vite plugin | `vite.config.js:3,6` |
| Lucide React | `^1.76.0` | 1.76.0 | Icon components | many page/component imports |
| Framer Motion | `^14.14.0` | 14.14.0 | **Not imported by application code** | dependency only |
| Recharts | `^3.11.0` | 3.11.0 | **Not imported by application code** | dependency only |
| Oxlint | `^1.90.0` | 1.94.0 | Lint script | `package.json:9`, `.oxlintrc.json` |
| `@types/react`, `@types/react-dom` | `^19.3.0` | not checked individually | Editor types; no TypeScript config exists | `package.json:23-24` |

**Language:** JavaScript/JSX, not TypeScript. No `tsconfig.json` exists.

**Styling:** mostly hand-written CSS classes in three stylesheets. Tailwind is imported at the top of `src/index.css`, but the source uses custom classes such as `dashboard`, `arena-page`, and `premium-sidebar`; no meaningful Tailwind utility-class usage was found in the page/component markup.

### 3.2 Backend

| Technology | Version | Role | Evidence |
|---|---:|---|---|
| Python | 3.11.9 in the analysis environment | Runtime | `python --version` |
| FastAPI | Unpinned | Declared dependency, **no app implemented** | `backend/requirements.txt:1` |
| Uvicorn | Unpinned (`uvicorn[standard]`) | Declared ASGI server, **no app to serve** | `backend/requirements.txt:2` |
| python-dotenv | Unpinned | Optional `.env` loading | `backend/config.py:4-8` |
| google-genai | Unpinned | Gemini client SDK | `backend/llm_service.py:39-44` |
| pytest | Unpinned | Test runner | `backend/requirements.txt:5` |
| Standard library | Python 3.11 | `dataclasses`, `enum`, `typing`, `copy`, `json`, `re`, `time`, `math`, `datetime` | backend/root modules |

**No backend web framework is instantiated.** `backend/main.py` is a five-line placeholder docstring. There is no `FastAPI()` call, `APIRouter`, middleware, `BaseModel`, or route decorator.

### 3.3 Tooling and package management

| Tool | Evidence | Notes |
|---|---|---|
| npm | `package.json`, `package-lock.json` | Lockfile version 3. |
| Node.js | `node --version` → v26.13.0 locally | No `engines` field; not pinned by the repository. |
| npm | `npm --version` → 11.5.1 locally | Not pinned by the repository. |
| Vite | `vite.config.js:5-7` | React + Tailwind plugins only. |
| Oxlint | `.oxlintrc.json` | React hooks and only-export-components rules. |
| pytest | `backend/tests/`, `backend/test_llm.py` | No `pytest.ini`, `pyproject.toml`, or test configuration. |
| Git | repository history | Branches `main`, `vishnu`, `member2-gemini`, `negotiation-evaluator`. |

### 3.4 Data and infrastructure

| Concern | Implementation |
|---|---|
| Database | **None.** |
| ORM/migrations | **None.** |
| Authentication provider | **None.** |
| API gateway/server | **None.** |
| Docker/containers | **None.** |
| CI/CD | **None.** |
| Hosting configuration | **None.** |
| Browser persistence | `localStorage` and `sessionStorage` only. |
| External AI service | Gemini via `google-genai`, reachable only from backend scripts/tests, not from the frontend. |

### 3.5 Entry points

| Entry point | Path | Behavior |
|---|---|---|
| Browser HTML | `index.html:17-19` | Mounts `#root`, loads `/src/main.jsx`. |
| React bootstrap | `src/main.jsx:1-10` | `ReactDOM.createRoot(...).render(<StrictMode><App/></StrictMode>)`. |
| React app/router | `src/App.jsx:18-75` | `BrowserRouter` + nested `MainLayout` route. |
| Backend demo script | `backend/run_orchestrator.py:1-54` | Mock buyer/seller/evaluator, runs orchestrator, prints result. |
| LLM offline/live script | `backend/test_llm.py:1-39` | Runs offline checks by default; `live` argument calls Gemini. |
| Orchestrator tests | `backend/tests/test_orchestrator.py` | 10 pytest tests. |
| Root prototype script | `test_negotiation.py:1-33` | Prints evaluator and concession examples; no assertions. |
| FastAPI entry | `backend/main.py` | **Does not exist as an app.** |

## 4. Complete Folder Structure

### 4.1 Tracked repository tree

```text
E:\Multiagent\
├── .gitignore
├── .oxlintrc.json
├── README.md
├── index.html
├── package.json
├── package-lock.json
├── vite.config.js
├── concession.py                         # root-level implemented prototype
├── evaluator.py                          # root-level implemented prototype
├── test_negotiation.py                   # root-level print demo, not pytest
│
├── backend/
│   ├── .env.example                      # GEMINI_API_KEY placeholder only
│   ├── .gitignore                        # ignores .env, venvs, caches
│   ├── agents.py                         # placeholder
│   ├── concession.py                     # placeholder
│   ├── config.py                         # env settings; implemented
│   ├── evaluator.py                      # placeholder
│   ├── llm_service.py                    # Gemini service; implemented
│   ├── main.py                           # placeholder docstring only
│   ├── orchestrator.py                   # negotiation controller; implemented
│   ├── prompts.py                        # placeholder
│   ├── requirements.txt
│   ├── run_orchestrator.py               # mock CLI demo
│   ├── test_llm.py                       # offline/live LLM script
│   └── tests/
│       └── test_orchestrator.py          # 10 pytest tests
│
├── public/
│   ├── favicon.svg                       # not linked from index.html
│   └── icons.svg                         # not referenced by application code
│
└── src/
    ├── App.css                           # 4,890-line custom stylesheet
    ├── App.jsx                           # router and route map
    ├── index.css                         # Tailwind import, globals, layout
    ├── main.jsx                          # React entry point
    ├── assets/
    │   ├── hero.png                      # not referenced
    │   ├── react.svg                     # not referenced
    │   └── vite.svg                      # not referenced
    ├── components/
    │   ├── AgentCard.jsx
    │   ├── Header.jsx
    │   ├── ScenarioCard.jsx
    │   ├── Sidebar.jsx
    │   └── StatCard.jsx
    ├── data/
    │   ├── agents.js                     # empty
    │   ├── mockResults.js                # empty
    │   └── scenarios.js                  # empty
    ├── layouts/
    │   └── MainLayout.jsx
    └── pages/
        ├── AgentConfiguration.jsx
        ├── Dashboard.jsx
        ├── LearningCenter.jsx
        ├── NegotiationArena.jsx
        ├── ResultsDashboard.jsx
        ├── ScenarioStudio.jsx
        ├── SimulationMode.css            # 768 lines
        ├── SimulationMode.jsx
        └── StrategyComparison.jsx
```

**Not tracked / not part of the source tree:** `node_modules` (absent), `dist` (absent), `.git`, `backend/__pycache__`, `backend/tests/__pycache__`, `backend/.pytest_cache`. The backend `.gitignore` excludes Python caches, virtual environments, and `.env`.

### 4.2 Important-file inventory

#### Root and tooling

| File | Purpose and responsibilities | Dependencies / interactions | Status |
|---|---|---|---|
| `README.md` | Product description, features, stack, local setup, future enhancements. | Documentation only; references GitHub repository URL. | Current for frontend; stale regarding backend modules and actual integration. |
| `index.html` | HTML shell, metadata, `#root`, module entry. | Loads `src/main.jsx`; no favicon link. | Working. |
| `package.json` | npm metadata, scripts, dependency ranges. | Used by npm/Vite/Oxlint. | Working. |
| `package-lock.json` | Lockfile v3 with resolved package versions. | npm install reproducibility. | Present; Node ecosystem only. |
| `vite.config.js` | Vite config with React and Tailwind plugins. | `@vitejs/plugin-react`, `@tailwindcss/vite`. | Working configuration; no aliases/proxy/server settings. |
| `.oxlintrc.json` | Oxlint plugins and two React rules. | `npm run lint`. | Present; no broader lint rules. |
| `.gitignore` | Ignores logs, `node_modules`, `dist`, editor files. | Git. | Does **not** ignore a root `.env`; backend has its own ignore. |
| `concession.py` | Root-level concession strategy implementation: `Strategy`, `ConcessionStrategy.suggest`. | Used only by `test_negotiation.py`; not imported by frontend/backend service. | Implemented prototype, not integrated. |
| `evaluator.py` | Root-level `NegotiationEvaluator`, `Decision`, `NegotiationStatus`, `OfferRecord`, `EvaluationResult`. | Used only by `test_negotiation.py`; interface does not match orchestrator's evaluator call. | Implemented prototype, not integrated. |
| `test_negotiation.py` | Prints evaluator and concession examples. | Imports root `evaluator` and `concession`. | Script, not a pytest suite; no assertions. |

#### Backend

| File | Purpose and responsibilities | Dependencies / interactions | Status |
|---|---|---|---|
| `backend/main.py` | Intended FastAPI application (“Member 5”). | No imports, no `app`, no routes. | **Placeholder only.** |
| `backend/config.py` | Loads `.env`; defines Gemini key/model/retry/timeout settings and `require_api_key()`. | `os`, optional `dotenv`; imported by `llm_service.py`. | Implemented. |
| `backend/llm_service.py` | Gemini client, raw call, retries/fallback, JSON parsing, validation, safe wrapper. | `google-genai`, `config`; imported by `test_llm.py` only. | Implemented; not integrated with orchestrator or API. |
| `backend/orchestrator.py` | Buyer/seller turn loop, action/decision normalization, evaluator integration, history, termination. | Standard library only; accepts arbitrary agent/evaluator objects. | Implemented and tested. |
| `backend/run_orchestrator.py` | Mock CLI demo of orchestrator. | Imports `orchestrator`; defines `MockBuyer`, `MockSeller`, `MockEvaluator`. | Working demo; not an API. |
| `backend/test_llm.py` | Offline parse/validate/retry checks; optional live Gemini call. | Imports `llm_service`; monkeypatches `call_gemini` offline. | Offline script passes; live not run. |
| `backend/tests/test_orchestrator.py` | 10 pytest tests covering agreement, max rounds, turn order, decision key, stepping, rejection, evaluator rejection, seller start, no evaluator, invalid configuration. | Imports top-level `orchestrator`. | Passing. |
| `backend/agents.py` | Intended buyer/seller agents. | Docstring only; no classes/functions. | **Placeholder.** |
| `backend/evaluator.py` | Intended counteroffer evaluator. | Docstring only. | **Placeholder.** |
| `backend/concession.py` | Intended concession strategies. | Docstring only. | **Placeholder.** |
| `backend/prompts.py` | Intended agent prompts/personas. | Docstring only. | **Placeholder.** |
| `backend/requirements.txt` | Python dependencies. | FastAPI, Uvicorn, dotenv, google-genai, pytest; all unpinned. | Present; some dependencies unused by current code. |
| `backend/.env.example` | Example environment file with only a Gemini key placeholder. | Copied to `.env` by a developer. | Present; no secret value. |
| `backend/.gitignore` | Ignores `.env`, virtualenvs, caches, bytecode. | Git. | Good local hygiene. |

#### Frontend entry, layout, and shared components

| File | Purpose and responsibilities | Dependencies / interactions | Status |
|---|---|---|---|
| `src/main.jsx` | React root render with `StrictMode`. | React, ReactDOM, `App.jsx`, `index.css`. | Working. |
| `src/App.jsx` | `BrowserRouter`, nested `MainLayout`, eight routes. | React Router, all page components, CSS. | Working; no `*`/404 route. |
| `src/layouts/MainLayout.jsx` | Sidebar/header shell, mobile breakpoint, backdrop, body scroll lock, route outlet. | `Sidebar`, `Header`, React Router. | Working. |
| `src/components/Sidebar.jsx` | Brand, eight nav links, help card, user mini-profile. | Lucide, React Router. | Working; hardcoded identity. |
| `src/components/Header.jsx` | Breadcrumb, search, settings/help/notifications/profile dropdowns. | Lucide, React Router. | Search works; several menu actions are dead. |
| `src/components/AgentCard.jsx` | Small agent profile card. | None beyond React. | Presentational; used only by Dashboard. |
| `src/components/ScenarioCard.jsx` | Scenario card with “Explore scenario” button. | Lucide. | Presentational; button has no handler. |
| `src/components/StatCard.jsx` | Dashboard metric card. | None beyond React. | Presentational; receives `icon`/`color` but ignores them. |

#### Pages, styles, data, assets

| File | Purpose and responsibilities | Dependencies / interactions | Status |
|---|---|---|---|
| `src/pages/Dashboard.jsx` | Welcome, hardcoded stats, scenarios, agents, quick start. | `StatCard`, `AgentCard`, `ScenarioCard`, router. | UI only; sample data. |
| `src/pages/ScenarioStudio.jsx` | Templates, scenario editor, objectives/issues, save to `localStorage`, start handoff. | React state, browser storage, Lucide. | Partially implemented; no saved-scenario list; handoff not consumed. |
| `src/pages/AgentConfiguration.jsx` | Agent CRUD, form, localStorage persistence, counters. | React state, browser storage, Lucide. | Partially implemented; not used by simulation. |
| `src/pages/SimulationMode.jsx` | Mode/scenario/agents/rounds configuration, session storage, demo success. | React state, router, `SimulationMode.css`. | Partially implemented; hardcoded choices; no engine. |
| `src/pages/NegotiationArena.jsx` | Chat UI, offer input, canned AI response, accept/reset, result persistence. | React state, router, sessionStorage. | UI only/demo; not real AI. |
| `src/pages/ResultsDashboard.jsx` | Result summary, score, skill bars, static feedback. | sessionStorage, router, Lucide. | UI only; static analytics. |
| `src/pages/StrategyComparison.jsx` | Static strategy dataset, metric tabs, winner, insight. | React state, Lucide. | UI only; static data. |
| `src/pages/LearningCenter.jsx` | Four lessons, active lesson, completion persistence, progress. | React state, localStorage, Lucide. | Fully implemented for local-only scope. |
| `src/pages/SimulationMode.css` | Page-specific simulation styles, 768 lines, responsive/reduced-motion rules. | Imported only by `SimulationMode.jsx`. | Working; adds to CSS fragmentation. |
| `src/App.css` | Main theme and all page/component styles, 4,890 lines. | Imported by `App.jsx`. | Working but heavily duplicated. |
| `src/index.css` | Tailwind import, global variables, shell/sidebar/header basics, responsive rules. | Imported by `main.jsx` and `App.jsx`. | Working; overlaps with `App.css`. |
| `src/data/agents.js` | Intended data module. | None. | **Empty file.** |
| `src/data/mockResults.js` | Intended data module. | None. | **Empty file.** |
| `src/data/scenarios.js` | Intended data module. | None. | **Empty file.** |
| `src/assets/hero.png` | Static asset. | Not referenced. | Unused. |
| `src/assets/react.svg` | Static asset. | Not referenced. | Unused. |
| `src/assets/vite.svg` | Static asset. | Not referenced. | Unused. |
| `public/favicon.svg` | Static favicon candidate. | Not linked from `index.html`. | Unused by current HTML. |
| `public/icons.svg` | Static icon sheet candidate. | Not referenced. | Unused. |

### 4.3 Empty, unused, duplicate, and missing items

| Category | Findings |
|---|---|
| **Empty files** | `src/data/agents.js`, `src/data/mockResults.js`, `src/data/scenarios.js` are zero-byte tracked files. |
| **Unused application assets** | `src/assets/hero.png`, `src/assets/react.svg`, `src/assets/vite.svg`; `public/favicon.svg` and `public/icons.svg` are not referenced in `index.html` or source. |
| **Unused dependencies** | `framer-motion` and `recharts` are declared but never imported. `@types/react`/`@types/react-dom` have no TypeScript compiler configuration. `fastapi`/`uvicorn` are declared but no app exists. |
| **Unused props / variables** | `StatCard` accepts `icon` and `color` but renders neither; `ScenarioStudio.loadTemplate` destructures `Icon` and `id` without using them; `Header` receives `sidebarOpen` from `MainLayout` but does not declare/use it. |
| **Duplicate implementations** | Root `evaluator.py` vs. placeholder `backend/evaluator.py`; root `concession.py` vs. placeholder `backend/concession.py`; scenario/agent data repeated in Dashboard, ScenarioStudio, SimulationMode, and AgentConfiguration instead of the empty `src/data` modules. |
| **Duplicate styling** | Two `:root` theme definitions (`src/index.css:4-29`, `src/App.css:10-43`); repeated selectors and multiple “premium”/“peach” theme layers; `App.css` has 24 `@media` blocks. |
| **Missing files** | No FastAPI app module, no API client, no DB config, no migrations, no auth module, no frontend tests, no CI workflow, no Dockerfile, no hosting config, no 404 route, no favicon link. |
| **Inconsistent naming** | Product name “Pactora” vs. repository/project name; “Admin” in Header vs. “New User” in Sidebar; `action` vs. `decision`; `surface` vs. `surface-secondary`/`surface-2`; “round” vs. “turn”; backend docstrings refer to team-member numbers. |

### 4.4 Generated and local-only artifacts

The following were observed locally but are not part of the tracked source:

- `backend/__pycache__/`
- `backend/tests/__pycache__/`
- `backend/.pytest_cache/`
- `node_modules` — absent
- `dist` — absent
- `.env` — absent at both root and `backend/`

No source or configuration file was modified during this analysis.

## 5. Frontend Architecture

### 5.1 Framework and bootstrap

**Verified:** the frontend is a client-rendered React single-page application built with Vite.

```text
index.html
  └── /src/main.jsx
        └── <React.StrictMode>
              └── <App />
                    └── <BrowserRouter>
                          └── <Routes>
                                └── <Route element={<MainLayout />}>
                                      ├── Dashboard            /
                                      ├── ScenarioStudio       /scenarios
                                      ├── AgentConfiguration   /agents
                                      ├── SimulationMode       /simulation
                                      ├── NegotiationArena     /arena
                                      ├── ResultsDashboard     /results
                                      ├── StrategyComparison   /comparison
                                      └── LearningCenter       /learning
```

`MainLayout` renders `<Outlet />` for the active page and wraps it with the sidebar, header, and mobile backdrop (`src/layouts/MainLayout.jsx:86-131`).

### 5.2 Route map

| Path | Component | Purpose | Data source |
|---|---|---|---|
| `/` | `Dashboard` | Overview, hardcoded metrics, scenario cards, agent cards, quick start. | Module-level constants. |
| `/scenarios` | `ScenarioStudio` | Template selection, scenario editing, save/start. | Local component state + `localStorage` + `sessionStorage`. |
| `/agents` | `AgentConfiguration` | Create/edit/delete agent profiles. | `localStorage` (`negotiation-agents`) + defaults. |
| `/simulation` | `SimulationMode` | Configure mode, scenario, agents, rounds. | Local state + `sessionStorage`. |
| `/arena` | `NegotiationArena` | Mock chat/offer/accept flow. | `sessionStorage` + local state + canned logic. |
| `/results` | `ResultsDashboard` | Display result summary and static analytics. | `sessionStorage` + fallback values. |
| `/comparison` | `StrategyComparison` | Compare three static strategy profiles. | Module-level static array. |
| `/learning` | `LearningCenter` | Read lessons and persist completion. | Module-level lessons + `localStorage`. |

There is **no catch-all route**. An unknown URL renders the layout shell with no page content rather than a 404 page.

### 5.3 Component relationship map

```mermaid
flowchart TB
  Main["src/main.jsx"] --> App["src/App.jsx"]
  App --> Router["BrowserRouter / Routes"]
  Router --> Layout["MainLayout"]
  Layout --> Sidebar["Sidebar"]
  Layout --> Header["Header"]
  Layout --> Outlet["Outlet"]

  Outlet --> Dashboard
  Outlet --> ScenarioStudio
  Outlet --> AgentConfiguration
  Outlet --> SimulationMode
  Outlet --> NegotiationArena
  Outlet --> ResultsDashboard
  Outlet --> StrategyComparison
  Outlet --> LearningCenter

  Dashboard --> StatCard
  Dashboard --> AgentCard
  Dashboard --> ScenarioCard

  ScenarioStudio --> LocalStorage1["localStorage: negotiation-scenarios"]
  ScenarioStudio --> SessionStorage1["sessionStorage: active-negotiation-scenario"]
  AgentConfiguration --> LocalStorage2["localStorage: negotiation-agents"]
  SimulationMode --> SessionStorage2["sessionStorage: active-negotiation-simulation"]
  NegotiationArena --> SessionStorage2
  NegotiationArena --> SessionStorage3["sessionStorage: negotiation-result"]
  ResultsDashboard --> SessionStorage2
  ResultsDashboard --> SessionStorage3
  LearningCenter --> LocalStorage3["localStorage: completed-lessons"]
```

### 5.4 State management

**Verified:** there is no global state library and no React Context provider.

| Mechanism | Usage |
|---|---|
| `useState` | Page-local form state, selected tabs, chat history, status, sidebar visibility, header dropdown state. |
| `useEffect` | `MainLayout` media-query listener, Escape handling, body overflow; `Header` outside-click and Escape handling. |
| `useMemo` | `ResultsDashboard` reads `sessionStorage` once per mount. |
| `useRef` | `Header` reference for outside-click detection. |
| `useNavigate` / `useLocation` | Page navigation and current-page breadcrumb. |
| `NavLink` | Sidebar active-link styling. |
| `localStorage` | Agent profiles, saved scenarios, lesson completion. |
| `sessionStorage` | Active simulation, scenario handoff, final result. |

There are no custom hooks, no reducers, no context providers, no service layer, and no data-fetching library. State is page-local and is lost on navigation unless explicitly written to browser storage.

### 5.5 Page behavior in detail

#### Dashboard (`src/pages/Dashboard.jsx`)

- Displays four hardcoded metrics: `24` simulations, `18` agreements, `03` agents, `02:35` average duration.
- Displays three hardcoded agent profiles and three hardcoded scenarios.
- “New Simulation,” “Start Practice,” “View all,” and “Manage” navigate to other pages.
- `ScenarioCard`'s “Explore scenario” button has no click handler (`src/components/ScenarioCard.jsx:13-15`).
- Footer explicitly says statistics and agent profiles are sample data (`Dashboard.jsx:180-182`).

#### Scenario Studio (`src/pages/ScenarioStudio.jsx`)

- Three templates: Salary Negotiation, Vendor Agreement, Workplace Conflict (`ScenarioStudio.jsx:14-54`).
- Editor fields: title, category, description, context, difficulty, constraints, objectives, issues.
- Objectives/issues can be added by button or Enter and removed individually.
- Save validates only non-empty title and context, appends a record to `localStorage` under `negotiation-scenarios`, and shows a “Saved” indicator (`ScenarioStudio.jsx:99-121`).
- It does not load or render previously saved scenarios. Repeated saves create new records with new `Date.now()` IDs.
- “Start Simulation” writes the current scenario to `sessionStorage` under `active-negotiation-scenario` and performs a **full-page navigation** via `window.location.href = "/simulation"` (`ScenarioStudio.jsx:123-135`).
- The template icon rendering uses a title-substring heuristic that never matches the actual titles, so all three template cards display the same 🤝 glyph even though distinct Lucide icons are imported (`ScenarioStudio.jsx:168`).

#### Agent Configuration (`src/pages/AgentConfiguration.jsx`)

- Loads `negotiation-agents` from `localStorage`; if absent or `null`, uses three built-in agents; parse errors fall back to defaults (`AgentConfiguration.jsx:77-86`).
- Create/edit/delete are local only. The form validates name, role, and goal, but not numeric ranges, min/max ordering, or personality values (`AgentConfiguration.jsx:109-126`).
- New IDs use `Date.now()`; editing preserves the original ID.
- Delete uses `window.confirm` and writes the filtered array.
- The overview counts total agents, distinct personality strings, and non-empty goals.
- “Private Information,” minimum, and maximum values are stored but never used by the simulation.
- This page's data is not read by `SimulationMode` or `NegotiationArena`.

#### Simulation Mode (`src/pages/SimulationMode.jsx`)

- Modes: `human` (“Human vs AI”) and `ai` (“AI vs AI”).
- Scenario options are hardcoded: Salary Negotiation, Vendor Agreement, Workplace Conflict.
- Agent options are hardcoded: Alex Morgan, Sarah Chen, James Wilson.
- Round limit is clamped to 1–15 in the UI.
- On start, it writes `{mode, scenario, rounds, agents, status: "running", startedAt, demo: true}` to `sessionStorage` under `active-negotiation-simulation` (`SimulationMode.jsx:40-62`).
- It does **not** read `active-negotiation-scenario`, so a scenario started from Scenario Studio is ignored.
- It does **not** read `negotiation-agents`, so configured agent profiles are ignored.
- In human mode, it does not require any AI agent to be selected; only AI-vs-AI mode checks for at least two.
- The success panel says the live engine will be connected later and provides a button to `/arena` (`SimulationMode.jsx:307-322`).

#### Negotiation Arena (`src/pages/NegotiationArena.jsx`)

- Reads the active simulation once on mount; falls back to `Salary Negotiation`, `human`, and 5 rounds.
- Maintains local `round`, `offer` (default 50000), `message`, `history`, and `status`.
- The AI response is a fixed sentence selected only by whether `Number(offer) >= 55000` (`NegotiationArena.jsx:55-62`). It does not inspect the scenario, selected agents, conversation, or message text.
- Each send appends a human message and one canned AI message; `round` increments by one per send, not by a full buyer+seller exchange (`NegotiationArena.jsx:44-76`).
- When the next round exceeds `maxRounds`, status becomes `Maximum rounds reached`.
- Accept writes a result with a hardcoded score of 85, `outcome: "Agreement reached"`, the current offer, and the conversation before the final system message (`NegotiationArena.jsx:78-108`).
- The “Maximum rounds reached” warning says “Accept an agreement or restart,” but `acceptAgreement` returns immediately unless status is `"Negotiation in progress"`, and the accept button is disabled when status is not in progress (`NegotiationArena.jsx:238-241, 276-283`).
- Restart resets local state and removes `negotiation-result`, but does not remove `active-negotiation-simulation`.
- “AI vs AI” still asks the user to type; only the human message speaker label changes to “Negotiator A.”
- There is no reject/breakdown action and no connection to the Python backend.

#### Results Dashboard (`src/pages/ResultsDashboard.jsx`)

- Reads `negotiation-result` and `active-negotiation-simulation` once via `useMemo`.
- Falls back to `Salary Negotiation`, `Demo report`, score `82`, and the simulation's round count.
- Displays four metrics: score, rounds, outcome, and “Demo” duration.
- Skill evaluation bars are fixed values: Communication 88, Strategic Thinking 80, Flexibility 75, Problem Solving 85 (`ResultsDashboard.jsx:97-110`).
- Feedback is a static list.
- It never calls an evaluation service; the disclaimer explicitly says the analytics are demonstration data (`ResultsDashboard.jsx:132-134`).

#### Strategy Comparison (`src/pages/StrategyComparison.jsx`)

- Three hardcoded strategies: Collaborative, Aggressive, Risk-Averse.
- Four metrics: agreement rate, communication, flexibility, satisfaction.
- Metric tabs recompute the “winner” and bar widths from the static array.
- Disclaimer says scores are illustrative, not actual simulation results (`StrategyComparison.jsx:146-148`).

#### Learning Center (`src/pages/LearningCenter.jsx`)

- Four lessons with title, category, level, duration, icon, content points, and tip.
- Active lesson is a numeric index.
- Completion is an array of numeric indices stored under `completed-lessons`.
- Progress is `completed.length / lessons.length`.
- There is no un-complete action and no backend sync.
- `JSON.parse(localStorage.getItem("completed-lessons") || "[]")` is not wrapped in `try/catch`; corrupt storage can crash the page (`LearningCenter.jsx:69-71`).
- Stored indices are positional, so changing lesson order would misattribute completion.

### 5.6 Styling system

| Stylesheet | Size | Responsibilities | Observations |
|---|---:|---|---|
| `src/index.css` | 280 lines | Tailwind import, global reset, body background, CSS variables, app shell, sidebar/header basics, responsive breakpoints. | Imports Tailwind; defines `--surface-secondary` while `App.css` defines `--surface-2`. |
| `src/App.css` | 4,890 lines / 88,857 bytes | Main theme, layout, sidebar/header “premium” styles, dashboard, scenario studio, learning, comparison, results, arena, simulation, agent configuration, animations, accessibility. | Two `:root` blocks, 24 `@media` blocks, 120 comment starts, many repeated selectors (`.app-shell` 4 times, `.agent-editor` 3 times, etc.). |
| `src/pages/SimulationMode.css` | 768 lines / 14,793 bytes | Simulation-specific “peach” theme, mode cards, agent selection, summary, responsive rules. | Four `@media` blocks; adds a second visual system for one page. |

**UI libraries:** Lucide React is used for icons. Framer Motion and Recharts are installed but not imported. There is no component library (Material UI, shadcn, etc.).

**Styling risks:** duplicate variable names, repeated declarations, `!important` overrides in `index.css` for sidebar behavior, and multiple page-specific themes. The large CSS surface increases bundle size and makes visual changes risky.

### 5.7 Forms and validation

- Controlled inputs and selects in Scenario Studio, Agent Configuration, Simulation Mode, and Arena.
- Scenario Studio: title and context required; alert on missing values.
- Agent Configuration: name, role, and goal required; no numeric validation; delete confirmation.
- Simulation Mode: AI-vs-AI requires at least two selected agents; human mode has no minimum; rounds clamped 1–15.
- Arena: message required; offer is numeric but not range-validated; accept does not require a minimum number of rounds.
- No form library, schema validator, error summary, or inline field-level validation exists.

### 5.8 API communication, authentication, loading, and error states

| Concern | Current state |
|---|---|
| API communication | **None.** No `fetch`, Axios, WebSocket, `EventSource`, API base URL, or `VITE_` variable in `src/`. |
| Authentication | **None.** No login page, token, cookie, guard, or user context. |
| Authorization | **None.** All routes are public. |
| Loading states | **None.** No asynchronous data requests. |
| Network error handling | **Not applicable** in the frontend because there are no network calls. |
| Error boundary | **None.** A render-time exception can blank the page. |
| Storage error handling | Partial: Agent Configuration catches JSON parse errors; Scenario Studio and Learning Center do not. |
| Route errors | No 404/catch-all route. |
| Form errors | Alerts, inline text, or disabled buttons; no validation library. |

### 5.9 Responsive design

- `MainLayout` uses `window.matchMedia("(max-width: 760px)")` to initialize mobile state and to open/close the sidebar on breakpoint changes (`MainLayout.jsx:8-39`).
- Mobile: sidebar is closed by default, a backdrop is shown, body scroll is locked while open, and navigation closes the sidebar (`MainLayout.jsx:51-84`).
- Escape closes the sidebar and header dropdowns.
- CSS breakpoints observed: 1100, 900, 850, 761 (min-width), 760, 700, 600, 480, 420 px, plus `prefers-reduced-motion`.
- The sidebar is fixed at 260px on desktop and `min(285px, 85vw)` at ≤760px (`src/index.css:119-145, 224-251`).
- Header search/breadcrumb behavior changes on small screens.
- Reduced-motion rules disable several emoji/entrance animations.
- No automated visual regression or device testing exists.

### 5.10 Accessibility observations

**Positive:**

- `index.html` has `lang="en"` and a viewport meta tag.
- Sidebar uses `aria-hidden`, `aria-label`, and tab-index management when closed.
- Header buttons have `aria-label` and `aria-expanded`.
- Stat emoji uses `role="img"` and an accessible label.
- Delete buttons include agent-specific labels.
- Form fields are wrapped in labels.
- Reduced-motion media queries are present.

**Gaps:**

- No focus trap or focus restoration when the mobile sidebar opens/closes.
- Header dropdowns are visually implemented but lack full menu semantics/keyboard navigation.
- Several interactive controls are dead (settings, help, profile actions, “Explore scenario,” sign out).
- Color contrast and screen-reader behavior were not formally tested.
- Blocking `alert`/`confirm` dialogs are used for validation and deletion.
- No skip-to-content link.

### 5.11 How a user interaction travels (current reality)

Example: “Start Simulation” in Simulation Mode:

1. User clicks the button.
2. `startSimulation()` validates AI-vs-AI agent count.
3. It builds a plain object in `SimulationMode.jsx`.
4. It writes the object to `sessionStorage` under `active-negotiation-simulation`.
5. It sets local `started=true` and renders a success panel.
6. User clicks “Continue to Negotiation Arena.”
7. React Router navigates to `/arena`.
8. `NegotiationArena` reads the session object and starts local state.
9. Sends and accepts are handled entirely in React; nothing is sent to a server.

**There is no step where the browser calls a backend.** The only backend execution paths are manual Python scripts/tests. This is the single most important architectural fact in the report.

## 6. Backend Architecture

### 6.1 Framework and service status

The repository declares FastAPI and Uvicorn, but **no web service is implemented**.

| Expected backend concern | Current reality | Evidence |
|---|---|---|
| ASGI application object | No `app = FastAPI(...)` | `backend/main.py:1-5` |
| HTTP routes | No `@app.get`, `@app.post`, or `APIRouter` | repository grep |
| Controllers | None | no route/controller files |
| Middleware | None | no middleware registration |
| Pydantic request/response models | None | no `BaseModel` usage |
| CORS | None | no CORS middleware |
| Authentication | None | no auth code |
| Database models/session | None | no ORM or driver |
| Background jobs | None | no queue/scheduler |
| Logging | None | no `logging` usage |
| Health check | None | no route |
| OpenAPI docs | Not available because no app exists | `main.py` |

`backend/main.py` is best read as an integration placeholder:

```python
"""
Member 5: FastAPI application.

Implement API endpoints and frontend integration here.
"""
```

It is not runnable with `uvicorn main:app`.

### 6.2 Implemented backend modules

#### `backend/orchestrator.py` — negotiation controller

**Status:** implemented, tested, not exposed through HTTP.

**Responsibilities:**

- Owns the negotiation loop.
- Alternates buyer/seller turns.
- Normalizes agent responses that use either `action` or `decision`.
- Supports `offer` as a number, string, list, or dictionary.
- Optionally calls an evaluator for each response.
- Records conversation history and evaluations.
- Tracks rounds, turns, current speaker, last offer, final offer, and status.
- Terminates on evaluator/agent acceptance, rejection, or the round limit.

**Public interface:**

| Method / property | Purpose |
|---|---|
| `__init__(buyer, seller, evaluator=None, max_rounds=10, starting_speaker="buyer")` | Validates agent/evaluator interfaces and round/speaker configuration. |
| `run_negotiation()` | Runs until terminal state; raises if already started. |
| `step()` / `run_turn()` | Executes exactly one turn; useful for incremental UI/API integration. |
| `get_result()` | Returns a JSON-serializable snapshot. |
| `get_conversation()` / `get_history()` | Returns a deep copy of history. |
| `is_finished` / `is_in_progress` | Status helpers. |
| `__repr__` | Debug representation. |

**Status values:** `NOT_STARTED`, `IN_PROGRESS`, `AGREEMENT_REACHED`, `NEGOTIATION_FAILED`, `MAX_ROUNDS_REACHED`.

**Result shape:**

```json
{
  "status": "AGREEMENT_REACHED",
  "current_round": 1,
  "max_rounds": 5,
  "current_speaker": null,
  "history": [
    {
      "round": 1,
      "speaker": "buyer",
      "message": "Buyer offers 40000",
      "offer": 40000,
      "action": "COUNTER"
    }
  ],
  "final_offer": 40000,
  "termination_reason": "Offer accepted",
  "last_speaker": "seller",
  "last_offer": 40000,
  "turns": 2,
  "rounds_completed": 0,
  "evaluations": [
    {
      "round": 1,
      "turn": 2,
      "speaker": "seller",
      "decision": "ACCEPT",
      "message": "Decision evaluated",
      "offer": 40000
    }
  ]
}
```

The example above is illustrative of the actual field names and a real `run_orchestrator.py` output; the exact values vary by agents/evaluator.

**Agent interface:**

```python
agent.respond(history) -> dict
```

Required keys: `action` or `decision`; optional `message`, `offer`, `counter_offer`. The orchestrator uppercases the action and accepts only `ACCEPT`, `COUNTER`, `REJECT`.

**Evaluator interface:**

```python
evaluator.evaluate(response_dict) -> dict | dataclass | object
```

The evaluator result must include `decision` (or `action`) and may include `message`, `offer`, `counter_offer`. The evaluator's decision controls termination; the agent's action is recorded in history but is not authoritative when an evaluator is present.

**Round semantics:**

- `current_round` starts at 1.
- A round is intended to be one buyer turn plus one seller turn.
- `rounds_completed` increments after every even-numbered turn in `_advance_turn`.
- Termination happens before `_advance_turn`, so a terminal second turn does not increment `rounds_completed`. This is an observable inconsistency (see §17).
- If `starting_speaker="seller"`, the same even-turn counting is used.

**Validation and exceptions:**

- `max_rounds` must be a positive non-boolean integer.
- Buyer/seller must expose callable `respond`.
- Evaluator, if provided, must expose callable `evaluate`.
- Starting speaker must be `buyer` or `seller`.
- Invalid agent/evaluator actions raise `ValueError`.
- Non-mapping agent responses raise `TypeError`.
- Running an already-started negotiation raises `RuntimeError`.
- Agent/evaluator exceptions are not caught; they propagate to the caller.

**Not implemented:** persistence, async execution, cancellation, timeouts, logging, metrics, retry policy for agent failures, or serialization of a resumable state.

#### `backend/llm_service.py` — Gemini integration

**Status:** implemented, offline-tested, not integrated with the orchestrator or any server.

**Public functions:**

| Function | Signature | Behavior |
|---|---|---|
| `call_gemini` | `(prompt, system_instruction=None, json_mode=True) -> str` | Creates a Gemini client lazily, requests JSON, retries primary and fallback models, returns raw text. |
| `parse_json` | `(text) -> dict` | Removes Markdown fences and extracts the first JSON object if necessary. |
| `validate_reply` | `(data) -> dict` | Enforces `decision` in `accept/counter/reject`, object `offer`, non-empty `message`; requires an offer for `counter`. |
| `get_agent_reply` | `(prompt, system_instruction=None) -> dict` | Calls Gemini, parses/validates, and retries with a correction prompt on invalid output. |
| `get_agent_reply_safe` | `(prompt, system_instruction=None) -> dict` | Catches `LLMError` and returns a fallback dict with an `error` field. |

**Agreed reply shape (documented and validated):**

```json
{
  "decision": "accept",
  "offer": {"price": 45000, "delivery_days": 30},
  "message": "I can accept those terms.",
  "reasoning": "The offer is within my target range."
}
```

**Retry behavior:**

- `call_gemini` iterates over `[GEMINI_MODEL, GEMINI_FALLBACK_MODEL]`.
- For each model, it attempts `MAX_RETRIES` times.
- It sleeps with exponential backoff between attempts.
- It immediately raises `LLMError` for errors whose text contains `"API key"` or `"PERMISSION_DENIED"`.
- `get_agent_reply` wraps this in another `MAX_RETRIES` loop for invalid JSON/shape.
- **Consequence:** with defaults (3 retries, two models), one logical agent reply can trigger up to 18 Gemini calls (3 outer validation attempts × 2 models × 3 transport attempts), plus sleeps. This is a latency/quota risk.
- `get_agent_reply_safe` returns `{"decision": "counter", "offer": {}, "message": "", "reasoning": "", "error": "..."}` on failure. That fallback violates the validator's own counter rule (counter requires a non-empty offer) and is not a valid negotiation move.

**Client construction:**

- `_get_client()` imports `google.genai` lazily, calls `config.require_api_key()`, and passes an HTTP timeout in milliseconds.
- The client is cached in a module-level `_client`.
- The API key is read from the server-side environment; it is not exposed to the frontend.

**Not implemented:** prompt templates, agent personas, token accounting, content safety filters, streaming, tool use, or structured function calling. `prompts.py` is a placeholder.

#### `backend/config.py` — settings

| Setting | Default | Notes |
|---|---|---|
| `GEMINI_API_KEY` | empty string | Required for live Gemini calls; `require_api_key()` raises if absent. |
| `GEMINI_MODEL` | `gemini-3.5-flash` | Default primary model; availability cannot be verified from the repository. |
| `GEMINI_FALLBACK_MODEL` | `gemini-2.5-flash` | Used after primary attempts. |
| `GEMINI_TEMPERATURE` | `0.7` | Float conversion at import time. |
| `GEMINI_MAX_RETRIES` | `3` | Transport attempts per model and outer validation attempts. |
| `GEMINI_RETRY_DELAY` | `2` | Seconds; doubles after each failed attempt. |
| `GEMINI_TIMEOUT` | `30` | Seconds; converted to milliseconds for the SDK. |
| `VALID_DECISIONS` | `("accept", "counter", "reject")` | Validation allow-list. |

`config.py` calls `load_dotenv()` without an explicit path, so the `.env` lookup depends on the process working directory. Running from the repository root will not necessarily load `backend/.env`; running from `backend/` is the reliable path unless variables are exported directly.

#### `backend/run_orchestrator.py` — mock CLI demo

Defines `MockBuyer`, `MockSeller`, and `MockEvaluator`, constructs `NegotiationOrchestrator(max_rounds=5)`, runs it, and prints status, rounds, final offer, reason, and history. Verified output:

```text
===== PACTORA NEGOTIATION RESULT =====
Status: AGREEMENT_REACHED
Rounds: 1
Final Offer: 40000
Reason: Offer accepted
```

This demonstrates the controller but is not a service entry point.

#### `backend/tests/test_orchestrator.py` — tests

Ten tests cover:

1. immediate agreement;
2. max-round termination;
3. turn order, round numbering, history snapshots, and final offer;
4. `decision` key and dictionary offer;
5. one-turn-at-a-time `step()`;
6. immediate rejection;
7. evaluator overriding an agent counter with rejection;
8. seller starting and accepting without an offer;
9. using the agent action when no evaluator is configured;
10. invalid action/configuration errors.

Verified: `10 passed in 0.03s`.

#### `backend/test_llm.py` — offline/live checks

Offline mode tests JSON parsing, validation failures, retry-on-invalid behavior with a monkeypatched `call_gemini`, and the safe fallback. Verified: `Offline tests passed`.

Live mode calls Gemini with a laptop-price negotiation prompt. It was **not run** because no API key is present in the repository and live external calls were not part of the analysis.

### 6.3 Root-level prototypes

#### `evaluator.py`

Implements:

- `Decision` enum: `ACCEPT`, `COUNTER`, `REJECT`.
- `NegotiationStatus`: `OPEN`, `AGREEMENT`, `BREAKDOWN`.
- `OfferRecord` dataclass.
- `EvaluationResult` dataclass with `to_dict()`.
- `NegotiationEvaluator` with numeric range validation, target, max rounds, absolute bounds, optional concession step, history, counters, summary, and close.

**Important integration mismatch:** `NegotiationEvaluator.evaluate()` accepts a numeric offer (`offer: Number`) and returns an `EvaluationResult`. The orchestrator calls `evaluator.evaluate(dict(response))`. Passing the root evaluator directly to the orchestrator will not work without an adapter.

#### `concession.py`

Implements:

- `Strategy` enum: `LINEAR`, `GRADUAL`, `FIRM`.
- `ConcessionStrategy` dataclass with role/range/target validation.
- `suggest(incoming_offer, round_number) -> float | None` using different concession fractions.
- Returns `None` when the offer is already acceptable or the round limit is reached.

It is a standalone prototype; the orchestrator has no concession strategy hook.

#### `test_negotiation.py`

A print-only demo of the root evaluator and concession strategy. It has no assertions and is not a pytest test module. Verified output:

```text
---- Evaluator Test ----
Decision: COUNTER
Counter offer: 800.0
Status: OPEN

---- Concession Test ----
Suggested counteroffer: 775.0
```

### 6.4 Placeholder modules

| File | Content | Consequence |
|---|---|---|
| `backend/agents.py` | Docstring describing `agent.respond(history) -> {message, offer, action}`. | No buyer/seller agent exists. |
| `backend/prompts.py` | Docstring asking for personas/goals/constraints. | No prompts exist. |
| `backend/evaluator.py` | Docstring describing `evaluator.evaluate(response) -> {decision, message, offer}`. | No backend evaluator exists; root evaluator is separate. |
| `backend/concession.py` | Docstring asking for concession calculations. | No backend concession implementation; root module is separate. |
| `backend/main.py` | Docstring asking for FastAPI endpoints. | No service exists. |

### 6.5 Backend architecture diagram

```mermaid
flowchart TB
  subgraph Implemented["Implemented Python code"]
    RO["run_orchestrator.py"]
    ORCH["orchestrator.py"]
    MOCK["Mock buyer / seller / evaluator"]
    LLM["llm_service.py"]
    CFG["config.py"]
    PARSER["parse_json / validate_reply"]
    TEST["test_llm.py"]
  end

  subgraph Placeholders["Placeholders / not wired"]
    MAIN["main.py (no app)"]
    AGENTS["agents.py"]
    PROMPTS["prompts.py"]
    BEVAL["backend/evaluator.py"]
    BCONC["backend/concession.py"]
  end

  subgraph Prototypes["Root-level prototypes"]
    REVAL["evaluator.py"]
    RCONC["concession.py"]
    RTEST["test_negotiation.py"]
  end

  GEMINI["Gemini API"]

  RO --> ORCH
  RO --> MOCK
  ORCH --> MOCK
  TEST --> LLM
  LLM --> CFG
  LLM --> PARSER
  LLM --> GEMINI

  ORCH -.->|"not integrated"| LLM
  MAIN -.->|"no routes / no app"| ORCH
  AGENTS -.->|"not implemented"| ORCH
  PROMPTS -.->|"not implemented"| LLM
  ORCH -.->|"interface mismatch"| REVAL
  ORCH -.->|"no hook"| RCONC
  RTEST --> REVAL
  RTEST --> RCONC

  style MAIN fill:#3a1f2f,stroke:#ff657a,color:#fff
  style AGENTS fill:#3a1f2f,stroke:#ff657a,color:#fff
  style PROMPTS fill:#3a1f2f,stroke:#ff657a,color:#fff
  style BEVAL fill:#3a1f2f,stroke:#ff657a,color:#fff
  style BCONC fill:#3a1f2f,stroke:#ff657a,color:#fff
```

### 6.6 Backend request lifecycle

There is no HTTP request lifecycle. The only executable lifecycles are:

1. **CLI orchestrator demo:** `python run_orchestrator.py` → mock agents/evaluator → orchestrator loop → printed result.
2. **LLM script:** `python test_llm.py` → offline checks, or `python test_llm.py live` → Gemini call.
3. **Unit tests:** pytest → `NegotiationOrchestrator` with scripted mocks.

No frontend request reaches any of these paths.

## 7. Database Architecture

### 7.1 Database status

**Verified: there is no database.**

| Database concern | Finding |
|---|---|
| Database engine | None. No SQLite, PostgreSQL, MySQL, MongoDB, or other driver. |
| Connection string | None. |
| ORM / query builder | None. No SQLAlchemy, Prisma, Sequelize, Mongoose, or equivalent. |
| Schema/models | None. |
| Tables/collections | None. |
| Primary/foreign keys | None. |
| Indexes/constraints | None. |
| Migrations | None. |
| Seed data | None. |
| CRUD through a server | None. |
| Hosting | None. |
| Transactions | None. |

The application's only persistence is the browser's `localStorage` and `sessionStorage`. Those APIs are key/value string stores, not a relational database. Calling them a “database” would be misleading.

### 7.2 Browser storage keys

| Key | Storage | Writer | Reader(s) | Payload shape | Lifecycle |
|---|---|---|---|---|---|
| `negotiation-agents` | `localStorage` | `AgentConfiguration.saveAgents` | `AgentConfiguration` initial state only | Array of agent objects: `id`, `name`, `role`, `personality`, `goal`, `minimum`, `maximum`, `information`, `communication` | Persists until cleared; overwritten on every create/edit/delete. |
| `negotiation-scenarios` | `localStorage` | `ScenarioStudio.saveScenario` | **No reader found** | Array of scenario records: `id` (`scenario-<timestamp>`), `createdAt`, `title`, `category`, `description`, `context`, `objectives[]`, `issues[]`, `constraints`, `difficulty` | Persists; each save appends a new record. No list/edit/delete UI. |
| `completed-lessons` | `localStorage` | `LearningCenter.markComplete` | `LearningCenter` initial state | Array of numeric lesson indices (for example `[0, 2]`) | Persists; only appends; no un-complete. |
| `active-negotiation-simulation` | `sessionStorage` | `SimulationMode.startSimulation` | `NegotiationArena` initial state; `ResultsDashboard` | Object: `mode` (`human`/`ai`), `scenario`, `rounds` (number), `agents[]`, `status` (`"running"`), `startedAt` (ISO string), `demo` (`true`) | Per-tab session; not removed by Arena reset. |
| `active-negotiation-scenario` | `sessionStorage` | `ScenarioStudio.startSimulation` | **No reader found** | Object: scenario editor fields (title, category, description, context, objectives, issues, constraints, difficulty) | Per-tab session; overwritten on each start; ignored by Simulation Mode. |
| `negotiation-result` | `sessionStorage` | `NegotiationArena.acceptAgreement` | `ResultsDashboard` | Object: `scenario`, `outcome` (`"Agreement reached"`), `score` (85), `rounds`, `mode`, `completedAt` (ISO), `finalOffer` (number), `conversation[]`, `demo` (`true`) | Per-tab session; removed by Arena reset. |

### 7.3 Storage model diagram

```mermaid
flowchart LR
  subgraph LS["localStorage — persistent per origin"]
    AG["negotiation-agents<br/>array of agent profiles"]
    SC["negotiation-scenarios<br/>array of saved scenarios"]
    CL["completed-lessons<br/>array of numeric indices"]
  end

  subgraph SS["sessionStorage — per tab"]
    SIM["active-negotiation-simulation<br/>mode, scenario, rounds, agents, status, startedAt, demo"]
    ACT["active-negotiation-scenario<br/>scenario editor fields"]
    RES["negotiation-result<br/>scenario, outcome, score, rounds, mode, completedAt, finalOffer, conversation, demo"]
  end

  AC["AgentConfiguration"] -->|write / read| AG
  ST["ScenarioStudio"] -->|write| SC
  ST -->|write| ACT
  LC["LearningCenter"] -->|write / read| CL
  SM["SimulationMode"] -->|write| SIM
  AR["NegotiationArena"] -->|read| SIM
  AR -->|write / remove| RES
  RD["ResultsDashboard"] -->|read| SIM
  RD -->|read| RES

  ACT -.->|"not consumed"| SM
  SC -.->|"no UI reader"| ST
```

### 7.4 How data is created, read, updated, and deleted

| Entity | Create | Read | Update | Delete |
|---|---|---|---|---|
| Agent profile | Form submit → new array with `Date.now()` ID → `localStorage.setItem` | Initial mount → `localStorage.getItem` → `JSON.parse` | Edit → replace matching ID → write whole array | Delete → filter array → write; `window.confirm` first |
| Scenario | Template/editor → save → append with `scenario-<timestamp>` and `createdAt` → write | **Not read back** | **Not implemented** | **Not implemented** |
| Lesson completion | Mark complete → append index → write | Initial mount → parse array | **Not implemented** (no un-complete) | **Not implemented** (only manual browser clear) |
| Simulation config | Start Simulation → write object | Arena mount and Results mount | Not updated after start | Not removed on reset |
| Scenario handoff | Start Simulation → write current editor object | **Not read** | Overwritten on next start | Not removed |
| Negotiation result | Accept Agreement → write object | Results mount | Overwritten on next accept | Removed by Arena reset |

### 7.5 Data integrity and relationships

- No primary keys, foreign keys, indexes, uniqueness constraints, or referential integrity exist.
- IDs are generated with `Date.now()` or a timestamp string; collisions are unlikely but not guaranteed.
- The same agent names and scenario titles are duplicated as hardcoded constants in multiple pages, so there is no single source of truth.
- Stored JSON is trusted on read. `AgentConfiguration` catches parse errors but does not validate object shape; `ScenarioStudio` and `LearningCenter` do not catch parse errors at all.
- There is no schema version, migration path, or compatibility handling.
- There is no cross-tab synchronization (`storage` events are not used).
- There is no quota handling or storage-full error handling.
- No server-side data exists, so there is no multi-user consistency, concurrency control, or backup.

### 7.6 ER diagram applicability

A true database ER diagram is **not applicable** because no database schema exists. The storage diagram above is the accurate replacement. It must not be interpreted as a relational design: the browser keys are independent JSON blobs, not tables with keys or relationships.

### 7.7 Privacy and retention

- `localStorage` persists until the user or browser clears it.
- `sessionStorage` is scoped to the tab and generally cleared when the tab closes.
- Agent “Private Information,” minimum/maximum limits, scenarios, and conversations are stored in plaintext.
- Any JavaScript running on the same origin can read these values.
- There is no encryption, access control, or user account boundary.
- There is no server-side retention policy because there is no server.

---

## 8. API Documentation

### 8.1 HTTP API: none implemented

**Verified: the repository contains zero HTTP endpoints.**

Evidence:

- `backend/main.py` contains only a docstring; there is no `FastAPI()` object.
- No `@app.get`, `@app.post`, `@app.put`, `@app.delete`, `@app.patch`, or `APIRouter` decorators exist.
- No request/response Pydantic models exist.
- No CORS middleware exists.
- No frontend `fetch`, Axios, WebSocket, or API base URL exists.
- There is no OpenAPI schema or `/docs` endpoint because no app is instantiated.

| Method | Path | Purpose | Request | Response | Auth | Controller/service | DB operation |
|---|---|---|---|---|---|---|---|
| — | — | **No endpoints exist** | — | — | — | — | — |

Do not assume endpoints such as `/api/negotiate`, `/api/agents`, `/api/scenarios`, or `/api/results`; they are not present.

### 8.2 Internal Python interfaces (not HTTP APIs)

These are callable functions/classes, not network endpoints. They are documented because they are the closest thing to an API contract in the repository.

| Interface | Signature | Input | Output | Current caller(s) | Status |
|---|---|---|---|---|---|
| Orchestrator constructor | `NegotiationOrchestrator(buyer, seller, evaluator=None, max_rounds=10, starting_speaker="buyer")` | Agent objects with `respond(history)`; optional evaluator with `evaluate(response)` | Instance | `run_orchestrator.py`, tests | Implemented |
| Run negotiation | `run_negotiation() -> dict` | None | Result snapshot | `run_orchestrator.py`, tests | Implemented |
| Step negotiation | `step() -> dict` / `run_turn() -> dict` | None | Updated snapshot | Tests; no UI/API | Implemented |
| Read result | `get_result() -> dict` | None | Snapshot with status/history/evaluations | Tests/consumers | Implemented |
| Gemini reply | `get_agent_reply(prompt, system_instruction=None) -> dict` | Prompt text; optional system instruction | Validated `{decision, offer, message, reasoning}` | `test_llm.py` only | Implemented; not integrated |
| Safe Gemini reply | `get_agent_reply_safe(prompt, system_instruction=None) -> dict` | Same | Valid reply or fallback with `error` | `test_llm.py` only | Implemented; fallback contract issue |
| Raw Gemini call | `call_gemini(prompt, system_instruction=None, json_mode=True) -> str` | Prompt/config | Raw text | `get_agent_reply` | Implemented |
| Parse JSON | `parse_json(text) -> dict` | Model text | Dict or `LLMError` | `get_agent_reply` | Implemented |
| Validate reply | `validate_reply(data) -> dict` | Parsed dict | Cleaned dict or `LLMError` | `get_agent_reply` | Implemented |
| Root evaluator | `NegotiationEvaluator.evaluate(offer: Number) -> EvaluationResult` | Numeric offer | Decision/status/counter/reason | `test_negotiation.py` only | Implemented; incompatible with orchestrator call shape |
| Concession suggestion | `ConcessionStrategy.suggest(incoming_offer, round_number) -> float | None` | Numeric offer, round | Counter amount or `None` | `test_negotiation.py` only | Implemented; not integrated |

### 8.3 Orchestrator result structure

The orchestrator returns a JSON-serializable dictionary with:

| Field | Type | Meaning |
|---|---|---|
| `status` | string | One of the five status constants. |
| `current_round` | integer | Current round number. |
| `max_rounds` | integer | Configured limit. |
| `current_speaker` | string or null | Next speaker, or null when finished. |
| `history` | array | `{round, speaker, message, offer, action}` entries. |
| `final_offer` | any | Accepted offer or null. |
| `termination_reason` | string or null | Human-readable reason. |
| `last_speaker` | string or null | Most recent speaker. |
| `last_offer` | any | Most recent non-empty offer. |
| `turns` | integer | Number of recorded turns. |
| `rounds_completed` | integer | Incremented only through `_advance_turn`; may undercount terminal rounds. |
| `evaluations` | array | `{round, turn, speaker, decision, message, offer}` entries. |

### 8.4 LLM reply structure

| Field | Type | Required by validator | Notes |
|---|---|---|---|
| `decision` | string | Yes | Lowercased; must be `accept`, `counter`, or `reject`. |
| `offer` | object | Yes as a field; may be empty for accept/reject | Must be a dict; must be non-empty for `counter`. |
| `message` | string | Yes | Must be non-empty. |
| `reasoning` | string | No | Defaults to empty string. |

### 8.5 API error behavior

- No HTTP status codes exist because there is no HTTP API.
- Orchestrator errors are Python exceptions (`ValueError`, `TypeError`, `RuntimeError`).
- LLM errors are `LLMError`; `get_agent_reply_safe` converts them into a fallback dict.
- There is no standard error envelope, request ID, retry-after header, or problem-details format.
- The frontend has no API error handling because it makes no API calls.

### 8.6 API documentation conclusion

The project has **internal Python logic**, not an API. The absence is not a documentation gap; it is an implementation gap. The README's future backend integration is consistent with this finding.

## 9. Authentication and Authorization

### 9.1 Status

**Verified: authentication and authorization are not implemented.**

| Mechanism | Present? | Evidence |
|---|---|---|
| Login page | No | No login/signup route or component. |
| Password handling | No | No password fields, hashing, or auth library. |
| Session/token | No | No JWT, cookie, bearer token, or session API. |
| Auth context/provider | No | No React Context, no auth hook. |
| Route guards | No | All eight routes render without a check. |
| Role-based access | No | No roles/permissions model. |
| Backend auth middleware | No | No FastAPI app or middleware. |
| User database | No | No database. |
| Logout | No | Header “Sign Out” only closes the dropdown. |
| Account settings | No | Header items are non-functional. |

### 9.2 What the UI shows

- Header: a hardcoded profile button labeled `Admin` / `Workspace Owner`, avatar `VP`, and a “Sign Out” menu item (`Header.jsx:161-175, 305-348`).
- Sidebar: a hardcoded `New User` / `Student Workspace` identity (`Sidebar.jsx:129-144`).
- These are visual placeholders, not an identity system. They are inconsistent with each other.
- The “Settings,” “Help,” “My Profile,” “Account Settings,” and “Sign Out” menu items either close the panel or do nothing.

### 9.3 Current access flow

```mermaid
flowchart LR
  U["Any user"] --> R["Any route: /, /scenarios, /agents, /simulation, /arena, /results, /comparison, /learning"]
  R --> SPA["React SPA renders"]
  SPA --> UI["Hardcoded Admin / New User UI"]
  SPA -.->|"no login, token, cookie, guard, or role check"| NONE["No authentication or authorization service"]
```

### 9.4 Security implications

- The app is effectively a single-user local demo. This is acceptable only if that is the explicit product scope.
- If deployed as-is, every route and every local data store would be accessible to anyone who can load the origin.
- There is no server-side trust boundary; all data is client-controlled.
- Any future multi-user version needs authentication, authorization, server-side ownership checks, and a database before storing real user information.
- Do not describe the current UI as “logged in” or “secure”; it is not.

---

## 10. Application Data Flow

### 10.1 Flow overview

| Workflow | Trigger | Frontend path | Backend path | Persistence |
|---|---|---|---|---|
| Scenario authoring | Scenario Studio save | Local state → `localStorage` | None | `negotiation-scenarios` |
| Scenario handoff | Scenario Studio start | `sessionStorage` → full page reload | None | `active-negotiation-scenario` |
| Simulation setup | Simulation Mode start | Local state → `sessionStorage` | None | `active-negotiation-simulation` |
| Negotiation demo | Arena send/accept | Local state → `sessionStorage` | None | `negotiation-result` |
| Results review | Results page mount | Read `sessionStorage` | None | None |
| Agent configuration | Agent Configuration save | Local state → `localStorage` | None | `negotiation-agents` |
| Learning progress | Learning Center complete | Local state → `localStorage` | None | `completed-lessons` |
| Backend demo | `run_orchestrator.py` | None | Orchestrator + mocks | None (printed only) |
| Gemini call | `test_llm.py live` or future caller | None | LLM service → Gemini | None |

### 10.2 Scenario-to-arena flow (with the broken handoff)

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant SS as ScenarioStudio
  participant LS as localStorage
  participant SES as sessionStorage
  participant B as Browser
  participant SM as SimulationMode
  participant AR as NegotiationArena

  U->>SS: Select template / edit fields
  U->>SS: Click Save Scenario
  SS->>LS: setItem("negotiation-scenarios", array + record)
  SS-->>U: Show "Saved"
  U->>SS: Click Start Simulation
  SS->>SES: setItem("active-negotiation-scenario", scenario)
  SS->>B: window.location.href = "/simulation"
  B->>SM: Load Simulation Mode
  Note over SM: Does not read active-negotiation-scenario
  SM-->>U: Shows hardcoded defaults
  U->>SM: Choose mode/scenario/agents/rounds
  SM->>SES: setItem("active-negotiation-simulation", config)
  SM-->>U: Success panel
  U->>SM: Continue to Negotiation Arena
  SM->>AR: React Router navigate("/arena")
  AR->>SES: getItem("active-negotiation-simulation")
  AR-->>U: Local mock negotiation UI
```

**Break point:** step 9–10. The scenario stored by Scenario Studio is never consumed. The full-page reload also discards React state, although `sessionStorage` survives.

### 10.3 Arena-to-results flow

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant AR as NegotiationArena
  participant SES as sessionStorage
  participant RD as ResultsDashboard

  U->>AR: Type message and click Send
  AR->>AR: Append human message + canned AI message
  AR->>AR: Increment round by one
  alt round > maxRounds
    AR->>AR: status = "Maximum rounds reached"
  end
  U->>AR: Click Accept Agreement (only if status is in progress)
  AR->>AR: Build result with score 85
  AR->>SES: setItem("negotiation-result", result)
  AR->>AR: status = "Agreement reached"
  AR-->>U: Success message
  U->>AR: Click View Results
  AR->>RD: navigate("/results")
  RD->>SES: Read result and simulation
  RD-->>U: Render metrics and static skill bars
```

**Break point:** after the round limit, the accept action is blocked by the same status check that displays the warning. The only way forward is Restart; the UI text suggests otherwise.

### 10.4 Backend orchestrator flow

```mermaid
sequenceDiagram
  autonumber
  participant S as run_orchestrator.py
  participant O as NegotiationOrchestrator
  participant B as Buyer mock
  participant E as Seller mock
  participant V as Evaluator mock

  S->>O: run_negotiation()
  O->>O: _start(), status=IN_PROGRESS, round=1
  O->>B: respond(history)
  B-->>O: {message, offer, action=COUNTER}
  O->>V: evaluate(response)
  V-->>O: {decision=COUNTER, message, offer}
  O->>O: record history/evaluation, advance to seller
  O->>E: respond(history)
  E-->>O: {message, offer, action=ACCEPT}
  O->>V: evaluate(response)
  V-->>O: {decision=ACCEPT, message, offer}
  O->>O: status=AGREEMENT_REACHED, final_offer
  O-->>S: result snapshot
  S-->>S: print status, rounds, final offer, history
```

This is a CLI-only flow. No browser request invokes it.

### 10.5 Gemini service flow

```mermaid
sequenceDiagram
  autonumber
  participant C as Caller (test_llm.py or future code)
  participant L as llm_service
  participant CFG as config
  participant G as Gemini API

  C->>L: get_agent_reply(prompt, system_instruction)
  L->>CFG: require_api_key()
  alt key missing
    CFG-->>L: RuntimeError
    L-->>C: LLMError / safe fallback
  else key present
    L->>G: generate_content(model, prompt, JSON mode)
    G-->>L: raw text
    L->>L: parse_json + validate_reply
    alt valid
      L-->>C: checked dict
    else invalid
      L->>G: retry with correction prompt
      G-->>L: raw text
      L->>L: parse/validate again
      L-->>C: checked dict or LLMError
    end
  end
```

**Not connected:** no React component, orchestrator, or FastAPI route calls this service.

### 10.6 Agent configuration flow

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant AC as AgentConfiguration
  participant LS as localStorage
  participant SM as SimulationMode

  U->>AC: Create/edit/delete agent
  AC->>LS: setItem("negotiation-agents", updated array)
  AC-->>U: "Agent configuration saved successfully."
  U->>SM: Open Simulation Mode
  Note over SM: Uses hardcoded agent names; does not read negotiation-agents
  SM-->>U: Alex Morgan / Sarah Chen / James Wilson
```

**Break point:** configured profiles never affect simulation participants or prompts.

### 10.7 Learning flow

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant LC as LearningCenter
  participant LS as localStorage

  U->>LC: Open Learning Center
  LC->>LS: getItem("completed-lessons")
  LS-->>LC: array of indices or "[]"
  U->>LC: Select lesson
  U->>LC: Mark as Completed
  LC->>LS: setItem("completed-lessons", updated indices)
  LC-->>U: Update progress bar
```

### 10.8 End-to-end data ownership

| Data | Owner | Server-visible? | Survives reload? | Survives tab close? |
|---|---|---|---|---|
| Agent profiles | Browser `localStorage` | No | Yes | Yes |
| Saved scenarios | Browser `localStorage` | No | Yes | Yes |
| Lesson completion | Browser `localStorage` | No | Yes | Yes |
| Active simulation | Browser `sessionStorage` | No | Yes | No (typically) |
| Scenario handoff | Browser `sessionStorage` | No | Yes | No (typically) |
| Negotiation result | Browser `sessionStorage` | No | Yes | No (typically) |
| Orchestrator history | Python process memory | No | No | No |
| Gemini responses | Python process memory | No | No | No |

**Conclusion:** there is no application data flow from UI to backend. The only data flow is browser-local UI state plus separate manual Python execution.

---

## 11. Feature Inventory

### 11.1 Feature status table

| Feature | Status | Evidence | Explanation |
|---|---|---|---|
| Dashboard | **UI only** | `Dashboard.jsx:19-54, 180-182` | Hardcoded metrics, agents, scenarios; sample-data note. |
| Scenario templates and editor | **Partially implemented** | `ScenarioStudio.jsx:14-135` | Templates, fields, objectives/issues, save and start exist; saved scenarios are not listed/edited/deleted. |
| Scenario persistence | **Partially implemented** | `ScenarioStudio.jsx:99-121` | Writes to `localStorage`; no read path. |
| Scenario → simulation handoff | **Broken** | `ScenarioStudio.jsx:123-135`; `SimulationMode.jsx:13-17` | Writes `active-negotiation-scenario`; Simulation Mode never reads it. |
| Agent CRUD | **Partially implemented** | `AgentConfiguration.jsx:77-158` | Create/edit/delete in `localStorage`; not connected to simulation or backend. |
| Agent validation | **Partially implemented** | `AgentConfiguration.jsx:109-126` | Name/role/goal only; min/max not validated. |
| Simulation configuration | **Partially implemented** | `SimulationMode.jsx:10-62` | Captures mode/scenario/agents/rounds; hardcoded choices; no engine. |
| Human vs AI simulation | **UI only / broken** | `SimulationMode.jsx:118-127`; `NegotiationArena.jsx:44-76` | Human types; canned AI response; no real agent. |
| AI vs AI simulation | **Broken** | `NegotiationArena.jsx:50, 55-62` | User still sends messages; only speaker label changes; no autonomous loop. |
| Negotiation Arena chat | **UI only** | `NegotiationArena.jsx:30-76` | Local history; no backend/AI. |
| Offer management | **UI only** | `NegotiationArena.jsx:27, 258-269` | Numeric offer input; not parsed from messages; no counteroffer model. |
| Accept agreement | **UI only** | `NegotiationArena.jsx:78-108` | Hardcoded score; local result. |
| Reject/breakdown | **Not implemented** | no code path | No reject action or failure result. |
| Maximum-round handling | **Broken/uncertain** | `NegotiationArena.jsx:67-72, 238-241, 276-283` | Status blocks the accept action while warning suggests accepting. |
| Results summary | **UI only** | `ResultsDashboard.jsx:27-38` | Reads local result; fallback demo values. |
| Performance scoring | **UI only** | `ResultsDashboard.jsx:29, 85, 97-110` | Hardcoded 85/82 and fixed skill bars; no evaluator. |
| Strategy comparison | **UI only** | `StrategyComparison.jsx:5-30, 42-44` | Static sample dataset. |
| Learning Center | **Fully implemented (local-only)** | `LearningCenter.jsx:8-83` | Four lessons, navigation, completion persistence; no server sync. |
| Header search | **Fully implemented (page search)** | `Header.jsx:22-31, 50-62, 178-221` | Filters page names and navigates. |
| Header settings/help/profile/logout | **UI only / dead** | `Header.jsx:224-348` | Items close the panel or do nothing; no settings/auth. |
| Sidebar navigation | **Fully implemented** | `Sidebar.jsx:11-101` | Eight links with active state and mobile close. |
| Responsive layout | **Implemented** | `MainLayout.jsx:8-84`; CSS media queries | Mobile sidebar, backdrop, scroll lock, breakpoints. |
| Orchestrator | **Backend only** | `backend/orchestrator.py`; 10 tests pass | Implemented controller; not exposed. |
| Gemini integration | **Backend only** | `backend/llm_service.py`; offline tests pass | Implemented service; live unverified; not integrated. |
| Root evaluator | **Backend only** | `evaluator.py`; `test_negotiation.py` | Implemented prototype; interface mismatch. |
| Root concession | **Backend only** | `concession.py`; `test_negotiation.py` | Implemented prototype; not integrated. |
| FastAPI API | **Not implemented** | `backend/main.py:1-5` | No app/routes. |
| Authentication/authorization | **Not implemented** | no auth code/routes | All routes public. |
| Database/persistence | **Not implemented** | no DB code | Browser storage only. |
| Real-time/multi-agent communication | **Not implemented** | no WebSocket/EventSource | No live agent exchange. |
| Deployment/CI/CD | **Not implemented** | no Docker/CI/hosting files | Local development only. |
| Frontend tests | **Not implemented** | no test framework/config | No Vitest/Jest/Testing Library. |
| Backend tests | **Partially implemented** | `backend/tests/test_orchestrator.py` | 10 tests; no API/integration/LLM live tests. |
| Data modules | **Not implemented** | `src/data/*.js` zero bytes | Data is duplicated in pages. |
| Scenario card action | **UI only / dead** | `ScenarioCard.jsx:13-15` | Button has no handler. |
| 404 route | **Not implemented** | `App.jsx:21-73` | No catch-all route. |

### 11.2 Broken or uncertain features

| Item | Classification | Why |
|---|---|---|
| Scenario handoff | **Broken** | Writer exists; reader does not. |
| AI vs AI | **Broken** | Not autonomous; human input still required. |
| Max-round acceptance | **Broken** | UI text and status logic conflict. |
| Header actions | **Broken/dead** | No handlers beyond closing panels. |
| “Explore scenario” | **Broken/dead** | No handler. |
| Live Gemini behavior | **Uncertain** | Service exists, but no API key was available and no live call was made. |
| Default Gemini model availability | **Uncertain** | `gemini-3.5-flash` is only a config default; repository cannot prove the account/model supports it. |
| Results realism | **Uncertain by design** | Scores are explicitly demo values, not evaluated outcomes. |

### 11.3 What “fully implemented” means here

Only the Learning Center is “fully implemented” in the sense that its stated local behavior (read lessons, mark complete, persist progress) is complete. It is not a full product feature because it has no server persistence, accounts, or content management.

The orchestrator and Gemini service are “backend only” and have real tests, but they are not features a user can access. They are building blocks.

---

## 12. External Integrations

### 12.1 Gemini API

| Attribute | Detail |
|---|---|
| Provider | Google Gemini via the `google-genai` SDK. |
| Purpose | Generate a structured negotiation move (decision, offer, message, reasoning). |
| Implementation | `backend/llm_service.py`. |
| Configuration | `backend/config.py` reads environment variables; `.env.example` contains only the API-key placeholder. |
| Required for live calls | `GEMINI_API_KEY`. |
| Optional settings | `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`, `GEMINI_TEMPERATURE`, `GEMINI_MAX_RETRIES`, `GEMINI_RETRY_DELAY`, `GEMINI_TIMEOUT`. |
| Call path | Caller → `get_agent_reply` → `call_gemini` → `google.genai.Client.models.generate_content` → Gemini. |
| Response handling | JSON text → `parse_json` → `validate_reply` → checked dict. |
| Retry/fallback | Primary model, fallback model, transport retries, outer validation retries. |
| Current integration | **Not connected** to the React app, FastAPI, or orchestrator. Only `test_llm.py` calls it. |
| Live verification | **Not performed.** Offline tests pass; no API key present. |
| Security | Key is server-side environment only; not in frontend, not in tracked files. |

**Model-name caveat:** the default primary model string is `gemini-3.5-flash` and fallback is `gemini-2.5-flash`. Whether either is available to a particular API key/account at runtime cannot be determined from the repository. The config comment explicitly says model names change and should be checked in Google's documentation.

### 12.2 Other integrations

| Integration | Status |
|---|---|
| Authentication provider (OAuth, Auth0, Clerk, Firebase Auth, etc.) | **None.** |
| Payment gateway | **None.** |
| Cloud storage/file storage | **None.** |
| Email/SMS | **None.** |
| Analytics/telemetry | **None.** |
| Database hosting | **None.** |
| Real-time messaging/WebSocket service | **None.** |
| CDN/font service | **None configured.** CSS names Inter but does not import a webfont. |
| Google AI Studio | Mentioned only in a config error message as a place to create a key; not a runtime integration. |
| GitHub | README links to the repository; not a runtime integration. |
| npm registry / PyPI | Package sources for development; not application integrations. |

### 12.3 Integration boundary

```mermaid
flowchart LR
  FE["React frontend"] -.->|"no HTTP client / no API base URL"| BE["Python backend"]
  BE -.->|"no FastAPI app"| API["No HTTP service"]
  LLM["llm_service.py"] -->|"HTTPS when called manually"| GEM["Gemini API"]
  ORCH["orchestrator.py"] -.->|"not integrated"| LLM
  FE -.->|"not connected"| ORCH
```

The only external runtime integration that exists in code is the outbound Gemini call from `llm_service.py`. It is not reachable from the user-facing application.

## 13. Security Audit

### 13.1 Method and limits

- Reviewed tracked source, configuration, documentation, and tests.
- Searched for hardcoded credentials, API keys, auth logic, injection sinks, unsafe HTML, storage access, network calls, and CORS/server configuration.
- Did not print secret values.
- Did not run destructive tests, live exploitation, dependency audits, or live Gemini calls.
- No actual `.env` file was present; `.env.example` contains only a placeholder.

### 13.2 Findings

| Severity | Finding | Evidence | Impact | Recommendation |
|---|---|---|---|---|
| **HIGH (conditional)** | No authentication or authorization | No login, token, guard, role, or auth middleware; all routes public | Safe only for a single-user local demo. A deployed multi-user version would expose all functionality and data. | Define the scope. If multi-user, add server-side auth, ownership checks, and protected routes before launch. |
| **HIGH (conditional)** | Sensitive data stored in plaintext browser storage | `AgentConfiguration.jsx:102-105`; `ScenarioStudio.jsx:115-118`; `NegotiationArena.jsx:93-96`; `LearningCenter.jsx:82` | “Private Information,” limits, scenarios, and conversations are readable by same-origin JavaScript and anyone with device access. | Avoid storing secrets/private data client-side; add a server with access control if real user data is involved; minimize stored fields. |
| **MEDIUM** | No server-side validation/trust boundary | No API; all state is client-controlled | Any user can edit localStorage/sessionStorage and forge results. | Add server-side validation and authoritative state when a backend exists. |
| **MEDIUM** | LLM safe fallback violates the service contract | `llm_service.py:135-141` returns `decision="counter"` with empty `offer` and empty `message` | If used by an orchestrator, it can create an invalid/empty move and confuse termination. | Return a distinct error result or raise; do not masquerade as a valid counter. |
| **MEDIUM** | Nested retries can amplify API usage/latency | `call_gemini` loops models × retries; `get_agent_reply` loops validation retries | Up to 18 calls per logical reply with defaults; quota/cost/latency risk. | Separate transport retries from validation retries; cap total attempts; add jitter/backoff and metrics. |
| **MEDIUM** | Unpinned Python dependencies | `backend/requirements.txt` has no versions or hashes | Non-reproducible installs; supply-chain drift. | Pin versions, add a lock/constraints file, and run audits. |
| **MEDIUM** | No CSP/security headers/HTTPS configuration | No server or hosting config | If deployed without platform defaults, browser protections are absent. | Add headers at the host/proxy; enforce HTTPS; define CSP. |
| **LOW** | Raw LLM exception text can be returned in `error` | `llm_service.py:140-141` | May disclose provider/account details if surfaced to a user or log. | Map errors to safe public messages; log details server-side only. |
| **LOW** | Storage parsing is inconsistent | `ScenarioStudio.jsx:105-107`; `LearningCenter.jsx:69-71` have no try/catch; `AgentConfiguration` does | Corrupt storage can crash a page or produce malformed state. | Centralize safe storage helpers with schema validation and fallbacks. |
| **LOW** | No rate limiting/abuse controls | No server | Not currently applicable; would matter once Gemini/API is exposed. | Add per-user/IP limits, timeouts, and quotas. |
| **LOW** | No logging/monitoring | No `logging` usage | Failures are hard to diagnose; no audit trail. | Add structured logs, request IDs, and error monitoring. |
| **LOW** | No dependency audit or CI security checks | No CI | Vulnerabilities may go unnoticed. | Add `npm audit`/Python audit and automated checks. |
| **LOW** | No focus/accessibility security issue, but dead controls can mislead users | Header actions; `ScenarioCard` button | Users may believe settings/auth exist. | Remove or implement dead controls and label demo limitations. |

### 13.3 Positive security findings

- **No hardcoded API key or credential was found in tracked files.**
- `.env.example` contains only a placeholder; no actual `.env` was present.
- `backend/.gitignore` excludes `.env`, virtualenvs, caches, and bytecode.
- The Gemini key is read server-side from the environment and is not exposed through a `VITE_` variable or frontend bundle.
- React's default text interpolation escapes rendered strings; no `dangerouslySetInnerHTML`, `innerHTML`, `eval`, or `new Function` usage was found in `src/`.
- No file upload, SQL query, NoSQL query, cookie-based auth, or CSRF-protected state-changing request exists, so those vulnerability classes are not currently applicable.
- The backend `.gitignore` and root `.gitignore` cover common generated artifacts.

### 13.4 Vulnerability-class assessment

| Class | Assessment |
|---|---|
| Hardcoded credentials | **None found.** |
| Exposed API keys | **None found in tracked source.** Key is server-side env only. |
| Missing authentication | **Present as a gap.** No auth at all. |
| Weak authorization | **Not applicable yet** because there is no auth or server data. |
| SQL injection | **Not applicable** — no SQL/database. |
| NoSQL injection | **Not applicable** — no NoSQL database. |
| XSS | **No direct HTML sink found.** React escapes text. Future risk if LLM/user content is rendered as HTML or injected into a non-React surface. |
| CSRF | **Not applicable** — no cookie auth or state-changing API. |
| Unsafe file uploads | **Not applicable** — no upload feature. |
| Missing input validation | **Present in forms and storage**; backend validates LLM JSON and orchestrator responses, but there is no HTTP validation layer. |
| Insecure CORS | **Not applicable** — no server/CORS config. |
| Sensitive info in logs | **No logging**, but raw LLM errors can be returned in a dict. |
| Improper error handling | **Partial**; uncaught exceptions can break pages or scripts. |
| Prompt injection | **Future risk.** If scenario context/agent private information is sent to Gemini, user-controlled text could attempt to override instructions. No current call path from UI to LLM. |
| Dependency risk | **Present.** Unpinned Python dependencies; caret JS ranges. |
| Browser storage tampering | **Present.** No integrity or server authority. |
| Secrets in client bundle | **None found.** No frontend env usage. |

### 13.5 Security conclusion

There are **no verified CRITICAL remote-exploitation findings in the current local-only demo** because there is no server, no auth, and no database to attack. The highest-risk issues become serious the moment this is deployed for multiple users: missing auth, client-only data, no server validation, and eventual LLM prompt/data handling. Those must be treated as release blockers for a real product.

---

## 14. Deployment Architecture

### 14.1 Current deployment status

**Verified: no deployment architecture exists.**

| Artifact | Present? |
|---|---|
| Dockerfile | No |
| `docker-compose.yml` | No |
| CI/CD workflow (`.github/workflows`, GitLab CI, etc.) | No |
| Hosting config (Vercel, Netlify, Render, Fly.io, etc.) | No |
| Nginx/Apache config | No |
| Reverse proxy config | No |
| Backend process manager | No |
| Database hosting | No |
| Object storage | No |
| Monitoring/alerting | No |
| Health check | No |
| Production environment file | No |
| Build output | `dist/` absent at analysis time |

The only verified execution mode is local development and local Python scripts.

### 14.2 Local architecture

```mermaid
flowchart LR
  Dev["Developer machine"] --> NPM["npm install / npm run dev"]
  NPM --> Vite["Vite dev server<br/>default :5173"]
  Vite --> Browser["Browser SPA"]
  Dev --> PY["Python 3.11"]
  PY --> Scripts["run_orchestrator.py<br/>test_llm.py<br/>pytest"]
  Scripts --> Gemini["Gemini API<br/>only when configured/called"]
  Build["npm run build"] --> Dist["dist/ (not present)"]
  Dist -.->|"host not configured"| Host["Static host"]
  PY -.->|"no FastAPI app"| API["HTTP service"]
  API -.->|"no DB"| DB["Database"]
```

### 14.3 Build process

**Frontend (documented by `package.json`):**

```bash
npm install
npm run dev
# open http://localhost:5173/

npm run build
npm run preview
npm run lint
```

- `dev` starts Vite.
- `build` runs `vite build` and would produce `dist/`.
- `preview` serves the production build locally.
- `lint` runs Oxlint.
- There is **no** `npm test` script.
- There is no Vite `base`, proxy, or server configuration.
- Because the app uses `BrowserRouter`, a static host must rewrite unknown paths to `index.html`; no such rewrite is configured in the repository.

**Backend:**

```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
# edit .env and set GEMINI_API_KEY
python run_orchestrator.py
python -m pytest -q
python test_llm.py
```

- `uvicorn main:app --reload` is **not valid** for this repository because `main.py` has no `app`.
- There is no `backend` package entry point, `__init__.py`, `pyproject.toml`, or service configuration.
- The backend scripts import top-level modules such as `orchestrator` and `config`; run them from `backend/` (or set `PYTHONPATH` accordingly).

### 14.4 Environment configuration

| Variable | Required? | Default | Consumed by |
|---|---|---|---|
| `GEMINI_API_KEY` | Yes for live Gemini | Empty | `backend/config.py` |
| `GEMINI_MODEL` | No | `gemini-3.5-flash` | `backend/config.py` |
| `GEMINI_FALLBACK_MODEL` | No | `gemini-2.5-flash` | `backend/config.py` |
| `GEMINI_TEMPERATURE` | No | `0.7` | `backend/config.py` |
| `GEMINI_MAX_RETRIES` | No | `3` | `backend/config.py` |
| `GEMINI_RETRY_DELAY` | No | `2` | `backend/config.py` |
| `GEMINI_TIMEOUT` | No | `30` | `backend/config.py` |
| Frontend env variables | No | None | No `VITE_` usage found |

`load_dotenv()` has no explicit path; `.env` discovery depends on the current working directory. The safe convention is to run backend commands from `backend/` and keep `.env` there, or export variables in the shell.

### 14.5 Deployment limitations

1. No API server; the frontend cannot submit negotiations.
2. No database; data is per-browser and not shareable.
3. No authentication; all routes are public.
4. No CORS configuration; a future split-origin deployment would need it.
5. No SPA rewrite; deep links may 404 on a static host.
6. No Docker/CI/CD; builds and deployments are manual.
7. No logging/monitoring/health checks.
8. No environment separation (dev/staging/prod).
9. No secret manager; a future production key should not rely on a local `.env` file.
10. No performance/load testing.

### 14.6 What would be required for production

- A deployed API service with an app factory, schemas, routes, error handling, CORS, health checks, and structured logging.
- A database with migrations, backups, and access control.
- Authentication/authorization if multiple users or private data are involved.
- A static frontend host with SPA fallback and security headers.
- Secret management and rotation.
- CI/CD with tests, linting, build artifacts, and environment promotion.
- Monitoring, alerting, rate limits, and cost controls for Gemini.
- Privacy/retention policy for negotiation data.

None of these are implemented.

---

## 15. Dependencies

### 15.1 Frontend dependencies

| Package | Declared | Locked | Used in source? | Notes |
|---|---:|---:|---|---|
| `react` | `^19.3.1` | 19.3.1 | Yes | UI runtime. |
| `react-dom` | `^19.3.1` | 19.3.1 | Yes | DOM renderer. |
| `react-router-dom` | `^7.18.6` | 7.18.6 | Yes | `BrowserRouter`, `Routes`, `Route`, `NavLink`, `useNavigate`, `useLocation`. |
| `lucide-react` | `^1.76.0` | 1.76.0 | Yes | Icons throughout pages/components. |
| `framer-motion` | `^14.14.0` | 14.14.0 | **No imports found** | Unused dependency; animations are CSS-based. |
| `recharts` | `^3.11.0` | 3.11.0 | **No imports found** | Unused; charts are CSS bars. |
| `tailwindcss` | `^4.3.5` | 4.3.5 | Imported | `@import "tailwindcss"` in `index.css`; custom classes dominate. |
| `@tailwindcss/vite` | `^4.3.5` | 4.3.5 | Yes | Vite plugin. |
| `vite` | `^8.3.6` | 8.3.8 | Yes | Dev/build. |
| `@vitejs/plugin-react` | `^6.1.2` | 6.3.0 | Yes | React plugin. |
| `oxlint` | `^1.90.0` | 1.94.0 | Yes | Lint script. |
| `@types/react` | `^19.3.0` | not individually checked | Not compiled | No TypeScript config; editor-only value. |
| `@types/react-dom` | `^19.3.0` | not individually checked | Not compiled | Same. |

**Lockfile:** `package-lock.json` uses lockfile version 3. The ranges in `package.json` can resolve to newer compatible versions when the lockfile is regenerated; current resolutions are newer than the minimum ranges for Vite, the React plugin, and Oxlint.

### 15.2 Backend dependencies

| Package | Version | Used? | Notes |
|---|---:|---|---|
| `fastapi` | Unpinned | **No app uses it** | Declared for a future API. |
| `uvicorn[standard]` | Unpinned | **No app to serve** | Declared for a future API. |
| `python-dotenv` | Unpinned | Optional import | Loads `.env` if installed; `config.py` tolerates absence. |
| `google-genai` | Unpinned | Yes | Gemini client in `llm_service.py`. |
| `pytest` | Unpinned | Yes | Orchestrator tests. |

There is no `pyproject.toml`, `Pipfile`, Poetry lock, or `requirements` lock. Python installs are not reproducible from the repository alone.

### 15.3 Dependency observations

- **Unused packages:** `framer-motion`, `recharts`; `fastapi`/`uvicorn` are currently unused at runtime.
- **No frontend test dependencies:** no Vitest, Jest, React Testing Library, or Playwright.
- **No database/auth dependencies:** consistent with the missing backend.
- **No chart library usage:** Strategy/Results charts are CSS bars, so Recharts is unnecessary today.
- **No TypeScript:** type packages do not provide compiler enforcement.
- **No `engines` field:** Node/npm compatibility is not declared.
- **No Python version file:** `.python-version`/`runtime.txt` absent.
- **No security audit configuration:** no Dependabot/Renovate/audit workflow.

---

## 16. Code Quality Analysis

### 16.1 Scorecard

| Area | Rating | Evidence |
|---|---|---|
| Code organization | **Fair** | Clear `pages`, `components`, `layouts`, `backend` split; but duplicate root/backend modules and empty `data` files. |
| Reusability | **Fair** | Shared cards/layout; page logic and data duplicated. |
| Maintainability | **Low–Fair** | 4,890-line `App.css`, duplicate themes, hardcoded data, dead controls. |
| Performance | **Good for a local demo** | No network, small page count; but all routes eagerly imported and CSS is large. |
| Scalability | **Low** | No API/DB/auth; single-browser state; synchronous Python retries. |
| Error handling | **Low–Fair** | Backend raises clear exceptions; frontend lacks error boundary and consistent storage guards. |
| Testing | **Low–Fair** | 10 meaningful orchestrator tests; no frontend/API/integration/E2E tests. |
| Naming | **Fair** | Mostly descriptive; some inconsistent identity/status labels. |
| Separation of concerns | **Mixed** | Backend separates orchestrator/service/evaluator concepts; frontend pages directly own storage and mock business logic. |
| Architectural consistency | **Low** | Frontend demo and backend prototypes use different interfaces and are not connected. |
| Documentation | **Fair** | README covers frontend; backend docstrings describe intent; actual integration status is not documented in README. |
| Accessibility | **Partial** | Some ARIA/labels/reduced motion; no full audit, focus trap, or menu semantics. |

### 16.2 Strengths

- The frontend has a clear page/component structure and a consistent visual language.
- The orchestrator is domain-agnostic and accepts numeric or dictionary offers.
- The orchestrator handles both `action` and `decision`, which is useful for integrating the LLM service.
- The Gemini service validates model output rather than trusting it blindly.
- The project has meaningful backend unit tests for the core loop.
- Browser storage is isolated behind explicit keys, making the demo behavior understandable.
- Responsive sidebar behavior and reduced-motion support show attention to UI details.
- The README is honest that the current frontend uses demonstration data.

### 16.3 Weaknesses

| Severity | Weakness | Evidence |
|---|---|---|
| **HIGH** | No integrated end-to-end path | Frontend has no API calls; backend has no server; scenario handoff is ignored. |
| **HIGH** | Core user-facing “AI” is canned | `NegotiationArena.jsx:55-62`. |
| **MEDIUM** | Duplicate backend modules with the same names | Root `evaluator.py`/`concession.py` vs. backend placeholders. |
| **MEDIUM** | Duplicated domain data | Agent/scenario constants repeated in Dashboard, ScenarioStudio, SimulationMode, AgentConfiguration. |
| **MEDIUM** | CSS duplication and specificity | 4,890-line `App.css`, 2 `:root` blocks, repeated selectors, `!important`. |
| **MEDIUM** | No schema/type validation | Plain JS objects; localStorage trusted; no Pydantic/TypeScript. |
| **MEDIUM** | No frontend tests | No test framework in `package.json`. |
| **MEDIUM** | Unused dependencies/assets | Framer Motion, Recharts, `src/assets/*`, public SVGs. |
| **LOW** | Dead UI controls | Header settings/help/profile/logout; ScenarioCard explore. |
| **LOW** | No 404 route | `App.jsx` has no catch-all. |
| **LOW** | Inconsistent identity labels | “Admin” vs. “New User.” |
| **LOW** | Stale README | Says backend planned, but backend modules exist; doesn't explain integration gaps. |
| **LOW** | No error boundary | A render error can blank the app. |

### 16.4 Performance analysis

- The app is a static SPA; initial load is the main cost.
- All eight pages are imported eagerly in `App.jsx`; there is no `React.lazy`/route-level code splitting.
- `App.css` is ~89 KB and `SimulationMode.css` ~15 KB; total custom CSS is ~108 KB before minification, plus Tailwind preflight.
- Unused libraries are installed but not imported, so a production bundle may tree-shake them; installation and dependency surface still grow.
- The Arena's canned logic is O(1); no performance concern.
- The backend uses synchronous `time.sleep` retries; a live LLM request can block a worker for a long time. There is no async API layer, queue, or concurrency control.
- Browser storage is synchronous and small; no quota strategy.

No profiling, bundle analysis, or load testing was performed.

### 16.5 Testing analysis

| Test area | Coverage |
|---|---|
| Orchestrator | 10 tests, including termination, turn order, evaluator override, decision/action compatibility, no-evaluator path, invalid config. |
| Gemini parsing/validation | Offline script; not pytest-collected test functions. |
| Root evaluator/concession | Print demo only; no assertions. |
| Frontend components/pages | None. |
| API/contracts | None (no API). |
| End-to-end | None. |
| LLM live | Not run. |
| Security/performance | None. |

The passing tests are real evidence for the orchestrator, but they do not validate the product's user-facing behavior.

### 16.6 Maintainability and separation of concerns

- Frontend pages combine UI, validation, persistence, and mock business logic. A service/storage layer would reduce duplication.
- Backend concepts are separated reasonably (orchestrator, LLM service, config, evaluator, concession), but the root/backend split makes imports ambiguous.
- `run_orchestrator.py` and tests import top-level modules, so execution depends on working directory/PYTHONPATH.
- No dependency injection container is needed at this scale, but interfaces should be explicit and shared.
- The CSS architecture is the largest maintainability risk after the missing integration.

## 17. Existing Bugs and Limitations

### 17.1 Verified functional bugs

| ID | Severity | Area | Evidence | Effect |
|---|---|---|---|---|
| B-01 | **HIGH** | Scenario handoff | `ScenarioStudio.jsx:123-135` writes `active-negotiation-scenario`; `SimulationMode.jsx:13-17` never reads it | A scenario started from Scenario Studio is silently replaced by the default “Salary Negotiation” configuration. |
| B-02 | **HIGH** | AI vs AI | `NegotiationArena.jsx:44-62` | “AI vs AI” still requires the user to type; the reply is canned; no autonomous agents. |
| B-03 | **HIGH** | Max-round acceptance | `NegotiationArena.jsx:67-72, 78-79, 238-241, 276-283` | After the round limit, the warning says to accept, but the handler returns and the button is disabled. |
| B-04 | **MEDIUM** | Canned AI response | `NegotiationArena.jsx:55-62` | The response depends only on the numeric offer threshold; it ignores message text, scenario, agents, and history. |
| B-05 | **MEDIUM** | Agent integration | `SimulationMode.jsx:25-29` hardcodes agents; `AgentConfiguration.jsx` writes `negotiation-agents` | Configured agents never participate in simulations. |
| B-06 | **MEDIUM** | Scenario library | `ScenarioStudio.jsx:99-121` writes saved scenarios; no read path | Saved scenarios cannot be viewed, edited, deleted, or reused. Repeated saves duplicate records. |
| B-07 | **MEDIUM** | Full-page handoff | `ScenarioStudio.jsx:134` | `window.location.href` bypasses React Router and can 404 on a static host without SPA fallback. |
| B-08 | **MEDIUM** | Storage robustness | `ScenarioStudio.jsx:105-107`; `LearningCenter.jsx:69-71` | Malformed localStorage JSON throws and can crash the page. |
| B-09 | **MEDIUM** | Storage robustness | `AgentConfiguration.jsx:194, 202, 229` | Malformed stored agents missing `goal`/`personality` can throw on `.trim()`/`.toLowerCase()`. |
| B-10 | **LOW** | Learning progress | `LearningCenter.jsx:69-104` | Completion is stored by numeric index; reordering lessons misattributes progress; stale indices can make progress exceed 100%. |
| B-11 | **LOW** | Template icons | `ScenarioStudio.jsx:168` | The title-substring heuristic never matches the three titles, so all templates show the same emoji; distinct icons are imported but unused. |
| B-12 | **LOW** | Dead scenario action | `ScenarioCard.jsx:13-15` | “Explore scenario” has no handler. |
| B-13 | **LOW** | Dead header controls | `Header.jsx:224-348` | Settings/help/profile/sign-out items only close the panel; no functionality. |
| B-14 | **LOW** | Notification indicator | `Header.jsx:150-159, 289-303` | A red dot is always shown while the notification panel says there are no notifications. |
| B-15 | **LOW** | Route handling | `App.jsx:21-73` | No `*` route; unknown paths render an empty layout. |
| B-16 | **LOW** | Human-mode validation | `SimulationMode.jsx:40-44` | Human vs AI can start with zero AI agents selected; only AI-vs-AI checks for two. |
| B-17 | **LOW** | Round semantics | `NegotiationArena.jsx:67-75` | A “round” increments per message, not per buyer+seller exchange; the label is misleading. |
| B-18 | **LOW** | Results static | `NegotiationArena.jsx:84`; `ResultsDashboard.jsx:29, 97-110` | Score is hardcoded 85 (fallback 82); skill bars are static. |
| B-19 | **LOW** | No failure outcome | `NegotiationArena.jsx` | There is no reject/breakdown path; results only represent agreement or demo. |
| B-20 | **LOW** | Simulation state not cleared | `NegotiationArena.jsx:110-125` | Restart removes `negotiation-result` but leaves `active-negotiation-simulation`. |
| B-21 | **LOW** | Inconsistent identity | `Header.jsx:167-171`; `Sidebar.jsx:132-139` | “Admin / Workspace Owner” vs. “New User / Student Workspace.” |
| B-22 | **LOW** | README accuracy | `README.md:19, 196-208` | The README describes backend integration as future work without documenting the existing Python prototypes or their gaps. |

### 17.2 Verified backend bugs/limitations

| ID | Severity | Area | Evidence | Effect |
|---|---|---|---|---|
| B-23 | **HIGH** | No runnable API | `backend/main.py:1-5` | `uvicorn main:app` fails; no frontend can connect. |
| B-24 | **HIGH** | Evaluator interface mismatch | `orchestrator.py:271-280` calls `evaluate(response_dict)`; root `evaluator.py:133` expects `offer: Number` | Root evaluator cannot be plugged into orchestrator without an adapter. |
| B-25 | **MEDIUM** | Safe fallback invalid | `llm_service.py:135-141` | Returns a `counter` with empty offer/message, violating validation rules. |
| B-26 | **MEDIUM** | Nested retries | `llm_service.py:58-74, 118-132` | Up to 18 Gemini calls per logical reply with defaults; latency/cost risk. |
| B-27 | **MEDIUM** | Rounds completed undercount | `orchestrator.py:412-425` | A terminal second turn ends before `_advance_turn`, so `rounds_completed` can be 0 after a completed round. |
| B-28 | **LOW** | CWD-sensitive dotenv | `config.py:4-8` | `.env` lookup depends on process working directory. |
| B-29 | **LOW** | Model default uncertainty | `config.py:14-15` | Default model names may not be available to a given account; no validation. |
| B-30 | **LOW** | Script tests not assertions | `test_negotiation.py`; `backend/test_llm.py` | These are scripts, not pytest test functions; CI would not gain assertion coverage from them without changes. |
| B-31 | **LOW** | No logging | backend modules | Failures are only exceptions/printed output; no structured diagnostics. |
| B-32 | **LOW** | No timeouts for agents | `orchestrator.py` | A hanging agent blocks the loop; only Gemini has an HTTP timeout. |

### 17.3 Limitations (not necessarily bugs)

- Single-user, single-browser scope.
- No server-side source of truth.
- No multi-issue negotiation model in the UI.
- No hidden-information enforcement; “Private Information” is just a stored string.
- No replay, deadlock detection, coaching, or strategy analysis from actual simulations.
- No localization; currency is displayed as ₹ in the Arena but numeric values elsewhere are unlabeled.
- No data export/import.
- No accessibility certification.
- No performance/load testing.

### 17.4 Bug prioritization

**Fix first:** B-01, B-02, B-03, B-23, B-24. These affect whether the product's central promise works at all.

**Fix next:** B-05, B-06, B-08, B-09, B-18, B-19, B-25, B-26, B-27.

**Polish:** B-11 through B-22, B-28 through B-32.

---

## 18. Technical Debt

### 18.1 Debt inventory

| Category | Debt | Evidence | Consequence | Repayment |
|---|---|---|---|---|
| **Architecture** | No frontend/backend contract | No API client; no FastAPI app | The two halves cannot communicate; features remain demos. | Define an OpenAPI contract and implement both sides. |
| **Architecture** | Duplicate backend modules | Root `evaluator.py`/`concession.py`; backend placeholders | Ambiguous imports and unclear source of truth. | Keep one implementation per module; delete/relabel placeholders. |
| **Architecture** | No shared domain model | Ad-hoc dicts in JS and Python | Field names and semantics drift (`action`/`decision`, `offer`/`counter_offer`). | Define shared schemas (Pydantic + JS validation). |
| **Data** | Duplicated hardcoded data | Dashboard, ScenarioStudio, SimulationMode, AgentConfiguration | Changes must be made in multiple places; inconsistency. | Centralize in `src/data` or an API. |
| **Data** | Empty data modules | `src/data/*.js` | Dead files imply structure that does not exist. | Populate or remove. |
| **Data** | Browser-only persistence | localStorage/sessionStorage | No multi-user, backup, or authority. | Add DB when scope requires it. |
| **UI** | Large duplicated CSS | `App.css` 4,890 lines, 2 roots, 24 media blocks; `SimulationMode.css` | Hard to maintain; larger payload; specificity conflicts. | Consolidate tokens/layout; remove duplicates; split by component. |
| **UI** | Dead controls | Header menus, ScenarioCard, logout | Misleading UX; accessibility issues. | Implement or remove. |
| **UI** | No design-system primitives | Repeated buttons/cards/fields | Inconsistent behavior and styling. | Extract shared components and tokens. |
| **Dependencies** | Unused packages | framer-motion, recharts; unused FastAPI/Uvicorn | Install/bundle/audit surface grows. | Remove unused or document planned use. |
| **Dependencies** | Unpinned Python deps | requirements.txt | Non-reproducible builds. | Pin + lock + audit. |
| **Dependencies** | No frontend test stack | package.json | No regression safety for UI. | Add Vitest/RTL; optionally Playwright. |
| **Testing** | Backend tests only | 10 tests | Integration/API/UI behavior unverified. | Add contract, API, and E2E tests. |
| **Testing** | Script-style “tests” | test_negotiation.py, test_llm.py | No assertions in pytest collection. | Convert to pytest tests or keep as demos clearly. |
| **Security** | Client-trusted data | localStorage/sessionStorage | Forgeable results; privacy risk. | Server authority + validation. |
| **Security** | No auth | no auth code | Not deployable for multiple users. | Add auth if needed. |
| **Security** | Prompt-injection exposure (future) | user scenario/agent text would feed LLM | Instruction override/data leakage risk. | Delimit user data, validate outputs, least-privilege prompts. |
| **Operations** | No logging/monitoring | no logging | Hard to operate. | Structured logs/metrics. |
| **Operations** | No CI/CD/Docker/hosting | absent | Manual, unrepeatable delivery. | Add pipeline and deployment config. |
| **Documentation** | Stale README | README says backend planned; modules exist | New developers misjudge state. | Update architecture/status docs. |
| **Documentation** | Placeholder docstrings | “Member N” comments | Team scaffolding, not maintainable docs. | Replace with module contracts and ownership. |
| **Accessibility** | Incomplete semantics/focus | see §16 | Some users cannot operate menus/sidebar reliably. | Audit and fix keyboard/focus behavior. |
| **Performance** | Eager route imports | `App.jsx` imports all pages | Larger initial bundle; no route splitting. | Add lazy routes if bundle grows. |

### 18.2 Debt themes

1. **Integration debt is the dominant theme.** The codebase has two islands (React demo and Python prototypes) with no bridge.
2. **Duplication is the second theme.** Data, CSS, backend modules, and theme variables are repeated.
3. **Trust and operations are missing.** Browser-only state, no auth, no logs, no deployment.
4. **The UI overpromises relative to implementation.** Labels such as “AI vs AI,” “Performance Analytics,” and “Sign Out” imply capabilities that are not present.

### 18.3 Debt interest

If left unaddressed:

- Every new feature will be implemented twice (once in demo state, once in backend) or will deepen the mock.
- CSS changes will become riskier as selectors collide.
- Data fields will diverge between JS and Python.
- A future auth/DB integration will require reworking most pages because they currently own persistence directly.
- Misleading UI will create product/demo trust issues.

## 19. Missing or Incomplete Features

### 19.1 Not implemented at all

| Feature | Evidence | Consequence |
|---|---|---|
| FastAPI application | `backend/main.py` docstring only | No HTTP service. |
| HTTP API endpoints | no route decorators | No way for the frontend to request scenarios, agents, negotiations, or results. |
| Frontend API client | no `fetch`/Axios/WebSocket/API URL | The UI cannot communicate with any server. |
| Database and persistence layer | no DB/ORM/migrations | No durable, shareable, multi-user data. |
| Authentication | no login/token/session | No user identity or protection. |
| Authorization/roles | no role checks | No access control. |
| Buyer/seller agent implementations | `backend/agents.py` placeholder | The orchestrator has no real agents. |
| Agent prompts/personas | `backend/prompts.py` placeholder | No LLM instructions or scenario grounding. |
| Backend evaluator implementation | `backend/evaluator.py` placeholder | Only the root prototype exists; not integrated. |
| Backend concession implementation | `backend/concession.py` placeholder | Only the root prototype exists; not integrated. |
| Real AI-vs-AI loop | Arena is manual/canned | The core multi-agent simulation is absent. |
| Real human-vs-AI loop | Arena is manual/canned | No model-backed counterpart. |
| Reject/breakdown flow | no UI/backend path | Negotiations cannot fail explicitly in the UI. |
| Real performance evaluation | static scores | Results are not derived from negotiation quality. |
| Replay/history analysis | no code | No post-session replay. |
| Deadlock detection/recovery | no code | No deadlock concept in the controller beyond max rounds. |
| Personalised coaching | static feedback list | No adaptive coaching. |
| Multi-issue negotiation | UI stores objectives/issues but Arena only has a numeric offer | No multi-issue bargaining. |
| Hidden-information enforcement | “Private Information” is stored but unused | No information asymmetry. |
| Data export/import | no code | No portable reports. |
| 404 page | no catch-all route | Unknown paths show an empty shell. |
| Frontend tests | no test framework | No UI regression safety. |
| API/contract tests | no API | No contract safety. |
| E2E tests | no browser automation | No end-to-end verification. |
| CI/CD | no workflow | No automated build/test/deploy. |
| Docker/containers | no Dockerfile/compose | No reproducible service packaging. |
| Hosting/deployment config | no platform files | No production deployment. |
| Logging/monitoring | no logging/metrics | No operational visibility. |
| Health checks | no route | No readiness/liveness endpoint. |
| Rate limiting/quotas | no server | No abuse/cost controls. |
| Secret management | local `.env` only | No production secret handling. |
| Accessibility audit | partial ARIA only | No verified compliance. |
| Performance/load tests | none | No capacity evidence. |

### 19.2 Partially implemented

| Feature | What exists | What is missing |
|---|---|---|
| Scenario Studio | Templates, editor, localStorage save, handoff write | Saved-scenario list, read/edit/delete, handoff read, backend persistence. |
| Agent Configuration | Local CRUD, form, counters | Backend persistence, validation, use by simulations, prompt generation. |
| Simulation Mode | Configuration UI and sessionStorage | Scenario/agent loading, real engine, backend request, validation of human mode. |
| Negotiation Arena | Chat UI, numeric offer, accept, local result | Real agent responses, message parsing, full-round semantics, reject, backend, true AI-vs-AI. |
| Results Dashboard | Summary and static analytics | Real evaluator, score derivation, session duration, failure outcomes, export. |
| Learning Center | Lessons and local completion | Server sync, content management, un-complete, user accounts. |
| Orchestrator | Core loop and tests | API exposure, real agents, persistence, async/timeouts, logging, UI integration. |
| Gemini service | Call/parse/validate/retry | Prompts, agent integration, API exposure, live verification, cost/rate controls. |
| Root evaluator | Numeric evaluator and history | Adapter to orchestrator, multi-issue support, backend placement. |
| Root concession | Strategy suggestions | Integration with agents/orchestrator, negotiation limits from UI. |
| Tests | 10 backend unit tests | Frontend, API, integration, E2E, live LLM, security, performance. |
| Documentation | README and docstrings | Accurate architecture/status, API contract, data model, deployment guide. |

### 19.3 Features mentioned in README but not present

The README's “Future Enhancements” list includes:

- LLM-powered autonomous negotiation agents;
- real-time multi-agent communication;
- advanced personas/goals/constraints;
- human-vs-AI and AI-vs-AI live simulations;
- multi-issue negotiation and hidden information;
- negotiation replay and strategy analysis;
- explainable decision summaries;
- deadlock detection/recovery;
- personalised coaching;
- backend integration and persistent database storage;
- simulation performance monitoring/optimization.

These are **documented aspirations**, not implemented features. The current repository contains only early Python building blocks for some of them (orchestrator, Gemini service, evaluator/concession prototypes).

### 19.4 What is intentionally demo-only

Several UI elements explicitly disclose demo status:

- Dashboard: “Demo workspace — Statistics and agent profiles are sample data.”
- Simulation Mode: “DEMO ENGINE” and “live AI negotiation engine will be connected in a later phase.”
- Arena: “MOCK SIMULATION” and “No real AI API is connected yet.”
- Results: “DEMO REPORT” and “demonstration analytics.”
- Strategy: “DEMO DATA” and illustrative scores.

These disclosures are good. The remaining issue is that some controls and labels still imply functionality that does not exist (settings, logout, AI-vs-AI, max-round accept, explore).

---

## 20. Recommendations

### 20.1 First decide the product scope

The correct architecture depends on an explicit choice:

**Option A — local demo / portfolio**
- Keep the current frontend-only model.
- Remove or disable misleading controls (settings, logout, AI-vs-AI, dead explore buttons).
- Clearly label every mock flow.
- Do not build auth/DB/deployment unless needed.
- Focus on visual polish, reliable demo data, and a coherent narrative.

**Option B — real training product**
- Build the API, agent runtime, persistence, auth, and deployment layers.
- Treat the current frontend as a prototype, not a production client.
- Define contracts before adding more UI.

The recommendations below prioritize Option B where relevant, but several fixes apply to both.

### 20.2 P0 — Fix broken demo integrity

1. **Fix the scenario handoff.**
   - In `SimulationMode`, read `active-negotiation-scenario` on mount and merge it into the initial state.
   - Or remove the handoff and remove the misleading “Start Simulation” path from Scenario Studio.
   - Prefer React Router `navigate("/simulation")` over `window.location.href`.

2. **Fix maximum-round behavior.**
   - Either allow acceptance after the limit with an explicit “final offer” rule, or change the warning to say only “Restart.”
   - Keep status and button enablement consistent.
   - Add a real breakdown/reject outcome.

3. **Make AI-vs-AI either real or clearly unavailable.**
   - If no autonomous loop exists, disable the mode with an explanation.
   - If implementing it, remove human input and run agent turns automatically.

4. **Replace the canned Arena response or label it precisely.**
   - The current threshold response should be described as a scripted demo, not AI.
   - If connecting Gemini, send scenario, agent profiles, history, and current offer; validate the returned structured move.

5. **Fix or remove dead controls.**
   - Header settings/help/profile/sign-out, ScenarioCard explore, and any non-functional buttons.
   - A dead “Sign Out” is especially misleading.

### 20.3 P1 — Build the missing integration boundary

1. **Define a shared contract.**
   - Use Pydantic models for negotiation config, agent profile, turn, result, and error.
   - Mirror the contract in frontend validation (or generate a client).
   - Resolve `action` vs. `decision` and `offer` vs. `counter_offer` once.

2. **Implement the FastAPI app.**
   - Add an `app` factory in `backend/main.py` (or a proper package module).
   - Add routes for the capabilities the UI actually needs (do not add unused endpoints).
   - Add CORS for the frontend origin, request validation, error handlers, and a health check.
   - Publish OpenAPI docs.

3. **Add a frontend API client.**
   - Centralize base URL/configuration.
   - Add loading, error, retry, and cancellation behavior.
   - Do not scatter `fetch` calls across pages.

4. **Integrate the orchestrator with real agents.**
   - Implement `backend/agents.py` and `backend/prompts.py`.
   - Use `llm_service.get_agent_reply` from agents.
   - Add an adapter between the root evaluator and orchestrator, or move the evaluator to the orchestrator's expected `evaluate(response)` interface.
   - Add timeouts, retries, and failure policy for agent calls.

5. **Persist negotiations.**
   - Add a database only if multi-user/history is required.
   - Model users, scenarios, agents, negotiations, turns, evaluations, and results.
   - Add migrations, constraints, indexes, and seed/demo data.
   - Keep browser storage only as a cache, not the source of truth.

### 20.4 P1/P2 — Testing and reliability

1. Add Vitest + React Testing Library for page/component behavior.
2. Add API contract tests with FastAPI `TestClient`.
3. Add orchestrator-agent integration tests with fake LLM responses.
4. Add an end-to-end test for scenario → simulation → arena → results.
5. Convert `test_llm.py` offline checks into pytest tests with assertions.
6. Add tests for storage corruption, max rounds, reject, and malformed agent responses.
7. Add CI to run lint, frontend tests, backend tests, and build.
8. Add a smoke test for the production bundle and SPA fallback.

### 20.5 P2 — Security and privacy

1. Add authentication/authorization if the app stores real user data or supports multiple users.
2. Do not store private agent information or full conversations in plaintext browser storage for a real product.
3. Add server-side validation and ownership checks.
4. Add CSP, security headers, HTTPS, and a secret manager.
5. Add rate limits and cost controls for Gemini.
6. Treat scenario text and agent private information as untrusted prompt input; delimit it, validate output, and avoid leaking system prompts.
7. Add dependency audits and pin Python dependencies.
8. Add structured logging with sensitive-data redaction.
9. Add a privacy/retention policy for negotiation data.

### 20.6 P2 — Code and UX cleanup

1. Consolidate CSS tokens and remove duplicate `:root`/selector blocks.
2. Extract shared form/button/card primitives.
3. Centralize agent/scenario data; populate or remove `src/data`.
4. Remove unused dependencies/assets or document why they are retained.
5. Add a 404 route and route-level error boundary.
6. Add loading/error/empty states once API calls exist.
7. Add focus trapping and keyboard semantics for menus/sidebar.
8. Standardize identity labels and demo badges.
9. Update README with actual architecture, setup, limitations, and test status.
10. Add `engines`/Python version documentation and lock Python dependencies.

### 20.7 Suggested implementation order

```text
1. Choose scope (demo vs. product)
2. Fix demo integrity bugs (handoff, max rounds, AI-vs-AI labeling, dead controls)
3. Define shared API/data contract
4. Implement FastAPI app + validation + error handling
5. Add frontend API client and loading/error states
6. Implement real agents/prompts and connect orchestrator + Gemini
7. Add persistence and auth only if the product requires them
8. Add tests and CI
9. Refactor CSS/data/dependencies
10. Add deployment, monitoring, and security hardening
```

### 20.8 Definition of done for a real MVP

- A user can create/select a scenario and see it used in simulation.
- A user can configure agents that actually participate.
- A negotiation runs through a real backend and persists its turns.
- Results are derived from an evaluator, not hardcoded.
- Failure/breakdown is represented.
- Auth and ownership are enforced if multiple users exist.
- Tests cover the critical path.
- The app builds and deploys reproducibly.
- The UI does not claim features that are not implemented.

## 21. Architecture Diagrams

> **Diagram legend:** solid arrows are verified code relationships or implemented calls. Dashed arrows are explicitly missing, broken, or not connected. These diagrams describe the repository as it exists, not a proposed target architecture.

### 21.1 High-level system architecture

```mermaid
flowchart LR
  subgraph FE["Browser — implemented React SPA"]
    UI["8 routed pages"]
    LS["localStorage"]
    SS["sessionStorage"]
  end

  subgraph BE["Python code — not served"]
    API["backend/main.py<br/>placeholder only"]
    ORCH["backend/orchestrator.py"]
    LLM["backend/llm_service.py"]
    PROTO["root evaluator/concession<br/>prototypes"]
  end

  GEM["Gemini API"]

  UI --> LS
  UI --> SS
  UI -.->|"no fetch / Axios / WebSocket"| API
  API -.->|"no FastAPI app or routes"| ORCH
  ORCH -.->|"not integrated"| LLM
  ORCH -.->|"interface mismatch / not wired"| PROTO
  LLM -->|"HTTPS only when called manually"| GEM
  UI -.->|"no connection"| ORCH
```

### 21.2 Frontend component architecture

```mermaid
flowchart TB
  Main["src/main.jsx"] --> App["src/App.jsx"]
  App --> Router["BrowserRouter / Routes"]
  Router --> Layout["MainLayout"]
  Layout --> Sidebar["Sidebar"]
  Layout --> Header["Header"]
  Layout --> Outlet["Outlet"]

  Outlet --> Dashboard["Dashboard"]
  Outlet --> Studio["ScenarioStudio"]
  Outlet --> Agents["AgentConfiguration"]
  Outlet --> Simulation["SimulationMode"]
  Outlet --> Arena["NegotiationArena"]
  Outlet --> Results["ResultsDashboard"]
  Outlet --> Strategy["StrategyComparison"]
  Outlet --> Learning["LearningCenter"]

  Dashboard --> StatCard["StatCard"]
  Dashboard --> AgentCard["AgentCard"]
  Dashboard --> ScenarioCard["ScenarioCard"]

  Studio --> LS1["localStorage:<br/>negotiation-scenarios"]
  Studio --> SS1["sessionStorage:<br/>active-negotiation-scenario"]
  Agents --> LS2["localStorage:<br/>negotiation-agents"]
  Simulation --> SS2["sessionStorage:<br/>active-negotiation-simulation"]
  Arena --> SS2
  Arena --> SS3["sessionStorage:<br/>negotiation-result"]
  Results --> SS2
  Results --> SS3
  Learning --> LS3["localStorage:<br/>completed-lessons"]

  SS1 -.->|"never read"| Simulation
  LS2 -.->|"never read by simulation"| Simulation
```

### 21.3 Backend architecture

```mermaid
flowchart TB
  subgraph Implemented["Implemented"]
    RO["run_orchestrator.py"]
    ORCH["orchestrator.py"]
    MOCK["Mock buyer / seller / evaluator"]
    LLM["llm_service.py"]
    CFG["config.py"]
    TEST["test_llm.py"]
    PYTEST["tests/test_orchestrator.py"]
  end

  subgraph Placeholders["Placeholders"]
    MAIN["main.py — no app"]
    AG["agents.py"]
    PR["prompts.py"]
    BE["backend/evaluator.py"]
    BC["backend/concession.py"]
  end

  subgraph Root["Root prototypes"]
    RE["evaluator.py"]
    RC["concession.py"]
    RT["test_negotiation.py"]
  end

  GEM["Gemini API"]

  RO --> ORCH
  RO --> MOCK
  PYTEST --> ORCH
  TEST --> LLM
  LLM --> CFG
  LLM --> GEM
  RT --> RE
  RT --> RC

  ORCH -.->|"not connected"| LLM
  MAIN -.->|"no routes"| ORCH
  AG -.->|"not implemented"| ORCH
  PR -.->|"not implemented"| LLM
  ORCH -.->|"interface mismatch"| RE
  ORCH -.->|"no hook"| RC
```

### 21.4 Database ER diagram — not applicable

**There is no database schema, so a database ER diagram would be fabricated.** The actual storage model is browser key/value storage:

```mermaid
flowchart LR
  subgraph Local["localStorage (persistent)"]
    AG["negotiation-agents<br/>agent profile array"]
    SC["negotiation-scenarios<br/>saved scenario array"]
    CL["completed-lessons<br/>numeric index array"]
  end

  subgraph Session["sessionStorage (per tab)"]
    SIM["active-negotiation-simulation<br/>mode, scenario, rounds, agents, status"]
    ACT["active-negotiation-scenario<br/>scenario editor fields"]
    RES["negotiation-result<br/>outcome, score, offer, conversation"]
  end

  AC["AgentConfiguration"] --> AG
  ST["ScenarioStudio"] --> SC
  ST --> ACT
  LC["LearningCenter"] --> CL
  SM["SimulationMode"] --> SIM
  AR["NegotiationArena"] --> SIM
  AR --> RES
  RD["ResultsDashboard"] --> SIM
  RD --> RES

  ACT -.->|"no reader"| SM
  SC -.->|"no reader"| ST
```

There are no primary keys, foreign keys, indexes, constraints, relationships, migrations, or seed records.

### 21.5 Authentication flow — none implemented

```mermaid
flowchart LR
  U["Any user"] --> R["Any route"]
  R --> SPA["React SPA"]
  SPA --> UI["Hardcoded Admin / New User UI"]
  SPA -.->|"no login, token, cookie, guard, role check"| NONE["No authentication or authorization service"]
```

### 21.6 Main application data flow

```mermaid
flowchart TB
  D["Dashboard"] --> ST["Scenario Studio"]
  ST -->|"save"| LS["localStorage:<br/>negotiation-scenarios"]
  ST -->|"start"| SS1["sessionStorage:<br/>active-negotiation-scenario"]
  SS1 -.->|"not read"| SM["Simulation Mode"]
  SM -->|"start"| SS2["sessionStorage:<br/>active-negotiation-simulation"]
  SS2 --> AR["Negotiation Arena"]
  AR -->|"accept"| RES["sessionStorage:<br/>negotiation-result"]
  RES --> RD["Results Dashboard"]
  AC["Agent Configuration"] -->|"save"| LS2["localStorage:<br/>negotiation-agents"]
  LS2 -.->|"not consumed"| SM
  LC["Learning Center"] -->|"complete"| LS3["localStorage:<br/>completed-lessons"]

  AR -.->|"no HTTP"| BE["Python backend"]
  SM -.->|"no HTTP"| BE
  RD -.->|"no HTTP"| BE
  BE -.->|"no API"| NONE["No server"]
```

### 21.7 Deployment architecture

```mermaid
flowchart LR
  Dev["Developer machine"] --> NPM["npm install / npm run dev"]
  NPM --> Vite["Vite dev server<br/>default :5173"]
  Vite --> Browser["Browser SPA"]
  Dev --> PY["Python 3.11"]
  PY --> Scripts["run_orchestrator.py<br/>test_llm.py<br/>pytest"]
  Scripts --> Gemini["Gemini API<br/>when configured"]
  Build["npm run build"] --> Dist["dist/<br/>not present"]
  Dist -.->|"host not configured"| Host["Static host"]
  PY -.->|"no app"| API["HTTP service"]
  API -.->|"no DB"| DB["Database"]
```

### 21.8 Diagram index

| Requested diagram | Location |
|---|---|
| High-level system architecture | §21.1 |
| Frontend component architecture | §21.2 |
| Backend architecture | §21.3 |
| Database ER diagram | §21.4 (not applicable; storage model shown) |
| Authentication flow | §21.5 (none implemented) |
| Main application data flow | §21.6 |
| Deployment architecture | §21.7 |
| Additional sequence diagrams | §10.2–§10.7 |

## 22. Local Setup Instructions

### 22.1 Prerequisites

| Item | Minimum version | Notes |
|---|---|---|
| Node.js | v20+ (v26.13.0 locally observed) | Required for Vite, npm, and frontend dev server. |
| npm | v10+ (11.5.1 locally observed) | No `engines` field in `package.json`. |
| Python | 3.11+ (3.11.9 locally observed) | Required for backend scripts and tests. |
| Git | any | Repository checkout. |

### 22.2 Frontend development

```bash
# 1. Clone or ensure the repository is present
git clone https://github.com/ChBhargavi26/multi-agent-negotiation.git
cd Multi-Agent-Negotiation-Platform

# 2. Install Node dependencies
npm install

# 3. Start the development server
npm run dev
# Open: http://localhost:5173/
```

- `npm run dev` starts Vite on port 5173 (default).
- The app uses `BrowserRouter`; a static host must rewrite unknown paths to `index.html` for deep links to work.
- No API calls are made; all data is local.

### 22.3 Backend development

```bash
# 1. Navigate to the backend directory
cd backend

# 2. Create and activate a virtual environment
# Windows:
python -m venv .venv
.venv\Scripts\activate

# Linux / macOS:
python3 -m venv .venv
source .venv/bin/activate

# 3. Install Python dependencies
pip install -r requirements.txt

# 4. Set the Gemini API key
# The repository does not contain a live .env; create one and set GEMINI_API_KEY.
# Do not commit real keys.
copy .env.example .env
# Edit .env and set: GEMINI_API_KEY=your_key_here

# 5. Run the orchestrator demo
python run_orchestrator.py

# 6. Run the unit tests
python -m pytest -q

# 7. Run the offline LLM checks
python test_llm.py
# To attempt a live Gemini call (requires valid key):
python test_llm.py live
```

- `uvicorn main:app --reload` is **not valid** for this repository because `backend/main.py` has no `FastAPI` app object.
- There is no backend service to start; scripts are manual/demo only.

### 22.4 One-command summary

| Scope | Commands |
|---|---|
| Frontend only | `npm install && npm run dev` |
| Backend scripts only | `cd backend && python -m venv .venv && .venv\Scripts\activate && pip install -r requirements.txt && copy .env.example .env` |
| Full local environment | Frontend + backend steps above |

### 22.5 Known limitations in the setup flow

- No Dockerfile or compose file; manual Python/Node environments required.
- No environment separation (dev/staging/prod).
- The `load_dotenv()` in `config.py` has no explicit path; `.env` discovery depends on the working directory.
- No health check, logging, or monitoring infrastructure is available in the local setup.

---

## 23. Glossary of Important Technical Terms

| Term | Definition (in context of this project) |
|---|---|
| **Agent** | An object that implements `respond(history) -> dict`. In the orchestrator, the buyer and seller roles exchange messages. Root-level prototypes also define agent interfaces but are not connected to the frontend. |
| **Action / Decision** | Two interchangeable keys an agent response may use. The orchestrator normalizes both: `action` (ACCEPT/COUNTER/REJECT) and `decision` (accept/counter/reject). The LLM service returns `decision`; the orchestrator prefers `action` by default but supports either. |
| **AR / Accept/Reject** | Terminal decisions in the orchestrator. `ACCEPT` terminates with `AGREEMENT_REACHED`; `REJECT` terminates with `NEGOTIATION_FAILED`. |
| **Concession** | A strategy for gradually moving a counteroffer toward an acceptable range. Implemented in `concession.py` and the root-level prototype; not integrated into the orchestrator loop. |
| **Configuration** | The set of parameters that define a negotiation session: mode (human/ai), scenario text, participant agents, round limit, and agent goals/ranges. Currently stored in browser `localStorage`/`sessionStorage` with no server backing. |
| **Demo** | A mode of operation where the UI uses hardcoded sample data and canned responses, explicitly labelled as such. The project is primarily a frontend demo with a partially implemented Python backend. |
| **Evaluator** | A component that judges an agent's response and returns a decision. Two evaluators exist in the repository: the root `NegotiationEvaluator` (numeric range-based) and the orchestrator-internal evaluator (which may be any callable matching the expected interface). They are not compatible without an adapter. |
| **Gemini** | Google's generative AI model, accessed via the `google-genai` SDK from the backend. The `llm_service.py` module handles calling, parsing, validation, retries, and a safe fallback. No frontend integration exists. |
| **Orchestrator** | The `NegotiationOrchestrator` class that owns the negotiation loop: turn ordering, status tracking, history, evaluation, and termination. Implemented and tested; not exposed through any HTTP API. |
| **Persistence** | In this project, the only durable storage is the browser's `localStorage` (per origin, survives reload) and `sessionStorage` (per tab, cleared on tab close). There is no server database, ORM, or migrations. |
| **Replay** | The ability to review a negotiation's turns and outcomes after it ends. Not implemented; no UI or code supports this. |
| **Rounds / Turns** | A *round* is intended to be one buyer turn + one seller exchange. A *turn* is a single agent response. The arena's round counter increments per message, not per full round, which is an inconsistency documented in the bug inventory. |
| **StrictMode** | `React.StrictMode` wrapper used in `main.jsx`. It enables additional lifecycle checks and double-mount warnings in development only. |
| **Session** | A user's browser tab session, tracked via `sessionStorage`. The active negotiation configuration and result are stored here and are not shared across tabs or persisted beyond the tab. |
| **Token** | Not applicable. The project does not use authentication tokens, API keys (in the frontend), or JWTs. The Gemini API key is a server-side environment variable. |
| **Vite** | The frontend dev server and build tool (`npm run dev` → `vite`, `npm run build` → `vite build`). Configures React Fast Refresh and Tailwind CSS plugin. |
| **X** (in the UI) | A label used in the Header and Sidebar for closing dropdowns, navigating back, or indicating destructive actions. Not related to the X OAuth/service. |

---
