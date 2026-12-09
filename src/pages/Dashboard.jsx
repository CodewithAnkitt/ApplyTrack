
import { useEffect, useMemo, useState } from "react";
import {
  BriefcaseBusiness,
  CalendarDays,
  Award,
  XCircle,
  ArrowRight,
  Clock3,
  FileText,
  ChartColumnIncreasing,
  TrendingUp,
  LoaderCircle,
  AlertCircle,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { supabase } from "../lib/supabaseClient";
import CompanyLogo from "../components/CompanyLogo";

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const STATUS_META = [
  { name: "Applied", color: "#3478f6" },
  { name: "Interview", color: "#20b981" },
  { name: "Offer", color: "#f5a623" },
  { name: "Rejected", color: "#f16b75" },
  { name: "Withdrawn", color: "#94a3b8" },
];

function getTodayDateString() {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}

function getDateKey(dateValue, fallbackTimestamp) {
  if (dateValue && /^\d{4}-\d{2}-\d{2}$/.test(dateValue)) {
    return dateValue;
  }
  if (fallbackTimestamp) {
    return String(fallbackTimestamp).slice(0, 10);
  }
  return "";
}

function formatDate(dateString) {
  if (!dateString) return "—";

  const parsed = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return "—";

  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatTime(time) {
  if (!time) return "TBD";

  const [hours, minutes] = time.split(":");
  const date = new Date();
  date.setHours(Number(hours), Number(minutes), 0, 0);

  return date.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function Dashboard({ onNavigate }) {
  const currentYear = new Date().getFullYear();

  const [displayName, setDisplayName] = useState("");
  const [applications, setApplications] = useState([]);
  const [interviews, setInterviews] = useState([]);
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    let active = true;

    async function fetchDashboardData() {
      setLoading(true);
      setLoadError("");

      const { data: userData, error: userError } =
        await supabase.auth.getUser();

      if (!active) return;

      if (userError || !userData?.user) {
        setApplications([]);
        setInterviews([]);
        setDisplayName("");
        setLoadError(
          "Your session could not be verified. Please sign in again."
        );
        setLoading(false);
        return;
      }

      const currentUser = userData.user;
      const metadata = currentUser.user_metadata || {};

      const [profileResult, appsResult, interviewsResult] = await Promise.all([
        supabase
          .from("profiles")
          .select("full_name")
          .eq("id", currentUser.id)
          .maybeSingle(),
        supabase
          .from("applications")
          .select(
            "id, company, role, status, applied_on, created_at, company_id, companies(id, name, domain, logo_url, verification_status)"
          )
          .eq("user_id", currentUser.id)
          .order("applied_on", { ascending: false })
          .order("created_at", { ascending: false }),
        supabase
          .from("interviews")
          .select(
            "id, company, role, round, interview_date, interview_time, status, company_id, companies(id, name, domain, logo_url, verification_status)"
          )
          .eq("user_id", currentUser.id)
          .order("interview_date", { ascending: true })
          .order("interview_time", { ascending: true }),
      ]);

      if (!active) return;

      const resolvedName = (
        profileResult.data?.full_name ||
        metadata.full_name ||
        metadata.name ||
        currentUser.email?.split("@")[0] ||
        ""
      ).trim();

      setDisplayName(resolvedName);

      if (appsResult.error || interviewsResult.error) {
        setApplications([]);
        setInterviews([]);
        setLoadError(
          "Unable to load dashboard data right now. Please try again."
        );
      } else {
        setApplications(appsResult.data || []);
        setInterviews(interviewsResult.data || []);
      }

      setLoading(false);
    }

    fetchDashboardData();

    return () => {
      active = false;
    };
  }, [reloadNonce]);

  const totalApplications = applications.length;
  const activeInterviews = useMemo(
    () => interviews.filter((item) => item.status !== "Cancelled"),
    [interviews]
  );
  const totalInterviews = activeInterviews.length;
  const offerCount = applications.filter(
    (item) => item.status === "Offer"
  ).length;
  const rejectedCount = applications.filter(
    (item) => item.status === "Rejected"
  ).length;
  const appliedCount = applications.filter(
    (item) => item.status === "Applied"
  ).length;

  const upcomingInterviews = useMemo(() => {
    const todayStr = getTodayDateString();
    return interviews
      .filter(
        (item) =>
          item.status !== "Cancelled" &&
          item.status !== "Completed" &&
          item.interview_date >= todayStr
      )
      .sort((a, b) => {
        const dateA = new Date(
          `${a.interview_date}T${(a.interview_time || "00:00").slice(0, 5)}`
        ).getTime();
        const dateB = new Date(
          `${b.interview_date}T${(b.interview_time || "00:00").slice(0, 5)}`
        ).getTime();
        return dateA - dateB;
      });
  }, [interviews]);

  const availableYears = useMemo(() => {
    const yearSet = new Set([currentYear]);
    applications.forEach((app) => {
      const dateStr = getDateKey(app.applied_on, app.created_at);
      if (dateStr.length >= 4) {
        const parsedYear = Number(dateStr.slice(0, 4));
        if (!Number.isNaN(parsedYear)) {
          yearSet.add(parsedYear);
        }
      }
    });
    return Array.from(yearSet).sort((a, b) => b - a);
  }, [applications, currentYear]);

  const activeYear = availableYears.includes(selectedYear)
    ? selectedYear
    : availableYears[0];

  const monthlyData = useMemo(() => {
    const counts = new Array(12).fill(0);
    applications.forEach((app) => {
      const dateStr = getDateKey(app.applied_on, app.created_at);
      if (dateStr.length >= 7) {
        const yearNum = Number(dateStr.slice(0, 4));
        const monthIdx = Number(dateStr.slice(5, 7)) - 1;
        if (yearNum === activeYear && monthIdx >= 0 && monthIdx < 12) {
          counts[monthIdx] += 1;
        }
      }
    });

    return MONTH_NAMES.map((month, index) => ({
      month,
      applications: counts[index],
    }));
  }, [applications, activeYear]);

  const yearApplicationsCount = useMemo(
    () => monthlyData.reduce((sum, item) => sum + item.applications, 0),
    [monthlyData]
  );

  const statusData = useMemo(() => {
    const counts = new Map();
    applications.forEach((app) => {
      const key = app.status || "Applied";
      counts.set(key, (counts.get(key) || 0) + 1);
    });

    const withdrawnCount = counts.get("Withdrawn") || 0;
    const baseStatuses =
      withdrawnCount > 0 ? STATUS_META : STATUS_META.slice(0, 4);

    return baseStatuses.map((meta) => ({
      name: meta.name,
      value: counts.get(meta.name) || 0,
      color: meta.color,
    }));
  }, [applications]);

  const nonZeroStatusData = useMemo(
    () => statusData.filter((item) => item.value > 0),
    [statusData]
  );

  const recentApplications = useMemo(
    () => applications.slice(0, 4),
    [applications]
  );

  const visibleUpcomingInterviews = useMemo(
    () => upcomingInterviews.slice(0, 4),
    [upcomingInterviews]
  );

  const offerRate =
    totalApplications > 0
      ? ((offerCount / totalApplications) * 100).toFixed(1)
      : "0.0";
  const rejectedRate =
    totalApplications > 0
      ? ((rejectedCount / totalApplications) * 100).toFixed(1)
      : "0.0";

  const stats = [
    {
      title: "Total Applications",
      value: totalApplications,
      highlight: `${appliedCount} pending`,
      subtext: "in pipeline",
      tone: "neutral",
      icon: BriefcaseBusiness,
      color: "blue",
    },
    {
      title: "Total Interviews",
      value: totalInterviews,
      highlight: `${upcomingInterviews.length} upcoming`,
      subtext: "scheduled",
      tone: upcomingInterviews.length > 0 ? "positive" : "neutral",
      icon: CalendarDays,
      color: "orange",
    },
    {
      title: "Offers",
      value: offerCount,
      highlight: `${offerRate}%`,
      subtext: "offer rate",
      tone: offerCount > 0 ? "positive" : "neutral",
      icon: Award,
      color: "green",
    },
    {
      title: "Rejected Applications",
      value: rejectedCount,
      highlight: `${rejectedRate}%`,
      subtext: "of applications",
      tone: rejectedCount > 0 ? "negative" : "neutral",
      icon: XCircle,
      color: "red",
    },
  ];

  const today = new Date();
  const formattedDate = new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(today);

  return (
    <div className="dashboard-home">
      {/* Welcome */}
      <section className="dashboard-welcome">
        <div>
          <h1>
            Welcome back{displayName ? `, ${displayName}` : ""}
          </h1>
          <p>
            Track your applications, prepare for interviews, and move closer
            to your next job.
          </p>
        </div>

        <div className="dashboard-date">
          <CalendarDays size={16} />
          <span>{formattedDate}</span>
        </div>
      </section>

      {loadError && (
        <div className="dashboard-error-banner" role="alert">
          <AlertCircle size={18} />
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="dashboard-loading">
          <LoaderCircle className="settings-spinner" size={30} />
          <span>Loading your dashboard...</span>
        </div>
      ) : (
        <>
          {/* Statistics */}
          <section className="dashboard-stats">
            {stats.map((stat) => {
              const Icon = stat.icon;

              return (
                <article className="dashboard-stat-card" key={stat.title}>
                  <div className={`stat-icon ${stat.color}`}>
                    <Icon size={22} />
                  </div>

                  <div className="stat-card-info">
                    <p>{stat.title}</p>
                    <h2>{stat.value}</h2>
                  </div>

                  <div className={`stat-change ${stat.tone}`}>
                    <span>{stat.highlight}</span>
                    <small>{stat.subtext}</small>
                  </div>
                </article>
              );
            })}
          </section>

          {/* Charts */}
          <section className="dashboard-charts">
            {/* Monthly Activity */}
            <article className="dashboard-panel activity-panel">
              <div className="panel-heading">
                <div className="panel-title-with-icon">
                  <div className="panel-heading-icon">
                    <ChartColumnIncreasing size={19} />
                  </div>
                  <div>
                    <h3>Application Activity</h3>
                    <p>Monthly job applications ({activeYear})</p>
                  </div>
                </div>

                <select
                  value={activeYear}
                  onChange={(event) =>
                    setSelectedYear(Number(event.target.value))
                  }
                  aria-label="Select application activity year"
                >
                  {availableYears.map((yearOption) => (
                    <option key={yearOption} value={yearOption}>
                      {yearOption}
                    </option>
                  ))}
                </select>
              </div>

              {yearApplicationsCount === 0 ? (
                <div className="dashboard-empty-state">
                  <span>
                    No applications recorded in {activeYear}.
                  </span>
                </div>
              ) : (
                <div className="activity-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={monthlyData}
                      margin={{ top: 10, right: 8, left: -12, bottom: 2 }}
                    >
                      <CartesianGrid stroke="#edf0f5" vertical={false} />

                      <XAxis
                        dataKey="month"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: "#64748b", fontSize: 13 }}
                        interval={0}
                      />

                      <YAxis
                        allowDecimals={false}
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: "#64748b", fontSize: 13 }}
                      />

                      <Tooltip
                        cursor={{ fill: "#f4f7fc" }}
                        contentStyle={{
                          border: "1px solid #e8edf5",
                          borderRadius: "8px",
                          fontSize: "13px",
                        }}
                      />

                      <Bar
                        dataKey="applications"
                        name="Applications"
                        fill="#4388ed"
                        radius={[5, 5, 0, 0]}
                        maxBarSize={30}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </article>

            {/* Application Status */}
            <article className="dashboard-panel status-panel">
              <div className="panel-heading">
                <div className="panel-title-with-icon">
                  <div className="panel-heading-icon">
                    <TrendingUp size={19} />
                  </div>
                  <div>
                    <h3>Application Status</h3>
                    <p>Overview of your applications</p>
                  </div>
                </div>
              </div>

              {totalApplications === 0 ? (
                <div className="dashboard-empty-state">
                  <span>No application statuses to display yet.</span>
                  <button
                    type="button"
                    className="dashboard-empty-btn"
                    onClick={() => onNavigate?.("My Applications")}
                  >
                    Add an application
                  </button>
                </div>
              ) : (
                <div className="status-content">
                  <div className="status-chart">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={nonZeroStatusData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={52}
                          outerRadius={76}
                          paddingAngle={3}
                          stroke="none"
                        >
                          {nonZeroStatusData.map((item) => (
                            <Cell key={item.name} fill={item.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            border: "1px solid #e8edf5",
                            borderRadius: "8px",
                            fontSize: "13px",
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>

                    <div className="status-chart-center">
                      <strong>{totalApplications}</strong>
                      <span>Applications</span>
                    </div>
                  </div>

                  <div className="status-legend">
                    {statusData.map((item) => {
                      const pct =
                        totalApplications > 0
                          ? Math.round((item.value / totalApplications) * 100)
                          : 0;
                      return (
                        <div className="status-legend-item" key={item.name}>
                          <span>
                            <i style={{ background: item.color }}></i>
                            {item.name}
                          </span>
                          <strong>
                            {item.value} ({pct}%)
                          </strong>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </article>
          </section>

          {/* Recent Applications and Upcoming Interviews */}
          <section className="dashboard-bottom-grid">
            {/* Recent Applications */}
            <article className="dashboard-panel applications-panel">
              <div className="panel-heading">
                <div className="panel-title-with-icon">
                  <div className="panel-heading-icon">
                    <FileText size={19} />
                  </div>
                  <div>
                    <h3>Recent Applications</h3>
                    <p>Your latest job applications</p>
                  </div>
                </div>

                <button
                  type="button"
                  className="view-all-btn"
                  onClick={() => onNavigate?.("My Applications")}
                >
                  View All <ArrowRight size={15} />
                </button>
              </div>

              {recentApplications.length === 0 ? (
                <div className="dashboard-empty-state">
                  <span>You haven't added any applications yet.</span>
                  <button
                    type="button"
                    className="dashboard-empty-btn"
                    onClick={() => onNavigate?.("My Applications")}
                  >
                    Go to My Applications
                  </button>
                </div>
              ) : (
                <div className="applications-table-wrapper">
                  <table className="applications-table">
                    <thead>
                      <tr>
                        <th>Company</th>
                        <th>Role</th>
                        <th>Status</th>
                        <th>Applied On</th>
                      </tr>
                    </thead>

                    <tbody>
                      {recentApplications.map((application) => (
                        <tr key={application.id}>
                          <td>
                            <div className="company-cell">
                              <CompanyLogo
                                companyName={application.company}
                                companyId={application.company_id}
                                domain={application.companies?.domain}
                                size="small"
                              />
                              <strong>{application.company}</strong>
                            </div>
                          </td>

                          <td>{application.role}</td>

                          <td>
                            <span
                              className={`application-status ${(
                                application.status || "Applied"
                              ).toLowerCase()}`}
                            >
                              {application.status || "Applied"}
                            </span>
                          </td>

                          <td>{formatDate(application.applied_on)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </article>

            {/* Upcoming Interviews */}
            <article className="dashboard-panel interviews-panel">
              <div className="panel-heading">
                <div className="panel-title-with-icon">
                  <div className="panel-heading-icon">
                    <CalendarDays size={19} />
                  </div>
                  <div>
                    <h3>Upcoming Interviews</h3>
                    <p>Your scheduled interviews</p>
                  </div>
                </div>

                <button
                  type="button"
                  className="view-all-btn"
                  onClick={() => onNavigate?.("Interviews")}
                >
                  View All <ArrowRight size={15} />
                </button>
              </div>

              {visibleUpcomingInterviews.length === 0 ? (
                <div className="dashboard-empty-state">
                  <span>No upcoming interviews scheduled.</span>
                  <button
                    type="button"
                    className="dashboard-empty-btn"
                    onClick={() => onNavigate?.("Interviews")}
                  >
                    Manage Interviews
                  </button>
                </div>
              ) : (
                <div className="interview-list">
                  {visibleUpcomingInterviews.map((interview) => (
                    <div className="interview-item" key={interview.id}>
                      <CompanyLogo
                        companyName={interview.company}
                        companyId={interview.company_id}
                        domain={interview.companies?.domain}
                        size="small"
                      />

                      <div className="interview-details">
                        <strong>{interview.company}</strong>
                        <span>{interview.role}</span>
                      </div>

                      <div className="interview-schedule">
                        <span>
                          <CalendarDays size={14} />
                          {formatDate(interview.interview_date)}
                        </span>
                        <span>
                          <Clock3 size={14} />
                          {formatTime(interview.interview_time)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </article>
          </section>
        </>
      )}
    </div>
  );
}

export default Dashboard;
