
import { useMemo, useState } from "react";
import {
  BriefcaseBusiness,
  CalendarDays,
  Award,
  XCircle,
  Search,
  Clock3,
  CheckCircle2,
  RefreshCw,
  Layers3,
  ChevronRight,
  X,
  Mail,
  Zap,
  CircleHelp,
} from "lucide-react";
import CompanyLogo from "../components/CompanyLogo";
const initialApplications = [
  {
    id: 1,
    company: "Google",
    domain: "google.com",
    role: "Frontend Developer",
    status: "Interview",
    appliedOn: "2026-12-05",
    nextStep: "Interview: 15 Dec 2026",
    updated: "2 hours ago",
    source: "Gmail (AI)",
  },
  {
    id: 2,
    company: "Infosys",
    domain: "infosys.com",
    role: "React Developer Intern",
    status: "Applied",
    appliedOn: "2026-12-03",
    nextStep: "Awaiting response",
    updated: "5 hours ago",
    source: "Gmail (AI)",
  },
  {
    id: 3,
    company: "TCS",
    domain: "https://www.tcs.com/",
    role: "Web Developer",
    status: "Rejected",
    appliedOn: "2026-11-28",
    nextStep: "Application closed",
    updated: "1 day ago",
    source: "Gmail (AI)",
  },
  {
    id: 4,
    company: "Microsoft",
    domain: "microsoft.com",
    role: "Software Engineer (Fresher)",
    status: "Applied",
    appliedOn: "2026-11-26",
    nextStep: "Awaiting response",
    updated: "1 day ago",
    source: "Gmail (AI)",
  },
  {
    id: 5,
    company: "Amazon",
    domain: "amazon.jobs",
    role: "SDE Intern",
    status: "Offer",
    appliedOn: "2026-11-20",
    nextStep: "Offer received",
    updated: "2 days ago",
    source: "Gmail (AI)",
  },
  {
    id: 6,
    company: "Flipkart",
    domain: "flipkart.com",
    role: "Frontend Developer",
    status: "Applied",
    appliedOn: "2026-11-18",
    nextStep: "Awaiting response",
    updated: "2 days ago",
    source: "Gmail (AI)",
  },
  {
    id: 7,
    company: "Adobe",
    domain: "adobe.com",
    role: "UI Developer",
    status: "Interview",
    appliedOn: "2026-11-14",
    nextStep: "Interview: 20 Nov 2026",
    updated: "3 days ago",
    source: "Gmail (AI)",
  },
  {
    id: 8,
    company: "Zoho",
    domain: "zoho.com",
    role: "React Developer",
    status: "Rejected",
    appliedOn: "2026-11-10",
    nextStep: "Application closed",
    updated: "3 days ago",
    source: "Gmail (AI)",
  },
];

const statusOptions = ["All Status", "Applied", "Interview", "Offer", "Rejected"];



