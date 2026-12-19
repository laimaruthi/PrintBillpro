import { formatDocumentNumber, getIndianFinancialYear } from "@press-billing/core";
import type { DocumentSeriesConfig, DocumentSeriesKey, LocalState } from "./types";

export const DOC_SERIES_META: {
  key: DocumentSeriesKey;
  label: string;
  category: "GST" | "Sales" | "Purchase" | "Accounts";
  isGstStrict: boolean;
  defaultPrefix: string;
  defaultPad: number;
  defaultIncludeBranch: boolean;
  defaultIncludeDevice: boolean;
  separator: "/" | "-";
}[] = [
  { key: "tax_invoice", label: "Tax Invoice (GST)", category: "GST", isGstStrict: true, defaultPrefix: "", defaultPad: 4, defaultIncludeBranch: true, defaultIncludeDevice: true, separator: "/" },
  { key: "bill_of_supply", label: "Bill of Supply", category: "GST", isGstStrict: true, defaultPrefix: "BS", defaultPad: 4, defaultIncludeBranch: true, defaultIncludeDevice: false, separator: "/" },
  { key: "delivery_challan", label: "Delivery Challan", category: "GST", isGstStrict: true, defaultPrefix: "DC", defaultPad: 4, defaultIncludeBranch: true, defaultIncludeDevice: false, separator: "/" },
  { key: "credit_note", label: "Credit Note", category: "GST", isGstStrict: true, defaultPrefix: "CN", defaultPad: 4, defaultIncludeBranch: true, defaultIncludeDevice: false, separator: "/" },
  { key: "debit_note", label: "Debit Note", category: "GST", isGstStrict: true, defaultPrefix: "DN", defaultPad: 4, defaultIncludeBranch: true, defaultIncludeDevice: false, separator: "/" },
  { key: "proforma", label: "Proforma Invoice", category: "Sales", isGstStrict: false, defaultPrefix: "PI", defaultPad: 4, defaultIncludeBranch: false, defaultIncludeDevice: false, separator: "/" },
  { key: "quotation", label: "Quotation / Estimate", category: "Sales", isGstStrict: false, defaultPrefix: "QTN", defaultPad: 4, defaultIncludeBranch: false, defaultIncludeDevice: false, separator: "/" },
  { key: "job", label: "Job Card", category: "Sales", isGstStrict: false, defaultPrefix: "JOB", defaultPad: 5, defaultIncludeBranch: false, defaultIncludeDevice: false, separator: "-" },
  { key: "purchase_order", label: "Purchase Order (PO)", category: "Purchase", isGstStrict: false, defaultPrefix: "PO", defaultPad: 4, defaultIncludeBranch: false, defaultIncludeDevice: false, separator: "/" },
  { key: "payment_receipt", label: "Customer Payment Receipt", category: "Accounts", isGstStrict: false, defaultPrefix: "RCP", defaultPad: 4, defaultIncludeBranch: false, defaultIncludeDevice: false, separator: "/" },
  { key: "vendor_payment", label: "Vendor Payment Voucher", category: "Accounts", isGstStrict: false, defaultPrefix: "PV", defaultPad: 4, defaultIncludeBranch: false, defaultIncludeDevice: false, separator: "/" },
  { key: "expense_bill", label: "Expense / Purchase Ref.", category: "Purchase", isGstStrict: false, defaultPrefix: "EXP", defaultPad: 4, defaultIncludeBranch: false, defaultIncludeDevice: false, separator: "/" },
  { key: "voucher", label: "Journal / Contra Voucher", category: "Accounts", isGstStrict: false, defaultPrefix: "VCH", defaultPad: 4, defaultIncludeBranch: false, defaultIncludeDevice: false, separator: "/" },
];

export function createDefaultDocumentSeries(fyCode = getIndianFinancialYear(new Date())): Record<DocumentSeriesKey, DocumentSeriesConfig> {
  const result = {} as Record<DocumentSeriesKey, DocumentSeriesConfig>;
  for (const meta of DOC_SERIES_META) {
    result[meta.key] = {
      prefix: meta.defaultPrefix,
      nextSeq: 1,
      padLength: meta.defaultPad,
      includeBranch: meta.defaultIncludeBranch,
      includeDevice: meta.defaultIncludeDevice,
      separator: meta.separator,
      fyCode,
      autoResetFy: true,
    };
  }
  return result;
}

/**
 * Checks if April 1 Financial Year rollover occurred and resets counter to 1 when autoResetFy is enabled.
 */
export function resolveSeriesForDate(cfg: DocumentSeriesConfig, date: Date = new Date()): DocumentSeriesConfig {
  const currentFy = getIndianFinancialYear(date);
  if (cfg.autoResetFy && cfg.fyCode !== currentFy) {
    return {
      ...cfg,
      fyCode: currentFy,
      nextSeq: 1,
    };
  }
  return cfg;
}

export function previewDocumentNumber(
  cfg: DocumentSeriesConfig,
  branchCode: string,
  deviceCode: string,
  date: Date = new Date(),
): { value: string; length: number; withinGstLimit: boolean; fyCode: string } {
  const resolved = resolveSeriesForDate(cfg, date);
  const formatted = formatDocumentNumber({
    prefix: resolved.prefix,
    branchCode: resolved.includeBranch ? branchCode : undefined,
    deviceCode: resolved.includeDevice ? deviceCode : undefined,
    fyCode: resolved.fyCode,
    sequence: resolved.nextSeq,
    padLength: resolved.padLength,
    separator: resolved.separator,
  });
  return { ...formatted, fyCode: resolved.fyCode };
}

export function getNextNumberFromState(
  state: Pick<LocalState, "documentSeries" | "branchCode" | "device">,
  key: DocumentSeriesKey,
  date: Date = new Date(),
): string {
  const cfg = state.documentSeries[key] ?? createDefaultDocumentSeries()[key];
  return previewDocumentNumber(cfg, state.branchCode, state.device.device_code, date).value;
}

export function advanceSeriesMap(
  series: Record<DocumentSeriesKey, DocumentSeriesConfig>,
  key: DocumentSeriesKey,
  date: Date = new Date(),
): Record<DocumentSeriesKey, DocumentSeriesConfig> {
  const resolved = resolveSeriesForDate(series[key], date);
  return {
    ...series,
    [key]: {
      ...resolved,
      nextSeq: resolved.nextSeq + 1,
    },
  };
}
