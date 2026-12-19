import { round2, roundToNearestRupee, sumMoney } from "./money.js";

export type GstSupplyType = "intra_state" | "inter_state";

export const STANDARD_GST_RATES = [0, 5, 12, 18, 28] as const;

export const INDIA_STATE_CODES: Readonly<Record<string, string>> = {
  "01": "Jammu & Kashmir",
  "02": "Himachal Pradesh",
  "03": "Punjab",
  "04": "Chandigarh",
  "05": "Uttarakhand",
  "06": "Haryana",
  "07": "Delhi",
  "08": "Rajasthan",
  "09": "Uttar Pradesh",
  "10": "Bihar",
  "11": "Sikkim",
  "12": "Arunachal Pradesh",
  "13": "Nagaland",
  "14": "Manipur",
  "15": "Mizoram",
  "16": "Tripura",
  "17": "Meghalaya",
  "18": "Assam",
  "19": "West Bengal",
  "20": "Jharkhand",
  "21": "Odisha",
  "22": "Chhattisgarh",
  "23": "Madhya Pradesh",
  "24": "Gujarat",
  "26": "Dadra & Nagar Haveli and Daman & Diu",
  "27": "Maharashtra",
  "28": "Andhra Pradesh (Old)",
  "29": "Karnataka",
  "30": "Goa",
  "31": "Lakshadweep",
  "32": "Kerala",
  "33": "Tamil Nadu",
  "34": "Puducherry",
  "35": "Andaman & Nicobar Islands",
  "36": "Telangana",
  "37": "Andhra Pradesh",
  "38": "Ladakh",
  "97": "Other Territory",
};

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const BASE36 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/**
 * Computes the official GSTN Mod-36 checksum character for the first 14 chars of a GSTIN.
 */
export function computeGstinCheckChar(first14: string): string {
  const normalized = first14.trim().toUpperCase();
  if (normalized.length !== 14) {
    throw new Error("GSTIN prefix must be exactly 14 characters.");
  }

  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const ch = normalized[i]!;
    const codePoint = BASE36.indexOf(ch);
    if (codePoint === -1) {
      throw new Error(`Invalid character '${ch}' in GSTIN.`);
    }
    const factor = i % 2 === 0 ? 1 : 2;
    const product = codePoint * factor;
    sum += Math.floor(product / 36) + (product % 36);
  }

  const checkCodePoint = (36 - (sum % 36)) % 36;
  return BASE36[checkCodePoint]!;
}

/**
 * Validates Indian GSTIN format, state code, and Mod-36 checksum.
 */
export function isValidGstin(gstin: string): boolean {
  const normalized = gstin.trim().toUpperCase();
  if (!GSTIN_REGEX.test(normalized)) {
    return false;
  }
  const stateCode = normalized.slice(0, 2);
  if (!(stateCode in INDIA_STATE_CODES)) {
    return false;
  }
  return computeGstinCheckChar(normalized.slice(0, 14)) === normalized[14];
}

export function extractStateCodeFromGstin(gstin: string): string | null {
  const normalized = gstin.trim().toUpperCase();
  if (normalized.length < 2) {
    return null;
  }
  const code = normalized.slice(0, 2);
  return code in INDIA_STATE_CODES ? code : null;
}

export function determineSupplyType(sellerStateCode: string, placeOfSupply: string): GstSupplyType {
  return sellerStateCode.trim() === placeOfSupply.trim() ? "intra_state" : "inter_state";
}

export interface GstLineInput {
  hsnSacCode: string;
  quantity: number;
  unitPrice: number;
  discountAmount?: number;
  gstRatePercent: number;
  /** Optional unit label (e.g. PCS, SQFT, SHEETS, JOB) */
  unit?: string;
}

export interface GstLineResult {
  hsnSacCode: string;
  unit: string;
  quantity: number;
  grossAmount: number;
  discountAmount: number;
  taxableAmount: number;
  gstRatePercent: number;
  cgstRatePercent: number;
  sgstRatePercent: number;
  igstRatePercent: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalTaxAmount: number;
  lineTotal: number;
}

