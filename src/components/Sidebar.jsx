
import {
  Sparkles,
  ChevronRight,
  X,
  Zap,
} from "lucide-react";

import { NavLink } from "react-router-dom";

const menu = [
  { name: "Dashboard", path: "/", emoji: "📊" },
  { name: "Scenario Studio", path: "/scenarios", emoji: "💼" },
  { name: "Agent Configuration", path: "/agents", emoji: "🤖" },
  { name: "AI vs AI Studio", path: "/ai-simulation", emoji: "⚡" },
  { name: "Practice Mode", path: "/practice", emoji: "🎯" },
  { name: "Deadlock Lab", path: "/deadlock", emoji: "🛡️" },
  { name: "Simulation Mode", path: "/simulation", emoji: "⚙️" },
  { name: "Negotiation Arena", path: "/arena", emoji: "🤝" },
  { name: "Results Dashboard", path: "/results", emoji: "🏆" },
  { name: "Strategy Comparison", path: "/comparison", emoji: "⚖️" },
  { name: "Learning Center", path: "/learning", emoji: "🎓" },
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
      {/* BRAND SECTION */}
      <div className="brand premium-brand">

        <div className="brand-icon premium-brand-icon">
          <Sparkles size={23} />
          <span className="brand-glow" />
        </div>

        <div className="brand-details">
          <h2 className="gradient-text">Pactora</h2>
          <span>AI NEGOTIATION PLATFORM</span>
        </div>

        {/* CLOSE SIDEBAR */}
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

      {/* WORKSPACE LABEL */}
      <div className="workspace-label premium-workspace-label">
        <span>WORKSPACE</span>
        <span className="workspace-line" />
      </div>

      {/* NAVIGATION */}
      <nav
        className="nav-menu premium-nav"
        aria-label="Main navigation"
      >
        {menu.map(({ name, path, emoji }, index) => (
          <NavLink
            key={path}
            to={path}
            end={path === "/"}
            onClick={onNavigate}
            tabIndex={isOpen ? 0 : -1}
            style={{ "--nav-index": index }}
            className={({ isActive }) =>
              `nav-link premium-nav-link ${
                isActive ? "active" : ""
              }`
            }
          >
            {/* ANIMATED COLOURFUL EMOJI */}
            <span className="emoji-icon nav-emoji">
              {emoji}
            </span>

            <span className="nav-label">
              {name}
            </span>

            <ChevronRight
              className="nav-arrow"
              size={16}
            />

            <span className="nav-active-glow" />
          </NavLink>
        ))}
      </nav>

      {/* BOTTOM SECTION */}
      <div className="sidebar-bottom premium-sidebar-bottom">

        {/* HELP CARD */}
        <NavLink
          to="/learning"
          onClick={onNavigate}
          tabIndex={isOpen ? 0 : -1}
          className="help-card premium-help-card"
        >
          <span className="emoji-icon nav-emoji">
            💡
          </span>

          <div className="help-content">
            <strong>Need assistance?</strong>
            <p>Explore the learning center.</p>
          </div>

          <ChevronRight
            size={16}
            className="help-arrow"
          />
        </NavLink>

        {/* USER INFORMATION */}
        <div className="user-mini premium-user-mini">

          <div className="avatar premium-sidebar-avatar">
            VP
          </div>

          <div className="user-details">
            <strong>New User</strong>
            <span>Student Workspace</span>
          </div>

          <div className="user-status">
            <span />
          </div>
        </div>

        {/* FOOTER */}
        <div className="sidebar-footer">
          <Zap size={13} />
          <span>Powered by VP AI Intelligence</span>
        </div>

      </div>
    </aside>
  );
}
