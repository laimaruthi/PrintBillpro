import { describe, expect, it } from "vitest";
import {
  formatInvoiceNumber,
  formatJobNumber,
  getIndianFinancialYear,
} from "../src/financial-year.js";

describe("Indian financial year & numbering", () => {
  it("computes April–March financial year accurately", () => {
    expect(getIndianFinancialYear(new Date("2026-03-31T00:00:00Z"))).toBe("25-26");
    expect(getIndianFinancialYear(new Date("2026-04-01T00:00:00Z"))).toBe("26-27");
    expect(getIndianFinancialYear(new Date("2026-12-18T00:00:00Z"))).toBe("26-27");
  });

  it("formats offline-safe GST invoice numbers within 16 characters", () => {
    const num = formatInvoiceNumber({
      branchCode: "HO",
      deviceCode: "P1",
      fyCode: "26-27",
      sequence: 42,
      padLength: 5,
    });
    expect(num).toBe("HO/P1/2627/00042");
    expect(num.length).toBeLessThanOrEqual(16);
  });

  it("throws if invoice number exceeds 16 characters", () => {
    expect(() =>
      formatInvoiceNumber({
        branchCode: "HO",
        deviceCode: "P1",
        fyCode: "26-27",
        sequence: 123456,
        padLength: 6,
      }),
    ).toThrow(/16-character/);
  });

  it("formats job card number", () => {
    expect(formatJobNumber("26-27", 7)).toBe("JOB-2627-00007");
  });
});
