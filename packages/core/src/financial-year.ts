/**
 * Returns the Indian Financial Year code (April 1 – March 31), e.g. "26-27".
 */
export function getIndianFinancialYear(date: Date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth(); // 0 = Jan, 3 = Apr
  const startYear = month >= 3 ? year : year - 1;
  const endYear = startYear + 1;
  const startShort = String(startYear).slice(-2);
  const endShort = String(endYear).slice(-2);
  return `${startShort}-${endShort}`;
}

export interface InvoiceNumberOptions {
  /** Short branch code, 1–3 alphanumeric chars (e.g. "MUM", "HO") */
  branchCode: string;
  /** Short billing terminal code, 1–2 alphanumeric chars (e.g. "P1", "D1") */
  deviceCode: string;
  /** Indian financial year code (e.g. "26-27") */
  fyCode: string;
  /** Sequential counter starting at 1 */
  sequence: number;
  /** Optional minimum zero-padded digits (default: 4) */
  padLength?: number;
}

const MAX_GST_INVOICE_NUMBER_LENGTH = 16;

function sanitizeCode(value: string, label: string): string {
  const cleaned = value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!cleaned) {
    throw new Error(`${label} must contain at least one alphanumeric character.`);
  }
  return cleaned;
}

/**
 * Formats an offline-safe GST invoice number guaranteed to stay within
 * India GST's 16-character maximum length while remaining unique per
 * branch + billing terminal + financial year.
 *
 * Example: branch="HO", device="P1", fy="26-27", sequence=42 -> "HO/P1/2627/00042" (16 chars)
 */
export function formatInvoiceNumber(options: InvoiceNumberOptions): string {
  if (!Number.isInteger(options.sequence) || options.sequence <= 0) {
    throw new Error("Invoice sequence must be a positive integer.");
  }

  const branch = sanitizeCode(options.branchCode, "branchCode").slice(0, 2);
  const device = sanitizeCode(options.deviceCode, "deviceCode").slice(0, 2);
  const fyCompact = sanitizeCode(options.fyCode, "fyCode"); // e.g. "2627"
  if (fyCompact.length !== 4) {
    throw new Error(`fyCode must represent 4 digits (e.g. "26-27"), got "${options.fyCode}".`);
  }

  const padLength = options.padLength ?? 4;
  const seqStr = String(options.sequence).padStart(padLength, "0");
  const invoiceNumber = `${branch}/${device}/${fyCompact}/${seqStr}`;

  if (invoiceNumber.length > MAX_GST_INVOICE_NUMBER_LENGTH) {
    throw new Error(
      `Generated invoice number "${invoiceNumber}" exceeds GST 16-character limit.`,
    );
  }

  return invoiceNumber;
}

/**
 * Formats a compact job card number, e.g. "JOB-2627-00123".
 */
export function formatJobNumber(fyCode: string, sequence: number, padLength = 5): string {
  if (!Number.isInteger(sequence) || sequence <= 0) {
    throw new Error("Job sequence must be a positive integer.");
  }
  const fyCompact = sanitizeCode(fyCode, "fyCode");
  return `JOB-${fyCompact}-${String(sequence).padStart(padLength, "0")}`;
}

export interface DocumentNumberOptions {
  /** Custom prefix (e.g. "INV", "BS", "DC", "CN", "DN", "QTN", "PO", "RCP", "PV", "EXP", "VCH") */
  prefix: string;
  /** Optional branch code (e.g. "HO", "TH") */
  branchCode?: string;
  /** Optional device code (e.g. "P1") */
  deviceCode?: string;
  /** Indian financial year code (e.g. "26-27") */
  fyCode: string;
  /** Sequential counter starting at 1 */
  sequence: number;
  /** Zero-padded digits (default: 4) */
  padLength?: number;
  /** Separator character (default: "/") */
  separator?: "/" | "-";
  /** When true, enforces India GST's 16-character ceiling */
  enforceGstLimit?: boolean;
}

/**
 * General offline-safe document number formatter for every business & GST document type.
 * Returns the formatted string plus its length and whether it fits GST's 16-char limit.
 */
export function formatDocumentNumber(options: DocumentNumberOptions): {
  value: string;
  length: number;
  withinGstLimit: boolean;
} {
  const sep = options.separator ?? "/";
  const prefix = options.prefix.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  const fyCompact = sanitizeCode(options.fyCode, "fyCode");
  const pad = Math.min(8, Math.max(2, Math.floor(options.padLength ?? 4)));
  const seq = Math.max(1, Math.floor(options.sequence));
  const seqStr = String(seq).padStart(pad, "0");

  const parts: string[] = [];
  if (prefix) parts.push(prefix);
  if (options.branchCode?.trim()) {
    parts.push(options.branchCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3));
  }
  if (options.deviceCode?.trim()) {
    parts.push(options.deviceCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 2));
  }
  parts.push(fyCompact, seqStr);

  const value = parts.join(sep);
  const withinGstLimit = value.length <= MAX_GST_INVOICE_NUMBER_LENGTH;
  if (options.enforceGstLimit && !withinGstLimit) {
    throw new Error(
      `Generated document number "${value}" (${value.length} chars) exceeds GST's 16-character limit.`,
    );
  }
  return { value, length: value.length, withinGstLimit };
}

export interface Gstr1Table13InputDoc {
  docType: "tax_invoice" | "bill_of_supply" | "delivery_challan" | "credit_note" | "debit_note";
  number: string;
  status: "draft" | "finalized" | "cancelled";
}

export interface Gstr1Table13Row {
  nature: string;
  docType: Gstr1Table13InputDoc["docType"];
  fromSerial: string;
  toSerial: string;
  totalIssued: number;
  cancelled: number;
  netIssued: number;
}

const DOC_NATURE_LABELS: Record<Gstr1Table13InputDoc["docType"], string> = {
  tax_invoice: "Invoices for outward supply",
  bill_of_supply: "Bill of Supply",
  delivery_challan: "Delivery Challan",
  credit_note: "Credit Note",
  debit_note: "Debit Note",
};

/**
 * Builds GSTR-1 Table 13 (Documents Issued) serial range summary per document type.
 */
export function buildGstr1Table13Summary(docs: Gstr1Table13InputDoc[]): Gstr1Table13Row[] {
  const order: Gstr1Table13InputDoc["docType"][] = [
    "tax_invoice",
    "bill_of_supply",
    "delivery_challan",
    "credit_note",
    "debit_note",
  ];
  const rows: Gstr1Table13Row[] = [];
  for (const docType of order) {
    const group = docs
      .filter((d) => d.docType === docType && d.status !== "draft")
      .sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }));
    if (group.length === 0) continue;
    const cancelled = group.filter((d) => d.status === "cancelled").length;
    rows.push({
      nature: DOC_NATURE_LABELS[docType],
      docType,
      fromSerial: group[0]!.number,
      toSerial: group[group.length - 1]!.number,
      totalIssued: group.length,
      cancelled,
      netIssued: group.length - cancelled,
    });
  }
  return rows;
}
