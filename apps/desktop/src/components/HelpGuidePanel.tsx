import { useMemo, useState } from "react";
import { BookOpen, ChevronDown, ChevronRight, Download, FileText, Printer } from "lucide-react";
import { SearchInput } from "./SearchInput";
import { APP_VERSION } from "../store/updater";
import type { LocalState } from "../store/types";

export interface HelpModule {
  id: string;
  number: string;
  title: string;
  summary: string;
  roleHint: string;
  steps: { heading: string; detail: string }[];
  tip?: string;
}

export const HELP_MODULES: HelpModule[] = [
  {
    id: "dashboard",
    number: "01",
    title: "Dashboard & Custom Dashboards",
    summary: "Real-time overview of sales, receivables, active press jobs, GST output vs ITC, and customizable layouts.",
    roleHint: "All Roles (Admin manages views)",
    steps: [
      { heading: "Switch Saved Views", detail: "Use the top switcher bar to move between Default Overview, Owner Finance, Shop Floor, Billing Counter, or your own custom dashboards." },
      { heading: "Create a Custom Dashboard", detail: "Click + New, name the view, choose who can see it (Everyone, Admin, Billing, or Floor), and start from Copy Current, Owner Finance, Shop Floor, or Blank." },
      { heading: "Customize Layout", detail: "Click Customize to open the Widget Library drawer. Toggle any of the 17 live widgets ON/OFF, drag cards to reorder, click S / ⅓ / M / L / Full to resize, and click Save Layout." },
      { heading: "Set Your Default View", detail: "Click ★ Default on any tab to open that dashboard automatically whenever you log in." },
      { heading: "Period Filter & Alerts", detail: "Switch Today, This Month, This FY, or All Time to recalculate KPIs, charts, and GST summary. Click attention pills (Overdue Jobs, Low Stock, Pending Cheques) to jump straight to work." },
    ],
    tip: "Admin can create role-locked views so Billing Counter staff only see daily cash/UPI and invoices while Shop Floor staff see machines and urgent jobs.",
  },
  {
    id: "invoices",
    number: "02",
    title: "GST Invoices, Proforma, DC & Credit Notes",
    summary: "Create GST-compliant bills offline with separate numbering series, discounts, bulk print, and fast pagination.",
    roleHint: "Admin & Billing Staff",
    steps: [
      { heading: "Create a New Document", detail: "Click + Create Document and pick Tax Invoice, Proforma Invoice (Pre-Bill), Bill of Supply, Delivery Challan (DC), or Credit Note. GST mode (CGST+SGST vs IGST) auto-detects from Place of Supply." },
      { heading: "Add Lines Fast", detail: "Pick saved items from your Rate Card or enter description, HSN/SAC, qty, rate, per-line Disc (%), and GST%. Add optional PO #, Vehicle #, Transport, Freight, RCM, or LUT Export." },
      { heading: "Apply Customer Advance", detail: "When a party has an unadjusted advance receipt, enter the Advance to Apply amount; the invoice displays Net Balance Due automatically." },
      { heading: "Edit, Repeat & Convert", detail: "Edit preserves the existing invoice number. Repeat clones a previous bill with the next sequence number. Proforma Invoices and finalized DCs have a 1-click → GST Bill button." },
      { heading: "GST Copy Selector & Bulk Print", detail: "Open any invoice to print Original / Duplicate / Triplicate / All 3 copies. Check rows across the current page and click Bulk Print." },
      { heading: "200+ Records Navigation", detail: "Use Search, 1-click date chips (All, Today, This Month, This FY), clickable column sorting (Date, Total, Customer), sticky headers, and Show 25 / 50 / 100 / 200 / 500 / All per page." },
    ],
    tip: "Proforma Invoices and Delivery Challans are automatically excluded from Dashboard Sales, GST Liability, and Receivables so your accounts stay accurate.",
  },
  {
    id: "jobs",
    number: "03",
    title: "Job Cards, Estimates & Artwork",
    summary: "Manage Offset, Digital, Flex, Packaging, and custom press jobs from quote to partial or full delivery.",
    roleHint: "All Roles",
    steps: [
      { heading: "Create Job / Estimate", detail: "Click New Job / Estimate, pick job type (Offset, Digital, Flex sq.ft., Packaging, Custom), enter specs and qty, or use the built-in press estimator." },
      { heading: "Assign Machine & Track Cost", detail: "Assign each job to a machine (e.g., Heidelberg Offset, Konica Digital, Star Flex) and log actual paper, ink/plate, outsource, and labour costs for profitability." },
      { heading: "Partial Delivery Status", detail: "Update delivered quantities step by step (Not Delivered → Part Delivered → Delivered) to keep production and billing teams aligned." },
      { heading: "Attach Artwork / Proof / PO", detail: "Upload artwork PDFs, proofs, or customer PO files directly on the job card and print a QR-coded job ticket for the shop floor." },
      { heading: "Convert Job to GST Bill", detail: "Click Bill GST on any ready job to pre-fill the Invoice Builder with job title, estimated amount, and available customer advance." },
    ],
  },
  {
    id: "customers",
    number: "04",
    title: "Customers & CSV Import",
    summary: "Party directory with Mod-36 GSTIN validation, credit limits, opening balances, and printable ledger statements.",
    roleHint: "Admin & Billing Staff",
    steps: [
      { heading: "Add Party", detail: "Click Add Customer. Entering a valid 15-character GSTIN automatically fills the state code for accurate CGST/SGST vs IGST billing." },
      { heading: "Bulk CSV Import", detail: "Download Sample CSV, fill your customer list in Excel/Sheets, save as CSV, and click Import CSV to load dozens of parties in seconds." },
      { heading: "Ledger Statement PDF", detail: "Click Statement on any customer to view or print their complete debit/credit running balance statement." },
      { heading: "Sort & Paginate", detail: "Click Party Name or Outstanding column headers to sort ascending/descending, and use 25 / 50 / 100 / 200 / 500 / All pagination at the bottom." },
    ],
  },
  {
    id: "payments",
    number: "05",
    title: "Payments, Split Mode, Cheques & Aging Report",
    summary: "Record advances and bill payments, track PDC cheques, send WhatsApp reminders, and inspect overdue aging.",
    roleHint: "Admin & Billing Staff",
    steps: [
      { heading: "Record Single or Split Payment", detail: "Click Record Payment to log Cash, UPI, Bank Transfer, Cheque, or Card. Switch to Split Mode when one bill is paid partly by Cash and partly by UPI." },
      { heading: "Print Payment / Advance Receipt", detail: "Click PDF on any payment row to generate an individual receipt PDF showing amount in words and receipt number." },
      { heading: "Cheque Tracking", detail: "Any payment recorded with mode Cheque automatically appears in Cheque Tracking. Move it through Pending → Deposited → Cleared or Bounced." },
      { heading: "Receivables Aging Report", detail: "Review unpaid balances grouped into 0–30, 31–60, 61–90, and 90+ days overdue (FIFO matched against oldest bills first). Export CSV or send 1-click WhatsApp reminders." },
      { heading: "Overdue WhatsApp Reminder Center", detail: "Customize the reminder message template (supports {customer}, {company}, {due}, {upi}) and click WhatsApp next to any overdue party." },
    ],
  },
  {
    id: "inventory",
    number: "06",
    title: "Inventory, Expenses (ITC), Vendors, POs & Rate Card",
    summary: "Branch-wise paper & ink stock, GST purchase bills for Input Tax Credit, supplier management, and preset rates.",
    roleHint: "Admin & Staff (Financial edits Admin)",
    steps: [
      { heading: "Materials Inventory & SKU", detail: "Track paper sheets, reels, plates, inks, and flex rolls per branch. Add barcode/SKU codes, reorder levels, quick +/− stock adjustments, and branch transfers." },
      { heading: "Purchase Bills / Expenses with ITC", detail: "Record vendor bills with taxable value, GST%, Vendor GSTIN, and attached bill photo/PDF. CGST/SGST/IGST automatically reduces your Net GST Payable in Dashboard & GSTR-3B." },
      { heading: "Vendors & Purchase Orders", detail: "Maintain supplier opening payables, payments, and ledger statements. Create POs and use 1-click Bill + Stock to convert a received PO into both an ITC expense bill and stock entry." },
      { heading: "Saved Rate Card", detail: "Save standard press items (e.g., Visiting Cards 1000 pcs, Bill Book 100pp, Star Flex sq.ft.) with HSN, unit, rate, and GST% to fill invoice lines in one click." },
    ],
  },
  {
    id: "accounting",
    number: "07",
    title: "Accounting, GST Returns & Tally XML",
    summary: "Full double-entry books, statutory financial statements, GST return reports, and 1-click CA handoff.",
    roleHint: "Admin / Owner Only",
    steps: [
      { heading: "Vouchers & Ledgers", detail: "Review or add Journal, Contra, Receipt, and Payment entries alongside automatic entries posted from invoices, expenses, and payroll." },
      { heading: "P&L, Balance Sheet & Bank Recon", detail: "Check real-time Profit & Loss, Balance Sheet, Trial Balance, and reconcile bank/UPI voucher entries." },
      { heading: "GST Returns (GSTR-1, 2B, 3B, 9)", detail: "Generate monthly/quarterly GSTR-1, GSTR-2B (ITC), GSTR-3B Net Tax Payable, HSN Summary, and annual GSTR-9 roll-up. Export CSV or print for your CA." },
      { heading: "Tally XML & E-Invoice / E-Way JSON", detail: "Export a Tally-compatible XML file to send directly to your CA every month, plus E-Invoice v1.1 JSON and E-Way Bill JSON generators." },
    ],
    tip: "Monthly CA checklist: 1) Confirm all vendor purchase bills have GSTIN + GST%. 2) Reconcile bank entries. 3) Export Tally XML + GSTR-1/3B CSV from Accounting & Tally.",
  },
  {
    id: "staff",
    number: "08",
    title: "Staff & Salary + Live Biometric / QR",
    summary: "Dedicated payroll workspace with optional PF, half-day/permission hours, advances, payslips, and live attendance.",
    roleHint: "Admin / Owner Only",
    steps: [
      { heading: "Add / Edit Employees", detail: "Set designation, monthly basic & allowance, bank/UPI details, biometric/QR code (e.g., E01), and choose Without PF (0% — Exempt) or With PF (Deduct %)." },
      { heading: "Attendance, LOP, OT & Permission", detail: "Record working days, present days, paid leave, LOP days, overtime hours, and hourly permission deductions. Full Edit & Delete support across employees, advances, and salary history." },
      { heading: "Advances & Salary Payslip PDF", detail: "Log mid-month staff advances and deduct them automatically during monthly salary payment. Generate printable individual Payslip PDFs." },
      { heading: "Live Biometric (ADMS) & Mobile QR", detail: "When apps/api runs on your LAN/cloud, eSSL / ZKTeco ADMS machines can push punches directly to /iclock/cdata, and field/delivery staff can check in via the shop QR link (/checkin)." },
    ],
  },
  {
    id: "autopress",
    number: "09",
    title: "Auto Press & Job Work",
    summary: "Sheet-metal / component job-work tracking with parts master, inward/outward DCs, dies, and production logs.",
    roleHint: "Admin & Floor Staff",
    steps: [
      { heading: "Parts & Die Master", detail: "Register customer parts, operations (blanking, punching, bending, stamping, etc.), and linked die maintenance counts." },
      { heading: "Inward & Outward DCs", detail: "Track incoming raw material challans, log daily machine production output, and issue outward delivery challans with accurate balance quantities." },
    ],
  },
  {
    id: "branches",
    number: "10",
    title: "Multi-Branch, Bill Series & Staff Roles",
    summary: "Run multiple press branches under one company with branch-locked staff logins and separate document series.",
    roleHint: "Admin / Owner Only",
    steps: [
      { heading: "Branches", detail: "Add branches with unique code (e.g., HO, TH), state code, and GSTIN in Settings → Branches. Admin can switch between All Branches or a specific branch from the top header." },
      { heading: "Staff Accounts & Role Access", detail: "Add Billing Staff or Production Staff locked to their assigned branch in Settings → Staff & Roles. Disable or delete inactive accounts safely." },
      { heading: "Document Numbering Series", detail: "Configure separate prefixes, separators, branch/device codes, and FY auto-reset for all 13 document types in Settings → Bill Series (keeps invoice numbers ≤ 16 GST characters)." },
    ],
  },
  {
    id: "sync",
    number: "11",
    title: "Cloud Sync, Backups, Updates & License Keys",
    summary: "Offline-first outbox queue, JSON backup/restore, auto-backups, GitHub release updates, and plan activation.",
    roleHint: "Admin / Owner Only",
    steps: [
      { heading: "Offline-First Cloud Sync", detail: "All changes save locally first and queue in the Outbox. Click the combined Online • Synced | ↻ button in the header anytime to push/pull updates. Use Simulate Offline to test safely." },
      { heading: "JSON Backup & Auto-Backup", detail: "Download a full JSON backup anytime (includes invoices, jobs, customers, staff, custom dashboards, branding, and settings). Enable Daily/Weekly Auto-Backup in Settings → Cloud Sync." },
      { heading: "App Updates (GitHub Releases)", detail: "Open Settings → Updates to check for newer Windows installers from GitHub Releases and toggle automatic launch checks." },
      { heading: "License Activation", detail: "Open Settings → License to view your Device ID, current plan status, and activate a plan-wise signed key." },
    ],
    tip: "Take a manual JSON backup before migrating data or updating the app, and store a copy on Google Drive or a USB stick.",
  },
  {
    id: "search",
    number: "12",
    title: "Global Quick Search (Ctrl+K) & Troubleshooting",
    summary: "Jump instantly to any invoice, customer, job, or screen, and resolve common everyday issues fast.",
    roleHint: "All Roles",
    steps: [
      { heading: "Global Quick Search (Ctrl+K / ⌘K)", detail: "Press Ctrl+K (Windows) or ⌘K (Mac), or click Search tools... in the sidebar, to jump straight to any module, preview any invoice #, or find a customer/job instantly." },
      { heading: "Invoice Number > 16 Characters", detail: "GST rules limit invoice numbers to 16 chars. Shorten the prefix or toggle off device code in Settings → Bill Series." },
      { heading: "Sync Shows Pending Items", detail: "Ensure the Cloud Sync API server is running and reachable, check Online mode in the header pill, and click the ↻ refresh icon inside the sync button." },
      { heading: "Print Layout Cuts Off", detail: "In the print dialog, choose Paper Size: A4, Margins: Default/Minimum, Scale: 100%, and enable Background Graphics for color themes." },
      { heading: "Live E-Invoice / E-Way Bill API", detail: "E-Invoice v1.1 and E-Way Bill JSON exports are built in under Accounting & Tally. Automated NIC/GSP filing requires your registered GSP API credentials." },
    ],
  },
];

