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
} from "lucide-react";
import "./App.css";
import DashboardLayout from "./layouts/DashboardLayout";
import Dashboard from "./pages/Dashboard";
import Applications from "./pages/Applications";
import Interviews from "./pages/Interviews";
import Calendar from "./pages/Calendar";
import Analytics from "./pages/Analytics";
import Settings from "./pages/Settings";

function App() {
  const [page, setPage] = useState("login");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [user, setUser] = useState(null);

  async function handleLogin(event) {
  event.preventDefault();
  setMessage("");
  setLoading(true);

  const email = event.target.email.value;
  const password = event.target.password.value;

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  setLoading(false);

  if (error) {
    setMessage(error.message);
    return;
  }

  setUser(data.user);
  setPage("Dashboard");
}
  async function handleRegister(event) {
  event.preventDefault();
  setMessage("");

  const fullName = event.target.fullName.value;
  const email = event.target.email.value;
  const password = event.target.password.value;
  const confirmPassword = event.target.confirmPassword.value;

  if (password !== confirmPassword) {
    setMessage("Passwords do not match.");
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
    setMessage(error.message);
    return;
  }

 if (data.session) {
  setMessage("Account created successfully! You can now log in.");
} else {
  setMessage("Account created! Please verify your email, then log in.");
}

// Move to login page after successful registration
setPage("login");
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
  if (user) {
   return (
    <DashboardLayout
      userName={
        user.user_metadata?.full_name ||
        user.email?.split("@")[0] ||
        "User"
      }
      activePage={page}
      onNavigate={setPage}
      onLogout={handleLogout}
    >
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

          {page === "login" ? (
            <>
              <div className="welcome">
                <h1>Welcome back!</h1>
                <p>
                  Sign in to your account to manage your job applications.
                </p>
              </div>

              <form className="login-form" onSubmit={handleLogin}>
                <label htmlFor="login-email">Email address</label>
                <div className="input-wrapper">
                  <Mail size={21} />
                  <input
                    id="login-email"
                    name="email"
                    type="email"
                    placeholder="Enter your email"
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
                  <a href="#forgot-password">Forgot password?</a>
                </div>

                <button
                className="sign-in-button"
                type="submit"
                disabled={loading}>
                  {loading ? "Please wait..." : "Sign in"}
                  </button>
              </form>

              <div className="signup-prompt">
                <span>Don't have an account?</span>
                <button
                  type="button"
                  className="text-link"
                  onClick={() => setPage("register")}
                >
                  Create an account
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="welcome">
                <h1>Create your account</h1>
                <p>
                  Start organising your job applications with ApplyTrack.
                </p>
              </div>

              <form className="login-form" onSubmit={handleRegister}>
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
                    minLength={6}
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

                <label htmlFor="confirm-password">Confirm password</label>
                <div className="input-wrapper">
                  <LockKeyhole size={21} />
                  <input
                    id="confirm-password"
                    name="confirmPassword"
                    type={showConfirmPassword ? "text" : "password"}
                    placeholder="Confirm your password"
                    autoComplete="new-password"
                    minLength={6}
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

              <div className="signup-prompt">
                <span>Already have an account?</span>
                <button
                  type="button"
                  className="text-link"
                  onClick={() => setPage("login")}
                >
                  Sign in
                </button>
              </div>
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
  async function handleLogout() {
  const { error } = await supabase.auth.signOut();

  if (error) {
    setMessage(error.message);
    return;
  }

  setUser(null);
  setPage("login");
 }
}

export default App;
