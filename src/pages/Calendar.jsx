
import { useMemo, useState } from "react";
import {
  CalendarDays,
  ClipboardList,
  Bell,
  ChevronLeft,
  ChevronRight,
  Plus,
  Search,
  Pencil,
  Eye,
  Trash2,
  X,
  Clock3,
  MapPin,
  Video,
  Tag,
} from "lucide-react";

const initialEvents = [
  {
    id: 1,
    title: "Google – Round 1",
    company: "Google",
    type: "Interview",
    date: "2026-12-15",
    time: "10:00",
    location: "Google Meet",
    description: "Frontend Developer interview",
  },
  {
    id: 2,
    title: "Adobe – Technical",
    company: "Adobe",
    type: "Interview",
    date: "2026-12-20",
    time: "14:00",
    location: "Microsoft Teams",
    description: "UI Developer technical round",
  },
  {
    id: 3,
    title: "Microsoft – HR",
    company: "Microsoft",
    type: "Interview",
    date: "2026-12-05",
    time: "11:00",
    location: "Microsoft Office",
    description: "HR interview",
  },
  {
    id: 4,
    title: "TCS – Application Deadline",
    company: "TCS",
    type: "Deadline",
    date: "2026-12-24",
    time: "23:59",
    location: "",
    description: "Last date to submit application",
  },
  {
    id: 5,
    title: "TCS – HR Round",
    company: "TCS",
    type: "Interview",
    date: "2026-12-28",
    time: "15:00",
    location: "Google Meet",
    description: "HR interview",
  },
  {
    id: 6,
    title: "Amazon – Application Deadline",
    company: "Amazon",
    type: "Deadline",
    date: "2026-12-30",
    time: "23:59",
    location: "",
    description: "Last date to submit application",
  },
  {
    id: 7,
    title: "Portfolio Review",
    company: "Personal",
    type: "Other",
    date: "2026-12-10",
    time: "17:00",
    location: "",
    description: "Review and update portfolio",
  },
  {
    id: 8,
    title: "Resume Update",
    company: "Personal",
    type: "Other",
    date: "2026-12-18",
    time: "12:00",
    location: "",
    description: "Update resume for job applications",
  },
];

const eventTypeClass = {
  Interview: "calendar-event-interview",
  Deadline: "calendar-event-deadline",
  Other: "calendar-event-other",
};

