import { isValidGstin } from "@press-billing/core";
import type { Customer, Material } from "@press-billing/schema";
import { downloadCsv, parseCsvRows } from "./csv";
import { newUuid } from "./format";
import { parseJsonBackup } from "./storage";
import type { ExpenseCategory, ExpenseRecord, LocalState, RateCardItem, Vendor } from "./types";

export type MigrationSourceSoftware =
  | "tally"
  | "vyapar"
  | "mybillbook"
  | "zoho"
  | "busy"
  | "marg"
  | "excel";

export type MigrationTarget =
  | "auto"
  | "customers"
  | "vendors"
  | "ratecard"
  | "materials"
  | "expenses";

export interface MigrationPreviewResult {
  fileName: string;
  detectedFormat: "Tally XML" | "CSV / Excel" | "TSV" | "PrintBill JSON Backup" | "JSON List";
  customers: Customer[];
  vendors: Vendor[];
  rateCard: RateCardItem[];
  materials: Material[];
  expenses: ExpenseRecord[];
  fullBackupState: LocalState | null;
  skippedDuplicates: number;
  skippedInvalid: number;
  notes: string[];
}

export const SOFTWARE_GUIDES: {
  id: MigrationSourceSoftware;
  name: string;
  formats: string;
  steps: string[];
}[] = [
  {
    id: "tally",
    name: "TallyPrime / ERP 9",
    formats: "XML, CSV",
    steps: [
      "Open Gateway of Tally → Press Alt+E (Export) → Masters.",
      "Choose Format: XML (Data Interchange) to export Ledgers & Stock Items.",
      "Upload the generated .xml file below — Debtors become Customers, Creditors become Vendors, Stock Items become Inventory.",
    ],
  },
  {
    id: "vyapar",
    name: "Vyapar",
    formats: "CSV (from Excel)",
    steps: [
      "Open Vyapar → Utilities → Export Items / Export Parties to Excel.",
      "In Excel, click File → Save As → CSV UTF-8 (.csv).",
      "Upload the .csv file below with Auto-Detect or choose Customers / Rate Card / Stock.",
    ],
  },
  {
    id: "mybillbook",
    name: "myBillBook",
    formats: "CSV (from Excel)",
    steps: [
      "Go to Settings → Reports → Party Statement / Item List → Download Excel.",
      "Save the downloaded spreadsheet as CSV UTF-8 (.csv).",
      "Upload the .csv below — GSTIN, mobile, opening balance & HSN map automatically.",
    ],
  },
  {
    id: "zoho",
    name: "Zoho Books",
    formats: "CSV, JSON",
    steps: [
      "Open Customers / Vendors / Items → Gear icon → Export Customers (CSV).",
      "Select All Fields and download the CSV file directly (no conversion needed).",
      "Upload directly below — PrintBill Pro auto-maps Zoho headers.",
    ],
  },
  {
    id: "busy",
    name: "BUSY Accounting",
    formats: "XML, CSV",
    steps: [
      "Open Administration → Data Export/Import → Export Masters (XML or Excel).",
      "Use Tally-compatible XML or save the Excel sheet as CSV UTF-8.",
      "Upload below to migrate Parties, GSTINs, Items & Opening Balances.",
    ],
  },
  {
    id: "marg",
    name: "Marg ERP 9+",
    formats: "CSV (from Excel)",
    steps: [
      "Open Reports → Accounts / Inventory → Export to Excel.",
      "Convert Excel sheet via File → Save As → CSV UTF-8 (.csv).",
      "Upload below — duplicates are automatically skipped.",
    ],
  },
  {
    id: "excel",
    name: "Excel / Google Sheets",
    formats: "CSV, TSV, JSON",
    steps: [
      "Download one of the Sample CSV templates below (Customers, Vendors, Rate Card, Stock, or Expenses).",
      "Paste your existing data and save as CSV UTF-8 (.csv).",
      "Upload below to preview every row before importing.",
    ],
  },
];

