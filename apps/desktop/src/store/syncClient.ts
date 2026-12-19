import type {
  OutboxMutation,
  SyncPullResponse,
  SyncPushResponse,
} from "@press-billing/schema";
import type { LocalOutboxEntry, LocalState } from "./types";

export const SYNC_API_BASE =
  (import.meta.env.VITE_SYNC_API_URL as string | undefined) ?? "http://127.0.0.1:4000";

function findEntityPayload(
  state: LocalState,
  entry: LocalOutboxEntry,
): Record<string, unknown> | null {
  switch (entry.entity_type) {
    case "customers":
      return (state.customers.find((c) => c.id === entry.entity_id) as unknown as Record<string, unknown>) ?? null;
    case "materials":
      return (state.materials.find((m) => m.id === entry.entity_id) as unknown as Record<string, unknown>) ?? null;
    case "expenses":
      return (state.expenses.find((e) => e.id === entry.entity_id) as unknown as Record<string, unknown>) ?? null;
    case "job_files":
      return (state.jobFiles.find((f) => f.id === entry.entity_id) as unknown as Record<string, unknown>) ?? null;
    case "vouchers":
      return (state.vouchers.find((v) => v.id === entry.entity_id) as unknown as Record<string, unknown>) ?? null;
    case "payroll_runs":
      return (state.payrollRuns.find((r) => r.id === entry.entity_id) as unknown as Record<string, unknown>) ?? null;
    case "jobs":
      return (state.jobs.find((j) => j.id === entry.entity_id) as unknown as Record<string, unknown>) ?? null;
    case "invoices":
      return (state.invoices.find((i) => i.id === entry.entity_id) as unknown as Record<string, unknown>) ?? null;
    case "payments":
      return (state.payments.find((p) => p.id === entry.entity_id) as unknown as Record<string, unknown>) ?? null;
    case "payment_allocations":
      return (state.allocations.find((a) => a.id === entry.entity_id) as unknown as Record<string, unknown>) ?? null;
    default:
      return null;
  }
}

export async function pushAndPullSync(state: LocalState): Promise<{
  acceptedMutationIds: string[];
  acceptedCount: number;
  duplicateCount: number;
  nextCursor: number;
  pulledCount: number;
  serverTime: string;
}> {
  const pendingEntries = state.outbox.filter((m) => m.status === "pending");
  const mutations: OutboxMutation[] = [];

  for (const entry of pendingEntries) {
    const payload = findEntityPayload(state, entry);
    if (!payload) continue;
    mutations.push({
      mutation_id: entry.mutation_id,
      company_id: state.company.id,
      device_id: state.device.id,
      entity_type: entry.entity_type,
      entity_id: entry.entity_id,
      operation: entry.operation,
      payload,
      client_timestamp: entry.client_timestamp,
      retry_count: 0,
    });
  }

  let acceptedMutationIds: string[] = [];
  let acceptedCount = 0;
  let duplicateCount = 0;
  let latestSeq = state.lastServerSeq;
  let serverTime = new Date().toISOString();

  if (mutations.length > 0) {
    const pushRes = await fetch(`${SYNC_API_BASE}/sync/push`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Company-Id": state.company.id,
      },
      body: JSON.stringify({
        device_id: state.device.id,
        mutations,
      }),
    });

    if (!pushRes.ok) {
      const errText = await pushRes.text();
      throw new Error(`Sync push failed (${pushRes.status}): ${errText}`);
    }

    const pushData = (await pushRes.json()) as SyncPushResponse;
    serverTime = pushData.server_time;
    for (const r of pushData.results) {
      if (r.status === "accepted" || r.status === "duplicate") {
        acceptedMutationIds.push(r.mutation_id);
        if (r.status === "accepted") acceptedCount++;
        if (r.status === "duplicate") duplicateCount++;
        if (r.server_seq && r.server_seq > latestSeq) {
          latestSeq = r.server_seq;
        }
      }
    }
  }

  const pullRes = await fetch(
    `${SYNC_API_BASE}/sync/pull?cursor=${encodeURIComponent(String(state.lastServerSeq))}`,
    {
      headers: { "X-Company-Id": state.company.id },
    },
  );
  if (!pullRes.ok) {
    throw new Error(`Sync pull failed (${pullRes.status})`);
  }

  const pullData = (await pullRes.json()) as SyncPullResponse;
  serverTime = pullData.server_time;
  const nextCursor = Math.max(latestSeq, pullData.cursor);

  return {
    acceptedMutationIds,
    acceptedCount,
    duplicateCount,
    nextCursor,
    pulledCount: pullData.changes.length,
    serverTime,
  };
}
