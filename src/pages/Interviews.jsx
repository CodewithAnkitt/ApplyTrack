
import { useEffect, useMemo, useState } from "react";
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
  LoaderCircle,
  AlertCircle,
  ExternalLink,
} from "lucide-react";
import { supabase } from "../lib/supabaseClient";
import CompanyLogo from "../components/CompanyLogo";

const ALLOWED_STATUSES = [
  "Scheduled",
  "Completed",
  "Cancelled",
  "Rescheduled",
];
const ALLOWED_TYPES = ["Online", "Offline"];

const INTERVIEW_SELECT =
  "id, user_id, application_id, company, role, round, interview_type, interview_date, interview_time, status, location, meeting_link, created_at, updated_at, company_id, companies(id, name, domain, logo_url, verification_status), applications(id, company, role, status, company_id)";

function getTodayDateString() {
  return new Date().toISOString().slice(0, 10);
}

function getSafeExternalUrl(rawUrl) {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function isValidDateString(dateString) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateString)) return false;
  const parsed = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return false;

  const [y, m, d] = dateString.split("-").map(Number);
  return (
    parsed.getFullYear() === y &&
    parsed.getMonth() + 1 === m &&
    parsed.getDate() === d
  );
}

function normalizeTime(timeValue) {
  if (!timeValue) return "";
  return timeValue.slice(0, 5);
}

function createEmptyForm() {
  return {
    application_id: "",
    company: "",
    role: "",
    round: "Round 1",
    interview_type: "Online",
    interview_date: getTodayDateString(),
    interview_time: "10:00",
    status: "Scheduled",
    location: "",
    meeting_link: "",
  };
}

