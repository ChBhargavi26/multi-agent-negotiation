const API_URL = "http://127.0.0.1:8000";

export async function runNegotiation(payload) {
  const res = await fetch(`${API_URL}/negotiate/run`, {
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

export async function runPracticeTurn(payload) {
  const res = await fetch(`${API_URL}/practice/turn`, {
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

// "Risk-Averse" -> "risk-averse", "Aggressive" -> "aggressive"
const toPersonality = (p) => String(p || "balanced").trim().toLowerCase();

export function buildPayload({ scenario, buyerAgent, sellerAgent, maxRounds = 5 }) {
  return {
    scenario,
    buyer: {
      target_price: Number(buyerAgent.minimum),
      max_budget: Number(buyerAgent.maximum),
      personality: toPersonality(buyerAgent.personality),
      communication_style: buyerAgent.communication || "Professional",
    },
    seller: {
      asking_price: Number(sellerAgent.maximum),
      min_price: Number(sellerAgent.minimum),
      personality: toPersonality(sellerAgent.personality),
      communication_style: sellerAgent.communication || "Professional",
    },
    max_rounds: maxRounds,
  };
}