function pick(row: Record<string, string>, keys: string[]): string {
  for (const k of keys) {
    if (row[k] !== undefined && row[k] !== "") return row[k]!.trim();
  }
  return "";
}

function cleanNum(val: string): number {
  const n = Number(String(val || "").replace(/[₹,\s]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function extractGstin(val: string): string | null {
  const g = val.trim().toUpperCase().replace(/\s+/g, "");
  return g && isValidGstin(g) ? g : null;
}

function detectTargetFromHeaders(headers: string[]): Exclude<MigrationTarget, "auto"> {
  const h = headers.join(" ");
  if (/(bill_no|bill_number|expense|input_gst|taxable_amount|voucher_no)/.test(h)) return "expenses";
  if (/(vendor|supplier|creditor|payable)/.test(h)) return "vendors";
  if (/(stock_qty|opening_stock|reorder|gsm|material)/.test(h)) return "materials";
  if (/(default_rate|selling_price|sales_price|sale_price|rate_card|hsn)/.test(h) && !/gstin|party|customer/.test(h)) return "ratecard";
  return "customers";
}

function normalizeRows(rows: Record<string, string>[]): Record<string, string>[] {
  return rows.map((r) => {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(r)) {
      out[k.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "")] = String(v ?? "").trim();
    }
    return out;
  });
}

function applyRowsToResult(
  rows: Record<string, string>[],
  target: Exclude<MigrationTarget, "auto">,
  state: LocalState,
  result: MigrationPreviewResult,
) {
  const now = new Date().toISOString();
  const existingCust = new Set(state.customers.filter((c) => !c.is_deleted).map((c) => c.name.toLowerCase()));
  const existingVend = new Set(state.vendors.map((v) => v.name.toLowerCase()));
  const existingRc = new Set(state.rateCard.map((r) => r.name.toLowerCase()));
  const existingMat = new Set(state.materials.filter((m) => !m.is_deleted).map((m) => m.name.toLowerCase()));

  for (const r of normalizeRows(rows)) {
    if (target === "customers") {
      const name = pick(r, ["name", "party_name", "customer_name", "customer", "ledger_name", "display_name", "account_name"]);
      if (!name) { result.skippedInvalid++; continue; }
      if (existingCust.has(name.toLowerCase())) { result.skippedDuplicates++; continue; }
      existingCust.add(name.toLowerCase());
      const gstin = extractGstin(pick(r, ["gstin", "gstin_uin", "gst_number", "gst_no", "gst"]));
      const rawState = pick(r, ["state_code", "place_of_supply", "state"]);
      const sc = /^\d{2}$/.test(rawState) ? rawState : gstin ? gstin.slice(0, 2) : state.company.state_code;
      result.customers.push({
        id: newUuid(),
        company_id: state.company.id,
        name,
        phone: pick(r, ["phone", "mobile", "mobile_number", "contact", "phone_number"]) || null,
        email: pick(r, ["email", "email_id", "mail"]) || null,
        gstin,
        state_code: sc,
        billing_address: pick(r, ["address", "billing_address", "street", "city"]) || null,
        credit_limit: Math.max(0, cleanNum(pick(r, ["credit_limit", "credit"])) || 25000),
        opening_balance: cleanNum(pick(r, ["opening_balance", "opening_bal", "balance", "op_balance"])),
        created_at: now,
        updated_at: now,
        is_deleted: false,
        deleted_at: null,
        server_seq: null,
        sync_status: "pending",
      });
    } else if (target === "vendors") {
      const name = pick(r, ["name", "vendor_name", "vendor", "supplier_name", "supplier", "ledger_name", "party_name"]);
      if (!name) { result.skippedInvalid++; continue; }
      if (existingVend.has(name.toLowerCase())) { result.skippedDuplicates++; continue; }
      existingVend.add(name.toLowerCase());
      result.vendors.push({
        id: newUuid(),
        name,
        gstin: extractGstin(pick(r, ["gstin", "gstin_uin", "gst_no", "gst"])),
        phone: pick(r, ["phone", "mobile", "contact"]) || null,
        email: pick(r, ["email", "email_id"]) || null,
        address: pick(r, ["address", "billing_address", "city"]) || null,
        opening_payable: cleanNum(pick(r, ["opening_payable", "opening_balance", "balance", "op_balance"])),
        notes: pick(r, ["notes", "remarks"]),
        created_at: now,
      });
    } else if (target === "ratecard") {
      const name = pick(r, ["name", "item_name", "item", "description", "service_name", "product_name"]);
      if (!name) { result.skippedInvalid++; continue; }
      if (existingRc.has(name.toLowerCase())) { result.skippedDuplicates++; continue; }
      existingRc.add(name.toLowerCase());
      result.rateCard.push({
        id: newUuid(),
        name,
        hsn_sac_code: pick(r, ["hsn_sac_code", "hsn_code", "hsn", "sac"]) || "4911",
        unit: (pick(r, ["unit", "uom", "base_unit"]) || "PCS").toUpperCase(),
        default_rate: Math.max(0, cleanNum(pick(r, ["default_rate", "rate", "price", "selling_price", "sales_price", "sale_price"]))),
        gst_rate_percent: Math.min(100, Math.max(0, cleanNum(pick(r, ["gst_rate_percent", "gst_rate", "gst_percent", "gst", "tax_rate"])) || 12)),
      });
    } else if (target === "materials") {
      const name = pick(r, ["name", "material_name", "item_name", "stock_item", "product_name", "item"]);
      if (!name) { result.skippedInvalid++; continue; }
      if (existingMat.has(name.toLowerCase())) { result.skippedDuplicates++; continue; }
      existingMat.add(name.toLowerCase());
      const rawCat = pick(r, ["category", "group"]).toLowerCase();
      const cat: Material["category"] = /flex|vinyl/.test(rawCat)
        ? "flex_media"
        : /plate|ctp/.test(rawCat)
          ? "plate"
          : /ink|chem/.test(rawCat)
            ? "ink"
            : /lam|finish/.test(rawCat)
              ? "finishing"
              : /paper|card|art/.test(rawCat)
                ? "paper"
                : "other";
      result.materials.push({
        id: newUuid(),
        company_id: state.company.id,
        branch_id: state.device.branch_id,
        name,
        category: cat,
        unit: (pick(r, ["unit", "uom", "base_unit"]) || "PCS").toUpperCase(),
        hsn_code: pick(r, ["hsn_code", "hsn"]) || (cat === "paper" ? "4810" : null),
        gsm: cleanNum(pick(r, ["gsm"])) || null,
        size_label: pick(r, ["size_label", "size"]) || null,
        stock_qty: Math.max(0, cleanNum(pick(r, ["stock_qty", "opening_stock", "opening_qty", "qty", "quantity"]))),
        reorder_level: Math.max(0, cleanNum(pick(r, ["reorder_level", "min_stock", "reorder"]))),
        default_rate: Math.max(0, cleanNum(pick(r, ["default_rate", "rate", "cost", "purchase_rate"]))),
        created_at: now,
        updated_at: now,
        is_deleted: false,
        deleted_at: null,
        server_seq: null,
        sync_status: "pending",
      });
    } else if (target === "expenses") {
      const vendor = pick(r, ["vendor_name", "vendor", "supplier_name", "supplier", "party_name", "name"]);
      const taxable = cleanNum(pick(r, ["taxable_amount", "taxable", "amount", "subtotal"]));
      if (!vendor || taxable <= 0) { result.skippedInvalid++; continue; }
      const gstRate = Math.min(100, Math.max(0, cleanNum(pick(r, ["gst_rate_percent", "gst_rate", "gst"]))));
      const totalTax = Math.round(taxable * gstRate) / 100;
      const vendorGstin = extractGstin(pick(r, ["vendor_gstin", "gstin"]));
      const isInter = Boolean(vendorGstin && vendorGstin.slice(0, 2) !== state.company.state_code);
      const cgst = isInter ? 0 : Math.floor((totalTax * 100) / 2) / 100;
      const sgst = isInter ? 0 : Math.round((totalTax - cgst) * 100) / 100;
      const igst = isInter ? totalTax : 0;
      const rawCat = pick(r, ["category"]).toLowerCase();
      const category: ExpenseCategory = /paper/.test(rawCat)
        ? "paper_purchase"
        : /ink|plate/.test(rawCat)
          ? "ink_plates"
          : /elec|power/.test(rawCat)
            ? "electricity"
            : /finish|lam|bind/.test(rawCat)
              ? "outsource_finishing"
              : /maint/.test(rawCat)
                ? "maintenance"
                : /sal/.test(rawCat)
                  ? "salary"
                  : "other";
      result.expenses.push({
        id: newUuid(),
        branch_id: state.device.branch_id,
        date: pick(r, ["date", "bill_date"]) || now,
        category,
        vendor_name: vendor,
        vendor_gstin: vendorGstin,
        bill_no: pick(r, ["bill_no", "bill_number", "invoice_no", "ref"]) || `MIG-${result.expenses.length + 1}`,
        taxable_amount: taxable,
        gst_rate_percent: gstRate,
        is_inter_state: isInter,
        cgst_amount: cgst,
        sgst_amount: sgst,
        igst_amount: igst,
        amount: Math.round((taxable + totalTax) * 100) / 100,
        mode: "bank_transfer",
        notes: pick(r, ["notes", "remarks", "narration"]) || "Migrated from previous software",
      });
    }
  }
}

function parseTallyXml(rawText: string, state: LocalState, result: MigrationPreviewResult) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawText, "text/xml");
  const parseErr = doc.querySelector("parsererror");
  if (parseErr) {
    result.notes.push("XML syntax warning — check that the file is a valid Tally XML export.");
    return;
  }

  const now = new Date().toISOString();
  const existingCust = new Set(state.customers.filter((c) => !c.is_deleted).map((c) => c.name.toLowerCase()));
  const existingVend = new Set(state.vendors.map((v) => v.name.toLowerCase()));
  const existingMat = new Set(state.materials.filter((m) => !m.is_deleted).map((m) => m.name.toLowerCase()));

  const ledgers = Array.from(doc.querySelectorAll("LEDGER"));
  for (const l of ledgers) {
    const name = (l.getAttribute("NAME") || l.querySelector("NAME")?.textContent || "").trim();
    if (!name) continue;
    const parent = (l.querySelector("PARENT")?.textContent || "").toLowerCase();
    const gstin = extractGstin(l.querySelector("PARTYGSTIN")?.textContent || l.querySelector("GSTIN")?.textContent || "");
    const phone = (l.querySelector("LEDGERMOBILE")?.textContent || l.querySelector("LEDGERPHONE")?.textContent || "").trim() || null;
    const email = (l.querySelector("EMAIL")?.textContent || "").trim() || null;
    const addrParts = Array.from(l.querySelectorAll("ADDRESS")).map((a) => a.textContent?.trim() || "").filter(Boolean);
    const address = addrParts.join(", ") || null;
    const rawBal = (l.querySelector("OPENINGBALANCE")?.textContent || "0").replace(/[₹,\s]/g, "");
    const openBal = Math.abs(Number(rawBal) || 0);

    if (parent.includes("creditor")) {
      if (existingVend.has(name.toLowerCase())) { result.skippedDuplicates++; continue; }
      existingVend.add(name.toLowerCase());
      result.vendors.push({
        id: newUuid(),
        name,
        gstin,
        phone,
        email,
        address,
        opening_payable: openBal,
        notes: "Migrated from TallyPrime XML (Sundry Creditor)",
        created_at: now,
      });
    } else if (parent.includes("debtor") || gstin) {
      if (existingCust.has(name.toLowerCase())) { result.skippedDuplicates++; continue; }
      existingCust.add(name.toLowerCase());
      result.customers.push({
        id: newUuid(),
        company_id: state.company.id,
        name,
        phone,
        email,
        gstin,
        state_code: gstin ? gstin.slice(0, 2) : state.company.state_code,
        billing_address: address,
        credit_limit: 25000,
        opening_balance: openBal,
        created_at: now,
        updated_at: now,
        is_deleted: false,
        deleted_at: null,
        server_seq: null,
        sync_status: "pending",
      });
    }
  }

  const stockItems = Array.from(doc.querySelectorAll("STOCKITEM"));
  for (const s of stockItems) {
    const name = (s.getAttribute("NAME") || s.querySelector("NAME")?.textContent || "").trim();
    if (!name) continue;
    if (existingMat.has(name.toLowerCase())) { result.skippedDuplicates++; continue; }
    existingMat.add(name.toLowerCase());
    const unit = (s.querySelector("BASEUNITS")?.textContent || "PCS").trim().toUpperCase();
    const qtyRaw = (s.querySelector("OPENINGBALANCE")?.textContent || "0").match(/[\d.]+/);
    const rateRaw = (s.querySelector("OPENINGRATE")?.textContent || "0").match(/[\d.]+/);
    result.materials.push({
      id: newUuid(),
      company_id: state.company.id,
      branch_id: state.device.branch_id,
      name,
      category: /paper|art|card|gsm/i.test(name) ? "paper" : /flex|vinyl/i.test(name) ? "flex_media" : /ink/i.test(name) ? "ink" : /plate/i.test(name) ? "plate" : "other",
      unit,
      hsn_code: (s.querySelector("HSNCODE")?.textContent || "").trim() || null,
      gsm: null,
      size_label: null,
      stock_qty: qtyRaw ? Number(qtyRaw[0]) || 0 : 0,
      reorder_level: 10,
      default_rate: rateRaw ? Number(rateRaw[0]) || 0 : 0,
      created_at: now,
      updated_at: now,
      is_deleted: false,
      deleted_at: null,
      server_seq: null,
      sync_status: "pending",
    });
  }

  if (result.customers.length === 0 && result.vendors.length === 0 && result.materials.length === 0) {
    result.notes.push("No Tally <LEDGER> (Sundry Debtors/Creditors) or <STOCKITEM> masters found in this XML.");
  } else {
    result.notes.push(`Parsed ${ledgers.length} Tally ledger(s) and ${stockItems.length} stock item(s).`);
  }
}

