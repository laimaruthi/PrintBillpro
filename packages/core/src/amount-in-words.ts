const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];

const TENS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

function twoDigitsToWords(n: number): string {
  if (n === 0) return "";
  if (n < 20) return ONES[n]!;
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  return ones === 0 ? TENS[tens]! : `${TENS[tens]!} ${ONES[ones]!}`;
}

function threeDigitsToWords(n: number): string {
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];
  if (hundreds > 0) parts.push(`${ONES[hundreds]!} Hundred`);
  if (rest > 0) parts.push(twoDigitsToWords(rest));
  return parts.join(" ");
}

function integerToIndianWords(num: number): string {
  if (num === 0) return "Zero";

  const crore = Math.floor(num / 10_000_000);
  let rem = num % 10_000_000;
  const lakh = Math.floor(rem / 100_000);
  rem %= 100_000;
  const thousand = Math.floor(rem / 1_000);
  rem %= 1_000;

  const parts: string[] = [];
  if (crore > 0) parts.push(`${integerToIndianWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (rem > 0) parts.push(threeDigitsToWords(rem));

  return parts.join(" ");
}

/**
 * Formats an INR amount in words using the Indian numbering system
 * (Crore / Lakh / Thousand / Hundred) for GST invoices.
 */
export function amountInWordsInr(amount: number): string {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error(`Invalid amount for words conversion: ${amount}`);
  }
  const roundedPaise = Math.round((amount + Number.EPSILON) * 100);
  const rupees = Math.floor(roundedPaise / 100);
  const paise = roundedPaise % 100;

  const rupeePart = `Rupees ${integerToIndianWords(rupees)}`;
  if (paise === 0) {
    return `${rupeePart} Only`;
  }
  return `${rupeePart} and ${twoDigitsToWords(paise)} Paise Only`;
}
