import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Send,
  Handshake,
  RotateCcw,
  Clock,
  Target,
  Trophy,
  Bot,
  Loader2,
  User,
} from "lucide-react";
import { runNegotiation, buildPayload } from "../api";
import TokenUsage from "../TokenUsage";

const API_URL = "http://127.0.0.1:8000";

const FALLBACK_AGENTS = [
  { id: "f1", name: "Alex Morgan", personality: "Aggressive", minimum: "75000", maximum: "120000", communication: "Direct and assertive" },
  { id: "f2", name: "Sarah Chen", personality: "Collaborative", minimum: "50000", maximum: "85000", communication: "Friendly and cooperative" },
  { id: "f3", name: "James Wilson", personality: "Risk-Averse", minimum: "60000", maximum: "90000", communication: "Analytical and cautious" },
];

function loadAgents() {
  try {
    const saved = JSON.parse(localStorage.getItem("negotiation-agents") || "null");
    if (Array.isArray(saved) && saved.length >= 2) return saved;
  } catch {
    /* ignore */
  }
  return FALLBACK_AGENTS;
}

const WELCOME = {
  speaker: "AI Negotiator",
  text: "Welcome! Let's discuss a mutually beneficial agreement.",
  type: "ai",
};

const inr = (v) => `₹${Number(v).toLocaleString("en-IN")}`;

// Reads a price from the message, e.g. "65000", "65,000", "65k", "1.2 lakh".
// Numbers below 1,000 are ignored, so "round 2" is not treated as an offer.
function priceFromText(text) {
  const clean = String(text).replace(/,/g, "");
  for (const m of clean.matchAll(/(\d+(?:\.\d+)?)\s*(lakhs?|k|l)?(?![a-z])/gi)) {
    let v = parseFloat(m[1]);
    const unit = (m[2] || "").toLowerCase();
    if (unit === "k") v *= 1000;
    else if (unit === "l" || unit === "lakh" || unit === "lakhs") v *= 100000;
    if (v >= 1000) return v;
  }
  return null;
}

