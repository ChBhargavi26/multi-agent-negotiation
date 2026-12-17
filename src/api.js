
const API_URL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? "/api" : "http://127.0.0.1:8000");

async function postJson(path, payload) {
  const res = await fetch(`${API_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Request failed (${res.status})`);
  }

  return res.json();
}

// Negotiation API
export function runNegotiation(payload) {
  return postJson("/negotiate/run", payload);
}

// Practice mode API
export function runPracticeTurn(payload) {
  return postJson("/practice/turn", payload);
}

// Deadlock detection API
export function checkDeadlock(payload) {
  return postJson("/deadlock/check", payload);
}

// "Risk-Averse" -> "risk-averse"
const toPersonality = (p) =>
  String(p || "balanced").trim().toLowerCase();

export function buildPayload({
  scenario,
  buyerAgent,
  sellerAgent,
  maxRounds = 5,
  startingSpeaker = "buyer",
}) {
  return {
    scenario,
    buyer: {
      target_price: Number(buyerAgent.minimum),
      max_budget: Number(buyerAgent.maximum),
      personality: toPersonality(buyerAgent.personality),
      communication_style:
        buyerAgent.communication || "Professional",
    },
    seller: {
      asking_price: Number(sellerAgent.maximum),
      min_price: Number(sellerAgent.minimum),
      personality: toPersonality(sellerAgent.personality),
      communication_style:
        sellerAgent.communication || "Professional",
    },
    max_rounds: maxRounds,
    starting_speaker: startingSpeaker,
  };
}

export function buildPracticePayload({
  scenario,
  aiAgent,
  aiRole = "seller",
  history = [],
  humanOffer,
  humanMessage,
  roundNo = 1,
  maxRounds = 5,
  useFallback = false,
}) {
  const isBuyer = aiRole === "buyer";
  const humanType = isBuyer ? "seller" : "buyer";

  return {
    scenario,
    ai: {
      role: aiRole,
      goal_price: Number(
        isBuyer ? aiAgent.minimum : aiAgent.maximum
      ),
      limit_price: Number(
        isBuyer ? aiAgent.maximum : aiAgent.minimum
      ),
      personality: toPersonality(aiAgent.personality),
      communication_style:
        aiAgent.communication || "Professional",
    },
    history: history
      .filter((turn) => turn.type !== "system")
      .map((turn) => ({
        speaker:
          typeof turn.isHuman === "boolean"
            ? (turn.isHuman ? "human" : "ai")
            : (turn.type === humanType ? "human" : "ai"),
        message: turn.text || "",
        offer: turn.offer == null ? null : Number(turn.offer),
        action: turn.action || "",
      })),
    human_offer:
      humanOffer == null ? null : Number(humanOffer),
    human_message: humanMessage,
    round_no: roundNo,
    max_rounds: maxRounds,
    use_fallback: Boolean(useFallback),
  };
}

export function buildDeadlockCheckPayload({
  turns = [],
  buyerAgent,
  sellerAgent,
}) {
  return {
    history: turns
      .filter((turn) => turn.type !== "system")
      .map((turn, index) => ({
        round: turn.round ?? Math.floor(index / 2) + 1,
        speaker: turn.type === "seller" ? "seller" : "buyer",
        message: turn.text || "",
        offer: turn.offer == null ? null : Number(turn.offer),
        action: turn.action || "COUNTER",
      })),
    buyer_target: buyerAgent?.minimum
      ? Number(buyerAgent.minimum)
      : null,
    buyer_max_budget: buyerAgent?.maximum
      ? Number(buyerAgent.maximum)
      : null,
    seller_asking: sellerAgent?.maximum
      ? Number(sellerAgent.maximum)
      : null,
    seller_min_price: sellerAgent?.minimum
      ? Number(sellerAgent.minimum)
      : null,
    buyer_personality: toPersonality(buyerAgent?.personality),
    seller_personality: toPersonality(sellerAgent?.personality),
  };
}
