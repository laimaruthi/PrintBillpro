import { describe, expect, it } from "vitest";
import { CustomerSchema, InvoiceSchema, OutboxMutationSchema } from "../src/index.js";

const ids = {
  company: "11111111-1111-4111-8111-111111111111",
  branch: "22222222-2222-4222-8222-222222222222",
  device: "33333333-3333-4333-8333-333333333333",
  customer: "44444444-4444-4444-8444-444444444444",
  user: "55555555-5555-4555-8555-555555555555",
  invoice: "66666666-6666-4666-8666-666666666666",
  mutation: "77777777-7777-4777-8777-777777777777",
};
const now = "2026-12-18T17:20:00Z";

describe("Multi-tenant schema validation", () => {
  it("validates a GST customer record", () => {
    const parsed = CustomerSchema.parse({
      id: ids.customer,
      company_id: ids.company,
      name: "Shree Ganesh Traders",
      gstin: "27AAPFU0939F1ZV",
      state_code: "27",
      created_at: now,
      updated_at: now,
    });
    expect(parsed.gstin).toBe("27AAPFU0939F1ZV");
    expect(parsed.is_deleted).toBe(false);
  });

  it("rejects GST invoice numbers longer than 16 chars", () => {
    expect(() =>
      InvoiceSchema.parse({
        id: ids.invoice,
        company_id: ids.company,
        branch_id: ids.branch,
        device_id: ids.device,
        customer_id: ids.customer,
        fy_code: "26-27",
        invoice_number: "HO/P1/2627/1234567",
        invoice_date: now,
        place_of_supply: "27",
        taxable_amount: 100,
        total_amount: 118,
        created_by_user_id: ids.user,
        created_at: now,
        updated_at: now,
      }),
    ).toThrow();
  });

  it("validates an outbox sync mutation", () => {
    const mutation = OutboxMutationSchema.parse({
      mutation_id: ids.mutation,
      company_id: ids.company,
      device_id: ids.device,
      entity_type: "invoices",
      entity_id: ids.invoice,
      operation: "upsert",
      payload: { invoice_number: "HO/P1/2627/0001" },
      client_timestamp: now,
    });
    expect(mutation.retry_count).toBe(0);
  });
});