function Interviews() {
  const [userId, setUserId] = useState(null);
  const [interviews, setInterviews] = useState([]);
  const [applicationsList, setApplicationsList] = useState([]);
  const [companiesDirectory, setCompaniesDirectory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [feedback, setFeedback] = useState({ type: "", text: "" });
  const [reloadNonce, setReloadNonce] = useState(0);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All Status");
  const [typeFilter, setTypeFilter] = useState("All Interview Types");
  const [roundFilter, setRoundFilter] = useState("All Rounds");
  const [sortOrder, setSortOrder] = useState("latest");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState([]);
  const [modalMode, setModalMode] = useState(null);
  const [selectedInterview, setSelectedInterview] = useState(null);
  const [form, setForm] = useState(createEmptyForm);
  const [formError, setFormError] = useState("");

  const itemsPerPage = 8;

  useEffect(() => {
    let active = true;

    async function fetchInterviewsData() {
      setLoading(true);
      setLoadError("");

      const { data: userData, error: userError } =
        await supabase.auth.getUser();

      if (!active) return;

      if (userError || !userData?.user) {
        setUserId(null);
        setInterviews([]);
        setApplicationsList([]);
        setLoadError(
          "Your session could not be verified. Please sign in again."
        );
        setLoading(false);
        return;
      }

      const currentUserId = userData.user.id;
      setUserId(currentUserId);

      const [interviewsResult, applicationsResult, companiesResult] =
        await Promise.all([
          supabase
            .from("interviews")
            .select(INTERVIEW_SELECT)
            .eq("user_id", currentUserId)
            .order("interview_date", { ascending: false })
            .order("interview_time", { ascending: false }),
          supabase
            .from("applications")
            .select("id, company, role, status, company_id")
            .eq("user_id", currentUserId)
            .order("applied_on", { ascending: false }),
          supabase
            .from("companies")
            .select("id, name, normalized_name, domain")
            .order("name", { ascending: true }),
        ]);

      if (!active) return;

      if (interviewsResult.error) {
        setInterviews([]);
        setLoadError(
          "Unable to load your interviews right now. Please try again."
        );
      } else {
        setInterviews(interviewsResult.data || []);
      }

      if (!applicationsResult.error && applicationsResult.data) {
        setApplicationsList(applicationsResult.data);
      }

      if (!companiesResult.error && companiesResult.data) {
        setCompaniesDirectory(companiesResult.data);
      }

      setLoading(false);
    }

    fetchInterviewsData();

    return () => {
      active = false;
    };
  }, [reloadNonce]);

  const filteredInterviews = useMemo(() => {
    let result = [...interviews];

    if (search.trim()) {
      const query = search.toLowerCase();

      result = result.filter(
        (item) =>
          item.company.toLowerCase().includes(query) ||
          item.role.toLowerCase().includes(query) ||
          (item.location || "").toLowerCase().includes(query)
      );
    }

    if (statusFilter !== "All Status") {
      result = result.filter((item) => item.status === statusFilter);
    }

    if (typeFilter !== "All Interview Types") {
      result = result.filter((item) => item.interview_type === typeFilter);
    }

    if (roundFilter !== "All Rounds") {
      result = result.filter((item) => item.round === roundFilter);
    }

    result.sort((a, b) => {
      const dateA = new Date(
        `${a.interview_date}T${normalizeTime(a.interview_time) || "00:00"}`
      ).getTime();
      const dateB = new Date(
        `${b.interview_date}T${normalizeTime(b.interview_time) || "00:00"}`
      ).getTime();

      return sortOrder === "latest" ? dateB - dateA : dateA - dateB;
    });

    return result;
  }, [interviews, search, statusFilter, typeFilter, roundFilter, sortOrder]);

  const upcomingInterviews = useMemo(() => {
    return interviews
      .filter((item) => item.status === "Scheduled")
      .sort((a, b) => {
        const dateA = new Date(
          `${a.interview_date}T${normalizeTime(a.interview_time) || "00:00"}`
        ).getTime();
        const dateB = new Date(
          `${b.interview_date}T${normalizeTime(b.interview_time) || "00:00"}`
        ).getTime();
        return dateA - dateB;
      })
      .slice(0, 2);
  }, [interviews]);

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

  const upcomingShare =
    totalCount > 0 ? Math.round((upcomingCount / totalCount) * 100) : 0;
  const completedShare =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const totalPages = Math.max(
    1,
    Math.ceil(filteredInterviews.length / itemsPerPage)
  );
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const visibleInterviews = filteredInterviews.slice(
    (safeCurrentPage - 1) * itemsPerPage,
    safeCurrentPage * itemsPerPage
  );

  function formatDate(date) {
    if (!date) return "—";

    const parsed = new Date(`${date}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return "—";

    return parsed.toLocaleDateString("en-GB", {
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
    setForm(createEmptyForm());
    setSelectedInterview(null);
    setFormError("");
    setModalMode("add");
  }

  function openEditModal(interview) {
    setSelectedInterview(interview);
    setForm({
      application_id: interview.application_id || "",
      company: interview.company || "",
      role: interview.role || "",
      round: interview.round || "Round 1",
      interview_type: ALLOWED_TYPES.includes(interview.interview_type)
        ? interview.interview_type
        : "Online",
      interview_date: interview.interview_date || getTodayDateString(),
      interview_time: normalizeTime(interview.interview_time) || "10:00",
      status: ALLOWED_STATUSES.includes(interview.status)
        ? interview.status
        : "Scheduled",
      location: interview.location || "",
      meeting_link: interview.meeting_link || "",
    });
    setFormError("");
    setModalMode("edit");
  }

  function openViewModal(interview) {
    setSelectedInterview(interview);
    setFormError("");
    setModalMode("view");
  }

  function closeModal() {
    if (saving) return;
    setModalMode(null);
    setSelectedInterview(null);
    setFormError("");
  }

  function handleFormChange(event) {
    const { name, value } = event.target;

    if (name === "application_id") {
      const matchedApp = applicationsList.find((app) => app.id === value);
      setForm((previous) => ({
        ...previous,
        application_id: value,
        company: matchedApp ? matchedApp.company : previous.company,
        role: matchedApp ? matchedApp.role : previous.role,
      }));
      return;
    }

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  async function resolveCompanyId(companyName, linkedApplication) {
    const normalized = companyName.trim().toLowerCase();
    if (!normalized) return linkedApplication?.company_id ?? null;

    const cachedMatch = companiesDirectory.find(
      (item) => item.normalized_name === normalized
    );
    if (cachedMatch) return cachedMatch.id;

    const { data, error } = await supabase
      .from("companies")
      .select("id, name, normalized_name, domain")
      .eq("normalized_name", normalized)
      .maybeSingle();

    if (!error && data) {
      setCompaniesDirectory((previous) =>
        previous.some((item) => item.id === data.id)
          ? previous
          : [...previous, data]
      );
      return data.id;
    }

    if (
      linkedApplication &&
      linkedApplication.company.trim().toLowerCase() === normalized
    ) {
      return linkedApplication.company_id ?? null;
    }

    return null;
  }

  async function hasDuplicateInterview(
    companyName,
    roleName,
    roundName,
    interviewDate,
    interviewTime,
    excludeId
  ) {
    const normCompany = companyName.trim().toLowerCase();
    const normRole = roleName.trim().toLowerCase();
    const normRound = roundName.trim().toLowerCase();
    const normTime = normalizeTime(interviewTime);

    const matchesEntry = (item) =>
      item.id !== excludeId &&
      item.company.trim().toLowerCase() === normCompany &&
      item.role.trim().toLowerCase() === normRole &&
      (item.round || "").trim().toLowerCase() === normRound &&
      item.interview_date === interviewDate &&
      normalizeTime(item.interview_time) === normTime;

    if (interviews.some(matchesEntry)) return true;

    const { data, error } = await supabase
      .from("interviews")
      .select("id, company, role, round, interview_date, interview_time")
      .eq("user_id", userId);

    if (error || !data) return false;
    return data.some(matchesEntry);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    setFeedback({ type: "", text: "" });

    if (!userId) {
      setFormError(
        "Your session has expired. Please sign in again to save changes."
      );
      return;
    }

    const company = form.company.trim();
    const role = form.role.trim();
    const round = form.round.trim() || "Round 1";
    const interviewType = form.interview_type;
    const interviewDate = form.interview_date;
    const interviewTime = normalizeTime(form.interview_time);
    const status = form.status;
    const rawMeetingLink = form.meeting_link.trim();

    if (!company) {
      setFormError("Company name is required.");
      return;
    }

    if (!role) {
      setFormError("Job role is required.");
      return;
    }

    if (!isValidDateString(interviewDate)) {
      setFormError("Please enter a valid interview date.");
      return;
    }

    if (!ALLOWED_TYPES.includes(interviewType)) {
      setFormError("Please select a valid interview type.");
      return;
    }

    if (!ALLOWED_STATUSES.includes(status)) {
      setFormError("Please select a valid interview status.");
      return;
    }

    let safeMeetingLink = null;
    if (rawMeetingLink) {
      safeMeetingLink = getSafeExternalUrl(rawMeetingLink);
      if (!safeMeetingLink) {
        setFormError(
          "Meeting link must be a valid URL starting with http:// or https://."
        );
        return;
      }
    }

    const linkedApplication = form.application_id
      ? applicationsList.find((app) => app.id === form.application_id) || null
      : applicationsList.find(
          (app) =>
            app.company.trim().toLowerCase() === company.toLowerCase() &&
            app.role.trim().toLowerCase() === role.toLowerCase()
        ) || null;

    if (form.application_id && !linkedApplication) {
      setFormError("Selected application is invalid.");
      return;
    }

    setSaving(true);

    try {
      const excludeId =
        modalMode === "edit" && selectedInterview
          ? selectedInterview.id
          : null;

      const isDuplicate = await hasDuplicateInterview(
        company,
        role,
        round,
        interviewDate,
        interviewTime,
        excludeId
      );

      if (isDuplicate) {
        setFormError(
          `An interview for ${company} — ${role} (${round}) on that date and time already exists.`
        );
        setSaving(false);
        return;
      }

      const companyId = await resolveCompanyId(company, linkedApplication);

      const payload = {
        application_id: linkedApplication ? linkedApplication.id : null,
        company,
        role,
        round,
        interview_type: interviewType,
        interview_date: interviewDate,
        interview_time: interviewTime || null,
        status,
        location: form.location.trim() || null,
        meeting_link: safeMeetingLink,
        company_id: companyId,
        updated_at: new Date().toISOString(),
      };

      if (modalMode === "edit" && selectedInterview) {
        const { data, error } = await supabase
          .from("interviews")
          .update(payload)
          .eq("id", selectedInterview.id)
          .eq("user_id", userId)
          .select(INTERVIEW_SELECT)
          .single();

        if (error) throw error;

        setInterviews((previous) =>
          previous.map((item) => (item.id === data.id ? data : item))
        );
        setFeedback({
          type: "success",
          text: `Updated interview for ${data.company} (${data.role}).`,
        });
      } else {
        const { data, error } = await supabase
          .from("interviews")
          .insert({
            ...payload,
            user_id: userId,
          })
          .select(INTERVIEW_SELECT)
          .single();

        if (error) throw error;

        setInterviews((previous) => [data, ...previous]);
        setCurrentPage(1);
        setFeedback({
          type: "success",
          text: `Added interview for ${data.company} (${data.role}).`,
        });
      }

      setModalMode(null);
      setSelectedInterview(null);
      setFormError("");
    } catch (error) {
      setFormError(
        error?.message || "Unable to save interview. Please try again."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    if (!userId) return;

    if (!window.confirm("Are you sure you want to delete this interview?")) {
      return;
    }

    setDeletingId(id);
    setFeedback({ type: "", text: "" });

    try {
      const { error } = await supabase
        .from("interviews")
        .delete()
        .eq("id", id)
        .eq("user_id", userId);

      if (error) throw error;

      setInterviews((previous) => previous.filter((item) => item.id !== id));
      setSelectedIds((previous) =>
        previous.filter((selectedId) => selectedId !== id)
      );

      if (selectedInterview?.id === id) {
        setModalMode(null);
        setSelectedInterview(null);
      }

      setFeedback({
        type: "success",
        text: "Interview deleted successfully.",
      });
    } catch (error) {
      setFeedback({
        type: "error",
        text:
          error?.message ||
          "Unable to delete this interview. Please try again.",
      });
    } finally {
      setDeletingId(null);
    }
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
      setSelectedIds((previous) => [
        ...new Set([...previous, ...visibleIds]),
      ]);
    }
  }

  async function handleBulkDelete() {
    if (!userId || selectedIds.length === 0) return;

    if (
      !window.confirm(`Delete ${selectedIds.length} selected interviews?`)
    ) {
      return;
    }

    setBulkDeleting(true);
    setFeedback({ type: "", text: "" });

    try {
      const idsToDelete = [...selectedIds];
      const { error } = await supabase
        .from("interviews")
        .delete()
        .in("id", idsToDelete)
        .eq("user_id", userId);

      if (error) throw error;

      setInterviews((previous) =>
        previous.filter((item) => !idsToDelete.includes(item.id))
      );
      setSelectedIds([]);
      setFeedback({
        type: "success",
        text: `Deleted ${idsToDelete.length} selected interview${
          idsToDelete.length === 1 ? "" : "s"
        }.`,
      });
    } catch (error) {
      setFeedback({
        type: "error",
        text:
          error?.message ||
          "Unable to delete selected interviews. Please try again.",
      });
    } finally {
      setBulkDeleting(false);
    }
  }

  function resetFilters() {
    setSearch("");
    setStatusFilter("All Status");
    setTypeFilter("All Interview Types");
    setRoundFilter("All Rounds");
    setSortOrder("latest");
    setCurrentPage(1);
  }

  const selectedSafeMeetingLink = selectedInterview
    ? getSafeExternalUrl(selectedInterview.meeting_link)
    : null;

  return (
    <div className="interviews-page">
      {/* Page Heading */}
      <section className="interviews-page-heading">
        <div>
          <h1>Interviews</h1>
          <p>Track and manage all your interviews, rounds and schedules.</p>
        </div>

        <button
          type="button"
          className="add-interview-btn"
          onClick={openAddModal}
        >
          <Plus size={18} />
          Add Interview
        </button>
      </section>

      {feedback.text && (
        <div
          className={`interviews-feedback ${feedback.type}`}
          role="alert"
        >
          {feedback.type === "error" ? (
            <AlertCircle size={18} />
          ) : (
            <CheckCircle2 size={18} />
          )}
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback({ type: "", text: "" })}
            aria-label="Dismiss notification"
          >
            ×
          </button>
        </div>
      )}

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
          <span className="interview-summary-change">
            {totalCount} {totalCount === 1 ? "record" : "records"}
          </span>
        </article>

        <article className="interview-summary-card interview-orange">
          <div className="interview-summary-icon">
            <Hourglass size={23} />
          </div>
          <div className="interview-summary-info">
            <h3>Upcoming</h3>
            <strong>{upcomingCount}</strong>
          </div>
          <span className="interview-summary-change">
            {upcomingShare}% of total
          </span>
        </article>

        <article className="interview-summary-card interview-green">
          <div className="interview-summary-icon">
            <CheckCircle2 size={23} />
          </div>
          <div className="interview-summary-info">
            <h3>Completed</h3>
            <strong>{completedCount}</strong>
          </div>
          <span className="interview-summary-change">
            {completedShare}% of total
          </span>
        </article>

        <article className="interview-summary-card interview-red">
          <div className="interview-summary-icon">
            <RefreshCw size={23} />
          </div>
          <div className="interview-summary-info">
            <h3>Rescheduled</h3>
            <strong>{rescheduledCount}</strong>
          </div>
          <span
            className={`interview-summary-change ${
              rescheduledCount > 0 ? "negative" : ""
            }`}
          >
            {rescheduledCount > 0 ? `${rescheduledCount} moved` : "None moved"}
          </span>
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
              type="button"
              className="interview-view-all"
              onClick={() => {
                setStatusFilter("Scheduled");
                setCurrentPage(1);
              }}
            >
              View All
            </button>
          </div>

          {loading ? (
            <p className="no-upcoming-interviews">
              Loading upcoming interviews...
            </p>
          ) : upcomingInterviews.length > 0 ? (
            <div className="upcoming-interview-list">
              {upcomingInterviews.map((item) => (
                <div className="upcoming-interview-item" key={item.id}>
                  <CompanyLogo
                    companyName={item.company}
                    companyId={item.company_id}
                    domain={item.companies?.domain}
                    size="small"
                  />

                  <div className="upcoming-interview-company">
                    <strong>{item.company}</strong>
                    <span>{item.role}</span>
                  </div>

                  <span className="interview-round-badge">
                    {item.round || "Round 1"}
                  </span>

                  <div className="upcoming-interview-date">
                    <span>
                      <CalendarDays size={14} />
                      {formatDate(item.interview_date)}
                    </span>
                    <span>
                      <Clock3 size={14} />
                      {formatTime(item.interview_time)}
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
              placeholder="Search by company, role, or location..."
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
            {ALLOWED_STATUSES.map((statusOption) => (
              <option key={statusOption}>{statusOption}</option>
            ))}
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
            {ALLOWED_TYPES.map((typeOption) => (
              <option key={typeOption}>{typeOption}</option>
            ))}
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
            <button
              type="button"
              onClick={handleBulkDelete}
              disabled={bulkDeleting}
            >
              <Trash2 size={15} />
              {bulkDeleting ? "Deleting..." : "Delete selected"}
            </button>
          </div>
        )}

        {/* Loading, Error, or Table */}
        {loading ? (
          <div className="interviews-loading">
            <LoaderCircle className="settings-spinner" size={28} />
            <span>Loading your interviews...</span>
          </div>
        ) : loadError ? (
          <div className="interview-empty">
            {loadError}
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
            >
              Retry
            </button>
          </div>
        ) : (
          <>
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
                  {visibleInterviews.map((item) => {
                    const roundLabel = item.round || "Round 1";
                    const typeLabel = item.interview_type || "Online";

                    return (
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
                              domain={item.companies?.domain}
                              size="small"
                            />
                            <strong>{item.company}</strong>
                          </div>
                        </td>

                        <td>{item.role}</td>

                        <td>
                          <span
                            className={`interview-round-table ${roundLabel
                              .toLowerCase()
                              .replaceAll(" ", "-")}`}
                          >
                            {roundLabel}
                          </span>
                        </td>

                        <td>
                          <div className="interview-type-cell">
                            {typeLabel === "Online" ? (
                              <Monitor size={16} />
                            ) : (
                              <MapPin size={16} />
                            )}
                            {typeLabel}
                          </div>
                        </td>

                        <td>
                          <div className="interview-date-cell">
                            <span>
                              <CalendarDays size={14} />
                              {formatDate(item.interview_date)}
                            </span>
                            <span>
                              <Clock3 size={14} />
                              {formatTime(item.interview_time)}
                            </span>
                          </div>
                        </td>

                        <td>
                          <span
                            className={`interview-status ${(
                              item.status || "Scheduled"
                            ).toLowerCase()}`}
                          >
                            {item.status || "Scheduled"}
                          </span>
                        </td>

                        <td>
                          <div className="interview-row-actions">
                            <button
                              type="button"
                              className="interview-action-view"
                              title="View interview"
                              aria-label={`View ${item.company} interview`}
                              onClick={() => openViewModal(item)}
                            >
                              <Eye size={16} />
                            </button>
                            <button
                              type="button"
                              className="interview-action-edit"
                              title="Edit interview"
                              aria-label={`Edit ${item.company} interview`}
                              onClick={() => openEditModal(item)}
                            >
                              <Pencil size={16} />
                            </button>
                            <button
                              type="button"
                              className="interview-action-delete"
                              title="Delete interview"
                              aria-label={`Delete ${item.company} interview`}
                              disabled={deletingId === item.id || bulkDeleting}
                              onClick={() => handleDelete(item.id)}
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {visibleInterviews.length === 0 && (
                    <tr>
                      <td colSpan="8" className="interview-empty">
                        {interviews.length === 0 ? (
                          <>
                            You haven't scheduled any interviews yet.
                            <button type="button" onClick={openAddModal}>
                              Add your first interview
                            </button>
                          </>
                        ) : (
                          <>
                            No interviews found. Try changing your search or
                            filters.
                            <button type="button" onClick={resetFilters}>
                              Clear filters
                            </button>
                          </>
                        )}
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
                  : (safeCurrentPage - 1) * itemsPerPage + 1}
                –
                {Math.min(
                  safeCurrentPage * itemsPerPage,
                  filteredInterviews.length
                )}{" "}
                of {filteredInterviews.length} interviews
              </span>

              <div className="interview-pagination-controls">
                <button
                  type="button"
                  disabled={safeCurrentPage === 1}
                  onClick={() => setCurrentPage((page) => page - 1)}
                >
                  <ChevronLeft size={15} /> Previous
                </button>

                {Array.from(
                  { length: totalPages },
                  (_, index) => index + 1
                ).map((page) => (
                  <button
                    type="button"
                    key={page}
                    className={safeCurrentPage === page ? "current-page" : ""}
                    onClick={() => setCurrentPage(page)}
                  >
                    {page}
                  </button>
                ))}

                <button
                  type="button"
                  disabled={safeCurrentPage === totalPages}
                  onClick={() => setCurrentPage((page) => page + 1)}
                >
                  Next <ChevronRight size={15} />
                </button>
              </div>
            </div>
          </>
        )}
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

              <button
                type="button"
                onClick={closeModal}
                aria-label="Close modal"
              >
                <X size={20} />
              </button>
            </div>

            {modalMode === "view" && selectedInterview ? (
              <div className="interview-details">
                <div>
                  <span>Company</span>
                  <strong>{selectedInterview.company}</strong>
                </div>
                <div>
                  <span>Job Role</span>
                  <strong>{selectedInterview.role}</strong>
                </div>
                {selectedInterview.applications && (
                  <div>
                    <span>Linked Application</span>
                    <strong>
                      {selectedInterview.applications.company} —{" "}
                      {selectedInterview.applications.role} (
                      {selectedInterview.applications.status})
                    </strong>
                  </div>
                )}
                <div>
                  <span>Interview Round</span>
                  <strong>{selectedInterview.round || "Round 1"}</strong>
                </div>
                <div>
                  <span>Interview Type</span>
                  <strong>
                    {selectedInterview.interview_type || "Online"}
                  </strong>
                </div>
                <div>
                  <span>Date and Time</span>
                  <strong>
                    {formatDate(selectedInterview.interview_date)} at{" "}
                    {formatTime(selectedInterview.interview_time)}
                  </strong>
                </div>
                <div>
                  <span>Status</span>
                  <strong>{selectedInterview.status}</strong>
                </div>
                <div>
                  <span>Location / Meeting Platform</span>
                  <strong>
                    {selectedInterview.location || "Not provided"}
                  </strong>
                </div>
                {selectedSafeMeetingLink && (
                  <div>
                    <span>Meeting Link</span>
                    <a
                      href={selectedSafeMeetingLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="interview-detail-link"
                    >
                      {selectedSafeMeetingLink}
                      <ExternalLink size={14} />
                    </a>
                  </div>
                )}

                <div className="interview-modal-actions">
                  <button
                    type="button"
                    className="interview-cancel-btn"
                    onClick={() => openEditModal(selectedInterview)}
                  >
                    Edit Interview
                  </button>
                  <button
                    type="button"
                    className="interview-submit-btn"
                    onClick={closeModal}
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit}>
                {formError && (
                  <div className="interview-form-error" role="alert">
                    <AlertCircle size={16} />
                    <span>{formError}</span>
                  </div>
                )}

                {applicationsList.length > 0 && (
                  <>
                    <label htmlFor="interview-application">
                      Linked Application (Optional)
                    </label>
                    <select
                      id="interview-application"
                      name="application_id"
                      value={form.application_id}
                      onChange={handleFormChange}
                    >
                      <option value="">Not linked to an application</option>
                      {applicationsList.map((app) => (
                        <option key={app.id} value={app.id}>
                          {app.company} — {app.role} ({app.status})
                        </option>
                      ))}
                    </select>
                  </>
                )}

                <label htmlFor="interview-company">Company Name *</label>
                <input
                  id="interview-company"
                  name="company"
                  list="interview-companies-list"
                  value={form.company}
                  onChange={handleFormChange}
                  placeholder="e.g. Google"
                  required
                />
                <datalist id="interview-companies-list">
                  {companiesDirectory.map((companyItem) => (
                    <option key={companyItem.id} value={companyItem.name} />
                  ))}
                </datalist>

                <label htmlFor="interview-role">Job Role *</label>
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
                      name="interview_type"
                      value={form.interview_type}
                      onChange={handleFormChange}
                    >
                      {ALLOWED_TYPES.map((typeOption) => (
                        <option key={typeOption}>{typeOption}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="interview-form-row">
                  <div>
                    <label htmlFor="interview-date">Interview Date *</label>
                    <input
                      id="interview-date"
                      type="date"
                      name="interview_date"
                      value={form.interview_date}
                      onChange={handleFormChange}
                      required
                    />
                  </div>

                  <div>
                    <label htmlFor="interview-time">Interview Time</label>
                    <input
                      id="interview-time"
                      type="time"
                      name="interview_time"
                      value={form.interview_time}
                      onChange={handleFormChange}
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

                <label htmlFor="interview-meeting-link">
                  Meeting Link (Optional)
                </label>
                <input
                  id="interview-meeting-link"
                  type="url"
                  name="meeting_link"
                  value={form.meeting_link}
                  onChange={handleFormChange}
                  placeholder="https://meet.google.com/..."
                />

                <label htmlFor="interview-status">Interview Status</label>
                <select
                  id="interview-status"
                  name="status"
                  value={form.status}
                  onChange={handleFormChange}
                >
                  {ALLOWED_STATUSES.map((statusOption) => (
                    <option key={statusOption}>{statusOption}</option>
                  ))}
                </select>

                <div className="interview-modal-actions">
                  <button
                    type="button"
                    className="interview-cancel-btn"
                    onClick={closeModal}
                    disabled={saving}
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    className="interview-submit-btn"
                    disabled={saving}
                  >
                    {saving
                      ? "Saving..."
                      : modalMode === "add"
                      ? "Add Interview"
                      : "Save Changes"}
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