export default function NegotiationArena() {
  const navigate = useNavigate();

  const [simulation] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem("active-negotiation-simulation"));
    } catch {
      return null;
    }
  });

  const [agents] = useState(loadAgents);
  const [buyerId, setBuyerId] = useState(String(agents[0].id));
  const [sellerId, setSellerId] = useState(String(agents[1].id));
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [aiRun, setAiRun] = useState(false);
  const [usage, setUsage] = useState(null);

  // Practice Mode (human vs AI)
  const [humanRole, setHumanRole] = useState("buyer");
  const [opponentId, setOpponentId] = useState(String(agents[1].id));
  const [thinking, setThinking] = useState(false);
  const [practiceUsed, setPracticeUsed] = useState(false);

  const [round, setRound] = useState(1);
  const [offer, setOffer] = useState(50000);
  const [message, setMessage] = useState("");
  const [history, setHistory] = useState([WELCOME]);
  const [status, setStatus] = useState("Negotiation in progress");

  const [maxRoundsState, setMaxRoundsState] = useState(simulation?.rounds || 5);
  const maxRounds = maxRoundsState;
  const scenario = simulation?.scenario || "Salary Negotiation";
  const mode = simulation?.mode || "human";

  const inProgress = status === "Negotiation in progress";

  const sendMessage = async () => {
    if (!message.trim() || !inProgress || thinking) return;
    setError("");

    const opponent = agents.find((a) => String(a.id) === opponentId);
    const oMin = Number(opponent?.minimum);
    const oMax = Number(opponent?.maximum);
    // Price typed in the message wins; otherwise use the Offer Management box.
    const humanOffer = priceFromText(message) ?? Number(offer);

    if (!opponent || ![oMin, oMax].every((n) => Number.isFinite(n) && n > 0) || oMin > oMax) {
      setError("The AI opponent needs valid minimum and maximum values (see Agent Configuration).");
      return;
    }
    if (!(humanOffer > 0)) {
      setError("Enter an offer above 0 in Offer Management, or type a price in your message.");
      return;
    }

    const text = message.trim();
    const aiBuyer = humanRole === "seller";

    // History sent to the backend: only real practice turns, before this move.
    const apiHistory = history
      .filter((h) => h.turn)
      .map((h) => ({ speaker: h.turn, message: h.text, offer: h.offer ?? null, action: h.action || "" }));

    const humanItem = {
      speaker: `You (${humanRole === "buyer" ? "Buyer" : "Seller"})`,
      text,
      type: "human",
      turn: "human",
      offer: humanOffer,
      action: "OFFER",
    };

    setHistory((prev) => [...prev, humanItem]);
    setMessage("");
    setOffer(humanOffer);
    setThinking(true);
    setPracticeUsed(true);

    try {
      const res = await fetch(`${API_URL}/practice/turn`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scenario,
          ai: {
            role: aiBuyer ? "buyer" : "seller",
            // Buyer: target = minimum, budget = maximum. Seller: asking = maximum, floor = minimum.
            goal_price: aiBuyer ? oMin : oMax,
            limit_price: aiBuyer ? oMax : oMin,
            personality: String(opponent.personality || "balanced").trim().toLowerCase(),
            communication_style: opponent.communication || "Professional",
          },
          history: apiHistory,
          human_offer: humanOffer,
          human_message: text,
          round_no: round,
          max_rounds: maxRounds,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `Request failed (${res.status})`);
      }
      const r = await res.json();

      const aiItem = {
        speaker: `${opponent.name} (${aiBuyer ? "Buyer" : "Seller"})`,
        text: r.message || "(no message)",
        type: "ai",
        turn: "ai",
        offer: r.offer ?? null,
        action: String(r.decision || "").toUpperCase(),
        reasoning: r.reasoning || "",
      };

      const extra = [];
      if (r.status === "AGREEMENT_REACHED") {
        extra.push({
          speaker: "System",
          text: `Agreement reached at ${inr(r.final_offer)}.`,
          type: "system",
        });
        setOffer(r.final_offer);
        setStatus("Agreement reached");
      } else if (r.status === "REJECTED") {
        extra.push({ speaker: "System", text: "The AI rejected the deal.", type: "system" });
        setStatus("Negotiation ended");
      } else {
        const next = round + 1;
        setRound(next);
        if (next > maxRounds) setStatus("Maximum rounds reached");
      }

      setHistory((prev) => {
        const all = [...prev, aiItem, ...extra];
        if (r.status !== "IN_PROGRESS") {
          sessionStorage.setItem(
            "negotiation-result",
            JSON.stringify({
              scenario,
              outcome: r.status === "AGREEMENT_REACHED" ? "Agreement reached" : "No agreement",
              score: r.status === "AGREEMENT_REACHED" ? 85 : 40,
              rounds: Math.min(round, maxRounds),
              mode: "human",
              completedAt: new Date().toISOString(),
              finalOffer: r.final_offer != null ? Number(r.final_offer) : null,
              conversation: all,
              demo: false,
            })
          );
        }
        return all;
      });
    } catch (err) {
      // Remove the human move and give the text back so it can be sent again.
      setHistory((prev) => prev.filter((h) => h !== humanItem));
      setMessage(text);
      setError(
        /503|high demand|UNAVAILABLE/i.test(err.message)
          ? "Gemini is busy right now. Wait a few minutes and send again."
          : /Failed to fetch/i.test(err.message)
          ? "Could not reach the backend. Is it running on port 8000?"
          : err.message
      );
    } finally {
      setThinking(false);
    }
  };

  const acceptAgreement = () => {
    if (!inProgress) return;

    // In Practice Mode, accepting means taking the AI's latest offer.
    const lastAi = [...history].reverse().find((h) => h.turn === "ai" && h.offer != null);
    const finalOffer = practiceUsed && lastAi ? Number(lastAi.offer) : Number(offer);

    const finalResult = {
      scenario,
      outcome: "Agreement reached",
      score: 85,
      rounds: Math.min(round, maxRounds),
      mode,
      completedAt: new Date().toISOString(),
      finalOffer,
      conversation: history,
      demo: !practiceUsed,
    };

    sessionStorage.setItem("negotiation-result", JSON.stringify(finalResult));
    setOffer(finalOffer);
    setStatus("Agreement reached");
    setHistory((prev) => [
      ...prev,
      {
        speaker: "System",
        text: `Agreement reached at ${inr(finalOffer)}.`,
        type: "system",
      },
    ]);
  };

  const runAiNegotiation = async () => {
    setError("");

    const buyerAgent = agents.find((a) => String(a.id) === buyerId);
    const sellerAgent = agents.find((a) => String(a.id) === sellerId);

    if (!buyerAgent || !sellerAgent || buyerId === sellerId) {
      setError("Choose two different agents, one as Buyer and one as Seller.");
      return;
    }

    const bMin = Number(buyerAgent.minimum);
    const bMax = Number(buyerAgent.maximum);
    const sMin = Number(sellerAgent.minimum);
    const sMax = Number(sellerAgent.maximum);

    if ([bMin, bMax, sMin, sMax].some((n) => !Number.isFinite(n) || n <= 0)) {
      setError("Both agents need numeric minimum and maximum values (see Agent Configuration).");
      return;
    }
    if (bMin > bMax || sMin > sMax) {
      setError("An agent's minimum value is higher than its maximum value.");
      return;
    }

    setRunning(true);
    setAiRun(true);
    setPracticeUsed(false);
    setUsage(null);
    setStatus("Negotiation in progress");
    setHistory([
      {
        speaker: "System",
        text: "Buyer and Seller agents are negotiating. This can take up to a minute...",
        type: "system",
      },
    ]);

    try {
      const result = await runNegotiation(
        buildPayload({ scenario, buyerAgent, sellerAgent, maxRounds })
      );

      const turns = (result.history || []).map((turn) => ({
        speaker: `${turn.speaker === "buyer" ? "Buyer" : "Seller"} (${
          turn.speaker === "buyer" ? buyerAgent.name : sellerAgent.name
        })`,
        text:
          turn.offer != null
            ? `${turn.message} [Offer: ₹${Number(turn.offer).toLocaleString("en-IN")} | ${turn.action}]`
            : `${turn.message} [${turn.action}]`,
        type: turn.speaker === "buyer" ? "human" : "ai",
      }));

      const agreed = result.status === "AGREEMENT_REACHED";
      const finalOffer = result.final_offer ?? null;

      const summary = {
        speaker: "System",
        text: agreed
          ? `Agreement reached${finalOffer != null ? ` at ₹${Number(finalOffer).toLocaleString("en-IN")}` : ""}.`
          : `Negotiation ended: ${result.termination_reason || result.status}.`,
        type: "system",
      };

      const fullHistory = [...turns, summary];
      setHistory(fullHistory);
      setUsage(result.usage || null);
      setRound(result.current_round || turns.length);
      setMaxRoundsState(result.max_rounds || maxRounds);
      if (finalOffer != null) setOffer(finalOffer);
      setStatus(agreed ? "Agreement reached" : "Negotiation ended");

      // Score is a placeholder until the results page uses a real evaluation score.
      sessionStorage.setItem(
        "negotiation-result",
        JSON.stringify({
          scenario,
          outcome: agreed ? "Agreement reached" : "No agreement",
          score: agreed ? 85 : 40,
          rounds: result.current_round || turns.length,
          mode: "ai",
          completedAt: new Date().toISOString(),
          finalOffer: finalOffer != null ? Number(finalOffer) : null,
          conversation: fullHistory,
          usage: result.usage || null,
          demo: false,
        })
      );
    } catch (err) {
      setError(
        /503|high demand|UNAVAILABLE/i.test(err.message)
          ? "Gemini is busy right now. Wait a few minutes and try again."
          : err.message || "Could not reach the backend. Is it running on port 8000?"
      );
      setHistory([WELCOME]);
      setAiRun(false);
    } finally {
      setRunning(false);
    }
  };

  const reset = () => {
    setRound(1);
    setOffer(50000);
    setMessage("");
    setError("");
    setAiRun(false);
    setPracticeUsed(false);
    setThinking(false);
    setUsage(null);
    setStatus("Negotiation in progress");
    setMaxRoundsState(simulation?.rounds || 5);
    setHistory([WELCOME]);
    sessionStorage.removeItem("negotiation-result");
  };

  const progress = Math.min(100, (Math.min(round, maxRounds) / maxRounds) * 100);
  const busy = running || thinking;

  return (
    <div className="arena-page">
      <header className="arena-header">
        <div>
          <span className="eyebrow">LIVE TRAINING WORKSPACE</span>
          <h1 className="page-title-with-emoji">
            <span className="page-title-emoji" aria-hidden="true">🤝</span>Negotiation Arena
          </h1>
          <p>Practice negotiation and explore strategic decisions.</p>
        </div>
        <span className="arena-demo">
          {aiRun ? "GEMINI AI vs AI" : practiceUsed ? "GEMINI PRACTICE" : "READY"}
        </span>
      </header>

      <div className="arena-overview">
        <div>
          <span>Scenario</span>
          <strong>{scenario}</strong>
        </div>
        <div>
          <span>Mode</span>
          <strong>{aiRun ? "AI vs AI (Gemini)" : "Human vs AI (Gemini)"}</strong>
        </div>
        <div>
          <span>Round</span>
          <strong>{Math.min(round, maxRounds)} / {maxRounds}</strong>
        </div>
        <div>
          <span>Status</span>
          <strong>{status}</strong>
        </div>
      </div>

      <div className="arena-layout">
        <section className="arena-chat">
          <div className="arena-chat-title">
            <h2>Negotiation Conversation</h2>
            <span>
              <Clock size={15} />
              Round {Math.min(round, maxRounds)}
            </span>
          </div>

          <div className="arena-messages">
            {history.map((item, index) => (
              <div className={`arena-message ${item.type}`} key={index}>
                <strong>{item.speaker}</strong>
                <p>{item.text}</p>
                {item.turn && (item.offer != null || item.action) && (
                  <small>
                    {item.offer != null ? `Offer ${inr(item.offer)}` : ""}
                    {item.offer != null && item.action ? " · " : ""}
                    {item.action}
                  </small>
                )}
                {item.reasoning && (
                  <details>
                    <summary>Agent reasoning</summary>
                    <p>{item.reasoning}</p>
                  </details>
                )}
              </div>
            ))}
            {thinking && (
              <div className="arena-message system">
                <strong>System</strong>
                <p>The AI is thinking...</p>
              </div>
            )}
          </div>

          {inProgress && !aiRun && (
            <div className="arena-input-area">
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder="Type your offer, for example: I can do 65000 for the batch."
                disabled={thinking}
              />
              <button onClick={sendMessage} disabled={!message.trim() || thinking}>
                {thinking ? <Loader2 size={17} className="spin" /> : <Send size={17} />}
                {thinking ? "Waiting..." : "Send"}
              </button>
            </div>
          )}

          {!aiRun && error && <p style={{ color: "#b42318", marginTop: 8 }}>{error}</p>}

          {status === "Agreement reached" && (
            <div className="arena-success">
              <Trophy size={22} />
              <div>
                <strong>Agreement successfully reached!</strong>
                <p>Your negotiation result has been saved.</p>
              </div>
            </div>
          )}

          {status === "Maximum rounds reached" && (
            <div className="arena-warning">
              Maximum rounds reached. Accept the AI's last offer or restart.
            </div>
          )}

          {status === "Negotiation ended" && (
            <div className="arena-warning">
              The negotiation ended without an agreement. Restart to try again.
            </div>
          )}

          {aiRun && !running && <TokenUsage usage={usage} />}
        </section>

        <aside className="arena-sidebar">
          <div className="arena-side-card">
            <h3>
              <User size={18} />
              Practice Mode (Human vs AI)
            </h3>

            <label>You play</label>
            <select
              value={humanRole}
              onChange={(e) => setHumanRole(e.target.value)}
              disabled={busy || practiceUsed}
            >
              <option value="buyer">Buyer</option>
              <option value="seller">Seller</option>
            </select>

            <label>AI opponent</label>
            <select
              value={opponentId}
              onChange={(e) => setOpponentId(e.target.value)}
              disabled={busy || practiceUsed}
            >
              {agents.map((a) => (
                <option key={a.id} value={String(a.id)}>
                  {a.name} ({a.personality})
                </option>
              ))}
            </select>
            <p>Type your price in the message, like "65000" or "65k". If there is no price, the Offer Management value is used. Restart to change role or opponent.</p>
          </div>

          <div className="arena-side-card">
            <h3>
              <Bot size={18} />
              AI vs AI (Gemini)
            </h3>

            <label>Buyer agent</label>
            <select value={buyerId} onChange={(e) => setBuyerId(e.target.value)} disabled={busy}>
              {agents.map((a) => (
                <option key={a.id} value={String(a.id)}>
                  {a.name} ({a.personality})
                </option>
              ))}
            </select>

            <label>Seller agent</label>
            <select value={sellerId} onChange={(e) => setSellerId(e.target.value)} disabled={busy}>
              {agents.map((a) => (
                <option key={a.id} value={String(a.id)}>
                  {a.name} ({a.personality})
                </option>
              ))}
            </select>

            <button className="arena-accept" onClick={runAiNegotiation} disabled={busy}>
              {running ? <Loader2 size={17} className="spin" /> : <Bot size={17} />}
              {running ? "Negotiating..." : "Run AI Negotiation"}
            </button>

            {aiRun && error && <p style={{ color: "#b42318", marginTop: 8 }}>{error}</p>}
          </div>

          <div className="arena-side-card">
            <h3>
              <Target size={18} />
              Offer Management
            </h3>
            <label>Your offer (₹)</label>
            <input
              type="number"
              value={offer}
              onChange={(e) => setOffer(e.target.value)}
              min="0"
              disabled={!inProgress || aiRun || thinking}
            />
            <p>Current offer: {inr(offer)}</p>
          </div>

          <div className="arena-side-card">
            <h3>Negotiation Actions</h3>
            <button
              className="arena-accept"
              onClick={acceptAgreement}
              disabled={!inProgress || aiRun || thinking}
            >
              <Handshake size={17} />
              Accept Agreement
            </button>
            <button className="arena-reset" onClick={reset} disabled={busy}>
              <RotateCcw size={17} />
              Restart
            </button>
            <button className="arena-results" onClick={() => navigate("/results")}>
              View Results
            </button>
          </div>

          <div className="arena-side-card">
            <h3>Session Progress</h3>
            <div className="arena-progress">
              <div style={{ width: `${progress}%` }} />
            </div>
            <p>{Math.min(round, maxRounds)} of {maxRounds} rounds</p>
          </div>
        </aside>
      </div>

      <p className="arena-disclaimer">
        Both modes use the real Gemini backend: Practice Mode (you vs AI) and AI vs AI.
      </p>
    </div>
  );
}