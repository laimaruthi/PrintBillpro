import { useEffect, useMemo, useRef, useState } from "react";
import {
  calculateInvoiceTotals,
  formatInvoiceNumber,
  getIndianFinancialYear,
  type JournalEntry,
  type PrintJobType,
} from "@press-billing/core";
import type {
  Customer,
  Invoice,
  Job,
  Material,
  Payment,
  PaymentAllocation,
} from "@press-billing/schema";
import {
  AlertCircle,
  Bell,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ClipboardList,
  CloudCog,
  Factory,
  FileText,
  LayoutDashboard,
  LogOut,
  Moon,
  Package,
  RefreshCw,
  Search,
  Settings,
  Sun,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react";
import { AccountingView } from "./components/AccountingView";
import { AutoPressView } from "./components/AutoPressView";
import { BrandLogo } from "./components/BrandLogo";
import { CustomersView } from "./components/CustomersView";
import { DashboardView } from "./components/DashboardView";
import { GlobalSearchModal } from "./components/GlobalSearchModal";
import { InventoryExpensesView } from "./components/InventoryExpensesView";
import { InvoicePrintModal } from "./components/InvoicePrintModal";
import { InvoicesView } from "./components/InvoicesView";
import { JobsView } from "./components/JobsView";
import { LoginView } from "./components/LoginView";
import { PaymentsView } from "./components/PaymentsView";
import { SuccessPopup, type SuccessPopupData } from "./components/SuccessPopup";
import { SyncSettingsView } from "./components/SyncSettingsView";
import { newUuid } from "./store/format";
import {
  computeDeliveryStatus,
  ROLE_ALLOWED_SECTIONS,
  ROLE_LABELS,
} from "./store/helpers";
import { LANGUAGE_OPTIONS, tr, type AppLanguage, type TranslationPack } from "./store/i18n";
import { PLAN_META, type ActivatedLicense } from "./store/license";
import { computeActiveNotifications, playSoftBeep } from "./store/notifications";
import type { MigrationPreviewResult } from "./store/migration";
import { downloadJsonBackup, loadLocalState, resetLocalState, saveLocalState } from "./store/storage";
import { advanceSeriesMap, getNextNumberFromState } from "./store/numbering";
import { pushAndPullSync } from "./store/syncClient";
import { checkGitHubRelease, loadUpdaterSettings, saveUpdaterSettings } from "./store/updater";
import type {
  AttendanceRecord,
  AutoBackupSettings,
  AutoPressData,
  BankDetails,
  ChequeStatus,
  DocumentSeriesConfig,
  DocumentSeriesKey,
  ExpenseRecord,
  InvoiceBranding,
  InvoiceExtraMeta,
  JobActualCost,
  LocalBranch,
  LocalJobFile,
  PayrollEmployee,
  StaffAdvanceRecord,
  StaffSalaryPayment,
  LocalOutboxEntry,
  LocalState,
  LocalUser,
  NavSection,
  NotificationSettings,
  OutwardDispatchDc,
  PayrollRun,
  PurchaseOrder,
  RateCardItem,
  RecurringInvoice,
  Vendor,
  VendorPayment,
} from "./store/types";

const NAV_ITEMS: { id: NavSection; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "invoices", label: "GST Invoices", icon: FileText },
  { id: "auto_press", label: "Auto Press & Job Work", icon: Factory },
  { id: "jobs", label: "Job Cards & Est.", icon: ClipboardList },
  { id: "customers", label: "Customers", icon: Users },
  { id: "payments", label: "Payments & Ledger", icon: Wallet },
  { id: "inventory", label: "Inventory & Expenses", icon: Package },
  { id: "accounting", label: "Accounting & Tally", icon: BookOpen },
  { id: "staff_salary", label: "Staff & Salary", icon: UserCheck },
  { id: "sync", label: "Sync & Settings", icon: CloudCog },
];

const HEADER_META: Record<NavSection, { title: string; subtitle: string }> = {
  dashboard: {
    title: "Business Overview",
    subtitle: "Offline-first GST billing, job cards, collections, and cloud sync status",
  },
  invoices: {
    title: "GST Tax Invoices",
    subtitle: "Tax Invoices, Delivery Challans, Credit Notes, UPI QR, and WhatsApp share",
  },
  auto_press: {
    title: "Automobile & Metal Press Job Work",
    subtitle: "Part Master, Inward Material DC, Die Register, Scrap Log, Multi-DC → GST Bill & ITC-04",
  },
  jobs: {
    title: "Job Cards & Estimator",
    subtitle: "Quotations, costing, part delivery, artwork files, and QR job tickets",
  },
  customers: {
    title: "Customers & Parties",
    subtitle: "GSTIN validation, balances, and printable customer ledger statements",
  },
  payments: {
    title: "Payments & Ledger",
    subtitle: "Customer advances, bill settlements, and party credit balances",
  },
  inventory: {
    title: "Inventory & Expenses",
    subtitle: "Paper/material stock alerts, purchase Input GST (ITC), and net profit",
  },
  accounting: {
    title: "Accounting, TDS, Payroll & Tally",
    subtitle: "Double-entry ledger, Trial Balance, Balance Sheet, Bank Recon, Tally XML & e-Invoice",
  },
  staff_salary: {
    title: "Staff Salary & Advances",
    subtitle: "All employees, monthly attendance/LOP, salary advances, payouts & payslip PDFs",
  },
  sync: {
    title: "Cloud Sync & Settings",
    subtitle: "Outbox queue, bank/UPI QR setup, staff roles, audit log, and backups",
  },
};

const NAV_KEYS: Record<NavSection, keyof TranslationPack> = {
  dashboard: "nav_dashboard",
  invoices: "nav_invoices",
  auto_press: "nav_auto_press",
  jobs: "nav_jobs",
  customers: "nav_customers",
  payments: "nav_payments",
  inventory: "nav_inventory",
  accounting: "nav_accounting",
  staff_salary: "nav_staff_salary",
  sync: "nav_sync",
};

const TITLE_KEYS: Record<NavSection, { title: keyof TranslationPack; sub: keyof TranslationPack }> = {
  dashboard: { title: "title_dashboard", sub: "sub_dashboard" },
  invoices: { title: "title_invoices", sub: "sub_invoices" },
  auto_press: { title: "title_auto_press", sub: "sub_auto_press" },
  jobs: { title: "title_jobs", sub: "sub_jobs" },
  customers: { title: "title_customers", sub: "sub_customers" },
  payments: { title: "title_payments", sub: "sub_payments" },
  inventory: { title: "title_inventory", sub: "sub_inventory" },
  accounting: { title: "title_accounting", sub: "sub_accounting" },
  staff_salary: { title: "title_staff_salary", sub: "sub_staff_salary" },
  sync: { title: "title_sync", sub: "sub_sync" },
};

