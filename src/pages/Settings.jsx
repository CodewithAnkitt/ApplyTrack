
import { useEffect, useState } from "react";
import {
  User, Bell, ShieldCheck, Palette, Database, Trash2,
  Camera, Save, Lock, Download, Sun, Moon, Check,
  LoaderCircle, AlertCircle, BriefcaseBusiness, MapPin,
  Mail, Eye, EyeOff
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

function Settings() {
  const [activeSection, setActiveSection] = useState("profile");
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: "", text: "" });

  const [profile, setProfile] = useState({
    fullName: "",
    email: "",
    location: "",
    jobTitle: "",
  });

  const [avatar, setAvatar] = useState("");
  const [avatarFile, setAvatarFile] = useState(null);

  const [notifications, setNotifications] = useState({
    applicationUpdates: true,
    interviewReminders: true,
    emailNotifications: true,
    weeklySummary: false,
  });

  const [theme, setTheme] = useState("light");
  const [passwords, setPasswords] = useState({
    newPassword: "",
    confirmPassword: "",
  });
  const [showPassword, setShowPassword] = useState(false);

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

      setUser(currentUser);
      setProfile({
        fullName: metadata.full_name || "",
        email: currentUser.email || "",
        location: metadata.location || "",
        jobTitle: metadata.job_title || "",
      });
      setAvatar(metadata.avatar_url || "");

      const savedNotifications = localStorage.getItem(
        `applytrack-notifications-${currentUser.id}`
      );
      if (savedNotifications) {
        setNotifications(JSON.parse(savedNotifications));
      }

      const savedTheme = localStorage.getItem(
        `applytrack-theme-${currentUser.id}`
      ) || "light";

      setTheme(savedTheme);
      document.documentElement.setAttribute("data-theme", savedTheme);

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

    if (!profile.fullName.trim()) {
      showMessage("error", "Please enter your full name.");
      return;
    }

    setSaving(true);
    setMessage({ type: "", text: "" });

    try {
      let avatarUrl = avatar;

      if (avatarFile) {
        const extension = avatarFile.name.split(".").pop();
        const filePath = `${user.id}/avatar-${Date.now()}.${extension}`;

        const { error: uploadError } = await supabase.storage
          .from("avatars")
          .upload(filePath, avatarFile, { upsert: true });

        if (uploadError) throw uploadError;

        const { data: publicData } = supabase.storage
          .from("avatars")
          .getPublicUrl(filePath);

        avatarUrl = publicData.publicUrl;
      }

      const { error } = await supabase.auth.updateUser({
        email: profile.email.trim(),
        data: {
          full_name: profile.fullName.trim(),
          location: profile.location.trim(),
          job_title: profile.jobTitle.trim(),
          avatar_url: avatarUrl,
        },
      });

      if (error) throw error;

      setAvatar(avatarUrl);
      setAvatarFile(null);
      showMessage(
        "success",
        "Profile saved. If you changed your email, confirm the change using the email Supabase sends you."
      );
    } catch (error) {
      showMessage("error", error.message || "Unable to save your profile.");
    } finally {
      setSaving(false);
    }
  }

  async function handlePasswordChange(event) {
    event.preventDefault();

    if (passwords.newPassword.length < 8) {
      showMessage("error", "Your new password must contain at least 8 characters.");
      return;
    }

    if (passwords.newPassword !== passwords.confirmPassword) {
      showMessage("error", "The passwords do not match.");
      return;
    }

    setSaving(true);

    try {
      const { error } = await supabase.auth.updateUser({
        password: passwords.newPassword,
      });

      if (error) throw error;

      setPasswords({ newPassword: "", confirmPassword: "" });
      showMessage("success", "Your password has been changed successfully.");
    } catch (error) {
      showMessage("error", error.message || "Unable to change password.");
    } finally {
      setSaving(false);
    }
  }

  function handleNotificationChange(key) {
    const updated = {
      ...notifications,
      [key]: !notifications[key],
    };

    setNotifications(updated);

    if (user) {
      localStorage.setItem(
        `applytrack-notifications-${user.id}`,
        JSON.stringify(updated)
      );
    }

    showMessage("success", "Notification preferences saved on this device.");
  }

  function handleThemeChange(nextTheme) {
    setTheme(nextTheme);
    document.documentElement.setAttribute("data-theme", nextTheme);

    if (user) {
      localStorage.setItem(`applytrack-theme-${user.id}`, nextTheme);
    }

    showMessage("success", `${nextTheme === "dark" ? "Dark" : "Light"} mode enabled.`);
  }

  function handleAvatarSelect(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      showMessage("error", "Please select an image file.");
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      showMessage("error", "Please select an image smaller than 2 MB.");
      return;
    }

    setAvatarFile(file);
    setAvatar(URL.createObjectURL(file));
  }

  function exportAccountData() {
    if (!user) return;

    const exportData = {
      exportedAt: new Date().toISOString(),
      profile: {
        ...profile,
        avatarUrl: avatar,
      },
      notificationPreferences: notifications,
      appearance: theme,
      accountCreatedAt: user.created_at,
    };

    const file = new Blob(
      [JSON.stringify(exportData, null, 2)],
      { type: "application/json" }
    );

    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = "applytrack-account-data.json";
    link.click();
    URL.revokeObjectURL(url);

    showMessage("success", "Your account settings export has been downloaded.");
  }

  async function handleDeleteAccount() {
    const confirmed = window.confirm(
      "Are you sure you want to permanently delete your account? This action cannot be undone."
    );

    if (!confirmed) return;

    setSaving(true);

    try {
      // Requires a deployed Supabase Edge Function named "delete-account".
      const { error } = await supabase.functions.invoke("delete-account");

      if (error) throw error;

      await supabase.auth.signOut();
      window.location.href = "/";
    } catch (error) {
      showMessage(
        "error",
        error.message || "Account deletion is not configured yet. Please contact support."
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
        <div className={`settings-message ${message.type}`}>
          {message.type === "success"
            ? <Check size={18} />
            : <AlertCircle size={18} />}
          <span>{message.text}</span>
          <button onClick={() => setMessage({ type: "", text: "" })}>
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
                    {avatar ? (
                      <img src={avatar} alt="Profile" />
                    ) : (
                      <span>{initials || "U"}</span>
                    )}
                    <label className="avatar-upload" title="Upload profile photo">
                      <Camera size={16} />
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleAvatarSelect}
                      />
                    </label>
                  </div>

                  <div className="settings-user-details">
                    <h3>{profile.fullName || firstName}</h3>
                    <span className="settings-role">
                      <BriefcaseBusiness size={14} /> Job Seeker
                    </span>
                    <p><Mail size={15} /> {profile.email}</p>
                    <p><MapPin size={15} /> {profile.location || "Location not added"}</p>
                  </div>
                </div>

                <div className="settings-form-grid">
                  <label className="settings-field">
                    <span>Full Name</span>
                    <input
                      value={profile.fullName}
                      onChange={(e) => updateProfile("fullName", e.target.value)}
                      placeholder="Enter your full name"
                      required
                    />
                  </label>

                  <label className="settings-field">
                    <span>Location</span>
                    <input
                      value={profile.location}
                      onChange={(e) => updateProfile("location", e.target.value)}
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
                      onChange={(e) => updateProfile("jobTitle", e.target.value)}
                      placeholder="e.g. Front-End Developer"
                    />
                  </label>
                </div>

                <div className="settings-form-actions">
                  <button className="settings-primary-btn" type="submit" disabled={saving}>
                    {saving ? <LoaderCircle className="settings-spinner" size={17} /> : <Save size={17} />}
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
                  <p>Choose which reminders and updates you want to manage.</p>
                </div>
              </div>

              <div className="settings-option-list">
                {[
                  ["applicationUpdates", "Application updates", "Keep track of changes to your application statuses."],
                  ["interviewReminders", "Interview reminders", "Get reminders about your upcoming interviews."],
                  ["emailNotifications", "Email notifications", "Choose whether to receive email notification messages."],
                  ["weeklySummary", "Weekly summary", "Receive a weekly overview of your job search activity."],
                ].map(([key, title, description]) => (
                  <div className="settings-option" key={key}>
                    <div>
                      <h3>{title}</h3>
                      <p>{description}</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={notifications[key]}
                      className={`settings-switch ${notifications[key] ? "on" : ""}`}
                      onClick={() => handleNotificationChange(key)}
                    >
                      <span />
                    </button>
                  </div>
                ))}
              </div>
              <p className="settings-note">
                These preferences are currently saved in this browser. Actual email delivery and scheduled reminders require notification services to be configured.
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
                    <p>Use at least 8 characters for your new password.</p>
                  </div>
                </div>

                <label className="settings-field settings-password-field">
                  <span>New Password</span>
                  <div className="settings-password-wrap">
                    <input
                      type={showPassword ? "text" : "password"}
                      value={passwords.newPassword}
                      onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })}
                      placeholder="Enter new password"
                      minLength={8}
                      required
                    />
                    <button type="button" onClick={() => setShowPassword(!showPassword)}>
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </label>

                <label className="settings-field">
                  <span>Confirm New Password</span>
                  <input
                    type="password"
                    value={passwords.confirmPassword}
                    onChange={(e) => setPasswords({ ...passwords, confirmPassword: e.target.value })}
                    placeholder="Confirm new password"
                    required
                  />
                </label>

                <div className="settings-form-actions">
                  <button className="settings-primary-btn" type="submit" disabled={saving}>
                    {saving ? <LoaderCircle className="settings-spinner" size={17} /> : <Lock size={17} />}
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
                  className={`settings-theme-card ${theme === "light" ? "selected" : ""}`}
                  onClick={() => handleThemeChange("light")}
                >
                  <div className="theme-preview light-preview">
                    <div /><div /><div />
                  </div>
                  <span><Sun size={18} /> Light Mode</span>
                  {theme === "light" && <Check size={18} />}
                </button>

                <button
                  className={`settings-theme-card ${theme === "dark" ? "selected" : ""}`}
                  onClick={() => handleThemeChange("dark")}
                >
                  <div className="theme-preview dark-preview">
                    <div /><div /><div />
                  </div>
                  <span><Moon size={18} /> Dark Mode</span>
                  {theme === "dark" && <Check size={18} />}
                </button>
              </div>

              <p className="settings-note">
                Your theme choice is saved in this browser. Other ApplyTrack pages need matching dark-mode styles to fully change appearance.
              </p>
            </section>
          )}

          {activeSection === "privacy" && (
            <section className="settings-card">
              <div className="settings-card-header">
                <div>
                  <h2>Data & Privacy</h2>
                  <p>Download the account information currently stored in your settings.</p>
                </div>
                <Database size={27} />
              </div>

              <div className="settings-privacy-panel">
                <div className="privacy-icon"><Download size={23} /></div>
                <div>
                  <h3>Export account settings</h3>
                  <p>Download your profile information, notification preferences and appearance setting as a JSON file.</p>
                </div>
                <button className="settings-secondary-btn" onClick={exportAccountData}>
                  <Download size={17} /> Export Data
                </button>
              </div>

              <p className="settings-note">
                This export does not yet include your job applications or interviews. Those can be included once we connect this page to your application's database tables.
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
                <div className="danger-icon"><Trash2 size={24} /></div>
                <h3>This action is permanent</h3>
                <p>
                  Deleting your account cannot be undone. Your account and associated data should be removed through a secure server-side process.
                </p>
                <button
                  className="settings-delete-btn"
                  onClick={handleDeleteAccount}
                  disabled={saving}
                >
                  {saving ? "Processing..." : "Delete My Account"}
                </button>
              </div>

              <p className="settings-note">
                Account deletion requires a deployed Supabase Edge Function named <code>delete-account</code>. The button will report an error until that secure function is configured.
              </p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

export default Settings;
