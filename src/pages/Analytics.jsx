
import { useMemo, useState } from "react";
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
} from "lucide-react";

const monthlyActivity = [
  { month: "Jul 2026", applications: 6 },
  { month: "Aug 2026", applications: 8 },
  { month: "Sep 2026", applications: 12 },
  { month: "Oct 2026", applications: 10 },
  { month: "Nov 2026", applications: 7 },
  { month: "Dec 2026", applications: 5 },
];

const statusData = [
  { name: "Applied", value: 24, color: "#3478f6" },
  { name: "In Progress", value: 8, color: "#f5ad27" },
  { name: "Interview", value: 6, color: "#2fbd83" },
  { name: "Offer", value: 4, color: "#9561df" },
  { name: "Rejected", value: 6, color: "#ed6873" },
];

const jobTypeData = [
  { name: "Frontend Developer", value: 20, color: "#3478f6" },
  { name: "UI Developer", value: 14, color: "#f5ad27" },
  { name: "Backend Developer", value: 8, color: "#2fbd83" },
  { name: "Other", value: 6, color: "#9561df" },
];

const companyData = [
  { company: "Google", applications: 10, interviews: 3, offers: 1 },
  { company: "Adobe", applications: 8, interviews: 2, offers: 1 },
  { company: "Microsoft", applications: 6, interviews: 2, offers: 1 },
  { company: "Amazon", applications: 5, interviews: 1, offers: 0 },
  { company: "TCS", applications: 4, interviews: 1, offers: 0 },
];

const chartTooltipStyle = {
  border: "1px solid #e5eaf2",
  borderRadius: "8px",
  fontSize: "12px",
};

function Analytics() {
  const [dateRange, setDateRange] = useState("Last 6 Months");

  const totalApplications = statusData.reduce(
    (total, item) => total + item.value,
    0
  );

  const totalInterviews = 12;
  const totalOffers = 4;
  const totalResponses = 18;

  const interviewRate = (
    (totalInterviews / totalApplications) *
    100
  ).toFixed(0);

  const offerRate = (
    (totalOffers / totalApplications) *
    100
  ).toFixed(1);

  const responseRate = (
    (totalResponses / totalApplications) *
    100
  ).toFixed(1);

  const visibleActivity = useMemo(() => {
    if (dateRange === "Last 3 Months") {
      return monthlyActivity.slice(-3);
    }

    if (dateRange === "Last 12 Months") {
      return monthlyActivity;
    }

    return monthlyActivity;
  }, [dateRange]);

  const companyRows = companyData.map((company) => ({
    ...company,
    conversionRate:
      company.applications > 0
        ? ((company.offers / company.applications) * 100).toFixed(1)
        : "0.0",
  }));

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
            Track your job search progress, application trends and conversion insights.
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

          <div className="analytics-pie-layout">
            <div className="analytics-donut-chart">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius="58%"
                    outerRadius="88%"
                    paddingAngle={2}
                    stroke="none"
                  >
                    {statusData.map((item) => (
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
              {statusData.map((item) => (
                <div className="analytics-legend-row" key={item.name}>
                  <span
                    className="analytics-legend-dot"
                    style={{ background: item.color }}
                  ></span>
                  <span className="analytics-legend-name">{item.name}</span>
                  <strong>
                    {item.value} ({((item.value / totalApplications) * 100).toFixed(1)}%)
                  </strong>
                </div>
              ))}
            </div>
          </div>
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
            </div>

            <div className="analytics-conversion-arrow">→</div>

            <div className="analytics-conversion-card conversion-orange">
              <Users size={25} />
              <strong>{totalInterviews}</strong>
              <span>Interviews</span>
              <small>{interviewRate}% of applications</small>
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
                    label={({ percent }) => `${(percent * 100).toFixed(1)}%`}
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
                  <span className="analytics-legend-name">{item.name}</span>
                  <strong>
                    {item.value} ({((item.value / totalApplications) * 100).toFixed(1)}%)
                  </strong>
                </div>
              ))}
            </div>
          </div>
        </article>
      </section>

      {/* Company Statistics */}
      <section className="analytics-panel analytics-company-panel">
        <div className="analytics-panel-heading">
          <div>
            <Building2 size={21} />
            <h2>Company-wise Application Statistics</h2>
          </div>
          <span className="analytics-company-note">Top companies</span>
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
                        {company.company.charAt(0)}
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
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default Analytics;
