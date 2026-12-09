
import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  ClipboardList,
  Bell,
  ChevronLeft,
  ChevronRight,
  Plus,
  Pencil,
  Eye,
  Trash2,
  X,
  Tag,
  LoaderCircle,
  AlertCircle,
  CheckCircle2,
  Info,
  ExternalLink,
} from "lucide-react";
import { supabase } from "../lib/supabaseClient";

const ALLOWED_EVENT_TYPES = ["Interview", "Deadline", "Other"];

const eventTypeClass = {
  Interview: "calendar-event-interview",
  Deadline: "calendar-event-deadline",
  Other: "calendar-event-other",
};

const CALENDAR_EVENT_SELECT =
  "id, user_id, application_id, title, company, event_type, event_date, event_time, location, description, created_at, updated_at, applications(id, company, role, status)";

function toDateString(date) {
  const yearValue = date.getFullYear();
  const monthValue = String(date.getMonth() + 1).padStart(2, "0");
  const dayValue = String(date.getDate()).padStart(2, "0");

  return `${yearValue}-${monthValue}-${dayValue}`;
}

function normalizeTime(timeValue) {
  if (!timeValue) return "";
  return timeValue.slice(0, 5);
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

function createEmptyForm(date) {
  return {
    application_id: "",
    title: "",
    company: "",
    event_type: "Deadline",
    event_date: date,
    event_time: "10:00",
    location: "",
    description: "",
  };
}

function Calendar() {
  const today = new Date();
  const initialTodayStr = toDateString(today);

  const [userId, setUserId] = useState(null);
  const [calendarEvents, setCalendarEvents] = useState([]);
  const [interviewsList, setInterviewsList] = useState([]);
  const [applicationsList, setApplicationsList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [feedback, setFeedback] = useState({ type: "", text: "" });
  const [reloadNonce, setReloadNonce] = useState(0);

  const [currentDate, setCurrentDate] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1)
  );
  const [view, setView] = useState("Month");
  const [selectedDate, setSelectedDate] = useState(initialTodayStr);
  const [typeFilter, setTypeFilter] = useState("All Types");
  const [modalMode, setModalMode] = useState(null);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [form, setForm] = useState(() => createEmptyForm(initialTodayStr));
  const [formError, setFormError] = useState("");

  useEffect(() => {
    let active = true;

    async function fetchCalendarData() {
      setLoading(true);
      setLoadError("");

      const { data: userData, error: userError } =
        await supabase.auth.getUser();

      if (!active) return;

      if (userError || !userData?.user) {
        setUserId(null);
        setCalendarEvents([]);
        setInterviewsList([]);
        setApplicationsList([]);
        setLoadError(
          "Your session could not be verified. Please sign in again."
        );
        setLoading(false);
        return;
      }

      const currentUserId = userData.user.id;
      setUserId(currentUserId);

      const [eventsResult, interviewsResult, appsResult] = await Promise.all([
        supabase
          .from("calendar_events")
          .select(CALENDAR_EVENT_SELECT)
          .eq("user_id", currentUserId)
          .order("event_date", { ascending: true })
          .order("event_time", { ascending: true }),
        supabase
          .from("interviews")
          .select(
            "id, user_id, application_id, company, role, round, interview_type, interview_date, interview_time, status, location, meeting_link"
          )
          .eq("user_id", currentUserId)
          .order("interview_date", { ascending: true })
          .order("interview_time", { ascending: true }),
        supabase
          .from("applications")
          .select("id, company, role, status")
          .eq("user_id", currentUserId)
          .order("applied_on", { ascending: false }),
      ]);

      if (!active) return;

      if (eventsResult.error || interviewsResult.error) {
        setLoadError(
          "Unable to load calendar events right now. Please try again."
        );
      } else {
        setCalendarEvents(eventsResult.data || []);
        setInterviewsList(interviewsResult.data || []);
      }

      if (!appsResult.error && appsResult.data) {
        setApplicationsList(appsResult.data);
      }

      setLoading(false);
    }

    fetchCalendarData();

    return () => {
      active = false;
    };
  }, [reloadNonce]);

  const allEvents = useMemo(() => {
    const manualItems = calendarEvents.map((row) => ({
      id: row.id,
      sourceId: row.id,
      sourceType: "calendar",
      title: row.title,
      company: row.company || "",
      type: ALLOWED_EVENT_TYPES.includes(row.event_type)
        ? row.event_type
        : "Other",
      date: row.event_date,
      time: normalizeTime(row.event_time),
      location: row.location || "",
      description: row.description || "",
      application_id: row.application_id || "",
      application: row.applications || null,
      status: null,
    }));

    const syncedInterviews = interviewsList.map((row) => ({
      id: `interview-${row.id}`,
      sourceId: row.id,
      sourceType: "interview",
      title: `${row.company} – ${row.round || "Interview"}`,
      company: row.company,
      role: row.role,
      round: row.round || "Round 1",
      type: "Interview",
      date: row.interview_date,
      time: normalizeTime(row.interview_time),
      location: row.location || "",
      meeting_link: row.meeting_link || "",
      interview_type: row.interview_type || "Online",
      status: row.status || "Scheduled",
      description: `${row.role}${row.round ? ` · ${row.round}` : ""}${
        row.interview_type ? ` (${row.interview_type})` : ""
      }`,
      application_id: row.application_id || "",
    }));

    return [...manualItems, ...syncedInterviews].sort((a, b) => {
      const dateA = new Date(`${a.date}T${a.time || "00:00"}`).getTime();
      const dateB = new Date(`${b.date}T${b.time || "00:00"}`).getTime();
      return dateA - dateB;
    });
  }, [calendarEvents, interviewsList]);

  const activeEvents = useMemo(
    () =>
      allEvents.filter(
        (event) =>
          !(event.sourceType === "interview" && event.status === "Cancelled")
      ),
    [allEvents]
  );

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const monthName = currentDate.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  const filteredEvents = useMemo(() => {
    return allEvents.filter((event) => {
      return typeFilter === "All Types" || event.type === typeFilter;
    });
  }, [allEvents, typeFilter]);

  const upcomingEvents = useMemo(() => {
    const now = new Date();
    const todayString = toDateString(now);

    return filteredEvents
      .filter((event) => {
        if (event.date < todayString) return false;
        if (
          event.sourceType === "interview" &&
          (event.status === "Cancelled" || event.status === "Completed")
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dateA = new Date(`${a.date}T${a.time || "00:00"}`).getTime();
        const dateB = new Date(`${b.date}T${b.time || "00:00"}`).getTime();
        return dateA - dateB;
      })
      .slice(0, 5);
  }, [filteredEvents]);

  const totalEvents = activeEvents.length;
  const upcomingInterviewsCount = useMemo(() => {
    const todayString = toDateString(new Date());
    return activeEvents.filter(
      (event) =>
        event.type === "Interview" &&
        event.date >= todayString &&
        !(event.sourceType === "interview" && event.status === "Completed")
    ).length;
  }, [activeEvents]);

  const deadlineCount = activeEvents.filter(
    (event) => event.type === "Deadline"
  ).length;

  const weekCount = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(start.getDate() + 7);

    return activeEvents.filter((event) => {
      if (event.sourceType === "interview" && event.status === "Completed") {
        return false;
      }
      const eventDate = new Date(`${event.date}T00:00:00`);
      return eventDate >= start && eventDate < end;
    }).length;
  }, [activeEvents]);

  const selectedDateEvents = filteredEvents.filter(
    (event) => event.date === selectedDate
  );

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
    if (!time) return "All day";

    const [hours, minutes] = time.split(":");
    const date = new Date();
    date.setHours(Number(hours), Number(minutes), 0, 0);

    return date.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function changePeriod(direction) {
    const nextDate = new Date(currentDate);

    if (view === "Month") {
      nextDate.setMonth(nextDate.getMonth() + direction);
    } else if (view === "Week") {
      nextDate.setDate(nextDate.getDate() + direction * 7);
    } else {
      nextDate.setDate(nextDate.getDate() + direction);
    }

    setCurrentDate(nextDate);
  }

  function goToToday() {
    const now = new Date();
    setCurrentDate(
      new Date(now.getFullYear(), now.getMonth(), now.getDate())
    );
    setSelectedDate(toDateString(now));
  }

  function openAddModal(date = selectedDate) {
    setForm(createEmptyForm(date));
    setSelectedEvent(null);
    setFormError("");
    setModalMode("add");
  }

  function openEditModal(event) {
    if (event.sourceType !== "calendar") return;

    setSelectedEvent(event);
    setForm({
      application_id: event.application_id || "",
      title: event.title || "",
      company: event.company || "",
      event_type: ALLOWED_EVENT_TYPES.includes(event.type)
        ? event.type
        : "Other",
      event_date: event.date || toDateString(new Date()),
      event_time: event.time || "",
      location: event.location || "",
      description: event.description || "",
    });
    setFormError("");
    setModalMode("edit");
  }

  function openViewModal(event) {
    setSelectedEvent(event);
    setFormError("");
    setModalMode("view");
  }

  function closeModal() {
    if (saving) return;
    setModalMode(null);
    setSelectedEvent(null);
    setFormError("");
  }

  function handleFormChange(event) {
    const { name, value } = event.target;

    if (name === "application_id") {
      const matchedApp = applicationsList.find((app) => app.id === value);
      setForm((previous) => ({
        ...previous,
        application_id: value,
        company:
          matchedApp && !previous.company.trim()
            ? matchedApp.company
            : matchedApp
            ? matchedApp.company
            : previous.company,
      }));
      return;
    }

    setForm((previous) => ({ ...previous, [name]: value }));
  }

  async function hasDuplicateEvent(
    title,
    eventType,
    eventDate,
    eventTime,
    excludeId
  ) {
    const normTitle = title.trim().toLowerCase();
    const normTime = normalizeTime(eventTime);

    const matchesEntry = (item) =>
      item.id !== excludeId &&
      item.title.trim().toLowerCase() === normTitle &&
      item.event_type === eventType &&
      item.event_date === eventDate &&
      normalizeTime(item.event_time) === normTime;

    if (calendarEvents.some(matchesEntry)) return true;

    const { data, error } = await supabase
      .from("calendar_events")
      .select("id, title, event_type, event_date, event_time")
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
        "Your session has expired. Please sign in again to save events."
      );
      return;
    }

    const title = form.title.trim();
    const company = form.company.trim();
    const eventType = form.event_type;
    const eventDate = form.event_date;
    const eventTime = normalizeTime(form.event_time);

    if (!title) {
      setFormError("Event title is required.");
      return;
    }

    if (!ALLOWED_EVENT_TYPES.includes(eventType)) {
      setFormError("Please select a valid event type.");
      return;
    }

    if (!isValidDateString(eventDate)) {
      setFormError("Please enter a valid event date.");
      return;
    }

    let linkedApplicationId = null;
    if (form.application_id) {
      const validApp = applicationsList.find(
        (app) => app.id === form.application_id
      );
      if (!validApp) {
        setFormError("Selected application is invalid.");
        return;
      }
      linkedApplicationId = validApp.id;
    }

    setSaving(true);

    try {
      const excludeId =
        modalMode === "edit" && selectedEvent ? selectedEvent.sourceId : null;

      const isDuplicate = await hasDuplicateEvent(
        title,
        eventType,
        eventDate,
        eventTime,
        excludeId
      );

      if (isDuplicate) {
        setFormError(
          "An identical event already exists on this date and time."
        );
        setSaving(false);
        return;
      }

      const payload = {
        application_id: linkedApplicationId,
        title,
        company: company || null,
        event_type: eventType,
        event_date: eventDate,
        event_time: eventTime || null,
        location: form.location.trim() || null,
        description: form.description.trim() || null,
        updated_at: new Date().toISOString(),
      };

      if (modalMode === "edit" && selectedEvent) {
        const { data, error } = await supabase
          .from("calendar_events")
          .update(payload)
          .eq("id", selectedEvent.sourceId)
          .eq("user_id", userId)
          .select(CALENDAR_EVENT_SELECT)
          .single();

        if (error) throw error;

        setCalendarEvents((previous) =>
          previous.map((item) => (item.id === data.id ? data : item))
        );
        setFeedback({
          type: "success",
          text: `Updated event "${data.title}".`,
        });
      } else {
        const { data, error } = await supabase
          .from("calendar_events")
          .insert({
            ...payload,
            user_id: userId,
          })
          .select(CALENDAR_EVENT_SELECT)
          .single();

        if (error) throw error;

        setCalendarEvents((previous) => [...previous, data]);
        setFeedback({
          type: "success",
          text: `Added event "${data.title}".`,
        });
      }

      setSelectedDate(eventDate);
      setCurrentDate(
        new Date(
          Number(eventDate.slice(0, 4)),
          Number(eventDate.slice(5, 7)) - 1,
          1
        )
      );
      setModalMode(null);
      setSelectedEvent(null);
      setFormError("");
    } catch (error) {
      setFormError(
        error?.message || "Unable to save calendar event. Please try again."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(eventItem) {
    if (!userId || !eventItem || eventItem.sourceType !== "calendar") return;

    if (!window.confirm("Are you sure you want to delete this event?")) {
      return;
    }

    setDeletingId(eventItem.sourceId);
    setFeedback({ type: "", text: "" });

    try {
      const { error } = await supabase
        .from("calendar_events")
        .delete()
        .eq("id", eventItem.sourceId)
        .eq("user_id", userId);

      if (error) throw error;

      setCalendarEvents((previous) =>
        previous.filter((item) => item.id !== eventItem.sourceId)
      );
      setModalMode(null);
      setSelectedEvent(null);
      setFeedback({
        type: "success",
        text: `Deleted event "${eventItem.title}".`,
      });
    } catch (error) {
      setFeedback({
        type: "error",
        text:
          error?.message || "Unable to delete this event. Please try again.",
      });
    } finally {
      setDeletingId(null);
    }
  }

  function getEventsForDate(dateString) {
    return filteredEvents.filter((event) => event.date === dateString);
  }

  function renderEvent(event, compact = false) {
    const isCancelled =
      event.sourceType === "interview" && event.status === "Cancelled";

    return (
      <button
        type="button"
        key={event.id}
        className={`calendar-event-chip ${eventTypeClass[event.type]} ${
          isCancelled ? "calendar-event-cancelled" : ""
        }`}
        onClick={(clickEvent) => {
          clickEvent.stopPropagation();
          openViewModal(event);
        }}
        title={`${event.title} • ${formatTime(event.time)}${
          isCancelled ? " (Cancelled)" : ""
        }`}
      >
        <span className="calendar-event-dot"></span>
        <span className="calendar-event-label">
          {compact ? event.title : `${event.title} · ${formatTime(event.time)}`}
        </span>
      </button>
    );
  }

  function renderMonthView() {
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const previousMonthDays = new Date(year, month, 0).getDate();
    const totalCells = Math.ceil((firstDay + daysInMonth) / 7) * 7;
    const todayStr = toDateString(new Date());

    return (
      <div className="calendar-month-grid">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
          <div className="calendar-weekday" key={day}>
            {day}
          </div>
        ))}

        {Array.from({ length: totalCells }, (_, index) => {
          let date;
          let outsideMonth = false;

          if (index < firstDay) {
            date = new Date(
              year,
              month - 1,
              previousMonthDays - firstDay + index + 1
            );
            outsideMonth = true;
          } else if (index >= firstDay + daysInMonth) {
            date = new Date(
              year,
              month + 1,
              index - firstDay - daysInMonth + 1
            );
            outsideMonth = true;
          } else {
            date = new Date(year, month, index - firstDay + 1);
          }

          const dateString = toDateString(date);
          const dayEvents = getEventsForDate(dateString);
          const isToday = dateString === todayStr;
          const isSelected = dateString === selectedDate;

          return (
            <button
              type="button"
              key={dateString}
              className={`calendar-day-cell
                ${outsideMonth ? "outside-month" : ""}
                ${isToday ? "today" : ""}
                ${isSelected ? "selected-day" : ""}`}
              onClick={() => setSelectedDate(dateString)}
              onDoubleClick={() => openAddModal(dateString)}
            >
              <span className="calendar-day-number">{date.getDate()}</span>

              <div className="calendar-day-events">
                {dayEvents.slice(0, 2).map((event) => {
                  const isCancelled =
                    event.sourceType === "interview" &&
                    event.status === "Cancelled";
                  return (
                    <span
                      key={event.id}
                      className={`calendar-mini-event ${
                        eventTypeClass[event.type]
                      } ${isCancelled ? "calendar-event-cancelled" : ""}`}
                      onClick={(clickEvent) => {
                        clickEvent.stopPropagation();
                        openViewModal(event);
                      }}
                    >
                      <span className="calendar-event-dot"></span>
                      {event.title}
                    </span>
                  );
                })}

                {dayEvents.length > 2 && (
                  <span className="calendar-more-events">
                    +{dayEvents.length - 2} more
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    );
  }

  function renderWeekView() {
    const start = new Date(currentDate);
    start.setDate(start.getDate() - start.getDay());

    return (
      <div className="calendar-week-grid">
        {Array.from({ length: 7 }, (_, index) => {
          const date = new Date(start);
          date.setDate(start.getDate() + index);
          const dateString = toDateString(date);
          const dayEvents = getEventsForDate(dateString);

          return (
            <div className="calendar-week-column" key={dateString}>
              <button
                type="button"
                className="calendar-week-date"
                onClick={() => setSelectedDate(dateString)}
              >
                <span>
                  {date.toLocaleDateString("en-US", { weekday: "short" })}
                </span>
                <strong>{date.getDate()}</strong>
              </button>

              <div className="calendar-week-events">
                {dayEvents.map((event) => renderEvent(event))}
                <button
                  type="button"
                  className="calendar-add-small"
                  onClick={() => openAddModal(dateString)}
                >
                  <Plus size={14} /> Add
                </button>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  function renderDayView() {
    const dayEvents = getEventsForDate(selectedDate);

    return (
      <div className="calendar-day-view">
        <div className="calendar-day-view-heading">
          <div>
            <span>Selected date</span>
            <h3>{formatDate(selectedDate)}</h3>
          </div>
          <button
            type="button"
            className="calendar-add-small"
            onClick={() => openAddModal(selectedDate)}
          >
            <Plus size={15} /> Add event
          </button>
        </div>

        {dayEvents.length > 0 ? (
          dayEvents.map((event) => {
            const isCancelled =
              event.sourceType === "interview" && event.status === "Cancelled";
            return (
              <div
                className={`calendar-day-event-card ${
                  isCancelled ? "calendar-event-cancelled" : ""
                }`}
                key={event.id}
              >
                <div
                  className={`calendar-event-type-marker ${
                    eventTypeClass[event.type]
                  }`}
                />
                <div>
                  <strong>{event.title}</strong>
                  <span>
                    {event.company || "Personal"} · {event.type}
                    {event.status ? ` · ${event.status}` : ""}
                  </span>
                  <span>
                    {formatTime(event.time)} ·{" "}
                    {event.location || "No location added"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => openViewModal(event)}
                  aria-label={`View ${event.title}`}
                >
                  <Eye size={17} />
                </button>
              </div>
            );
          })
        ) : (
          <div className="calendar-no-events">
            <CalendarDays size={30} />
            <p>No events scheduled for this day.</p>
            <button type="button" onClick={() => openAddModal(selectedDate)}>
              Add an event
            </button>
          </div>
        )}
      </div>
    );
  }

  const periodLabel =
    view === "Month"
      ? monthName
      : view === "Day"
      ? formatDate(selectedDate)
      : (() => {
          const start = new Date(currentDate);
          start.setDate(start.getDate() - start.getDay());
          const end = new Date(start);
          end.setDate(start.getDate() + 6);
          return `${formatDate(toDateString(start))} – ${formatDate(
            toDateString(end)
          )}`;
        })();

  const selectedSafeMeetingLink =
    selectedEvent?.sourceType === "interview"
      ? getSafeExternalUrl(selectedEvent.meeting_link)
      : null;

  return (
    <div className="calendar-page">
      {/* Heading */}
      <section className="calendar-page-heading">
        <div>
          <h1>Calendar</h1>
          <p>
            View and manage your interviews, application deadlines and other
            job search events.
          </p>
        </div>

        <button
          type="button"
          className="calendar-add-event-btn"
          onClick={() => openAddModal()}
        >
          <Plus size={18} />
          Add Event
        </button>
      </section>

      {feedback.text && (
        <div className={`calendar-feedback ${feedback.type}`} role="alert">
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
      <section className="calendar-summary-grid">
        <article className="calendar-summary-card calendar-summary-blue">
          <CalendarDays size={28} />
          <div>
            <h3>Total Events</h3>
            <strong>{totalEvents}</strong>
          </div>
        </article>

        <article className="calendar-summary-card calendar-summary-orange">
          <CalendarDays size={28} />
          <div>
            <h3>Upcoming Interviews</h3>
            <strong>{upcomingInterviewsCount}</strong>
          </div>
        </article>

        <article className="calendar-summary-card calendar-summary-green">
          <ClipboardList size={28} />
          <div>
            <h3>Deadlines</h3>
            <strong>{deadlineCount}</strong>
          </div>
        </article>

        <article className="calendar-summary-card calendar-summary-red">
          <Bell size={28} />
          <div>
            <h3>This Week</h3>
            <strong>{weekCount}</strong>
          </div>
        </article>
      </section>

      {/* Main Calendar and Right Panel */}
      <section className="calendar-main-grid">
        {/* Calendar Panel */}
        <div className="calendar-panel">
          <div className="calendar-panel-toolbar">
            <div className="calendar-period-controls">
              <button
                type="button"
                onClick={() => changePeriod(-1)}
                aria-label="Previous period"
              >
                <ChevronLeft size={20} />
              </button>
              <button
                type="button"
                onClick={() => changePeriod(1)}
                aria-label="Next period"
              >
                <ChevronRight size={20} />
              </button>
              <h2>{periodLabel}</h2>
              <button
                type="button"
                className="calendar-today-btn"
                onClick={goToToday}
              >
                Today
              </button>
            </div>

            <div className="calendar-view-switch">
              {["Month", "Week", "Day"].map((item) => (
                <button
                  type="button"
                  key={item}
                  className={view === item ? "active" : ""}
                  onClick={() => {
                    setView(item);
                    if (item === "Day") {
                      setSelectedDate(toDateString(currentDate));
                    }
                  }}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="calendar-loading">
              <LoaderCircle className="settings-spinner" size={28} />
              <span>Loading your calendar...</span>
            </div>
          ) : loadError ? (
            <div className="calendar-no-events">
              <AlertCircle size={28} />
              <p>{loadError}</p>
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
              >
                Retry
              </button>
            </div>
          ) : (
            <>
              {view === "Month" && renderMonthView()}
              {view === "Week" && renderWeekView()}
              {view === "Day" && renderDayView()}
            </>
          )}

          {/* Legend */}
          <div className="calendar-legend">
            <span>
              <i className="legend-interview"></i> Interview
            </span>
            <span>
              <i className="legend-deadline"></i> Deadline
            </span>
            <span>
              <i className="legend-other"></i> Other
            </span>
          </div>
        </div>

        {/* Right Side */}
        <aside className="calendar-side-panel">
          <div className="calendar-upcoming-panel">
            <div className="calendar-side-heading">
              <div>
                <CalendarDays size={21} />
                <h2>Upcoming Events</h2>
              </div>
              <span>{upcomingEvents.length} events</span>
            </div>

            {loading ? (
              <p className="calendar-empty-upcoming">Loading events...</p>
            ) : upcomingEvents.length > 0 ? (
              <div className="calendar-upcoming-list">
                {upcomingEvents.map((event) => (
                  <button
                    type="button"
                    className="calendar-upcoming-item"
                    key={event.id}
                    onClick={() => openViewModal(event)}
                  >
                    <div
                      className={`calendar-upcoming-date ${event.type.toLowerCase()}`}
                    >
                      <span>
                        {new Date(`${event.date}T00:00:00`)
                          .toLocaleDateString("en-US", { month: "short" })
                          .toUpperCase()}
                      </span>
                      <strong>
                        {new Date(`${event.date}T00:00:00`).getDate()}
                      </strong>
                    </div>

                    <div className="calendar-upcoming-info">
                      <strong>{event.title}</strong>
                      <span>
                        {event.type} · {formatTime(event.time)}
                      </span>
                    </div>

                    <span
                      className={`calendar-type-badge ${
                        eventTypeClass[event.type]
                      }`}
                    >
                      {event.type}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="calendar-empty-upcoming">No upcoming events.</p>
            )}
          </div>

          <div className="calendar-types-panel">
            <div className="calendar-side-heading">
              <div>
                <Tag size={20} />
                <h2>Event Types</h2>
              </div>
            </div>

            <div className="calendar-type-options">
              <button
                type="button"
                className={typeFilter === "Interview" ? "selected" : ""}
                onClick={() =>
                  setTypeFilter(
                    typeFilter === "Interview" ? "All Types" : "Interview"
                  )
                }
              >
                <i className="legend-interview"></i>
                Interview
              </button>
              <button
                type="button"
                className={typeFilter === "Deadline" ? "selected" : ""}
                onClick={() =>
                  setTypeFilter(
                    typeFilter === "Deadline" ? "All Types" : "Deadline"
                  )
                }
              >
                <i className="legend-deadline"></i>
                Deadline
              </button>
              <button
                type="button"
                className={typeFilter === "Other" ? "selected" : ""}
                onClick={() =>
                  setTypeFilter(
                    typeFilter === "Other" ? "All Types" : "Other"
                  )
                }
              >
                <i className="legend-other"></i>
                Other
              </button>
            </div>
          </div>

          <div className="calendar-selected-date-panel">
            <div className="calendar-side-heading">
              <div>
                <CalendarDays size={19} />
                <h2>Selected Date</h2>
              </div>
            </div>
            <strong>{formatDate(selectedDate)}</strong>
            <p>
              {selectedDateEvents.length} event
              {selectedDateEvents.length === 1 ? "" : "s"} on this date
            </p>
            <button type="button" onClick={() => openAddModal(selectedDate)}>
              <Plus size={15} /> Add event on this date
            </button>
          </div>
        </aside>
      </section>

      {/* Add / Edit / View Modal */}
      {modalMode && (
        <div className="calendar-modal-overlay" onClick={closeModal}>
          <div
            className="calendar-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="calendar-modal-heading">
              <div>
                <h2>
                  {modalMode === "add"
                    ? "Add New Event"
                    : modalMode === "edit"
                    ? "Edit Event"
                    : "Event Details"}
                </h2>
                <p>
                  {modalMode === "view"
                    ? "Review your calendar event."
                    : "Add details for your job search event."}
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

            {modalMode === "view" && selectedEvent ? (
              <div className="calendar-event-details">
                <div>
                  <span>Event</span>
                  <strong>{selectedEvent.title}</strong>
                </div>
                {selectedEvent.company && (
                  <div>
                    <span>Company</span>
                    <strong>{selectedEvent.company}</strong>
                  </div>
                )}
                {selectedEvent.role && (
                  <div>
                    <span>Job Role</span>
                    <strong>{selectedEvent.role}</strong>
                  </div>
                )}
                <div>
                  <span>Type</span>
                  <strong>{selectedEvent.type}</strong>
                </div>
                {selectedEvent.status && (
                  <div>
                    <span>Interview Status</span>
                    <strong>{selectedEvent.status}</strong>
                  </div>
                )}
                {selectedEvent.application && (
                  <div>
                    <span>Linked Application</span>
                    <strong>
                      {selectedEvent.application.company} —{" "}
                      {selectedEvent.application.role} (
                      {selectedEvent.application.status})
                    </strong>
                  </div>
                )}
                <div>
                  <span>Date</span>
                  <strong>{formatDate(selectedEvent.date)}</strong>
                </div>
                <div>
                  <span>Time</span>
                  <strong>{formatTime(selectedEvent.time)}</strong>
                </div>
                <div>
                  <span>Location</span>
                  <strong>{selectedEvent.location || "Not provided"}</strong>
                </div>
                {selectedSafeMeetingLink && (
                  <div>
                    <span>Meeting Link</span>
                    <a
                      href={selectedSafeMeetingLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="calendar-detail-link"
                    >
                      {selectedSafeMeetingLink}
                      <ExternalLink size={14} />
                    </a>
                  </div>
                )}
                <div>
                  <span>Description</span>
                  <strong>{selectedEvent.description || "No description"}</strong>
                </div>

                {selectedEvent.sourceType === "interview" ? (
                  <>
                    <div className="calendar-sync-note">
                      <Info size={16} />
                      <span>
                        Synced automatically from your Interviews module. Edit
                        or delete this schedule from the Interviews page.
                      </span>
                    </div>
                    <div className="calendar-modal-actions">
                      <button
                        type="button"
                        className="calendar-save-btn"
                        onClick={closeModal}
                      >
                        Close
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="calendar-modal-actions">
                    <button
                      type="button"
                      className="calendar-delete-btn"
                      disabled={deletingId === selectedEvent.sourceId}
                      onClick={() => handleDelete(selectedEvent)}
                    >
                      <Trash2 size={15} />
                      {deletingId === selectedEvent.sourceId
                        ? "Deleting..."
                        : "Delete"}
                    </button>
                    <button
                      type="button"
                      className="calendar-edit-btn"
                      onClick={() => openEditModal(selectedEvent)}
                    >
                      <Pencil size={15} /> Edit Event
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <form onSubmit={handleSubmit}>
                {formError && (
                  <div className="calendar-form-error" role="alert">
                    <AlertCircle size={16} />
                    <span>{formError}</span>
                  </div>
                )}

                {applicationsList.length > 0 && (
                  <>
                    <label htmlFor="event-application">
                      Linked Application (Optional)
                    </label>
                    <select
                      id="event-application"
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

                <label htmlFor="event-title">Event Title *</label>
                <input
                  id="event-title"
                  name="title"
                  value={form.title}
                  onChange={handleFormChange}
                  placeholder="e.g. Google – Application Deadline"
                  required
                />

                <label htmlFor="event-company">Company / Organisation</label>
                <input
                  id="event-company"
                  name="company"
                  value={form.company}
                  onChange={handleFormChange}
                  placeholder="e.g. Google or Personal"
                />

                <div className="calendar-form-row">
                  <div>
                    <label htmlFor="event-type">Event Type *</label>
                    <select
                      id="event-type"
                      name="event_type"
                      value={form.event_type}
                      onChange={handleFormChange}
                    >
                      {ALLOWED_EVENT_TYPES.map((typeOption) => (
                        <option key={typeOption} value={typeOption}>
                          {typeOption}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="event-date">Date *</label>
                    <input
                      id="event-date"
                      type="date"
                      name="event_date"
                      value={form.event_date}
                      onChange={handleFormChange}
                      required
                    />
                  </div>
                </div>

                <label htmlFor="event-time">Time</label>
                <input
                  id="event-time"
                  type="time"
                  name="event_time"
                  value={form.event_time}
                  onChange={handleFormChange}
                />

                <label htmlFor="event-location">Location / Meeting Link</label>
                <input
                  id="event-location"
                  name="location"
                  value={form.location}
                  onChange={handleFormChange}
                  placeholder="e.g. Google Meet or office address"
                />

                <label htmlFor="event-description">Description</label>
                <textarea
                  id="event-description"
                  name="description"
                  value={form.description}
                  onChange={handleFormChange}
                  placeholder="Add event notes..."
                  rows="3"
                />

                <div className="calendar-modal-actions">
                  <button
                    type="button"
                    className="calendar-cancel-btn"
                    onClick={closeModal}
                    disabled={saving}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="calendar-save-btn"
                    disabled={saving}
                  >
                    {saving
                      ? "Saving..."
                      : modalMode === "add"
                      ? "Add Event"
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

export default Calendar;
