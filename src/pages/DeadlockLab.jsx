import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Plus,
  RefreshCw,
  Trash2,
  Zap,
} from "lucide-react";
import { checkDeadlock } from "../api";
import OfferConvergenceChart from "../components/OfferConvergenceChart";
import ZopaBar from "../components/ZopaBar";
import {
  PERSONALITY_OPTIONS,
  buildRoundChartSeries,
  computeZopa,
  formatBackendError,
  formatMoney,
  loadDeadlockDraft,
  loadLatestResult,
} from "../utils/negotiationHelpers";
import "./Workspaces.css";

const PRESETS = [
  {
    id: "repeated_both",
    label: "Repeated Standoff",
    description: "Both sides repeat the same price.",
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
    label: "Price Oscillation",
    description: "Prices bounce back (A → B → A).",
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
    label: "Tiny Concessions",
    description: "Only ₹50 steps each round.",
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
    label: "No Overlap",
    description: "Buyer max < Seller min floor.",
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
    label: "Healthy Deal",
    description: "Steady progress toward agreement.",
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
        buyerTarget: 45000,
        buyerMaxBudget: 65000,
        sellerMinPrice: 50000,
        sellerAsking: 80000,
        buyerPersonality: "balanced",
        sellerPersonality: "balanced",
        turns,
      };
    }
  }

  const p = PRESETS[0];
  return {
    activePresetId: p.id,
    sourceLabel: p.label,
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
  const initial = useMemo(resolveInitialConfig, []);

  const [activePreset, setActivePreset] = useState(initial.activePresetId);
  const [sourceLabel, setSourceLabel] = useState(initial.sourceLabel);
  const [buyerTarget, setBuyerTarget] = useState(initial.buyerTarget);
  const [buyerMaxBudget, setBuyerMaxBudget] = useState(initial.buyerMaxBudget);
  const [sellerMinPrice, setSellerMinPrice] = useState(initial.sellerMinPrice);
  const [sellerAsking, setSellerAsking] = useState(initial.sellerAsking);
  const [buyerPersonality, setBuyerPersonality] = useState(initial.buyerPersonality);
  const [sellerPersonality, setSellerPersonality] = useState(initial.sellerPersonality);
  const [turns, setTurns] = useState(initial.turns);

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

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
    } catch (err) {
      setError(formatBackendError(err));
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
    setActivePreset("custom");
  };

  const updateTurn = (idx, field, val) => {
    setTurns((prev) => prev.map((item, i) => (i === idx ? { ...item, [field]: val } : item)));
    setActivePreset("custom");
  };

  const removeTurn = (idx) => {
    setTurns((prev) => prev.filter((_, i) => i !== idx));
    setActivePreset("custom");
  };

  const applySuggestedResolution = () => {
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
    setActivePreset("custom");
    runAnalysis(nextTurns);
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
          <span className="ws-kicker">DEADLOCK DETECTION</span>
          <h1 className="ws-title">Deadlock Detection Lab</h1>
          <p className="ws-subtitle">
            Pick an example or edit offers on the left to see why a negotiation stalled and how to fix it.
          </p>
        </div>

        <div className="ws-header-actions">
          <span className="ws-badge primary">{sourceLabel}</span>
          <button
            type="button"
            className="ws-btn primary"
            onClick={() => runAnalysis()}
            disabled={loading || turns.length === 0}
          >
            <RefreshCw size={15} />
            {loading ? "Checking…" : "Check Deadlock"}
          </button>
        </div>
      </header>

      {/* Simple Examples */}
      <section className="ws-card" aria-label="Example scenarios">
        <div className="ws-preset-grid">
          {PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="ws-preset-btn"
              aria-pressed={activePreset === preset.id}
              onClick={() => selectPreset(preset)}
            >
              <div>{preset.label}</div>
              <div style={{ fontSize: 11, fontWeight: 500, color: "var(--muted)", marginTop: 2 }}>
                {preset.description}
              </div>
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

      <div className="ws-sidebar-main">
        {/* Left: Simple Turn Editor */}
        <section className="ws-card ws-stack">
          <div className="ws-card-head">
            <div>
              <h2>1. Round Offers</h2>
              <p>Edit offers or add a new round</p>
            </div>
            <button type="button" className="ws-btn subtle" onClick={addTurn}>
              <Plus size={14} /> Add Turn
            </button>
          </div>

          <div className="ws-turn-editor-list" aria-label="Offer history">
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

          <div style={{ borderTop: "1px solid var(--border)", paddingTop: 12 }}>
            <h3 style={{ margin: "0 0 10px", fontSize: 13 }}>2. Buyer & Seller Price Limits</h3>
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
          </div>

          <button
            type="button"
            className="ws-btn primary"
            onClick={() => runAnalysis()}
            disabled={loading || turns.length === 0}
          >
            <RefreshCw size={15} /> Check Deadlock
          </button>
        </section>

        {/* Right: Clear Result & Suggested Fix */}
        <div className="ws-stack">
          {report && (
            <section className="ws-card ws-stack">
              <div className="ws-card-head" style={{ marginBottom: 0 }}>
                <div>
                  <h2>{report.detected ? `Deadlock Detected (${report.kind})` : "Healthy — No Deadlock"}</h2>
                  <p>
                    {report.detected
                      ? report.reason
                      : `Offers are moving smoothly. Current gap: ${formatMoney(report.current_gap)}.`}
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
                      <strong>{report.resolution.resolvable ? "Suggested Fix" : "Cannot Resolve"}</strong>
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
                      <Zap size={15} /> Apply Fix & Re-check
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
          )}

          <OfferConvergenceChart
            data={chartData}
            zopaLow={zopa.zopaLow}
            zopaHigh={zopa.zopaHigh}
            compromiseOffer={report?.resolution?.compromise_offer ?? null}
            deadlockRound={report?.detected ? report.round_number : null}
            title="Offer Trajectory"
            subtitle="Round-by-round Buyer vs Seller prices"
          />
        </div>
      </div>
    </div>
  );
}
