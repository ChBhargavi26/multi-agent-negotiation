
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity, AlertTriangle, Bot, CheckCircle2, ChevronDown,
  CircleDot, Clock3, Handshake, MessageSquare, Play,
  RotateCcw, Send, ShieldCheck, Sparkles, Target,
  TrendingUp, Trophy, UserRound, Wallet
} from "lucide-react";
import {
  runNegotiation,
  runPracticeTurn,
  checkDeadlock,
  buildPayload,
  buildPracticePayload,
  buildDeadlockCheckPayload
} from "../api";
import { extractOfferFromText } from "../utils/negotiationHelpers";
import "./NegotiationArena.css";

const FALLBACK_AGENTS = [
  { id: "f1", name: "Alex Morgan", personality: "Aggressive", minimum: "75000", maximum: "120000", communication: "Direct and assertive" },
  { id: "f2", name: "Sarah Chen", personality: "Collaborative", minimum: "50000", maximum: "85000", communication: "Friendly and cooperative" },
  { id: "f3", name: "James Wilson", personality: "Risk-Averse", minimum: "60000", maximum: "90000", communication: "Analytical and cautious" },
];

const WELCOME = {
  speaker: "Pactora assistant",
  text: "Welcome to the negotiation room. Review the opening positions, then make your move. The goal is a fair agreement both sides can stand behind.",
  type: "system",
  reasoning: "The session is ready. Both parties can now exchange offers and explain their positions."
};

const money = (value) =>
  `₹${Number(value || 0).toLocaleString("en-IN")}`;

function loadAgents() {
  try {
    const saved = JSON.parse(localStorage.getItem("negotiation-agents") || "null");
    if (Array.isArray(saved) && saved.length >= 2) return saved;
  } catch {
    // Use defaults
  }
  return FALLBACK_AGENTS;
}

function resolveInitialAgentIds(agents, simulation) {
  const names = Array.isArray(simulation?.agents) ? simulation.agents : [];
  const firstMatch = names[0] ? agents.find((a) => a.name === names[0]) : null;
  const secondMatch = names[1] ? agents.find((a) => a.name === names[1]) : null;
  const buyer = firstMatch || agents[0];
  const seller =
    (secondMatch && String(secondMatch.id) !== String(buyer.id)
      ? secondMatch
      : null) ||
    agents.find((a) => String(a.id) !== String(buyer.id)) ||
    agents[1];

  return [String(buyer.id), String(seller.id)];
}

