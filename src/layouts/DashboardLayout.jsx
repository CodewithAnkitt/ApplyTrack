
import { useEffect, useRef, useState } from "react";
import {
  BriefcaseBusiness,
  LayoutDashboard,
  ClipboardList,
  CalendarDays,
  ChartNoAxesColumnIncreasing,
  Settings,
  LogOut,
  Menu,
  Bell,
  ChevronDown,
  X,
} from "lucide-react";

import "./DashboardLayout.css";

function getSafeAvatarUrl(rawUrl) {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return "";

  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === "https:" ||
      parsed.protocol === "http:" ||
      parsed.protocol === "blob:"
    ) {
      return parsed.toString();
    }
    return "";
  } catch {
    return "";
  }
}

function DashboardLayout({
  children,
  userName = "User",
  userAvatar = "",
  userEmail = "",
  onLogout,
  activePage = "Dashboard",
  onNavigate,
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState("");

  const safeAvatarUrl = getSafeAvatarUrl(userAvatar);
  const showAvatarImage = Boolean(safeAvatarUrl) && failedAvatarUrl !== safeAvatarUrl;

  const profileRef = useRef(null);

  const navigationItems = [
    { name: "Dashboard", icon: LayoutDashboard },
    { name: "My Applications", icon: ClipboardList },
    { name: "Interviews", icon: CalendarDays },
    { name: "Calendar", icon: CalendarDays },
    { name: "Analytics", icon: ChartNoAxesColumnIncreasing },
  ];

  // Generate initials from the full user name
  const initials = userName
    .trim()
    .split(/\s+/)
    .map((part) => part.charAt(0))
    .join("")
    .slice(0, 2)
    .toUpperCase();

  // Close profile dropdown when clicking outside or pressing Escape
  useEffect(() => {
    function handleOutsideClick(event) {
      if (
        profileRef.current &&
        !profileRef.current.contains(event.target)
      ) {
        setProfileOpen(false);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setProfileOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  function handleMenuClick() {
    if (window.innerWidth <= 760) {
      setMobileOpen(true);
    } else {
      setCollapsed((previous) => !previous);
    }
  }

  function handleNavigation(page) {
    onNavigate?.(page);
    setMobileOpen(false);
  }

  function handleProfileLogout() {
    setProfileOpen(false);
    onLogout?.();
  }

  return (
    <div className="dashboard-layout">

      {/* Mobile Sidebar Overlay */}
      {mobileOpen && (
        <div
          className="sidebar-overlay"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`dashboard-sidebar
          ${collapsed ? "collapsed" : ""}
          ${mobileOpen ? "mobile-open" : ""}`}
      >
        {/* Logo */}
        <div className="sidebar-brand">
          <div className="brand-icon">
            <BriefcaseBusiness size={23} />
          </div>

          <div className="brand-text">
            <span className="brand-name">ApplyTrack</span>
            <small>Job Application Tracker</small>
          </div>

          <button
            className="mobile-close-btn"
            onClick={() => setMobileOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={20} />
          </button>
        </div>

        {/* Main Navigation */}
        <div className="sidebar-navigation">
          <p className="sidebar-section-title">MENU</p>

          {navigationItems.map((item) => {
            const Icon = item.icon;

            return (
              <button
                key={item.name}
                className={`sidebar-link ${
                  activePage === item.name ? "active" : ""
                }`}
                onClick={() => handleNavigation(item.name)}
                title={collapsed ? item.name : ""}
              >
                <Icon size={19} />
                <span>{item.name}</span>
              </button>
            );
          })}

          <p className="sidebar-section-title preferences-title">
            PREFERENCES
          </p>

          <button
            className={`sidebar-link ${
              activePage === "Settings" ? "active" : ""
            }`}
            onClick={() => handleNavigation("Settings")}
            title={collapsed ? "Settings" : ""}
          >
            <Settings size={19} />
            <span>Settings</span>
          </button>
        </div>

        {/* Upgrade Section */}
        <div className="sidebar-upgrade">
          <div className="upgrade-icon">✦</div>
          <h4>Upgrade your career</h4>
          <p>Get more insights and manage your job search better.</p>
          <button className="upgrade-btn">Explore Plans</button>
        </div>

        
      </aside>

      {/* Main Area */}
      <div className="dashboard-main">

        {/* Header */}
        <header className="dashboard-header">

          <div className="header-left">
            <button
              className="menu-toggle"
              onClick={handleMenuClick}
              aria-label="Toggle sidebar"
            >
              <Menu size={22} />
            </button>
          </div>

          <div className="header-right">

            {/* Notifications */}
            <button
              className="notification-btn"
              aria-label="Notifications"
            >
              <Bell size={20} />
              <span className="notification-dot"></span>
            </button>

            <div className="header-divider"></div>

            {/* User Profile Dropdown */}
            <div className="profile-dropdown-wrapper" ref={profileRef}>
              <button
                className="profile-button"
                onClick={() =>
                  setProfileOpen((previous) => !previous)
                }
                aria-label="Open user menu"
                aria-expanded={profileOpen}
                aria-haspopup="true"
              >
                <div className="profile-avatar">
                  {showAvatarImage ? (
                    <img
                      src={safeAvatarUrl}
                      alt={userName}
                      referrerPolicy="no-referrer"
                      onError={() => setFailedAvatarUrl(safeAvatarUrl)}
                    />
                  ) : (
                    initials || "U"
                  )}
                </div>

                <ChevronDown
                  size={17}
                  className={`profile-chevron ${
                    profileOpen ? "rotated" : ""
                  }`}
                />
              </button>

              {profileOpen && (
                <div className="profile-dropdown">

                  <div className="profile-dropdown-user">
                    <div className="profile-dropdown-avatar">
                      {showAvatarImage ? (
                        <img
                          src={safeAvatarUrl}
                          alt={userName}
                          referrerPolicy="no-referrer"
                          onError={() => setFailedAvatarUrl(safeAvatarUrl)}
                        />
                      ) : (
                        initials || "U"
                      )}
                    </div>

                    <div className="profile-dropdown-info">
                      <strong>{userName}</strong>
                      <span>{userEmail || "My Account"}</span>
                    </div>
                  </div>

                  <div className="profile-dropdown-divider"></div>

                  <button
                    className="profile-logout-button"
                    onClick={handleProfileLogout}
                  >
                    <LogOut size={17} />
                    <span>Logout</span>
                  </button>

                </div>
              )}
            </div>

          </div>
        </header>

        {/* Page Content */}
        <main className="dashboard-content">
          {children}
        </main>

      </div>
    </div>
  );
}

export default DashboardLayout;
