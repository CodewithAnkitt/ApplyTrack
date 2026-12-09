
import { useMemo, useState } from "react";
import {
  CalendarDays,
  Clock3,
  CheckCircle2,
  RefreshCw,
  Search,
  Plus,
  Eye,
  Pencil,
  Trash2,
  ChevronLeft,
  ChevronRight,
  X,
  Monitor,
  MapPin,
  Hourglass,
} from "lucide-react";
import CompanyLogo from "../components/CompanyLogo";
const initialInterviews = [
  {
    id: 1,
    company: "Google",
    role: "Frontend Developer",
    round: "Round 1",
    type: "Online",
    date: "2026-12-15",
    time: "10:00",
    status: "Scheduled",
    location: "Google Meet",
  },
  {
    id: 2,
    company: "Adobe",
    role: "UI Developer",
    round: "Technical",
    type: "Online",
    date: "2026-12-20",
    time: "14:00",
    status: "Scheduled",
    location: "Microsoft Teams",
  },
  {
    id: 3,
    company: "Microsoft",
    role: "Software Engineer",
    round: "HR Round",
    type: "Offline",
    date: "2026-12-05",
    time: "11:00",
    status: "Completed",
    location: "Microsoft Office",
  },
  {
    id: 4,
    company: "Infosys",
    role: "React Developer Intern",
    round: "Technical",
    type: "Online",
    date: "2026-12-03",
    time: "16:00",
    status: "Completed",
    location: "Zoom",
  },
  {
    id: 5,
    company: "TCS",
    role: "Web Developer",
    round: "HR Round",
    type: "Online",
    date: "2026-11-28",
    time: "15:00",
    status: "Cancelled",
    location: "Google Meet",
  },
  {
    id: 6,
    company: "Amazon",
    role: "SDE Intern",
    round: "Round 1",
    type: "Online",
    date: "2026-11-25",
    time: "11:00",
    status: "Completed",
    location: "Amazon Chime",
  },
];

