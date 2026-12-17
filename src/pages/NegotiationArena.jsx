import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Activity, Bot, ChevronDown, CircleDot, Clock3, Handshake, MessageSquare, Play, RotateCcw, Send, ShieldCheck, Sparkles, Target, TrendingUp, Trophy, UserRound, Wallet } from "lucide-react";
import { runNegotiation, runPracticeTurn, buildPayload } from "../api";
import "./NegotiationArena.css";

const FALLBACK_AGENTS = [
  { id: "f1", name: "Alex Morgan", personality: "Aggressive", minimum: "75000", maximum: "120000", communication: "Direct and assertive" },
  { id: "f2", name: "Sarah Chen", personality: "Collaborative", minimum: "50000", maximum: "85000", communication: "Friendly and cooperative" },
  { id: "f3", name: "James Wilson", personality: "Risk-Averse", minimum: "60000", maximum: "90000", communication: "Analytical and cautious" },
];
const WELCOME = { speaker: "Pactora assistant", text: "Welcome to the negotiation room. Review the opening positions, then make your move. The goal is a fair agreement both sides can stand behind.", type: "system", reasoning: "The session is ready. Both parties can now exchange offers and explain their positions." };
const money = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;

function loadAgents() {
  try {
    const saved = JSON.parse(localStorage.getItem("negotiation-agents") || "null");
    if (Array.isArray(saved) && saved.length >= 2) return saved;
  } catch { /* use defaults */ }
  return FALLBACK_AGENTS;
}

