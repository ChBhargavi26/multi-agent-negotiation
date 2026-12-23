import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Bot,
  CheckCircle2,
  ChevronDown,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trophy,
  UserRound,
  Wallet,
} from "lucide-react";
import { buildPayload, runNegotiation } from "../api";
import OfferConvergenceChart from "../components/OfferConvergenceChart";
import TugOfWarMeter from "../components/TugOfWarMeter";
import ZopaBar from "../components/ZopaBar";
import TokenUsage from "../TokenUsage";
import {
  COMMUNICATION_STYLES,
  PERSONALITY_OPTIONS,
  buildRoundChartSeries,
  computeSatisfactionScores,
  computeZopa,
  formatBackendError,
  formatMoney,
  loadActiveSimulation,
  loadSavedAgents,
  loadScenarioOptions,
  mapBackendStatus,
  saveDeadlockDraft,
  saveLatestResult,
} from "../utils/negotiationHelpers";
import "./Workspaces.css";

function cloneAgentForRole(agent, role) {
  return {
    id: String(agent.id),
    name: agent.name || (role === "buyer" ? "Buyer Agent" : "Seller Agent"),
    personality: agent.personality || "Balanced",
    communication: agent.communication || "Professional",
    minimum: String(agent.minimum ?? (role === "buyer" ? 45000 : 50000)),
    maximum: String(agent.maximum ?? (role === "buyer" ? 65000 : 75000)),
  };
}

