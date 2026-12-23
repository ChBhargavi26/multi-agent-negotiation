import { getAuthToken, saveHistoryToDb } from "../api";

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
  const enriched = {
    id: payload.id || `run-${Date.now()}`,
    ...payload,
  };
  sessionStorage.setItem("negotiation-result", JSON.stringify(enriched));
  try {
    const existing = JSON.parse(localStorage.getItem("negotiation-history") || "[]");
    const list = Array.isArray(existing) ? existing : [];
    const filtered = list.filter((item) => item?.id !== enriched.id);
    localStorage.setItem("negotiation-history", JSON.stringify([enriched, ...filtered].slice(0, 15)));
  } catch {
    // Ignore localStorage quota/parse issues
  }
  if (!enriched.demo && getAuthToken()) {
    saveHistoryToDb(enriched).catch(() => {
      // Non-fatal if backend DB is unreachable
    });
  }
}

export function loadNegotiationHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem("negotiation-history") || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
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

export function savePracticeDraft(payload) {
  try {
    sessionStorage.setItem("practice-session-draft", JSON.stringify(payload));
  } catch {
    // Ignore storage issues
  }
}

export function loadPracticeDraft() {
  try {
    return JSON.parse(sessionStorage.getItem("practice-session-draft") || "null");
  } catch {
    return null;
  }
}

export function clearPracticeDraft() {
  try {
    sessionStorage.removeItem("practice-session-draft");
  } catch {
    // Ignore storage issues
  }
}

