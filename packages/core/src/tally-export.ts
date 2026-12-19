import type { JournalEntry } from "./accounting.js";

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function toTallyDate(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "20260401";
  const y = String(d.getUTCFullYear());
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}${m}${day}`;
}

function tallyVoucherType(vType: JournalEntry["voucherType"]): string {
  switch (vType) {
    case "sales":
      return "Sales";
    case "purchase":
      return "Purchase";
    case "receipt":
      return "Receipt";
    case "payment":
      return "Payment";
    case "contra":
      return "Contra";
    default:
      return "Journal";
  }
}

/**
 * Generates TallyPrime-compatible XML (`<ENVELOPE>`) containing all balanced
 * vouchers so a CA can import them directly into Tally via Gateway > Import Data.
 */
export function buildTallyXml(companyName: string, entries: readonly JournalEntry[]): string {
  const vouchersXml = entries
    .map((entry) => {
      const vchType = tallyVoucherType(entry.voucherType);
      const tDate = toTallyDate(entry.date);
      const ledgerEntries = entry.lines
        .map((line) => {
          const isDebit = line.debit > 0;
          const amount = isDebit ? -line.debit : line.credit;
          return `          <ALLLEDGERENTRIES.LIST>
            <LEDGERNAME>${escapeXml(line.accountName)}</LEDGERNAME>
            <ISDEEMEDPOSITIVE>${isDebit ? "Yes" : "No"}</ISDEEMEDPOSITIVE>
            <AMOUNT>${amount.toFixed(2)}</AMOUNT>
          </ALLLEDGERENTRIES.LIST>`;
        })
        .join("\n");

      return `        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <VOUCHER VCHTYPE="${escapeXml(vchType)}" ACTION="Create">
            <DATE>${tDate}</DATE>
            <VOUCHERTYPENAME>${escapeXml(vchType)}</VOUCHERTYPENAME>
            <VOUCHERNUMBER>${escapeXml(entry.voucherNumber)}</VOUCHERNUMBER>
            <NARRATION>${escapeXml(entry.narration)}</NARRATION>
${ledgerEntries}
          </VOUCHER>
        </TALLYMESSAGE>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>Vouchers</REPORTNAME>
        <STATICVARIABLES>
          <SVCURRENTCOMPANY>${escapeXml(companyName)}</SVCURRENTCOMPANY>
        </STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>
${vouchersXml}
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;
}
