import { createDefaultDashboards } from "./dashboardLayouts";
import { createDefaultDocumentSeries } from "./numbering";
import { createSeedState } from "./seed";
import type { LocalState } from "./types";

const STORAGE_KEY = "press_billing_local_db_v1";

/**
 * Storage adapter abstraction.
 * Safely merges missing fields from older snapshots so browser upgrades never crash.
 */
export function loadLocalState(): LocalState {
  const seed = createSeedState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      saveLocalState(seed);
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<LocalState>;
    return {
      ...seed,
      ...parsed,
      branches: (parsed.branches && parsed.branches.length > 0 ? parsed.branches : seed.branches).map((b, idx) => ({
        ...b,
        id: b.id ?? seed.branches[idx]?.id ?? seed.branches[0]!.id,
        state_code: b.state_code ?? seed.company.state_code,
        gstin: b.gstin ?? seed.company.gstin,
      })),
      machines: parsed.machines && parsed.machines.length > 0 ? parsed.machines : seed.machines,
      jobMachines: parsed.jobMachines ?? seed.jobMachines,
      chequeStatuses: parsed.chequeStatuses ?? seed.chequeStatuses,
      invoiceExtras: parsed.invoiceExtras ?? seed.invoiceExtras,
      vendors: parsed.vendors && parsed.vendors.length > 0 ? parsed.vendors : seed.vendors,
      vendorPayments: parsed.vendorPayments ?? seed.vendorPayments,
      purchaseOrders: parsed.purchaseOrders ?? seed.purchaseOrders,
      nextPoSeq: parsed.nextPoSeq ?? seed.nextPoSeq,
      documentSeries: (() => {
        const mergedSeries = {
          ...createDefaultDocumentSeries(),
          ...(parsed.documentSeries ?? seed.documentSeries),
        };
        // Fix older default INV + Branch + Device (19 chars > GST 16-char limit) -> HO/P1/2627/XXXX (15 chars)
        const inv = mergedSeries.tax_invoice;
        if (inv.prefix === "INV" && inv.includeBranch && inv.includeDevice) {
          mergedSeries.tax_invoice = { ...inv, prefix: "" };
        }
        return mergedSeries;
      })(),
      receiptNumbers: parsed.receiptNumbers ?? seed.receiptNumbers,
      vendorPaymentNumbers: parsed.vendorPaymentNumbers ?? seed.vendorPaymentNumbers,
      jobActualCosts: parsed.jobActualCosts ?? seed.jobActualCosts,
      recurringInvoices: parsed.recurringInvoices ?? seed.recurringInvoices,
      materialSkus: parsed.materialSkus ?? seed.materialSkus,
      attendanceRecords: parsed.attendanceRecords ?? seed.attendanceRecords,
      autoBackupSettings: { ...seed.autoBackupSettings, ...(parsed.autoBackupSettings ?? {}) },
      rateCard: parsed.rateCard && parsed.rateCard.length > 0 ? parsed.rateCard : seed.rateCard,
      theme: parsed.theme ?? "light",
      language: parsed.language ?? "en",
      bankDetails: { ...seed.bankDetails, ...(parsed.bankDetails ?? {}) },
      invoiceBranding: { ...seed.invoiceBranding, ...(parsed.invoiceBranding ?? {}) },
      license: parsed.license ?? seed.license,
      notificationSettings: {
        ...seed.notificationSettings,
        ...(parsed.notificationSettings ?? {}),
      },
      dismissedNotificationIds: parsed.dismissedNotificationIds ?? [],
      users: (parsed.users && parsed.users.length > 0 ? parsed.users : seed.users).map((u) => ({
        ...u,
        branch_id: u.branch_id !== undefined ? u.branch_id : u.role === "owner" ? null : seed.branches[0]!.id,
      })),
      currentUserId: parsed.currentUserId ?? null,
      materials: parsed.materials ?? seed.materials,
      stockTransfers: parsed.stockTransfers ?? [],
      expenses: (parsed.expenses ?? seed.expenses).map((e) => ({
        ...e,
        branch_id: e.branch_id ?? seed.branches[0]!.id,
        vendor_gstin: e.vendor_gstin ?? null,
        taxable_amount: e.taxable_amount ?? e.amount,
        gst_rate_percent: e.gst_rate_percent ?? 0,
        is_inter_state: e.is_inter_state ?? false,
        cgst_amount: e.cgst_amount ?? 0,
        sgst_amount: e.sgst_amount ?? 0,
        igst_amount: e.igst_amount ?? 0,
      })),
      vouchers: parsed.vouchers && parsed.vouchers.length > 0 ? parsed.vouchers : seed.vouchers,
      employees: parsed.employees && parsed.employees.length > 0 ? parsed.employees : seed.employees,
      payrollRuns: parsed.payrollRuns ?? seed.payrollRuns,
      staffAdvances: parsed.staffAdvances ?? seed.staffAdvances,
      staffSalaryPayments: parsed.staffSalaryPayments ?? seed.staffSalaryPayments,
      reconciledVoucherIds: parsed.reconciledVoucherIds ?? seed.reconciledVoucherIds,
      jobFiles: parsed.jobFiles ?? seed.jobFiles,
      auditLogs: parsed.auditLogs ?? seed.auditLogs,
      customDashboards:
        parsed.customDashboards && parsed.customDashboards.length > 0
          ? parsed.customDashboards.map((d) => {
              if (d.id !== "default" || !d.builtin) return d;
              const invItem = d.items.find((i) => i.id === "tbl_invoices");
              const jobItem = d.items.find((i) => i.id === "tbl_jobs");
              if (invItem?.span === 6 && jobItem?.span === 6) {
                return {
                  ...d,
                  items: d.items.map((i) =>
                    i.id === "tbl_invoices"
                      ? { ...i, span: 8 as const }
                      : i.id === "tbl_jobs"
                        ? { ...i, span: 4 as const }
                        : i,
                  ),
                };
              }
              return d;
            })
          : createDefaultDashboards(),
      defaultDashboardByUser: parsed.defaultDashboardByUser ?? {},
      autoPress: parsed.autoPress
        ? {
            parts: parsed.autoPress.parts ?? seed.autoPress.parts,
            inwardDcs: parsed.autoPress.inwardDcs ?? seed.autoPress.inwardDcs,
            dies: parsed.autoPress.dies ?? seed.autoPress.dies,
            productionLogs: parsed.autoPress.productionLogs ?? seed.autoPress.productionLogs,
            outwardDcs: parsed.autoPress.outwardDcs ?? seed.autoPress.outwardDcs,
          }
        : seed.autoPress,
      jobs: (parsed.jobs ?? seed.jobs).map((j) => ({
        ...j,
        delivered_qty: j.delivered_qty ?? (j.status === "delivered" ? j.quantity : 0),
        delivery_status:
          j.delivery_status ?? (j.status === "delivered" ? "delivered" : "not_delivered"),
      })),
      invoices: (parsed.invoices ?? seed.invoices).map((i) => ({
        ...i,
        advance_applied: i.advance_applied ?? 0,
        delivery_status: i.delivery_status ?? "not_delivered",
      })),
      payments: (parsed.payments ?? seed.payments).map((p) => ({
        ...p,
        job_id: p.job_id ?? null,
        payment_kind: p.payment_kind ?? "general",
      })),
    };
  } catch {
    saveLocalState(seed);
    return seed;
  }
}

