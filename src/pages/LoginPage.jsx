import { useState } from "react";
import { AlertTriangle, Database, LogIn, Sparkles, UserPlus } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import "../pages/Workspaces.css";

export default function LoginPage() {
  const { signIn, signUp, continueAsGuest, dbMode } = useAuth();
  const [mode, setMode] = useState("login"); // "login" | "register"
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (mode === "register") {
        await signUp({ name, email, password });
      } else {
        await signIn({ email, password });
      }
    } catch (err) {
      setError(err.message || "Authentication failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleGuest = async () => {
    setError("");
    setBusy(true);
    try {
      await continueAsGuest();
    } catch (err) {
      setError(err.message || "Could not start guest session. Check that the backend is running.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ws-auth-shell">
      <div className="ws-auth-card">
        <div className="ws-auth-brand">
          <div className="ws-auth-logo">
            <Sparkles size={22} />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: 22 }}>Pactora</h1>
            <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--muted)" }}>
              Multi-Agent AI Negotiation Platform
            </p>
          </div>
        </div>

        <div className="ws-auth-db-pill" role="status">
          <Database size={13} />
          <span>
            {dbMode === "mongodb"
              ? "MongoDB Connected"
              : dbMode === "local_fallback"
                ? "Local DB Mode (MongoDB server not connected)"
                : "Connecting to Backend…"}
          </span>
        </div>

        <div className="ws-segmented" style={{ width: "100%", display: "grid", gridTemplateColumns: "1fr 1fr" }}>
          <button
            type="button"
            aria-pressed={mode === "login"}
            onClick={() => {
              setMode("login");
              setError("");
            }}
          >
            Sign In
          </button>
          <button
            type="button"
            aria-pressed={mode === "register"}
            onClick={() => {
              setMode("register");
              setError("");
            }}
          >
            Create Account
          </button>
        </div>

        <form className="ws-stack" style={{ gap: 12 }} onSubmit={submit}>
          {mode === "register" && (
            <div className="ws-field">
              <label className="ws-label" htmlFor="auth-name">Full Name</label>
              <input
                id="auth-name"
                className="ws-input"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Bhargavi"
                required
                minLength={2}
              />
            </div>
          )}

          <div className="ws-field">
            <label className="ws-label" htmlFor="auth-email">Email Address</label>
            <input
              id="auth-email"
              className="ws-input"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
            />
          </div>

          <div className="ws-field">
            <label className="ws-label" htmlFor="auth-password">Password</label>
            <input
              id="auth-password"
              className="ws-input"
              type="password"
              autoComplete={mode === "register" ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              required
              minLength={6}
            />
          </div>

          {error && (
            <div className="ws-banner error" role="alert">
              <div className="ws-banner-body">
                <AlertTriangle size={16} />
                <span>{error}</span>
              </div>
            </div>
          )}

          <button type="submit" className="ws-btn primary" disabled={busy} style={{ width: "100%" }}>
            {mode === "register" ? <UserPlus size={16} /> : <LogIn size={16} />}
            {busy ? "Please wait…" : mode === "register" ? "Create Account & Enter" : "Sign In"}
          </button>
        </form>

        <div className="ws-auth-divider">
          <span>or</span>
        </div>

        <button
          type="button"
          className="ws-btn"
          onClick={handleGuest}
          disabled={busy}
          style={{ width: "100%" }}
        >
          <Sparkles size={15} /> Continue as Guest (Instant Demo)
        </button>
      </div>
    </div>
  );
}
