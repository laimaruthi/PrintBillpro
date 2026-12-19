import { z } from "zod";
import {
  GstinSchema,
  InvoiceDocTypeSchema,
  InvoiceStatusSchema,
  IsoTimestampSchema,
  JobStatusSchema,
  PaymentModeSchema,
  PrintJobTypeSchema,
  StateCodeSchema,
  SyncMetadataSchema,
  UuidSchema,
} from "./common.js";

export const CustomerSchema = SyncMetadataSchema.extend({
  id: UuidSchema,
  name: z.string().min(1).max(160),
  phone: z.string().max(20).nullable().default(null),
  email: z.string().email().nullable().default(null),
  gstin: GstinSchema.nullable().default(null),
  state_code: StateCodeSchema,
  billing_address: z.string().max(400).nullable().default(null),
  credit_limit: z.number().nonnegative().default(0),
  opening_balance: z.number().default(0),
});
export type Customer = z.infer<typeof CustomerSchema>;

export const MaterialSchema = SyncMetadataSchema.extend({
  id: UuidSchema,
  branch_id: UuidSchema,
  name: z.string().min(1).max(160),
  category: z.enum(["paper", "ink", "plate", "flex_media", "finishing", "other"]),
  unit: z.string().min(1).max(20),
  hsn_code: z.string().max(12).nullable().default(null),
  gsm: z.number().int().positive().nullable().default(null),
  size_label: z.string().max(40).nullable().default(null),
  stock_qty: z.number().default(0),
  reorder_level: z.number().nonnegative().default(0),
  default_rate: z.number().nonnegative().default(0),
});
export type Material = z.infer<typeof MaterialSchema>;

export const StockMovementSchema = SyncMetadataSchema.extend({
  id: UuidSchema,
  branch_id: UuidSchema,
  material_id: UuidSchema,
  movement_type: z.enum(["purchase", "job_issue", "adjustment", "return"]),
  qty_delta: z.number(),
  reference_id: UuidSchema.nullable().default(null),
  notes: z.string().max(250).nullable().default(null),
});
export type StockMovement = z.infer<typeof StockMovementSchema>;

export const DeliveryStatusSchema = z.enum([
  "not_delivered",
  "part_delivered",
  "delivered",
]);
export type DeliveryStatus = z.infer<typeof DeliveryStatusSchema>;

export const PaymentKindSchema = z.enum(["advance", "invoice_payment", "general"]);
export type PaymentKind = z.infer<typeof PaymentKindSchema>;

export const JobSchema = SyncMetadataSchema.extend({
  id: UuidSchema,
  branch_id: UuidSchema,
  customer_id: UuidSchema,
  job_number: z.string().min(1).max(32),
  title: z.string().min(1).max(180),
  job_type: PrintJobTypeSchema,
  status: JobStatusSchema.default("estimate"),
  quantity: z.number().positive(),
  delivered_qty: z.number().nonnegative().default(0),
  delivery_status: DeliveryStatusSchema.default("not_delivered"),
  due_date: IsoTimestampSchema.nullable().default(null),
  print_specs: z.record(z.unknown()).default({}),
  estimated_amount: z.number().nonnegative().default(0),
  notes: z.string().max(1000).nullable().default(null),
  assigned_to_user_id: UuidSchema.nullable().default(null),
});
export type Job = z.infer<typeof JobSchema>;

export const JobFileSchema = SyncMetadataSchema.extend({
  id: UuidSchema,
  branch_id: UuidSchema,
  job_id: UuidSchema,
  file_name: z.string().min(1).max(255),
  mime_type: z.string().min(1).max(120),
  size_bytes: z.number().int().positive(),
  storage_key: z.string().min(1).max(512),
  file_kind: z.enum(["artwork", "proof", "purchase_order", "other"]).default("artwork"),
  upload_state: z.enum(["local_only", "uploading", "uploaded", "failed"]).default("local_only"),
});
export type JobFile = z.infer<typeof JobFileSchema>;

export const InvoiceItemSchema = z.object({
  id: UuidSchema,
  company_id: UuidSchema,
  invoice_id: UuidSchema,
  job_id: UuidSchema.nullable().default(null),
  description: z.string().min(1).max(240),
  hsn_sac_code: z.string().min(2).max(12),
  unit: z.string().min(1).max(16).default("PCS"),
  quantity: z.number().positive(),
  unit_price: z.number().nonnegative(),
  discount_amount: z.number().nonnegative().default(0),
  taxable_amount: z.number().nonnegative(),
  gst_rate_percent: z.number().min(0).max(100),
  cgst_amount: z.number().nonnegative().default(0),
  sgst_amount: z.number().nonnegative().default(0),
  igst_amount: z.number().nonnegative().default(0),
  line_total: z.number().nonnegative(),
});
export type InvoiceItem = z.infer<typeof InvoiceItemSchema>;

export const InvoiceSchema = SyncMetadataSchema.extend({
  id: UuidSchema,
  branch_id: UuidSchema,
  device_id: UuidSchema,
  customer_id: UuidSchema,
  doc_type: InvoiceDocTypeSchema.default("tax_invoice"),
  status: InvoiceStatusSchema.default("draft"),
  fy_code: z.string().regex(/^\d{2}-\d{2}$/),
  invoice_number: z.string().min(1).max(16),
  invoice_date: IsoTimestampSchema,
  place_of_supply: StateCodeSchema,
  customer_gstin_snapshot: GstinSchema.nullable().default(null),
  reference_invoice_id: UuidSchema.nullable().default(null),
  taxable_amount: z.number().nonnegative(),
  cgst_amount: z.number().nonnegative().default(0),
  sgst_amount: z.number().nonnegative().default(0),
  igst_amount: z.number().nonnegative().default(0),
  round_off: z.number().default(0),
  total_amount: z.number().nonnegative(),
  advance_applied: z.number().nonnegative().default(0),
  delivery_status: DeliveryStatusSchema.default("not_delivered"),
  pdf_storage_key: z.string().max(512).nullable().default(null),
  notes: z.string().max(1000).nullable().default(null),
  created_by_user_id: UuidSchema,
  items: z.array(InvoiceItemSchema).default([]),
});
export type Invoice = z.infer<typeof InvoiceSchema>;

export const PaymentSchema = SyncMetadataSchema.extend({
  id: UuidSchema,
  branch_id: UuidSchema,
  customer_id: UuidSchema,
  job_id: UuidSchema.nullable().default(null),
  payment_kind: PaymentKindSchema.default("general"),
  payment_date: IsoTimestampSchema,
  amount: z.number().positive(),
  mode: PaymentModeSchema,
  reference_no: z.string().max(80).nullable().default(null),
  notes: z.string().max(400).nullable().default(null),
  received_by_user_id: UuidSchema,
});
export type Payment = z.infer<typeof PaymentSchema>;

export const PaymentAllocationSchema = SyncMetadataSchema.extend({
  id: UuidSchema,
  payment_id: UuidSchema,
  invoice_id: UuidSchema,
  allocated_amount: z.number().positive(),
});
export type PaymentAllocation = z.infer<typeof PaymentAllocationSchema>;
