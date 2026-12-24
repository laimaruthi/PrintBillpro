import { useEffect, useMemo, useState } from "react";
import {
  calculateInvoiceTotals,
  formatInvoiceNumber,
  getIndianFinancialYear,
} from "@press-billing/core";
import type { Invoice, InvoiceItem, Job } from "@press-billing/schema";
import { Copy, Download, Eye, Pencil, Plus, Printer, Repeat, Trash2, X } from "lucide-react";
import { ConfirmDialog, type ConfirmDialogData } from "./ConfirmDialog";
import { GstRateInput } from "./GstRateInput";
import { InvoiceBulkPrintModal } from "./InvoicePrintModal";
import { SearchInput } from "./SearchInput";
import { getPageSlice, loadSavedPageSize, TablePagination } from "./TablePagination";
import { downloadCsv } from "../store/csv";
import { formatDate, formatInr, getStateName, newUuid, STATE_OPTIONS } from "../store/format";
import { getCustomerAdvanceAvailable, getDeliveryMeta } from "../store/helpers";
import { getNextNumberFromState } from "../store/numbering";
import { tr } from "../store/i18n";
import { DEMO_IDS } from "../store/seed";
import type { InvoiceExtraMeta, LocalState, RecurringInvoice } from "../store/types";

interface DraftLine {
  id: string;
  jobId: string | null;
  description: string;
  hsnSacCode: string;
  unit: string;
  quantity: string;
  unitPrice: string;
  discountPercent: string;
  discountAmount: string;
  gstRatePercent: string;
}

type UiDocType = Invoice["doc_type"] | "proforma";

interface InvoicesViewProps {
  state: LocalState;
  showNewModal: boolean;
  prefillJob: Job | null;
  prefillDocType?: Invoice["doc_type"];
  prefillRefInvoiceId?: string | null;
  externalEditInvoice?: Invoice | null;
  onClearExternalEdit?: () => void;
  onSetShowNewModal: (open: boolean) => void;
  onClearPrefillJob: () => void;
  onCreateInvoice: (invoice: Invoice, extra?: InvoiceExtraMeta) => void;
  onUpdateInvoice: (invoice: Invoice, extra?: InvoiceExtraMeta) => void;
  onAddRecurring: (rec: RecurringInvoice) => void;
  onDeleteRecurring: (recId: string) => void;
  onGenerateRecurring: (rec: RecurringInvoice) => void;
  onViewInvoice: (invoiceId: string) => void;
  onConvertDcToInvoice: (dc: Invoice) => void;
}

function emptyLine(): DraftLine {
  return {
    id: newUuid(),
    jobId: null,
    description: "",
    hsnSacCode: "4911",
    unit: "PCS",
    quantity: "1",
    unitPrice: "0",
    discountPercent: "0",
    discountAmount: "0",
    gstRatePercent: "12",
  };
}

function effectiveLineDiscount(line: DraftLine): number {
  const gross = Math.max(0, Number(line.quantity) || 0) * Math.max(0, Number(line.unitPrice) || 0);
  const pct = Math.min(100, Math.max(0, Number(line.discountPercent) || 0));
  if (pct > 0) return Math.round(gross * (pct / 100) * 100) / 100;
  return Math.max(0, Number(line.discountAmount) || 0);
}

