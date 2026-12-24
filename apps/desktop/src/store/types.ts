import type { JournalEntry, PrintJobType, TdsSection } from "@press-billing/core";
import type { AppLanguage } from "./i18n";
import type { ActivatedLicense } from "./license";
import type {
  Company,
  Customer,
  Device,
  Invoice,
  Job,
  Material,
  Payment,
  PaymentAllocation,
  SyncEntityType,
} from "@press-billing/schema";

export type NavSection =
  | "dashboard"
  | "invoices"
  | "jobs"
  | "customers"
  | "payments"
  | "inventory"
  | "accounting"
  | "staff_salary"
  | "auto_press"
  | "sync";

export type AppRole = "owner" | "billing_operator" | "production";

export interface LocalUser {
  id: string;
  full_name: string;
  username: string;
  password: string;
  role: AppRole;
  branch_id: string | null;
  is_active: boolean;
}

export interface BankDetails {
  bank_name: string;
  account_name: string;
  account_number: string;
  ifsc: string;
  branch: string;
  upi_id: string;
}

export type ExpenseCategory =
  | "paper_purchase"
  | "ink_plates"
  | "electricity"
  | "outsource_finishing"
  | "maintenance"
  | "salary"
  | "other";

export interface ExpenseRecord {
  id: string;
  branch_id: string;
  date: string;
  category: ExpenseCategory;
  vendor_name: string;
  vendor_gstin?: string | null;
  bill_no: string;
  taxable_amount: number;
  gst_rate_percent: number;
  is_inter_state: boolean;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  amount: number;
  mode: Payment["mode"];
  notes: string;
  vendor_bill_name?: string | null;
  vendor_bill_preview?: string | null;
}

export interface LocalBranch {
  id: string;
  code: string;
  name: string;
  city: string;
  state_code: string;
  gstin: string | null;
}

export interface StockTransferRecord {
  id: string;
  date: string;
  from_branch_id: string;
  to_branch_id: string;
  material_name: string;
  qty: number;
  unit: string;
  notes: string;
}

export interface PressMachine {
  id: string;
  name: string;
  type: PrintJobType;
}

export interface PayrollEmployee {
  id: string;
  name: string;
  designation: string;
  monthly_basic: number;
  monthly_allowance: number;
  pf_percent: number;
  tds_section?: TdsSection | null;
  phone?: string | null;
  joining_date?: string | null;
  bank_account?: string | null;
  ifsc?: string | null;
  upi_id?: string | null;
  opening_advance?: number;
  branch_id?: string | null;
  biometric_code?: string | null;
  is_active?: boolean;
  notes?: string;
}

export interface StaffAdvanceRecord {
  id: string;
  employee_id: string;
  date: string;
  amount: number;
  mode: Payment["mode"];
  reference_no: string;
  notes: string;
}

export interface StaffSalaryPayment {
  id: string;
  employee_id: string;
  month_key: string;
  pay_date: string;
  gross_amount: number;
  lop_deduction: number;
  ot_pay: number;
  pf_amount: number;
  tds_amount: number;
  advance_deducted: number;
  net_paid: number;
  mode: Payment["mode"];
  reference_no: string;
  notes: string;
}

export interface PayrollRun {
  id: string;
  month_label: string;
  run_date: string;
  gross_total: number;
  pf_total: number;
  tds_total: number;
  net_paid: number;
  employee_count: number;
}

export interface LocalJobFile {
  id: string;
  job_id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  file_kind: "artwork" | "proof" | "purchase_order" | "other";
  storage_key: string;
  upload_state: "local_only" | "uploaded";
  uploaded_at: string;
  preview_data_url?: string | null;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  user_name: string;
  role: AppRole;
  action: string;
  details: string;
}

export interface LocalOutboxEntry {
  mutation_id: string;
  entity_type: SyncEntityType;
  entity_id: string;
  operation: "upsert" | "delete";
  summary: string;
  client_timestamp: string;
  status: "pending" | "synced";
  synced_at: string | null;
}

export interface NotificationSettings {
  jobDueEnabled: boolean;
  jobDueDaysBefore: number;
  overdueJobEnabled: boolean;
  lowStockEnabled: boolean;
  overduePaymentEnabled: boolean;
  overduePaymentDays: number;
  syncPendingEnabled: boolean;
  syncPendingThreshold: number;
  desktopPushEnabled: boolean;
  soundEnabled: boolean;
}

export type InvoiceTheme = "classic" | "modern" | "minimal" | "accent" | "tally_box";

