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
