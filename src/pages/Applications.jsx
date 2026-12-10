
import { useEffect, useMemo, useState } from "react";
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
  X,
  Mail,
  Zap,
  CircleHelp,
  Plus,
  Eye,
  Pencil,
  Trash2,
  LoaderCircle,
  AlertCircle,
  ExternalLink,
  Link2,
  Unlink,
} from "lucide-react";
import { supabase } from "../lib/supabaseClient";
import CompanyLogo from "../components/CompanyLogo";

const ALLOWED_STATUSES = [
  "Applied",
  "Interview",
  "Offer",
  "Rejected",
  "Withdrawn",
];

const statusOptions = [
  "All Status",
  "Applied",
  "Interview",
  "Offer",
  "Rejected",
  "Withdrawn",
];

const APPLICATION_SELECT =
  "id, user_id, company, role, status, applied_on, job_url, location, job_type, next_step, notes, source, created_at, updated_at, company_id, sync_metadata, companies(id, name, domain, logo_url, verification_status)";

const EMAIL_CATEGORIES = [
  "Application confirmation",
  "Application received",
  "Shortlisted",
  "Interview invitation",
  "Interview rescheduled",
  "Assessment invitation",
  "Assessment completed",
  "Offer received",
  "Offer accepted",
  "Offer rejected",
  "Application rejected",
  "Application withdrawn",
  "Other job-related email",
  "Not job-related",
];

const CONNECTED_EMAIL_SELECT =
  "id, provider, email_address, connection_status, sync_status, last_synced_at, last_error, has_more_pages, sync_stats, updated_at";

function getTodayDateString() {
  return new Date().toISOString().slice(0, 10);
}

