import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  CheckCircle2,
  Cpu,
  Download,
  FileJson,
  FileText,
  Printer,
  RotateCcw,
  ShieldAlert,
  Target,
  Trophy,
  UserRound,
  Wallet,
} from "lucide-react";
import { fetchHistory } from "../api";
import OfferConvergenceChart from "../components/OfferConvergenceChart";
import ZopaBar from "../components/ZopaBar";
import TokenUsage from "../TokenUsage";
import {
  buildMarkdownReport,
  buildRoundChartSeries,
  buildTextTranscript,
  computeSatisfactionScores,
  computeZopa,
  formatMoney,
  loadActiveSimulation,
  loadLatestResult,
  loadNegotiationHistory,
  saveDeadlockDraft,
} from "../utils/negotiationHelpers";
import "./Workspaces.css";

const SAMPLE_RESULT = {
  id: "sample-demo",
  scenario: "Vendor Pricing Negotiation",
  outcome: "Agreement reached",
  rounds: 4,
  maxRounds: 6,
  mode: "ai",
  completedAt: "2026-12-22T12:00:00.000Z",
  finalOffer: 54000,
  buyerProfile: { name: "Sarah Chen", personality: "Balanced", target: 45000, max: 62000 },
  sellerProfile: { name: "Alex Morgan", personality: "Collaborative", min: 50000, asking: 72000 },
  deadlockDetected: false,
  deadlockResolved: false,
  terminationReason: "Buyer accepted Seller counteroffer within budget.",
  demo: true,
  conversation: [
    { round: 1, type: "buyer", speaker: "Buyer · Sarah Chen", action: "COUNTER", offer: 45000, text: "We can open at ₹45,000 for the annual license.", reasoning: "Opening near target price." },
    { round: 1, type: "seller", speaker: "Seller · Alex Morgan", action: "COUNTER", offer: 68000, text: "Our standard package starts at ₹68,000.", reasoning: "Initial asking anchor." },
    { round: 2, type: "buyer", speaker: "Buyer · Sarah Chen", action: "COUNTER", offer: 50000, text: "We can move up to ₹50,000 for a 12-month commitment.", reasoning: "Moderate concession toward midpoint." },
    { round: 2, type: "seller", speaker: "Seller · Alex Morgan", action: "COUNTER", offer: 60000, text: "With volume commitment we can reduce to ₹60,000.", reasoning: "Collaborative step down." },
    { round: 3, type: "buyer", speaker: "Buyer · Sarah Chen", action: "COUNTER", offer: 53000, text: "How about ₹53,000 with upfront payment?", reasoning: "Closing remaining gap." },
    { round: 3, type: "seller", speaker: "Seller · Alex Morgan", action: "COUNTER", offer: 55000, text: "₹55,000 is very close to our margin floor.", reasoning: "Near floor concession." },
    { round: 4, type: "buyer", speaker: "Buyer · Sarah Chen", action: "ACCEPT", offer: 54000, text: "Let's finalize at ₹54,000.", reasoning: "Well inside ₹62,000 max budget." },
  ],
};

function triggerDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function ResultsDashboard() {
  const navigate = useNavigate();

  const latestResult = useMemo(() => loadLatestResult(), []);
  const savedHistory = useMemo(() => loadNegotiationHistory(), []);
  const simulation = useMemo(() => loadActiveSimulation(), []);
  const [dbRuns, setDbRuns] = useState([]);

  useEffect(() => {
    fetchHistory(25)
      .then((res) => {
        if (Array.isArray(res?.items)) setDbRuns(res.items);
      })
      .catch(() => {
        // Non-fatal if offline
      });
  }, []);

  const allRuns = useMemo(() => {
    const list = [];
    if (latestResult) list.push(latestResult);
    [...dbRuns, ...savedHistory].forEach((item) => {
      if (item && !list.some((x) => x.id === item.id && x.completedAt === item.completedAt)) {
        list.push(item);
      }
    });
    return list;
  }, [latestResult, savedHistory, dbRuns]);

  const [selectedIndex, setSelectedIndex] = useState(0);
  const activeResult = allRuns[selectedIndex] || SAMPLE_RESULT;
  const isDemo = Boolean(activeResult.demo);

  const scenario = activeResult.scenario || simulation?.scenario || "Negotiation";
  const outcome = activeResult.outcome || "Completed";
  const rounds = activeResult.rounds ?? simulation?.rounds ?? 1;
  const maxRounds = activeResult.maxRounds ?? simulation?.rounds ?? rounds;
  const totalTokens = activeResult.usage?.total?.total_tokens;

  const analytics = useMemo(
    () =>
      computeSatisfactionScores({
        outcome,
        finalOffer: activeResult.finalOffer,
        rounds,
        maxRounds,
        buyerProfile: activeResult.buyerProfile,
        sellerProfile: activeResult.sellerProfile,
        conversation: activeResult.conversation || [],
        deadlockDetected: Boolean(activeResult.deadlockDetected),
        deadlockResolved: Boolean(activeResult.deadlockResolved),
      }),
    [activeResult, outcome, rounds, maxRounds]
  );

  const chartData = useMemo(
    () => buildRoundChartSeries(activeResult.conversation || []),
    [activeResult.conversation]
  );

  const zopa = useMemo(
    () =>
      computeZopa({
        buyerTarget: activeResult.buyerProfile?.target,
        buyerMax: activeResult.buyerProfile?.max,
        sellerMin: activeResult.sellerProfile?.min,
        sellerAsking: activeResult.sellerProfile?.asking,
      }),
    [activeResult.buyerProfile, activeResult.sellerProfile]
  );

  const slug = scenario.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "negotiation";

  const downloadMarkdown = () => {
    triggerDownload(
      `${slug}-summary-report.md`,
      buildMarkdownReport(activeResult, analytics),
      "text/markdown;charset=utf-8"
    );
  };

  const downloadTxt = () => {
    triggerDownload(
      `${slug}-transcript.txt`,
      buildTextTranscript(activeResult, analytics),
      "text/plain;charset=utf-8"
    );
  };

  const downloadJson = () => {
    triggerDownload(
      `${slug}-outcome.json`,
      JSON.stringify({ ...activeResult, analytics }, null, 2),
      "application/json;charset=utf-8"
    );
  };

  const openInDeadlockLab = () => {
    saveDeadlockDraft({
      sourceLabel: `Outcome · ${scenario}`,
      sourceType: "results",
      sourceResultId: activeResult.id || null,
      returnTo: "/results",
      turns: (activeResult.conversation || [])
        .filter((t) => t.type !== "system")
        .map((t, i) => ({
          round: t.round ?? Math.floor(i / 2) + 1,
          speaker: t.type === "seller" ? "seller" : "buyer",
          offer: t.offer,
          action: t.action || "COUNTER",
          message: t.text,
        })),
      buyerTarget: activeResult.buyerProfile?.target ?? 45000,
      buyerMaxBudget: activeResult.buyerProfile?.max ?? 65000,
      sellerMinPrice: activeResult.sellerProfile?.min ?? 50000,
      sellerAsking: activeResult.sellerProfile?.asking ?? 80000,
      buyerPersonality: (activeResult.buyerProfile?.personality || "balanced").toLowerCase(),
      sellerPersonality: (activeResult.sellerProfile?.personality || "balanced").toLowerCase(),
    });
    navigate("/deadlock");
  };

  return (
    <div className="ws-page">
      <header className="ws-header">
        <div>
          <span className="ws-kicker">MILESTONE 4 · OUTCOME & REPORT</span>
          <h1 className="ws-title">Outcome & Summary Report</h1>
          <p className="ws-subtitle">
            Final agreement terms, per-agent objective satisfaction, concession timeline, and exportable transcripts.
          </p>
        </div>

        <div className="ws-header-actions no-print">
          {allRuns.length > 1 && (
            <select
              aria-label="Select completed negotiation run"
              className="ws-select"
              style={{ width: "auto", minWidth: 210 }}
              value={selectedIndex}
              onChange={(e) => setSelectedIndex(Number(e.target.value))}
            >
              {allRuns.map((run, idx) => (
                <option key={run.id || idx} value={idx}>
                  {idx === 0 ? "Latest: " : `#${idx + 1}: `}
                  {run.scenario} ({run.outcome})
                </option>
              ))}
            </select>
          )}

          <span className={`ws-badge ${isDemo ? "warn" : "success"}`}>
            {isDemo ? "SAMPLE REPORT (RUN A SESSION FOR LIVE DATA)" : `${activeResult.mode === "ai" ? "AI VS AI" : "PRACTICE MODE"} · LIVE`}
          </span>
        </div>
      </header>

      {/* Download & Export Action Bar */}
      <section className="ws-card no-print" style={{ padding: "13px 18px" }} aria-label="Export and download report">
        <div className="ws-composer-actions">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Download size={16} color="#a99eff" />
            <strong style={{ fontSize: 13 }}>Export Transcript & Report</strong>
          </div>

          <div className="ws-head-actions">
            <button type="button" className="ws-btn primary" onClick={downloadMarkdown}>
              <FileText size={15} /> Summary Report (.md)
            </button>
            <button type="button" className="ws-btn" onClick={downloadTxt}>
              <FileText size={15} /> Transcript (.txt)
            </button>
            <button type="button" className="ws-btn" onClick={downloadJson}>
              <FileJson size={15} /> Data (.json)
            </button>
            <button type="button" className="ws-btn subtle" onClick={() => window.print()}>
              <Printer size={15} /> Print / PDF
            </button>
          </div>
        </div>
      </section>

      {/* Top KPI Summary */}
      <section className="ws-kpi-strip" aria-label="Final agreement terms">
        <div className="ws-kpi">
          <div className="ws-kpi-label"><Trophy size={14} /> Final Outcome</div>
          <div className="ws-kpi-value">{outcome}</div>
          <div className="ws-kpi-sub">{scenario} · {activeResult.mode === "ai" ? "AI vs AI" : "Human vs AI"}</div>
        </div>

        <div className="ws-kpi">
          <div className="ws-kpi-label"><Wallet size={14} /> Final Agreement Terms</div>
          <div className="ws-kpi-value">
            {analytics.agreed && activeResult.finalOffer != null
              ? formatMoney(activeResult.finalOffer)
              : "No Agreement"}
          </div>
          <div className="ws-kpi-sub">
            {activeResult.terminationReason || (analytics.agreed ? "Deal closed within bounds" : "Session ended without deal")}
          </div>
        </div>

        <div className="ws-kpi">
          <div className="ws-kpi-label"><RotateCcw size={14} /> Rounds Elapsed</div>
          <div className="ws-kpi-value">{rounds} / {maxRounds}</div>
          <div className="ws-kpi-sub">{analytics.timeline.length} offer turns recorded</div>
        </div>

        <div className="ws-kpi">
          <div className="ws-kpi-label"><Cpu size={14} /> Deadlock & Tokens</div>
          <div className="ws-kpi-value">
            {activeResult.deadlockDetected
              ? activeResult.deadlockResolved ? "Resolved" : "Deadlocked"
              : "No Deadlock"}
          </div>
          <div className="ws-kpi-sub">
            {totalTokens != null
              ? `${Number(totalTokens).toLocaleString("en-IN")} Gemini tokens`
              : "No token usage recorded"}
          </div>
        </div>
      </section>

      {/* Per-Agent Objective Satisfaction Scores */}
      <section className="ws-card ws-stack" aria-label="Per-agent objective satisfaction">
        <div className="ws-card-head" style={{ marginBottom: 4 }}>
          <div>
            <h2>Per-Agent Objective Satisfaction</h2>
            <p>Computed from each party&apos;s target/limit bounds, final price, concessions, and deadlock recovery</p>
          </div>

          <div className="ws-score-badge">
            <Target size={16} color="#a99eff" />
            <strong>{analytics.overallScore}</strong>
            <span>/ 100 overall</span>
          </div>
        </div>

        <div className="ws-split-2">
          <div className="ws-sat-card">
            <div className="ws-sat-top">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 7, fontWeight: 700, fontSize: 14 }}>
                <UserRound size={16} color="#a99eff" />
                {activeResult.buyerProfile?.name || "Buyer"}
                {activeResult.buyerProfile?.personality ? (
                  <span className="ws-badge primary">{activeResult.buyerProfile.personality}</span>
                ) : null}
              </span>
              <strong style={{ fontSize: 18 }}>{analytics.buyerScore}%</strong>
            </div>

            <div className="ws-sat-track" role="progressbar" aria-valuenow={analytics.buyerScore} aria-valuemin={0} aria-valuemax={100} aria-label="Buyer objective satisfaction">
              <div className="ws-sat-fill" style={{ width: `${analytics.buyerScore}%` }} />
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--muted)", gap: 10, flexWrap: "wrap" }}>
              <span>{analytics.buyerSummary}</span>
              <span>Conceded: <strong>{formatMoney(analytics.buyerTotalConcession)}</strong></span>
            </div>
          </div>

          <div className="ws-sat-card">
            <div className="ws-sat-top">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 7, fontWeight: 700, fontSize: 14 }}>
                <Bot size={16} color="#6ee7bf" />
                {activeResult.sellerProfile?.name || "Seller"}
                {activeResult.sellerProfile?.personality ? (
                  <span className="ws-badge success">{activeResult.sellerProfile.personality}</span>
                ) : null}
              </span>
              <strong style={{ fontSize: 18 }}>{analytics.sellerScore}%</strong>
            </div>

            <div className="ws-sat-track" role="progressbar" aria-valuenow={analytics.sellerScore} aria-valuemin={0} aria-valuemax={100} aria-label="Seller objective satisfaction">
              <div className="ws-sat-fill seller" style={{ width: `${analytics.sellerScore}%` }} />
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--muted)", gap: 10, flexWrap: "wrap" }}>
              <span>{analytics.sellerSummary}</span>
              <span>Conceded: <strong>{formatMoney(analytics.sellerTotalConcession)}</strong></span>
            </div>
          </div>
        </div>

        {zopa.valid && (
          <ZopaBar
            buyerTarget={activeResult.buyerProfile.target}
            buyerMax={activeResult.buyerProfile.max}
            sellerMin={activeResult.sellerProfile.min}
            sellerAsking={activeResult.sellerProfile.asking}
            compromiseOffer={analytics.agreed ? activeResult.finalOffer : null}
          />
        )}
      </section>

      {/* Concession Timeline & Chart */}
      <div className="ws-main-sidebar">
        <div className="ws-stack">
          <OfferConvergenceChart
            data={chartData}
            zopaLow={zopa.zopaLow}
            zopaHigh={zopa.zopaHigh}
            compromiseOffer={analytics.agreed ? activeResult.finalOffer : null}
            deadlockRound={activeResult.deadlockDetected ? activeResult.deadlockRound : null}
            title="Concession Trajectory"
            subtitle="Round-by-round Buyer vs Seller convergence"
          />

          <section className="ws-card">
            <div className="ws-card-head">
              <div>
                <h2>Concession Timeline</h2>
                <p>Every offer move, concession step, and remaining spread gap</p>
              </div>
            </div>

            {analytics.timeline.length > 0 ? (
              <div className="ws-table-wrap">
                <table className="ws-table">
                  <caption>Turn-by-turn concession timeline</caption>
                  <thead>
                    <tr>
                      <th scope="col">Round</th>
                      <th scope="col">Participant</th>
                      <th scope="col">Action</th>
                      <th scope="col">Offer</th>
                      <th scope="col">Step Δ</th>
                      <th scope="col">Spread Gap</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analytics.timeline.map((ev, idx) => (
                      <tr key={`${ev.index}-${idx}`}>
                        <th scope="row">R{ev.round}</th>
                        <td>{ev.speaker}</td>
                        <td>
                          <span className={`ws-badge ${ev.action === "ACCEPT" ? "success" : ev.action === "REJECT" ? "danger" : "warn"}`}>
                            {ev.action}
                          </span>
                        </td>
                        <td>{ev.offer != null ? formatMoney(ev.offer) : "—"}</td>
                        <td>
                          {ev.delta != null && ev.delta !== 0
                            ? `${ev.delta > 0 ? "+" : "-"}${formatMoney(Math.abs(ev.delta))}`
                            : "Opening"}
                        </td>
                        <td>{ev.spreadAfter != null ? formatMoney(ev.spreadAfter) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="ws-subtitle">No offer turns recorded for this session.</p>
            )}
          </section>
        </div>

        <aside className="ws-stack">
          <section className="ws-card">
            <div className="ws-card-head">
              <div>
                <h3>Deadlock & Recovery</h3>
                <p>Stall detection summary</p>
              </div>
              {activeResult.deadlockDetected ? (
                <AlertTriangle size={18} color="#ff9ba9" />
              ) : (
                <CheckCircle2 size={18} color="#6eddbb" />
              )}
            </div>

            {activeResult.deadlockDetected ? (
              <div className="ws-stack" style={{ gap: 10 }}>
                <div className={`ws-banner ${activeResult.deadlockResolved ? "success" : "warn"}`}>
                  <div className="ws-banner-body">
                    <span>
                      <strong>{activeResult.deadlockType || "detected"}</strong> (Round {activeResult.deadlockRound ?? "—"}) —{" "}
                      {activeResult.deadlockResolved ? "Resolved" : "Unresolved"} ({activeResult.resolutionAttempts ?? 0} attempt(s))
                    </span>
                  </div>
                </div>
                {activeResult.deadlockReason && (
                  <p className="ws-subtitle" style={{ fontSize: 13 }}>{activeResult.deadlockReason}</p>
                )}
              </div>
            ) : (
              <p className="ws-subtitle" style={{ fontSize: 13 }}>
                No deadlock occurred during this negotiation.
              </p>
            )}

            <button
              type="button"
              className="ws-btn subtle no-print"
              style={{ marginTop: 10 }}
              onClick={openInDeadlockLab}
            >
              <ShieldAlert size={14} /> Inspect in Deadlock Lab
            </button>
          </section>

          <section className="ws-card">
            <TokenUsage usage={activeResult.usage} />
          </section>

          <section className="ws-card no-print">
            <div className="ws-card-head">
              <div>
                <h3>Next Actions</h3>
                <p>Run another mode or scenario</p>
              </div>
            </div>

            <div className="ws-stack" style={{ gap: 9 }}>
              <button
                type="button"
                className="ws-btn primary"
                onClick={() => navigate(activeResult.mode === "ai" ? "/ai-simulation" : "/practice")}
              >
                <ArrowLeft size={15} /> Back to {activeResult.mode === "ai" ? "AI vs AI Studio" : "Practice Mode"}
              </button>
              <button
                type="button"
                className="ws-btn"
                onClick={() => navigate(activeResult.mode === "ai" ? "/practice" : "/ai-simulation")}
              >
                <RotateCcw size={15} /> Switch to {activeResult.mode === "ai" ? "Practice Mode" : "AI vs AI Studio"}
              </button>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
