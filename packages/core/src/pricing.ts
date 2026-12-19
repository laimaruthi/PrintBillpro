import { round2, sumMoney } from "./money.js";

export type PrintJobType = "offset" | "digital" | "flex" | "packaging" | "custom";

export interface PricingBreakdownLine {
  label: string;
  amount: number;
}

export interface JobPricingResult {
  jobType: PrintJobType;
  quantity: number;
  baseCost: number;
  marginAmount: number;
  totalPrice: number;
  unitPrice: number;
  breakdown: PricingBreakdownLine[];
}

export interface OffsetJobSpec {
  jobType: "offset";
  quantity: number;
  sheets: number;
  wastageSheets: number;
  paperRatePerSheet: number;
  plateCount: number;
  ratePerPlate: number;
  colorSides: "1+0" | "1+1" | "2+0" | "2+2" | "4+0" | "4+4";
  impressionRatePerThousand: number;
  finishingCost?: number;
  marginPercent?: number;
}

export interface DigitalJobSpec {
  jobType: "digital";
  quantity: number;
  sheets: number;
  duplex: boolean;
  clickRatePerSide: number;
  paperRatePerSheet: number;
  finishingCost?: number;
  marginPercent?: number;
}

export interface FlexJobSpec {
  jobType: "flex";
  quantity: number;
  width: number;
  height: number;
  dimensionUnit: "ft" | "in";
  ratePerSqFt: number;
  eyeletCost?: number;
  framingCost?: number;
  designCost?: number;
  marginPercent?: number;
}

export interface PackagingJobSpec {
  jobType: "packaging";
  quantity: number;
  dieSetupCost: number;
  screenOrPlateCost: number;
  unitMaterialCost: number;
  unitConversionCost: number;
  finishingCost?: number;
  marginPercent?: number;
}

export interface CustomJobSpec {
  jobType: "custom";
  quantity: number;
  unitRate: number;
  setupCost?: number;
  marginPercent?: number;
}

export type PrintJobSpec =
  | OffsetJobSpec
  | DigitalJobSpec
  | FlexJobSpec
  | PackagingJobSpec
  | CustomJobSpec;

function applyMargin(
  jobType: PrintJobType,
  quantity: number,
  breakdown: PricingBreakdownLine[],
  marginPercent = 0,
): JobPricingResult {
  if (quantity <= 0) {
    throw new Error("Job quantity must be greater than zero.");
  }
  if (marginPercent < 0) {
    throw new Error("Margin percent cannot be negative.");
  }

  const baseCost = sumMoney(breakdown.map((b) => b.amount));
  const marginAmount = round2((baseCost * marginPercent) / 100);
  const totalPrice = sumMoney([baseCost, marginAmount]);
  const unitPrice = round2(totalPrice / quantity);

  return {
    jobType,
    quantity,
    baseCost,
    marginAmount,
    totalPrice,
    unitPrice,
    breakdown,
  };
}

export function calculateOffsetJobPrice(spec: OffsetJobSpec): JobPricingResult {
  const totalSheets = spec.sheets + spec.wastageSheets;
  const sidesMultiplier = spec.colorSides.endsWith("+0") ? 1 : 2;
  const impressions = totalSheets * sidesMultiplier;

  const paperCost = round2(totalSheets * spec.paperRatePerSheet);
  const plateCost = round2(spec.plateCount * spec.ratePerPlate);
  const printingCost = round2((impressions / 1000) * spec.impressionRatePerThousand);
  const finishingCost = round2(spec.finishingCost ?? 0);

  const breakdown: PricingBreakdownLine[] = [
    { label: `Paper (${totalSheets} sheets incl. wastage)`, amount: paperCost },
    { label: `Plates (${spec.plateCount})`, amount: plateCost },
    { label: `Printing (${impressions} impressions, ${spec.colorSides})`, amount: printingCost },
  ];
  if (finishingCost > 0) {
    breakdown.push({ label: "Finishing & Binding", amount: finishingCost });
  }

  return applyMargin("offset", spec.quantity, breakdown, spec.marginPercent);
}