export function InvoicesView({
  state,
  showNewModal,
  prefillJob,
  prefillDocType,
  prefillRefInvoiceId,
  externalEditInvoice,
  onClearExternalEdit,
  onSetShowNewModal,
  onClearPrefillJob,
  onCreateInvoice,
  onUpdateInvoice,
  onAddRecurring,
  onDeleteRecurring,
  onGenerateRecurring,
  onViewInvoice,
  onConvertDcToInvoice,
}: InvoicesViewProps) {
  const [showRecurringModal, setShowRecurringModal] = useState(false);
  const [recTitle, setRecTitle] = useState("");
  const [recCustomerId, setRecCustomerId] = useState(state.customers[0]?.id ?? "");
  const [recDesc, setRecDesc] = useState("");
  const [recHsn, setRecHsn] = useState("4911");
  const [recUnit, setRecUnit] = useState("JOB");
  const [recQty, setRecQty] = useState("1");
  const [recRate, setRecRate] = useState("2500");
  const [recGst, setRecGst] = useState("12");
  const [recCycle, setRecCycle] = useState<RecurringInvoice["cycle"]>("monthly");
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogData | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showBulkPrint, setShowBulkPrint] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
  const [docTypeFilter, setDocTypeFilter] = useState<"all" | UiDocType>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [datePreset, setDatePreset] = useState<"all" | "today" | "month" | "fy">("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(() => loadSavedPageSize(50));
  const [sortBy, setSortBy] = useState<"date" | "number" | "customer" | "total">("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  function toggleInvSort(col: "date" | "number" | "customer" | "total") {
    if (sortBy === col) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortBy(col); setSortDir(col === "number" || col === "customer" ? "asc" : "desc"); }
  }
  const sortArrow = (col: "date" | "number" | "customer" | "total") =>
    sortBy === col ? (sortDir === "asc" ? " ▲" : " ▼") : "";

  function applyDatePreset(preset: "all" | "today" | "month" | "fy") {
    setDatePreset(preset);
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const todayIso = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    if (preset === "all") {
      setDateFrom("");
      setDateTo("");
    } else if (preset === "today") {
      setDateFrom(todayIso);
      setDateTo(todayIso);
    } else if (preset === "month") {
      setDateFrom(`${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`);
      setDateTo(todayIso);
    } else {
      const fyYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
      setDateFrom(`${fyYear}-04-01`);
      setDateTo(todayIso);
    }
  }
  const [docType, setDocType] = useState<UiDocType>("tax_invoice");
  const [customerId, setCustomerId] = useState(state.customers[0]?.id ?? "");
  const [placeOfSupply, setPlaceOfSupply] = useState(
    state.customers[0]?.state_code ?? state.company.state_code,
  );
  const [notes, setNotes] = useState(
    state.invoiceBranding.defaultTerms || "Thank you for your business! Payment due within 15 days.",
  );
  const [advanceToApply, setAdvanceToApply] = useState("0");
  const [deliveryStatus, setDeliveryStatus] = useState<Invoice["delivery_status"]>("not_delivered");
  const [poNumber, setPoNumber] = useState("");
  const [poDate, setPoDate] = useState("");
  const [vehicleNo, setVehicleNo] = useState("");
  const [transportName, setTransportName] = useState("");
  const [freightCharges, setFreightCharges] = useState("0");
  const [isRcm, setIsRcm] = useState(false);
  const [isLutExport, setIsLutExport] = useState(false);
  const [lines, setLines] = useState<DraftLine[]>([emptyLine()]);

  useEffect(() => {
    if (prefillDocType) setDocType(prefillDocType);
  }, [prefillDocType]);

  useEffect(() => {
    if (prefillJob) {
      const cust = state.customers.find((c) => c.id === prefillJob.customer_id);
      setCustomerId(prefillJob.customer_id);
      setPlaceOfSupply(cust?.state_code ?? state.company.state_code);
      setDeliveryStatus(prefillJob.delivery_status);
      const avail = getCustomerAdvanceAvailable(state, prefillJob.customer_id);
      setAdvanceToApply(avail > 0 ? String(Math.min(avail, prefillJob.estimated_amount)) : "0");
      setLines([
        {
          id: newUuid(),
          jobId: prefillJob.id,
          description: `${prefillJob.title} (${prefillJob.job_number})`,
          hsnSacCode: prefillJob.job_type === "flex" ? "4911" : "998912",
          unit: "JOB",
          quantity: "1",
          unitPrice: String(prefillJob.estimated_amount),
          discountPercent: "0",
          discountAmount: "0",
          gstRatePercent: "18",
        },
      ]);
      onSetShowNewModal(true);
    }
  }, [prefillJob, state.customers, state.company.state_code, onSetShowNewModal]);

  const fyCode = getIndianFinancialYear(new Date());
  const nextInvoiceNumber = getNextNumberFromState(state, docType);

  const totals = useMemo(() => {
    const freight = Math.max(0, Number(freightCharges) || 0);
    const baseItems = lines.map((l) => ({
      hsnSacCode: l.hsnSacCode || "4911",
      unit: l.unit || "PCS",
      quantity: Math.max(0, Number(l.quantity) || 0),
      unitPrice: Math.max(0, Number(l.unitPrice) || 0),
      discountAmount: effectiveLineDiscount(l),
      gstRatePercent: isLutExport ? 0 : Math.max(0, Number(l.gstRatePercent) || 0),
    }));
    if (freight > 0) {
      baseItems.push({
        hsnSacCode: "9965",
        unit: "JOB",
        quantity: 1,
        unitPrice: freight,
        discountAmount: 0,
        gstRatePercent: isLutExport ? 0 : 18,
      });
    }
    return calculateInvoiceTotals({
      sellerStateCode: state.company.state_code,
      placeOfSupply,
      applyRoundOff: true,
      items: baseItems,
    });
  }, [state.company.state_code, placeOfSupply, lines, freightCharges, isLutExport]);

  function handleCustomerSelect(id: string) {
    setCustomerId(id);
    const cust = state.customers.find((c) => c.id === id);
    if (cust) setPlaceOfSupply(cust.state_code);
    setAdvanceToApply("0");
  }

  const availableAdvance = getCustomerAdvanceAvailable(state, customerId);
  const clampedAdvance = Math.max(
    0,
    Math.min(availableAdvance, totals.grandTotal, Number(advanceToApply) || 0),
  );
  const netBalanceDue = Math.max(0, Math.round((totals.grandTotal - clampedAdvance) * 100) / 100);

  function updateLine(id: string, patch: Partial<DraftLine>) {
    setLines((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  }

  function populateFormFromInvoice(inv: Invoice, asEdit: boolean) {
    const extra = state.invoiceExtras[inv.id];
    const isProf = Boolean(extra?.is_proforma);
    onClearPrefillJob();
    setEditingInvoice(asEdit ? inv : null);
    setDocType(isProf ? "proforma" : inv.doc_type);
    setCustomerId(inv.customer_id);
    setPlaceOfSupply(inv.place_of_supply);
    setNotes(inv.notes ?? "");
    setAdvanceToApply(asEdit ? String(inv.advance_applied ?? 0) : "0");
    setDeliveryStatus(asEdit ? inv.delivery_status : "not_delivered");
    setPoNumber(extra?.po_number ?? "");
    setPoDate(extra?.po_date ?? "");
    setVehicleNo(extra?.vehicle_no ?? "");
    setTransportName(extra?.transport_name ?? "");
    setFreightCharges(String(extra?.freight_charges ?? 0));
    setIsRcm(Boolean(extra?.is_rcm));
    setIsLutExport(Boolean(extra?.is_lut_export));
    const filteredItems =
      extra?.freight_charges && extra.freight_charges > 0
        ? inv.items.filter((it) => it.description !== "Freight & Packing Charges")
        : inv.items;
    setLines(
      (filteredItems.length > 0 ? filteredItems : inv.items).map((it, idx) => ({
        id: newUuid(),
        jobId: it.job_id,
        description: it.description,
        hsnSacCode: it.hsn_sac_code,
        unit: it.unit,
        quantity: String(it.quantity),
        unitPrice: String(it.unit_price),
        discountPercent: String(extra?.line_discount_pcts?.[idx] ?? 0),
        discountAmount: String(it.discount_amount),
        gstRatePercent: String(it.gst_rate_percent),
      })),
    );
    onSetShowNewModal(true);
  }

  useEffect(() => {
    if (externalEditInvoice) {
      populateFormFromInvoice(externalEditInvoice, true);
      onClearExternalEdit?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalEditInvoice]);

  function closeModal() {
    setEditingInvoice(null);
    onSetShowNewModal(false);
    onClearPrefillJob();
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const customer = state.customers.find((c) => c.id === customerId);
    if (!customer) return;

    const validLines = lines.filter((l) => l.description.trim() && Number(l.quantity) > 0);
    if (validLines.length === 0) return;

    const freight = Math.max(0, Number(freightCharges) || 0);
    const calcInput = validLines.map((l) => ({
      hsnSacCode: l.hsnSacCode || "4911",
      unit: l.unit || "PCS",
      quantity: Math.max(0.001, Number(l.quantity) || 1),
      unitPrice: Math.max(0, Number(l.unitPrice) || 0),
      discountAmount: effectiveLineDiscount(l),
      gstRatePercent: isLutExport ? 0 : Math.max(0, Number(l.gstRatePercent) || 0),
    }));
    if (freight > 0) {
      calcInput.push({
        hsnSacCode: "9965",
        unit: "JOB",
        quantity: 1,
        unitPrice: freight,
        discountAmount: 0,
        gstRatePercent: isLutExport ? 0 : 18,
      });
    }

    const finalTotals = calculateInvoiceTotals({
      sellerStateCode: state.company.state_code,
      placeOfSupply,
      applyRoundOff: true,
      items: calcInput,
    });

    const invoiceId = editingInvoice ? editingInvoice.id : newUuid();
    const now = new Date().toISOString();

    const items: InvoiceItem[] = validLines.map((line, idx) => {
      const calc = finalTotals.lines[idx]!;
      return {
        id: newUuid(),
        company_id: state.company.id,
        invoice_id: invoiceId,
        job_id: line.jobId,
        description: line.description.trim(),
        hsn_sac_code: calc.hsnSacCode,
        unit: calc.unit,
        quantity: calc.quantity,
        unit_price: Math.max(0, Number(line.unitPrice) || 0),
        discount_amount: calc.discountAmount,
        taxable_amount: calc.taxableAmount,
        gst_rate_percent: calc.gstRatePercent,
        cgst_amount: calc.cgstAmount,
        sgst_amount: calc.sgstAmount,
        igst_amount: calc.igstAmount,
        line_total: calc.lineTotal,
      };
    });
    if (freight > 0) {
      const calc = finalTotals.lines[validLines.length]!;
      items.push({
        id: newUuid(),
        company_id: state.company.id,
        invoice_id: invoiceId,
        job_id: null,
        description: "Freight & Packing Charges",
        hsn_sac_code: "9965",
        unit: "JOB",
        quantity: 1,
        unit_price: freight,
        discount_amount: 0,
        taxable_amount: calc.taxableAmount,
        gst_rate_percent: calc.gstRatePercent,
        cgst_amount: calc.cgstAmount,
        sgst_amount: calc.sgstAmount,
        igst_amount: calc.igstAmount,
        line_total: calc.lineTotal,
      });
    }

    const isProforma = docType === "proforma";
    const invoice: Invoice = {
      id: invoiceId,
      company_id: state.company.id,
      branch_id: editingInvoice ? editingInvoice.branch_id : state.device.branch_id,
      device_id: editingInvoice ? editingInvoice.device_id : state.device.id,
      customer_id: customer.id,
      doc_type: isProforma ? "delivery_challan" : docType,
      status: isProforma ? "draft" : editingInvoice ? editingInvoice.status : "finalized",
      fy_code: editingInvoice ? editingInvoice.fy_code : fyCode,
      invoice_number: editingInvoice ? editingInvoice.invoice_number : nextInvoiceNumber,
      invoice_date: editingInvoice ? editingInvoice.invoice_date : now,
      place_of_supply: placeOfSupply,
      customer_gstin_snapshot: customer.gstin,
      reference_invoice_id: editingInvoice ? editingInvoice.reference_invoice_id : prefillRefInvoiceId ?? null,
      taxable_amount: finalTotals.taxableAmount,
      cgst_amount: finalTotals.cgstAmount,
      sgst_amount: finalTotals.sgstAmount,
      igst_amount: finalTotals.igstAmount,
      round_off: finalTotals.roundOff,
      total_amount: finalTotals.grandTotal,
      advance_applied: Math.max(
        0,
        Math.min(
          editingInvoice ? Math.max(availableAdvance, editingInvoice.advance_applied ?? 0) : availableAdvance,
          finalTotals.grandTotal,
          Number(advanceToApply) || 0,
        ),
      ),
      delivery_status: deliveryStatus,
      pdf_storage_key: editingInvoice ? editingInvoice.pdf_storage_key : null,
      notes: notes.trim() || null,
      created_by_user_id: editingInvoice ? editingInvoice.created_by_user_id : DEMO_IDS.userId,
      created_at: editingInvoice ? editingInvoice.created_at : now,
      updated_at: now,
      is_deleted: false,
      deleted_at: null,
      server_seq: editingInvoice ? editingInvoice.server_seq : null,
      sync_status: "pending",
      items,
    };

    const lineDiscountPcts: Record<number, number> = {};
    validLines.forEach((l, idx) => {
      const pct = Math.min(100, Math.max(0, Number(l.discountPercent) || 0));
      if (pct > 0) lineDiscountPcts[idx] = pct;
    });
    const extra: InvoiceExtraMeta = {
      po_number: poNumber.trim() || undefined,
      po_date: poDate || undefined,
      vehicle_no: vehicleNo.trim().toUpperCase() || undefined,
      transport_name: transportName.trim() || undefined,
      freight_charges: freight > 0 ? freight : undefined,
      is_rcm: isRcm || undefined,
      is_lut_export: isLutExport || undefined,
      is_proforma: isProforma || undefined,
      line_discount_pcts: Object.keys(lineDiscountPcts).length > 0 ? lineDiscountPcts : undefined,
    };
    if (editingInvoice) {
      onUpdateInvoice(invoice, extra);
    } else {
      onCreateInvoice(invoice, extra);
    }
    setEditingInvoice(null);
    setLines([emptyLine()]);
    setAdvanceToApply("0");
    setDeliveryStatus("not_delivered");
    setPoNumber("");
    setPoDate("");
    setVehicleNo("");
    setTransportName("");
    setFreightCharges("0");
    setIsRcm(false);
    setIsLutExport(false);
    closeModal();
    onViewInvoice(invoice.id);
  }

  function handleExportInvoicesCsv() {
    downloadCsv(
      `invoices-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Invoice #", "Doc Type", "Date", "Party Name", "GSTIN", "Place of Supply", "Taxable", "CGST", "SGST", "IGST", "Round Off", "Total", "Advance Applied", "Delivery", "Status", "PO #", "Vehicle #", "RCM", "LUT Export"],
      state.invoices
        .filter((i) => !i.is_deleted && (docTypeFilter === "all" || i.doc_type === docTypeFilter))
        .map((i) => {
          const cust = customerMap.get(i.customer_id);
          const extra = state.invoiceExtras[i.id];
          return [
            i.invoice_number,
            i.doc_type,
            formatDate(i.invoice_date),
            cust?.name ?? "",
            i.customer_gstin_snapshot ?? "Unregistered",
            i.place_of_supply,
            i.taxable_amount.toFixed(2),
            i.cgst_amount.toFixed(2),
            i.sgst_amount.toFixed(2),
            i.igst_amount.toFixed(2),
            i.round_off.toFixed(2),
            i.total_amount.toFixed(2),
            i.advance_applied.toFixed(2),
            i.delivery_status,
            i.status,
            extra?.po_number ?? "",
            extra?.vehicle_no ?? "",
            extra?.is_rcm ? "YES" : "NO",
            extra?.is_lut_export ? "YES" : "NO",
          ];
        }),
    );
  }

  const customerMap = new Map(state.customers.map((c) => [c.id, c]));

  // Live Paid / Part Paid / Unpaid status per invoice via customer FIFO payment matching
  const paymentStatusById = useMemo(() => {
    const map = new Map<string, { label: "Paid" | "Part Paid" | "Unpaid"; badgeClass: string; paid: number; due: number }>();
    const byCust = new Map<string, Invoice[]>();
    for (const inv of state.invoices) {
      if (inv.is_deleted || inv.status !== "finalized") continue;
      if (inv.doc_type === "delivery_challan" || inv.doc_type === "credit_note") continue;
      if (state.invoiceExtras[inv.id]?.is_proforma) continue;
      const list = byCust.get(inv.customer_id) ?? [];
      list.push(inv);
      byCust.set(inv.customer_id, list);
    }
    byCust.forEach((custInvoices, cid) => {
      custInvoices.sort((a, b) => a.invoice_date.localeCompare(b.invoice_date));
      const nonAdvPaid = state.payments
        .filter((p) => !p.is_deleted && p.customer_id === cid && p.payment_kind !== "advance")
        .reduce((s, p) => s + p.amount, 0);
      let pool = nonAdvPaid;
      for (const inv of custInvoices) {
        const afterAdv = Math.max(0, inv.total_amount - (inv.advance_applied ?? 0));
        const applied = Math.min(pool, afterAdv);
        pool = Math.max(0, pool - applied);
        const totalPaid = (inv.advance_applied ?? 0) + applied;
        const due = Math.max(0, Math.round((inv.total_amount - totalPaid) * 100) / 100);
        if (due <= 0.01) {
          map.set(inv.id, { label: "Paid", badgeClass: "badge-green", paid: totalPaid, due: 0 });
        } else if (totalPaid > 0.01) {
          map.set(inv.id, { label: "Part Paid", badgeClass: "badge-amber", paid: totalPaid, due });
        } else {
          map.set(inv.id, { label: "Unpaid", badgeClass: "badge-red", paid: 0, due });
        }
      }
    });
    return map;
  }, [state.invoices, state.payments, state.invoiceExtras]);

  const filteredInvoices = state.invoices
    .filter((i) => {
      const isProf = Boolean(state.invoiceExtras[i.id]?.is_proforma);
      if (docTypeFilter === "proforma") {
        if (!isProf) return false;
      } else if (docTypeFilter !== "all") {
        if (isProf || i.doc_type !== docTypeFilter) return false;
      }
      const custName = customerMap.get(i.customer_id)?.name ?? "";
      const q = searchQuery.trim().toLowerCase();
      if (q && !i.invoice_number.toLowerCase().includes(q) && !custName.toLowerCase().includes(q) && !(i.customer_gstin_snapshot ?? "").toLowerCase().includes(q)) return false;
      const d = i.invoice_date.slice(0, 10);
      if (dateFrom && d < dateFrom) return false;
      if (dateTo && d > dateTo) return false;
      return true;
    })
    .sort((a, b) => {
      const mul = sortDir === "asc" ? 1 : -1;
      if (sortBy === "total") return (a.total_amount - b.total_amount) * mul;
      if (sortBy === "number") return a.invoice_number.localeCompare(b.invoice_number) * mul;
      if (sortBy === "customer") {
        return (customerMap.get(a.customer_id)?.name ?? "").localeCompare(customerMap.get(b.customer_id)?.name ?? "") * mul;
      }
      return a.invoice_date.localeCompare(b.invoice_date) * mul;
    });

  useEffect(() => {
    setPage(1);
  }, [docTypeFilter, searchQuery, dateFrom, dateTo, pageSize]);

  const { safePage, pageItems: paginatedInvoices } = useMemo(
    () => getPageSlice(filteredInvoices, page, pageSize),
    [filteredInvoices, page, pageSize],
  );

  const allPageSelected =
    paginatedInvoices.length > 0 && paginatedInvoices.every((i) => selectedIds.includes(i.id));

  return (
    <>
      <div className="card">
        <div className="card-header">
          <div>
            <h2>GST Invoices, Delivery Challans & Credit Notes</h2>
            <div style={{ fontSize: 12.5, color: "var(--text-subtle)", marginTop: 2 }}>
              Offline-safe separate series per document type • Next Bill / Invoice No.: <span className="mono">{nextInvoiceNumber}</span> ({nextInvoiceNumber.length}/16 chars)
            </div>
          </div>
          <div className="toolbar">
            <select
              className="select"
              style={{ width: 170 }}
              value={docTypeFilter}
              onChange={(e) => setDocTypeFilter(e.target.value as typeof docTypeFilter)}
            >
              <option value="all">All Documents</option>
              <option value="tax_invoice">Tax Invoices</option>
              <option value="proforma">Proforma Invoices</option>
              <option value="delivery_challan">Delivery Challans</option>
              <option value="credit_note">Credit Notes</option>
              <option value="bill_of_supply">Bills of Supply</option>
            </select>
            {selectedIds.length > 0 && (
              <button type="button" className="btn btn-primary" onClick={() => setShowBulkPrint(true)}>
                <Printer size={15} /> Bulk Print ({selectedIds.length})
              </button>
            )}
            <button type="button" className="btn" onClick={() => setShowRecurringModal(true)}>
              <Repeat size={15} /> {tr(state.language, "btn_recurring")} ({state.recurringInvoices.length})
            </button>
            <button type="button" className="btn" onClick={handleExportInvoicesCsv}>
              <Download size={15} /> {tr(state.language, "export_csv")}
            </button>
            <button
              className="btn btn-primary"
              onClick={() => {
                onClearPrefillJob();
                setDocType("tax_invoice");
                setLines([emptyLine()]);
                onSetShowNewModal(true);
              }}
            >
              <Plus size={15} /> Create Document
            </button>
          </div>
        </div>

        <div className="toolbar" style={{ marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search invoice #, party, GSTIN..."
            maxWidth={270}
          />
          <div className="date-chip-row" role="group" aria-label="Quick date filter">
            {(
              [
                { id: "all", label: "All" },
                { id: "today", label: "Today" },
                { id: "month", label: "This Month" },
                { id: "fy", label: "This FY" },
              ] as const
            ).map((chip) => (
              <button
                key={chip.id}
                type="button"
                className={`date-chip ${datePreset === chip.id ? "active" : ""}`}
                onClick={() => applyDatePreset(chip.id)}
              >
                {chip.label}
              </button>
            ))}
          </div>
          <input
            className="input"
            type="date"
            style={{ width: 142, padding: "6px 8px" }}
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setDatePreset("all");
            }}
            title="From date"
          />
          <input
            className="input"
            type="date"
            style={{ width: 142, padding: "6px 8px" }}
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setDatePreset("all");
            }}
            title="To date"
          />
          {(searchQuery || dateFrom || dateTo) && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setSearchQuery("");
                setDateFrom("");
                setDateTo("");
                setDatePreset("all");
              }}
            >
              Clear
            </button>
          )}
        </div>

        <div className="table-wrap scrollable-table">
          <table>
            <thead>
              <tr>
                <th style={{ width: 34 }}>
                  <input
                    type="checkbox"
                    aria-label="Select all invoices on this page"
                    checked={allPageSelected}
                    onChange={(e) => {
                      const pageIds = paginatedInvoices.map((i) => i.id);
                      setSelectedIds((prev) =>
                        e.target.checked
                          ? Array.from(new Set([...prev, ...pageIds]))
                          : prev.filter((id) => !pageIds.includes(id)),
                      );
                    }}
                  />
                </th>
                <th className="sortable-th" onClick={() => toggleInvSort("number")}>Doc # / Type{sortArrow("number")}</th>
                <th className="sortable-th" onClick={() => toggleInvSort("customer")}>Customer{sortArrow("customer")}</th>
                <th className="sortable-th" onClick={() => toggleInvSort("date")}>Date{sortArrow("date")}</th>
                <th className="num">Taxable / GST</th>
                <th className="num sortable-th" onClick={() => toggleInvSort("total")}>Total{sortArrow("total")}</th>
                <th>Delivery</th>
                <th>Payment</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {paginatedInvoices.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: "center", padding: 28, color: "var(--text-subtle)" }}>
                    No invoices match the current filter.
                  </td>
                </tr>
              ) : (
              paginatedInvoices.map((inv) => {
                const cust = customerMap.get(inv.customer_id);
                const gstTotal = inv.cgst_amount + inv.sgst_amount + inv.igst_amount;
                const deliveryMeta = getDeliveryMeta(inv.delivery_status);
                const isProf = Boolean(state.invoiceExtras[inv.id]?.is_proforma);
                const payStatus = paymentStatusById.get(inv.id);
                const isChecked = selectedIds.includes(inv.id);
                return (
                  <tr key={inv.id}>
                    <td>
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, inv.id] : prev.filter((id) => id !== inv.id),
                          )
                        }
                      />
                    </td>
                    <td>
                      <div className="mono" style={{ fontWeight: 600 }}>{inv.invoice_number}</div>
                      <span className={`badge ${isProf ? "badge-amber" : inv.doc_type === "credit_note" ? "badge-red" : inv.doc_type === "delivery_challan" ? "badge-amber" : "badge-indigo"}`} style={{ marginTop: 3, fontSize: 10, padding: "2px 6px" }}>
                        {isProf ? "proforma" : inv.doc_type.replace("_", " ")}
                      </span>
                    </td>
                    <td>{cust?.name ?? "Customer"}</td>
                    <td className="nowrap">{formatDate(inv.invoice_date)}</td>
                    <td className="num">
                      <div>{formatInr(inv.taxable_amount)}</div>
                      <div style={{ fontSize: 11, color: "var(--text-subtle)" }}>
                        GST: {formatInr(gstTotal)}
                      </div>
                    </td>
                    <td className="num">
                      <strong>{formatInr(inv.total_amount)}</strong>
                      {inv.advance_applied > 0 && (
                        <div style={{ fontSize: 11, color: "var(--success)", fontWeight: 600 }}>
                          Adv: −{formatInr(inv.advance_applied)}
                        </div>
                      )}
                    </td>
                    <td>
                      <span className={`badge ${deliveryMeta.badgeClass}`}>
                        {deliveryMeta.label}
                      </span>
                    </td>
                    <td>
                      {inv.status === "cancelled" ? (
                        <span className="badge badge-red">Cancelled</span>
                      ) : isProf ? (
                        <span className="badge badge-slate">Estimate</span>
                      ) : payStatus ? (
                        <div>
                          <span className={`badge ${payStatus.badgeClass}`}>{payStatus.label}</span>
                          {payStatus.label === "Part Paid" && (
                            <div style={{ fontSize: 10.5, color: "var(--text-subtle)", marginTop: 2 }}>
                              Due {formatInr(payStatus.due)}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="badge badge-slate">{inv.status}</span>
                      )}
                    </td>
                    <td>
                      <div className="toolbar" style={{ gap: 6, flexWrap: "nowrap" }}>
                        <button className="btn btn-sm" onClick={() => onViewInvoice(inv.id)}>
                          <Eye size={14} /> View
                        </button>
                        {inv.status !== "cancelled" && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            title="Edit invoice (keeps bill number)"
                            onClick={() => populateFormFromInvoice(inv, true)}
                          >
                            <Pencil size={13} /> Edit
                          </button>
                        )}
                        <button
                          className="btn btn-sm"
                          title="Duplicate / Repeat Bill with next invoice number"
                          onClick={() => populateFormFromInvoice(inv, false)}
                        >
                          <Copy size={13} /> Repeat
                        </button>
                        {(isProf || (inv.doc_type === "delivery_challan" && inv.status === "finalized")) && inv.status !== "cancelled" && (
                          <button className="btn btn-sm btn-primary" onClick={() => onConvertDcToInvoice(inv)}>
                            → GST Bill
                          </button>
                        )}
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
          totalItems={filteredInvoices.length}
          page={safePage}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          itemLabel="invoices"
        />
      </div>

      {showNewModal && (
        <div className="modal-backdrop" onClick={closeModal}>
          <form className="modal wide" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
            <div className="modal-header">
              <div>
                <h3>{editingInvoice ? `Edit ${editingInvoice.doc_type.replace("_", " ").toUpperCase()}` : "New GST Tax Invoice"}</h3>
                <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                  Bill / Invoice No.: <span className="mono">{editingInvoice ? editingInvoice.invoice_number : nextInvoiceNumber}</span>
                  {editingInvoice && <span style={{ marginLeft: 8, color: "var(--primary)", fontWeight: 600 }}>(number preserved)</span>}
                </div>
              </div>
              <button type="button" className="btn btn-sm" onClick={closeModal}>
                <X size={15} />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field">
                  <label>Document Type</label>
                  <select
                    className="select"
                    value={docType}
                    onChange={(e) => setDocType(e.target.value as UiDocType)}
                  >
                    <option value="tax_invoice">GST Tax Invoice</option>
                    <option value="proforma">Proforma Invoice (Pre-Bill)</option>
                    <option value="bill_of_supply">Bill of Supply</option>
                    <option value="delivery_challan">Delivery Challan (DC)</option>
                    <option value="credit_note">Credit Note (GST Return/Adj.)</option>
                  </select>
                </div>
                <div className="field">
                  <label>Detected GST Mode</label>
                  <div
                    className={`badge ${
                      totals.supplyType === "intra_state" ? "badge-indigo" : "badge-amber"
                    }`}
                    style={{ height: 36, justifyContent: "center", borderRadius: 8, fontSize: 12.5 }}
                  >
                    {totals.supplyType === "intra_state"
                      ? "Intra-State: CGST + SGST"
                      : "Inter-State: IGST"}
                  </div>
                </div>
                <div className="field">
                  <label>Customer *</label>
                  <select
                    className="select"
                    value={customerId}
                    onChange={(e) => handleCustomerSelect(e.target.value)}
                  >
                    {state.customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Place of Supply *</label>
                  <select
                    className="select"
                    value={placeOfSupply}
                    onChange={(e) => setPlaceOfSupply(e.target.value)}
                  >
                    {STATE_OPTIONS.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th style={{ minWidth: 220 }}>Item / Job Description</th>
                      <th style={{ width: 95 }}>HSN/SAC</th>
                      <th style={{ width: 78 }}>Unit</th>
                      <th style={{ width: 85 }}>Qty</th>
                      <th style={{ width: 105 }}>Rate (₹)</th>
                      <th style={{ width: 92 }}>Disc (%)</th>
                      <th style={{ width: 98 }}>GST %</th>
                      <th className="num" style={{ width: 110 }}>Total</th>
                      <th style={{ width: 42 }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((line, idx) => (
                      <tr key={line.id}>
                        <td>
                          {(state.rateCard.length > 0 || state.autoPress.parts.length > 0) && (
                            <select
                              className="select"
                              style={{ padding: "4px 7px", fontSize: 11.5, marginBottom: 5 }}
                              defaultValue=""
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val.startsWith("ap:")) {
                                  const part = state.autoPress.parts.find((p) => p.id === val.slice(3));
                                  if (part) {
                                    updateLine(line.id, {
                                      description: part.part_name,
                                      hsnSacCode: part.hsn_sac_code,
                                      unit: "PCS",
                                      unitPrice: String(part.rate),
                                      gstRatePercent: String(part.gst_rate_percent),
                                    });
                                  }
                                } else {
                                  const preset = state.rateCard.find((r) => r.id === val);
                                  if (preset) {
                                    updateLine(line.id, {
                                      description: preset.name,
                                      hsnSacCode: preset.hsn_sac_code,
                                      unit: preset.unit,
                                      unitPrice: String(preset.default_rate),
                                      gstRatePercent: String(preset.gst_rate_percent),
                                    });
                                  }
                                }
                                e.target.value = "";
                              }}
                            >
                              <option value="">⚡ Pick Rate Card / Auto Press Part...</option>
                              {state.autoPress.parts.length > 0 && (
                                <optgroup label="Auto Press Part Master (Contract Rates)">
                                  {state.autoPress.parts.map((p) => (
                                    <option key={`ap-${p.id}`} value={`ap:${p.id}`}>
                                      {p.part_no} — {p.part_name} — ₹{p.rate.toFixed(2)} ({p.gst_rate_percent}%)
                                    </option>
                                  ))}
                                </optgroup>
                              )}
                              {state.rateCard.length > 0 && (
                                <optgroup label="Print / General Rate Card">
                                  {state.rateCard.map((r) => (
                                    <option key={r.id} value={r.id}>
                                      {r.name} — ₹{r.default_rate} ({r.gst_rate_percent}%)
                                    </option>
                                  ))}
                                </optgroup>
                              )}
                            </select>
                          )}
                          <input
                            className="input"
                            required
                            placeholder="e.g. Visiting Cards 350 GSM"
                            value={line.description}
                            onChange={(e) => updateLine(line.id, { description: e.target.value })}
                          />
                        </td>
                        <td>
                          <input
                            className="input mono"
                            value={line.hsnSacCode}
                            onChange={(e) => updateLine(line.id, { hsnSacCode: e.target.value })}
                          />
                        </td>
                        <td>
                          <input
                            className="input"
                            value={line.unit}
                            onChange={(e) => updateLine(line.id, { unit: e.target.value })}
                          />
                        </td>
                        <td>
                          <input
                            className="input"
                            type="number"
                            min="0.01"
                            step="any"
                            value={line.quantity}
                            onChange={(e) => updateLine(line.id, { quantity: e.target.value })}
                          />
                        </td>
                        <td>
                          <input
                            className="input"
                            type="number"
                            min="0"
                            step="0.01"
                            value={line.unitPrice}
                            onChange={(e) => updateLine(line.id, { unitPrice: e.target.value })}
                          />
                        </td>
                        <td>
                          <input
                            className="input"
                            type="number"
                            min="0"
                            max="100"
                            step="0.1"
                            value={line.discountPercent}
                            onChange={(e) => updateLine(line.id, { discountPercent: e.target.value, discountAmount: "0" })}
                            title="Line discount percentage"
                          />
                          {effectiveLineDiscount(line) > 0 && (
                            <div style={{ fontSize: 10.5, color: "var(--success)", marginTop: 2 }}>
                              −{formatInr(effectiveLineDiscount(line))}
                            </div>
                          )}
                        </td>
                        <td style={{ minWidth: 98 }}>
                          <GstRateInput
                            value={line.gstRatePercent}
                            onChange={(val) => updateLine(line.id, { gstRatePercent: val })}
                          />
                        </td>
                        <td className="num">
                          <strong>{formatInr(totals.lines[idx]?.lineTotal ?? 0)}</strong>
                        </td>
                        <td>
                          {lines.length > 1 && (
                            <button
                              type="button"
                              className="btn btn-sm btn-danger"
                              onClick={() => setLines((prev) => prev.filter((x) => x.id !== line.id))}
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setLines((prev) => [...prev, emptyLine()])}
                >
                  <Plus size={14} /> Add Line Item
                </button>
              </div>

              <div className="split-2-1">
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <div className="form-grid">
                    <div className="field">
                      <label>Delivery Status</label>
                      <select
                        className="select"
                        value={deliveryStatus}
                        onChange={(e) =>
                          setDeliveryStatus(e.target.value as Invoice["delivery_status"])
                        }
                      >
                        <option value="not_delivered">Not Delivered</option>
                        <option value="part_delivered">Part Delivered</option>
                        <option value="delivered">Delivered</option>
                      </select>
                    </div>
                    <div className="field">
                      <label>
                        Apply Customer Advance{" "}
                        <span style={{ color: availableAdvance > 0 ? "var(--success)" : "var(--text-subtle)" }}>
                          (Avail: {formatInr(availableAdvance)})
                        </span>
                      </label>
                      <input
                        className="input"
                        type="number"
                        min="0"
                        max={availableAdvance}
                        step="0.01"
                        disabled={availableAdvance <= 0}
                        value={advanceToApply}
                        onChange={(e) => setAdvanceToApply(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="form-grid" style={{ paddingTop: 6, borderTop: "1px dashed var(--border)" }}>
                    <div className="field">
                      <label>Buyer PO / Order No.</label>
                      <input className="input mono" placeholder="PO/26-27/114" value={poNumber} onChange={(e) => setPoNumber(e.target.value)} />
                    </div>
                    <div className="field">
                      <label>PO Date</label>
                      <input className="input" type="date" value={poDate} onChange={(e) => setPoDate(e.target.value)} />
                    </div>
                    <div className="field">
                      <label>Transport / Courier Name</label>
                      <input className="input" placeholder="e.g. Self Tempo / VRL" value={transportName} onChange={(e) => setTransportName(e.target.value)} />
                    </div>
                    <div className="field">
                      <label>Vehicle No.</label>
                      <input className="input mono" placeholder="MH-04-JK-4821" value={vehicleNo} onChange={(e) => setVehicleNo(e.target.value)} />
                    </div>
                    <div className="field">
                      <label>Freight / Packing Charges (₹)</label>
                      <input className="input" type="number" min="0" step="0.01" value={freightCharges} onChange={(e) => setFreightCharges(e.target.value)} />
                    </div>
                    <div className="field" style={{ justifyContent: "center", gap: 8 }}>
                      <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                        <input type="checkbox" checked={isRcm} onChange={(e) => setIsRcm(e.target.checked)} />
                        Reverse Charge (RCM)
                      </label>
                      <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                        <input type="checkbox" checked={isLutExport} onChange={(e) => setIsLutExport(e.target.checked)} />
                        Zero-Rated Export (LUT)
                      </label>
                    </div>
                  </div>
                  <div className="field">
                    <label>Invoice Notes / Payment Terms</label>
                    <textarea
                      className="textarea"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                    />
                  </div>
                </div>
                <div className="summary-box">
                  <div className="summary-row">
                    <span>Taxable Value</span>
                    <span>{formatInr(totals.taxableAmount)}</span>
                  </div>
                  {totals.supplyType === "intra_state" ? (
                    <>
                      <div className="summary-row">
                        <span>CGST</span>
                        <span>{formatInr(totals.cgstAmount)}</span>
                      </div>
                      <div className="summary-row">
                        <span>SGST</span>
                        <span>{formatInr(totals.sgstAmount)}</span>
                      </div>
                    </>
                  ) : (
                    <div className="summary-row">
                      <span>IGST</span>
                      <span>{formatInr(totals.igstAmount)}</span>
                    </div>
                  )}
                  <div className="summary-row">
                    <span>Round Off</span>
                    <span>{formatInr(totals.roundOff)}</span>
                  </div>
                  <div className="summary-row total">
                    <span>Grand Total</span>
                    <span>{formatInr(totals.grandTotal)}</span>
                  </div>
                  {clampedAdvance > 0 && (
                    <>
                      <div className="summary-row" style={{ color: "var(--success)", fontWeight: 600 }}>
                        <span>Less: Advance Adjusted</span>
                        <span>−{formatInr(clampedAdvance)}</span>
                      </div>
                      <div className="summary-row" style={{ fontWeight: 800 }}>
                        <span>Net Balance Due</span>
                        <span>{formatInr(netBalanceDue)}</span>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={closeModal}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                {editingInvoice ? "Update Invoice" : "Finalize & Save Invoice"}
              </button>
            </div>
          </form>
        </div>
      )}
      {showRecurringModal && (
        <div className="modal-backdrop" onClick={() => setShowRecurringModal(false)}>
          <div className="modal wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{tr(state.language, "btn_recurring")} (Monthly Retainers)</h3>
              <button type="button" className="btn btn-sm" onClick={() => setShowRecurringModal(false)}><X size={15} /></button>
            </div>
            <div className="modal-body" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <form
                className="form-grid-3"
                style={{ alignItems: "end" }}
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!recTitle.trim() || !recDesc.trim() || !recCustomerId) return;
                  onAddRecurring({
                    id: newUuid(),
                    title: recTitle.trim(),
                    customer_id: recCustomerId,
                    description: recDesc.trim(),
                    hsn_sac_code: recHsn.trim() || "4911",
                    unit: recUnit.trim().toUpperCase() || "JOB",
                    quantity: Math.max(1, Number(recQty) || 1),
                    unit_price: Math.max(0, Number(recRate) || 0),
                    gst_rate_percent: Number(recGst) || 12,
                    cycle: recCycle,
                    next_due_date: new Date().toISOString().slice(0, 10),
                    last_generated_at: null,
                    active: true,
                  });
                  setRecTitle(""); setRecDesc("");
                }}
              >
                <div className="field"><label>Plan Title *</label><input className="input" required placeholder="Monthly Labels" value={recTitle} onChange={(e) => setRecTitle(e.target.value)} /></div>
                <div className="field"><label>Customer</label><select className="select" value={recCustomerId} onChange={(e) => setRecCustomerId(e.target.value)}>{state.customers.filter((c) => !c.is_deleted).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
                <div className="field"><label>Cycle</label><select className="select" value={recCycle} onChange={(e) => setRecCycle(e.target.value as RecurringInvoice["cycle"])}><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="yearly">Yearly</option></select></div>
                <div className="field span-2"><label>Line Description *</label><input className="input" required placeholder="Product Label Rolls 5,000 pcs" value={recDesc} onChange={(e) => setRecDesc(e.target.value)} /></div>
                <div className="field"><label>Qty / Rate / GST%</label>
                  <div style={{ display: "flex", gap: 4 }}>
                    <input className="input" style={{ width: 64 }} type="number" min="1" value={recQty} onChange={(e) => setRecQty(e.target.value)} />
                    <input className="input" style={{ width: 88 }} type="number" min="0" value={recRate} onChange={(e) => setRecRate(e.target.value)} />
                    <GstRateInput value={recGst} onChange={setRecGst} style={{ width: 88 }} />
                  </div>
                </div>
                <div className="field"><label>HSN</label><input className="input mono" value={recHsn} onChange={(e) => setRecHsn(e.target.value)} /></div>
                <div className="field"><label>Unit</label><input className="input" value={recUnit} onChange={(e) => setRecUnit(e.target.value)} /></div>
                <div className="field"><button type="submit" className="btn btn-primary"><Plus size={14} /> Add Recurring</button></div>
              </form>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Title / Item</th><th>Customer</th><th>Cycle</th><th className="num">Amount (ex-GST)</th><th>Next Due</th><th>Actions</th></tr></thead>
                  <tbody>
                    {state.recurringInvoices.length === 0 ? (
                      <tr><td colSpan={6} className="empty-state">{tr(state.language, "lbl_no_records")}</td></tr>
                    ) : state.recurringInvoices.map((rec) => {
                      const cust = customerMap.get(rec.customer_id);
                      return (
                        <tr key={rec.id}>
                          <td><strong>{rec.title}</strong><div style={{ fontSize: 11.5, color: "var(--text-subtle)" }}>{rec.description}</div></td>
                          <td>{cust?.name ?? "Customer"}</td>
                          <td><span className="badge badge-indigo">{rec.cycle}</span></td>
                          <td className="num">{formatInr(rec.quantity * rec.unit_price)}</td>
                          <td className="nowrap">{formatDate(rec.next_due_date)}</td>
                          <td>
                            <div className="toolbar" style={{ gap: 6, flexWrap: "nowrap" }}>
                              <button
                                type="button"
                                className="btn btn-sm btn-primary"
                                onClick={() => {
                                  onGenerateRecurring(rec);
                                  setShowRecurringModal(false);
                                }}
                              >
                                Generate Bill
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-danger"
                                onClick={() =>
                                  setConfirmDialog({
                                    title: `Delete "${rec.title}"?`,
                                    message: "Stop this recurring billing template?",
                                    confirmLabel: tr(state.language, "delete_label"),
                                    tone: "danger",
                                    onConfirm: () => onDeleteRecurring(rec.id),
                                  })
                                }
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setShowRecurringModal(false)}>{tr(state.language, "lbl_close")}</button>
            </div>
          </div>
        </div>
      )}

      {showBulkPrint && (
        <InvoiceBulkPrintModal
          invoices={state.invoices.filter((i) => selectedIds.includes(i.id))}
          state={state}
          onClose={() => setShowBulkPrint(false)}
        />
      )}

      {confirmDialog && (
        <ConfirmDialog dialog={confirmDialog} onClose={() => setConfirmDialog(null)} />
      )}
    </>
  );
}