export function parseMigrationFile(
  fileName: string,
  rawText: string,
  target: MigrationTarget,
  state: LocalState,
): MigrationPreviewResult {
  const lower = fileName.toLowerCase();
  const base: MigrationPreviewResult = {
    fileName,
    detectedFormat: "CSV / Excel",
    customers: [],
    vendors: [],
    rateCard: [],
    materials: [],
    expenses: [],
    fullBackupState: null,
    skippedDuplicates: 0,
    skippedInvalid: 0,
    notes: [],
  };

  if (lower.endsWith(".xml") || rawText.trim().startsWith("<?xml") || rawText.includes("<ENVELOPE")) {
    base.detectedFormat = "Tally XML";
    parseTallyXml(rawText, state, base);
    return base;
  }

  if (lower.endsWith(".json") || rawText.trim().startsWith("{") || rawText.trim().startsWith("[")) {
    const backupRes = parseJsonBackup(rawText);
    if (backupRes.ok) {
      base.detectedFormat = "PrintBill JSON Backup";
      base.fullBackupState = backupRes.state;
      base.notes.push(
        `Full backup detected: ${backupRes.state.customers.length} customers, ${backupRes.state.invoices.length} invoices, ${backupRes.state.jobs.length} jobs.`,
      );
      return base;
    }
    try {
      const parsed = JSON.parse(rawText);
      const list: Record<string, string>[] = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed.data)
          ? parsed.data
          : [];
      if (list.length > 0) {
        base.detectedFormat = "JSON List";
        const headers = Object.keys(list[0]!).map((k) => k.toLowerCase().replace(/[^a-z0-9]+/g, "_"));
        const resolved = target === "auto" ? detectTargetFromHeaders(headers) : target;
        base.notes.push(`JSON array mapped as ${resolved.toUpperCase()}.`);
        applyRowsToResult(list, resolved, state, base);
        return base;
      }
      base.notes.push("JSON file did not match a PrintBill backup or array of records.");
      return base;
    } catch {
      base.notes.push("Could not parse JSON file.");
      return base;
    }
  }

  // Handle TSV (tab-separated) by converting unquoted tabs to CSV safely
  const isTsv = lower.endsWith(".tsv") || (rawText.includes("\t") && !rawText.split("\n")[0]?.includes(","));
  const normalizedText = isTsv
    ? rawText.split(/\r?\n/).map((line) => line.split("\t").map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n")
    : rawText;
  base.detectedFormat = isTsv ? "TSV" : "CSV / Excel";

  const { headers, rows } = parseCsvRows(normalizedText);
  if (rows.length === 0) {
    base.notes.push("No data rows found. Make sure the file is saved as CSV UTF-8 (.csv) and includes a header row.");
    return base;
  }
  const resolved = target === "auto" ? detectTargetFromHeaders(headers) : target;
  base.notes.push(`Detected ${rows.length} row(s) → mapped as ${resolved.toUpperCase()}.`);
  applyRowsToResult(rows, resolved, state, base);
  return base;
}

