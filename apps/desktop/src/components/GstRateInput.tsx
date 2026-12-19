import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

interface GstRateInputProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  style?: React.CSSProperties;
}

const GST_PRESET_RATES = [0, 0.25, 3, 5, 12, 18, 28];

/**
 * Clean editable GST % combo input (no ugly number spinners, no duplicate datalist IDs,
 * never clipped inside scrollable tables or modals):
 * - Type any custom decimal GST % directly (0–100, e.g. 1, 2.5, 6, 9, 14, 15, 20)
 * - Or click the dropdown arrow to pick a standard GST slab
 */
export function GstRateInput({ value, onChange, disabled, style }: GstRateInputProps) {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 96,
  });
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleClose(e: MouseEvent | Event) {
      if (e.type === "mousedown" && wrapRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    }
    window.addEventListener("mousedown", handleClose);
    window.addEventListener("scroll", handleClose, true);
    window.addEventListener("resize", handleClose);
    return () => {
      window.removeEventListener("mousedown", handleClose);
      window.removeEventListener("scroll", handleClose, true);
      window.removeEventListener("resize", handleClose);
    };
  }, [open]);

  function toggleMenu() {
    if (disabled) return;
    if (!open && wrapRef.current) {
      const rect = wrapRef.current.getBoundingClientRect();
      const menuHeight = GST_PRESET_RATES.length * 32 + 10;
      const spaceBelow = window.innerHeight - rect.bottom;
      setMenuPos({
        top: spaceBelow < menuHeight ? rect.top - menuHeight - 4 : rect.bottom + 4,
        left: rect.left,
        width: Math.max(96, rect.width),
      });
    }
    setOpen((v) => !v);
  }

  function handleTextChange(raw: string) {
    // Allow empty string while typing, or digits with optional single decimal point
    if (raw === "") {
      onChange("");
      return;
    }
    if (!/^\d{0,3}(\.\d{0,2})?$/.test(raw)) return;
    const num = Number(raw);
    if (Number.isFinite(num) && num <= 100) {
      onChange(raw);
    }
  }

  return (
    <div
      ref={wrapRef}
      style={{
        position: "relative",
        display: "flex",
        alignItems: "center",
        width: "100%",
        ...style,
      }}
    >
      <input
        className="input mono"
        type="text"
        inputMode="decimal"
        disabled={disabled}
        value={value}
        onChange={(e) => handleTextChange(e.target.value)}
        placeholder="0"
        title="Type any custom GST % (0–100) or click arrow for presets"
        style={{
          width: "100%",
          minWidth: 74,
          paddingRight: 38,
          textAlign: "right",
        }}
      />
      <span
        style={{
          position: "absolute",
          right: 22,
          fontSize: 11.5,
          fontWeight: 700,
          color: "var(--text-subtle)",
          pointerEvents: "none",
        }}
      >
        %
      </span>
      <button
        type="button"
        disabled={disabled}
        onClick={toggleMenu}
        aria-label="Pick GST preset"
        title="Choose standard GST %"
        style={{
          position: "absolute",
          right: 2,
          top: "50%",
          transform: "translateY(-50%)",
          width: 20,
          height: "calc(100% - 4px)",
          border: 0,
          background: "transparent",
          cursor: disabled ? "default" : "pointer",
          color: "var(--text-subtle)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 0,
          borderRadius: 4,
        }}
      >
        <ChevronDown size={13} />
      </button>
      {open && (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          style={{
            position: "fixed",
            top: menuPos.top,
            left: menuPos.left,
            width: menuPos.width,
            background: "var(--surface)",
            border: "1px solid var(--border)",
            borderRadius: 8,
            boxShadow: "var(--shadow-lg)",
            padding: 4,
            zIndex: 9999,
            display: "flex",
            flexDirection: "column",
            gap: 2,
          }}
        >
          {GST_PRESET_RATES.map((rate) => {
            const active = Number(value) === rate && value !== "";
            return (
              <button
                key={rate}
                type="button"
                onClick={() => {
                  onChange(String(rate));
                  setOpen(false);
                }}
                style={{
                  border: 0,
                  background: active ? "var(--primary-soft)" : "transparent",
                  color: active ? "var(--primary)" : "var(--text)",
                  fontWeight: active ? 700 : 500,
                  fontSize: 12.5,
                  padding: "6px 10px",
                  borderRadius: 6,
                  cursor: "pointer",
                  textAlign: "right",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {rate}%
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
