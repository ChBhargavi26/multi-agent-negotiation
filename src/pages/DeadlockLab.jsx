import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Zap,
} from "lucide-react";
import { checkDeadlock } from "../api";
import OfferConvergenceChart from "../components/OfferConvergenceChart";
import TugOfWarMeter from "../components/TugOfWarMeter";
import ZopaBar from "../components/ZopaBar";
import {
  PERSONALITY_OPTIONS,
  applyDeadlockResolutionToStoredResult,
  buildRoundChartSeries,
  computeZopa,
  formatBackendError,
  formatMoney,
  loadDeadlockDraft,
  loadLatestResult,
  loadPracticeDraft,
  saveDeadlockDraft,
  savePracticeDraft,
} from "../utils/negotiationHelpers";
import "./Workspaces.css";

const PRESETS = [
  {
    id: "repeated_both",
    tag: "Repeated Offers",
    label: "Stubborn Standoff",
    description: "Both Buyer and Seller refuse to budge across consecutive rounds.",
    buyerTarget: 45000,
    buyerMaxBudget: 56000,
    sellerMinPrice: 50000,
    sellerAsking: 62000,
    buyerPersonality: "balanced",
    sellerPersonality: "collaborative",
    turns: [
      { round: 1, speaker: "buyer", offer: 45000, action: "COUNTER" },
      { round: 1, speaker: "seller", offer: 62000, action: "COUNTER" },
      { round: 2, speaker: "buyer", offer: 47000, action: "COUNTER" },
      { round: 2, speaker: "seller", offer: 59000, action: "COUNTER" },
      { round: 3, speaker: "buyer", offer: 47000, action: "COUNTER" },
      { round: 3, speaker: "seller", offer: 59000, action: "COUNTER" },
    ],
  },
  {
    id: "oscillation",
    tag: "Oscillation",
    label: "Ping-Pong Loop",
    description: "Offers bounce back and forth (₹42k → ₹46k → ₹42k) instead of converging.",
    buyerTarget: 42000,
    buyerMaxBudget: 55000,
    sellerMinPrice: 48000,
    sellerAsking: 58000,
    buyerPersonality: "balanced",
    sellerPersonality: "balanced",
    turns: [
      { round: 1, speaker: "buyer", offer: 42000, action: "COUNTER" },
      { round: 1, speaker: "seller", offer: 58000, action: "COUNTER" },
      { round: 2, speaker: "buyer", offer: 46000, action: "COUNTER" },
      { round: 2, speaker: "seller", offer: 54000, action: "COUNTER" },
      { round: 3, speaker: "buyer", offer: 42000, action: "COUNTER" },
      { round: 3, speaker: "seller", offer: 58000, action: "COUNTER" },
    ],
  },
  {
    id: "stagnation",
    tag: "Stagnation",
    label: "Tiny ₹50 Steps",
    description: "Both sides concede too slowly to close a ₹20,000 gap in time.",
    buyerTarget: 40000,
    buyerMaxBudget: 55000,
    sellerMinPrice: 48000,
    sellerAsking: 60000,
    buyerPersonality: "aggressive",
    sellerPersonality: "aggressive",
    turns: [
      { round: 1, speaker: "buyer", offer: 40000, action: "COUNTER" },
      { round: 1, speaker: "seller", offer: 60000, action: "COUNTER" },
      { round: 2, speaker: "buyer", offer: 40050, action: "COUNTER" },
      { round: 2, speaker: "seller", offer: 59950, action: "COUNTER" },
      { round: 3, speaker: "buyer", offer: 40100, action: "COUNTER" },
      { round: 3, speaker: "seller", offer: 59900, action: "COUNTER" },
    ],
  },
  {
    id: "unresolvable",
    tag: "No Overlap",
    label: "Impossible Budget",
    description: "Buyer max (₹44k) is lower than Seller minimum floor (₹52k).",
    buyerTarget: 38000,
    buyerMaxBudget: 44000,
    sellerMinPrice: 52000,
    sellerAsking: 60000,
    buyerPersonality: "aggressive",
    sellerPersonality: "aggressive",
    turns: [
      { round: 1, speaker: "buyer", offer: 40000, action: "COUNTER" },
      { round: 1, speaker: "seller", offer: 56000, action: "COUNTER" },
      { round: 2, speaker: "buyer", offer: 44000, action: "COUNTER" },
      { round: 2, speaker: "seller", offer: 52000, action: "COUNTER" },
      { round: 3, speaker: "buyer", offer: 44000, action: "COUNTER" },
      { round: 3, speaker: "seller", offer: 52000, action: "COUNTER" },
    ],
  },
  {
    id: "healthy",
    tag: "No Deadlock",
    label: "Healthy Deal",
    description: "Meaningful concessions each round smoothly close the gap.",
    buyerTarget: 42000,
    buyerMaxBudget: 56000,
    sellerMinPrice: 48000,
    sellerAsking: 60000,
    buyerPersonality: "collaborative",
    sellerPersonality: "collaborative",
    turns: [
      { round: 1, speaker: "buyer", offer: 42000, action: "COUNTER" },
      { round: 1, speaker: "seller", offer: 60000, action: "COUNTER" },
      { round: 2, speaker: "buyer", offer: 46500, action: "COUNTER" },
      { round: 2, speaker: "seller", offer: 55000, action: "COUNTER" },
      { round: 3, speaker: "buyer", offer: 50000, action: "COUNTER" },
      { round: 3, speaker: "seller", offer: 52000, action: "COUNTER" },
    ],
  },
];

