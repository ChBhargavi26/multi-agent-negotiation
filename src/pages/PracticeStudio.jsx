import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  CheckCircle2,
  ChevronDown,
  Handshake,
  Play,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Trophy,
  UserRound,
  Wallet,
} from "lucide-react";
import {
  buildDeadlockCheckPayload,
  buildPracticePayload,
  checkDeadlock,
  runPracticeTurn,
} from "../api";
import OfferConvergenceChart from "../components/OfferConvergenceChart";
import TugOfWarMeter from "../components/TugOfWarMeter";
import {
  COMMUNICATION_STYLES,
  PERSONALITY_OPTIONS,
  buildRoundChartSeries,
  computeSatisfactionScores,
  extractOfferFromText,
  formatBackendError,
  formatMoney,
  loadActiveSimulation,
  loadPracticeDraft,
  loadSavedAgents,
  loadScenarioOptions,
  saveDeadlockDraft,
  saveLatestResult,
  savePracticeDraft,
} from "../utils/negotiationHelpers";
import "./Workspaces.css";

function makeWelcomeTurn(humanRole, aiName, scenario) {
  return {
    round: 1,
    speaker: "Pactora Coach",
    type: "system",
    isHuman: false,
    text: `Ready for "${scenario}". You are negotiating as the ${humanRole.toUpperCase()} against ${aiName}. Type your message below — any price you mention (like "58000" or "60k") updates your Current Offer automatically.`,
    reasoning: "Tip: Mention your offer naturally in the chat message, or adjust the Current Offer box directly.",
  };
}

