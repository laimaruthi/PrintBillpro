import { useEffect, useState } from "react";
import { getIndianFinancialYear } from "@press-billing/core";
import type { Material } from "@press-billing/schema";
import { AlertTriangle, ArrowDown, ArrowLeftRight, ArrowUp, Download, FileText, Paperclip, Pencil, Plus, Printer, Trash2, Upload, Wallet, X } from "lucide-react";
import { ConfirmDialog, type ConfirmDialogData } from "./ConfirmDialog";
import { GstRateInput } from "./GstRateInput";
import { SearchInput } from "./SearchInput";
import { getPageSlice, loadSavedPageSize, TablePagination } from "./TablePagination";
import { downloadCsv, parseCsvRows } from "../store/csv";
import { formatDate, formatInr, newUuid } from "../store/format";
import { getNextNumberFromState } from "../store/numbering";
import { tr } from "../store/i18n";
import type {
  ExpenseCategory,
  ExpenseRecord,
  LocalBranch,
  LocalState,
  PurchaseOrder,
  RateCardItem,
  StockTransferRecord,
  Vendor,
  VendorPayment,
} from "../store/types";

interface InventoryExpensesViewProps {
  state: LocalState;
  branches: LocalBranch[];
  allMaterials: Material[];
  canEditFinancials: boolean;
  onAddMaterial: (mat: Material) => void;
  onUpdateMaterial: (mat: Material) => void;
  onUpdateMaterialSku: (materialId: string, sku: string) => void;
  onDeleteMaterial: (matId: string) => void;
  onAdjustStock: (materialId: string, delta: number, reason: string) => void;
  onTransferStock: (materialId: string, toBranchId: string, qty: number, notes: string) => void;
  onAddExpense: (exp: ExpenseRecord) => void;
  onUpdateExpense: (exp: ExpenseRecord) => void;
  onDeleteExpense: (expId: string) => void;
  onAddRateCardItem: (item: RateCardItem) => void;
  onBulkImportRateCard: (items: RateCardItem[]) => void;
  onDeleteRateCardItem: (itemId: string) => void;
  onAddVendor: (vendor: Vendor) => void;
  onUpdateVendor: (vendor: Vendor) => void;
  onDeleteVendor: (vendorId: string) => void;
  onAddVendorPayment: (payment: VendorPayment) => void;
  onAddPurchaseOrder: (po: PurchaseOrder) => void;
  onUpdatePoStatus: (poId: string, status: PurchaseOrder["status"]) => void;
  onConvertPoToBillAndStock: (po: PurchaseOrder) => void;
  onDeletePurchaseOrder: (poId: string) => void;
}

const EXPENSE_LABELS: Record<ExpenseCategory, string> = {
  paper_purchase: "Paper Purchase",
  ink_plates: "Ink & Plates",
  electricity: "Electricity",
  outsource_finishing: "Outsource Finishing",
  maintenance: "Machine Maintenance",
  salary: "Staff Salary",
  other: "Other Expense",
};

