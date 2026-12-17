
import { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import {
  Search,
  Bell,
  ChevronDown,
  Menu,
  Sparkles,
  Settings,
  CircleHelp,
  User,
  Shield,
  Palette,
  BookOpen,
  MessageCircle,
  LogOut,
  X,
} from "lucide-react";

const pages = [
  { name: "Dashboard", path: "/" },
  { name: "Scenario Studio", path: "/scenarios" },
  { name: "Agent Configuration", path: "/agents" },
  { name: "AI vs AI Studio", path: "/ai-simulation" },
  { name: "Practice Mode", path: "/practice" },
  { name: "Deadlock Lab", path: "/deadlock" },
  { name: "Simulation Mode", path: "/simulation" },
  { name: "Negotiation Arena", path: "/arena" },
  { name: "Results Dashboard", path: "/results" },
  { name: "Strategy Comparison", path: "/comparison" },
  { name: "Learning Center", path: "/learning" },
];

export default function Header({ onMenuClick }) {
  const [activePanel, setActivePanel] = useState(null);
  const [searchText, setSearchText] = useState("");

  const headerRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();

  const currentPage =
    pages.find((page) => page.path === location.pathname)?.name ||
    pages.find(
      (page) =>
        page.path !== "/" &&
        location.pathname.startsWith(page.path + "/")
    )?.name ||
    "Dashboard";

  const filteredPages = pages.filter((page) =>
    page.name.toLowerCase().includes(searchText.toLowerCase())
  );

  const togglePanel = (panel) => {
    setActivePanel((current) => (current === panel ? null : panel));
  };

  const goToPage = (path) => {
    navigate(path);
    setActivePanel(null);
    setSearchText("");
  };

  // Close menus when clicking outside the header
  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (
        headerRef.current &&
        !headerRef.current.contains(event.target)
      ) {
        setActivePanel(null);
      }
    };

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setActivePanel(null);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  return (
    <header className="topbar premium-topbar pactora-header" ref={headerRef}>
      {/* LEFT SIDE */}
      <div className="header-left">
        <div className="desktop-brand">
          <button
            type="button"
            className="menu-toggle"
            onClick={onMenuClick}
            aria-label="Toggle sidebar"
          >
            <Menu size={21} />
          </button>

          <div className="header-brand-icon">
            <Sparkles size={20} />
          </div>

          <strong className="header-brand-name">Pactora</strong>
        </div>

        <div className="breadcrumb">
          <span className="breadcrumb-muted">Workspace</span>
          <span className="breadcrumb-divider">/</span>
          <span className="breadcrumb-current">{currentPage}</span>
        </div>
      </div>

      {/* RIGHT SIDE */}
      <div className="header-actions">
        <button
          type="button"
          className={`header-icon-btn ${activePanel === "search" ? "is-active" : ""}`}
          aria-label="Search"
          aria-expanded={activePanel === "search"}
          onClick={() => togglePanel("search")}
        >
          <Search size={19} />
        </button>

        <button
          type="button"
          className={`header-icon-btn ${activePanel === "settings" ? "is-active" : ""}`}
          aria-label="Settings"
          aria-expanded={activePanel === "settings"}
          onClick={() => togglePanel("settings")}
        >
          <Settings size={19} />
        </button>

        <button
          type="button"
          className={`header-icon-btn ${activePanel === "help" ? "is-active" : ""}`}
          aria-label="Help"
          aria-expanded={activePanel === "help"}
          onClick={() => togglePanel("help")}
        >
          <CircleHelp size={19} />
        </button>

        <button
          type="button"
          className={`header-icon-btn notification-btn ${activePanel === "notifications" ? "is-active" : ""}`}
          aria-label="Notifications"
          aria-expanded={activePanel === "notifications"}
          onClick={() => togglePanel("notifications")}
        >
          <Bell size={19} />
          <span className="notification-dot" />
        </button>

        <button
          type="button"
          className={`profile-trigger ${activePanel === "profile" ? "is-active" : ""}`}
          onClick={() => togglePanel("profile")}
          aria-expanded={activePanel === "profile"}
        >
          <div className="profile-avatar">VP</div>

          <div className="profile-info">
            <span className="profile-name">Admin</span>
            <span className="profile-role">Workspace Owner</span>
          </div>

          <ChevronDown size={16} />
        </button>
      </div>

      {/* SEARCH DROPDOWN */}
      {activePanel === "search" && (
        <div className="header-dropdown search-dropdown">
          <div className="dropdown-heading">
            <Search size={17} />
            <span>Search Workspace</span>

            <button
              type="button"
              className="dropdown-close"
              onClick={() => setActivePanel(null)}
              aria-label="Close search"
            >
              <X size={16} />
            </button>
          </div>

          <input
            type="search"
            className="header-search-input"
            placeholder="Search pages..."
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            autoFocus
          />

          <div className="search-results">
            {filteredPages.length > 0 ? (
              filteredPages.map((page) => (
                <button
                  type="button"
                  className="dropdown-item"
                  key={page.path}
                  onClick={() => goToPage(page.path)}
                >
                  <Search size={15} />
                  <span>{page.name}</span>
                </button>
              ))
            ) : (
              <p className="dropdown-empty">No matching pages found.</p>
            )}
          </div>
        </div>
      )}

      {/* SETTINGS DROPDOWN */}
      {activePanel === "settings" && (
        <div className="header-dropdown settings-dropdown">
          <div className="dropdown-heading">
            <Settings size={17} />
            <span>Settings</span>
          </div>

          <button
            type="button"
            className="dropdown-item"
            onClick={() => setActivePanel(null)}
          >
            <Settings size={17} />
            <span>General Settings</span>
          </button>

          <button
            type="button"
            className="dropdown-item"
            onClick={() => setActivePanel(null)}
          >
            <Palette size={17} />
            <span>Appearance</span>
          </button>

          <button
            type="button"
            className="dropdown-item"
            onClick={() => setActivePanel(null)}
          >
            <Shield size={17} />
            <span>Privacy & Security</span>
          </button>
        </div>
      )}

      {/* HELP DROPDOWN */}
      {activePanel === "help" && (
        <div className="header-dropdown help-dropdown">
          <div className="dropdown-heading">
            <CircleHelp size={17} />
            <span>Help & Support</span>
          </div>

          <button
            type="button"
            className="dropdown-item"
            onClick={() => setActivePanel(null)}
          >
            <BookOpen size={17} />
            <span>Documentation</span>
          </button>

          <button
            type="button"
            className="dropdown-item"
            onClick={() => setActivePanel(null)}
          >
            <MessageCircle size={17} />
            <span>Contact Support</span>
          </button>
        </div>
      )}

      {/* NOTIFICATIONS DROPDOWN */}
      {activePanel === "notifications" && (
        <div className="header-dropdown notification-dropdown">
          <div className="dropdown-heading">
            <Bell size={17} />
            <span>Notifications</span>
          </div>

          <div className="notification-empty">
            <Bell size={28} />
            <strong>You're all caught up!</strong>
            <span>No new notifications right now.</span>
          </div>
        </div>
      )}

      {/* PROFILE DROPDOWN */}
      {activePanel === "profile" && (
        <div className="header-dropdown profile-dropdown">
          <div className="profile-dropdown-header">
            <div className="profile-avatar">VP</div>

            <div>
              <strong>Admin</strong>
              <span>Workspace Owner</span>
            </div>
          </div>

          <div className="dropdown-divider" />

          <button
            type="button"
            className="dropdown-item"
            onClick={() => setActivePanel(null)}
          >
            <User size={17} />
            <span>My Profile</span>
          </button>

          <button
            type="button"
            className="dropdown-item"
            onClick={() => setActivePanel(null)}
          >
            <Settings size={17} />
            <span>Account Settings</span>
          </button>

          <div className="dropdown-divider" />

          <button
            type="button"
            className="dropdown-item logout-item"
            onClick={() => setActivePanel(null)}
          >
            <LogOut size={17} />
            <span>Sign Out</span>
          </button>
        </div>
      )}
    </header>
  );
}
