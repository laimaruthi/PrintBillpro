import { z } from "zod";
import { IsoTimestampSchema, UuidSchema } from "./common.js";

export const SyncEntityTypeSchema = z.enum([
  "customers",
  "materials",
  "stock_movements",
  "expenses",
  "jobs",
  "job_files",
  "invoices",
  "payments",
  "payment_allocations",
  "vouchers",
  "payroll_runs",
]);
export type SyncEntityType = z.infer<typeof SyncEntityTypeSchema>;

export const SyncOperationSchema = z.enum(["upsert", "delete"]);

export const OutboxMutationSchema = z.object({
  mutation_id: UuidSchema,
  company_id: UuidSchema,
  device_id: UuidSchema,
  entity_type: SyncEntityTypeSchema,
  entity_id: UuidSchema,
  operation: SyncOperationSchema,
  payload: z.record(z.unknown()),
  client_timestamp: IsoTimestampSchema,
  retry_count: z.number().int().nonnegative().default(0),
});
export type OutboxMutation = z.infer<typeof OutboxMutationSchema>;

export const SyncPushRequestSchema = z.object({
  device_id: UuidSchema,
  mutations: z.array(OutboxMutationSchema).min(1).max(200),
});
export type SyncPushRequest = z.infer<typeof SyncPushRequestSchema>;

export const SyncPushMutationResultSchema = z.object({
  mutation_id: UuidSchema,
  status: z.enum(["accepted", "duplicate", "rejected"]),
  server_seq: z.number().int().nonnegative().nullable().default(null),
  error: z.string().nullable().default(null),
});

export const SyncPushResponseSchema = z.object({
  results: z.array(SyncPushMutationResultSchema),
  server_time: IsoTimestampSchema,
});
export type SyncPushResponse = z.infer<typeof SyncPushResponseSchema>;

export const SyncDeltaRecordSchema = z.object({
  entity_type: SyncEntityTypeSchema,
  entity_id: UuidSchema,
  server_seq: z.number().int().nonnegative(),
  is_deleted: z.boolean(),
  data: z.record(z.unknown()),
});

export const SyncPullResponseSchema = z.object({
  cursor: z.number().int().nonnegative(),
  has_more: z.boolean(),
  changes: z.array(SyncDeltaRecordSchema),
  server_time: IsoTimestampSchema,
});
export type SyncPullResponse = z.infer<typeof SyncPullResponseSchema>;

export const SignedUploadRequestSchema = z.object({
  branch_id: UuidSchema,
  doc_type: z.enum(["artwork", "proof", "purchase_order", "invoice_pdf"]),
  fy_code: z.string().regex(/^\d{2}-\d{2}$/),
  file_name: z.string().min(1).max(255),
  mime_type: z.string().min(1).max(120),
  size_bytes: z.number().int().positive(),
});
export type SignedUploadRequest = z.infer<typeof SignedUploadRequestSchema>;

export const SignedUploadResponseSchema = z.object({
  storage_key: z.string(),
  upload_url: z.string().url(),
  expires_at: IsoTimestampSchema,
});
export type SignedUploadResponse = z.infer<typeof SignedUploadResponseSchema>;
