export const DEFAULT_AGENTS = [
  {
    id: "f1",
    name: "Alex Morgan",
    role: "Business Negotiator",
    personality: "Aggressive",
    minimum: "75000",
    maximum: "120000",
    communication: "Direct and assertive",
    goal: "Secure the strongest possible pricing terms.",
  },
  {
    id: "f2",
    name: "Sarah Chen",
    role: "HR Negotiator",
    personality: "Collaborative",
    minimum: "50000",
    maximum: "85000",
    communication: "Friendly and cooperative",
    goal: "Reach a sustainable win-win agreement.",
  },
  {
    id: "f3",
    name: "James Wilson",
    role: "Financial Advisor",
    personality: "Risk-Averse",
    minimum: "60000",
    maximum: "90000",
    communication: "Analytical and cautious",
    goal: "Avoid downside risk and lock in predictable terms.",
  },
];

export const DEFAULT_SCENARIOS = [
  "Vendor Pricing Negotiation",
  "Job Offer Negotiation",
  "Enterprise Software Licence",
  "Project Budget Allocation",
];

export const PERSONALITY_OPTIONS = [
  "Balanced",
  "Collaborative",
  "Aggressive",
  "Risk-Averse",
];

export const COMMUNICATION_STYLES = [
  "Professional",
  "Direct and assertive",
  "Friendly and cooperative",
  "Analytical and cautious",
  "Persuasive",
];

export function formatMoney(value) {
  if (value === null || value === undefined || value === "") return "—";
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return "—";
  return `₹${numeric.toLocaleString("en-IN")}`;
}

/**
 * Extract the most likely numeric price offer from a chat message.
 * Supports formats like "58000", "₹62,500", "60k", "62.5k", "1.2 lakh".
 * Ignores percentages ("5%"), round references ("round 2"), and tiny counts (< 100 without suffix).
 */
export function extractOfferFromText(text) {
  if (!text || typeof text !== "string") return null;

  // Strip phrases like "round 2", "5%", "2 days/weeks/months/years/rounds"
  const sanitized = text
    .replace(/\bround\s*\d+\b/gi, " ")
    .replace(/\d+(?:\.\d+)?\s*%/g, " ")
    .replace(/\b\d+(?:\.\d+)?\s*(?:days?|weeks?|months?|years?|rounds?|hours?|minutes?)\b/gi, " ");

  const regex = /(?:₹|\$|rs\.?|inr)?\s*(\d{1,3}(?:,\d{2,3})+|\d+(?:\.\d+)?)\s*(k|thousand|lakh|lac|cr|crore)?\b/gi;
  let lastMatch = null;
  let m;

  while ((m = regex.exec(sanitized)) !== null) {
    const rawNum = Number(m[1].replace(/,/g, ""));
    if (!Number.isFinite(rawNum) || rawNum <= 0) continue;

    const unit = (m[2] || "").toLowerCase();
    let value = rawNum;
    if (unit === "k" || unit === "thousand") {
      value = rawNum * 1000;
    } else if (unit === "lakh" || unit === "lac") {
      value = rawNum * 100000;
    } else if (unit === "cr" || unit === "crore") {
      value = rawNum * 10000000;
    } else if (rawNum < 100) {
      // Ignore small standalone numbers like "2" or "10" unless they had a multiplier
      continue;
    }

    lastMatch = Math.round(value);
  }

  return lastMatch;
}

export function loadSavedAgents() {
  try {
    const saved = JSON.parse(localStorage.getItem("negotiation-agents") || "null");
    if (Array.isArray(saved) && saved.length >= 2) {
      return saved.map((agent, idx) => ({
        ...DEFAULT_AGENTS[idx % DEFAULT_AGENTS.length],
        ...agent,
        id: String(agent.id ?? `agent-${idx}`),
      }));
    }
  } catch {
    // Ignore invalid storage
  }
  return DEFAULT_AGENTS;
}

export function loadScenarioOptions() {
  const options = [...DEFAULT_SCENARIOS];
  let activeTitle = null;
  try {
    const active = JSON.parse(sessionStorage.getItem("active-negotiation-scenario") || "null");
    if (active?.title?.trim()) {
      activeTitle = active.title.trim();
      if (!options.includes(activeTitle)) options.unshift(activeTitle);
    }
  } catch {
    // Ignore invalid storage
  }
  try {
    const saved = JSON.parse(localStorage.getItem("negotiation-scenarios") || "[]");
    if (Array.isArray(saved)) {
      for (const item of saved) {
        const title = item?.title?.trim();
        if (title && !options.includes(title)) options.push(title);
      }
    }
  } catch {
    // Ignore invalid storage
  }
  return { options, initialScenario: activeTitle || DEFAULT_SCENARIOS[0] };
}

