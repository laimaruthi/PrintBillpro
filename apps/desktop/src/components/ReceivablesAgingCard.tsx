import { useMemo } from "react";
import { Download, MessageCircle } from "lucide-react";
import { downloadCsv } from "../store/csv";
import { formatInr } from "../store/format";
import type { LocalState } from "../store/types";

interface AgingRow {
  customerId: string;
  customerName: string;
  phone: string | null;
  b0_30: number;
  b31_60: number;
  b61_90: number;
  b90p: number;
  total: number;
  maxDays: number;
}

interface ReceivablesAgingCardProps {
  state: LocalState;
}

function daysBetween(fromIso: string, todayMs: number): number {
  const ts = Date.parse(fromIso.slice(0, 10));
  if (!Number.isFinite(ts)) return 0;
  return Math.max(0, Math.floor((todayMs - ts) / 86_400_000));
}

export function ReceivablesAgingCard({ state }: ReceivablesAgingCardProps) {
  const { rows, totals } = useMemo(() => {
    const todayMs = Date.now();
    const result: AgingRow[] = [];

    for (const cust of state.customers) {
      if (cust.is_deleted) continue;

      const invoices = state.invoices
        .filter(
          (inv) =>
            !inv.is_deleted &&
            inv.status === "finalized" &&
            inv.customer_id === cust.id &&
            inv.doc_type !== "delivery_challan" &&
            inv.doc_type !== "credit_note" &&
            !state.invoiceExtras[inv.id]?.is_proforma,
        )
        .slice()
        .sort((a, b) => a.invoice_date.localeCompare(b.invoice_date));

      const creditNotes = state.invoices
        .filter(
          (inv) =>
            !inv.is_deleted &&
            inv.status === "finalized" &&
            inv.customer_id === cust.id &&
            inv.doc_type === "credit_note",
        )
        .reduce((s, inv) => s + inv.total_amount, 0);

      let paymentPool =
        state.payments
          .filter((p) => !p.is_deleted && p.customer_id === cust.id)
          .reduce((s, p) => s + p.amount, 0) + creditNotes;

      let b0_30 = 0;
      let b31_60 = 0;
      let b61_90 = 0;
      let b90p = 0;
      let maxDays = 0;

      // Apply payments FIFO against opening balance first, then oldest invoices
      const openBal = Math.max(0, cust.opening_balance);
      if (openBal > 0) {
        const covered = Math.min(paymentPool, openBal);
        paymentPool -= covered;
        const remOpen = openBal - covered;
        if (remOpen > 0.01) {
          b90p += remOpen;
          maxDays = Math.max(maxDays, 91);
        }
      }

      for (const inv of invoices) {
        const covered = Math.min(paymentPool, inv.total_amount);
        paymentPool -= covered;
        const rem = Math.round((inv.total_amount - covered) * 100) / 100;
        if (rem <= 0.01) continue;
        const age = daysBetween(inv.invoice_date, todayMs);
        maxDays = Math.max(maxDays, age);
        if (age <= 30) b0_30 += rem;
        else if (age <= 60) b31_60 += rem;
        else if (age <= 90) b61_90 += rem;
        else b90p += rem;
      }

      const total = Math.round((b0_30 + b31_60 + b61_90 + b90p) * 100) / 100;
      if (total > 0.01) {
        result.push({
          customerId: cust.id,
          customerName: cust.name,
          phone: cust.phone,
          b0_30,
          b31_60,
          b61_90,
          b90p,
          total,
          maxDays,
        });
      }
    }

    result.sort((a, b) => b.total - a.total);

    const sumTotals = result.reduce(
      (acc, r) => ({
        b0_30: acc.b0_30 + r.b0_30,
        b31_60: acc.b31_60 + r.b31_60,
        b61_90: acc.b61_90 + r.b61_90,
        b90p: acc.b90p + r.b90p,
        total: acc.total + r.total,
      }),
      { b0_30: 0, b31_60: 0, b61_90: 0, b90p: 0, total: 0 },
    );

    return { rows: result, totals: sumTotals };
  }, [state.customers, state.invoices, state.payments, state.invoiceExtras]);

  function handleExportCsv() {
    downloadCsv(
      `receivables-aging-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Customer", "Phone", "0-30 Days", "31-60 Days", "61-90 Days", "90+ Days", "Total Due"],
      rows.map((r) => [
        r.customerName,
        r.phone ?? "",
        r.b0_30.toFixed(2),
        r.b31_60.toFixed(2),
        r.b61_90.toFixed(2),
        r.b90p.toFixed(2),
        r.total.toFixed(2),
      ]),
    );
  }

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h2>Receivables Aging Report (0–30 / 31–60 / 61–90 / 90+ Days)</h2>
          <div style={{ fontSize: 12.5, color: "var(--text-subtle)", marginTop: 2 }}>
            FIFO matched against oldest unpaid invoices &amp; opening balances for quick collection follow-ups.
          </div>
        </div>
        <button type="button" className="btn btn-sm" onClick={handleExportCsv} disabled={rows.length === 0}>
          <Download size={14} /> Export Aging CSV
        </button>
      </div>

      <div className="aging-bucket-grid">
        <div className="aging-bucket ok">
          <span>0–30 Days (Current)</span>
          <strong>{formatInr(totals.b0_30)}</strong>
        </div>
        <div className="aging-bucket warn">
          <span>31–60 Days</span>
          <strong>{formatInr(totals.b31_60)}</strong>
        </div>
        <div className="aging-bucket orange">
          <span>61–90 Days</span>
          <strong>{formatInr(totals.b61_90)}</strong>
        </div>
        <div className="aging-bucket danger">
          <span>90+ Days Overdue</span>
          <strong>{formatInr(totals.b90p)}</strong>
        </div>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Customer</th>
              <th className="num">0–30 d</th>
              <th className="num">31–60 d</th>
              <th className="num">61–90 d</th>
              <th className="num">90+ d</th>
              <th className="num">Total Due</th>
              <th>Follow-up</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="empty-state">
                  All receivables are settled — zero overdue balances!
                </td>
              </tr>
            ) : (
              rows.map((r) => {
                const digits = (r.phone ?? "").replace(/\D/g, "");
                const waNumber = digits.length === 10 ? `91${digits}` : digits;
                const msg = `Namaste ${r.customerName}, gentle reminder from ${state.company.legal_name}: total pending balance is ${formatInr(r.total)}${r.b90p > 0 ? ` (incl. ${formatInr(r.b90p)} over 90 days)` : ""}. Kindly clear at the earliest. Thank you!`;
                return (
                  <tr key={r.customerId}>
                    <td>
                      <strong>{r.customerName}</strong>
                      <div style={{ fontSize: 11.5, color: "var(--text-subtle)" }}>
                        Oldest unpaid: {r.maxDays} day{r.maxDays === 1 ? "" : "s"}
                      </div>
                    </td>
                    <td className="num">{r.b0_30 > 0 ? formatInr(r.b0_30) : "—"}</td>
                    <td className="num" style={{ color: r.b31_60 > 0 ? "#b45309" : undefined }}>
                      {r.b31_60 > 0 ? formatInr(r.b31_60) : "—"}
                    </td>
                    <td className="num" style={{ color: r.b61_90 > 0 ? "#c2410c" : undefined }}>
                      {r.b61_90 > 0 ? formatInr(r.b61_90) : "—"}
                    </td>
                    <td className="num" style={{ color: r.b90p > 0 ? "var(--danger)" : undefined, fontWeight: r.b90p > 0 ? 700 : 400 }}>
                      {r.b90p > 0 ? formatInr(r.b90p) : "—"}
                    </td>
                    <td className="num"><strong>{formatInr(r.total)}</strong></td>
                    <td>
                      {waNumber ? (
                        <a
                          className="btn btn-sm btn-primary"
                          href={`https://wa.me/${waNumber}?text=${encodeURIComponent(msg)}`}
                          target="_blank"
                          rel="noreferrer"
                          style={{ textDecoration: "none" }}
                        >
                          <MessageCircle size={13} /> WhatsApp
                        </a>
                      ) : (
                        <span className="badge badge-slate">No phone</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