function resolveInitialConfig() {
  const draft = loadDeadlockDraft();
  if (draft?.turns?.length) {
    return {
      activePresetId: "session",
      sourceLabel: draft.sourceLabel || "Imported Session",
      sourceType: draft.sourceType || null,
      sourceResultId: draft.sourceResultId || null,
      returnTo: draft.returnTo || null,
      buyerTarget: draft.buyerTarget ?? 45000,
      buyerMaxBudget: draft.buyerMaxBudget ?? 56000,
      sellerMinPrice: draft.sellerMinPrice ?? 50000,
      sellerAsking: draft.sellerAsking ?? 62000,
      buyerPersonality: draft.buyerPersonality || "balanced",
      sellerPersonality: draft.sellerPersonality || "balanced",
      turns: draft.turns,
    };
  }

  const latest = loadLatestResult();
  if (latest?.conversation?.length) {
    const turns = latest.conversation
      .filter((t) => t.type !== "system" && t.offer != null)
      .map((t, idx) => ({
        round: t.round ?? Math.floor(idx / 2) + 1,
        speaker: t.type === "seller" ? "seller" : "buyer",
        offer: Number(t.offer),
        action: t.action || "COUNTER",
      }));
    if (turns.length >= 2) {
      return {
        activePresetId: "session",
        sourceLabel: `Latest Run · ${latest.scenario || "Negotiation"}`,
        sourceType: "results",
        sourceResultId: latest.id || null,
        returnTo: "/results",
        buyerTarget: latest.buyerProfile?.target ?? 45000,
        buyerMaxBudget: latest.buyerProfile?.max ?? 65000,
        sellerMinPrice: latest.sellerProfile?.min ?? 50000,
        sellerAsking: latest.sellerProfile?.asking ?? 80000,
        buyerPersonality: (latest.buyerProfile?.personality || "balanced").toLowerCase(),
        sellerPersonality: (latest.sellerProfile?.personality || "balanced").toLowerCase(),
        turns,
      };
    }
  }

  const p = PRESETS[0];
  return {
    activePresetId: p.id,
    sourceLabel: p.label,
    sourceType: null,
    sourceResultId: null,
    returnTo: null,
    buyerTarget: p.buyerTarget,
    buyerMaxBudget: p.buyerMaxBudget,
    sellerMinPrice: p.sellerMinPrice,
    sellerAsking: p.sellerAsking,
    buyerPersonality: p.buyerPersonality,
    sellerPersonality: p.sellerPersonality,
    turns: p.turns,
  };
}