export function applyDeadlockResolutionToStoredResult({
  resultId,
  turns = [],
  resolution = null,
  resolved = true,
}) {
  const mapTurn = (t, idx) => ({
    round: t.round ?? Math.floor(idx / 2) + 1,
    speaker: t.speaker === "seller" ? "Seller Agent" : "Buyer Agent",
    type: t.speaker === "seller" ? "seller" : "buyer",
    action: t.action || "COUNTER",
    offer: t.offer == null ? null : Number(t.offer),
    text: t.message || t.text || `Proposed ${formatMoney(t.offer)} via Deadlock Lab.`,
    reasoning: t.reasoning || "Applied via Deadlock Lab compromise resolution.",
  });

  const patchItem = (item) => {
    if (!item || (resultId && item.id !== resultId)) return item;
    const baseConv = Array.isArray(item.conversation) ? item.conversation : [];
    const existingCount = baseConv.filter((c) => c.type !== "system").length;
    const appendedRaw = turns.slice(existingCount);
    const nextConv = [...baseConv, ...appendedRaw.map(mapTurn)];

    const nextFinalOffer =
      resolution?.close_gap && (resolution?.compromise_offer != null || resolution?.suggested_seller_offer != null)
        ? Number(resolution.compromise_offer ?? resolution.suggested_seller_offer ?? item.finalOffer)
        : item.finalOffer;

    const nextOutcome =
      resolved && resolution?.close_gap && nextFinalOffer != null
        ? "Agreement reached"
        : item.outcome;

    const nextRounds = Math.max(
      Number(item.rounds) || 1,
      ...turns.map((t) => Number(t.round) || 1)
    );

    const nextAnalytics = computeSatisfactionScores({
      outcome: nextOutcome,
      finalOffer: nextFinalOffer,
      rounds: nextRounds,
      maxRounds: item.maxRounds ?? nextRounds,
      buyerProfile: item.buyerProfile,
      sellerProfile: item.sellerProfile,
      conversation: nextConv,
      deadlockDetected: true,
      deadlockResolved: Boolean(resolved),
    });

    return {
      ...item,
      outcome: nextOutcome,
      finalOffer: nextFinalOffer,
      rounds: nextRounds,
      score: nextAnalytics.overallScore,
      deadlockDetected: true,
      deadlockResolved: Boolean(resolved),
      conversation: nextConv,
    };
  };

  try {
    const latest = loadLatestResult();
    if (latest && (!resultId || latest.id === resultId)) {
      sessionStorage.setItem("negotiation-result", JSON.stringify(patchItem(latest)));
    }
  } catch {
    // Ignore storage issues
  }

  try {
    const existing = JSON.parse(localStorage.getItem("negotiation-history") || "[]");
    if (Array.isArray(existing)) {
      const updatedList = existing.map((item) => patchItem(item));
      localStorage.setItem("negotiation-history", JSON.stringify(updatedList));
    }
  } catch {
    // Ignore localStorage issues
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

/**
 * Build a turn-by-turn concession timeline from a negotiation conversation.
 */
export function buildConcessionTimeline(conversation = []) {
  let prevBuyer = null;
  let prevSeller = null;
  const events = [];

  conversation.forEach((turn, index) => {
    if (!turn || turn.type === "system") return;
    const isBuyer = turn.type === "buyer";
    const isSeller = turn.type === "seller";
    if (!isBuyer && !isSeller) return;

    const offer = turn.offer == null || turn.offer === "" ? null : Number(turn.offer);
    const round = Number(turn.round) || Math.floor(events.length / 2) + 1;
    let delta = null;
    let concession = 0;

    if (offer != null && Number.isFinite(offer)) {
      if (isBuyer) {
        if (prevBuyer != null) {
          delta = offer - prevBuyer;
          concession = Math.max(0, offer - prevBuyer);
        }
        prevBuyer = offer;
      } else {
        if (prevSeller != null) {
          delta = offer - prevSeller;
          concession = Math.max(0, prevSeller - offer);
        }
        prevSeller = offer;
      }
    }

    const spreadAfter =
      prevBuyer != null && prevSeller != null ? Math.max(0, prevSeller - prevBuyer) : null;

    events.push({
      index,
      round,
      side: isBuyer ? "buyer" : "seller",
      speaker: turn.speaker || (isBuyer ? "Buyer" : "Seller"),
      action: String(turn.action || "COUNTER").toUpperCase(),
      offer,
      delta,
      concession,
      spreadAfter,
      text: turn.text || "",
      reasoning: turn.reasoning || "",
    });
  });

  return events;
}

/**
 * Compute Milestone 4 per-agent objective satisfaction scores (0-100%) and concession totals.
 */
export function computeSatisfactionScores({
  outcome = "",
  finalOffer = null,
  rounds = 1,
  maxRounds = 6,
  buyerProfile = null,
  sellerProfile = null,
  conversation = [],
  deadlockDetected = false,
  deadlockResolved = false,
} = {}) {
  const timeline = buildConcessionTimeline(conversation);
  const agreed = outcome === "Agreement reached" || outcome === "AGREEMENT_REACHED";

  const buyerOffers = timeline.filter((t) => t.side === "buyer" && t.offer != null).map((t) => t.offer);
  const sellerOffers = timeline.filter((t) => t.side === "seller" && t.offer != null).map((t) => t.offer);

  const buyerOpening = buyerOffers[0] ?? null;
  const sellerOpening = sellerOffers[0] ?? null;
  const buyerTotalConcession = timeline
    .filter((t) => t.side === "buyer")
    .reduce((sum, t) => sum + (t.concession || 0), 0);
  const sellerTotalConcession = timeline
    .filter((t) => t.side === "seller")
    .reduce((sum, t) => sum + (t.concession || 0), 0);

  const bt = buyerProfile?.target != null ? Number(buyerProfile.target) : buyerOpening;
  const bm = buyerProfile?.max != null ? Number(buyerProfile.max) : null;
  const sm = sellerProfile?.min != null ? Number(sellerProfile.min) : null;
  const sa = sellerProfile?.asking != null ? Number(sellerProfile.asking) : sellerOpening;

  let buyerScore = null;
  let sellerScore = null;
  let buyerSummary = "Objective bounds unavailable";
  let sellerSummary = "Objective bounds unavailable";

  const dealPrice = finalOffer != null ? Number(finalOffer) : null;

  if (agreed && dealPrice != null) {
    if (bt != null && bm != null && bm > bt) {
      if (dealPrice <= bt) {
        buyerScore = 100;
      } else if (dealPrice <= bm) {
        buyerScore = Math.round(100 - ((dealPrice - bt) / (bm - bt)) * 70);
      } else {
        buyerScore = 0;
      }
      const savedVsMax = bm - dealPrice;
      buyerSummary =
        savedVsMax >= 0
          ? `Closed ${formatMoney(savedVsMax)} below max budget (${formatMoney(bm)})`
          : `Exceeded max budget by ${formatMoney(Math.abs(savedVsMax))}`;
    } else if (buyerOpening != null && sellerOpening != null && sellerOpening > buyerOpening) {
      buyerScore = Math.max(25, Math.min(100, Math.round(100 - ((dealPrice - buyerOpening) / (sellerOpening - buyerOpening)) * 60)));
      buyerSummary = `Settled at ${formatMoney(dealPrice)} from opening ${formatMoney(buyerOpening)}`;
    } else {
      buyerScore = 82;
      buyerSummary = `Agreement reached at ${formatMoney(dealPrice)}`;
    }

    if (sm != null && sa != null && sa > sm) {
      if (dealPrice >= sa) {
        sellerScore = 100;
      } else if (dealPrice >= sm) {
        sellerScore = Math.round(30 + ((dealPrice - sm) / (sa - sm)) * 70);
      } else {
        sellerScore = 0;
      }
      const aboveFloor = dealPrice - sm;
      sellerSummary =
        aboveFloor >= 0
          ? `Captured ${formatMoney(aboveFloor)} above minimum floor (${formatMoney(sm)})`
          : `Below minimum floor by ${formatMoney(Math.abs(aboveFloor))}`;
    } else if (buyerOpening != null && sellerOpening != null && sellerOpening > buyerOpening) {
      sellerScore = Math.max(25, Math.min(100, Math.round(40 + ((dealPrice - buyerOpening) / (sellerOpening - buyerOpening)) * 60)));
      sellerSummary = `Settled at ${formatMoney(dealPrice)} from asking ${formatMoney(sellerOpening)}`;
    } else {
      sellerScore = 82;
      sellerSummary = `Agreement reached at ${formatMoney(dealPrice)}`;
    }
  } else {
    // Non-agreement outcome: reflect closing progress vs initial spread
    const lastB = buyerOffers[buyerOffers.length - 1] ?? null;
    const lastS = sellerOffers[sellerOffers.length - 1] ?? null;
    const initGap = buyerOpening != null && sellerOpening != null ? Math.max(1, sellerOpening - buyerOpening) : null;
    const endGap = lastB != null && lastS != null ? Math.max(0, lastS - lastB) : null;
    const convergencePct =
      initGap != null && endGap != null ? Math.max(0, Math.min(100, Math.round(((initGap - endGap) / initGap) * 100))) : 0;

    buyerScore = Math.min(40, Math.round(convergencePct * 0.4));
    sellerScore = Math.min(40, Math.round(convergencePct * 0.4));
    buyerSummary = `No agreement reached (${outcome || "ended"})`;
    sellerSummary = `No agreement reached (${outcome || "ended"})`;
  }

  const speedBonus = agreed && maxRounds > 0 ? Math.max(0, Math.round(((maxRounds - rounds) / maxRounds) * 8)) : 0;
  const deadlockPenalty = deadlockDetected && !deadlockResolved ? 10 : 0;
  const avgSatisfaction =
    buyerScore != null && sellerScore != null ? Math.round((buyerScore + sellerScore) / 2) : 50;
  const overallScore = agreed
    ? Math.max(30, Math.min(100, avgSatisfaction + speedBonus - deadlockPenalty))
    : Math.max(15, Math.min(55, avgSatisfaction));

  return {
    agreed,
    overallScore,
    buyerScore: buyerScore ?? 0,
    sellerScore: sellerScore ?? 0,
    buyerSummary,
    sellerSummary,
    buyerTotalConcession,
    sellerTotalConcession,
    buyerOpening,
    sellerOpening,
    timeline,
  };
}

export function buildTextTranscript(result, analytics) {
  const lines = [
    "================================================================",
    "PACTORA — NEGOTIATION TRANSCRIPT & SUMMARY REPORT",
    "================================================================",
    `Scenario       : ${result?.scenario || "Negotiation"}`,
    `Mode           : ${result?.mode === "ai" ? "AI vs AI" : "Human vs AI"}`,
    `Outcome        : ${result?.outcome || "N/A"}`,
    `Final Offer    : ${result?.finalOffer != null ? formatMoney(result.finalOffer) : "None"}`,
    `Rounds Elapsed : ${result?.rounds ?? "—"}`,
    `Completed At   : ${result?.completedAt || new Date().toISOString()}`,
    "",
    "--- PER-AGENT OBJECTIVE SATISFACTION ---",
    `Overall Score  : ${analytics.overallScore}/100`,
    `Buyer (${result?.buyerProfile?.name || "Buyer"}): ${analytics.buyerScore}% — ${analytics.buyerSummary}`,
    `  Total Concessions: ${formatMoney(analytics.buyerTotalConcession)}`,
    `Seller (${result?.sellerProfile?.name || "Seller"}): ${analytics.sellerScore}% — ${analytics.sellerSummary}`,
    `  Total Concessions: ${formatMoney(analytics.sellerTotalConcession)}`,
    "",
    "--- DEADLOCK SUMMARY ---",
    `Detected       : ${result?.deadlockDetected ? "Yes" : "No"}`,
  ];

  if (result?.deadlockDetected) {
    lines.push(`Type / Round   : ${result.deadlockType || "unknown"} (Round ${result.deadlockRound ?? "—"})`);
    lines.push(`Resolved       : ${result.deadlockResolved ? "Yes" : "No"} (${result.resolutionAttempts ?? 0} attempt(s))`);
    if (result.deadlockReason) lines.push(`Reason         : ${result.deadlockReason}`);
  }

  lines.push("", "--- CONCESSION TIMELINE & TRANSCRIPT ---");
  (result?.conversation || []).forEach((turn, idx) => {
    const roundLabel = turn.round ? `[Round ${turn.round}]` : `[Event ${idx + 1}]`;
    const actionLabel = turn.action ? ` (${turn.action})` : "";
    const offerLabel = turn.offer != null ? ` | Offer: ${formatMoney(turn.offer)}` : "";
    lines.push(`${roundLabel} ${turn.speaker}${actionLabel}${offerLabel}`);
    lines.push(`  Message  : ${turn.text || ""}`);
    if (turn.reasoning) {
      lines.push(`  Reasoning: ${turn.reasoning}`);
    }
  });

  if (result?.usage?.total?.total_tokens != null) {
    lines.push(
      "",
      "--- TOKEN USAGE ---",
      `Total Tokens   : ${Number(result.usage.total.total_tokens).toLocaleString("en-IN")} (${result.usage.total.calls ?? 0} Gemini call(s))`
    );
  }

  return lines.join("\n");
}

export function buildMarkdownReport(result, analytics) {
  const rows = analytics.timeline
    .map(
      (ev) =>
        `| R${ev.round} | ${ev.speaker} | ${ev.action} | ${ev.offer != null ? formatMoney(ev.offer) : "—"} | ${
          ev.delta != null && ev.delta !== 0
            ? `${ev.delta > 0 ? "+" : "-"}${formatMoney(Math.abs(ev.delta))}`
            : "—"
        } | ${ev.spreadAfter != null ? formatMoney(ev.spreadAfter) : "—"} |`
    )
    .join("\n");

  const transcriptBlocks = (result?.conversation || [])
    .map((turn, idx) => {
      const head = `**${turn.speaker}** (${turn.round ? `Round ${turn.round}` : `Event ${idx + 1}`}${
        turn.action ? ` · ${turn.action}` : ""
      }${turn.offer != null ? ` · ${formatMoney(turn.offer)}` : ""})`;
      const reason = turn.reasoning ? `\n> *Reasoning:* ${turn.reasoning}` : "";
      return `${head}\n${turn.text || ""}${reason}`;
    })
    .join("\n\n");

  return `# Pactora Negotiation Outcome Report

- **Scenario:** ${result?.scenario || "Negotiation"}
- **Mode:** ${result?.mode === "ai" ? "AI vs AI" : "Human vs AI"}
- **Outcome:** ${result?.outcome || "N/A"}
- **Final Agreement Price:** ${result?.finalOffer != null ? formatMoney(result.finalOffer) : "No deal"}
- **Rounds Elapsed:** ${result?.rounds ?? "—"}
- **Completed At:** ${result?.completedAt || new Date().toISOString()}

## Per-Agent Objective Satisfaction

| Party | Satisfaction Score | Total Concessions | Assessment |
|---|---:|---:|---|
| Buyer (${result?.buyerProfile?.name || "Buyer"}) | **${analytics.buyerScore}%** | ${formatMoney(analytics.buyerTotalConcession)} | ${analytics.buyerSummary} |
| Seller (${result?.sellerProfile?.name || "Seller"}) | **${analytics.sellerScore}%** | ${formatMoney(analytics.sellerTotalConcession)} | ${analytics.sellerSummary} |
| **Overall Deal Score** | **${analytics.overallScore}/100** | — | ${result?.terminationReason || result?.outcome || "Completed"} |

## Concession Timeline

| Round | Speaker | Action | Offer | Change | Spread Gap |
|---|---|---|---:|---:|---:|
${rows || "| — | No offer turns logged | — | — | — | — |"}

## Deadlock Summary

- **Deadlock Detected:** ${result?.deadlockDetected ? `Yes (${result.deadlockType || "stalled"} at Round ${result.deadlockRound ?? "—"})` : "No"}
- **Resolution Status:** ${result?.deadlockDetected ? (result.deadlockResolved ? "Resolved" : "Unresolved") : "Not required"}

## Full Transcript

${transcriptBlocks}
`;
}
