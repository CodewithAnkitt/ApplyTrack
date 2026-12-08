
import { useMemo, useState } from "react";
import {
  BriefcaseBusiness,
  CalendarDays,
  Award,
  XCircle,
  Search,
  Plus,
  Eye,
  Pencil,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  CheckCircle2,
  X,
} from "lucide-react";

const initialApplications = [
  {
    id: 1,
    company: "Google",
    role: "Frontend Developer",
    status: "Interview",
    appliedOn: "2026-12-05",
    nextStep: "Interview: 15 Dec 2026",
  },
  {
    id: 2,
    company: "Infosys",
    role: "React Developer Intern",
    status: "Applied",
    appliedOn: "2026-12-03",
    nextStep: "Awaiting response",
  },
  {
    id: 3,
    company: "TCS",
    role: "Web Developer",
    status: "Rejected",
    appliedOn: "2026-11-28",
    nextStep: "Application closed",
  },
  {
    id: 4,
    company: "Microsoft",
    role: "Software Engineer (Fresher)",
    status: "Applied",
    appliedOn: "2026-11-26",
    nextStep: "Awaiting response",
  },
  {
    id: 5,
    company: "Amazon",
    role: "SDE Intern",
    status: "Offer",
    appliedOn: "2026-11-20",
    nextStep: "Offer received",
  },
  {
    id: 6,
    company: "Flipkart",
    role: "Frontend Developer",
    status: "Applied",
    appliedOn: "2026-11-18",
    nextStep: "Awaiting response",
  },
  {
    id: 7,
    company: "Adobe",
    role: "UI Developer",
    status: "Interview",
    appliedOn: "2026-11-14",
    nextStep: "Interview: 20 Nov 2026",
  },
  {
    id: 8,
    company: "Zoho",
    role: "React Developer",
    status: "Rejected",
    appliedOn: "2026-11-10",
    nextStep: "Application closed",
  },
];