function getDefaultNextStep(status) {
  switch (status) {
    case "Interview":
      return "Interview scheduled";
    case "Offer":
      return "Offer received";
    case "Rejected":
      return "Application closed";
    case "Withdrawn":
      return "Application withdrawn";
    default:
      return "Awaiting response";
  }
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

function formatSourceLabel(source) {
  return source === "AI" ? "Gmail (AI)" : "Manual";
}

function formatRelativeTime(timestamp) {
  if (!timestamp) return "—";

  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "—";

  const diffMs = Date.now() - date.getTime();
  const diffMinutes = Math.floor(diffMs / 60000);

  if (diffMinutes < 1) return "Just now";
  if (diffMinutes < 60) {
    return `${diffMinutes} min${diffMinutes === 1 ? "" : "s"} ago`;
  }

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours} hour${diffHours === 1 ? "" : "s"} ago`;
  }

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) {
    return `${diffDays} day${diffDays === 1 ? "" : "s"} ago`;
  }

  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatLastSyncedDate(timestamp) {
  if (!timestamp) return "Not synced yet";

  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "Not synced yet";

  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getGmailStatusMeta(gmailAccount, isSyncing = false) {
  if (!gmailAccount) {
    return { label: "Not connected", tone: "pending" };
  }

  const connectionStatus = gmailAccount.connection_status;
  const syncStatus = gmailAccount.sync_status;

  if (isSyncing || (connectionStatus === "Connected" && syncStatus === "Syncing")) {
    return { label: "Syncing", tone: "syncing" };
  }

  if (connectionStatus === "Disconnected") {
    return { label: "Disconnected", tone: "disconnected" };
  }

  if (
    connectionStatus === "Expired" ||
    (connectionStatus === "Connected" && syncStatus === "Expired")
  ) {
    return { label: "Expired", tone: "expired" };
  }

  if (
    connectionStatus === "Error" ||
    (connectionStatus === "Connected" && syncStatus === "Error")
  ) {
    return { label: "Error", tone: "error" };
  }

  if (connectionStatus === "Connected") {
    return { label: "Connected", tone: "connected" };
  }

  return {
    label: connectionStatus || "Disconnected",
    tone: "disconnected",
  };
}

function getGmailOAuthFeedbackMessage(status, reason) {
  if (status === "connected") {
    return {
      type: "success",
      text: "Gmail account connected successfully with read-only access.",
    };
  }

  if (status === "cancelled") {
    return {
      type: "error",
      text: "Gmail connection was cancelled. No Gmail permissions were granted.",
    };
  }

  switch (reason) {
    case "missing_refresh_token":
      return {
        type: "error",
        text: "Google did not return an offline refresh token. Remove ApplyTrack from your Google Account permissions if previously linked, then try connecting again.",
      };
    case "insufficient_scope":
      return {
        type: "error",
        text: "Read-only Gmail permission is required to connect your account.",
      };
    case "code_exchange_failed":
      return {
        type: "error",
        text: "Google authorization could not be completed. Please try connecting Gmail again.",
      };
    case "gmail_profile_failed":
      return {
        type: "error",
        text: "Connected to Google, but could not read your Gmail profile. Ensure the Gmail API is enabled in Google Cloud Console.",
      };
    case "server_error":
      return {
        type: "error",
        text: "Gmail callback hit a server error (token encryption or database save failed). Check GMAIL_TOKEN_ENCRYPTION_KEY (64 hex chars) and Edge Function logs.",
      };
    case "oauth_error":
    case "missing_code":
    case "missing_gmail_address":
      return {
        type: "error",
        text: "Google did not complete the Gmail authorization response. Please try connecting Gmail again.",
      };
    default:
      return {
        type: "error",
        text: "Unable to connect Gmail right now. Please try again.",
      };
  }
}

async function extractEdgeFunctionPayload(error, fallbackMessage) {
  if (!error) return { message: fallbackMessage, account: null, code: null };

  const context = error.context;
  if (context && typeof context.json === "function") {
    try {
      const payload = await context.json();
      if (payload && typeof payload === "object") {
        const message =
          typeof payload.error === "string" && payload.error.trim()
            ? payload.error.trim()
            : fallbackMessage;
        return {
          message,
          account: payload.account || null,
          code: typeof payload.code === "string" ? payload.code : null,
        };
      }
    } catch {
      // Ignore response parsing failure and fall back cleanly
    }
  }

  if (typeof error.message === "string" && error.message.trim()) {
    if (!error.message.includes("non-2xx status code")) {
      return { message: error.message.trim(), account: null, code: null };
    }
  }

  const rawMsg = typeof error.message === "string" ? error.message : "";
  if (
    error.name === "FunctionsFetchError" ||
    /failed to send a request to the edge function/i.test(rawMsg)
  ) {
    return {
      message:
        "Could not reach the Gmail Edge Function from your browser. Check your internet/VPN/ad-blocker for *.supabase.co and ensure you are on http://localhost:5173.",
      account: null,
      code: "EDGE_FUNCTION_UNREACHABLE",
    };
  }

  return { message: fallbackMessage, account: null, code: null };
}

async function extractEdgeFunctionError(error, fallbackMessage) {
  const payload = await extractEdgeFunctionPayload(error, fallbackMessage);
  return payload.message;
}

function createEmptyForm() {
  return {
    company: "",
    role: "",
    status: "Applied",
    applied_on: getTodayDateString(),
    next_step: "",
    job_type: "",
    location: "",
    job_url: "",
    notes: "",
  };
}

function Applications() {
  const [userId, setUserId] = useState(null);
  const [applications, setApplications] = useState([]);
  const [companiesDirectory, setCompaniesDirectory] = useState([]);
  const [gmailAccount, setGmailAccount] = useState(null);
  const [gmailHistoryCount, setGmailHistoryCount] = useState(0);
  const [emailDetections, setEmailDetections] = useState([]);
  const [detectionsModalOpen, setDetectionsModalOpen] = useState(false);
  const [editingDetectionId, setEditingDetectionId] = useState(null);
  const [detectionForm, setDetectionForm] = useState({
    email_category: "Other job-related email",
    detected_company: "",
    detected_role: "",
    detected_status: "",
  });
  const [savingDetection, setSavingDetection] = useState(false);
  const [gmailError, setGmailError] = useState("");
  const [gmailActionLoading, setGmailActionLoading] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [feedback, setFeedback] = useState(() => {
    const currentUrl = new URL(window.location.href);
    const gmailOAuthStatus = currentUrl.searchParams.get("gmail_oauth");
    if (!gmailOAuthStatus) {
      return { type: "", text: "" };
    }

    const gmailOAuthReason = currentUrl.searchParams.get("gmail_reason") || "";
    return getGmailOAuthFeedbackMessage(gmailOAuthStatus, gmailOAuthReason);
  });

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All Status");
  const [companyFilter, setCompanyFilter] = useState("All Companies");
  const [sortOrder, setSortOrder] = useState("latest");
  const [activeTab, setActiveTab] = useState("All Applications");

  const [modalMode, setModalMode] = useState(null);
  const [selectedApplication, setSelectedApplication] = useState(null);
  const [form, setForm] = useState(createEmptyForm);
  const [formError, setFormError] = useState("");
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    const currentUrl = new URL(window.location.href);
    if (!currentUrl.searchParams.has("gmail_oauth")) return;

    currentUrl.searchParams.delete("gmail_oauth");
    currentUrl.searchParams.delete("gmail_reason");
    const nextSearch = currentUrl.searchParams.toString();
    const cleanedUrl = `${currentUrl.pathname}${
      nextSearch ? `?${nextSearch}` : ""
    }${currentUrl.hash}`;
    window.history.replaceState({}, document.title, cleanedUrl || "/");
  }, []);

  useEffect(() => {
    let active = true;

    async function fetchApplicationsData() {
      setLoading(true);
      setLoadError("");
      setGmailError("");

      const { data: userData, error: userError } =
        await supabase.auth.getUser();

      if (!active) return;

      if (userError || !userData?.user) {
        setUserId(null);
        setApplications([]);
        setGmailAccount(null);
        setGmailHistoryCount(0);
        setLoadError(
          "Your session could not be verified. Please sign in again."
        );
        setLoading(false);
        return;
      }

      const currentUserId = userData.user.id;
      setUserId(currentUserId);

      const [
        appsResult,
        companiesResult,
        gmailAccountResult,
        gmailHistoryResult,
      ] = await Promise.all([
        supabase
          .from("applications")
          .select(APPLICATION_SELECT)
          .eq("user_id", currentUserId)
          .order("applied_on", { ascending: false })
          .order("created_at", { ascending: false }),
        supabase
          .from("companies")
          .select("id, name, normalized_name, domain")
          .order("name", { ascending: true }),
        supabase
          .from("connected_email_accounts")
          .select(CONNECTED_EMAIL_SELECT)
          .eq("user_id", currentUserId)
          .eq("provider", "Gmail")
          .order("updated_at", { ascending: false }),
        supabase
          .from("email_sync_history")
          .select(
            "id, application_id, email_message_id, thread_id, sender_domain, email_subject, detected_company, detected_role, detected_status, email_category, processing_status, extracted_details, processed_at",
            { count: "exact" }
          )
          .eq("user_id", currentUserId)
          .order("processed_at", { ascending: false })
          .limit(30),
      ]);

      if (!active) return;

      if (appsResult.error) {
        setApplications([]);
        const msg = appsResult.error.message || "";
        setLoadError(
          /failed to fetch|networkerror|load failed/i.test(msg)
            ? "Unable to reach Supabase from your browser. Check your internet connection, VPN, or ad-blocker."
            : `Unable to load your applications right now (${msg || "database error"}).`
        );
      } else {
        setApplications(appsResult.data || []);
      }

      if (!companiesResult.error && companiesResult.data) {
        setCompaniesDirectory(companiesResult.data);
      }

      if (gmailAccountResult.error) {
        setGmailAccount(null);
        setGmailError("Unable to load Gmail connection status right now.");
      } else {
        const accounts = gmailAccountResult.data || [];
        const preferredAccount =
          accounts.find((item) => item.connection_status === "Connected") ||
          accounts[0] ||
          null;
        setGmailAccount(preferredAccount);
      }

      if (!gmailHistoryResult.error && typeof gmailHistoryResult.count === "number") {
        setGmailHistoryCount(gmailHistoryResult.count);
        setEmailDetections(gmailHistoryResult.data || []);
      } else {
        setGmailHistoryCount(0);
      }

      setLoading(false);
    }

    fetchApplicationsData();

    return () => {
      active = false;
    };
  }, [reloadNonce]);

  const totalApplications = applications.length;
  const appliedCount = applications.filter(
    (item) => item.status === "Applied"
  ).length;
  const interviewCount = applications.filter(
    (item) => item.status === "Interview"
  ).length;
  const offerCount = applications.filter(
    (item) => item.status === "Offer"
  ).length;
  const rejectedCount = applications.filter(
    (item) => item.status === "Rejected"
  ).length;
  const withdrawnCount = applications.filter(
    (item) => item.status === "Withdrawn"
  ).length;

  const companies = useMemo(
    () =>
      [...new Set(applications.map((item) => item.company).filter(Boolean))].sort(
        (a, b) => a.localeCompare(b)
      ),
    [applications]
  );

  const filteredApplications = useMemo(() => {
    let result = [...applications];

    if (search.trim()) {
      const query = search.toLowerCase();
      result = result.filter(
        (item) =>
          item.company.toLowerCase().includes(query) ||
          item.role.toLowerCase().includes(query) ||
          (item.location || "").toLowerCase().includes(query)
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
      const dateA = new Date(a.applied_on || a.created_at || 0).getTime();
      const dateB = new Date(b.applied_on || b.created_at || 0).getTime();
      if (dateA !== dateB) {
        return sortOrder === "latest" ? dateB - dateA : dateA - dateB;
      }
      const createdA = new Date(a.created_at || 0).getTime();
      const createdB = new Date(b.created_at || 0).getTime();
      return sortOrder === "latest" ? createdB - createdA : createdA - createdB;
    });

    return result;
  }, [applications, search, statusFilter, companyFilter, sortOrder, activeTab]);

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

  function getNextStepIcon(status) {
    if (status === "Interview") return CalendarDays;
    if (status === "Offer") return CheckCircle2;
    if (status === "Rejected" || status === "Withdrawn") return XCircle;
    return Clock3;
  }

  function changeTab(tab) {
    setActiveTab(tab);
    setStatusFilter("All Status");
  }

  function clearFilters() {
    setSearch("");
    setStatusFilter("All Status");
    setCompanyFilter("All Companies");
    setSortOrder("latest");
    setActiveTab("All Applications");
  }

  function openAddModal() {
    setSelectedApplication(null);
    setForm(createEmptyForm());
    setFormError("");
    setModalMode("add");
  }

  function openViewModal(application) {
    setSelectedApplication(application);
    setFormError("");
    setModalMode("view");
  }

  function openEditModal(application) {
    setSelectedApplication(application);
    setForm({
      company: application.company || "",
      role: application.role || "",
      status: ALLOWED_STATUSES.includes(application.status)
        ? application.status
        : "Applied",
      applied_on: application.applied_on || getTodayDateString(),
      next_step: application.next_step || "",
      job_type: application.job_type || "",
      location: application.location || "",
      job_url: application.job_url || "",
      notes: application.notes || "",
    });
    setFormError("");
    setModalMode("edit");
  }

  function closeModal() {
    if (saving) return;
    setModalMode(null);
    setSelectedApplication(null);
    setFormError("");
  }

  function handleFormChange(event) {
    const { name, value } = event.target;
    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  async function resolveCompanyId(companyName) {
    const normalized = companyName.trim().toLowerCase();
    if (!normalized) return null;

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

    return null;
  }

  async function hasDuplicateApplication(companyName, roleName, excludeId) {
    const normalizedCompany = companyName.trim().toLowerCase();
    const normalizedRole = roleName.trim().toLowerCase();

    const localMatch = applications.some(
      (item) =>
        item.id !== excludeId &&
        item.company.trim().toLowerCase() === normalizedCompany &&
        item.role.trim().toLowerCase() === normalizedRole
    );
    if (localMatch) return true;

    const { data, error } = await supabase
      .from("applications")
      .select("id, company, role")
      .eq("user_id", userId);

    if (error || !data) return false;

    return data.some(
      (item) =>
        item.id !== excludeId &&
        item.company.trim().toLowerCase() === normalizedCompany &&
        item.role.trim().toLowerCase() === normalizedRole
    );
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
    const status = form.status;
    const appliedOn = form.applied_on;
    const rawJobUrl = form.job_url.trim();

    if (!company) {
      setFormError("Company name is required.");
      return;
    }

    if (!role) {
      setFormError("Job role is required.");
      return;
    }

    if (!ALLOWED_STATUSES.includes(status)) {
      setFormError("Please select a valid application status.");
      return;
    }

    if (!appliedOn) {
      setFormError("Applied date is required.");
      return;
    }

    let safeJobUrl = null;
    if (rawJobUrl) {
      safeJobUrl = getSafeExternalUrl(rawJobUrl);
      if (!safeJobUrl) {
        setFormError(
          "Job URL must be a valid link starting with http:// or https://."
        );
        return;
      }
    }

    setSaving(true);

    try {
      const excludeId =
        modalMode === "edit" && selectedApplication
          ? selectedApplication.id
          : null;

      const isDuplicate = await hasDuplicateApplication(
        company,
        role,
        excludeId
      );
      if (isDuplicate) {
        setFormError(
          `An application for ${company} — ${role} already exists.`
        );
        setSaving(false);
        return;
      }

      const companyId = await resolveCompanyId(company);
      const nextStep =
        form.next_step.trim() || getDefaultNextStep(status);

      const payload = {
        company,
        role,
        status,
        applied_on: appliedOn,
        next_step: nextStep,
        job_type: form.job_type.trim() || null,
        location: form.location.trim() || null,
        job_url: safeJobUrl,
        notes: form.notes.trim() || null,
        company_id: companyId,
        updated_at: new Date().toISOString(),
      };

      if (modalMode === "edit" && selectedApplication) {
        const prevMeta =
          selectedApplication.sync_metadata &&
          typeof selectedApplication.sync_metadata === "object"
            ? selectedApplication.sync_metadata
            : {};
        const prevEdited = Array.isArray(prevMeta.userEditedFields)
          ? prevMeta.userEditedFields
          : [];
        const editedSet = new Set(prevEdited);
        const trackableFields = [
          "company",
          "role",
          "status",
          "applied_on",
          "next_step",
          "job_type",
          "location",
          "job_url",
          "notes",
        ];
        for (const fieldName of trackableFields) {
          const prevVal = (selectedApplication[fieldName] || "").toString().trim();
          const nextVal = (payload[fieldName] || "").toString().trim();
          if (prevVal !== nextVal) {
            editedSet.add(fieldName);
          }
        }

        const updatedSyncMetadata = {
          ...prevMeta,
          userEditedFields: Array.from(editedSet),
          lastUserCorrectedAt: new Date().toISOString(),
        };

        const { data, error } = await supabase
          .from("applications")
          .update({
            ...payload,
            sync_metadata: updatedSyncMetadata,
          })
          .eq("id", selectedApplication.id)
          .eq("user_id", userId)
          .select(APPLICATION_SELECT)
          .single();

        if (error) throw error;

        setApplications((previous) =>
          previous.map((item) => (item.id === data.id ? data : item))
        );
        setFeedback({
          type: "success",
          text: `Updated application for ${data.company} (${data.role}).`,
        });
      } else {
        const { data, error } = await supabase
          .from("applications")
          .insert({
            ...payload,
            user_id: userId,
            source: "Manual",
          })
          .select(APPLICATION_SELECT)
          .single();

        if (error) throw error;

        setApplications((previous) => [data, ...previous]);
        setFeedback({
          type: "success",
          text: `Added application for ${data.company} (${data.role}).`,
        });
      }

      setModalMode(null);
      setSelectedApplication(null);
      setFormError("");
    } catch (error) {
      setFormError(
        error?.message || "Unable to save application. Please try again."
      );
    } finally {
      setSaving(false);
    }
  }

  function startEditDetection(item) {
    setEditingDetectionId(item.id);
    setDetectionForm({
      email_category: item.email_category || "Other job-related email",
      detected_company: item.detected_company || "",
      detected_role: item.detected_role || "",
      detected_status: item.detected_status || "",
    });
  }

  async function handleSaveDetectionCorrection(event) {
    event.preventDefault();
    if (!userId || !editingDetectionId) return;

    setSavingDetection(true);
    try {
      const nextStatus = detectionForm.detected_status.trim() || null;
      const nextCompany = detectionForm.detected_company.trim() || null;
      const nextRole = detectionForm.detected_role.trim() || null;
      const nextCategory = detectionForm.email_category;

      const { data, error } = await supabase
        .from("email_sync_history")
        .update({
          email_category: nextCategory,
          detected_company: nextCompany,
          detected_role: nextRole,
          detected_status: nextStatus,
          processing_status:
            nextCategory === "Not job-related" ? "Skipped" : "Processed",
        })
        .eq("id", editingDetectionId)
        .eq("user_id", userId)
        .select(
          "id, application_id, email_message_id, thread_id, sender_domain, email_subject, detected_company, detected_role, detected_status, email_category, processing_status, extracted_details, processed_at"
        )
        .single();

      if (error) throw error;

      setEmailDetections((previous) =>
        previous.map((row) => (row.id === data.id ? data : row))
      );
      setEditingDetectionId(null);
      setFeedback({
        type: "success",
        text: "Saved email classification correction.",
      });
    } catch (error) {
      setFeedback({
        type: "error",
        text:
          error?.message ||
          "Unable to save email classification correction.",
      });
    } finally {
      setSavingDetection(false);
    }
  }

  async function handleConnectGmail() {
    if (gmailActionLoading) return;

    setFeedback({ type: "", text: "" });
    setGmailActionLoading("connect");

    try {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

      const accessToken = sessionData?.session?.access_token;
      if (sessionError || !accessToken) {
        throw new Error(
          "Your session could not be verified. Please sign in again."
        );
      }

      const { data, error } = await supabase.functions.invoke(
        "gmail-oauth-start",
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
          body: {
            redirectOrigin: window.location.origin,
          },
        }
      );

      if (error) {
        const message = await extractEdgeFunctionError(
          error,
          "Unable to start Gmail authorization. Please try again."
        );
        throw new Error(message);
      }

      const targetUrl = data?.url;
      if (typeof targetUrl !== "string") {
        throw new Error("Invalid Gmail authorization response received.");
      }

      const parsed = new URL(targetUrl);
      if (parsed.origin !== "https://accounts.google.com") {
        throw new Error("Blocked unexpected Gmail authorization redirect.");
      }

      window.location.assign(parsed.toString());
    } catch (error) {
      setFeedback({
        type: "error",
        text:
          error?.message ||
          "Unable to start Gmail authorization. Please try again.",
      });
      setGmailActionLoading("");
    }
  }

  async function handleDisconnectGmail() {
    if (!userId || !gmailAccount || gmailActionLoading) return;

    const confirmed = window.confirm(
      `Disconnect Gmail account ${gmailAccount.email_address}? This will revoke Gmail access, delete stored OAuth tokens, and stop synchronization.`
    );
    if (!confirmed) return;

    setFeedback({ type: "", text: "" });
    setGmailActionLoading("disconnect");

    try {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

      const accessToken = sessionData?.session?.access_token;
      if (sessionError || !accessToken) {
        throw new Error(
          "Your session could not be verified. Please sign in again."
        );
      }

      const { data, error } = await supabase.functions.invoke(
        "gmail-disconnect",
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
          body: {
            emailAccountId: gmailAccount.id,
          },
        }
      );

      if (error) {
        const message = await extractEdgeFunctionError(
          error,
          "Unable to disconnect Gmail right now. Please try again."
        );
        throw new Error(message);
      }

      if (data?.account) {
        setGmailAccount(data.account);
      } else {
        setGmailAccount((previous) =>
          previous
            ? {
                ...previous,
                connection_status: "Disconnected",
                sync_status: "Idle",
                last_error: null,
                updated_at: new Date().toISOString(),
              }
            : null
        );
      }

      const googleRevoked = Boolean(data?.googleRevocation?.revoked);
      setFeedback({
        type: "success",
        text: googleRevoked
          ? `Disconnected ${gmailAccount.email_address}, revoked Google access, and removed stored tokens.`
          : `Disconnected ${gmailAccount.email_address} and removed stored tokens from ApplyTrack.`,
      });
    } catch (error) {
      setFeedback({
        type: "error",
        text:
          error?.message ||
          "Unable to disconnect Gmail right now. Please try again.",
      });
    } finally {
      setGmailActionLoading("");
    }
  }

  async function handleSyncGmail(options = {}) {
    if (!userId || !gmailAccount || gmailActionLoading) return;

    const resetCursor = Boolean(options.resetCursor);
    setFeedback({ type: "", text: "" });
    setGmailActionLoading("sync");

    try {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

      const accessToken = sessionData?.session?.access_token;
      if (sessionError || !accessToken) {
        throw new Error(
          "Your session could not be verified. Please sign in again."
        );
      }

      const { data, error } = await supabase.functions.invoke("gmail-sync", {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        body: {
          emailAccountId: gmailAccount.id,
          resetCursor,
          mode: "auto",
        },
      });

      if (error) {
        const parsedError = await extractEdgeFunctionPayload(
          error,
          "Unable to sync Gmail right now. Please try again."
        );
        if (parsedError.account) {
          setGmailAccount(parsedError.account);
        }
        throw new Error(parsedError.message);
      }

      if (data?.account) {
        setGmailAccount(data.account);
      }
      if (typeof data?.totalHistoryCount === "number") {
        setGmailHistoryCount(data.totalHistoryCount);
      }

      setReloadNonce((previous) => previous + 1);

      const batchFound = Number(data?.batchFound || 0);
      const created = Number(data?.applicationsCreated || 0);
      const updated = Number(data?.applicationsUpdated || 0);
      const interviewsCount = Number(data?.interviewsUpserted || 0);
      const skipped = Number(data?.skippedCount || 0);
      const duplicates = Number(data?.alreadyProcessedCount || 0);

      const summaryParts = [];
      if (created > 0) summaryParts.push(`${created} application${created === 1 ? "" : "s"} added`);
      if (updated > 0) summaryParts.push(`${updated} updated`);
      if (interviewsCount > 0) {
        summaryParts.push(
          `${interviewsCount} interview${interviewsCount === 1 ? "" : "s"} synced`
        );
      }
      if (summaryParts.length === 0) {
        summaryParts.push(
          batchFound === 0
            ? "no matching job emails in this batch"
            : `${skipped + duplicates} non-new or already synced`
        );
      }

      const syncLabel =
        data?.syncMode === "incremental"
          ? "Incremental Gmail check"
          : data?.syncMode === "history_fallback"
          ? "Recent Gmail recovery scan"
          : "Gmail historical sync";

      setFeedback({
        type: "success",
        text: data?.hasMore
          ? `${syncLabel} batch (${batchFound} messages): ${summaryParts.join(", ")}. More emails are ready — click Resume Sync to continue.`
          : `${syncLabel} complete (${batchFound} messages checked): ${summaryParts.join(", ")}.`,
      });
    } catch (error) {
      setFeedback({
        type: "error",
        text:
          error?.message ||
          "Unable to sync Gmail right now. Please try again.",
      });
    } finally {
      setGmailActionLoading("");
    }
  }

  async function handleDelete(application) {
    if (!userId || !application) return;

    const confirmed = window.confirm(
      `Are you sure you want to delete your application for ${application.company} (${application.role})?`
    );
    if (!confirmed) return;

    setDeletingId(application.id);
    setFeedback({ type: "", text: "" });

    try {
      const { error } = await supabase
        .from("applications")
        .delete()
        .eq("id", application.id)
        .eq("user_id", userId);

      if (error) throw error;

      setApplications((previous) =>
        previous.filter((item) => item.id !== application.id)
      );

      if (selectedApplication?.id === application.id) {
        setModalMode(null);
        setSelectedApplication(null);
      }

      setFeedback({
        type: "success",
        text: `Deleted application for ${application.company}.`,
      });
    } catch (error) {
      setFeedback({
        type: "error",
        text:
          error?.message ||
          "Unable to delete this application. Please try again.",
      });
    } finally {
      setDeletingId(null);
    }
  }

  const tabs = [
    {
      label: "All Applications",
      count: totalApplications,
      icon: BriefcaseBusiness,
    },
    { label: "Applied", count: appliedCount, icon: Clock3 },
    { label: "Interview", count: interviewCount, icon: CalendarDays },
    { label: "Offer", count: offerCount, icon: Award },
    { label: "Rejected", count: rejectedCount, icon: XCircle },
    ...(withdrawnCount > 0
      ? [{ label: "Withdrawn", count: withdrawnCount, icon: XCircle }]
      : []),
  ];

  const selectedSafeUrl = selectedApplication
    ? getSafeExternalUrl(selectedApplication.job_url)
    : null;
  const isSyncingNow =
    gmailActionLoading === "sync" ||
    (gmailAccount?.connection_status === "Connected" &&
      gmailAccount?.sync_status === "Syncing");
  const gmailStatusMeta = getGmailStatusMeta(gmailAccount, isSyncingNow);
  const isGmailConnected =
    gmailAccount?.connection_status === "Connected" &&
    gmailStatusMeta.tone !== "expired";
  const lastSyncDisplay = gmailAccount
    ? formatLastSyncedDate(gmailAccount.last_synced_at)
    : "Not synced yet";
  const hasMoreGmailPages = Boolean(gmailAccount?.has_more_pages);
  const lastSyncStats = gmailAccount?.sync_stats || null;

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
            Track and manage your job applications. Automatic Gmail detection
            will sync here once connected.
          </p>
        </div>

        <button
          type="button"
          className="add-application-btn"
          onClick={openAddModal}
        >
          <Plus size={18} />
          Add Application
        </button>
      </section>

      {feedback.text && (
        <div
          className={`applications-feedback ${feedback.type}`}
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

      {/* Gmail connection status panel */}
      <section className="gmail-sync-panel">
        <div className="gmail-sync-brand">
          <div className="gmail-icon">
            <Mail size={25} />
          </div>
          <div className="gmail-sync-copy">
            <h3>Gmail Synchronization</h3>
            {gmailAccount ? (
              <>
                <p className="gmail-account-email">
                  Account: <strong>{gmailAccount.email_address}</strong>
                </p>
                <p className="gmail-account-note">
                  {isSyncingNow
                    ? "Checking Gmail updates and updating applications & interviews..."
                    : gmailStatusMeta.tone === "expired"
                    ? gmailAccount.last_error ||
                      "Gmail authorization expired. Reconnect to resume synchronization."
                    : gmailStatusMeta.tone === "error"
                    ? gmailAccount.last_error ||
                      "Gmail encountered an error during the last sync. Click Sync Now or reconnect."
                    : gmailStatusMeta.tone === "disconnected"
                    ? "Gmail disconnected. Stored tokens have been removed and sync is paused."
                    : hasMoreGmailPages
                    ? `Batch saved (${lastSyncStats?.lastBatchProcessed ?? 0} processed). More emails queued — click Resume Sync.`
                    : lastSyncStats?.lastRunAt
                    ? `Auto-sync runs every 15 min (${lastSyncStats.syncMode === "incremental" ? "History API" : lastSyncStats.syncMode === "history_fallback" ? "Recovery scan" : "Initial sync"} · ${lastSyncStats.triggerSource === "cron" ? "auto" : "manual"} · ${lastSyncStats.lastBatchFound ?? 0} checked).`
                    : "Read-only Gmail connected. Auto-sync runs every 15 min after your first Sync Now."}
                </p>
              </>
            ) : (
              <p>
                {gmailError ||
                  "Connect Gmail with read-only access to link your inbox for future job application tracking."}
              </p>
            )}
          </div>
        </div>

        <div className={`gmail-sync-status ${gmailStatusMeta.tone}`}>
          <span className={`sync-status-dot ${gmailStatusMeta.tone}`} />
          {gmailStatusMeta.label}
        </div>

        <div className="gmail-sync-divider" />

        <div className="gmail-sync-info">
          <div className="sync-info-icon">
            <RefreshCw size={21} />
          </div>
          <div>
            <span>Last Sync</span>
            <strong>{lastSyncDisplay}</strong>
          </div>
        </div>

        <div className="gmail-sync-divider" />

        <div className="gmail-sync-info">
          <div className="sync-info-icon">
            <Layers3 size={21} />
          </div>
          <div>
            <span>Emails Processed</span>
            <div className="gmail-detections-trigger-row">
              <strong>{gmailHistoryCount}</strong>
              {emailDetections.length > 0 && (
                <button
                  type="button"
                  className="gmail-view-detections-btn"
                  onClick={() => setDetectionsModalOpen(true)}
                >
                  View Detections
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="gmail-sync-divider" />

        <div className="gmail-sync-actions">
          {isGmailConnected ? (
            <>
              <button
                type="button"
                className="gmail-sync-btn"
                onClick={() => handleSyncGmail({ resetCursor: false })}
                disabled={Boolean(gmailActionLoading) || loading}
              >
                {isSyncingNow ? (
                  <>
                    <LoaderCircle size={16} className="spin" />
                    Syncing...
                  </>
                ) : (
                  <>
                    <RefreshCw size={16} />
                    {hasMoreGmailPages ? "Resume Sync" : "Sync Now"}
                  </>
                )}
              </button>

              <button
                type="button"
                className="gmail-disconnect-btn"
                onClick={handleDisconnectGmail}
                disabled={Boolean(gmailActionLoading) || loading}
              >
                {gmailActionLoading === "disconnect" ? (
                  <>
                    <LoaderCircle size={16} className="spin" />
                    Disconnecting...
                  </>
                ) : (
                  <>
                    <Unlink size={16} />
                    Disconnect Gmail
                  </>
                )}
              </button>
            </>
          ) : (
            <button
              type="button"
              className="gmail-connect-btn"
              onClick={handleConnectGmail}
              disabled={Boolean(gmailActionLoading) || loading}
            >
              {gmailActionLoading === "connect" ? (
                <>
                  <LoaderCircle size={16} className="spin" />
                  Connecting...
                </>
              ) : (
                <>
                  <Link2 size={16} />
                  {gmailAccount ? "Reconnect Gmail" : "Connect Gmail"}
                </>
              )}
            </button>
          )}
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

      {/* Status tabs & table */}
      <section className="auto-applications-panel">
        <div className="application-status-tabs">
          {tabs.map((tab) => {
            const TabIcon = tab.icon;

            return (
              <button
                key={tab.label}
                type="button"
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
              placeholder="Search by company, role, or location..."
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
            Manual + AI Ready
          </span>
        </div>

        {/* Loading, Error, or Applications table */}
        {loading ? (
          <div className="applications-loading">
            <LoaderCircle className="settings-spinner" size={28} />
            <span>Loading your applications...</span>
          </div>
        ) : loadError ? (
          <div className="applications-empty applications-empty-wrap">
            <span>{loadError}</span>
            <button
              type="button"
              className="applications-empty-btn"
              onClick={() => setReloadNonce((n) => n + 1)}
            >
              Retry
            </button>
          </div>
        ) : (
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
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredApplications.map((application) => {
                  const NextIcon = getNextStepIcon(application.status);

                  return (
                    <tr
                      key={application.id}
                      className="auto-application-row"
                      onClick={() => openViewModal(application)}
                      tabIndex={0}
                      onKeyDown={(event) => {
                        if (
                          event.key === "Enter" &&
                          event.target === event.currentTarget
                        ) {
                          openViewModal(application);
                        }
                      }}
                    >
                      <td>
                        <div className="application-company-cell">
                          <CompanyLogo
                            companyName={application.company}
                            companyId={application.company_id}
                            domain={application.companies?.domain}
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

                      <td>{formatDate(application.applied_on)}</td>

                      <td>
                        <div className="application-next-step">
                          <NextIcon size={15} />
                          <span>
                            {application.next_step ||
                              getDefaultNextStep(application.status)}
                          </span>
                        </div>
                      </td>

                      <td>
                        <span className="application-source">
                          <Mail size={15} />
                          {formatSourceLabel(application.source)}
                        </span>
                      </td>

                      <td className="application-updated">
                        {formatRelativeTime(
                          application.updated_at || application.created_at
                        )}
                      </td>

                      <td onClick={(event) => event.stopPropagation()}>
                        <div className="application-row-actions">
                          <button
                            type="button"
                            className="application-action-view"
                            title="View application"
                            aria-label={`View ${application.company} application`}
                            onClick={() => openViewModal(application)}
                          >
                            <Eye size={16} />
                          </button>
                          <button
                            type="button"
                            className="application-action-edit"
                            title="Edit application"
                            aria-label={`Edit ${application.company} application`}
                            onClick={() => openEditModal(application)}
                          >
                            <Pencil size={16} />
                          </button>
                          <button
                            type="button"
                            className="application-action-delete"
                            title="Delete application"
                            aria-label={`Delete ${application.company} application`}
                            disabled={deletingId === application.id}
                            onClick={() => handleDelete(application)}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {filteredApplications.length === 0 && (
                  <tr>
                    <td colSpan="8" className="applications-empty">
                      <div className="applications-empty-wrap">
                        {applications.length === 0 ? (
                          <>
                            <span>
                              You haven't added any job applications yet.
                            </span>
                            <button
                              type="button"
                              className="applications-empty-btn"
                              onClick={openAddModal}
                            >
                              Add your first application
                            </button>
                          </>
                        ) : (
                          <>
                            <span>
                              No applications found. Try changing your search or
                              filters.
                            </span>
                            <button
                              type="button"
                              className="applications-empty-btn"
                              onClick={clearFilters}
                            >
                              Clear filters
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        <div className="auto-applications-footer">
          <span>
            Showing {filteredApplications.length} of {totalApplications}{" "}
            applications
          </span>
          <span>
            <CircleHelp size={14} />
            {isGmailConnected
              ? `Gmail monitoring active for ${gmailAccount.email_address} (checks every 15 min, or use Sync Now anytime).`
              : "Gmail sync is not active; connect Gmail or manage records manually above."}
          </span>
        </div>
      </section>

      {/* View Details Modal */}
      {modalMode === "view" && selectedApplication && (
        <div className="application-modal-overlay" onClick={closeModal}>
          <div
            className="application-modal auto-application-details-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="application-modal-heading">
              <div>
                <h2>Application Details</h2>
                <p>
                  {selectedApplication.source === "AI"
                    ? "Information detected from your email."
                    : "Application details saved in your ApplyTrack account."}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close details"
              >
                <X size={20} />
              </button>
            </div>

            <div className="application-details-company">
              <CompanyLogo
                companyName={selectedApplication.company}
                companyId={selectedApplication.company_id}
                domain={selectedApplication.companies?.domain}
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
                <strong>{formatDate(selectedApplication.applied_on)}</strong>
              </div>
              <div>
                <span>Next Step</span>
                <strong>
                  {selectedApplication.next_step ||
                    getDefaultNextStep(selectedApplication.status)}
                </strong>
              </div>
              {selectedApplication.job_type && (
                <div>
                  <span>Job Type</span>
                  <strong>{selectedApplication.job_type}</strong>
                </div>
              )}
              {selectedApplication.location && (
                <div>
                  <span>Location</span>
                  <strong>{selectedApplication.location}</strong>
                </div>
              )}
              {selectedSafeUrl && (
                <div>
                  <span>Job Posting</span>
                  <a
                    href={selectedSafeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="application-detail-link"
                  >
                    {selectedSafeUrl}
                    <ExternalLink size={14} />
                  </a>
                </div>
              )}
              {selectedApplication.notes && (
                <div>
                  <span>Notes</span>
                  <strong>{selectedApplication.notes}</strong>
                </div>
              )}
              <div>
                <span>Source</span>
                <strong>{formatSourceLabel(selectedApplication.source)}</strong>
              </div>
              <div>
                <span>Last Updated</span>
                <strong>
                  {formatRelativeTime(
                    selectedApplication.updated_at ||
                      selectedApplication.created_at
                  )}
                </strong>
              </div>
            </div>

            {selectedApplication.sync_metadata &&
              (selectedApplication.sync_metadata.lastEmailCategory ||
                selectedApplication.sync_metadata.recruiter ||
                selectedApplication.sync_metadata.assessment ||
                selectedApplication.sync_metadata.offerDetails ||
                (Array.isArray(selectedApplication.sync_metadata.auditTrail) &&
                  selectedApplication.sync_metadata.auditTrail.length > 0)) && (
                <div className="application-intelligence-box">
                  <div className="application-intelligence-header">
                    <strong>Email Intelligence &amp; Audit Trail</strong>
                    {selectedApplication.sync_metadata.lastEmailCategory && (
                      <span className="intelligence-category-pill">
                        {selectedApplication.sync_metadata.lastEmailCategory}
                      </span>
                    )}
                  </div>

                  {selectedApplication.sync_metadata.recruiter && (
                    <p className="intelligence-line">
                      <span>Recruiter:</span>{" "}
                      {[
                        selectedApplication.sync_metadata.recruiter.name,
                        selectedApplication.sync_metadata.recruiter.email,
                        selectedApplication.sync_metadata.recruiter.phone,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}

                  {selectedApplication.sync_metadata.assessment && (
                    <p className="intelligence-line">
                      <span>Assessment:</span>{" "}
                      {[
                        selectedApplication.sync_metadata.assessment.platform ||
                          "Online Assessment",
                        selectedApplication.sync_metadata.assessment
                          .durationMinutes
                          ? `${selectedApplication.sync_metadata.assessment.durationMinutes} min`
                          : null,
                        selectedApplication.sync_metadata.assessment
                          .deadlineDate
                          ? `Due ${selectedApplication.sync_metadata.assessment.deadlineDate}`
                          : null,
                        selectedApplication.sync_metadata.assessment.completed
                          ? "Completed"
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}

                  {selectedApplication.sync_metadata.offerDetails?.summary && (
                    <p className="intelligence-line">
                      <span>Offer Details:</span>{" "}
                      {selectedApplication.sync_metadata.offerDetails.summary}
                    </p>
                  )}

                  {Array.isArray(
                    selectedApplication.sync_metadata.importantInstructions
                  ) &&
                    selectedApplication.sync_metadata.importantInstructions
                      .length > 0 && (
                      <ul className="intelligence-instructions">
                        {selectedApplication.sync_metadata.importantInstructions.map(
                          (item, idx) => (
                            <li key={idx}>{item}</li>
                          )
                        )}
                      </ul>
                    )}

                  {Array.isArray(selectedApplication.sync_metadata.auditTrail) &&
                    selectedApplication.sync_metadata.auditTrail.length > 0 && (
                      <div className="intelligence-audit-list">
                        <span>Recent Sync Updates:</span>
                        {selectedApplication.sync_metadata.auditTrail
                          .slice(0, 3)
                          .map((entry, idx) => (
                            <div key={idx} className="intelligence-audit-item">
                              <strong>{entry.emailCategory}</strong>
                              <span>
                                {formatRelativeTime(entry.at)} ·{" "}
                                {entry.changedFields?.length > 0
                                  ? `Updated ${entry.changedFields.join(", ")}`
                                  : "No fields overwritten"}
                                {entry.skippedProtectedFields?.length > 0
                                  ? ` (Protected: ${entry.skippedProtectedFields.join(", ")})`
                                  : ""}
                              </span>
                            </div>
                          ))}
                      </div>
                    )}
                </div>
              )}

            <div className="application-modal-actions">
              <button
                type="button"
                className="application-delete-btn"
                disabled={deletingId === selectedApplication.id}
                onClick={() => handleDelete(selectedApplication)}
              >
                <Trash2 size={15} />
                {deletingId === selectedApplication.id
                  ? "Deleting..."
                  : "Delete"}
              </button>

              <button
                type="button"
                className="application-cancel-btn"
                onClick={closeModal}
              >
                Close
              </button>

              <button
                type="button"
                className="application-submit-btn"
                onClick={() => openEditModal(selectedApplication)}
              >
                <Pencil size={15} />
                {selectedApplication.sync_metadata?.lastEmailCategory
                  ? "Correct Detected Info"
                  : "Edit"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Application Modal */}
      {(modalMode === "add" || modalMode === "edit") && (
        <div className="application-modal-overlay" onClick={closeModal}>
          <div
            className="application-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="application-modal-heading">
              <div>
                <h2>
                  {modalMode === "edit"
                    ? "Edit Application"
                    : "Add New Application"}
                </h2>
                <p>
                  {modalMode === "edit"
                    ? "Update the details of your job application."
                    : "Save a new job application to your ApplyTrack account."}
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

            <form className="application-modal-form" onSubmit={handleSubmit}>
              {formError && (
                <div className="application-form-error" role="alert">
                  <AlertCircle size={16} />
                  <span>{formError}</span>
                </div>
              )}

              <label htmlFor="app-company">Company Name *</label>
              <input
                id="app-company"
                name="company"
                list="companies-directory-list"
                value={form.company}
                onChange={handleFormChange}
                placeholder="e.g. Google"
                required
              />
              <datalist id="companies-directory-list">
                {companiesDirectory.map((companyItem) => (
                  <option key={companyItem.id} value={companyItem.name} />
                ))}
              </datalist>

              <label htmlFor="app-role">Job Role *</label>
              <input
                id="app-role"
                name="role"
                value={form.role}
                onChange={handleFormChange}
                placeholder="e.g. Frontend Developer"
                required
              />

              <div className="application-form-row">
                <div>
                  <label htmlFor="app-status">Status *</label>
                  <select
                    id="app-status"
                    name="status"
                    value={form.status}
                    onChange={handleFormChange}
                  >
                    {ALLOWED_STATUSES.map((statusOption) => (
                      <option key={statusOption} value={statusOption}>
                        {statusOption}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="app-applied-on">Applied On *</label>
                  <input
                    id="app-applied-on"
                    type="date"
                    name="applied_on"
                    value={form.applied_on}
                    onChange={handleFormChange}
                    required
                  />
                </div>
              </div>

              <label htmlFor="app-next-step">Next Step</label>
              <input
                id="app-next-step"
                name="next_step"
                value={form.next_step}
                onChange={handleFormChange}
                placeholder="e.g. Interview: 15 Dec 2026"
              />

              <div className="application-form-row">
                <div>
                  <label htmlFor="app-job-type">Job Type</label>
                  <input
                    id="app-job-type"
                    name="job_type"
                    value={form.job_type}
                    onChange={handleFormChange}
                    placeholder="e.g. Full-time, Internship"
                  />
                </div>

                <div>
                  <label htmlFor="app-location">Location</label>
                  <input
                    id="app-location"
                    name="location"
                    value={form.location}
                    onChange={handleFormChange}
                    placeholder="e.g. Bengaluru / Remote"
                  />
                </div>
              </div>

              <label htmlFor="app-job-url">Job Posting URL</label>
              <input
                id="app-job-url"
                type="url"
                name="job_url"
                value={form.job_url}
                onChange={handleFormChange}
                placeholder="https://careers.example.com/job/123"
              />

              <label htmlFor="app-notes">Notes</label>
              <textarea
                id="app-notes"
                name="notes"
                value={form.notes}
                onChange={handleFormChange}
                placeholder="Add any relevant notes, recruiter contact, or referral details..."
              />

              <div className="application-modal-actions">
                <button
                  type="button"
                  className="application-cancel-btn"
                  onClick={closeModal}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="application-submit-btn"
                  disabled={saving}
                >
                  {saving
                    ? "Saving..."
                    : modalMode === "edit"
                    ? "Save Changes"
                    : "Add Application"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {detectionsModalOpen && (
        <div
          className="application-modal-overlay"
          onClick={() => {
            setDetectionsModalOpen(false);
            setEditingDetectionId(null);
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Recent Email Detections"
        >
          <div
            className="application-modal detections-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="application-modal-heading">
              <div>
                <h2>Recent Email Detections</h2>
                <p>
                  Review automatically classified emails and correct any
                  misclassified category or fields.
                </p>
              </div>
              <button
                type="button"
                className="application-modal-close"
                onClick={() => {
                  setDetectionsModalOpen(false);
                  setEditingDetectionId(null);
                }}
                aria-label="Close modal"
              >
                ×
              </button>
            </div>

            <div className="detections-list">
              {emailDetections.map((item) => {
                const isEditing = editingDetectionId === item.id;
                return (
                  <div key={item.id} className="detection-item-card">
                    <div className="detection-item-top">
                      <div>
                        <strong>{item.email_subject || "(No subject)"}</strong>
                        <p className="detection-item-meta">
                          {item.email_category || item.processing_status} ·{" "}
                          {item.detected_company || "Unknown company"}
                          {item.detected_role ? ` · ${item.detected_role}` : ""}
                          {item.detected_status
                            ? ` · ${item.detected_status}`
                            : ""}
                        </p>
                      </div>
                      {!isEditing && (
                        <button
                          type="button"
                          className="detection-edit-btn"
                          onClick={() => startEditDetection(item)}
                        >
                          <Pencil size={13} />
                          Correct
                        </button>
                      )}
                    </div>

                    {isEditing && (
                      <form
                        className="detection-edit-form"
                        onSubmit={handleSaveDetectionCorrection}
                      >
                        <div className="detection-edit-grid">
                          <select
                            value={detectionForm.email_category}
                            onChange={(e) =>
                              setDetectionForm((prev) => ({
                                ...prev,
                                email_category: e.target.value,
                              }))
                            }
                          >
                            {EMAIL_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            placeholder="Company"
                            value={detectionForm.detected_company}
                            onChange={(e) =>
                              setDetectionForm((prev) => ({
                                ...prev,
                                detected_company: e.target.value,
                              }))
                            }
                          />
                          <input
                            type="text"
                            placeholder="Role"
                            value={detectionForm.detected_role}
                            onChange={(e) =>
                              setDetectionForm((prev) => ({
                                ...prev,
                                detected_role: e.target.value,
                              }))
                            }
                          />
                          <select
                            value={detectionForm.detected_status}
                            onChange={(e) =>
                              setDetectionForm((prev) => ({
                                ...prev,
                                detected_status: e.target.value,
                              }))
                            }
                          >
                            <option value="">No status</option>
                            {ALLOWED_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="detection-edit-actions">
                          <button
                            type="button"
                            className="application-cancel-btn"
                            onClick={() => setEditingDetectionId(null)}
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="application-submit-btn"
                            disabled={savingDetection}
                          >
                            {savingDetection ? "Saving..." : "Save Correction"}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Applications;
