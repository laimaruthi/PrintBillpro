import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarClock,
  ClipboardList,
  CloudUpload,
  FileText,
  IndianRupee,
  Package,
  Plus,
  ReceiptText,
  Wallet,
} from "lucide-react";
import { getIndianFinancialYear } from "@press-billing/core";
import { formatDate, formatInr, getStateName } from "../store/format";
import { tr } from "../store/i18n";
import type { LocalState, NavSection } from "../store/types";

type DashPeriod = "today" | "month" | "fy" | "all";

interface DashboardViewProps {
  state: LocalState;
  onNavigate: (section: NavSection) => void;
  onOpenNewInvoice: () => void;
  onOpenNewJob: () => void;
  onViewInvoice: (invoiceId: string) => void;
}

function getLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getFyStartIso(date: Date): string {
  const year = date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1;
  return `${year}-04-01`;
}

function inPeriod(iso: string | null | undefined, period: DashPeriod, todayIso: string, monthPrefix: string, fyStartIso: string): boolean {
  if (period === "all") return true;
  if (!iso) return false;
  const day = iso.slice(0, 10);
  if (period === "today") return day === todayIso;
  if (period === "month") return day.startsWith(monthPrefix);
  return day >= fyStartIso;
}

export function DashboardView({
  state,
  onNavigate,
  onOpenNewInvoice,
  onOpenNewJob,
  onViewInvoice,
}: DashboardViewProps) {
  const [period, setPeriod] = useState<DashPeriod>("fy");

  const today = useMemo(() => new Date(), []);
  const todayIso = getLocalIsoDate(today);
  const monthPrefix = todayIso.slice(0, 7);
  const fyStartIso = getFyStartIso(today);
  const fy = getIndianFinancialYear(today);

  const finalizedNonChallan = useMemo(
    () =>
      state.invoices.filter(
        (inv) =>
          !inv.is_deleted &&
          inv.status === "finalized" &&
          inv.doc_type !== "delivery_challan" &&
          !state.invoiceExtras[inv.id]?.is_proforma,
      ),
    [state.invoices, state.invoiceExtras],
  );

  // All-time totals keep Receivables accurate regardless of selected period
  const allTimeSalesGross = useMemo(
    () =>
      finalizedNonChallan.reduce(
        (sum, inv) => sum + (inv.doc_type === "credit_note" ? -inv.total_amount : inv.total_amount),
        0,
      ),
    [finalizedNonChallan],
  );
  const allTimePayments = useMemo(
    () =>
      state.payments
        .filter((p) => !p.is_deleted)
        .reduce((sum, p) => sum + p.amount, 0),
    [state.payments],
  );
  const openingBalances = useMemo(
    () =>
      state.customers
        .filter((c) => !c.is_deleted)
        .reduce((sum, c) => sum + c.opening_balance, 0),
    [state.customers],
  );
  const receivables = Math.max(0, allTimeSalesGross + openingBalances - allTimePayments);

  // Period-scoped sales, GST output, Input ITC, collections, and ex-GST profit
  const periodInvoices = useMemo(
    () =>
      finalizedNonChallan.filter((inv) =>
        inPeriod(inv.invoice_date, period, todayIso, monthPrefix, fyStartIso),
      ),
    [finalizedNonChallan, period, todayIso, monthPrefix, fyStartIso],
  );
  const periodBillCount = periodInvoices.filter((inv) => inv.doc_type !== "credit_note").length;

  const periodSalesGross = periodInvoices.reduce(
    (sum, inv) => sum + (inv.doc_type === "credit_note" ? -inv.total_amount : inv.total_amount),
    0,
  );
  const periodSalesTaxable = periodInvoices.reduce(
    (sum, inv) => sum + (inv.doc_type === "credit_note" ? -inv.taxable_amount : inv.taxable_amount),
    0,
  );
  const totalCgst = periodInvoices.reduce(
    (sum, inv) => sum + (inv.doc_type === "credit_note" ? -inv.cgst_amount : inv.cgst_amount),
    0,
  );
  const totalSgst = periodInvoices.reduce(
    (sum, inv) => sum + (inv.doc_type === "credit_note" ? -inv.sgst_amount : inv.sgst_amount),
    0,
  );
  const totalIgst = periodInvoices.reduce(
    (sum, inv) => sum + (inv.doc_type === "credit_note" ? -inv.igst_amount : inv.igst_amount),
    0,
  );
  const totalOutputGst = totalCgst + totalSgst + totalIgst;

  const periodExpenses = useMemo(
    () =>
      state.expenses.filter((e) =>
        inPeriod(e.date, period, todayIso, monthPrefix, fyStartIso),
      ),
    [state.expenses, period, todayIso, monthPrefix, fyStartIso],
  );
  const inputItc = periodExpenses.reduce(
    (sum, e) => sum + (e.cgst_amount || 0) + (e.sgst_amount || 0) + (e.igst_amount || 0),
    0,
  );
  const totalExpensesExGst = periodExpenses.reduce(
    (sum, e) =>
      sum +
      (Number.isFinite(e.taxable_amount) && e.taxable_amount > 0
        ? e.taxable_amount
        : Math.max(0, e.amount - (e.cgst_amount || 0) - (e.sgst_amount || 0) - (e.igst_amount || 0))),
    0,
  );
  const netGstPayable = totalOutputGst - inputItc;
  const estProfitExGst = periodSalesTaxable - totalExpensesExGst;

  const periodPayments = useMemo(
    () =>
      state.payments
        .filter((p) => !p.is_deleted && inPeriod(p.payment_date, period, todayIso, monthPrefix, fyStartIso))
        .reduce((sum, p) => sum + p.amount, 0),
    [state.payments, period, todayIso, monthPrefix, fyStartIso],
  );

  // Recent invoices: exclude deleted, newest first
  const recentInvoices = useMemo(
    () =>
      state.invoices
        .filter((inv) => !inv.is_deleted)
        .slice()
        .sort((a, b) => b.invoice_date.localeCompare(a.invoice_date))
        .slice(0, 6),
    [state.invoices],
  );

  // Open jobs sorted by urgency (due date asc)
  const openJobs = useMemo(
    () =>
      state.jobs
        .filter((j) => !j.is_deleted && !["delivered", "cancelled"].includes(j.status))
        .slice()
        .sort((a, b) => (a.due_date ?? "9999-12-31").localeCompare(b.due_date ?? "9999-12-31")),
    [state.jobs],
  );

  const overdueJobsCount = openJobs.filter(
    (j) => j.due_date && j.due_date.slice(0, 10) < todayIso,
  ).length;
  const dueTodayJobsCount = openJobs.filter(
    (j) => j.due_date && j.due_date.slice(0, 10) === todayIso,
  ).length;
  const lowStockCount = state.materials.filter((m) => m.stock_qty <= m.reorder_level).length;

  const chequePayments = state.payments.filter((p) => !p.is_deleted && p.mode === "cheque");
  const pendingChequesCount = chequePayments.filter((p) => {
    const st = state.chequeStatuses[p.id] ?? "pending";
    return st === "pending" || st === "deposited";
  }).length;
  const bouncedChequesCount = chequePayments.filter(
    (p) => state.chequeStatuses[p.id] === "bounced",
  ).length;

  const overdueCutoff = useMemo(() => {
    const d = new Date(today);
    d.setDate(d.getDate() - (state.notificationSettings.overduePaymentDays || 15));
    return getLocalIsoDate(d);
  }, [today, state.notificationSettings.overduePaymentDays]);
  const overdueBillsCount = useMemo(() => {
    if (receivables <= 0) return 0;
    return finalizedNonChallan.filter(
      (inv) => inv.doc_type !== "credit_note" && inv.invoice_date.slice(0, 10) < overdueCutoff,
    ).length;
  }, [finalizedNonChallan, receivables, overdueCutoff]);

  // 7-day Sales vs Collections mini chart
  const chartDays = useMemo(() => {
    const days: { iso: string; label: string; sales: number; collected: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const iso = getLocalIsoDate(d);
      const label = d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
      const sales = finalizedNonChallan
        .filter((inv) => inv.invoice_date.slice(0, 10) === iso)
        .reduce(
          (sum, inv) => sum + (inv.doc_type === "credit_note" ? -inv.total_amount : inv.total_amount),
          0,
        );
      const collected = state.payments
        .filter((p) => !p.is_deleted && p.payment_date.slice(0, 10) === iso)
        .reduce((sum, p) => sum + p.amount, 0);
      days.push({ iso, label, sales: Math.max(0, sales), collected: Math.max(0, collected) });
    }
    return days;
  }, [today, finalizedNonChallan, state.payments]);
  const chartMax = Math.max(
    1,
    ...chartDays.map((d) => Math.max(d.sales, d.collected)),
  );

  const pendingOutbox = state.outbox.filter((m) => m.status === "pending").length;
  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers]);

  const periodOptions: { id: DashPeriod; label: string }[] = [
    { id: "today", label: tr(state.language, "period_today") },
    { id: "month", label: tr(state.language, "period_month") },
    { id: "fy", label: tr(state.language, "period_fy") },
    { id: "all", label: tr(state.language, "period_all") },
  ];

  return (
    <>
      <div className="hero-banner">
        <div>
          <h2>{state.company.legal_name}</h2>
          <p>
            FY 20{fy} • GSTIN: {state.company.gstin ?? "Unregistered"} •{" "}
            {getStateName(state.company.state_code)} ({state.company.state_code})
          </p>
        </div>
        <div className="hero-actions">
          <button className="btn btn-hero-solid" onClick={onOpenNewInvoice}>
            <Plus size={15} /> {tr(state.language, "btn_new_invoice")}
          </button>
          <button className="btn btn-hero" onClick={onOpenNewJob}>
            <ClipboardList size={15} /> {tr(state.language, "btn_new_job")}
          </button>
          <button className="btn btn-hero" onClick={() => onNavigate("payments")}>
            <Wallet size={15} /> {tr(state.language, "btn_record_advance")}
          </button>
          <button className="btn btn-hero" onClick={() => onNavigate("inventory")}>
            <Package size={15} /> {tr(state.language, "btn_stock_expenses")}
          </button>
        </div>
      </div>

      <div className="dash-toolbar">
        <div className="tabs" role="tablist" aria-label="Dashboard period">
          {periodOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={period === opt.id}
              className={`tab ${period === opt.id ? "active" : ""}`}
              onClick={() => setPeriod(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="attention-strip">
          {overdueJobsCount > 0 && (
            <button type="button" className="attention-pill danger" onClick={() => onNavigate("jobs")}>
              <AlertTriangle size={13} /> {overdueJobsCount} {tr(state.language, "overdue_label")} Job(s)
            </button>
          )}
          {dueTodayJobsCount > 0 && (
            <button type="button" className="attention-pill warning" onClick={() => onNavigate("jobs")}>
              <CalendarClock size={13} /> {dueTodayJobsCount} {tr(state.language, "due_today")}
            </button>
          )}
          {lowStockCount > 0 && (
            <button type="button" className="attention-pill warning" onClick={() => onNavigate("inventory")}>
              <Package size={13} /> {lowStockCount} Low Stock
            </button>
          )}
          {bouncedChequesCount > 0 && (
            <button type="button" className="attention-pill danger" onClick={() => onNavigate("payments")}>
              <ReceiptText size={13} /> {bouncedChequesCount} Bounced Cheque
            </button>
          )}
          {pendingChequesCount > 0 && (
            <button type="button" className="attention-pill info" onClick={() => onNavigate("payments")}>
              <ReceiptText size={13} /> {pendingChequesCount} Cheque(s) Pending
            </button>
          )}
          {overdueBillsCount > 0 && (
            <button type="button" className="attention-pill warning" onClick={() => onNavigate("payments")}>
              <Wallet size={13} /> {overdueBillsCount} Overdue Bill(s)
            </button>
          )}
        </div>
      </div>

      <div className="grid-4">
        <button type="button" className="kpi-card clickable" onClick={() => onNavigate("invoices")}>
          <div className="kpi-top">
            <span>{tr(state.language, "kpi_sales")}</span>
            <div className="kpi-icon">
              <IndianRupee size={18} />
            </div>
          </div>
          <div className="kpi-value">{formatInr(periodSalesGross)}</div>
          <div className="kpi-meta" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>{periodBillCount} {tr(state.language, "finalized_bills")}</span>
            <ArrowUpRight size={13} style={{ opacity: 0.6 }} />
          </div>
        </button>

        <button type="button" className="kpi-card clickable" onClick={() => onNavigate("payments")}>
          <div className="kpi-top">
            <span>{tr(state.language, "kpi_receivables")}</span>
            <div className="kpi-icon amber">
              <Wallet size={18} />
            </div>
          </div>
          <div className="kpi-value">{formatInr(receivables)}</div>
          <div className="kpi-meta" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>{formatInr(periodPayments)} {tr(state.language, "collected_so_far")}</span>
            <ArrowUpRight size={13} style={{ opacity: 0.6 }} />
          </div>
        </button>

        <button type="button" className="kpi-card clickable" onClick={() => onNavigate("jobs")}>
          <div className="kpi-top">
            <span>{tr(state.language, "kpi_active_jobs")}</span>
            <div className="kpi-icon green">
              <ClipboardList size={18} />
            </div>
          </div>
          <div className="kpi-value">{openJobs.length}</div>
          <div className="kpi-meta" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>{tr(state.language, "jobs_meta")}</span>
            <ArrowUpRight size={13} style={{ opacity: 0.6 }} />
          </div>
        </button>

        <button type="button" className="kpi-card clickable" onClick={() => onNavigate("sync")}>
          <div className="kpi-top">
            <span>{tr(state.language, "kpi_outbox")}</span>
            <div className={`kpi-icon ${pendingOutbox > 0 ? "amber" : "green"}`}>
              <CloudUpload size={18} />
            </div>
          </div>
          <div className="kpi-value">{pendingOutbox}</div>
          <div className="kpi-meta" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>
              {pendingOutbox === 0
                ? `Synced (#${state.lastServerSeq})`
                : state.simulatedOnline
                  ? "Ready to push"
                  : "Queued offline"}
            </span>
            <ArrowUpRight size={13} style={{ opacity: 0.6 }} />
          </div>
        </button>
      </div>

      <div className="split-2-1">
        <div style={{ display: "flex", flexDirection: "column", gap: 18, minWidth: 0 }}>
          <div className="card">
            <div className="card-header">
              <h2>{tr(state.language, "sales_vs_collections")}</h2>
              <div className="chart-legend">
                <span><span className="chart-dot sales" />{tr(state.language, "sales_label")}</span>
                <span><span className="chart-dot collected" />{tr(state.language, "collections_label")}</span>
              </div>
            </div>
            <div className="mini-chart">
              {chartDays.map((day) => {
                const salesPct = Math.round((day.sales / chartMax) * 100);
                const colPct = Math.round((day.collected / chartMax) * 100);
                return (
                  <div key={day.iso} className="mini-chart-col">
                    <div className="mini-chart-bars">
                      <div
                        className="mini-bar sales"
                        style={{ height: day.sales > 0 ? `${Math.max(8, salesPct)}%` : "3px", opacity: day.sales > 0 ? 1 : 0.25 }}
                        title={`${day.label} • ${tr(state.language, "sales_label")}: ${formatInr(day.sales)}`}
                      />
                      <div
                        className="mini-bar collected"
                        style={{ height: day.collected > 0 ? `${Math.max(8, colPct)}%` : "3px", opacity: day.collected > 0 ? 1 : 0.25 }}
                        title={`${day.label} • ${tr(state.language, "collections_label")}: ${formatInr(day.collected)}`}
                      />
                    </div>
                    <span className="mini-chart-label">{day.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h2>{tr(state.language, "recent_invoices")}</h2>
              <div className="toolbar">
                <button className="btn btn-sm" onClick={() => onNavigate("invoices")}>
                  {tr(state.language, "view_all")}
                </button>
                <button className="btn btn-primary btn-sm" onClick={onOpenNewInvoice}>
                  <Plus size={14} /> {tr(state.language, "btn_new_invoice")}
                </button>
              </div>
            </div>
            {recentInvoices.length === 0 ? (
              <div className="empty-state" style={{ padding: 24 }}>
                {tr(state.language, "no_invoices_yet")}
              </div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Invoice #</th>
                      <th>Customer</th>
                      <th>Date</th>
                      <th className="num">Total</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentInvoices.map((inv) => {
                      const cust = customerMap.get(inv.customer_id);
                      const isIntra = inv.place_of_supply === state.company.state_code;
                      const isProf = Boolean(state.invoiceExtras[inv.id]?.is_proforma);
                      const docTag =
                        isProf
                          ? "PI"
                          : inv.doc_type === "delivery_challan"
                          ? "DC"
                          : inv.doc_type === "credit_note"
                            ? "CN"
                            : inv.doc_type === "bill_of_supply"
                              ? "BOS"
                              : isIntra
                                ? "CGST+SGST"
                                : "IGST";
                      const tagClass =
                        inv.doc_type === "credit_note"
                          ? "badge-red"
                          : inv.doc_type === "delivery_challan"
                            ? "badge-slate"
                            : isIntra
                              ? "badge-indigo"
                              : "badge-amber";
                      return (
                        <tr
                          key={inv.id}
                          style={{ cursor: "pointer" }}
                          onClick={() => onViewInvoice(inv.id)}
                        >
                          <td>
                            <div className="mono">{inv.invoice_number}</div>
                            <span
                              className={`badge ${tagClass}`}
                              style={{ marginTop: 3, fontSize: 10, padding: "2px 6px" }}
                            >
                              {docTag}
                            </span>
                          </td>
                          <td>{cust?.name ?? "Unknown"}</td>
                          <td style={{ whiteSpace: "nowrap" }}>{formatDate(inv.invoice_date)}</td>
                          <td className="num" style={{ whiteSpace: "nowrap" }}>
                            <strong>
                              {inv.doc_type === "credit_note" ? "−" : ""}
                              {formatInr(inv.total_amount)}
                            </strong>
                          </td>
                          <td>
                            <span
                              className={`badge ${
                                inv.status === "finalized"
                                  ? "badge-green"
                                  : inv.status === "cancelled"
                                    ? "badge-red"
                                    : "badge-slate"
                              }`}
                            >
                              {inv.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div className="card">
            <div className="card-header">
              <h2>{tr(state.language, "gst_summary")}</h2>
              <span className="badge badge-indigo">
                {periodOptions.find((o) => o.id === period)?.label}
              </span>
            </div>
            <div className="summary-box">
              <div className="summary-row">
                <span>{tr(state.language, "cgst_output")}</span>
                <strong>{formatInr(totalCgst)}</strong>
              </div>
              <div className="summary-row">
                <span>{tr(state.language, "sgst_output")}</span>
                <strong>{formatInr(totalSgst)}</strong>
              </div>
              <div className="summary-row">
                <span>{tr(state.language, "igst_output")}</span>
                <strong>{formatInr(totalIgst)}</strong>
              </div>
              <div className="summary-row total">
                <span>{tr(state.language, "total_output_gst")}</span>
                <span>{formatInr(totalOutputGst)}</span>
              </div>
              <div className="summary-row">
                <span>{tr(state.language, "input_itc")}</span>
                <span style={{ color: "var(--success)", fontWeight: 600 }}>
                  −{formatInr(inputItc)}
                </span>
              </div>
              <div
                className="summary-row"
                style={{
                  fontWeight: 700,
                  color: netGstPayable > 0 ? "var(--primary)" : "var(--success)",
                }}
              >
                <span>
                  {netGstPayable >= 0
                    ? tr(state.language, "net_gst_payable")
                    : tr(state.language, "itc_credit")}
                </span>
                <span>{formatInr(Math.abs(netGstPayable))}</span>
              </div>
              <div className="summary-row" style={{ marginTop: 6, paddingTop: 6, borderTop: "1px dashed var(--border-strong)" }}>
                <span>{tr(state.language, "expenses_ex_gst")}</span>
                <span style={{ color: "var(--danger)" }}>
                  −{formatInr(totalExpensesExGst)}
                </span>
              </div>
              <div
                className="summary-row"
                style={{
                  fontWeight: 700,
                  color: estProfitExGst >= 0 ? "var(--success)" : "var(--danger)",
                }}
              >
                <span>{tr(state.language, "est_net_profit")}</span>
                <span>{formatInr(estProfitExGst)}</span>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h2>{tr(state.language, "job_pipeline")}</h2>
              <button className="btn btn-sm" onClick={onOpenNewJob}>
                <Plus size={14} /> {tr(state.language, "btn_new_job")}
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {openJobs.length === 0 ? (
                <div className="empty-state" style={{ padding: 16 }}>
                  {tr(state.language, "no_jobs_yet")}
                </div>
              ) : (
                openJobs.slice(0, 4).map((job) => {
                  const cust = customerMap.get(job.customer_id);
                  const dueDay = job.due_date ? job.due_date.slice(0, 10) : null;
                  const isOverdue = Boolean(dueDay && dueDay < todayIso);
                  const isDueToday = Boolean(dueDay && dueDay === todayIso);
                  return (
                    <button
                      key={job.id}
                      type="button"
                      className="job-row-card"
                      onClick={() => onNavigate("jobs")}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 600, fontSize: 13.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {job.title}
                        </div>
                        <div style={{ fontSize: 12, color: "var(--text-subtle)", marginTop: 2 }}>
                          <span className="mono">{job.job_number}</span>
                          {cust ? ` • ${cust.name}` : ""}
                        </div>
                        {dueDay && (
                          <div style={{ marginTop: 4 }}>
                            <span
                              className={`badge ${isOverdue ? "badge-red" : isDueToday ? "badge-amber" : "badge-slate"}`}
                              style={{ fontSize: 10.5, padding: "2px 7px" }}
                            >
                              {isOverdue
                                ? `${tr(state.language, "overdue_label")}: ${formatDate(dueDay)}`
                                : isDueToday
                                  ? tr(state.language, "due_today")
                                  : `Due ${formatDate(dueDay)}`}
                            </span>
                          </div>
                        )}
                      </div>
                      <span className="badge badge-indigo">{job.status}</span>
                    </button>
                  );
                })
              )}
              <button className="btn btn-sm" onClick={() => onNavigate("jobs")}>
                <FileText size={14} /> {tr(state.language, "manage_jobs")}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
