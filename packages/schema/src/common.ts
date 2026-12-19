import { z } from "zod";
import { INDIA_STATE_CODES, isValidGstin } from "@press-billing/core";

export const UuidSchema = z.string().uuid();
export const IsoTimestampSchema = z.string().datetime({ offset: true });
export const StateCodeSchema = z
  .string()
  .length(2)
  .refine((code) => code in INDIA_STATE_CODES, { message: "Invalid Indian GST state code." });

export const GstinSchema = z
  .string()
  .trim()
  .toUpperCase()
  .refine((val) => isValidGstin(val), { message: "Invalid Indian GSTIN checksum or format." });

export const UserRoleSchema = z.enum([
  "owner",
  "branch_manager",
  "billing_operator",
  "production",
  "accountant",
]);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const PrintJobTypeSchema = z.enum([
  "offset",
  "digital",
  "flex",
  "packaging",
  "custom",
]);

export const JobStatusSchema = z.enum([
  "estimate",
  "approved",
  "designing",
  "printing",
  "finishing",
  "ready",
  "delivered",
  "cancelled",
]);

export const InvoiceDocTypeSchema = z.enum([
  "tax_invoice",
  "bill_of_supply",
  "delivery_challan",
  "credit_note",
  "debit_note",
]);

export const InvoiceStatusSchema = z.enum(["draft", "finalized", "cancelled"]);
export const PaymentModeSchema = z.enum(["cash", "upi", "bank_transfer", "cheque", "card"]);
export const SyncStatusSchema = z.enum(["pending", "syncing", "synced", "error"]);

export const SyncMetadataSchema = z.object({
  company_id: UuidSchema,
  created_at: IsoTimestampSchema,
  updated_at: IsoTimestampSchema,
  is_deleted: z.boolean().default(false),
  deleted_at: IsoTimestampSchema.nullable().default(null),
  server_seq: z.number().int().nonnegative().nullable().default(null),
  sync_status: SyncStatusSchema.default("pending"),
});
