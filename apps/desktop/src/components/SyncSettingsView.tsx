import { useState } from "react";
import { isValidGstin, type PrintJobType } from "@press-billing/core";
import {
  Activity,
  Bell,
  Building2,
  CloudOff,
  CloudUpload,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  GitBranch,
  KeyRound,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  Trash2,
  Upload,
  UserPlus,
  Users,
  Wifi,
  X,
} from "lucide-react";
import { SearchInput } from "./SearchInput";
import { formatDateTime, newUuid, STATE_OPTIONS } from "../store/format";
import { ROLE_LABELS } from "../store/helpers";
import { tr } from "../store/i18n";
import {
  getDaysRemaining,
  getLocalDeviceId,
  PLAN_META,
  verifyActivationKey,
  type ActivatedLicense,
} from "../store/license";
import { playSoftBeep, sendDesktopNotification } from "../store/notifications";
import { ConfirmDialog, type ConfirmDialogData } from "./ConfirmDialog";
import { downloadJsonBackup, parseJsonBackup } from "../store/storage";
import {
  APP_VERSION,
  checkGitHubRelease,
  loadUpdaterSettings,
  saveUpdaterSettings,
  type UpdateCheckResult,
  type UpdaterSettings,
} from "../store/updater";
import type {
  AppRole,
  AutoBackupSettings,
  BankDetails,
  InvoiceBranding,
  InvoiceTheme,
  LocalBranch,
  LocalState,
  LocalUser,
  NotificationSettings,
} from "../store/types";

const BRAND_COLORS = ["#4f46e5", "#0284c7", "#059669", "#dc2626", "#d97706", "#0f172a"];
const THEME_CARDS: { id: InvoiceTheme; title: string; desc: string }[] = [
  { id: "classic", title: "Classic", desc: "Bordered traditional GST grid" },
  { id: "modern", title: "Modern", desc: "Bold colored banner header" },
  { id: "minimal", title: "Minimal", desc: "Clean airy monochrome lines" },
  { id: "accent", title: "Color Accent", desc: "Left stripe & tinted boxes" },
];

interface SyncSettingsViewProps {
  state: LocalState;
  currentUserId: string;
  onToggleOnline: () => void;
  onSyncNow: () => void;
  onUpdateCompany: (patch: {
    legal_name: string;
    gstin: string | null;
    state_code: string;
    phone: string | null;
    address: string | null;
    enabled_job_types: PrintJobType[];
    bankDetails: BankDetails;
  }) => void;
  onUpdateNotificationSettings: (settings: NotificationSettings) => void;
  onUpdateBranding: (branding: InvoiceBranding) => void;
  onActivateLicense: (license: ActivatedLicense) => void;
  onTestNotification: () => void;
  onAddBranch: (branch: LocalBranch) => void;
  onUpdateBranch: (branch: LocalBranch) => void;
  onDeleteBranch: (branchId: string) => void;
  onAddUser: (user: LocalUser) => void;
  onUpdateUser: (user: LocalUser) => void;
  onToggleUserActive: (userId: string) => void;
  onDeleteUser: (userId: string) => void;
  onRestoreBackup: (restored: LocalState) => void;
  onUpdateAutoBackup: (settings: AutoBackupSettings) => void;
  onResetDemo: () => void;
}

const ALL_JOB_TYPES: { id: PrintJobType; label: string }[] = [
  { id: "offset", label: "Offset Printing" },
  { id: "digital", label: "Digital Printing" },
  { id: "flex", label: "Flex / Banner / Vinyl (sq.ft.)" },
  { id: "packaging", label: "Screen / Packaging / Labels" },
  { id: "custom", label: "Custom Item / Service" },
];

