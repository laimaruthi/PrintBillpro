import { useEffect, useMemo, useState } from "react";
import {
  calculateJobPrice,
  formatJobNumber,
  getIndianFinancialYear,
  type PrintJobSpec,
  type PrintJobType,
} from "@press-billing/core";
import type { Job } from "@press-billing/schema";
import { Calculator, Download, FilePlus2, FileText, IndianRupee, MessageCircle, Paperclip, Pencil, Plus, Printer, QrCode, Trash2, Truck, Upload, X } from "lucide-react";
import { ConfirmDialog, type ConfirmDialogData } from "./ConfirmDialog";
import { SearchInput } from "./SearchInput";
import { getPageSlice, loadSavedPageSize, TablePagination } from "./TablePagination";
import { QRCodeSVG } from "qrcode.react";
import { downloadCsv } from "../store/csv";
import { formatDate, formatInr, newUuid } from "../store/format";
import { getDeliveryMeta, getJobAdvancePaid } from "../store/helpers";
import { getNextNumberFromState } from "../store/numbering";
import { tr } from "../store/i18n";
import { DEMO_IDS } from "../store/seed";
import type { JobActualCost, LocalJobFile, LocalState } from "../store/types";

interface JobsViewProps {
  state: LocalState;
  canBill: boolean;
  showNewModal: boolean;
  onSetShowNewModal: (open: boolean) => void;
  onAddJob: (job: Job) => void;
  onUpdateJob: (job: Job) => void;
  onDeleteJob: (jobId: string) => void;
  onUpdateJobStatus: (jobId: string, status: Job["status"]) => void;
  onAssignJobMachine: (jobId: string, machineId: string) => void;
  onSaveJobActualCost: (jobId: string, cost: JobActualCost) => void;
  onRecordJobDelivery: (jobId: string, deliveredQty: number) => void;
  onAddJobFile: (file: LocalJobFile) => void;
  onConvertJobToInvoice: (job: Job) => void;
}

const JOB_STATUSES: Job["status"][] = [
  "estimate",
  "approved",
  "designing",
  "printing",
  "finishing",
  "ready",
  "delivered",
  "cancelled",
];

