
import {
  BriefcaseBusiness,
  CalendarDays,
  Award,
  XCircle,
  ArrowUpRight,
  ArrowDownRight,
  ArrowRight,
  Plus,
  Clock3,
  FileText,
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

function Dashboard() {
  const stats = [
    {
      title: "Total Applications",
      value: 24,
      change: "+20%",
      positive: true,
      icon: BriefcaseBusiness,
      color: "blue",
    },
    {
      title: "Interviews",
      value: 6,
      change: "+50%",
      positive: true,
      icon: CalendarDays,
      color: "orange",
    },
    {
      title: "Offers",
      value: 2,
      change: "+100%",
      positive: true,
      icon: Award,
      color: "green",
    },
    {
      title: "Rejected",
      value: 4,
      change: "-33%",
      positive: false,
      icon: XCircle,
      color: "red",
    },
  ];

  const monthlyData = [
    { month: "Jan", applications: 4 },
    { month: "Feb", applications: 6 },
    { month: "Mar", applications: 8 },
    { month: "Apr", applications: 6 },
    { month: "May", applications: 10 },
    { month: "Jun", applications: 9 },
    { month: "Jul", applications: 12 },
    { month: "Aug", applications: 17 },
    { month: "Sep", applications: 10 },
    { month: "Oct", applications: 12 },
    { month: "Nov", applications: 8 },
    { month: "Dec", applications: 12 },
  ];

  const statusData = [
    { name: "Applied", value: 12, color: "#3478f6" },
    { name: "Interview", value: 6, color: "#20b981" },
    { name: "Offer", value: 2, color: "#f5a623" },
    { name: "Rejected", value: 4, color: "#f16b75" },
  ];

  const applications = [
    {
      company: "Google",
      position: "Frontend Developer",
      status: "Interview",
      date: "05 Dec 2026",
      initial: "G",
      color: "google",
    },
    {
      company: "Infosys",
      position: "React Developer Intern",
      status: "Applied",
      date: "03 Dec 2026",
      initial: "I",
      color: "infosys",
    },
    {
      company: "TCS",
      position: "Web Developer",
      status: "Rejected",
      date: "28 Nov 2026",
      initial: "T",
      color: "tcs",
    },
    {
      company: "Microsoft",
      position: "Software Engineer (Fresher)",
      status: "Applied",
      date: "26 Nov 2026",
      initial: "M",
      color: "microsoft",
    },
  ];

  const interviews = [
    {
      company: "Infosys",
      position: "React Developer Intern",
      date: "12 Dec 2026",
      time: "11:00 AM",
      initial: "I",
      color: "infosys",
    },
    {
      company: "Google",
      position: "Frontend Developer",
      date: "15 Dec 2026",
      time: "02:00 PM",
      initial: "G",
      color: "google",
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
            Welcome back, Ankit Kumar 
          </h1>
          <p>
            Track your applications, prepare for interviews, and move closer
            to your next job.
          </p>
        </div>

        <div className="dashboard-date">
          <CalendarDays size={15} />
          <span>{formattedDate}</span>
        </div>
      </section>

      {/* Statistics */}
      <section className="dashboard-stats">
        {stats.map((stat) => {
          const Icon = stat.icon;
          const ChangeIcon = stat.positive ? ArrowUpRight : ArrowDownRight;

          return (
            <article className="dashboard-stat-card" key={stat.title}>
              <div className={`stat-icon ${stat.color}`}>
                <Icon size={21} />
              </div>

              <div className="stat-card-info">
                <p>{stat.title}</p>
                <h2>{stat.value}</h2>
              </div>

              <div className={`stat-change ${stat.positive ? "positive" : "negative"}`}>
                <ChangeIcon size={14} />
                <span>{stat.change}</span>
                <small>vs. last month</small>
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
                <BriefcaseBusiness size={18} />
              </div>
              <div>
                <h3>Application Activity</h3>
                <p>Monthly job applications</p>
              </div>
            </div>

            <select defaultValue="year">
              <option value="year">This Year</option>
              <option value="last-year">Last Year</option>
            </select>
          </div>

          <div className="activity-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={monthlyData}
                margin={{ top: 8, right: 5, left: -18, bottom: 0 }}
              >
                <CartesianGrid
                  stroke="#edf0f5"
                  vertical={false}
                />

                <XAxis
                  dataKey="month"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#7d899b", fontSize: 10 }}
                  interval={0}
                />

                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#7d899b", fontSize: 10 }}
                  domain={[0, 20]}
                  ticks={[0, 5, 10, 15, 20]}
                />

                <Tooltip
                  cursor={{ fill: "#f4f7fc" }}
                  contentStyle={{
                    border: "1px solid #e8edf5",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />

                <Bar
                  dataKey="applications"
                  fill="#4388ed"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={27}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        {/* Application Status */}
        <article className="dashboard-panel status-panel">
          <div className="panel-heading">
            <div className="panel-title-with-icon">
              <div className="panel-heading-icon">
                <ChartNoAxesColumnIncreasingIcon />
              </div>
              <div>
                <h3>Application Status</h3>
                <p>Overview of your applications</p>
              </div>
            </div>
          </div>

          <div className="status-content">
            <div className="status-chart">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={70}
                    paddingAngle={3}
                    stroke="none"
                  >
                    {statusData.map((item) => (
                      <Cell key={item.name} fill={item.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>

              <div className="status-chart-center">
                <strong>24</strong>
                <span>Applications</span>
              </div>
            </div>

            <div className="status-legend">
              {statusData.map((item) => (
                <div className="status-legend-item" key={item.name}>
                  <span>
                    <i style={{ background: item.color }}></i>
                    {item.name}
                  </span>
                  <strong>
                    {item.value} ({Math.round((item.value / 24) * 100)}%)
                  </strong>
                </div>
              ))}
            </div>
          </div>
        </article>
      </section>

      {/* Recent Applications and Interviews */}
      <section className="dashboard-bottom-grid">

        {/* Recent Applications */}
        <article className="dashboard-panel applications-panel">
          <div className="panel-heading">
            <div className="panel-title-with-icon">
              <div className="panel-heading-icon">
                <FileText size={18} />
              </div>
              <div>
                <h3>Recent Applications</h3>
                <p>Your latest job applications</p>
              </div>
            </div>

            <button className="view-all-btn">
              View All <ArrowRight size={14} />
            </button>
          </div>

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
                {applications.map((application) => (
                  <tr key={application.company}>
                    <td>
                      <div className="company-cell">
                        <div className={`company-avatar ${application.color}`}>
                          {application.initial}
                        </div>
                        <strong>{application.company}</strong>
                      </div>
                    </td>

                    <td>{application.position}</td>

                    <td>
                      <span
                        className={`application-status ${application.status.toLowerCase()}`}
                      >
                        {application.status}
                      </span>
                    </td>

                    <td>{application.date}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>

        {/* Upcoming Interviews */}
        <article className="dashboard-panel interviews-panel">
          <div className="panel-heading">
            <div className="panel-title-with-icon">
              <div className="panel-heading-icon">
                <CalendarDays size={18} />
              </div>
              <div>
                <h3>Upcoming Interviews</h3>
                <p>Your scheduled interviews</p>
              </div>
            </div>

            <button className="view-all-btn">
              View All <ArrowRight size={14} />
            </button>
          </div>

          <div className="interview-list">
            {interviews.map((interview) => (
              <div className="interview-item" key={interview.company}>
                <div className={`company-avatar interview-avatar ${interview.color}`}>
                  {interview.initial}
                </div>

                <div className="interview-details">
                  <strong>{interview.company}</strong>
                  <span>{interview.position}</span>
                </div>

                <div className="interview-schedule">
                  <span>
                    <CalendarDays size={13} />
                    {interview.date}
                  </span>
                  <span>
                    <Clock3 size={13} />
                    {interview.time}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </article>

      </section>
    </div>
  );
}

function ChartNoAxesColumnIncreasingIcon() {
  return <ArrowUpRight size={18} />;
}

export default Dashboard;
