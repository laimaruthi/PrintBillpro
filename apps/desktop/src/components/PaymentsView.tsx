import { useEffect, useState } from "react";
import { amountInWordsInr } from "@press-billing/core";
import type { Payment } from "@press-billing/schema";
import { Copy, Download, MessageCircle, Pencil, Plus, Printer, Trash2, X } from "lucide-react";
import { ConfirmDialog, type ConfirmDialogData } from "./ConfirmDialog";
import { ReceivablesAgingCard } from "./ReceivablesAgingCard";
import { SearchInput } from "./SearchInput";
import { getPageSlice, loadSavedPageSize, TablePagination } from "./TablePagination";
import { downloadCsv } from "../store/csv";
import { formatDate, formatInr, newUuid } from "../store/format";
import { getCustomerAdvanceAvailable } from "../store/helpers";
import { tr } from "../store/i18n";
import { DEMO_IDS } from "../store/seed";
import type { ChequeStatus, LocalState } from "../store/types";

interface PaymentsViewProps {
  state: LocalState;
  onAddPayment: (payment: Payment, invoiceId: string | null) => void;
  onUpdatePayment: (payment: Payment) => void;
  onDeletePayment: (paymentId: string) => void;
  onUpdateChequeStatus: (paymentId: string, status: ChequeStatus) => void;
}

