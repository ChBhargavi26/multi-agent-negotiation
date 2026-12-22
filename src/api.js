
const API_URL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? "/api" : "http://127.0.0.1:8000");

const TOKEN_STORAGE_KEY = "pactora-auth-token";

export function getAuthToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

export function setAuthToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

async function requestJson(method, path, payload) {
  const headers = { "Content-Type": "application/json" };
  const token = getAuthToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: payload !== undefined ? JSON.stringify(payload) : undefined,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Request failed (${res.status})`);
  }

  return res.json();
}

function postJson(path, payload) {
  return requestJson("POST", path, payload);
}

// System / DB Status
export function getSystemStatus() {
  return requestJson("GET", "/status");
}

// Auth API
export function registerUser(payload) {
  return postJson("/auth/register", payload);
}

export function loginUser(payload) {
  return postJson("/auth/login", payload);
}

export function loginAsGuest() {
  return postJson("/auth/guest", {});
}

export function fetchCurrentUser() {
  return requestJson("GET", "/auth/me");
}

// Database History / Agents / Scenarios API
export function fetchHistory(limit = 25) {
  return requestJson("GET", `/history?limit=${limit}`);
}

export function saveHistoryToDb(payload) {
  return postJson("/history", payload);
}

export function deleteHistoryFromDb(id) {
  return requestJson("DELETE", `/history/${encodeURIComponent(id)}`);
}

export function fetchAgentsFromDb() {
  return requestJson("GET", "/user-agents");
}

export function saveAgentToDb(payload) {
  return postJson("/user-agents", payload);
}

export function deleteAgentFromDb(id) {
  return requestJson("DELETE", `/user-agents/${encodeURIComponent(id)}`);
}

export function fetchScenariosFromDb() {
  return requestJson("GET", "/user-scenarios");
}

export function saveScenarioToDb(payload) {
  return postJson("/user-scenarios", payload);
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