export function JobsView({
  state,
  canBill,
  showNewModal,
  onSetShowNewModal,
  onAddJob,
  onUpdateJob,
  onDeleteJob,
  onUpdateJobStatus,
  onAssignJobMachine,
  onSaveJobActualCost,
  onRecordJobDelivery,
  onAddJobFile,
  onConvertJobToInvoice,
}: JobsViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | Job["status"]>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(() => loadSavedPageSize(50));

  useEffect(() => {
    setPage(1);
  }, [searchQuery, statusFilter, pageSize]);
  const [editingJob, setEditingJob] = useState<Job | null>(null);
  const [costJob, setCostJob] = useState<Job | null>(null);
  const [cPaper, setCPaper] = useState("0");
  const [cInk, setCInk] = useState("0");
  const [cOutsource, setCOutsource] = useState("0");
  const [cLabour, setCLabour] = useState("0");
  const [cNotes, setCNotes] = useState("");
  const [deliveryJob, setDeliveryJob] = useState<Job | null>(null);
  const [deliveryQtyInput, setDeliveryQtyInput] = useState("0");
  const [filesJob, setFilesJob] = useState<Job | null>(null);
  const [qrJob, setQrJob] = useState<Job | null>(null);
  const [quoteJob, setQuoteJob] = useState<Job | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogData | null>(null);
  const [saveAsEstimate, setSaveAsEstimate] = useState(false);
  const enabledTypes = state.company.enabled_job_types as PrintJobType[];
  const [customerId, setCustomerId] = useState(state.customers[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [jobType, setJobType] = useState<PrintJobType>(enabledTypes[0] ?? "offset");
  const [quantity, setQuantity] = useState("1000");
  const [marginPercent, setMarginPercent] = useState("15");
  const [notes, setNotes] = useState("");

  // Offset fields
  const [sheets, setSheets] = useState("500");
  const [wastageSheets, setWastageSheets] = useState("50");
  const [paperRate, setPaperRate] = useState("2.5");
  const [plateCount, setPlateCount] = useState("4");
  const [plateRate, setPlateRate] = useState("200");
  const [colorSides, setColorSides] = useState<"1+0" | "1+1" | "2+0" | "2+2" | "4+0" | "4+4">("4+0");
  const [impressionRate, setImpressionRate] = useState("500");
  const [finishingCost, setFinishingCost] = useState("300");

  // Digital fields
  const [duplex, setDuplex] = useState(true);
  const [clickRate, setClickRate] = useState("6");

  // Flex fields
  const [width, setWidth] = useState("10");
  const [height, setHeight] = useState("4");
  const [dimUnit, setDimUnit] = useState<"ft" | "in">("ft");
  const [ratePerSqFt, setRatePerSqFt] = useState("16");
  const [eyeletCost, setEyeletCost] = useState("60");
  const [designCost, setDesignCost] = useState("250");

  // Packaging fields
  const [dieSetupCost, setDieSetupCost] = useState("1800");
  const [screenCost, setScreenCost] = useState("600");
  const [unitMatCost, setUnitMatCost] = useState("4");
  const [unitConvCost, setUnitConvCost] = useState("2.5");

  // Custom fields
  const [customRate, setCustomRate] = useState("12");
  const [setupCost, setSetupCost] = useState("0");

  const pricing = useMemo(() => {
    const qty = Math.max(1, Number(quantity) || 1);
    const margin = Math.max(0, Number(marginPercent) || 0);
    let spec: PrintJobSpec;

    switch (jobType) {
      case "offset":
        spec = {
          jobType: "offset",
          quantity: qty,
          sheets: Math.max(0, Number(sheets) || 0),
          wastageSheets: Math.max(0, Number(wastageSheets) || 0),
          paperRatePerSheet: Math.max(0, Number(paperRate) || 0),
          plateCount: Math.max(0, Number(plateCount) || 0),
          ratePerPlate: Math.max(0, Number(plateRate) || 0),
          colorSides,
          impressionRatePerThousand: Math.max(0, Number(impressionRate) || 0),
          finishingCost: Math.max(0, Number(finishingCost) || 0),
          marginPercent: margin,
        };
        break;
      case "digital":
        spec = {
          jobType: "digital",
          quantity: qty,
          sheets: Math.max(0, Number(sheets) || 0),
          duplex,
          clickRatePerSide: Math.max(0, Number(clickRate) || 0),
          paperRatePerSheet: Math.max(0, Number(paperRate) || 0),
          finishingCost: Math.max(0, Number(finishingCost) || 0),
          marginPercent: margin,
        };
        break;
      case "flex":
        spec = {
          jobType: "flex",
          quantity: qty,
          width: Math.max(0, Number(width) || 0),
          height: Math.max(0, Number(height) || 0),
          dimensionUnit: dimUnit,
          ratePerSqFt: Math.max(0, Number(ratePerSqFt) || 0),
          eyeletCost: Math.max(0, Number(eyeletCost) || 0),
          designCost: Math.max(0, Number(designCost) || 0),
          marginPercent: margin,
        };
        break;
      case "packaging":
        spec = {
          jobType: "packaging",
          quantity: qty,
          dieSetupCost: Math.max(0, Number(dieSetupCost) || 0),
          screenOrPlateCost: Math.max(0, Number(screenCost) || 0),
          unitMaterialCost: Math.max(0, Number(unitMatCost) || 0),
          unitConversionCost: Math.max(0, Number(unitConvCost) || 0),
          finishingCost: Math.max(0, Number(finishingCost) || 0),
          marginPercent: margin,
        };
        break;
      case "custom":
        spec = {
          jobType: "custom",
          quantity: qty,
          unitRate: Math.max(0, Number(customRate) || 0),
          setupCost: Math.max(0, Number(setupCost) || 0),
          marginPercent: margin,
        };
        break;
    }

    return { spec, result: calculateJobPrice(spec) };
  }, [
    jobType,
    quantity,
    marginPercent,
    sheets,
    wastageSheets,
    paperRate,
    plateCount,
    plateRate,
    colorSides,
    impressionRate,
    finishingCost,
    duplex,
    clickRate,
    width,
    height,
    dimUnit,
    ratePerSqFt,
    eyeletCost,
    designCost,
    dieSetupCost,
    screenCost,
    unitMatCost,
    unitConvCost,
    customRate,
    setupCost,
  ]);

  function openEditJob(job: Job) {
    setEditingJob(job);
    setCustomerId(job.customer_id);
    setTitle(job.title);
    setJobType(job.job_type as PrintJobType);
    setQuantity(String(job.quantity));
    setNotes(job.notes ?? "");
    setSaveAsEstimate(job.status === "estimate");
    onSetShowNewModal(true);
  }

  function handleSaveJob(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !customerId) return;

    const now = new Date().toISOString();
    if (editingJob) {
      onUpdateJob({
        ...editingJob,
        customer_id: customerId,
        title: title.trim(),
        job_type: jobType,
        quantity: pricing.result.quantity,
        print_specs: pricing.spec as unknown as Record<string, unknown>,
        estimated_amount: pricing.result.totalPrice,
        notes: notes.trim() || null,
        updated_at: now,
        sync_status: "pending",
      });
    } else {
      const jobNumber = getNextNumberFromState(state, saveAsEstimate ? "quotation" : "job");
      const job: Job = {
        id: newUuid(),
        company_id: state.company.id,
        branch_id: state.device.branch_id,
        customer_id: customerId,
        job_number: jobNumber,
        title: title.trim(),
        job_type: jobType,
        status: saveAsEstimate ? "estimate" : "approved",
        quantity: pricing.result.quantity,
        delivered_qty: 0,
        delivery_status: "not_delivered",
        due_date: new Date(Date.now() + 3 * 86_400_000).toISOString(),
        print_specs: pricing.spec as unknown as Record<string, unknown>,
        estimated_amount: pricing.result.totalPrice,
        notes: notes.trim() || null,
        assigned_to_user_id: DEMO_IDS.userId,
        created_at: now,
        updated_at: now,
        is_deleted: false,
        deleted_at: null,
        server_seq: null,
        sync_status: "pending",
      };
      onAddJob(job);
    }

    setEditingJob(null);
    setTitle("");
    setNotes("");
    onSetShowNewModal(false);
  }

  function handleExportJobsCsv() {
    downloadCsv(
      `jobs-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Job #", "Title", "Customer", "Type", "Machine", "Qty", "Delivered Qty", "Delivery Status", "Estimate Amount", "Advance Paid", "Status"],
      state.jobs
        .filter((j) => !j.is_deleted)
        .map((j) => [
          j.job_number,
          j.title,
          customerMap.get(j.customer_id)?.name ?? "",
          j.job_type,
          state.machines.find((m) => m.id === state.jobMachines[j.id])?.name ?? "Unassigned",
          j.quantity,
          j.delivered_qty,
          j.delivery_status,
          j.estimated_amount.toFixed(2),
          getJobAdvancePaid(state, j.id).toFixed(2),
          j.status,
        ]),
    );
  }

  const customerMap = new Map(state.customers.map((c) => [c.id, c]));

  return (
    <>
      <div className="card">
        <div className="card-header">
          <div>
            <h2>Press Job Cards & Production Pipeline</h2>
            <div style={{ fontSize: 12.5, color: "var(--text-subtle)", marginTop: 2 }}>
              Estimate Offset, Digital, Flex, Packaging, or Custom jobs and convert directly into GST invoices.
            </div>
          </div>
          <div className="toolbar" style={{ gap: 8 }}>
            <button type="button" className="btn" onClick={handleExportJobsCsv}>
              <Download size={15} /> {tr(state.language, "export_csv")}
            </button>
            <button
              className="btn btn-primary"
              onClick={() => {
                setEditingJob(null);
                setTitle("");
                setNotes("");
                onSetShowNewModal(true);
              }}
            >
              <Plus size={15} /> New Job / Estimate
            </button>
          </div>
        </div>

        <div className="toolbar" style={{ marginBottom: 14 }}>
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search job #, title, customer..."
            maxWidth={290}
          />
          <select className="select" style={{ width: 155, padding: "6px 8px" }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}>
            <option value="all">All Statuses</option>
            {JOB_STATUSES.map((st) => (
              <option key={st} value={st}>{st.charAt(0).toUpperCase() + st.slice(1)}</option>
            ))}
          </select>
        </div>

        {(() => {
          const filteredJobs = state.jobs.filter((j) => {
            if (j.is_deleted) return false;
            if (statusFilter !== "all" && j.status !== statusFilter) return false;
            const q = searchQuery.trim().toLowerCase();
            if (!q) return true;
            const custName = customerMap.get(j.customer_id)?.name ?? "";
            return j.job_number.toLowerCase().includes(q) || j.title.toLowerCase().includes(q) || custName.toLowerCase().includes(q);
          });
          const { safePage: safeJobPage, pageItems: paginatedJobs } = getPageSlice(filteredJobs, page, pageSize);
          return (
            <>
        <div className="table-wrap scrollable-table">
          <table>
            <thead>
              <tr>
                <th>Job # / Type</th>
                <th>Job Title & Customer</th>
                <th>Machine</th>
                <th className="num">Qty</th>
                <th className="num">Estimate / Adv.</th>
                <th>Delivery Status</th>
                <th>Production</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {paginatedJobs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="empty-state">No jobs match the current filter.</td>
                </tr>
              ) : (
                paginatedJobs.map((job) => {
                const advPaid = getJobAdvancePaid(state, job.id);
                const deliveryMeta = getDeliveryMeta(job.delivery_status);
                const pct = Math.min(100, Math.round((job.delivered_qty / job.quantity) * 100));
                return (
                <tr key={job.id}>
                  <td>
                    <div className="mono" style={{ fontWeight: 600 }}>{job.job_number}</div>
                    <span className="badge badge-indigo" style={{ marginTop: 3, fontSize: 10, padding: "2px 6px" }}>
                      {job.job_type}
                    </span>
                  </td>
                  <td>
                    <strong>{job.title}</strong>
                    <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                      {customerMap.get(job.customer_id)?.name ?? "Customer"}
                    </div>
                  </td>
                  <td>
                    <select
                      className="select"
                      style={{ padding: "5px 7px", fontSize: 12, minWidth: 145 }}
                      value={state.jobMachines[job.id] ?? ""}
                      onChange={(e) => onAssignJobMachine(job.id, e.target.value)}
                    >
                      <option value="">Unassigned</option>
                      {state.machines.map((m) => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </select>
                  </td>
                  <td className="num">{job.quantity.toLocaleString("en-IN")}</td>
                  <td className="num">
                    <strong>{formatInr(job.estimated_amount)}</strong>
                    {advPaid > 0 && (
                      <div style={{ fontSize: 11.5, color: "var(--success)", fontWeight: 600 }}>
                        Adv: {formatInr(advPaid)}
                      </div>
                    )}
                    {(() => {
                      const ac = state.jobActualCosts[job.id];
                      if (!ac) return null;
                      const spent = ac.paper_cost + ac.ink_plate_cost + ac.outsource_cost + ac.labour_other_cost;
                      const profit = job.estimated_amount - spent;
                      const pctMargin = job.estimated_amount > 0 ? Math.round((profit / job.estimated_amount) * 100) : 0;
                      return (
                        <div style={{ fontSize: 11, fontWeight: 700, color: profit >= 0 ? "var(--success)" : "var(--danger)", marginTop: 2 }}>
                          Profit: {formatInr(profit)} ({pctMargin}%)
                        </div>
                      );
                    })()}
                  </td>
                  <td style={{ minWidth: 155 }}>
                    <span className={`badge ${deliveryMeta.badgeClass}`}>
                      {deliveryMeta.label}
                    </span>
                    <div className="progress-track">
                      <div
                        className={`progress-fill ${
                          job.delivery_status === "delivered"
                            ? "done"
                            : job.delivery_status === "part_delivered"
                              ? "part"
                              : ""
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div style={{ fontSize: 11, color: "var(--text-subtle)", marginTop: 3 }}>
                      {job.delivered_qty.toLocaleString("en-IN")} / {job.quantity.toLocaleString("en-IN")} ({pct}%)
                    </div>
                  </td>
                  <td>
                    <select
                      className="select"
                      style={{ padding: "5px 8px", fontSize: 12.5, minWidth: 125 }}
                      value={job.status}
                      onChange={(e) => onUpdateJobStatus(job.id, e.target.value as Job["status"])}
                    >
                      {JOB_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st.charAt(0).toUpperCase() + st.slice(1)}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <div className="toolbar" style={{ gap: 6, flexWrap: "nowrap" }}>
                      <button
                        className="btn btn-sm"
                        onClick={() => {
                          setDeliveryJob(job);
                          setDeliveryQtyInput(String(job.delivered_qty));
                        }}
                      >
                        <Truck size={14} /> Delivery
                      </button>
                      <button
                        className="btn btn-sm"
                        title="Artwork & Proof Files"
                        onClick={() => setFilesJob(job)}
                      >
                        <Paperclip size={14} /> {state.jobFiles.filter((f) => f.job_id === job.id).length}
                      </button>
                      <button
                        className="btn btn-sm"
                        title="Job Card QR Ticket"
                        onClick={() => setQrJob(job)}
                      >
                        <QrCode size={14} />
                      </button>
                      <button
                        className="btn btn-sm"
                        title={tr(state.language, "btn_profit")}
                        onClick={() => {
                          const existing = state.jobActualCosts[job.id];
                          setCPaper(String(existing?.paper_cost ?? 0));
                          setCInk(String(existing?.ink_plate_cost ?? 0));
                          setCOutsource(String(existing?.outsource_cost ?? 0));
                          setCLabour(String(existing?.labour_other_cost ?? 0));
                          setCNotes(existing?.notes ?? "");
                          setCostJob(job);
                        }}
                      >
                        <IndianRupee size={13} /> Cost
                      </button>
                      <button
                        className="btn btn-sm"
                        title="Printable Quotation / Estimate PDF"
                        onClick={() => setQuoteJob(job)}
                      >
                        <FileText size={14} /> Quote
                      </button>
                      <button
                        className="btn btn-sm"
                        title="Edit job card"
                        onClick={() => openEditJob(job)}
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        className="btn btn-sm btn-danger"
                        title="Delete job card"
                        onClick={() =>
                          setConfirmDialog({
                            title: `Delete "${job.job_number}"?`,
                            message: `Delete job "${job.title}"? This soft-deletes the job card safely.`,
                            confirmLabel: "Delete Job",
                            tone: "danger",
                            onConfirm: () => onDeleteJob(job.id),
                          })
                        }
                      >
                        <Trash2 size={13} />
                      </button>
                      {canBill && (
                        <button
                          className="btn btn-sm"
                          onClick={() => onConvertJobToInvoice(job)}
                        >
                          <FilePlus2 size={14} /> Bill GST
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
          totalItems={filteredJobs.length}
          page={safeJobPage}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          itemLabel="jobs"
        />
            </>
          );
        })()}
      </div>

      {deliveryJob && (
        <div className="modal-backdrop" onClick={() => setDeliveryJob(null)}>
          <form
            className="modal"
            style={{ maxWidth: 460 }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              const qty = Math.max(0, Math.min(deliveryJob.quantity, Number(deliveryQtyInput) || 0));
              onRecordJobDelivery(deliveryJob.id, qty);
              setDeliveryJob(null);
            }}
          >
            <div className="modal-header">
              <h3>Update Delivery — {deliveryJob.job_number}</h3>
              <button type="button" className="btn btn-sm" onClick={() => setDeliveryJob(null)}>
                <X size={15} />
              </button>
            </div>
            <div className="modal-body">
              <div style={{ fontSize: 13.5 }}>
                <strong>{deliveryJob.title}</strong>
                <div style={{ color: "var(--text-subtle)", marginTop: 2 }}>
                  Total Ordered: <strong>{deliveryJob.quantity.toLocaleString("en-IN")}</strong> units
                </div>
              </div>
              <div className="field">
                <label>Delivered Quantity (so far)</label>
                <input
                  className="input"
                  type="number"
                  min="0"
                  max={deliveryJob.quantity}
                  step="any"
                  value={deliveryQtyInput}
                  onChange={(e) => setDeliveryQtyInput(e.target.value)}
                />
              </div>
              <div className="toolbar">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setDeliveryQtyInput("0")}
                >
                  Not Delivered (0)
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setDeliveryQtyInput(String(Math.round(deliveryJob.quantity / 2)))}
                >
                  50% Part
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-success"
                  onClick={() => setDeliveryQtyInput(String(deliveryJob.quantity))}
                >
                  Full Delivered ({deliveryJob.quantity})
                </button>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setDeliveryJob(null)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Save Delivery Status
              </button>
            </div>
          </form>
        </div>
      )}

      {showNewModal && (
        <div className="modal-backdrop" onClick={() => { setEditingJob(null); onSetShowNewModal(false); }}>
          <form className="modal wide" onClick={(e) => e.stopPropagation()} onSubmit={handleSaveJob}>
            <div className="modal-header">
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Calculator size={18} />
                <h3>{editingJob ? `Edit Job Card — ${editingJob.job_number}` : "New Press Job Card & Live Estimator"}</h3>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setEditingJob(null);
                  onSetShowNewModal(false);
                }}
              >
                <X size={15} />
              </button>
            </div>
            <div className="modal-body">
              <div className="tabs">
                {enabledTypes.map((type) => (
                  <button
                    key={type}
                    type="button"
                    className={`tab ${jobType === type ? "active" : ""}`}
                    onClick={() => setJobType(type)}
                  >
                    {type === "flex"
                      ? "Flex / Banner (sq.ft.)"
                      : type.charAt(0).toUpperCase() + type.slice(1)}
                  </button>
                ))}
              </div>

              <div className="split-2-1">
                <div className="form-grid">
                  <div className="field span-2">
                    <label>Customer *</label>
                    <select
                      className="select"
                      value={customerId}
                      onChange={(e) => setCustomerId(e.target.value)}
                    >
                      {state.customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} (State {c.state_code})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field span-2">
                    <label>Job Title *</label>
                    <input
                      className="input"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Tri-Fold Brochure A4 Gloss"
                    />
                  </div>
                  <div className="field">
                    <label>Order Quantity</label>
                    <input
                      className="input"
                      type="number"
                      min="1"
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label>Profit Margin (%)</label>
                    <input
                      className="input"
                      type="number"
                      min="0"
                      value={marginPercent}
                      onChange={(e) => setMarginPercent(e.target.value)}
                    />
                  </div>

                  {jobType === "offset" && (
                    <>
                      <div className="field">
                        <label>Sheets</label>
                        <input className="input" type="number" value={sheets} onChange={(e) => setSheets(e.target.value)} />
                      </div>
                      <div className="field">
                        <label>Wastage Sheets</label>
                        <input className="input" type="number" value={wastageSheets} onChange={(e) => setWastageSheets(e.target.value)} />
                      </div>
                      <div className="field">
                        <label>Paper Rate / Sheet (₹)</label>
                        <input className="input" type="number" step="0.1" value={paperRate} onChange={(e) => setPaperRate(e.target.value)} />
                      </div>
                      <div className="field">
                        <label>Color Sides</label>
                        <select className="select" value={colorSides} onChange={(e) => setColorSides(e.target.value as typeof colorSides)}>
                          <option value="1+0">1+0 (Single Color)</option>
                          <option value="1+1">1+1</option>
                          <option value="2+0">2+0</option>
                          <option value="2+2">2+2</option>
                          <option value="4+0">4+0 (CMYK 1 Side)</option>
                          <option value="4+4">4+4 (CMYK Both Sides)</option>
                        </select>
                      </div>
                      <div className="field">
                        <label>Plates Count</label>
                        <input className="input" type="number" value={plateCount} onChange={(e) => setPlateCount(e.target.value)} />
                      </div>
                      <div className="field">
                        <label>Rate / Plate (₹)</label>
                        <input className="input" type="number" value={plateRate} onChange={(e) => setPlateRate(e.target.value)} />
                      </div>
                      <div className="field">
                        <label>Impression Rate / 1000 (₹)</label>
                        <input className="input" type="number" value={impressionRate} onChange={(e) => setImpressionRate(e.target.value)} />
                      </div>
                      <div className="field">
                        <label>Finishing & Binding (₹)</label>
                        <input className="input" type="number" value={finishingCost} onChange={(e) => setFinishingCost(e.target.value)} />
                      </div>
                    </>
                  )}

                  {jobType === "digital" && (
                    <>
                      <div className="field">
                        <label>Print Sheets</label>
                        <input className="input" type="number" value={sheets} onChange={(e) => setSheets(e.target.value)} />
                      </div>
                      <div className="field">
                        <label>Print Side</label>
                        <select className="select" value={duplex ? "duplex" : "single"} onChange={(e) => setDuplex(e.target.value === "duplex")}>
                          <option value="single">Single Side</option>
                          <option value="duplex">Duplex (Both Sides)</option>
                        </select>
                      </div>
                      <div className="field">
                        <label>Click Rate / Side (₹)</label>
                        <input className="input" type="number" step="0.1" value={clickRate} onChange={(e) => setClickRate(e.target.value)} />
                      </div>
                      <div className="field">
                        <label>Media Rate / Sheet (₹)</label>
                        <input className="input" type="number" step="0.1" value={paperRate} onChange={(e) => setPaperRate(e.target.value)} />
                      </div>
                      <div className="field span-2">
                        <label>Finishing / Lamination (₹)</label>
                        <input className="input" type="number" value={finishingCost} onChange={(e) => setFinishingCost(e.target.value)} />
                      </div>
                    </>
                  )}

                  {jobType === "flex" && (
                    <>
                      <div className="field">
                        <label>Width</label>
                        <input className="input" type="number" step="0.1" value={width} onChange={(e) => setWidth(e.target.value)} />
                      </div>
                      <div className="field">
                        <label>Height</label>
                        <input className="input" type="number" step="0.1" value={height} onChange={(e) => setHeight(e.target.value)} />
                      </div>
                      <div className="field">
                        <label>Dimension Unit</label>
                        <select className="select" value={dimUnit} onChange={(e) => setDimUnit(e.target.value as "ft" | "in")}>
                          <option value="ft">Feet (ft)</option>
                          <option value="in">Inches (in)</option>
                        </select>
                      </div>
                      <div className="field">
                        <label>Rate / Sq.Ft. (₹)</label>
                        <input className="input" type="number" step="0.5" value={ratePerSqFt} onChange={(e) => setRatePerSqFt(e.target.value)} />
                      </div>
                      <div className="field">
                        <label>Eyelets & Pasting (₹)</label>
                        <input className="input" type="number" value={eyeletCost} onChange={(e) => setEyeletCost(e.target.value)} />
                      </div>
                      <div className="field">
                        <label>Design Charges (₹)</label>
                        <input className="input" type="number" value={designCost} onChange={(e) => setDesignCost(e.target.value)} />
                      </div>
                    </>
                  )}

                  {jobType === "packaging" && (
                    <>
                      <div className="field">
                        <label>Die Setup Cost (₹)</label>
                        <input className="input" type="number" value={dieSetupCost} onChange={(e) => setDieSetupCost(e.target.value)} />
                      </div>
                      <div className="field">
                        <label>Screen / Plate Setup (₹)</label>
                        <input className="input" type="number" value={screenCost} onChange={(e) => setScreenCost(e.target.value)} />
                      </div>
                      <div className="field">
                        <label>Unit Material Cost (₹)</label>
                        <input className="input" type="number" step="0.1" value={unitMatCost} onChange={(e) => setUnitMatCost(e.target.value)} />
                      </div>
                      <div className="field">
                        <label>Unit Printing / Conv. (₹)</label>
                        <input className="input" type="number" step="0.1" value={unitConvCost} onChange={(e) => setUnitConvCost(e.target.value)} />
                      </div>
                      <div className="field span-2">
                        <label>Finishing Cost (₹)</label>
                        <input className="input" type="number" value={finishingCost} onChange={(e) => setFinishingCost(e.target.value)} />
                      </div>
                    </>
                  )}

                  {jobType === "custom" && (
                    <>
                      <div className="field">
                        <label>Unit Rate (₹)</label>
                        <input className="input" type="number" step="0.1" value={customRate} onChange={(e) => setCustomRate(e.target.value)} />
                      </div>
                      <div className="field">
                        <label>Setup Charges (₹)</label>
                        <input className="input" type="number" value={setupCost} onChange={(e) => setSetupCost(e.target.value)} />
                      </div>
                    </>
                  )}

                  <div className="field span-2">
                    <label>Production Notes</label>
                    <textarea
                      className="textarea"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Color instructions, paper GSM, binding notes..."
                    />
                  </div>
                </div>

                <div>
                  <div className="summary-box">
                    <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4 }}>
                      Live Cost Breakdown
                    </div>
                    {pricing.result.breakdown.map((row) => (
                      <div className="summary-row" key={row.label}>
                        <span style={{ color: "var(--text-muted)" }}>{row.label}</span>
                        <span>{formatInr(row.amount)}</span>
                      </div>
                    ))}
                    <div className="summary-row" style={{ borderTop: "1px solid var(--border)", paddingTop: 7 }}>
                      <span>Base Cost</span>
                      <strong>{formatInr(pricing.result.baseCost)}</strong>
                    </div>
                    <div className="summary-row">
                      <span>Margin ({marginPercent || 0}%)</span>
                      <span>{formatInr(pricing.result.marginAmount)}</span>
                    </div>
                    <div className="summary-row total">
                      <span>Estimated Total</span>
                      <span>{formatInr(pricing.result.totalPrice)}</span>
                    </div>
                    <div className="summary-row" style={{ fontSize: 12.5, color: "var(--text-subtle)" }}>
                      <span>Effective Unit Price</span>
                      <strong>{formatInr(pricing.result.unitPrice)} / unit</strong>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <label style={{ display: "inline-flex", alignItems: "center", gap: 6, marginRight: "auto", fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={saveAsEstimate}
                  onChange={(e) => setSaveAsEstimate(e.target.checked)}
                />
                Save as Quotation / Estimate first
              </label>
              <button type="button" className="btn" onClick={() => { setEditingJob(null); onSetShowNewModal(false); }}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                {editingJob ? "Update Job Card" : saveAsEstimate ? "Save Quotation" : "Save Job Card"}
              </button>
            </div>
          </form>
        </div>
      )}

      {filesJob && (
        <div className="modal-backdrop" onClick={() => setFilesJob(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Artwork & Proof Files — {filesJob.job_number}</h3>
              <button type="button" className="btn btn-sm" onClick={() => setFilesJob(null)}>
                <X size={15} />
              </button>
            </div>
            <div className="modal-body">
              <label
                className="btn btn-primary"
                style={{ width: "fit-content", cursor: "pointer" }}
              >
                <Upload size={15} /> Attach Artwork / PDF / PO
                <input
                  type="file"
                  accept="image/*,.pdf,.ai,.cdr,.psd"
                  style={{ display: "none" }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const fy = getIndianFinancialYear(new Date());
                    const storageKey = `${state.company.id}/${state.device.branch_id}/artwork/${fy}/${file.name}`;
                    const finish = (previewDataUrl?: string) => {
                      onAddJobFile({
                        id: newUuid(),
                        job_id: filesJob.id,
                        file_name: file.name,
                        mime_type: file.type || "application/octet-stream",
                        size_bytes: file.size,
                        file_kind: "artwork",
                        storage_key: storageKey,
                        upload_state: state.simulatedOnline ? "uploaded" : "local_only",
                        uploaded_at: new Date().toISOString(),
                        preview_data_url: previewDataUrl ?? null,
                      });
                    };
                    if (file.type.startsWith("image/") && file.size < 2_000_000) {
                      const reader = new FileReader();
                      reader.onload = () => finish(String(reader.result));
                      reader.readAsDataURL(file);
                    } else {
                      finish();
                    }
                    e.target.value = "";
                  }}
                />
              </label>

              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {state.jobFiles.filter((f) => f.job_id === filesJob.id).length === 0 ? (
                  <div className="empty-state">No artwork or proof files attached yet.</div>
                ) : (
                  state.jobFiles
                    .filter((f) => f.job_id === filesJob.id)
                    .map((f) => (
                      <div
                        key={f.id}
                        style={{
                          padding: "13px 15px",
                          border: "1px solid var(--border)",
                          borderRadius: 10,
                          background: "var(--surface-muted)",
                          display: "flex",
                          flexDirection: "column",
                          gap: 8,
                          minWidth: 0,
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: 12,
                            flexWrap: "wrap",
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0, flex: "1 1 220px" }}>
                            {f.preview_data_url && (
                              <img
                                src={f.preview_data_url}
                                alt={f.file_name}
                                style={{
                                  width: 40,
                                  height: 40,
                                  objectFit: "cover",
                                  borderRadius: 6,
                                  border: "1px solid var(--border)",
                                  flexShrink: 0,
                                }}
                              />
                            )}
                            <div style={{ minWidth: 0 }}>
                              <div
                                style={{
                                  fontWeight: 700,
                                  fontSize: 13.5,
                                  overflowWrap: "anywhere",
                                }}
                              >
                                {f.file_name}
                              </div>
                              <div style={{ fontSize: 12, color: "var(--text-subtle)", marginTop: 2 }}>
                                {f.size_bytes >= 1_048_576
                                  ? `${(f.size_bytes / 1_048_576).toFixed(2)} MB`
                                  : `${(f.size_bytes / 1024).toFixed(1)} KB`}{" "}
                                • {f.file_kind.toUpperCase()}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`badge ${f.upload_state === "uploaded" ? "badge-green" : "badge-amber"}`}
                            style={{ flexShrink: 0 }}
                          >
                            {f.upload_state === "uploaded" ? "Cloud Synced" : "Local Only"}
                          </span>
                        </div>
                        <div
                          className="mono-wrap"
                          style={{
                            fontSize: 11,
                            color: "var(--text-subtle)",
                            background: "var(--surface)",
                            border: "1px solid var(--border)",
                            borderRadius: 6,
                            padding: "6px 9px",
                          }}
                        >
                          Cloud key: {f.storage_key}
                        </div>
                      </div>
                    ))
                )}
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setFilesJob(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {qrJob && (
        <div className="modal-backdrop" onClick={() => setQrJob(null)}>
          <div className="modal" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header no-print">
              <h3>Shop-Floor Job Ticket QR</h3>
              <button type="button" className="btn btn-sm" onClick={() => setQrJob(null)}>
                <X size={15} />
              </button>
            </div>
            <div className="modal-body" style={{ alignItems: "center", textAlign: "center" }}>
              <QRCodeSVG
                value={JSON.stringify({
                  job_number: qrJob.job_number,
                  title: qrJob.title,
                  qty: qrJob.quantity,
                  status: qrJob.status,
                })}
                size={156}
              />
              <div>
                <div className="mono" style={{ fontWeight: 800, fontSize: 16 }}>
                  {qrJob.job_number}
                </div>
                <div style={{ fontWeight: 600, marginTop: 4 }}>{qrJob.title}</div>
                <div style={{ fontSize: 12.5, color: "var(--text-subtle)", marginTop: 4 }}>
                  Qty: {qrJob.quantity} • Type: {qrJob.job_type.toUpperCase()} • Status: {qrJob.status}
                </div>
              </div>
            </div>
            <div className="modal-footer no-print">
              <button type="button" className="btn" onClick={() => setQrJob(null)}>
                Close
              </button>
              <button type="button" className="btn btn-primary" onClick={() => window.print()}>
                Print Ticket
              </button>
            </div>
          </div>
        </div>
      )}
      {quoteJob && (() => {
        const cust = customerMap.get(quoteJob.customer_id);
        const gstEst = Math.round(quoteJob.estimated_amount * 0.18 * 100) / 100;
        const grandEst = Math.round((quoteJob.estimated_amount + gstEst) * 100) / 100;
        const waText = encodeURIComponent(
          `Hello ${cust?.name ?? ""},\n\n*Quotation / Estimate* from ${state.company.legal_name}\nRef: ${quoteJob.job_number}\nJob: ${quoteJob.title}\nQty: ${quoteJob.quantity.toLocaleString("en-IN")}\nEstimate: ${formatInr(quoteJob.estimated_amount)} + 18% GST (${formatInr(gstEst)})\n*Total Est.: ${formatInr(grandEst)}*\n\nPlease confirm to start printing!`,
        );
        return (
          <div className="modal-backdrop" onClick={() => setQuoteJob(null)}>
            <div className="modal wide" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header no-print">
                <h3>Quotation / Estimate — {quoteJob.job_number}</h3>
                <button type="button" className="btn btn-sm" onClick={() => setQuoteJob(null)}>
                  <X size={15} />
                </button>
              </div>
              <div className="modal-body">
                <div className="invoice-paper">
                  <div className="invoice-paper-head">
                    <div>
                      <h2>{state.company.legal_name}</h2>
                      <div style={{ fontSize: 12.5, color: "#475569" }}>{state.company.address}</div>
                      <div style={{ fontSize: 12, marginTop: 4 }}>GSTIN: {state.company.gstin ?? "Unregistered"} | Phone: {state.company.phone ?? "—"}</div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontSize: 16, fontWeight: 800 }}>QUOTATION / ESTIMATE</div>
                      <div className="mono" style={{ fontWeight: 700, marginTop: 4 }}>{quoteJob.job_number}</div>
                      <div style={{ fontSize: 12 }}>Date: {formatDate(quoteJob.created_at)}</div>
                      <div style={{ fontSize: 12 }}>Valid For: 15 Days</div>
                    </div>
                  </div>
                  <div className="invoice-meta-grid">
                    <div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>Prepared For</div>
                      <strong style={{ fontSize: 14 }}>{cust?.name ?? "Customer"}</strong>
                      {cust?.billing_address && <div>{cust.billing_address}</div>}
                      {cust?.phone && <div>Phone: {cust.phone}</div>}
                    </div>
                    <div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>Print Spec Summary</div>
                      <div><strong>Job Type:</strong> {quoteJob.job_type.toUpperCase()}</div>
                      <div><strong>Quantity:</strong> {quoteJob.quantity.toLocaleString("en-IN")}</div>
                      <div><strong>Due / Delivery:</strong> {quoteJob.due_date ? formatDate(quoteJob.due_date) : "TBD"}</div>
                    </div>
                  </div>
                  <table>
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Description</th>
                        <th className="num">Qty</th>
                        <th className="num">Rate (₹)</th>
                        <th className="num">Amount (₹)</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>1</td>
                        <td>
                          <strong>{quoteJob.title}</strong>
                          {quoteJob.notes && <div style={{ fontSize: 12, color: "#475569", marginTop: 2 }}>{quoteJob.notes}</div>}
                        </td>
                        <td className="num">{quoteJob.quantity.toLocaleString("en-IN")}</td>
                        <td className="num">{formatInr(quoteJob.estimated_amount / Math.max(1, quoteJob.quantity))}</td>
                        <td className="num"><strong>{formatInr(quoteJob.estimated_amount)}</strong></td>
                      </tr>
                    </tbody>
                  </table>
                  <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 14 }}>
                    <div className="summary-box" style={{ width: 280 }}>
                      <div className="summary-row"><span>Sub-Total</span><span>{formatInr(quoteJob.estimated_amount)}</span></div>
                      <div className="summary-row"><span>Est. GST (18%)</span><span>{formatInr(gstEst)}</span></div>
                      <div className="summary-row total"><span>Estimated Total</span><span>{formatInr(grandEst)}</span></div>
                    </div>
                  </div>
                  <div style={{ marginTop: 20, fontSize: 12, color: "#475569", borderTop: "1px dashed #cbd5e1", paddingTop: 10 }}>
                    <strong>Note:</strong> This is an estimate/quotation and not a tax invoice. Artwork approval & 50% advance required before print start.
                  </div>
                </div>
              </div>
              <div className="modal-footer no-print">
                <a
                  className="btn"
                  href={`https://wa.me/${(cust?.phone ?? "").replace(/\D/g, "")}?text=${waText}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MessageCircle size={15} /> Share on WhatsApp
                </a>
                {canBill && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      onConvertJobToInvoice(quoteJob);
                      setQuoteJob(null);
                    }}
                  >
                    <FilePlus2 size={15} /> Convert to GST Bill
                  </button>
                )}
                <button type="button" className="btn" onClick={() => setQuoteJob(null)}>Close</button>
                <button type="button" className="btn btn-primary" onClick={() => window.print()}>
                  <Printer size={15} /> Print / Save PDF
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {costJob && (() => {
        const totalCost =
          (Number(cPaper) || 0) +
          (Number(cInk) || 0) +
          (Number(cOutsource) || 0) +
          (Number(cLabour) || 0);
        const profit = costJob.estimated_amount - totalCost;
        const marginPct = costJob.estimated_amount > 0 ? Math.round((profit / costJob.estimated_amount) * 100) : 0;
        return (
          <div className="modal-backdrop" onClick={() => setCostJob(null)}>
            <form
              className="modal"
              style={{ maxWidth: 480 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => {
                e.preventDefault();
                onSaveJobActualCost(costJob.id, {
                  paper_cost: Math.max(0, Number(cPaper) || 0),
                  ink_plate_cost: Math.max(0, Number(cInk) || 0),
                  outsource_cost: Math.max(0, Number(cOutsource) || 0),
                  labour_other_cost: Math.max(0, Number(cLabour) || 0),
                  notes: cNotes.trim() || undefined,
                });
                setCostJob(null);
              }}
            >
              <div className="modal-header">
                <h3>Job Profitability — {costJob.job_number}</h3>
                <button type="button" className="btn btn-sm" onClick={() => setCostJob(null)}><X size={15} /></button>
              </div>
              <div className="modal-body">
                <div className="form-grid">
                  <div className="field"><label>Actual Paper Cost (₹)</label><input className="input" type="number" min="0" step="0.01" value={cPaper} onChange={(e) => setCPaper(e.target.value)} /></div>
                  <div className="field"><label>Ink & CTP Plates (₹)</label><input className="input" type="number" min="0" step="0.01" value={cInk} onChange={(e) => setCInk(e.target.value)} /></div>
                  <div className="field"><label>Outsource Finishing (₹)</label><input className="input" type="number" min="0" step="0.01" value={cOutsource} onChange={(e) => setCOutsource(e.target.value)} /></div>
                  <div className="field"><label>Labour / Power / Other (₹)</label><input className="input" type="number" min="0" step="0.01" value={cLabour} onChange={(e) => setCLabour(e.target.value)} /></div>
                  <div className="field span-2"><label>Cost Notes</label><input className="input" value={cNotes} onChange={(e) => setCNotes(e.target.value)} placeholder="e.g. Lamination + die-cutting vendor" /></div>
                </div>
                <div className="summary-box" style={{ marginTop: 12 }}>
                  <div className="summary-row"><span>Quoted / Estimate Value</span><strong>{formatInr(costJob.estimated_amount)}</strong></div>
                  <div className="summary-row"><span>Actual Total Cost</span><strong style={{ color: "var(--danger)" }}>{formatInr(totalCost)}</strong></div>
                  <div className="summary-row total">
                    <span>Net Profit ({marginPct}%)</span>
                    <span style={{ color: profit >= 0 ? "var(--success)" : "var(--danger)" }}>{formatInr(profit)}</span>
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn" onClick={() => setCostJob(null)}>{tr(state.language, "cancel_label")}</button>
                <button type="submit" className="btn btn-primary">{tr(state.language, "save_label")}</button>
              </div>
            </form>
          </div>
        );
      })()}

      {confirmDialog && (
        <ConfirmDialog
          dialog={confirmDialog}
          onClose={() => setConfirmDialog(null)}
        />
      )}
    </>
  );
}