export default function NegotiationArena() {
  const navigate = useNavigate();
  const [simulation] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem("active-negotiation-simulation")); }
    catch { return null; }
  });
  const [agents] = useState(loadAgents);
  const [buyerId, setBuyerId] = useState(String(agents[0].id));
  const [sellerId, setSellerId] = useState(String(agents[1].id));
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

  const scenario = simulation?.scenario || "Enterprise software licence";
  const mode = simulation?.mode || "human";
  const progress = Math.min(100, ((Math.min(round, maxRounds)) / maxRounds) * 100);
  const buyer = agents.find((agent) => String(agent.id) === buyerId) || agents[0];
  const seller = agents.find((agent) => String(agent.id) === sellerId) || agents[1];
  const lastOffer = useMemo(() => [...history].reverse().find((turn) => turn.offer != null)?.offer, [history]);
  const inProgress = status === "In progress";

  const appendTurn = (turn) => setHistory((previous) => [...previous, { ...turn, time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) }]);

  const sendMessage = async () => {
    if (!message.trim() || !inProgress || running) return;
    const current = Number(offer);
    if (!Number.isFinite(current) || current <= 0) { setError("Enter a valid offer greater than zero."); return; }
    setError("");
    const humanMessage = message.trim();
    const currentRound = round;
    setRunning(true);
    try {
      const previousTurns = history
        .filter((turn) => turn.type === "buyer" || turn.type === "seller")
        .map((turn) => ({
          speaker: turn.type === "buyer" ? "human" : "ai",
          message: turn.text,
          offer: turn.offer ?? null,
          action: turn.action || "",
        }));
      const reply = await runPracticeTurn({
        scenario,
        ai: {
          role: "seller",
          goal_price: Number(seller.maximum),
          limit_price: Number(seller.minimum),
          personality: String(seller.personality || "balanced").toLowerCase(),
          communication_style: seller.communication || "Professional",
        },
        history: previousTurns,
        human_offer: current,
        human_message: humanMessage,
        round_no: currentRound,
        max_rounds: maxRounds,
        use_fallback: fallbackActive,
      });

      const fallbackNow = reply.fallback === true;
      const decision = String(reply.decision || "counter").toLowerCase();
      const aiOffer = reply.offer == null ? undefined : Number(reply.offer);
      const aiMessage = String(reply.message || "The seller has responded.");
      const amountText = aiOffer == null ? "" : money(aiOffer);
      const sellerMessage = aiOffer != null && !aiMessage.includes(amountText)
        ? `${aiMessage} My counteroffer is ${amountText}.`
        : aiMessage;
      const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      const humanTurn = { speaker: "You · Buyer", text: humanMessage, type: "buyer", offer: current, action: "COUNTER", time };
      const sellerTurn = {
        speaker: `${seller.name} · Seller`,
        text: sellerMessage,
        type: "seller",
        offer: aiOffer,
        action: decision.toUpperCase(),
        reasoning: reply.reasoning || "The seller evaluated your offer against their negotiation goals.",
        time,
      };
      const agreed = decision === "accept";
      const rejected = decision === "reject";
      const deadlock = !agreed && !rejected && currentRound >= maxRounds;
      const finalStatus = agreed ? "Agreement reached" : rejected ? "Negotiation ended" : deadlock ? "Deadlock" : "In progress";
      const finalOffer = agreed ? Number(reply.final_offer ?? reply.offer ?? current) : null;
      const systemTurn = agreed
        ? { speaker: "Pactora system", text: `Agreement reached at ${money(finalOffer)}.`, type: "system", action: "ACCEPT", offer: finalOffer, time }
        : rejected
          ? { speaker: "Pactora system", text: "The seller rejected the proposal. No agreement was reached.", type: "system", action: "REJECT", time }
          : deadlock
            ? { speaker: "Pactora system", text: `Deadlock: no agreement was reached within ${maxRounds} rounds.`, type: "system", action: "CLOSED", time }
            : null;
      const fallbackTurn = fallbackNow && !fallbackActive
        ? {
          speaker: "Pactora system",
          text: reply.fallback_reason || "Gemini is unavailable. Local rule-based negotiation is active for this session.",
          type: "system",
          action: "LOCAL",
          time,
        }
        : null;
      const newTurns = [...(fallbackTurn ? [fallbackTurn] : []), humanTurn, sellerTurn, ...(systemTurn ? [systemTurn] : [])];
      const completeHistory = [...history, ...newTurns];

      setHistory(completeHistory);
      setFallbackActive(fallbackActive || fallbackNow);
      if (fallbackNow) {
        setFallbackReason((previous) => previous || reply.fallback_reason || "Gemini is unavailable.");
      }
      setRound(agreed || rejected || deadlock ? Math.min(currentRound, maxRounds) : Math.min(currentRound + 1, maxRounds));
      setStatus(finalStatus);
      setMessage("");
      if (aiOffer != null && Number.isFinite(aiOffer)) setOffer(aiOffer);
      if (agreed || rejected || deadlock) {
        sessionStorage.setItem("negotiation-result", JSON.stringify({
          scenario,
          outcome: agreed ? "Agreement reached" : rejected ? "Offer rejected" : "Deadlock",
          score: agreed ? 85 : 40,
          rounds: currentRound,
          mode: "human",
          completedAt: new Date().toISOString(),
          finalOffer,
          conversation: completeHistory,
          demo: true,
        }));
      }
    } catch (err) {
      setError(err.message || "Could not reach the practice API. Check that the backend is running on port 8000.");
    } finally {
      setRunning(false);
    }
  };

  const acceptAgreement = () => {
    if (!inProgress) return;
    const result = { scenario, outcome: "Agreement reached", score: 85, rounds: round, mode, completedAt: new Date().toISOString(), finalOffer: Number(offer), conversation: history, demo: true };
    sessionStorage.setItem("negotiation-result", JSON.stringify(result));
    appendTurn({ speaker: "Pactora system", text: `Agreement confirmed at ${money(offer)}. Both parties have reached a deal.`, type: "system", action: "ACCEPT", offer: Number(offer), reasoning: "The agreement was explicitly accepted in the arena. The session is now complete." });
    setStatus("Agreement reached");
  };

  const runAiNegotiation = async () => {
    setError("");
    if (!buyer || !seller || buyerId === sellerId) { setError("Choose two different agents, one as Buyer and one as Seller."); return; }
    const values = [buyer.minimum, buyer.maximum, seller.minimum, seller.maximum].map(Number);
    if (values.some((value) => !Number.isFinite(value) || value <= 0) || Number(buyer.minimum) > Number(buyer.maximum) || Number(seller.minimum) > Number(seller.maximum)) { setError("Check the minimum and maximum values in Agent Configuration."); return; }
    setRunning(true); setAiRun(true); setFallbackActive(false); setFallbackReason(""); setStatus("In progress"); setHistory([{ ...WELCOME, text: "Buyer and Seller agents are preparing their opening positions. Gemini is running the negotiation…" }]);
    try {
      const result = await runNegotiation(buildPayload({ scenario, buyerAgent: buyer, sellerAgent: seller, maxRounds }));
      const turns = (result.history || []).map((turn) => ({ speaker: `${turn.speaker === "buyer" ? "Buyer" : "Seller"} · ${turn.speaker === "buyer" ? buyer.name : seller.name}`, text: turn.message || "Offer submitted.", type: turn.speaker === "buyer" ? "buyer" : "seller", offer: turn.offer == null ? undefined : Number(turn.offer), action: turn.action, reasoning: turn.reasoning || turn.explanation || "The backend did not return a separate reasoning summary for this turn." }));
      const agreed = result.status === "AGREEMENT_REACHED";
      const deadlock = result.status === "MAX_ROUNDS_REACHED";
      const rejected = result.status === "NEGOTIATION_FAILED";
      const finalOffer = result.final_offer ?? null;
      const complete = [...turns, { speaker: "Pactora system", text: agreed ? `Agreement reached${finalOffer != null ? ` at ${money(finalOffer)}` : ""}.` : deadlock ? `Deadlock: ${result.termination_reason || "the round limit was reached without an agreement"}.` : `Negotiation ended: ${result.termination_reason || result.status}.`, type: "system", action: agreed ? "ACCEPT" : "CLOSED", offer: finalOffer, reasoning: "Session summary returned by the negotiation engine." }];
      setHistory(complete); setRound(result.current_round || turns.length || 1); setMaxRounds(result.max_rounds || maxRounds); if (finalOffer != null) setOffer(finalOffer); setStatus(agreed ? "Agreement reached" : deadlock ? "Deadlock" : "Negotiation ended");
      sessionStorage.setItem("negotiation-result", JSON.stringify({ scenario, outcome: agreed ? "Agreement reached" : deadlock ? "Deadlock" : rejected ? "Offer rejected" : "No agreement", score: agreed ? 85 : 40, rounds: result.current_round || turns.length, mode: "ai", completedAt: new Date().toISOString(), finalOffer: finalOffer == null ? null : Number(finalOffer), conversation: complete, demo: false }));
    } catch (err) {
      setError(/503|high demand|UNAVAILABLE/i.test(err.message) ? "Gemini is busy right now. Wait a few minutes and try again." : err.message || "Could not reach the backend. Check that it is running on port 8000.");
      setAiRun(false); setHistory([WELCOME]);
    } finally { setRunning(false); }
  };

  const reset = () => { setRound(1); setOffer(65000); setMessage(""); setError(""); setAiRun(false); setFallbackActive(false); setFallbackReason(""); setStatus("In progress"); setMaxRounds(simulation?.rounds || 5); setHistory([WELCOME]); setExpanded({ 0: true }); sessionStorage.removeItem("negotiation-result"); };

  const toggleReason = (index) => setExpanded((previous) => ({ ...previous, [index]: !previous[index] }));
  const statusClass = status === "Agreement reached" ? "open" : status === "Negotiation ended" || status === "Deadlock" ? "closed" : "firm";

  return (
      <div className="arena-page">
        <div className="arena-top">
          <div>
            <span className="arena-kicker">PACTORA / LIVE WORKSPACE</span>
            <h1 className="arena-title">Negotiation arena</h1>
            <p className="arena-subtitle">A shared space to test strategies, exchange offers and reach better outcomes.</p>
          </div>
          <div className="arena-top-actions">
            <span className={`arena-pill ${inProgress ? "live" : ""}`}><CircleDot size={11} style={{ display: "inline", marginRight: 6 }} />{status.toUpperCase()}</span>
            <button className="arena-btn ghost" onClick={reset} disabled={running}><RotateCcw size={15} /> Reset session</button>
          </div>
        </div>

        <section className="arena-overview">
          <div className="arena-stat"><div className="arena-stat-label"><MessageSquare size={14} /> Scenario</div><div className="arena-stat-value">{scenario}</div><div className="arena-stat-foot">Current negotiation brief</div></div>
          <div className="arena-stat"><div className="arena-stat-label"><Activity size={14} /> Round</div><div className="arena-stat-value">{Math.min(round, maxRounds)} <span style={{ color: "#7781ad", fontSize: 14 }}>/ {maxRounds}</span></div><div className="arena-stat-foot">Turn-by-turn progress</div></div>
          <div className="arena-stat"><div className="arena-stat-label"><Wallet size={14} /> Latest offer</div><div className="arena-stat-value">{money(lastOffer ?? offer)}</div><div className="arena-stat-foot">Most recent value on the table</div></div>
          <div className="arena-stat"><div className="arena-stat-label"><Target size={14} /> Session mode</div><div className="arena-stat-value">{aiRun ? "AI vs AI" : mode === "human" ? "Human vs AI" : "AI simulation"}</div><div className="arena-stat-foot">{aiRun ? "Gemini-powered run" : "Interactive training session"}</div></div>
        </section>

        <div className="arena-grid">
          <section className="arena-panel">
            <div className="arena-panel-head">
              <div><h2>Conversation transcript</h2><p>Every move, offer and decision in one place</p></div>
              <div className="arena-head-tools"><span className="arena-pill">{history.length} EVENTS</span><span className="arena-pill live">● LIVE LOG</span></div>
            </div>
            <div className="arena-transcript" aria-live="polite">
              {history.map((turn, index) => {
                const side = turn.type === "seller" ? "seller" : turn.type === "system" ? "system" : "buyer";
                const action = String(turn.action || "").toLowerCase();
                return <article className={`arena-turn ${side}`} key={`${index}-${turn.speaker}`}>
                  <div className="arena-avatar">{side === "seller" ? <Bot size={17} /> : side === "system" ? <Sparkles size={16} /> : <UserRound size={17} />}</div>
                  <div className="arena-bubble">
                    <div className="arena-turn-meta"><span className="arena-speaker">{turn.speaker}</span><span className="arena-time">{turn.time || (index === 0 ? "SESSION START" : `TURN ${index}`)}</span>{turn.action && <span className={`arena-action ${action}`}>{turn.action}</span>}</div>
                    <p>{turn.text}</p>
                    {turn.offer != null && <div className="arena-offer-chip"><Wallet size={13} /> Offer · {money(turn.offer)}</div>}
                    {turn.reasoning && <div className="arena-reason"><button type="button" onClick={() => toggleReason(index)} aria-expanded={!!expanded[index]}><ChevronDown size={13} style={{ transform: expanded[index] ? "rotate(180deg)" : "none", transition: ".2s" }} /> {expanded[index] ? "Hide" : "View"} agent reasoning</button>{expanded[index] && <p>{turn.reasoning}</p>}</div>}
                  </div>
                </article>;
              })}
              {running && <div className="arena-empty"><Sparkles size={18} /> Agents are evaluating the latest offer…</div>}
            </div>
            {inProgress && !aiRun && <div className="arena-composer"><div className="arena-composer-row"><textarea value={message} onChange={(event) => setMessage(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); sendMessage(); } }} placeholder="Write your message or explain your next offer…" aria-label="Negotiation message" disabled={running} /><button className="arena-btn primary" onClick={sendMessage} disabled={!message.trim() || running}>{running ? <><Activity size={15} /> Waiting for seller…</> : <><Send size={15} /> Send offer</>}</button></div><p className="arena-composer-note">Press Enter to send · Shift + Enter for a new line. The amount in Your offer is the price sent.</p></div>}
            {status === "Agreement reached" && <div className="arena-notice"><Trophy size={15} style={{ display: "inline", marginRight: 7, color: "#7ce8bf" }} /> Agreement confirmed. Your result has been saved — open Results to review the session.</div>}
            {status === "Deadlock" && <div className="arena-notice"><strong>Deadlock / stalemate:</strong> no agreement was reached before the round limit. Reset the session to try another strategy or offer.</div>}
            {status === "Negotiation ended" && <div className="arena-notice">This session ended without an agreement. Reset the session to try another strategy or agent pairing.</div>}
          </section>

          <aside className="arena-side">
            <section className="arena-panel">
              <div className="arena-panel-head"><div><h3>Agent positions</h3><p>Live stance indicators</p></div><ShieldCheck size={17} color="#9d91ff" /></div>
              <div className="arena-side-content">
                <div className="arena-agent-row"><div className="arena-agent-info"><div className="arena-agent-icon"><UserRound size={17} /></div><div><div className="arena-agent-name">{buyer?.name || "Buyer"}</div><div className="arena-agent-role">BUYER · {buyer?.personality || "Balanced"}</div></div></div><span className={`arena-stance ${statusClass}`}>{status === "Agreement reached" ? "Agreed" : "Firm"}</span></div>
                <div className="arena-agent-row"><div className="arena-agent-info"><div className="arena-agent-icon seller"><Bot size={17} /></div><div><div className="arena-agent-name">{seller?.name || "Seller"}</div><div className="arena-agent-role">SELLER · {seller?.personality || "Collaborative"}</div></div></div><span className={`arena-stance ${statusClass}`}>{status === "Agreement reached" ? "Agreed" : "Open"}</span></div>
                <div className="arena-divider" />
                <div className="arena-metric-list"><div className="arena-mini-metric"><span>Buyer target</span><strong>{money(buyer?.minimum)}</strong></div><div className="arena-mini-metric"><span>Seller floor</span><strong>{money(seller?.minimum)}</strong></div></div>
              </div>
            </section>

            <section className="arena-panel">
              <div className="arena-panel-head"><div><h3>Round metrics</h3><p>Session health at a glance</p></div><TrendingUp size={17} color="#6eddbb" /></div>
              <div className="arena-side-content">
                <div className="arena-progress-caption"><span>Round progress</span><strong>{Math.round(progress)}%</strong></div><div className="arena-progress-track"><div className="arena-progress-fill" style={{ width: `${progress}%` }} /></div><div className="arena-progress-caption"><span>Round {Math.min(round, maxRounds)}</span><span>{maxRounds} total</span></div>
                <div className="arena-divider" />
                <div className="arena-metric-list"><div className="arena-mini-metric"><span>Messages</span><strong>{history.filter((turn) => turn.type !== "system").length}</strong></div><div className="arena-mini-metric"><span>Offers logged</span><strong>{history.filter((turn) => turn.offer != null).length}</strong></div></div>
              </div>
            </section>

            <section className="arena-panel">
              <div className="arena-panel-head"><div><h3>Negotiation controls</h3><p>Run or guide the session</p></div><Clock3 size={17} color="#a99eff" /></div>
              <div className="arena-side-content">
                <label className="arena-field-label" htmlFor="arena-buyer">Buyer agent</label><select id="arena-buyer" className="arena-field" value={buyerId} onChange={(event) => setBuyerId(event.target.value)} disabled={running}>{agents.map((agent) => <option key={agent.id} value={String(agent.id)}>{agent.name} · {agent.personality}</option>)}</select>
                <label className="arena-field-label" htmlFor="arena-seller">Seller agent</label><select id="arena-seller" className="arena-field" value={sellerId} onChange={(event) => setSellerId(event.target.value)} disabled={running}>{agents.map((agent) => <option key={agent.id} value={String(agent.id)}>{agent.name} · {agent.personality}</option>)}</select>
                <label className="arena-field-label" htmlFor="arena-offer">Your offer (₹)</label><input id="arena-offer" className="arena-field" type="number" min="1" value={offer} onChange={(event) => setOffer(event.target.value)} disabled={!inProgress || aiRun || running} /><p className="arena-composer-note">Auto-updated from the seller's counter. Edit before sending if you want to propose a different amount.</p>
              </div>
              {error && <div className="arena-error" role="alert">{error}</div>}
              <div className="arena-actions"><button className="arena-btn primary" onClick={runAiNegotiation} disabled={running || !inProgress}>{running ? <><Activity size={15} /> Running Gemini…</> : <><Play size={15} /> Run AI vs AI</>}</button><button className="arena-btn success" onClick={acceptAgreement} disabled={!inProgress || aiRun}><Handshake size={15} /> Accept agreement</button><button className="arena-btn" onClick={() => navigate("/results")}><Trophy size={15} /> View results</button></div>
            </section>
          </aside>
        </div>
        {fallbackActive && <div className="arena-notice"><strong>Local fallback active:</strong> {fallbackReason || "Gemini is unavailable."} Reset to try Gemini again.</div>}
        <div className="arena-notice"><Sparkles size={14} style={{ display: "inline", marginRight: 7 }} /> Human vs AI practice uses Gemini when available. <strong>Run AI vs AI</strong> sends the selected agents to your Gemini negotiation backend.</div>
      </div>
  );
}