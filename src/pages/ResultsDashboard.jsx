
import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  Trophy,
  Target,
  Clock,
  RotateCcw,
  ArrowLeft,
  Cpu,
  AlertTriangle,
} from "lucide-react";
import TokenUsage from "../TokenUsage";

export default function ResultsDashboard() {
  const navigate = useNavigate();

  const result = useMemo(() => {
    try {
      return JSON.parse(sessionStorage.getItem("negotiation-result"));
    } catch {
      return null;
    }
  }, []);

  const simulation = useMemo(() => {
    try {
      return JSON.parse(
        sessionStorage.getItem("active-negotiation-simulation")
      );
    } catch {
      return null;
    }
  }, []);

  const scenario =
    result?.scenario ||
    simulation?.scenario ||
    "Salary Negotiation";

  const outcome = result?.outcome || "Demo report";
  const score = result?.score ?? 82;
  const rounds = result?.rounds ?? simulation?.rounds ?? 5;
  const totalTokens = result?.usage?.total?.total_tokens;

  const reasoningTurns = useMemo(
    () =>
      Array.isArray(result?.conversation)
        ? result.conversation.filter(
            (t) => t.type !== "system" && t.reasoning
          )
        : [],
    [result]
  );

  const shortOutcome = result
    ? outcome === "Agreement reached"
      ? "Agreement"
      : outcome === "Deadlock detected"
        ? "Deadlock"
        : outcome === "Max rounds reached"
          ? "Max rounds"
          : outcome
    : "Demo";

  const metrics = [
    {
      label: "Performance Score",
      value: `${score}/100`,
      icon: Target,
    },
    {
      label: "Rounds Used",
      value: rounds,
      icon: RotateCcw,
    },
    {
      label: "Outcome",
      value: shortOutcome,
      icon: Trophy,
    },
    {
      label: "Deadlock Status",
      value: result?.deadlockDetected
        ? result.deadlockResolved
          ? "Resolved"
          : "Detected"
        : "None",
      icon: result?.deadlockDetected
        ? AlertTriangle
        : Clock,
    },
    {
      label: "Total Tokens",
      value:
        totalTokens == null
          ? "—"
          : Number(totalTokens).toLocaleString("en-IN"),
      icon: Cpu,
    },
  ];

  return (
    <div className="results-page">
      <header className="results-heading">
        <div>
          <span className="eyebrow">
            PERFORMANCE ANALYTICS
          </span>

          <h1 className="page-title-with-emoji">
            <span
              className="page-title-emoji"
              aria-hidden="true"
            >
              🏆
            </span>
            Results Dashboard
          </h1>

          <p>
            Review your negotiation performance and learning progress.
          </p>
        </div>

        <span className="results-demo">
          {result && !result.demo
            ? result.mode === "ai"
              ? "AI RUN · LIVE RESULTS"
              : "HUMAN VS AI · LIVE"
            : "DEMO REPORT"}
        </span>
      </header>

      <section className="results-summary">
        <div>
          <span>Scenario</span>
          <h2>{scenario}</h2>
        </div>

        <div>
          <span>Negotiation Outcome</span>
          <h2>{outcome}</h2>
        </div>

        <div>
          <span>Session Type</span>
          <h2>
            {(result?.mode || simulation?.mode) === "ai"
              ? "AI vs AI"
              : "Human vs AI"}
          </h2>
        </div>
      </section>

      <section className="results-metrics">
        {metrics.map((metric) => {
          const Icon = metric.icon;

          return (
            <div
              className="result-metric"
              key={metric.label}
            >
              <Icon size={23} />
              <span>{metric.label}</span>
              <strong>{metric.value}</strong>
            </div>
          );
        })}
      </section>

      {result?.deadlockDetected && (
        <section className="results-card feedback-card">
          <h2>
            Deadlock Detection & Resolution Summary
          </h2>

          <ul>
            <li>
              <strong>Deadlock Type:</strong>{" "}
              {result.deadlockType || "detected"}
              {" "}(Round {result.deadlockRound ?? "—"})
            </li>

            <li>
              <strong>Resolution Status:</strong>{" "}
              {result.deadlockResolved
                ? "Recovered — progress resumed"
                : "Unresolved"}
              {" "}({result.resolutionAttempts ?? 0} attempt(s))
            </li>

            {result.deadlockReason && (
              <li>
                <strong>Reason:</strong>{" "}
                {result.deadlockReason}
              </li>
            )}

            {result.terminationReason && (
              <li>
                <strong>Termination:</strong>{" "}
                {result.terminationReason}
              </li>
            )}
          </ul>
        </section>
      )}

      <div className="results-grid">
        <section className="results-card">
          <h2>Performance Overview</h2>

          <div className="score-circle">
            <strong>{score}</strong>
            <span>out of 100</span>
          </div>

          <p className="results-note">
            {score >= 80
              ? "Good performance! You demonstrated promising negotiation skills."
              : "Keep practising to improve your negotiation approach."}
          </p>
        </section>

        <section className="results-card">
          <h2>Skill Evaluation</h2>

          {[
            ["Communication", 88],
            ["Strategic Thinking", 80],
            ["Flexibility", 75],
            ["Problem Solving", 85],
          ].map(([name, value]) => (
            <div className="skill-row" key={name}>
              <div>
                <span>{name}</span>
                <strong>{value}%</strong>
              </div>

              <div className="skill-track">
                <div style={{ width: `${value}%` }} />
              </div>
            </div>
          ))}
        </section>
      </div>

      {reasoningTurns.length > 0 && (
        <section className="results-card feedback-card">
          <h2>Agent Reasoning Highlights</h2>

          <ul>
            {reasoningTurns.map((turn, idx) => (
              <li key={`${turn.speaker}-${idx}`}>
                <strong>{turn.speaker}</strong>{" "}
                ({turn.action || "TURN"}
                {turn.offer != null
                  ? ` · ₹${Number(turn.offer).toLocaleString("en-IN")}`
                  : ""}
                ): {turn.reasoning}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="results-card feedback-card">
        <h2>Personalised Learning Feedback</h2>

        <ul>
          <li>Communicate your expectations clearly.</li>
          <li>
            Understand the other party's interests before responding.
          </li>
          <li>
            Explore multiple options instead of focusing on one offer.
          </li>
          <li>
            Use evidence and reasoning to support your proposals.
          </li>
        </ul>
      </section>

      {result && !result.demo && (
        <section className="results-card feedback-card">
          <TokenUsage usage={result.usage} />
        </section>
      )}

      <div className="results-actions">
        <button onClick={() => navigate(result?.mode === "ai" ? "/ai-simulation" : "/practice")}>
          <ArrowLeft size={17} />
          Back to {result?.mode === "ai" ? "AI vs AI Studio" : "Practice Mode"}
        </button>

        <button onClick={() => navigate("/deadlock")}>
          <AlertTriangle size={17} />
          Inspect in Deadlock Lab
        </button>

        <button onClick={() => navigate("/simulation")}>
          <RotateCcw size={17} />
          New Simulation
        </button>
      </div>

      <p className="results-disclaimer">
        Token counts are reported by Gemini for AI runs.
        Performance scores, skill ratings, and learning feedback
        are demonstration placeholders, not generated by an AI evaluator.
      </p>
    </div>
  );
}
