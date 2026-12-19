import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Cog,
  Download,
  FilePlus2,
  Factory,
  PackageOpen,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
  Truck,
  Wrench,
  X,
} from "lucide-react";
import { downloadCsv } from "../store/csv";
import { formatDate, formatInr, newUuid } from "../store/format";
import { getNextNumberFromState } from "../store/numbering";
import type {
  AutoPressData,
  AutoPressPart,
  DieToolRecord,
  InwardMaterialDc,
  LocalState,
  OutwardDispatchDc,
  PressOperation,
  ShiftProductionLog,
} from "../store/types";
import { ConfirmDialog, type ConfirmDialogData } from "./ConfirmDialog";
import { GstRateInput } from "./GstRateInput";
import { SearchInput } from "./SearchInput";

interface AutoPressViewProps {
  state: LocalState;
  canBill: boolean;
  onUpdateAutoPress: (next: AutoPressData, auditAction: string, auditDetail: string) => void;
  onConsolidateDcsToInvoice: (dcs: OutwardDispatchDc[]) => void;
}

type AutoPressTab = "parts" | "inward" | "production" | "outward" | "dies" | "itc04";

const OPERATIONS: PressOperation[] = [
  "blanking",
  "punching",
  "piercing",
  "bending",
  "drawing",
  "stamping",
  "welding",
  "assembly",
];

