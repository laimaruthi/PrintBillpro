import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Building2,
  ClipboardList,
  Download,
  FileSpreadsheet,
  LayoutDashboard,
  Lock,
  LogOut,
  RefreshCw,
} from "lucide-react";

const API_BASE =
  (import.meta.env.VITE_SYNC_API_URL as string | undefined) ?? "http://127.0.0.1:4000";

interface DashboardSummary {
  company: { legal_name: string; gstin: string | null; state_code: string };
  subscription: { plan_code: string; status: string; max_devices: number; current_period_end: string };
  server_seq: number;
  kpis: {
    total_sales: number;
    total_taxable: number;
    total_gst: number;
    cgst: number;
    sgst: number;
    igst: number;
    total_collected: number;
    receivables: number;
    invoice_count: number;
    active_job_count: number;
    customer_count: number;
  };
  devices: {
    id: string;
    device_name: string;
    device_code: string;
    invoice_prefix: string;
    last_server_seq: number;
    last_synced_at: string | null;
  }[];
  recent_invoices: {
    id: string;
    invoice_number: string;
    invoice_date: string;
    customer_name: string;
    place_of_supply: string;
    taxable_amount: number;
    cgst_amount: number;
    sgst_amount: number;
    igst_amount: number;
    total_amount: number;
    sync_status: string;
  }[];
  jobs: {
    id: string;
    job_number: string;
    title: string;
    job_type: string;
    status: string;
    quantity: number;
    estimated_amount: number;
  }[];
  customer_aging: {
    customer_id: string;
    name: string;
    gstin: string | null;
    billed: number;
    paid: number;
    outstanding: number;
    age_days: number;
    bucket: string;
  }[];
  gstr1: {
    b2b: {
      invoice_number: string;
      invoice_date: string;
      customer_name: string;
      gstin: string | null;
      place_of_supply: string;
      taxable_amount: number;
      cgst_amount: number;
      sgst_amount: number;
      igst_amount: number;
      total_amount: number;
    }[];
    b2cs: {
      place_of_supply: string;
      gst_rate_percent: number;
      taxable_amount: number;
      tax_amount: number;
    }[];
    hsn_summary: {
      hsnSacCode: string;
      unit: string;
      gstRatePercent: number;
      totalQuantity: number;
      taxableAmount: number;
      cgstAmount: number;
      sgstAmount: number;
      igstAmount: number;
      totalTaxAmount: number;
    }[];
  };
  gstr3b: {
    outward_taxable: number;
    cgst: number;
    sgst: number;
    igst: number;
    total_tax: number;
  };
  generated_at: string;
}

interface TenantAdminRow {
  company_id: string;
  legal_name: string;
  gstin: string | null;
  state_code: string;
  plan_code: string;
  status: string;
  devices_count: number;
  max_devices: number;
  invoices_count: number;
  storage_used_bytes: number;
  storage_limit_bytes: number;
}

type Tab = "overview" | "gst" | "jobs" | "admin";

function inr(v: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
  }).format(v);
}

