import { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Database, LogOut, Menu, Search, Sparkles, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";

const pages = [
  { name: "Dashboard", path: "/" },
  { name: "Scenario Studio", path: "/scenarios" },
  { name: "Agent Configuration", path: "/agents" },
  { name: "AI vs AI Studio", path: "/ai-simulation" },
  { name: "Practice Mode", path: "/practice" },
  { name: "Deadlock Lab", path: "/deadlock" },
  { name: "Outcome Report", path: "/results" },
];

export default function Header({ onMenuClick }) {
  const { user, dbMode, signOut } = useAuth();
  const [searchOpen, setSearchOpen] = useState(false);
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

  const goToPage = (path) => {
    navigate(path);
    setSearchOpen(false);
    setSearchText("");
  };

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (headerRef.current && !headerRef.current.contains(event.target)) {
        setSearchOpen(false);
      }
    };

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setSearchOpen(false);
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

      <div className="header-actions">
        <span
          className={`ws-badge ${dbMode === "mongodb" ? "success" : "primary"}`}
          title={dbMode === "mongodb" ? "Connected to MongoDB" : "Local JSON database fallback active"}
        >
          <Database size={12} />
          {dbMode === "mongodb" ? "MongoDB" : "Local DB"}
        </span>

        {user && (
          <span className="ws-badge" title={user.email}>
            {user.name}
          </span>
        )}

        <button
          type="button"
          className={`header-icon-btn ${searchOpen ? "is-active" : ""}`}
          aria-label="Search pages"
          aria-expanded={searchOpen}
          onClick={() => setSearchOpen((v) => !v)}
        >
          <Search size={19} />
        </button>

        {user && (
          <button
            type="button"
            className="header-icon-btn"
            aria-label="Sign out"
            title="Sign out"
            onClick={signOut}
          >
            <LogOut size={18} />
          </button>
        )}
      </div>

      {searchOpen && (
        <div className="header-dropdown search-dropdown">
          <div className="dropdown-heading">
            <Search size={17} />
            <span>Jump to Page</span>

            <button
              type="button"
              className="dropdown-close"
              onClick={() => setSearchOpen(false)}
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
    </header>
  );
}