export function downloadMigrationSample(kind: Exclude<MigrationTarget, "auto">) {
  if (kind === "customers") {
    downloadCsv(
      "migration-sample-customers.csv",
      ["name", "gstin", "state_code", "phone", "email", "credit_limit", "opening_balance", "address"],
      [
        ["Apex Pharma Distributors", "27AAPFU0939F1ZV", "27", "9820011223", "accounts@apex.in", "50000", "0", "Andheri East, Mumbai"],
        ["Kowski Toolings Pvt Ltd", "33AAGCK7155B1ZT", "33", "9840011223", "billing@kowski.in", "100000", "12500", "Pattravakkam, Chennai"],
      ],
    );
  } else if (kind === "vendors") {
    downloadCsv(
      "migration-sample-vendors.csv",
      ["vendor_name", "gstin", "phone", "email", "opening_payable", "address", "notes"],
      [
        ["Bilt Paper Mart", "27AABCB1234F1Z2", "9820144556", "orders@bilt.in", "12000", "Bhiwandi, Thane", "15-day credit"],
      ],
    );
  } else if (kind === "ratecard") {
    downloadCsv(
      "migration-sample-ratecard.csv",
      ["name", "hsn_sac_code", "unit", "default_rate", "gst_rate_percent"],
      [
        ["Visiting Card Matte 1000 pcs", "4911", "BOX", "450", "12"],
        ["Star Flex Banner", "4911", "SQFT", "18", "18"],
      ],
    );
  } else if (kind === "materials") {
    downloadCsv(
      "migration-sample-stock.csv",
      ["name", "category", "unit", "gsm", "size_label", "stock_qty", "reorder_level", "default_rate"],
      [
        ["170 GSM Art Paper", "paper", "REAM", "170", "23x36 in", "25", "5", "1650"],
        ["Star Flex Roll 10ft", "flex_media", "SQFT", "", "10ft", "1200", "300", "9"],
      ],
    );
  } else {
    downloadCsv(
      "migration-sample-expenses.csv",
      ["date", "category", "vendor_name", "vendor_gstin", "bill_no", "taxable_amount", "gst_rate_percent", "notes"],
      [
        ["2026-12-10", "paper_purchase", "Bilt Paper Mart", "27AABCB1234F1Z2", "BPM/2627/104", "15000", "12", "Art paper stock"],
      ],
    );
  }
}
