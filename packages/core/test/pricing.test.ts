import { describe, expect, it } from "vitest";
import { calculateJobPrice } from "../src/pricing.js";

describe("Pluggable press pricing engine", () => {
  it("calculates offset job price with wastage, plates, impressions, and margin", () => {
    const result = calculateJobPrice({
      jobType: "offset",
      quantity: 1000,
      sheets: 500,
      wastageSheets: 50,
      paperRatePerSheet: 2,
      plateCount: 4,
      ratePerPlate: 150,
      colorSides: "4+0",
      impressionRatePerThousand: 400,
      finishingCost: 300,
      marginPercent: 20,
    });

    expect(result.baseCost).toBe(2220);
    expect(result.marginAmount).toBe(444);
    expect(result.totalPrice).toBe(2664);
    expect(result.unitPrice).toBe(2.66);
  });

  it("calculates flex/banner job price by sq.ft.", () => {
    const result = calculateJobPrice({
      jobType: "flex",
      quantity: 2,
      width: 10,
      height: 4,
      dimensionUnit: "ft",
      ratePerSqFt: 12,
      eyeletCost: 40,
    });

    expect(result.baseCost).toBe(1000);
    expect(result.totalPrice).toBe(1000);
    expect(result.unitPrice).toBe(500);
  });

  it("calculates digital duplex job price", () => {
    const result = calculateJobPrice({
      jobType: "digital",
      quantity: 100,
      sheets: 100,
      duplex: true,
      clickRatePerSide: 5,
      paperRatePerSheet: 3,
    });

    expect(result.baseCost).toBe(1300);
    expect(result.unitPrice).toBe(13);
  });
});
