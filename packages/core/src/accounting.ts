import { round2, sumMoney } from "./money.js";

export type AccountType = "asset" | "liability" | "equity" | "income" | "expense";

export interface LedgerAccount {
  code: string;
  name: string;
  type: AccountType;
  normalSide: "debit" | "credit";
}

export const DEFAULT_CHART_OF_ACCOUNTS: readonly LedgerAccount[] = [
  { code: "1001", name: "Cash in Hand", type: "asset", normalSide: "debit" },
  { code: "1002", name: "Bank Account", type: "asset", normalSide: "debit" },
  { code: "1100", name: "Accounts Receivable (Sundry Debtors)", type: "asset", normalSide: "debit" },
  { code: "1201", name: "Input CGST (ITC)", type: "asset", normalSide: "debit" },
  { code: "1202", name: "Input SGST (ITC)", type: "asset", normalSide: "debit" },
  { code: "1203", name: "Input IGST (ITC)", type: "asset", normalSide: "debit" },
  { code: "1300", name: "Raw Material Inventory", type: "asset", normalSide: "debit" },
  { code: "2100", name: "Accounts Payable (Sundry Creditors)", type: "liability", normalSide: "credit" },
  { code: "2201", name: "Output CGST Payable", type: "liability", normalSide: "credit" },
  { code: "2202", name: "Output SGST Payable", type: "liability", normalSide: "credit" },
  { code: "2203", name: "Output IGST Payable", type: "liability", normalSide: "credit" },
  { code: "2300", name: "TDS Payable", type: "liability", normalSide: "credit" },
  { code: "2310", name: "PF / Statutory Payable", type: "liability", normalSide: "credit" },
  { code: "3000", name: "Owner Capital & Retained Earnings", type: "equity", normalSide: "credit" },
  { code: "4001", name: "Printing & Job Sales", type: "income", normalSide: "credit" },
  { code: "4099", name: "Sales Returns / Credit Notes", type: "income", normalSide: "debit" },
  { code: "5001", name: "Paper & Raw Material Purchase", type: "expense", normalSide: "debit" },
  { code: "5002", name: "Ink & CTP Plates", type: "expense", normalSide: "debit" },
  { code: "5003", name: "Outsource Finishing & Binding", type: "expense", normalSide: "debit" },
  { code: "5004", name: "Electricity & Utilities", type: "expense", normalSide: "debit" },
  { code: "5005", name: "Machine Maintenance", type: "expense", normalSide: "debit" },
  { code: "5006", name: "Salaries & Wages", type: "expense", normalSide: "debit" },
  { code: "5099", name: "Other Operating Expenses", type: "expense", normalSide: "debit" },
];

export type VoucherType = "sales" | "purchase" | "receipt" | "payment" | "journal" | "contra" | "payroll";

export interface JournalLine {
  accountCode: string;
  accountName: string;
  debit: number;
  credit: number;
}

export interface JournalEntry {
  id: string;
  voucherType: VoucherType;
  voucherNumber: string;
  date: string;
  narration: string;
  lines: JournalLine[];
  reconciled?: boolean;
}

export function validateBalancedEntry(lines: readonly JournalLine[]): {
  balanced: boolean;
  totalDebit: number;
  totalCredit: number;
  difference: number;
} {
  const totalDebit = sumMoney(lines.map((l) => l.debit));
  const totalCredit = sumMoney(lines.map((l) => l.credit));
  const difference = round2(totalDebit - totalCredit);
  return {
    balanced: lines.length >= 2 && totalDebit > 0 && Math.abs(difference) < 0.01,
    totalDebit,
    totalCredit,
    difference,
  };
}

export interface TrialBalanceRow {
  accountCode: string;
  accountName: string;
  type: AccountType;
  totalDebit: number;
  totalCredit: number;
  netDebit: number;
  netCredit: number;
}

export interface TrialBalanceReport {
  rows: TrialBalanceRow[];
  totalDebit: number;
  totalCredit: number;
  isBalanced: boolean;
}

