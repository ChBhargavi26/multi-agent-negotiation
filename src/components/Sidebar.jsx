import { Sparkles, ChevronRight, X } from "lucide-react";
import { NavLink } from "react-router-dom";

const menu = [
  { name: "Dashboard", path: "/", emoji: "📊" },
  { name: "Scenario Studio", path: "/scenarios", emoji: "💼" },
  { name: "Agent Configuration", path: "/agents", emoji: "🤖" },
  { name: "AI vs AI Studio", path: "/ai-simulation", emoji: "⚡" },
  { name: "Practice Mode", path: "/practice", emoji: "🎯" },
  { name: "Deadlock Lab", path: "/deadlock", emoji: "🛡️" },
  { name: "Outcome Report", path: "/results", emoji: "🏆" },
];

export default function Sidebar({
  isOpen = false,
  onClose,
  onNavigate,
}) {
  return (
    <aside
      id="pactora-sidebar"
      className={`sidebar premium-sidebar ${
        isOpen ? "sidebar-open" : "sidebar-closed"
      }`}
      aria-hidden={!isOpen}
    >
      <div className="brand premium-brand">
        <div className="brand-icon premium-brand-icon">
          <Sparkles size={23} />
          <span className="brand-glow" />
        </div>

        <div className="brand-details">
          <h2 className="gradient-text">Pactora</h2>
          <span>AI NEGOTIATION PLATFORM</span>
        </div>

        <button
          className="sidebar-close"
          type="button"
          onClick={onClose}
          aria-label="Close sidebar"
          tabIndex={isOpen ? 0 : -1}
        >
          <X size={20} />
        </button>
      </div>

      <div className="workspace-label premium-workspace-label">
        <span>WORKSPACE</span>
        <span className="workspace-line" />
      </div>

      <nav className="nav-menu premium-nav" aria-label="Main navigation">
        {menu.map(({ name, path, emoji }, index) => (
          <NavLink
            key={path}
            to={path}
            end={path === "/"}
            onClick={onNavigate}
            tabIndex={isOpen ? 0 : -1}
            style={{ "--nav-index": index }}
            className={({ isActive }) =>
              `nav-link premium-nav-link ${isActive ? "active" : ""}`
            }
          >
            <span className="emoji-icon nav-emoji">{emoji}</span>
            <span className="nav-label">{name}</span>
            <ChevronRight className="nav-arrow" size={16} />
            <span className="nav-active-glow" />
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}