export interface InvoiceBranding {
  theme: InvoiceTheme;
  accentColor: string;
  logoDataUrl: string | null;
  showLogo: boolean;
  signatureDataUrl?: string | null;
  stampDataUrl?: string | null;
  lutNumber?: string;
  defaultTerms?: string;
}

export interface InvoiceExtraMeta {
  po_number?: string;
  po_date?: string;
  vehicle_no?: string;
  transport_name?: string;
  freight_charges?: number;
  is_rcm?: boolean;
  is_lut_export?: boolean;
  is_proforma?: boolean;
  line_discount_pcts?: Record<number, number>;
}

export interface Vendor {
  id: string;
  name: string;
  gstin: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  opening_payable: number;
  notes: string;
  created_at: string;
}

export interface VendorPayment {
  id: string;
  vendor_id: string;
  date: string;
  amount: number;
  mode: Payment["mode"];
  reference_no: string;
  notes: string;
}

export interface PurchaseOrderItem {
  description: string;
  hsn_code: string;
  qty: number;
  unit: string;
  rate: number;
  gst_percent: number;
}

export interface PurchaseOrder {
  id: string;
  po_number: string;
  branch_id: string;
  vendor_id: string;
  date: string;
  expected_date: string;
  status: "draft" | "sent" | "received" | "cancelled";
  items: PurchaseOrderItem[];
  total_amount: number;
  notes: string;
  converted_to_bill?: boolean;
}

export interface JobActualCost {
  paper_cost: number;
  ink_plate_cost: number;
  outsource_cost: number;
  labour_other_cost: number;
  notes?: string;
}

export interface AttendanceRecord {
  working_days: number;
  present_days: number;
  paid_leave: number;
  lop_days: number;
  permission_hours?: number;
  overtime_hours: number;
}

export interface AutoBackupSettings {
  enabled: boolean;
  frequency: "daily" | "weekly";
  lastBackupAt: string | null;
}

export interface RecurringInvoice {
  id: string;
  title: string;
  customer_id: string;
  description: string;
  hsn_sac_code: string;
  unit: string;
  quantity: number;
  unit_price: number;
  gst_rate_percent: number;
  cycle: "monthly" | "quarterly" | "yearly";
  next_due_date: string;
  last_generated_at: string | null;
  active: boolean;
}

export interface RateCardItem {
  id: string;
  name: string;
  hsn_sac_code: string;
  unit: string;
  default_rate: number;
  gst_rate_percent: number;
}

export type ChequeStatus = "pending" | "deposited" | "cleared" | "bounced";

export type DocumentSeriesKey =
  | "tax_invoice"
  | "bill_of_supply"
  | "delivery_challan"
  | "credit_note"
  | "debit_note"
  | "proforma"
  | "quotation"
  | "job"
  | "purchase_order"
  | "payment_receipt"
  | "vendor_payment"
  | "expense_bill"
  | "voucher";

export interface DocumentSeriesConfig {
  prefix: string;
  nextSeq: number;
  padLength: number;
  includeBranch: boolean;
  includeDevice: boolean;
  separator: "/" | "-";
  fyCode: string;
  autoResetFy: boolean;
}

export type DashboardWidgetId =
  | "hero"
  | "kpi_sales"
  | "kpi_due"
  | "kpi_jobs"
  | "kpi_outbox"
  | "kpi_itc"
  | "kpi_today_cash"
  | "kpi_cheques"
  | "kpi_lowstock"
  | "chart_7d"
  | "gst_summary"
  | "machine_load"
  | "pay_modes"
  | "tbl_invoices"
  | "tbl_jobs"
  | "tbl_overdue"
  | "tbl_staff";

export type DashboardWidgetSpan = 3 | 4 | 6 | 8 | 12;

export type DashboardRoleScope = "all" | AppRole;

export interface DashboardWidgetItem {
  id: DashboardWidgetId;
  span: DashboardWidgetSpan;
}

export interface CustomDashboardLayout {
  id: string;
  name: string;
  role: DashboardRoleScope;
  builtin?: boolean;
  items: DashboardWidgetItem[];
}

