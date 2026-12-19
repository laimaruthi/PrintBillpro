import { useEffect } from "react";
import { AlertTriangle, X } from "lucide-react";

export interface ConfirmDialogData {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "warning" | "primary";
  onConfirm: () => void;
}

interface ConfirmDialogProps {
  dialog: ConfirmDialogData;
  onClose: () => void;
}

export function ConfirmDialog({ dialog, onClose }: ConfirmDialogProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const tone = dialog.tone ?? "danger";

  return (
    <div className="modal-backdrop" style={{ alignItems: "center", zIndex: 100 }} onClick={onClose}>
      <div
        className="modal"
        style={{ maxWidth: 430, textAlign: "center" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            padding: "12px 14px 0",
          }}
        >
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Close">
            <X size={14} />
          </button>
        </div>

        <div
          className="modal-body"
          style={{ alignItems: "center", paddingTop: 4, paddingBottom: 22, gap: 10 }}
        >
          <div
            className={`confirm-icon-circle ${tone}`}
          >
            <AlertTriangle size={26} />
          </div>
          <h3 style={{ margin: "4px 0 0", fontSize: 18, fontWeight: 800, letterSpacing: "-0.02em" }}>
            {dialog.title}
          </h3>
          <p style={{ margin: 0, fontSize: 13.5, color: "var(--text-muted)", lineHeight: 1.5, maxWidth: 340 }}>
            {dialog.message}
          </p>
        </div>

        <div className="modal-footer" style={{ justifyContent: "center", gap: 12 }}>
          <button type="button" className="btn" style={{ minWidth: 112 }} onClick={onClose}>
            {dialog.cancelLabel ?? "Cancel"}
          </button>
          <button
            type="button"
            className={`btn ${
              tone === "danger"
                ? "btn-danger-solid"
                : tone === "primary"
                  ? "btn-primary"
                  : ""
            }`}
            style={{ minWidth: 128 }}
            onClick={() => {
              dialog.onConfirm();
              onClose();
            }}
          >
            {dialog.confirmLabel ?? "Confirm"}
          </button>
        </div>
      </div>
    </div>
  );
}