function mapBackendStatus(backendStatus) {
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

function formatBackendError(err) {
  const msg = err?.message || "";

  if (/GEMINI_API_KEY is missing/i.test(msg)) {
    return "GEMINI_API_KEY is missing in backend/.env. Configure a valid key to run live Gemini turns.";
  }

  if (/503|high demand|UNAVAILABLE/i.test(msg)) {
    return "Gemini is busy right now. Wait a few minutes and try again.";
  }

  return msg || "Could not reach the backend. Check that it is running on port 8000.";
}

function describeProcesses({ deadlockInfo, buyer, seller, aiRun }) {
  const buyerLabel = aiRun
    ? `Buyer (${buyer?.name || "Buyer"})`
    : "You (Buyer)";

  const sellerLabel = `Seller (${seller?.name || "Seller"})`;

  if (!deadlockInfo?.detected || deadlockInfo?.resolved) {
    return `${buyerLabel} ↔ ${sellerLabel}`;
  }

  if (deadlockInfo.type === "repeated_buyer") {
    return `${buyerLabel} [stalled] ↔ ${sellerLabel}`;
  }

  if (deadlockInfo.type === "repeated_seller") {
    return `${sellerLabel} [stalled] ↔ ${buyerLabel}`;
  }

  return `${buyerLabel} ↔ ${sellerLabel}`;
}

function describeResources({ buyer, seller, deadlockInfo, aiRun }) {
  const limits = aiRun
    ? `Budget ≤ ${money(buyer?.maximum)} · Floor ≥ ${money(seller?.minimum)}`
    : `Seller floor ≥ ${money(seller?.minimum)} · Ask ≤ ${money(seller?.maximum)}`;

  if (deadlockInfo?.currentGap != null && deadlockInfo.currentGap > 0) {
    return `Offer Price (${limits} · Gap ${money(deadlockInfo.currentGap)})`;
  }

  return `Offer Price (${limits})`;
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
  const [[initialBuyerId, initialSellerId]] = useState(
    () => resolveInitialAgentIds(agents, simulation)
  );

  const [buyerId, setBuyerId] = useState(initialBuyerId);
  const [sellerId, setSellerId] = useState(initialSellerId);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [aiRun, setAiRun] = useState(false);
  const [fallbackActive, setFallbackActive] = useState(false);
  const [fallbackReason, setFallbackReason] = useState("");
  const [round, setRound] = useState(1);
  const [offer, setOffer] = useState(65000);
  const [message, setMessage] = useState("");
  const [history, setHistory] = useState([WELCOME]);
  const [status, setStatus] = useState("In progress");
  const [maxRounds, setMaxRounds] = useState(simulation?.rounds || 5);
  const [expanded, setExpanded] = useState({ 0: true });
  const [deadlockInfo, setDeadlockInfo] = useState(null);
  const [deadlockLoading, setDeadlockLoading] = useState(false);
  const [deadlockError, setDeadlockError] = useState("");

  const scenario = simulation?.scenario || "Enterprise software licence";
  const mode = simulation?.mode || "human";

  const progress = Math.min(
    100,
    (Math.min(round, maxRounds) / maxRounds) * 100
  );

  const buyer =
    agents.find((agent) => String(agent.id) === buyerId) || agents[0];

  const seller =
    agents.find((agent) => String(agent.id) === sellerId) || agents[1];

  const lastOffer = useMemo(
    () => [...history].reverse().find((turn) => turn.offer != null)?.offer,
    [history]
  );

  const inProgress = status === "In progress";

  const makeTurn = (turn) => ({
    ...turn,
    time: new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit"
    })
  });

  const saveResult = (payload) => {
    sessionStorage.setItem("negotiation-result", JSON.stringify(payload));
  };

  const evaluateHumanDeadlock = async (turns, agreedNow = false) => {
    setDeadlockLoading(true);
    setDeadlockError("");

    try {
      const report = await checkDeadlock(
        buildDeadlockCheckPayload({
          turns,
          buyerAgent: buyer,
          sellerAgent: seller
        })
      );

      if (report.detected) {
        const res = report.resolution;

        const events = [
          {
            event: "deadlock_detected",
            round: report.round_number,
            reason: report.reason
          }
        ];

        if (res) {
          events.push({
            event: res.resolvable
              ? "resolution_proposed"
              : "resolution_unresolvable",
            round: report.round_number,
            reason: res.reason
          });
        }

        setDeadlockInfo({
          detected: true,
          resolved: agreedNow,
          type: report.kind || null,
          reason: report.reason || null,
          round: report.round_number ?? null,
          currentGap: report.current_gap ?? null,
          resolutionAttempts: res ? 1 : 0,
          resolution: res || null,
          events
        });
      } else if (deadlockInfo?.detected) {
        setDeadlockInfo((prev) => ({
          ...prev,
          resolved: true,
          currentGap: report.current_gap ?? 0,
          resolution: null,
          events: [
            ...(prev?.events || []),
            {
              event: "resolution_succeeded",
              round: report.round_number || round,
              reason: "Negotiation progress resumed after deadlock warning."
            }
          ]
        }));
      } else {
        setDeadlockInfo({
          detected: false,
          resolved: false,
          type: null,
          reason: null,
          round: report.round_number ?? null,
          currentGap: report.current_gap ?? null,
          resolutionAttempts: 0,
          resolution: null,
          events: []
        });
      }
    } catch (err) {
      setDeadlockError(formatBackendError(err));
    } finally {
      setDeadlockLoading(false);
    }
  };

  const sendMessage = async () => {
    if (!message.trim() || !inProgress || running) return;

    const parsedFromText = extractOfferFromText(message);
    const current = Number(parsedFromText ?? offer);
    if (parsedFromText != null) {
      setOffer(parsedFromText);
    }

    if (!Number.isFinite(current) || current <= 0) {
      setError("Enter a valid offer greater than zero.");
      return;
    }

    setError("");
    setDeadlockError("");

    const userMessage = message.trim();

    const humanTurn = makeTurn({
      round,
      speaker: "You · Buyer",
      text: userMessage,
      type: "buyer",
      offer: current,
      action: "COUNTER",
      reasoning: "Your message and proposed value were sent to the AI seller via /practice/turn."
    });

    const nextHistory = [...history, humanTurn];

    setHistory(nextHistory);
    setMessage("");
    setRunning(true);

    try {
      const reply = await runPracticeTurn(
        buildPracticePayload({
          scenario,
          aiAgent: seller,
          aiRole: "seller",
          history,
          humanOffer: current,
          humanMessage: userMessage,
          roundNo: round,
          maxRounds
        })
      );

      const action = String(reply.decision || "counter").toUpperCase();
      const aiOffer =
        reply.offer == null ? undefined : Number(reply.offer);

      const aiTurn = makeTurn({
        round,
        speaker: `Seller · ${seller?.name || "AI"}`,
        text: reply.message || "Counteroffer submitted.",
        type: "seller",
        offer: aiOffer,
        action,
        reasoning: reply.reasoning || "AI response returned by /practice/turn."
      });

      const updated = [...nextHistory, aiTurn];

      if (reply.status === "AGREEMENT_REACHED" || action === "ACCEPT") {
        const agreedValue = reply.final_offer ?? aiOffer ?? current;

        const complete = [
          ...updated,
          makeTurn({
            speaker: "Pactora system",
            text: `Agreement confirmed at ${money(agreedValue)}.`,
            type: "system",
            action: "ACCEPT",
            offer: Number(agreedValue),
            reasoning: "Human vs AI session completed with agreement."
          })
        ];

        setHistory(complete);
        setOffer(Number(agreedValue));
        setStatus("Agreement reached");

        if (deadlockInfo?.detected) {
          setDeadlockInfo((prev) => ({
            ...prev,
            resolved: true,
            currentGap: 0,
            resolution: null,
            events: [
              ...(prev?.events || []),
              {
                event: "resolution_succeeded",
                round,
                reason: "Agreement reached."
              }
            ]
          }));
        }

        saveResult({
          scenario,
          outcome: "Agreement reached",
          score: 88,
          rounds: round,
          mode: "human",
          completedAt: new Date().toISOString(),
          finalOffer: Number(agreedValue),
          conversation: complete,
          demo: false
        });
      } else if (reply.status === "REJECTED" || action === "REJECT") {
        const complete = [
          ...updated,
          makeTurn({
            speaker: "Pactora system",
            text: "The AI agent rejected the proposal and ended the session.",
            type: "system",
            action: "REJECT",
            reasoning: "Offer fell outside the AI agent's acceptable negotiation terms."
          })
        ];

        setHistory(complete);
        setStatus("Negotiation failed");

        saveResult({
          scenario,
          outcome: "Negotiation failed",
          score: 45,
          rounds: round,
          mode: "human",
          completedAt: new Date().toISOString(),
          finalOffer: null,
          conversation: complete,
          demo: false
        });
      } else if (round >= maxRounds) {
        const complete = [
          ...updated,
          makeTurn({
            speaker: "Pactora system",
            text: "Maximum negotiation rounds reached without agreement.",
            type: "system",
            action: "CLOSED",
            reasoning: "Round limit reached in Human vs AI practice mode."
          })
        ];

        setHistory(complete);
        setStatus("Round limit reached");

        await evaluateHumanDeadlock(updated);

        saveResult({
          scenario,
          outcome: "Max rounds reached",
          score: 60,
          rounds: round,
          mode: "human",
          completedAt: new Date().toISOString(),
          finalOffer: aiOffer ?? current,
          conversation: complete,
          demo: false
        });
      } else {
        setHistory(updated);

        if (aiOffer != null) {
          setOffer(aiOffer);
        }

        setRound((previous) => Math.min(previous + 1, maxRounds));

        await evaluateHumanDeadlock(updated);
      }
    } catch (err) {
      setError(formatBackendError(err));
    } finally {
      setRunning(false);
    }
  };

  const acceptAgreement = () => {
    if (!inProgress || running) return;

    const acceptedOffer = Number(lastOffer ?? offer);

    const complete = [
      ...history,
      makeTurn({
        speaker: "Pactora system",
        text: `Agreement confirmed at ${money(acceptedOffer)}. Both parties have reached a deal.`,
        type: "system",
        action: "ACCEPT",
        offer: acceptedOffer,
        reasoning: "The agreement was explicitly accepted in the arena. The session is now complete."
      })
    ];

    setHistory(complete);
    setStatus("Agreement reached");

    const resolvedAfterDeadlock = Boolean(deadlockInfo?.detected);

    if (resolvedAfterDeadlock) {
      setDeadlockInfo((prev) => ({
        ...prev,
        resolved: true,
        currentGap: 0,
        events: [
          ...(prev?.events || []),
          {
            event: "resolution_succeeded",
            round,
            reason: "Agreement confirmed in arena."
          }
        ]
      }));
    }

    saveResult({
      scenario,
      outcome: "Agreement reached",
      score: 85,
      rounds: round,
      mode: "human",
      completedAt: new Date().toISOString(),
      finalOffer: acceptedOffer,
      conversation: complete,
      deadlockDetected: resolvedAfterDeadlock,
      deadlockResolved: resolvedAfterDeadlock,
      deadlockType: deadlockInfo?.type || null,
      deadlockReason: deadlockInfo?.reason || null,
      deadlockRound: deadlockInfo?.round ?? null,
      resolutionAttempts: deadlockInfo?.resolutionAttempts ?? 0,
      deadlockEvents: deadlockInfo?.events || [],
      demo: false
    });
  };

  const runAiNegotiation = async () => {
    setError("");
    setDeadlockError("");
    setDeadlockInfo(null);

    if (!buyer || !seller || buyerId === sellerId) {
      setError("Choose two different agents, one as Buyer and one as Seller.");
      return;
    }

    const values = [
      buyer.minimum,
      buyer.maximum,
      seller.minimum,
      seller.maximum
    ].map(Number);

    if (
      values.some((value) => !Number.isFinite(value) || value <= 0) ||
      Number(buyer.minimum) > Number(buyer.maximum) ||
      Number(seller.minimum) > Number(seller.maximum)
    ) {
      setError("Check the minimum and maximum values in Agent Configuration.");
      return;
    }

    setRunning(true);
    setDeadlockLoading(true);
    setAiRun(true);
    setStatus("In progress");

    setHistory([
      {
        ...WELCOME,
        text: "Buyer and Seller agents are preparing their opening positions. Running AI vs AI negotiation…"
      }
    ]);

    try {
      const result = await runNegotiation(
        buildPayload({
          scenario,
          buyerAgent: buyer,
          sellerAgent: seller,
          maxRounds
        })
      );

      const turns = (result.history || []).map((turn) => ({
        speaker: `${turn.speaker === "buyer" ? "Buyer" : "Seller"} · ${
          turn.speaker === "buyer" ? buyer.name : seller.name
        }`,
        text: turn.message || "Offer submitted.",
        type: turn.speaker === "buyer" ? "buyer" : "seller",
        offer: turn.offer == null ? undefined : Number(turn.offer),
        action: turn.action,
        reasoning:
          turn.reasoning ||
          turn.reason ||
          turn.explanation ||
          "No separate reasoning summary returned for this turn."
      }));

      const agreed = result.status === "AGREEMENT_REACHED";
      const uiStatus = mapBackendStatus(result.status);
      const finalOffer = result.final_offer ?? null;

      const buyerTurns = (result.history || []).filter(
        (t) => t.speaker === "buyer" && t.offer != null && t.action !== "REJECT"
      );

      const sellerTurns = (result.history || []).filter(
        (t) => t.speaker === "seller" && t.offer != null && t.action !== "REJECT"
      );

      const lastB = buyerTurns.length
        ? Number(buyerTurns[buyerTurns.length - 1].offer)
        : null;

      const lastS = sellerTurns.length
        ? Number(sellerTurns[sellerTurns.length - 1].offer)
        : null;

      const currentGap = agreed
        ? 0
        : lastB != null && lastS != null
          ? Math.max(0, lastS - lastB)
          : null;

      const deadlock = {
        detected: Boolean(result.deadlock_detected),
        resolved: Boolean(result.deadlock_resolved),
        type: result.deadlock_type || null,
        reason: result.deadlock_reason || null,
        round: result.deadlock_round ?? null,
        currentGap,
        resolutionAttempts: result.resolution_attempts ?? 0,
        events: Array.isArray(result.deadlock_events)
          ? result.deadlock_events
          : []
      };

      setDeadlockInfo(deadlock);

      const summaryAction = agreed
        ? "ACCEPT"
        : result.status === "NEGOTIATION_FAILED"
          ? "REJECT"
          : "CLOSED";

      const complete = [
        ...turns,
        makeTurn({
          speaker: "Pactora system",
          text: agreed
            ? `Agreement reached${finalOffer != null ? ` at ${money(finalOffer)}` : ""}.`
            : `${uiStatus}: ${result.termination_reason || result.status}.`,
          type: "system",
          action: summaryAction,
          offer: finalOffer,
          reasoning: deadlock.detected
            ? `Deadlock (${deadlock.type || "detected"}) at round ${
                deadlock.round ?? "?"
              }; resolved: ${deadlock.resolved ? "yes" : "no"}.`
            : "Session summary returned by the negotiation engine."
        })
      ];

      const roundsUsed = result.current_round || turns.length || 1;

      setHistory(complete);
      setRound(roundsUsed);
      setMaxRounds(result.max_rounds || maxRounds);

      if (finalOffer != null) {
        setOffer(finalOffer);
      }

      setStatus(uiStatus);

      saveResult({
        scenario,
        outcome: uiStatus,
        score: agreed
          ? deadlock.resolved ? 82 : 88
          : result.status === "DEADLOCK_DETECTED" ? 35 : 45,
        rounds: roundsUsed,
        mode: "ai",
        completedAt: new Date().toISOString(),
        finalOffer: finalOffer == null ? null : Number(finalOffer),
        conversation: complete,
        usage: result.usage || null,
        terminationReason: result.termination_reason || null,
        deadlockDetected: deadlock.detected,
        deadlockResolved: deadlock.resolved,
        deadlockType: deadlock.type,
        deadlockReason: deadlock.reason,
        deadlockRound: deadlock.round,
        resolutionAttempts: deadlock.resolutionAttempts,
        deadlockEvents: deadlock.events,
        demo: false
      });
    } catch (err) {
      const formatted = formatBackendError(err);
      setError(formatted);
      setDeadlockError(formatted);
      setAiRun(false);
      setHistory([WELCOME]);
    } finally {
      setRunning(false);
      setDeadlockLoading(false);
    }
  };

  const reset = () => {
    setRound(1);
    setOffer(65000);
    setMessage("");
    setError("");
    setAiRun(false);
    setFallbackActive(false);
    setFallbackReason("");
    setDeadlockInfo(null);
    setDeadlockError("");
    setDeadlockLoading(false);
    setStatus("In progress");
    setMaxRounds(simulation?.rounds || 5);
    setHistory([WELCOME]);
    setExpanded({ 0: true });
    sessionStorage.removeItem("negotiation-result");
  };

  const toggleReason = (index) =>
    setExpanded((previous) => ({
      ...previous,
      [index]: !previous[index]
    }));

  const statusClass =
    status === "Agreement reached"
      ? "open"
      : !inProgress
        ? "closed"
        : "firm";

  const hasNegotiated = history.some((turn) => turn.type !== "system");

  const deadlockStatusText = deadlockLoading
    ? "Checking…"
    : deadlockInfo?.detected
      ? "Deadlock Detected"
      : "No Deadlock";

  const resolutionStatusText = deadlockLoading
    ? "Analyzing…"
    : deadlockInfo?.detected
      ? deadlockInfo.resolved
        ? "Resolved"
        : "Unresolved"
      : hasNegotiated
        ? "Not Required"
        : "Standby";

  const processesInvolved = describeProcesses({
    deadlockInfo,
    buyer,
    seller,
    aiRun
  });

  const resourcesInvolved = describeResources({
    buyer,
    seller,
    deadlockInfo,
    aiRun
  });

  return (
    <div className="arena-page">
      <div className="arena-top">
        <div>
          <span className="arena-kicker">PACTORA / LIVE WORKSPACE</span>
          <h1 className="arena-title">Negotiation arena</h1>
          <p className="arena-subtitle">
            A shared space to test strategies, exchange offers and reach better outcomes.
          </p>
        </div>

        <div className="arena-top-actions">
          <span className={`arena-pill ${inProgress ? "live" : status === "Deadlock detected" ? "danger" : ""}`}>
            <CircleDot size={11} style={{ display: "inline", marginRight: 6 }} />
            {status.toUpperCase()}
          </span>

          <button className="arena-btn ghost" onClick={reset} disabled={running}>
            <RotateCcw size={15} /> Reset session
          </button>
        </div>
      </div>

      <section className="arena-overview">
        <div className="arena-stat">
          <div className="arena-stat-label"><MessageSquare size={14} /> Scenario</div>
          <div className="arena-stat-value">{scenario}</div>
          <div className="arena-stat-foot">Current negotiation brief</div>
        </div>

        <div className="arena-stat">
          <div className="arena-stat-label"><Activity size={14} /> Round</div>
          <div className="arena-stat-value">
            {Math.min(round, maxRounds)}
            <span style={{ color: "#7781ad", fontSize: 14 }}> / {maxRounds}</span>
          </div>
          <div className="arena-stat-foot">Turn-by-turn progress</div>
        </div>

        <div className="arena-stat">
          <div className="arena-stat-label"><Wallet size={14} /> Latest offer</div>
          <div className="arena-stat-value">{money(lastOffer ?? offer)}</div>
          <div className="arena-stat-foot">Most recent value on the table</div>
        </div>

        <div className="arena-stat">
          <div className="arena-stat-label"><Target size={14} /> Session mode</div>
          <div className="arena-stat-value">
            {aiRun ? "AI vs AI" : mode === "human" ? "Human vs AI" : "AI simulation"}
          </div>
          <div className="arena-stat-foot">
            {aiRun ? "Backend orchestrator run" : "Interactive /practice/turn session"}
          </div>
        </div>
      </section>

      <div className="arena-grid">
        <section className="arena-panel">
          <div className="arena-panel-head">
            <div>
              <h2>Conversation transcript</h2>
              <p>Every move, offer and decision in one place</p>
            </div>

            <div className="arena-head-tools">
              <span className="arena-pill">{history.length} EVENTS</span>
              <span className="arena-pill live">● LIVE LOG</span>
            </div>
          </div>

          <div className="arena-transcript" aria-live="polite">
            {history.map((turn, index) => {
              const side =
                turn.type === "seller"
                  ? "seller"
                  : turn.type === "system"
                    ? "system"
                    : "buyer";

              const action = String(turn.action || "").toLowerCase();

              return (
                <article className={`arena-turn ${side}`} key={`${index}-${turn.speaker}`}>
                  <div className="arena-avatar">
                    {side === "seller" ? (
                      <Bot size={17} />
                    ) : side === "system" ? (
                      <Sparkles size={16} />
                    ) : (
                      <UserRound size={17} />
                    )}
                  </div>

                  <div className="arena-bubble">
                    <div className="arena-turn-meta">
                      <span className="arena-speaker">{turn.speaker}</span>
                      <span className="arena-time">
                        {turn.time || (index === 0 ? "SESSION START" : `TURN ${index}`)}
                      </span>
                      {turn.action && (
                        <span className={`arena-action ${action}`}>{turn.action}</span>
                      )}
                    </div>

                    <p>{turn.text}</p>

                    {turn.offer != null && (
                      <div className="arena-offer-chip">
                        <Wallet size={13} /> Offer · {money(turn.offer)}
                      </div>
                    )}

                    {turn.reasoning && (
                      <div className="arena-reason">
                        <button
                          type="button"
                          onClick={() => toggleReason(index)}
                          aria-expanded={!!expanded[index]}
                        >
                          <ChevronDown
                            size={13}
                            style={{
                              transform: expanded[index] ? "rotate(180deg)" : "none",
                              transition: ".2s"
                            }}
                          />
                          {expanded[index] ? "Hide" : "View"} agent reasoning
                        </button>

                        {expanded[index] && <p>{turn.reasoning}</p>}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}

            {running && (
              <div className="arena-empty">
                <Sparkles size={18} /> Agents are evaluating the latest offer…
              </div>
            )}
          </div>

          {inProgress && !aiRun && (
            <div className="arena-composer">
              <div className="arena-composer-row">
                <textarea
                  value={message}
                  onChange={(event) => {
                    const nextText = event.target.value;
                    setMessage(nextText);
                    const parsed = extractOfferFromText(nextText);
                    if (parsed != null) {
                      setOffer(parsed);
                    }
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                      event.preventDefault();
                      sendMessage();
                    }
                  }}
                  placeholder="Write your message or explain your next offer…"
                  aria-label="Negotiation message"
                />

                <button
                  className="arena-btn primary"
                  onClick={sendMessage}
                  disabled={!message.trim() || running}
                >
                  <Send size={15} /> Send offer
                </button>
              </div>

              <p className="arena-composer-note">
                Press Enter to send · Shift + Enter for a new line · Calls /practice/turn
              </p>
            </div>
          )}

          {status === "Agreement reached" && (
            <div className="arena-notice">
              <Trophy size={15} style={{ display: "inline", marginRight: 7, color: "#7ce8bf" }} />
              Agreement confirmed. Your result has been saved — open Results to review the session.
            </div>
          )}

          {!inProgress && status !== "Agreement reached" && (
            <div className="arena-notice">
              This session ended with status <strong>{status}</strong>. Open Results for full analytics or reset the session to try another strategy.
            </div>
          )}
        </section>

        <aside className="arena-side">
          <section className="arena-panel">
            <div className="arena-panel-head">
              <div>
                <h3>Agent positions</h3>
                <p>Live stance indicators</p>
              </div>
              <ShieldCheck size={17} color="#9d91ff" />
            </div>

            <div className="arena-side-content">
              <div className="arena-agent-row">
                <div className="arena-agent-info">
                  <div className="arena-agent-icon"><UserRound size={17} /></div>
                  <div>
                    <div className="arena-agent-name">{buyer?.name || "Buyer"}</div>
                    <div className="arena-agent-role">BUYER · {buyer?.personality || "Balanced"}</div>
                  </div>
                </div>
                <span className={`arena-stance ${statusClass}`}>
                  {status === "Agreement reached" ? "Agreed" : status === "Deadlock detected" ? "Stalled" : "Firm"}
                </span>
              </div>

              <div className="arena-agent-row">
                <div className="arena-agent-info">
                  <div className="arena-agent-icon seller"><Bot size={17} /></div>
                  <div>
                    <div className="arena-agent-name">{seller?.name || "Seller"}</div>
                    <div className="arena-agent-role">SELLER · {seller?.personality || "Collaborative"}</div>
                  </div>
                </div>
                <span className={`arena-stance ${statusClass}`}>
                  {status === "Agreement reached" ? "Agreed" : status === "Deadlock detected" ? "Stalled" : "Open"}
                </span>
              </div>

              <div className="arena-divider" />

              <div className="arena-metric-list">
                <div className="arena-mini-metric">
                  <span>Buyer target</span>
                  <strong>{money(buyer?.minimum)}</strong>
                </div>
                <div className="arena-mini-metric">
                  <span>Seller floor</span>
                  <strong>{money(seller?.minimum)}</strong>
                </div>
              </div>
            </div>
          </section>

          <section
            className={`arena-panel arena-deadlock-card ${
              deadlockInfo?.detected
                ? deadlockInfo.resolved
                  ? "is-resolved"
                  : "is-detected"
                : ""
            }`}
            aria-label="Deadlock monitor"
          >
            <div className="arena-panel-head">
              <div>
                <h3>Deadlock monitor</h3>
                <p>Live detection & resolution</p>
              </div>

              {deadlockInfo?.detected && deadlockInfo.resolved ? (
                <CheckCircle2 size={17} color="#6eddbb" />
              ) : (
                <AlertTriangle size={17} color={deadlockInfo?.detected ? "#ff9ba9" : "#9d91ff"} />
              )}
            </div>

            <div className="arena-side-content">
              {deadlockInfo?.detected && !deadlockInfo.resolved && (
                <div className="arena-deadlock-banner warning" role="status">
                  <AlertTriangle size={14} />
                  <span>
                    <strong>Deadlock Detected</strong>
                    {deadlockInfo.type ? ` (${deadlockInfo.type})` : ""}
                    {deadlockInfo.reason ? ` — ${deadlockInfo.reason}` : ""}
                  </span>
                </div>
              )}

              {deadlockInfo?.detected && deadlockInfo.resolved && (
                <div className="arena-deadlock-banner success" role="status">
                  <CheckCircle2 size={14} />
                  <span>
                    <strong>Deadlock Resolved</strong> — progress recovered
                    {deadlockInfo.resolutionAttempts
                      ? ` (${deadlockInfo.resolutionAttempts} attempt)`
                      : ""}.
                  </span>
                </div>
              )}

              <div className="arena-metric-list">
                <div className="arena-mini-metric">
                  <span>Deadlock status</span>
                  <strong className={deadlockInfo?.detected && !deadlockInfo.resolved ? "text-danger" : deadlockInfo?.resolved ? "text-success" : ""}>
                    {deadlockStatusText}
                  </strong>
                </div>

                <div className="arena-mini-metric">
                  <span>Resolution status</span>
                  <strong className={deadlockInfo?.resolved ? "text-success" : deadlockInfo?.detected ? "text-warn" : ""}>
                    {resolutionStatusText}
                  </strong>
                </div>
              </div>

              <div className="arena-deadlock-details">
                <div className="arena-deadlock-row">
                  <span>Processes involved</span>
                  <strong>{processesInvolved}</strong>
                </div>

                <div className="arena-deadlock-row">
                  <span>Resources involved</span>
                  <strong>{resourcesInvolved}</strong>
                </div>
              </div>

              {deadlockInfo?.resolution?.reason && (
                <p className="arena-deadlock-reason">
                  {deadlockInfo.resolution.reason}
                </p>
              )}

              {deadlockError && (
                <div className="arena-error arena-deadlock-err" role="alert">
                  {deadlockError}
                </div>
              )}

              {deadlockInfo?.events?.length > 0 && (
                <ul className="arena-deadlock-events">
                  {deadlockInfo.events.map((ev, idx) => (
                    <li key={`${ev.event}-${idx}`}>
                      <strong>{ev.event}</strong>
                      {ev.round ? ` (R${ev.round})` : ""}: {ev.reason}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section className="arena-panel">
            <div className="arena-panel-head">
              <div>
                <h3>Round metrics</h3>
                <p>Session health at a glance</p>
              </div>
              <TrendingUp size={17} color="#6eddbb" />
            </div>

            <div className="arena-side-content">
              <div className="arena-progress-caption">
                <span>Round progress</span>
                <strong>{Math.round(progress)}%</strong>
              </div>

              <div className="arena-progress-track">
                <div className="arena-progress-fill" style={{ width: `${progress}%` }} />
              </div>

              <div className="arena-progress-caption">
                <span>Round {Math.min(round, maxRounds)}</span>
                <span>{maxRounds} total</span>
              </div>

              <div className="arena-divider" />

              <div className="arena-metric-list">
                <div className="arena-mini-metric">
                  <span>Messages</span>
                  <strong>{history.filter((turn) => turn.type !== "system").length}</strong>
                </div>
                <div className="arena-mini-metric">
                  <span>Offers logged</span>
                  <strong>{history.filter((turn) => turn.offer != null).length}</strong>
                </div>
              </div>
            </div>
          </section>

          <section className="arena-panel">
            <div className="arena-panel-head">
              <div>
                <h3>Negotiation controls</h3>
                <p>Run or guide the session</p>
              </div>
              <Clock3 size={17} color="#a99eff" />
            </div>

            <div className="arena-side-content">
              <label className="arena-field-label" htmlFor="arena-buyer">Buyer agent</label>
              <select
                id="arena-buyer"
                className="arena-field"
                value={buyerId}
                onChange={(event) => setBuyerId(event.target.value)}
                disabled={running}
              >
                {agents.map((agent) => (
                  <option key={agent.id} value={String(agent.id)}>
                    {agent.name} · {agent.personality}
                  </option>
                ))}
              </select>

              <label className="arena-field-label" htmlFor="arena-seller">Seller agent</label>
              <select
                id="arena-seller"
                className="arena-field"
                value={sellerId}
                onChange={(event) => setSellerId(event.target.value)}
                disabled={running}
              >
                {agents.map((agent) => (
                  <option key={agent.id} value={String(agent.id)}>
                    {agent.name} · {agent.personality}
                  </option>
                ))}
              </select>

              <label className="arena-field-label" htmlFor="arena-offer">Current offer (₹)</label>
              <input
                id="arena-offer"
                className="arena-field"
                type="number"
                min="1"
                value={offer}
                onChange={(event) => setOffer(event.target.value)}
                disabled={!inProgress || aiRun || running}
              />
            </div>

            {error && <div className="arena-error" role="alert">{error}</div>}

            <div className="arena-actions">
              <button
                className="arena-btn primary"
                onClick={runAiNegotiation}
                disabled={running || !inProgress}
              >
                {running ? (
                  <><Activity size={15} /> Running AI…</>
                ) : (
                  <><Play size={15} /> Run AI vs AI</>
                )}
              </button>

              <button
                className="arena-btn success"
                onClick={acceptAgreement}
                disabled={!inProgress || aiRun || running}
              >
                <Handshake size={15} /> Accept agreement
              </button>

              <button className="arena-btn" onClick={() => navigate("/results")}>
                <Trophy size={15} /> View results
              </button>
            </div>
          </section>
        </aside>
      </div>

      <div className="arena-notice">
        <Sparkles size={14} style={{ display: "inline", marginRight: 7 }} />
        Human vs AI sends your turns to <code>/practice/turn</code> against the selected Seller agent.
        <strong> Run AI vs AI</strong> sends both agents to <code>/negotiate/run</code> with deadlock detection and resolution enabled.
      </div>
    </div>
  );
}