export function App() {
  const [state, setState] = useState<LocalState>(() => loadLocalState());
  const [section, setSection] = useState<NavSection>("dashboard");
  const [toast, setToast] = useState<string | null>(null);
  const [popup, setPopup] = useState<SuccessPopupData | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem("pbp_sidebar_collapsed") === "1";
    } catch {
      return false;
    }
  });
  const [sidebarSearch, setSidebarSearch] = useState("");
  const [financeTreeOpen, setFinanceTreeOpen] = useState(true);
  const sidebarSearchRef = useRef<HTMLInputElement>(null);

  function toggleSidebar() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("pbp_sidebar_collapsed", next ? "1" : "0");
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }

  function showPopup(data: Omit<SuccessPopupData, "id">) {
    if (state.notificationSettings.soundEnabled) playSoftBeep();
    setPopup({ ...data, id: newUuid() });
  }
  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const notifWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showNotifMenu) return;
    function handleOutside(e: MouseEvent) {
      if (notifWrapRef.current && !notifWrapRef.current.contains(e.target as Node)) {
        setShowNotifMenu(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setShowNotifMenu(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [showNotifMenu]);
  const [showNewJobModal, setShowNewJobModal] = useState(false);
  const [showGlobalSearch, setShowGlobalSearch] = useState(false);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setShowGlobalSearch((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onGlobalKey);
    return () => window.removeEventListener("keydown", onGlobalKey);
  }, []);
  const [showNewInvoiceModal, setShowNewInvoiceModal] = useState(false);
  const [prefillJob, setPrefillJob] = useState<Job | null>(null);
  const [prefillDocType, setPrefillDocType] = useState<Invoice["doc_type"] | undefined>(undefined);
  const [prefillRefInvoiceId, setPrefillRefInvoiceId] = useState<string | null>(null);
  const [externalEditInvoice, setExternalEditInvoice] = useState<Invoice | null>(null);
  const [previewInvoiceId, setPreviewInvoiceId] = useState<string | null>(null);
  const [adminBranchFilter, setAdminBranchFilter] = useState<"ALL" | string>("ALL");

  useEffect(() => {
    saveLocalState(state);
    document.documentElement.dataset.theme = state.theme;
  }, [state]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const currentUser = state.users.find((u) => u.id === state.currentUserId && u.is_active) ?? null;
  const effectiveBranchFilter: "ALL" | string =
    currentUser && currentUser.role !== "owner" && currentUser.branch_id
      ? currentUser.branch_id
      : adminBranchFilter;

  const activeBranchObj =
    effectiveBranchFilter !== "ALL"
      ? state.branches.find((b) => b.id === effectiveBranchFilter) ?? state.branches[0]
      : state.branches.find((b) => b.code === state.branchCode) ?? state.branches[0];

  // Shared masters (customers) + strictly branch-scoped operational records.
  const scopedState = useMemo<LocalState>(() => {
    if (effectiveBranchFilter === "ALL") return state;
    return {
      ...state,
      branchCode: activeBranchObj?.code ?? state.branchCode,
      device: {
        ...state.device,
        branch_id: effectiveBranchFilter,
      },
      jobs: state.jobs.filter((j) => j.branch_id === effectiveBranchFilter),
      invoices: state.invoices.filter((i) => i.branch_id === effectiveBranchFilter),
      payments: state.payments.filter((p) => p.branch_id === effectiveBranchFilter),
      materials: state.materials.filter((m) => m.branch_id === effectiveBranchFilter),
      expenses: state.expenses.filter((e) => e.branch_id === effectiveBranchFilter),
    };
  }, [state, effectiveBranchFilter, activeBranchObj]);

  const pendingCount = state.outbox.filter((m) => m.status === "pending").length;
  const activeAlerts = computeActiveNotifications(scopedState);
  const previewInvoice = state.invoices.find((i) => i.id === previewInvoiceId) ?? null;

  function handleUpdateNotificationSettings(settings: NotificationSettings) {
    setState((prev) => ({
      ...prev,
      notificationSettings: settings,
      dismissedNotificationIds: [],
    }));
    setToast("Notification settings saved.");
  }

  function handleDismissAllNotifications() {
    setState((prev) => ({
      ...prev,
      dismissedNotificationIds: Array.from(
        new Set([...prev.dismissedNotificationIds, ...activeAlerts.map((a) => a.id)]),
      ),
    }));
    setShowNotifMenu(false);
    setToast("All notifications marked as read.");
  }

  function handleLogin(user: LocalUser) {
    const allowed = ROLE_ALLOWED_SECTIONS[user.role];
    setState((prev) => ({ ...prev, currentUserId: user.id }));
    setSection(allowed[0] ?? "dashboard");
    setToast(`Signed in as ${user.full_name} (${ROLE_LABELS[user.role]}).`);
  }

  function handleLogout() {
    setState((prev) => ({ ...prev, currentUserId: null }));
    setPreviewInvoiceId(null);
  }

  function handleRecordJobDelivery(jobId: string, deliveredQty: number) {
    setState((prev) => {
      const target = prev.jobs.find((j) => j.id === jobId);
      if (!target) return prev;
      const clamped = Math.max(0, Math.min(target.quantity, deliveredQty));
      const deliveryStatus = computeDeliveryStatus(clamped, target.quantity);
      const nextStatus = deliveryStatus === "delivered" ? "delivered" : target.status;
      return {
        ...prev,
        jobs: prev.jobs.map((j) =>
          j.id === jobId
            ? {
                ...j,
                delivered_qty: clamped,
                delivery_status: deliveryStatus,
                status: nextStatus,
                updated_at: new Date().toISOString(),
                sync_status: "pending",
              }
            : j,
        ),
        outbox: [
          makeOutboxEntry(
            "jobs",
            jobId,
            `Delivery ${target.job_number}: ${clamped}/${target.quantity} (${deliveryStatus})`,
          ),
          ...prev.outbox,
        ],
      };
    });
    setToast("Delivery quantity & status updated.");
    if (deliveredQty > 0) {
      const target = state.jobs.find((j) => j.id === jobId);
      const isFull = target && deliveredQty >= target.quantity;
      showPopup({
        badge: isFull ? "Delivered" : "Part Delivered",
        title: isFull ? "Order Delivered!" : "Part Delivery Updated!",
        subtitle: target
          ? `${target.job_number} — ${Math.min(deliveredQty, target.quantity)} / ${target.quantity} delivered`
          : "Delivery status saved",
        tone: isFull ? "success" : "amber",
      });
    }
  }

  function handleUpdateInvoiceDeliveryStatus(
    invoiceId: string,
    deliveryStatus: Invoice["delivery_status"],
  ) {
    setState((prev) => {
      const target = prev.invoices.find((i) => i.id === invoiceId);
      if (!target) return prev;
      return {
        ...prev,
        invoices: prev.invoices.map((i) =>
          i.id === invoiceId
            ? {
                ...i,
                delivery_status: deliveryStatus,
                updated_at: new Date().toISOString(),
                sync_status: "pending",
              }
            : i,
        ),
        outbox: [
          makeOutboxEntry(
            "invoices",
            invoiceId,
            `Invoice ${target.invoice_number} delivery → ${deliveryStatus}`,
          ),
          ...prev.outbox,
        ],
      };
    });
    setToast(`Invoice delivery marked ${deliveryStatus.replace("_", " ")}.`);
  }

  function handleAddUser(user: LocalUser) {
    setState((prev) => ({
      ...prev,
      users: [...prev.users, user],
      auditLogs: addAudit(prev, "USER_ADDED", `Created user "${user.username}" (${ROLE_LABELS[user.role]})`),
    }));
    setToast(`Created staff account "${user.username}" (${ROLE_LABELS[user.role]}).`);
  }

  function handleUpdateUser(user: LocalUser) {
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === user.id ? user : u)),
      auditLogs: addAudit(prev, "USER_UPDATED", `Updated user "${user.username}" (${ROLE_LABELS[user.role]})`),
    }));
    setToast(`Updated staff account "${user.username}".`);
  }

  function handleUpdateBranch(branch: LocalBranch) {
    setState((prev) => ({
      ...prev,
      branches: prev.branches.map((b) => (b.id === branch.id ? branch : b)),
      auditLogs: addAudit(prev, "BRANCH_UPDATED", `Updated branch ${branch.code} — ${branch.name}`),
    }));
    setToast(`Updated branch "${branch.code} — ${branch.name}".`);
  }

  function handleUpdateAutoBackup(settings: AutoBackupSettings) {
    setState((prev) => ({
      ...prev,
      autoBackupSettings: settings,
    }));
  }

  function handleUpdateMaterialSku(materialId: string, sku: string) {
    setState((prev) => {
      const nextSkus = { ...prev.materialSkus };
      if (sku) nextSkus[materialId] = sku;
      else delete nextSkus[materialId];
      return { ...prev, materialSkus: nextSkus };
    });
  }

  function handleUpdateAttendance(key: string, record: AttendanceRecord) {
    setState((prev) => ({
      ...prev,
      attendanceRecords: { ...prev.attendanceRecords, [key]: record },
    }));
  }

  // Optional GitHub release auto-check on launch
  useEffect(() => {
    const upd = loadUpdaterSettings();
    if (!upd.autoCheckOnLaunch) return;
    void checkGitHubRelease(upd.githubRepo).then((res) => {
      saveUpdaterSettings({ ...upd, lastCheckedAt: new Date().toISOString() });
      if (res.status === "update_available" && res.latestVersion) {
        setToast(`Update available: v${res.latestVersion} — open Sync & Settings → Updates.`);
      }
    });
  }, []);

  // Scheduled auto-backup check (once per session when due)
  useEffect(() => {
    const cfg = state.autoBackupSettings;
    if (!cfg?.enabled) return;
    const intervalMs = cfg.frequency === "weekly" ? 7 * 86_400_000 : 86_400_000;
    const lastMs = cfg.lastBackupAt ? new Date(cfg.lastBackupAt).getTime() : 0;
    if (Date.now() - lastMs >= intervalMs) {
      downloadJsonBackup(state);
      setState((prev) => ({
        ...prev,
        autoBackupSettings: { ...prev.autoBackupSettings, lastBackupAt: new Date().toISOString() },
        auditLogs: addAudit(prev, "AUTO_BACKUP", `Scheduled ${cfg.frequency} JSON backup downloaded`),
      }));
      setToast(`Scheduled ${cfg.frequency} JSON backup downloaded.`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleApplyMigration(result: MigrationPreviewResult) {
    const total =
      result.customers.length +
      result.vendors.length +
      result.rateCard.length +
      result.materials.length +
      result.expenses.length;
    setState((prev) => ({
      ...prev,
      customers: [...result.customers, ...prev.customers],
      vendors: [...result.vendors, ...prev.vendors],
      rateCard: [...result.rateCard, ...prev.rateCard],
      materials: [...result.materials, ...prev.materials],
      expenses: [...result.expenses, ...prev.expenses],
      outbox: [
        ...result.customers.map((c) => makeOutboxEntry("customers", c.id, `Migrated Customer: ${c.name}`)),
        ...result.materials.map((m) => makeOutboxEntry("materials", m.id, `Migrated Stock: ${m.name}`)),
        ...result.expenses.map((e) => makeOutboxEntry("expenses", e.id, `Migrated Expense: ${e.vendor_name} ₹${e.amount}`)),
        ...prev.outbox,
      ],
      auditLogs: addAudit(
        prev,
        "DATA_MIGRATED",
        `Migrated from ${result.detectedFormat} (${result.fileName}): ${result.customers.length} customers, ${result.vendors.length} vendors, ${result.materials.length} stock, ${result.rateCard.length} rate card, ${result.expenses.length} expenses (${result.skippedDuplicates} duplicates skipped)`,
      ),
    }));
    showPopup({
      badge: result.detectedFormat,
      title: `${total} Record(s) Migrated!`,
      subtitle: `${result.skippedDuplicates} duplicate(s) safely skipped`,
      tone: "success",
    });
  }

  function handleRestoreBackup(restored: LocalState) {
    setState({
      ...restored,
      currentUserId: restored.users.some((u) => u.id === state.currentUserId && u.is_active)
        ? state.currentUserId
        : restored.users.find((u) => u.is_active)?.id ?? null,
    });
    showPopup({
      badge: "Backup Restored",
      title: "Data Restored!",
      subtitle: `${restored.customers.length} customers • ${restored.invoices.length} invoices loaded`,
      tone: "success",
    });
  }

  function handleToggleUserActive(userId: string) {
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === userId ? { ...u, is_active: !u.is_active } : u,
      ),
    }));
    setToast("Staff account status updated.");
  }

  function handleDeleteBranch(branchId: string) {
    const target = state.branches.find((b) => b.id === branchId);
    if (!target) return;
    if (state.branches.length <= 1) {
      setToast(tr(state.language, "err_last_branch"));
      return;
    }
    const hasRecords =
      state.invoices.some((i) => i.branch_id === branchId) ||
      state.jobs.some((j) => j.branch_id === branchId) ||
      state.materials.some((m) => m.branch_id === branchId) ||
      state.payments.some((p) => p.branch_id === branchId) ||
      state.expenses.some((e) => e.branch_id === branchId);
    if (hasRecords) {
      setToast(tr(state.language, "err_branch_has_records"));
      return;
    }
    const fallbackBranch = state.branches.find((b) => b.id !== branchId)!;
    setState((prev) => ({
      ...prev,
      branches: prev.branches.filter((b) => b.id !== branchId),
      branchCode: prev.branchCode === target.code ? fallbackBranch.code : prev.branchCode,
      device: {
        ...prev.device,
        branch_id: prev.device.branch_id === branchId ? fallbackBranch.id : prev.device.branch_id,
      },
      users: prev.users.map((u) =>
        u.branch_id === branchId ? { ...u, branch_id: fallbackBranch.id } : u,
      ),
      auditLogs: addAudit(prev, "BRANCH_REMOVED", `Removed branch ${target.code} — ${target.name}`),
    }));
    if (adminBranchFilter === branchId) setAdminBranchFilter("ALL");
    setToast(`Removed branch "${target.code} — ${target.name}".`);
  }

  function handleDeleteUser(userId: string) {
    const target = state.users.find((u) => u.id === userId);
    if (!target) return;
    if (userId === state.currentUserId) {
      setToast("Cannot delete the currently logged-in account.");
      return;
    }
    const remainingAdmins = state.users.filter(
      (u) => u.id !== userId && u.role === "owner" && u.is_active,
    );
    if (target.role === "owner" && remainingAdmins.length === 0) {
      setToast(tr(state.language, "err_last_admin"));
      return;
    }
    setState((prev) => ({
      ...prev,
      users: prev.users.filter((u) => u.id !== userId),
      auditLogs: addAudit(prev, "USER_DELETED", `Deleted user "${target.username}" (${ROLE_LABELS[target.role]})`),
    }));
    setToast(`Deleted staff account "${target.username}".`);
  }

  function makeOutboxEntry(
    entityType: LocalOutboxEntry["entity_type"],
    entityId: string,
    summary: string,
    operation: "upsert" | "delete" = "upsert",
  ): LocalOutboxEntry {
    return {
      mutation_id: newUuid(),
      entity_type: entityType,
      entity_id: entityId,
      operation,
      summary,
      client_timestamp: new Date().toISOString(),
      status: "pending",
      synced_at: null,
    };
  }

  function handleAddCustomer(customer: Customer) {
    setState((prev) => ({
      ...prev,
      customers: [customer, ...prev.customers],
      outbox: [
        makeOutboxEntry("customers", customer.id, `Customer: ${customer.name}`),
        ...prev.outbox,
      ],
    }));
    setToast(`Saved customer "${customer.name}" to local DB & outbox.`);
    showPopup({
      badge: "Customer Added",
      title: "Customer Created!",
      subtitle: `${customer.name} • State ${customer.state_code}`,
      tone: "indigo",
    });
  }

  function handleBulkImportCustomers(imported: Customer[]) {
    setState((prev) => ({
      ...prev,
      customers: [...imported, ...prev.customers],
      outbox: [
        ...imported.map((c) => makeOutboxEntry("customers", c.id, `Imported Customer: ${c.name}`)),
        ...prev.outbox,
      ],
      auditLogs: addAudit(prev, "CUSTOMERS_IMPORTED", `Bulk imported ${imported.length} customer(s) from CSV`),
    }));
    showPopup({
      badge: "CSV Import",
      title: `${imported.length} Customers Imported!`,
      subtitle: "Ready for GST billing & ledger tracking",
      tone: "success",
    });
  }

  function handleSaveJobActualCost(jobId: string, cost: JobActualCost) {
    setState((prev) => ({
      ...prev,
      jobActualCosts: { ...prev.jobActualCosts, [jobId]: cost },
      auditLogs: addAudit(prev, "JOB_COST_UPDATED", `Updated actual cost for job ${jobId.slice(0, 8)}`),
    }));
    setToast("Job actual cost & profitability saved.");
  }

  function handleAddRecurring(rec: RecurringInvoice) {
    setState((prev) => ({
      ...prev,
      recurringInvoices: [rec, ...prev.recurringInvoices],
      auditLogs: addAudit(prev, "RECURRING_ADDED", `Added recurring bill "${rec.title}"`),
    }));
    setToast(`Added recurring template "${rec.title}".`);
  }

  function handleDeleteRecurring(recId: string) {
    setState((prev) => ({
      ...prev,
      recurringInvoices: prev.recurringInvoices.filter((r) => r.id !== recId),
    }));
    setToast("Deleted recurring billing template.");
  }

  function handleGenerateRecurring(rec: RecurringInvoice) {
    const customer = state.customers.find((c) => c.id === rec.customer_id);
    if (!customer) return;
    const now = new Date();
    const fyCode = getIndianFinancialYear(now);
    const invNo = getNextNumberFromState(state, "tax_invoice", now);
    const calc = calculateInvoiceTotals({
      sellerStateCode: state.company.state_code,
      placeOfSupply: customer.state_code,
      applyRoundOff: true,
      items: [
        {
          hsnSacCode: rec.hsn_sac_code,
          unit: rec.unit,
          quantity: rec.quantity,
          unitPrice: rec.unit_price,
          discountAmount: 0,
          gstRatePercent: rec.gst_rate_percent,
        },
      ],
    });
    const invoiceId = newUuid();
    const line = calc.lines[0]!;
    const isoNow = now.toISOString();
    const invoice: Invoice = {
      id: invoiceId,
      company_id: state.company.id,
      branch_id: state.device.branch_id,
      device_id: state.device.id,
      customer_id: customer.id,
      doc_type: "tax_invoice",
      status: "finalized",
      fy_code: fyCode,
      invoice_number: invNo,
      invoice_date: isoNow,
      place_of_supply: customer.state_code,
      customer_gstin_snapshot: customer.gstin,
      reference_invoice_id: null,
      taxable_amount: calc.taxableAmount,
      cgst_amount: calc.cgstAmount,
      sgst_amount: calc.sgstAmount,
      igst_amount: calc.igstAmount,
      round_off: calc.roundOff,
      total_amount: calc.grandTotal,
      advance_applied: 0,
      delivery_status: "not_delivered",
      pdf_storage_key: null,
      notes: `Generated from recurring plan: ${rec.title}`,
      created_by_user_id: state.currentUserId ?? state.users[0]!.id,
      created_at: isoNow,
      updated_at: isoNow,
      is_deleted: false,
      deleted_at: null,
      server_seq: null,
      sync_status: "pending",
      items: [
        {
          id: newUuid(),
          company_id: state.company.id,
          invoice_id: invoiceId,
          job_id: null,
          description: rec.description,
          hsn_sac_code: line.hsnSacCode,
          unit: line.unit,
          quantity: line.quantity,
          unit_price: rec.unit_price,
          discount_amount: 0,
          taxable_amount: line.taxableAmount,
          gst_rate_percent: line.gstRatePercent,
          cgst_amount: line.cgstAmount,
          sgst_amount: line.sgstAmount,
          igst_amount: line.igstAmount,
          line_total: line.lineTotal,
        },
      ],
    };
    const nextDate = new Date(rec.next_due_date);
    if (rec.cycle === "monthly") nextDate.setMonth(nextDate.getMonth() + 1);
    else if (rec.cycle === "quarterly") nextDate.setMonth(nextDate.getMonth() + 3);
    else nextDate.setFullYear(nextDate.getFullYear() + 1);

    setState((prev) => ({
      ...prev,
      nextInvoiceSeq: prev.nextInvoiceSeq + 1,
      documentSeries: advanceSeriesMap(prev.documentSeries, "tax_invoice", now),
      invoices: [invoice, ...prev.invoices],
      recurringInvoices: prev.recurringInvoices.map((r) =>
        r.id === rec.id
          ? { ...r, last_generated_at: isoNow, next_due_date: nextDate.toISOString().slice(0, 10) }
          : r,
      ),
      outbox: [
        makeOutboxEntry("invoices", invoice.id, `Recurring Invoice ${invNo} (₹${invoice.total_amount})`),
        ...prev.outbox,
      ],
    }));
    setPreviewInvoiceId(invoiceId);
    showPopup({
      badge: "Recurring Bill",
      title: "Monthly Bill Generated!",
      subtitle: `${invNo} • ₹${invoice.total_amount.toLocaleString("en-IN")}`,
      tone: "success",
    });
  }

  function handleUpdateCustomer(customer: Customer) {
    setState((prev) => ({
      ...prev,
      customers: prev.customers.map((c) => (c.id === customer.id ? customer : c)),
      outbox: [
        makeOutboxEntry("customers", customer.id, `Updated Customer: ${customer.name}`),
        ...prev.outbox,
      ],
      auditLogs: addAudit(prev, "CUSTOMER_UPDATED", `Updated customer "${customer.name}"`),
    }));
    setToast(`Updated customer "${customer.name}".`);
  }

  function handleDeleteCustomer(customerId: string) {
    const target = state.customers.find((c) => c.id === customerId);
    if (!target) return;
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      customers: prev.customers.map((c) =>
        c.id === customerId ? { ...c, is_deleted: true, deleted_at: now, updated_at: now, sync_status: "pending" } : c,
      ),
      outbox: [
        makeOutboxEntry("customers", customerId, `Deleted Customer: ${target.name}`, "delete"),
        ...prev.outbox,
      ],
      auditLogs: addAudit(prev, "CUSTOMER_DELETED", `Soft-deleted customer "${target.name}"`),
    }));
    setToast(`Deleted customer "${target.name}".`);
  }

  function handleUpdateJob(job: Job) {
    setState((prev) => ({
      ...prev,
      jobs: prev.jobs.map((j) => (j.id === job.id ? job : j)),
      outbox: [
        makeOutboxEntry("jobs", job.id, `Updated Job ${job.job_number}: ${job.title}`),
        ...prev.outbox,
      ],
      auditLogs: addAudit(prev, "JOB_UPDATED", `Updated job ${job.job_number}`),
    }));
    setToast(`Updated job card ${job.job_number}.`);
  }

  function handleDeleteJob(jobId: string) {
    const target = state.jobs.find((j) => j.id === jobId);
    if (!target) return;
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      jobs: prev.jobs.map((j) =>
        j.id === jobId ? { ...j, is_deleted: true, deleted_at: now, updated_at: now, sync_status: "pending" } : j,
      ),
      outbox: [
        makeOutboxEntry("jobs", jobId, `Deleted Job ${target.job_number}`, "delete"),
        ...prev.outbox,
      ],
      auditLogs: addAudit(prev, "JOB_DELETED", `Deleted job ${target.job_number}`),
    }));
    setToast(`Deleted job card ${target.job_number}.`);
  }

  function handleAddJob(job: Job) {
    const seriesKey: DocumentSeriesKey = job.status === "estimate" ? "quotation" : "job";
    setState((prev) => ({
      ...prev,
      nextJobSeq: prev.nextJobSeq + 1,
      documentSeries: advanceSeriesMap(prev.documentSeries, seriesKey),
      jobs: [job, ...prev.jobs],
      outbox: [
        makeOutboxEntry("jobs", job.id, `Job ${job.job_number}: ${job.title}`),
        ...prev.outbox,
      ],
    }));
    setToast(`Created job card ${job.job_number}.`);
    showPopup({
      badge: job.status === "estimate" ? "Quotation Saved" : "Job Card Created",
      title: job.status === "estimate" ? "Estimate Ready!" : "Job Card Created!",
      subtitle: `${job.job_number} — ${job.title}`,
      tone: "indigo",
    });
  }

  function handleUpdateJobStatus(jobId: string, status: Job["status"]) {
    setState((prev) => {
      const target = prev.jobs.find((j) => j.id === jobId);
      if (!target) return prev;
      return {
        ...prev,
        jobs: prev.jobs.map((j) =>
          j.id === jobId
            ? { ...j, status, updated_at: new Date().toISOString(), sync_status: "pending" }
            : j,
        ),
        outbox: [
          makeOutboxEntry("jobs", jobId, `Job ${target.job_number} → ${status}`),
          ...prev.outbox,
        ],
      };
    });
    setToast(`Job status updated to ${status}.`);
  }

  function handleConvertJobToInvoice(job: Job) {
    setPrefillJob(job);
    setSection("invoices");
  }

  function handleCreateInvoice(invoice: Invoice, extra?: InvoiceExtraMeta) {
    const seriesKey: DocumentSeriesKey = invoice.doc_type;
    setState((prev) => ({
      ...prev,
      nextInvoiceSeq: prev.nextInvoiceSeq + 1,
      documentSeries: advanceSeriesMap(prev.documentSeries, seriesKey),
      invoices: [invoice, ...prev.invoices],
      invoiceExtras: extra ? { ...prev.invoiceExtras, [invoice.id]: extra } : prev.invoiceExtras,
      outbox: [
        makeOutboxEntry(
          "invoices",
          invoice.id,
          `Invoice ${invoice.invoice_number} (₹${invoice.total_amount})`,
        ),
        ...prev.outbox,
      ],
    }));
    setToast(`Finalized invoice ${invoice.invoice_number}.`);
    showPopup({
      badge: invoice.doc_type.replace("_", " ").toUpperCase(),
      title:
        invoice.doc_type === "delivery_challan"
          ? "Delivery Challan Ready!"
          : invoice.doc_type === "credit_note"
            ? "Credit Note Issued!"
            : "GST Invoice Created!",
      subtitle: `${invoice.invoice_number} • ₹${invoice.total_amount.toLocaleString("en-IN")}`,
      tone: invoice.doc_type === "credit_note" ? "amber" : "success",
    });
  }

  function handleUpdateInvoice(invoice: Invoice, extra?: InvoiceExtraMeta) {
    setState((prev) => ({
      ...prev,
      invoices: prev.invoices.map((i) => (i.id === invoice.id ? invoice : i)),
      invoiceExtras: extra ? { ...prev.invoiceExtras, [invoice.id]: extra } : prev.invoiceExtras,
      outbox: [
        makeOutboxEntry("invoices", invoice.id, `Updated ${invoice.invoice_number} (₹${invoice.total_amount})`),
        ...prev.outbox,
      ],
      auditLogs: addAudit(prev, "INVOICE_UPDATED", `Edited ${invoice.invoice_number} → ₹${invoice.total_amount}`),
    }));
    showPopup({
      badge: "Invoice Updated",
      title: "Bill Updated!",
      subtitle: `${invoice.invoice_number} • ₹${invoice.total_amount.toLocaleString("en-IN")}`,
      tone: "indigo",
    });
  }

  function handleCancelInvoice(invoiceId: string) {
    setState((prev) => {
      const target = prev.invoices.find((i) => i.id === invoiceId);
      if (!target) return prev;
      return {
        ...prev,
        invoices: prev.invoices.map((i) =>
          i.id === invoiceId
            ? {
                ...i,
                status: "cancelled",
                updated_at: new Date().toISOString(),
                sync_status: "pending",
              }
            : i,
        ),
        outbox: [
          makeOutboxEntry("invoices", invoiceId, `Cancelled ${target.invoice_number}`),
          ...prev.outbox,
        ],
      };
    });
    setToast("Invoice marked as cancelled and queued for sync.");
  }

  function handleUpdateChequeStatus(paymentId: string, status: ChequeStatus) {
    const target = state.payments.find((p) => p.id === paymentId);
    setState((prev) => ({
      ...prev,
      chequeStatuses: { ...prev.chequeStatuses, [paymentId]: status },
      auditLogs: addAudit(
        prev,
        "CHEQUE_STATUS_UPDATED",
        `Cheque ${target?.reference_no ?? paymentId.slice(0, 8)} → ${status.toUpperCase()}`,
      ),
    }));
    if (status === "cleared") {
      showPopup({
        badge: "Cheque Cleared",
        title: "Payment Cleared!",
        subtitle: `${target?.reference_no ?? "Cheque"} • ₹${target?.amount.toLocaleString("en-IN") ?? ""}`,
        tone: "success",
      });
    } else if (status === "bounced") {
      setToast(`Cheque ${target?.reference_no ?? ""} marked BOUNCED — follow up with party.`);
    } else {
      setToast(`Cheque status updated to ${status}.`);
    }
  }

  function handleAddPayment(payment: Payment, invoiceId: string | null) {
    const newAllocations: PaymentAllocation[] = invoiceId
      ? [
          {
            id: newUuid(),
            company_id: state.company.id,
            payment_id: payment.id,
            invoice_id: invoiceId,
            allocated_amount: payment.amount,
            created_at: payment.created_at,
            updated_at: payment.updated_at,
            is_deleted: false,
            deleted_at: null,
            server_seq: null,
            sync_status: "pending",
          },
        ]
      : [];

    const rcpNo = getNextNumberFromState(state, "payment_receipt");
    setState((prev) => ({
      ...prev,
      documentSeries: advanceSeriesMap(prev.documentSeries, "payment_receipt"),
      receiptNumbers: { ...prev.receiptNumbers, [payment.id]: rcpNo },
      payments: [payment, ...prev.payments],
      allocations: [...newAllocations, ...prev.allocations],
      chequeStatuses:
        payment.mode === "cheque"
          ? { ...prev.chequeStatuses, [payment.id]: "pending" }
          : prev.chequeStatuses,
      outbox: [
        makeOutboxEntry(
          "payments",
          payment.id,
          `Payment ₹${payment.amount} (${payment.mode.toUpperCase()})`,
        ),
        ...prev.outbox,
      ],
    }));
    setToast(`Recorded payment of ₹${payment.amount.toLocaleString("en-IN")}.`);
    showPopup({
      badge: payment.payment_kind === "advance" ? "Customer Advance" : "Payment Receipt",
      title: payment.payment_kind === "advance" ? "Advance Received!" : "Payment Recorded!",
      subtitle: `₹${payment.amount.toLocaleString("en-IN")} via ${payment.mode.replace("_", " ").toUpperCase()}`,
      tone: "success",
    });
  }

  function handleUpdatePayment(payment: Payment) {
    setState((prev) => ({
      ...prev,
      payments: prev.payments.map((p) => (p.id === payment.id ? payment : p)),
      outbox: [
        makeOutboxEntry("payments", payment.id, `Updated Payment ₹${payment.amount}`),
        ...prev.outbox,
      ],
      auditLogs: addAudit(prev, "PAYMENT_UPDATED", `Updated payment ₹${payment.amount} (${payment.mode.toUpperCase()})`),
    }));
    setToast("Payment receipt updated.");
  }

  function handleDeletePayment(paymentId: string) {
    const target = state.payments.find((p) => p.id === paymentId);
    if (!target) return;
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      payments: prev.payments.map((p) =>
        p.id === paymentId ? { ...p, is_deleted: true, deleted_at: now, updated_at: now, sync_status: "pending" } : p,
      ),
      outbox: [
        makeOutboxEntry("payments", paymentId, `Deleted Payment ₹${target.amount}`, "delete"),
        ...prev.outbox,
      ],
      auditLogs: addAudit(prev, "PAYMENT_DELETED", `Soft-deleted payment ₹${target.amount}`),
    }));
    setToast("Payment receipt deleted.");
  }

  function handleToggleOnline() {
    setState((prev) => ({
      ...prev,
      simulatedOnline: !prev.simulatedOnline,
    }));
  }

  async function handleSyncNow() {
    if (!state.simulatedOnline) {
      setSection("sync");
      setToast(tr(state.language, "err_offline_sync"));
      return;
    }

    setIsSyncing(true);
    try {
      const result = await pushAndPullSync(state);
      const acceptedSet = new Set(result.acceptedMutationIds);

      setState((prev) => ({
        ...prev,
        lastServerSeq: result.nextCursor,
        lastSyncedAt: result.serverTime,
        device: {
          ...prev.device,
          last_server_seq: result.nextCursor,
          last_synced_at: result.serverTime,
          updated_at: result.serverTime,
        },
        customers: prev.customers.map((c) =>
          prev.outbox.some((m) => acceptedSet.has(m.mutation_id) && m.entity_id === c.id)
            ? { ...c, sync_status: "synced", server_seq: result.nextCursor }
            : c,
        ),
        jobs: prev.jobs.map((j) =>
          prev.outbox.some((m) => acceptedSet.has(m.mutation_id) && m.entity_id === j.id)
            ? { ...j, sync_status: "synced", server_seq: result.nextCursor }
            : j,
        ),
        invoices: prev.invoices.map((i) =>
          prev.outbox.some((m) => acceptedSet.has(m.mutation_id) && m.entity_id === i.id)
            ? { ...i, sync_status: "synced", server_seq: result.nextCursor }
            : i,
        ),
        payments: prev.payments.map((p) =>
          prev.outbox.some((m) => acceptedSet.has(m.mutation_id) && m.entity_id === p.id)
            ? { ...p, sync_status: "synced", server_seq: result.nextCursor }
            : p,
        ),
        allocations: prev.allocations.map((a) =>
          prev.outbox.some((m) => acceptedSet.has(m.mutation_id) && m.entity_id === a.id)
            ? { ...a, sync_status: "synced", server_seq: result.nextCursor }
            : a,
        ),
        outbox: prev.outbox.map((m) =>
          acceptedSet.has(m.mutation_id)
            ? { ...m, status: "synced", synced_at: result.serverTime }
            : m,
        ),
      }));

      if (result.acceptedCount === 0 && result.duplicateCount === 0) {
        setToast(`Cloud synced (cursor #${result.nextCursor}).`);
      } else {
        setToast(
          `Synced ${result.acceptedCount} new (${result.duplicateCount} already synced) • cursor #${result.nextCursor}.`,
        );
        showPopup({
          badge: "Cloud Sync",
          title: "Data Synced Online!",
          subtitle: `${result.acceptedCount} record(s) pushed • Cursor #${result.nextCursor}`,
          tone: "success",
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Cloud API unreachable";
      setToast(`Sync paused — data kept safely offline (${msg}).`);
    } finally {
      window.setTimeout(() => setIsSyncing(false), 350);
    }
  }

  function addAudit(prev: LocalState, action: string, details: string) {
    const actor = prev.users.find((u) => u.id === prev.currentUserId);
    if (!actor) return prev.auditLogs;
    return [
      {
        id: newUuid(),
        timestamp: new Date().toISOString(),
        user_name: actor.full_name,
        role: actor.role,
        action,
        details,
      },
      ...prev.auditLogs,
    ];
  }

  function handleAddMaterial(mat: Material) {
    setState((prev) => ({
      ...prev,
      materials: [mat, ...prev.materials],
      auditLogs: addAudit(prev, "MATERIAL_ADDED", `Added ${mat.name} (${mat.stock_qty} ${mat.unit})`),
      outbox: [makeOutboxEntry("materials", mat.id, `Material: ${mat.name}`), ...prev.outbox],
    }));
    setToast(`Added material "${mat.name}".`);
  }

  function handleUpdateMaterial(mat: Material) {
    setState((prev) => ({
      ...prev,
      materials: prev.materials.map((m) => (m.id === mat.id ? mat : m)),
      outbox: [makeOutboxEntry("materials", mat.id, `Updated Material: ${mat.name}`), ...prev.outbox],
      auditLogs: addAudit(prev, "MATERIAL_UPDATED", `Updated material "${mat.name}"`),
    }));
    setToast(`Updated material "${mat.name}".`);
  }

  function handleDeleteMaterial(matId: string) {
    const target = state.materials.find((m) => m.id === matId);
    if (!target) return;
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      materials: prev.materials.map((m) =>
        m.id === matId ? { ...m, is_deleted: true, deleted_at: now, updated_at: now, sync_status: "pending" } : m,
      ),
      outbox: [makeOutboxEntry("materials", matId, `Deleted Material: ${target.name}`, "delete"), ...prev.outbox],
      auditLogs: addAudit(prev, "MATERIAL_DELETED", `Deleted material "${target.name}"`),
    }));
    setToast(`Deleted material "${target.name}".`);
  }

  function handleAddVendor(vendor: Vendor) {
    setState((prev) => ({
      ...prev,
      vendors: [vendor, ...prev.vendors],
      auditLogs: addAudit(prev, "VENDOR_ADDED", `Added vendor "${vendor.name}"`),
    }));
    setToast(`Added vendor "${vendor.name}".`);
  }

  function handleUpdateVendor(vendor: Vendor) {
    setState((prev) => ({
      ...prev,
      vendors: prev.vendors.map((v) => (v.id === vendor.id ? vendor : v)),
      auditLogs: addAudit(prev, "VENDOR_UPDATED", `Updated vendor "${vendor.name}"`),
    }));
    setToast(`Updated vendor "${vendor.name}".`);
  }

  function handleDeleteVendor(vendorId: string) {
    const target = state.vendors.find((v) => v.id === vendorId);
    setState((prev) => ({
      ...prev,
      vendors: prev.vendors.filter((v) => v.id !== vendorId),
      auditLogs: addAudit(prev, "VENDOR_DELETED", `Deleted vendor "${target?.name ?? vendorId}"`),
    }));
    setToast("Removed vendor.");
  }

  function handleAddVendorPayment(payment: VendorPayment) {
    const vName = state.vendors.find((v) => v.id === payment.vendor_id)?.name ?? "Vendor";
    const pvNo = getNextNumberFromState(state, "vendor_payment");
    setState((prev) => ({
      ...prev,
      documentSeries: advanceSeriesMap(prev.documentSeries, "vendor_payment"),
      vendorPaymentNumbers: { ...prev.vendorPaymentNumbers, [payment.id]: pvNo },
      vendorPayments: [payment, ...prev.vendorPayments],
      auditLogs: addAudit(prev, "VENDOR_PAID", `${pvNo}: Paid ₹${payment.amount} to ${vName} (${payment.mode.toUpperCase()})`),
    }));
    showPopup({
      badge: "Vendor Payment",
      title: "Payment Recorded!",
      subtitle: `₹${payment.amount.toLocaleString("en-IN")} paid to ${vName}`,
      tone: "success",
    });
  }

  function handleAddPurchaseOrder(po: PurchaseOrder) {
    setState((prev) => ({
      ...prev,
      nextPoSeq: prev.nextPoSeq + 1,
      documentSeries: advanceSeriesMap(prev.documentSeries, "purchase_order"),
      purchaseOrders: [po, ...prev.purchaseOrders],
      auditLogs: addAudit(prev, "PO_CREATED", `Created ${po.po_number} (₹${po.total_amount})`),
    }));
    showPopup({
      badge: "Purchase Order",
      title: "PO Created!",
      subtitle: `${po.po_number} • ₹${po.total_amount.toLocaleString("en-IN")}`,
      tone: "indigo",
    });
  }

  function handleUpdatePoStatus(poId: string, status: PurchaseOrder["status"]) {
    setState((prev) => ({
      ...prev,
      purchaseOrders: prev.purchaseOrders.map((p) => (p.id === poId ? { ...p, status } : p)),
    }));
    setToast(`Purchase order marked ${status.toUpperCase()}.`);
  }

  function handleDeletePurchaseOrder(poId: string) {
    setState((prev) => ({
      ...prev,
      purchaseOrders: prev.purchaseOrders.filter((p) => p.id !== poId),
    }));
    setToast("Deleted purchase order.");
  }

  function handleAdjustStock(materialId: string, delta: number, reason: string) {
    setState((prev) => {
      const target = prev.materials.find((m) => m.id === materialId);
      if (!target) return prev;
      const nextQty = Math.max(0, target.stock_qty + delta);
      return {
        ...prev,
        materials: prev.materials.map((m) =>
          m.id === materialId ? { ...m, stock_qty: nextQty, updated_at: new Date().toISOString() } : m,
        ),
        auditLogs: addAudit(prev, "STOCK_ADJUSTED", `${target.name}: ${delta > 0 ? "+" : ""}${delta} (${reason})`),
      };
    });
    setToast(`Stock updated (${delta > 0 ? "+" : ""}${delta}).`);
  }

  function handleAddExpense(exp: ExpenseRecord) {
    const usedAutoRef = exp.bill_no.startsWith(state.documentSeries.expense_bill.prefix);
    setState((prev) => ({
      ...prev,
      documentSeries: usedAutoRef
        ? advanceSeriesMap(prev.documentSeries, "expense_bill")
        : prev.documentSeries,
      expenses: [exp, ...prev.expenses],
      outbox: [makeOutboxEntry("expenses", exp.id, `Expense ₹${exp.amount} (${exp.vendor_name})`), ...prev.outbox],
      auditLogs: addAudit(prev, "EXPENSE_RECORDED", `₹${exp.amount} to ${exp.vendor_name} (${exp.category})`),
    }));
    setToast(`Recorded bill of ₹${exp.amount.toLocaleString("en-IN")} (ITC updated).`);
  }

  function handleUpdateExpense(exp: ExpenseRecord) {
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) => (e.id === exp.id ? exp : e)),
      outbox: [makeOutboxEntry("expenses", exp.id, `Updated Expense ₹${exp.amount}`), ...prev.outbox],
      auditLogs: addAudit(prev, "EXPENSE_UPDATED", `Updated bill ${exp.bill_no} (₹${exp.amount})`),
    }));
    setToast("Expense / purchase bill updated.");
  }

  function handleDeleteExpense(expId: string) {
    const target = state.expenses.find((e) => e.id === expId);
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== expId),
      auditLogs: addAudit(prev, "EXPENSE_DELETED", `Deleted bill ${target?.bill_no ?? expId}`),
    }));
    setToast("Expense bill deleted.");
  }

  function handleBulkImportRateCard(items: RateCardItem[]) {
    setState((prev) => ({
      ...prev,
      rateCard: [...items, ...prev.rateCard],
      auditLogs: addAudit(prev, "RATECARD_IMPORTED", `Bulk imported ${items.length} rate card item(s)`),
    }));
    showPopup({
      badge: "CSV Import",
      title: `${items.length} Rate Card Items Added!`,
      subtitle: "Ready for instant invoice auto-fill",
      tone: "success",
    });
  }

  function handleConvertPoToBillAndStock(po: PurchaseOrder) {
    const vendor = state.vendors.find((v) => v.id === po.vendor_id);
    const now = new Date().toISOString();
    const taxable = po.items.reduce((s, it) => s + it.qty * it.rate, 0);
    const totalTax = po.items.reduce((s, it) => s + (it.qty * it.rate * it.gst_percent) / 100, 0);
    const avgRate = taxable > 0 ? Math.round((totalTax / taxable) * 100) : 0;
    const isInter = Boolean(vendor?.gstin && vendor.gstin.slice(0, 2) !== state.company.state_code);
    const cgst = isInter ? 0 : Math.floor((totalTax * 100) / 2) / 100;
    const sgst = isInter ? 0 : Math.round((totalTax - cgst) * 100) / 100;
    const igst = isInter ? Math.round(totalTax * 100) / 100 : 0;

    const expense: ExpenseRecord = {
      id: newUuid(),
      branch_id: po.branch_id,
      date: now,
      category: "paper_purchase",
      vendor_name: vendor?.name ?? "Supplier",
      vendor_gstin: vendor?.gstin ?? null,
      bill_no: po.po_number,
      taxable_amount: Math.round(taxable * 100) / 100,
      gst_rate_percent: avgRate,
      is_inter_state: isInter,
      cgst_amount: cgst,
      sgst_amount: sgst,
      igst_amount: igst,
      amount: Math.round((taxable + totalTax) * 100) / 100,
      mode: "bank_transfer",
      notes: `Auto-created from Purchase Order ${po.po_number}`,
    };

    setState((prev) => {
      let nextMaterials = [...prev.materials];
      for (const it of po.items) {
        const idx = nextMaterials.findIndex(
          (m) =>
            !m.is_deleted &&
            m.branch_id === po.branch_id &&
            m.name.toLowerCase() === it.description.toLowerCase(),
        );
        if (idx >= 0) {
          const existing = nextMaterials[idx]!;
          nextMaterials[idx] = {
            ...existing,
            stock_qty: existing.stock_qty + it.qty,
            default_rate: it.rate,
            updated_at: now,
            sync_status: "pending",
          };
        } else {
          nextMaterials.unshift({
            id: newUuid(),
            company_id: prev.company.id,
            branch_id: po.branch_id,
            name: it.description,
            category: "paper",
            unit: it.unit,
            hsn_code: it.hsn_code,
            gsm: null,
            size_label: null,
            stock_qty: it.qty,
            reorder_level: Math.max(2, Math.round(it.qty * 0.2)),
            default_rate: it.rate,
            created_at: now,
            updated_at: now,
            is_deleted: false,
            deleted_at: null,
            server_seq: null,
            sync_status: "pending",
          });
        }
      }
      return {
        ...prev,
        expenses: [expense, ...prev.expenses],
        materials: nextMaterials,
        purchaseOrders: prev.purchaseOrders.map((p) =>
          p.id === po.id ? { ...p, status: "received", converted_to_bill: true } : p,
        ),
        auditLogs: addAudit(prev, "PO_CONVERTED", `Converted ${po.po_number} to Purchase Bill (ITC) & added stock`),
      };
    });
    showPopup({
      badge: "PO Received",
      title: "Bill & Stock Created!",
      subtitle: `${po.po_number} • ITC updated & inventory increased`,
      tone: "success",
    });
  }

  function handleAddRateCardItem(item: RateCardItem) {
    setState((prev) => ({
      ...prev,
      rateCard: [item, ...prev.rateCard],
      auditLogs: addAudit(prev, "RATECARD_ADDED", `Added "${item.name}" @ ₹${item.default_rate}`),
    }));
    setToast(`Added "${item.name}" to Rate Card.`);
  }

  function handleDeleteRateCardItem(itemId: string) {
    setState((prev) => ({
      ...prev,
      rateCard: prev.rateCard.filter((r) => r.id !== itemId),
    }));
    setToast("Removed item from Rate Card.");
  }

  function handleAddVoucher(voucher: JournalEntry) {
    setState((prev) => ({
      ...prev,
      documentSeries: advanceSeriesMap(prev.documentSeries, "voucher"),
      vouchers: [voucher, ...prev.vouchers],
      outbox: [makeOutboxEntry("vouchers", voucher.id, `Voucher ${voucher.voucherNumber}`), ...prev.outbox],
      auditLogs: addAudit(prev, "VOUCHER_POSTED", `${voucher.voucherType.toUpperCase()} ${voucher.voucherNumber}`),
    }));
    setToast(`Posted balanced voucher ${voucher.voucherNumber}.`);
    showPopup({
      badge: voucher.voucherType.toUpperCase(),
      title: "Voucher Posted!",
      subtitle: `${voucher.voucherNumber} — Balanced Double-Entry`,
      tone: "indigo",
    });
  }

  function handleToggleReconciled(voucherId: string) {
    setState((prev) => {
      const exists = prev.reconciledVoucherIds.includes(voucherId);
      return {
        ...prev,
        reconciledVoucherIds: exists
          ? prev.reconciledVoucherIds.filter((id) => id !== voucherId)
          : [...prev.reconciledVoucherIds, voucherId],
      };
    });
  }

  function handleAddEmployee(emp: PayrollEmployee) {
    setState((prev) => ({
      ...prev,
      employees: [...prev.employees, emp],
      auditLogs: addAudit(prev, "EMPLOYEE_ADDED", `Added employee ${emp.name} (${emp.designation})`),
    }));
    showPopup({
      badge: "Staff Added",
      title: "Employee Added!",
      subtitle: `${emp.name} — ${emp.designation}`,
      tone: "success",
    });
  }

  function handleUpdateEmployee(emp: PayrollEmployee) {
    setState((prev) => ({
      ...prev,
      employees: prev.employees.map((e) => (e.id === emp.id ? emp : e)),
      auditLogs: addAudit(prev, "EMPLOYEE_UPDATED", `Updated employee ${emp.name}`),
    }));
    setToast(`Updated employee "${emp.name}".`);
  }

  function handleDeleteEmployee(empId: string) {
    const target = state.employees.find((e) => e.id === empId);
    setState((prev) => ({
      ...prev,
      employees: prev.employees.filter((e) => e.id !== empId),
      auditLogs: addAudit(prev, "EMPLOYEE_DELETED", `Removed employee ${target?.name ?? empId}`),
    }));
    setToast(`Removed employee "${target?.name ?? ""}".`);
  }

  function handleAddStaffAdvance(adv: StaffAdvanceRecord) {
    const emp = state.employees.find((e) => e.id === adv.employee_id);
    setState((prev) => ({
      ...prev,
      staffAdvances: [adv, ...prev.staffAdvances],
      auditLogs: addAudit(
        prev,
        "STAFF_ADVANCE_GIVEN",
        `Paid ₹${adv.amount} advance to ${emp?.name ?? "staff"} (${adv.mode})`,
      ),
    }));
    showPopup({
      badge: "Staff Advance",
      title: "Advance Recorded!",
      subtitle: `₹${adv.amount.toLocaleString("en-IN")} given to ${emp?.name ?? "Employee"}`,
      tone: "indigo",
    });
  }

  function handleUpdateStaffAdvance(adv: StaffAdvanceRecord) {
    setState((prev) => ({
      ...prev,
      staffAdvances: prev.staffAdvances.map((a) => (a.id === adv.id ? adv : a)),
      auditLogs: addAudit(prev, "STAFF_ADVANCE_UPDATED", `Updated advance ${adv.reference_no} to ₹${adv.amount}`),
    }));
    setToast(`Updated advance ${adv.reference_no}.`);
  }

  function handleDeleteStaffAdvance(advId: string) {
    setState((prev) => ({
      ...prev,
      staffAdvances: prev.staffAdvances.filter((a) => a.id !== advId),
      auditLogs: addAudit(prev, "STAFF_ADVANCE_DELETED", `Deleted advance entry ${advId}`),
    }));
    setToast("Advance entry deleted.");
  }

  function handleRecordStaffSalaryPayment(sal: StaffSalaryPayment, voucher: JournalEntry) {
    const emp = state.employees.find((e) => e.id === sal.employee_id);
    setState((prev) => ({
      ...prev,
      staffSalaryPayments: [sal, ...prev.staffSalaryPayments],
      vouchers: [voucher, ...prev.vouchers],
      outbox: [
        makeOutboxEntry("vouchers", voucher.id, `Salary ${emp?.name ?? ""} ${sal.month_key}: ₹${sal.net_paid}`),
        ...prev.outbox,
      ],
      auditLogs: addAudit(
        prev,
        "SALARY_PAID",
        `Paid ₹${sal.net_paid} salary to ${emp?.name ?? "staff"} (${sal.month_key}${sal.advance_deducted > 0 ? `, Adv ded. ₹${sal.advance_deducted}` : ""})`,
      ),
    }));
    showPopup({
      badge: "Salary Paid",
      title: "Salary Recorded!",
      subtitle: `${emp?.name ?? "Employee"} • ${sal.month_key} • ₹${sal.net_paid.toLocaleString("en-IN")}`,
      tone: "success",
    });
  }

  function handleUpdateStaffSalaryPayment(sal: StaffSalaryPayment, voucher: JournalEntry) {
    const emp = state.employees.find((e) => e.id === sal.employee_id);
    setState((prev) => ({
      ...prev,
      staffSalaryPayments: prev.staffSalaryPayments.map((p) => (p.id === sal.id ? sal : p)),
      vouchers: prev.vouchers.map((v) => (v.id === voucher.id ? voucher : v)),
      auditLogs: addAudit(
        prev,
        "SALARY_UPDATED",
        `Updated salary payout for ${emp?.name ?? "staff"} (${sal.month_key}): ₹${sal.net_paid}`,
      ),
    }));
    setToast(`Updated salary payout for ${emp?.name ?? "employee"} (${sal.month_key}).`);
  }

  function handleDeleteStaffSalaryPayment(salId: string) {
    setState((prev) => ({
      ...prev,
      staffSalaryPayments: prev.staffSalaryPayments.filter((p) => p.id !== salId),
      vouchers: prev.vouchers.filter((v) => v.id !== salId),
      auditLogs: addAudit(prev, "SALARY_DELETED", `Deleted salary payout ${salId}`),
    }));
    setToast("Salary payout deleted.");
  }

  function handleRunPayroll(run: PayrollRun, voucher: JournalEntry) {
    setState((prev) => ({
      ...prev,
      payrollRuns: [run, ...prev.payrollRuns],
      vouchers: [voucher, ...prev.vouchers],
      outbox: [
        makeOutboxEntry("payroll_runs", run.id, `Payroll ${run.month_label}: ₹${run.net_paid}`),
        makeOutboxEntry("vouchers", voucher.id, `Voucher ${voucher.voucherNumber}`),
        ...prev.outbox,
      ],
      auditLogs: addAudit(
        prev,
        "PAYROLL_POSTED",
        `${run.month_label}: Gross ₹${run.gross_total}, TDS ₹${run.tds_total}, PF ₹${run.pf_total}`,
      ),
    }));
    setToast(`Posted ${run.month_label} payroll voucher (TDS & PF accounted).`);
    showPopup({
      badge: "Payroll Run",
      title: "Payroll Posted!",
      subtitle: `${run.month_label} • ${run.employee_count} staff • ₹${run.net_paid.toLocaleString("en-IN")} net`,
      tone: "success",
    });
  }

  function handleAddJobFile(file: LocalJobFile) {
    setState((prev) => ({
      ...prev,
      jobFiles: [file, ...prev.jobFiles],
      auditLogs: addAudit(prev, "ARTWORK_ATTACHED", `Attached ${file.file_name}`),
    }));
    setToast(`Attached "${file.file_name}" to job card.`);
  }

  function handleConvertDcToInvoice(dc: Invoice) {
    const fakeJob: Job = {
      id: dc.id,
      company_id: dc.company_id,
      branch_id: dc.branch_id,
      customer_id: dc.customer_id,
      job_number: dc.invoice_number,
      title: state.invoiceExtras[dc.id]?.is_proforma
        ? `Against Proforma Invoice ${dc.invoice_number}`
        : `Against Delivery Challan ${dc.invoice_number}`,
      job_type: "custom",
      status: "delivered",
      quantity: 1,
      delivered_qty: 1,
      delivery_status: dc.delivery_status,
      due_date: null,
      print_specs: {},
      estimated_amount: dc.taxable_amount,
      notes: dc.notes,
      assigned_to_user_id: null,
      created_at: dc.created_at,
      updated_at: dc.updated_at,
      is_deleted: false,
      deleted_at: null,
      server_seq: null,
      sync_status: "pending",
    };
    setPrefillDocType("tax_invoice");
    setPrefillJob(fakeJob);
    setSection("invoices");
    setShowNewInvoiceModal(true);
  }

  function handleIssueCreditNote(inv: Invoice) {
    const fakeJob: Job = {
      id: inv.id,
      company_id: inv.company_id,
      branch_id: inv.branch_id,
      customer_id: inv.customer_id,
      job_number: inv.invoice_number,
      title: `Credit Note against ${inv.invoice_number}`,
      job_type: "custom",
      status: "delivered",
      quantity: 1,
      delivered_qty: 1,
      delivery_status: inv.delivery_status,
      due_date: null,
      print_specs: {},
      estimated_amount: inv.taxable_amount,
      notes: inv.notes,
      assigned_to_user_id: null,
      created_at: inv.created_at,
      updated_at: inv.updated_at,
      is_deleted: false,
      deleted_at: null,
      server_seq: null,
      sync_status: "pending",
    };
    setPrefillDocType("credit_note");
    setPrefillRefInvoiceId(inv.id);
    setPrefillJob(fakeJob);
    setSection("invoices");
    setShowNewInvoiceModal(true);
  }

  function handleAssignJobMachine(jobId: string, machineId: string) {
    setState((prev) => ({
      ...prev,
      jobMachines: { ...prev.jobMachines, [jobId]: machineId },
    }));
    const mName = state.machines.find((m) => m.id === machineId)?.name ?? "Unassigned";
    setToast(`Assigned machine: ${mName}.`);
  }

  function handleChangeLanguage(language: AppLanguage) {
    setState((prev) => ({ ...prev, language }));
  }

  function handleToggleTheme() {
    setState((prev) => ({
      ...prev,
      theme: prev.theme === "dark" ? "light" : "dark",
    }));
  }

  function handleSwitchBranch(val: string) {
    if (val === "ALL") {
      setAdminBranchFilter("ALL");
      setToast("Viewing ALL branches consolidated.");
      return;
    }
    const found = state.branches.find((b) => b.id === val || b.code === val);
    if (!found) return;
    setAdminBranchFilter(found.id);
    setState((prev) => ({
      ...prev,
      branchCode: found.code,
      device: { ...prev.device, branch_id: found.id },
    }));
    setToast(`Viewing branch: ${found.name} (${found.code}).`);
  }

  function handleAddBranch(branch: LocalBranch) {
    if (state.branches.length >= state.license.max_branches) {
      setToast(tr(state.language, "err_plan_branch_limit"));
      return;
    }
    setState((prev) => ({
      ...prev,
      branches: [...prev.branches, branch],
      auditLogs: addAudit(prev, "BRANCH_ADDED", `Added branch ${branch.code} — ${branch.name} (${branch.city})`),
    }));
    showPopup({
      badge: "New Branch",
      title: "Branch Created!",
      subtitle: `${branch.code} — ${branch.name} (${branch.city})`,
      tone: "indigo",
    });
  }

  function handleActivateLicense(license: ActivatedLicense) {
    setState((prev) => ({
      ...prev,
      license,
      auditLogs: addAudit(
        prev,
        "LICENSE_ACTIVATED",
        `Activated ${license.plan.toUpperCase()} plan for "${license.company}" until ${license.expires_at}`,
      ),
    }));
    showPopup({
      badge: `${license.plan.toUpperCase()} PLAN`,
      title: "License Activated!",
      subtitle: `Valid until ${license.expires_at} • ${license.max_branches >= 99 ? "Unlimited" : license.max_branches} branch(es)`,
      tone: "success",
    });
  }

  function handleTransferStock(materialId: string, toBranchId: string, qty: number, notes: string) {
    const src = state.materials.find((m) => m.id === materialId);
    if (!src || src.branch_id === toBranchId) {
      setToast("Choose a different destination branch.");
      return;
    }
    if (qty > src.stock_qty) {
      setToast(`Insufficient stock — only ${src.stock_qty} ${src.unit} available.`);
      return;
    }
    const fromCode = state.branches.find((b) => b.id === src.branch_id)?.code ?? "HO";
    const toCode = state.branches.find((b) => b.id === toBranchId)?.code ?? "TH";
    const now = new Date().toISOString();

    setState((prev) => {
      const updatedMaterials = prev.materials.map((m) =>
        m.id === src.id
          ? { ...m, stock_qty: m.stock_qty - qty, updated_at: now }
          : m,
      );
      const existingDest = updatedMaterials.find(
        (m) => m.branch_id === toBranchId && m.name.toLowerCase() === src.name.toLowerCase(),
      );
      const finalMaterials = existingDest
        ? updatedMaterials.map((m) =>
            m.id === existingDest.id
              ? { ...m, stock_qty: m.stock_qty + qty, updated_at: now }
              : m,
          )
        : [
            {
              ...src,
              id: newUuid(),
              branch_id: toBranchId,
              stock_qty: qty,
              created_at: now,
              updated_at: now,
              sync_status: "pending" as const,
            },
            ...updatedMaterials,
          ];

      return {
        ...prev,
        materials: finalMaterials,
        stockTransfers: [
          {
            id: newUuid(),
            date: now,
            from_branch_id: src.branch_id,
            to_branch_id: toBranchId,
            material_name: src.name,
            qty,
            unit: src.unit,
            notes,
          },
          ...prev.stockTransfers,
        ],
        auditLogs: addAudit(
          prev,
          "STOCK_TRANSFERRED",
          `${src.name}: ${qty} ${src.unit} (${fromCode} → ${toCode})`,
        ),
      };
    });

    showPopup({
      badge: `${fromCode} → ${toCode}`,
      title: "Stock Transferred!",
      subtitle: `${qty} ${src.unit} of ${src.name}`,
      tone: "success",
    });
  }

  function handleUpdateBranding(branding: InvoiceBranding) {
    setState((prev) => ({ ...prev, invoiceBranding: branding }));
    setToast(`Invoice theme set to ${branding.theme.toUpperCase()}.`);
  }

  function handleUpdateCompany(patch: {
    legal_name: string;
    gstin: string | null;
    state_code: string;
    phone: string | null;
    address: string | null;
    enabled_job_types: PrintJobType[];
    bankDetails: BankDetails;
  }) {
    const { bankDetails, ...companyPatch } = patch;
    setState((prev) => ({
      ...prev,
      bankDetails,
      company: {
        ...prev.company,
        ...companyPatch,
        updated_at: new Date().toISOString(),
      },
      auditLogs: addAudit(prev, "SETTINGS_UPDATED", "Updated company GST / Bank / UPI settings"),
    }));
    setToast("Company GST & UPI Bank profile updated.");
  }

  function handleUpdateAutoPress(next: AutoPressData, auditAction: string, auditDetail: string) {
    setState((prev) => ({
      ...prev,
      autoPress: next,
      auditLogs: addAudit(prev, auditAction, auditDetail),
    }));
  }

  function handleConsolidateDcsToInvoice(dcs: OutwardDispatchDc[]) {
    if (dcs.length === 0) return;
    const customer = state.customers.find((c) => c.id === dcs[0]!.customer_id);
    if (!customer) return;

    const merged = new Map<
      string,
      { description: string; hsnSacCode: string; unit: string; quantity: number; unitPrice: number; gstRatePercent: number }
    >();
    for (const dc of dcs) {
      for (const it of dc.items) {
        const key = `${it.description}|${it.rate}|${it.gst_rate_percent}`;
        const prev = merged.get(key);
        if (prev) {
          prev.quantity += it.qty;
        } else {
          merged.set(key, {
            description: it.description,
            hsnSacCode: it.hsn_sac_code || "9988",
            unit: "PCS",
            quantity: it.qty,
            unitPrice: it.rate,
            gstRatePercent: it.gst_rate_percent,
          });
        }
      }
    }
    const lineInputs = Array.from(merged.values());
    const now = new Date();
    const fyCode = getIndianFinancialYear(now);
    const invNo = getNextNumberFromState(state, "tax_invoice", now);
    const calc = calculateInvoiceTotals({
      sellerStateCode: state.company.state_code,
      placeOfSupply: customer.state_code,
      applyRoundOff: true,
      items: lineInputs.map((l) => ({
        hsnSacCode: l.hsnSacCode,
        unit: l.unit,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        discountAmount: 0,
        gstRatePercent: l.gstRatePercent,
      })),
    });
    const invoiceId = newUuid();
    const isoNow = now.toISOString();
    const dcNos = dcs.map((d) => d.dc_no).join(", ");
    const poNos = Array.from(new Set(dcs.map((d) => d.po_no).filter(Boolean))).join(", ");
    const invoice: Invoice = {
      id: invoiceId,
      company_id: state.company.id,
      branch_id: state.device.branch_id,
      device_id: state.device.id,
      customer_id: customer.id,
      doc_type: "tax_invoice",
      status: "finalized",
      fy_code: fyCode,
      invoice_number: invNo,
      invoice_date: isoNow,
      place_of_supply: customer.state_code,
      customer_gstin_snapshot: customer.gstin,
      reference_invoice_id: null,
      taxable_amount: calc.taxableAmount,
      cgst_amount: calc.cgstAmount,
      sgst_amount: calc.sgstAmount,
      igst_amount: calc.igstAmount,
      round_off: calc.roundOff,
      total_amount: calc.grandTotal,
      advance_applied: 0,
      delivery_status: "delivered",
      pdf_storage_key: null,
      notes: `Consolidated against Outward DC(s): ${dcNos}`,
      created_by_user_id: state.currentUserId ?? state.users[0]!.id,
      created_at: isoNow,
      updated_at: isoNow,
      is_deleted: false,
      deleted_at: null,
      server_seq: null,
      sync_status: "pending",
      items: lineInputs.map((l, idx) => {
        const res = calc.lines[idx]!;
        return {
          id: newUuid(),
          company_id: state.company.id,
          invoice_id: invoiceId,
          job_id: null,
          description: l.description,
          hsn_sac_code: res.hsnSacCode,
          unit: res.unit,
          quantity: res.quantity,
          unit_price: l.unitPrice,
          discount_amount: 0,
          taxable_amount: res.taxableAmount,
          gst_rate_percent: res.gstRatePercent,
          cgst_amount: res.cgstAmount,
          sgst_amount: res.sgstAmount,
          igst_amount: res.igstAmount,
          line_total: res.lineTotal,
        };
      }),
    };
    const dcIdSet = new Set(dcs.map((d) => d.id));
    setState((prev) => ({
      ...prev,
      nextInvoiceSeq: prev.nextInvoiceSeq + 1,
      documentSeries: advanceSeriesMap(prev.documentSeries, "tax_invoice", now),
      invoices: [invoice, ...prev.invoices],
      invoiceExtras: {
        ...prev.invoiceExtras,
        [invoiceId]: {
          po_number: poNos || undefined,
          transport_name: dcNos,
        },
      },
      autoPress: {
        ...prev.autoPress,
        outwardDcs: prev.autoPress.outwardDcs.map((dc) =>
          dcIdSet.has(dc.id) ? { ...dc, status: "billed", billed_invoice_no: invNo } : dc,
        ),
      },
      outbox: [
        makeOutboxEntry("invoices", invoiceId, `Consolidated ${invNo} from ${dcs.length} DC(s)`),
        ...prev.outbox,
      ],
      auditLogs: addAudit(prev, "DC_CONSOLIDATED_TO_BILL", `Created ${invNo} from DCs: ${dcNos}`),
    }));
    setPreviewInvoiceId(invoiceId);
    showPopup({
      badge: `${dcs.length} DC(s) Merged`,
      title: "Monthly GST Bill Created!",
      subtitle: `${invNo} • ₹${invoice.total_amount.toLocaleString("en-IN")}`,
      tone: "success",
    });
  }

  function handleUpdateDocumentSeries(series: Record<DocumentSeriesKey, DocumentSeriesConfig>) {
    setState((prev) => ({
      ...prev,
      documentSeries: series,
      auditLogs: addAudit(prev, "BILL_SERIES_UPDATED", "Updated document numbering / GST bill series settings"),
    }));
    setToast("Document numbering series updated.");
  }

  function handleResetDemo() {
    const fresh = resetLocalState();
    setState(fresh);
    setToast("Demo data reset to defaults.");
  }

  const syncClass = !state.simulatedOnline
    ? "offline"
    : pendingCount > 0
      ? "pending"
      : "synced";

  const syncLabel = !state.simulatedOnline
    ? `${tr(state.language, "offline")} • ${pendingCount} ${tr(state.language, "pending")}`
    : pendingCount > 0
      ? `Online • ${pendingCount} ${tr(state.language, "pending")}`
      : tr(state.language, "online_synced");

  if (!currentUser) {
    return (
      <LoginView
        companyName={state.company.legal_name}
        language={state.language}
        onChangeLanguage={handleChangeLanguage}
        users={state.users}
        onLogin={handleLogin}
      />
    );
  }

  const allowedSections = ROLE_ALLOWED_SECTIONS[currentUser.role];
  const isAdmin = currentUser.role === "owner";
  const canBill = currentUser.role === "owner" || currentUser.role === "billing_operator";
  const activeSection = allowedSections.includes(section) ? section : allowedSections[0]!;

  const mainNavIds: NavSection[] = ["dashboard", "invoices", "auto_press", "jobs", "customers", "payments", "inventory"];
  const adminNavIds: NavSection[] = ["accounting", "staff_salary", "sync"];
  const searchTerm = sidebarSearch.trim().toLowerCase();
  const matchesNav = (id: NavSection) =>
    allowedSections.includes(id) &&
    (!searchTerm || tr(state.language, NAV_KEYS[id]).toLowerCase().includes(searchTerm));
  const openJobsCount = scopedState.jobs.filter(
    (j) => !j.is_deleted && !["delivered", "cancelled"].includes(j.status),
  ).length;
  const userInitial = (currentUser.full_name.trim()[0] || "U").toUpperCase();

  return (
    <div className={`app-shell ${sidebarCollapsed ? "sidebar-collapsed" : ""}`}>
      <div className="sidebar-slot">
        <aside className={`sidebar ${sidebarCollapsed ? "collapsed" : ""}`}>
          <div className="sidebar-aura" aria-hidden="true" />

          <button
            type="button"
            className="sidebar-toggle-btn"
            onClick={toggleSidebar}
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <ChevronLeft size={14} strokeWidth={2.6} />
          </button>

          <div className="sidebar-content">
            <div className="brand">
              <BrandLogo size={38} />
              <div className="brand-text">
                <div className="brand-title">PrintBill Pro</div>
                <div className="brand-sub">Press GST Billing SaaS</div>
              </div>
            </div>

            <div
              className="sidebar-search"
              onClick={() => setShowGlobalSearch(true)}
              title="Quick Search (Ctrl+K / ⌘K)"
            >
              <Search size={15} style={{ color: "rgba(226,232,240,0.7)", flexShrink: 0 }} />
              <input
                ref={sidebarSearchRef}
                type="text"
                placeholder="Search tools..."
                value={sidebarSearch}
                onChange={(e) => setSidebarSearch(e.target.value)}
              />
              {sidebarSearch ? (
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setSidebarSearch(""); }}
                  style={{ border: 0, background: "transparent", color: "#cbd5e1", cursor: "pointer", fontSize: 12, padding: 0 }}
                >
                  ×
                </button>
              ) : (
                <span className="sidebar-search-kbd">⌘K</span>
              )}
            </div>

            <nav className="nav-list">
              <div className="nav-section-label">Main</div>
              <div className="nav-divider" />

              {NAV_ITEMS.filter((item) => mainNavIds.includes(item.id) && matchesNav(item.id)).map((item) => {
                const Icon = item.icon;
                const badgeCount = item.id === "jobs" ? openJobsCount : 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`nav-item ${activeSection === item.id ? "active" : ""}`}
                    onClick={() => setSection(item.id)}
                    title={tr(state.language, NAV_KEYS[item.id])}
                  >
                    <Icon size={18} />
                    <span className="nav-label">{tr(state.language, NAV_KEYS[item.id])}</span>
                    {badgeCount > 0 && <span className="nav-badge subtle">{badgeCount}</span>}
                    {badgeCount > 0 && <span className="nav-dot" />}
                  </button>
                );
              })}

              <div className="nav-divider" />
              <div className="nav-section-label">Workspace</div>

              {isAdmin && (
                <>
                  {!sidebarCollapsed && !searchTerm ? (
                    <>
                      <button
                        type="button"
                        className={`nav-item ${adminNavIds.includes(activeSection) ? "active" : ""}`}
                        onClick={() => setFinanceTreeOpen((o) => !o)}
                        title="Finance & Admin"
                      >
                        <BookOpen size={18} />
                        <span className="nav-label">Finance & Admin</span>
                        <ChevronDown
                          size={15}
                          className={`nav-chevron ${financeTreeOpen ? "open" : ""}`}
                        />
                      </button>
                      <div className={`nav-accordion ${financeTreeOpen ? "open" : ""}`}>
                        <div className="nav-accordion-inner">
                          {[
                            { id: "accounting" as NavSection, color: "#a3e635" },
                            { id: "staff_salary" as NavSection, color: "#fb923c" },
                            { id: "sync" as NavSection, color: "#818cf8" },
                          ]
                            .filter((sub) => allowedSections.includes(sub.id))
                            .map((sub) => (
                              <button
                                key={sub.id}
                                type="button"
                                className={`nav-sub-item ${activeSection === sub.id ? "active" : ""}`}
                                onClick={() => setSection(sub.id)}
                              >
                                <span className="nav-sub-dot" style={{ background: sub.color }} />
                                <span>{tr(state.language, NAV_KEYS[sub.id])}</span>
                                {sub.id === "sync" && pendingCount > 0 && (
                                  <span className="nav-badge" style={{ marginLeft: "auto" }}>{pendingCount}</span>
                                )}
                              </button>
                            ))}
                        </div>
                      </div>
                    </>
                  ) : (
                    NAV_ITEMS.filter((item) => adminNavIds.includes(item.id) && matchesNav(item.id)).map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`nav-item ${activeSection === item.id ? "active" : ""}`}
                          onClick={() => setSection(item.id)}
                          title={tr(state.language, NAV_KEYS[item.id])}
                        >
                          <Icon size={18} />
                          <span className="nav-label">{tr(state.language, NAV_KEYS[item.id])}</span>
                          {item.id === "sync" && pendingCount > 0 && (
                            <span className="nav-badge">{pendingCount}</span>
                          )}
                          {item.id === "sync" && pendingCount > 0 && <span className="nav-dot" />}
                        </button>
                      );
                    })
                  )}
                </>
              )}
            </nav>

            <div className="nav-divider" />
            <button
              type="button"
              className="sidebar-theme-row"
              onClick={() =>
                setState((prev) => ({
                  ...prev,
                  theme: prev.theme === "dark" ? "light" : "dark",
                }))
              }
              title={state.theme === "dark" ? "Switch to Light Mode" : "Switch to Night Mode"}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                {state.theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
                <span className="sidebar-theme-label">Night mode</span>
              </span>
              <span className={`glass-switch ${state.theme === "dark" ? "on" : ""}`}>
                <span className="glass-switch-thumb" />
              </span>
            </button>

            <div className="sidebar-footer">
              <div className="sidebar-profile">
                <div className="sidebar-avatar" title={currentUser.full_name}>
                  {userInitial}
                  <span className="sidebar-avatar-dot" />
                </div>
                <div className="sidebar-profile-meta" style={{ minWidth: 0, flex: 1 }}>
                  <strong>{currentUser.full_name}</strong>
                  <div style={{ fontSize: 11 }}>
                    {ROLE_LABELS[currentUser.role]} •{" "}
                    <span style={{ color: "#a3e635", fontWeight: 700 }}>
                      {state.license.plan.toUpperCase()}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm sidebar-logout-btn"
                style={{
                  width: "100%",
                  background: "rgba(255,255,255,0.08)",
                  color: "#f8fafc",
                  borderColor: "rgba(255,255,255,0.14)",
                }}
                onClick={handleLogout}
                title={tr(state.language, "logout")}
              >
                <LogOut size={14} />
                <span className="sidebar-logout-label">{tr(state.language, "logout")}</span>
              </button>
            </div>
          </div>
        </aside>
      </div>

      <div className="main-col">
        <div className="topbar-sticky-wrap">
        <header className="topbar">
          <div className="topbar-title">
            <h1>{tr(state.language, TITLE_KEYS[activeSection].title)}</h1>
            <p>{tr(state.language, TITLE_KEYS[activeSection].sub)}</p>
          </div>
          <div className="topbar-actions">
            {isAdmin ? (
              <select
                className="select"
                style={{ width: 146 }}
                title="Filter by Press Branch"
                value={effectiveBranchFilter}
                onChange={(e) => handleSwitchBranch(e.target.value)}
              >
                <option value="ALL">{tr(state.language, "all_branches")} ({state.branches.length})</option>
                {state.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.city}
                  </option>
                ))}
              </select>
            ) : (
              <span className="badge badge-indigo" style={{ whiteSpace: "nowrap" }} title="Locked to your assigned branch">
                Branch: {activeBranchObj?.code ?? "HO"} — {activeBranchObj?.city ?? "Mumbai"}
              </span>
            )}
            <select
              className="select"
              style={{ width: 96 }}
              title="App Language"
              value={state.language}
              onChange={(e) => handleChangeLanguage(e.target.value as AppLanguage)}
            >
              {LANGUAGE_OPTIONS.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeLabel}
                </option>
              ))}
            </select>

            <span className="topbar-divider" aria-hidden="true" />

            <button
              type="button"
              className={`sync-pill sync-combined ${syncClass}`}
              disabled={isSyncing}
              onClick={handleSyncNow}
              title="Click to sync now"
            >
              <span className="dot" />
              <span>{isSyncing ? tr(state.language, "syncing") : syncLabel}</span>
              <span className="sync-combined-sep" aria-hidden="true" />
              <RefreshCw size={13} className={isSyncing ? "spin sync-combined-icon" : "sync-combined-icon"} />
            </button>

            <span className="topbar-divider" aria-hidden="true" />

            <div className="notif-wrap" ref={notifWrapRef}>
              <button
                type="button"
                className="btn notif-bell-btn"
                title="Job Due Date & System Notifications"
                onClick={() => setShowNotifMenu((v) => !v)}
              >
                <Bell size={17} />
                {activeAlerts.length > 0 && (
                  <span className="notif-count">{activeAlerts.length}</span>
                )}
              </button>
              {showNotifMenu && (
                <div className="notif-dropdown">
                  <div className="notif-head">
                    <strong style={{ fontSize: 13.5 }}>
                      Alerts ({activeAlerts.length})
                    </strong>
                    <div className="toolbar" style={{ gap: 6 }}>
                      {activeAlerts.length > 0 && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{ padding: "3px 8px", fontSize: 11.5 }}
                          onClick={handleDismissAllNotifications}
                        >
                          Mark read
                        </button>
                      )}
                      {isAdmin && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{ padding: "3px 8px", fontSize: 11.5 }}
                          onClick={() => {
                            setShowNotifMenu(false);
                            setSection("sync");
                          }}
                        >
                          <Settings size={12} /> Settings
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="notif-list">
                    {activeAlerts.length === 0 ? (
                      <div className="empty-state" style={{ padding: 24, fontSize: 13 }}>
                        All caught up! No active job or billing alerts.
                      </div>
                    ) : (
                      activeAlerts.map((alert) => (
                        <button
                          key={alert.id}
                          type="button"
                          className={`notif-item ${alert.severity}`}
                          onClick={() => {
                            setShowNotifMenu(false);
                            if (allowedSections.includes(alert.targetSection)) {
                              setSection(alert.targetSection);
                            }
                          }}
                        >
                          <div style={{ fontWeight: 700, fontSize: 13 }}>{alert.title}</div>
                          <div style={{ fontSize: 12, color: "var(--text-subtle)", marginTop: 2 }}>
                            {alert.message}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>
        </div>

        <main className="content">
          <div key={activeSection} className="view-enter">
          {activeSection === "dashboard" && (
            <DashboardView
              state={scopedState}
              currentUserId={currentUser.id}
              currentUserRole={currentUser.role}
              onNavigate={setSection}
              onOpenNewInvoice={() => {
                setPrefillJob(null);
                setSection("invoices");
                setShowNewInvoiceModal(true);
              }}
              onOpenNewJob={() => {
                setSection("jobs");
                setShowNewJobModal(true);
              }}
              onViewInvoice={(id) => setPreviewInvoiceId(id)}
              onUpdateDashboards={(dashboards) =>
                setState((prev) => ({ ...prev, customDashboards: dashboards }))
              }
              onSetDefaultDashboard={(dashboardId) => {
                setState((prev) => ({
                  ...prev,
                  defaultDashboardByUser: {
                    ...prev.defaultDashboardByUser,
                    [currentUser.id]: dashboardId,
                  },
                }));
                setToast("Default dashboard updated.");
              }}
              onNotify={(msg) => setToast(msg)}
            />
          )}

          {activeSection === "customers" && (
            <CustomersView
              state={scopedState}
              onAddCustomer={handleAddCustomer}
              onBulkImportCustomers={handleBulkImportCustomers}
              onUpdateCustomer={handleUpdateCustomer}
              onDeleteCustomer={handleDeleteCustomer}
            />
          )}

          {activeSection === "auto_press" && (
            <AutoPressView
              state={scopedState}
              canBill={canBill}
              onUpdateAutoPress={handleUpdateAutoPress}
              onConsolidateDcsToInvoice={handleConsolidateDcsToInvoice}
            />
          )}

          {activeSection === "jobs" && (
            <JobsView
              state={scopedState}
              canBill={canBill}
              showNewModal={showNewJobModal}
              onSetShowNewModal={setShowNewJobModal}
              onAddJob={handleAddJob}
              onUpdateJob={handleUpdateJob}
              onDeleteJob={handleDeleteJob}
              onUpdateJobStatus={handleUpdateJobStatus}
              onAssignJobMachine={handleAssignJobMachine}
              onSaveJobActualCost={handleSaveJobActualCost}
              onRecordJobDelivery={handleRecordJobDelivery}
              onAddJobFile={handleAddJobFile}
              onConvertJobToInvoice={handleConvertJobToInvoice}
            />
          )}

          {activeSection === "invoices" && (
            <InvoicesView
              state={scopedState}
              showNewModal={showNewInvoiceModal}
              prefillJob={prefillJob}
              prefillDocType={prefillDocType}
              prefillRefInvoiceId={prefillRefInvoiceId}
              externalEditInvoice={externalEditInvoice}
              onClearExternalEdit={() => setExternalEditInvoice(null)}
              onSetShowNewModal={setShowNewInvoiceModal}
              onClearPrefillJob={() => {
                setPrefillJob(null);
                setPrefillDocType(undefined);
                setPrefillRefInvoiceId(null);
              }}
              onCreateInvoice={handleCreateInvoice}
              onUpdateInvoice={handleUpdateInvoice}
              onAddRecurring={handleAddRecurring}
              onDeleteRecurring={handleDeleteRecurring}
              onGenerateRecurring={handleGenerateRecurring}
              onViewInvoice={(id) => setPreviewInvoiceId(id)}
              onConvertDcToInvoice={handleConvertDcToInvoice}
            />
          )}

          {activeSection === "payments" && (
            <PaymentsView
              state={scopedState}
              onAddPayment={handleAddPayment}
              onUpdatePayment={handleUpdatePayment}
              onDeletePayment={handleDeletePayment}
              onUpdateChequeStatus={handleUpdateChequeStatus}
            />
          )}

          {activeSection === "inventory" && (
            <InventoryExpensesView
              state={scopedState}
              branches={state.branches}
              allMaterials={state.materials}
              canEditFinancials={canBill}
              onAddMaterial={handleAddMaterial}
              onUpdateMaterial={handleUpdateMaterial}
              onUpdateMaterialSku={handleUpdateMaterialSku}
              onDeleteMaterial={handleDeleteMaterial}
              onAdjustStock={handleAdjustStock}
              onTransferStock={handleTransferStock}
              onAddExpense={handleAddExpense}
              onUpdateExpense={handleUpdateExpense}
              onDeleteExpense={handleDeleteExpense}
              onAddRateCardItem={handleAddRateCardItem}
              onBulkImportRateCard={handleBulkImportRateCard}
              onDeleteRateCardItem={handleDeleteRateCardItem}
              onAddVendor={handleAddVendor}
              onUpdateVendor={handleUpdateVendor}
              onDeleteVendor={handleDeleteVendor}
              onAddVendorPayment={handleAddVendorPayment}
              onAddPurchaseOrder={handleAddPurchaseOrder}
              onUpdatePoStatus={handleUpdatePoStatus}
              onConvertPoToBillAndStock={handleConvertPoToBillAndStock}
              onDeletePurchaseOrder={handleDeletePurchaseOrder}
            />
          )}

          {activeSection === "staff_salary" && isAdmin && (
            <AccountingView
              key="staff-salary-view"
              state={scopedState}
              standaloneStaffMode
              onAddVoucher={handleAddVoucher}
              onToggleReconciled={handleToggleReconciled}
              onRunPayroll={handleRunPayroll}
              onUpdateAttendance={handleUpdateAttendance}
              onAddEmployee={handleAddEmployee}
              onUpdateEmployee={handleUpdateEmployee}
              onDeleteEmployee={handleDeleteEmployee}
              onAddStaffAdvance={handleAddStaffAdvance}
              onUpdateStaffAdvance={handleUpdateStaffAdvance}
              onDeleteStaffAdvance={handleDeleteStaffAdvance}
              onRecordStaffSalaryPayment={handleRecordStaffSalaryPayment}
              onUpdateStaffSalaryPayment={handleUpdateStaffSalaryPayment}
              onDeleteStaffSalaryPayment={handleDeleteStaffSalaryPayment}
            />
          )}

          {activeSection === "accounting" && isAdmin && (
            PLAN_META[state.license.plan].allowAccounting ? (
              <AccountingView
                key="accounting-view"
                state={scopedState}
                onAddVoucher={handleAddVoucher}
                onToggleReconciled={handleToggleReconciled}
                onRunPayroll={handleRunPayroll}
                onUpdateAttendance={handleUpdateAttendance}
                onAddEmployee={handleAddEmployee}
                onUpdateEmployee={handleUpdateEmployee}
                onDeleteEmployee={handleDeleteEmployee}
                onAddStaffAdvance={handleAddStaffAdvance}
                onUpdateStaffAdvance={handleUpdateStaffAdvance}
                onDeleteStaffAdvance={handleDeleteStaffAdvance}
                onRecordStaffSalaryPayment={handleRecordStaffSalaryPayment}
                onUpdateStaffSalaryPayment={handleUpdateStaffSalaryPayment}
                onDeleteStaffSalaryPayment={handleDeleteStaffSalaryPayment}
              />
            ) : (
              <div className="card" style={{ textAlign: "center", padding: "48px 24px" }}>
                <h2 style={{ marginTop: 0 }}>Pro Plan Required</h2>
                <p style={{ color: "var(--text-subtle)", maxWidth: 460, margin: "0 auto 18px" }}>
                  Double-entry Accounting, Balance Sheet, TDS, Payroll, Bank Recon, and E-Invoice/E-Way Bill are included in the <strong>Pro</strong> plan. Activate a Pro license key in <strong>Sync & Settings → License</strong>.
                </p>
                <button className="btn btn-primary" onClick={() => setSection("sync")}>
                  Open License & Plan
                </button>
              </div>
            )
          )}

          {activeSection === "sync" && isAdmin && (
            <SyncSettingsView
              state={state}
              currentUserId={currentUser.id}
              onToggleOnline={handleToggleOnline}
              onSyncNow={handleSyncNow}
              onUpdateCompany={handleUpdateCompany}
              onUpdateBranding={handleUpdateBranding}
              onUpdateNotificationSettings={handleUpdateNotificationSettings}
              onActivateLicense={handleActivateLicense}
              onTestNotification={() => setToast("Test alert triggered — reminders are active.")}
              onAddBranch={handleAddBranch}
              onUpdateBranch={handleUpdateBranch}
              onDeleteBranch={handleDeleteBranch}
              onAddUser={handleAddUser}
              onUpdateUser={handleUpdateUser}
              onToggleUserActive={handleToggleUserActive}
              onDeleteUser={handleDeleteUser}
              onRestoreBackup={handleRestoreBackup}
              onApplyMigration={handleApplyMigration}
              onUpdateAutoBackup={handleUpdateAutoBackup}
              onUpdateDocumentSeries={handleUpdateDocumentSeries}
              onResetDemo={handleResetDemo}
            />
          )}
          </div>
        </main>
      </div>

      <GlobalSearchModal
        open={showGlobalSearch}
        state={scopedState}
        allowedSections={allowedSections}
        onClose={() => setShowGlobalSearch(false)}
        onNavigate={setSection}
        onViewInvoice={(id) => setPreviewInvoiceId(id)}
      />

      {previewInvoice && (
        <InvoicePrintModal
          invoice={previewInvoice}
          state={state}
          canCancel={isAdmin}
          onClose={() => setPreviewInvoiceId(null)}
          onUpdateBranding={handleUpdateBranding}
          onUpdateDeliveryStatus={handleUpdateInvoiceDeliveryStatus}
          onCancelInvoice={handleCancelInvoice}
          onIssueCreditNote={handleIssueCreditNote}
          onEditInvoice={(inv) => {
            setExternalEditInvoice(inv);
            setSection("invoices");
          }}
        />
      )}

      {popup && (
        <SuccessPopup popup={popup} onDone={() => setPopup(null)} />
      )}

      {toast && (
        <div
          key={toast}
          className={`toast ${/offline|paused|disabled|invalid|error/i.test(toast) ? "error" : ""}`}
        >
          {/offline|paused|disabled|invalid|error/i.test(toast) ? (
            <AlertCircle size={17} style={{ color: "#f59e0b", flexShrink: 0 }} />
          ) : (
            <CheckCircle2 size={17} style={{ color: "#10b981", flexShrink: 0 }} />
          )}
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