function Calendar() {
  const today = new Date();
  const [events, setEvents] = useState(initialEvents);
  const [currentDate, setCurrentDate] = useState(
    new Date(2026, 11, 1)
  );
  const [view, setView] = useState("Month");
  const [selectedDate, setSelectedDate] = useState("2026-12-09");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("All Types");
  const [modalMode, setModalMode] = useState(null);
  const [selectedEvent, setSelectedEvent] = useState(null);

  const [form, setForm] = useState({
    title: "",
    company: "",
    type: "Interview",
    date: "2026-12-09",
    time: "10:00",
    location: "",
    description: "",
  });

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const monthName = currentDate.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  const filteredEvents = useMemo(() => {
    return events.filter((event) => {
      const matchesSearch =
        event.title.toLowerCase().includes(search.toLowerCase()) ||
        event.company.toLowerCase().includes(search.toLowerCase());

      const matchesType =
        typeFilter === "All Types" || event.type === typeFilter;

      return matchesSearch && matchesType;
    });
  }, [events, search, typeFilter]);

  const upcomingEvents = useMemo(() => {
    const todayString = [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, "0"),
      String(today.getDate()).padStart(2, "0"),
    ].join("-");

    return filteredEvents
      .filter((event) => event.date >= todayString)
      .sort(
        (a, b) =>
          new Date(`${a.date}T${a.time}`) -
          new Date(`${b.date}T${b.time}`)
      )
      .slice(0, 5);
  }, [filteredEvents]);

  const totalEvents = events.length;
  const interviewCount = events.filter(
    (event) => event.type === "Interview"
  ).length;
  const deadlineCount = events.filter(
    (event) => event.type === "Deadline"
  ).length;

  const weekCount = events.filter((event) => {
    const eventDate = new Date(`${event.date}T00:00:00`);
    const start = new Date(today);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(start.getDate() + 7);

    return eventDate >= start && eventDate < end;
  }).length;

  const selectedDateEvents = filteredEvents.filter(
    (event) => event.date === selectedDate
  );

  function toDateString(date) {
    const yearValue = date.getFullYear();
    const monthValue = String(date.getMonth() + 1).padStart(2, "0");
    const dayValue = String(date.getDate()).padStart(2, "0");

    return `${yearValue}-${monthValue}-${dayValue}`;
  }

  function formatDate(dateString) {
    if (!dateString) return "—";

    return new Date(`${dateString}T00:00:00`).toLocaleDateString(
      "en-GB",
      {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }
    );
  }

  function formatTime(time) {
    if (!time) return "";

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
    setCurrentDate(new Date(today.getFullYear(), today.getMonth(), today.getDate()));
    setSelectedDate(toDateString(today));
  }

  function openAddModal(date = selectedDate) {
    setForm({
      title: "",
      company: "",
      type: "Interview",
      date,
      time: "10:00",
      location: "",
      description: "",
    });
    setSelectedEvent(null);
    setModalMode("add");
  }

  function openEditModal(event) {
    setSelectedEvent(event);
    setForm({ ...event });
    setModalMode("edit");
  }

  function openViewModal(event) {
    setSelectedEvent(event);
    setModalMode("view");
  }

  function closeModal() {
    setModalMode(null);
    setSelectedEvent(null);
  }

  function handleFormChange(event) {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  }

  function handleSubmit(event) {
    event.preventDefault();

    if (modalMode === "edit" && selectedEvent) {
      setEvents((previous) =>
        previous.map((item) =>
          item.id === selectedEvent.id ? { ...item, ...form } : item
        )
      );
    } else {
      setEvents((previous) => [
        ...previous,
        { id: Date.now(), ...form },
      ]);
    }

    setSelectedDate(form.date);
    setCurrentDate(
      new Date(
        Number(form.date.slice(0, 4)),
        Number(form.date.slice(5, 7)) - 1,
        1
      )
    );
    closeModal();
  }

  function handleDelete(id) {
    if (!window.confirm("Are you sure you want to delete this event?")) {
      return;
    }

    setEvents((previous) => previous.filter((item) => item.id !== id));
    closeModal();
  }

  function getEventsForDate(dateString) {
    return filteredEvents.filter((event) => event.date === dateString);
  }

  function renderEvent(event, compact = false) {
    return (
      <button
        key={event.id}
        className={`calendar-event-chip ${eventTypeClass[event.type]}`}
        onClick={(clickEvent) => {
          clickEvent.stopPropagation();
          openViewModal(event);
        }}
        title={`${event.title} • ${formatTime(event.time)}`}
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

    return (
      <div className="calendar-month-grid">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
          (day) => (
            <div className="calendar-weekday" key={day}>
              {day}
            </div>
          )
        )}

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
          const isToday = dateString === toDateString(today);
          const isSelected = dateString === selectedDate;

          return (
            <button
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
                {dayEvents.slice(0, 2).map((event) => (
                  <span
                    key={event.id}
                    className={`calendar-mini-event ${eventTypeClass[event.type]}`}
                    onClick={(clickEvent) => {
                      clickEvent.stopPropagation();
                      openViewModal(event);
                    }}
                  >
                    <span className="calendar-event-dot"></span>
                    {event.title}
                  </span>
                ))}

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
                className="calendar-week-date"
                onClick={() => setSelectedDate(dateString)}
              >
                <span>{date.toLocaleDateString("en-US", { weekday: "short" })}</span>
                <strong>{date.getDate()}</strong>
              </button>

              <div className="calendar-week-events">
                {dayEvents.map((event) => renderEvent(event))}
                <button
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
            className="calendar-add-small"
            onClick={() => openAddModal(selectedDate)}
          >
            <Plus size={15} /> Add event
          </button>
        </div>

        {dayEvents.length > 0 ? (
          dayEvents.map((event) => (
            <div className="calendar-day-event-card" key={event.id}>
              <div className={`calendar-event-type-marker ${eventTypeClass[event.type]}`} />
              <div>
                <strong>{event.title}</strong>
                <span>{event.company} · {event.type}</span>
                <span>{formatTime(event.time)} · {event.location || "No location added"}</span>
              </div>
              <button onClick={() => openViewModal(event)}>
                <Eye size={17} />
              </button>
            </div>
          ))
        ) : (
          <div className="calendar-no-events">
            <CalendarDays size={30} />
            <p>No events scheduled for this day.</p>
            <button onClick={() => openAddModal(selectedDate)}>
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
          return `${formatDate(toDateString(start))} – ${formatDate(toDateString(end))}`;
        })();

  return (
    <div className="calendar-page">

      {/* Heading */}
      <section className="calendar-page-heading">
        <div>
          <h1>Calendar</h1>
          <p>
            View and manage your interviews, application deadlines and other job search events.
          </p>
        </div>

        <button className="calendar-add-event-btn" onClick={() => openAddModal()}>
          <Plus size={18} />
          Add Event
        </button>
      </section>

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
            <h3>Interviews</h3>
            <strong>{interviewCount}</strong>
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
              <button onClick={() => changePeriod(-1)} aria-label="Previous period">
                <ChevronLeft size={20} />
              </button>
              <button onClick={() => changePeriod(1)} aria-label="Next period">
                <ChevronRight size={20} />
              </button>
              <h2>{periodLabel}</h2>
              <button className="calendar-today-btn" onClick={goToToday}>
                Today
              </button>
            </div>

            <div className="calendar-view-switch">
              {["Month", "Week", "Day"].map((item) => (
                <button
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

          {view === "Month" && renderMonthView()}
          {view === "Week" && renderWeekView()}
          {view === "Day" && renderDayView()}

          {/* Legend */}
          <div className="calendar-legend">
            <span><i className="legend-interview"></i> Interview</span>
            <span><i className="legend-deadline"></i> Deadline</span>
            <span><i className="legend-other"></i> Other</span>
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

            {upcomingEvents.length > 0 ? (
              <div className="calendar-upcoming-list">
                {upcomingEvents.map((event) => (
                  <button
                    className="calendar-upcoming-item"
                    key={event.id}
                    onClick={() => openViewModal(event)}
                  >
                    <div className={`calendar-upcoming-date ${event.type.toLowerCase()}`}>
                      <span>{new Date(`${event.date}T00:00:00`).toLocaleDateString("en-US", { month: "short" }).toUpperCase()}</span>
                      <strong>{new Date(`${event.date}T00:00:00`).getDate()}</strong>
                    </div>

                    <div className="calendar-upcoming-info">
                      <strong>{event.title}</strong>
                      <span>{event.type} · {formatTime(event.time)}</span>
                    </div>

                    <span className={`calendar-type-badge ${eventTypeClass[event.type]}`}>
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
                className={typeFilter === "Interview" ? "selected" : ""}
                onClick={() => setTypeFilter(typeFilter === "Interview" ? "All Types" : "Interview")}
              >
                <i className="legend-interview"></i>
                Interview
              </button>
              <button
                className={typeFilter === "Deadline" ? "selected" : ""}
                onClick={() => setTypeFilter(typeFilter === "Deadline" ? "All Types" : "Deadline")}
              >
                <i className="legend-deadline"></i>
                Deadline
              </button>
              <button
                className={typeFilter === "Other" ? "selected" : ""}
                onClick={() => setTypeFilter(typeFilter === "Other" ? "All Types" : "Other")}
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
            <button onClick={() => openAddModal(selectedDate)}>
              <Plus size={15} /> Add event on this date
            </button>
          </div>
        </aside>
      </section>

      {/* Add / Edit / View Modal */}
      {modalMode && (
        <div className="calendar-modal-overlay" onClick={closeModal}>
          <div className="calendar-modal" onClick={(event) => event.stopPropagation()}>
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
              <button onClick={closeModal} aria-label="Close modal">
                <X size={20} />
              </button>
            </div>

            {modalMode === "view" ? (
              <div className="calendar-event-details">
                <div><span>Event</span><strong>{selectedEvent.title}</strong></div>
                <div><span>Company</span><strong>{selectedEvent.company}</strong></div>
                <div><span>Type</span><strong>{selectedEvent.type}</strong></div>
                <div><span>Date</span><strong>{formatDate(selectedEvent.date)}</strong></div>
                <div><span>Time</span><strong>{formatTime(selectedEvent.time)}</strong></div>
                <div><span>Location</span><strong>{selectedEvent.location || "Not provided"}</strong></div>
                <div><span>Description</span><strong>{selectedEvent.description || "No description"}</strong></div>

                <div className="calendar-modal-actions">
                  <button
                    className="calendar-delete-btn"
                    onClick={() => handleDelete(selectedEvent.id)}
                  >
                    <Trash2 size={15} /> Delete
                  </button>
                  <button
                    className="calendar-edit-btn"
                    onClick={() => openEditModal(selectedEvent)}
                  >
                    <Pencil size={15} /> Edit Event
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit}>
                <label htmlFor="event-title">Event Title</label>
                <input
                  id="event-title"
                  name="title"
                  value={form.title}
                  onChange={handleFormChange}
                  placeholder="e.g. Google – Technical Interview"
                  required
                />

                <label htmlFor="event-company">Company / Organisation</label>
                <input
                  id="event-company"
                  name="company"
                  value={form.company}
                  onChange={handleFormChange}
                  placeholder="e.g. Google"
                  required
                />

                <div className="calendar-form-row">
                  <div>
                    <label htmlFor="event-type">Event Type</label>
                    <select
                      id="event-type"
                      name="type"
                      value={form.type}
                      onChange={handleFormChange}
                    >
                      <option>Interview</option>
                      <option>Deadline</option>
                      <option>Other</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="event-date">Date</label>
                    <input
                      id="event-date"
                      type="date"
                      name="date"
                      value={form.date}
                      onChange={handleFormChange}
                      required
                    />
                  </div>
                </div>

                <label htmlFor="event-time">Time</label>
                <input
                  id="event-time"
                  type="time"
                  name="time"
                  value={form.time}
                  onChange={handleFormChange}
                  required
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
                  >
                    Cancel
                  </button>
                  <button type="submit" className="calendar-save-btn">
                    {modalMode === "add" ? "Add Event" : "Save Changes"}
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
