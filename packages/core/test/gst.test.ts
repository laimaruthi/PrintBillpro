import { describe, expect, it } from "vitest";
import {
  calculateInvoiceTotals,
  calculateLineItemGst,
  computeGstinCheckChar,
  determineSupplyType,
  extractStateCodeFromGstin,
  isValidGstin,
} from "../src/gst.js";

describe("GSTIN validation", () => {
  it("validates a correct GSTIN and rejects a tampered check digit", () => {
    expect(computeGstinCheckChar("27AAPFU0939F1Z")).toBe("V");
    expect(isValidGstin("27AAPFU0939F1ZV")).toBe(true);
    expect(isValidGstin("27aapfu0939f1zv")).toBe(true);
    expect(isValidGstin("27AAPFU0939F1ZW")).toBe(false);
    expect(isValidGstin("99AAPFU0939F1ZV")).toBe(false);
    expect(isValidGstin("INVALID")).toBe(false);
  });

  it("extracts valid state code", () => {
    expect(extractStateCodeFromGstin("27AAPFU0939F1ZV")).toBe("27");
    expect(extractStateCodeFromGstin("99AAPFU0939F1ZV")).toBeNull();
  });
});

describe("GST tax calculations", () => {
  it("splits intra-state tax into CGST and SGST accurately including odd paisa", () => {
    expect(determineSupplyType("27", "27")).toBe("intra_state");
    const line = calculateLineItemGst(
      { hsnSacCode: "4911", quantity: 1, unitPrice: 10.05, gstRatePercent: 18 },
      "intra_state",
    );
    expect(line.taxableAmount).toBe(10.05);
    expect(line.totalTaxAmount).toBe(1.81);
    expect(line.cgstAmount).toBe(0.9);
    expect(line.sgstAmount).toBe(0.91);
    expect(line.igstAmount).toBe(0);
    expect(line.lineTotal).toBe(11.86);
  });

  it("applies IGST for inter-state supplies", () => {
    expect(determineSupplyType("27", "29")).toBe("inter_state");
    const line = calculateLineItemGst(
      { hsnSacCode: "998912", quantity: 1, unitPrice: 1000, gstRatePercent: 18, unit: "JOB" },
      "inter_state",
    );
    expect(line.cgstAmount).toBe(0);
    expect(line.sgstAmount).toBe(0);
    expect(line.igstAmount).toBe(180);
    expect(line.lineTotal).toBe(1180);
  });

  it("aggregates invoice totals, round-off, and HSN summary", () => {
    const result = calculateInvoiceTotals({
      sellerStateCode: "27",
      placeOfSupply: "27",
      applyRoundOff: true,
      items: [
        { hsnSacCode: "4911", quantity: 100, unitPrice: 5.55, discountAmount: 5, gstRatePercent: 12 },
        { hsnSacCode: "4911", quantity: 50, unitPrice: 10, gstRatePercent: 12 },
        { hsnSacCode: "998912", quantity: 1, unitPrice: 200, gstRatePercent: 18, unit: "JOB" },
      ],
    });

    expect(result.supplyType).toBe("intra_state");
    expect(result.taxableAmount).toBe(1250);
    expect(result.cgstAmount).toBe(81);
    expect(result.sgstAmount).toBe(81);
    expect(result.totalTaxAmount).toBe(162);
    expect(result.grandTotal).toBe(1412);
    expect(result.roundOff).toBe(0);
    expect(result.hsnSummary).toHaveLength(2);
    expect(result.hsnSummary[0]?.hsnSacCode).toBe("4911");
    expect(result.hsnSummary[0]?.totalQuantity).toBe(150);
  });
});