function Applications() {
  const [applications, setApplications] = useState(initialApplications);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All Status");
  const [companyFilter, setCompanyFilter] = useState("All Companies");
  const [sortOrder, setSortOrder] = useState("latest");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState([]);
  const [modalMode, setModalMode] = useState(null);
  const [selectedApplication, setSelectedApplication] = useState(null);

  const [form, setForm] = useState({
    company: "",
    role: "",
    status: "Applied",
    appliedOn: new Date().toISOString().slice(0, 10),
    nextStep: "Awaiting response",
  });

  const itemsPerPage = 8;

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

    if (statusFilter !== "All Status") {
      result = result.filter((item) => item.status === statusFilter);
    }

    if (companyFilter !== "All Companies") {
      result = result.filter((item) => item.company === companyFilter);
    }

    result.sort((a, b) => {
      const comparison = new Date(a.appliedOn) - new Date(b.appliedOn);
      return sortOrder === "latest" ? -comparison : comparison;
    });

    return result;
  }, [applications, search, statusFilter, companyFilter, sortOrder]);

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

  const totalPages = Math.max(
    1,
    Math.ceil(filteredApplications.length / itemsPerPage)
  );

  const visibleApplications = filteredApplications.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const companies = [...new Set(applications.map((item) => item.company))];

  function formatDate(date) {
    if (!date) return "—";

    return new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  function openAddModal() {
    setForm({
      company: "",
      role: "",
      status: "Applied",
      appliedOn: new Date().toISOString().slice(0, 10),
      nextStep: "Awaiting response",
    });
    setSelectedApplication(null);
    setModalMode("add");
  }

  function openEditModal(application) {
    setSelectedApplication(application);
    setForm({
      company: application.company,
      role: application.role,
      status: application.status,
      appliedOn: application.appliedOn,
      nextStep: application.nextStep,
    });
    setModalMode("edit");
  }

  function openViewModal(application) {
    setSelectedApplication(application);
    setModalMode("view");
  }

  function closeModal() {
    setModalMode(null);
    setSelectedApplication(null);
  }

  function handleFormChange(event) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  function handleSubmit(event) {
    event.preventDefault();

    if (modalMode === "edit" && selectedApplication) {
      setApplications((previous) =>
        previous.map((item) =>
          item.id === selectedApplication.id
            ? { ...item, ...form }
            : item
        )
      );
    } else {
      const newApplication = {
        id: Date.now(),
        ...form,
      };

      setApplications((previous) => [newApplication, ...previous]);
      setCurrentPage(1);
    }

    closeModal();
  }

  function handleDelete(id) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this application?"
    );

    if (!confirmed) return;

    setApplications((previous) =>
      previous.filter((item) => item.id !== id)
    );

    setSelectedIds((previous) =>
      previous.filter((selectedId) => selectedId !== id)
    );
  }

  function toggleSelect(id) {
    setSelectedIds((previous) =>
      previous.includes(id)
        ? previous.filter((item) => item !== id)
        : [...previous, id]
    );
  }

  function toggleSelectAll() {
    const visibleIds = visibleApplications.map((item) => item.id);
    const allSelected = visibleIds.every((id) =>
      selectedIds.includes(id)
    );

    if (allSelected) {
      setSelectedIds((previous) =>
        previous.filter((id) => !visibleIds.includes(id))
      );
    } else {
      setSelectedIds((previous) =>
        [...new Set([...previous, ...visibleIds])]
      );
    }
  }

  function handleSearchChange(value) {
    setSearch(value);
    setCurrentPage(1);
  }

  function handleStatusChange(value) {
    setStatusFilter(value);
    setCurrentPage(1);
  }

  function handleCompanyChange(value) {
    setCompanyFilter(value);
    setCurrentPage(1);
  }

  function handleSortChange(value) {
    setSortOrder(value);
    setCurrentPage(1);
  }

  function getStatusClass(status) {
    return status.toLowerCase();
  }

  function getCompanyInitial(company) {
    return company.charAt(0).toUpperCase();
  }

  function getNextStepIcon(status) {
    if (status === "Interview") return CalendarDays;
    if (status === "Offer") return CheckCircle2;
    if (status === "Rejected") return XCircle;
    return Clock3;
  }

  return (
    <div className="applications-page">

      {/* Page Heading */}
      <section className="applications-page-heading">
        <div>
          <h1>My Applications</h1>
          <p>
            Track, manage and update all your job applications in one place.
          </p>
        </div>

        <button className="add-application-btn" onClick={openAddModal}>
          <Plus size={18} />
          Add Application
        </button>
      </section>

      {/* Summary Cards */}
      <section className="application-summary-grid">
        <article className="application-summary-card summary-blue">
          <div className="summary-icon">
            <BriefcaseBusiness size={23} />
          </div>
          <div>
            <h3>Total Applications</h3>
            <strong>{totalApplications}</strong>
          </div>
          <span className="summary-change">↑ +20%</span>
        </article>

        <article className="application-summary-card summary-orange">
          <div className="summary-icon">
            <CalendarDays size={23} />
          </div>
          <div>
            <h3>Interviews</h3>
            <strong>{interviewCount}</strong>
          </div>
          <span className="summary-change">↑ +50%</span>
        </article>

        <article className="application-summary-card summary-green">
          <div className="summary-icon">
            <Award size={23} />
          </div>
          <div>
            <h3>Offers</h3>
            <strong>{offerCount}</strong>
          </div>
          <span className="summary-change">↑ +100%</span>
        </article>

        <article className="application-summary-card summary-red">
          <div className="summary-icon">
            <XCircle size={23} />
          </div>
          <div>
            <h3>Rejected</h3>
            <strong>{rejectedCount}</strong>
          </div>
          <span className="summary-change negative">↓ -33%</span>
        </article>
      </section>

      {/* Applications Table Panel */}
      <section className="applications-table-panel">

        {/* Filters */}
        <div className="applications-toolbar">
          <div className="applications-search">
            <Search size={19} />
            <input
              type="search"
              placeholder="Search by company or job role..."
              value={search}
              onChange={(event) => handleSearchChange(event.target.value)}
            />
          </div>

          <select
            value={statusFilter}
            onChange={(event) => handleStatusChange(event.target.value)}
            aria-label="Filter by status"
          >
            <option>All Status</option>
            <option>Applied</option>
            <option>Interview</option>
            <option>Offer</option>
            <option>Rejected</option>
          </select>

          <select
            value={companyFilter}
            onChange={(event) => handleCompanyChange(event.target.value)}
            aria-label="Filter by company"
          >
            <option>All Companies</option>
            {companies.map((company) => (
              <option key={company}>{company}</option>
            ))}
          </select>

          <select
            value={sortOrder}
            onChange={(event) => handleSortChange(event.target.value)}
            aria-label="Sort applications"
          >
            <option value="latest">Sort: Latest</option>
            <option value="oldest">Sort: Oldest</option>
          </select>
        </div>

        {selectedIds.length > 0 && (
          <div className="selected-applications-bar">
            <span>{selectedIds.length} applications selected</span>
            <button
              onClick={() => {
                const confirmed = window.confirm(
                  `Delete ${selectedIds.length} selected applications?`
                );

                if (confirmed) {
                  setApplications((previous) =>
                    previous.filter(
                      (item) => !selectedIds.includes(item.id)
                    )
                  );
                  setSelectedIds([]);
                }
              }}
            >
              <Trash2 size={15} /> Delete selected
            </button>
          </div>
        )}

        {/* Table */}
        <div className="applications-table-scroll">
          <table className="management-table">
            <thead>
              <tr>
                <th>
                  <input
                    type="checkbox"
                    checked={
                      visibleApplications.length > 0 &&
                      visibleApplications.every((item) =>
                        selectedIds.includes(item.id)
                      )
                    }
                    onChange={toggleSelectAll}
                    aria-label="Select all visible applications"
                  />
                </th>
                <th>Company</th>
                <th>Job Role</th>
                <th>Status</th>
                <th>Applied On</th>
                <th>Next Step</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {visibleApplications.map((application) => {
                const NextIcon = getNextStepIcon(application.status);

                return (
                  <tr key={application.id}>
                    <td>
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(application.id)}
                        onChange={() => toggleSelect(application.id)}
                        aria-label={`Select ${application.company}`}
                      />
                    </td>

                    <td>
                      <div className="application-company-cell">
                        <div className={`application-company-logo ${application.company.toLowerCase()}`}>
                          {getCompanyInitial(application.company)}
                        </div>
                        <strong>{application.company}</strong>
                      </div>
                    </td>

                    <td>{application.role}</td>

                    <td>
                      <span
                        className={`application-status ${getStatusClass(application.status)}`}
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
                      <div className="application-row-actions">
                        <button
                          className="action-view"
                          title="View application"
                          onClick={() => openViewModal(application)}
                        >
                          <Eye size={16} />
                        </button>

                        <button
                          className="action-edit"
                          title="Edit application"
                          onClick={() => openEditModal(application)}
                        >
                          <Pencil size={16} />
                        </button>

                        <button
                          className="action-delete"
                          title="Delete application"
                          onClick={() => handleDelete(application.id)}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {visibleApplications.length === 0 && (
                <tr>
                  <td colSpan="7" className="applications-empty">
                    No applications found. Try changing your search or filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="applications-pagination">
          <span>
            Showing{" "}
            {filteredApplications.length === 0
              ? 0
              : (currentPage - 1) * itemsPerPage + 1}
            –
            {Math.min(currentPage * itemsPerPage, filteredApplications.length)}{" "}
            of {filteredApplications.length} applications
          </span>

          <div className="pagination-controls">
            <button
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((page) => page - 1)}
            >
              <ChevronLeft size={15} /> Previous
            </button>

            {Array.from({ length: totalPages }, (_, index) => index + 1).map(
              (page) => (
                <button
                  key={page}
                  className={currentPage === page ? "current-page" : ""}
                  onClick={() => setCurrentPage(page)}
                >
                  {page}
                </button>
              )
            )}

            <button
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage((page) => page + 1)}
            >
              Next <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </section>

      {/* Add / Edit / View Modal */}
      {modalMode && (
        <div className="application-modal-overlay" onClick={closeModal}>
          <div
            className="application-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="application-modal-heading">
              <div>
                <h2>
                  {modalMode === "add"
                    ? "Add New Application"
                    : modalMode === "edit"
                    ? "Edit Application"
                    : "Application Details"}
                </h2>
                <p>
                  {modalMode === "view"
                    ? "Review your application information."
                    : "Enter the details of your job application."}
                </p>
              </div>

              <button onClick={closeModal} aria-label="Close modal">
                <X size={20} />
              </button>
            </div>

            {modalMode === "view" ? (
              <div className="application-details">
                <div>
                  <span>Company</span>
                  <strong>{selectedApplication.company}</strong>
                </div>
                <div>
                  <span>Job Role</span>
                  <strong>{selectedApplication.role}</strong>
                </div>
                <div>
                  <span>Status</span>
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

                <button className="application-submit-btn" onClick={closeModal}>
                  Close
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit}>
                <label htmlFor="application-company">Company Name</label>
                <input
                  id="application-company"
                  name="company"
                  value={form.company}
                  onChange={handleFormChange}
                  placeholder="e.g. Google"
                  required
                />

                <label htmlFor="application-role">Job Role</label>
                <input
                  id="application-role"
                  name="role"
                  value={form.role}
                  onChange={handleFormChange}
                  placeholder="e.g. Frontend Developer"
                  required
                />

                <div className="application-form-row">
                  <div>
                    <label htmlFor="application-status">Application Status</label>
                    <select
                      id="application-status"
                      name="status"
                      value={form.status}
                      onChange={handleFormChange}
                    >
                      <option>Applied</option>
                      <option>Interview</option>
                      <option>Offer</option>
                      <option>Rejected</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="application-date">Applied Date</label>
                    <input
                      id="application-date"
                      name="appliedOn"
                      type="date"
                      value={form.appliedOn}
                      onChange={handleFormChange}
                      required
                    />
                  </div>
                </div>

                <label htmlFor="application-next-step">Next Step</label>
                <input
                  id="application-next-step"
                  name="nextStep"
                  value={form.nextStep}
                  onChange={handleFormChange}
                  placeholder="e.g. Awaiting response"
                />

                <div className="application-modal-actions">
                  <button
                    type="button"
                    className="application-cancel-btn"
                    onClick={closeModal}
                  >
                    Cancel
                  </button>

                  <button type="submit" className="application-submit-btn">
                    {modalMode === "add" ? "Add Application" : "Save Changes"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default Applications;