export function InventoryExpensesView({
  state,
  branches,
  allMaterials,
  canEditFinancials,
  onAddMaterial,
  onUpdateMaterial,
  onUpdateMaterialSku,
  onDeleteMaterial,
  onAdjustStock,
  onTransferStock,
  onAddExpense,
  onUpdateExpense,
  onDeleteExpense,
  onAddRateCardItem,
  onBulkImportRateCard,
  onDeleteRateCardItem,
  onAddVendor,
  onUpdateVendor,
  onDeleteVendor,
  onAddVendorPayment,
  onAddPurchaseOrder,
  onUpdatePoStatus,
  onConvertPoToBillAndStock,
  onDeletePurchaseOrder,
}: InventoryExpensesViewProps) {
  const [subTab, setSubTab] = useState<"inventory" | "expenses" | "vendors" | "po" | "ratecard">("inventory");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(() => loadSavedPageSize(50));
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogData | null>(null);
  const [editingMaterial, setEditingMaterial] = useState<Material | null>(null);

  useEffect(() => {
    setPage(1);
  }, [subTab, pageSize]);
  const [editingExpense, setEditingExpense] = useState<ExpenseRecord | null>(null);
  const [statementVendor, setStatementVendor] = useState<Vendor | null>(null);

  // Vendors state
  const [showVendorModal, setShowVendorModal] = useState(false);
  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null);
  const [vName, setVName] = useState("");
  const [vGstin, setVGstin] = useState("");
  const [vPhone, setVPhone] = useState("");
  const [vEmail, setVEmail] = useState("");
  const [vAddress, setVAddress] = useState("");
  const [vOpening, setVOpening] = useState("0");
  const [vNotes, setVNotes] = useState("");
  const [payVendor, setPayVendor] = useState<Vendor | null>(null);
  const [vpAmount, setVpAmount] = useState("");
  const [vpMode, setVpMode] = useState<VendorPayment["mode"]>("bank_transfer");
  const [vpRef, setVpRef] = useState("");
  const [vpNotes, setVpNotes] = useState("");

  // PO state
  const [showPoModal, setShowPoModal] = useState(false);
  const [previewPo, setPreviewPo] = useState<PurchaseOrder | null>(null);
  const [poVendorId, setPoVendorId] = useState(state.vendors[0]?.id ?? "");
  const [poExpectedDate, setPoExpectedDate] = useState(new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10));
  const [poDesc, setPoDesc] = useState("");
  const [poHsn, setPoHsn] = useState("4810");
  const [poQty, setPoQty] = useState("10");
  const [poUnit, setPoUnit] = useState("REAM");
  const [poRate, setPoRate] = useState("1650");
  const [poGst, setPoGst] = useState("12");
  const [poNotes, setPoNotes] = useState("");
  const [rcName, setRcName] = useState("");
  const [rcHsn, setRcHsn] = useState("4911");
  const [rcUnit, setRcUnit] = useState("PCS");
  const [rcRate, setRcRate] = useState("");
  const [rcGst, setRcGst] = useState("12");
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferMatId, setTransferMatId] = useState(allMaterials[0]?.id ?? "");
  const [transferToBranchId, setTransferToBranchId] = useState(branches[1]?.id ?? branches[0]?.id ?? "");
  const [transferQty, setTransferQty] = useState("100");
  const [transferNotes, setTransferNotes] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [showMatModal, setShowMatModal] = useState(false);
  const [showExpModal, setShowExpModal] = useState(false);

  // Material form
  const [matName, setMatName] = useState("");
  const [matSku, setMatSku] = useState("");
  const [matCategory, setMatCategory] = useState<Material["category"]>("paper");
  const [matUnit, setMatUnit] = useState("SHEETS");
  const [matGsm, setMatGsm] = useState("170");
  const [matSize, setMatSize] = useState("23×36 in");
  const [matStock, setMatStock] = useState("500");
  const [matReorder, setMatReorder] = useState("200");
  const [matRate, setMatRate] = useState("4.5");

  // Expense form
  const [expCategory, setExpCategory] = useState<ExpenseCategory>("paper_purchase");
  const [expVendor, setExpVendor] = useState("");
  const [expVendorGstin, setExpVendorGstin] = useState("");
  const [expBillNo, setExpBillNo] = useState("");
  const [expTaxable, setExpTaxable] = useState("");
  const [expGstRate, setExpGstRate] = useState("12");
  const [expInterState, setExpInterState] = useState(false);
  const [expMode, setExpMode] = useState<ExpenseRecord["mode"]>("upi");
  const [expNotes, setExpNotes] = useState("");
  const [expBillFileName, setExpBillFileName] = useState<string | null>(null);
  const [expBillFilePreview, setExpBillFilePreview] = useState<string | null>(null);

  const activeSales = state.invoices
    .filter((i) => !i.is_deleted && i.status === "finalized" && i.doc_type !== "delivery_challan" && i.doc_type !== "credit_note")
    .reduce((sum, i) => sum + i.total_amount, 0);
  const creditNotes = state.invoices
    .filter((i) => !i.is_deleted && i.status === "finalized" && i.doc_type === "credit_note")
    .reduce((sum, i) => sum + i.total_amount, 0);
  const totalExpenses = state.expenses.reduce((sum, e) => sum + e.amount, 0);
  const netProfit = activeSales - creditNotes - totalExpenses;
  const lowStockCount = state.materials.filter((m) => m.stock_qty <= m.reorder_level).length;

  function openAddMaterial() {
    setEditingMaterial(null);
    setMatName("");
    setMatSku("");
    setMatCategory("paper");
    setMatUnit("SHEETS");
    setMatGsm("170");
    setMatSize("23×36 in");
    setMatStock("500");
    setMatReorder("200");
    setMatRate("4.5");
    setShowMatModal(true);
  }

  function openEditMaterial(m: Material) {
    setEditingMaterial(m);
    setMatName(m.name);
    setMatSku(state.materialSkus[m.id] ?? "");
    setMatCategory(m.category);
    setMatUnit(m.unit);
    setMatGsm(m.gsm ? String(m.gsm) : "");
    setMatSize(m.size_label ?? "");
    setMatStock(String(m.stock_qty));
    setMatReorder(String(m.reorder_level));
    setMatRate(String(m.default_rate));
    setShowMatModal(true);
  }

  function handleSaveMaterial(e: React.FormEvent) {
    e.preventDefault();
    if (!matName.trim()) return;
    const now = new Date().toISOString();
    if (editingMaterial) {
      onUpdateMaterial({
        ...editingMaterial,
        name: matName.trim(),
        category: matCategory,
        unit: matUnit.trim().toUpperCase() || "PCS",
        hsn_code: matCategory === "paper" ? "4810" : editingMaterial.hsn_code,
        gsm: matCategory === "paper" ? Number(matGsm) || null : null,
        size_label: matSize.trim() || null,
        stock_qty: Math.max(0, Number(matStock) || 0),
        reorder_level: Math.max(0, Number(matReorder) || 0),
        default_rate: Math.max(0, Number(matRate) || 0),
        updated_at: now,
        sync_status: "pending",
      });
      onUpdateMaterialSku(editingMaterial.id, matSku.trim().toUpperCase());
    } else {
      const newMatId = newUuid();
      onAddMaterial({
        id: newMatId,
        company_id: state.company.id,
        branch_id: state.device.branch_id,
        name: matName.trim(),
        category: matCategory,
        unit: matUnit.trim().toUpperCase() || "PCS",
        hsn_code: matCategory === "paper" ? "4810" : null,
        gsm: matCategory === "paper" ? Number(matGsm) || null : null,
        size_label: matSize.trim() || null,
        stock_qty: Math.max(0, Number(matStock) || 0),
        reorder_level: Math.max(0, Number(matReorder) || 0),
        default_rate: Math.max(0, Number(matRate) || 0),
        created_at: now,
        updated_at: now,
        is_deleted: false,
        deleted_at: null,
        server_seq: null,
        sync_status: "pending",
      });
      onUpdateMaterialSku(newMatId, matSku.trim().toUpperCase());
    }
    setEditingMaterial(null);
    setMatName("");
    setMatSku("");
    setShowMatModal(false);
  }

  function getVendorBalance(v: Vendor) {
    const billed = state.expenses
      .filter((e) => e.vendor_name.toLowerCase() === v.name.toLowerCase())
      .reduce((s, e) => s + e.amount, 0);
    const paid = state.vendorPayments
      .filter((p) => p.vendor_id === v.id)
      .reduce((s, p) => s + p.amount, 0);
    return { billed, paid, balance: v.opening_payable + billed - paid };
  }

  function handleExportStockCsv() {
    downloadCsv(
      `inventory-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Material", "Branch", "Category", "Unit", "GSM", "Size", "Stock Qty", "Reorder Level", "Cost/Unit"],
      state.materials
        .filter((m) => !m.is_deleted)
        .map((m) => [
          m.name,
          branches.find((b) => b.id === m.branch_id)?.code ?? "HO",
          m.category,
          m.unit,
          m.gsm ?? "",
          m.size_label ?? "",
          m.stock_qty,
          m.reorder_level,
          m.default_rate,
        ]),
    );
  }

  function openAddExpense() {
    setEditingExpense(null);
    setExpCategory("paper_purchase");
    setExpVendor("");
    setExpVendorGstin("");
    setExpBillNo("");
    setExpTaxable("");
    setExpGstRate("12");
    setExpInterState(false);
    setExpMode("upi");
    setExpNotes("");
    setExpBillFileName(null);
    setExpBillFilePreview(null);
    setShowExpModal(true);
  }

  function openEditExpense(exp: ExpenseRecord) {
    setEditingExpense(exp);
    setExpCategory(exp.category);
    setExpVendor(exp.vendor_name);
    setExpVendorGstin(exp.vendor_gstin ?? "");
    setExpBillNo(exp.bill_no === "—" ? "" : exp.bill_no);
    setExpTaxable(String(exp.taxable_amount));
    setExpGstRate(String(exp.gst_rate_percent));
    setExpInterState(exp.is_inter_state);
    setExpMode(exp.mode);
    setExpNotes(exp.notes);
    setExpBillFileName(exp.vendor_bill_name ?? null);
    setExpBillFilePreview(exp.vendor_bill_preview ?? null);
    setShowExpModal(true);
  }

  function handleSaveExpense(e: React.FormEvent) {
    e.preventDefault();
    const taxable = Number(expTaxable);
    const rate = Math.max(0, Number(expGstRate) || 0);
    if (!expVendor.trim() || !Number.isFinite(taxable) || taxable <= 0) return;

    const totalTax = Math.round(taxable * rate) / 100;
    const cgst = expInterState ? 0 : Math.floor((totalTax * 100) / 2) / 100;
    const sgst = expInterState ? 0 : Math.round((totalTax - cgst) * 100) / 100;
    const igst = expInterState ? totalTax : 0;
    const total = Math.round((taxable + totalTax) * 100) / 100;

    if (editingExpense) {
      onUpdateExpense({
        ...editingExpense,
        category: expCategory,
        vendor_name: expVendor.trim(),
        vendor_gstin: expVendorGstin.trim().toUpperCase() || null,
        bill_no: expBillNo.trim() || getNextNumberFromState(state, "expense_bill"),
        taxable_amount: taxable,
        gst_rate_percent: rate,
        is_inter_state: expInterState,
        cgst_amount: cgst,
        sgst_amount: sgst,
        igst_amount: igst,
        amount: total,
        mode: expMode,
        notes: expNotes.trim(),
        vendor_bill_name: expBillFileName,
        vendor_bill_preview: expBillFilePreview,
      });
    } else {
      onAddExpense({
        id: newUuid(),
        branch_id: state.device.branch_id,
        date: new Date().toISOString(),
        category: expCategory,
        vendor_name: expVendor.trim(),
        vendor_gstin: expVendorGstin.trim().toUpperCase() || null,
        bill_no: expBillNo.trim() || getNextNumberFromState(state, "expense_bill"),
        taxable_amount: taxable,
        gst_rate_percent: rate,
        is_inter_state: expInterState,
        cgst_amount: cgst,
        sgst_amount: sgst,
        igst_amount: igst,
        amount: total,
        mode: expMode,
        notes: expNotes.trim(),
        vendor_bill_name: expBillFileName,
        vendor_bill_preview: expBillFilePreview,
      });
    }
    setEditingExpense(null);
    setExpVendor("");
    setExpVendorGstin("");
    setExpBillNo("");
    setExpTaxable("");
    setExpNotes("");
    setExpBillFileName(null);
    setExpBillFilePreview(null);
    setShowExpModal(false);
  }

  function handleExportExpensesCsv() {
    downloadCsv(
      `expenses-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Date", "Category", "Vendor", "Vendor GSTIN", "Bill #", "Taxable", "CGST", "SGST", "IGST", "Total", "Mode", "Notes"],
      state.expenses.map((e) => [
        formatDate(e.date),
        EXPENSE_LABELS[e.category],
        e.vendor_name,
        e.vendor_gstin ?? "",
        e.bill_no,
        e.taxable_amount.toFixed(2),
        e.cgst_amount.toFixed(2),
        e.sgst_amount.toFixed(2),
        e.igst_amount.toFixed(2),
        e.amount.toFixed(2),
        e.mode,
        e.notes,
      ]),
    );
  }

  function handleDownloadRateCardSample() {
    downloadCsv(
      "sample-rate-card.csv",
      ["name", "hsn_sac_code", "unit", "default_rate", "gst_rate_percent"],
      [
        ["Visiting Card Matte 1000 pcs", "4911", "BOX", "450", "12"],
        ["A5 Flyers 130 GSM 1000 pcs", "4911", "PACK", "1600", "12"],
      ],
    );
  }

  function handleImportRateCardCsv(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      const { rows } = parseCsvRows(String(reader.result));
      const items: RateCardItem[] = [];
      for (const r of rows) {
        const name = (r.name || r.item || r.description || "").trim();
        const rate = Number(r.default_rate || r.rate || 0);
        if (!name || !Number.isFinite(rate) || rate < 0) continue;
        items.push({
          id: newUuid(),
          name,
          hsn_sac_code: (r.hsn_sac_code || r.hsn || "4911").trim(),
          unit: (r.unit || "PCS").trim().toUpperCase(),
          default_rate: rate,
          gst_rate_percent: Number(r.gst_rate_percent || r.gst || 12) || 12,
        });
      }
      if (items.length > 0) onBulkImportRateCard(items);
    };
    reader.readAsText(file);
  }

  return (
    <>
      <div className="grid-3">
        <div className="kpi-card">
          <div className="kpi-top"><span>Low Stock Alerts</span></div>
          <div className="kpi-value" style={{ color: lowStockCount > 0 ? "var(--danger)" : "var(--success)" }}>
            {lowStockCount}
          </div>
          <div className="kpi-meta">{state.materials.length} tracked materials</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span>Total Expenses & Purchases</span></div>
          <div className="kpi-value">{formatInr(totalExpenses)}</div>
          <div className="kpi-meta">{state.expenses.length} recorded vendor bills</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span>Estimated Net Profit</span></div>
          <div className="kpi-value" style={{ color: netProfit >= 0 ? "var(--success)" : "var(--danger)" }}>
            {formatInr(netProfit)}
          </div>
          <div className="kpi-meta">Net Sales − Expenses/Purchases</div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="tabs" style={{ flexWrap: "wrap" }}>
            <button
              type="button"
              className={`tab ${subTab === "inventory" ? "active" : ""}`}
              onClick={() => setSubTab("inventory")}
            >
              Stock ({state.materials.length})
            </button>
            {canEditFinancials && (
              <>
                <button
                  type="button"
                  className={`tab ${subTab === "expenses" ? "active" : ""}`}
                  onClick={() => setSubTab("expenses")}
                >
                  Purchases & Expenses ({state.expenses.length})
                </button>
                <button
                  type="button"
                  className={`tab ${subTab === "vendors" ? "active" : ""}`}
                  onClick={() => setSubTab("vendors")}
                >
                  Vendors & Ledger ({state.vendors.length})
                </button>
                <button
                  type="button"
                  className={`tab ${subTab === "po" ? "active" : ""}`}
                  onClick={() => setSubTab("po")}
                >
                  Purchase Orders ({state.purchaseOrders.length})
                </button>
              </>
            )}
            <button
              type="button"
              className={`tab ${subTab === "ratecard" ? "active" : ""}`}
              onClick={() => setSubTab("ratecard")}
            >
              Rate Card ({state.rateCard.length})
            </button>
          </div>
          {subTab === "inventory" ? (
            <div className="toolbar" style={{ gap: 8 }}>
              <button type="button" className="btn btn-sm" onClick={handleExportStockCsv}>
                <Download size={14} /> {tr(state.language, "export_csv")}
              </button>
              {branches.length > 1 && (
                <button
                  className="btn btn-sm"
                  onClick={() => {
                    const firstMat = allMaterials[0];
                    setTransferMatId(firstMat?.id ?? "");
                    const other = branches.find((b) => b.id !== firstMat?.branch_id) ?? branches[0];
                    setTransferToBranchId(other?.id ?? "");
                    setShowTransferModal(true);
                  }}
                >
                  <ArrowLeftRight size={14} /> Transfer Stock
                </button>
              )}
              <button className="btn btn-primary btn-sm" onClick={openAddMaterial}>
                <Plus size={14} /> Add Material
              </button>
            </div>
          ) : subTab === "expenses" ? (
            <div className="toolbar" style={{ gap: 8 }}>
              <button type="button" className="btn btn-sm" onClick={handleExportExpensesCsv}>
                <Download size={14} /> {tr(state.language, "export_csv")}
              </button>
              <button className="btn btn-primary btn-sm" onClick={openAddExpense}>
                <Plus size={14} /> Record Expense
              </button>
            </div>
          ) : subTab === "vendors" ? (
            <button
              className="btn btn-primary btn-sm"
              onClick={() => {
                setEditingVendor(null);
                setVName(""); setVGstin(""); setVPhone(""); setVEmail(""); setVAddress(""); setVOpening("0"); setVNotes("");
                setShowVendorModal(true);
              }}
            >
              <Plus size={14} /> Add Vendor
            </button>
          ) : subTab === "po" ? (
            <button
              className="btn btn-primary btn-sm"
              disabled={state.vendors.length === 0}
              onClick={() => {
                setPoVendorId(state.vendors[0]?.id ?? "");
                setPoDesc(""); setPoQty("10"); setPoRate("1650"); setPoNotes("");
                setShowPoModal(true);
              }}
            >
              <Plus size={14} /> Create PO
            </button>
          ) : (
            <div className="toolbar" style={{ gap: 8 }}>
              <button type="button" className="btn btn-sm" onClick={handleDownloadRateCardSample}>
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
                    if (file) handleImportRateCardCsv(file);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
          )}
        </div>

        <div className="toolbar" style={{ marginBottom: 14 }}>
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder={subTab === "inventory" ? "Search / scan SKU barcode, paper..." : subTab === "ratecard" ? "Search rate card item..." : "Search vendor, bill #..."}
            maxWidth={280}
          />
          {subTab === "expenses" && (
            <>
              <input className="input" type="date" style={{ width: 145, padding: "6px 8px" }} value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
              <input className="input" type="date" style={{ width: 145, padding: "6px 8px" }} value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
            </>
          )}
        </div>

        {subTab === "vendors" ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Supplier / Vendor</th>
                  <th>GSTIN</th>
                  <th>Phone</th>
                  <th className="num">Opening</th>
                  <th className="num">Billed</th>
                  <th className="num">Paid</th>
                  <th className="num">Payable</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {state.vendors
                  .filter((v) => {
                    const q = searchQuery.trim().toLowerCase();
                    return !q || v.name.toLowerCase().includes(q) || (v.gstin ?? "").toLowerCase().includes(q);
                  })
                  .map((v) => {
                    const bal = getVendorBalance(v);
                    return (
                      <tr key={v.id}>
                        <td>
                          <strong>{v.name}</strong>
                          {v.address && <div style={{ fontSize: 11.5, color: "var(--text-subtle)" }}>{v.address}</div>}
                        </td>
                        <td className="mono">{v.gstin ?? "Unregistered"}</td>
                        <td>{v.phone ?? "—"}</td>
                        <td className="num">{formatInr(v.opening_payable)}</td>
                        <td className="num">{formatInr(bal.billed)}</td>
                        <td className="num" style={{ color: "var(--success)" }}>{formatInr(bal.paid)}</td>
                        <td className="num">
                          <strong style={{ color: bal.balance > 0 ? "var(--danger)" : "var(--success)" }}>
                            {formatInr(bal.balance)}
                          </strong>
                        </td>
                        <td>
                          <div className="toolbar" style={{ gap: 6, flexWrap: "nowrap" }}>
                            <button
                              type="button"
                              className="btn btn-sm"
                              title={tr(state.language, "btn_vendor_pdf")}
                              onClick={() => setStatementVendor(v)}
                            >
                              <FileText size={13} /> Ledger
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => {
                                setPayVendor(v);
                                setVpAmount(bal.balance > 0 ? String(bal.balance) : "");
                                setVpRef(""); setVpNotes("");
                              }}
                            >
                              <Wallet size={13} /> Pay
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => {
                                setEditingVendor(v);
                                setVName(v.name); setVGstin(v.gstin ?? ""); setVPhone(v.phone ?? "");
                                setVEmail(v.email ?? ""); setVAddress(v.address ?? "");
                                setVOpening(String(v.opening_payable)); setVNotes(v.notes);
                                setShowVendorModal(true);
                              }}
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-danger"
                              onClick={() =>
                                setConfirmDialog({
                                  title: `Delete vendor "${v.name}"?`,
                                  message: "Remove this supplier from your vendor directory?",
                                  confirmLabel: "Delete",
                                  tone: "danger",
                                  onConfirm: () => onDeleteVendor(v.id),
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
        ) : subTab === "po" ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>PO #</th>
                  <th>Vendor</th>
                  <th>Order Date</th>
                  <th>Expected</th>
                  <th>Item Summary</th>
                  <th className="num">Total (incl. GST)</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {state.purchaseOrders.length === 0 ? (
                  <tr><td colSpan={8} className="empty-state">No purchase orders created yet.</td></tr>
                ) : (
                  state.purchaseOrders.map((po) => {
                    const vendor = state.vendors.find((v) => v.id === po.vendor_id);
                    return (
                      <tr key={po.id}>
                        <td className="mono"><strong>{po.po_number}</strong></td>
                        <td>{vendor?.name ?? "Vendor"}</td>
                        <td className="nowrap">{formatDate(po.date)}</td>
                        <td className="nowrap">{formatDate(po.expected_date)}</td>
                        <td>{po.items[0]?.description ?? "—"}{po.items.length > 1 ? ` +${po.items.length - 1}` : ""}</td>
                        <td className="num"><strong>{formatInr(po.total_amount)}</strong></td>
                        <td>
                          <select
                            className="select"
                            style={{ padding: "4px 6px", fontSize: 12, minWidth: 105 }}
                            value={po.status}
                            onChange={(e) => onUpdatePoStatus(po.id, e.target.value as PurchaseOrder["status"])}
                          >
                            <option value="draft">Draft</option>
                            <option value="sent">Sent</option>
                            <option value="received">Received</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                        </td>
                        <td>
                          <div className="toolbar" style={{ gap: 6, flexWrap: "nowrap" }}>
                            <button type="button" className="btn btn-sm" onClick={() => setPreviewPo(po)}>
                              <FileText size={13} /> Print
                            </button>
                            {!po.converted_to_bill && po.status !== "cancelled" ? (
                              <button
                                type="button"
                                className="btn btn-sm btn-success"
                                title="Create Purchase Bill (ITC) and add stock to inventory"
                                onClick={() =>
                                  setConfirmDialog({
                                    title: `Convert ${po.po_number} to Bill & Stock?`,
                                    message: `This marks ${po.po_number} as Received, creates a Purchase/Expense bill with Input GST (ITC), and adds ${po.items.map((i) => `${i.qty} ${i.unit} ${i.description}`).join(", ")} into branch stock.`,
                                    confirmLabel: tr(state.language, "btn_convert_bill"),
                                    tone: "warning",
                                    onConfirm: () => onConvertPoToBillAndStock(po),
                                  })
                                }
                              >
                                <ArrowUp size={13} /> Bill + Stock
                              </button>
                            ) : po.converted_to_bill ? (
                              <span className="badge badge-green">Billed</span>
                            ) : null}
                            <button
                              type="button"
                              className="btn btn-sm btn-danger"
                              onClick={() =>
                                setConfirmDialog({
                                  title: `Delete ${po.po_number}?`,
                                  message: "Remove this purchase order?",
                                  confirmLabel: "Delete PO",
                                  tone: "danger",
                                  onConfirm: () => onDeletePurchaseOrder(po.id),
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
        ) : subTab === "ratecard" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <form
              className="form-grid-3"
              style={{ alignItems: "end" }}
              onSubmit={(e) => {
                e.preventDefault();
                const rate = Number(rcRate);
                if (!rcName.trim() || !Number.isFinite(rate) || rate < 0) return;
                onAddRateCardItem({
                  id: newUuid(),
                  name: rcName.trim(),
                  hsn_sac_code: rcHsn.trim() || "4911",
                  unit: rcUnit.trim().toUpperCase() || "PCS",
                  default_rate: rate,
                  gst_rate_percent: Number(rcGst) || 12,
                });
                setRcName("");
                setRcRate("");
              }}
            >
              <div className="field">
                <label>Item / Service Name *</label>
                <input className="input" required placeholder="e.g. Flyers A5 1000 pcs" value={rcName} onChange={(e) => setRcName(e.target.value)} />
              </div>
              <div className="field">
                <label>HSN / SAC</label>
                <input className="input mono" value={rcHsn} onChange={(e) => setRcHsn(e.target.value)} />
              </div>
              <div className="field">
                <label>Unit</label>
                <input className="input" value={rcUnit} onChange={(e) => setRcUnit(e.target.value)} />
              </div>
              <div className="field">
                <label>Default Rate (₹) *</label>
                <input className="input" required type="number" min="0" step="0.01" value={rcRate} onChange={(e) => setRcRate(e.target.value)} />
              </div>
              <div className="field">
                <label>GST % (Custom allowed)</label>
                <GstRateInput value={rcGst} onChange={setRcGst} />
              </div>
              <div className="field">
                <button type="submit" className="btn btn-primary"><Plus size={14} /> Add to Rate Card</button>
              </div>
            </form>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Item / Service</th><th>HSN/SAC</th><th>Unit</th><th className="num">Default Rate</th><th className="num">GST %</th><th>Remove</th></tr>
                </thead>
                <tbody>
                  {state.rateCard
                    .filter((r) => !searchQuery.trim() || r.name.toLowerCase().includes(searchQuery.trim().toLowerCase()))
                    .map((item) => (
                    <tr key={item.id}>
                      <td><strong>{item.name}</strong></td>
                      <td className="mono">{item.hsn_sac_code}</td>
                      <td>{item.unit}</td>
                      <td className="num"><strong>{formatInr(item.default_rate)}</strong></td>
                      <td className="num">{item.gst_rate_percent}%</td>
                      <td>
                        <button className="btn btn-sm btn-danger" onClick={() => onDeleteRateCardItem(item.id)}>
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : subTab === "inventory" ? (() => {
          const filteredMaterials = state.materials.filter((m) => {
            if (m.is_deleted) return false;
            const q = searchQuery.trim().toLowerCase();
            const sku = (state.materialSkus[m.id] ?? "").toLowerCase();
            return !q || m.name.toLowerCase().includes(q) || m.category.toLowerCase().includes(q) || sku.includes(q);
          });
          const { safePage: safeMatPage, pageItems: paginatedMaterials } = getPageSlice(filteredMaterials, page, pageSize);
          return (
            <>
          <div className="table-wrap scrollable-table">
            <table>
              <thead>
                <tr>
                  <th>Material</th>
                  <th>Branch</th>
                  <th>Category</th>
                  <th>Size / GSM</th>
                  <th className="num">Stock Qty</th>
                  <th className="num">Reorder At</th>
                  <th>Status</th>
                  <th>Quick Stock</th>
                </tr>
              </thead>
              <tbody>
                {paginatedMaterials.map((m) => {
                  const isLow = m.stock_qty <= m.reorder_level;
                  const bCode = branches.find((b) => b.id === m.branch_id)?.code ?? "HO";
                  return (
                    <tr key={m.id}>
                      <td>
                        <strong>{m.name}</strong>
                        <div className="mono" style={{ fontSize: 11.5, color: "var(--text-subtle)", display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginTop: 2 }}>
                          {state.materialSkus[m.id] && (
                            <span className="badge badge-slate" style={{ fontSize: 10, padding: "1px 6px" }}>
                              SKU: {state.materialSkus[m.id]}
                            </span>
                          )}
                          <span>Rate: {formatInr(m.default_rate)} / {m.unit}</span>
                        </div>
                      </td>
                      <td><span className="badge badge-slate">{bCode}</span></td>
                      <td><span className="badge badge-indigo">{m.category.replace("_", " ")}</span></td>
                      <td>{m.size_label ?? "—"}{m.gsm ? ` • ${m.gsm} GSM` : ""}</td>
                      <td className="num"><strong>{m.stock_qty.toLocaleString("en-IN")} {m.unit}</strong></td>
                      <td className="num">{m.reorder_level.toLocaleString("en-IN")}</td>
                      <td>
                        {isLow ? (
                          <span className="badge badge-red">
                            <AlertTriangle size={12} style={{ marginRight: 4 }} /> Low Stock
                          </span>
                        ) : (
                          <span className="badge badge-green">In Stock</span>
                        )}
                      </td>
                      <td>
                        <div className="toolbar" style={{ gap: 6, flexWrap: "nowrap" }}>
                          <button
                            className="btn btn-sm"
                            title="Add stock (+100)"
                            onClick={() => onAdjustStock(m.id, m.unit === "PCS" ? 10 : 100, "Stock In / Purchase")}
                          >
                            <ArrowUp size={13} /> +{m.unit === "PCS" ? 10 : 100}
                          </button>
                          <button
                            className="btn btn-sm"
                            title="Issue stock (-50)"
                            onClick={() => onAdjustStock(m.id, -(m.unit === "PCS" ? 2 : 50), "Issued to Job")}
                          >
                            <ArrowDown size={13} /> -{m.unit === "PCS" ? 2 : 50}
                          </button>
                          <button
                            className="btn btn-sm"
                            title="Edit material"
                            onClick={() => openEditMaterial(m)}
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            className="btn btn-sm btn-danger"
                            title="Delete material"
                            onClick={() =>
                              setConfirmDialog({
                                title: `Delete "${m.name}"?`,
                                message: "Remove this material from stock tracking?",
                                confirmLabel: "Delete Material",
                                tone: "danger",
                                onConfirm: () => onDeleteMaterial(m.id),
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
          <TablePagination
            totalItems={filteredMaterials.length}
            page={safeMatPage}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            itemLabel="materials"
          />
            </>
          );
        })() : (() => {
          const filteredExpenses = state.expenses.filter((exp) => {
            const q = searchQuery.trim().toLowerCase();
            if (q && !exp.vendor_name.toLowerCase().includes(q) && !exp.bill_no.toLowerCase().includes(q) && !exp.category.toLowerCase().includes(q)) return false;
            const d = exp.date.slice(0, 10);
            if (dateFrom && d < dateFrom) return false;
            if (dateTo && d > dateTo) return false;
            return true;
          });
          const { safePage: safeExpPage, pageItems: paginatedExpenses } = getPageSlice(filteredExpenses, page, pageSize);
          return (
            <>
          <div className="table-wrap scrollable-table">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Category</th>
                  <th>Vendor / Supplier</th>
                  <th>Bill #</th>
                  <th className="num">Taxable</th>
                  <th className="num">Input GST (ITC)</th>
                  <th className="num">{tr(state.language, "col_total")}</th>
                  <th>{tr(state.language, "col_actions")}</th>
                </tr>
              </thead>
              <tbody>
                {paginatedExpenses.map((exp) => {
                  const itc = exp.cgst_amount + exp.sgst_amount + exp.igst_amount;
                  return (
                  <tr key={exp.id}>
                    <td className="nowrap">{formatDate(exp.date)}</td>
                    <td><span className="badge badge-slate">{EXPENSE_LABELS[exp.category]}</span></td>
                    <td>
                      <strong>{exp.vendor_name}</strong>
                      {exp.vendor_gstin && (
                        <div className="mono" style={{ fontSize: 11, color: "var(--success)" }}>
                          GSTIN: {exp.vendor_gstin}
                        </div>
                      )}
                      {exp.vendor_bill_name && (
                        <div style={{ fontSize: 11, color: "var(--primary)", marginTop: 2, display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <Paperclip size={11} /> {exp.vendor_bill_name}
                        </div>
                      )}
                      {exp.notes && <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>{exp.notes}</div>}
                    </td>
                    <td className="mono">{exp.bill_no}</td>
                    <td className="num">{formatInr(exp.taxable_amount)}</td>
                    <td className="num" style={{ color: itc > 0 ? "var(--success)" : "var(--text-subtle)" }}>
                      {itc > 0 ? `${formatInr(itc)} (${exp.gst_rate_percent}%)` : "—"}
                    </td>
                    <td className="num"><strong style={{ color: "var(--danger)" }}>{formatInr(exp.amount)}</strong></td>
                    <td>
                      <div className="toolbar" style={{ gap: 6, flexWrap: "nowrap" }}>
                        <button
                          type="button"
                          className="btn btn-sm"
                          title={tr(state.language, "edit")}
                          onClick={() => openEditExpense(exp)}
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          title={tr(state.language, "delete_label")}
                          onClick={() =>
                            setConfirmDialog({
                              title: `Delete Bill "${exp.bill_no}"?`,
                              message: `Remove expense of ${formatInr(exp.amount)} to ${exp.vendor_name}? Input GST (ITC) will update immediately.`,
                              confirmLabel: tr(state.language, "delete_label"),
                              tone: "danger",
                              onConfirm: () => onDeleteExpense(exp.id),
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
          <TablePagination
            totalItems={filteredExpenses.length}
            page={safeExpPage}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            itemLabel="expenses"
          />
            </>
          );
        })()}
      </div>

      {state.stockTransfers.length > 0 && (
        <div className="card">
          <div className="card-header">
            <h2>Recent Branch Stock Transfers</h2>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Date</th><th>Material</th><th>Route</th><th className="num">Qty</th><th>Notes</th></tr>
              </thead>
              <tbody>
                {state.stockTransfers.slice(0, 10).map((tr: StockTransferRecord) => {
                  const fromB = branches.find((b) => b.id === tr.from_branch_id)?.code ?? "—";
                  const toB = branches.find((b) => b.id === tr.to_branch_id)?.code ?? "—";
                  return (
                    <tr key={tr.id}>
                      <td>{formatDate(tr.date)}</td>
                      <td><strong>{tr.material_name}</strong></td>
                      <td><span className="badge badge-indigo">{fromB} → {toB}</span></td>
                      <td className="num"><strong>{tr.qty} {tr.unit}</strong></td>
                      <td>{tr.notes || "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showTransferModal && (
        <div className="modal-backdrop" onClick={() => setShowTransferModal(false)}>
          <form
            className="modal"
            style={{ maxWidth: 480 }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              const qty = Number(transferQty);
              if (!transferMatId || !transferToBranchId || !Number.isFinite(qty) || qty <= 0) return;
              onTransferStock(transferMatId, transferToBranchId, qty, transferNotes.trim());
              setTransferNotes("");
              setShowTransferModal(false);
            }}
          >
            <div className="modal-header">
              <h3>Inter-Branch Stock Transfer</h3>
              <button type="button" className="btn btn-sm" onClick={() => setShowTransferModal(false)}><X size={15} /></button>
            </div>
            <div className="modal-body">
              <div className="field">
                <label>Source Material (shows current branch & qty)</label>
                <select
                  className="select"
                  value={transferMatId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setTransferMatId(id);
                    const m = allMaterials.find((x) => x.id === id);
                    const other = branches.find((b) => b.id !== m?.branch_id);
                    if (other) setTransferToBranchId(other.id);
                  }}
                >
                  {allMaterials.map((m) => {
                    const bCode = branches.find((b) => b.id === m.branch_id)?.code ?? "HO";
                    return (
                      <option key={m.id} value={m.id}>
                        [{bCode}] {m.name} ({m.stock_qty} {m.unit})
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="form-grid">
                <div className="field">
                  <label>Destination Branch</label>
                  <select className="select" value={transferToBranchId} onChange={(e) => setTransferToBranchId(e.target.value)}>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Quantity to Transfer</label>
                  <input className="input" type="number" min="1" step="any" value={transferQty} onChange={(e) => setTransferQty(e.target.value)} />
                </div>
              </div>
              <div className="field">
                <label>Transfer Note (Challan / Vehicle)</label>
                <input className="input" value={transferNotes} onChange={(e) => setTransferNotes(e.target.value)} placeholder="e.g. Sent via tempo" />
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setShowTransferModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Transfer Stock</button>
            </div>
          </form>
        </div>
      )}

      {showMatModal && (
        <div className="modal-backdrop" onClick={() => { setEditingMaterial(null); setShowMatModal(false); }}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSaveMaterial}>
            <div className="modal-header">
              <h3>{editingMaterial ? `Edit Material — ${editingMaterial.name}` : "Add Paper / Raw Material"}</h3>
              <button type="button" className="btn btn-sm" onClick={() => { setEditingMaterial(null); setShowMatModal(false); }}><X size={15} /></button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field span-2">
                  <label>Material Name *</label>
                  <input className="input" required value={matName} onChange={(e) => setMatName(e.target.value)} placeholder="e.g. Matte Art Paper 170 GSM" />
                </div>
                <div className="field">
                  <label>SKU / Barcode (Scanner-ready)</label>
                  <input className="input mono" value={matSku} onChange={(e) => setMatSku(e.target.value)} placeholder="e.g. PAP-ART-170" />
                </div>
                <div className="field">
                  <label>Category</label>
                  <select className="select" value={matCategory} onChange={(e) => setMatCategory(e.target.value as Material["category"])}>
                    <option value="paper">Paper / Card</option>
                    <option value="flex_media">Flex / Vinyl Roll</option>
                    <option value="plate">CTP Plates</option>
                    <option value="ink">Ink & Chemical</option>
                    <option value="finishing">Lamination / Finishing</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div className="field">
                  <label>Unit</label>
                  <input className="input" value={matUnit} onChange={(e) => setMatUnit(e.target.value)} placeholder="SHEETS / SQFT / PCS" />
                </div>
                <div className="field">
                  <label>GSM (if paper)</label>
                  <input className="input" type="number" value={matGsm} onChange={(e) => setMatGsm(e.target.value)} />
                </div>
                <div className="field">
                  <label>Size Label</label>
                  <input className="input" value={matSize} onChange={(e) => setMatSize(e.target.value)} />
                </div>
                <div className="field">
                  <label>Opening Stock Qty</label>
                  <input className="input" type="number" value={matStock} onChange={(e) => setMatStock(e.target.value)} />
                </div>
                <div className="field">
                  <label>Low-Stock Alert Level</label>
                  <input className="input" type="number" value={matReorder} onChange={(e) => setMatReorder(e.target.value)} />
                </div>
                <div className="field">
                  <label>Default Cost / Unit (₹)</label>
                  <input className="input" type="number" step="0.1" value={matRate} onChange={(e) => setMatRate(e.target.value)} />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => { setEditingMaterial(null); setShowMatModal(false); }}>Cancel</button>
              <button type="submit" className="btn btn-primary">{editingMaterial ? "Update Material" : "Save Material"}</button>
            </div>
          </form>
        </div>
      )}

      {showExpModal && (
        <div className="modal-backdrop" onClick={() => { setEditingExpense(null); setShowExpModal(false); }}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSaveExpense}>
            <div className="modal-header">
              <h3>{editingExpense ? `Edit Expense — ${editingExpense.vendor_name}` : "Record Expense / Vendor Purchase"}</h3>
              <button type="button" className="btn btn-sm" onClick={() => { setEditingExpense(null); setShowExpModal(false); }}><X size={15} /></button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field">
                  <label>Category</label>
                  <select className="select" value={expCategory} onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}>
                    {Object.entries(EXPENSE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Vendor / Payee *</label>
                  <input className="input" required value={expVendor} onChange={(e) => setExpVendor(e.target.value)} placeholder="e.g. Bilt Paper Mart" />
                </div>
                <div className="field">
                  <label>Vendor Bill No.</label>
                  <input className="input mono" value={expBillNo} onChange={(e) => setExpBillNo(e.target.value)} />
                </div>
                <div className="field">
                  <label>Vendor GSTIN (Optional, for ITC)</label>
                  <input className="input mono" maxLength={15} value={expVendorGstin} onChange={(e) => setExpVendorGstin(e.target.value)} placeholder="27AAPFU0939F1ZV" />
                </div>
                <div className="field">
                  <label>Taxable Amount (₹) *</label>
                  <input className="input" required type="number" min="0.01" step="0.01" value={expTaxable} onChange={(e) => setExpTaxable(e.target.value)} placeholder="3750" />
                </div>
                <div className="field">
                  <label>Input GST Rate (ITC % — custom allowed)</label>
                  <GstRateInput value={expGstRate} onChange={setExpGstRate} />
                </div>
                <div className="field">
                  <label>Supply Type</label>
                  <select className="select" value={expInterState ? "igst" : "cgst"} onChange={(e) => setExpInterState(e.target.value === "igst")}>
                    <option value="cgst">Intra-State (Input CGST + SGST)</option>
                    <option value="igst">Inter-State (Input IGST)</option>
                  </select>
                </div>
                <div className="field">
                  <label>Payment Mode</label>
                  <select className="select" value={expMode} onChange={(e) => setExpMode(e.target.value as ExpenseRecord["mode"])}>
                    <option value="upi">UPI</option>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="cash">Cash</option>
                    <option value="cheque">Cheque</option>
                    <option value="card">Card</option>
                  </select>
                </div>
                <div className="field span-2">
                  <label>Attach Vendor Bill Photo / PDF (Optional)</label>
                  <label className="btn btn-sm" style={{ width: "fit-content", cursor: "pointer" }}>
                    <Upload size={14} /> {expBillFileName ?? "Choose File"}
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      style={{ display: "none" }}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setExpBillFileName(file.name);
                        if (file.type.startsWith("image/") && file.size < 1_500_000) {
                          const reader = new FileReader();
                          reader.onload = () => setExpBillFilePreview(String(reader.result));
                          reader.readAsDataURL(file);
                        } else {
                          setExpBillFilePreview(null);
                        }
                      }}
                    />
                  </label>
                </div>
                <div className="field span-2">
                  <label>Notes</label>
                  <textarea className="textarea" value={expNotes} onChange={(e) => setExpNotes(e.target.value)} />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => { setEditingExpense(null); setShowExpModal(false); }}>{tr(state.language, "cancel_label")}</button>
              <button type="submit" className="btn btn-primary">{editingExpense ? "Update Expense" : "Save Expense"}</button>
            </div>
          </form>
        </div>
      )}
      {showVendorModal && (
        <div className="modal-backdrop" onClick={() => setShowVendorModal(false)}>
          <form
            className="modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              if (!vName.trim()) return;
              if (editingVendor) {
                onUpdateVendor({
                  ...editingVendor,
                  name: vName.trim(),
                  gstin: vGstin.trim().toUpperCase() || null,
                  phone: vPhone.trim() || null,
                  email: vEmail.trim() || null,
                  address: vAddress.trim() || null,
                  opening_payable: Number(vOpening) || 0,
                  notes: vNotes.trim(),
                });
              } else {
                onAddVendor({
                  id: newUuid(),
                  name: vName.trim(),
                  gstin: vGstin.trim().toUpperCase() || null,
                  phone: vPhone.trim() || null,
                  email: vEmail.trim() || null,
                  address: vAddress.trim() || null,
                  opening_payable: Number(vOpening) || 0,
                  notes: vNotes.trim(),
                  created_at: new Date().toISOString(),
                });
              }
              setShowVendorModal(false);
            }}
          >
            <div className="modal-header">
              <h3>{editingVendor ? `Edit Vendor — ${editingVendor.name}` : "Add Paper / Ink Supplier"}</h3>
              <button type="button" className="btn btn-sm" onClick={() => setShowVendorModal(false)}><X size={15} /></button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field span-2"><label>Vendor / Supplier Name *</label><input className="input" required value={vName} onChange={(e) => setVName(e.target.value)} /></div>
                <div className="field"><label>GSTIN</label><input className="input mono" maxLength={15} value={vGstin} onChange={(e) => setVGstin(e.target.value)} /></div>
                <div className="field"><label>Phone</label><input className="input" value={vPhone} onChange={(e) => setVPhone(e.target.value)} /></div>
                <div className="field"><label>Email</label><input className="input" type="email" value={vEmail} onChange={(e) => setVEmail(e.target.value)} /></div>
                <div className="field"><label>Opening Payable (₹)</label><input className="input" type="number" value={vOpening} onChange={(e) => setVOpening(e.target.value)} /></div>
                <div className="field span-2"><label>Address</label><input className="input" value={vAddress} onChange={(e) => setVAddress(e.target.value)} /></div>
                <div className="field span-2"><label>Notes</label><input className="input" value={vNotes} onChange={(e) => setVNotes(e.target.value)} /></div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setShowVendorModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">{editingVendor ? "Update Vendor" : "Save Vendor"}</button>
            </div>
          </form>
        </div>
      )}

      {payVendor && (
        <div className="modal-backdrop" onClick={() => setPayVendor(null)}>
          <form
            className="modal"
            style={{ maxWidth: 440 }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              const amt = Number(vpAmount);
              if (!Number.isFinite(amt) || amt <= 0) return;
              onAddVendorPayment({
                id: newUuid(),
                vendor_id: payVendor.id,
                date: new Date().toISOString().slice(0, 10),
                amount: amt,
                mode: vpMode,
                reference_no: vpRef.trim() || "—",
                notes: vpNotes.trim(),
              });
              setPayVendor(null);
            }}
          >
            <div className="modal-header">
              <h3>Pay Vendor — {payVendor.name}</h3>
              <button type="button" className="btn btn-sm" onClick={() => setPayVendor(null)}><X size={15} /></button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field"><label>Amount (₹) *</label><input className="input" required type="number" min="1" step="0.01" value={vpAmount} onChange={(e) => setVpAmount(e.target.value)} /></div>
                <div className="field">
                  <label>Payment Mode</label>
                  <select className="select" value={vpMode} onChange={(e) => setVpMode(e.target.value as VendorPayment["mode"])}>
                    <option value="bank_transfer">Bank Transfer / NEFT</option>
                    <option value="upi">UPI</option>
                    <option value="cheque">Cheque</option>
                    <option value="cash">Cash</option>
                  </select>
                </div>
                <div className="field span-2"><label>Reference / UTR / Cheque #</label><input className="input mono" value={vpRef} onChange={(e) => setVpRef(e.target.value)} /></div>
                <div className="field span-2"><label>Notes</label><input className="input" value={vpNotes} onChange={(e) => setVpNotes(e.target.value)} /></div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setPayVendor(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Record Vendor Payment</button>
            </div>
          </form>
        </div>
      )}

      {showPoModal && (
        <div className="modal-backdrop" onClick={() => setShowPoModal(false)}>
          <form
            className="modal"
            style={{ maxWidth: 560 }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              const qty = Math.max(1, Number(poQty) || 1);
              const rate = Math.max(0, Number(poRate) || 0);
              const gst = Math.max(0, Number(poGst) || 0);
              if (!poVendorId || !poDesc.trim()) return;
              const base = qty * rate;
              const total = Math.round((base + (base * gst) / 100) * 100) / 100;
              const fy = getIndianFinancialYear(new Date());
              onAddPurchaseOrder({
                id: newUuid(),
                po_number: getNextNumberFromState(state, "purchase_order"),
                branch_id: state.device.branch_id,
                vendor_id: poVendorId,
                date: new Date().toISOString().slice(0, 10),
                expected_date: poExpectedDate,
                status: "sent",
                items: [{ description: poDesc.trim(), hsn_code: poHsn.trim() || "4810", qty, unit: poUnit.trim().toUpperCase() || "REAM", rate, gst_percent: gst }],
                total_amount: total,
                notes: poNotes.trim(),
              });
              setShowPoModal(false);
            }}
          >
            <div className="modal-header">
              <h3>Create Purchase Order (PO)</h3>
              <button type="button" className="btn btn-sm" onClick={() => setShowPoModal(false)}><X size={15} /></button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field">
                  <label>Supplier / Vendor *</label>
                  <select className="select" value={poVendorId} onChange={(e) => setPoVendorId(e.target.value)}>
                    {state.vendors.map((v) => (<option key={v.id} value={v.id}>{v.name}</option>))}
                  </select>
                </div>
                <div className="field"><label>Expected Delivery Date</label><input className="input" type="date" value={poExpectedDate} onChange={(e) => setPoExpectedDate(e.target.value)} /></div>
                <div className="field span-2"><label>Item Description *</label><input className="input" required placeholder="e.g. 170 GSM Art Paper 23×36 in" value={poDesc} onChange={(e) => setPoDesc(e.target.value)} /></div>
                <div className="field"><label>HSN Code</label><input className="input mono" value={poHsn} onChange={(e) => setPoHsn(e.target.value)} /></div>
                <div className="field"><label>Unit</label><input className="input" value={poUnit} onChange={(e) => setPoUnit(e.target.value)} /></div>
                <div className="field"><label>Quantity</label><input className="input" type="number" min="1" value={poQty} onChange={(e) => setPoQty(e.target.value)} /></div>
                <div className="field"><label>Rate / Unit (₹)</label><input className="input" type="number" min="0" step="0.01" value={poRate} onChange={(e) => setPoRate(e.target.value)} /></div>
                <div className="field"><label>GST % (Custom allowed)</label><GstRateInput value={poGst} onChange={setPoGst} /></div>
                <div className="field span-2"><label>Delivery Notes</label><input className="input" value={poNotes} onChange={(e) => setPoNotes(e.target.value)} placeholder="Deliver to HO godown..." /></div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setShowPoModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Create Purchase Order</button>
            </div>
          </form>
        </div>
      )}

      {previewPo && (() => {
        const vendor = state.vendors.find((v) => v.id === previewPo.vendor_id);
        return (
          <div className="modal-backdrop" onClick={() => setPreviewPo(null)}>
            <div className="modal wide" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header no-print">
                <h3>Purchase Order — {previewPo.po_number}</h3>
                <button type="button" className="btn btn-sm" onClick={() => setPreviewPo(null)}><X size={15} /></button>
              </div>
              <div className="modal-body">
                <div className="invoice-paper">
                  <div className="invoice-paper-head">
                    <div>
                      <h2>{state.company.legal_name}</h2>
                      <div style={{ fontSize: 12.5, color: "#475569" }}>{state.company.address}</div>
                      <div style={{ fontSize: 12, marginTop: 4 }}>GSTIN: {state.company.gstin ?? "Unregistered"}</div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontSize: 16, fontWeight: 800 }}>PURCHASE ORDER</div>
                      <div className="mono" style={{ fontWeight: 700, marginTop: 4 }}>{previewPo.po_number}</div>
                      <div style={{ fontSize: 12 }}>Date: {formatDate(previewPo.date)}</div>
                      <div style={{ fontSize: 12 }}>Expected: {formatDate(previewPo.expected_date)}</div>
                    </div>
                  </div>
                  <div className="invoice-meta-grid">
                    <div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>Vendor / Supplier</div>
                      <strong>{vendor?.name ?? "Vendor"}</strong>
                      {vendor?.address && <div>{vendor.address}</div>}
                      <div>GSTIN: {vendor?.gstin ?? "Unregistered"}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>Status</div>
                      <strong>{previewPo.status.toUpperCase()}</strong>
                    </div>
                  </div>
                  <table>
                    <thead><tr><th>#</th><th>Description</th><th>HSN</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">GST %</th><th className="num">Total</th></tr></thead>
                    <tbody>
                      {previewPo.items.map((it, idx) => {
                        const base = it.qty * it.rate;
                        const tot = base + (base * it.gst_percent) / 100;
                        return (
                          <tr key={idx}>
                            <td>{idx + 1}</td>
                            <td>{it.description}</td>
                            <td className="mono">{it.hsn_code}</td>
                            <td className="num">{it.qty} {it.unit}</td>
                            <td className="num">{formatInr(it.rate)}</td>
                            <td className="num">{it.gst_percent}%</td>
                            <td className="num"><strong>{formatInr(tot)}</strong></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 14 }}>
                    <div className="summary-box" style={{ width: 260 }}>
                      <div className="summary-row total"><span>PO Total</span><span>{formatInr(previewPo.total_amount)}</span></div>
                    </div>
                  </div>
                  {previewPo.notes && <div style={{ marginTop: 14, fontSize: 12 }}><strong>Notes:</strong> {previewPo.notes}</div>}
                </div>
              </div>
              <div className="modal-footer no-print">
                <button type="button" className="btn" onClick={() => setPreviewPo(null)}>Close</button>
                <button type="button" className="btn btn-primary" onClick={() => window.print()}><Printer size={15} /> Print / Save PDF</button>
              </div>
            </div>
          </div>
        );
      })()}

      {statementVendor && (() => {
        const bills = state.expenses.filter(
          (e) => e.vendor_name.toLowerCase() === statementVendor.name.toLowerCase(),
        );
        const pays = state.vendorPayments.filter((p) => p.vendor_id === statementVendor.id);
        const ledger = [
          ...bills.map((b) => ({
            id: b.id,
            date: b.date,
            label: `PURCHASE BILL ${b.bill_no} (${EXPENSE_LABELS[b.category]})`,
            credit: b.amount,
            debit: 0,
          })),
          ...pays.map((p) => ({
            id: p.id,
            date: p.date,
            label: `PAYMENT ${state.vendorPaymentNumbers[p.id] ?? ""} (${p.mode.toUpperCase()})${p.reference_no ? ` • ${p.reference_no}` : ""}`.trim(),
            credit: 0,
            debit: p.amount,
          })),
        ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
        let running = statementVendor.opening_payable;
        return (
          <div className="modal-backdrop" onClick={() => setStatementVendor(null)}>
            <div className="modal wide" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header no-print">
                <h3>Vendor Ledger Statement — {statementVendor.name}</h3>
                <button type="button" className="btn btn-sm" onClick={() => setStatementVendor(null)}><X size={15} /></button>
              </div>
              <div className="modal-body">
                <div className="invoice-paper">
                  <div className="invoice-paper-head">
                    <div>
                      <h2>{state.company.legal_name}</h2>
                      <div style={{ fontSize: 12.5, color: "#475569" }}>Supplier / Vendor Statement of Account</div>
                    </div>
                    <div style={{ textAlign: "right", fontSize: 12.5 }}>
                      <strong>{statementVendor.name}</strong>
                      <div>GSTIN: {statementVendor.gstin ?? "Unregistered"}</div>
                      {statementVendor.phone && <div>{statementVendor.phone}</div>}
                    </div>
                  </div>
                  <table>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Particulars</th>
                        <th className="num">Billed (Cr ₹)</th>
                        <th className="num">Paid (Dr ₹)</th>
                        <th className="num">Payable Bal. (₹)</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>—</td>
                        <td><strong>Opening Payable</strong></td>
                        <td className="num">—</td>
                        <td className="num">—</td>
                        <td className="num"><strong>{formatInr(running)}</strong></td>
                      </tr>
                      {ledger.map((row) => {
                        running = running + row.credit - row.debit;
                        return (
                          <tr key={row.id}>
                            <td className="nowrap">{formatDate(row.date)}</td>
                            <td>{row.label}</td>
                            <td className="num">{row.credit > 0 ? formatInr(row.credit) : "—"}</td>
                            <td className="num" style={{ color: "var(--success)" }}>{row.debit > 0 ? formatInr(row.debit) : "—"}</td>
                            <td className="num"><strong>{formatInr(running)}</strong></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="modal-footer no-print">
                <button type="button" className="btn" onClick={() => setStatementVendor(null)}>{tr(state.language, "lbl_close")}</button>
                <button type="button" className="btn btn-primary" onClick={() => window.print()}><Printer size={15} /> {tr(state.language, "print_pdf")}</button>
              </div>
            </div>
          </div>
        );
      })()}

      {confirmDialog && (
        <ConfirmDialog dialog={confirmDialog} onClose={() => setConfirmDialog(null)} />
      )}
    </>
  );
}
