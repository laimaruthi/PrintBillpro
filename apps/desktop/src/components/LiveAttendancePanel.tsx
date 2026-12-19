import { useEffect, useState } from "react";
import {
  ExternalLink,
  Fingerprint,
  Printer,
  QrCode,
  RefreshCw,
  Send,
  Sparkles,
  Wifi,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { formatDateTime } from "../store/format";
import type { AttendanceRecord, LocalState, PayrollEmployee } from "../store/types";

interface ApiPunch {
  id: string;
  employee_code: string;
  employee_name: string | null;
  source: "biometric_adms" | "mobile_qr";
  punch_type: "in" | "out" | "auto";
  timestamp: string;
  device_sn: string;
  lat: number | null;
  lng: number | null;
  note: string | null;
}

interface ApiDevice {
  sn: string;
  label: string;
  branch_code: string;
  last_seen_at: string;
  punch_count: number;
  ip: string;
}

interface LiveAttendancePanelProps {
  state: LocalState;
  attendanceMonth: string;
  onUpdateAttendance: (key: string, record: AttendanceRecord) => void;
}

export function LiveAttendancePanel({
  state,
  attendanceMonth,
  onUpdateAttendance,
}: LiveAttendancePanelProps) {
  const [serverBaseUrl, setServerBaseUrl] = useState("http://127.0.0.1:4000");
  const [punches, setPunches] = useState<ApiPunch[]>([]);
  const [devices, setDevices] = useState<ApiDevice[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [testEmpCode, setTestEmpCode] = useState(
    state.employees[0]?.biometric_code || "E01",
  );
  const [shiftHours, setShiftHours] = useState("8");
  const [graceHours, setGraceHours] = useState("2");
  const [qrMode, setQrMode] = useState<"shop" | "field">("shop");

  const base = serverBaseUrl.trim().replace(/\/+$/, "");
  const shopQrUrl = `${base}/checkin?company_id=${encodeURIComponent(state.company.id)}&mode=shop`;
  const fieldQrUrl = `${base}/checkin?company_id=${encodeURIComponent(state.company.id)}&mode=field`;
  const activeQrUrl = qrMode === "shop" ? shopQrUrl : fieldQrUrl;

  async function fetchLiveData() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `${base}/attendance/punches?company_id=${encodeURIComponent(state.company.id)}&month=${encodeURIComponent(attendanceMonth)}`,
      );
      if (!res.ok) throw new Error(`API responded HTTP ${res.status}`);
      const data = (await res.json()) as { punches: ApiPunch[]; devices: ApiDevice[] };
      setPunches(data.punches ?? []);
      setDevices(data.devices ?? []);
      setStatusMsg(`Loaded ${data.punches?.length ?? 0} punch(es) & ${data.devices?.length ?? 0} biometric device(s).`);
    } catch (err) {
      setErrorMsg(
        `Could not reach ${base} — make sure Cloud Sync API (apps/api) is running. (${err instanceof Error ? err.message : "Network error"})`,
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void fetchLiveData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attendanceMonth]);

  async function sendTestAdmsPunch() {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch(
        `${base}/attendance/adms-simulate?company_id=${encodeURIComponent(state.company.id)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sn: "ESSL-DEMO-001",
            employee_code: testEmpCode.trim().toUpperCase() || "E01",
            status: "0",
          }),
        },
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const d = (await res.json()) as { inserted: number };
      setStatusMsg(
        d.inserted > 0
          ? `Sent test ADMS punch for ${testEmpCode.toUpperCase()} — synced live!`
          : "Test punch timestamp matched an existing entry (deduplicated).",
      );
      await fetchLiveData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to simulate ADMS punch.");
    }
  }

  function handleAutoFillPayroll() {
    const stdShift = Math.max(4, Number(shiftHours) || 8);
    const freeGrace = Math.max(0, Number(graceHours) || 0);
    const empByCode = new Map<string, PayrollEmployee>();
    state.employees.forEach((emp, idx) => {
      const code = (emp.biometric_code || `E0${idx + 1}`).trim().toUpperCase();
      empByCode.set(code, emp);
    });

    const byEmpDay = new Map<string, Map<string, number[]>>();
    for (const p of punches) {
      const code = p.employee_code.trim().toUpperCase();
      const day = p.timestamp.slice(0, 10);
      if (!day.startsWith(attendanceMonth)) continue;
      const ms = new Date(p.timestamp).getTime();
      if (Number.isNaN(ms)) continue;
      if (!byEmpDay.has(code)) byEmpDay.set(code, new Map());
      const daysMap = byEmpDay.get(code)!;
      if (!daysMap.has(day)) daysMap.set(day, []);
      daysMap.get(day)!.push(ms);
    }

    let updatedCount = 0;
    empByCode.forEach((emp, code) => {
      const daysMap = byEmpDay.get(code);
      if (!daysMap || daysMap.size === 0) return;
      const existing = state.attendanceRecords[`${attendanceMonth}_${emp.id}`];
      const workingDays = existing?.working_days ?? 26;
      let presentUnits = 0;
      let totalPermHrs = 0;
      let totalOtHrs = 0;

      daysMap.forEach((timestamps) => {
        timestamps.sort((a, b) => a - b);
        if (timestamps.length === 1) {
          // Single punch recorded — count as full present unless user edits
          presentUnits += 1;
          return;
        }
        const workedHrs = (timestamps[timestamps.length - 1]! - timestamps[0]!) / 3_600_000;
        if (workedHrs < stdShift * 0.56) {
          presentUnits += 0.5;
        } else {
          presentUnits += 1;
          if (workedHrs < stdShift) {
            totalPermHrs += stdShift - workedHrs;
          } else if (workedHrs > stdShift) {
            totalOtHrs += workedHrs - stdShift;
          }
        }
      });

      const billablePerm = Math.max(0, Math.round((totalPermHrs - freeGrace) * 10) / 10);
      const lopDays = Math.max(0, Math.round((workingDays - presentUnits) * 2) / 2);

      onUpdateAttendance(`${attendanceMonth}_${emp.id}`, {
        working_days: workingDays,
        present_days: Math.round(presentUnits * 2) / 2,
        paid_leave: existing?.paid_leave ?? 0,
        lop_days: lopDays,
        permission_hours: billablePerm,
        overtime_hours: Math.round(totalOtHrs * 10) / 10,
      });
      updatedCount += 1;
    });

    if (updatedCount === 0) {
      setErrorMsg(
        `No punches matched any Employee Biometric Code (${Array.from(empByCode.keys()).join(", ")}) for ${attendanceMonth}. Send a test punch or check employee codes under All Employees.`,
      );
      return;
    }
    setErrorMsg(null);
    setStatusMsg(
      `Auto-filled monthly attendance (Present, Half Day LOP, Permission Hrs & OT) for ${updatedCount} employee(s) into Payroll!`,
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="toolbar" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
        <div className="toolbar" style={{ gap: 8, flexWrap: "wrap" }}>
          <label style={{ fontSize: 12.5, fontWeight: 600 }}>Cloud API / LAN Server URL:</label>
          <input
            className="input mono"
            style={{ width: 250, padding: "5px 9px" }}
            value={serverBaseUrl}
            onChange={(e) => setServerBaseUrl(e.target.value)}
            placeholder="http://192.168.1.10:4000"
          />
        </div>
        <div className="toolbar" style={{ gap: 8 }}>
          <button type="button" className="btn btn-sm" onClick={() => void fetchLiveData()} disabled={loading}>
            <RefreshCw size={14} /> {loading ? "Loading..." : "Refresh Punches"}
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleAutoFillPayroll}>
            <Sparkles size={14} /> Auto-Fill Payroll ({attendanceMonth})
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="badge badge-green" style={{ padding: "8px 12px", borderRadius: 8, width: "100%", whiteSpace: "normal" }}>
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="badge badge-red" style={{ padding: "8px 12px", borderRadius: 8, width: "100%", whiteSpace: "normal" }}>
          {errorMsg}
        </div>
      )}

      <div className="grid-2">
        <div className="card" style={{ margin: 0 }}>
          <div className="card-header">
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Fingerprint size={18} style={{ color: "var(--primary)" }} />
              <h2>3. Live Biometric Auto-Sync (ADMS Push)</h2>
            </div>
            <span className="badge badge-indigo">eSSL / ZKTeco</span>
          </div>
          <div className="summary-box" style={{ marginBottom: 12 }}>
            <div className="summary-row">
              <span>ADMS Push Endpoint</span>
              <span className="mono">{base}/iclock/cdata</span>
            </div>
            <div className="summary-row">
              <span>Heartbeat URL</span>
              <span className="mono">{base}/iclock/getrequest</span>
            </div>
            <div className="summary-row">
              <span>Device Menu Setup</span>
              <span style={{ fontSize: 12, textAlign: "right" }}>Comm → Cloud Server → Domain/IP & Port 4000</span>
            </div>
            <div className="summary-row">
              <span>LAN / Wi-Fi Mode</span>
              <span className="mono" style={{ fontSize: 11.5 }}>API_HOST=0.0.0.0</span>
            </div>
          </div>

          <div className="toolbar" style={{ gap: 8, marginBottom: 12 }}>
            <select
              className="select"
              style={{ width: 170, padding: "5px 8px" }}
              value={testEmpCode}
              onChange={(e) => setTestEmpCode(e.target.value)}
            >
              {state.employees.map((emp, idx) => {
                const code = emp.biometric_code || `E0${idx + 1}`;
                return (
                  <option key={emp.id} value={code}>
                    {code} — {emp.name}
                  </option>
                );
              })}
            </select>
            <button type="button" className="btn btn-sm" onClick={() => void sendTestAdmsPunch()}>
              <Send size={13} /> Send Test ADMS Punch
            </button>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Device SN</th><th>IP</th><th className="num">Punches</th><th>Last Seen</th></tr>
              </thead>
              <tbody>
                {devices.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="empty-state" style={{ padding: 14 }}>
                      <Wifi size={14} style={{ verticalAlign: "middle", marginRight: 6 }} />
                      No ADMS machine connected yet. Send a test punch or configure your eSSL/ZKTeco machine.
                    </td>
                  </tr>
                ) : (
                  devices.map((d) => (
                    <tr key={d.sn}>
                      <td className="mono"><strong>{d.sn}</strong></td>
                      <td className="mono">{d.ip}</td>
                      <td className="num">{d.punch_count}</td>
                      <td className="nowrap">{formatDateTime(d.last_seen_at)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card" style={{ margin: 0 }}>
          <div className="card-header">
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <QrCode size={18} style={{ color: "var(--primary)" }} />
              <h2>4. Mobile QR & Field Check-In</h2>
            </div>
            <div className="tabs" style={{ padding: 3 }}>
              <button type="button" className={`tab ${qrMode === "shop" ? "active" : ""}`} style={{ padding: "4px 9px", fontSize: 11.5 }} onClick={() => setQrMode("shop")}>
                Shop QR
              </button>
              <button type="button" className={`tab ${qrMode === "field" ? "active" : ""}`} style={{ padding: "4px 9px", fontSize: 11.5 }} onClick={() => setQrMode("field")}>
                Field / GPS QR
              </button>
            </div>
          </div>

          <div style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
            <div style={{ background: "#fff", padding: 12, borderRadius: 12, border: "1px solid var(--border)" }}>
              <QRCodeSVG value={activeQrUrl} size={136} />
            </div>
            <div style={{ flex: 1, minWidth: 190, display: "flex", flexDirection: "column", gap: 8 }}>
              <strong style={{ fontSize: 14 }}>
                {qrMode === "shop" ? "Stick at Shop Entrance" : "Share with Outdoor Installers"}
              </strong>
              <div style={{ fontSize: 12.5, color: "var(--text-subtle)", lineHeight: 1.45 }}>
                {qrMode === "shop"
                  ? "Staff scan this QR with their phone camera on arrival to tap Check In / Check Out."
                  : "Captures live timestamp + GPS coordinates for delivery boys & flex-mounting crew."}
              </div>
              <div className="mono-wrap" style={{ fontSize: 11, color: "var(--text-subtle)" }}>
                {activeQrUrl}
              </div>
              <div className="toolbar" style={{ gap: 8, marginTop: 4 }}>
                <a className="btn btn-sm btn-primary" href={activeQrUrl} target="_blank" rel="noreferrer" style={{ textDecoration: "none" }}>
                  <ExternalLink size={13} /> Open Mobile Page
                </a>
                <button type="button" className="btn btn-sm" onClick={() => window.print()}>
                  <Printer size={13} /> Print QR
                </button>
              </div>
            </div>
          </div>

          <div className="form-grid" style={{ marginTop: 14, paddingTop: 10, borderTop: "1px dashed var(--border)" }}>
            <div className="field">
              <label>Standard Shift (Hrs/Day)</label>
              <input className="input" type="number" min="4" max="12" step="0.5" value={shiftHours} onChange={(e) => setShiftHours(e.target.value)} />
            </div>
            <div className="field">
              <label>Free Grace Permission (Hrs/Mo)</label>
              <input className="input" type="number" min="0" max="16" step="0.5" value={graceHours} onChange={(e) => setGraceHours(e.target.value)} />
            </div>
          </div>
        </div>
      </div>

      <div className="card" style={{ margin: 0 }}>
        <div className="card-header">
          <h2>Live Attendance Punches — {attendanceMonth} ({punches.length})</h2>
          <span style={{ fontSize: 12, color: "var(--text-subtle)" }}>
            Match employee codes: {state.employees.map((e, i) => `${e.biometric_code || `E0${i + 1}`}=${e.name.split(" ")[0]}`).join(" • ")}
          </span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Time</th><th>Code</th><th>Source</th><th>Type</th><th>Device / GPS</th><th>Note</th></tr>
            </thead>
            <tbody>
              {punches.length === 0 ? (
                <tr>
                  <td colSpan={6} className="empty-state">
                    No live punches for {attendanceMonth} yet. Try <strong>Send Test ADMS Punch</strong> or <strong>Open Mobile Page</strong> above.
                  </td>
                </tr>
              ) : (
                punches.slice(0, 50).map((p) => (
                  <tr key={p.id}>
                    <td className="nowrap">{formatDateTime(p.timestamp)}</td>
                    <td className="mono"><strong>{p.employee_code}</strong>{p.employee_name ? ` (${p.employee_name})` : ""}</td>
                    <td>
                      <span className={`badge ${p.source === "biometric_adms" ? "badge-indigo" : "badge-green"}`}>
                        {p.source === "biometric_adms" ? "Biometric ADMS" : "Mobile QR"}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${p.punch_type === "in" ? "badge-green" : p.punch_type === "out" ? "badge-amber" : "badge-slate"}`}>
                        {p.punch_type.toUpperCase()}
                      </span>
                    </td>
                    <td className="mono" style={{ fontSize: 11.5 }}>
                      {p.device_sn}
                      {p.lat !== null && p.lng !== null && (
                        <div style={{ color: "var(--text-subtle)" }}>{p.lat.toFixed(4)}, {p.lng.toFixed(4)}</div>
                      )}
                    </td>
                    <td>{p.note || "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