export function computeTrialBalance(
  entries: readonly JournalEntry[],
  accounts: readonly LedgerAccount[] = DEFAULT_CHART_OF_ACCOUNTS,
): TrialBalanceReport {
  const accountMap = new Map(accounts.map((a) => [a.code, a]));
  const totals = new Map<string, { name: string; type: AccountType; debit: number; credit: number }>();

  for (const entry of entries) {
    for (const line of entry.lines) {
      const meta = accountMap.get(line.accountCode);
      const existing = totals.get(line.accountCode);
      if (existing) {
        existing.debit = sumMoney([existing.debit, line.debit]);
        existing.credit = sumMoney([existing.credit, line.credit]);
      } else {
        totals.set(line.accountCode, {
          name: meta?.name ?? line.accountName,
          type: meta?.type ?? "expense",
          debit: round2(line.debit),
          credit: round2(line.credit),
        });
      }
    }
  }

  const rows: TrialBalanceRow[] = Array.from(totals.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([code, t]) => {
      const diff = round2(t.debit - t.credit);
      return {
        accountCode: code,
        accountName: t.name,
        type: t.type,
        totalDebit: t.debit,
        totalCredit: t.credit,
        netDebit: diff > 0 ? diff : 0,
        netCredit: diff < 0 ? Math.abs(diff) : 0,
      };
    });

  const totalDebit = sumMoney(rows.map((r) => r.netDebit));
  const totalCredit = sumMoney(rows.map((r) => r.netCredit));

  return {
    rows,
    totalDebit,
    totalCredit,
    isBalanced: Math.abs(round2(totalDebit - totalCredit)) < 0.02,
  };
}

export interface ProfitAndLossReport {
  totalIncome: number;
  totalExpense: number;
  netProfit: number;
  incomeRows: TrialBalanceRow[];
  expenseRows: TrialBalanceRow[];
}

export function computeProfitAndLoss(tb: TrialBalanceReport): ProfitAndLossReport {
  const incomeRows = tb.rows.filter((r) => r.type === "income");
  const expenseRows = tb.rows.filter((r) => r.type === "expense");
  const totalIncome = sumMoney(incomeRows.map((r) => r.netCredit - r.netDebit));
  const totalExpense = sumMoney(expenseRows.map((r) => r.netDebit - r.netCredit));
  return {
    totalIncome,
    totalExpense,
    netProfit: round2(totalIncome - totalExpense),
    incomeRows,
    expenseRows,
  };
}

export interface BalanceSheetReport {
  assets: TrialBalanceRow[];
  liabilities: TrialBalanceRow[];
  equity: TrialBalanceRow[];
  currentPeriodProfit: number;
  totalAssets: number;
  totalLiabilitiesAndEquity: number;
  isBalanced: boolean;
}

export function computeBalanceSheet(tb: TrialBalanceReport): BalanceSheetReport {
  const pl = computeProfitAndLoss(tb);
  const assets = tb.rows.filter((r) => r.type === "asset");
  const liabilities = tb.rows.filter((r) => r.type === "liability");
  const equity = tb.rows.filter((r) => r.type === "equity");

  const totalAssets = sumMoney(assets.map((r) => r.netDebit - r.netCredit));
  const totalLiabilities = sumMoney(liabilities.map((r) => r.netCredit - r.netDebit));
  const totalEquity = sumMoney(equity.map((r) => r.netCredit - r.netDebit));
  const totalLiabilitiesAndEquity = sumMoney([totalLiabilities, totalEquity, pl.netProfit]);

  return {
    assets,
    liabilities,
    equity,
    currentPeriodProfit: pl.netProfit,
    totalAssets,
    totalLiabilitiesAndEquity,
    isBalanced: Math.abs(round2(totalAssets - totalLiabilitiesAndEquity)) < 0.05,
  };
}

export type TdsSection = "194C_IND" | "194C_COMP" | "194J" | "194I" | "194H";

export const TDS_SECTIONS: Record<TdsSection, { label: string; ratePercent: number }> = {
  "194C_IND": { label: "194C — Contractor (Individual/HUF)", ratePercent: 1 },
  "194C_COMP": { label: "194C — Contractor (Company/Firm)", ratePercent: 2 },
  "194J": { label: "194J — Professional / Design Fees", ratePercent: 10 },
  "194I": { label: "194I — Rent (Machinery / Premises)", ratePercent: 10 },
  "194H": { label: "194H — Commission / Brokerage", ratePercent: 5 },
};

export function calculateTds(grossAmount: number, section: TdsSection): {
  section: TdsSection;
  ratePercent: number;
  tdsAmount: number;
  netPayable: number;
} {
  const ratePercent = TDS_SECTIONS[section].ratePercent;
  const tdsAmount = round2((Math.max(0, grossAmount) * ratePercent) / 100);
  const netPayable = round2(Math.max(0, grossAmount) - tdsAmount);
  return { section, ratePercent, tdsAmount, netPayable };
}