function Applications() {
  const [applications] = useState(initialApplications);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All Status");
  const [companyFilter, setCompanyFilter] = useState("All Companies");
  const [sortOrder, setSortOrder] = useState("latest");
  const [activeTab, setActiveTab] = useState("All Applications");
  const [selectedApplication, setSelectedApplication] = useState(null);

  const totalApplications = applications.length;
  const interviewCount = applications.filter(
    (item) => item.status === "Interview"
  ).length;
  const offerCount = applications.filter(
    (item) => item.status === "Offer"
  ).length;
  const rejectedCount = applications.filter(
    (item) => item.status === "Rejected"
  ).length;
  const appliedCount = applications.filter(
    (item) => item.status === "Applied"
  ).length;

  const companies = [...new Set(applications.map((item) => item.company))];

  const filteredApplications = useMemo(() => {
    let result = [...applications];

    if (search.trim()) {
      const query = search.toLowerCase();
      result = result.filter(
        (item) =>
          item.company.toLowerCase().includes(query) ||
          item.role.toLowerCase().includes(query)
      );
    }

    const selectedStatus =
      activeTab === "All Applications" ? statusFilter : activeTab;

    if (selectedStatus !== "All Status") {
      result = result.filter((item) => item.status === selectedStatus);
    }

    if (companyFilter !== "All Companies") {
      result = result.filter((item) => item.company === companyFilter);
    }

    result.sort((a, b) => {
      const comparison =
        new Date(a.appliedOn) - new Date(b.appliedOn);
      return sortOrder === "latest" ? -comparison : comparison;
    });

    return result;
  }, [applications, search, statusFilter, companyFilter, sortOrder, activeTab]);

  function formatDate(date) {
    if (!date) return "—";

    return new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  function getNextStepIcon(status) {
    if (status === "Interview") return CalendarDays;
    if (status === "Offer") return CheckCircle2;
    if (status === "Rejected") return XCircle;
    return Clock3;
  }

  function changeTab(tab) {
    setActiveTab(tab);
    setStatusFilter("All Status");
  }

  return (
    <div className="applications-page auto-applications-page">
      <section className="auto-applications-heading">
        <div>
          <div className="auto-title-row">
            <h1>My Applications</h1>
            <span className="automatic-tracking-badge">
              <Zap size={14} fill="currentColor" />
              Automatic Tracking
            </span>
          </div>
          <p>
            Your job applications are detected and updated automatically
            from your Gmail.
          </p>
        </div>
      </section>

      {/* Gmail synchronization panel */}
      <section className="gmail-sync-panel">
        <div className="gmail-sync-brand">
          <div className="gmail-icon">
            <Mail size={25} />
          </div>
          <div>
            <h3>Gmail Synchronization</h3>
            <p>
              Connect Gmail to automatically detect and update job applications.
            </p>
          </div>
        </div>

        <div className="gmail-sync-status">
          <span className="sync-status-dot pending" />
          Not connected
        </div>

        <div className="gmail-sync-divider" />

        <div className="gmail-sync-info">
          <div className="sync-info-icon">
            <RefreshCw size={21} />
          </div>
          <div>
            <span>Last Sync</span>
            <strong>Not synced yet</strong>
          </div>
        </div>

        <div className="gmail-sync-divider" />

        <div className="gmail-sync-info">
          <div className="sync-info-icon">
            <Layers3 size={21} />
          </div>
          <div>
            <span>Emails Processed</span>
            <strong>0</strong>
          </div>
        </div>
      </section>

      {/* Summary cards */}
      <section className="application-summary-grid">
        <article className="application-summary-card summary-blue">
          <div className="summary-icon">
            <BriefcaseBusiness size={23} />
          </div>
          <div>
            <h3>Total Applications</h3>
            <strong>{totalApplications}</strong>
          </div>
        </article>

        <article className="application-summary-card summary-orange">
          <div className="summary-icon">
            <CalendarDays size={23} />
          </div>
          <div>
            <h3>Interviews</h3>
            <strong>{interviewCount}</strong>
          </div>
        </article>

        <article className="application-summary-card summary-green">
          <div className="summary-icon">
            <Award size={23} />
          </div>
          <div>
            <h3>Offers</h3>
            <strong>{offerCount}</strong>
          </div>
        </article>

        <article className="application-summary-card summary-red">
          <div className="summary-icon">
            <XCircle size={23} />
          </div>
          <div>
            <h3>Rejected</h3>
            <strong>{rejectedCount}</strong>
          </div>
        </article>
      </section>

      {/* Status tabs */}
      <section className="auto-applications-panel">
        <div className="application-status-tabs">
          {[
            { label: "All Applications", count: totalApplications, icon: BriefcaseBusiness },
            { label: "Applied", count: appliedCount, icon: Clock3 },
            { label: "Interview", count: interviewCount, icon: CalendarDays },
            { label: "Offer", count: offerCount, icon: Award },
            { label: "Rejected", count: rejectedCount, icon: XCircle },
          ].map((tab) => {
            const TabIcon = tab.icon;

            return (
              <button
                key={tab.label}
                className={activeTab === tab.label ? "active" : ""}
                onClick={() => changeTab(tab.label)}
              >
                <TabIcon size={16} />
                {tab.label} ({tab.count})
              </button>
            );
          })}
        </div>

        {/* Search and filters */}
        <div className="auto-applications-toolbar">
          <div className="applications-search">
            <Search size={19} />
            <input
              type="search"
              placeholder="Search by company or job role..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <select
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value);
              setActiveTab("All Applications");
            }}
            aria-label="Filter by status"
          >
            {statusOptions.map((status) => (
              <option key={status}>{status}</option>
            ))}
          </select>

          <select
            value={companyFilter}
            onChange={(event) => setCompanyFilter(event.target.value)}
            aria-label="Filter by company"
          >
            <option>All Companies</option>
            {companies.map((company) => (
              <option key={company}>{company}</option>
            ))}
          </select>

          <select
            value={sortOrder}
            onChange={(event) => setSortOrder(event.target.value)}
            aria-label="Sort applications"
          >
            <option value="latest">Sort: Latest</option>
            <option value="oldest">Sort: Oldest</option>
          </select>

          <span className="ai-detected-label">
            <Zap size={14} />
            AI Detected
          </span>
        </div>

        {/* Applications table */}
        <div className="applications-table-scroll">
          <table className="management-table auto-applications-table">
            <thead>
              <tr>
                <th>Company</th>
                <th>Job Role</th>
                <th>Status</th>
                <th>Applied On</th>
                <th>Next Step</th>
                <th>Source</th>
                <th>Updated</th>
                <th />
              </tr>
            </thead>

            <tbody>
              {filteredApplications.map((application) => {
                const NextIcon = getNextStepIcon(application.status);

                return (
                  <tr
                    key={application.id}
                    className="auto-application-row"
                    onClick={() => setSelectedApplication(application)}
                    tabIndex={0}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        setSelectedApplication(application);
                      }
                    }}
                  >
                    <td>
                      <div className="application-company-cell">
                        <CompanyLogo
  companyName={application.company}
  companyId={application.company_id}
  domain={application.domain}
/>
                        <strong>{application.company}</strong>
                      </div>
                    </td>

                    <td>{application.role}</td>

                    <td>
                      <span
                        className={`application-status ${application.status.toLowerCase()}`}
                      >
                        {application.status}
                      </span>
                    </td>

                    <td>{formatDate(application.appliedOn)}</td>

                    <td>
                      <div className="application-next-step">
                        <NextIcon size={15} />
                        <span>{application.nextStep}</span>
                      </div>
                    </td>

                    <td>
                      <span className="application-source">
                        <Mail size={15} />
                        {application.source}
                      </span>
                    </td>

                    <td className="application-updated">
                      {application.updated}
                    </td>

                    <td>
                      <ChevronRight size={19} className="application-row-arrow" />
                    </td>
                  </tr>
                );
              })}

              {filteredApplications.length === 0 && (
                <tr>
                  <td colSpan="8" className="applications-empty">
                    No applications found. Try changing your search or filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="auto-applications-footer">
          <span>
            Showing {filteredApplications.length} of {totalApplications} applications
          </span>
          <span>
            <CircleHelp size={14} />
            Applications are updated automatically when new emails are detected.
          </span>
        </div>
      </section>

      {/* Application details */}
      {selectedApplication && (
        <div
          className="application-modal-overlay"
          onClick={() => setSelectedApplication(null)}
        >
          <div
            className="application-modal auto-application-details-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="application-modal-heading">
              <div>
                <h2>Application Details</h2>
                <p>Information detected from your email.</p>
              </div>
              <button
                onClick={() => setSelectedApplication(null)}
                aria-label="Close details"
              >
                <X size={20} />
              </button>
            </div>

            <div className="application-details-company">
              
  <CompanyLogo
  companyName={selectedApplication.company}
  companyId={selectedApplication.company_id}
  domain={selectedApplication.domain}
/>
              <div>
                <h3>{selectedApplication.company}</h3>
                <p>{selectedApplication.role}</p>
              </div>
            </div>

            <div className="application-details">
              <div>
                <span>Application Status</span>
                <strong>{selectedApplication.status}</strong>
              </div>
              <div>
                <span>Applied On</span>
                <strong>{formatDate(selectedApplication.appliedOn)}</strong>
              </div>
              <div>
                <span>Next Step</span>
                <strong>{selectedApplication.nextStep}</strong>
              </div>
              <div>
                <span>Detected Through</span>
                <strong>{selectedApplication.source}</strong>
              </div>
              <div>
                <span>Last Updated</span>
                <strong>{selectedApplication.updated}</strong>
              </div>
            </div>

            <div className="application-ai-note">
              <Zap size={17} />
              <p>
                ApplyTrack will update this application when it detects
                relevant new emails.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Applications;