export default function DeadlockLab() {
  const navigate = useNavigate();
  const initial = useMemo(() => resolveInitialConfig(), []);

  const [activePreset, setActivePreset] = useState(initial.activePresetId);
  const [sourceLabel, setSourceLabel] = useState(initial.sourceLabel);
  const [sourceType, setSourceType] = useState(initial.sourceType);
  const [sourceResultId, setSourceResultId] = useState(initial.sourceResultId);
  const [returnTo, setReturnTo] = useState(initial.returnTo);
  const [buyerTarget, setBuyerTarget] = useState(initial.buyerTarget);
  const [buyerMaxBudget, setBuyerMaxBudget] = useState(initial.buyerMaxBudget);
  const [sellerMinPrice, setSellerMinPrice] = useState(initial.sellerMinPrice);
  const [sellerAsking, setSellerAsking] = useState(initial.sellerAsking);
  const [buyerPersonality, setBuyerPersonality] = useState(initial.buyerPersonality);
  const [sellerPersonality, setSellerPersonality] = useState(initial.sellerPersonality);
  const [turns, setTurns] = useState(initial.turns);
  const [showEditor, setShowEditor] = useState(false);

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [syncNotice, setSyncNotice] = useState("");

  const runAnalysis = useCallback(async (overrideTurns) => {
    const targetTurns = overrideTurns || turns;
    setLoading(true);
    setError("");
    try {
      const data = await checkDeadlock({
        history: targetTurns.map((t) => ({
          round: Number(t.round) || 1,
          speaker: t.speaker,
          offer: t.offer === "" || t.offer == null ? null : Number(t.offer),
          action: t.action || "COUNTER",
          message: t.message || "",
        })),
        buyer_target: buyerTarget ? Number(buyerTarget) : null,
        buyer_max_budget: buyerMaxBudget ? Number(buyerMaxBudget) : null,
        seller_min_price: sellerMinPrice ? Number(sellerMinPrice) : null,
        seller_asking: sellerAsking ? Number(sellerAsking) : null,
        buyer_personality: String(buyerPersonality || "balanced").toLowerCase(),
        seller_personality: String(sellerPersonality || "balanced").toLowerCase(),
      });
      setReport(data);
      return data;
    } catch (err) {
      setError(formatBackendError(err));
      return null;
    } finally {
      setLoading(false);
    }
  }, [turns, buyerTarget, buyerMaxBudget, sellerMinPrice, sellerAsking, buyerPersonality, sellerPersonality]);

  useEffect(() => {
    runAnalysis();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectPreset = (preset) => {
    setActivePreset(preset.id);
    setSourceLabel(preset.label);
    setSourceType(null);
    setSourceResultId(null);
    setReturnTo(null);
    setSyncNotice("");
    setBuyerTarget(preset.buyerTarget);
    setBuyerMaxBudget(preset.buyerMaxBudget);
    setSellerMinPrice(preset.sellerMinPrice);
    setSellerAsking(preset.sellerAsking);
    setBuyerPersonality(preset.buyerPersonality);
    setSellerPersonality(preset.sellerPersonality);
    setTurns(preset.turns);
    checkDeadlock({
      history: preset.turns,
      buyer_target: preset.buyerTarget,
      buyer_max_budget: preset.buyerMaxBudget,
      seller_min_price: preset.sellerMinPrice,
      seller_asking: preset.sellerAsking,
      buyer_personality: preset.buyerPersonality,
      seller_personality: preset.sellerPersonality,
    })
      .then((res) => {
        setError("");
        setReport(res);
      })
      .catch((err) => setError(formatBackendError(err)));
  };

  const resetActivePreset = () => {
    const found = PRESETS.find((p) => p.id === activePreset) || PRESETS[0];
    selectPreset(found);
  };

  const syncResolutionBack = (nextTurns, res, nextReport) => {
    const updatedDraft = {
      sourceLabel,
      sourceType,
      sourceResultId,
      returnTo,
      buyerTarget: Number(buyerTarget),
      buyerMaxBudget: Number(buyerMaxBudget),
      sellerMinPrice: Number(sellerMinPrice),
      sellerAsking: Number(sellerAsking),
      buyerPersonality: String(buyerPersonality || "balanced").toLowerCase(),
      sellerPersonality: String(sellerPersonality || "balanced").toLowerCase(),
      turns: nextTurns,
      resolved: !nextReport?.detected,
    };
    saveDeadlockDraft(updatedDraft);

    if (sourceType === "practice") {
      const pDraft = loadPracticeDraft();
      if (pDraft) {
        const humanIsBuyer = pDraft.humanRole === "buyer";
        const suggestedForHuman = humanIsBuyer
          ? (res.suggested_buyer_offer ?? res.compromise_offer)
          : (res.suggested_seller_offer ?? res.compromise_offer);
        const suggestedForAi = humanIsBuyer
          ? (res.suggested_seller_offer ?? res.compromise_offer)
          : (res.suggested_buyer_offer ?? res.compromise_offer);

        const nextRoundNum = Math.max(
          Number(pDraft.round) || 1,
          ...nextTurns.map((t) => Number(t.round) || 1)
        );

        const mediatorNote = {
          round: nextRoundNum,
          speaker: "Pactora Mediator",
          type: "system",
          isHuman: false,
          offer: res.compromise_offer ?? suggestedForHuman ?? suggestedForAi ?? null,
          action: res.close_gap ? "ACCEPT" : "COUNTER",
          text:
            `Deadlock compromise applied (${res.reason})` +
            (suggestedForHuman != null ? ` Suggested offer for you: ${formatMoney(suggestedForHuman)}.` : ""),
          reasoning: "Synced back from Deadlock Lab Apply & Recheck.",
        };

        const aiUpdatedTurn =
          suggestedForAi != null
            ? {
                round: nextRoundNum,
                speaker: `${pDraft.humanRole === "buyer" ? "Seller" : "Buyer"} · Deadlock Bridge`,
                type: pDraft.humanRole === "buyer" ? "seller" : "buyer",
                isHuman: false,
                offer: Number(suggestedForAi),
                action: res.close_gap ? "ACCEPT" : "COUNTER",
                text: `Following deadlock mediation, my adjusted offer is ${formatMoney(suggestedForAi)}.`,
                reasoning: "Applied escalated deadlock concession from Deadlock Lab.",
              }
            : null;

        const nextHistory = [
          ...(Array.isArray(pDraft.history) ? pDraft.history : []),
          mediatorNote,
          ...(aiUpdatedTurn ? [aiUpdatedTurn] : []),
        ];

        savePracticeDraft({
          ...pDraft,
          step: "practice",
          offer: suggestedForHuman != null ? Number(suggestedForHuman) : pDraft.offer,
          round: Math.min(Number(pDraft.maxRounds) || 8, nextRoundNum),
          history: nextHistory,
          deadlockInfo: nextReport || { ...pDraft.deadlockInfo, detected: false },
          appliedResolution: res,
        });
        setSyncNotice("Compromise applied, re-checked, and synced back to Practice Mode.");
        return;
      }
    }

    if (sourceType === "results" || sourceResultId) {
      applyDeadlockResolutionToStoredResult({
        resultId: sourceResultId,
        turns: nextTurns,
        resolution: res,
        resolved: !nextReport?.detected || Boolean(res.close_gap),
      });
      setSyncNotice("Compromise applied, re-checked, and synced back to Outcome Report.");
      return;
    }

    setSyncNotice("Compromise applied and re-checked. Draft updated.");
  };

  const applySuggestedResolution = async () => {
    const res = report?.resolution;
    if (!res?.resolvable) return;
    const nextRound = Math.max(1, ...turns.map((t) => Number(t.round) || 1)) + 1;
    const appended = [];

    if (res.suggested_buyer_offer != null) {
      appended.push({
        round: nextRound,
        speaker: "buyer",
        offer: Number(res.suggested_buyer_offer),
        action: res.close_gap ? "ACCEPT" : "COUNTER",
      });
    }
    if (res.suggested_seller_offer != null) {
      appended.push({
        round: nextRound,
        speaker: "seller",
        offer: Number(res.suggested_seller_offer),
        action: res.close_gap ? "ACCEPT" : "COUNTER",
      });
    }
    if (appended.length === 0) return;
    const nextTurns = [...turns, ...appended];
    setTurns(nextTurns);
    const nextReport = await runAnalysis(nextTurns);
    syncResolutionBack(nextTurns, res, nextReport);
  };

  const addTurn = () => {
    const last = turns[turns.length - 1];
    const nextSpeaker = last?.speaker === "buyer" ? "seller" : "buyer";
    const nextRound =
      last?.speaker === "seller" ? (Number(last.round) || 1) + 1 : Number(last?.round) || 1;
    const defaultOffer =
      nextSpeaker === "buyer"
        ? (report?.last_buyer_offer ?? buyerTarget)
        : (report?.last_seller_offer ?? sellerAsking);

    setTurns((prev) => [
      ...prev,
      {
        round: nextRound,
        speaker: nextSpeaker,
        offer: Number(defaultOffer) || 50000,
        action: "COUNTER",
      },
    ]);
  };

  const updateTurn = (idx, field, val) => {
    setTurns((prev) => prev.map((item, i) => (i === idx ? { ...item, [field]: val } : item)));
  };

  const removeTurn = (idx) => {
    setTurns((prev) => prev.filter((_, i) => i !== idx));
  };

  const chartData = useMemo(
    () => buildRoundChartSeries(turns.map((t) => ({ ...t, type: t.speaker }))),
    [turns]
  );

  const zopa = useMemo(
    () =>
      computeZopa({
        buyerTarget,
        buyerMax: buyerMaxBudget,
        sellerMin: sellerMinPrice,
        sellerAsking,
      }),
    [buyerTarget, buyerMaxBudget, sellerMinPrice, sellerAsking]
  );

  return (
    <div className="ws-page">
      <header className="ws-header">
        <div>
          <span className="ws-kicker">DEADLOCK SIMULATOR</span>
          <h1 className="ws-title">Deadlock Detection &amp; Recovery</h1>
          <p className="ws-subtitle">
            Pick a negotiation standoff below to visualize why it stalled and test automated compromise resolution.
          </p>
        </div>

        <div className="ws-header-actions">
          {returnTo && (
            <button type="button" className="ws-btn subtle" onClick={() => navigate(returnTo)}>
              <ArrowLeft size={14} />{" "}
              {returnTo === "/practice"
                ? "Back to Practice"
                : returnTo === "/results"
                  ? "Back to Report"
                  : "Back to Simulation"}
            </button>
          )}
          <span className="ws-badge primary">{sourceLabel}</span>
          <button type="button" className="ws-btn subtle" onClick={resetActivePreset}>
            <RotateCcw size={14} /> Reset Story
          </button>
        </div>
      </header>

      {syncNotice && (
        <div className="ws-banner success" role="status">
          <div className="ws-banner-body">
            <CheckCircle2 size={16} />
            <span>{syncNotice}</span>
          </div>
          {returnTo && (
            <button type="button" className="ws-btn success" onClick={() => navigate(returnTo)}>
              <ArrowLeft size={14} /> Return Now
            </button>
          )}
        </div>
      )}

      {/* 1. Visual Story Cards */}
      <section className="ws-card" aria-label="Deadlock scenarios">
        <div className="ws-story-grid">
          {PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="ws-story-card"
              aria-pressed={activePreset === preset.id}
              onClick={() => selectPreset(preset)}
            >
              <span className={`ws-badge ${preset.id === "healthy" ? "success" : preset.id === "unresolvable" ? "danger" : "warn"}`}>
                {preset.tag}
              </span>
              <strong>{preset.label}</strong>
              <span>{preset.description}</span>
            </button>
          ))}
        </div>
      </section>

      {error && (
        <div className="ws-banner error" role="alert">
          <div className="ws-banner-body">
            <AlertTriangle size={16} />
            <span>{error}</span>
          </div>
        </div>
      )}

      {/* 2. Visual Tug-of-War & Diagnosis */}
      {report && (
        <TugOfWarMeter
          buyerLabel="Buyer Offer"
          sellerLabel="Seller Ask"
          buyerOffer={report.last_buyer_offer}
          sellerOffer={report.last_seller_offer}
          buyerFloor={buyerTarget}
          sellerCeiling={sellerAsking}
          deadlocked={report.detected}
        />
      )}

      {report && (
        <div className="ws-split-2">
          <section className="ws-card ws-stack">
            <div className="ws-card-head" style={{ marginBottom: 0 }}>
              <div>
                <h2>
                  {report.detected
                    ? `Stall Detected: ${report.kind}`
                    : "Healthy — No Deadlock"}
                </h2>
                <p>
                  {report.detected
                    ? report.reason
                    : `Offers are moving closer. Current spread gap: ${formatMoney(report.current_gap)}.`}
                </p>
              </div>
              {report.detected ? (
                <AlertTriangle size={22} color="#ff9ba9" />
              ) : (
                <CheckCircle2 size={22} color="#6eddbb" />
              )}
            </div>

            {report.resolution && (
              <div className={`ws-banner ${report.resolution.resolvable ? "warn" : "danger"}`}>
                <div className="ws-banner-body">
                  <div>
                    <strong>
                      {report.resolution.resolvable ? "Mediator Compromise Ready" : "No Overlap Possible"}
                    </strong>
                    <div>{report.resolution.reason}</div>
                    {report.resolution.resolvable && (
                      <div style={{ marginTop: 6, fontWeight: 700 }}>
                        {report.resolution.suggested_buyer_offer != null &&
                          `Buyer → ${formatMoney(report.resolution.suggested_buyer_offer)}   `}
                        {report.resolution.suggested_seller_offer != null &&
                          `Seller → ${formatMoney(report.resolution.suggested_seller_offer)}`}
                      </div>
                    )}
                  </div>
                </div>

                {report.resolution.resolvable && (
                  <button type="button" className="ws-btn success" onClick={applySuggestedResolution}>
                    <Zap size={15} /> Apply &amp; Recheck
                  </button>
                )}
              </div>
            )}

            <ZopaBar
              buyerTarget={buyerTarget}
              buyerMax={buyerMaxBudget}
              sellerMin={sellerMinPrice}
              sellerAsking={sellerAsking}
              latestBuyerOffer={report.last_buyer_offer}
              latestSellerOffer={report.last_seller_offer}
              compromiseOffer={report.resolution?.compromise_offer}
            />
          </section>

          <OfferConvergenceChart
            data={chartData}
            zopaLow={zopa.zopaLow}
            zopaHigh={zopa.zopaHigh}
            compromiseOffer={report.resolution?.compromise_offer ?? null}
            deadlockRound={report.detected ? report.round_number : null}
            title="Offer Trajectory"
            subtitle="See the stall point and compromise bridge"
          />
        </div>
      )}

      {/* 3. Optional Collapsible Turn & Bound Editor */}
      <section className="ws-card">
        <div className="ws-card-head" style={{ marginBottom: showEditor ? 14 : 0 }}>
          <div>
            <h3>Customize Turns &amp; Limits</h3>
            <p>Optional: edit individual round offers or price bounds manually</p>
          </div>
          <button
            type="button"
            className="ws-btn subtle"
            aria-expanded={showEditor}
            onClick={() => setShowEditor((v) => !v)}
          >
            <ChevronDown
              size={14}
              style={{ transform: showEditor ? "rotate(180deg)" : "none", transition: "transform 0.15s ease" }}
            />
            {showEditor ? "Hide Editor" : "Customize Turns"}
          </button>
        </div>

        {showEditor && (
          <div className="ws-split-2">
            <div className="ws-stack" style={{ gap: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong style={{ fontSize: 13 }}>Round Offers</strong>
                <button type="button" className="ws-btn subtle" onClick={addTurn}>
                  <Plus size={14} /> Add Turn
                </button>
              </div>
              <div className="ws-turn-editor-list">
                {turns.map((turn, idx) => (
                  <div className="ws-turn-editor-row" key={idx}>
                    <input
                      className="ws-input"
                      type="number"
                      min={1}
                      aria-label={`Turn ${idx + 1} round`}
                      value={turn.round}
                      onChange={(e) => updateTurn(idx, "round", Number(e.target.value) || 1)}
                    />
                    <select
                      className="ws-select"
                      aria-label={`Turn ${idx + 1} speaker`}
                      value={turn.speaker}
                      onChange={(e) => updateTurn(idx, "speaker", e.target.value)}
                    >
                      <option value="buyer">Buyer</option>
                      <option value="seller">Seller</option>
                    </select>
                    <input
                      className="ws-input"
                      type="number"
                      min={1}
                      aria-label={`Turn ${idx + 1} offer`}
                      value={turn.offer ?? ""}
                      onChange={(e) => updateTurn(idx, "offer", e.target.value)}
                    />
                    <select
                      className="ws-select ws-action-select"
                      aria-label={`Turn ${idx + 1} action`}
                      value={turn.action || "COUNTER"}
                      onChange={(e) => updateTurn(idx, "action", e.target.value)}
                    >
                      <option value="COUNTER">COUNTER</option>
                      <option value="ACCEPT">ACCEPT</option>
                      <option value="REJECT">REJECT</option>
                    </select>
                    <button
                      type="button"
                      className="ws-icon-btn"
                      aria-label={`Remove turn ${idx + 1}`}
                      onClick={() => removeTurn(idx)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="ws-stack" style={{ gap: 10 }}>
              <strong style={{ fontSize: 13 }}>Hard Limits &amp; Personalities</strong>
              <div className="ws-form-grid">
                <div className="ws-field">
                  <label className="ws-label" htmlFor="dl-bt">Buyer Target (₹)</label>
                  <input id="dl-bt" className="ws-input" type="number" value={buyerTarget} onChange={(e) => setBuyerTarget(e.target.value)} />
                </div>
                <div className="ws-field">
                  <label className="ws-label" htmlFor="dl-bm">Buyer Max (₹)</label>
                  <input id="dl-bm" className="ws-input" type="number" value={buyerMaxBudget} onChange={(e) => setBuyerMaxBudget(e.target.value)} />
                </div>
                <div className="ws-field">
                  <label className="ws-label" htmlFor="dl-sm">Seller Min (₹)</label>
                  <input id="dl-sm" className="ws-input" type="number" value={sellerMinPrice} onChange={(e) => setSellerMinPrice(e.target.value)} />
                </div>
                <div className="ws-field">
                  <label className="ws-label" htmlFor="dl-sa">Seller Ask (₹)</label>
                  <input id="dl-sa" className="ws-input" type="number" value={sellerAsking} onChange={(e) => setSellerAsking(e.target.value)} />
                </div>
                <div className="ws-field">
                  <label className="ws-label" htmlFor="dl-bp">Buyer Style</label>
                  <select id="dl-bp" className="ws-select" value={buyerPersonality} onChange={(e) => setBuyerPersonality(e.target.value)}>
                    {PERSONALITY_OPTIONS.map((p) => (
                      <option key={p} value={p.toLowerCase()}>{p}</option>
                    ))}
                  </select>
                </div>
                <div className="ws-field">
                  <label className="ws-label" htmlFor="dl-sp">Seller Style</label>
                  <select id="dl-sp" className="ws-select" value={sellerPersonality} onChange={(e) => setSellerPersonality(e.target.value)}>
                    {PERSONALITY_OPTIONS.map((p) => (
                      <option key={p} value={p.toLowerCase()}>{p}</option>
                    ))}
                  </select>
                </div>
              </div>
              <button
                type="button"
                className="ws-btn primary"
                onClick={() => runAnalysis()}
                disabled={loading || turns.length === 0}
              >
                <RefreshCw size={15} /> Re-check Deadlock
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
