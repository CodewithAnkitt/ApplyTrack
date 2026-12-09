
import { useEffect, useMemo, useState } from "react";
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
import {
  FileText,
  Users,
  Award,
  TrendingUp,
  ChartColumnIncreasing,
  CalendarDays,
  BriefcaseBusiness,
  Building2,
  LoaderCircle,
  AlertCircle,
} from "lucide-react";
import { supabase } from "../lib/supabaseClient";

const STATUS_META = [
  { name: "Applied", color: "#3478f6" },
  { name: "Interview", color: "#2fbd83" },
  { name: "Offer", color: "#9561df" },
  { name: "Rejected", color: "#ed6873" },
  { name: "Withdrawn", color: "#94a3b8" },
];

const JOB_TYPE_COLORS = [
  "#3478f6",
  "#f5ad27",
  "#2fbd83",
  "#9561df",
  "#ed6873",
  "#14b8a6",
];

const chartTooltipStyle = {
  border: "1px solid #e5eaf2",
  borderRadius: "8px",
  fontSize: "12px",
};

function getMonthsForRange(dateRange) {
  if (dateRange === "Last 3 Months") return 3;
  if (dateRange === "Last 12 Months") return 12;
  return 6;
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

function getMonthKey(dateString) {
  if (!dateString || dateString.length < 7) return "";
  return dateString.slice(0, 7);
}

function Analytics() {
  const [dateRange, setDateRange] = useState("Last 6 Months");
  const [applications, setApplications] = useState([]);
  const [interviews, setInterviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    let active = true;

    async function fetchAnalyticsData() {
      setLoading(true);
      setLoadError("");

      const { data: userData, error: userError } =
        await supabase.auth.getUser();

      if (!active) return;

      if (userError || !userData?.user) {
        setApplications([]);
        setInterviews([]);
        setLoadError(
          "Your session could not be verified. Please sign in again."
        );
        setLoading(false);
        return;
      }

      const currentUserId = userData.user.id;

      const [appsResult, interviewsResult] = await Promise.all([
        supabase
          .from("applications")
          .select("id, company, role, status, applied_on, job_type, created_at")
          .eq("user_id", currentUserId)
          .order("applied_on", { ascending: false }),
        supabase
          .from("interviews")
          .select(
            "id, application_id, company, role, status, interview_date, created_at"
          )
          .eq("user_id", currentUserId)
          .order("interview_date", { ascending: false }),
      ]);

      if (!active) return;

      if (appsResult.error || interviewsResult.error) {
        setApplications([]);
        setInterviews([]);
        setLoadError(
          "Unable to load analytics data right now. Please try again."
        );
      } else {
        setApplications(appsResult.data || []);
        setInterviews(interviewsResult.data || []);
      }

      setLoading(false);
    }

    fetchAnalyticsData();

    return () => {
      active = false;
    };
  }, [reloadNonce]);

  const monthsCount = getMonthsForRange(dateRange);

  const monthBuckets = useMemo(() => {
    const now = new Date();
    const buckets = [];

    for (let offset = monthsCount - 1; offset >= 0; offset -= 1) {
      const bucketDate = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const yearNum = bucketDate.getFullYear();
      const monthNum = String(bucketDate.getMonth() + 1).padStart(2, "0");
      buckets.push({
        key: `${yearNum}-${monthNum}`,
        month: bucketDate.toLocaleDateString("en-US", {
          month: "short",
          year: "numeric",
        }),
        applications: 0,
      });
    }

    return buckets;
  }, [monthsCount]);

  const rangeStartStr = useMemo(() => {
    if (monthBuckets.length === 0) return "";
    return `${monthBuckets[0].key}-01`;
  }, [monthBuckets]);

  const filteredApplications = useMemo(() => {
    return applications.filter((item) => {
      const dateStr = getDateKey(item.applied_on, item.created_at);
      return dateStr ? dateStr >= rangeStartStr : true;
    });
  }, [applications, rangeStartStr]);

  const filteredInterviews = useMemo(() => {
    return interviews.filter((item) => {
      const dateStr = getDateKey(item.interview_date, item.created_at);
      return dateStr ? dateStr >= rangeStartStr : true;
    });
  }, [interviews, rangeStartStr]);

  const activeInterviews = useMemo(
    () =>
      filteredInterviews.filter((item) => item.status !== "Cancelled"),
    [filteredInterviews]
  );

  const totalApplications = filteredApplications.length;
  const totalInterviews = activeInterviews.length;
  const totalOffers = filteredApplications.filter(
    (item) => item.status === "Offer"
  ).length;

  const { applicationsWithInterviewCount, totalResponses } = useMemo(() => {
    const interviewedAppIds = new Set();
    const interviewedCompanyRolePairs = new Set();

    activeInterviews.forEach((interview) => {
      if (interview.application_id) {
        interviewedAppIds.add(interview.application_id);
      }
      const key = `${(interview.company || "").trim().toLowerCase()}::${(
        interview.role || ""
      )
        .trim()
        .toLowerCase()}`;
      interviewedCompanyRolePairs.add(key);
    });

    let reachedInterview = 0;
    let responded = 0;

    filteredApplications.forEach((app) => {
      const pairKey = `${(app.company || "").trim().toLowerCase()}::${(
        app.role || ""
      )
        .trim()
        .toLowerCase()}`;
      const hasLinkedInterview =
        interviewedAppIds.has(app.id) ||
        interviewedCompanyRolePairs.has(pairKey);

      const hasInterviewStatus =
        app.status === "Interview" || app.status === "Offer";

      if (hasLinkedInterview || hasInterviewStatus) {
        reachedInterview += 1;
      }

      if (
        app.status === "Interview" ||
        app.status === "Offer" ||
        app.status === "Rejected" ||
        hasLinkedInterview
      ) {
        responded += 1;
      }
    });

    return {
      applicationsWithInterviewCount: reachedInterview,
      totalResponses: responded,
    };
  }, [filteredApplications, activeInterviews]);

  const interviewRate =
    totalApplications > 0
      ? ((applicationsWithInterviewCount / totalApplications) * 100).toFixed(1)
      : "0.0";

  const offerRate =
    totalApplications > 0
      ? ((totalOffers / totalApplications) * 100).toFixed(1)
      : "0.0";

  const responseRate =
    totalApplications > 0
      ? ((totalResponses / totalApplications) * 100).toFixed(1)
      : "0.0";

  const visibleActivity = useMemo(() => {
    const countByMonth = new Map();
    filteredApplications.forEach((app) => {
      const key = getMonthKey(getDateKey(app.applied_on, app.created_at));
      if (key) {
        countByMonth.set(key, (countByMonth.get(key) || 0) + 1);
      }
    });

    return monthBuckets.map((bucket) => ({
      ...bucket,
      applications: countByMonth.get(bucket.key) || 0,
    }));
  }, [filteredApplications, monthBuckets]);

  const statusData = useMemo(() => {
    const counts = new Map();
    filteredApplications.forEach((app) => {
      const key = app.status || "Applied";
      counts.set(key, (counts.get(key) || 0) + 1);
    });

    return STATUS_META.map((meta) => ({
      name: meta.name,
      value: counts.get(meta.name) || 0,
      color: meta.color,
    }));
  }, [filteredApplications]);

  const nonZeroStatusData = useMemo(
    () => statusData.filter((item) => item.value > 0),
    [statusData]
  );

  const jobTypeData = useMemo(() => {
    const counts = new Map();
    filteredApplications.forEach((app) => {
      const label = (app.job_type || "").trim() || "Unspecified";
      counts.set(label, (counts.get(label) || 0) + 1);
    });

    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, value], index) => ({
        name,
        value,
        color: JOB_TYPE_COLORS[index % JOB_TYPE_COLORS.length],
      }));
  }, [filteredApplications]);

  const companyRows = useMemo(() => {
    const map = new Map();

    const ensureEntry = (companyName) => {
      const trimmed = (companyName || "").trim() || "Unknown";
      const key = trimmed.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          company: trimmed,
          applications: 0,
          interviews: 0,
          offers: 0,
        });
      }
      return map.get(key);
    };

    filteredApplications.forEach((app) => {
      const entry = ensureEntry(app.company);
      entry.applications += 1;
      if (app.status === "Offer") {
        entry.offers += 1;
      }
    });

    activeInterviews.forEach((interview) => {
      const entry = ensureEntry(interview.company);
      entry.interviews += 1;
    });

    return Array.from(map.values())
      .map((row) => ({
        ...row,
        conversionRate:
          row.applications > 0
            ? ((row.offers / row.applications) * 100).toFixed(1)
            : "0.0",
      }))
      .sort(
        (a, b) =>
          b.applications - a.applications ||
          b.interviews - a.interviews ||
          b.offers - a.offers
      );
  }, [filteredApplications, activeInterviews]);

  const stats = [
    {
      title: "Total Applications",
      value: totalApplications,
      icon: FileText,
      color: "blue",
    },
    {
      title: "Interview Rate",
      value: `${interviewRate}%`,
      icon: Users,
      color: "orange",
    },
    {
      title: "Offer Rate",
      value: `${offerRate}%`,
      icon: Award,
      color: "green",
    },
    {
      title: "Response Rate",
      value: `${responseRate}%`,
      icon: TrendingUp,
      color: "red",
    },
  ];

  return (
    <div className="analytics-page">
      {/* Page Heading */}
      <section className="analytics-page-heading">
        <div>
          <h1>Analytics</h1>
          <p>
            Track your job search progress, application trends and conversion
            insights.
          </p>
        </div>

        <div className="analytics-date-filter">
          <CalendarDays size={18} />
          <select
            value={dateRange}
            onChange={(event) => setDateRange(event.target.value)}
            aria-label="Select analytics date range"
          >
            <option>Last 3 Months</option>
            <option>Last 6 Months</option>
            <option>Last 12 Months</option>
          </select>
        </div>
      </section>

      {loadError && (
        <div className="analytics-error-banner" role="alert">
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
        <div className="analytics-loading">
          <LoaderCircle className="settings-spinner" size={30} />
          <span>Loading your analytics...</span>
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <section className="analytics-stats-grid">
            {stats.map((stat) => {
              const Icon = stat.icon;

              return (
                <article
                  className={`analytics-stat-card analytics-stat-${stat.color}`}
                  key={stat.title}
                >
                  <div className="analytics-stat-icon">
                    <Icon size={27} />
                  </div>

                  <div>
                    <h3>{stat.title}</h3>
                    <strong>{stat.value}</strong>
                  </div>
                </article>
              );
            })}
          </section>

          {/* Charts Row */}
          <section className="analytics-charts-grid">
            {/* Monthly Activity */}
            <article className="analytics-panel analytics-activity-panel">
              <div className="analytics-panel-heading">
                <div>
                  <ChartColumnIncreasing size={21} />
                  <h2>Monthly Application Activity</h2>
                </div>
              </div>

              <div className="analytics-bar-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={visibleActivity}
                    margin={{ top: 12, right: 10, left: -15, bottom: 2 }}
                  >
                    <CartesianGrid
                      stroke="#e9edf4"
                      vertical={false}
                      strokeDasharray="3 3"
                    />
                    <XAxis
                      dataKey="month"
                      tick={{ fill: "#718096", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: "#718096", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={chartTooltipStyle}
                      cursor={{ fill: "#f3f6fc" }}
                    />
                    <Bar
                      dataKey="applications"
                      name="Applications"
                      fill="#3478f6"
                      radius={[5, 5, 0, 0]}
                      maxBarSize={55}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </article>

            {/* Status Breakdown */}
            <article className="analytics-panel">
              <div className="analytics-panel-heading">
                <div>
                  <CalendarDays size={21} />
                  <h2>Application Status Breakdown</h2>
                </div>
              </div>

              {totalApplications === 0 ? (
                <div className="analytics-empty-state">
                  No applications recorded in {dateRange.toLowerCase()}.
                </div>
              ) : (
                <div className="analytics-pie-layout">
                  <div className="analytics-donut-chart">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={nonZeroStatusData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius="58%"
                          outerRadius="88%"
                          paddingAngle={2}
                          stroke="none"
                        >
                          {nonZeroStatusData.map((item) => (
                            <Cell key={item.name} fill={item.color} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={chartTooltipStyle} />
                      </PieChart>
                    </ResponsiveContainer>

                    <div className="analytics-donut-center">
                      <strong>{totalApplications}</strong>
                      <span>Applications</span>
                    </div>
                  </div>

                  <div className="analytics-chart-legend">
                    {statusData.map((item) => {
                      const pct =
                        totalApplications > 0
                          ? ((item.value / totalApplications) * 100).toFixed(1)
                          : "0.0";
                      return (
                        <div className="analytics-legend-row" key={item.name}>
                          <span
                            className="analytics-legend-dot"
                            style={{ background: item.color }}
                          ></span>
                          <span className="analytics-legend-name">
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

          {/* Conversion and Job Type */}
          <section className="analytics-charts-grid">
            <article className="analytics-panel analytics-conversion-panel">
              <div className="analytics-panel-heading">
                <div>
                  <BriefcaseBusiness size={21} />
                  <h2>Interview Conversion Overview</h2>
                </div>
              </div>

              <div className="analytics-conversion-flow">
                <div className="analytics-conversion-card conversion-blue">
                  <FileText size={25} />
                  <strong>{totalApplications}</strong>
                  <span>Applications</span>
                  <small>{totalResponses} responses ({responseRate}%)</small>
                </div>

                <div className="analytics-conversion-arrow">→</div>

                <div className="analytics-conversion-card conversion-orange">
                  <Users size={25} />
                  <strong>{totalInterviews}</strong>
                  <span>Interviews</span>
                  <small>{interviewRate}% app conversion</small>
                </div>

                <div className="analytics-conversion-arrow">→</div>

                <div className="analytics-conversion-card conversion-green">
                  <Award size={25} />
                  <strong>{totalOffers}</strong>
                  <span>Offers</span>
                  <small>{offerRate}% of applications</small>
                </div>
              </div>
            </article>

            {/* Job Type */}
            <article className="analytics-panel">
              <div className="analytics-panel-heading">
                <div>
                  <BriefcaseBusiness size={21} />
                  <h2>Applications by Job Type</h2>
                </div>
              </div>

              {totalApplications === 0 ? (
                <div className="analytics-empty-state">
                  Add applications with job types to view this breakdown.
                </div>
              ) : (
                <div className="analytics-pie-layout analytics-jobtype-layout">
                  <div className="analytics-jobtype-chart">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={jobTypeData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          outerRadius="88%"
                          paddingAngle={1}
                          stroke="none"
                          label={({ percent }) =>
                            `${(percent * 100).toFixed(1)}%`
                          }
                          labelLine={false}
                        >
                          {jobTypeData.map((item) => (
                            <Cell key={item.name} fill={item.color} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={chartTooltipStyle} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="analytics-chart-legend">
                    {jobTypeData.map((item) => (
                      <div className="analytics-legend-row" key={item.name}>
                        <span
                          className="analytics-legend-dot"
                          style={{ background: item.color }}
                        ></span>
                        <span className="analytics-legend-name">
                          {item.name}
                        </span>
                        <strong>
                          {item.value} (
                          {((item.value / totalApplications) * 100).toFixed(1)}
                          %)
                        </strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </article>
          </section>

          {/* Company Statistics */}
          <section className="analytics-panel analytics-company-panel">
            <div className="analytics-panel-heading">
              <div>
                <Building2 size={21} />
                <h2>Company-wise Application Statistics</h2>
              </div>
              <span className="analytics-company-note">
                {companyRows.length}{" "}
                {companyRows.length === 1 ? "company" : "companies"}
              </span>
            </div>

            <div className="analytics-table-wrapper">
              <table className="analytics-company-table">
                <thead>
                  <tr>
                    <th>Company</th>
                    <th>Applications</th>
                    <th>Interviews</th>
                    <th>Offers</th>
                    <th>Conversion Rate</th>
                  </tr>
                </thead>

                <tbody>
                  {companyRows.map((company) => (
                    <tr key={company.company}>
                      <td>
                        <div className="analytics-company-name">
                          <span className="analytics-company-avatar">
                            {company.company.charAt(0).toUpperCase()}
                          </span>
                          <strong>{company.company}</strong>
                        </div>
                      </td>
                      <td>{company.applications}</td>
                      <td>{company.interviews}</td>
                      <td>{company.offers}</td>
                      <td>
                        <span
                          className={`analytics-conversion-badge ${
                            Number(company.conversionRate) > 0
                              ? "positive"
                              : "zero"
                          }`}
                        >
                          {company.conversionRate}%
                        </span>
                      </td>
                    </tr>
                  ))}

                  {companyRows.length === 0 && (
                    <tr>
                      <td colSpan="5" className="analytics-empty-cell">
                        No company statistics available for{" "}
                        {dateRange.toLowerCase()}.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

export default Analytics;
