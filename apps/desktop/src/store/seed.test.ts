import { describe, expect, it } from "vitest";
import { CustomerSchema, InvoiceSchema, JobSchema } from "@press-billing/schema";
import { createSeedState } from "./seed";

describe("Desktop demo seed state", () => {
  it("produces schema-valid customers, jobs, and GST invoices", () => {
    const seed = createSeedState();
    for (const customer of seed.customers) {
      expect(() => CustomerSchema.parse(customer)).not.toThrow();
    }
    for (const job of seed.jobs) {
      expect(() => JobSchema.parse(job)).not.toThrow();
    }
    for (const invoice of seed.invoices) {
      expect(() => InvoiceSchema.parse(invoice)).not.toThrow();
      expect(invoice.invoice_number.length).toBeLessThanOrEqual(16);
    }
  });
});
