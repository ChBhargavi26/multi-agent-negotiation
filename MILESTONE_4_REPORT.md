# Milestone 4 — Technical Documentation, Outcome Analytics & E2E Testing Report

## 1. Milestone 4 Deliverables Checklist

| Deliverable | Status | Implementation |
|---|---|---|
| **1. Outcome Screen** (final agreement terms, concession timeline, rounds elapsed, per-agent objective satisfaction score) | Implemented | [src/pages/ResultsDashboard.jsx](src/pages/ResultsDashboard.jsx), [src/utils/negotiationHelpers.js](src/utils/negotiationHelpers.js) |
| **2. Downloadable Transcript & Summary Report** | Implemented | `.md` Summary Report, `.txt` Transcript, `.json` Data Export, and Print/Save-as-PDF in [src/pages/ResultsDashboard.jsx](src/pages/ResultsDashboard.jsx) |
| **3. End-to-End Testing** (both modes, all 3 scenarios, all 4×4 personality combinations) | Implemented | [backend/tests/test_milestone4_e2e.py](backend/tests/test_milestone4_e2e.py) + existing unit/API suites |
| **4. Technical Documentation & Final Demonstration Guide** | Implemented | This report (`MILESTONE_4_REPORT.md`) + [README.md](README.md) |

---

## 2. System Architecture Overview

```
React + Vite Frontend (port 5173, /api proxy -> :8000)
 ├── /ai-simulation  (AiSimulationStudio.jsx) ──> POST /negotiate/run
 ├── /practice       (PracticeStudio.jsx)     ──> POST /practice/turn + POST /deadlock/check
 ├── /deadlock       (DeadlockLab.jsx)        ──> POST /deadlock/check
 ├── /arena          (NegotiationArena.jsx)   ──> /negotiate/run, /practice/turn, /deadlock/check
 └── /results        (ResultsDashboard.jsx)   ──> Satisfaction analytics, concession timeline & exports

FastAPI Backend (port 8000)
 ├── main.py          (/health, /negotiate/run, /deadlock/check, mounts /practice)
 ├── orchestrator.py  (NegotiationOrchestrator loop, turn order, deadlock intervention)
 ├── agents.py        (BuyerAgent, SellerAgent)
 ├── concession.py    (ConcessionStrategy, DeadlockDetector, propose_deadlock_resolution)
 ├── evaluator.py     (RuleBasedEvaluator)
 ├── practice.py      (/practice/turn, role-aware limit guards, fallback engine)
 ├── llm_service.py   (Google Gemini client, retries, fallback model, JSON parsing)
 └── token_tracker.py (Per-call, per-turn, and per-run Gemini token accounting)
```

---

## 3. Outcome Screen & Per-Agent Objective Satisfaction Scoring

Implemented in `computeSatisfactionScores()` and `buildConcessionTimeline()` in [src/utils/negotiationHelpers.js](src/utils/negotiationHelpers.js) and rendered in [src/pages/ResultsDashboard.jsx](src/pages/ResultsDashboard.jsx).

### Satisfaction Score Formulas
When an agreement is reached at `finalOffer`:
- **Buyer Satisfaction (0–100%)** given `target` ($T_b$) and `max_budget` ($M_b$):
  - `100%` if $\text{finalOffer} \le T_b$
  - $\text{round}\left(100 - \frac{\text{finalOffer} - T_b}{M_b - T_b} \times 70\right)$ if $T_b < \text{finalOffer} \le M_b$
  - `0%` if $\text{finalOffer} > M_b$
- **Seller Satisfaction (0–100%)** given `min_price` ($m_s$) and `asking_price` ($A_s$):
  - `100%` if $\text{finalOffer} \ge A_s$
  - $\text{round}\left(30 + \frac{\text{finalOffer} - m_s}{A_s - m_s} \times 70\right)$ if $m_s \le \text{finalOffer} < A_s$
  - `0%` if $\text{finalOffer} < m_s$
- **Overall Deal Score (0–100)**: Mean of Buyer and Seller satisfaction, adjusted by an early-convergence bonus (up to `+8` when closed before `max_rounds`) and a `-10` penalty if a deadlock remained unresolved.
- When no agreement is reached, satisfaction scales up to `40%` proportional to spread convergence achieved (`(initial_gap - final_gap) / initial_gap`).

### Concession Timeline
`buildConcessionTimeline()` tracks every Buyer and Seller turn chronologically:
- **Step $\Delta$**: Price change from that party's previous offer (`+₹X` or `-₹Y`).
- **Spread Gap**: Remaining gap ($\max(0, \text{seller\_offer} - \text{buyer\_offer})$) after each turn.
- Visualized with `OfferConvergenceChart` (including ZOPA band and accessible semantic data table) plus a turn-by-turn table.

### Export Formats
1. **Summary Report (`.md`)** — `buildMarkdownReport()`: Markdown summary with metadata, per-agent objective satisfaction table, concession timeline table, deadlock summary, and full transcript.
2. **Transcript (`.txt`)** — `buildTextTranscript()`: Formatted plain-text transcript with turn reasoning and token counts.
3. **Structured Export (`.json`)** — Raw run payload + computed `analytics` object.
4. **Print / Save as PDF** — `@media print` stylesheet hides navigation chrome for clean browser PDF printing.

---

## 4. End-to-End Test Matrix

[backend/tests/test_milestone4_e2e.py](backend/tests/test_milestone4_e2e.py) verifies:
- **AI vs AI (`/negotiate/run`)** across all 3 scenarios (`Vendor Pricing Negotiation`, `Job Offer Negotiation`, `Project Budget Allocation`).
- **AI vs AI (`/negotiate/run` + `/deadlock/check`)** across all **16 (`4 × 4`) personality combinations** (`aggressive`, `collaborative`, `risk-averse`, `balanced` for Buyer × Seller).
- **Practice Mode (`/practice/turn`)** across both roles (Human as Buyer vs AI Seller; Human as Seller vs AI Buyer), all 3 scenarios, and all 4 AI personalities.

---

## 5. Final Demonstration Walkthrough

1. **Start Backend & Frontend**:
   - Backend: `cd backend && .\venv\Scripts\python.exe -m uvicorn main:app --reload --port 8000`
   - Frontend: `npm run dev` (open `http://localhost:5173`)
2. **AI vs AI Simulation (`/ai-simulation`)**:
   - Pick a scenario and preset (*Balanced Deal*, *Tight Margin*, or *Deadlock Test*), verify the ZOPA bar, and click **Start Simulation** to observe autonomous turns and price convergence.
3. **Practice Mode (`/practice`)**:
   - Choose **Buyer** or **Seller**, pick an opponent (and optionally enable the offline rule-based practice bot), type natural offers in chat (e.g., `"I can offer 58000"`), and watch **Current Offer** update automatically as you negotiate.
4. **Deadlock Detection Lab (`/deadlock`)**:
   - Load any preset (e.g., *Price Oscillation* or *Repeated Standoff*), inspect the ZOPA bar & trajectory chart, and click **Apply Fix & Re-check** to watch automated deadlock resolution clear the stall.
5. **Outcome & Report (`/results`)**:
   - Review final agreement terms, Buyer/Seller objective satisfaction scores, concession timeline, and download the `.md` summary report, `.txt` transcript, `.json` data, or print to PDF.
