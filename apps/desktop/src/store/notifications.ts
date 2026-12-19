import type { LocalState, NavSection } from "./types";
import { formatDate, formatInr } from "./format";

export interface AppNotification {
  id: string;
  severity: "danger" | "warning" | "info";
  title: string;
  message: string;
  targetSection: NavSection;
}

export function computeActiveNotifications(state: LocalState): AppNotification[] {
  const s = state.notificationSettings;
  const alerts: AppNotification[] = [];
  const nowMs = Date.now();
  const dayMs = 86_400_000;

  // 1. Job Due Date & Overdue Jobs
  for (const job of state.jobs) {
    if (job.is_deleted || job.status === "delivered" || job.status === "cancelled") continue;
    if (!job.due_date) continue;
    const dueMs = new Date(job.due_date).getTime();
    if (Number.isNaN(dueMs)) continue;
    const daysLeft = Math.ceil((dueMs - nowMs) / dayMs);

    if (daysLeft < 0 && s.overdueJobEnabled) {
      alerts.push({
        id: `job-overdue-${job.id}`,
        severity: "danger",
        title: `Overdue Job: ${job.job_number}`,
        message: `${job.title} was due on ${formatDate(job.due_date)} (${Math.abs(daysLeft)} day(s) late).`,
        targetSection: "jobs",
      });
    } else if (daysLeft >= 0 && daysLeft <= s.jobDueDaysBefore && s.jobDueEnabled) {
      alerts.push({
        id: `job-due-${job.id}-${daysLeft}`,
        severity: "warning",
        title: daysLeft === 0 ? `Job Due Today: ${job.job_number}` : `Job Due in ${daysLeft}d: ${job.job_number}`,
        message: `${job.title} — status: ${job.status.toUpperCase()}.`,
        targetSection: "jobs",
      });
    }
  }

  // 2. Low Stock Materials
  if (s.lowStockEnabled) {
    for (const mat of state.materials) {
      if (mat.stock_qty <= mat.reorder_level) {
        alerts.push({
          id: `stock-low-${mat.id}-${mat.stock_qty}`,
          severity: "warning",
          title: `Low Stock: ${mat.name}`,
          message: `Only ${mat.stock_qty} ${mat.unit} left (reorder at ${mat.reorder_level}).`,
          targetSection: "inventory",
        });
      }
    }
  }

  // 3. Overdue Unpaid Invoices
  if (s.overduePaymentEnabled) {
    for (const inv of state.invoices) {
      if (inv.is_deleted || inv.status !== "finalized" || inv.doc_type === "delivery_challan" || inv.doc_type === "credit_note") continue;
      const ageDays = Math.floor((nowMs - new Date(inv.invoice_date).getTime()) / dayMs);
      const balance = Math.max(0, inv.total_amount - (inv.advance_applied ?? 0));
      if (ageDays >= s.overduePaymentDays && balance > 0) {
        alerts.push({
          id: `inv-overdue-${inv.id}`,
          severity: "danger",
          title: `Payment Overdue: ${inv.invoice_number}`,
          message: `${formatInr(balance)} pending for ${ageDays} days.`,
          targetSection: "invoices",
        });
      }
    }
  }

  // 4. Pending Offline Sync Queue
  if (s.syncPendingEnabled) {
    const pendingCount = state.outbox.filter((m) => m.status === "pending").length;
    if (pendingCount >= s.syncPendingThreshold) {
      alerts.push({
        id: `sync-pending-${pendingCount}`,
        severity: "info",
        title: `${pendingCount} Unsynced Change(s)`,
        message: state.simulatedOnline
          ? "Click Sync Now to push pending changes to the cloud."
          : "Working offline — changes are safely queued locally.",
        targetSection: "sync",
      });
    }
  }

  return alerts.filter((a) => !state.dismissedNotificationIds.includes(a.id));
}

export function playSoftBeep(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 660;
    gain.gain.value = 0.04;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.14);
  } catch {
    // Ignore audio errors
  }
}

export function sendDesktopNotification(title: string, body: string): void {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission === "granted") {
    new Notification(title, { body });
  }
}
