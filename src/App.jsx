import { supabase } from "./lib/supabaseClient";
import { useState, useEffect } from "react";
import {
  BriefcaseBusiness,
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
  CalendarDays,
  ChartNoAxesColumnIncreasing,
  Check,
  UserRound,
  LoaderCircle,
  AlertCircle,
  CheckCircle2,
  ArrowLeft,
} from "lucide-react";
import "./App.css";
import DashboardLayout from "./layouts/DashboardLayout";
import Dashboard from "./pages/Dashboard";
import Applications from "./pages/Applications";
import Interviews from "./pages/Interviews";
import Calendar from "./pages/Calendar";
import Analytics from "./pages/Analytics";
import Settings from "./pages/Settings";

const MIN_PASSWORD_LENGTH = 8;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getRecoveryUrlInfo() {
  const currentUrl = new URL(window.location.href);
  const hashParams = new URLSearchParams(currentUrl.hash.replace(/^#/, ""));
  const searchParams = currentUrl.searchParams;

  const isResetRoute = currentUrl.pathname === "/reset-password";
  const errorCode =
    searchParams.get("error_code") || hashParams.get("error_code") || "";
  const errorParam =
    searchParams.get("error") || hashParams.get("error") || "";
  const errorDescription =
    searchParams.get("error_description") ||
    hashParams.get("error_description") ||
    "";
  const hasRecoveryParam =
    hashParams.get("type") === "recovery" ||
    searchParams.get("type") === "recovery";
  const authCode = searchParams.get("code") || "";

  let urlErrorMessage = "";
  if (errorCode === "otp_expired") {
    urlErrorMessage =
      "This password reset link has expired. Please request a new reset link.";
  } else if (errorCode || errorParam || errorDescription) {
    urlErrorMessage =
      "This password reset link is invalid or has expired. Please request a new reset link.";
  }

  return {
    isResetRoute,
    hasRecoveryParam,
    authCode,
    urlErrorMessage,
  };
}

function getSafeLoginError(error) {
  const normalized = (error?.message || "").toLowerCase();

  if (normalized.includes("email not confirmed")) {
    return "Please verify your email address before signing in.";
  }

  if (normalized.includes("too many requests") || error?.status === 429) {
    return "Too many sign-in attempts. Please wait a moment and try again.";
  }

  return "Invalid email or password.";
}

function App() {
  const [page, setPage] = useState("login");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [feedback, setFeedback] = useState({ type: "", text: "" });
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [isRecoveryMode, setIsRecoveryMode] = useState(false);
  const [recoveryError, setRecoveryError] = useState("");
  const [user, setUser] = useState(null);

  function setAuthMessage(type, text) {
    setFeedback({ type, text });
  }

  function clearAuthMessage() {
    setFeedback({ type: "", text: "" });
  }

  function navigateAuthView(nextPage, options = {}) {
    if (!options.preserveMessage) {
      clearAuthMessage();
    }
    setShowPassword(false);
    setShowConfirmPassword(false);
    if (nextPage !== "reset-password") {
      setRecoveryError("");
      if (window.location.pathname === "/reset-password") {
        window.history.replaceState({}, document.title, "/");
      }
    }
    setPage(nextPage);
  }

  useEffect(() => {
    let mounted = true;
    const urlInfo = getRecoveryUrlInfo();

    async function restoreSession() {
      if (urlInfo.urlErrorMessage) {
        if (!mounted) return;
        setIsRecoveryMode(true);
        setRecoveryError(urlInfo.urlErrorMessage);
        setPage("reset-password");
        window.history.replaceState({}, document.title, "/reset-password");
        setCheckingSession(false);
        return;
      }

      const { data, error } = await supabase.auth.getSession();
      if (!mounted) return;

      let activeSession = data.session ?? null;

      if (!activeSession && urlInfo.authCode && urlInfo.isResetRoute) {
        const { data: exchangeData, error: exchangeError } =
          await supabase.auth.exchangeCodeForSession(urlInfo.authCode);

        if (!mounted) return;

        if (exchangeError) {
          setIsRecoveryMode(true);
          setRecoveryError(
            "This password reset link is invalid or has expired. Please request a new reset link."
          );
          setPage("reset-password");
          window.history.replaceState({}, document.title, "/reset-password");
          setCheckingSession(false);
          return;
        }

        activeSession = exchangeData.session ?? null;
      }

      if (error) {
        setAuthMessage(
          "error",
          "Unable to restore your session. Please sign in again."
        );
        setUser(null);
        setCheckingSession(false);
        return;
      }

      const currentUser = activeSession?.user ?? null;
      setUser(currentUser);

      if (urlInfo.isResetRoute || urlInfo.hasRecoveryParam) {
        setIsRecoveryMode(true);
        setPage("reset-password");

        if (!currentUser) {
          setRecoveryError(
            "This password reset link is invalid or has expired. Please request a new reset link."
          );
        } else {
          setRecoveryError("");
        }

        window.history.replaceState({}, document.title, "/reset-password");
      } else if (currentUser) {
        setPage((currentPage) =>
          currentPage === "login" ||
          currentPage === "register" ||
          currentPage === "forgot-password"
            ? "Dashboard"
            : currentPage
        );
      }

      setCheckingSession(false);
    }

    restoreSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;

      const nextUser = session?.user ?? null;
      setUser(nextUser);

      if (event === "PASSWORD_RECOVERY") {
        setIsRecoveryMode(true);
        setRecoveryError("");
        setShowPassword(false);
        setShowConfirmPassword(false);
        setPage("reset-password");
        window.history.replaceState({}, document.title, "/reset-password");
        setCheckingSession(false);
        return;
      }

      if (nextUser) {
        setPage((currentPage) => {
          if (currentPage === "reset-password") {
            return currentPage;
          }
          if (
            currentPage === "login" ||
            currentPage === "register" ||
            currentPage === "forgot-password"
          ) {
            return "Dashboard";
          }
          return currentPage;
        });
      } else if (event === "SIGNED_OUT") {
        setIsRecoveryMode(false);
        setPage((currentPage) =>
          currentPage === "reset-password" ? currentPage : "login"
        );
      }

      setCheckingSession(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  async function handleLogin(event) {
    event.preventDefault();
    clearAuthMessage();

    const form = event.currentTarget;
    const email = form.email.value.trim();
    const password = form.password.value;

    if (!EMAIL_PATTERN.test(email)) {
      setAuthMessage("error", "Please enter a valid email address.");
      return;
    }

    if (!password) {
      setAuthMessage("error", "Please enter your password.");
      return;
    }

    setLoading(true);

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    setLoading(false);

    if (error) {
      setAuthMessage("error", getSafeLoginError(error));
      return;
    }

    form.reset();
    setShowPassword(false);
    setIsRecoveryMode(false);
    setUser(data.user);
    setPage("Dashboard");
  }

  async function handleRegister(event) {
    event.preventDefault();
    clearAuthMessage();

    const form = event.currentTarget;
    const fullName = form.fullName.value.trim();
    const email = form.email.value.trim();
    const password = form.password.value;
    const confirmPassword = form.confirmPassword.value;

    if (!fullName) {
      setAuthMessage("error", "Please enter your full name.");
      return;
    }

    if (!EMAIL_PATTERN.test(email)) {
      setAuthMessage("error", "Please enter a valid email address.");
      return;
    }

    if (password.length < MIN_PASSWORD_LENGTH) {
      setAuthMessage(
        "error",
        `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`
      );
      return;
    }

    if (password !== confirmPassword) {
      setAuthMessage("error", "Passwords do not match.");
      return;
    }

    setLoading(true);

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
        },
        emailRedirectTo: window.location.origin,
      },
    });

    setLoading(false);

    if (error) {
      const normalized = error.message.toLowerCase();
      if (
        normalized.includes("already registered") ||
        normalized.includes("already exists")
      ) {
        form.reset();
        navigateAuthView("login", { preserveMessage: true });
        setAuthMessage(
          "info",
          "If this email is not already registered, we have sent a verification link to your inbox. Please check your email before signing in."
        );
        return;
      }

      if (normalized.includes("rate limit") || error.status === 429) {
        setAuthMessage(
          "error",
          "Too many sign-up attempts. Please wait a moment and try again."
        );
        return;
      }

      setAuthMessage(
        "error",
        "Unable to create your account right now. Please check your details and try again."
      );
      return;
    }

    form.reset();

    if (
      data.user &&
      Array.isArray(data.user.identities) &&
      data.user.identities.length === 0
    ) {
      navigateAuthView("login", { preserveMessage: true });
      setAuthMessage(
        "info",
        "If this email is not already registered, we have sent a verification link to your inbox. Please check your email before signing in."
      );
      return;
    }

    if (data.session) {
      setUser(data.session.user);
      setPage("Dashboard");
      return;
    }

    navigateAuthView("login", { preserveMessage: true });
    setAuthMessage(
      "success",
      "Account created! Please verify your email using the link sent to your inbox, then sign in."
    );
  }

  async function handleForgotPassword(event) {
    event.preventDefault();
    clearAuthMessage();

    const form = event.currentTarget;
    const email = form.email.value.trim();

    if (!EMAIL_PATTERN.test(email)) {
      setAuthMessage("error", "Please enter a valid email address.");
      return;
    }

    setLoading(true);

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });

    setLoading(false);

    if (error) {
      const normalized = error.message.toLowerCase();
      if (normalized.includes("rate limit") || error.status === 429) {
        setAuthMessage(
          "error",
          "Too many reset requests. Please wait a moment before trying again."
        );
        return;
      }

      setAuthMessage(
        "error",
        "Unable to process your password reset request right now. Please try again."
      );
      return;
    }

    form.reset();
    setAuthMessage(
      "success",
      "If an account exists for that email address, we have sent password reset instructions. Please check your inbox."
    );
  }

  async function handleResetPassword(event) {
    event.preventDefault();
    clearAuthMessage();

    if (!user || recoveryError) {
      setRecoveryError(
        "This password reset session is invalid or has expired. Please request a new reset link."
      );
      return;
    }

    const form = event.currentTarget;
    const newPassword = form.newPassword.value;
    const confirmPassword = form.confirmPassword.value;

    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setAuthMessage(
        "error",
        `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setAuthMessage("error", "Passwords do not match.");
      return;
    }

    setLoading(true);

    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    });

    setLoading(false);

    if (error) {
      const normalized = error.message.toLowerCase();
      if (
        normalized.includes("session") ||
        normalized.includes("expired") ||
        normalized.includes("jwt")
      ) {
        setRecoveryError(
          "Your password reset link has expired. Please request a new reset link."
        );
      } else if (normalized.includes("different from the old password")) {
        setAuthMessage(
          "error",
          "Please choose a new password that is different from your current password."
        );
      } else {
        setAuthMessage(
          "error",
          "Unable to update your password. Please try again or request a new reset link."
        );
      }
      return;
    }

    form.reset();
    setIsRecoveryMode(false);
    setRecoveryError("");
    await supabase.auth.signOut();
    window.history.replaceState({}, document.title, "/");
    navigateAuthView("login", { preserveMessage: true });
    setAuthMessage(
      "success",
      "Your password has been updated successfully. Please sign in with your new password."
    );
  }

  async function handleLogout() {
    clearAuthMessage();
    const { error } = await supabase.auth.signOut();

    if (error) {
      setAuthMessage("error", "Unable to sign out. Please try again.");
      return;
    }

    setIsRecoveryMode(false);
    setUser(null);
    setPage("login");
  }

  function handleNavigate(nextPage) {
    clearAuthMessage();
    setPage(nextPage);
  }

  function renderPage() {
    switch (page) {
      case "Dashboard":
        return <Dashboard />;

      case "My Applications":
        return <Applications />;

      case "Interviews":
        return <Interviews />;

      case "Calendar":
        return <Calendar />;

      case "Analytics":
        return <Analytics />;

      case "Settings":
        return <Settings />;

      case "Resources":
        return (
          <div className="dashboard-placeholder">
            <h1>Resources</h1>
            <p>Job search resources will be available here.</p>
          </div>
        );

      default:
        return <Dashboard />;
    }
  }

  function renderFeedbackMessage() {
    if (!feedback.text) return null;

    const variantClass =
      feedback.type === "error"
        ? "error"
        : feedback.type === "success"
        ? "success"
        : "";

    return (
      <div className={`auth-message ${variantClass}`} role="alert">
        {feedback.type === "error" ? (
          <AlertCircle size={18} />
        ) : feedback.type === "success" ? (
          <CheckCircle2 size={18} />
        ) : (
          <Mail size={18} />
        )}
        <span>{feedback.text}</span>
      </div>
    );
  }

  if (checkingSession) {
    return (
      <div className="settings-loading" style={{ minHeight: "100vh" }}>
        <LoaderCircle className="settings-spinner" size={30} />
        <p>Checking your session...</p>
      </div>
    );
  }

  if (user && !isRecoveryMode && page !== "reset-password") {
    return (
      <DashboardLayout
        userName={
          user.user_metadata?.full_name ||
          user.email?.split("@")[0] ||
          "User"
        }
        activePage={page}
        onNavigate={handleNavigate}
        onLogout={handleLogout}
      >
        {feedback.text && (
          <div className="settings-message error" role="alert">
            <AlertCircle size={18} />
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={clearAuthMessage}
              aria-label="Dismiss message"
            >
              ×
            </button>
          </div>
        )}
        {renderPage()}
      </DashboardLayout>
    );
  }

  return (
    <main className="login-page">
      <section className="login-section">
        <div className="login-content">
          <div className="brand">
            <div className="brand-icon">
              <BriefcaseBusiness size={27} />
            </div>
            <span>ApplyTrack</span>
          </div>

          {page === "login" && (
            <>
              <div className="welcome">
                <h1>Welcome back!</h1>
                <p>
                  Sign in to your account to manage your job applications.
                </p>
              </div>

              <form className="login-form" method="post" onSubmit={handleLogin}>
                <label htmlFor="login-email">Email address</label>
                <div className="input-wrapper">
                  <Mail size={21} />
                  <input
                    id="login-email"
                    name="email"
                    type="email"
                    placeholder="Enter your email"
                    autoComplete="email"
                    required
                  />
                </div>

                <label htmlFor="login-password">Password</label>
                <div className="input-wrapper">
                  <LockKeyhole size={21} />
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff size={21} /> : <Eye size={21} />}
                  </button>
                </div>

                <div className="form-options">
                  <label className="remember-option">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(event) =>
                        setRememberMe(event.target.checked)
                      }
                    />
                    <span>Remember me</span>
                  </label>
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => navigateAuthView("forgot-password")}
                  >
                    Forgot password?
                  </button>
                </div>

                <button
                  className="sign-in-button"
                  type="submit"
                  disabled={loading}
                >
                  {loading ? "Please wait..." : "Sign in"}
                </button>
              </form>

              {renderFeedbackMessage()}

              <div className="signup-prompt">
                <span>Don't have an account?</span>
                <button
                  type="button"
                  className="text-link"
                  onClick={() => navigateAuthView("register")}
                >
                  Create an account
                </button>
              </div>
            </>
          )}

          {page === "register" && (
            <>
              <div className="welcome">
                <h1>Create your account</h1>
                <p>
                  Start organising your job applications with ApplyTrack.
                </p>
              </div>

              <form
                className="login-form"
                method="post"
                onSubmit={handleRegister}
              >
                <label htmlFor="full-name">Full name</label>
                <div className="input-wrapper">
                  <UserRound size={21} />
                  <input
                    id="full-name"
                    name="fullName"
                    type="text"
                    placeholder="Enter your full name"
                    autoComplete="name"
                    required
                  />
                </div>

                <label htmlFor="register-email">Email address</label>
                <div className="input-wrapper">
                  <Mail size={21} />
                  <input
                    id="register-email"
                    name="email"
                    type="email"
                    placeholder="Enter your email"
                    autoComplete="email"
                    required
                  />
                </div>

                <label htmlFor="register-password">Password</label>
                <div className="input-wrapper">
                  <LockKeyhole size={21} />
                  <input
                    id="register-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Create a password"
                    autoComplete="new-password"
                    minLength={MIN_PASSWORD_LENGTH}
                    required
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff size={21} /> : <Eye size={21} />}
                  </button>
                </div>
                <p className="auth-hint">
                  Use at least {MIN_PASSWORD_LENGTH} characters.
                </p>

                <label htmlFor="confirm-password">Confirm password</label>
                <div className="input-wrapper">
                  <LockKeyhole size={21} />
                  <input
                    id="confirm-password"
                    name="confirmPassword"
                    type={showConfirmPassword ? "text" : "password"}
                    placeholder="Confirm your password"
                    autoComplete="new-password"
                    minLength={MIN_PASSWORD_LENGTH}
                    required
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() =>
                      setShowConfirmPassword(!showConfirmPassword)
                    }
                    aria-label="Toggle confirm password visibility"
                  >
                    {showConfirmPassword ? (
                      <EyeOff size={21} />
                    ) : (
                      <Eye size={21} />
                    )}
                  </button>
                </div>

                <button
                  className="sign-in-button register-button"
                  type="submit"
                  disabled={loading}
                >
                  {loading ? "Creating account..." : "Create account"}
                </button>
              </form>

              {renderFeedbackMessage()}

              <div className="signup-prompt">
                <span>Already have an account?</span>
                <button
                  type="button"
                  className="text-link"
                  onClick={() => navigateAuthView("login")}
                >
                  Sign in
                </button>
              </div>
            </>
          )}

          {page === "forgot-password" && (
            <>
              <div className="welcome">
                <h1>Forgot your password?</h1>
                <p>
                  Enter your registered email address and we'll send you a link
                  to reset your password.
                </p>
              </div>

              <form
                className="login-form"
                method="post"
                onSubmit={handleForgotPassword}
              >
                <label htmlFor="forgot-email">Email address</label>
                <div className="input-wrapper">
                  <Mail size={21} />
                  <input
                    id="forgot-email"
                    name="email"
                    type="email"
                    placeholder="Enter your registered email"
                    autoComplete="email"
                    required
                  />
                </div>

                <button
                  className="sign-in-button"
                  type="submit"
                  disabled={loading}
                >
                  {loading ? "Sending reset link..." : "Send reset link"}
                </button>
              </form>

              {renderFeedbackMessage()}

              <div className="signup-prompt">
                <ArrowLeft size={16} />
                <button
                  type="button"
                  className="text-link"
                  onClick={() => navigateAuthView("login")}
                >
                  Back to Sign in
                </button>
              </div>
            </>
          )}

          {page === "reset-password" && (
            <>
              <div className="welcome">
                <h1>Set a new password</h1>
                <p>
                  {recoveryError || !user
                    ? "Your password reset link could not be verified."
                    : "Choose a strong new password for your ApplyTrack account."}
                </p>
              </div>

              {recoveryError || !user ? (
                <>
                  <div className="auth-message error" role="alert">
                    <AlertCircle size={18} />
                    <span>
                      {recoveryError ||
                        "This password reset link is invalid or has expired. Please request a new reset link."}
                    </span>
                  </div>

                  <div className="auth-recovery-actions">
                    <button
                      type="button"
                      className="sign-in-button"
                      onClick={() => {
                        setIsRecoveryMode(false);
                        navigateAuthView("forgot-password");
                      }}
                    >
                      Request a new reset link
                    </button>
                  </div>

                  <div className="signup-prompt">
                    <ArrowLeft size={16} />
                    <button
                      type="button"
                      className="text-link"
                      onClick={() => {
                        setIsRecoveryMode(false);
                        navigateAuthView("login");
                      }}
                    >
                      Back to Sign in
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <form
                    className="login-form"
                    method="post"
                    onSubmit={handleResetPassword}
                  >
                    <label htmlFor="reset-new-password">New password</label>
                    <div className="input-wrapper">
                      <LockKeyhole size={21} />
                      <input
                        id="reset-new-password"
                        name="newPassword"
                        type={showPassword ? "text" : "password"}
                        placeholder="Enter a new password"
                        autoComplete="new-password"
                        minLength={MIN_PASSWORD_LENGTH}
                        required
                      />
                      <button
                        type="button"
                        className="password-toggle"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label="Toggle new password visibility"
                      >
                        {showPassword ? (
                          <EyeOff size={21} />
                        ) : (
                          <Eye size={21} />
                        )}
                      </button>
                    </div>
                    <p className="auth-hint">
                      Use at least {MIN_PASSWORD_LENGTH} characters.
                    </p>

                    <label htmlFor="reset-confirm-password">
                      Confirm new password
                    </label>
                    <div className="input-wrapper">
                      <LockKeyhole size={21} />
                      <input
                        id="reset-confirm-password"
                        name="confirmPassword"
                        type={showConfirmPassword ? "text" : "password"}
                        placeholder="Confirm your new password"
                        autoComplete="new-password"
                        minLength={MIN_PASSWORD_LENGTH}
                        required
                      />
                      <button
                        type="button"
                        className="password-toggle"
                        onClick={() =>
                          setShowConfirmPassword(!showConfirmPassword)
                        }
                        aria-label="Toggle confirm new password visibility"
                      >
                        {showConfirmPassword ? (
                          <EyeOff size={21} />
                        ) : (
                          <Eye size={21} />
                        )}
                      </button>
                    </div>

                    <button
                      className="sign-in-button"
                      type="submit"
                      disabled={loading}
                    >
                      {loading ? "Updating password..." : "Update password"}
                    </button>
                  </form>

                  {renderFeedbackMessage()}

                  <div className="signup-prompt">
                    <ArrowLeft size={16} />
                    <button
                      type="button"
                      className="text-link"
                      onClick={async () => {
                        setIsRecoveryMode(false);
                        await supabase.auth.signOut();
                        navigateAuthView("login");
                      }}
                    >
                      Cancel and return to Sign in
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </section>

      <aside className="branding-section">
        <div className="branding-content">
          <div className="branding-copy">
            <span className="eyebrow">YOUR CAREER, IN CONTROL</span>
            <h2>Your career journey, organised.</h2>
            <p>
              Track your job applications, manage interviews, and stay on top
              of your career goals — all in one place with ApplyTrack.
            </p>
          </div>

          <div className="illustration">
            <div className="floating-icon briefcase-float">
              <BriefcaseBusiness size={29} />
            </div>
            <div className="floating-icon calendar-float">
              <CalendarDays size={28} />
            </div>
            <div className="floating-icon chart-float">
              <ChartNoAxesColumnIncreasing size={29} />
            </div>
            <div className="floating-icon check-float">
              <Check size={31} />
            </div>

            <div className="dashboard-window">
              <div className="mock-sidebar">
                <div className="mock-logo">
                  <BriefcaseBusiness size={15} />
                  <span>ApplyTrack</span>
                </div>
                <div className="mock-nav active"></div>
                <div className="mock-nav"></div>
                <div className="mock-nav"></div>
                <div className="mock-nav"></div>
              </div>

              <div className="mock-main">
                <div className="mock-topbar"></div>
                <h3>Dashboard</h3>
                <div className="mock-stats">
                  <div><span></span><b></b></div>
                  <div><span></span><b></b></div>
                  <div><span></span><b></b></div>
                </div>
                <div className="mock-chart">
                  <svg viewBox="0 0 300 90" role="img" aria-label="Illustrative upward trend chart">
                    <path
                      d="M0 70 C35 65 35 48 75 54 S120 65 150 40 S200 52 225 25 S270 35 300 12"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                    />
                  </svg>
                </div>
                <div className="mock-table">
                  <span></span><span></span><span></span>
                  <span></span><span></span><span></span>
                </div>
              </div>
            </div>

            <div className="plant">
              <span></span><span></span><span></span>
              <div></div>
            </div>
            <div className="book-stack">
              <div></div><div></div>
            </div>
          </div>

          <div className="branding-footer">
            <span className="footer-dot"></span>
            Organise your search. Focus on your future.
          </div>
        </div>
      </aside>
    </main>
  );
}

export default App;
