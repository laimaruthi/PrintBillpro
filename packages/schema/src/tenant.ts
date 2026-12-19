import { z } from "zod";
import {
  GstinSchema,
  IsoTimestampSchema,
  PrintJobTypeSchema,
  StateCodeSchema,
  UserRoleSchema,
  UuidSchema,
} from "./common.js";

export const PlanCodeSchema = z.enum(["trial", "starter", "growth", "pro"]);
export const SubscriptionStatusSchema = z.enum(["trialing", "active", "past_due", "expired", "cancelled"]);

export const CompanySchema = z.object({
  id: UuidSchema,
  legal_name: z.string().min(2).max(160),
  trade_name: z.string().max(160).nullable().default(null),
  gstin: GstinSchema.nullable().default(null),
  state_code: StateCodeSchema,
  gst_scheme: z.enum(["regular", "composition", "unregistered"]).default("regular"),
  enabled_job_types: z.array(PrintJobTypeSchema).min(1).default(["offset", "digital", "flex", "custom"]),
  phone: z.string().max(20).nullable().default(null),
  email: z.string().email().nullable().default(null),
  address: z.string().max(400).nullable().default(null),
  storage_used_bytes: z.number().int().nonnegative().default(0),
  created_at: IsoTimestampSchema,
  updated_at: IsoTimestampSchema,
});
export type Company = z.infer<typeof CompanySchema>;

export const SubscriptionSchema = z.object({
  id: UuidSchema,
  company_id: UuidSchema,
  plan_code: PlanCodeSchema,
  status: SubscriptionStatusSchema,
  max_branches: z.number().int().positive(),
  max_devices: z.number().int().positive(),
  storage_limit_bytes: z.number().int().positive(),
  current_period_end: IsoTimestampSchema,
  updated_at: IsoTimestampSchema,
});
export type Subscription = z.infer<typeof SubscriptionSchema>;

export const BranchSchema = z.object({
  id: UuidSchema,
  company_id: UuidSchema,
  name: z.string().min(1).max(120),
  branch_code: z.string().trim().toUpperCase().min(1).max(3),
  gstin: GstinSchema.nullable().default(null),
  state_code: StateCodeSchema,
  address: z.string().max(400).nullable().default(null),
  is_active: z.boolean().default(true),
  created_at: IsoTimestampSchema,
  updated_at: IsoTimestampSchema,
});
export type Branch = z.infer<typeof BranchSchema>;

export const DeviceSchema = z.object({
  id: UuidSchema,
  company_id: UuidSchema,
  branch_id: UuidSchema,
  device_name: z.string().min(1).max(100),
  device_code: z.string().trim().toUpperCase().min(1).max(2),
  invoice_prefix: z.string().min(1).max(8),
  last_server_seq: z.number().int().nonnegative().default(0),
  last_synced_at: IsoTimestampSchema.nullable().default(null),
  is_active: z.boolean().default(true),
  created_at: IsoTimestampSchema,
  updated_at: IsoTimestampSchema,
});
export type Device = z.infer<typeof DeviceSchema>;

export const UserProfileSchema = z.object({
  id: UuidSchema,
  company_id: UuidSchema,
  branch_id: UuidSchema.nullable().default(null),
  full_name: z.string().min(1).max(120),
  email: z.string().email(),
  role: UserRoleSchema,
  is_active: z.boolean().default(true),
  created_at: IsoTimestampSchema,
  updated_at: IsoTimestampSchema,
});
export type UserProfile = z.infer<typeof UserProfileSchema>;

/**
 * Signed token cached on each Windows PC so paying tenants can continue
 * billing offline during temporary internet outages.
 */
export const OfflineLicensePayloadSchema = z.object({
  company_id: UuidSchema,
  device_id: UuidSchema,
  plan_code: PlanCodeSchema,
  status: SubscriptionStatusSchema,
  max_devices: z.number().int().positive(),
  storage_limit_bytes: z.number().int().positive(),
  issued_at: IsoTimestampSchema,
  offline_grace_until: IsoTimestampSchema,
  subscription_period_end: IsoTimestampSchema,
});
export type OfflineLicensePayload = z.infer<typeof OfflineLicensePayloadSchema>;
