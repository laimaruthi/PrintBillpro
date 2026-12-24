import { useEffect, useState } from "react";
import { extractStateCodeFromGstin, isValidGstin } from "@press-billing/core";
import type { Customer } from "@press-billing/schema";
import { Download, FileText, Pencil, Plus, Printer, Trash2, Upload, X } from "lucide-react";
import { ConfirmDialog, type ConfirmDialogData } from "./ConfirmDialog";
import { SearchInput } from "./SearchInput";
import { getPageSlice, loadSavedPageSize, TablePagination } from "./TablePagination";
import { downloadCsv, parseCsvRows } from "../store/csv";
import { formatDate, formatInr, getStateName, newUuid, STATE_OPTIONS } from "../store/format";
import { tr } from "../store/i18n";
import type { LocalState } from "../store/types";

interface CustomersViewProps {
  state: LocalState;
  onAddCustomer: (customer: Customer) => void;
  onBulkImportCustomers: (customers: Customer[]) => void;
  onUpdateCustomer: (customer: Customer) => void;
  onDeleteCustomer: (customerId: string) => void;
}

export function CustomersView({
  state,
  onAddCustomer,
  onBulkImportCustomers,
  onUpdateCustomer,
  onDeleteCustomer,
}: CustomersViewProps) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(() => loadSavedPageSize(50));
  const [sortBy, setSortBy] = useState<"name" | "balance">("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  function toggleCustSort(col: "name" | "balance") {
    if (sortBy === col) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortBy(col); setSortDir(col === "name" ? "asc" : "desc"); }
  }
  const sortArrow = (col: "name" | "balance") =>
    sortBy === col ? (sortDir === "asc" ? " ▲" : " ▼") : "";
  const [showModal, setShowModal] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [statementCustomer, setStatementCustomer] = useState<Customer | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogData | null>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [gstin, setGstin] = useState("");
  const [stateCode, setStateCode] = useState(state.company.state_code);
  const [address, setAddress] = useState("");
  const [creditLimit, setCreditLimit] = useState("25000");
  const [openingBalance, setOpeningBalance] = useState("0");
  const [error, setError] = useState<string | null>(null);

  const normalizedGstin = gstin.trim().toUpperCase();
  const gstinValid = normalizedGstin === "" ? null : isValidGstin(normalizedGstin);

  function handleGstinChange(val: string) {
    setGstin(val);
    const extracted = extractStateCodeFromGstin(val);
    if (extracted) setStateCode(extracted);
  }

  function openAddModal() {
    setEditingCustomer(null);
    setName("");
    setPhone("");
    setEmail("");
    setGstin("");
    setStateCode(state.company.state_code);
    setAddress("");
    setCreditLimit("25000");
    setOpeningBalance("0");
    setError(null);
    setShowModal(true);
  }

  function openEditModal(cust: Customer) {
    setEditingCustomer(cust);
    setName(cust.name);
    setPhone(cust.phone ?? "");
    setEmail(cust.email ?? "");
    setGstin(cust.gstin ?? "");
    setStateCode(cust.state_code);
    setAddress(cust.billing_address ?? "");
    setCreditLimit(String(cust.credit_limit));
    setOpeningBalance(String(cust.opening_balance));
    setError(null);
    setShowModal(true);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError(tr(state.language, "err_customer_name"));
      return;
    }
    if (normalizedGstin && !isValidGstin(normalizedGstin)) {
      setError(tr(state.language, "err_invalid_gstin"));
      return;
    }

    const now = new Date().toISOString();
    if (editingCustomer) {
      const updated: Customer = {
        ...editingCustomer,
        name: name.trim(),
        phone: phone.trim() || null,
        email: email.trim() || null,
        gstin: normalizedGstin || null,
        state_code: stateCode,
        billing_address: address.trim() || null,
        credit_limit: Math.max(0, Number(creditLimit) || 0),
        opening_balance: Number(openingBalance) || 0,
        updated_at: now,
        sync_status: "pending",
      };
      onUpdateCustomer(updated);
    } else {
      const customer: Customer = {
        id: newUuid(),
        company_id: state.company.id,
        name: name.trim(),
        phone: phone.trim() || null,
        email: email.trim() || null,
        gstin: normalizedGstin || null,
        state_code: stateCode,
        billing_address: address.trim() || null,
        credit_limit: Math.max(0, Number(creditLimit) || 0),
        opening_balance: Number(openingBalance) || 0,
        created_at: now,
        updated_at: now,
        is_deleted: false,
        deleted_at: null,
        server_seq: null,
        sync_status: "pending",
      };
      onAddCustomer(customer);
    }

    setEditingCustomer(null);
    setError(null);
    setShowModal(false);
  }

  function handleExportCsv() {
    downloadCsv(
      `customers-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Party Name", "GSTIN", "State Code", "State Name", "Phone", "Email", "Credit Limit", "Opening Balance", "Outstanding Balance", "Address"],
      filtered.map((c) => [
        c.name,
        c.gstin ?? "Unregistered",
        c.state_code,
        getStateName(c.state_code),
        c.phone ?? "",
        c.email ?? "",
        c.credit_limit,
        c.opening_balance,
        getCustomerBalance(c).toFixed(2),
        c.billing_address ?? "",
      ]),
    );
  }

  function getCustomerBalance(customer: Customer): number {
    const billed = state.invoices
      .filter((i) => !i.is_deleted && i.status === "finalized" && i.customer_id === customer.id)
      .reduce((sum, i) => sum + i.total_amount, 0);
    const paid = state.payments
      .filter((p) => !p.is_deleted && p.customer_id === customer.id)
      .reduce((sum, p) => sum + p.amount, 0);
    return customer.opening_balance + billed - paid;
  }

  const filtered = state.customers
    .filter((c) => {
      if (c.is_deleted) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.phone ?? "").toLowerCase().includes(q) ||
        (c.gstin ?? "").toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const mul = sortDir === "asc" ? 1 : -1;
      if (sortBy === "balance") return (getCustomerBalance(a) - getCustomerBalance(b)) * mul;
      return a.name.localeCompare(b.name) * mul;
    });

  useEffect(() => {
    setPage(1);
  }, [search, pageSize]);

  const { safePage, pageItems: paginatedCustomers } = getPageSlice(filtered, page, pageSize);

  function handleDownloadSampleCsv() {
    downloadCsv(
      "sample-customers-import.csv",
      ["name", "gstin", "state_code", "phone", "email", "credit_limit", "opening_balance", "address"],
      [
        ["Royal Printers", "27AAPFU0939F1ZV", "27", "9820011223", "accounts@royal.in", "50000", "0", "Andheri East, Mumbai"],
        ["Metro Traders", "", "29", "9845011223", "billing@metro.in", "25000", "1500", "Indiranagar, Bengaluru"],
      ],
    );
  }

  function handleImportCsvFile(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      const { rows } = parseCsvRows(String(reader.result));
      const now = new Date().toISOString();
      const imported: Customer[] = [];
      for (const r of rows) {
        const partyName = (r.name || r.party_name || r.customer || "").trim();
        if (!partyName) continue;
        const rawGstin = (r.gstin || "").trim().toUpperCase();
        const validGstin = rawGstin && isValidGstin(rawGstin) ? rawGstin : null;
        const sc = (r.state_code || "").trim() || (validGstin ? validGstin.slice(0, 2) : state.company.state_code);
        imported.push({
          id: newUuid(),
          company_id: state.company.id,
          name: partyName,
          phone: (r.phone || "").trim() || null,
          email: (r.email || "").trim() || null,
          gstin: validGstin,
          state_code: /^\d{2}$/.test(sc) ? sc : state.company.state_code,
          billing_address: (r.address || r.billing_address || "").trim() || null,
          credit_limit: Math.max(0, Number(r.credit_limit) || 25000),
          opening_balance: Number(r.opening_balance) || 0,
          created_at: now,
          updated_at: now,
          is_deleted: false,
          deleted_at: null,
          server_seq: null,
          sync_status: "pending",
        });
      }
      if (imported.length > 0) {
        onBulkImportCustomers(imported);
      }
    };
    reader.readAsText(file);
  }

  return (
    <>
      <div className="card">
        <div className="card-header">
          <div className="toolbar" style={{ flex: 1 }}>
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search customer, phone, or GSTIN..."
              maxWidth={320}
              compact={false}
            />
          </div>
          <div className="toolbar" style={{ gap: 8 }}>
            <button type="button" className="btn btn-sm" onClick={handleDownloadSampleCsv}>
              <Download size={14} /> {tr(state.language, "sample_csv")}
            </button>
            <label className="btn btn-sm" style={{ cursor: "pointer" }}>
              <Upload size={14} /> {tr(state.language, "import_csv")}
              <input
                type="file"
                accept=".csv,text/csv"
                style={{ display: "none" }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleImportCsvFile(file);
                  e.target.value = "";
                }}
              />
            </label>
            <button type="button" className="btn" onClick={handleExportCsv}>
              <Download size={15} /> {tr(state.language, "export_csv")}
            </button>
            <button type="button" className="btn btn-primary" onClick={openAddModal}>
              <Plus size={15} /> {tr(state.language, "add_customer")}
            </button>
          </div>
        </div>

        <div className="table-wrap scrollable-table">
          <table>
            <thead>
              <tr>
                <th className="sortable-th" onClick={() => toggleCustSort("name")}>Party Name{sortArrow("name")}</th>
                <th>GSTIN</th>
                <th>State</th>
                <th>Phone</th>
                <th className="num sortable-th" onClick={() => toggleCustSort("balance")}>Outstanding{sortArrow("balance")}</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="empty-state">
                    No customers match your search.
                  </td>
                </tr>
              ) : (
                paginatedCustomers.map((cust) => {
                  const balance = getCustomerBalance(cust);
  return (
                    <tr key={cust.id}>
                      <td>
                        <strong>{cust.name}</strong>
                        {cust.billing_address && (
                          <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                            {cust.billing_address}
                          </div>
                        )}
                      </td>
                      <td className="mono">{cust.gstin ?? "Unregistered"}</td>
                      <td>
                        {cust.state_code} — {getStateName(cust.state_code)}
                      </td>
                      <td>{cust.phone ?? "—"}</td>
                      <td className="num">
                        <strong style={{ color: balance > 0 ? "#b45309" : "var(--success)" }}>
                          {formatInr(balance)}
                        </strong>
                      </td>
                      <td>
                        <div className="toolbar" style={{ gap: 6, flexWrap: "nowrap" }}>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => setStatementCustomer(cust)}
                          >
                            <FileText size={14} /> Ledger
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            title="Edit customer"
                            onClick={() => openEditModal(cust)}
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-danger"
                            title="Delete customer"
                            onClick={() =>
                              setConfirmDialog({
                                title: `Delete "${cust.name}"?`,
                                message: "This removes the customer from your active list (soft delete synced safely to cloud). Past invoices keep their snapshot.",
                                confirmLabel: "Delete Customer",
                                tone: "danger",
                                onConfirm: () => onDeleteCustomer(cust.id),
                              })
                            }
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          totalItems={filtered.length}
          page={safePage}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          itemLabel="customers"
        />
      </div>

      {statementCustomer && (() => {
        const custInvoices = state.invoices.filter(
          (i) => !i.is_deleted && i.status === "finalized" && i.customer_id === statementCustomer.id && i.doc_type !== "delivery_challan",
        );
        const custPayments = state.payments.filter(
          (p) => !p.is_deleted && p.customer_id === statementCustomer.id,
        );
        const entries = [
          ...custInvoices.map((i) => ({
            id: i.id,
            date: i.invoice_date,
            label: `${i.doc_type.replace("_", " ").toUpperCase()} ${i.invoice_number}`,
            debit: i.doc_type === "credit_note" ? 0 : i.total_amount,
            credit: i.doc_type === "credit_note" ? i.total_amount : 0,
          })),
          ...custPayments.map((p) => ({
            id: p.id,
            date: p.payment_date,
            label: `${p.payment_kind === "advance" ? "ADVANCE" : "PAYMENT"} (${p.mode.toUpperCase()})${p.reference_no ? ` • ${p.reference_no}` : ""}`,
            debit: 0,
            credit: p.amount,
          })),
        ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

        let running = statementCustomer.opening_balance;
  return (
          <div className="modal-backdrop" onClick={() => setStatementCustomer(null)}>
            <div className="modal wide" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header no-print">
                <h3>Customer Ledger Statement — {statementCustomer.name}</h3>
                <button type="button" className="btn btn-sm" aria-label="Close" title="Close" onClick={() => setStatementCustomer(null)}>
                  <X size={15} />
                </button>
              </div>
              <div className="modal-body">
                <div className="invoice-paper">
                  <div className="invoice-paper-head">
                    <div>
                      <h2>{state.company.legal_name}</h2>
                      <div style={{ fontSize: 12.5, color: "#475569" }}>Party Statement of Account</div>
                    </div>
                    <div style={{ textAlign: "right", fontSize: 12.5 }}>
                      <strong>{statementCustomer.name}</strong>
                      <div>GSTIN: {statementCustomer.gstin ?? "Unregistered"}</div>
                    </div>
                  </div>
                  <table>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Particulars</th>
                        <th className="num">Debit (₹)</th>
                        <th className="num">Credit (₹)</th>
                        <th className="num">Balance (₹)</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>—</td>
                        <td><strong>Opening Balance</strong></td>
                        <td className="num">—</td>
                        <td className="num">—</td>
                        <td className="num"><strong>{formatInr(running)}</strong></td>
                      </tr>
                      {entries.map((entry) => {
                        running = running + entry.debit - entry.credit;
  return (
                          <tr key={entry.id}>
                            <td>{formatDate(entry.date)}</td>
                            <td>{entry.label}</td>
                            <td className="num">{entry.debit > 0 ? formatInr(entry.debit) : "—"}</td>
                            <td className="num" style={{ color: "var(--success)" }}>
                              {entry.credit > 0 ? formatInr(entry.credit) : "—"}
                            </td>
                            <td className="num"><strong>{formatInr(running)}</strong></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="modal-footer no-print">
                <button type="button" className="btn" onClick={() => setStatementCustomer(null)}>
                  Close
                </button>
                <button type="button" className="btn btn-primary" onClick={() => window.print()}>
                  <Printer size={15} /> Print / Save PDF
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {showModal && (
        <div className="modal-backdrop" onClick={() => setShowModal(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSave}>
            <div className="modal-header">
              <h3>{editingCustomer ? `Edit Customer — ${editingCustomer.name}` : "Add Customer / Party"}</h3>
              <button type="button" className="btn btn-sm" aria-label="Close" title="Close" onClick={() => setShowModal(false)}>
                <X size={15} />
              </button>
            </div>
            <div className="modal-body">
              {error && (
                <div className="badge badge-red" style={{ padding: "8px 12px", borderRadius: 8 }}>
                  {error}
                </div>
              )}
              <div className="form-grid">
                <div className="field span-2">
                  <label>Party / Business Name *</label>
                  <input
                    className="input"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Royal Packaging Pvt. Ltd."
                  />
                </div>
                <div className="field">
                  <label>GSTIN (Optional — auto-detects State)</label>
                  <input
                    className="input mono"
                    maxLength={15}
                    value={gstin}
                    onChange={(e) => handleGstinChange(e.target.value)}
                    placeholder="27AAPFU0939F1ZV"
                  />
                  {gstinValid === true && <span className="field-hint ok">{tr(state.language, "ok_valid_gstin")}</span>}
                  {gstinValid === false && (
                    <span className="field-hint err">{tr(state.language, "err_invalid_gstin")}</span>
                  )}
                </div>
                <div className="field">
                  <label>State / Place of Supply *</label>
                  <select
                    className="select"
                    value={stateCode}
                    onChange={(e) => setStateCode(e.target.value)}
                  >
                    {STATE_OPTIONS.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Phone</label>
                  <input
                    className="input"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98XXXXXXXX"
                  />
                </div>
                <div className="field">
                  <label>Email</label>
                  <input
                    className="input"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="accounts@party.in"
                  />
                </div>
                <div className="field">
                  <label>Credit Limit (INR)</label>
                  <input
                    className="input"
                    type="number"
                    min="0"
                    value={creditLimit}
                    onChange={(e) => setCreditLimit(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Opening Balance (INR)</label>
                  <input
                    className="input"
                    type="number"
                    value={openingBalance}
                    onChange={(e) => setOpeningBalance(e.target.value)}
                  />
                </div>
                <div className="field span-2">
                  <label>Billing Address</label>
                  <textarea
                    className="textarea"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Street, Area, City, PIN"
                  />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setShowModal(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                {editingCustomer ? "Update Customer" : "Save Customer"}
              </button>
            </div>
          </form>
        </div>
      )}

      {confirmDialog && (
        <ConfirmDialog
          dialog={confirmDialog}
          onClose={() => setConfirmDialog(null)}
        />
      )}
    </>
  );
}
