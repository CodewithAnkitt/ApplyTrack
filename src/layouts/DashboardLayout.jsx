
import { useState } from "react";
import {
  BriefcaseBusiness,
  LayoutDashboard,
  ClipboardList,
  CalendarDays,
  ChartNoAxesColumnIncreasing,
  Settings,
  LogOut,
  Menu,
  Search,
  Bell,
  ChevronDown,
  X,
  BookOpen
} from "lucide-react";

import "./DashboardLayout.css";

function DashboardLayout({
  children,
  userName = "User",
  onLogout,
  activePage = "Dashboard",
  onNavigate,
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const navigationItems = [
  { name: "Dashboard", icon: LayoutDashboard },
  { name: "My Applications", icon: ClipboardList },
  { name: "Interviews", icon: CalendarDays },
  { name: "Calendar", icon: CalendarDays },
  { name: "Analytics", icon: ChartNoAxesColumnIncreasing },
];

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

  const firstName = userName.split(" ")[0];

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

        {/* Logout */}
        <div className="sidebar-bottom">
          <button className="sidebar-link logout-link" onClick={onLogout}>
            <LogOut size={19} />
            <span>Logout</span>
          </button>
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

            <div className="header-search">
              <Search size={18} />
              <input
                type="text"
                placeholder="Search anything..."
                aria-label="Search"
              />
              <span className="search-shortcut">Ctrl K</span>
            </div>
          </div>

          <div className="header-right">

            <button
              className="notification-btn"
              aria-label="Notifications"
            >
              <Bell size={20} />
              <span className="notification-dot"></span>
            </button>

            <div className="header-divider"></div>

            <button className="profile-button">
              <div className="profile-avatar">
                {firstName.charAt(0).toUpperCase()}
              </div>

              <div className="profile-info">
                <strong>{firstName}</strong>
                <span>My Account</span>
              </div>

              <ChevronDown size={16} />
            </button>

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
