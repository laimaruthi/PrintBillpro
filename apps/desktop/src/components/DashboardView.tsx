import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  Check,
  ClipboardList,
  Copy,
  FileText,
  GripVertical,
  MessageCircle,
  Package,
  Pencil,
  Plus,
  ReceiptText,
  RotateCcw,
  Search,
  Star,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { getIndianFinancialYear } from "@press-billing/core";
import {
  cloneDashboardItems,
  createDefaultDashboards,
  DASHBOARD_ROLE_LABELS,
  DASHBOARD_WIDGET_CATALOG,
  getVisibleDashboards,
} from "../store/dashboardLayouts";
import { formatDate, formatInr, getStateName } from "../store/format";
import { tr } from "../store/i18n";
import type {
  AppRole,
  CustomDashboardLayout,
  DashboardRoleScope,
  DashboardWidgetId,
  DashboardWidgetItem,
  DashboardWidgetSpan,
  LocalState,
  NavSection,
} from "../store/types";
import { ConfirmDialog, type ConfirmDialogData } from "./ConfirmDialog";

type DashPeriod = "today" | "month" | "fy" | "all";
type CreateTemplate = "copy" | "owner_finance" | "shop_floor" | "blank";

interface DashboardViewProps {
  state: LocalState;
  currentUserId: string;
  currentUserRole: AppRole;
  onNavigate: (section: NavSection) => void;
  onOpenNewInvoice: () => void;
  onOpenNewJob: () => void;
  onViewInvoice: (invoiceId: string) => void;
  onUpdateDashboards: (dashboards: CustomDashboardLayout[]) => void;
  onSetDefaultDashboard: (dashboardId: string) => void;
  onNotify: (message: string) => void;
}

const SPAN_OPTIONS: { span: DashboardWidgetSpan; label: string }[] = [
  { span: 3, label: "S" },
  { span: 4, label: "⅓" },
  { span: 6, label: "M" },
  { span: 8, label: "L" },
  { span: 12, label: "Full" },
];

const PAYMENT_MODE_LABELS: Record<string, string> = {
  cash: "Cash Counter",
  upi: "UPI / PhonePe QR",
  bank_transfer: "Bank / NEFT / RTGS",
  cheque: "Cheque / PDC",
  card: "Card Swipe",
};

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

function inPeriod(
  iso: string | null | undefined,
  period: DashPeriod,
  todayIso: string,
  monthPrefix: string,
  fyStartIso: string,
): boolean {
  if (period === "all") return true;
  if (!iso) return false;
  const day = iso.slice(0, 10);
  if (period === "today") return day === todayIso;
  if (period === "month") return day.startsWith(monthPrefix);
  return day >= fyStartIso;
}

function getWidgetAccent(id: DashboardWidgetId): string {
  if (id === "kpi_sales" || id === "kpi_itc") return "";
  if (id === "kpi_due" || id === "kpi_cheques") return "accent-amber";
  if (id === "kpi_jobs" || id === "kpi_today_cash") return "accent-green";
  if (id === "kpi_outbox") return "accent-lime";
  if (id === "kpi_lowstock") return "accent-red";
  return "";
}

function normalizePhoneForWa(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length >= 11) return digits;
  return null;
}