export function SyncSettingsView({
  state,
  currentUserId,
  onToggleOnline,
  onSyncNow,
  onUpdateCompany,
  onUpdateNotificationSettings,
  onUpdateBranding,
  onActivateLicense,
  onTestNotification,
  onAddBranch,
  onUpdateBranch,
  onDeleteBranch,
  onAddUser,
  onUpdateUser,
  onToggleUserActive,
  onDeleteUser,
  onRestoreBackup,
  onUpdateAutoBackup,
  onResetDemo,
}: SyncSettingsViewProps) {
  const notif = state.notificationSettings;
  const [activeTab, setActiveTab] = useState<
    "sync" | "company" | "notifications" | "branches" | "staff" | "license" | "updates" | "audit"
  >("sync");
  const [updaterSettings, setUpdaterSettings] = useState<UpdaterSettings>(() => loadUpdaterSettings());
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);
  const [auditSearch, setAuditSearch] = useState("");
  const [keyInput, setKeyInput] = useState("");
  const [keyError, setKeyError] = useState<string | null>(null);
  const [verifyingKey, setVerifyingKey] = useState(false);
  const deviceHwId = getLocalDeviceId();
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogData | null>(null);
  const [showAddBranchModal, setShowAddBranchModal] = useState(false);
  const [editingBranch, setEditingBranch] = useState<LocalBranch | null>(null);
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState<LocalUser | null>(null);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [brCode, setBrCode] = useState("");
  const [brName, setBrName] = useState("");
  const [brCity, setBrCity] = useState("");
  const [brState, setBrState] = useState(state.company.state_code);
  const [brGstin, setBrGstin] = useState(state.company.gstin ?? "");
  const [newUserBranchId, setNewUserBranchId] = useState(state.branches[0]?.id ?? "");

  function patchNotif(patch: Partial<NotificationSettings>) {
    onUpdateNotificationSettings({ ...notif, ...patch });
  }

  async function toggleDesktopPush(enabled: boolean) {
    if (enabled && typeof window !== "undefined" && "Notification" in window) {
      if (Notification.permission === "default") {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") {
          patchNotif({ desktopPushEnabled: false });
          return;
        }
      }
      if (Notification.permission === "granted") {
        sendDesktopNotification("PrintBill Pro", "Desktop alerts enabled for job dates & billing.");
      }
    }
    patchNotif({ desktopPushEnabled: enabled });
  }
  const [newFullName, setNewFullName] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<AppRole>("billing_operator");
  const [userError, setUserError] = useState<string | null>(null);
  const [legalName, setLegalName] = useState(state.company.legal_name);
  const [gstin, setGstin] = useState(state.company.gstin ?? "");
  const [stateCode, setStateCode] = useState(state.company.state_code);
  const [phone, setPhone] = useState(state.company.phone ?? "");
  const [address, setAddress] = useState(state.company.address ?? "");
  const [bankName, setBankName] = useState(state.bankDetails.bank_name);
  const [accNo, setAccNo] = useState(state.bankDetails.account_number);
  const [ifsc, setIfsc] = useState(state.bankDetails.ifsc);
  const [upiId, setUpiId] = useState(state.bankDetails.upi_id);
  const [jobTypes, setJobTypes] = useState<PrintJobType[]>(
    state.company.enabled_job_types as PrintJobType[],
  );
  const [error, setError] = useState<string | null>(null);

  const pendingCount = state.outbox.filter((m) => m.status === "pending").length;

  function toggleJobType(id: PrintJobType) {
    setJobTypes((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev;
        return prev.filter((x) => x !== id);
      }
      return [...prev, id];
    });
  }

  function handleSaveCompany(e: React.FormEvent) {
    e.preventDefault();
    const normalized = gstin.trim().toUpperCase();
    if (normalized && !isValidGstin(normalized)) {
      setError(tr(state.language, "err_invalid_gstin"));
      return;
    }
    setError(null);
    onUpdateCompany({
      legal_name: legalName.trim() || state.company.legal_name,
      gstin: normalized || null,
      state_code: stateCode,
      phone: phone.trim() || null,
      address: address.trim() || null,
      enabled_job_types: jobTypes,
      bankDetails: {
        ...state.bankDetails,
        bank_name: bankName.trim(),
        account_number: accNo.trim(),
        ifsc: ifsc.trim().toUpperCase(),
        upi_id: upiId.trim(),
      },
    });
  }

  return (
    <>
      <div className="card" style={{ padding: "10px 14px" }}>
        <div className="tabs">
          <button type="button" className={`tab ${activeTab === "sync" ? "active" : ""}`} onClick={() => setActiveTab("sync")}>
            <CloudUpload size={14} style={{ marginRight: 6, verticalAlign: -2 }} />
            Cloud Sync {pendingCount > 0 ? `(${pendingCount})` : ""}
          </button>
          <button type="button" className={`tab ${activeTab === "company" ? "active" : ""}`} onClick={() => setActiveTab("company")}>
            <Building2 size={14} style={{ marginRight: 6, verticalAlign: -2 }} />
            Company & GST
          </button>
          <button type="button" className={`tab ${activeTab === "notifications" ? "active" : ""}`} onClick={() => setActiveTab("notifications")}>
            <Bell size={14} style={{ marginRight: 6, verticalAlign: -2 }} />
            Notifications
          </button>
          <button type="button" className={`tab ${activeTab === "branches" ? "active" : ""}`} onClick={() => setActiveTab("branches")}>
            <GitBranch size={14} style={{ marginRight: 6, verticalAlign: -2 }} />
            Branches ({state.branches.length})
          </button>
          <button type="button" className={`tab ${activeTab === "staff" ? "active" : ""}`} onClick={() => setActiveTab("staff")}>
            <Users size={14} style={{ marginRight: 6, verticalAlign: -2 }} />
            Staff & Roles ({state.users.length})
          </button>
          <button type="button" className={`tab ${activeTab === "license" ? "active" : ""}`} onClick={() => setActiveTab("license")}>
            <KeyRound size={14} style={{ marginRight: 6, verticalAlign: -2 }} />
            License ({state.license.plan.toUpperCase()})
          </button>
          <button type="button" className={`tab ${activeTab === "updates" ? "active" : ""}`} onClick={() => setActiveTab("updates")}>
            <Download size={14} style={{ marginRight: 6, verticalAlign: -2 }} />
            Updates (v{APP_VERSION})
          </button>
          <button type="button" className={`tab ${activeTab === "audit" ? "active" : ""}`} onClick={() => setActiveTab("audit")}>
            <Shield size={14} style={{ marginRight: 6, verticalAlign: -2 }} />
            Audit Log ({state.auditLogs.length})
          </button>
        </div>
      </div>

      {activeTab === "sync" && (
      <div key="tab-sync" className="view-enter">
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h2>Offline / Cloud Sync Control</h2>
            <span
              className={`badge ${state.simulatedOnline ? "badge-green" : "badge-red"}`}
            >
              {state.simulatedOnline ? "Online Mode" : "Offline Mode"}
            </span>
          </div>
          <div className="summary-box" style={{ marginBottom: 14 }}>
            <div className="summary-row">
              <span>Terminal / Device</span>
              <strong className="mono">
                {state.device.device_name} ({state.branchCode}/{state.device.device_code})
              </strong>
            </div>
            <div className="summary-row">
              <span>Last Server Cursor</span>
              <strong className="mono">#{state.lastServerSeq}</strong>
            </div>
            <div className="summary-row">
              <span>Last Synced At</span>
              <strong>{state.lastSyncedAt ? formatDateTime(state.lastSyncedAt) : "Never"}</strong>
            </div>
            <div className="summary-row">
              <span>Pending Outbox Changes</span>
              <strong>{pendingCount}</strong>
            </div>
          </div>
          <div className="toolbar">
            <button className="btn" onClick={onToggleOnline}>
              {state.simulatedOnline ? <CloudOff size={15} /> : <Wifi size={15} />}
              {state.simulatedOnline ? "Simulate Offline" : "Go Back Online"}
            </button>
            <button
              className="btn btn-primary"
              disabled={!state.simulatedOnline || pendingCount === 0}
              onClick={onSyncNow}
            >
              <RefreshCw size={15} /> Sync Now ({pendingCount})
            </button>
          </div>
          <p className="field-hint" style={{ marginTop: 12 }}>
            Try clicking <strong>Simulate Offline</strong>, create an invoice or customer, and watch it queue cleanly below. Then go back online and hit <strong>Sync Now</strong>.
          </p>
        </div>

        <div className="card">
          <div className="card-header">
            <h2>Local Backups & Storage</h2>
            <CloudUpload size={18} style={{ color: "var(--primary)" }} />
          </div>
          <div className="summary-box" style={{ marginBottom: 14 }}>
            <div className="summary-row">
              <span>Storage Engine (Preview)</span>
              <strong>Local Persistence (SQLite-ready)</strong>
            </div>
            <div className="summary-row">
              <span>Cloud Storage Used</span>
              <strong>
                {(state.company.storage_used_bytes / 1_048_576).toFixed(1)} MB / 5.0 GB
              </strong>
            </div>
            <div className="summary-row" style={{ alignItems: "flex-start" }}>
              <span style={{ flexShrink: 0 }}>Tenant ID</span>
              <span className="mono-wrap" style={{ textAlign: "right" }}>
                {state.company.id}
              </span>
            </div>
          </div>
          {restoreError && (
            <div className="badge badge-red" style={{ marginBottom: 10, padding: "8px 12px", borderRadius: 8, width: "100%", whiteSpace: "normal" }}>
              {restoreError}
            </div>
          )}
          <div className="toolbar">
            <button className="btn btn-primary" onClick={() => {
              downloadJsonBackup(state);
              onUpdateAutoBackup({ ...state.autoBackupSettings, lastBackupAt: new Date().toISOString() });
            }}>
              <Download size={15} /> Download JSON Backup
            </button>
            <label className="btn" style={{ cursor: "pointer" }}>
              <Upload size={15} /> Restore Backup
              <input
                type="file"
                accept="application/json,.json"
                style={{ display: "none" }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    const res = parseJsonBackup(String(reader.result));
                    if (!res.ok) {
                      setRestoreError(res.error);
                      return;
                    }
                    setRestoreError(null);
                    setConfirmDialog({
                      title: "Restore JSON Backup?",
                      message: `Restore backup from "${file.name}" (${res.state.customers.length} customers, ${res.state.invoices.length} invoices, ${res.state.jobs.length} jobs)? Current local data will be replaced.`,
                      confirmLabel: "Restore Now",
                      tone: "warning",
                      onConfirm: () => onRestoreBackup(res.state),
                    });
                  };
                  reader.readAsText(file);
                  e.target.value = "";
                }}
              />
            </label>
            <button
              className="btn btn-danger"
              onClick={() =>
                setConfirmDialog({
                  title: "Reset Demo Data?",
                  message:
                    "This replaces local demo records with the clean HO & Thane starter dataset. Download a JSON backup first if you want to keep changes.",
                  confirmLabel: "Reset Data",
                  tone: "danger",
                  onConfirm: onResetDemo,
                })
              }
            >
              <RotateCcw size={15} /> Reset Demo Data
            </button>
          </div>
          <div
            style={{
              marginTop: 14,
              paddingTop: 12,
              borderTop: "1px dashed var(--border-strong)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              flexWrap: "wrap",
            }}
          >
            <div>
              <strong style={{ fontSize: 13 }}>Scheduled Auto-Backup</strong>
              <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                {state.autoBackupSettings.lastBackupAt
                  ? `Last backup: ${formatDateTime(state.autoBackupSettings.lastBackupAt)}`
                  : "No backup recorded yet"}
              </div>
            </div>
            <div className="toolbar" style={{ gap: 8 }}>
              <select
                className="select"
                style={{ width: 112, padding: "5px 8px", fontSize: 12 }}
                disabled={!state.autoBackupSettings.enabled}
                value={state.autoBackupSettings.frequency}
                onChange={(e) =>
                  onUpdateAutoBackup({
                    ...state.autoBackupSettings,
                    frequency: e.target.value as AutoBackupSettings["frequency"],
                  })
                }
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
              </select>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={state.autoBackupSettings.enabled}
                  onChange={(e) =>
                    onUpdateAutoBackup({
                      ...state.autoBackupSettings,
                      enabled: e.target.checked,
                    })
                  }
                />
                Enable
              </label>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2>Outbox Sync Queue (Audit Log)</h2>
          <span className="badge badge-slate">{state.outbox.length} total mutations</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Entity</th>
                <th>Action</th>
                <th>Summary</th>
                <th>Status</th>
                <th>Synced At</th>
              </tr>
            </thead>
            <tbody>
              {state.outbox.length === 0 ? (
                <tr>
                  <td colSpan={6} className="empty-state">
                    Outbox is empty. Create a customer, job card, GST invoice, or payment to see sync mutations queued here.
                  </td>
                </tr>
              ) : (
                state.outbox.map((m) => (
                  <tr key={m.mutation_id}>
                    <td>{formatDateTime(m.client_timestamp)}</td>
                    <td className="mono">{m.entity_type}</td>
                    <td>{m.operation}</td>
                    <td>{m.summary}</td>
                    <td>
                      <span
                        className={`badge ${
                          m.status === "synced" ? "badge-green" : "badge-amber"
                        }`}
                      >
                        {m.status}
                      </span>
                    </td>
                    <td>{m.synced_at ? formatDateTime(m.synced_at) : "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      </div>
      )}

      {activeTab === "company" && (
      <form key="tab-company" className="card view-enter" onSubmit={handleSaveCompany}>
        <div className="card-header">
          <h2>Company GST Profile & Enabled Printing Modules</h2>
          <button type="submit" className="btn btn-primary btn-sm">
            Save Settings
          </button>
        </div>
        {error && (
          <div className="badge badge-red" style={{ marginBottom: 12, padding: "8px 12px" }}>
            {error}
          </div>
        )}
        <div className="form-grid">
          <div className="field">
            <label>Legal Business Name</label>
            <input
              className="input"
              value={legalName}
              onChange={(e) => setLegalName(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Company GSTIN</label>
            <input
              className="input mono"
              maxLength={15}
              value={gstin}
              onChange={(e) => setGstin(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Home State (determines CGST/SGST vs. IGST)</label>
            <select
              className="select"
              value={stateCode}
              onChange={(e) => setStateCode(e.target.value)}
            >
              {STATE_OPTIONS.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Phone</label>
            <input
              className="input"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          <div className="field span-2">
            <label>Registered Address</label>
            <input
              className="input"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Bank Name (Printed on GST Invoice)</label>
            <input className="input" value={bankName} onChange={(e) => setBankName(e.target.value)} />
          </div>
          <div className="field">
            <label>UPI ID (Generates Scannable QR Code)</label>
            <input className="input mono" value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="press@upi" />
          </div>
          <div className="field">
            <label>Bank Account Number</label>
            <input className="input mono" value={accNo} onChange={(e) => setAccNo(e.target.value)} />
          </div>
          <div className="field">
            <label>IFSC Code</label>
            <input className="input mono" value={ifsc} onChange={(e) => setIfsc(e.target.value)} />
          </div>
          <div className="field span-2">
            <label>Enabled Press Job Templates</label>
            <div className="toolbar" style={{ marginTop: 4 }}>
              {ALL_JOB_TYPES.map((jt) => {
                const active = jobTypes.includes(jt.id);
                return (
                  <button
                    key={jt.id}
                    type="button"
                    className={`btn btn-sm ${active ? "btn-primary" : ""}`}
                    onClick={() => toggleJobType(jt.id)}
                  >
                    {jt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="field span-2" style={{ borderTop: "1px solid var(--border)", paddingTop: 14, marginTop: 4 }}>
            <label>Invoice Theme, Accent Color & Company Logo</label>
            <div className="grid-4" style={{ marginTop: 6, gap: 10 }}>
              {THEME_CARDS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="btn"
                  style={{
                    flexDirection: "column",
                    alignItems: "flex-start",
                    padding: "10px 12px",
                    textAlign: "left",
                    borderColor: state.invoiceBranding.theme === t.id ? state.invoiceBranding.accentColor : undefined,
                    background: state.invoiceBranding.theme === t.id ? "var(--primary-soft)" : undefined,
                  }}
                  onClick={() => onUpdateBranding({ ...state.invoiceBranding, theme: t.id })}
                >
                  <strong>{t.title}</strong>
                  <span style={{ fontSize: 11, fontWeight: 500, color: "var(--text-subtle)", whiteSpace: "normal" }}>
                    {t.desc}
                  </span>
                </button>
              ))}
            </div>
            <div className="toolbar" style={{ marginTop: 12, gap: 12 }}>
              <div className="toolbar" style={{ gap: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)" }}>Color:</span>
                {BRAND_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    className={`color-swatch ${state.invoiceBranding.accentColor === hex ? "active" : ""}`}
                    style={{ background: hex }}
                    onClick={() => onUpdateBranding({ ...state.invoiceBranding, accentColor: hex })}
                  />
                ))}
                <input
                  type="color"
                  value={state.invoiceBranding.accentColor}
                  onChange={(e) => onUpdateBranding({ ...state.invoiceBranding, accentColor: e.target.value })}
                  style={{ width: 28, height: 26, border: 0, padding: 0, background: "transparent", cursor: "pointer" }}
                />
              </div>
              <label className="btn btn-sm" style={{ cursor: "pointer" }}>
                <Upload size={14} /> Upload Custom Logo
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/svg+xml,image/webp"
                  style={{ display: "none" }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () =>
                      onUpdateBranding({
                        ...state.invoiceBranding,
                        logoDataUrl: String(reader.result),
                        showLogo: true,
                      });
                    reader.readAsDataURL(file);
                    e.target.value = "";
                  }}
                />
              </label>
              {state.invoiceBranding.logoDataUrl && (
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() => onUpdateBranding({ ...state.invoiceBranding, logoDataUrl: null })}
                >
                  Remove Logo
                </button>
              )}
              <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={state.invoiceBranding.showLogo}
                  onChange={(e) => onUpdateBranding({ ...state.invoiceBranding, showLogo: e.target.checked })}
                />
                Show logo on bill
              </label>
            </div>
            <div className="toolbar" style={{ marginTop: 12, gap: 10 }}>
              <label className="btn btn-sm" style={{ cursor: "pointer" }}>
                <Upload size={14} /> Upload Signature
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  style={{ display: "none" }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () =>
                      onUpdateBranding({
                        ...state.invoiceBranding,
                        signatureDataUrl: String(reader.result),
                      });
                    reader.readAsDataURL(file);
                    e.target.value = "";
                  }}
                />
              </label>
              {state.invoiceBranding.signatureDataUrl && (
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() => onUpdateBranding({ ...state.invoiceBranding, signatureDataUrl: null })}
                >
                  Remove Signature
                </button>
              )}
              <label className="btn btn-sm" style={{ cursor: "pointer" }}>
                <Upload size={14} /> Upload Company Stamp / Seal
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  style={{ display: "none" }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () =>
                      onUpdateBranding({
                        ...state.invoiceBranding,
                        stampDataUrl: String(reader.result),
                      });
                    reader.readAsDataURL(file);
                    e.target.value = "";
                  }}
                />
              </label>
              {state.invoiceBranding.stampDataUrl && (
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() => onUpdateBranding({ ...state.invoiceBranding, stampDataUrl: null })}
                >
                  Remove Stamp
                </button>
              )}
            </div>
            {(state.invoiceBranding.signatureDataUrl || state.invoiceBranding.stampDataUrl) && (
              <div className="toolbar" style={{ marginTop: 10, gap: 16 }}>
                {state.invoiceBranding.signatureDataUrl && (
                  <div style={{ fontSize: 11.5, color: "var(--text-subtle)" }}>
                    <div>Signature Preview</div>
                    <img src={state.invoiceBranding.signatureDataUrl} alt="Signature" style={{ maxHeight: 42, marginTop: 4, border: "1px solid var(--border)", borderRadius: 4, padding: 2, background: "#fff" }} />
                  </div>
                )}
                {state.invoiceBranding.stampDataUrl && (
                  <div style={{ fontSize: 11.5, color: "var(--text-subtle)" }}>
                    <div>Stamp / Seal Preview</div>
                    <img src={state.invoiceBranding.stampDataUrl} alt="Stamp" style={{ maxHeight: 48, marginTop: 4, border: "1px solid var(--border)", borderRadius: 4, padding: 2, background: "#fff" }} />
                  </div>
                )}
              </div>
            )}
            <div className="form-grid" style={{ marginTop: 12 }}>
              <div className="field">
                <label>LUT / Bond Number (For Zero-Rated Exports)</label>
                <input
                  className="input mono"
                  placeholder="e.g. AD270426123456K"
                  value={state.invoiceBranding.lutNumber ?? ""}
                  onChange={(e) => onUpdateBranding({ ...state.invoiceBranding, lutNumber: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Default Invoice Terms & Conditions</label>
                <input
                  className="input"
                  placeholder="Goods once printed cannot be returned..."
                  value={state.invoiceBranding.defaultTerms ?? ""}
                  onChange={(e) => onUpdateBranding({ ...state.invoiceBranding, defaultTerms: e.target.value })}
                />
              </div>
            </div>
          </div>
        </div>
      </form>
      )}

      {activeTab === "notifications" && (
      <div key="tab-notifications" className="card view-enter">
        <div className="card-header">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Bell size={18} style={{ color: "var(--primary)" }} />
            <div>
              <h2>Notification Settings (Job Due Dates & Alerts)</h2>
              <div style={{ fontSize: 12.5, color: "var(--text-subtle)", marginTop: 2 }}>
                Control reminders for job delivery dates, overdue orders, low paper stock, unpaid bills, and cloud sync.
              </div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              if (notif.soundEnabled) playSoftBeep();
              if (notif.desktopPushEnabled) {
                sendDesktopNotification("PrintBill Pro Test Alert", "Job due date & alert reminders are working.");
              }
              onTestNotification();
            }}
          >
            <Bell size={14} /> Send Test Alert
          </button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="toggle-row">
            <div>
              <strong>Job Due Date Reminder</strong>
              <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                Alert before a press job card reaches its due date
              </div>
            </div>
            <div className="toolbar" style={{ gap: 10 }}>
              <select
                className="select"
                style={{ width: 145, padding: "5px 8px", fontSize: 12.5 }}
                disabled={!notif.jobDueEnabled}
                value={String(notif.jobDueDaysBefore)}
                onChange={(e) => patchNotif({ jobDueDaysBefore: Number(e.target.value) })}
              >
                <option value="1">1 day before</option>
                <option value="2">2 days before</option>
                <option value="3">3 days before</option>
                <option value="5">5 days before</option>
                <option value="7">7 days before</option>
              </select>
              <input
                type="checkbox"
                checked={notif.jobDueEnabled}
                onChange={(e) => patchNotif({ jobDueEnabled: e.target.checked })}
              />
            </div>
          </div>

          <div className="toggle-row">
            <div>
              <strong>Overdue Job Alerts</strong>
              <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                Highlight jobs that passed their due date and are not yet delivered
              </div>
            </div>
            <input
              type="checkbox"
              checked={notif.overdueJobEnabled}
              onChange={(e) => patchNotif({ overdueJobEnabled: e.target.checked })}
            />
          </div>

          <div className="toggle-row">
            <div>
              <strong>Low Paper / Material Stock Alerts</strong>
              <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                Notify when paper sheets, flex rolls, or CTP plates drop to reorder level
              </div>
            </div>
            <input
              type="checkbox"
              checked={notif.lowStockEnabled}
              onChange={(e) => patchNotif({ lowStockEnabled: e.target.checked })}
            />
          </div>

          <div className="toggle-row">
            <div>
              <strong>Overdue Invoice Payment Reminder</strong>
              <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                Alert when finalized GST bills remain unpaid past credit days
              </div>
            </div>
            <div className="toolbar" style={{ gap: 10 }}>
              <select
                className="select"
                style={{ width: 135, padding: "5px 8px", fontSize: 12.5 }}
                disabled={!notif.overduePaymentEnabled}
                value={String(notif.overduePaymentDays)}
                onChange={(e) => patchNotif({ overduePaymentDays: Number(e.target.value) })}
              >
                <option value="7">After 7 days</option>
                <option value="15">After 15 days</option>
                <option value="30">After 30 days</option>
                <option value="45">After 45 days</option>
              </select>
              <input
                type="checkbox"
                checked={notif.overduePaymentEnabled}
                onChange={(e) => patchNotif({ overduePaymentEnabled: e.target.checked })}
              />
            </div>
          </div>

          <div className="toggle-row">
            <div>
              <strong>Offline Unsynced Queue Alert</strong>
              <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                Remind staff when offline changes are waiting to sync to cloud
              </div>
            </div>
            <div className="toolbar" style={{ gap: 10 }}>
              <select
                className="select"
                style={{ width: 135, padding: "5px 8px", fontSize: 12.5 }}
                disabled={!notif.syncPendingEnabled}
                value={String(notif.syncPendingThreshold)}
                onChange={(e) => patchNotif({ syncPendingThreshold: Number(e.target.value) })}
              >
                <option value="1">1+ pending</option>
                <option value="5">5+ pending</option>
                <option value="10">10+ pending</option>
              </select>
              <input
                type="checkbox"
                checked={notif.syncPendingEnabled}
                onChange={(e) => patchNotif({ syncPendingEnabled: e.target.checked })}
              />
            </div>
          </div>

          <div className="toggle-row">
            <div>
              <strong>Windows / Browser Desktop Notifications & Sound</strong>
              <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                Pop up OS desktop alerts and play a gentle chime on reminders
              </div>
            </div>
            <div className="toolbar" style={{ gap: 16 }}>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={notif.soundEnabled}
                  onChange={(e) => patchNotif({ soundEnabled: e.target.checked })}
                />
                Sound
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={notif.desktopPushEnabled}
                  onChange={(e) => void toggleDesktopPush(e.target.checked)}
                />
                Desktop Pop-up
              </label>
            </div>
          </div>
        </div>
      </div>
      )}

      {activeTab === "branches" && (
      <div key="tab-branches" className="card view-enter">
        <div className="card-header">
          <div>
            <h2>Branches & GSTIN Setup (Multi-Branch)</h2>
            <div style={{ fontSize: 12.5, color: "var(--text-subtle)", marginTop: 2 }}>
              Same state branches share one GSTIN; different state branches can have their own GSTIN.
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setEditingBranch(null);
              setBrCode("");
              setBrName("");
              setBrCity("");
              setBrState(state.company.state_code);
              setBrGstin(state.company.gstin ?? "");
              setShowAddBranchModal(true);
            }}
          >
            <Plus size={15} /> Add Branch
          </button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Code</th><th>Branch Name</th><th>City</th><th>State</th><th>GSTIN</th><th>Action</th></tr>
            </thead>
            <tbody>
              {state.branches.map((b) => {
                const recordCount =
                  state.invoices.filter((i) => i.branch_id === b.id).length +
                  state.jobs.filter((j) => j.branch_id === b.id).length +
                  state.materials.filter((m) => m.branch_id === b.id).length +
                  state.payments.filter((p) => p.branch_id === b.id).length +
                  state.expenses.filter((e) => e.branch_id === b.id).length;
                return (
                <tr key={b.id}>
                  <td className="mono"><strong>{b.code}</strong></td>
                  <td>{b.name}</td>
                  <td>{b.city}</td>
                  <td>State {b.state_code}</td>
                  <td className="mono">{b.gstin ?? "Same / Unregistered"}</td>
                  <td>
                    <div className="toolbar" style={{ gap: 6, flexWrap: "nowrap" }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        title="Edit branch"
                        onClick={() => {
                          setEditingBranch(b);
                          setBrCode(b.code);
                          setBrName(b.name);
                          setBrCity(b.city);
                          setBrState(b.state_code);
                          setBrGstin(b.gstin ?? "");
                          setShowAddBranchModal(true);
                        }}
                      >
                        <Pencil size={13} /> Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        disabled={state.branches.length <= 1 || recordCount > 0}
                        title={
                          state.branches.length <= 1
                            ? "At least 1 branch is required"
                            : recordCount > 0
                              ? `${recordCount} record(s) linked — cannot remove`
                              : "Remove branch"
                        }
                        onClick={() =>
                          setConfirmDialog({
                            title: `Remove Branch "${b.code}"?`,
                            message: `Are you sure you want to remove "${b.code} — ${b.name}" (${b.city})? Any staff assigned here will move to a remaining branch.`,
                            confirmLabel: "Remove Branch",
                            tone: "danger",
                            onConfirm: () => onDeleteBranch(b.id),
                          })
                        }
                      >
                        <Trash2 size={13} /> Remove
                      </button>
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {activeTab === "staff" && (
      <div key="tab-staff" className="card view-enter">
        <div className="card-header">
          <div>
            <h2>Staff Accounts & Role Access (Admin Only)</h2>
            <div style={{ fontSize: 12.5, color: "var(--text-subtle)", marginTop: 2 }}>
              Admin = all branches • Staff accounts are locked to their assigned branch
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setEditingUser(null);
              setNewFullName("");
              setNewUsername("");
              setNewPassword("");
              setNewRole("billing_operator");
              setNewUserBranchId(state.branches[0]?.id ?? "");
              setUserError(null);
              setShowNewPassword(false);
              setShowAddUserModal(true);
            }}
          >
            <UserPlus size={15} /> Add Staff Account
          </button>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Full Name</th>
                <th>Username</th>
                <th>Branch</th>
                <th>Role</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {state.users.map((u) => {
                const branchLabel = u.branch_id
                  ? state.branches.find((b) => b.id === u.branch_id)?.code ?? "HO"
                  : "All";
                return (
                <tr key={u.id}>
                  <td><strong>{u.full_name}</strong></td>
                  <td className="mono">{u.username}</td>
                  <td><span className="badge badge-slate">{branchLabel}</span></td>
                  <td>
                    <span
                      className={`badge ${
                        u.role === "owner"
                          ? "badge-indigo"
                          : u.role === "billing_operator"
                            ? "badge-green"
                            : "badge-amber"
                      }`}
                    >
                      {ROLE_LABELS[u.role]}
                    </span>
                  </td>
                  <td>
                    <span className={`badge ${u.is_active ? "badge-green" : "badge-red"}`}>
                      {u.is_active ? "Active" : "Disabled"}
                    </span>
                  </td>
                  <td>
                    <div className="toolbar" style={{ gap: 6, flexWrap: "nowrap" }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        title="Edit user or reset password"
                        onClick={() => {
                          setEditingUser(u);
                          setNewFullName(u.full_name);
                          setNewUsername(u.username);
                          setNewPassword("");
                          setNewRole(u.role);
                          setNewUserBranchId(u.branch_id ?? state.branches[0]?.id ?? "");
                          setUserError(null);
                          setShowNewPassword(false);
                          setShowAddUserModal(true);
                        }}
                      >
                        <Pencil size={13} /> Edit
                      </button>
                      {u.id === currentUserId ? (
                        <span style={{ fontSize: 12, color: "var(--text-subtle)" }}>Current user</span>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => onToggleUserActive(u.id)}
                          >
                            {u.is_active ? "Disable" : "Enable"}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-danger"
                            title="Delete user account"
                            onClick={() =>
                              setConfirmDialog({
                                title: `Delete "${u.username}"?`,
                                message: `Remove staff account "${u.full_name}" (${ROLE_LABELS[u.role]}). They will immediately lose login access.`,
                                confirmLabel: "Delete User",
                                tone: "danger",
                                onConfirm: () => onDeleteUser(u.id),
                              })
                            }
                          >
                            <Trash2 size={13} /> Delete
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {showAddBranchModal && (
        <div className="modal-backdrop" onClick={() => setShowAddBranchModal(false)}>
          <form
            className="modal"
            style={{ maxWidth: 560 }}
            autoComplete="off"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              const code = brCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3);
              if (!code || !brName.trim() || !brCity.trim()) return;
              if (!editingBranch && state.branches.some((x) => x.code === code)) return;
              if (editingBranch) {
                onUpdateBranch({
                  ...editingBranch,
                  code,
                  name: brName.trim(),
                  city: brCity.trim(),
                  state_code: brState,
                  gstin: brGstin.trim().toUpperCase() || null,
                });
              } else {
                onAddBranch({
                  id: newUuid(),
                  code,
                  name: brName.trim(),
                  city: brCity.trim(),
                  state_code: brState,
                  gstin: brGstin.trim().toUpperCase() || null,
                });
              }
              setEditingBranch(null);
              setBrCode("");
              setBrName("");
              setBrCity("");
              setShowAddBranchModal(false);
            }}
          >
            <div className="modal-header">
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <GitBranch size={18} style={{ color: "var(--primary)" }} />
                <h3>{editingBranch ? `Edit Branch — ${editingBranch.code}` : "Add New Press Branch"}</h3>
              </div>
              <button type="button" className="btn btn-sm" onClick={() => setShowAddBranchModal(false)}>
                <X size={15} />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field">
                  <label>Branch Code (2–3 chars) *</label>
                  <input className="input mono" required maxLength={3} placeholder="PN" value={brCode} onChange={(e) => setBrCode(e.target.value)} />
                </div>
                <div className="field">
                  <label>City *</label>
                  <input className="input" required placeholder="Pune" value={brCity} onChange={(e) => setBrCity(e.target.value)} />
                </div>
                <div className="field span-2">
                  <label>Branch Name *</label>
                  <input className="input" required placeholder="Pune Digital Unit" value={brName} onChange={(e) => setBrName(e.target.value)} />
                </div>
                <div className="field">
                  <label>State Code</label>
                  <select className="select" value={brState} onChange={(e) => setBrState(e.target.value)}>
                    {STATE_OPTIONS.map((s) => (
                      <option key={s.code} value={s.code}>{s.code} — {s.name}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>GSTIN (Optional)</label>
                  <input className="input mono" maxLength={15} value={brGstin} onChange={(e) => setBrGstin(e.target.value)} />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setShowAddBranchModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">
                <Plus size={15} /> {editingBranch ? "Update Branch" : "Create Branch"}
              </button>
            </div>
          </form>
        </div>
      )}

      {showAddUserModal && (
        <div className="modal-backdrop" onClick={() => setShowAddUserModal(false)}>
          <form
            className="modal"
            style={{ maxWidth: 540 }}
            autoComplete="off"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              const uname = newUsername.trim().toLowerCase();
              if (!newFullName.trim() || !uname || (!editingUser && !newPassword)) {
                setUserError(tr(state.language, "err_user_fields"));
                return;
              }
              if (
                state.users.some(
                  (x) => x.username.toLowerCase() === uname && x.id !== editingUser?.id,
                )
              ) {
                setUserError(tr(state.language, "err_username_exists"));
                return;
              }
              setUserError(null);
              if (editingUser) {
                onUpdateUser({
                  ...editingUser,
                  full_name: newFullName.trim(),
                  username: uname,
                  password: newPassword.trim() ? newPassword : editingUser.password,
                  role: newRole,
                  branch_id: newRole === "owner" ? null : newUserBranchId || state.branches[0]?.id || null,
                });
              } else {
                onAddUser({
                  id: newUuid(),
                  full_name: newFullName.trim(),
                  username: uname,
                  password: newPassword,
                  role: newRole,
                  branch_id: newRole === "owner" ? null : newUserBranchId || state.branches[0]?.id || null,
                  is_active: true,
                });
              }
              setEditingUser(null);
              setNewFullName("");
              setNewUsername("");
              setNewPassword("");
              setShowAddUserModal(false);
            }}
          >
            <div className="modal-header">
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <UserPlus size={18} style={{ color: "var(--primary)" }} />
                <h3>{editingUser ? `Edit User / Reset Password — ${editingUser.username}` : "Add Staff / Admin Account"}</h3>
              </div>
              <button type="button" className="btn btn-sm" onClick={() => setShowAddUserModal(false)}>
                <X size={15} />
              </button>
            </div>
            <div className="modal-body">
              {userError && (
                <div className="badge badge-red shake" style={{ width: "100%", padding: "8px 12px", borderRadius: 8, justifyContent: "center" }}>
                  {userError}
                </div>
              )}
              <div className="form-grid">
                <div className="field span-2">
                  <label>Staff Full Name *</label>
                  <input
                    className="input"
                    required
                    autoComplete="off"
                    placeholder="e.g. Amit Verma"
                    value={newFullName}
                    onChange={(e) => setNewFullName(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Username *</label>
                  <input
                    className="input mono"
                    required
                    autoComplete="new-username"
                    placeholder="amit"
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>{editingUser ? "New Password (leave blank to keep)" : "Password *"}</label>
                  <div style={{ position: "relative" }}>
                    <input
                      className="input"
                      style={{ paddingRight: 36 }}
                      required={!editingUser}
                      autoComplete="new-password"
                      type={showNewPassword ? "text" : "password"}
                      placeholder={editingUser ? "Enter new password to reset" : "Set password"}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((v) => !v)}
                      aria-label="Toggle password"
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
                      {showNewPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>
                <div className="field">
                  <label>Access Role</label>
                  <select
                    className="select"
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as AppRole)}
                  >
                    <option value="billing_operator">Billing Staff</option>
                    <option value="production">Production Staff</option>
                    <option value="owner">Admin / Owner</option>
                  </select>
                </div>
                <div className="field">
                  <label>Assigned Branch</label>
                  <select
                    className="select"
                    disabled={newRole === "owner"}
                    value={newRole === "owner" ? "" : newUserBranchId}
                    onChange={(e) => setNewUserBranchId(e.target.value)}
                  >
                    {newRole === "owner" ? (
                      <option value="">All Branches</option>
                    ) : (
                      state.branches.map((b) => (
                        <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
                      ))
                    )}
                  </select>
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setShowAddUserModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">
                <UserPlus size={15} /> {editingUser ? "Save Changes" : "Create Staff Account"}
              </button>
            </div>
          </form>
        </div>
      )}

      {activeTab === "license" && (
      <div key="tab-license" className="view-enter">
        <div className="grid-2">
          <div className="card">
            <div className="card-header">
              <h2>Active Plan & Limits</h2>
              <span className={`badge ${state.license.plan === "pro" ? "badge-indigo" : state.license.plan === "trial" ? "badge-amber" : "badge-green"}`}>
                {PLAN_META[state.license.plan].label}
              </span>
            </div>
            <div className="summary-box">
              <div className="summary-row"><span>Licensed To</span><strong>{state.license.company}</strong></div>
              <div className="summary-row"><span>Plan Price</span><strong>{PLAN_META[state.license.plan].priceLabel}</strong></div>
              <div className="summary-row"><span>Valid Until</span><strong className="mono">{state.license.expires_at} ({getDaysRemaining(state.license.expires_at)} days left)</strong></div>
              <div className="summary-row"><span>Branches Used</span><strong>{state.branches.length} / {state.license.max_branches >= 99 ? "Unlimited" : state.license.max_branches}</strong></div>
              <div className="summary-row"><span>Max Devices</span><strong>{state.license.max_devices >= 99 ? "Unlimited" : state.license.max_devices}</strong></div>
              <div className="summary-row"><span>Cloud Storage</span><strong>{state.license.storage_limit_gb} GB</strong></div>
              <div className="summary-row">
                <span>This PC Device ID</span>
                <button
                  type="button"
                  className="btn btn-sm mono"
                  onClick={() => void navigator.clipboard.writeText(deviceHwId)}
                  title="Click to copy Device ID"
                >
                  {deviceHwId} (Copy)
                </button>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h2>Activate Plan Key</h2>
              <KeyRound size={17} style={{ color: "var(--primary)" }} />
            </div>
            <p style={{ margin: "0 0 10px", fontSize: 13, color: "var(--text-subtle)" }}>
              Paste a signed <strong>PrintBill Pro</strong> key generated from your separate <code>tools/license-generator/index.html</code> (ECDSA P-256 verified offline).
            </p>
            {keyError && (
              <div className="badge badge-red" style={{ marginBottom: 10, padding: "8px 12px", borderRadius: 8, width: "100%", whiteSpace: "normal" }}>
                {keyError}
              </div>
            )}
            <div className="field">
              <label>Activation Key (PBP-PLAN-...)</label>
              <textarea
                className="textarea mono"
                rows={4}
                placeholder="PBP-PRO-..."
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
              />
            </div>
            <div className="toolbar" style={{ marginTop: 12 }}>
              <button
                type="button"
                className="btn btn-primary"
                disabled={verifyingKey || !keyInput.trim()}
                onClick={async () => {
                  setVerifyingKey(true);
                  setKeyError(null);
                  const res = await verifyActivationKey(keyInput, deviceHwId);
                  setVerifyingKey(false);
                  if (!res.ok) {
                    const keyMap = {
                      format: "err_key_format",
                      signature: "err_key_signature",
                      wrong_app: "err_key_wrong_app",
                      wrong_device: "err_key_wrong_device",
                      expired: "err_key_expired",
                      decode: "err_key_decode",
                    } as const;
                    setKeyError(tr(state.language, keyMap[res.code]));
                    return;
                  }
                  onActivateLicense(res.license);
                  setKeyInput("");
                }}
              >
                <KeyRound size={15} /> {verifyingKey ? "Verifying..." : "Verify & Activate"}
              </button>
            </div>
          </div>
        </div>
      </div>
      )}

      {activeTab === "updates" && (
      <div key="tab-updates" className="view-enter">
        <div className="grid-2">
          <div className="card">
            <div className="card-header">
              <div>
                <h2>App Update (GitHub Releases)</h2>
                <div style={{ fontSize: 12.5, color: "var(--text-subtle)", marginTop: 2 }}>
                  Check and download new PrintBill Pro Windows releases directly from GitHub.
                </div>
              </div>
              <span className="badge badge-indigo">v{APP_VERSION}</span>
            </div>

            <div className="summary-box" style={{ marginBottom: 14 }}>
              <div className="summary-row"><span>Installed Version</span><strong className="mono">v{APP_VERSION}</strong></div>
              <div className="summary-row">
                <span>Last Checked</span>
                <span>{updaterSettings.lastCheckedAt ? formatDateTime(updaterSettings.lastCheckedAt) : "Never"}</span>
              </div>
              <div className="summary-row">
                <span>Auto-Check on Launch</span>
                <input
                  type="checkbox"
                  checked={updaterSettings.autoCheckOnLaunch}
                  onChange={(e) => {
                    const next = { ...updaterSettings, autoCheckOnLaunch: e.target.checked };
                    setUpdaterSettings(next);
                    saveUpdaterSettings(next);
                  }}
                />
              </div>
            </div>

            <div className="field" style={{ marginBottom: 12 }}>
              <label>GitHub Repository (owner/repo or URL)</label>
              <input
                className="input mono"
                value={updaterSettings.githubRepo}
                onChange={(e) => {
                  const next = { ...updaterSettings, githubRepo: e.target.value };
                  setUpdaterSettings(next);
                  saveUpdaterSettings(next);
                }}
                placeholder="laimaruthi/PrintBillpro"
              />
            </div>

            <div className="toolbar" style={{ marginBottom: 12 }}>
              <button
                type="button"
                className="btn btn-primary"
                disabled={checkingUpdate}
                onClick={async () => {
                  setCheckingUpdate(true);
                  const res = await checkGitHubRelease(updaterSettings.githubRepo);
                  const next = { ...updaterSettings, lastCheckedAt: new Date().toISOString() };
                  setUpdaterSettings(next);
                  saveUpdaterSettings(next);
                  setUpdateResult(res);
                  setCheckingUpdate(false);
                }}
              >
                <RefreshCw size={15} /> {checkingUpdate ? "Checking GitHub..." : "Check for Updates"}
              </button>
            </div>

            {updateResult && updateResult.status === "up_to_date" && (
              <div className="badge badge-green" style={{ padding: "10px 12px", borderRadius: 8, width: "100%", whiteSpace: "normal" }}>
                You are up to date! Installed v{updateResult.currentVersion} matches latest release v{updateResult.latestVersion}.
              </div>
            )}

            {updateResult && updateResult.status === "error" && (
              <div className="badge badge-red" style={{ padding: "10px 12px", borderRadius: 8, width: "100%", whiteSpace: "normal" }}>
                {updateResult.errorMessage}
              </div>
            )}

            {updateResult && updateResult.status === "update_available" && (
              <div className="summary-box" style={{ borderColor: "var(--success-border)", background: "var(--success-soft)" }}>
                <div className="summary-row">
                  <strong>Update Available: v{updateResult.latestVersion}</strong>
                  <span className="badge badge-green">New</span>
                </div>
                {updateResult.publishedAt && (
                  <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                    Released {formatDateTime(updateResult.publishedAt)}
                  </div>
                )}
                <pre
                  style={{
                    margin: "8px 0",
                    padding: 10,
                    background: "var(--surface)",
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    fontSize: 12,
                    whiteSpace: "pre-wrap",
                    maxHeight: 160,
                    overflow: "auto",
                  }}
                >
                  {updateResult.releaseNotes}
                </pre>
                <div className="toolbar" style={{ gap: 8 }}>
                  {updateResult.installerAsset && (
                    <a
                      className="btn btn-primary btn-sm"
                      href={updateResult.installerAsset.browser_download_url}
                      target="_blank"
                      rel="noreferrer"
                      style={{ textDecoration: "none" }}
                    >
                      <Download size={14} /> Download {updateResult.installerAsset.name}
                    </a>
                  )}
                  {updateResult.htmlUrl && (
                    <a
                      className="btn btn-sm"
                      href={updateResult.htmlUrl}
                      target="_blank"
                      rel="noreferrer"
                      style={{ textDecoration: "none" }}
                    >
                      <ExternalLink size={14} /> View on GitHub
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-header">
              <h2>How to Publish Updates via GitHub</h2>
              <GitBranch size={17} style={{ color: "var(--primary)" }} />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 13, lineHeight: 1.55, color: "var(--text-muted)" }}>
              <div>
                <strong>1. Push your repo to GitHub</strong> (same account as your license generator).
              </div>
              <div>
                <strong>2. Bump version</strong> in <span className="mono">apps/desktop/src-tauri/tauri.conf.json</span>, <span className="mono">Cargo.toml</span>, and <span className="mono">updater.ts</span>.
              </div>
              <div>
                <strong>3. Push a release tag:</strong>
                <div className="summary-box mono" style={{ marginTop: 6, padding: "8px 10px", fontSize: 12 }}>
                  git tag v1.0.1<br />
                  git push origin v1.0.1
                </div>
              </div>
              <div>
                <strong>4. GitHub Actions builds automatically</strong> using <span className="mono">.github/workflows/release-desktop.yml</span> — it compiles the Windows <span className="mono">.exe</span> / <span className="mono">.msi</span> installer + <span className="mono">latest.json</span> and publishes the GitHub Release.
              </div>
              <div style={{ fontSize: 12, color: "var(--text-subtle)", paddingTop: 6, borderTop: "1px dashed var(--border)" }}>
                <strong>Data safety:</strong> Customer bills, SQLite/local data, and activated license keys are stored outside the app binary — installing an update never deletes billing data.
              </div>
            </div>
          </div>
        </div>
      </div>
      )}

      {activeTab === "audit" && (
      <div key="tab-audit" className="card view-enter">
        <div className="card-header">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Activity size={17} style={{ color: "var(--primary)" }} />
            <h2>Security & Activity Audit Log</h2>
          </div>
          <SearchInput
            value={auditSearch}
            onChange={setAuditSearch}
            placeholder="Search user, action, details..."
            maxWidth={260}
          />
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>User</th>
                <th>Action</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {state.auditLogs
                .filter((log) => {
                  const q = auditSearch.trim().toLowerCase();
                  return (
                    !q ||
                    log.user_name.toLowerCase().includes(q) ||
                    log.action.toLowerCase().includes(q) ||
                    log.details.toLowerCase().includes(q)
                  );
                })
                .slice(0, 50)
                .map((log) => (
                <tr key={log.id}>
                  <td>{formatDateTime(log.timestamp)}</td>
                  <td>
                    <strong>{log.user_name}</strong>
                    <div style={{ fontSize: 11, color: "var(--text-subtle)" }}>{ROLE_LABELS[log.role]}</div>
                  </td>
                  <td><span className="badge badge-indigo">{log.action}</span></td>
                  <td>{log.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      )}
      {confirmDialog && (
        <ConfirmDialog
          dialog={confirmDialog}
          onClose={() => setConfirmDialog(null)}
        />
      )}
    </>
  );
}