export function calculateDigitalJobPrice(spec: DigitalJobSpec): JobPricingResult {
  const sides = spec.duplex ? 2 : 1;
  const clickCost = round2(spec.sheets * sides * spec.clickRatePerSide);
  const paperCost = round2(spec.sheets * spec.paperRatePerSheet);
  const finishingCost = round2(spec.finishingCost ?? 0);

  const breakdown: PricingBreakdownLine[] = [
    { label: `Print clicks (${spec.sheets} × ${sides} sides)`, amount: clickCost },
    { label: `Media / Paper (${spec.sheets} sheets)`, amount: paperCost },
  ];
  if (finishingCost > 0) {
    breakdown.push({ label: "Finishing", amount: finishingCost });
  }

  return applyMargin("digital", spec.quantity, breakdown, spec.marginPercent);
}

export function calculateFlexJobPrice(spec: FlexJobSpec): JobPricingResult {
  const divisor = spec.dimensionUnit === "in" ? 144 : 1;
  const areaPerPieceSqFt = round2((spec.width * spec.height) / divisor);
  const totalAreaSqFt = round2(areaPerPieceSqFt * spec.quantity);

  const mediaCost = round2(totalAreaSqFt * spec.ratePerSqFt);
  const eyeletCost = round2(spec.eyeletCost ?? 0);
  const framingCost = round2(spec.framingCost ?? 0);
  const designCost = round2(spec.designCost ?? 0);

  const breakdown: PricingBreakdownLine[] = [
    { label: `Flex Print (${totalAreaSqFt} sq.ft.)`, amount: mediaCost },
  ];
  if (eyeletCost > 0) breakdown.push({ label: "Eyelets & Pasting", amount: eyeletCost });
  if (framingCost > 0) breakdown.push({ label: "Framing", amount: framingCost });
  if (designCost > 0) breakdown.push({ label: "Design Charges", amount: designCost });

  return applyMargin("flex", spec.quantity, breakdown, spec.marginPercent);
}

export function calculatePackagingJobPrice(spec: PackagingJobSpec): JobPricingResult {
  const materialCost = round2(spec.quantity * spec.unitMaterialCost);
  const conversionCost = round2(spec.quantity * spec.unitConversionCost);
  const finishingCost = round2(spec.finishingCost ?? 0);

  const breakdown: PricingBreakdownLine[] = [
    { label: "Die Setup", amount: round2(spec.dieSetupCost) },
    { label: "Screen / Plate Setup", amount: round2(spec.screenOrPlateCost) },
    { label: `Material (${spec.quantity} units)`, amount: materialCost },
    { label: `Conversion / Printing (${spec.quantity} units)`, amount: conversionCost },
  ];
  if (finishingCost > 0) {
    breakdown.push({ label: "Finishing", amount: finishingCost });
  }

  return applyMargin("packaging", spec.quantity, breakdown, spec.marginPercent);
}

export function calculateCustomJobPrice(spec: CustomJobSpec): JobPricingResult {
  const breakdown: PricingBreakdownLine[] = [
    { label: `Custom (${spec.quantity} × ${spec.unitRate})`, amount: round2(spec.quantity * spec.unitRate) },
  ];
  const setupCost = round2(spec.setupCost ?? 0);
  if (setupCost > 0) {
    breakdown.push({ label: "Setup Charges", amount: setupCost });
  }

  return applyMargin("custom", spec.quantity, breakdown, spec.marginPercent);
}

export function calculateJobPrice(spec: PrintJobSpec): JobPricingResult {
  switch (spec.jobType) {
    case "offset":
      return calculateOffsetJobPrice(spec);
    case "digital":
      return calculateDigitalJobPrice(spec);
    case "flex":
      return calculateFlexJobPrice(spec);
    case "packaging":
      return calculatePackagingJobPrice(spec);
    case "custom":
      return calculateCustomJobPrice(spec);
  }
}