export function DashboardView({
  state,
  currentUserId,
  currentUserRole,
  onNavigate,
  onOpenNewInvoice,
  onOpenNewJob,
  onViewInvoice,
  onUpdateDashboards,
  onSetDefaultDashboard,
  onNotify,
}: DashboardViewProps) {
  const [period, setPeriod] = useState<DashPeriod>("fy");

  const visibleDashboards = useMemo(
    () => getVisibleDashboards(state.customDashboards, currentUserRole),
    [state.customDashboards, currentUserRole],
  );
  const userDefaultId = state.defaultDashboardByUser[currentUserId] ?? visibleDashboards[0]?.id ?? "default";

  const [activeDashboardId, setActiveDashboardId] = useState<string>(() => {
    const match = visibleDashboards.find((d) => d.id === userDefaultId);
    return match ? match.id : visibleDashboards[0]?.id ?? "default";
  });

  useEffect(() => {
    if (!visibleDashboards.some((d) => d.id === activeDashboardId)) {
      setActiveDashboardId(visibleDashboards[0]?.id ?? "default");
    }
  }, [visibleDashboards, activeDashboardId]);

  const activeDashboard =
    visibleDashboards.find((d) => d.id === activeDashboardId) ?? visibleDashboards[0]!;

  const [editMode, setEditMode] = useState(false);
  const [draftItems, setDraftItems] = useState<DashboardWidgetItem[]>([]);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [libSearch, setLibSearch] = useState("");
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogData | null>(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newDashName, setNewDashName] = useState("");
  const [newDashRole, setNewDashRole] = useState<DashboardRoleScope>(
    currentUserRole === "owner" ? "all" : currentUserRole,
  );
  const [newDashTemplate, setNewDashTemplate] = useState<CreateTemplate>("copy");

  const currentItems = editMode ? draftItems : activeDashboard.items;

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
    () => state.payments.filter((p) => !p.is_deleted).reduce((sum, p) => sum + p.amount, 0),
    [state.payments],
  );
  const openingBalances = useMemo(
    () => state.customers.filter((c) => !c.is_deleted).reduce((sum, c) => sum + c.opening_balance, 0),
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
    () => state.expenses.filter((e) => inPeriod(e.date, period, todayIso, monthPrefix, fyStartIso)),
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

  const periodPaymentRows = useMemo(
    () =>
      state.payments.filter(
        (p) => !p.is_deleted && inPeriod(p.payment_date, period, todayIso, monthPrefix, fyStartIso),
      ),
    [state.payments, period, todayIso, monthPrefix, fyStartIso],
  );
  const periodPayments = periodPaymentRows.reduce((sum, p) => sum + p.amount, 0);

  // Today's Cash & UPI breakdown
  const todayPaymentRows = useMemo(
    () => state.payments.filter((p) => !p.is_deleted && p.payment_date.slice(0, 10) === todayIso),
    [state.payments, todayIso],
  );
  const todayCollectedTotal = todayPaymentRows.reduce((sum, p) => sum + p.amount, 0);
  const todayCashTotal = todayPaymentRows
    .filter((p) => p.mode === "cash")
    .reduce((sum, p) => sum + p.amount, 0);
  const todayUpiTotal = todayPaymentRows
    .filter((p) => p.mode === "upi")
    .reduce((sum, p) => sum + p.amount, 0);

  // Payment mode split for period
  const paymentModeSplit = useMemo(() => {
    const totals = new Map<string, number>();
    for (const p of periodPaymentRows) {
      totals.set(p.mode, (totals.get(p.mode) ?? 0) + p.amount);
    }
    const rows = Array.from(totals.entries())
      .map(([mode, amount]) => ({
        mode,
        label: PAYMENT_MODE_LABELS[mode] ?? mode.replace(/_/g, " ").toUpperCase(),
        amount,
        pct: periodPayments > 0 ? Math.round((amount / periodPayments) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);
    return rows;
  }, [periodPaymentRows, periodPayments]);

  const recentInvoices = useMemo(
    () =>
      state.invoices
        .filter((inv) => !inv.is_deleted)
        .slice()
        .sort((a, b) => b.invoice_date.localeCompare(a.invoice_date))
        .slice(0, 6),
    [state.invoices],
  );

  const openJobs = useMemo(
    () =>
      state.jobs
        .filter((j) => !j.is_deleted && !["delivered", "cancelled"].includes(j.status))
        .slice()
        .sort((a, b) => (a.due_date ?? "9999-12-31").localeCompare(b.due_date ?? "9999-12-31")),
    [state.jobs],
  );

  const overdueJobsCount = openJobs.filter((j) => j.due_date && j.due_date.slice(0, 10) < todayIso).length;
  const dueTodayJobsCount = openJobs.filter((j) => j.due_date && j.due_date.slice(0, 10) === todayIso).length;
  const lowStockMaterials = state.materials.filter((m) => m.stock_qty <= m.reorder_level);
  const lowStockCount = lowStockMaterials.length;

  const chequePayments = state.payments.filter((p) => !p.is_deleted && p.mode === "cheque");
  const pendingCheques = chequePayments.filter((p) => {
    const st = state.chequeStatuses[p.id] ?? "pending";
    return st === "pending" || st === "deposited";
  });
  const pendingChequesCount = pendingCheques.length;
  const pendingChequesAmount = pendingCheques.reduce((sum, p) => sum + p.amount, 0);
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

  // Machine-wise active job load
  const machineLoadRows = useMemo(() => {
    const counts = new Map<string, number>();
    let unassigned = 0;
    for (const j of openJobs) {
      const mid = state.jobMachines[j.id];
      if (!mid) {
        unassigned += 1;
      } else {
        counts.set(mid, (counts.get(mid) ?? 0) + 1);
      }
    }
    const maxCount = Math.max(1, unassigned, ...Array.from(counts.values()));
    const rows = state.machines.map((m) => {
      const count = counts.get(m.id) ?? 0;
      return { id: m.id, name: m.name, count, pct: Math.round((count / maxCount) * 100) };
    });
    if (unassigned > 0) {
      rows.push({
        id: "__unassigned",
        name: "Unassigned Jobs",
        count: unassigned,
        pct: Math.round((unassigned / maxCount) * 100),
      });
    }
    return rows;
  }, [openJobs, state.machines, state.jobMachines]);

  // Overdue customer balance list for WhatsApp reminders
  const customerDueRows = useMemo(() => {
    const activeCustomers = state.customers.filter((c) => !c.is_deleted);
    return activeCustomers
      .map((c) => {
        const billed = finalizedNonChallan
          .filter((inv) => inv.customer_id === c.id)
          .reduce((sum, inv) => sum + (inv.doc_type === "credit_note" ? -inv.total_amount : inv.total_amount), 0);
        const paid = state.payments
          .filter((p) => !p.is_deleted && p.customer_id === c.id)
          .reduce((sum, p) => sum + p.amount, 0);
        const balance = billed + c.opening_balance - paid;
        return { customer: c, balance };
      })
      .filter((row) => row.balance > 0.5)
      .sort((a, b) => b.balance - a.balance)
      .slice(0, 5);
  }, [state.customers, finalizedNonChallan, state.payments]);

  // Staff attendance summary for current month
  const staffAttendanceRows = useMemo(() => {
    const activeEmps = state.employees.filter((e) => e.is_active !== false);
    return activeEmps.slice(0, 6).map((emp) => {
      const rec =
        state.attendanceRecords[`${emp.id}__${monthPrefix}`] ??
        state.attendanceRecords[`${monthPrefix}_${emp.id}`] ??
        state.attendanceRecords[emp.id];
      return { emp, rec };
    });
  }, [state.employees, state.attendanceRecords, monthPrefix]);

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
  const chartMax = Math.max(1, ...chartDays.map((d) => Math.max(d.sales, d.collected)));

  const pendingOutbox = state.outbox.filter((m) => m.status === "pending").length;
  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers]);

  const periodOptions: { id: DashPeriod; label: string }[] = [
    { id: "today", label: tr(state.language, "period_today") },
    { id: "month", label: tr(state.language, "period_month") },
    { id: "fy", label: tr(state.language, "period_fy") },
    { id: "all", label: tr(state.language, "period_all") },
  ];

  // --- Custom Dashboard Actions ---
  const enterEditMode = () => {
    setDraftItems(cloneDashboardItems(activeDashboard.items));
    setEditMode(true);
  };

  const cancelEditMode = () => {
    setEditMode(false);
    setDraftItems([]);
    setDragIndex(null);
    setDragOverIndex(null);
  };

  const saveEditMode = () => {
    const next = state.customDashboards.map((d) =>
      d.id === activeDashboard.id ? { ...d, items: cloneDashboardItems(draftItems) } : d,
    );
    onUpdateDashboards(next);
    setEditMode(false);
    setDraftItems([]);
    onNotify(`Saved "${activeDashboard.name}" layout.`);
  };

  const resetActiveLayout = () => {
    const preset = createDefaultDashboards().find((p) => p.id === activeDashboard.id);
    if (preset) {
      setDraftItems(cloneDashboardItems(preset.items));
      onNotify(`Reset "${activeDashboard.name}" to default cards.`);
    } else {
      setDraftItems([]);
      onNotify("Cleared custom dashboard cards.");
    }
  };

  const openCreateModal = (template: CreateTemplate = "copy", prefillName = "") => {
    setNewDashTemplate(template);
    setNewDashName(prefillName);
    setNewDashRole(currentUserRole === "owner" ? "all" : currentUserRole);
    setShowCreateModal(true);
  };

  const handleCreateDashboard = () => {
    const name = newDashName.trim() || "My Custom View";
    const defaults = createDefaultDashboards();
    let items: DashboardWidgetItem[] = [];
    if (newDashTemplate === "copy") {
      items = cloneDashboardItems(editMode ? draftItems : activeDashboard.items);
    } else if (newDashTemplate === "owner_finance") {
      items = cloneDashboardItems(defaults.find((d) => d.id === "owner_finance")!.items);
    } else if (newDashTemplate === "shop_floor") {
      items = cloneDashboardItems(defaults.find((d) => d.id === "shop_floor")!.items);
    }
    const created: CustomDashboardLayout = {
      id: `custom_${Date.now()}`,
      name,
      role: newDashRole,
      builtin: false,
      items,
    };
    onUpdateDashboards([...state.customDashboards, created]);
    setActiveDashboardId(created.id);
    setDraftItems(cloneDashboardItems(created.items));
    setEditMode(true);
    setShowCreateModal(false);
    setNewDashName("");
    onNotify(`Created "${name}" — drag or toggle widgets to customize.`);
  };

  const requestDeleteDashboard = () => {
    if (activeDashboard.builtin) return;
    setConfirmDialog({
      title: `Delete "${activeDashboard.name}"?`,
      message: "This custom dashboard layout will be removed. Your invoices, jobs, and data are not affected.",
      confirmLabel: "Delete View",
      tone: "danger",
      onConfirm: () => {
        const remaining = state.customDashboards.filter((d) => d.id !== activeDashboard.id);
        onUpdateDashboards(remaining.length > 0 ? remaining : createDefaultDashboards());
        setEditMode(false);
        setDraftItems([]);
        setActiveDashboardId(remaining[0]?.id ?? "default");
        onNotify(`Deleted "${activeDashboard.name}".`);
      },
    });
  };

  const setItemSpan = (idx: number, span: DashboardWidgetSpan) => {
    setDraftItems((prev) => prev.map((it, i) => (i === idx ? { ...it, span } : it)));
  };

  const moveItem = (idx: number, delta: -1 | 1) => {
    setDraftItems((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const temp = next[idx]!;
      next[idx] = next[target]!;
      next[target] = temp;
      return next;
    });
  };

  const removeItem = (idx: number) => {
    setDraftItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const toggleWidgetInDraft = (widgetId: DashboardWidgetId) => {
    setDraftItems((prev) => {
      const existing = prev.findIndex((i) => i.id === widgetId);
      if (existing >= 0) return prev.filter((_, i) => i !== existing);
      const meta = DASHBOARD_WIDGET_CATALOG.find((w) => w.id === widgetId);
      return [...prev, { id: widgetId, span: meta?.defaultSpan ?? 6 }];
    });
  };

  const handleDropOnCard = (targetIdx: number) => {
    setDragOverIndex(null);
    if (dragIndex === null || dragIndex === targetIdx) {
      setDragIndex(null);
      return;
    }
    setDraftItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(dragIndex, 1);
      if (moved) next.splice(targetIdx, 0, moved);
      return next;
    });
    setDragIndex(null);
  };

  const renderWidget = (id: DashboardWidgetId) => {
    switch (id) {
      case "hero":
        return (
          <div className="hero-banner cdash-hero-inner">
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <h2>{state.company.legal_name}</h2>
                <span className="badge badge-indigo">FY 20{fy}</span>
                <span className="badge badge-slate mono" style={{ fontSize: 11 }}>
                  {state.company.gstin ?? "Unregistered"}
                </span>
              </div>
              <p>
                {getStateName(state.company.state_code)} ({state.company.state_code}) • {state.branches.length} branch(es) connected • Ready to bill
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
        );

      case "kpi_sales":
        return (
          <button type="button" className="kpi-card clickable cdash-fill" onClick={() => !editMode && onNavigate("invoices")}>
            <div className="kpi-top">
              <span>{tr(state.language, "kpi_sales")}</span>
              <span className="badge badge-indigo" style={{ fontSize: 10.5, padding: "2px 8px" }}>
                {periodBillCount} bills
              </span>
            </div>
            <div className="kpi-value">{formatInr(periodSalesGross)}</div>
            <div className="kpi-meta cdash-meta-row">
              <span>{periodBillCount} {tr(state.language, "finalized_bills")}</span>
              <ArrowUpRight size={13} style={{ opacity: 0.6 }} />
            </div>
          </button>
        );

      case "kpi_due":
        return (
          <button type="button" className="kpi-card clickable accent-amber cdash-fill" onClick={() => !editMode && onNavigate("payments")}>
            <div className="kpi-top">
              <span>{tr(state.language, "kpi_receivables")}</span>
              <span className="badge badge-amber" style={{ fontSize: 10.5, padding: "2px 8px" }}>
                {receivables > 0 ? "Due" : "Clear"}
              </span>
            </div>
            <div className="kpi-value">{formatInr(receivables)}</div>
            <div className="kpi-meta cdash-meta-row">
              <span>{formatInr(periodPayments)} {tr(state.language, "collected_so_far")}</span>
              <ArrowUpRight size={13} style={{ opacity: 0.6 }} />
            </div>
          </button>
        );

      case "kpi_jobs":
        return (
          <button type="button" className="kpi-card clickable accent-green cdash-fill" onClick={() => !editMode && onNavigate("jobs")}>
            <div className="kpi-top">
              <span>{tr(state.language, "kpi_active_jobs")}</span>
              <span className="badge badge-green" style={{ fontSize: 10.5, padding: "2px 8px" }}>
                Live
              </span>
            </div>
            <div className="kpi-value">{openJobs.length}</div>
            <div className="kpi-meta cdash-meta-row">
              <span>{tr(state.language, "jobs_meta")}</span>
              <ArrowUpRight size={13} style={{ opacity: 0.6 }} />
            </div>
          </button>
        );

      case "kpi_outbox":
        return (
          <button type="button" className="kpi-card clickable accent-lime cdash-fill" onClick={() => !editMode && onNavigate("sync")}>
            <div className="kpi-top">
              <span>{tr(state.language, "kpi_outbox")}</span>
              <span className={`badge ${pendingOutbox > 0 ? "badge-amber" : "badge-green"}`} style={{ fontSize: 10.5, padding: "2px 8px" }}>
                {pendingOutbox > 0 ? "Pending" : "OK"}
              </span>
            </div>
            <div className="kpi-value">{pendingOutbox}</div>
            <div className="kpi-meta cdash-meta-row">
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
        );

      case "kpi_itc":
        return (
          <button type="button" className="kpi-card clickable cdash-fill" onClick={() => !editMode && onNavigate("accounting")}>
            <div className="kpi-top">
              <span>{netGstPayable >= 0 ? tr(state.language, "net_gst_payable") : tr(state.language, "itc_credit")}</span>
              <span className="badge badge-indigo" style={{ fontSize: 10.5, padding: "2px 8px" }}>
                ITC
              </span>
            </div>
            <div className="kpi-value">{formatInr(Math.abs(netGstPayable))}</div>
            <div className="kpi-meta cdash-meta-row">
              <span>Out {formatInr(totalOutputGst)} − ITC {formatInr(inputItc)}</span>
              <ArrowUpRight size={13} style={{ opacity: 0.6 }} />
            </div>
          </button>
        );

      case "kpi_today_cash":
        return (
          <button type="button" className="kpi-card clickable accent-green cdash-fill" onClick={() => !editMode && onNavigate("payments")}>
            <div className="kpi-top">
              <span>Today&apos;s Cash &amp; UPI</span>
              <span className="badge badge-green" style={{ fontSize: 10.5, padding: "2px 8px" }}>
                Today
              </span>
            </div>
            <div className="kpi-value">{formatInr(todayCollectedTotal)}</div>
            <div className="kpi-meta cdash-meta-row">
              <span>Cash {formatInr(todayCashTotal)} • UPI {formatInr(todayUpiTotal)}</span>
              <ArrowUpRight size={13} style={{ opacity: 0.6 }} />
            </div>
          </button>
        );

      case "kpi_cheques":
        return (
          <button type="button" className="kpi-card clickable accent-amber cdash-fill" onClick={() => !editMode && onNavigate("payments")}>
            <div className="kpi-top">
              <span>Pending Cheques</span>
              <span className={`badge ${bouncedChequesCount > 0 ? "badge-red" : "badge-amber"}`} style={{ fontSize: 10.5, padding: "2px 8px" }}>
                {pendingChequesCount} PDC
              </span>
            </div>
            <div className="kpi-value">{formatInr(pendingChequesAmount)}</div>
            <div className="kpi-meta cdash-meta-row">
              <span>{bouncedChequesCount > 0 ? `${bouncedChequesCount} bounced` : "Awaiting clearance"}</span>
              <ArrowUpRight size={13} style={{ opacity: 0.6 }} />
            </div>
          </button>
        );

      case "kpi_lowstock":
        return (
          <button type="button" className="kpi-card clickable accent-red cdash-fill" onClick={() => !editMode && onNavigate("inventory")}>
            <div className="kpi-top">
              <span>Low Stock Alerts</span>
              <span className={`badge ${lowStockCount > 0 ? "badge-red" : "badge-green"}`} style={{ fontSize: 10.5, padding: "2px 8px" }}>
                {lowStockCount > 0 ? "Reorder" : "OK"}
              </span>
            </div>
            <div className="kpi-value">{lowStockCount}</div>
            <div className="kpi-meta cdash-meta-row">
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {lowStockCount > 0
                  ? lowStockMaterials.slice(0, 2).map((m) => m.name).join(", ")
                  : "All materials stocked"}
              </span>
              <ArrowUpRight size={13} style={{ opacity: 0.6 }} />
            </div>
          </button>
        );

      case "chart_7d":
        return (
          <div className="card cdash-fill">
            <div className="card-header">
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <h2>{tr(state.language, "sales_vs_collections")}</h2>
                <span className="badge badge-indigo" style={{ fontSize: 11 }}>
                  Total 7d: {formatInr(chartDays.reduce((s, d) => s + d.sales, 0))}
                </span>
              </div>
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
        );

      case "gst_summary":
        return (
          <div className="card cdash-fill">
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
                <span style={{ color: "var(--success)", fontWeight: 600 }}>−{formatInr(inputItc)}</span>
              </div>
              <div
                className="summary-row"
                style={{ fontWeight: 700, color: netGstPayable > 0 ? "var(--primary)" : "var(--success)" }}
              >
                <span>
                  {netGstPayable >= 0 ? tr(state.language, "net_gst_payable") : tr(state.language, "itc_credit")}
                </span>
                <span>{formatInr(Math.abs(netGstPayable))}</span>
              </div>
              <div className="summary-row" style={{ marginTop: 6, paddingTop: 6, borderTop: "1px dashed var(--border-strong)" }}>
                <span>{tr(state.language, "expenses_ex_gst")}</span>
                <span style={{ color: "var(--danger)" }}>−{formatInr(totalExpensesExGst)}</span>
              </div>
              <div
                className="summary-row"
                style={{ fontWeight: 700, color: estProfitExGst >= 0 ? "var(--success)" : "var(--danger)" }}
              >
                <span>{tr(state.language, "est_net_profit")}</span>
                <span>{formatInr(estProfitExGst)}</span>
              </div>
            </div>
          </div>
        );

      case "machine_load":
        return (
          <div className="card cdash-fill">
            <div className="card-header">
              <h2>Machine-wise Job Load</h2>
              <span className="badge badge-green">{openJobs.length} active</span>
            </div>
            {machineLoadRows.length === 0 ? (
              <div className="empty-state" style={{ padding: 18 }}>No press machines configured yet.</div>
            ) : (
              <div className="cdash-progress-list">
                {machineLoadRows.map((row, idx) => (
                  <div key={row.id} className="cdash-prog-row">
                    <div className="cdash-prog-head">
                      <span>{row.name}</span>
                      <strong>{row.count} job{row.count === 1 ? "" : "s"}</strong>
                    </div>
                    <div className="cdash-prog-track">
                      <div
                        className="cdash-prog-fill"
                        style={{
                          width: `${Math.max(row.count > 0 ? 10 : 0, row.pct)}%`,
                          background:
                            idx % 3 === 0
                              ? "linear-gradient(90deg, #6366f1, #38bdf8)"
                              : idx % 3 === 1
                                ? "linear-gradient(90deg, #10b981, #34d399)"
                                : "linear-gradient(90deg, #f59e0b, #fb923c)",
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );

      case "pay_modes":
        return (
          <div className="card cdash-fill">
            <div className="card-header">
              <h2>Payment Mode Split</h2>
              <span className="badge badge-indigo">{formatInr(periodPayments)}</span>
            </div>
            {paymentModeSplit.length === 0 ? (
              <div className="empty-state" style={{ padding: 18 }}>No payments recorded in this period.</div>
            ) : (
              <div className="summary-box">
                {paymentModeSplit.map((row) => (
                  <div key={row.mode} className="summary-row">
                    <span>{row.label}</span>
                    <strong>
                      {formatInr(row.amount)} <span style={{ color: "var(--text-subtle)", fontWeight: 600 }}>({row.pct}%)</span>
                    </strong>
                  </div>
                ))}
              </div>
            )}
          </div>
        );

      case "tbl_invoices":
        return (
          <div className="card cdash-fill">
            <div className="card-header">
              <h2>{tr(state.language, "recent_invoices")}</h2>
              <div className="toolbar">
                <button className="btn btn-sm btn-pill" onClick={() => onNavigate("invoices")}>
                  {tr(state.language, "view_all")}
                </button>
                <button className="btn btn-hero-solid btn-sm" onClick={onOpenNewInvoice}>
                  <Plus size={14} /> {tr(state.language, "btn_new_invoice")}
                </button>
              </div>
            </div>
            {recentInvoices.length === 0 ? (
              <div className="empty-state" style={{ padding: 24 }}>{tr(state.language, "no_invoices_yet")}</div>
            ) : (
              <div className="table-wrap dash-inv-table">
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
                      const docTag = isProf
                        ? "PI"
                        : inv.doc_type === "delivery_challan"
                          ? "DC"
                          : inv.doc_type === "credit_note"
                            ? "CN"
                            : inv.doc_type === "bill_of_supply"
                              ? "BOS"
                              : isIntra
                                ? "CGST"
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
                        <tr key={inv.id} style={{ cursor: "pointer" }} onClick={() => !editMode && onViewInvoice(inv.id)}>
                          <td>
                            <div className="dash-inv-inline">
                              <span className="mono">{inv.invoice_number}</span>
                              <span className={`badge ${tagClass}`} style={{ fontSize: 9.5, padding: "1.5px 6px" }}>
                                {docTag}
                              </span>
                            </div>
                          </td>
                          <td className="dash-cust-ellipsis" title={cust?.name ?? "Unknown"}>
                            {cust?.name ?? "Unknown"}
                          </td>
                          <td style={{ whiteSpace: "nowrap" }}>{formatDate(inv.invoice_date)}</td>
                          <td className="num" style={{ whiteSpace: "nowrap" }}>
                            <strong>
                              {inv.doc_type === "credit_note" ? "−" : ""}
                              {formatInr(inv.total_amount)}
                            </strong>
                          </td>
                          <td>
                            <span className={`badge ${inv.status === "finalized" ? "badge-green" : inv.status === "cancelled" ? "badge-red" : "badge-slate"}`}>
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
        );

      case "tbl_jobs":
        return (
          <div className="card cdash-fill">
            <div className="card-header">
              <h2>{tr(state.language, "job_pipeline")}</h2>
              <button className="btn btn-sm btn-pill" onClick={onOpenNewJob}>
                <Plus size={14} /> {tr(state.language, "btn_new_job")}
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {openJobs.length === 0 ? (
                <div className="empty-state" style={{ padding: 16 }}>{tr(state.language, "no_jobs_yet")}</div>
              ) : (
                openJobs.slice(0, 4).map((job) => {
                  const cust = customerMap.get(job.customer_id);
                  const dueDay = job.due_date ? job.due_date.slice(0, 10) : null;
                  const isOverdue = Boolean(dueDay && dueDay < todayIso);
                  const isDueToday = Boolean(dueDay && dueDay === todayIso);
                  const stageClass =
                    job.status === "printing"
                      ? "badge-amber"
                      : job.status === "designing"
                        ? "badge-purple"
                        : job.status === "approved"
                          ? "badge-blue"
                          : job.status === "finishing"
                            ? "badge-cyan"
                            : job.status === "ready"
                              ? "badge-green"
                              : "badge-slate";
                  return (
                    <button key={job.id} type="button" className="job-row-card" onClick={() => !editMode && onNavigate("jobs")}>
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
                            <span className={`badge ${isOverdue ? "badge-red" : isDueToday ? "badge-amber" : "badge-slate"}`} style={{ fontSize: 10.5, padding: "2px 7px" }}>
                              {isOverdue
                                ? `${tr(state.language, "overdue_label")}: ${formatDate(dueDay)}`
                                : isDueToday
                                  ? tr(state.language, "due_today")
                                  : `Due ${formatDate(dueDay)}`}
                            </span>
                          </div>
                        )}
                      </div>
                      <span className={`badge ${stageClass}`}>{job.status}</span>
                    </button>
                  );
                })
              )}
              <button className="btn btn-sm btn-pill" onClick={() => onNavigate("jobs")}>
                <FileText size={14} /> {tr(state.language, "manage_jobs")}
              </button>
            </div>
          </div>
        );

      case "tbl_overdue":
        return (
          <div className="card cdash-fill">
            <div className="card-header">
              <h2>Overdue WhatsApp Reminders</h2>
              <button className="btn btn-sm" onClick={() => onNavigate("payments")}>
                {tr(state.language, "view_all")}
              </button>
            </div>
            {customerDueRows.length === 0 ? (
              <div className="empty-state" style={{ padding: 18 }}>All customer balances are clear.</div>
            ) : (
              <div className="summary-box">
                {customerDueRows.map(({ customer, balance }) => {
                  const waPhone = normalizePhoneForWa(customer.phone);
                  const msg = encodeURIComponent(
                    `Hello ${customer.name}, friendly reminder from ${state.company.legal_name} for pending balance of ${formatInr(balance)}. Thank you!`,
                  );
                  return (
                    <div key={customer.id} className="summary-row" style={{ gap: 10 }}>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {customer.name}
                        </div>
                        <div style={{ fontSize: 11.5, color: "var(--text-subtle)" }}>
                          Due: <strong style={{ color: "var(--danger)" }}>{formatInr(balance)}</strong>
                        </div>
                      </div>
                      {waPhone ? (
                        <a
                          href={`https://wa.me/${waPhone}?text=${msg}`}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-sm btn-primary"
                          onClick={(e) => editMode && e.preventDefault()}
                        >
                          <MessageCircle size={13} /> WhatsApp
                        </a>
                      ) : (
                        <button type="button" className="btn btn-sm" onClick={() => !editMode && onNavigate("payments")}>
                          Ledger
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );

      case "tbl_staff":
        return (
          <div className="card cdash-fill">
            <div className="card-header">
              <h2>Staff Attendance Summary</h2>
              <button className="btn btn-sm" onClick={() => onNavigate("staff_salary")}>
                Open Staff
              </button>
            </div>
            {staffAttendanceRows.length === 0 ? (
              <div className="empty-state" style={{ padding: 18 }}>No employees added yet.</div>
            ) : (
              <div className="summary-box">
                {staffAttendanceRows.map(({ emp, rec }) => (
                  <div key={emp.id} className="summary-row">
                    <div>
                      <div style={{ fontWeight: 600 }}>{emp.name}</div>
                      <div style={{ fontSize: 11.5, color: "var(--text-subtle)" }}>{emp.designation}</div>
                    </div>
                    {rec ? (
                      <span className={`badge ${rec.lop_days > 0 ? "badge-amber" : "badge-green"}`}>
                        {rec.present_days}/{rec.working_days}d
                        {rec.lop_days > 0 ? ` • ${rec.lop_days} LOP` : ""}
                        {(rec.permission_hours ?? 0) > 0 ? ` • ${rec.permission_hours}h` : ""}
                      </span>
                    ) : (
                      <span className="badge badge-slate">No entry</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
    }
  };

  const activeWidgetIds = new Set(draftItems.map((i) => i.id));
  const filteredCats = (["Overview", "KPI Cards", "Charts", "Tables & Lists"] as const).map((cat) => {
    const q = libSearch.trim().toLowerCase();
    return {
      cat,
      items: DASHBOARD_WIDGET_CATALOG.filter(
        (w) =>
          w.category === cat &&
          (!q || w.name.toLowerCase().includes(q) || w.desc.toLowerCase().includes(q)),
      ),
    };
  });

  const isDefault = activeDashboard.id === userDefaultId;

  return (
    <div className={`cdash-root ${editMode ? "cdash-editing" : ""}`}>
      {/* Saved Custom Dashboard Switcher */}
      <div className="cdash-bar">
        <div className="cdash-tabs" role="tablist" aria-label="Saved dashboards">
          {visibleDashboards.map((dash) => (
            <button
              key={dash.id}
              type="button"
              role="tab"
              aria-selected={dash.id === activeDashboard.id}
              className={`cdash-tab ${dash.id === activeDashboard.id ? "active" : ""}`}
              onClick={() => {
                if (editMode) cancelEditMode();
                setActiveDashboardId(dash.id);
              }}
            >
              {dash.id === userDefaultId && <Star size={12} fill="currentColor" />}
              <span>{dash.name}</span>
              <span className="cdash-role-chip">{DASHBOARD_ROLE_LABELS[dash.role]}</span>
            </button>
          ))}
        </div>

        <div className="cdash-actions">
          <button
            type="button"
            className="btn btn-sm cdash-new-btn"
            onClick={() => openCreateModal("copy", "")}
            title="Create a new custom dashboard"
          >
            <Plus size={13} /> New
          </button>
          <button
            type="button"
            className={`btn btn-sm ${isDefault ? "cdash-default-on" : ""}`}
            onClick={() => onSetDefaultDashboard(activeDashboard.id)}
            title="Set as your default login dashboard"
          >
            <Star size={13} fill={isDefault ? "currentColor" : "none"} />
            {isDefault ? "Default" : "Set Default"}
          </button>

          {editMode ? (
            <>
              {!activeDashboard.builtin && (
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={requestDeleteDashboard}
                >
                  <Trash2 size={13} /> Delete
                </button>
              )}
              <button type="button" className="btn btn-sm" onClick={cancelEditMode}>
                Cancel
              </button>
              <button type="button" className="btn btn-sm btn-hero-solid" onClick={saveEditMode}>
                <Check size={14} /> Save Layout
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-sm cdash-edit-btn" onClick={enterEditMode}>
              <Pencil size={13} /> Customize
            </button>
          )}
        </div>
      </div>

      {/* Edit Mode Banner */}
      {editMode && (
        <div className="cdash-edit-banner">
          <span>
            Editing <strong>&ldquo;{activeDashboard.name}&rdquo;</strong> — drag cards to reorder, click{" "}
            <strong>S / ⅓ / M / L / Full</strong> to resize, or toggle widgets on the right.
          </span>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button type="button" className="btn btn-sm" onClick={resetActiveLayout}>
              <RotateCcw size={13} /> Reset
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => openCreateModal("copy", `${activeDashboard.name} Copy`)}
            >
              <Copy size={13} /> Save As New
            </button>
          </div>
        </div>
      )}

      {/* Period Filter + Attention Strip */}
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

      {/* Main 12-Col Canvas + Sticky Widget Library Drawer */}
      <div className={`cdash-workspace ${editMode ? "with-drawer" : ""}`}>
        <div className="cdash-grid">
          {currentItems.length === 0 ? (
            <div className="cdash-empty span-12">
              {editMode
                ? "This dashboard is empty — turn any widget ON in the Widget Library to the right."
                : "No widgets selected for this dashboard yet. Click Customize to add widgets."}
            </div>
          ) : (
            currentItems.map((item, idx) => {
              const meta = DASHBOARD_WIDGET_CATALOG.find((w) => w.id === item.id);
              const accentClass = getWidgetAccent(item.id);
              return (
                <div
                  key={`${item.id}-${idx}`}
                  className={`cdash-slot span-${item.span} ${accentClass} ${dragIndex === idx ? "dragging" : ""} ${dragOverIndex === idx ? "drag-over" : ""}`}
                  draggable={editMode}
                  onDragStart={() => editMode && setDragIndex(idx)}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  onDragOver={(e) => {
                    if (!editMode) return;
                    e.preventDefault();
                    setDragOverIndex(idx);
                  }}
                  onDragLeave={() => setDragOverIndex(null)}
                  onDrop={(e) => {
                    if (!editMode) return;
                    e.preventDefault();
                    handleDropOnCard(idx);
                  }}
                >
                  {editMode && (
                    <div className="cdash-slot-bar">
                      <span className="cdash-drag-pill">
                        <GripVertical size={12} /> {meta?.name ?? item.id}
                      </span>
                      <div className="cdash-ctrl-group">
                        {SPAN_OPTIONS.map((opt) => (
                          <button
                            key={opt.span}
                            type="button"
                            className={`cdash-mini-btn ${item.span === opt.span ? "active" : ""}`}
                            onClick={() => setItemSpan(idx, opt.span)}
                          >
                            {opt.label}
                          </button>
                        ))}
                        <button
                          type="button"
                          className="cdash-mini-btn"
                          onClick={() => moveItem(idx, -1)}
                          disabled={idx === 0}
                          title="Move earlier"
                        >
                          <ArrowLeft size={11} />
                        </button>
                        <button
                          type="button"
                          className="cdash-mini-btn"
                          onClick={() => moveItem(idx, 1)}
                          disabled={idx === currentItems.length - 1}
                          title="Move later"
                        >
                          <ArrowRight size={11} />
                        </button>
                        <button
                          type="button"
                          className="cdash-mini-btn remove"
                          onClick={() => removeItem(idx)}
                          title="Remove widget"
                        >
                          <X size={11} />
                        </button>
                      </div>
                    </div>
                  )}
                  <div className={`cdash-slot-body ${editMode ? "is-editing" : ""}`}>
                    {renderWidget(item.id)}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {editMode && (
          <aside className="cdash-drawer" aria-label="Widget Library">
            <div>
              <h3>Widget Library</h3>
              <p className="cdash-drawer-sub">Toggle widgets ON/OFF for this dashboard</p>
            </div>
            <div className="cdash-search-wrap">
              <Search size={13} />
              <input
                type="text"
                placeholder="Search widgets (GST, Jobs, Cash…)"
                value={libSearch}
                onChange={(e) => setLibSearch(e.target.value)}
              />
            </div>
            <div className="cdash-lib-scroll">
              {filteredCats.map(
                ({ cat, items }) =>
                  items.length > 0 && (
                    <div key={cat} className="cdash-lib-cat">
                      <div className="cdash-lib-cat-title">{cat}</div>
                      {items.map((w) => {
                        const on = activeWidgetIds.has(w.id);
                        return (
                          <div key={w.id} className="cdash-lib-item">
                            <div style={{ minWidth: 0 }}>
                              <strong>{w.name}</strong>
                              <span>{w.desc}</span>
                            </div>
                            <button
                              type="button"
                              className={`cdash-toggle ${on ? "on" : ""}`}
                              onClick={() => toggleWidgetInDraft(w.id)}
                              aria-label={`Toggle ${w.name}`}
                              aria-pressed={on}
                            >
                              <i />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ),
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Create Custom Dashboard Modal */}
      {showCreateModal && (
        <div className="modal-backdrop" style={{ alignItems: "center", zIndex: 90 }} onClick={() => setShowCreateModal(false)}>
          <div className="modal" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Create Custom Dashboard</h2>
              <button type="button" className="btn btn-sm" onClick={() => setShowCreateModal(false)} aria-label="Close">
                <X size={14} />
              </button>
            </div>
            <div className="modal-body" style={{ gap: 14 }}>
              <div className="field">
                <label>Dashboard Name</label>
                <input
                  type="text"
                  autoFocus
                  placeholder="e.g. Morning Billing Counter, Owner P&L"
                  value={newDashName}
                  onChange={(e) => setNewDashName(e.target.value)}
                />
              </div>

              {currentUserRole === "owner" && (
                <div className="field">
                  <label>Who can see this dashboard?</label>
                  <select
                    value={newDashRole}
                    onChange={(e) => setNewDashRole(e.target.value as DashboardRoleScope)}
                  >
                    <option value="all">Everyone (Admin + Staff)</option>
                    <option value="owner">Admin / Owner Only</option>
                    <option value="billing_operator">Billing Counter Staff</option>
                    <option value="production">Production / Shop Floor</option>
                  </select>
                </div>
              )}

              <div className="field">
                <label>Start from template</label>
                <div className="cdash-tpl-grid">
                  {(
                    [
                      { id: "copy", title: "Copy Current", desc: "Clone active cards & order" },
                      { id: "owner_finance", title: "Owner Finance", desc: "Sales, ITC, Cash, Overdue" },
                      { id: "shop_floor", title: "Shop Floor", desc: "Jobs, Machines, Stock, Staff" },
                      { id: "blank", title: "Start Blank", desc: "Pick widgets from scratch" },
                    ] as const
                  ).map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      className={`cdash-tpl-card ${newDashTemplate === tpl.id ? "selected" : ""}`}
                      onClick={() => setNewDashTemplate(tpl.id)}
                    >
                      <strong>{tpl.title}</strong>
                      <span>{tpl.desc}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setShowCreateModal(false)}>
                Cancel
              </button>
              <button type="button" className="btn btn-hero-solid" onClick={handleCreateDashboard}>
                <Plus size={14} /> Create &amp; Customize
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDialog && (
        <ConfirmDialog dialog={confirmDialog} onClose={() => setConfirmDialog(null)} />
      )}
    </div>
  );
}