export function PaymentsView({
  state,
  onAddPayment,
  onUpdatePayment,
  onDeletePayment,
  onUpdateChequeStatus,
}: PaymentsViewProps) {
  const [showModal, setShowModal] = useState(false);
  const [editingPayment, setEditingPayment] = useState<Payment | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogData | null>(null);
  const [receiptPayment, setReceiptPayment] = useState<Payment | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(() => loadSavedPageSize(50));
  const [sortBy, setSortBy] = useState<"date" | "customer" | "amount">("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  function togglePaySort(col: "date" | "customer" | "amount") {
    if (sortBy === col) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortBy(col); setSortDir(col === "customer" ? "asc" : "desc"); }
  }
  const sortArrow = (col: "date" | "customer" | "amount") =>
    sortBy === col ? (sortDir === "asc" ? " ▲" : " ▼") : "";

  useEffect(() => {
    setPage(1);
  }, [searchQuery, dateFrom, dateTo, pageSize]);
  const [reminderTemplate, setReminderTemplate] = useState(
    "Namaste {customer}, gentle reminder from {company}: your pending balance is {due}. Please pay via UPI: {upi}. Thank you!",
  );
  const [copiedAll, setCopiedAll] = useState(false);
  const [customerId, setCustomerId] = useState(state.customers[0]?.id ?? "");
  const [paymentKind, setPaymentKind] = useState<Payment["payment_kind"]>("advance");
  const [jobId, setJobId] = useState("");
  const [invoiceId, setInvoiceId] = useState("");
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState<Payment["mode"]>("upi");
  const [splitMode, setSplitMode] = useState(false);
  const [splitRows, setSplitRows] = useState<{ id: string; mode: Payment["mode"]; amount: string; ref: string }[]>([
    { id: newUuid(), mode: "upi", amount: "", ref: "" },
    { id: newUuid(), mode: "cash", amount: "", ref: "" },
  ]);
  const [referenceNo, setReferenceNo] = useState("");
  const [notes, setNotes] = useState("");

  const customerMap = new Map(state.customers.map((c) => [c.id, c]));
  const customerInvoices = state.invoices.filter(
    (inv) => !inv.is_deleted && inv.status === "finalized" && inv.customer_id === customerId,
  );
  const customerJobs = state.jobs.filter(
    (job) => !job.is_deleted && job.customer_id === customerId,
  );

  function openAddPayment() {
    setEditingPayment(null);
    setAmount("");
    setReferenceNo("");
    setNotes("");
    setJobId("");
    setInvoiceId("");
    setPaymentKind("advance");
    setMode("upi");
    setSplitMode(false);
    setSplitRows([
      { id: newUuid(), mode: "upi", amount: "", ref: "" },
      { id: newUuid(), mode: "cash", amount: "", ref: "" },
    ]);
    setShowModal(true);
  }

  function openEditPayment(p: Payment) {
    setEditingPayment(p);
    setCustomerId(p.customer_id);
    setPaymentKind(p.payment_kind);
    setJobId(p.job_id ?? "");
    setInvoiceId("");
    setAmount(String(p.amount));
    setMode(p.mode);
    setSplitMode(false);
    setReferenceNo(p.reference_no ?? "");
    setNotes(p.notes ?? "");
    setShowModal(true);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!customerId) return;

    const now = new Date().toISOString();
    if (!editingPayment && splitMode) {
      const validParts = splitRows
        .map((r) => ({ ...r, num: Number(r.amount) }))
        .filter((r) => Number.isFinite(r.num) && r.num > 0);
      if (validParts.length === 0) return;
      const splitGroupTag = `SPLIT-${Date.now().toString(36).slice(-5).toUpperCase()}`;
      const splitSummary = validParts.map((p) => `${p.mode.toUpperCase()} ${formatInr(p.num)}`).join(" + ");
      validParts.forEach((part) => {
        const payment: Payment = {
          id: newUuid(),
          company_id: state.company.id,
          branch_id: state.device.branch_id,
          customer_id: customerId,
          job_id: paymentKind === "advance" ? jobId || null : null,
          payment_kind: paymentKind,
          payment_date: now,
          amount: part.num,
          mode: part.mode,
          reference_no: part.ref.trim() || `${splitGroupTag}`,
          notes: [notes.trim(), `Split (${splitSummary})`].filter(Boolean).join(" • ") || null,
          received_by_user_id: DEMO_IDS.userId,
          created_at: now,
          updated_at: now,
          is_deleted: false,
          deleted_at: null,
          server_seq: null,
          sync_status: "pending",
        };
        onAddPayment(payment, paymentKind === "invoice_payment" ? invoiceId || null : null);
      });
      setSplitMode(false);
      setNotes("");
      setShowModal(false);
      return;
    }

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) return;

    if (editingPayment) {
      onUpdatePayment({
        ...editingPayment,
        customer_id: customerId,
        job_id: paymentKind === "advance" ? jobId || null : null,
        payment_kind: paymentKind,
        amount: numericAmount,
        mode,
        reference_no: referenceNo.trim() || null,
        notes: notes.trim() || null,
        updated_at: now,
        sync_status: "pending",
      });
    } else {
      const payment: Payment = {
        id: newUuid(),
        company_id: state.company.id,
        branch_id: state.device.branch_id,
        customer_id: customerId,
        job_id: paymentKind === "advance" ? jobId || null : null,
        payment_kind: paymentKind,
        payment_date: now,
        amount: numericAmount,
        mode,
        reference_no: referenceNo.trim() || null,
        notes: notes.trim() || null,
        received_by_user_id: DEMO_IDS.userId,
        created_at: now,
        updated_at: now,
        is_deleted: false,
        deleted_at: null,
        server_seq: null,
        sync_status: "pending",
      };
      onAddPayment(payment, paymentKind === "invoice_payment" ? invoiceId || null : null);
    }
    setEditingPayment(null);
    setAmount("");
    setReferenceNo("");
    setNotes("");
    setJobId("");
    setInvoiceId("");
    setShowModal(false);
  }

  function handleExportPaymentsCsv() {
    downloadCsv(
      `payments-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Receipt #", "Date", "Customer", "Type", "Mode", "Reference #", "Amount", "Cheque Status", "Notes"],
      state.payments
        .filter((p) => !p.is_deleted)
        .map((p) => [
          state.receiptNumbers[p.id] ?? p.id.slice(0, 8),
          formatDate(p.payment_date),
          customerMap.get(p.customer_id)?.name ?? "",
          p.payment_kind,
          p.mode,
          p.reference_no ?? "",
          p.amount.toFixed(2),
          p.mode === "cheque" ? state.chequeStatuses[p.id] ?? "pending" : "",
          p.notes ?? "",
        ]),
    );
  }

  return (
    <>
      <div className="split-2-1">
        <div className="card">
          <div className="card-header">
            <h2>Payment Receipts</h2>
            <div className="toolbar" style={{ gap: 8 }}>
              <button type="button" className="btn" onClick={handleExportPaymentsCsv}>
                <Download size={15} /> {tr(state.language, "export_csv")}
              </button>
              <button className="btn btn-primary" onClick={openAddPayment}>
                <Plus size={15} /> Record Payment
              </button>
            </div>
          </div>
          <div className="toolbar" style={{ marginBottom: 14 }}>
            <SearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search party, mode, ref..."
              maxWidth={260}
            />
            <input className="input" type="date" style={{ width: 145, padding: "6px 8px" }} value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            <input className="input" type="date" style={{ width: 145, padding: "6px 8px" }} value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
          {(() => {
            const filteredPayments = state.payments
              .filter((p) => {
                if (p.is_deleted) return false;
                const name = customerMap.get(p.customer_id)?.name ?? "";
                const q = searchQuery.trim().toLowerCase();
                if (q && !name.toLowerCase().includes(q) && !p.mode.toLowerCase().includes(q) && !(p.reference_no ?? "").toLowerCase().includes(q)) return false;
                const d = p.payment_date.slice(0, 10);
                if (dateFrom && d < dateFrom) return false;
                if (dateTo && d > dateTo) return false;
                return true;
              })
              .sort((a, b) => {
                const mul = sortDir === "asc" ? 1 : -1;
                if (sortBy === "amount") return (a.amount - b.amount) * mul;
                if (sortBy === "customer") {
                  return (customerMap.get(a.customer_id)?.name ?? "").localeCompare(customerMap.get(b.customer_id)?.name ?? "") * mul;
                }
                return a.payment_date.localeCompare(b.payment_date) * mul;
              });
            const { safePage: safePayPage, pageItems: paginatedPayments } = getPageSlice(filteredPayments, page, pageSize);
            return (
              <>
          <div className="table-wrap scrollable-table">
            <table>
              <thead>
                <tr>
                  <th className="sortable-th" onClick={() => togglePaySort("date")}>{tr(state.language, "col_date")}{sortArrow("date")}</th>
                  <th className="sortable-th" onClick={() => togglePaySort("customer")}>{tr(state.language, "col_customer")}{sortArrow("customer")}</th>
                  <th>{tr(state.language, "col_type")}</th>
                  <th>{tr(state.language, "col_mode")}</th>
                  <th className="num sortable-th" onClick={() => togglePaySort("amount")}>{tr(state.language, "col_amount")}{sortArrow("amount")}</th>
                  <th>{tr(state.language, "col_actions")}</th>
                </tr>
              </thead>
              <tbody>
                {paginatedPayments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="empty-state">
                      No matching payments found.
                    </td>
                  </tr>
                ) : (
                  paginatedPayments.map((p) => (
                    <tr key={p.id}>
                      <td className="nowrap">
                        <div className="mono" style={{ fontSize: 11.5, fontWeight: 700, color: "var(--primary)" }}>
                          {state.receiptNumbers[p.id] ?? "RCP"}
                        </div>
                        {formatDate(p.payment_date)}
                      </td>
                      <td>
                        <strong>{customerMap.get(p.customer_id)?.name ?? "Customer"}</strong>
                        {p.notes && (
                          <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>{p.notes}</div>
                        )}
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            p.payment_kind === "advance" ? "badge-amber" : "badge-slate"
                          }`}
                        >
                          {p.payment_kind === "advance"
                            ? "Advance"
                            : p.payment_kind === "invoice_payment"
                              ? "Bill Payment"
                              : "General"}
                        </span>
                      </td>
                      <td>
                        <span className="badge badge-indigo">{p.mode.replace("_", " ")}</span>
                        {p.mode === "cheque" && (() => {
                          const st = state.chequeStatuses[p.id] ?? "pending";
                          return (
                            <span
                              className={`badge ${
                                st === "cleared" ? "badge-green" : st === "bounced" ? "badge-red" : st === "deposited" ? "badge-indigo" : "badge-amber"
                              }`}
                              style={{ marginLeft: 5, fontSize: 10, padding: "2px 6px" }}
                            >
                              {st}
                            </span>
                          );
                        })()}
                      </td>
                      <td className="num">
                        <strong style={{ color: "var(--success)" }}>{formatInr(p.amount)}</strong>
                      </td>
                      <td>
                        <div className="toolbar" style={{ gap: 6, flexWrap: "nowrap" }}>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => setReceiptPayment(p)}
                          >
                            <Printer size={13} /> PDF
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            title={tr(state.language, "edit")}
                            onClick={() => openEditPayment(p)}
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-danger"
                            title={tr(state.language, "delete_label")}
                            onClick={() =>
                              setConfirmDialog({
                                title: `Delete Payment of ${formatInr(p.amount)}?`,
                                message: `Soft-delete this receipt from ${customerMap.get(p.customer_id)?.name ?? "customer"}? Their outstanding balance will recalculate automatically.`,
                                confirmLabel: tr(state.language, "delete_label"),
                                tone: "danger",
                                onConfirm: () => onDeletePayment(p.id),
                              })
                            }
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <TablePagination
            totalItems={filteredPayments.length}
            page={safePayPage}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            itemLabel="payments"
          />
              </>
            );
          })()}
        </div>

        <div className="card">
          <div className="card-header">
            <h2>Customer Balances</h2>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {state.customers.filter((c) => !c.is_deleted).map((cust) => {
              const billed = state.invoices
                .filter((i) => !i.is_deleted && i.status === "finalized" && i.customer_id === cust.id)
                .reduce((sum, i) => sum + i.total_amount, 0);
              const paid = state.payments
                .filter((p) => !p.is_deleted && p.customer_id === cust.id)
                .reduce((sum, p) => sum + p.amount, 0);
              const advCredit = getCustomerAdvanceAvailable(state, cust.id);
              const due = cust.opening_balance + billed - paid;
              return (
                <div
                  key={cust.id}
                  style={{
                    padding: "12px 14px",
                    borderRadius: 9,
                    border: "1px solid var(--border)",
                    background: "var(--surface-muted)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 12,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600 }}>{cust.name}</div>
                    <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                      Billed {formatInr(billed)} • Paid {formatInr(paid)}
                    </div>
                    {advCredit > 0 && (
                      <div style={{ fontSize: 11.5, color: "var(--success)", fontWeight: 600 }}>
                        Unadjusted Advance: {formatInr(advCredit)}
                      </div>
                    )}
                  </div>
                  <strong style={{ color: due > 0 ? "#b45309" : "var(--success)" }}>
                    {formatInr(due)}
                  </strong>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <ReceivablesAgingCard state={state} />

      <div className="card">
        <div className="card-header">
          <div>
            <h2>Cheque Tracking (Pending → Deposited → Cleared / Bounced)</h2>
            <div style={{ fontSize: 12.5, color: "var(--text-subtle)", marginTop: 2 }}>
              Track post-dated cheques received from regular parties and flag cleared or bounced entries.
            </div>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Date</th><th>Customer</th><th>Cheque #</th><th className="num">Amount</th><th>Status</th><th>Update Status</th></tr>
            </thead>
            <tbody>
              {(() => {
                const cheques = state.payments.filter((p) => !p.is_deleted && p.mode === "cheque");
                if (cheques.length === 0) {
                  return (
                    <tr>
                      <td colSpan={6} className="empty-state">
                        No cheque payments recorded yet. Record a payment with mode <strong>Cheque</strong> to track it here.
                      </td>
                    </tr>
                  );
                }
                return cheques.map((p) => {
                  const st = state.chequeStatuses[p.id] ?? "pending";
                  return (
                    <tr key={p.id}>
                      <td className="nowrap">{formatDate(p.payment_date)}</td>
                      <td><strong>{customerMap.get(p.customer_id)?.name ?? "Customer"}</strong></td>
                      <td className="mono">{p.reference_no ?? "—"}</td>
                      <td className="num"><strong>{formatInr(p.amount)}</strong></td>
                      <td>
                        <span className={`badge ${st === "cleared" ? "badge-green" : st === "bounced" ? "badge-red" : st === "deposited" ? "badge-indigo" : "badge-amber"}`}>
                          {st}
                        </span>
                      </td>
                      <td>
                        <select
                          className="select"
                          style={{ width: 138, padding: "5px 8px", fontSize: 12.5 }}
                          value={st}
                          onChange={(e) => onUpdateChequeStatus(p.id, e.target.value as ChequeStatus)}
                        >
                          <option value="pending">Pending</option>
                          <option value="deposited">Deposited</option>
                          <option value="cleared">Cleared</option>
                          <option value="bounced">Bounced</option>
                        </select>
                      </td>
                    </tr>
                  );
                });
              })()}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2>Overdue WhatsApp Reminder Center</h2>
            <div style={{ fontSize: 12.5, color: "var(--text-subtle)", marginTop: 2 }}>
              1-click payment reminders for all customers with unpaid balances (customize message template below).
            </div>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              const dueRows = state.customers
                .filter((c) => !c.is_deleted)
                .map((c) => {
                  const billed = state.invoices
                    .filter((i) => !i.is_deleted && i.status === "finalized" && i.customer_id === c.id)
                    .reduce((s, i) => s + i.total_amount, 0);
                  const paid = state.payments
                    .filter((p) => !p.is_deleted && p.customer_id === c.id)
                    .reduce((s, p) => s + p.amount, 0);
                  return { name: c.name, phone: c.phone ?? "", due: c.opening_balance + billed - paid };
                })
                .filter((x) => x.due > 0);
              const text = dueRows
                .map((x) => `${x.name} (${x.phone || "No phone"}): ${formatInr(x.due)}`)
                .join("\n");
              void navigator.clipboard.writeText(text || "No pending balances.");
              setCopiedAll(true);
              window.setTimeout(() => setCopiedAll(false), 1800);
            }}
          >
            <Copy size={13} /> {copiedAll ? "Copied List!" : "Copy All Pending List"}
          </button>
        </div>

        <div className="field" style={{ marginBottom: 14 }}>
          <label>Reminder Message Template (supports {"{company}"}, {"{customer}"}, {"{due}"}, {"{upi}"})</label>
          <textarea
            className="textarea"
            style={{ minHeight: 56 }}
            value={reminderTemplate}
            onChange={(e) => setReminderTemplate(e.target.value)}
          />
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Customer</th><th>Phone</th><th className="num">Pending Due</th><th>Send Reminder</th></tr>
            </thead>
            <tbody>
              {(() => {
                const pendingParties = state.customers
                  .filter((c) => !c.is_deleted)
                  .map((c) => {
                    const billed = state.invoices
                      .filter((i) => !i.is_deleted && i.status === "finalized" && i.customer_id === c.id)
                      .reduce((s, i) => s + i.total_amount, 0);
                    const paid = state.payments
                      .filter((p) => !p.is_deleted && p.customer_id === c.id)
                      .reduce((s, p) => s + p.amount, 0);
                    return { customer: c, due: c.opening_balance + billed - paid };
                  })
                  .filter((x) => x.due > 0);

                if (pendingParties.length === 0) {
                  return (
                    <tr><td colSpan={4} className="empty-state">All customer balances are settled!</td></tr>
                  );
                }

                return pendingParties.map(({ customer, due }) => {
                  const text = reminderTemplate
                    .replace(/\{company\}/g, state.company.legal_name)
                    .replace(/\{customer\}/g, customer.name)
                    .replace(/\{due\}/g, formatInr(due))
                    .replace(/\{upi\}/g, state.bankDetails.upi_id || "—");
                  const digits = (customer.phone ?? "").replace(/\D/g, "");
                  return (
                    <tr key={customer.id}>
                      <td><strong>{customer.name}</strong></td>
                      <td className="mono">{customer.phone ?? "No phone"}</td>
                      <td className="num"><strong style={{ color: "#b45309" }}>{formatInr(due)}</strong></td>
                      <td>
                        <a
                          className="btn btn-sm btn-primary"
                          href={`https://wa.me/${digits}?text=${encodeURIComponent(text)}`}
                          target="_blank"
                          rel="noreferrer"
                          style={{ textDecoration: "none" }}
                        >
                          <MessageCircle size={13} /> WhatsApp Reminder
                        </a>
                      </td>
                    </tr>
                  );
                });
              })()}
            </tbody>
          </table>
        </div>
      </div>

      {receiptPayment && (() => {
        const cust = customerMap.get(receiptPayment.customer_id);
        const linkedJob = receiptPayment.job_id
          ? state.jobs.find((j) => j.id === receiptPayment.job_id)
          : null;
        const phoneDigits = (cust?.phone ?? "").replace(/\D/g, "");
        const rcpNo = state.receiptNumbers[receiptPayment.id] ?? receiptPayment.id.slice(0, 8);
        const msg = `${state.company.legal_name}\n${receiptPayment.payment_kind === "advance" ? "Advance Receipt" : "Payment Receipt"} ${rcpNo}\nReceived from: ${cust?.name ?? "Customer"}\nAmount: ${formatInr(receiptPayment.amount)}\nMode: ${receiptPayment.mode.toUpperCase()}\nRef: ${receiptPayment.reference_no ?? "—"}`;
        return (
          <div className="modal-backdrop" onClick={() => setReceiptPayment(null)}>
            <div className="modal" style={{ maxWidth: 640 }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-header no-print">
                <h3>
                  {receiptPayment.payment_kind === "advance" ? "Advance Receipt" : "Payment Receipt"} — {rcpNo}
                </h3>
                <button type="button" className="btn btn-sm" onClick={() => setReceiptPayment(null)}>
                  <X size={15} />
                </button>
              </div>
              <div className="modal-body">
                <div className="invoice-paper">
                  <div className="invoice-paper-head">
                    <div>
                      <h2>{state.company.legal_name}</h2>
                      <div style={{ fontSize: 12, color: "#475569" }}>{state.company.address}</div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontWeight: 800 }}>
                        {receiptPayment.payment_kind === "advance" ? "ADVANCE RECEIPT" : "PAYMENT RECEIPT"}
                      </div>
                      <div className="mono" style={{ fontSize: 12 }}>
                        {receiptPayment.reference_no ?? receiptPayment.id.slice(0, 8).toUpperCase()}
                      </div>
                      <div style={{ fontSize: 12 }}>{formatDate(receiptPayment.payment_date)}</div>
                    </div>
                  </div>
                  <div className="summary-box">
                    <div className="summary-row"><span>Received From</span><strong>{cust?.name ?? "Customer"}</strong></div>
                    <div className="summary-row"><span>Payment Mode</span><strong>{receiptPayment.mode.replace("_", " ").toUpperCase()}</strong></div>
                    {linkedJob && <div className="summary-row"><span>Against Job Card</span><strong className="mono">{linkedJob.job_number}</strong></div>}
                    <div className="summary-row total"><span>Amount Received</span><span>{formatInr(receiptPayment.amount)}</span></div>
                    <div style={{ fontSize: 12, color: "#475569" }}>
                      <strong>In Words:</strong> {amountInWordsInr(receiptPayment.amount)}
                    </div>
                  </div>
                  <div style={{ marginTop: 28, display: "flex", justifyContent: "space-between", fontSize: 12, color: "#475569" }}>
                    <span>{receiptPayment.notes || "Thank you for your payment."}</span>
                    <span>Authorised Signatory</span>
                  </div>
                </div>
              </div>
              <div className="modal-footer no-print">
                <a className="btn btn-sm" href={`https://wa.me/${phoneDigits}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer" style={{ textDecoration: "none" }}>
                  <MessageCircle size={14} /> WhatsApp
                </a>
                <button type="button" className="btn" onClick={() => setReceiptPayment(null)}>Close</button>
                <button type="button" className="btn btn-primary" onClick={() => window.print()}>
                  <Printer size={14} /> Print / PDF
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {showModal && (
        <div className="modal-backdrop" onClick={() => { setEditingPayment(null); setShowModal(false); }}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSave}>
            <div className="modal-header">
              <h3>{editingPayment ? "Edit Payment Receipt" : "Record Customer Payment"}</h3>
              <button type="button" className="btn btn-sm" onClick={() => { setEditingPayment(null); setShowModal(false); }}>
                <X size={15} />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field span-2">
                  <label>Receipt Type</label>
                  <select
                    className="select"
                    value={paymentKind}
                    onChange={(e) => setPaymentKind(e.target.value as Payment["payment_kind"])}
                  >
                    <option value="advance">Customer Advance (for Job / Order)</option>
                    <option value="invoice_payment">Payment against GST Invoice</option>
                    <option value="general">General Account Payment</option>
                  </select>
                </div>
                <div className="field span-2">
                  <label>Customer *</label>
                  <select
                    className="select"
                    value={customerId}
                    onChange={(e) => {
                      setCustomerId(e.target.value);
                      setJobId("");
                      setInvoiceId("");
                    }}
                  >
                    {state.customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                {!editingPayment && (
                  <div className="field span-2">
                    <div className="tabs" style={{ width: "fit-content" }}>
                      <button
                        type="button"
                        className={`tab ${!splitMode ? "active" : ""}`}
                        onClick={() => setSplitMode(false)}
                      >
                        Single Mode
                      </button>
                      <button
                        type="button"
                        className={`tab ${splitMode ? "active" : ""}`}
                        onClick={() => setSplitMode(true)}
                      >
                        Split Mode (e.g. Cash + UPI)
                      </button>
                    </div>
                  </div>
                )}
                {!splitMode ? (
                  <>
                    <div className="field">
                      <label>Amount Received (INR) *</label>
                      <input
                        className="input"
                        required
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder="5000"
                      />
                    </div>
                    <div className="field">
                      <label>Payment Mode</label>
                      <select
                        className="select"
                        value={mode}
                        onChange={(e) => setMode(e.target.value as Payment["mode"])}
                      >
                        <option value="upi">UPI</option>
                        <option value="cash">Cash</option>
                        <option value="bank_transfer">Bank Transfer (NEFT/RTGS/IMPS)</option>
                        <option value="cheque">Cheque</option>
                        <option value="card">Card</option>
                      </select>
                    </div>
                  </>
                ) : (
                  <div className="field span-2">
                    <label>Split Payment Breakdown</label>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {splitRows.map((row) => (
                        <div key={row.id} style={{ display: "grid", gridTemplateColumns: "1.1fr 1fr 1.1fr auto", gap: 8, alignItems: "center" }}>
                          <select
                            className="select"
                            value={row.mode}
                            onChange={(e) =>
                              setSplitRows((prev) =>
                                prev.map((x) => (x.id === row.id ? { ...x, mode: e.target.value as Payment["mode"] } : x)),
                              )
                            }
                          >
                            <option value="upi">UPI</option>
                            <option value="cash">Cash</option>
                            <option value="bank_transfer">Bank Transfer</option>
                            <option value="cheque">Cheque</option>
                            <option value="card">Card</option>
                          </select>
                          <input
                            className="input"
                            type="number"
                            min="0"
                            step="0.01"
                            placeholder="Amount ₹"
                            value={row.amount}
                            onChange={(e) =>
                              setSplitRows((prev) =>
                                prev.map((x) => (x.id === row.id ? { ...x, amount: e.target.value } : x)),
                              )
                            }
                          />
                          <input
                            className="input mono"
                            placeholder="Ref / UTR (opt.)"
                            value={row.ref}
                            onChange={(e) =>
                              setSplitRows((prev) =>
                                prev.map((x) => (x.id === row.id ? { ...x, ref: e.target.value } : x)),
                              )
                            }
                          />
                          {splitRows.length > 2 ? (
                            <button
                              type="button"
                              className="btn btn-sm btn-danger"
                              onClick={() => setSplitRows((prev) => prev.filter((x) => x.id !== row.id))}
                            >
                              <Trash2 size={13} />
                            </button>
                          ) : <span />}
                        </div>
                      ))}
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 2 }}>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() =>
                            setSplitRows((prev) => [...prev, { id: newUuid(), mode: "card", amount: "", ref: "" }])
                          }
                        >
                          <Plus size={13} /> Add Mode
                        </button>
                        <strong style={{ color: "var(--primary)", fontSize: 13.5 }}>
                          Total: {formatInr(splitRows.reduce((s, r) => s + (Number(r.amount) || 0), 0))}
                        </strong>
                      </div>
                    </div>
                  </div>
                )}
                {paymentKind === "advance" && (
                  <div className="field">
                    <label>Link to Job Card (Optional)</label>
                    <select
                      className="select"
                      value={jobId}
                      onChange={(e) => setJobId(e.target.value)}
                    >
                      <option value="">General Customer Advance</option>
                      {customerJobs.map((job) => (
                        <option key={job.id} value={job.id}>
                          {job.job_number} — {job.title}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {paymentKind === "invoice_payment" && (
                  <div className="field">
                    <label>Link to GST Invoice (Optional)</label>
                    <select
                      className="select"
                      value={invoiceId}
                      onChange={(e) => setInvoiceId(e.target.value)}
                    >
                      <option value="">General Invoice Payment</option>
                      {customerInvoices.map((inv) => (
                        <option key={inv.id} value={inv.id}>
                          {inv.invoice_number} — {formatInr(inv.total_amount)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {!splitMode && (
                <div className="field">
                  <label>UTR / Reference No.</label>
                  <input
                    className="input mono"
                    value={referenceNo}
                    onChange={(e) => setReferenceNo(e.target.value)}
                    placeholder="UPI-XXXXXXXX"
                  />
                </div>
                )}
                <div className="field span-2">
                  <label>Notes</label>
                  <textarea
                    className="textarea"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Advance or balance settlement notes"
                  />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => { setEditingPayment(null); setShowModal(false); }}>
                {tr(state.language, "cancel_label")}
              </button>
              <button type="submit" className="btn btn-primary">
                {editingPayment ? "Update Payment" : "Save Payment"}
              </button>
            </div>
          </form>
        </div>
      )}

      {confirmDialog && (
        <ConfirmDialog dialog={confirmDialog} onClose={() => setConfirmDialog(null)} />
      )}
    </>
  );
}