function Interviews() {
  const [interviews, setInterviews] = useState(initialInterviews);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All Status");
  const [typeFilter, setTypeFilter] = useState("All Interview Types");
  const [roundFilter, setRoundFilter] = useState("All Rounds");
  const [sortOrder, setSortOrder] = useState("latest");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState([]);
  const [modalMode, setModalMode] = useState(null);
  const [selectedInterview, setSelectedInterview] = useState(null);

  const [form, setForm] = useState({
    company: "",
    role: "",
    round: "Round 1",
    type: "Online",
    date: new Date().toISOString().slice(0, 10),
    time: "10:00",
    status: "Scheduled",
    location: "",
  });

  const itemsPerPage = 8;

  const filteredInterviews = useMemo(() => {
    let result = [...interviews];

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

    if (typeFilter !== "All Interview Types") {
      result = result.filter((item) => item.type === typeFilter);
    }

    if (roundFilter !== "All Rounds") {
      result = result.filter((item) => item.round === roundFilter);
    }

    result.sort((a, b) => {
      const dateA = new Date(`${a.date}T${a.time}`);
      const dateB = new Date(`${b.date}T${b.time}`);

      return sortOrder === "latest" ? dateB - dateA : dateA - dateB;
    });

    return result;
  }, [interviews, search, statusFilter, typeFilter, roundFilter, sortOrder]);

  const upcomingInterviews = interviews
    .filter((item) => item.status === "Scheduled")
    .sort(
      (a, b) =>
        new Date(`${a.date}T${a.time}`) -
        new Date(`${b.date}T${b.time}`)
    )
    .slice(0, 2);

  const totalCount = interviews.length;
  const upcomingCount = interviews.filter(
    (item) => item.status === "Scheduled"
  ).length;
  const completedCount = interviews.filter(
    (item) => item.status === "Completed"
  ).length;
  const rescheduledCount = interviews.filter(
    (item) => item.status === "Rescheduled"
  ).length;

  const totalPages = Math.max(
    1,
    Math.ceil(filteredInterviews.length / itemsPerPage)
  );

  const visibleInterviews = filteredInterviews.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  function formatDate(date) {
    if (!date) return "—";

    return new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  function formatTime(time) {
    if (!time) return "—";

    const [hours, minutes] = time.split(":");
    const date = new Date();
    date.setHours(Number(hours), Number(minutes), 0, 0);

    return date.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function openAddModal() {
    setForm({
      company: "",
      role: "",
      round: "Round 1",
      type: "Online",
      date: new Date().toISOString().slice(0, 10),
      time: "10:00",
      status: "Scheduled",
      location: "",
    });
    setSelectedInterview(null);
    setModalMode("add");
  }

  function openEditModal(interview) {
    setSelectedInterview(interview);
    setForm({ ...interview });
    setModalMode("edit");
  }

  function openViewModal(interview) {
    setSelectedInterview(interview);
    setModalMode("view");
  }

  function closeModal() {
    setModalMode(null);
    setSelectedInterview(null);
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

    if (modalMode === "edit" && selectedInterview) {
      setInterviews((previous) =>
        previous.map((item) =>
          item.id === selectedInterview.id ? { ...item, ...form } : item
        )
      );
    } else {
      setInterviews((previous) => [
        { id: Date.now(), ...form },
        ...previous,
      ]);
      setCurrentPage(1);
    }

    closeModal();
  }

  function handleDelete(id) {
    if (!window.confirm("Are you sure you want to delete this interview?")) {
      return;
    }

    setInterviews((previous) =>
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
    const visibleIds = visibleInterviews.map((item) => item.id);
    const allSelected =
      visibleIds.length > 0 &&
      visibleIds.every((id) => selectedIds.includes(id));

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

  function handleBulkDelete() {
    if (
      !window.confirm(
        `Delete ${selectedIds.length} selected interviews?`
      )
    ) {
      return;
    }

    setInterviews((previous) =>
      previous.filter((item) => !selectedIds.includes(item.id))
    );
    setSelectedIds([]);
  }

  function resetFilters() {
    setSearch("");
    setStatusFilter("All Status");
    setTypeFilter("All Interview Types");
    setRoundFilter("All Rounds");
    setSortOrder("latest");
    setCurrentPage(1);
  }

  return (
    <div className="interviews-page">

      {/* Page Heading */}
      <section className="interviews-page-heading">
        <div>
          <h1>Interviews</h1>
          <p>Track and manage all your interviews, rounds and schedules.</p>
        </div>

        <button className="add-interview-btn" onClick={openAddModal}>
          <Plus size={18} />
          Add Interview
        </button>
      </section>

      {/* Summary Cards */}
      <section className="interview-summary-grid">
        <article className="interview-summary-card interview-blue">
          <div className="interview-summary-icon">
            <CalendarDays size={23} />
          </div>
          <div className="interview-summary-info">
            <h3>Total Interviews</h3>
            <strong>{totalCount}</strong>
          </div>
          <span className="interview-summary-change">↑ +50%</span>
        </article>

        <article className="interview-summary-card interview-orange">
          <div className="interview-summary-icon">
            <Hourglass size={23} />
          </div>
          <div className="interview-summary-info">
            <h3>Upcoming</h3>
            <strong>{upcomingCount}</strong>
          </div>
          <span className="interview-summary-change">↑ +100%</span>
        </article>

        <article className="interview-summary-card interview-green">
          <div className="interview-summary-icon">
            <CheckCircle2 size={23} />
          </div>
          <div className="interview-summary-info">
            <h3>Completed</h3>
            <strong>{completedCount}</strong>
          </div>
          <span className="interview-summary-change">↑ +50%</span>
        </article>

        <article className="interview-summary-card interview-red">
          <div className="interview-summary-icon">
            <RefreshCw size={23} />
          </div>
          <div className="interview-summary-info">
            <h3>Rescheduled</h3>
            <strong>{rescheduledCount}</strong>
          </div>
          <span className="interview-summary-change negative">↓ -50%</span>
        </article>
      </section>

      {/* Upcoming Interviews and Reminder */}
      <section className="interview-feature-grid">
        <article className="interview-upcoming-panel">
          <div className="interview-feature-heading">
            <div className="interview-feature-title">
              <CalendarDays size={21} />
              <h2>Upcoming Interviews</h2>
            </div>
            <button
              className="interview-view-all"
              onClick={() => {
                setStatusFilter("Scheduled");
                setCurrentPage(1);
              }}
            >
              View All
            </button>
          </div>

          {upcomingInterviews.length > 0 ? (
            <div className="upcoming-interview-list">
              {upcomingInterviews.map((item) => (
                <div className="upcoming-interview-item" key={item.id}>
                  <CompanyLogo
                    companyName={item.company}
                    companyId={item.company_id}
                    size="small"
                  />

                  <div className="upcoming-interview-company">
                    <strong>{item.company}</strong>
                    <span>{item.role}</span>
                  </div>

                  <span className="interview-round-badge">{item.round}</span>

                  <div className="upcoming-interview-date">
                    <span>
                      <CalendarDays size={14} />
                      {formatDate(item.date)}
                    </span>
                    <span>
                      <Clock3 size={14} />
                      {formatTime(item.time)}
                    </span>
                  </div>

                  <span className="interview-status scheduled">
                    Scheduled
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="no-upcoming-interviews">
              No upcoming interviews scheduled.
            </p>
          )}
        </article>

        <article className="interview-reminder-panel">
          <div className="interview-reminder-illustration">
            <div className="reminder-calendar">
              <div className="reminder-calendar-top"></div>
              <CalendarDays size={48} />
              <div className="reminder-checks">
                <CheckCircle2 size={16} />
                <CheckCircle2 size={16} />
              </div>
            </div>
            <div className="reminder-sparkle">✦</div>
          </div>

          <h2>Stay Interview Ready</h2>
          <p>
            Keep track of upcoming interviews, rounds and prepare on time.
          </p>
        </article>
      </section>

      {/* Interview Management Table */}
      <section className="interview-table-panel">

        {/* Filters */}
        <div className="interview-toolbar">
          <div className="interview-search">
            <Search size={18} />
            <input
              type="search"
              placeholder="Search by company or role..."
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setCurrentPage(1);
              }}
            />
          </div>

          <select
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value);
              setCurrentPage(1);
            }}
            aria-label="Filter by interview status"
          >
            <option>All Status</option>
            <option>Scheduled</option>
            <option>Completed</option>
            <option>Cancelled</option>
            <option>Rescheduled</option>
          </select>

          <select
            value={typeFilter}
            onChange={(event) => {
              setTypeFilter(event.target.value);
              setCurrentPage(1);
            }}
            aria-label="Filter by interview type"
          >
            <option>All Interview Types</option>
            <option>Online</option>
            <option>Offline</option>
          </select>

          <select
            value={roundFilter}
            onChange={(event) => {
              setRoundFilter(event.target.value);
              setCurrentPage(1);
            }}
            aria-label="Filter by interview round"
          >
            <option>All Rounds</option>
            <option>Round 1</option>
            <option>Technical</option>
            <option>HR Round</option>
            <option>Final Round</option>
          </select>

          <select
            value={sortOrder}
            onChange={(event) => {
              setSortOrder(event.target.value);
              setCurrentPage(1);
            }}
            aria-label="Sort interviews"
          >
            <option value="latest">Sort: Latest</option>
            <option value="oldest">Sort: Oldest</option>
          </select>
        </div>

        {selectedIds.length > 0 && (
          <div className="selected-interviews-bar">
            <span>{selectedIds.length} interviews selected</span>
            <button onClick={handleBulkDelete}>
              <Trash2 size={15} />
              Delete selected
            </button>
          </div>
        )}

        {/* Table */}
        <div className="interview-table-scroll">
          <table className="interview-management-table">
            <thead>
              <tr>
                <th>
                  <input
                    type="checkbox"
                    checked={
                      visibleInterviews.length > 0 &&
                      visibleInterviews.every((item) =>
                        selectedIds.includes(item.id)
                      )
                    }
                    onChange={toggleSelectAll}
                    aria-label="Select all visible interviews"
                  />
                </th>
                <th>Company</th>
                <th>Job Role</th>
                <th>Round</th>
                <th>Interview Type</th>
                <th>Date & Time</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {visibleInterviews.map((item) => (
                <tr key={item.id}>
                  <td>
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(item.id)}
                      onChange={() => toggleSelect(item.id)}
                      aria-label={`Select ${item.company} interview`}
                    />
                  </td>

                  <td>
                    <div className="interview-company-cell">
                      <CompanyLogo
                        companyName={item.company}
                        companyId={item.company_id}
                        size="small"
                      />
                      <strong>{item.company}</strong>
                    </div>
                  </td>

                  <td>{item.role}</td>

                  <td>
                    <span className={`interview-round-table ${item.round.toLowerCase().replaceAll(" ", "-")}`}>
                      {item.round}
                    </span>
                  </td>

                  <td>
                    <div className="interview-type-cell">
                      {item.type === "Online" ? (
                        <Monitor size={16} />
                      ) : (
                        <MapPin size={16} />
                      )}
                      {item.type}
                    </div>
                  </td>

                  <td>
                    <div className="interview-date-cell">
                      <span>
                        <CalendarDays size={14} />
                        {formatDate(item.date)}
                      </span>
                      <span>
                        <Clock3 size={14} />
                        {formatTime(item.time)}
                      </span>
                    </div>
                  </td>

                  <td>
                    <span className={`interview-status ${item.status.toLowerCase()}`}>
                      {item.status}
                    </span>
                  </td>

                  <td>
                    <div className="interview-row-actions">
                      <button
                        className="interview-action-view"
                        title="View interview"
                        onClick={() => openViewModal(item)}
                      >
                        <Eye size={16} />
                      </button>
                      <button
                        className="interview-action-edit"
                        title="Edit interview"
                        onClick={() => openEditModal(item)}
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        className="interview-action-delete"
                        title="Delete interview"
                        onClick={() => handleDelete(item.id)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}

              {visibleInterviews.length === 0 && (
                <tr>
                  <td colSpan="8" className="interview-empty">
                    No interviews found. Try changing your search or filters.
                    <button onClick={resetFilters}>Clear filters</button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="interview-pagination">
          <span>
            Showing{" "}
            {filteredInterviews.length === 0
              ? 0
              : (currentPage - 1) * itemsPerPage + 1}
            –
            {Math.min(
              currentPage * itemsPerPage,
              filteredInterviews.length
            )}{" "}
            of {filteredInterviews.length} interviews
          </span>

          <div className="interview-pagination-controls">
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
        <div className="interview-modal-overlay" onClick={closeModal}>
          <div
            className="interview-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="interview-modal-heading">
              <div>
                <h2>
                  {modalMode === "add"
                    ? "Add New Interview"
                    : modalMode === "edit"
                    ? "Edit Interview"
                    : "Interview Details"}
                </h2>
                <p>
                  {modalMode === "view"
                    ? "Review your interview schedule and information."
                    : "Enter the details of your interview."}
                </p>
              </div>

              <button onClick={closeModal} aria-label="Close modal">
                <X size={20} />
              </button>
            </div>

            {modalMode === "view" ? (
              <div className="interview-details">
                <div>
                  <span>Company</span>
                  <strong>{selectedInterview.company}</strong>
                </div>
                <div>
                  <span>Job Role</span>
                  <strong>{selectedInterview.role}</strong>
                </div>
                <div>
                  <span>Interview Round</span>
                  <strong>{selectedInterview.round}</strong>
                </div>
                <div>
                  <span>Interview Type</span>
                  <strong>{selectedInterview.type}</strong>
                </div>
                <div>
                  <span>Date and Time</span>
                  <strong>
                    {formatDate(selectedInterview.date)} at{" "}
                    {formatTime(selectedInterview.time)}
                  </strong>
                </div>
                <div>
                  <span>Status</span>
                  <strong>{selectedInterview.status}</strong>
                </div>
                <div>
                  <span>Location / Meeting Platform</span>
                  <strong>{selectedInterview.location || "Not provided"}</strong>
                </div>

                <button className="interview-submit-btn" onClick={closeModal}>
                  Close
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit}>
                <label htmlFor="interview-company">Company Name</label>
                <input
                  id="interview-company"
                  name="company"
                  value={form.company}
                  onChange={handleFormChange}
                  placeholder="e.g. Google"
                  required
                />

                <label htmlFor="interview-role">Job Role</label>
                <input
                  id="interview-role"
                  name="role"
                  value={form.role}
                  onChange={handleFormChange}
                  placeholder="e.g. Frontend Developer"
                  required
                />

                <div className="interview-form-row">
                  <div>
                    <label htmlFor="interview-round">Interview Round</label>
                    <select
                      id="interview-round"
                      name="round"
                      value={form.round}
                      onChange={handleFormChange}
                    >
                      <option>Round 1</option>
                      <option>Technical</option>
                      <option>HR Round</option>
                      <option>Final Round</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="interview-type">Interview Type</label>
                    <select
                      id="interview-type"
                      name="type"
                      value={form.type}
                      onChange={handleFormChange}
                    >
                      <option>Online</option>
                      <option>Offline</option>
                    </select>
                  </div>
                </div>

                <div className="interview-form-row">
                  <div>
                    <label htmlFor="interview-date">Interview Date</label>
                    <input
                      id="interview-date"
                      type="date"
                      name="date"
                      value={form.date}
                      onChange={handleFormChange}
                      required
                    />
                  </div>

                  <div>
                    <label htmlFor="interview-time">Interview Time</label>
                    <input
                      id="interview-time"
                      type="time"
                      name="time"
                      value={form.time}
                      onChange={handleFormChange}
                      required
                    />
                  </div>
                </div>

                <label htmlFor="interview-location">
                  Location / Meeting Platform
                </label>
                <input
                  id="interview-location"
                  name="location"
                  value={form.location}
                  onChange={handleFormChange}
                  placeholder="e.g. Google Meet or office address"
                />

                <label htmlFor="interview-status">Interview Status</label>
                <select
                  id="interview-status"
                  name="status"
                  value={form.status}
                  onChange={handleFormChange}
                >
                  <option>Scheduled</option>
                  <option>Completed</option>
                  <option>Cancelled</option>
                  <option>Rescheduled</option>
                </select>

                <div className="interview-modal-actions">
                  <button
                    type="button"
                    className="interview-cancel-btn"
                    onClick={closeModal}
                  >
                    Cancel
                  </button>

                  <button type="submit" className="interview-submit-btn">
                    {modalMode === "add" ? "Add Interview" : "Save Changes"}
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

export default Interviews;
