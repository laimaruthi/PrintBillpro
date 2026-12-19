import { describe, expect, it } from "vitest";
import { CloudSyncStore, DEMO_COMPANY_ID } from "../src/store.js";

const DEVICE_ID = "33333333-3333-4333-8333-333333333333";
const MUT_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const CUST_ID = "44444444-4444-4444-8444-999999999999";

describe("CloudSyncStore", () => {
  it("accepts push idempotently and returns deltas on pull", () => {
    const store = new CloudSyncStore(null);
    const initialSeq = store.getServerSeq();
    const now = new Date().toISOString();

    const first = store.push(DEMO_COMPANY_ID, {
      device_id: DEVICE_ID,
      mutations: [
        {
          mutation_id: MUT_ID,
          company_id: DEMO_COMPANY_ID,
          device_id: DEVICE_ID,
          entity_type: "customers",
          entity_id: CUST_ID,
          operation: "upsert",
          payload: { name: "Cloud Sync Test Party", state_code: "27", opening_balance: 0 },
          client_timestamp: now,
          retry_count: 0,
        },
      ],
    });
    expect(first.results[0]?.status).toBe("accepted");
    expect(first.results[0]?.server_seq).toBe(initialSeq + 1);

    // Retry same mutation_id -> duplicate, no double increment
    const second = store.push(DEMO_COMPANY_ID, {
      device_id: DEVICE_ID,
      mutations: [
        {
          mutation_id: MUT_ID,
          company_id: DEMO_COMPANY_ID,
          device_id: DEVICE_ID,
          entity_type: "customers",
          entity_id: CUST_ID,
          operation: "upsert",
          payload: { name: "Cloud Sync Test Party", state_code: "27", opening_balance: 0 },
          client_timestamp: now,
          retry_count: 1,
        },
      ],
    });
    expect(second.results[0]?.status).toBe("duplicate");
    expect(store.getServerSeq()).toBe(initialSeq + 1);

    const pull = store.pull(DEMO_COMPANY_ID, initialSeq);
    expect(pull.changes).toHaveLength(1);
    expect(pull.changes[0]?.entity_id).toBe(CUST_ID);
  });

  it("computes dashboard GST summary and GSTR-1 CSV", () => {
    const store = new CloudSyncStore(null);
    const summary = store.getDashboardSummary(DEMO_COMPANY_ID);
    expect(summary.kpis.total_sales).toBeGreaterThan(0);
    expect(summary.gstr1.hsn_summary.length).toBeGreaterThan(0);
    expect(summary.gstr3b.total_tax).toBe(summary.kpis.total_gst);

    const csv = store.buildGstr1Csv(DEMO_COMPANY_ID);
    expect(csv).toContain("Invoice Number,Invoice Date");
  });

  it("issues signed offline license with grace period", () => {
    const store = new CloudSyncStore(null);
    const { token, payload } = store.issueOfflineLicense(DEMO_COMPANY_ID, DEVICE_ID, "test-secret");
    expect(token.split(".")).toHaveLength(2);
    expect(payload.plan_code).toBe("growth");
    expect(new Date(payload.offline_grace_until).getTime()).toBeGreaterThan(Date.now());
  });
});
