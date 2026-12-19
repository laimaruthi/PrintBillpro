import type { AutoPressData } from "./types";

export function createAutoPressSeed(defaultCustomerId: string): AutoPressData {
  const today = new Date().toISOString().slice(0, 10);
  const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

  return {
    parts: [
      { id: "ap-p1", customer_id: defaultCustomerId, part_no: "W601", part_name: "W601 BLANK", operation: "blanking", material_grade: "CRCA", thickness_mm: 1.2, unit_weight_g: 42, hsn_sac_code: "9988", rate: 1.0, gst_rate_percent: 18, drawing_rev: "R2" },
      { id: "ap-p2", customer_id: defaultCustomerId, part_no: "RBI-1H", part_name: "RBI 1 HOLE", operation: "piercing", material_grade: "MS", thickness_mm: 1.5, unit_weight_g: 28, hsn_sac_code: "9988", rate: 0.85, gst_rate_percent: 18, drawing_rev: "R1" },
      { id: "ap-p3", customer_id: defaultCustomerId, part_no: "RBI-2H", part_name: "RBI 2 HOLES", operation: "piercing", material_grade: "MS", thickness_mm: 1.5, unit_weight_g: 26, hsn_sac_code: "9988", rate: 0.85, gst_rate_percent: 18, drawing_rev: "R1" },
      { id: "ap-p4", customer_id: defaultCustomerId, part_no: "SS-CUP", part_name: "SS CUP", operation: "drawing", material_grade: "SS 304", thickness_mm: 0.8, unit_weight_g: 35, hsn_sac_code: "9988", rate: 1.5, gst_rate_percent: 18, drawing_rev: "R3" },
      { id: "ap-p5", customer_id: defaultCustomerId, part_no: "W105-SS", part_name: "W105 SIDE SUPPORT", operation: "bending", material_grade: "HR", thickness_mm: 2.0, unit_weight_g: 68, hsn_sac_code: "9988", rate: 1.5, gst_rate_percent: 18, drawing_rev: "R0" },
      { id: "ap-p6", customer_id: defaultCustomerId, part_no: "HC-1MM-N", part_name: "1MM NEW HOSE CLIP", operation: "stamping", material_grade: "SS 304", thickness_mm: 1.0, unit_weight_g: 18, hsn_sac_code: "9988", rate: 1.8, gst_rate_percent: 18, drawing_rev: "R2" },
    ],
    inwardDcs: [
      {
        id: "ap-idc1",
        dc_no: "INW/2627/041",
        date: daysAgo(18),
        customer_id: defaultCustomerId,
        material_desc: "CRCA Sheet 1.2mm × 1250 × 2500",
        heat_lot_no: "HT-26-8841",
        thickness_mm: 1.2,
        received_qty: 200,
        received_weight_kg: 5800,
        returned_qty: 50008,
        returned_weight_kg: 2100,
        scrap_weight_kg: 340,
        status: "part_returned",
        notes: "Customer raw material for W601 Blank job work (Sec 143 / ITC-04)",
      },
      {
        id: "ap-idc2",
        dc_no: "INW/2627/048",
        date: daysAgo(6),
        customer_id: defaultCustomerId,
        material_desc: "SS 304 Strip 1.0mm Coil",
        heat_lot_no: "SS-9021-B",
        thickness_mm: 1.0,
        received_qty: 4,
        received_weight_kg: 1200,
        returned_qty: 0,
        returned_weight_kg: 0,
        scrap_weight_kg: 28,
        status: "open",
        notes: "For Hose Clip & SS Cup order",
      },
    ],
    dies: [
      { id: "ap-d1", die_no: "DIE-W601-01", die_name: "W601 Compound Blanking Die", owner_type: "customer", customer_id: defaultCustomerId, part_id: "ap-p1", cavities: 2, tonnage_required: "100T", rack_location: "Rack A-04", total_strokes: 46200, maintenance_interval: 50000, last_serviced_date: daysAgo(45), status: "active" },
      { id: "ap-d2", die_no: "DIE-RBI-02", die_name: "RBI 1 & 2 Hole Piercing Tool", owner_type: "customer", customer_id: defaultCustomerId, part_id: "ap-p2", cavities: 1, tonnage_required: "60T", rack_location: "Rack B-01", total_strokes: 31400, maintenance_interval: 30000, last_serviced_date: daysAgo(90), status: "sharpening_due" },
      { id: "ap-d3", die_no: "DIE-HC-04", die_name: "1mm Hose Clip Progressive Die", owner_type: "own", customer_id: null, part_id: "ap-p6", cavities: 4, tonnage_required: "60T", rack_location: "Rack C-02", total_strokes: 14500, maintenance_interval: 40000, last_serviced_date: daysAgo(12), status: "active" },
    ],
    productionLogs: [
      { id: "ap-pl1", date: daysAgo(2), shift: "Day", machine_name: "100T Power Press #1", operator_name: "Suresh Kumar", part_id: "ap-p1", die_id: "ap-d1", inward_dc_id: "ap-idc1", strokes_run: 5200, shift_hours: 8, produced_qty: 10400, ok_qty: 10320, rejected_qty: 55, rework_qty: 25, scrap_weight_kg: 48.5, notes: "Normal burr within tolerance" },
      { id: "ap-pl2", date: today, shift: "Day", machine_name: "60T Power Press #2", operator_name: "Ramesh V", part_id: "ap-p6", die_id: "ap-d3", inward_dc_id: "ap-idc2", strokes_run: 1500, shift_hours: 6, produced_qty: 6000, ok_qty: 5940, rejected_qty: 40, rework_qty: 20, scrap_weight_kg: 12.2, notes: "PDI checked" },
    ],
    outwardDcs: [
      {
        id: "ap-odc1",
        dc_no: "DC/2627/181",
        date: daysAgo(4),
        customer_id: defaultCustomerId,
        po_no: "PO/KT/26-27/09",
        inward_dc_id: "ap-idc1",
        vehicle_no: "TN-02-AB-4410",
        heat_lot_no: "HT-26-8841",
        items: [
          { part_id: "ap-p1", description: "W601 BLANK", hsn_sac_code: "9988", qty: 25000, rate: 1.0, gst_rate_percent: 18 },
          { part_id: "ap-p2", description: "RBI 1 HOLE", hsn_sac_code: "9988", qty: 12000, rate: 0.85, gst_rate_percent: 18 },
        ],
        status: "pending_bill",
        billed_invoice_no: null,
        pdi_status: "passed",
        inspector_name: "QC Engineer",
        notes: "Batch 1 dispatch",
      },
      {
        id: "ap-odc2",
        dc_no: "DC/2627/187",
        date: today,
        customer_id: defaultCustomerId,
        po_no: "PO/KT/26-27/09",
        inward_dc_id: "ap-idc1",
        vehicle_no: "TN-02-AB-4410",
        heat_lot_no: "HT-26-8841",
        items: [
          { part_id: "ap-p1", description: "W601 BLANK", hsn_sac_code: "9988", qty: 25008, rate: 1.0, gst_rate_percent: 18 },
          { part_id: "ap-p6", description: "1MM NEW HOSE CLIP", hsn_sac_code: "9988", qty: 11716, rate: 1.8, gst_rate_percent: 18 },
        ],
        status: "pending_bill",
        billed_invoice_no: null,
        pdi_status: "passed",
        inspector_name: "QC Engineer",
        notes: "Batch 2 dispatch — ready for monthly GST bill",
      },
    ],
  };
}