export default function PracticeStudio() {
  const navigate = useNavigate();
  const [savedAgents] = useState(loadSavedAgents);
  const [{ options: scenarioOptions, initialScenario }] = useState(loadScenarioOptions);
  const [activeSim] = useState(loadActiveSimulation);
  const [restoredDraft] = useState(() => {
    const sim = loadActiveSimulation();
    if (sim?.autoStart && sim?.mode === "human") return null;
    return loadPracticeDraft();
  });

  const [step, setStep] = useState(() => restoredDraft?.step || "setup"); // "setup" | "practice"
  const [scenario, setScenario] = useState(() => restoredDraft?.scenario || activeSim?.scenario || initialScenario);
  const [humanRole, setHumanRole] = useState(() => restoredDraft?.humanRole || "buyer");
  const [aiAgentId, setAiAgentId] = useState(() => restoredDraft?.aiAgentId || String(savedAgents[1]?.id || savedAgents[0].id));
  const [aiPersonality, setAiPersonality] = useState(
    () => restoredDraft?.aiPersonality || savedAgents[1]?.personality || savedAgents[0].personality || "Balanced"
  );
  const [aiStyle, setAiStyle] = useState(
    () => restoredDraft?.aiStyle || savedAgents[1]?.communication || savedAgents[0].communication || "Professional"
  );
  const [aiGoal, setAiGoal] = useState(() => restoredDraft?.aiGoal || String(savedAgents[1]?.maximum || 85000));
  const [aiLimit, setAiLimit] = useState(() => restoredDraft?.aiLimit || String(savedAgents[1]?.minimum || 55000));
  const [humanTarget, setHumanTarget] = useState(() => restoredDraft?.humanTarget || "50000");
  const [humanLimit, setHumanLimit] = useState(() => restoredDraft?.humanLimit || "75000");
  const [maxRounds, setMaxRounds] = useState(() => Number(restoredDraft?.maxRounds ?? activeSim?.rounds) || 6);
  const [useFallback, setUseFallback] = useState(() => Boolean(restoredDraft?.useFallback));

  const aiAgent = useMemo(
    () => savedAgents.find((a) => String(a.id) === aiAgentId) || savedAgents[0],
    [savedAgents, aiAgentId]
  );

  const aiRole = humanRole === "buyer" ? "seller" : "buyer";

  const [round, setRound] = useState(() => Number(restoredDraft?.round) || 1);
  const [offer, setOffer] = useState(() => restoredDraft?.offer ?? 62000);
  const [detectedOffer, setDetectedOffer] = useState(null);
  const [message, setMessage] = useState("");
  const [history, setHistory] = useState(() =>
    restoredDraft?.history?.length
      ? restoredDraft.history
      : [makeWelcomeTurn("buyer", savedAgents[1]?.name || savedAgents[0].name, initialScenario)]
  );
  const [status, setStatus] = useState(() => restoredDraft?.status || "In progress");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [fallbackNote, setFallbackNote] = useState("");
  const [deadlockInfo, setDeadlockInfo] = useState(() => restoredDraft?.deadlockInfo || null);
  const [appliedResolutionBanner, setAppliedResolutionBanner] = useState(
    () => restoredDraft?.appliedResolution?.reason || ""
  );
  const [practiceUsage, setPracticeUsage] = useState(() => restoredDraft?.usage || null);
  const [expanded, setExpanded] = useState({ 0: true });
  const autoStartedRef = useRef(false);

  const inProgress = status === "In progress";

  const lastAiOffer = useMemo(() => {
    const rev = [...history].reverse();
    return rev.find((t) => t.type !== "system" && !t.isHuman && t.offer != null)?.offer ?? null;
  }, [history]);

  const lastHumanOffer = useMemo(() => {
    const rev = [...history].reverse();
    return rev.find((t) => t.type !== "system" && t.isHuman && t.offer != null)?.offer ?? null;
  }, [history]);

  const chartData = useMemo(() => buildRoundChartSeries(history), [history]);

  const handleSelectAiAgent = (id) => {
    setAiAgentId(id);
    const picked = savedAgents.find((a) => String(a.id) === id);
    if (!picked) return;
    setAiPersonality(picked.personality || "Balanced");
    setAiStyle(picked.communication || "Professional");
    if (aiRole === "seller") {
      setAiGoal(String(picked.maximum || 85000));
      setAiLimit(String(picked.minimum || 55000));
    } else {
      setAiGoal(String(picked.minimum || 50000));
      setAiLimit(String(picked.maximum || 80000));
    }
  };

  const chooseRole = (nextHumanRole) => {
    setHumanRole(nextHumanRole);
    const nextAiRole = nextHumanRole === "buyer" ? "seller" : "buyer";
    if (nextAiRole === "seller") {
      const sMin = Number(aiAgent.minimum || 55000);
      const sMax = Number(aiAgent.maximum || 85000);
      setAiGoal(String(sMax));
      setAiLimit(String(sMin));
      setHumanTarget(String(Math.round(sMin * 0.9)));
      setHumanLimit(String(Math.round(sMax * 0.9)));
      setOffer(Math.round((sMin + sMax) * 0.45));
    } else {
      const bMin = Number(aiAgent.minimum || 50000);
      const bMax = Number(aiAgent.maximum || 80000);
      setAiGoal(String(bMin));
      setAiLimit(String(bMax));
      setHumanTarget(String(Math.round(bMax * 1.1)));
      setHumanLimit(String(Math.round(bMin * 1.05)));
      setOffer(Math.round((bMin + bMax) * 0.65));
    }
  };

  const beginPractice = useCallback(() => {
    const initialHistory = [makeWelcomeTurn(humanRole, aiAgent.name, scenario)];
    setRound(1);
    setMessage("");
    setDetectedOffer(null);
    setStatus("In progress");
    setDeadlockInfo(null);
    setAppliedResolutionBanner("");
    setPracticeUsage(null);
    setError("");
    setFallbackNote("");
    setExpanded({ 0: true });
    setHistory(initialHistory);
    setStep("practice");
    savePracticeDraft({
      step: "practice",
      scenario,
      humanRole,
      humanTarget,
      humanLimit,
      aiAgentId,
      aiPersonality,
      aiStyle,
      aiGoal,
      aiLimit,
      maxRounds,
      useFallback,
      round: 1,
      offer,
      history: initialHistory,
      status: "In progress",
      deadlockInfo: null,
      appliedResolution: null,
    });
  }, [
    humanRole,
    aiAgent.name,
    scenario,
    humanTarget,
    humanLimit,
    aiAgentId,
    aiPersonality,
    aiStyle,
    aiGoal,
    aiLimit,
    maxRounds,
    useFallback,
    offer,
  ]);

  // Persist active practice session across route navigation (e.g. Deadlock Lab -> Back)
  useEffect(() => {
    if (step !== "practice") return;
    savePracticeDraft({
      step,
      scenario,
      humanRole,
      humanTarget,
      humanLimit,
      aiAgentId,
      aiPersonality,
      aiStyle,
      aiGoal,
      aiLimit,
      maxRounds,
      useFallback,
      round,
      offer,
      history,
      status,
      deadlockInfo,
      usage: practiceUsage,
      appliedResolution: appliedResolutionBanner ? { reason: appliedResolutionBanner } : null,
    });
  }, [
    step,
    scenario,
    humanRole,
    humanTarget,
    humanLimit,
    aiAgentId,
    aiPersonality,
    aiStyle,
    aiGoal,
    aiLimit,
    maxRounds,
    useFallback,
    round,
    offer,
    history,
    status,
    deadlockInfo,
    practiceUsage,
    appliedResolutionBanner,
  ]);

  // Auto-open live practice when launched from SimulationMode
  useEffect(() => {
    if (activeSim?.autoStart && activeSim?.mode === "human" && !autoStartedRef.current) {
      autoStartedRef.current = true;
      sessionStorage.setItem(
        "active-negotiation-simulation",
        JSON.stringify({ ...activeSim, autoStart: false })
      );
      beginPractice();
    }
  }, [activeSim, beginPractice]);

  const handleChatChange = (text) => {
    setMessage(text);
    const parsed = extractOfferFromText(text);
    if (parsed != null) {
      setOffer(parsed);
      setDetectedOffer(parsed);
    } else {
      setDetectedOffer(null);
    }
  };

  const aiConfigPayload = useMemo(() => {
    if (aiRole === "seller") {
      return {
        ...aiAgent,
        personality: aiPersonality,
        communication: aiStyle,
        minimum: Number(aiLimit),
        maximum: Number(aiGoal),
      };
    }
    return {
      ...aiAgent,
      personality: aiPersonality,
      communication: aiStyle,
      minimum: Number(aiGoal),
      maximum: Number(aiLimit),
    };
  }, [aiAgent, aiPersonality, aiStyle, aiLimit, aiGoal, aiRole]);

  const runDeadlockProbe = async (turns) => {
    try {
      const buyerBounds =
        aiRole === "buyer"
          ? { minimum: aiGoal, maximum: aiLimit, personality: aiPersonality }
          : { minimum: humanTarget || null, maximum: humanLimit || null, personality: "balanced" };
      const sellerBounds =
        aiRole === "seller"
          ? { minimum: aiLimit, maximum: aiGoal, personality: aiPersonality }
          : { minimum: humanLimit || null, maximum: humanTarget || null, personality: "balanced" };

      const report = await checkDeadlock(
        buildDeadlockCheckPayload({
          turns,
          buyerAgent: buyerBounds,
          sellerAgent: sellerBounds,
        })
      );
      setDeadlockInfo(report);
      return report;
    } catch {
      // Non-fatal diagnostic check
      return null;
    }
  };

  const sendTurn = async (e) => {
    e?.preventDefault();
    if (!inProgress || running) return;

    const extracted = extractOfferFromText(message);
    const currentOffer = Number(extracted ?? offer);
    if (!Number.isFinite(currentOffer) || currentOffer <= 0) {
      setError("Enter a valid positive offer amount or include a price in your chat message.");
      return;
    }
    if (extracted != null) {
      setOffer(extracted);
    }

    const cleanMsg = message.trim() || `I propose ${formatMoney(currentOffer)} for this round.`;
    setError("");

    const humanTurn = {
      round,
      speaker: `You · ${humanRole === "buyer" ? "Buyer" : "Seller"}`,
      type: humanRole,
      isHuman: true,
      text: cleanMsg,
      offer: currentOffer,
      action: "COUNTER",
      reasoning: "Your proposal sent to /practice/turn.",
    };

    const withHuman = [...history, humanTurn];
    setHistory(withHuman);
    setMessage("");
    setDetectedOffer(null);
    setRunning(true);

    try {
      const reply = await runPracticeTurn(
        buildPracticePayload({
          scenario,
          aiAgent: aiConfigPayload,
          aiRole,
          history,
          humanOffer: currentOffer,
          humanMessage: cleanMsg,
          roundNo: round,
          maxRounds,
          useFallback,
        })
      );

      if (reply.fallback && reply.fallback_reason) {
        setFallbackNote(reply.fallback_reason);
      }

      const action = String(reply.decision || "counter").toUpperCase();
      const aiOffer = reply.offer == null ? null : Number(reply.offer);

      const aiTurn = {
        round,
        speaker: `${aiRole === "buyer" ? "Buyer" : "Seller"} · ${aiAgent.name}`,
        type: aiRole,
        isHuman: false,
        text: reply.message || "Counteroffer submitted.",
        offer: aiOffer,
        action,
        reasoning: reply.reasoning || "Response from /practice/turn.",
      };

      const turnTotal = reply.usage?.total;
      const mergedUsage = turnTotal
        ? {
            run_id: practiceUsage?.run_id || reply.usage.run_id,
            total: {
              calls: (practiceUsage?.total?.calls || 0) + (turnTotal.calls || 0),
              prompt_tokens: (practiceUsage?.total?.prompt_tokens || 0) + (turnTotal.prompt_tokens || 0),
              output_tokens: (practiceUsage?.total?.output_tokens || 0) + (turnTotal.output_tokens || 0),
              thinking_tokens: (practiceUsage?.total?.thinking_tokens || 0) + (turnTotal.thinking_tokens || 0),
              total_tokens: (practiceUsage?.total?.total_tokens || 0) + (turnTotal.total_tokens || 0),
            },
            by_turn: [...(practiceUsage?.by_turn || []), ...(reply.usage?.by_turn || [])],
            by_speaker: practiceUsage?.by_speaker || reply.usage?.by_speaker || {},
            by_model: practiceUsage?.by_model || reply.usage?.by_model || {},
          }
        : practiceUsage;
      if (mergedUsage) setPracticeUsage(mergedUsage);

      const updated = [...withHuman, aiTurn];

      const practiceProfiles = {
        buyerProfile:
          aiRole === "buyer"
            ? { name: aiAgent.name, personality: aiPersonality, target: Number(aiGoal), max: Number(aiLimit) }
            : { name: "You (Buyer)", personality: "Human", target: Number(humanTarget) || null, max: Number(humanLimit) || null },
        sellerProfile:
          aiRole === "seller"
            ? { name: aiAgent.name, personality: aiPersonality, min: Number(aiLimit), asking: Number(aiGoal) }
            : { name: "You (Seller)", personality: "Human", min: Number(humanLimit) || null, asking: Number(humanTarget) || null },
      };

      const savePracticeOutcome = ({ outcome, finalOfferValue, turnsList, deadlockFound = false, deadlockFixed = false }) => {
        const analytics = computeSatisfactionScores({
          outcome,
          finalOffer: finalOfferValue,
          rounds: round,
          maxRounds: Number(maxRounds),
          ...practiceProfiles,
          conversation: turnsList,
          deadlockDetected: deadlockFound,
          deadlockResolved: deadlockFixed,
        });
        saveLatestResult({
          scenario,
          outcome,
          score: analytics.overallScore,
          rounds: round,
          maxRounds: Number(maxRounds),
          mode: "human",
          completedAt: new Date().toISOString(),
          finalOffer: finalOfferValue,
          ...practiceProfiles,
          conversation: turnsList,
          deadlockDetected: deadlockFound,
          deadlockResolved: deadlockFixed,
          usage: mergedUsage || undefined,
          demo: false,
        });
      };

      if (reply.status === "AGREEMENT_REACHED" || action === "ACCEPT") {
        const agreedVal = reply.final_offer ?? aiOffer ?? currentOffer;
        const finalHistory = [
          ...updated,
          {
            round,
            speaker: "Pactora System",
            type: "system",
            isHuman: false,
            text: `Agreement confirmed at ${formatMoney(agreedVal)}.`,
            offer: Number(agreedVal),
            action: "ACCEPT",
            reasoning: "Practice session completed with agreement.",
          },
        ];
        setHistory(finalHistory);
        setOffer(Number(agreedVal));
        setStatus("Agreement reached");
        savePracticeOutcome({
          outcome: "Agreement reached",
          finalOfferValue: Number(agreedVal),
          turnsList: finalHistory,
          deadlockFound: Boolean(deadlockInfo?.detected || appliedResolutionBanner),
          deadlockFixed: Boolean(deadlockInfo?.detected || appliedResolutionBanner),
        });
      } else if (reply.status === "REJECTED" || action === "REJECT") {
        const finalHistory = [
          ...updated,
          {
            round,
            speaker: "Pactora System",
            type: "system",
            isHuman: false,
            text: "The AI opponent rejected the offer and ended the session.",
            action: "REJECT",
            reasoning: "Offer fell outside acceptable bounds.",
          },
        ];
        setHistory(finalHistory);
        setStatus("Negotiation failed");
        savePracticeOutcome({
          outcome: "Negotiation failed",
          finalOfferValue: null,
          turnsList: finalHistory,
          deadlockFound: Boolean(deadlockInfo?.detected),
          deadlockFixed: false,
        });
      } else if (round >= maxRounds) {
        const finalHistory = [
          ...updated,
          {
            round,
            speaker: "Pactora System",
            type: "system",
            isHuman: false,
            text: "Maximum rounds reached without an agreement.",
            action: "CLOSED",
            reasoning: "Round limit reached.",
          },
        ];
        setHistory(finalHistory);
        setStatus("Max rounds reached");
        const probeReport = await runDeadlockProbe(updated);
        savePracticeOutcome({
          outcome: "Max rounds reached",
          finalOfferValue: aiOffer ?? currentOffer,
          turnsList: finalHistory,
          deadlockFound: Boolean(probeReport?.detected || deadlockInfo?.detected),
          deadlockFixed: false,
        });
      } else {
        setHistory(updated);
        setRound((r) => Math.min(maxRounds, r + 1));
        await runDeadlockProbe(updated);
      }
    } catch (err) {
      setHistory(history);
      setError(formatBackendError(err));
    } finally {
      setRunning(false);
    }
  };

  const acceptAiOffer = () => {
    if (!inProgress || running || lastAiOffer == null) return;
    const agreedVal = Number(lastAiOffer);
    const complete = [
      ...history,
      {
        round,
        speaker: "Pactora System",
        type: "system",
        isHuman: false,
        text: `You accepted ${aiAgent.name}'s offer of ${formatMoney(agreedVal)}.`,
        offer: agreedVal,
        action: "ACCEPT",
        reasoning: "Deal closed by accepting the opponent's latest offer.",
      },
    ];
    setHistory(complete);
    setOffer(agreedVal);
    setStatus("Agreement reached");
    const buyerProfile =
      aiRole === "buyer"
        ? { name: aiAgent.name, personality: aiPersonality, target: Number(aiGoal), max: Number(aiLimit) }
        : { name: "You (Buyer)", personality: "Human", target: Number(humanTarget) || null, max: Number(humanLimit) || null };
    const sellerProfile =
      aiRole === "seller"
        ? { name: aiAgent.name, personality: aiPersonality, min: Number(aiLimit), asking: Number(aiGoal) }
        : { name: "You (Seller)", personality: "Human", min: Number(humanLimit) || null, asking: Number(humanTarget) || null };
    const analytics = computeSatisfactionScores({
      outcome: "Agreement reached",
      finalOffer: agreedVal,
      rounds: round,
      maxRounds: Number(maxRounds),
      buyerProfile,
      sellerProfile,
      conversation: complete,
      deadlockDetected: Boolean(deadlockInfo?.detected),
      deadlockResolved: Boolean(deadlockInfo?.detected),
    });
    saveLatestResult({
      scenario,
      outcome: "Agreement reached",
      score: analytics.overallScore,
      rounds: round,
      maxRounds: Number(maxRounds),
      mode: "human",
      completedAt: new Date().toISOString(),
      finalOffer: agreedVal,
      buyerProfile,
      sellerProfile,
      conversation: complete,
      deadlockDetected: Boolean(deadlockInfo?.detected),
      deadlockResolved: Boolean(deadlockInfo?.detected),
      usage: practiceUsage || undefined,
      demo: false,
    });
  };

  const nudgeOffer = (pctDelta) => {
    const base = Number(offer) || Number(lastAiOffer) || 60000;
    const next = Math.max(1, Math.round(base * (1 + pctDelta)));
    setOffer(next);
    setDetectedOffer(null);
  };

  const setMidpointOffer = () => {
    if (lastAiOffer != null && lastHumanOffer != null) {
      setOffer(Math.round((Number(lastAiOffer) + Number(lastHumanOffer)) / 2));
      setDetectedOffer(null);
    } else if (lastAiOffer != null) {
      setOffer(Number(lastAiOffer));
      setDetectedOffer(null);
    }
  };

  const openInDeadlockLab = () => {
    const buyerTargetVal = aiRole === "buyer" ? Number(aiGoal) : Number(humanTarget) || 45000;
    const buyerMaxVal = aiRole === "buyer" ? Number(aiLimit) : Number(humanLimit) || 85000;
    const sellerMinVal = aiRole === "seller" ? Number(aiLimit) : Number(humanLimit) || 50000;
    const sellerAskVal = aiRole === "seller" ? Number(aiGoal) : Number(humanTarget) || 90000;

    saveDeadlockDraft({
      sourceLabel: `Practice Mode · ${scenario}`,
      sourceType: "practice",
      returnTo: "/practice",
      turns: history
        .filter((t) => t.type !== "system")
        .map((t, i) => ({
          round: t.round ?? Math.floor(i / 2) + 1,
          speaker: t.type,
          offer: t.offer,
          action: t.action || "COUNTER",
          message: t.text,
        })),
      buyerTarget: buyerTargetVal,
      buyerMaxBudget: buyerMaxVal,
      sellerMinPrice: sellerMinVal,
      sellerAsking: sellerAskVal,
      buyerPersonality: aiRole === "buyer" ? aiPersonality.toLowerCase() : "balanced",
      sellerPersonality: aiRole === "seller" ? aiPersonality.toLowerCase() : "balanced",
    });
    navigate("/deadlock");
  };

  const applyChatDeadlockCompromise = async () => {
    const res = deadlockInfo?.resolution;
    if (!res?.resolvable) return;
    const suggestedHuman =
      humanRole === "buyer"
        ? (res.suggested_buyer_offer ?? res.compromise_offer)
        : (res.suggested_seller_offer ?? res.compromise_offer);
    const suggestedAi =
      humanRole === "buyer"
        ? (res.suggested_seller_offer ?? res.compromise_offer)
        : (res.suggested_buyer_offer ?? res.compromise_offer);

    const mediatorTurn = {
      round,
      speaker: "Pactora Mediator",
      type: "system",
      isHuman: false,
      offer: res.compromise_offer ?? suggestedHuman ?? suggestedAi ?? null,
      action: res.close_gap ? "ACCEPT" : "COUNTER",
      text:
        `Mediator compromise applied (${res.reason})` +
        (suggestedHuman != null ? ` Your offer was set to ${formatMoney(suggestedHuman)}.` : ""),
      reasoning: "Applied in-chat deadlock resolution without leaving Practice Mode.",
    };

    const updatedHistory = [...history, mediatorTurn];
    setHistory(updatedHistory);
    if (suggestedHuman != null) {
      setOffer(Number(suggestedHuman));
      setDetectedOffer(null);
    }
    setAppliedResolutionBanner(res.reason || "Compromise applied to chat.");
    await runDeadlockProbe(updatedHistory);
  };

  const suggestedFromDeadlock =
    humanRole === "buyer"
      ? deadlockInfo?.resolution?.suggested_buyer_offer ?? deadlockInfo?.resolution?.compromise_offer
      : deadlockInfo?.resolution?.suggested_seller_offer ?? deadlockInfo?.resolution?.compromise_offer;

  return (
    <div className="ws-page">
      <header className="ws-header">
        <div>
          <span className="ws-kicker">PRACTICE MODE · HUMAN VS AI</span>
          <h1 className="ws-title">Practice Mode</h1>
          <p className="ws-subtitle">
            {step === "setup"
              ? "Step 1: Choose your role and AI opponent, then start negotiating."
              : `Step 2: Practicing as ${humanRole.toUpperCase()} vs ${aiAgent.name}`}
          </p>
        </div>

        <div className="ws-stepper" aria-label="Practice steps">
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
            aria-current={step === "practice" ? "step" : undefined}
            onClick={() => setStep("practice")}
          >
            <span className="ws-step-num">2</span> Practice Room
          </button>
        </div>
      </header>

      {/* STEP 1: CLEAN CONFIGURATION */}
      {step === "setup" && (
        <form
          className="ws-card ws-stack ws-clean-setup"
          onSubmit={(e) => {
            e.preventDefault();
            beginPractice();
          }}
        >
          <div>
            <h2 style={{ margin: "0 0 10px", fontSize: 16 }}>1. Choose Your Side</h2>
            <div className="ws-role-cards">
              <button
                type="button"
                className="ws-role-card"
                aria-pressed={humanRole === "buyer"}
                onClick={() => chooseRole("buyer")}
              >
                <span className="ws-badge primary"><UserRound size={12} /> Buyer</span>
                <strong>Negotiate as Buyer</strong>
                <span>You try to get the lowest fair price from an AI Seller.</span>
              </button>

              <button
                type="button"
                className="ws-role-card"
                aria-pressed={humanRole === "seller"}
                onClick={() => chooseRole("seller")}
              >
                <span className="ws-badge success"><Bot size={12} /> Seller</span>
                <strong>Negotiate as Seller</strong>
                <span>You defend your asking price against an AI Buyer.</span>
              </button>
            </div>
          </div>

          <div className="ws-form-grid-3">
            <div className="ws-field">
              <label className="ws-label" htmlFor="pr-scenario">Scenario</label>
              <select
                id="pr-scenario"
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
              <label className="ws-label" htmlFor="pr-opponent">AI Opponent ({aiRole})</label>
              <select
                id="pr-opponent"
                className="ws-select"
                value={aiAgentId}
                onChange={(e) => handleSelectAiAgent(e.target.value)}
              >
                {savedAgents.map((a) => (
                  <option key={a.id} value={String(a.id)}>{a.name} · {a.personality}</option>
                ))}
              </select>
            </div>

            <div className="ws-field">
              <label className="ws-label" htmlFor="pr-rounds">Max rounds</label>
              <input
                id="pr-rounds"
                className="ws-input"
                type="number"
                min={1}
                max={15}
                value={maxRounds}
                onChange={(e) => setMaxRounds(Math.max(1, Math.min(15, Number(e.target.value) || 1)))}
              />
            </div>

            <div className="ws-field">
              <label className="ws-label" htmlFor="pr-personality">AI Style</label>
              <select
                id="pr-personality"
                className="ws-select"
                value={aiPersonality}
                onChange={(e) => setAiPersonality(e.target.value)}
              >
                {PERSONALITY_OPTIONS.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>

            <div className="ws-field">
              <label className="ws-label" htmlFor="pr-goal">
                {aiRole === "seller" ? "AI Opening Ask (₹)" : "AI Target (₹)"}
              </label>
              <input
                id="pr-goal"
                className="ws-input"
                type="number"
                min={1}
                value={aiGoal}
                onChange={(e) => setAiGoal(e.target.value)}
              />
            </div>

            <div className="ws-field">
              <label className="ws-label" htmlFor="pr-limit">
                {aiRole === "seller" ? "AI Hard Floor (₹)" : "AI Max Budget (₹)"}
              </label>
              <input
                id="pr-limit"
                className="ws-input"
                type="number"
                min={1}
                value={aiLimit}
                onChange={(e) => setAiLimit(e.target.value)}
              />
            </div>

            <div className="ws-field">
              <label className="ws-label" htmlFor="pr-h-target">
                {humanRole === "buyer" ? "Your Target Price (₹)" : "Your Asking Price (₹)"}
              </label>
              <input
                id="pr-h-target"
                className="ws-input"
                type="number"
                min={1}
                value={humanTarget}
                onChange={(e) => setHumanTarget(e.target.value)}
              />
            </div>

            <div className="ws-field">
              <label className="ws-label" htmlFor="pr-h-limit">
                {humanRole === "buyer" ? "Your Max Budget (₹)" : "Your Min Acceptable (₹)"}
              </label>
              <input
                id="pr-h-limit"
                className="ws-input"
                type="number"
                min={1}
                value={humanLimit}
                onChange={(e) => setHumanLimit(e.target.value)}
              />
            </div>

            <div className="ws-field">
              <label className="ws-label" htmlFor="pr-style">Communication Tone</label>
              <select
                id="pr-style"
                className="ws-select"
                value={aiStyle}
                onChange={(e) => setAiStyle(e.target.value)}
              >
                {COMMUNICATION_STYLES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="ws-form-grid">
            <div className="ws-field" style={{ justifyContent: "flex-end" }}>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer", minHeight: 42 }}>
                <input
                  type="checkbox"
                  checked={useFallback}
                  onChange={(e) => setUseFallback(e.target.checked)}
                />
                <span>Use offline rule-based practice bot (no Gemini quota needed)</span>
              </label>
            </div>
          </div>

          <div className="ws-composer-actions">
            <span className="ws-subtitle" style={{ fontSize: 12 }}>
              Any price you type in chat updates your offer automatically.
            </span>
            <button type="submit" className="ws-btn primary">
              <Play size={16} /> Start Practice
            </button>
          </div>
        </form>
      )}

      {/* STEP 2: LIVE PRACTICE ROOM */}
      {step === "practice" && (
        <div className="ws-stack">
          <div className="ws-card" style={{ padding: "12px 16px" }}>
            <div className="ws-composer-actions">
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <button type="button" className="ws-btn subtle" onClick={() => setStep("setup")}>
                  <ArrowLeft size={14} /> Change Setup
                </button>
                <span className="ws-badge primary">You: {humanRole.toUpperCase()}</span>
                <span className="ws-badge">Round {Math.min(round, maxRounds)} / {maxRounds}</span>
                <span className={`ws-badge ${status === "Agreement reached" ? "success" : inProgress ? "warn" : "danger"}`}>
                  {status}
                </span>
              </div>

              <button type="button" className="ws-btn subtle" onClick={beginPractice} disabled={running}>
                <RotateCcw size={14} /> Restart
              </button>
            </div>
          </div>

          <TugOfWarMeter
            buyerLabel={humanRole === "buyer" ? "You (Buyer)" : `Buyer · ${aiAgent.name}`}
            sellerLabel={humanRole === "seller" ? "You (Seller)" : `Seller · ${aiAgent.name}`}
            buyerOffer={humanRole === "buyer" ? (lastHumanOffer ?? offer) : lastAiOffer}
            sellerOffer={humanRole === "seller" ? (lastHumanOffer ?? offer) : lastAiOffer}
            agreedPrice={status === "Agreement reached" ? offer : null}
            deadlocked={Boolean(deadlockInfo?.detected) && inProgress}
          />

          {fallbackNote && (
            <div className="ws-banner info" role="status">
              <div className="ws-banner-body">
                <Sparkles size={16} />
                <span>{fallbackNote}</span>
              </div>
            </div>
          )}

          {appliedResolutionBanner && (
            <div className="ws-banner success" role="status">
              <div className="ws-banner-body">
                <CheckCircle2 size={16} />
                <span>Deadlock resolution active: {appliedResolutionBanner}</span>
              </div>
              <button
                type="button"
                className="ws-btn subtle"
                onClick={() => setAppliedResolutionBanner("")}
              >
                Dismiss
              </button>
            </div>
          )}

          {deadlockInfo?.detected && inProgress && (
            <div className="ws-banner warn" role="status">
              <div className="ws-banner-body">
                <AlertTriangle size={17} />
                <div>
                  <strong>Deadlock Warning ({deadlockInfo.kind})</strong> — {deadlockInfo.reason}
                </div>
              </div>
              <div className="ws-head-actions">
                {deadlockInfo?.resolution?.resolvable && (
                  <button
                    type="button"
                    className="ws-btn success"
                    onClick={applyChatDeadlockCompromise}
                  >
                    Apply Compromise
                  </button>
                )}
                {suggestedFromDeadlock != null && (
                  <button
                    type="button"
                    className="ws-btn subtle"
                    onClick={() => {
                      setOffer(Number(suggestedFromDeadlock));
                      setDetectedOffer(null);
                    }}
                  >
                    Use {formatMoney(suggestedFromDeadlock)}
                  </button>
                )}
                <button type="button" className="ws-btn subtle" onClick={openInDeadlockLab}>
                  Deadlock Lab
                </button>
              </div>
            </div>
          )}

          <div className="ws-main-sidebar">
            <section className="ws-card">
              <div className="ws-transcript" aria-live="polite">
                {history.map((turn, idx) => (
                  <article className={`ws-turn ${turn.type}`} key={`${idx}-${turn.speaker}`}>
                    <div className="ws-turn-avatar">
                      {turn.type === "system" ? (
                        <Sparkles size={15} />
                      ) : turn.isHuman ? (
                        <UserRound size={16} />
                      ) : (
                        <Bot size={16} />
                      )}
                    </div>

                    <div className="ws-turn-bubble">
                      <div className="ws-turn-meta">
                        <span className="ws-turn-speaker">{turn.speaker}</span>
                        {turn.round && <span className="ws-turn-round">Round {turn.round}</span>}
                        {turn.action && (
                          <span className={`ws-badge ${turn.action === "ACCEPT" ? "success" : turn.action === "REJECT" ? "danger" : "warn"}`}>
                            {turn.action}
                          </span>
                        )}
                      </div>

                      <p className="ws-turn-text">{turn.text}</p>

                      {turn.offer != null && (
                        <div className="ws-turn-chips">
                          <span className="ws-offer-chip">
                            <Wallet size={12} /> {formatMoney(turn.offer)}
                          </span>
                        </div>
                      )}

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
                            {expanded[idx] ? "Hide tip" : "View reasoning"}
                          </button>
                          {expanded[idx] && <p>{turn.reasoning}</p>}
                        </div>
                      )}
                    </div>
                  </article>
                ))}

                {running && (
                  <div className="ws-empty-state" style={{ padding: "18px 0" }}>
                    <Sparkles size={18} />
                    <span>{aiAgent.name} is replying…</span>
                  </div>
                )}
              </div>

              {error && (
                <div className="ws-banner error" role="alert" style={{ marginTop: 12 }}>
                  <div className="ws-banner-body">
                    <AlertTriangle size={16} />
                    <span>{error}</span>
                  </div>
                </div>
              )}

              {inProgress ? (
                <form className="ws-composer" onSubmit={sendTurn}>
                  <div className="ws-composer-top">
                    <div className="ws-field">
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                        <label className="ws-label" htmlFor="pr-offer-box">Current Offer (₹)</label>
                      </div>
                      <input
                        id="pr-offer-box"
                        className="ws-input"
                        type="number"
                        min={1}
                        value={offer}
                        onChange={(e) => {
                          setOffer(e.target.value);
                          setDetectedOffer(null);
                        }}
                        disabled={running}
                        required
                      />
                    </div>

                    <div className="ws-field">
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <span className="ws-label">Quick adjust</span>
                        {detectedOffer != null && (
                          <span className="ws-detected-pill">
                            Auto-updated from chat: {formatMoney(detectedOffer)}
                          </span>
                        )}
                      </div>
                      <div className="ws-quick-offers">
                        <button type="button" className="ws-chip-btn" onClick={() => nudgeOffer(-0.05)} disabled={running}>
                          -5%
                        </button>
                        <button type="button" className="ws-chip-btn" onClick={() => nudgeOffer(0.05)} disabled={running}>
                          +5%
                        </button>
                        {lastAiOffer != null && (
                          <>
                            <button type="button" className="ws-chip-btn" onClick={setMidpointOffer} disabled={running}>
                              Meet Halfway
                            </button>
                            <button
                              type="button"
                              className="ws-chip-btn"
                              onClick={() => {
                                setOffer(Number(lastAiOffer));
                                setDetectedOffer(null);
                              }}
                              disabled={running}
                            >
                              Match {formatMoney(lastAiOffer)}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="ws-field">
                    <label className="ws-label" htmlFor="pr-chat-box">
                      Chat message (typing a number like &ldquo;58000&rdquo; or &ldquo;60k&rdquo; updates Current Offer automatically)
                    </label>
                    <textarea
                      id="pr-chat-box"
                      className="ws-textarea"
                      value={message}
                      onChange={(e) => handleChatChange(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          sendTurn();
                        }
                      }}
                      placeholder={`e.g. I can offer 58000 with faster payment terms`}
                      disabled={running}
                    />
                  </div>

                  <div className="ws-composer-actions">
                    <div>
                      {lastAiOffer != null && (
                        <button
                          type="button"
                          className="ws-btn success"
                          onClick={acceptAiOffer}
                          disabled={running}
                        >
                          <Handshake size={15} /> Accept {formatMoney(lastAiOffer)}
                        </button>
                      )}
                    </div>

                    <button type="submit" className="ws-btn primary" disabled={running}>
                      <Send size={15} /> Send {formatMoney(offer)}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="ws-banner success" style={{ marginTop: 14 }}>
                  <div className="ws-banner-body">
                    <Trophy size={17} />
                    <span>Session finished ({status}).</span>
                  </div>
                  <div className="ws-head-actions">
                    <button type="button" className="ws-btn subtle" onClick={beginPractice}>
                      Practice Again
                    </button>
                    <button type="button" className="ws-btn success" onClick={() => navigate("/results")}>
                      View Report
                    </button>
                  </div>
                </div>
              )}
            </section>

            <aside className="ws-stack">
              <section className="ws-card">
                <div className="ws-card-head">
                  <div>
                    <h3>Live Offers</h3>
                    <p>Current price comparison</p>
                  </div>
                </div>
                <div className="ws-form-grid">
                  <div className="ws-kpi" style={{ padding: 12 }}>
                    <div className="ws-kpi-label">Your Offer</div>
                    <div className="ws-kpi-value" style={{ fontSize: 18 }}>{formatMoney(offer)}</div>
                  </div>
                  <div className="ws-kpi" style={{ padding: 12 }}>
                    <div className="ws-kpi-label">{aiAgent.name}</div>
                    <div className="ws-kpi-value" style={{ fontSize: 18 }}>
                      {lastAiOffer != null ? formatMoney(lastAiOffer) : "Waiting"}
                    </div>
                  </div>
                </div>
              </section>

              <OfferConvergenceChart
                data={chartData}
                title="Offer Progress"
                subtitle="Round-by-round movement"
                deadlockRound={deadlockInfo?.detected ? deadlockInfo.round_number : null}
              />

              <section className="ws-card">
                <div className="ws-card-head">
                  <div>
                    <h3>Deadlock Check</h3>
                    <p>Automatic stall monitor</p>
                  </div>
                  {deadlockInfo?.detected ? (
                    <AlertTriangle size={17} color="#ff9ba9" />
                  ) : (
                    <CheckCircle2 size={17} color="#6eddbb" />
                  )}
                </div>
                <p className="ws-subtitle" style={{ fontSize: 13, marginBottom: 10 }}>
                  {deadlockInfo?.detected
                    ? `${deadlockInfo.kind}: ${deadlockInfo.reason}`
                    : "No stall detected. Keep narrowing the gap."}
                </p>
                <button type="button" className="ws-btn subtle" onClick={openInDeadlockLab}>
                  <ShieldAlert size={14} /> Open Deadlock Lab
                </button>
              </section>
            </aside>
          </div>
        </div>
      )}
    </div>
  );
}
