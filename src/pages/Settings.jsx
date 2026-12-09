
import { useEffect, useRef, useState } from "react";
import {
  User,
  Bell,
  ShieldCheck,
  Palette,
  Database,
  Trash2,
  Camera,
  Save,
  Lock,
  Download,
  Sun,
  Moon,
  Check,
  LoaderCircle,
  AlertCircle,
  BriefcaseBusiness,
  MapPin,
  Mail,
  Eye,
  EyeOff,
} from "lucide-react";
import { supabase } from "../lib/supabaseClient";

const sections = [
  { id: "profile", label: "Profile", icon: User },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "security", label: "Security", icon: ShieldCheck },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "privacy", label: "Data & Privacy", icon: Database },
  { id: "delete", label: "Delete Account", icon: Trash2 },
];

const DEFAULT_NOTIFICATIONS = {
  applicationUpdates: true,
  interviewReminders: true,
  emailNotifications: true,
  productUpdates: false,
};

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const MIME_TO_EXTENSION = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function extractAvatarStoragePath(avatarUrl, userId) {
  if (!avatarUrl || !userId) return null;

  const marker = "/storage/v1/object/public/avatars/";
  const idx = avatarUrl.indexOf(marker);
  if (idx === -1) return null;

  const relativePath = decodeURIComponent(
    avatarUrl.slice(idx + marker.length).split("?")[0]
  );

  if (!relativePath.startsWith(`${userId}/`)) return null;
  return relativePath;
}

