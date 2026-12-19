import { useEffect } from "react";

export interface SuccessPopupData {
  id: string;
  title: string;
  subtitle: string;
  badge?: string;
  tone?: "success" | "indigo" | "amber";
}

interface SuccessPopupProps {
  popup: SuccessPopupData;
  onDone: () => void;
}

const CONFETTI_PIECES = [
  { x: "-76px", y: "-52px", r: "-35deg", c: "#4f46e5", d: "0ms" },
  { x: "78px", y: "-48px", r: "42deg", c: "#10b981", d: "30ms" },
  { x: "-58px", y: "-78px", r: "25deg", c: "#06b6d4", d: "50ms" },
  { x: "62px", y: "-76px", r: "-28deg", c: "#f59e0b", d: "20ms" },
  { x: "-92px", y: "6px", r: "-50deg", c: "#ec4899", d: "60ms" },
  { x: "94px", y: "10px", r: "55deg", c: "#6366f1", d: "40ms" },
  { x: "-46px", y: "58px", r: "30deg", c: "#10b981", d: "70ms" },
  { x: "50px", y: "62px", r: "-40deg", c: "#f59e0b", d: "35ms" },
  { x: "0px", y: "-86px", r: "15deg", c: "#8b5cf6", d: "10ms" },
  { x: "-84px", y: "-26px", r: "20deg", c: "#0ea5e9", d: "45ms" },
  { x: "86px", y: "-22px", r: "-20deg", c: "#22c55e", d: "55ms" },
  { x: "0px", y: "72px", r: "60deg", c: "#6366f1", d: "65ms" },
];

export function SuccessPopup({ popup, onDone }: SuccessPopupProps) {
  useEffect(() => {
    const timer = window.setTimeout(onDone, 2100);
    return () => window.clearTimeout(timer);
  }, [popup.id, onDone]);

  const tone = popup.tone ?? "success";

  return (
    <div className="success-popup-backdrop" onClick={onDone}>
      <div
        className={`success-popup-card ${tone}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="success-icon-stage">
          {CONFETTI_PIECES.map((p, idx) => (
            <span
              key={idx}
              className="confetti-dot"
              style={
                {
                  "--tx": p.x,
                  "--ty": p.y,
                  "--rot": p.r,
                  "--color": p.c,
                  "--delay": p.d,
                } as React.CSSProperties
              }
            />
          ))}
          <span className="success-ring" />
          <svg className="success-check-svg" viewBox="0 0 56 56">
            <circle className="success-circle" cx="28" cy="28" r="25" fill="none" />
            <path
              className="success-tick"
              fill="none"
              d="M16 29.5 L24.5 38 L41 20"
            />
          </svg>
        </div>

        {popup.badge && <span className={`badge ${tone === "indigo" ? "badge-indigo" : tone === "amber" ? "badge-amber" : "badge-green"}`}>{popup.badge}</span>}
        <h3>{popup.title}</h3>
        <p>{popup.subtitle}</p>
        <div className="success-timer-bar" />
      </div>
    </div>
  );
}
