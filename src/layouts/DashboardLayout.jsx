
import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabaseClient";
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
  Mail,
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
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState("");

  const safeAvatarUrl = getSafeAvatarUrl(userAvatar);
  const showAvatarImage = Boolean(safeAvatarUrl) && failedAvatarUrl !== safeAvatarUrl;

  const profileRef = useRef(null);
  const notificationsRef = useRef(null);

  useEffect(() => {
    let active = true;

    async function loadNotifications() {
      setNotificationsLoading(true);
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData?.user?.id;
      if (!active || !uid) {
        if (active) setNotificationsLoading(false);
        return;
      }

      const todayIso = new Date().toISOString().slice(0, 10);
      const [ivRes, syncRes] = await Promise.all([
        supabase
          .from("interviews")
          .select("id, company, role, round, interview_date, interview_time, status")
          .eq("user_id", uid)
          .in("status", ["Scheduled", "Rescheduled"])
          .gte("interview_date", todayIso)
          .order("interview_date", { ascending: true })
          .limit(4),
        supabase
          .from("email_sync_history")
          .select("id, detected_company, detected_role, email_category, processed_at")
          .eq("user_id", uid)
          .eq("processing_status", "Processed")
          .order("processed_at", { ascending: false })
          .limit(4),
      ]);

      if (!active) return;

      const items = [];
      for (const iv of ivRes.data || []) {
        items.push({
          id: `iv-${iv.id}`,
          kind: "interview",
          title: `${iv.company} — ${iv.round || "Interview"}`,
          subtitle: `${iv.interview_date}${iv.interview_time ? ` at ${iv.interview_time.slice(0, 5)}` : ""} · ${iv.role}`,
          targetPage: "Interviews",
        });
      }
      for (const ev of syncRes.data || []) {
        items.push({
          id: `sync-${ev.id}`,
          kind: "gmail",
          title: `${ev.email_category || "Email detected"}: ${ev.detected_company || "Update"}`,
          subtitle: ev.detected_role || "Synced from Gmail",
          targetPage: "My Applications",
        });
      }

      setNotifications(items);
      setNotificationsLoading(false);
    }

    loadNotifications();
    return () => {
      active = false;
    };
  }, [activePage]);

  useEffect(() => {
    function handleOutsideClick(event) {
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setProfileOpen(false);
      }
      if (
        notificationsRef.current &&
        !notificationsRef.current.contains(event.target)
      ) {
        setNotificationsOpen(false);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setProfileOpen(false);
        setNotificationsOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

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
            <div className="notifications-dropdown-wrapper" ref={notificationsRef}>
              <button
                type="button"
                className="notification-btn"
                aria-label="Notifications"
                aria-expanded={notificationsOpen}
                onClick={() => setNotificationsOpen((prev) => !prev)}
              >
                <Bell size={20} />
                {notifications.length > 0 && (
                  <span className="notification-dot"></span>
                )}
              </button>

              {notificationsOpen && (
                <div className="notifications-dropdown" role="menu">
                  <div className="notifications-dropdown-header">
                    <strong>Notifications</strong>
                    <span>{notifications.length}</span>
                  </div>

                  {notificationsLoading ? (
                    <p className="notifications-empty">Loading updates...</p>
                  ) : notifications.length === 0 ? (
                    <p className="notifications-empty">
                      No upcoming interviews or recent Gmail detections.
                    </p>
                  ) : (
                    <div className="notifications-list">
                      {notifications.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          className="notifications-item"
                          onClick={() => {
                            setNotificationsOpen(false);
                            onNavigate?.(item.targetPage);
                          }}
                        >
                          <span className={`notifications-item-icon ${item.kind}`}>
                            {item.kind === "interview" ? (
                              <CalendarDays size={14} />
                            ) : (
                              <Mail size={14} />
                            )}
                          </span>
                          <span className="notifications-item-text">
                            <strong>{item.title}</strong>
                            <span>{item.subtitle}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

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
