/**
 * Rounds a numeric value to 2 decimal places using half-away-from-zero semantics
 * to avoid floating-point drift in INR/paise billing calculations.
 */
export function round2(value: number): number {
  if (!Number.isFinite(value)) {
    throw new Error(`Invalid monetary value: ${value}`);
  }
  const sign = value < 0 ? -1 : 1;
  return (sign * Math.round((Math.abs(value) + Number.EPSILON) * 100)) / 100;
}

/**
 * Converts rupees to integer paise.
 */
export function toPaise(rupees: number): number {
  return Math.round((rupees + Math.sign(rupees) * Number.EPSILON) * 100);
}

/**
 * Converts integer paise back to rupees rounded to 2 decimals.
 */
export function fromPaise(paise: number): number {
  return round2(paise / 100);
}

/**
 * Sums an array of monetary values safely in integer paise.
 */
export function sumMoney(values: readonly number[]): number {
  let totalPaise = 0;
  for (const v of values) {
    totalPaise += toPaise(v);
  }
  return fromPaise(totalPaise);
}

/**
 * Rounds a grand total to the nearest whole rupee and returns both values.
 */
export function roundToNearestRupee(amount: number): { roundedTotal: number; roundOff: number } {
  const exactPaise = toPaise(amount);
  const roundedTotal = Math.round(exactPaise / 100);
  const roundOff = fromPaise(roundedTotal * 100 - exactPaise);
  return { roundedTotal, roundOff };
}
