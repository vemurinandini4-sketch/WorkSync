import { useState } from "react";
import {
  CheckCircle2,
  Code2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  User,
  Briefcase,
  Building2,
  Phone,
  AlertCircle,
  Loader2,
  ArrowLeft,
} from "lucide-react";
import { api, setAuthSession } from "./api";
import heroIllustration from "./assets/hero.png";
import "./Auth.css";

export default function Auth({ onLogin }) {
  const [role, setRole] = useState("Admin");
  const [page, setPage] = useState("login"); // login | signup | forgot | reset
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [position, setPosition] = useState("Software Developer");
  const [department, setDepartment] = useState("Engineering");
  const [contact, setContact] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Forgot/Reset password state
  const [resetCode, setResetCode] = useState("");
  const [demoCodeHint, setDemoCodeHint] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  function switchPage(nextPage) {
    setPage(nextPage);
    setError("");
    setSuccess("");
    setDemoCodeHint("");
    if (nextPage === "signup") {
      setRole("Developer");
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSuccess("");

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    setLoading(true);
    try {
      if (page === "forgot") {
        const res = await api.forgotPassword({ email: trimmedEmail });
        setSuccess(res.message);
        setDemoCodeHint(res.demoCode || "");
        setResetCode(res.demoCode || "");
        setPage("reset");
        return;
      }

      if (page === "reset") {
        if (!resetCode.trim()) {
          setError("Please enter the verification code.");
          return;
        }
        if (password.length < 6) {
          setError("New password must be at least 6 characters long.");
          return;
        }
        if (password !== confirmPassword) {
          setError("Passwords do not match.");
          return;
        }
        const res = await api.resetPassword({
          email: trimmedEmail,
          code: resetCode.trim(),
          newPassword: password,
        });
        setSuccess(res.message);
        setPassword("");
        setConfirmPassword("");
        setResetCode("");
        setDemoCodeHint("");
        setPage("login");
        return;
      }

      if (page === "signup") {
        if (!name.trim()) {
          setError("Please enter your full name.");
          return;
        }
        if (password.length < 6) {
          setError("Password must be at least 6 characters long.");
          return;
        }
        if (password !== confirmPassword) {
          setError("Passwords do not match.");
          return;
        }
        if (role !== "Developer") {
          setError("Only Developer accounts can be self-registered.");
          return;
        }

        const res = await api.register({
          name: name.trim(),
          email: trimmedEmail,
          password,
          position: position.trim(),
          department: department.trim(),
          contact: contact.trim(),
          role: "Developer",
        });

        setSuccess(res.message);
        setPassword("");
        setConfirmPassword("");
        setPage("login");
        return;
      }

      // Login
      if (!password) {
        setError("Please enter your password.");
        return;
      }

      const data = await api.login({
        email: trimmedEmail,
        password,
        role,
        rememberMe,
      });

      setAuthSession(data.token, data.user, rememberMe);
      onLogin(data);
    } catch (err) {
      setError(err.message || "Authentication failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-split-card">
        {/* Left Branding Panel */}
        <section className="auth-brand-panel" aria-label="WorkSync Overview">
          <div className="auth-brand-header">
            <div className="auth-logo-badge">
              <CheckCircle2 size={24} strokeWidth={2.5} />
            </div>
            <div>
              <h1>WorkSync</h1>
              <span>Plan. Collaborate. Achieve.</span>
            </div>
          </div>

          <div className="auth-brand-copy">
            <h2>Smarter Project Management for a More Productive Team</h2>
            <p>
              Track sprint progress, coordinate developers, monitor deadlines,
              and generate real-time analytics from a single unified workspace.
            </p>
          </div>

          <div className="auth-visual-frame">
            <img
              src={heroIllustration}
              alt="WorkSync workspace illustration"
              className="auth-hero-img"
            />
          </div>
        </section>

        {/* Right Form Panel */}
        <section className="auth-form-panel">
          <div className="auth-form-header">
            <h2>
              {page === "login" && "Welcome Back!"}
              {page === "signup" && "Developer Registration"}
              {page === "forgot" && "Forgot Password?"}
              {page === "reset" && "Create New Password"}
            </h2>
            <p>
              {page === "login" && "Sign in to your WorkSync account"}
              {page === "signup" &&
                "Create a developer account to join your team"}
              {page === "forgot" &&
                "Enter your email to generate a password reset code"}
              {page === "reset" &&
                "Enter the verification code and choose a new password"}
            </p>
          </div>

          {(page === "login" || page === "signup") && (
            <div className="auth-role-tabs" role="tablist" aria-label="Portal Access">
              <button
                type="button"
                role="tab"
                aria-selected={role === "Admin"}
                disabled={page === "signup"}
                className={`auth-role-tab ${role === "Admin" ? "active" : ""}`}
                onClick={() => {
                  setRole("Admin");
                  setError("");
                }}
              >
                <ShieldCheck size={16} />
                Admin
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={role === "Developer"}
                className={`auth-role-tab ${role === "Developer" ? "active" : ""}`}
                onClick={() => {
                  setRole("Developer");
                  setError("");
                }}
              >
                <Code2 size={16} />
                Developer
              </button>
            </div>
          )}

          {error && (
            <div className="auth-alert error" role="alert">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="auth-alert success" role="status">
              <CheckCircle2 size={16} />
              <span>{success}</span>
            </div>
          )}

          {demoCodeHint && page === "reset" && (
            <div className="auth-alert info">
              <KeyRound size={16} />
              <span>
                Local demo reset code: <strong>{demoCodeHint}</strong>
              </span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="auth-form" noValidate>
            {page === "signup" && (
              <>
                <div className="auth-field">
                  <label htmlFor="auth-name">Full Name</label>
                  <div className="auth-input-wrap">
                    <User size={16} className="auth-input-icon" />
                    <input
                      id="auth-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Sarah Johnson"
                      required
                    />
                  </div>
                </div>

                <div className="auth-two-col">
                  <div className="auth-field">
                    <label htmlFor="auth-position">Position</label>
                    <div className="auth-input-wrap">
                      <Briefcase size={16} className="auth-input-icon" />
                      <input
                        id="auth-position"
                        type="text"
                        value={position}
                        onChange={(e) => setPosition(e.target.value)}
                        placeholder="Frontend Developer"
                      />
                    </div>
                  </div>
                  <div className="auth-field">
                    <label htmlFor="auth-dept">Department</label>
                    <div className="auth-input-wrap">
                      <Building2 size={16} className="auth-input-icon" />
                      <input
                        id="auth-dept"
                        type="text"
                        value={department}
                        onChange={(e) => setDepartment(e.target.value)}
                        placeholder="Engineering"
                      />
                    </div>
                  </div>
                </div>

                <div className="auth-field">
                  <label htmlFor="auth-contact">Contact Number (optional)</label>
                  <div className="auth-input-wrap">
                    <Phone size={16} className="auth-input-icon" />
                    <input
                      id="auth-contact"
                      type="text"
                      value={contact}
                      onChange={(e) => setContact(e.target.value)}
                      placeholder="+1 (555) 000-0000"
                    />
                  </div>
                </div>
              </>
            )}

            <div className="auth-field">
              <label htmlFor="auth-email">Email Address</label>
              <div className="auth-input-wrap">
                <Mail size={16} className="auth-input-icon" />
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@worksync.com"
                  required
                />
              </div>
            </div>

            {page === "reset" && (
              <div className="auth-field">
                <label htmlFor="auth-code">Verification Code</label>
                <div className="auth-input-wrap">
                  <KeyRound size={16} className="auth-input-icon" />
                  <input
                    id="auth-code"
                    type="text"
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value)}
                    placeholder="WS-123456"
                    required
                  />
                </div>
              </div>
            )}

            {page !== "forgot" && (
              <div className="auth-field">
                <label htmlFor="auth-password">
                  {page === "reset" ? "New Password" : "Password"}
                </label>
                <div className="auth-input-wrap">
                  <Lock size={16} className="auth-input-icon" />
                  <input
                    id="auth-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={
                      page === "login" ? "current-password" : "new-password"
                    }
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    required
                  />
                  <button
                    type="button"
                    className="auth-eye-btn"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
            )}

            {(page === "signup" || page === "reset") && (
              <div className="auth-field">
                <label htmlFor="auth-confirm">Confirm Password</label>
                <div className="auth-input-wrap">
                  <Lock size={16} className="auth-input-icon" />
                  <input
                    id="auth-confirm"
                    type={showConfirmPassword ? "text" : "password"}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    required
                  />
                  <button
                    type="button"
                    className="auth-eye-btn"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={
                      showConfirmPassword ? "Hide password" : "Show password"
                    }
                  >
                    {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
            )}

            {page === "login" && (
              <div className="auth-options-row">
                <label className="auth-remember">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                  />
                  <span>Remember me</span>
                </label>

                <button
                  type="button"
                  className="auth-link-btn"
                  onClick={() => switchPage("forgot")}
                >
                  Forgot password?
                </button>
              </div>
            )}

            <button
              type="submit"
              className="auth-submit-btn"
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 size={17} className="spin" />
                  Please wait...
                </>
              ) : (
                <>
                  {page === "login" && `Sign In as ${role}`}
                  {page === "signup" && "Create Developer Account"}
                  {page === "forgot" && "Send Verification Code"}
                  {page === "reset" && "Update Password"}
                </>
              )}
            </button>
          </form>

          {page === "login" && (
            <div className="auth-footer-switch">
              Don&apos;t have a developer account?{" "}
              <button
                type="button"
                className="auth-link-btn"
                onClick={() => switchPage("signup")}
              >
                Sign Up
              </button>
            </div>
          )}

          {page !== "login" && (
            <div className="auth-footer-switch">
              <button
                type="button"
                className="auth-back-btn"
                onClick={() => switchPage("login")}
              >
                <ArrowLeft size={15} />
                Back to Sign In
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