export function AutoPressView({
  state,
  canBill,
  onUpdateAutoPress,
  onConsolidateDcsToInvoice,
}: AutoPressViewProps) {
  const ap = state.autoPress;
  const [tab, setTab] = useState<AutoPressTab>("outward");
  const [search, setSearch] = useState("");
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogData | null>(null);
  const [selectedDcIds, setSelectedDcIds] = useState<string[]>([]);
  const [previewPdiDc, setPreviewPdiDc] = useState<OutwardDispatchDc | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const custMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers]);
  const partMap = useMemo(() => new Map(ap.parts.map((p) => [p.id, p])), [ap.parts]);

  // ---------- Part Master Modal ----------
  const [showPartModal, setShowPartModal] = useState(false);
  const [editingPart, setEditingPart] = useState<AutoPressPart | null>(null);
  const [pCustId, setPCustId] = useState(state.customers[0]?.id ?? "");
  const [pNo, setPNo] = useState("");
  const [pName, setPName] = useState("");
  const [pOp, setPOp] = useState<PressOperation>("blanking");
  const [pGrade, setPGrade] = useState("CRCA");
  const [pThick, setPThick] = useState("1.2");
  const [pWeight, setPWeight] = useState("40");
  const [pHsn, setPHsn] = useState("9988");
  const [pRate, setPRate] = useState("1.00");
  const [pGst, setPGst] = useState("18");
  const [pRev, setPRev] = useState("R0");

  // ---------- Inward DC Modal ----------
  const [showInwModal, setShowInwModal] = useState(false);
  const [editingInw, setEditingInw] = useState<InwardMaterialDc | null>(null);
  const [iDcNo, setIDcNo] = useState("");
  const [iDate, setIDate] = useState(new Date().toISOString().slice(0, 10));
  const [iCustId, setICustId] = useState(state.customers[0]?.id ?? "");
  const [iDesc, setIDesc] = useState("");
  const [iHeat, setIHeat] = useState("");
  const [iThick, setIThick] = useState("1.2");
  const [iQty, setIQty] = useState("100");
  const [iWt, setIWt] = useState("1000");
  const [iRetQty, setIRetQty] = useState("0");
  const [iRetWt, setIRetWt] = useState("0");
  const [iScrapWt, setIScrapWt] = useState("0");
  const [iStatus, setIStatus] = useState<InwardMaterialDc["status"]>("open");
  const [iNotes, setINotes] = useState("");

  // ---------- Production Log Modal ----------
  const [showProdModal, setShowProdModal] = useState(false);
  const [prDate, setPrDate] = useState(new Date().toISOString().slice(0, 10));
  const [prShift, setPrShift] = useState<ShiftProductionLog["shift"]>("Day");
  const [prMachine, setPrMachine] = useState("100T Power Press #1");
  const [prOpName, setPrOpName] = useState("");
  const [prPartId, setPrPartId] = useState(ap.parts[0]?.id ?? "");
  const [prDieId, setPrDieId] = useState(ap.dies[0]?.id ?? "");
  const [prInwId, setPrInwId] = useState(ap.inwardDcs[0]?.id ?? "");
  const [prStrokes, setPrStrokes] = useState("1000");
  const [prHours, setPrHours] = useState("8");
  const [prProd, setPrProd] = useState("2000");
  const [prOk, setPrOk] = useState("1980");
  const [prRej, setPrRej] = useState("15");
  const [prRew, setPrRew] = useState("5");
  const [prScrap, setPrScrap] = useState("12.5");
  const [prNotes, setPrNotes] = useState("");

  // ---------- Die Register Modal ----------
  const [showDieModal, setShowDieModal] = useState(false);
  const [editingDie, setEditingDie] = useState<DieToolRecord | null>(null);
  const [dNo, setDNo] = useState("");
  const [dName, setDName] = useState("");
  const [dOwner, setDOwner] = useState<DieToolRecord["owner_type"]>("customer");
  const [dCustId, setDCustId] = useState(state.customers[0]?.id ?? "");
  const [dPartId, setDPartId] = useState(ap.parts[0]?.id ?? "");
  const [dCav, setDCav] = useState("2");
  const [dTon, setDTon] = useState("100T");
  const [dRack, setDRack] = useState("Rack A-01");
  const [dStrokes, setDStrokes] = useState("0");
  const [dInterval, setDInterval] = useState("50000");

  // ---------- Outward DC Modal ----------
  const [showOutModal, setShowOutModal] = useState(false);
  const [oDcNo, setODcNo] = useState("");
  const [oDate, setODate] = useState(new Date().toISOString().slice(0, 10));
  const [oCustId, setOCustId] = useState(state.customers[0]?.id ?? "");
  const [oPoNo, setOPoNo] = useState("");
  const [oInwId, setOInwId] = useState(ap.inwardDcs[0]?.id ?? "");
  const [oVehicle, setOVehicle] = useState("");
  const [oHeat, setOHeat] = useState("");
  const [oPartId, setOPartId] = useState(ap.parts[0]?.id ?? "");
  const [oQty, setOQty] = useState("5000");
  const [oPdi, setOPdi] = useState<OutwardDispatchDc["pdi_status"]>("passed");
  const [oInsp, setOInsp] = useState("QC Engineer");
  const [oNotes, setONotes] = useState("");

  // KPI metrics
  const pendingDcs = ap.outwardDcs.filter((d) => d.status === "pending_bill").length;
  const diesDue = ap.dies.filter((d) => d.status === "sharpening_due" || d.total_strokes >= d.maintenance_interval).length;
  const totalOkQty = ap.productionLogs.reduce((s, p) => s + p.ok_qty, 0);
  const totalRejQty = ap.productionLogs.reduce((s, p) => s + p.rejected_qty, 0);
  const totalScrapKg = ap.productionLogs.reduce((s, p) => s + p.scrap_weight_kg, 0);
  const rejPct = totalOkQty + totalRejQty > 0 ? ((totalRejQty / (totalOkQty + totalRejQty)) * 100).toFixed(2) : "0.00";

  function handleSavePart(e: React.FormEvent) {
    e.preventDefault();
    if (!pNo.trim() || !pName.trim()) {
      setErrorMsg("Part number and part name are required.");
      return;
    }
    setErrorMsg(null);
    const rec: AutoPressPart = {
      id: editingPart ? editingPart.id : newUuid(),
      customer_id: pCustId || state.customers[0]?.id || "",
      part_no: pNo.trim().toUpperCase(),
      part_name: pName.trim().toUpperCase(),
      operation: pOp,
      material_grade: pGrade.trim().toUpperCase() || "MS",
      thickness_mm: Math.max(0.1, Number(pThick) || 1),
      unit_weight_g: Math.max(0, Number(pWeight) || 0),
      hsn_sac_code: pHsn.trim() || "9988",
      rate: Math.max(0, Number(pRate) || 0),
      gst_rate_percent: Math.max(0, Math.min(100, Number(pGst) || 0)),
      drawing_rev: pRev.trim().toUpperCase() || "R0",
    };
    const nextParts = editingPart
      ? ap.parts.map((x) => (x.id === editingPart.id ? rec : x))
      : [rec, ...ap.parts];
    onUpdateAutoPress({ ...ap, parts: nextParts }, editingPart ? "PART_UPDATED" : "PART_ADDED", `${rec.part_no} — ${rec.part_name} @ ₹${rec.rate}`);
    setEditingPart(null);
    setShowPartModal(false);
  }

  function handleSaveInward(e: React.FormEvent) {
    e.preventDefault();
    if (!iDcNo.trim() || !iDesc.trim()) {
      setErrorMsg("Inward DC # and material description are required.");
      return;
    }
    setErrorMsg(null);
    const rec: InwardMaterialDc = {
      id: editingInw ? editingInw.id : newUuid(),
      dc_no: iDcNo.trim().toUpperCase(),
      date: iDate,
      customer_id: iCustId || state.customers[0]?.id || "",
      material_desc: iDesc.trim(),
      heat_lot_no: iHeat.trim().toUpperCase(),
      thickness_mm: Math.max(0, Number(iThick) || 0),
      received_qty: Math.max(0, Number(iQty) || 0),
      received_weight_kg: Math.max(0, Number(iWt) || 0),
      returned_qty: Math.max(0, Number(iRetQty) || 0),
      returned_weight_kg: Math.max(0, Number(iRetWt) || 0),
      scrap_weight_kg: Math.max(0, Number(iScrapWt) || 0),
      status: iStatus,
      notes: iNotes.trim(),
    };
    const next = editingInw
      ? ap.inwardDcs.map((x) => (x.id === editingInw.id ? rec : x))
      : [rec, ...ap.inwardDcs];
    onUpdateAutoPress({ ...ap, inwardDcs: next }, "INWARD_DC_SAVED", `Inward DC ${rec.dc_no}: ${rec.received_weight_kg} kg`);
    setEditingInw(null);
    setShowInwModal(false);
  }

  function handleSaveProduction(e: React.FormEvent) {
    e.preventDefault();
    const strokes = Math.max(0, Number(prStrokes) || 0);
    const ok = Math.max(0, Number(prOk) || 0);
    const rej = Math.max(0, Number(prRej) || 0);
    const rew = Math.max(0, Number(prRew) || 0);
    const scrap = Math.max(0, Number(prScrap) || 0);
    if (!prPartId || (!ok && !rej && !strokes)) {
      setErrorMsg("Select a part and enter production strokes or qty.");
      return;
    }
    setErrorMsg(null);
    const log: ShiftProductionLog = {
      id: newUuid(),
      date: prDate,
      shift: prShift,
      machine_name: prMachine.trim() || "Power Press",
      operator_name: prOpName.trim() || "Operator",
      part_id: prPartId,
      die_id: prDieId || null,
      inward_dc_id: prInwId || null,
      strokes_run: strokes,
      shift_hours: Math.max(0.5, Number(prHours) || 8),
      produced_qty: Math.max(ok + rej + rew, Number(prProd) || 0),
      ok_qty: ok,
      rejected_qty: rej,
      rework_qty: rew,
      scrap_weight_kg: scrap,
      notes: prNotes.trim(),
    };
    // Auto-increment Die stroke counter & flag sharpening_due when threshold crossed
    const nextDies = ap.dies.map((d) => {
      if (d.id !== prDieId) return d;
      const total = d.total_strokes + strokes;
      return {
        ...d,
        total_strokes: total,
        status: total >= d.maintenance_interval ? ("sharpening_due" as const) : d.status,
      };
    });
    // Auto-add scrap weight to linked Inward DC
    const nextInward = ap.inwardDcs.map((dc) =>
      dc.id === prInwId ? { ...dc, scrap_weight_kg: Math.round((dc.scrap_weight_kg + scrap) * 100) / 100 } : dc,
    );
    onUpdateAutoPress(
      { ...ap, productionLogs: [log, ...ap.productionLogs], dies: nextDies, inwardDcs: nextInward },
      "PRODUCTION_LOGGED",
      `${partMap.get(prPartId)?.part_name ?? "Part"}: OK ${ok}, Rej ${rej}, Scrap ${scrap}kg`,
    );
    setShowProdModal(false);
  }

  function handleSaveDie(e: React.FormEvent) {
    e.preventDefault();
    if (!dNo.trim() || !dName.trim()) {
      setErrorMsg("Die number and name are required.");
      return;
    }
    setErrorMsg(null);
    const total = Math.max(0, Number(dStrokes) || 0);
    const interval = Math.max(1000, Number(dInterval) || 50000);
    const rec: DieToolRecord = {
      id: editingDie ? editingDie.id : newUuid(),
      die_no: dNo.trim().toUpperCase(),
      die_name: dName.trim(),
      owner_type: dOwner,
      customer_id: dOwner === "customer" ? dCustId || null : null,
      part_id: dPartId || null,
      cavities: Math.max(1, Number(dCav) || 1),
      tonnage_required: dTon.trim() || "60T",
      rack_location: dRack.trim() || "—",
      total_strokes: total,
      maintenance_interval: interval,
      last_serviced_date: editingDie ? editingDie.last_serviced_date : new Date().toISOString().slice(0, 10),
      status: total >= interval ? "sharpening_due" : "active",
    };
    const next = editingDie
      ? ap.dies.map((x) => (x.id === editingDie.id ? rec : x))
      : [rec, ...ap.dies];
    onUpdateAutoPress({ ...ap, dies: next }, "DIE_SAVED", `Die ${rec.die_no} (${rec.tonnage_required})`);
    setEditingDie(null);
    setShowDieModal(false);
  }

  function handleSaveOutwardDc(e: React.FormEvent) {
    e.preventDefault();
    const part = partMap.get(oPartId);
    const qty = Math.max(1, Number(oQty) || 0);
    if (!part || qty <= 0) {
      setErrorMsg("Select a part and enter dispatch quantity.");
      return;
    }
    setErrorMsg(null);
    const dc: OutwardDispatchDc = {
      id: newUuid(),
      dc_no: oDcNo.trim().toUpperCase() || getNextNumberFromState(state, "delivery_challan"),
      date: oDate,
      customer_id: oCustId || part.customer_id,
      po_no: oPoNo.trim().toUpperCase(),
      inward_dc_id: oInwId || null,
      vehicle_no: oVehicle.trim().toUpperCase(),
      heat_lot_no: oHeat.trim().toUpperCase(),
      items: [
        {
          part_id: part.id,
          description: part.part_name,
          hsn_sac_code: part.hsn_sac_code,
          qty,
          rate: part.rate,
          gst_rate_percent: part.gst_rate_percent,
        },
      ],
      status: "pending_bill",
      billed_invoice_no: null,
      pdi_status: oPdi,
      inspector_name: oInsp.trim() || "QC",
      notes: oNotes.trim(),
    };
    const partWeightKg = Math.round(((part.unit_weight_g * qty) / 1000) * 100) / 100;
    const nextInward = ap.inwardDcs.map((inw) =>
      inw.id === oInwId
        ? {
            ...inw,
            returned_qty: inw.returned_qty + qty,
            returned_weight_kg: Math.round((inw.returned_weight_kg + partWeightKg) * 100) / 100,
            status: inw.returned_weight_kg + partWeightKg + inw.scrap_weight_kg >= inw.received_weight_kg ? ("closed" as const) : ("part_returned" as const),
          }
        : inw,
    );
    onUpdateAutoPress(
      { ...ap, outwardDcs: [dc, ...ap.outwardDcs], inwardDcs: nextInward },
      "OUTWARD_DC_CREATED",
      `Outward DC ${dc.dc_no}: ${qty} × ${part.part_name}`,
    );
    setShowOutModal(false);
  }

  function handleConsolidateClick() {
    const chosen = ap.outwardDcs.filter((d) => selectedDcIds.includes(d.id) && d.status === "pending_bill");
    if (chosen.length === 0) return;
    const uniqueCusts = new Set(chosen.map((d) => d.customer_id));
    if (uniqueCusts.size > 1) {
      setErrorMsg("Select Outward DCs belonging to the same customer to combine into one GST Invoice.");
      return;
    }
    setErrorMsg(null);
    onConsolidateDcsToInvoice(chosen);
    setSelectedDcIds([]);
  }

  function handleExportItc04() {
    downloadCsv(
      `ITC-04-jobwork-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Inward DC #", "Date", "Customer", "GSTIN", "Material", "Heat/Lot #", "Received (kg)", "Dispatched (kg)", "Scrap (kg)", "Balance Pending (kg)", "Days Elapsed", "Status"],
      ap.inwardDcs.map((inw) => {
        const cust = custMap.get(inw.customer_id);
        const bal = Math.max(0, Math.round((inw.received_weight_kg - inw.returned_weight_kg - inw.scrap_weight_kg) * 100) / 100);
        const days = Math.max(0, Math.floor((Date.now() - new Date(inw.date).getTime()) / 86_400_000));
        return [
          inw.dc_no,
          formatDate(inw.date),
          cust?.name ?? "",
          cust?.gstin ?? "",
          inw.material_desc,
          inw.heat_lot_no,
          inw.received_weight_kg,
          inw.returned_weight_kg,
          inw.scrap_weight_kg,
          bal,
          days,
          days > 365 && bal > 0 ? "OVERDUE (>1 YR)" : inw.status,
        ];
      }),
    );
  }

  const q = search.trim().toLowerCase();

  return (
    <>
      <div className="grid-4">
        <div className="kpi-card">
          <div className="kpi-top"><span>Pending Outward DCs</span><Truck size={16} style={{ color: "var(--primary)" }} /></div>
          <div className="kpi-value">{pendingDcs}</div>
          <div className="kpi-meta">Ready to merge into 1 GST bill</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span>OK Qty / Rejection %</span><Factory size={16} style={{ color: "var(--success)" }} /></div>
          <div className="kpi-value">{totalOkQty.toLocaleString("en-IN")}</div>
          <div className="kpi-meta" style={{ color: Number(rejPct) > 2 ? "var(--danger)" : "var(--success)" }}>
            Rej: {totalRejQty} ({rejPct}%)
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span>Total Scrap Generated</span><PackageOpen size={16} style={{ color: "var(--warning)" }} /></div>
          <div className="kpi-value">{totalScrapKg.toFixed(1)} kg</div>
          <div className="kpi-meta">{ap.inwardDcs.length} inward material DCs</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span>Dies Sharpening Due</span><Wrench size={16} style={{ color: diesDue > 0 ? "var(--danger)" : "var(--success)" }} /></div>
          <div className="kpi-value" style={{ color: diesDue > 0 ? "var(--danger)" : "var(--success)" }}>{diesDue}</div>
          <div className="kpi-meta">{ap.dies.length} tools in register</div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="tabs">
            <button type="button" className={`tab ${tab === "outward" ? "active" : ""}`} onClick={() => { setTab("outward"); setErrorMsg(null); }}>
              <Truck size={13} style={{ marginRight: 5, verticalAlign: -2 }} /> Outward DC → GST Bill ({pendingDcs})
            </button>
            <button type="button" className={`tab ${tab === "parts" ? "active" : ""}`} onClick={() => { setTab("parts"); setErrorMsg(null); }}>
              <Cog size={13} style={{ marginRight: 5, verticalAlign: -2 }} /> Part Master ({ap.parts.length})
            </button>
            <button type="button" className={`tab ${tab === "inward" ? "active" : ""}`} onClick={() => { setTab("inward"); setErrorMsg(null); }}>
              <PackageOpen size={13} style={{ marginRight: 5, verticalAlign: -2 }} /> Inward Raw Material ({ap.inwardDcs.length})
            </button>
            <button type="button" className={`tab ${tab === "production" ? "active" : ""}`} onClick={() => { setTab("production"); setErrorMsg(null); }}>
              <Factory size={13} style={{ marginRight: 5, verticalAlign: -2 }} /> Shift &amp; Scrap Log ({ap.productionLogs.length})
            </button>
            <button type="button" className={`tab ${tab === "dies" ? "active" : ""}`} onClick={() => { setTab("dies"); setErrorMsg(null); }}>
              <Wrench size={13} style={{ marginRight: 5, verticalAlign: -2 }} /> Die / Tooling ({ap.dies.length})
            </button>
            <button type="button" className={`tab ${tab === "itc04" ? "active" : ""}`} onClick={() => { setTab("itc04"); setErrorMsg(null); }}>
              <ClipboardCheck size={13} style={{ marginRight: 5, verticalAlign: -2 }} /> ITC-04 &amp; PDI
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="badge badge-red" style={{ width: "100%", marginBottom: 12, padding: "8px 12px", borderRadius: 8, whiteSpace: "normal" }}>
            {errorMsg}
          </div>
        )}

        <div className="toolbar" style={{ justifyContent: "space-between", marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
          <SearchInput value={search} onChange={setSearch} placeholder="Search part, DC #, die #, customer, heat #..." maxWidth={310} />
          <div className="toolbar" style={{ gap: 8 }}>
            {tab === "outward" && (
              <>
                {canBill && selectedDcIds.length > 0 && (
                  <button type="button" className="btn btn-primary btn-sm" onClick={handleConsolidateClick}>
                    <FilePlus2 size={14} /> Consolidate {selectedDcIds.length} DC(s) → 1 GST Bill
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => {
                    setODcNo(getNextNumberFromState(state, "delivery_challan"));
                    setODate(new Date().toISOString().slice(0, 10));
                    setOCustId(state.customers[0]?.id ?? "");
                    setOPoNo("");
                    setOInwId(ap.inwardDcs[0]?.id ?? "");
                    setOVehicle("");
                    setOHeat("");
                    setOPartId(ap.parts[0]?.id ?? "");
                    setOQty("5000");
                    setONotes("");
                    setErrorMsg(null);
                    setShowOutModal(true);
                  }}
                >
                  <Plus size={14} /> New Outward DC
                </button>
              </>
            )}
            {tab === "parts" && (
              <>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    downloadCsv(
                      "auto-press-part-master.csv",
                      ["Part #", "Part Name", "Customer", "Operation", "Grade", "Thickness(mm)", "Weight(g)", "HSN", "Rate", "GST%", "Rev"],
                      ap.parts.map((p) => [p.part_no, p.part_name, custMap.get(p.customer_id)?.name ?? "", p.operation, p.material_grade, p.thickness_mm, p.unit_weight_g, p.hsn_sac_code, p.rate, p.gst_rate_percent, p.drawing_rev]),
                    )
                  }
                >
                  <Download size={14} /> Export CSV
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => {
                    setEditingPart(null);
                    setPNo(""); setPName(""); setPRate("1.00"); setPHsn("9988"); setPGst("18");
                    setPCustId(state.customers[0]?.id ?? "");
                    setErrorMsg(null);
                    setShowPartModal(true);
                  }}
                >
                  <Plus size={14} /> Add Part
                </button>
              </>
            )}
            {tab === "inward" && (
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => {
                  setEditingInw(null);
                  setIDcNo(""); setIDesc(""); setIHeat(""); setIQty("100"); setIWt("1000");
                  setIRetQty("0"); setIRetWt("0"); setIScrapWt("0"); setIStatus("open"); setINotes("");
                  setErrorMsg(null);
                  setShowInwModal(true);
                }}
              >
                <Plus size={14} /> Record Inward DC
              </button>
            )}
            {tab === "production" && (
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => {
                  setPrPartId(ap.parts[0]?.id ?? "");
                  setPrDieId(ap.dies[0]?.id ?? "");
                  setPrInwId(ap.inwardDcs[0]?.id ?? "");
                  setPrNotes("");
                  setErrorMsg(null);
                  setShowProdModal(true);
                }}
              >
                <Plus size={14} /> Log Shift Production
              </button>
            )}
            {tab === "dies" && (
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => {
                  setEditingDie(null);
                  setDNo(""); setDName(""); setDStrokes("0"); setDInterval("50000");
                  setErrorMsg(null);
                  setShowDieModal(true);
                }}
              >
                <Plus size={14} /> Add Die / Tool
              </button>
            )}
            {tab === "itc04" && (
              <button type="button" className="btn btn-sm btn-primary" onClick={handleExportItc04}>
                <Download size={14} /> Export ITC-04 CSV
              </button>
            )}
          </div>
        </div>

        {tab === "outward" && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th style={{ width: 34 }} />
                  <th>DC # / Date</th>
                  <th>Customer / PO #</th>
                  <th>Items Dispatched</th>
                  <th>Heat / Vehicle</th>
                  <th>PDI</th>
                  <th>Billing Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {ap.outwardDcs
                  .filter((d) => !q || d.dc_no.toLowerCase().includes(q) || d.po_no.toLowerCase().includes(q) || (custMap.get(d.customer_id)?.name ?? "").toLowerCase().includes(q) || d.items.some((i) => i.description.toLowerCase().includes(q)))
                  .map((dc) => {
                    const checked = selectedDcIds.includes(dc.id);
                    const totalAmt = dc.items.reduce((s, i) => s + i.qty * i.rate, 0);
                    return (
                      <tr key={dc.id}>
                        <td>
                          {dc.status === "pending_bill" && (
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setSelectedDcIds((prev) =>
                                  e.target.checked ? [...prev, dc.id] : prev.filter((id) => id !== dc.id),
                                )
                              }
                            />
                          )}
                        </td>
                        <td className="nowrap">
                          <div className="mono"><strong>{dc.dc_no}</strong></div>
                          <div style={{ fontSize: 11.5, color: "var(--text-subtle)" }}>{formatDate(dc.date)}</div>
                        </td>
                        <td>
                          <strong>{custMap.get(dc.customer_id)?.name ?? "Customer"}</strong>
                          {dc.po_no && <div className="mono" style={{ fontSize: 11, color: "var(--text-subtle)" }}>PO: {dc.po_no}</div>}
                        </td>
                        <td>
                          {dc.items.map((it, i) => (
                            <div key={i} style={{ fontSize: 12 }}>
                              <strong>{it.qty.toLocaleString("en-IN")}</strong> × {it.description} <span style={{ color: "var(--text-subtle)" }}>@ ₹{it.rate}</span>
                            </div>
                          ))}
                          <div style={{ fontSize: 11, color: "var(--primary)", fontWeight: 700, marginTop: 2 }}>
                            Ex-GST: {formatInr(totalAmt)}
                          </div>
                        </td>
                        <td className="mono" style={{ fontSize: 11.5 }}>
                          <div>{dc.heat_lot_no || "—"}</div>
                          <div style={{ color: "var(--text-subtle)" }}>{dc.vehicle_no || "—"}</div>
                        </td>
                        <td>
                          <span className={`badge ${dc.pdi_status === "passed" ? "badge-green" : dc.pdi_status === "hold" ? "badge-red" : "badge-amber"}`}>
                            {dc.pdi_status.toUpperCase()}
                          </span>
                        </td>
                        <td>
                          {dc.status === "billed" ? (
                            <span className="badge badge-green">Billed: {dc.billed_invoice_no}</span>
                          ) : (
                            <span className="badge badge-amber">Pending Bill</span>
                          )}
                        </td>
                        <td>
                          <div className="toolbar" style={{ gap: 6, flexWrap: "nowrap" }}>
                            <button type="button" className="btn btn-sm" title="Print PDI / Gate Pass" onClick={() => setPreviewPdiDc(dc)}>
                              <Printer size={13} /> PDI
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-danger"
                              title="Delete DC"
                              aria-label="Delete DC"
                              onClick={() =>
                                setConfirmDialog({
                                  title: `Delete Outward DC ${dc.dc_no}?`,
                                  message: "Remove this dispatch challan record?",
                                  confirmLabel: "Delete",
                                  tone: "danger",
                                  onConfirm: () =>
                                    onUpdateAutoPress(
                                      { ...ap, outwardDcs: ap.outwardDcs.filter((x) => x.id !== dc.id) },
                                      "OUTWARD_DC_DELETED",
                                      `Deleted Outward DC ${dc.dc_no}`,
                                    ),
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
        )}

        {tab === "parts" && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Part # / Rev</th>
                  <th>Part Name</th>
                  <th>Customer</th>
                  <th>Operation / Grade</th>
                  <th className="num">Thick / Wt</th>
                  <th>HSN</th>
                  <th className="num">Rate (GST%)</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {ap.parts
                  .filter((p) => !q || p.part_no.toLowerCase().includes(q) || p.part_name.toLowerCase().includes(q) || (custMap.get(p.customer_id)?.name ?? "").toLowerCase().includes(q))
                  .map((p) => (
                    <tr key={p.id}>
                      <td className="mono"><strong>{p.part_no}</strong> <span className="badge badge-slate" style={{ fontSize: 10 }}>{p.drawing_rev}</span></td>
                      <td><strong>{p.part_name}</strong></td>
                      <td>{custMap.get(p.customer_id)?.name ?? "Customer"}</td>
                      <td><span className="badge badge-indigo">{p.operation}</span> <span style={{ fontSize: 11.5 }}>{p.material_grade}</span></td>
                      <td className="num">{p.thickness_mm} mm • {p.unit_weight_g} g</td>
                      <td className="mono">{p.hsn_sac_code}</td>
                      <td className="num"><strong>₹{p.rate.toFixed(2)}</strong> <span style={{ fontSize: 11, color: "var(--text-subtle)" }}>({p.gst_rate_percent}%)</span></td>
                      <td>
                        <div className="toolbar" style={{ gap: 6, flexWrap: "nowrap" }}>
                          <button
                            type="button"
                            className="btn btn-sm"
                            title="Edit part"
                            aria-label="Edit part"
                            onClick={() => {
                              setEditingPart(p);
                              setPCustId(p.customer_id); setPNo(p.part_no); setPName(p.part_name);
                              setPOp(p.operation); setPGrade(p.material_grade); setPThick(String(p.thickness_mm));
                              setPWeight(String(p.unit_weight_g)); setPHsn(p.hsn_sac_code);
                              setPRate(String(p.rate)); setPGst(String(p.gst_rate_percent)); setPRev(p.drawing_rev);
                              setErrorMsg(null); setShowPartModal(true);
                            }}
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-danger"
                            title="Delete part"
                            aria-label="Delete part"
                            onClick={() =>
                              setConfirmDialog({
                                title: `Delete part ${p.part_no}?`,
                                message: `Remove "${p.part_name}" from Part Master?`,
                                confirmLabel: "Delete",
                                tone: "danger",
                                onConfirm: () =>
                                  onUpdateAutoPress({ ...ap, parts: ap.parts.filter((x) => x.id !== p.id) }, "PART_DELETED", `Deleted part ${p.part_no}`),
                              })
                            }
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === "inward" && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Inward DC #</th>
                  <th>Date</th>
                  <th>Customer / Material</th>
                  <th>Heat / Lot #</th>
                  <th className="num">Rec. (kg)</th>
                  <th className="num">Disp. (kg)</th>
                  <th className="num">Scrap (kg)</th>
                  <th className="num">Balance (kg)</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {ap.inwardDcs
                  .filter((d) => !q || d.dc_no.toLowerCase().includes(q) || d.material_desc.toLowerCase().includes(q) || d.heat_lot_no.toLowerCase().includes(q))
                  .map((inw) => {
                    const bal = Math.max(0, Math.round((inw.received_weight_kg - inw.returned_weight_kg - inw.scrap_weight_kg) * 100) / 100);
                    return (
                      <tr key={inw.id}>
                        <td className="mono"><strong>{inw.dc_no}</strong></td>
                        <td className="nowrap">{formatDate(inw.date)}</td>
                        <td>
                          <strong>{custMap.get(inw.customer_id)?.name ?? "Customer"}</strong>
                          <div style={{ fontSize: 11.5, color: "var(--text-subtle)" }}>{inw.material_desc} ({inw.thickness_mm}mm)</div>
                        </td>
                        <td className="mono">{inw.heat_lot_no || "—"}</td>
                        <td className="num">{inw.received_weight_kg.toFixed(1)}</td>
                        <td className="num" style={{ color: "var(--success)" }}>{inw.returned_weight_kg.toFixed(1)}</td>
                        <td className="num" style={{ color: "var(--warning)" }}>{inw.scrap_weight_kg.toFixed(1)}</td>
                        <td className="num"><strong>{bal.toFixed(1)}</strong></td>
                        <td><span className={`badge ${inw.status === "closed" ? "badge-green" : inw.status === "part_returned" ? "badge-amber" : "badge-indigo"}`}>{inw.status.replace("_", " ")}</span></td>
                        <td>
                          <div className="toolbar" style={{ gap: 6, flexWrap: "nowrap" }}>
                            <button
                              type="button"
                              className="btn btn-sm"
                              title="Edit inward DC"
                              aria-label="Edit inward DC"
                              onClick={() => {
                                setEditingInw(inw);
                                setIDcNo(inw.dc_no); setIDate(inw.date); setICustId(inw.customer_id);
                                setIDesc(inw.material_desc); setIHeat(inw.heat_lot_no); setIThick(String(inw.thickness_mm));
                                setIQty(String(inw.received_qty)); setIWt(String(inw.received_weight_kg));
                                setIRetQty(String(inw.returned_qty)); setIRetWt(String(inw.returned_weight_kg));
                                setIScrapWt(String(inw.scrap_weight_kg)); setIStatus(inw.status); setINotes(inw.notes);
                                setErrorMsg(null); setShowInwModal(true);
                              }}
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-danger"
                              title="Delete inward DC"
                              aria-label="Delete inward DC"
                              onClick={() =>
                                setConfirmDialog({
                                  title: `Delete Inward DC ${inw.dc_no}?`,
                                  message: "Remove this customer raw material receipt?",
                                  confirmLabel: "Delete",
                                  tone: "danger",
                                  onConfirm: () =>
                                    onUpdateAutoPress({ ...ap, inwardDcs: ap.inwardDcs.filter((x) => x.id !== inw.id) }, "INWARD_DC_DELETED", `Deleted ${inw.dc_no}`),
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
        )}

        {tab === "production" && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date / Shift</th>
                  <th>Machine / Operator</th>
                  <th>Part / Die</th>
                  <th className="num">Strokes</th>
                  <th className="num">OK Qty / Qty/hr</th>
                  <th className="num">Rej / Rework</th>
                  <th className="num">Scrap (kg)</th>
                  <th>Del</th>
                </tr>
              </thead>
              <tbody>
                {ap.productionLogs
                  .filter((pl) => !q || pl.machine_name.toLowerCase().includes(q) || pl.operator_name.toLowerCase().includes(q) || (partMap.get(pl.part_id)?.part_name ?? "").toLowerCase().includes(q))
                  .map((pl) => {
                    const part = partMap.get(pl.part_id);
                    const die = ap.dies.find((d) => d.id === pl.die_id);
                    const rejRate = pl.ok_qty + pl.rejected_qty > 0 ? ((pl.rejected_qty / (pl.ok_qty + pl.rejected_qty)) * 100).toFixed(1) : "0.0";
                    return (
                      <tr key={pl.id}>
                        <td className="nowrap"><strong>{formatDate(pl.date)}</strong><div style={{ fontSize: 11, color: "var(--text-subtle)" }}>Shift: {pl.shift}</div></td>
                        <td><strong>{pl.machine_name}</strong><div style={{ fontSize: 11.5, color: "var(--text-subtle)" }}>{pl.operator_name}</div></td>
                        <td><strong>{part?.part_name ?? "Part"}</strong><div className="mono" style={{ fontSize: 11, color: "var(--text-subtle)" }}>{die?.die_no ?? "—"}</div></td>
                        <td className="num mono">{pl.strokes_run.toLocaleString("en-IN")}</td>
                        <td className="num">
                          <strong style={{ color: "var(--success)" }}>{pl.ok_qty.toLocaleString("en-IN")}</strong>
                          <div style={{ fontSize: 11, color: "var(--text-subtle)" }}>
                            {pl.shift_hours && pl.shift_hours > 0
                              ? `${Math.round(pl.ok_qty / pl.shift_hours).toLocaleString("en-IN")}/hr (${pl.shift_hours}h)`
                              : "—"}
                          </div>
                        </td>
                        <td className="num" style={{ color: pl.rejected_qty > 0 ? "var(--danger)" : undefined }}>
                          {pl.rejected_qty} / {pl.rework_qty} <span style={{ fontSize: 11 }}>({rejRate}%)</span>
                        </td>
                        <td className="num">{pl.scrap_weight_kg.toFixed(1)}</td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-sm btn-danger"
                            title="Delete production log"
                            aria-label="Delete production log"
                            onClick={() =>
                              setConfirmDialog({
                                title: "Delete Production Entry?",
                                message: "Remove this shift production record?",
                                confirmLabel: "Delete",
                                tone: "danger",
                                onConfirm: () =>
                                  onUpdateAutoPress({ ...ap, productionLogs: ap.productionLogs.filter((x) => x.id !== pl.id) }, "PROD_LOG_DELETED", "Deleted shift production entry"),
                              })
                            }
                          >
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}

        {tab === "dies" && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Die # / Rack</th>
                  <th>Die Name &amp; Part</th>
                  <th>Ownership</th>
                  <th>Tonnage / Cav.</th>
                  <th className="num">Strokes / Limit</th>
                  <th>Tool Health</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {ap.dies
                  .filter((d) => !q || d.die_no.toLowerCase().includes(q) || d.die_name.toLowerCase().includes(q))
                  .map((die) => {
                    const pct = Math.min(100, Math.round((die.total_strokes / Math.max(1, die.maintenance_interval)) * 100));
                    const due = die.total_strokes >= die.maintenance_interval || die.status === "sharpening_due";
                    return (
                      <tr key={die.id}>
                        <td className="mono"><strong>{die.die_no}</strong><div style={{ fontSize: 11, color: "var(--text-subtle)" }}>{die.rack_location}</div></td>
                        <td><strong>{die.die_name}</strong><div style={{ fontSize: 11.5, color: "var(--text-subtle)" }}>{die.part_id ? partMap.get(die.part_id)?.part_name : "Multi-part"}</div></td>
                        <td><span className={`badge ${die.owner_type === "customer" ? "badge-amber" : "badge-indigo"}`}>{die.owner_type === "customer" ? (custMap.get(die.customer_id ?? "")?.name ?? "Customer Die") : "Own Die"}</span></td>
                        <td className="mono">{die.tonnage_required} • {die.cavities} cav</td>
                        <td className="num">
                          <div className="mono"><strong>{die.total_strokes.toLocaleString("en-IN")}</strong> / {die.maintenance_interval.toLocaleString("en-IN")}</div>
                          <div className="progress-track"><div className={`progress-fill ${due ? "" : "done"}`} style={{ width: `${pct}%`, background: due ? "var(--danger)" : undefined }} /></div>
                        </td>
                        <td>
                          {due ? (
                            <span className="badge badge-red"><AlertTriangle size={11} style={{ marginRight: 3 }} /> Sharpening Due</span>
                          ) : (
                            <span className="badge badge-green"><CheckCircle2 size={11} style={{ marginRight: 3 }} /> Healthy ({pct}%)</span>
                          )}
                        </td>
                        <td>
                          <div className="toolbar" style={{ gap: 6, flexWrap: "nowrap" }}>
                            <button
                              type="button"
                              className="btn btn-sm"
                              title="Mark die sharpened / serviced & reset stroke counter"
                              onClick={() =>
                                onUpdateAutoPress(
                                  {
                                    ...ap,
                                    dies: ap.dies.map((x) =>
                                      x.id === die.id ? { ...x, total_strokes: 0, status: "active", last_serviced_date: new Date().toISOString().slice(0, 10) } : x,
                                    ),
                                  },
                                  "DIE_SERVICED",
                                  `Serviced & reset strokes for ${die.die_no}`,
                                )
                              }
                            >
                              <RotateCcw size={13} /> Serviced
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              title="Edit die"
                              aria-label="Edit die"
                              onClick={() => {
                                setEditingDie(die);
                                setDNo(die.die_no); setDName(die.die_name); setDOwner(die.owner_type);
                                setDCustId(die.customer_id ?? state.customers[0]?.id ?? "");
                                setDPartId(die.part_id ?? ""); setDCav(String(die.cavities));
                                setDTon(die.tonnage_required); setDRack(die.rack_location);
                                setDStrokes(String(die.total_strokes)); setDInterval(String(die.maintenance_interval));
                                setShowDieModal(true);
                              }}
                            >
                              <Pencil size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}

        {tab === "itc04" && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Inward DC #</th>
                  <th>Customer / Material</th>
                  <th>Heat / Lot</th>
                  <th className="num">Rec. (kg)</th>
                  <th className="num">Dispatched (kg)</th>
                  <th className="num">Scrap (kg)</th>
                  <th className="num">Pending (kg)</th>
                  <th>1-Year Return Rule</th>
                </tr>
              </thead>
              <tbody>
                {ap.inwardDcs.map((inw) => {
                  const bal = Math.max(0, Math.round((inw.received_weight_kg - inw.returned_weight_kg - inw.scrap_weight_kg) * 100) / 100);
                  const days = Math.max(0, Math.floor((Date.now() - new Date(inw.date).getTime()) / 86_400_000));
                  const overdue = bal > 0 && days > 365;
                  const warn = bal > 0 && days >= 300 && days <= 365;
                  return (
                    <tr key={inw.id}>
                      <td className="mono"><strong>{inw.dc_no}</strong><div style={{ fontSize: 11, color: "var(--text-subtle)" }}>{formatDate(inw.date)}</div></td>
                      <td><strong>{custMap.get(inw.customer_id)?.name ?? "Customer"}</strong><div style={{ fontSize: 11.5, color: "var(--text-subtle)" }}>{inw.material_desc}</div></td>
                      <td className="mono">{inw.heat_lot_no || "—"}</td>
                      <td className="num">{inw.received_weight_kg.toFixed(1)}</td>
                      <td className="num" style={{ color: "var(--success)" }}>{inw.returned_weight_kg.toFixed(1)}</td>
                      <td className="num">{inw.scrap_weight_kg.toFixed(1)}</td>
                      <td className="num"><strong>{bal.toFixed(1)}</strong></td>
                      <td>
                        {bal === 0 ? (
                          <span className="badge badge-green">Closed</span>
                        ) : overdue ? (
                          <span className="badge badge-red">{days}d — Overdue (&gt;1 Yr)</span>
                        ) : warn ? (
                          <span className="badge badge-amber">{days}d — Return Soon</span>
                        ) : (
                          <span className="badge badge-indigo">{days}d / 365d OK</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Part Master Modal */}
      {showPartModal && (
        <div className="modal-backdrop" onClick={() => setShowPartModal(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSavePart}>
            <div className="modal-header">
              <h3>{editingPart ? `Edit Part — ${editingPart.part_no}` : "Add Customer Press Part (Rate Contract)"}</h3>
              <button type="button" className="btn btn-sm" aria-label="Close" title="Close" onClick={() => setShowPartModal(false)}><X size={15} /></button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field span-2">
                  <label>Customer</label>
                  <select className="select" value={pCustId} onChange={(e) => setPCustId(e.target.value)}>
                    {state.customers.filter((c) => !c.is_deleted).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div className="field"><label>Part No. *</label><input className="input mono" required placeholder="W601" value={pNo} onChange={(e) => setPNo(e.target.value)} /></div>
                <div className="field"><label>Drawing Rev</label><input className="input mono" value={pRev} onChange={(e) => setPRev(e.target.value)} /></div>
                <div className="field span-2"><label>Part Name / Description *</label><input className="input" required placeholder="W601 BLANK" value={pName} onChange={(e) => setPName(e.target.value)} /></div>
                <div className="field">
                  <label>Operation</label>
                  <select className="select" value={pOp} onChange={(e) => setPOp(e.target.value as PressOperation)}>
                    {OPERATIONS.map((o) => <option key={o} value={o}>{o.toUpperCase()}</option>)}
                  </select>
                </div>
                <div className="field"><label>Material Grade</label><input className="input" placeholder="CRCA / MS / SS 304" value={pGrade} onChange={(e) => setPGrade(e.target.value)} /></div>
                <div className="field"><label>Thickness (mm)</label><input className="input" type="number" step="0.05" value={pThick} onChange={(e) => setPThick(e.target.value)} /></div>
                <div className="field"><label>Unit Weight (g)</label><input className="input" type="number" step="0.1" value={pWeight} onChange={(e) => setPWeight(e.target.value)} /></div>
                <div className="field"><label>HSN / SAC</label><input className="input mono" value={pHsn} onChange={(e) => setPHsn(e.target.value)} /></div>
                <div className="field"><label>Contract Rate (₹/pc)</label><input className="input" type="number" step="0.01" value={pRate} onChange={(e) => setPRate(e.target.value)} /></div>
                <div className="field"><label>GST %</label><GstRateInput value={pGst} onChange={setPGst} /></div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setShowPartModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">{editingPart ? "Update Part" : "Save Part"}</button>
            </div>
          </form>
        </div>
      )}

      {/* Inward DC Modal */}
      {showInwModal && (
        <div className="modal-backdrop" onClick={() => setShowInwModal(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSaveInward}>
            <div className="modal-header">
              <h3>{editingInw ? `Edit Inward DC — ${editingInw.dc_no}` : "Record Customer Raw Material (Inward DC)"}</h3>
              <button type="button" className="btn btn-sm" aria-label="Close" title="Close" onClick={() => setShowInwModal(false)}><X size={15} /></button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field"><label>Inward DC # *</label><input className="input mono" required placeholder="INW/2627/050" value={iDcNo} onChange={(e) => setIDcNo(e.target.value)} /></div>
                <div className="field"><label>Date</label><input className="input" type="date" value={iDate} onChange={(e) => setIDate(e.target.value)} /></div>
                <div className="field span-2">
                  <label>Customer</label>
                  <select className="select" value={iCustId} onChange={(e) => setICustId(e.target.value)}>
                    {state.customers.filter((c) => !c.is_deleted).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div className="field span-2"><label>Raw Material Description *</label><input className="input" required placeholder="CRCA Sheet 1.2mm × 1250 × 2500" value={iDesc} onChange={(e) => setIDesc(e.target.value)} /></div>
                <div className="field"><label>Heat / Coil / Lot #</label><input className="input mono" value={iHeat} onChange={(e) => setIHeat(e.target.value)} /></div>
                <div className="field"><label>Thickness (mm)</label><input className="input" type="number" step="0.05" value={iThick} onChange={(e) => setIThick(e.target.value)} /></div>
                <div className="field"><label>Sheet/Coil Qty</label><input className="input" type="number" value={iQty} onChange={(e) => setIQty(e.target.value)} /></div>
                <div className="field"><label>Received Weight (kg)</label><input className="input" type="number" step="0.1" value={iWt} onChange={(e) => setIWt(e.target.value)} /></div>
                <div className="field"><label>Dispatched (kg)</label><input className="input" type="number" step="0.1" value={iRetWt} onChange={(e) => setIRetWt(e.target.value)} /></div>
                <div className="field"><label>Scrap (kg)</label><input className="input" type="number" step="0.1" value={iScrapWt} onChange={(e) => setIScrapWt(e.target.value)} /></div>
                <div className="field"><label>Status</label><select className="select" value={iStatus} onChange={(e) => setIStatus(e.target.value as InwardMaterialDc["status"])}><option value="open">Open</option><option value="part_returned">Part Returned</option><option value="closed">Closed</option></select></div>
                <div className="field"><label>Notes</label><input className="input" value={iNotes} onChange={(e) => setINotes(e.target.value)} /></div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setShowInwModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">{editingInw ? "Update DC" : "Save Inward DC"}</button>
            </div>
          </form>
        </div>
      )}

      {/* Production & Scrap Log Modal */}
      {showProdModal && (
        <div className="modal-backdrop" onClick={() => setShowProdModal(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSaveProduction}>
            <div className="modal-header">
              <h3>Log Shift Production, Rejection &amp; Scrap</h3>
              <button type="button" className="btn btn-sm" aria-label="Close" title="Close" onClick={() => setShowProdModal(false)}><X size={15} /></button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field"><label>Date</label><input className="input" type="date" value={prDate} onChange={(e) => setPrDate(e.target.value)} /></div>
                <div className="field"><label>Shift</label><select className="select" value={prShift} onChange={(e) => setPrShift(e.target.value as ShiftProductionLog["shift"])}><option value="Day">Day</option><option value="Night">Night</option><option value="A">Shift A</option><option value="B">Shift B</option><option value="C">Shift C</option></select></div>
                <div className="field"><label>Press Machine</label><input className="input" placeholder="100T Power Press #1" value={prMachine} onChange={(e) => setPrMachine(e.target.value)} /></div>
                <div className="field"><label>Operator Name</label><input className="input" placeholder="Suresh Kumar" value={prOpName} onChange={(e) => setPrOpName(e.target.value)} /></div>
                <div className="field span-2"><label>Part Produced *</label><select className="select" value={prPartId} onChange={(e) => setPrPartId(e.target.value)}>{ap.parts.map((p) => <option key={p.id} value={p.id}>{p.part_no} — {p.part_name}</option>)}</select></div>
                <div className="field"><label>Die Used (auto-counts strokes)</label><select className="select" value={prDieId} onChange={(e) => setPrDieId(e.target.value)}><option value="">None</option>{ap.dies.map((d) => <option key={d.id} value={d.id}>{d.die_no} — {d.die_name}</option>)}</select></div>
                <div className="field"><label>Inward DC Ref (adds scrap kg)</label><select className="select" value={prInwId} onChange={(e) => setPrInwId(e.target.value)}><option value="">None</option>{ap.inwardDcs.map((d) => <option key={d.id} value={d.id}>{d.dc_no} — {d.material_desc}</option>)}</select></div>
                <div className="field"><label>Strokes Run</label><input className="input" type="number" min="0" value={prStrokes} onChange={(e) => setPrStrokes(e.target.value)} /></div>
                <div className="field"><label>Shift Hours (for Qty/hr)</label><input className="input" type="number" min="0.5" max="24" step="0.5" value={prHours} onChange={(e) => setPrHours(e.target.value)} /></div>
                <div className="field"><label>OK Qty</label><input className="input" type="number" min="0" value={prOk} onChange={(e) => setPrOk(e.target.value)} /></div>
                <div className="field"><label>Rejected Qty</label><input className="input" type="number" min="0" value={prRej} onChange={(e) => setPrRej(e.target.value)} /></div>
                <div className="field"><label>Rework Qty</label><input className="input" type="number" min="0" value={prRew} onChange={(e) => setPrRew(e.target.value)} /></div>
                <div className="field"><label>Scrap Weight (kg)</label><input className="input" type="number" min="0" step="0.1" value={prScrap} onChange={(e) => setPrScrap(e.target.value)} /></div>
                <div className="field"><label>Notes</label><input className="input" value={prNotes} onChange={(e) => setPrNotes(e.target.value)} /></div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setShowProdModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Save Production Log</button>
            </div>
          </form>
        </div>
      )}

      {/* Die Register Modal */}
      {showDieModal && (
        <div className="modal-backdrop" onClick={() => setShowDieModal(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSaveDie}>
            <div className="modal-header">
              <h3>{editingDie ? `Edit Die — ${editingDie.die_no}` : "Add Die / Tooling Record"}</h3>
              <button type="button" className="btn btn-sm" aria-label="Close" title="Close" onClick={() => setShowDieModal(false)}><X size={15} /></button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field"><label>Die # *</label><input className="input mono" required placeholder="DIE-W601-01" value={dNo} onChange={(e) => setDNo(e.target.value)} /></div>
                <div className="field"><label>Rack / Location</label><input className="input" placeholder="Rack A-04" value={dRack} onChange={(e) => setDRack(e.target.value)} /></div>
                <div className="field span-2"><label>Die Name *</label><input className="input" required value={dName} onChange={(e) => setDName(e.target.value)} /></div>
                <div className="field"><label>Ownership</label><select className="select" value={dOwner} onChange={(e) => setDOwner(e.target.value as DieToolRecord["owner_type"])}><option value="customer">Customer-Owned Die</option><option value="own">Company-Owned Die</option></select></div>
                {dOwner === "customer" && (
                  <div className="field"><label>Customer</label><select className="select" value={dCustId} onChange={(e) => setDCustId(e.target.value)}>{state.customers.filter((c) => !c.is_deleted).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
                )}
                <div className="field"><label>Press Tonnage</label><input className="input" placeholder="60T / 100T / 200T" value={dTon} onChange={(e) => setDTon(e.target.value)} /></div>
                <div className="field"><label>Cavities</label><input className="input" type="number" min="1" value={dCav} onChange={(e) => setDCav(e.target.value)} /></div>
                <div className="field"><label>Current Strokes</label><input className="input" type="number" min="0" value={dStrokes} onChange={(e) => setDStrokes(e.target.value)} /></div>
                <div className="field"><label>Sharpen Every N Strokes</label><input className="input" type="number" min="1000" value={dInterval} onChange={(e) => setDInterval(e.target.value)} /></div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setShowDieModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">{editingDie ? "Update Die" : "Save Die"}</button>
            </div>
          </form>
        </div>
      )}

      {/* Outward DC Modal */}
      {showOutModal && (
        <div className="modal-backdrop" onClick={() => setShowOutModal(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSaveOutwardDc}>
            <div className="modal-header">
              <h3>New Outward Dispatch DC (Ready for Monthly Bill)</h3>
              <button type="button" className="btn btn-sm" aria-label="Close" title="Close" onClick={() => setShowOutModal(false)}><X size={15} /></button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field"><label>Outward DC #</label><input className="input mono" value={oDcNo} onChange={(e) => setODcNo(e.target.value)} /></div>
                <div className="field"><label>Date</label><input className="input" type="date" value={oDate} onChange={(e) => setODate(e.target.value)} /></div>
                <div className="field span-2"><label>Customer</label><select className="select" value={oCustId} onChange={(e) => setOCustId(e.target.value)}>{state.customers.filter((c) => !c.is_deleted).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
                <div className="field span-2"><label>Part (uses Contract Rate &amp; HSN)</label><select className="select" value={oPartId} onChange={(e) => setOPartId(e.target.value)}>{ap.parts.map((p) => <option key={p.id} value={p.id}>{p.part_no} — {p.part_name} (₹{p.rate})</option>)}</select></div>
                <div className="field"><label>Dispatch Qty *</label><input className="input" type="number" min="1" required value={oQty} onChange={(e) => setOQty(e.target.value)} /></div>
                <div className="field"><label>Customer PO #</label><input className="input mono" value={oPoNo} onChange={(e) => setOPoNo(e.target.value)} /></div>
                <div className="field"><label>Vehicle No.</label><input className="input mono" value={oVehicle} onChange={(e) => setOVehicle(e.target.value)} /></div>
                <div className="field"><label>Heat / Lot #</label><input className="input mono" value={oHeat} onChange={(e) => setOHeat(e.target.value)} /></div>
                <div className="field"><label>Linked Inward DC</label><select className="select" value={oInwId} onChange={(e) => setOInwId(e.target.value)}><option value="">None</option>{ap.inwardDcs.map((d) => <option key={d.id} value={d.id}>{d.dc_no}</option>)}</select></div>
                <div className="field"><label>PDI Inspection</label><select className="select" value={oPdi} onChange={(e) => setOPdi(e.target.value as OutwardDispatchDc["pdi_status"])}><option value="passed">Passed</option><option value="pending">Pending</option><option value="hold">Hold</option></select></div>
                <div className="field"><label>Inspector Name</label><input className="input" value={oInsp} onChange={(e) => setOInsp(e.target.value)} /></div>
                <div className="field"><label>Notes</label><input className="input" value={oNotes} onChange={(e) => setONotes(e.target.value)} /></div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setShowOutModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Save Outward DC</button>
            </div>
          </form>
        </div>
      )}

      {/* Printable PDI / Gate Pass Modal */}
      {previewPdiDc && (
        <div className="modal-backdrop" onClick={() => setPreviewPdiDc(null)}>
          <div className="modal wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header no-print">
              <h3>Pre-Dispatch Inspection (PDI) &amp; Gate Pass — {previewPdiDc.dc_no}</h3>
              <button type="button" className="btn btn-sm" aria-label="Close" title="Close" onClick={() => setPreviewPdiDc(null)}><X size={15} /></button>
            </div>
            <div className="modal-body">
              <div className="invoice-paper">
                <div className="invoice-paper-head">
                  <div>
                    <h2>{state.company.legal_name}</h2>
                    <div style={{ fontSize: 12.5, color: "#475569" }}>Pre-Dispatch Inspection (PDI) &amp; Delivery Challan</div>
                    <div style={{ fontSize: 12 }}>GSTIN: {state.company.gstin ?? "Unregistered"}</div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: 15, fontWeight: 800 }}>PDI / OUTWARD DC</div>
                    <div className="mono" style={{ fontWeight: 700 }}>{previewPdiDc.dc_no}</div>
                    <div style={{ fontSize: 12 }}>Date: {formatDate(previewPdiDc.date)}</div>
                  </div>
                </div>
                <div className="invoice-meta-grid">
                  <div>
                    <strong>Customer:</strong> {custMap.get(previewPdiDc.customer_id)?.name ?? "Customer"}
                    <div><strong>PO No:</strong> <span className="mono">{previewPdiDc.po_no || "—"}</span></div>
                    <div><strong>Vehicle No:</strong> <span className="mono">{previewPdiDc.vehicle_no || "—"}</span></div>
                  </div>
                  <div>
                    <div><strong>Heat / Lot No:</strong> <span className="mono">{previewPdiDc.heat_lot_no || "—"}</span></div>
                    <div><strong>PDI Status:</strong> <strong style={{ color: previewPdiDc.pdi_status === "passed" ? "#059669" : "#dc2626" }}>{previewPdiDc.pdi_status.toUpperCase()}</strong></div>
                    <div><strong>Inspector:</strong> {previewPdiDc.inspector_name}</div>
                  </div>
                </div>
                <table>
                  <thead><tr><th>#</th><th>Part Description</th><th>HSN</th><th className="num">Dispatch Qty</th><th>Visual / Dim. Check</th></tr></thead>
                  <tbody>
                    {previewPdiDc.items.map((it, idx) => (
                      <tr key={idx}>
                        <td>{idx + 1}</td>
                        <td><strong>{it.description}</strong></td>
                        <td className="mono">{it.hsn_sac_code}</td>
                        <td className="num"><strong>{it.qty.toLocaleString("en-IN")}</strong></td>
                        <td>OK — Within Tolerance</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: 28, fontSize: 12 }}>
                  <span>Customer Receiver Sign</span>
                  <span>QC Inspector ({previewPdiDc.inspector_name})</span>
                  <span>Authorised Signatory</span>
                </div>
              </div>
            </div>
            <div className="modal-footer no-print">
              <button type="button" className="btn" onClick={() => setPreviewPdiDc(null)}>Close</button>
              <button type="button" className="btn btn-primary" onClick={() => window.print()}><Printer size={15} /> Print / PDF</button>
            </div>
          </div>
        </div>
      )}

      {confirmDialog && <ConfirmDialog dialog={confirmDialog} onClose={() => setConfirmDialog(null)} />}
    </>
  );
}