export function loadActiveSimulation() {
  try {
    return JSON.parse(sessionStorage.getItem("active-negotiation-simulation") || "null");
  } catch {
    return null;
  }
}

export function loadLatestResult() {
  try {
    return JSON.parse(sessionStorage.getItem("negotiation-result") || "null");
  } catch {
    return null;
  }
}

export function saveLatestResult(payload) {
  sessionStorage.setItem("negotiation-result", JSON.stringify(payload));
}

export function saveDeadlockDraft(payload) {
  sessionStorage.setItem("deadlock-lab-draft", JSON.stringify(payload));
}

export function loadDeadlockDraft() {
  try {
    return JSON.parse(sessionStorage.getItem("deadlock-lab-draft") || "null");
  } catch {
    return null;
  }
}

export function mapBackendStatus(backendStatus) {
  switch (backendStatus) {
    case "AGREEMENT_REACHED":
      return "Agreement reached";
    case "DEADLOCK_DETECTED":
      return "Deadlock detected";
    case "MAX_ROUNDS_REACHED":
      return "Max rounds reached";
    case "NEGOTIATION_FAILED":
      return "Negotiation failed";
    default:
      return "Negotiation ended";
  }
}

export function formatBackendError(err) {
  const msg = err?.message || "";
  if (/GEMINI_API_KEY is missing/i.test(msg)) {
    return "GEMINI_API_KEY is missing in backend/.env. Add a valid key or switch Practice Mode to the Local Rule-Based engine.";
  }
  if (/503|high demand|UNAVAILABLE/i.test(msg)) {
    return "Gemini is currently busy. Try again shortly or use the Local Rule-Based engine in Practice Mode.";
  }
  if (/Failed to fetch|NetworkError|ECONNREFUSED/i.test(msg)) {
    return "Could not reach the FastAPI backend on http://127.0.0.1:8000. Make sure the backend server is running.";
  }
  return msg || "Could not complete request. Check that the backend is running on port 8000.";
}

export function computeZopa({ buyerTarget, buyerMax, sellerMin, sellerAsking }) {
  const bt = Number(buyerTarget);
  const bm = Number(buyerMax);
  const sm = Number(sellerMin);
  const sa = Number(sellerAsking);

  const valid =
    [bt, bm, sm, sa].every((n) => Number.isFinite(n) && n > 0) &&
    bt <= bm &&
    sm <= sa;

  if (!valid) {
    return {
      valid: false,
      feasible: false,
      zopaLow: null,
      zopaHigh: null,
      zopaWidth: 0,
      midpoint: null,
      infeasibilityGap: null,
    };
  }

  const feasible = bm >= sm;
  const zopaLow = feasible ? Math.max(bt, sm) : null;
  const zopaHigh = feasible ? Math.min(bm, sa) : null;
  const zopaWidth = feasible && zopaHigh >= zopaLow ? zopaHigh - zopaLow : 0;
  const midpoint = feasible ? Math.round((Math.max(bt, sm) + Math.min(bm, sa)) / 2) : null;
  const infeasibilityGap = feasible ? 0 : sm - bm;

  return {
    valid: true,
    feasible,
    zopaLow,
    zopaHigh,
    zopaWidth,
    midpoint,
    infeasibilityGap,
  };
}

/**
 * Convert turn history into per-round chart series with buyer, seller, and gap.
 */
export function buildRoundChartSeries(turns = []) {
  const byRound = new Map();
  let lastBuyer = null;
  let lastSeller = null;

  turns.forEach((turn, idx) => {
    if (!turn || turn.type === "system") return;
    const speaker = (turn.speakerRole || turn.type || turn.speaker || "").toLowerCase();
    const isBuyer = speaker === "buyer" || speaker.startsWith("buyer");
    const isSeller = speaker === "seller" || speaker.startsWith("seller");
    if (!isBuyer && !isSeller) return;

    const round = Number(turn.round) || Math.floor(idx / 2) + 1;
    const offer = turn.offer == null || turn.offer === "" ? null : Number(turn.offer);

    if (!byRound.has(round)) {
      byRound.set(round, {
        round,
        label: `R${round}`,
        buyer: lastBuyer,
        seller: lastSeller,
        gap: null,
        buyerAction: null,
        sellerAction: null,
      });
    }

    const row = byRound.get(round);
    if (isBuyer && Number.isFinite(offer)) {
      lastBuyer = offer;
      row.buyer = offer;
      row.buyerAction = turn.action || "COUNTER";
    }
    if (isSeller && Number.isFinite(offer)) {
      lastSeller = offer;
      row.seller = offer;
      row.sellerAction = turn.action || "COUNTER";
    }
    if (row.buyer != null && row.seller != null) {
      row.gap = Math.max(0, row.seller - row.buyer);
    }
  });

  return Array.from(byRound.values()).sort((a, b) => a.round - b.round);
}
