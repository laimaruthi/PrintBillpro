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

interface ThrownDot {
  id: string;
  leftPct: number;
  tx: number;
  peak: number;
  drop: number;
  delay: number;
  dur: number;
}

const HIGHLIGHTS = [
  "Offset • Digital • Flex • Packaging Costing",
  "Offline-First GST Billing + UPI QR Invoices",
  "Multi-Branch Sync + TallyPrime XML Export",
];

// Build dots seated cleanly along the U-arc (like the reference video frame)
function buildCradleDots(count: number): { cx: number; cy: number }[] {
  const n = Math.max(8, Math.min(18, count));
  const dots: { cx: number; cy: number }[] = [];
  const cxCenter = 85;
  const cyCenter = 85;
  const radius = 52;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const angle = Math.PI * (0.14 + t * 0.72); // left-bottom-right U arc
    dots.push({
      cx: cxCenter + Math.cos(angle) * radius,
      cy: cyCenter + Math.sin(angle) * radius,
    });
  }
  return dots;
}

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
  const [snapKey, setSnapKey] = useState(0);
  const [thrownDots, setThrownDots] = useState<ThrownDot[]>([]);
  const [rejectedState, setRejectedState] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState(0);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [cradleCount, setCradleCount] = useState(12);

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

  function triggerThrowOut(pwLength: number) {
    const count = Math.max(5, Math.min(14, pwLength));
    const batch: ThrownDot[] = [];
    for (let i = 0; i < count; i++) {
      const spread = (i / Math.max(1, count - 1) - 0.5) * 2; // -1..1
      batch.push({
        id: `${Date.now()}-${i}-${Math.random()}`,
        leftPct: 6 + (i / Math.max(1, count - 1)) * 70,
        tx: Math.round(spread * 185 + (Math.random() - 0.5) * 45),
        peak: -Math.round(115 + Math.random() * 80),
        drop: Math.round(170 + Math.random() * 90),
        delay: Math.round(i * 18) / 1000,
        dur: 0.9 + Math.random() * 0.25,
      });
    }
    setThrownDots(batch);
    setSnapKey((k) => k + 1);
    setRejectedState(true);
    setPassword("");
    window.setTimeout(() => setThrownDots([]), 1250);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting || grantOk) return;
    setError(null);
    setRejectedState(false);
    setSubmitting(true);

    const typedLen = password.length;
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
        triggerThrowOut(typedLen);
        return;
      }
      if (!u.is_active) {
        setSubmitting(false);
        setError(tr(language, "err_user_disabled"));
        setErrorKey((k) => k + 1);
        triggerThrowOut(typedLen);
        return;
      }
      setCradleCount(Math.max(10, Math.min(18, typedLen + 4)));
      setGrantOk(true);
      window.setTimeout(() => onLogin(u), 1350);
    }, 360);
  }

  function fillDemo(user: LocalUser) {
    setUsername(user.username);
    setPassword(user.password);
    setError(null);
    setRejectedState(false);
  }

  // Elastic hammock curve under password input
  const pwSag = rejectedState
    ? 0
    : Math.min(13, password.length * 1.15);
  const elasticStroke = rejectedState
    ? "#f87171"
    : password.length >= 6
      ? "#22c55e"
      : activeField === "password"
        ? "#6366f1"
        : "#cbd5e1";

  const statusText = grantOk
    ? "Access Granted — Launching Workspace"
    : submitting
      ? "Verifying Press Credentials..."
      : rejectedState
        ? "Thrown out — wrong credentials"
        : activeField === "password"
          ? "Elastic Auth Guard Active"
          : activeField === "username"
            ? "Entering Staff / Admin Account"
            : "Press Billing Engine Ready";

  const cradleDots = buildCradleDots(cradleCount);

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

        {/* Right Interactive Login Form with Elastic Slingshot & Checkmark Morph */}
        <section className="login-form-panel" style={{ position: "relative", overflow: "visible" }}>
          {grantOk ? (
            <div className="login-success-stage">
              <div className="login-arc-box">
                <svg className="login-arc-svg" viewBox="0 0 170 170">
                  <path
                    className="arc-u-path"
                    d="M 25 85 A 60 60 0 0 0 145 85"
                  />
                  <circle className="arc-circle-ring" cx="85" cy="85" r="60" />
                  <path className="arc-check-path" d="M 59 87 L 77 105 L 113 67" />
                  {cradleDots.map((d, i) => (
                    <circle
                      key={i}
                      className="arc-cradle-dot"
                      cx={d.cx}
                      cy={d.cy}
                      r="3.4"
                      style={{ fill: "#0f172a" }}
                    />
                  ))}
                </svg>
              </div>
              <button type="button" className="btn login-lime-btn" style={{ width: "100%", maxWidth: 320, padding: "12px 18px" }}>
                <CheckCircle2 size={17} /> Signed in — Opening Workspace
              </button>
            </div>
          ) : (
            <>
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
                  rejectedState ? "shake" : activeField !== "idle" || submitting ? "active" : ""
                }`}
                style={rejectedState ? { borderColor: "#fda4af", color: "#be123c", background: "#fff1f2" } : undefined}
              >
                {submitting ? (
                  <Loader2 size={14} className="spin" />
                ) : (
                  <Printer size={14} />
                )}
                <span>{statusText}</span>
              </div>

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
                    onChange={(e) => { setUsername(e.target.value); setRejectedState(false); setError(null); }}
                    placeholder="admin / billing / floor"
                  />
                </div>

                <div className="field">
                  <label>{tr(language, "login_password")}</label>
                  <div className="pw-elastic-wrap">
                    <input
                      className="input pw-elastic-input"
                      style={{
                        paddingRight: 38,
                        borderColor: rejectedState ? "#f87171" : password.length >= 6 ? "#22c55e" : undefined,
                      }}
                      required
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onFocus={() => setActiveField("password")}
                      onBlur={() => setActiveField("idle")}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setRejectedState(false);
                        setError(null);
                      }}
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
                        zIndex: 3,
                      }}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>

                    {/* Elastic bending bottom string */}
                    <svg
                      className="pw-elastic-svg"
                      viewBox="0 0 360 22"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      <path
                        key={snapKey}
                        className={`pw-elastic-path ${snapKey > 0 && rejectedState ? "snap" : ""}`}
                        stroke={elasticStroke}
                        d={`M 2 6 Q 180 ${6 + pwSag * 1.45} 358 6`}
                      />
                    </svg>

                    {/* Thrown-out password bullet dots */}
                    {thrownDots.length > 0 && (
                      <div className="pw-thrown-layer" aria-hidden="true">
                        {thrownDots.map((d) => (
                          <span
                            key={d.id}
                            className="pw-thrown-dot"
                            style={
                              {
                                left: `${d.leftPct}%`,
                                top: "40%",
                                background: "#0f172a",
                                "--tx": `${d.tx}px`,
                                "--peak": `${d.peak}px`,
                                "--drop": `${d.drop}px`,
                                "--delay": `${d.delay}s`,
                                "--dur": `${d.dur}s`,
                              } as React.CSSProperties
                            }
                          />
                        ))}
                      </div>
                    )}
                  </div>

                  <div
                    key={errorKey}
                    className={`pw-hint-line ${error ? "bad shake" : password.length >= 6 ? "ok" : "idle"}`}
                  >
                    {error
                      ? `Thrown out: ${error}`
                      : password.length >= 6
                        ? "Ready — elastic guard armed."
                        : password.length > 0
                          ? "Keep typing password..."
                          : "Wrong password gets tossed out!"}
                  </div>
                </div>

                <button
                  type="submit"
                  className="btn login-lime-btn"
                  disabled={submitting}
                  style={{ padding: "11px 16px", marginTop: 2 }}
                >
                  {submitting ? (
                    <><Loader2 size={16} className="spin" /> Signing In...</>
                  ) : (
                    <><Lock size={15} /> {tr(language, "login_button")}</>
                  )}
                </button>
              </form>

              <div
                style={{
                  marginTop: 20,
                  paddingTop: 14,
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
                    marginBottom: 8,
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
            </>
          )}
        </section>
      </div>
    </div>
  );
}
