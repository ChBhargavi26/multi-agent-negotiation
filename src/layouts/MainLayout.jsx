
import { useState, useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";

import Sidebar from "../components/Sidebar";
import Header from "../components/Header";

const MOBILE_BREAKPOINT = "(max-width: 760px)";

export default function MainLayout() {
  // Desktop: sidebar open by default
  // Mobile: sidebar closed by default
  const [isMobile, setIsMobile] = useState(() =>
    window.matchMedia(MOBILE_BREAKPOINT).matches
  );

  const [sidebarOpen, setSidebarOpen] = useState(() =>
    !window.matchMedia(MOBILE_BREAKPOINT).matches
  );

  const location = useLocation();

  // Detect screen-size changes
  useEffect(() => {
    const mediaQuery = window.matchMedia(MOBILE_BREAKPOINT);

    const handleScreenChange = (event) => {
      setIsMobile(event.matches);

      // Desktop opens sidebar; mobile closes it
      setSidebarOpen(!event.matches);
    };

    mediaQuery.addEventListener("change", handleScreenChange);

    return () => {
      mediaQuery.removeEventListener("change", handleScreenChange);
    };
  }, []);

  // Toggle sidebar
  const toggleSidebar = () => {
    setSidebarOpen((previous) => !previous);
  };

  // Close sidebar
  const closeSidebar = () => {
    setSidebarOpen(false);
  };

  // Close sidebar after navigation only on mobile
  const handleNavigation = () => {
    if (isMobile) {
      closeSidebar();
    }
  };

  // Handle Escape key
  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        closeSidebar();
      }
    };

    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  // Prevent background scrolling when mobile sidebar is open
  useEffect(() => {
    if (isMobile && sidebarOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }

    return () => {
      document.body.style.overflow = "";
    };
  }, [isMobile, sidebarOpen]);

  return (
    <div
      className={`app-shell ${
        sidebarOpen ? "sidebar-is-open" : "sidebar-is-closed"
      }`}
    >
      {/* SIDEBAR */}
      <Sidebar
        isOpen={sidebarOpen}
        onClose={closeSidebar}
        onNavigate={handleNavigation}
      />

      {/* MOBILE BACKDROP */}
      <button
        type="button"
        className={`sidebar-backdrop ${
          isMobile && sidebarOpen ? "backdrop-visible" : ""
        }`}
        onClick={closeSidebar}
        aria-label="Close sidebar"
        aria-hidden={!isMobile || !sidebarOpen}
        tabIndex={isMobile && sidebarOpen ? 0 : -1}
      />

      {/* MAIN CONTENT */}
      <div className="main-area">

        {/* HEADER */}
        <Header
          onMenuClick={toggleSidebar}
          sidebarOpen={sidebarOpen}
        />

        {/* PAGE CONTENT */}
        <main
          className="page-content"
          key={location.pathname}
        >
          <div className="page-enter">
            <Outlet />
          </div>
        </main>

      </div>
    </div>
  );
}