function Settings({ onProfileUpdated }) {
  const [activeSection, setActiveSection] = useState("profile");
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingPrefKey, setSavingPrefKey] = useState("");
  const [exporting, setExporting] = useState(false);
  const [message, setMessage] = useState({ type: "", text: "" });

  const [profile, setProfile] = useState({
    fullName: "",
    email: "",
    location: "",
    jobTitle: "",
  });

  const [avatar, setAvatar] = useState("");
  const [savedAvatarUrl, setSavedAvatarUrl] = useState("");
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarLoadError, setAvatarLoadError] = useState(false);
  const previewBlobUrlRef = useRef(null);

  const [notifications, setNotifications] = useState(DEFAULT_NOTIFICATIONS);
  const [theme, setTheme] = useState("light");

  const [passwords, setPasswords] = useState({
    newPassword: "",
    confirmPassword: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");

  useEffect(() => {
    return () => {
      if (previewBlobUrlRef.current) {
        URL.revokeObjectURL(previewBlobUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function loadSettings() {
      const { data, error } = await supabase.auth.getUser();

      if (!active) return;

      if (error || !data.user) {
        setMessage({
          type: "error",
          text: "Unable to load your account. Please log in again.",
        });
        setLoading(false);
        return;
      }

      const currentUser = data.user;
      const metadata = currentUser.user_metadata || {};

      const { data: dbProfile } = await supabase
        .from("profiles")
        .select("full_name, email, avatar_url")
        .eq("id", currentUser.id)
        .maybeSingle();

      if (!active) return;

      const resolvedAvatar =
        dbProfile?.avatar_url ||
        metadata.avatar_url ||
        metadata.picture ||
        "";

      setUser(currentUser);
      setProfile({
        fullName:
          dbProfile?.full_name ||
          metadata.full_name ||
          metadata.name ||
          "",
        email: currentUser.email || dbProfile?.email || "",
        location: metadata.location || "",
        jobTitle: metadata.job_title || "",
      });
      setAvatar(resolvedAvatar);
      setSavedAvatarUrl(resolvedAvatar);
      setAvatarLoadError(false);

      const metaNotifications = metadata.notification_preferences;
      if (metaNotifications && typeof metaNotifications === "object") {
        setNotifications({
          ...DEFAULT_NOTIFICATIONS,
          ...metaNotifications,
        });
      } else {
        const savedNotifications = localStorage.getItem(
          `applytrack-notifications-${currentUser.id}`
        );
        if (savedNotifications) {
          try {
            setNotifications({
              ...DEFAULT_NOTIFICATIONS,
              ...JSON.parse(savedNotifications),
            });
          } catch {
            setNotifications(DEFAULT_NOTIFICATIONS);
          }
        }
      }

      const savedTheme =
        metadata.theme ||
        localStorage.getItem(`applytrack-theme-${currentUser.id}`) ||
        localStorage.getItem("applytrack-theme") ||
        "light";
      const normalizedTheme = savedTheme === "dark" ? "dark" : "light";

      setTheme(normalizedTheme);
      document.documentElement.setAttribute("data-theme", normalizedTheme);
      localStorage.setItem("applytrack-theme", normalizedTheme);

      setLoading(false);
    }

    loadSettings();

    return () => {
      active = false;
    };
  }, []);

  function showMessage(type, text) {
    setMessage({ type, text });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function updateProfile(field, value) {
    setProfile((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  async function handleProfileSave(event) {
    event.preventDefault();
    if (!user) return;

    const trimmedName = profile.fullName.trim();
    const trimmedEmail = profile.email.trim();
    const trimmedLocation = profile.location.trim();
    const trimmedJobTitle = profile.jobTitle.trim();

    if (!trimmedName) {
      showMessage("error", "Please enter your full name.");
      return;
    }

    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      showMessage("error", "Please enter a valid email address.");
      return;
    }

    setSaving(true);
    setMessage({ type: "", text: "" });

    try {
      let nextAvatarUrl = savedAvatarUrl || avatar;
      const previousStoragePath = extractAvatarStoragePath(
        savedAvatarUrl,
        user.id
      );

      if (avatarFile) {
        const safeExtension = MIME_TO_EXTENSION[avatarFile.type];
        if (!safeExtension) {
          throw new Error(
            "Unsupported image type. Please upload a PNG, JPG, WEBP, or GIF image."
          );
        }

        const filePath = `${user.id}/avatar-${Date.now()}.${safeExtension}`;

        const { error: uploadError } = await supabase.storage
          .from("avatars")
          .upload(filePath, avatarFile, {
            contentType: avatarFile.type,
            upsert: false,
          });

        if (uploadError) {
          throw new Error(
            uploadError.message?.toLowerCase().includes("bucket")
              ? "Avatar upload failed: the Supabase 'avatars' storage bucket is not configured yet."
              : uploadError.message || "Unable to upload profile image."
          );
        }

        const { data: publicData } = supabase.storage
          .from("avatars")
          .getPublicUrl(filePath);

        nextAvatarUrl = publicData.publicUrl;
      }

      const updatePayload = {
        data: {
          full_name: trimmedName,
          location: trimmedLocation,
          job_title: trimmedJobTitle,
          avatar_url: nextAvatarUrl,
        },
      };

      const emailChanged = trimmedEmail !== (user.email || "");
      if (emailChanged) {
        updatePayload.email = trimmedEmail;
      }

      const { data: authUpdated, error } = await supabase.auth.updateUser(
        updatePayload
      );

      if (error) throw error;

      const { error: profileError } = await supabase.from("profiles").upsert(
        {
          id: user.id,
          full_name: trimmedName,
          email: trimmedEmail,
          avatar_url: nextAvatarUrl || null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" }
      );

      if (avatarFile && previousStoragePath) {
        await supabase.storage
          .from("avatars")
          .remove([previousStoragePath]);
      }

      if (previewBlobUrlRef.current) {
        URL.revokeObjectURL(previewBlobUrlRef.current);
        previewBlobUrlRef.current = null;
      }

      if (authUpdated?.user) {
        setUser(authUpdated.user);
      }

      setAvatar(nextAvatarUrl);
      setSavedAvatarUrl(nextAvatarUrl);
      setAvatarLoadError(false);
      setAvatarFile(null);

      onProfileUpdated?.({
        fullName: trimmedName,
        email: trimmedEmail,
        avatarUrl: nextAvatarUrl,
      });

      if (profileError) {
        showMessage(
          "success",
          "Auth profile updated, but syncing to the profiles table failed (check profiles table permissions)."
        );
      } else {
        showMessage(
          "success",
          emailChanged
            ? "Profile saved. Please confirm your new email address using the link Supabase sent to your inbox."
            : "Profile saved successfully."
        );
      }
    } catch (error) {
      showMessage("error", error.message || "Unable to save your profile.");
    } finally {
      setSaving(false);
    }
  }

  async function handlePasswordChange(event) {
    event.preventDefault();
    if (!user) return;

    const newPassword = passwords.newPassword;
    const confirmPassword = passwords.confirmPassword;

    if (newPassword.length < 8) {
      showMessage(
        "error",
        "Your new password must contain at least 8 characters."
      );
      return;
    }

    if (!/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      showMessage(
        "error",
        "Your new password must include at least one letter and one number."
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      showMessage("error", "The passwords do not match.");
      return;
    }

    setSaving(true);
    setMessage({ type: "", text: "" });

    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) throw error;

      setPasswords({ newPassword: "", confirmPassword: "" });
      setShowPassword(false);
      setShowConfirmPassword(false);
      showMessage("success", "Your password has been updated successfully.");
    } catch (error) {
      showMessage("error", error.message || "Unable to change password.");
    } finally {
      setSaving(false);
    }
  }

  async function handleNotificationChange(key) {
    if (!user || savingPrefKey) return;

    const previous = notifications;
    const updated = {
      ...notifications,
      [key]: !notifications[key],
    };

    setNotifications(updated);
    setSavingPrefKey(key);
    setMessage({ type: "", text: "" });

    try {
      const { error } = await supabase.auth.updateUser({
        data: { notification_preferences: updated },
      });

      if (error) throw error;

      localStorage.setItem(
        `applytrack-notifications-${user.id}`,
        JSON.stringify(updated)
      );
      showMessage("success", "Notification preferences saved to your account.");
    } catch (error) {
      setNotifications(previous);
      showMessage(
        "error",
        error.message || "Unable to save notification preferences."
      );
    } finally {
      setSavingPrefKey("");
    }
  }

  async function handleThemeChange(nextTheme) {
    if (!user) return;

    const previousTheme = theme;
    setTheme(nextTheme);
    document.documentElement.setAttribute("data-theme", nextTheme);
    localStorage.setItem("applytrack-theme", nextTheme);
    localStorage.setItem(`applytrack-theme-${user.id}`, nextTheme);
    setMessage({ type: "", text: "" });

    try {
      const { error } = await supabase.auth.updateUser({
        data: { theme: nextTheme },
      });

      if (error) throw error;

      showMessage(
        "success",
        `${nextTheme === "dark" ? "Dark" : "Light"} mode enabled and saved.`
      );
    } catch (error) {
      setTheme(previousTheme);
      document.documentElement.setAttribute("data-theme", previousTheme);
      localStorage.setItem("applytrack-theme", previousTheme);
      localStorage.setItem(`applytrack-theme-${user.id}`, previousTheme);
      showMessage(
        "error",
        error.message || "Unable to save your theme preference."
      );
    }
  }

  function handleAvatarSelect(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    if (file.type === "image/svg+xml" || lowerName.endsWith(".svg")) {
      showMessage(
        "error",
        "SVG files are not permitted for profile photos. Please upload a PNG, JPG, WEBP, or GIF image."
      );
      return;
    }

    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
      showMessage(
        "error",
        "Please select a valid raster image file (PNG, JPG, WEBP, or GIF)."
      );
      return;
    }

    if (file.size > MAX_AVATAR_BYTES) {
      showMessage("error", "Please select an image smaller than 2 MB.");
      return;
    }

    if (previewBlobUrlRef.current) {
      URL.revokeObjectURL(previewBlobUrlRef.current);
    }

    const previewUrl = URL.createObjectURL(file);
    previewBlobUrlRef.current = previewUrl;
    setAvatarFile(file);
    setAvatar(previewUrl);
    setAvatarLoadError(false);
  }

  async function exportAccountData() {
    if (!user || exporting) return;

    setExporting(true);
    setMessage({ type: "", text: "" });

    try {
      const [profileRes, appsRes, interviewsRes, eventsRes] =
        await Promise.all([
          supabase
            .from("profiles")
            .select("id, full_name, email, avatar_url, created_at, updated_at")
            .eq("id", user.id)
            .maybeSingle(),
          supabase
            .from("applications")
            .select(
              "id, company, role, status, applied_on, job_url, location, job_type, next_step, notes, source, company_id, created_at, updated_at"
            )
            .eq("user_id", user.id)
            .order("applied_on", { ascending: false }),
          supabase
            .from("interviews")
            .select(
              "id, application_id, company, role, round, interview_type, interview_date, interview_time, status, location, meeting_link, company_id, created_at, updated_at"
            )
            .eq("user_id", user.id)
            .order("interview_date", { ascending: false }),
          supabase
            .from("calendar_events")
            .select(
              "id, application_id, title, company, event_type, event_date, event_time, location, description, created_at, updated_at"
            )
            .eq("user_id", user.id)
            .order("event_date", { ascending: false }),
        ]);

      const queryErrors = [
        appsRes.error,
        interviewsRes.error,
        eventsRes.error,
      ].filter(Boolean);

      if (queryErrors.length > 0) {
        throw new Error(
          "Unable to export all records from Supabase. Verify your database permissions and try again."
        );
      }

      const exportData = {
        exportedAt: new Date().toISOString(),
        account: {
          id: user.id,
          email: user.email,
          createdAt: user.created_at,
        },
        profile: {
          ...profile,
          avatarUrl: savedAvatarUrl || avatar,
          databaseProfile: profileRes.data || null,
        },
        preferences: {
          notifications,
          appearance: theme,
        },
        summary: {
          applicationsCount: (appsRes.data || []).length,
          interviewsCount: (interviewsRes.data || []).length,
          calendarEventsCount: (eventsRes.data || []).length,
        },
        applications: appsRes.data || [],
        interviews: interviewsRes.data || [],
        calendarEvents: eventsRes.data || [],
      };

      const file = new Blob([JSON.stringify(exportData, null, 2)], {
        type: "application/json",
      });

      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = `applytrack-export-${new Date()
        .toISOString()
        .slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);

      showMessage(
        "success",
        "Your complete ApplyTrack data export (profile, applications, interviews, and calendar events) has been downloaded."
      );
    } catch (error) {
      showMessage(
        "error",
        error.message || "Unable to export your data right now."
      );
    } finally {
      setExporting(false);
    }
  }

  async function handleDeleteAccount() {
    if (!user) return;

    if (deleteConfirmText.trim() !== "DELETE") {
      showMessage(
        "error",
        'Please type "DELETE" in the confirmation box before deleting your account.'
      );
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to permanently delete your account, applications, interviews, calendar events, and avatar files? This action cannot be undone."
    );

    if (!confirmed) return;

    setSaving(true);
    setMessage({ type: "", text: "" });

    try {
      // Requires a deployed Supabase Edge Function named "delete-account".
      const { error } = await supabase.functions.invoke("delete-account");

      if (error) {
        const msg = error.message || "";
        if (
          msg.toLowerCase().includes("not found") ||
          msg.toLowerCase().includes("404") ||
          msg.toLowerCase().includes("failed to send a request")
        ) {
          throw new Error(
            'Account deletion is unavailable because the Supabase Edge Function "delete-account" is not deployed yet.'
          );
        }
        throw error;
      }

      localStorage.removeItem("applytrack-theme");
      localStorage.removeItem(`applytrack-theme-${user.id}`);
      localStorage.removeItem(`applytrack-notifications-${user.id}`);
      await supabase.auth.signOut();
      window.location.href = "/";
    } catch (error) {
      showMessage(
        "error",
        error.message ||
          'Account deletion is not configured yet. Deploy the "delete-account" Supabase Edge Function first.'
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="settings-loading">
        <LoaderCircle className="settings-spinner" size={30} />
        <p>Loading your settings...</p>
      </div>
    );
  }

  const firstName = profile.fullName.split(" ")[0] || "User";
  const initials = profile.fullName
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="settings-page">
      <div className="settings-heading">
        <div className="settings-heading-icon">
          <ShieldCheck size={29} />
        </div>
        <div>
          <h1>Settings</h1>
          <p>Manage your account, preferences and application experience.</p>
        </div>
      </div>

      {message.text && (
        <div className={`settings-message ${message.type}`} role="alert">
          {message.type === "success" ? (
            <Check size={18} />
          ) : (
            <AlertCircle size={18} />
          )}
          <span>{message.text}</span>
          <button
            type="button"
            onClick={() => setMessage({ type: "", text: "" })}
            aria-label="Dismiss message"
          >
            ×
          </button>
        </div>
      )}

      <div className="settings-layout">
        <aside className="settings-navigation">
          {sections.map((section) => {
            const Icon = section.icon;

            return (
              <button
                type="button"
                key={section.id}
                className={`settings-nav-item ${
                  activeSection === section.id ? "active" : ""
                } ${section.id === "delete" ? "danger-nav" : ""}`}
                onClick={() => {
                  setActiveSection(section.id);
                  setMessage({ type: "", text: "" });
                }}
              >
                <Icon size={19} />
                <span>{section.label}</span>
              </button>
            );
          })}
        </aside>

        <div className="settings-main">
          {activeSection === "profile" && (
            <section className="settings-card">
              <div className="settings-card-header">
                <div>
                  <h2>Profile Settings</h2>
                  <p>Update your personal information and profile details.</p>
                </div>
              </div>

              <form onSubmit={handleProfileSave}>
                <div className="settings-profile-top">
                  <div className="settings-avatar-wrap">
                    {avatar && !avatarLoadError ? (
                      <img
                        src={avatar}
                        alt="Profile"
                        referrerPolicy="no-referrer"
                        onError={() => setAvatarLoadError(true)}
                      />
                    ) : (
                      <span>{initials || "U"}</span>
                    )}
                    <label
                      className="avatar-upload"
                      title="Upload profile photo (PNG, JPG, WEBP, GIF)"
                    >
                      <Camera size={16} />
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        onChange={handleAvatarSelect}
                      />
                    </label>
                  </div>

                  <div className="settings-user-details">
                    <h3>{profile.fullName || firstName}</h3>
                    <span className="settings-role">
                      <BriefcaseBusiness size={14} />{" "}
                      {profile.jobTitle || "Job Seeker"}
                    </span>
                    <p>
                      <Mail size={15} /> {profile.email}
                    </p>
                    <p>
                      <MapPin size={15} />{" "}
                      {profile.location || "Location not added"}
                    </p>
                  </div>
                </div>

                <div className="settings-form-grid">
                  <label className="settings-field">
                    <span>Full Name</span>
                    <input
                      value={profile.fullName}
                      onChange={(e) =>
                        updateProfile("fullName", e.target.value)
                      }
                      placeholder="Enter your full name"
                      required
                    />
                  </label>

                  <label className="settings-field">
                    <span>Location</span>
                    <input
                      value={profile.location}
                      onChange={(e) =>
                        updateProfile("location", e.target.value)
                      }
                      placeholder="e.g. Pune, Maharashtra"
                    />
                  </label>

                  <label className="settings-field">
                    <span>Email Address</span>
                    <input
                      type="email"
                      value={profile.email}
                      onChange={(e) => updateProfile("email", e.target.value)}
                      placeholder="Enter your email"
                      required
                    />
                  </label>

                  <label className="settings-field">
                    <span>Job Title / Goal</span>
                    <input
                      value={profile.jobTitle}
                      onChange={(e) =>
                        updateProfile("jobTitle", e.target.value)
                      }
                      placeholder="e.g. Front-End Developer"
                    />
                  </label>
                </div>

                <div className="settings-form-actions">
                  <button
                    className="settings-primary-btn"
                    type="submit"
                    disabled={saving}
                  >
                    {saving ? (
                      <LoaderCircle className="settings-spinner" size={17} />
                    ) : (
                      <Save size={17} />
                    )}
                    {saving ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </form>
            </section>
          )}

          {activeSection === "notifications" && (
            <section className="settings-card">
              <div className="settings-card-header">
                <div>
                  <h2>Notification Preferences</h2>
                  <p>
                    Choose which reminders and updates you want to manage.
                  </p>
                </div>
              </div>

              <div className="settings-option-list">
                {[
                  [
                    "applicationUpdates",
                    "Application updates",
                    "Keep track of changes to your application statuses.",
                  ],
                  [
                    "interviewReminders",
                    "Interview reminders",
                    "Get reminders about your upcoming interviews.",
                  ],
                  [
                    "emailNotifications",
                    "Email notifications",
                    "Choose whether to receive email notification messages.",
                  ],
                  [
                    "productUpdates",
                    "Product updates",
                    "Receive updates about new ApplyTrack features and improvements.",
                  ],
                ].map(([key, title, description]) => (
                  <div className="settings-option" key={key}>
                    <div>
                      <h3>{title}</h3>
                      <p>{description}</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(notifications[key])}
                      disabled={Boolean(savingPrefKey)}
                      className={`settings-switch ${
                        notifications[key] ? "on" : ""
                      }`}
                      onClick={() => handleNotificationChange(key)}
                    >
                      <span />
                    </button>
                  </div>
                ))}
              </div>
              <p className="settings-note">
                These preferences are persisted to your ApplyTrack account in
                Supabase. Automated email delivery and browser push alerts are
                not yet active and require notification services to be
                configured.
              </p>
            </section>
          )}

          {activeSection === "security" && (
            <section className="settings-card">
              <div className="settings-card-header">
                <div>
                  <h2>Security</h2>
                  <p>Update your password to keep your account secure.</p>
                </div>
                <ShieldCheck size={27} />
              </div>

              <form onSubmit={handlePasswordChange}>
                <div className="settings-security-info">
                  <Lock size={21} />
                  <div>
                    <strong>Change your password</strong>
                    <p>
                      Use at least 8 characters including letters and numbers.
                    </p>
                  </div>
                </div>

                <label className="settings-field settings-password-field">
                  <span>New Password</span>
                  <div className="settings-password-wrap">
                    <input
                      type={showPassword ? "text" : "password"}
                      value={passwords.newPassword}
                      onChange={(e) =>
                        setPasswords({
                          ...passwords,
                          newPassword: e.target.value,
                        })
                      }
                      placeholder="Enter new password"
                      autoComplete="new-password"
                      minLength={8}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label="Toggle new password visibility"
                    >
                      {showPassword ? (
                        <EyeOff size={18} />
                      ) : (
                        <Eye size={18} />
                      )}
                    </button>
                  </div>
                </label>

                <label className="settings-field">
                  <span>Confirm New Password</span>
                  <div className="settings-password-wrap">
                    <input
                      type={showConfirmPassword ? "text" : "password"}
                      value={passwords.confirmPassword}
                      onChange={(e) =>
                        setPasswords({
                          ...passwords,
                          confirmPassword: e.target.value,
                        })
                      }
                      placeholder="Confirm new password"
                      autoComplete="new-password"
                      minLength={8}
                      required
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setShowConfirmPassword(!showConfirmPassword)
                      }
                      aria-label="Toggle confirm password visibility"
                    >
                      {showConfirmPassword ? (
                        <EyeOff size={18} />
                      ) : (
                        <Eye size={18} />
                      )}
                    </button>
                  </div>
                </label>

                <div className="settings-form-actions">
                  <button
                    className="settings-primary-btn"
                    type="submit"
                    disabled={saving}
                  >
                    {saving ? (
                      <LoaderCircle className="settings-spinner" size={17} />
                    ) : (
                      <Lock size={17} />
                    )}
                    {saving ? "Updating..." : "Update Password"}
                  </button>
                </div>
              </form>
            </section>
          )}

          {activeSection === "appearance" && (
            <section className="settings-card">
              <div className="settings-card-header">
                <div>
                  <h2>Appearance</h2>
                  <p>Personalize the look and feel of ApplyTrack.</p>
                </div>
              </div>

              <div className="settings-theme-grid">
                <button
                  type="button"
                  className={`settings-theme-card ${
                    theme === "light" ? "selected" : ""
                  }`}
                  onClick={() => handleThemeChange("light")}
                >
                  <div className="theme-preview light-preview">
                    <div />
                    <div />
                    <div />
                  </div>
                  <span>
                    <Sun size={18} /> Light Mode
                  </span>
                  {theme === "light" && <Check size={18} />}
                </button>

                <button
                  type="button"
                  className={`settings-theme-card ${
                    theme === "dark" ? "selected" : ""
                  }`}
                  onClick={() => handleThemeChange("dark")}
                >
                  <div className="theme-preview dark-preview">
                    <div />
                    <div />
                    <div />
                  </div>
                  <span>
                    <Moon size={18} /> Dark Mode
                  </span>
                  {theme === "dark" && <Check size={18} />}
                </button>
              </div>

              <p className="settings-note">
                Your theme preference is saved to your ApplyTrack account and
                applied across all pages.
              </p>
            </section>
          )}

          {activeSection === "privacy" && (
            <section className="settings-card">
              <div className="settings-card-header">
                <div>
                  <h2>Data & Privacy</h2>
                  <p>
                    Download a complete export of your ApplyTrack account and
                    job search records.
                  </p>
                </div>
                <Database size={27} />
              </div>

              <div className="settings-privacy-panel">
                <div className="privacy-icon">
                  <Download size={23} />
                </div>
                <div>
                  <h3>Export your ApplyTrack data</h3>
                  <p>
                    Download your profile, notification &amp; theme preferences,
                    job applications, interviews, and calendar events as a JSON
                    file.
                  </p>
                </div>
                <button
                  type="button"
                  className="settings-secondary-btn"
                  onClick={exportAccountData}
                  disabled={exporting}
                >
                  {exporting ? (
                    <LoaderCircle className="settings-spinner" size={17} />
                  ) : (
                    <Download size={17} />
                  )}
                  {exporting ? "Exporting..." : "Export Data"}
                </button>
              </div>

              <p className="settings-note">
                Only records belonging to your authenticated account are
                included in this export under Supabase Row Level Security.
              </p>
            </section>
          )}

          {activeSection === "delete" && (
            <section className="settings-card settings-danger-card">
              <div className="settings-card-header">
                <div>
                  <h2>Delete Account</h2>
                  <p>Permanently remove your ApplyTrack account.</p>
                </div>
                <Trash2 size={27} />
              </div>

              <div className="settings-danger-panel">
                <div className="danger-icon">
                  <Trash2 size={24} />
                </div>
                <h3>This action is permanent</h3>
                <p>
                  Deleting your account permanently removes your auth user,
                  profile, applications, interviews, calendar events, and
                  uploaded avatar files through a secure server-side process.
                </p>

                <div className="settings-delete-confirm">
                  <label htmlFor="delete-confirm-input">
                    Type DELETE to confirm permanent account removal
                    <input
                      id="delete-confirm-input"
                      type="text"
                      value={deleteConfirmText}
                      onChange={(e) => setDeleteConfirmText(e.target.value)}
                      placeholder="DELETE"
                      autoComplete="off"
                    />
                  </label>
                </div>

                <button
                  type="button"
                  className="settings-delete-btn"
                  onClick={handleDeleteAccount}
                  disabled={saving || deleteConfirmText.trim() !== "DELETE"}
                >
                  {saving ? "Processing..." : "Delete My Account"}
                </button>
              </div>

              <p className="settings-note">
                Account deletion requires a deployed Supabase Edge Function
                named <code>delete-account</code> with server-side service-role
                privileges. It is currently not deployed on this project, so
                clicking delete will safely report that it is unavailable.
              </p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

export default Settings;
