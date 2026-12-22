import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Handshake,
  Bot,
  ArrowUpRight,
  Plus,
  Play,
  ShieldAlert,
  Sparkles,
  Trophy,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { fetchHistory } from "../api";
import StatCard from "../components/StatCard";
import AgentCard from "../components/AgentCard";
import ScenarioCard from "../components/ScenarioCard";
import {
  loadNegotiationHistory,
  loadSavedAgents,
  loadScenarioOptions,
} from "../utils/negotiationHelpers";

const scenarios = [
  {
    title: "Vendor Pricing Negotiation",
    description: "Negotiate pricing, delivery schedules and contract terms.",
    category: "BUSINESS",
    icon: "🤝",
    difficulty: "Intermediate",
  },
  {
    title: "Job Offer Negotiation",
    description: "Practise negotiating compensation, benefits and joining terms.",
    category: "CAREER",
    icon: "💼",
    difficulty: "Intermediate",
  },
  {
    title: "Project Budget Allocation",
    description: "Balance scope, resources and budget constraints collaboratively.",
    category: "WORKPLACE",
    icon: "📊",
    difficulty: "Beginner",
  },
];

const AGENT_COLORS = ["blue", "green", "purple"];

export default function Dashboard() {
  const navigate = useNavigate();
  const localHistory = useMemo(() => loadNegotiationHistory(), []);
  const [dbHistory, setDbHistory] = useState([]);
  const savedAgents = useMemo(() => loadSavedAgents(), []);
  const { options: scenarioOptions } = useMemo(() => loadScenarioOptions(), []);

  useEffect(() => {
    fetchHistory(25)
      .then((res) => {
        if (Array.isArray(res?.items)) setDbHistory(res.items);
      })
      .catch(() => {
        // Non-fatal
      });
  }, []);

  const history = useMemo(() => {
    const merged = [...dbHistory];
    localHistory.forEach((item) => {
      if (item && !merged.some((x) => x.id === item.id)) merged.push(item);
    });
    return merged;
  }, [dbHistory, localHistory]);

  const agreementsCount = history.filter((r) => r.outcome === "Agreement reached").length;
  const agreementRate = history.length
    ? `${Math.round((agreementsCount / history.length) * 100)}% rate`
    : "No runs yet";

  const stats = [
    {
      title: "Completed Runs",
      value: String(history.length).padStart(2, "0"),
      change: history.length ? "Saved in workspace" : "Start a session",
      icon: Activity,
      color: "blue",
    },
    {
      title: "Agreements Reached",
      value: String(agreementsCount).padStart(2, "0"),
      change: agreementRate,
      icon: Handshake,
      color: "green",
    },
    {
      title: "Configured Agents",
      value: String(savedAgents.length).padStart(2, "0"),
      change: "Ready for simulation",
      icon: Bot,
      color: "purple",
    },
    {
      title: "Scenarios Available",
      value: String(scenarioOptions.length).padStart(2, "0"),
      change: "Templates + custom",
      icon: Trophy,
      color: "orange",
    },
  ];

  const agentCards = savedAgents.slice(0, 3).map((agent, idx) => ({
    name: agent.name,
    role: agent.role || "Negotiator",
    personality: agent.personality || "Balanced",
    initials: (agent.name || "AG")
      .split(/\s+/)
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase(),
    color: AGENT_COLORS[idx % AGENT_COLORS.length],
  }));

  return (
    <div className="dashboard">
      <section className="welcome-row">
        <div>
          <div className="eyebrow">
            <Sparkles size={14} /> AI-POWERED TRAINING
          </div>

          <h1 className="page-title-with-emoji">
            <span className="page-title-emoji" aria-hidden="true">📊</span>
            Pactora Workspace
          </h1>

          <p>
            Run AI vs AI negotiations, practise in Human vs AI mode, inspect deadlocks, and export outcome reports.
          </p>
        </div>

        <button
          className="primary-button"
          onClick={() => navigate("/ai-simulation")}
        >
          <Plus size={18} /> New AI Simulation
        </button>
      </section>

      <section className="stats-grid">
        {stats.map((item) => (
          <StatCard key={item.title} {...item} />
        ))}
      </section>

      <section className="section-block">
        <div className="section-heading">
          <div>
            <h2>Negotiation Scenarios</h2>
            <p>Core scenarios ready for AI vs AI and Practice Mode.</p>
          </div>

          <button className="view-link" onClick={() => navigate("/scenarios")}>
            Manage <ArrowUpRight size={16} />
          </button>
        </div>

        <div className="scenario-grid">
          {scenarios.map((scenario) => (
            <ScenarioCard key={scenario.title} {...scenario} />
          ))}
        </div>
      </section>

      <section className="bottom-grid">
        <div className="panel">
          <div className="section-heading">
            <div>
              <h2>Configured Agents</h2>
              <p>Active buyer and seller personas.</p>
            </div>

            <button className="view-link" onClick={() => navigate("/agents")}>
              Manage <ArrowUpRight size={16} />
            </button>
          </div>

          <div className="agent-list">
            {agentCards.map((agent) => (
              <AgentCard key={agent.name} {...agent} />
            ))}
          </div>
        </div>

        <div className="panel quick-panel">
          <div className="section-heading">
            <div>
              <h2>Quick Launch</h2>
              <p>Jump straight into any workspace.</p>
            </div>
          </div>

          <div className="quick-icon">
            <Play size={23} />
          </div>

          <h3>Ready to negotiate?</h3>
          <p>
            Practise against an AI opponent, watch two agents negotiate, or test deadlock recovery.
          </p>

          <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%" }}>
            <button
              className="primary-button full-button"
              onClick={() => navigate("/practice")}
            >
              <Play size={16} /> Start Practice Mode
            </button>
            <button
              className="secondary-button full-button"
              onClick={() => navigate("/deadlock")}
            >
              <ShieldAlert size={16} /> Open Deadlock Lab
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
