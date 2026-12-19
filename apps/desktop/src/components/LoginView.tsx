import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Printer,
  ShieldCheck,
  UserCheck,
  Wrench,
} from "lucide-react";
import { LANGUAGE_OPTIONS, tr, type AppLanguage } from "../store/i18n";
import { ROLE_LABELS } from "../store/helpers";
import type { LocalUser } from "../store/types";
import { BrandLogo } from "./BrandLogo";

interface LoginViewProps {
  companyName: string;
  language: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
  users: LocalUser[];
  onLogin: (user: LocalUser) => void;
}

const HIGHLIGHTS = [
  "Offset • Digital • Flex • Packaging Costing",
  "Offline-First GST Billing + UPI QR Invoices",
  "Multi-Branch Sync + TallyPrime XML Export",
];

export function LoginView({
  companyName,
  language,
  onChangeLanguage,
  users,
  onLogin,
}: LoginViewProps) {
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("admin123");
  const [showPassword, setShowPassword] = useState(false);
  const [activeField, setActiveField] = useState<"idle" | "username" | "password">("idle");
  const [submitting, setSubmitting] = useState(false);
  const [grantOk, setGrantOk] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState(0);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const id = window.setInterval(() => {
      setHighlightIdx((i) => (i + 1) % HIGHLIGHTS.length);
    }, 3200);
    return () => window.clearInterval(id);
  }, []);

  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: nx * 12, y: -ny * 10 });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);

    window.setTimeout(() => {
      const u = users.find(
        (x) =>
          x.username.toLowerCase() === username.trim().toLowerCase() &&
          x.password === password,
      );
      if (!u) {
        setSubmitting(false);
        setError(tr(language, "err_invalid_login"));
        setErrorKey((k) => k + 1);
        return;
      }
      if (!u.is_active) {
        setSubmitting(false);
        setError(tr(language, "err_user_disabled"));
        setErrorKey((k) => k + 1);
        return;
      }
      setGrantOk(true);
      window.setTimeout(() => onLogin(u), 380);
    }, 420);
  }

  function fillDemo(user: LocalUser) {
    setUsername(user.username);
    setPassword(user.password);
    setError(null);
  }

  const statusText = grantOk
    ? "Access Granted — Launching Workspace"
    : submitting
      ? "Verifying Press Credentials..."
      : activeField === "password"
        ? "Protected Offline & Cloud Auth"
        : activeField === "username"
          ? "Entering Staff / Admin Account"
          : "Press Billing Engine Ready";

  return (
    <div
      className="login-shell"
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setTilt({ x: 0, y: 0 })}
    >
      <div className="login-orb one" />
      <div className="login-orb two" />

      <div className="login-split">
        {/* Left Interactive Printing Press Showcase */}
        <section className="login-showcase">
          <div className="login-showcase-grid" />

          <div style={{ position: "relative", zIndex: 2, display: "flex", alignItems: "center", gap: 12 }}>
            <BrandLogo size={42} />
            <div>
              <div style={{ fontSize: 18, fontWeight: 800, letterSpacing: "-0.02em" }}>
                PrintBill Pro
              </div>
              <div style={{ fontSize: 12, color: "#94a3b8" }}>{companyName}</div>
            </div>
          </div>

          <div
            className="press-stage"
            style={{
              transform: `perspective(700px) rotateY(${tilt.x}deg) rotateX(${tilt.y}deg)`,
            }}
          >
            <span className="float-chip c1">GST Ready</span>
            <span className="float-chip c2">Cloud Sync</span>
            <span className="float-chip c3">UPI QR</span>
            <span className="float-chip c4">CMYK Jobs</span>

            <div>
              {/* Press Roller Bar */}
              <div className="press-roller-bar">
                <span className="gear-spin" style={{ display: "inline-flex", color: "#38bdf8" }}>
                  <Printer size={16} />
                </span>
                <div style={{ display: "flex", gap: 6 }}>
                  <span className="cmyk-dot" style={{ background: "#22d3ee" }} />
                  <span className="cmyk-dot" style={{ background: "#f472b6" }} />
                  <span className="cmyk-dot" style={{ background: "#fbbf24" }} />
                  <span className="cmyk-dot" style={{ background: "#94a3b8" }} />
                </div>
                <span style={{ fontSize: 10, fontWeight: 700, color: "#cbd5e1", letterSpacing: "0.08em" }}>
                  PRESS
                </span>
                <span className="ink-beam" />
              </div>

              {/* Animated Printed GST Invoice Sheet */}
              <div className="printed-sheet" style={{ margin: "-8px auto 0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                  <div className="sheet-line accent" />
                  <span style={{ fontSize: 8.5, fontWeight: 800, color: "#4f46e5" }}>TAX INV</span>
                </div>
                <div className="sheet-line mid" />
                <div className="sheet-line short" />
                <div className="sheet-line mid" />
                <div className="sheet-cmyk-row">
                  <span style={{ fontSize: 9, fontWeight: 700, color: "#475569" }}>₹ 11,626</span>
                  <div style={{ display: "flex", gap: 3 }}>
                    <span className="cmyk-dot" style={{ width: 6, height: 6, background: "#22d3ee" }} />
                    <span className="cmyk-dot" style={{ width: 6, height: 6, background: "#ec4899" }} />
                    <span className="cmyk-dot" style={{ width: 6, height: 6, background: "#f59e0b" }} />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div style={{ position: "relative", zIndex: 2 }}>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "#7dd3fc", marginBottom: 6 }}>
              Built for Printing Presses
            </div>
            <div
              key={highlightIdx}
              style={{
                fontSize: 16,
                fontWeight: 700,
                lineHeight: 1.4,
                minHeight: 44,
                animation: "fadeInUp 0.35s ease",
              }}
            >
              {HIGHLIGHTS[highlightIdx]}
            </div>
          </div>
        </section>

        {/* Right Interactive Login Form */}
        <section className="login-form-panel">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 14 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: "-0.02em" }}>
                {tr(language, "login_heading")}
              </h2>
              <p style={{ margin: "3px 0 0", fontSize: 12.5, color: "var(--text-subtle)" }}>
                {tr(language, "login_sub")}
              </p>
            </div>
            <select
              className="select"
              style={{ width: 106, padding: "5px 8px", fontSize: 12, fontWeight: 600 }}
              value={language}
              onChange={(e) => onChangeLanguage(e.target.value as AppLanguage)}
              aria-label="Language"
            >
              {LANGUAGE_OPTIONS.map((l) => (
                <option key={l.code} value={l.code}>{l.nativeLabel}</option>
              ))}
            </select>
          </div>

          <div
            className={`login-status-strip ${
              grantOk ? "ok" : activeField !== "idle" || submitting ? "active" : ""
            }`}
          >
            {grantOk ? (
              <CheckCircle2 size={14} />
            ) : submitting ? (
              <Loader2 size={14} className="spin" />
            ) : (
              <Printer size={14} />
            )}
            <span>{statusText}</span>
          </div>

          {error && (
            <div
              key={errorKey}
              className="badge badge-red shake"
              style={{
                width: "100%",
                padding: "9px 12px",
                borderRadius: 8,
                marginBottom: 14,
                justifyContent: "center",
              }}
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 13 }}>
            <div className="field">
              <label>{tr(language, "login_username")}</label>
              <input
                className="input"
                required
                autoFocus
                value={username}
                onFocus={() => setActiveField("username")}
                onBlur={() => setActiveField("idle")}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin / billing / floor"
              />
            </div>

            <div className="field">
              <label>{tr(language, "login_password")}</label>
              <div style={{ position: "relative" }}>
                <input
                  className="input"
                  style={{ paddingRight: 38 }}
                  required
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onFocus={() => setActiveField("password")}
                  onBlur={() => setActiveField("idle")}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label="Toggle password visibility"
                  style={{
                    position: "absolute",
                    right: 8,
                    top: "50%",
                    transform: "translateY(-50%)",
                    border: 0,
                    background: "transparent",
                    cursor: "pointer",
                    color: "var(--text-subtle)",
                    padding: 4,
                  }}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting || grantOk}
              style={{ padding: "11px 16px", marginTop: 4 }}
            >
              {grantOk ? (
                <><CheckCircle2 size={16} /> Welcome!</>
              ) : submitting ? (
                <><Loader2 size={16} className="spin" /> Signing In...</>
              ) : (
                <><Lock size={15} /> {tr(language, "login_button")}</>
              )}
            </button>
          </form>

          <div
            style={{
              marginTop: 22,
              paddingTop: 15,
              borderTop: "1px solid var(--border)",
            }}
          >
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.05em",
                color: "var(--text-subtle)",
                marginBottom: 9,
              }}
            >
              {tr(language, "login_demo")}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
              {users
                .filter((u) => u.is_active)
                .slice(0, 3)
                .map((u) => {
                  const selected = username.toLowerCase() === u.username.toLowerCase();
                  return (
                    <button
                      key={u.id}
                      type="button"
                      className="btn login-demo-btn"
                      style={{
                        justifyContent: "space-between",
                        padding: "8px 11px",
                        fontSize: 12.5,
                        borderColor: selected ? "var(--primary)" : undefined,
                        background: selected ? "var(--primary-soft)" : undefined,
                      }}
                      onClick={() => fillDemo(u)}
                    >
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                        {u.role === "owner" ? (
                          <ShieldCheck size={14} style={{ color: "var(--primary)" }} />
                        ) : u.role === "billing_operator" ? (
                          <UserCheck size={14} style={{ color: "var(--success)" }} />
                        ) : (
                          <Wrench size={14} style={{ color: "var(--warning)" }} />
                        )}
                        <strong>{ROLE_LABELS[u.role]}</strong>
                      </span>
                      <span className="mono" style={{ color: "var(--text-subtle)" }}>
                        {u.username} / {u.password}
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