function buildPrintableManualHtml(companyName: string, gstin: string | null, modules: HelpModule[]): string {
  const generatedOn = new Date().toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const escape = (str: string) =>
    str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const tocItems = modules
    .map(
      (m) =>
        `<li><a href="#mod-${m.id}"><span class="toc-num">${m.number}</span> ${escape(m.title)}</a><span class="toc-role">${escape(m.roleHint)}</span></li>`,
    )
    .join("");

  const sections = modules
    .map(
      (m) => `
      <section class="chapter" id="mod-${m.id}">
        <div class="ch-head">
          <span class="ch-num">${m.number}</span>
          <div>
            <h2>${escape(m.title)}</h2>
            <p class="ch-sum">${escape(m.summary)}</p>
          </div>
          <span class="ch-role">${escape(m.roleHint)}</span>
        </div>
        <ol class="step-list">
          ${m.steps
            .map(
              (s) =>
                `<li><strong>${escape(s.heading)}:</strong> ${escape(s.detail)}</li>`,
            )
            .join("")}
        </ol>
        ${m.tip ? `<div class="tip-box"><strong>Pro Tip:</strong> ${escape(m.tip)}</div>` : ""}
      </section>`,
    )
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>PrintBill Pro v${APP_VERSION} — Complete User Guide</title>
  <style>
    @page { size: A4; margin: 14mm 14mm 16mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Segoe UI", Inter, Roboto, Arial, sans-serif;
      color: #0f172a;
      line-height: 1.5;
      font-size: 11.5px;
      background: #ffffff;
    }
    .cover {
      border: 1.5px solid #e2e8f0;
      border-radius: 14px;
      padding: 26px 28px;
      background: linear-gradient(125deg, #0f172a 0%, #1e293b 65%, #312e81 100%);
      color: #ffffff;
      margin-bottom: 18px;
    }
    .brand-tag {
      display: inline-block;
      padding: 3px 10px;
      border-radius: 999px;
      background: #a3e635;
      color: #0f172a;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      margin-bottom: 10px;
    }
    .cover h1 { margin: 0 0 6px; font-size: 26px; letter-spacing: -0.02em; }
    .cover p { margin: 0; color: #cbd5e1; font-size: 12.5px; }
    .cover-meta {
      margin-top: 16px;
      padding-top: 12px;
      border-top: 1px solid rgba(255,255,255,0.18);
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      color: #e2e8f0;
      flex-wrap: wrap;
      gap: 8px;
    }
    .toc {
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 14px 18px;
      background: #f8fafc;
      margin-bottom: 18px;
      page-break-inside: avoid;
    }
    .toc h2 { margin: 0 0 8px; font-size: 13px; text-transform: uppercase; letter-spacing: 0.06em; color: #475569; }
    .toc ul { list-style: none; padding: 0; margin: 0; columns: 2; column-gap: 20px; }
    .toc li { display: flex; justify-content: space-between; align-items: baseline; padding: 3px 0; font-size: 10.5px; break-inside: avoid; }
    .toc a { color: #0f172a; text-decoration: none; font-weight: 600; }
    .toc-num { color: #4f46e5; font-weight: 800; margin-right: 4px; }
    .toc-role { color: #64748b; font-size: 9.5px; }
    .chapter {
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 14px 16px;
      margin-bottom: 12px;
      page-break-inside: avoid;
      background: #ffffff;
    }
    .ch-head {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 8px;
      margin-bottom: 8px;
    }
    .ch-num {
      flex-shrink: 0;
      width: 28px;
      height: 28px;
      border-radius: 8px;
      background: #eef2ff;
      color: #4f46e5;
      font-weight: 800;
      font-size: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .ch-head h2 { margin: 0; font-size: 14.5px; color: #0f172a; }
    .ch-sum { margin: 2px 0 0; font-size: 11px; color: #475569; }
    .ch-role {
      margin-left: auto;
      font-size: 9.5px;
      font-weight: 700;
      color: #334155;
      background: #f1f5f9;
      border: 1px solid #e2e8f0;
      border-radius: 999px;
      padding: 2px 8px;
      white-space: nowrap;
    }
    .step-list { margin: 0; padding-left: 18px; }
    .step-list li { margin-bottom: 4.5px; color: #1e293b; }
    .tip-box {
      margin-top: 8px;
      padding: 7px 10px;
      border-radius: 8px;
      background: #f7fee7;
      border: 1px solid #bef264;
      color: #365314;
      font-size: 10.5px;
    }
    .toolbar-print {
      position: sticky;
      top: 0;
      background: #0f172a;
      color: #fff;
      padding: 10px 16px;
      border-radius: 10px;
      margin-bottom: 14px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 12px;
    }
    .toolbar-print button {
      background: #a3e635;
      color: #0f172a;
      border: 0;
      border-radius: 999px;
      padding: 6px 14px;
      font-weight: 800;
      cursor: pointer;
    }
    footer {
      text-align: center;
      font-size: 10px;
      color: #64748b;
      margin-top: 16px;
      padding-top: 8px;
      border-top: 1px solid #e2e8f0;
    }
    @media print {
      .toolbar-print { display: none !important; }
      body { background: #fff; }
      .cover, .ch-num, .brand-tag, .tip-box {
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
    }
  </style>
</head>
<body>
  <div class="toolbar-print">
    <span><strong>PrintBill Pro User Manual</strong> — Click button and select &ldquo;Save as PDF&rdquo;</span>
    <button onclick="window.print()">Download / Print PDF</button>
  </div>
  <div class="cover">
    <span class="brand-tag">Complete Module User Guide</span>
    <h1>PrintBill Pro v${APP_VERSION}</h1>
    <p>Step-by-step operating manual for Printing Press GST Billing, Jobs, Inventory, Tally Export, Payroll, Biometric/QR, and Cloud Sync.</p>
    <div class="cover-meta">
      <span>Prepared for: <strong>${escape(companyName)}</strong>${gstin ? ` • GSTIN: ${escape(gstin)}` : ""}</span>
      <span>Modules: ${modules.length} • Generated: ${generatedOn}</span>
    </div>
  </div>
  <div class="toc">
    <h2>Contents</h2>
    <ul>${tocItems}</ul>
  </div>
  ${sections}
  <footer>PrintBill Pro v${APP_VERSION} • Offline-First GST Press Billing &amp; Management Manual • Generated ${generatedOn}</footer>
  <script>window.addEventListener("load", function(){ setTimeout(function(){ window.print(); }, 250); });</script>
</body>
</html>`;
}

interface HelpGuidePanelProps {
  state: LocalState;
}

export function HelpGuidePanel({ state }: HelpGuidePanelProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set(["dashboard", "invoices"]));
  const [popupWarning, setPopupWarning] = useState<string | null>(null);

  const filteredModules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return HELP_MODULES;
    return HELP_MODULES.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.summary.toLowerCase().includes(q) ||
        m.roleHint.toLowerCase().includes(q) ||
        m.steps.some(
          (s) => s.heading.toLowerCase().includes(q) || s.detail.toLowerCase().includes(q),
        ) ||
        (m.tip ?? "").toLowerCase().includes(q),
    );
  }, [searchQuery]);

  function toggleModule(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleDownloadPdf(modulesToPrint: HelpModule[], label = "full") {
    setPopupWarning(null);
    const html = buildPrintableManualHtml(
      state.company.legal_name,
      state.company.gstin ?? null,
      modulesToPrint,
    );
    const win = window.open("", "_blank", "width=960,height=780");
    if (!win) {
      // Fallback: download HTML manual so user can open & Print -> Save as PDF
      const blob = new Blob([html], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `PrintBill-Pro-User-Guide-${label}-v${APP_VERSION}.html`;
      a.click();
      URL.revokeObjectURL(url);
      setPopupWarning(
        "Pop-up was blocked, so the formatted guide file was downloaded instead — open it and choose Print → Save as PDF.",
      );
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  }

  return (
    <div key="tab-help" className="view-enter" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div className="card">
        <div className="card-header">
          <div>
            <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <BookOpen size={18} style={{ color: "var(--primary)" }} />
              PrintBill Pro Help &amp; Module User Guide
            </h2>
            <div style={{ fontSize: 12.5, color: "var(--text-subtle)", marginTop: 2 }}>
              Step-by-step instructions for all {HELP_MODULES.length} modules • v{APP_VERSION} • Offline-ready PDF manual
            </div>
          </div>
          <div className="toolbar" style={{ gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setExpandedIds(new Set(HELP_MODULES.map((m) => m.id)))}
            >
              Expand All
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setExpandedIds(new Set())}
            >
              Collapse All
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => handleDownloadPdf(HELP_MODULES, "full")}
            >
              <Download size={15} /> Download Full PDF Guide
            </button>
          </div>
        </div>

        <div className="toolbar" style={{ marginBottom: 12, flexWrap: "wrap", gap: 8 }}>
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search help (e.g., Tally, Proforma, PF, Cheque, Ctrl+K, Bulk Print)..."
            maxWidth={420}
          />
          {searchQuery && (
            <button type="button" className="btn btn-sm" onClick={() => setSearchQuery("")}>
              Clear
            </button>
          )}
          <span className="badge badge-indigo">
            {filteredModules.length} of {HELP_MODULES.length} modules
          </span>
        </div>

        {popupWarning && (
          <div
            style={{
              padding: "9px 12px",
              borderRadius: 10,
              background: "var(--warning-soft)",
              border: "1px solid var(--warning-border)",
              color: "#92400e",
              fontSize: 12.5,
              marginBottom: 12,
            }}
          >
            {popupWarning}
          </div>
        )}

        <div className="help-chip-strip">
          {filteredModules.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`help-jump-chip ${expandedIds.has(m.id) ? "active" : ""}`}
              onClick={() => {
                setExpandedIds((prev) => new Set(prev).add(m.id));
                const el = document.getElementById(`help-card-${m.id}`);
                el?.scrollIntoView({ behavior: "smooth", block: "nearest" });
              }}
            >
              <span className="mono">{m.number}</span> {m.title.split("&")[0]!.trim()}
            </button>
          ))}
        </div>
      </div>

      <div className="help-module-list">
        {filteredModules.length === 0 ? (
          <div className="card empty-state" style={{ padding: 28 }}>
            No help topics match &ldquo;{searchQuery}&rdquo;. Try searching for &ldquo;GST&rdquo;, &ldquo;Job&rdquo;, &ldquo;Tally&rdquo;, or &ldquo;Backup&rdquo;.
          </div>
        ) : (
          filteredModules.map((mod) => {
            const isOpen = Boolean(searchQuery.trim()) || expandedIds.has(mod.id);
            return (
              <div key={mod.id} id={`help-card-${mod.id}`} className="card help-module-card">
                <div
                  className="help-module-head"
                  role="button"
                  tabIndex={0}
                  onClick={() => toggleModule(mod.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      toggleModule(mod.id);
                    }
                  }}
                >
                  <span className="help-mod-num mono">{mod.number}</span>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <strong>{mod.title}</strong>
                      <span className="badge badge-slate" style={{ fontSize: 10.5, padding: "2px 7px" }}>
                        {mod.roleHint}
                      </span>
                    </div>
                    <div className="help-mod-summary">{mod.summary}</div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm"
                    title="Download PDF for this module only"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDownloadPdf([mod], mod.id);
                    }}
                  >
                    <Printer size={13} /> PDF
                  </button>
                  <span style={{ color: "var(--text-subtle)", display: "flex" }}>
                    {isOpen ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
                  </span>
                </div>

                {isOpen && (
                  <div className="help-module-body">
                    <ol className="help-step-list">
                      {mod.steps.map((s) => (
                        <li key={s.heading}>
                          <FileText size={13} style={{ color: "var(--primary)", flexShrink: 0, marginTop: 3 }} />
                          <div>
                            <strong>{s.heading}:</strong> <span>{s.detail}</span>
                          </div>
                        </li>
                      ))}
                    </ol>
                    {mod.tip && (
                      <div className="help-tip-box">
                        <strong>Pro Tip:</strong> {mod.tip}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