export default function AiSimulationStudio() {
  const navigate = useNavigate();
  const [savedAgents] = useState(loadSavedAgents);
  const [{ options: scenarioOptions, initialScenario }] = useState(loadScenarioOptions);
  const [activeSim] = useState(loadActiveSimulation);

  const initialBuyer = useMemo(() => {
    const first = activeSim?.agents?.[0]
      ? savedAgents.find((a) => a.name === activeSim.agents[0])
      : null;
    return cloneAgentForRole(first || savedAgents[1] || savedAgents[0], "buyer");
  }, [activeSim, savedAgents]);

  const initialSeller = useMemo(() => {
    const second = activeSim?.agents?.[1]
      ? savedAgents.find((a) => a.name === activeSim.agents[1])
      : null;
    const fallback =
      second && second.name !== initialBuyer.name
        ? second
        : savedAgents.find((a) => a.name !== initialBuyer.name) || savedAgents[0];
    return cloneAgentForRole(fallback, "seller");
  }, [activeSim, savedAgents, initialBuyer.name]);

  const [step, setStep] = useState("setup"); // "setup" | "simulation"
  const [scenario, setScenario] = useState(activeSim?.scenario || initialScenario);
  const [buyer, setBuyer] = useState(initialBuyer);
  const [seller, setSeller] = useState(initialSeller);
  const [maxRounds, setMaxRounds] = useState(Number(activeSim?.rounds) || 6);
  const [startingSpeaker, setStartingSpeaker] = useState("buyer");

  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [runData, setRunData] = useState(null);
  const [expanded, setExpanded] = useState({});
  const [visibleCount, setVisibleCount] = useState(0);
  const [replaying, setReplaying] = useState(false);
  const autoStartedRef = useRef(false);

  const zopa = useMemo(
    () =>
      computeZopa({
        buyerTarget: buyer.minimum,
        buyerMax: buyer.maximum,
        sellerMin: seller.minimum,
        sellerAsking: seller.maximum,
      }),
    [buyer.minimum, buyer.maximum, seller.minimum, seller.maximum]
  );

  const selectSavedAgent = (role, id) => {
    const picked = savedAgents.find((a) => String(a.id) === id);
    if (!picked) return;
    if (role === "buyer") setBuyer(cloneAgentForRole(picked, "buyer"));
    else setSeller(cloneAgentForRole(picked, "seller"));
  };

  const applyPreset = (preset) => {
    if (preset === "converge") {
      setScenario("Vendor Pricing Negotiation");
      setBuyer((b) => ({ ...b, minimum: "45000", maximum: "62000", personality: "Balanced" }));
      setSeller((s) => ({ ...s, minimum: "52000", maximum: "72000", personality: "Collaborative" }));
      setMaxRounds(6);
    } else if (preset === "tight") {
      setScenario("Enterprise Software Licence");
      setBuyer((b) => ({ ...b, minimum: "50000", maximum: "58000", personality: "Aggressive" }));
      setSeller((s) => ({ ...s, minimum: "56000", maximum: "76000", personality: "Risk-Averse" }));
      setMaxRounds(8);
    } else if (preset === "deadlock") {
      setScenario("Job Offer Negotiation");
      setBuyer((b) => ({ ...b, minimum: "38000", maximum: "44000", personality: "Aggressive" }));
      setSeller((s) => ({ ...s, minimum: "52000", maximum: "64000", personality: "Aggressive" }));
      setMaxRounds(6);
    }
  };

  const startSimulation = useCallback(async () => {
    setError("");
    setReplaying(false);

    const bMin = Number(buyer.minimum);
    const bMax = Number(buyer.maximum);
    const sMin = Number(seller.minimum);
    const sMax = Number(seller.maximum);

    if ([bMin, bMax, sMin, sMax].some((v) => !Number.isFinite(v) || v <= 0)) {
      setError("All prices must be greater than zero.");
      return;
    }
    if (bMin > bMax) {
      setError("Buyer Target Price cannot be higher than Buyer Max Budget.");
      return;
    }
    if (sMin > sMax) {
      setError("Seller Minimum Floor cannot be higher than Seller Asking Price.");
      return;
    }

    setStep("simulation");
    setRunning(true);
    setRunData(null);

    try {
      const result = await runNegotiation(
        buildPayload({
          scenario,
          buyerAgent: buyer,
          sellerAgent: seller,
          maxRounds: Number(maxRounds),
          startingSpeaker,
        })
      );

      const rawTurns = result.history || [];
      let prevBuyer = null;
      let prevSeller = null;

      const formattedTurns = rawTurns.map((turn, idx) => {
        const isBuyer = turn.speaker === "buyer";
        const price = turn.offer == null ? null : Number(turn.offer);
        let delta = null;
        if (price != null) {
          if (isBuyer && prevBuyer != null) delta = price - prevBuyer;
          if (!isBuyer && prevSeller != null) delta = price - prevSeller;
          if (isBuyer) prevBuyer = price;
          else prevSeller = price;
        }
        return {
          round: turn.round ?? Math.floor(idx / 2) + 1,
          speakerRole: turn.speaker,
          speaker: `${isBuyer ? "Buyer" : "Seller"} · ${isBuyer ? buyer.name : seller.name}`,
          type: isBuyer ? "buyer" : "seller",
          text: turn.message || "Offer submitted.",
          offer: price,
          delta,
          action: turn.action || "COUNTER",
          reasoning: turn.reasoning || turn.reason || "",
        };
      });

      const agreed = result.status === "AGREEMENT_REACHED";
      const uiStatus = mapBackendStatus(result.status);
      const finalOffer = result.final_offer ?? null;
      const roundsUsed = result.current_round || Math.ceil(formattedTurns.length / 2) || 1;

      const bOffers = formattedTurns.filter((t) => t.type === "buyer" && t.offer != null);
      const sOffers = formattedTurns.filter((t) => t.type === "seller" && t.offer != null);
      const lastB = bOffers.length ? bOffers[bOffers.length - 1].offer : null;
      const lastS = sOffers.length ? sOffers[sOffers.length - 1].offer : null;
      const currentGap = agreed
        ? 0
        : lastB != null && lastS != null
          ? Math.max(0, lastS - lastB)
          : null;

      const structured = {
        raw: result,
        turns: formattedTurns,
        agreed,
        uiStatus,
        finalOffer,
        roundsUsed,
        lastB,
        lastS,
        currentGap,
        deadlock: {
          detected: Boolean(result.deadlock_detected),
          resolved: Boolean(result.deadlock_resolved),
          type: result.deadlock_type || null,
          reason: result.deadlock_reason || null,
          round: result.deadlock_round ?? null,
          attempts: result.resolution_attempts ?? 0,
          events: Array.isArray(result.deadlock_events) ? result.deadlock_events : [],
        },
      };

      setRunData(structured);
      setVisibleCount(formattedTurns.length);
      setExpanded({});

      const buyerProfile = {
        name: buyer.name,
        personality: buyer.personality,
        target: Number(buyer.minimum),
        max: Number(buyer.maximum),
      };
      const sellerProfile = {
        name: seller.name,
        personality: seller.personality,
        min: Number(seller.minimum),
        asking: Number(seller.maximum),
      };
      const analytics = computeSatisfactionScores({
        outcome: uiStatus,
        finalOffer: finalOffer == null ? null : Number(finalOffer),
        rounds: roundsUsed,
        maxRounds: Number(maxRounds),
        buyerProfile,
        sellerProfile,
        conversation: formattedTurns,
        deadlockDetected: structured.deadlock.detected,
        deadlockResolved: structured.deadlock.resolved,
      });

      saveLatestResult({
        scenario,
        outcome: uiStatus,
        score: analytics.overallScore,
        rounds: roundsUsed,
        maxRounds: Number(maxRounds),
        mode: "ai",
        completedAt: new Date().toISOString(),
        finalOffer: finalOffer == null ? null : Number(finalOffer),
        buyerProfile,
        sellerProfile,
        conversation: formattedTurns,
        usage: result.usage || null,
        terminationReason: result.termination_reason || null,
        deadlockDetected: structured.deadlock.detected,
        deadlockResolved: structured.deadlock.resolved,
        deadlockType: structured.deadlock.type,
        deadlockReason: structured.deadlock.reason,
        deadlockRound: structured.deadlock.round,
        resolutionAttempts: structured.deadlock.attempts,
        deadlockEvents: structured.deadlock.events,
        demo: false,
      });
    } catch (err) {
      setError(formatBackendError(err));
    } finally {
      setRunning(false);
    }
  }, [buyer, seller, scenario, maxRounds, startingSpeaker]);

  // Auto-start when redirected right after SimulationMode configuration.
  useEffect(() => {
    if (activeSim?.autoStart && activeSim?.mode === "ai" && !autoStartedRef.current) {
      autoStartedRef.current = true;
      sessionStorage.setItem(
        "active-negotiation-simulation",
        JSON.stringify({ ...activeSim, autoStart: false })
      );
      startSimulation();
    }
  }, [activeSim, startSimulation]);

  const turns = useMemo(() => runData?.turns || [], [runData]);
  const isReplaying = replaying && visibleCount < turns.length;

  useEffect(() => {
    if (!isReplaying || turns.length === 0) return;
    const timer = setTimeout(() => {
      setVisibleCount((c) => {
        const next = Math.min(turns.length, c + 1);
        if (next >= turns.length) setReplaying(false);
        return next;
      });
    }, 650);
    return () => clearTimeout(timer);
  }, [isReplaying, visibleCount, turns.length]);

  const displayedTurns = useMemo(() => {
    if (!runData) return [];
    const count = visibleCount > 0 ? visibleCount : turns.length;
    return turns.slice(0, count);
  }, [runData, turns, visibleCount]);

  const chartData = useMemo(() => buildRoundChartSeries(displayedTurns), [displayedTurns]);

  const inspectInDeadlockLab = () => {
    saveDeadlockDraft({
      sourceLabel: `AI vs AI · ${scenario}`,
      sourceType: "ai-simulation",
      returnTo: "/ai-simulation",
      turns: (runData?.turns || []).map((t) => ({
        round: t.round,
        speaker: t.type,
        offer: t.offer,
        action: t.action,
        message: t.text,
      })),
      buyerTarget: Number(buyer.minimum),
      buyerMaxBudget: Number(buyer.maximum),
      sellerMinPrice: Number(seller.minimum),
      sellerAsking: Number(seller.maximum),
      buyerPersonality: buyer.personality.toLowerCase(),
      sellerPersonality: seller.personality.toLowerCase(),
    });
    navigate("/deadlock");
  };

  return (
    <div className="ws-page">
      <header className="ws-header">
        <div>
          <span className="ws-kicker">AI VS AI SIMULATION</span>
          <h1 className="ws-title">AI vs AI Simulation</h1>
          <p className="ws-subtitle">
            {step === "setup"
              ? "Step 1: Set scenario and price limits, then launch the simulation."
              : `Step 2: Live simulation for ${scenario}`}
          </p>
        </div>

        <div className="ws-stepper" aria-label="Simulation steps">
          <button
            type="button"
            className="ws-step-btn"
            aria-current={step === "setup" ? "step" : undefined}
            onClick={() => setStep("setup")}
          >
            <span className="ws-step-num">1</span> Configure
          </button>
          <button
            type="button"
            className="ws-step-btn"
            aria-current={step === "simulation" ? "step" : undefined}
            disabled={!runData && !running && !error}
            onClick={() => setStep("simulation")}
          >
            <span className="ws-step-num">2</span> Simulation
          </button>
        </div>
      </header>

      {/* STEP 1: CLEAN CONFIGURATION */}
      {step === "setup" && (
        <form
          className="ws-card ws-stack ws-clean-setup"
          onSubmit={(e) => {
            e.preventDefault();
            startSimulation();
          }}
        >
          <div className="ws-card-head">
            <div>
              <h2>1. Choose Scenario & Quick Presets</h2>
              <p>Pick a ready-made matchup or customize the numbers below.</p>
            </div>
            <div className="ws-head-actions">
              <button type="button" className="ws-chip-btn" onClick={() => applyPreset("converge")}>
                Balanced Deal
              </button>
              <button type="button" className="ws-chip-btn" onClick={() => applyPreset("tight")}>
                Tight Margin
              </button>
              <button type="button" className="ws-chip-btn" onClick={() => applyPreset("deadlock")}>
                Deadlock Test
              </button>
            </div>
          </div>

          <div className="ws-form-grid-3">
            <div className="ws-field">
              <label className="ws-label" htmlFor="ai-scenario">Scenario</label>
              <select
                id="ai-scenario"
                className="ws-select"
                value={scenario}
                onChange={(e) => setScenario(e.target.value)}
              >
                {scenarioOptions.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </div>

            <div className="ws-field">
              <label className="ws-label" htmlFor="ai-rounds">Max rounds (1–15)</label>
              <input
                id="ai-rounds"
                className="ws-input"
                type="number"
                min={1}
                max={15}
                value={maxRounds}
                onChange={(e) => setMaxRounds(Math.max(1, Math.min(15, Number(e.target.value) || 1)))}
              />
            </div>

            <div className="ws-field">
              <span className="ws-label">Who speaks first?</span>
              <div className="ws-segmented" role="group" aria-label="First speaker">
                <button
                  type="button"
                  aria-pressed={startingSpeaker === "buyer"}
                  onClick={() => setStartingSpeaker("buyer")}
                >
                  Buyer First
                </button>
                <button
                  type="button"
                  aria-pressed={startingSpeaker === "seller"}
                  onClick={() => setStartingSpeaker("seller")}
                >
                  Seller First
                </button>
              </div>
            </div>
          </div>

          <div className="ws-split-2">
            <fieldset className="ws-zopa-card" style={{ margin: 0 }}>
              <legend className="ws-badge primary"><UserRound size={13} /> Buyer Agent</legend>
              <div className="ws-form-grid">
                <div className="ws-field">
                  <label className="ws-label" htmlFor="ai-b-agent">Agent</label>
                  <select
                    id="ai-b-agent"
                    className="ws-select"
                    value={buyer.id}
                    onChange={(e) => selectSavedAgent("buyer", e.target.value)}
                  >
                    {savedAgents.map((a) => (
                      <option key={a.id} value={String(a.id)}>{a.name}</option>
                    ))}
                  </select>
                </div>

                <div className="ws-field">
                  <label className="ws-label" htmlFor="ai-b-pers">Style</label>
                  <select
                    id="ai-b-pers"
                    className="ws-select"
                    value={buyer.personality}
                    onChange={(e) => setBuyer((b) => ({ ...b, personality: e.target.value }))}
                  >
                    {PERSONALITY_OPTIONS.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>

                <div className="ws-field">
                  <label className="ws-label" htmlFor="ai-b-min">Target Price (₹)</label>
                  <input
                    id="ai-b-min"
                    className="ws-input"
                    type="number"
                    min={1}
                    value={buyer.minimum}
                    onChange={(e) => setBuyer((b) => ({ ...b, minimum: e.target.value }))}
                  />
                </div>

                <div className="ws-field">
                  <label className="ws-label" htmlFor="ai-b-max">Max Budget (₹)</label>
                  <input
                    id="ai-b-max"
                    className="ws-input"
                    type="number"
                    min={1}
                    value={buyer.maximum}
                    onChange={(e) => setBuyer((b) => ({ ...b, maximum: e.target.value }))}
                  />
                </div>
              </div>
              <div className="ws-field">
                <label className="ws-label" htmlFor="ai-b-comm">Tone</label>
                <select
                  id="ai-b-comm"
                  className="ws-select"
                  value={buyer.communication}
                  onChange={(e) => setBuyer((b) => ({ ...b, communication: e.target.value }))}
                >
                  {COMMUNICATION_STYLES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            </fieldset>

            <fieldset className="ws-zopa-card" style={{ margin: 0 }}>
              <legend className="ws-badge success"><Bot size={13} /> Seller Agent</legend>
              <div className="ws-form-grid">
                <div className="ws-field">
                  <label className="ws-label" htmlFor="ai-s-agent">Agent</label>
                  <select
                    id="ai-s-agent"
                    className="ws-select"
                    value={seller.id}
                    onChange={(e) => selectSavedAgent("seller", e.target.value)}
                  >
                    {savedAgents.map((a) => (
                      <option key={a.id} value={String(a.id)}>{a.name}</option>
                    ))}
                  </select>
                </div>

                <div className="ws-field">
                  <label className="ws-label" htmlFor="ai-s-pers">Style</label>
                  <select
                    id="ai-s-pers"
                    className="ws-select"
                    value={seller.personality}
                    onChange={(e) => setSeller((s) => ({ ...s, personality: e.target.value }))}
                  >
                    {PERSONALITY_OPTIONS.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>

                <div className="ws-field">
                  <label className="ws-label" htmlFor="ai-s-min">Minimum Floor (₹)</label>
                  <input
                    id="ai-s-min"
                    className="ws-input"
                    type="number"
                    min={1}
                    value={seller.minimum}
                    onChange={(e) => setSeller((s) => ({ ...s, minimum: e.target.value }))}
                  />
                </div>

                <div className="ws-field">
                  <label className="ws-label" htmlFor="ai-s-max">Asking Price (₹)</label>
                  <input
                    id="ai-s-max"
                    className="ws-input"
                    type="number"
                    min={1}
                    value={seller.maximum}
                    onChange={(e) => setSeller((s) => ({ ...s, maximum: e.target.value }))}
                  />
                </div>
              </div>
              <div className="ws-field">
                <label className="ws-label" htmlFor="ai-s-comm">Tone</label>
                <select
                  id="ai-s-comm"
                  className="ws-select"
                  value={seller.communication}
                  onChange={(e) => setSeller((s) => ({ ...s, communication: e.target.value }))}
                >
                  {COMMUNICATION_STYLES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            </fieldset>
          </div>

          <ZopaBar
            buyerTarget={buyer.minimum}
            buyerMax={buyer.maximum}
            sellerMin={seller.minimum}
            sellerAsking={seller.maximum}
          />

          {error && (
            <div className="ws-banner error" role="alert">
              <div className="ws-banner-body">
                <AlertTriangle size={16} />
                <span>{error}</span>
              </div>
            </div>
          )}

          <div className="ws-composer-actions">
            <span className="ws-subtitle" style={{ fontSize: 12 }}>
              Clicking Start Simulation opens the live run immediately.
            </span>
            <button type="submit" className="ws-btn primary">
              <Play size={16} /> Start Simulation
            </button>
          </div>
        </form>
      )}

      {/* STEP 2: LIVE SIMULATION */}
      {step === "simulation" && (
        <div className="ws-stack">
          <div className="ws-card" style={{ padding: "14px 18px" }}>
            <div className="ws-composer-actions">
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <button type="button" className="ws-btn subtle" onClick={() => setStep("setup")}>
                  <ArrowLeft size={14} /> Change Setup
                </button>
                <span className="ws-badge primary">{buyer.name} (Buyer) vs {seller.name} (Seller)</span>
                {runData && (
                  <span className={`ws-badge ${runData.agreed ? "success" : runData.deadlock.detected ? "danger" : "warn"}`}>
                    {runData.uiStatus}
                    {runData.agreed && runData.finalOffer != null ? ` · ${formatMoney(runData.finalOffer)}` : ""}
                  </span>
                )}
              </div>

              <div className="ws-head-actions">
                <button type="button" className="ws-btn" onClick={startSimulation} disabled={running}>
                  <RotateCcw size={14} /> Re-run
                </button>
                {runData && (
                  <button type="button" className="ws-btn success" onClick={() => navigate("/results")}>
                    <Trophy size={14} /> Full Report
                  </button>
                )}
              </div>
            </div>
          </div>

          {running && (
            <div className="ws-card ws-empty-state">
              <Activity size={26} />
              <strong>Running AI vs AI negotiation…</strong>
              <span>{buyer.name} and {seller.name} are exchanging offers across up to {maxRounds} rounds.</span>
            </div>
          )}

          {error && (
            <div className="ws-banner error" role="alert">
              <div className="ws-banner-body">
                <AlertTriangle size={17} />
                <span>{error}</span>
              </div>
              <button type="button" className="ws-btn subtle" onClick={() => setStep("setup")}>
                Back to Setup
              </button>
            </div>
          )}

          {runData && !running && (
            <>
              <TugOfWarMeter
                buyerLabel={`Buyer · ${buyer.name}`}
                sellerLabel={`Seller · ${seller.name}`}
                buyerOffer={runData.lastB}
                sellerOffer={runData.lastS}
                buyerFloor={buyer.minimum}
                sellerCeiling={seller.maximum}
                agreedPrice={runData.agreed ? runData.finalOffer : null}
                deadlocked={runData.deadlock.detected && !runData.deadlock.resolved}
              />

              <div className="ws-main-sidebar">
              <section className="ws-card">
                <div className="ws-card-head">
                  <div>
                    <h2>Negotiation Conversation</h2>
                    <p>{runData.roundsUsed} of {maxRounds} rounds · {turns.length} messages</p>
                  </div>
                  <div className="ws-head-actions">
                    <button
                      type="button"
                      className="ws-btn subtle"
                      onClick={() => {
                        if (isReplaying) setReplaying(false);
                        else {
                          if (visibleCount >= turns.length || visibleCount === 0) setVisibleCount(1);
                          setReplaying(true);
                        }
                      }}
                    >
                      {isReplaying ? <Pause size={14} /> : <Play size={14} />}
                      {isReplaying ? "Pause" : "Replay"}
                    </button>
                    <button
                      type="button"
                      className="ws-btn subtle"
                      onClick={() => {
                        setReplaying(false);
                        setVisibleCount(turns.length);
                      }}
                    >
                      Show all
                    </button>
                  </div>
                </div>

                <div className="ws-transcript" aria-live="polite">
                  {displayedTurns.map((turn, idx) => (
                    <article className={`ws-turn ${turn.type}`} key={`${idx}-${turn.speaker}`}>
                      <div className="ws-turn-avatar">
                        {turn.type === "buyer" ? <UserRound size={16} /> : <Bot size={16} />}
                      </div>
                      <div className="ws-turn-bubble">
                        <div className="ws-turn-meta">
                          <span className="ws-turn-speaker">{turn.speaker}</span>
                          <span className="ws-turn-round">Round {turn.round}</span>
                          <span className={`ws-badge ${turn.action === "ACCEPT" ? "success" : turn.action === "REJECT" ? "danger" : "warn"}`}>
                            {turn.action}
                          </span>
                        </div>
                        <p className="ws-turn-text">{turn.text}</p>
                        <div className="ws-turn-chips">
                          {turn.offer != null && (
                            <span className="ws-offer-chip">
                              <Wallet size={12} /> {formatMoney(turn.offer)}
                            </span>
                          )}
                          {turn.delta != null && turn.delta !== 0 && (
                            <span className="ws-delta-chip">
                              {turn.delta > 0 ? `+${formatMoney(turn.delta)}` : `-${formatMoney(Math.abs(turn.delta))}`}
                            </span>
                          )}
                        </div>
                        {turn.reasoning && (
                          <div className="ws-reason-toggle">
                            <button
                              type="button"
                              aria-expanded={!!expanded[idx]}
                              onClick={() => setExpanded((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                            >
                              <ChevronDown
                                size={13}
                                style={{ transform: expanded[idx] ? "rotate(180deg)" : "none", transition: "transform 0.15s ease" }}
                              />
                              {expanded[idx] ? "Hide why" : "Why this move?"}
                            </button>
                            {expanded[idx] && <p>{turn.reasoning}</p>}
                          </div>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              </section>

              <aside className="ws-stack">
                <OfferConvergenceChart
                  data={chartData}
                  zopaLow={zopa.zopaLow}
                  zopaHigh={zopa.zopaHigh}
                  deadlockRound={runData.deadlock.round}
                  title="Price Path"
                  subtitle="How Buyer and Seller offers moved"
                />

                <section className="ws-card">
                  <div className="ws-card-head">
                    <div>
                      <h3>Deadlock Check</h3>
                      <p>{runData.deadlock.detected ? "Stall detected during negotiation" : "No deadlock occurred"}</p>
                    </div>
                    {runData.deadlock.detected ? (
                      <AlertTriangle size={18} color="#ff9ba9" />
                    ) : (
                      <CheckCircle2 size={18} color="#6eddbb" />
                    )}
                  </div>

                  {runData.deadlock.detected ? (
                    <div className="ws-stack" style={{ gap: 10 }}>
                      <div className={`ws-banner ${runData.deadlock.resolved ? "success" : "warn"}`}>
                        <div className="ws-banner-body">
                          <span>
                            <strong>{runData.deadlock.type}</strong> at Round {runData.deadlock.round ?? "?"} —{" "}
                            {runData.deadlock.resolved ? "Resolved automatically." : runData.deadlock.reason}
                          </span>
                        </div>
                      </div>
                      <button type="button" className="ws-btn" onClick={inspectInDeadlockLab}>
                        <ShieldAlert size={15} /> Open in Deadlock Lab
                      </button>
                    </div>
                  ) : (
                    <div className="ws-stack" style={{ gap: 10 }}>
                      <p className="ws-subtitle" style={{ fontSize: 13 }}>
                        <Sparkles size={14} style={{ display: "inline", marginRight: 6, color: "var(--mint)" }} />
                        Both agents converged without stalling.
                      </p>
                      <button type="button" className="ws-btn subtle" onClick={inspectInDeadlockLab}>
                        <ShieldAlert size={14} /> Inspect turns in Deadlock Lab
                      </button>
                    </div>
                  )}
                </section>

                <section className="ws-card">
                  <TokenUsage usage={runData.raw.usage} />
                </section>
              </aside>
            </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
