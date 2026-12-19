import { describe, expect, it } from "vitest";
import {
  calculateTds,
  computeBalanceSheet,
  computeProfitAndLoss,
  computeTrialBalance,
  validateBalancedEntry,
  type JournalEntry,
} from "../src/accounting.js";
import { buildEInvoiceJson, buildEWayBillJson } from "../src/einvoice.js";
import { buildTallyXml } from "../src/tally-export.js";

describe("Double-entry accounting engine", () => {
  const entries: JournalEntry[] = [
    {
      id: "e1",
      voucherType: "sales",
      voucherNumber: "HO/P1/2627/0001",
      date: "2026-12-16T00:00:00Z",
      narration: "GST Sales Invoice",
      lines: [
        { accountCode: "1100", accountName: "Accounts Receivable", debit: 11800, credit: 0 },
        { accountCode: "4001", accountName: "Printing & Job Sales", debit: 0, credit: 10000 },
        { accountCode: "2201", accountName: "Output CGST Payable", debit: 0, credit: 900 },
        { accountCode: "2202", accountName: "Output SGST Payable", debit: 0, credit: 900 },
      ],
    },
    {
      id: "e2",
      voucherType: "purchase",
      voucherNumber: "PUR-101",
      date: "2026-12-17T00:00:00Z",
      narration: "Paper Purchase with ITC",
      lines: [
        { accountCode: "5001", accountName: "Paper Purchase", debit: 4000, credit: 0 },
        { accountCode: "1201", accountName: "Input CGST (ITC)", debit: 240, credit: 0 },
        { accountCode: "1202", accountName: "Input SGST (ITC)", debit: 240, credit: 0 },
        { accountCode: "1002", accountName: "Bank Account", debit: 0, credit: 4480 },
      ],
    },
  ];

  it("validates balanced and unbalanced entries", () => {
    expect(validateBalancedEntry(entries[0]!.lines).balanced).toBe(true);
    expect(
      validateBalancedEntry([
        { accountCode: "1001", accountName: "Cash", debit: 500, credit: 0 },
        { accountCode: "4001", accountName: "Sales", debit: 0, credit: 400 },
      ]).balanced,
    ).toBe(false);
  });

  it("balances Trial Balance, Profit & Loss, and Balance Sheet", () => {
    const tb = computeTrialBalance(entries);
    expect(tb.isBalanced).toBe(true);
    expect(tb.totalDebit).toBe(16280);
    expect(tb.totalCredit).toBe(16280);

    const pl = computeProfitAndLoss(tb);
    expect(pl.totalIncome).toBe(10000);
    expect(pl.totalExpense).toBe(4000);
    expect(pl.netProfit).toBe(6000);

    const bs = computeBalanceSheet(tb);
    expect(bs.isBalanced).toBe(true);
    expect(bs.totalAssets).toBe(bs.totalLiabilitiesAndEquity);
  });

  it("calculates TDS sections accurately", () => {
    const tds = calculateTds(50000, "194J");
    expect(tds.ratePercent).toBe(10);
    expect(tds.tdsAmount).toBe(5000);
    expect(tds.netPayable).toBe(45000);
  });

  it("exports valid TallyPrime XML and NIC E-Invoice v1.1 JSON", () => {
    const xml = buildTallyXml("Shree Printworks Pvt. Ltd.", entries);
    expect(xml).toContain("<ENVELOPE>");
    expect(xml).toContain("<VOUCHERTYPENAME>Sales</VOUCHERTYPENAME>");
    expect(xml).toContain("<ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>");

    const einv = buildEInvoiceJson({
      sellerGstin: "27AAPFU0939F1ZV",
      sellerLegalName: "Shree Printworks Pvt. Ltd.",
      sellerStateCode: "27",
      buyerGstin: "27AAPFU0939F1ZV",
      buyerLegalName: "Apex Pharma",
      buyerStateCode: "27",
      invoiceNumber: "HO/P1/2627/0001",
      invoiceDateIso: "2026-12-16T00:00:00Z",
      taxableAmount: 10000,
      cgstAmount: 900,
      sgstAmount: 900,
      igstAmount: 0,
      totalAmount: 11800,
      items: [
        {
          description: "Catalogs",
          hsnSacCode: "4911",
          quantity: 1000,
          unit: "PCS",
          unitPrice: 10,
          taxableAmount: 10000,
          gstRatePercent: 18,
          cgstAmount: 900,
          sgstAmount: 900,
          igstAmount: 0,
          lineTotal: 11800,
        },
      ],
    });
    expect(einv.Version).toBe("1.1");
    expect(einv.ValDtls.TotInvVal).toBe(11800);

    const ewb = buildEWayBillJson({
      fromGstin: "27AAPFU0939F1ZV",
      fromTrdName: "Shree Printworks Pvt. Ltd.",
      fromStateCode: 27,
      toGstin: "27AAPFU0939F1ZV",
      toTrdName: "Apex Pharma",
      toStateCode: 27,
      docNo: "HO/P1/2627/0001",
      docDateIso: "2026-12-16T00:00:00Z",
      totalValue: 55000,
      cgstValue: 3300,
      sgstValue: 3300,
      igstValue: 0,
      items: [
        {
          productName: "Catalogs",
          hsnCode: "4911",
          quantity: 5000,
          qtyUnit: "PCS",
          taxableAmount: 55000,
          gstRatePercent: 12,
        },
      ],
    });
    expect(ewb.billLists[0]?.docNo).toBe("HO/P1/2627/0001");
    expect(ewb.billLists[0]?.itemList[0]?.hsnCode).toBe(4911);
  });
});