export interface LocalState {
  company: Company;
  bankDetails: BankDetails;
  invoiceBranding: InvoiceBranding;
  license: ActivatedLicense;
  notificationSettings: NotificationSettings;
  dismissedNotificationIds: string[];
  device: Device;
  branchCode: string;
  branches: LocalBranch[];
  machines: PressMachine[];
  jobMachines: Record<string, string>;
  chequeStatuses: Record<string, ChequeStatus>;
  invoiceExtras: Record<string, InvoiceExtraMeta>;
  vendors: Vendor[];
  vendorPayments: VendorPayment[];
  purchaseOrders: PurchaseOrder[];
  nextPoSeq: number;
  documentSeries: Record<DocumentSeriesKey, DocumentSeriesConfig>;
  receiptNumbers: Record<string, string>;
  vendorPaymentNumbers: Record<string, string>;
  jobActualCosts: Record<string, JobActualCost>;
  recurringInvoices: RecurringInvoice[];
  materialSkus: Record<string, string>;
  attendanceRecords: Record<string, AttendanceRecord>;
  autoBackupSettings: AutoBackupSettings;
  rateCard: RateCardItem[];
  theme: "light" | "dark";
  language: AppLanguage;
  nextInvoiceSeq: number;
  nextJobSeq: number;
  lastServerSeq: number;
  lastSyncedAt: string | null;
  simulatedOnline: boolean;
  users: LocalUser[];
  currentUserId: string | null;
  customers: Customer[];
  materials: Material[];
  stockTransfers: StockTransferRecord[];
  expenses: ExpenseRecord[];
  vouchers: JournalEntry[];
  employees: PayrollEmployee[];
  payrollRuns: PayrollRun[];
  staffAdvances: StaffAdvanceRecord[];
  staffSalaryPayments: StaffSalaryPayment[];
  reconciledVoucherIds: string[];
  jobs: Job[];
  jobFiles: LocalJobFile[];
  invoices: Invoice[];
  payments: Payment[];
  allocations: PaymentAllocation[];
  auditLogs: AuditLogEntry[];
  outbox: LocalOutboxEntry[];
  customDashboards: CustomDashboardLayout[];
  defaultDashboardByUser: Record<string, string>;
  autoPress: AutoPressData;
}

export type PressOperation =
  | "blanking"
  | "punching"
  | "piercing"
  | "bending"
  | "drawing"
  | "stamping"
  | "welding"
  | "assembly";

export interface AutoPressPart {
  id: string;
  customer_id: string;
  part_no: string;
  part_name: string;
  operation: PressOperation;
  material_grade: string;
  thickness_mm: number;
  unit_weight_g: number;
  hsn_sac_code: string;
  rate: number;
  gst_rate_percent: number;
  drawing_rev: string;
}

export interface InwardMaterialDc {
  id: string;
  dc_no: string;
  date: string;
  customer_id: string;
  material_desc: string;
  heat_lot_no: string;
  thickness_mm: number;
  received_qty: number;
  received_weight_kg: number;
  returned_qty: number;
  returned_weight_kg: number;
  scrap_weight_kg: number;
  status: "open" | "part_returned" | "closed";
  notes: string;
}

export interface DieToolRecord {
  id: string;
  die_no: string;
  die_name: string;
  owner_type: "customer" | "own";
  customer_id: string | null;
  part_id: string | null;
  cavities: number;
  tonnage_required: string;
  rack_location: string;
  total_strokes: number;
  maintenance_interval: number;
  last_serviced_date: string;
  status: "active" | "sharpening_due" | "under_repair";
}

export interface ShiftProductionLog {
  id: string;
  date: string;
  shift: "Day" | "Night" | "A" | "B" | "C";
  machine_name: string;
  operator_name: string;
  part_id: string;
  die_id: string | null;
  inward_dc_id: string | null;
  strokes_run: number;
  shift_hours?: number;
  produced_qty: number;
  ok_qty: number;
  rejected_qty: number;
  rework_qty: number;
  scrap_weight_kg: number;
  notes: string;
}

export interface OutwardDispatchDc {
  id: string;
  dc_no: string;
  date: string;
  customer_id: string;
  po_no: string;
  inward_dc_id: string | null;
  vehicle_no: string;
  heat_lot_no: string;
  items: { part_id: string; description: string; hsn_sac_code: string; qty: number; rate: number; gst_rate_percent: number }[];
  status: "pending_bill" | "billed";
  billed_invoice_no: string | null;
  pdi_status: "passed" | "hold" | "pending";
  inspector_name: string;
  notes: string;
}

export interface AutoPressData {
  parts: AutoPressPart[];
  inwardDcs: InwardMaterialDc[];
  dies: DieToolRecord[];
  productionLogs: ShiftProductionLog[];
  outwardDcs: OutwardDispatchDc[];
}

export type { PrintJobType };
