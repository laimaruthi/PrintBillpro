import type { DeliveryStatus } from "@press-billing/schema";
import type { AppRole, LocalState, NavSection } from "./types";

export const ROLE_LABELS: Record<AppRole, string> = {
  owner: "Admin / Owner",
  billing_operator: "Billing Staff",
  production: "Production Staff",
};

export const ROLE_ALLOWED_SECTIONS: Record<AppRole, NavSection[]> = {
  owner: ["dashboard", "invoices", "auto_press", "jobs", "customers", "payments", "inventory", "accounting", "staff_salary", "sync"],
  billing_operator: ["dashboard", "invoices", "auto_press", "jobs", "customers", "payments", "inventory"],
  production: ["auto_press", "jobs", "customers", "inventory"],
};

export function getDeliveryMeta(status: DeliveryStatus): { label: string; badgeClass: string } {
  switch (status) {
    case "delivered":
      return { label: "Delivered", badgeClass: "badge-green" };
    case "part_delivered":
      return { label: "Part Delivered", badgeClass: "badge-amber" };
    default:
      return { label: "Not Delivered", badgeClass: "badge-slate" };
  }
}

export function computeDeliveryStatus(deliveredQty: number, orderedQty: number): DeliveryStatus {
  if (deliveredQty <= 0) return "not_delivered";
  if (deliveredQty >= orderedQty) return "delivered";
  return "part_delivered";
}

/**
 * Total advance received from a customer minus advances already applied on finalized invoices.
 */
export function getCustomerAdvanceAvailable(state: LocalState, customerId: string): number {
  const totalAdvances = state.payments
    .filter(
      (p) =>
        !p.is_deleted &&
        p.customer_id === customerId &&
        p.payment_kind === "advance",
    )
    .reduce((sum, p) => sum + p.amount, 0);

  const totalApplied = state.invoices
    .filter(
      (i) =>
        !i.is_deleted &&
        i.status === "finalized" &&
        i.customer_id === customerId,
    )
    .reduce((sum, i) => sum + (i.advance_applied ?? 0), 0);

  return Math.max(0, Math.round((totalAdvances - totalApplied) * 100) / 100);
}

export function getJobAdvancePaid(state: LocalState, jobId: string): number {
  return state.payments
    .filter((p) => !p.is_deleted && p.job_id === jobId && p.payment_kind === "advance")
    .reduce((sum, p) => sum + p.amount, 0);
}