export function saveLocalState(state: LocalState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors in preview mode.
  }
}

export function resetLocalState(): LocalState {
  const seed = createSeedState();
  saveLocalState(seed);
  return seed;
}

export function downloadJsonBackup(state: LocalState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `press-billing-backup-${stamp}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Validates and safely merges a restored JSON backup file with seed defaults.
 */
export function parseJsonBackup(rawText: string): { ok: true; state: LocalState } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawText) as Partial<LocalState>;
    if (!parsed || typeof parsed !== "object" || !parsed.company || !Array.isArray(parsed.customers) || !Array.isArray(parsed.invoices)) {
      return { ok: false, error: "Invalid backup file: missing company, customers, or invoices data." };
    }
    const seed = createSeedState();
    const merged: LocalState = {
      ...seed,
      ...parsed,
      branches: parsed.branches && parsed.branches.length > 0 ? parsed.branches : seed.branches,
      users: parsed.users && parsed.users.length > 0 ? parsed.users : seed.users,
      machines: parsed.machines && parsed.machines.length > 0 ? parsed.machines : seed.machines,
      rateCard: parsed.rateCard && parsed.rateCard.length > 0 ? parsed.rateCard : seed.rateCard,
      invoiceBranding: { ...seed.invoiceBranding, ...(parsed.invoiceBranding ?? {}) },
      bankDetails: { ...seed.bankDetails, ...(parsed.bankDetails ?? {}) },
      notificationSettings: { ...seed.notificationSettings, ...(parsed.notificationSettings ?? {}) },
      invoiceExtras: parsed.invoiceExtras ?? {},
      vendors: parsed.vendors ?? [],
      vendorPayments: parsed.vendorPayments ?? [],
      purchaseOrders: parsed.purchaseOrders ?? [],
      nextPoSeq: parsed.nextPoSeq ?? 1,
      documentSeries: {
        ...createDefaultDocumentSeries(),
        ...(parsed.documentSeries ?? {}),
      },
      receiptNumbers: parsed.receiptNumbers ?? {},
      vendorPaymentNumbers: parsed.vendorPaymentNumbers ?? {},
      jobActualCosts: parsed.jobActualCosts ?? {},
      recurringInvoices: parsed.recurringInvoices ?? [],
      materialSkus: parsed.materialSkus ?? {},
      attendanceRecords: parsed.attendanceRecords ?? {},
      autoBackupSettings: { ...seed.autoBackupSettings, ...(parsed.autoBackupSettings ?? {}) },
      staffAdvances: parsed.staffAdvances ?? [],
      staffSalaryPayments: parsed.staffSalaryPayments ?? [],
      chequeStatuses: parsed.chequeStatuses ?? {},
      jobMachines: parsed.jobMachines ?? {},
      stockTransfers: parsed.stockTransfers ?? [],
      reconciledVoucherIds: parsed.reconciledVoucherIds ?? [],
      dismissedNotificationIds: parsed.dismissedNotificationIds ?? [],
      customDashboards:
        parsed.customDashboards && parsed.customDashboards.length > 0
          ? parsed.customDashboards.map((d) => {
              if (d.id !== "default" || !d.builtin) return d;
              const invItem = d.items.find((i) => i.id === "tbl_invoices");
              const jobItem = d.items.find((i) => i.id === "tbl_jobs");
              if (invItem?.span === 6 && jobItem?.span === 6) {
                return {
                  ...d,
                  items: d.items.map((i) =>
                    i.id === "tbl_invoices"
                      ? { ...i, span: 8 as const }
                      : i.id === "tbl_jobs"
                        ? { ...i, span: 4 as const }
                        : i,
                  ),
                };
              }
              return d;
            })
          : createDefaultDashboards(),
      defaultDashboardByUser: parsed.defaultDashboardByUser ?? {},
      autoPress: parsed.autoPress ?? seed.autoPress,
    };
    return { ok: true, state: merged };
  } catch {
    return { ok: false, error: "Could not read backup file — please choose a valid PrintBill Pro JSON backup." };
  }
}
