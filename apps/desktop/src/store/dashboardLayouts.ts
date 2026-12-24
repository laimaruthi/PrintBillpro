import type {
  AppRole,
  CustomDashboardLayout,
  DashboardRoleScope,
  DashboardWidgetId,
  DashboardWidgetSpan,
} from "./types";

export interface DashboardWidgetMeta {
  id: DashboardWidgetId;
  category: "Overview" | "KPI Cards" | "Charts" | "Tables & Lists";
  name: string;
  desc: string;
  defaultSpan: DashboardWidgetSpan;
}

export const DASHBOARD_WIDGET_CATALOG: DashboardWidgetMeta[] = [
  { id: "hero", category: "Overview", name: "Welcome & Quick Actions", desc: "Company GSTIN & lime CTA pills", defaultSpan: 12 },
  { id: "kpi_sales", category: "KPI Cards", name: "Finalized Sales (GST)", desc: "Total GST billed in period", defaultSpan: 3 },
  { id: "kpi_due", category: "KPI Cards", name: "Receivables Due", desc: "Unpaid invoices balance", defaultSpan: 3 },
  { id: "kpi_jobs", category: "KPI Cards", name: "Active Press Jobs", desc: "Design, print & finishing", defaultSpan: 3 },
  { id: "kpi_outbox", category: "KPI Cards", name: "Offline Outbox Queue", desc: "Live cloud sync status", defaultSpan: 3 },
  { id: "kpi_itc", category: "KPI Cards", name: "Net GST Payable (ITC)", desc: "Output GST minus Input ITC", defaultSpan: 3 },
  { id: "kpi_today_cash", category: "KPI Cards", name: "Today's Cash & UPI", desc: "Daybook counter collections", defaultSpan: 3 },
  { id: "kpi_cheques", category: "KPI Cards", name: "Pending Cheques", desc: "PDC awaiting clearance", defaultSpan: 3 },
  { id: "kpi_lowstock", category: "KPI Cards", name: "Low Stock Alerts", desc: "Paper / ink below reorder", defaultSpan: 3 },
  { id: "chart_7d", category: "Charts", name: "7-Day Sales vs Collections", desc: "Daily bars + dashed grid", defaultSpan: 8 },
  { id: "gst_summary", category: "Charts", name: "GST Output Summary", desc: "CGST / SGST / IGST & ITC", defaultSpan: 4 },
  { id: "machine_load", category: "Charts", name: "Machine-wise Job Load", desc: "Active jobs per machine", defaultSpan: 6 },
  { id: "pay_modes", category: "Charts", name: "Payment Mode Split", desc: "UPI / Cash / Bank / Cheque", defaultSpan: 6 },
  { id: "tbl_invoices", category: "Tables & Lists", name: "Recent GST Invoices", desc: "Latest bills & doc tags", defaultSpan: 6 },
  { id: "tbl_jobs", category: "Tables & Lists", name: "Urgent Job Pipeline", desc: "Due today & overdue jobs", defaultSpan: 6 },
  { id: "tbl_overdue", category: "Tables & Lists", name: "Overdue WhatsApp List", desc: "1-click payment reminders", defaultSpan: 6 },
  { id: "tbl_staff", category: "Tables & Lists", name: "Staff Attendance Summary", desc: "Present, LOP & permission", defaultSpan: 6 },
];

export const DASHBOARD_ROLE_LABELS: Record<DashboardRoleScope, string> = {
  all: "All",
  owner: "Admin",
  billing_operator: "Billing",
  production: "Floor",
};

export function createDefaultDashboards(): CustomDashboardLayout[] {
  return [
    {
      id: "default",
      name: "Default Overview",
      role: "all",
      builtin: true,
      items: [
        { id: "hero", span: 12 },
        { id: "kpi_sales", span: 3 },
        { id: "kpi_due", span: 3 },
        { id: "kpi_jobs", span: 3 },
        { id: "kpi_outbox", span: 3 },
        { id: "chart_7d", span: 8 },
        { id: "gst_summary", span: 4 },
        { id: "tbl_invoices", span: 8 },
        { id: "tbl_jobs", span: 4 },
      ],
    },
    {
      id: "owner_finance",
      name: "Owner Finance",
      role: "owner",
      builtin: true,
      items: [
        { id: "kpi_sales", span: 3 },
        { id: "kpi_due", span: 3 },
        { id: "kpi_itc", span: 3 },
        { id: "kpi_cheques", span: 3 },
        { id: "chart_7d", span: 8 },
        { id: "gst_summary", span: 4 },
        { id: "pay_modes", span: 6 },
        { id: "tbl_overdue", span: 6 },
      ],
    },
    {
      id: "shop_floor",
      name: "Shop Floor",
      role: "production",
      builtin: true,
      items: [
        { id: "kpi_jobs", span: 4 },
        { id: "kpi_lowstock", span: 4 },
        { id: "kpi_outbox", span: 4 },
        { id: "machine_load", span: 6 },
        { id: "tbl_jobs", span: 6 },
        { id: "tbl_staff", span: 12 },
      ],
    },
    {
      id: "billing_counter",
      name: "Billing Counter",
      role: "billing_operator",
      builtin: true,
      items: [
        { id: "hero", span: 12 },
        { id: "kpi_today_cash", span: 4 },
        { id: "kpi_due", span: 4 },
        { id: "kpi_cheques", span: 4 },
        { id: "tbl_invoices", span: 8 },
        { id: "pay_modes", span: 4 },
      ],
    },
  ];
}

export function getVisibleDashboards(
  dashboards: CustomDashboardLayout[],
  userRole: AppRole,
): CustomDashboardLayout[] {
  if (userRole === "owner") return dashboards;
  const visible = dashboards.filter((d) => d.role === "all" || d.role === userRole);
  return visible.length > 0 ? visible : dashboards.slice(0, 1);
}

export function cloneDashboardItems(items: CustomDashboardLayout["items"]): CustomDashboardLayout["items"] {
  return items.map((item) => ({ id: item.id, span: item.span }));
}