export function calculateLineItemGst(input: GstLineInput, supplyType: GstSupplyType): GstLineResult {
  if (input.quantity < 0) {
    throw new Error("Quantity cannot be negative.");
  }
  if (input.unitPrice < 0) {
    throw new Error("Unit price cannot be negative.");
  }
  if (input.gstRatePercent < 0 || input.gstRatePercent > 100) {
    throw new Error("GST rate percent must be between 0 and 100.");
  }

  const grossAmount = round2(input.quantity * input.unitPrice);
  const discountAmount = round2(input.discountAmount ?? 0);
  if (discountAmount < 0 || discountAmount > grossAmount) {
    throw new Error("Discount must be between 0 and gross line amount.");
  }

  const taxableAmount = round2(grossAmount - discountAmount);

  let cgstRatePercent = 0;
  let sgstRatePercent = 0;
  let igstRatePercent = 0;
  let cgstAmount = 0;
  let sgstAmount = 0;
  let igstAmount = 0;

  if (supplyType === "intra_state") {
    cgstRatePercent = round2(input.gstRatePercent / 2);
    sgstRatePercent = round2(input.gstRatePercent / 2);
    const totalTax = round2((taxableAmount * input.gstRatePercent) / 100);
    // Split tax evenly, pushing any single odd paisa to SGST for exact total consistency.
    cgstAmount = round2(Math.floor((totalTax * 100) / 2) / 100);
    sgstAmount = round2(totalTax - cgstAmount);
  } else {
    igstRatePercent = round2(input.gstRatePercent);
    igstAmount = round2((taxableAmount * input.gstRatePercent) / 100);
  }

  const totalTaxAmount = sumMoney([cgstAmount, sgstAmount, igstAmount]);
  const lineTotal = sumMoney([taxableAmount, totalTaxAmount]);

  return {
    hsnSacCode: input.hsnSacCode.trim(),
    unit: input.unit?.trim() || "PCS",
    quantity: input.quantity,
    grossAmount,
    discountAmount,
    taxableAmount,
    gstRatePercent: round2(input.gstRatePercent),
    cgstRatePercent,
    sgstRatePercent,
    igstRatePercent,
    cgstAmount,
    sgstAmount,
    igstAmount,
    totalTaxAmount,
    lineTotal,
  };
}

export interface HsnSummaryRow {
  hsnSacCode: string;
  unit: string;
  gstRatePercent: number;
  totalQuantity: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalTaxAmount: number;
}

export interface InvoiceTotalsInput {
  sellerStateCode: string;
  placeOfSupply: string;
  items: readonly GstLineInput[];
  applyRoundOff?: boolean;
}

export interface InvoiceTotalsResult {
  supplyType: GstSupplyType;
  lines: GstLineResult[];
  subtotalGross: number;
  totalDiscount: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalTaxAmount: number;
  exactTotal: number;
  roundOff: number;
  grandTotal: number;
  hsnSummary: HsnSummaryRow[];
}

export function buildHsnSummary(lines: readonly GstLineResult[]): HsnSummaryRow[] {
  const map = new Map<string, HsnSummaryRow>();

  for (const line of lines) {
    const key = `${line.hsnSacCode}|${line.unit}|${line.gstRatePercent}`;
    const existing = map.get(key);
    if (existing) {
      existing.totalQuantity = round2(existing.totalQuantity + line.quantity);
      existing.taxableAmount = sumMoney([existing.taxableAmount, line.taxableAmount]);
      existing.cgstAmount = sumMoney([existing.cgstAmount, line.cgstAmount]);
      existing.sgstAmount = sumMoney([existing.sgstAmount, line.sgstAmount]);
      existing.igstAmount = sumMoney([existing.igstAmount, line.igstAmount]);
      existing.totalTaxAmount = sumMoney([existing.totalTaxAmount, line.totalTaxAmount]);
    } else {
      map.set(key, {
        hsnSacCode: line.hsnSacCode,
        unit: line.unit,
        gstRatePercent: line.gstRatePercent,
        totalQuantity: line.quantity,
        taxableAmount: line.taxableAmount,
        cgstAmount: line.cgstAmount,
        sgstAmount: line.sgstAmount,
        igstAmount: line.igstAmount,
        totalTaxAmount: line.totalTaxAmount,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) =>
    a.hsnSacCode.localeCompare(b.hsnSacCode) || a.gstRatePercent - b.gstRatePercent,
  );
}

export function calculateInvoiceTotals(input: InvoiceTotalsInput): InvoiceTotalsResult {
  const supplyType = determineSupplyType(input.sellerStateCode, input.placeOfSupply);
  const lines = input.items.map((item) => calculateLineItemGst(item, supplyType));

  const subtotalGross = sumMoney(lines.map((l) => l.grossAmount));
  const totalDiscount = sumMoney(lines.map((l) => l.discountAmount));
  const taxableAmount = sumMoney(lines.map((l) => l.taxableAmount));
  const cgstAmount = sumMoney(lines.map((l) => l.cgstAmount));
  const sgstAmount = sumMoney(lines.map((l) => l.sgstAmount));
  const igstAmount = sumMoney(lines.map((l) => l.igstAmount));
  const totalTaxAmount = sumMoney([cgstAmount, sgstAmount, igstAmount]);
  const exactTotal = sumMoney([taxableAmount, totalTaxAmount]);

  const applyRoundOff = input.applyRoundOff ?? true;
  const { roundedTotal, roundOff } = applyRoundOff
    ? roundToNearestRupee(exactTotal)
    : { roundedTotal: exactTotal, roundOff: 0 };

  return {
    supplyType,
    lines,
    subtotalGross,
    totalDiscount,
    taxableAmount,
    cgstAmount,
    sgstAmount,
    igstAmount,
    totalTaxAmount,
    exactTotal,
    roundOff,
    grandTotal: roundedTotal,
    hsnSummary: buildHsnSummary(lines),
  };
}