function fmtDate(iso: string | null): string {
  if (!iso) return "Never";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function App() {
  const [authed, setAuthed] = useState(() => {
    try {
      return window.sessionStorage.getItem("cloud_dash_auth") === "1";
    } catch {
      return false;
    }
  });
  const [loginUser, setLoginUser] = useState("admin");
  const [loginPass, setLoginPass] = useState("admin123");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [tenants, setTenants] = useState<TenantAdminRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(true);

  const loadData = useCallback(async () => {
    try {
      const [sumRes, adminRes] = await Promise.all([
        fetch(`${API_BASE}/dashboard/summary`),
        fetch(`${API_BASE}/admin/tenants`),
      ]);
      if (!sumRes.ok) throw new Error(`API returned ${sumRes.status}`);
      const sumData = (await sumRes.json()) as DashboardSummary;
      setSummary(sumData);
      if (adminRes.ok) {
        const adminData = (await adminRes.json()) as { tenants: TenantAdminRow[] };
        setTenants(adminData.tenants);
      }
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? `Cannot reach Sync API at ${API_BASE} (${err.message}). Start apps/api with: pnpm dev:api`
          : "Cannot reach Sync API.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(() => void loadData(), 10_000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, loadData]);

  if (!authed) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          padding: 24,
          background: "linear-gradient(135deg, #0f172a 0%, #1e293b 55%, #0369a1 100%)",
        }}
      >
        <form
          className="card"
          style={{ width: "100%", maxWidth: 400, padding: 28 }}
          onSubmit={(e) => {
            e.preventDefault();
            if (loginUser.trim().toLowerCase() === "admin" && loginPass === "admin123") {
              setAuthed(true);
              setLoginError(null);
              try {
                window.sessionStorage.setItem("cloud_dash_auth", "1");
              } catch {
                // ignore
              }
            } else {
              setLoginError("Invalid credentials. Demo login: admin / admin123");
            }
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
            <img src="/logo.svg" alt="PrintBill Cloud" width={38} height={38} style={{ borderRadius: 10 }} />
            <div>
              <h1 style={{ margin: 0, fontSize: 18 }}>PrintBill Cloud</h1>
              <p style={{ margin: 0, fontSize: 12, color: "var(--subtle)" }}>
                Owner & SaaS Admin Sign In
              </p>
            </div>
          </div>
          {loginError && <div className="error-banner" style={{ marginBottom: 12 }}>{loginError}</div>}
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <label style={{ fontSize: 12.5, fontWeight: 600 }}>
              Username
              <input
                style={{ display: "block", width: "100%", marginTop: 4, padding: "8px 10px", borderRadius: 8, border: "1px solid #cbd5e1" }}
                value={loginUser}
                onChange={(e) => setLoginUser(e.target.value)}
              />
            </label>
            <label style={{ fontSize: 12.5, fontWeight: 600 }}>
              Password
              <input
                type="password"
                style={{ display: "block", width: "100%", marginTop: 4, padding: "8px 10px", borderRadius: 8, border: "1px solid #cbd5e1" }}
                value={loginPass}
                onChange={(e) => setLoginPass(e.target.value)}
              />
            </label>
            <button type="submit" className="btn btn-primary" style={{ justifyContent: "center", padding: 10 }}>
              <Lock size={15} /> Sign In to Cloud Dashboard
            </button>
            <div style={{ fontSize: 11.5, color: "var(--subtle)", textAlign: "center" }}>
              Demo owner login: <span className="mono">admin / admin123</span>
            </div>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div>
      <header className="topbar">
        <div className="brand">
          <img src="/logo.svg" alt="PrintBill Cloud" width={36} height={36} style={{ borderRadius: 9 }} />
          <div>
            <h1>PrintBill Cloud Dashboard</h1>
            <p>
              {summary?.company.legal_name ?? "Online Owner Monitoring"} • Synced Live
            </p>
          </div>
        </div>
        <nav className="tabs">
          <button className={`tab ${tab === "overview" ? "active" : ""}`} onClick={() => setTab("overview")}>
            <LayoutDashboard size={15} /> Owner Overview
          </button>
          <button className={`tab ${tab === "gst" ? "active" : ""}`} onClick={() => setTab("gst")}>
            <FileSpreadsheet size={15} /> GSTR-1 & 3B
          </button>
          <button className={`tab ${tab === "jobs" ? "active" : ""}`} onClick={() => setTab("jobs")}>
            <ClipboardList size={15} /> Production Jobs
          </button>
          <button className={`tab ${tab === "admin" ? "active" : ""}`} onClick={() => setTab("admin")}>
            <Building2 size={15} /> SaaS Super-Admin
          </button>
          <button
            className="tab"
            onClick={() => {
              setAuthed(false);
              try {
                window.sessionStorage.removeItem("cloud_dash_auth");
              } catch {
                // ignore
              }
            }}
          >
            <LogOut size={15} /> Logout
          </button>
        </nav>
      </header>

      <main className="container">
        <div className="status-bar">
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span className={`badge ${error ? "badge-red" : "badge-green"}`}>
              <Activity size={12} style={{ marginRight: 5 }} />
              {error ? "API Offline" : `Live • Cursor #${summary?.server_seq ?? 0}`}
            </span>
            {summary && (
              <span className="badge badge-blue">
                Plan: {summary.subscription.plan_code} ({summary.subscription.status})
              </span>
            )}
            <span style={{ fontSize: 12.5, color: "var(--subtle)" }}>
              Updated: {summary ? fmtDate(summary.generated_at) : "—"}
            </span>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="btn" onClick={() => setAutoRefresh((v) => !v)}>
              Auto-Refresh: {autoRefresh ? "ON (10s)" : "OFF"}
            </button>
            <button className="btn" onClick={() => void loadData()}>
              <RefreshCw size={14} /> Refresh
            </button>
            <a
              className="btn"
              href={`${API_BASE}/dashboard/tally-export.xml`}
              style={{ textDecoration: "none" }}
            >
              <Download size={14} /> Tally XML
            </a>
            <a
              className="btn btn-primary"
              href={`${API_BASE}/dashboard/gstr1.csv`}
              style={{ textDecoration: "none" }}
            >
              <Download size={14} /> Export GSTR-1 CSV
            </a>
          </div>
        </div>

        {error && <div className="error-banner">{error}</div>}
        {loading && !summary && <div className="card">Loading live synced data...</div>}

        {summary && tab === "overview" && (
          <>
            <div className="grid-4">
              <div className="card">
                <div className="kpi-label">Total Synced Sales</div>
                <div className="kpi-value">{inr(summary.kpis.total_sales)}</div>
                <div className="kpi-sub">{summary.kpis.invoice_count} finalized GST invoices</div>
              </div>
              <div className="card">
                <div className="kpi-label">GST Collected (Outward)</div>
                <div className="kpi-value">{inr(summary.kpis.total_gst)}</div>
                <div className="kpi-sub">Taxable: {inr(summary.kpis.total_taxable)}</div>
              </div>
              <div className="card">
                <div className="kpi-label">Receivables Due</div>
                <div className="kpi-value">{inr(summary.kpis.receivables)}</div>
                <div className="kpi-sub">Collected: {inr(summary.kpis.total_collected)}</div>
              </div>
              <div className="card">
                <div className="kpi-label">Active Press Jobs</div>
                <div className="kpi-value">{summary.kpis.active_job_count}</div>
                <div className="kpi-sub">{summary.devices.length} connected shop PCs</div>
              </div>
            </div>

            <div className="split-2-1">
              <div className="card">
                <div className="card-head">
                  <h2>Recent Synced Invoices</h2>
                  <span className="badge badge-slate">From Windows PCs</span>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Invoice #</th>
                        <th>Customer</th>
                        <th>POS</th>
                        <th className="num">Taxable</th>
                        <th className="num">GST</th>
                        <th className="num">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.recent_invoices.map((inv) => (
                        <tr key={inv.id}>
                          <td className="mono">{inv.invoice_number}</td>
                          <td>{inv.customer_name}</td>
                          <td>{inv.place_of_supply}</td>
                          <td className="num">{inr(inv.taxable_amount)}</td>
                          <td className="num">
                            {inr(inv.cgst_amount + inv.sgst_amount + inv.igst_amount)}
                          </td>
                          <td className="num">
                            <strong>{inr(inv.total_amount)}</strong>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <div className="card">
                  <div className="card-head">
                    <h2>Device Sync Health</h2>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {summary.devices.map((dev) => (
                      <div key={dev.id} className="summary-box">
                        <div className="summary-row">
                          <strong>{dev.device_name}</strong>
                          <span className="badge badge-green">Cursor #{dev.last_server_seq}</span>
                        </div>
                        <div className="summary-row" style={{ fontSize: 12, color: "var(--subtle)" }}>
                          <span className="mono">{dev.invoice_prefix}</span>
                          <span>Last sync: {fmtDate(dev.last_synced_at)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="card">
                  <div className="card-head">
                    <h2>Receivables Aging</h2>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Customer</th>
                          <th className="num">Due</th>
                          <th>Bucket</th>
                        </tr>
                      </thead>
                      <tbody>
                        {summary.customer_aging.map((row) => (
                          <tr key={row.customer_id}>
                            <td>{row.name}</td>
                            <td className="num">
                              <strong>{inr(row.outstanding)}</strong>
                            </td>
                            <td>
                              <span
                                className={`badge ${
                                  row.bucket === "Settled"
                                    ? "badge-green"
                                    : row.bucket === "60+ Days"
                                      ? "badge-red"
                                      : "badge-amber"
                                }`}
                              >
                                {row.bucket}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {summary && tab === "gst" && (
          <>
            <div className="grid-2">
              <div className="card">
                <div className="card-head">
                  <h2>GSTR-3B Outward Tax Summary</h2>
                  <span className="badge badge-blue">Ready to file</span>
                </div>
                <div className="summary-box">
                  <div className="summary-row">
                    <span>Outward Taxable Supplies</span>
                    <strong>{inr(summary.gstr3b.outward_taxable)}</strong>
                  </div>
                  <div className="summary-row">
                    <span>CGST</span>
                    <strong>{inr(summary.gstr3b.cgst)}</strong>
                  </div>
                  <div className="summary-row">
                    <span>SGST</span>
                    <strong>{inr(summary.gstr3b.sgst)}</strong>
                  </div>
                  <div className="summary-row">
                    <span>IGST</span>
                    <strong>{inr(summary.gstr3b.igst)}</strong>
                  </div>
                  <div className="summary-row total">
                    <span>Total Tax Liability</span>
                    <span>{inr(summary.gstr3b.total_tax)}</span>
                  </div>
                </div>
              </div>

              <div className="card">
                <div className="card-head">
                  <h2>GSTR-1 B2CS Summary (Unregistered)</h2>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Place of Supply</th>
                        <th className="num">GST %</th>
                        <th className="num">Taxable</th>
                        <th className="num">Tax</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.gstr1.b2cs.length === 0 ? (
                        <tr>
                          <td colSpan={4}>No B2CS supplies yet.</td>
                        </tr>
                      ) : (
                        summary.gstr1.b2cs.map((row) => (
                          <tr key={`${row.place_of_supply}-${row.gst_rate_percent}`}>
                            <td>State {row.place_of_supply}</td>
                            <td className="num">{row.gst_rate_percent}%</td>
                            <td className="num">{inr(row.taxable_amount)}</td>
                            <td className="num">{inr(row.tax_amount)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="card">
              <div className="card-head">
                <h2>GSTR-1 B2B Invoices (Registered Parties)</h2>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Invoice #</th>
                      <th>GSTIN</th>
                      <th>Customer</th>
                      <th>POS</th>
                      <th className="num">Taxable</th>
                      <th className="num">CGST</th>
                      <th className="num">SGST</th>
                      <th className="num">IGST</th>
                      <th className="num">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.gstr1.b2b.length === 0 ? (
                      <tr>
                        <td colSpan={9}>No B2B invoices synced yet.</td>
                      </tr>
                    ) : (
                      summary.gstr1.b2b.map((row) => (
                        <tr key={row.invoice_number}>
                          <td className="mono">{row.invoice_number}</td>
                          <td className="mono">{row.gstin}</td>
                          <td>{row.customer_name}</td>
                          <td>{row.place_of_supply}</td>
                          <td className="num">{inr(row.taxable_amount)}</td>
                          <td className="num">{inr(row.cgst_amount)}</td>
                          <td className="num">{inr(row.sgst_amount)}</td>
                          <td className="num">{inr(row.igst_amount)}</td>
                          <td className="num">
                            <strong>{inr(row.total_amount)}</strong>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card">
              <div className="card-head">
                <h2>HSN / SAC Summary</h2>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>HSN/SAC</th>
                      <th>Unit</th>
                      <th className="num">Qty</th>
                      <th className="num">GST %</th>
                      <th className="num">Taxable</th>
                      <th className="num">CGST</th>
                      <th className="num">SGST</th>
                      <th className="num">IGST</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.gstr1.hsn_summary.map((h) => (
                      <tr key={`${h.hsnSacCode}-${h.unit}-${h.gstRatePercent}`}>
                        <td className="mono">{h.hsnSacCode}</td>
                        <td>{h.unit}</td>
                        <td className="num">{h.totalQuantity}</td>
                        <td className="num">{h.gstRatePercent}%</td>
                        <td className="num">{inr(h.taxableAmount)}</td>
                        <td className="num">{inr(h.cgstAmount)}</td>
                        <td className="num">{inr(h.sgstAmount)}</td>
                        <td className="num">{inr(h.igstAmount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {summary && tab === "jobs" && (
          <div className="card">
            <div className="card-head">
              <h2>Remote Press Job Cards</h2>
              <span className="badge badge-slate">{summary.jobs.length} synced jobs</span>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Job #</th>
                    <th>Title</th>
                    <th>Type</th>
                    <th className="num">Qty</th>
                    <th className="num">Estimate</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.jobs.map((job) => (
                    <tr key={job.id}>
                      <td className="mono">{job.job_number}</td>
                      <td><strong>{job.title}</strong></td>
                      <td><span className="badge badge-blue">{job.job_type}</span></td>
                      <td className="num">{job.quantity.toLocaleString("en-IN")}</td>
                      <td className="num"><strong>{inr(job.estimated_amount)}</strong></td>
                      <td><span className="badge badge-amber">{job.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "admin" && (
          <div className="card">
            <div className="card-head">
              <h2>SaaS Super-Admin — Press Company Tenants</h2>
              <span className="badge badge-blue">{tenants.length} tenants</span>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Company</th>
                    <th>GSTIN</th>
                    <th>Plan</th>
                    <th>Status</th>
                    <th className="num">Devices</th>
                    <th className="num">Invoices</th>
                    <th className="num">Storage Used</th>
                  </tr>
                </thead>
                <tbody>
                  {tenants.map((t) => (
                    <tr key={t.company_id}>
                      <td>
                        <strong>{t.legal_name}</strong>
                        <div className="mono" style={{ fontSize: 11, color: "var(--subtle)" }}>
                          State {t.state_code}
                        </div>
                      </td>
                      <td className="mono">{t.gstin ?? "Unregistered"}</td>
                      <td><span className="badge badge-blue">{t.plan_code}</span></td>
                      <td>
                        <span className={`badge ${t.status === "active" ? "badge-green" : "badge-amber"}`}>
                          {t.status}
                        </span>
                      </td>
                      <td className="num">
                        {t.devices_count} / {t.max_devices}
                      </td>
                      <td className="num">{t.invoices_count}</td>
                      <td className="num">
                        {(t.storage_used_bytes / 1_048_576).toFixed(1)} MB /{" "}
                        {(t.storage_limit_bytes / 1_073_741_824).toFixed(0)} GB
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
