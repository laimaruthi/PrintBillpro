import { createHmac, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  buildHsnSummary,
  buildTallyXml,
  calculateInvoiceTotals,
  formatInvoiceNumber,
  formatJobNumber,
  getIndianFinancialYear,
  sumMoney,
  type GstLineResult,
  type JournalEntry,
} from "@press-billing/core";
import type {
  Company,
  Customer,
  Device,
  Invoice,
  Job,
  OfflineLicensePayload,
  Payment,
  PaymentAllocation,
  Subscription,
  SyncEntityType,
  SyncPullResponse,
  SyncPushRequest,
  SyncPushResponse,
} from "@press-billing/schema";

interface StoredMutation {
  mutation_id: string;
  company_id: string;
  device_id: string;
  entity_type: SyncEntityType;
  entity_id: string;
  server_seq: number;
  processed_at: string;
}

interface StoredRecord {
  entity_type: SyncEntityType;
  entity_id: string;
  company_id: string;
  server_seq: number;
  is_deleted: boolean;
  data: Record<string, unknown>;
}

export interface AttendancePunch {
  id: string;
  company_id: string;
  employee_code: string;
  employee_name: string | null;
  source: "biometric_adms" | "mobile_qr";
  punch_type: "in" | "out" | "auto";
  timestamp: string;
  device_sn: string;
  lat: number | null;
  lng: number | null;
  note: string | null;
}

export interface BiometricDevice {
  sn: string;
  label: string;
  branch_code: string;
  last_seen_at: string;
  punch_count: number;
  ip: string;
}

export interface TenantBundle {
  company: Company;
  subscription: Subscription;
  devices: Device[];
  customers: Customer[];
  materials: Record<string, unknown>[];
  expenses: Record<string, unknown>[];
  job_files: Record<string, unknown>[];
  vouchers: Record<string, unknown>[];
  payroll_runs: Record<string, unknown>[];
  attendance_punches: AttendancePunch[];
  biometric_devices: BiometricDevice[];
  jobs: Job[];
  invoices: Invoice[];
  payments: Payment[];
  allocations: PaymentAllocation[];
}

interface PersistedCloudDb {
  serverSeq: number;
  tenants: Record<string, TenantBundle>;
  mutations: Record<string, StoredMutation>;
  changeLog: StoredRecord[];
}

export const DEMO_COMPANY_ID = "11111111-1111-4111-8111-111111111111";
const DEMO_BRANCH_ID = "22222222-2222-4222-8222-222222222222";
const DEMO_DEVICE_ID = "33333333-3333-4333-8333-333333333333";
const DEMO_USER_ID = "55555555-5555-4555-8555-555555555555";

function createDemoDb(): PersistedCloudDb {
  const now = new Date();
  const fyCode = getIndianFinancialYear(now);
  const iso = (daysAgo: number) => new Date(now.getTime() - daysAgo * 86_400_000).toISOString();

  const c1 = "44444444-4444-4444-8444-444444444401";
  const c2 = "44444444-4444-4444-8444-444444444402";
  const c3 = "44444444-4444-4444-8444-444444444403";
  const j1 = "66666666-6666-4666-8666-666666666601";
  const j2 = "66666666-6666-4666-8666-666666666602";
  const j3 = "66666666-6666-4666-8666-666666666603";
  const inv1Id = "77777777-7777-4777-8777-777777777701";
  const inv2Id = "77777777-7777-4777-8777-777777777702";
  const pay1Id = "88888888-8888-4888-8888-888888888801";

  const inv1Calc = calculateInvoiceTotals({
    sellerStateCode: "27",
    placeOfSupply: "27",
    applyRoundOff: true,
    items: [
      { hsnSacCode: "4911", unit: "PCS", quantity: 2000, unitPrice: 4.5, discountAmount: 200, gstRatePercent: 12 },
      { hsnSacCode: "998912", unit: "JOB", quantity: 1, unitPrice: 1500, gstRatePercent: 18 },
    ],
  });
  const inv2Calc = calculateInvoiceTotals({
    sellerStateCode: "27",
    placeOfSupply: "29",
    applyRoundOff: true,
    items: [
      { hsnSacCode: "4911", unit: "SQFT", quantity: 120, unitPrice: 18, gstRatePercent: 18 },
    ],
  });

  const tenant1: TenantBundle = {
    company: {
      id: DEMO_COMPANY_ID,
      legal_name: "Shree Printworks Pvt. Ltd.",
      trade_name: "Shree Printworks",
      gstin: "27AAPFU0939F1ZV",
      state_code: "27",
      gst_scheme: "regular",
      enabled_job_types: ["offset", "digital", "flex", "packaging", "custom"],
      phone: "+91 98200 12345",
      email: "billing@shreeprintworks.in",
      address: "Plot 14, Industrial Estate, Andheri East, Mumbai, Maharashtra 400093",
      storage_used_bytes: 184_320_000,
      created_at: iso(30),
      updated_at: iso(0),
    },
    subscription: {
      id: "00000000-0000-4000-8000-000000000001",
      company_id: DEMO_COMPANY_ID,
      plan_code: "growth",
      status: "active",
      max_branches: 3,
      max_devices: 6,
      storage_limit_bytes: 26_843_545_600,
      current_period_end: iso(-28),
      updated_at: iso(1),
    },
    devices: [
      {
        id: DEMO_DEVICE_ID,
        company_id: DEMO_COMPANY_ID,
        branch_id: DEMO_BRANCH_ID,
        device_name: "Front Desk PC-1",
        device_code: "P1",
        invoice_prefix: "HO/P1",
        last_server_seq: 18,
        last_synced_at: iso(0),
        is_active: true,
        created_at: iso(30),
        updated_at: iso(0),
      },
      {
        id: "33333333-3333-4333-8333-333333333334",
        company_id: DEMO_COMPANY_ID,
        branch_id: DEMO_BRANCH_ID,
        device_name: "Production Desk PC-2",
        device_code: "P2",
        invoice_prefix: "HO/P2",
        last_server_seq: 14,
        last_synced_at: iso(2),
        is_active: true,
        created_at: iso(25),
        updated_at: iso(2),
      },
    ],
    customers: [
      {
        id: c1,
        company_id: DEMO_COMPANY_ID,
        name: "Apex Pharma Distributors",
        phone: "+91 98111 45012",
        email: "accounts@apexpharma.in",
        gstin: "27AAPFU0939F1ZV",
        state_code: "27",
        billing_address: "MIDC Road, Pune, Maharashtra 411019",
        credit_limit: 100000,
        opening_balance: 0,
        created_at: iso(25),
        updated_at: iso(4),
        is_deleted: false,
        deleted_at: null,
        server_seq: 10,
        sync_status: "synced",
      },
      {
        id: c2,
        company_id: DEMO_COMPANY_ID,
        name: "Deccan Retail Mart",
        phone: "+91 99002 77881",
        email: "purchase@deccanretail.in",
        gstin: null,
        state_code: "29",
        billing_address: "Indiranagar 100 Feet Rd, Bengaluru, Karnataka 560038",
        credit_limit: 50000,
        opening_balance: 2500,
        created_at: iso(20),
        updated_at: iso(2),
        is_deleted: false,
        deleted_at: null,
        server_seq: 11,
        sync_status: "synced",
      },
      {
        id: c3,
        company_id: DEMO_COMPANY_ID,
        name: "Narmada Foods & Sweets",
        phone: "+91 98230 66210",
        email: "orders@narmadafoods.in",
        gstin: null,
        state_code: "27",
        billing_address: "MG Road, Thane West, Maharashtra 400602",
        credit_limit: 40000,
        opening_balance: 0,
        created_at: iso(15),
        updated_at: iso(1),
        is_deleted: false,
        deleted_at: null,
        server_seq: 12,
        sync_status: "synced",
      },
    ],
    materials: [],
    expenses: [],
    job_files: [],
    vouchers: [],
    payroll_runs: [],
    attendance_punches: [],
    biometric_devices: [],
    jobs: [
      {
        id: j1,
        company_id: DEMO_COMPANY_ID,
        branch_id: DEMO_BRANCH_ID,
        customer_id: c1,
        job_number: formatJobNumber(fyCode, 1),
        title: "A4 Product Catalog (16pp, Gloss Lam)",
        job_type: "offset",
        status: "delivered",
        quantity: 2000,
        delivered_qty: 2000,
        delivery_status: "delivered",
        due_date: iso(2),
        print_specs: { sheets: 1000, colorSides: "4+4" },
        estimated_amount: 8800,
        notes: "Match brand Pantone blue on cover.",
        assigned_to_user_id: DEMO_USER_ID,
        created_at: iso(6),
        updated_at: iso(2),
        is_deleted: false,
        deleted_at: null,
        server_seq: 13,
        sync_status: "synced",
      },
      {
        id: j2,
        company_id: DEMO_COMPANY_ID,
        branch_id: DEMO_BRANCH_ID,
        customer_id: c2,
        job_number: formatJobNumber(fyCode, 2),
        title: "Storefront Star Flex Banners (10×4 ft)",
        job_type: "flex",
        status: "printing",
        quantity: 3,
        delivered_qty: 1,
        delivery_status: "part_delivered",
        due_date: iso(-1),
        print_specs: { width: 10, height: 4, dimensionUnit: "ft" },
        estimated_amount: 2580,
        notes: "Reinforced eyelets every 2 ft.",
        assigned_to_user_id: DEMO_USER_ID,
        created_at: iso(2),
        updated_at: iso(0),
        is_deleted: false,
        deleted_at: null,
        server_seq: 14,
        sync_status: "synced",
      },
      {
        id: j3,
        company_id: DEMO_COMPANY_ID,
        branch_id: DEMO_BRANCH_ID,
        customer_id: c3,
        job_number: formatJobNumber(fyCode, 3),
        title: "Festival Sweet Box Labels (Digital Matte)",
        job_type: "digital",
        status: "designing",
        quantity: 500,
        delivered_qty: 0,
        delivery_status: "not_delivered",
        due_date: iso(-3),
        print_specs: { sheets: 125, duplex: false },
        estimated_amount: 2520,
        notes: "Die-cut round corners.",
        assigned_to_user_id: DEMO_USER_ID,
        created_at: iso(1),
        updated_at: iso(0),
        is_deleted: false,
        deleted_at: null,
        server_seq: 15,
        sync_status: "synced",
      },
    ],
    invoices: [
      {
        id: inv1Id,
        company_id: DEMO_COMPANY_ID,
        branch_id: DEMO_BRANCH_ID,
        device_id: DEMO_DEVICE_ID,
        customer_id: c1,
        doc_type: "tax_invoice",
        status: "finalized",
        fy_code: fyCode,
        invoice_number: formatInvoiceNumber({ branchCode: "HO", deviceCode: "P1", fyCode, sequence: 1 }),
        invoice_date: iso(2),
        place_of_supply: "27",
        customer_gstin_snapshot: "27AAPFU0939F1ZV",
        reference_invoice_id: null,
        taxable_amount: inv1Calc.taxableAmount,
        cgst_amount: inv1Calc.cgstAmount,
        sgst_amount: inv1Calc.sgstAmount,
        igst_amount: inv1Calc.igstAmount,
        round_off: inv1Calc.roundOff,
        total_amount: inv1Calc.grandTotal,
        advance_applied: 0,
        delivery_status: "delivered",
        pdf_storage_key: `${DEMO_COMPANY_ID}/${DEMO_BRANCH_ID}/invoice_pdf/${fyCode}/${inv1Id}.pdf`,
        notes: "Thank you for your business! Payment due within 15 days.",
        created_by_user_id: DEMO_USER_ID,
        created_at: iso(2),
        updated_at: iso(2),
        is_deleted: false,
        deleted_at: null,
        server_seq: 16,
        sync_status: "synced",
        items: [
          {
            id: "99999999-9999-4999-8999-999999999901",
            company_id: DEMO_COMPANY_ID,
            invoice_id: inv1Id,
            job_id: j1,
            description: "A4 Product Catalog Printing (16pp, Gloss Lam)",
            hsn_sac_code: "4911",
            unit: "PCS",
            quantity: 2000,
            unit_price: 4.5,
            discount_amount: 200,
            taxable_amount: inv1Calc.lines[0]!.taxableAmount,
            gst_rate_percent: 12,
            cgst_amount: inv1Calc.lines[0]!.cgstAmount,
            sgst_amount: inv1Calc.lines[0]!.sgstAmount,
            igst_amount: inv1Calc.lines[0]!.igstAmount,
            line_total: inv1Calc.lines[0]!.lineTotal,
          },
          {
            id: "99999999-9999-4999-8999-999999999902",
            company_id: DEMO_COMPANY_ID,
            invoice_id: inv1Id,
            job_id: j1,
            description: "CTP Plates & Layout Prepress Charges",
            hsn_sac_code: "998912",
            unit: "JOB",
            quantity: 1,
            unit_price: 1500,
            discount_amount: 0,
            taxable_amount: inv1Calc.lines[1]!.taxableAmount,
            gst_rate_percent: 18,
            cgst_amount: inv1Calc.lines[1]!.cgstAmount,
            sgst_amount: inv1Calc.lines[1]!.sgstAmount,
            igst_amount: inv1Calc.lines[1]!.igstAmount,
            line_total: inv1Calc.lines[1]!.lineTotal,
          },
        ],
      },
      {
        id: inv2Id,
        company_id: DEMO_COMPANY_ID,
        branch_id: DEMO_BRANCH_ID,
        device_id: DEMO_DEVICE_ID,
        customer_id: c2,
        doc_type: "tax_invoice",
        status: "finalized",
        fy_code: fyCode,
        invoice_number: formatInvoiceNumber({ branchCode: "HO", deviceCode: "P1", fyCode, sequence: 2 }),
        invoice_date: iso(0),
        place_of_supply: "29",
        customer_gstin_snapshot: null,
        reference_invoice_id: null,
        taxable_amount: inv2Calc.taxableAmount,
        cgst_amount: inv2Calc.cgstAmount,
        sgst_amount: inv2Calc.sgstAmount,
        igst_amount: inv2Calc.igstAmount,
        round_off: inv2Calc.roundOff,
        total_amount: inv2Calc.grandTotal,
        advance_applied: 0,
        delivery_status: "part_delivered",
        pdf_storage_key: null,
        notes: "Inter-state supply (IGST @ 18%).",
        created_by_user_id: DEMO_USER_ID,
        created_at: iso(0),
        updated_at: iso(0),
        is_deleted: false,
        deleted_at: null,
        server_seq: 17,
        sync_status: "synced",
        items: [
          {
            id: "99999999-9999-4999-8999-999999999903",
            company_id: DEMO_COMPANY_ID,
            invoice_id: inv2Id,
            job_id: j2,
            description: "Star Flex Banner Printing (10×4 ft × 3 pcs)",
            hsn_sac_code: "4911",
            unit: "SQFT",
            quantity: 120,
            unit_price: 18,
            discount_amount: 0,
            taxable_amount: inv2Calc.lines[0]!.taxableAmount,
            gst_rate_percent: 18,
            cgst_amount: inv2Calc.lines[0]!.cgstAmount,
            sgst_amount: inv2Calc.lines[0]!.sgstAmount,
            igst_amount: inv2Calc.lines[0]!.igstAmount,
            line_total: inv2Calc.lines[0]!.lineTotal,
          },
        ],
      },
    ],
    payments: [
      {
        id: pay1Id,
        company_id: DEMO_COMPANY_ID,
        branch_id: DEMO_BRANCH_ID,
        customer_id: c1,
        job_id: null,
        payment_kind: "invoice_payment",
        payment_date: iso(1),
        amount: 6000,
        mode: "upi",
        reference_no: "UPI-4352891120",
        notes: "Part payment against Invoice HO/P1/0001",
        received_by_user_id: DEMO_USER_ID,
        created_at: iso(1),
        updated_at: iso(1),
        is_deleted: false,
        deleted_at: null,
        server_seq: 18,
        sync_status: "synced",
      },
    ],
    allocations: [
      {
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01",
        company_id: DEMO_COMPANY_ID,
        payment_id: pay1Id,
        invoice_id: inv1Id,
        allocated_amount: 6000,
        created_at: iso(1),
        updated_at: iso(1),
        is_deleted: false,
        deleted_at: null,
        server_seq: 18,
        sync_status: "synced",
      },
    ],
  };

  // Second sample tenant for SaaS Super-Admin overview
  const tenant2Id = "11111111-1111-4111-8111-222222222222";
  const tenant2: TenantBundle = {
    company: {
      id: tenant2Id,
      legal_name: "Kaveri Offset & Flex Press",
      trade_name: "Kaveri Press",
      gstin: null,
      state_code: "33",
      gst_scheme: "regular",
      enabled_job_types: ["offset", "flex", "custom"],
      phone: "+91 94440 11223",
      email: "admin@kaveripress.in",
      address: "Mount Road, Chennai, Tamil Nadu 600002",
      storage_used_bytes: 92_500_000,
      created_at: iso(18),
      updated_at: iso(1),
    },
    subscription: {
      id: "00000000-0000-4000-8000-000000000002",
      company_id: tenant2Id,
      plan_code: "starter",
      status: "trialing",
      max_branches: 1,
      max_devices: 2,
      storage_limit_bytes: 5_368_709_120,
      current_period_end: iso(-6),
      updated_at: iso(1),
    },
    devices: [
      {
        id: "33333333-3333-4333-8333-444444444401",
        company_id: tenant2Id,
        branch_id: "22222222-2222-4222-8222-444444444401",
        device_name: "Billing Counter 1",
        device_code: "C1",
        invoice_prefix: "CH/C1",
        last_server_seq: 9,
        last_synced_at: iso(1),
        is_active: true,
        created_at: iso(18),
        updated_at: iso(1),
      },
    ],
    customers: [],
    materials: [],
    expenses: [],
    job_files: [],
    vouchers: [],
    payroll_runs: [],
    attendance_punches: [],
    biometric_devices: [],
    jobs: [],
    invoices: [],
    payments: [],
    allocations: [],
  };

  return {
    serverSeq: 18,
    tenants: {
      [DEMO_COMPANY_ID]: tenant1,
      [tenant2Id]: tenant2,
    },
    mutations: {},
    changeLog: [],
  };
}

export class CloudSyncStore {
  private db: PersistedCloudDb;
  private persistPath: string | null;

  constructor(persistPath: string | null = join(process.cwd(), "data", "cloud-store.json")) {
    this.persistPath = persistPath;
    if (persistPath && existsSync(persistPath)) {
      try {
        const parsed = JSON.parse(readFileSync(persistPath, "utf8")) as PersistedCloudDb;
        // Backfill newly added tenant collections for older persisted snapshots.
        for (const tenant of Object.values(parsed.tenants ?? {})) {
          tenant.customers = tenant.customers ?? [];
          tenant.materials = tenant.materials ?? [];
          tenant.expenses = tenant.expenses ?? [];
          tenant.job_files = tenant.job_files ?? [];
          tenant.vouchers = tenant.vouchers ?? [];
          tenant.payroll_runs = tenant.payroll_runs ?? [];
          tenant.attendance_punches = tenant.attendance_punches ?? [];
          tenant.biometric_devices = tenant.biometric_devices ?? [];
          tenant.jobs = tenant.jobs ?? [];
          tenant.invoices = tenant.invoices ?? [];
          tenant.payments = tenant.payments ?? [];
          tenant.allocations = tenant.allocations ?? [];
          tenant.devices = tenant.devices ?? [];
        }
        parsed.mutations = parsed.mutations ?? {};
        parsed.changeLog = parsed.changeLog ?? [];
        this.db = parsed;
        this.save();
      } catch {
        this.db = createDemoDb();
        this.save();
      }
    } else {
      this.db = createDemoDb();
      this.save();
    }
  }

  private save(): void {
    if (!this.persistPath) return;
    mkdirSync(dirname(this.persistPath), { recursive: true });
    writeFileSync(this.persistPath, JSON.stringify(this.db, null, 2), "utf8");
  }

  getServerSeq(): number {
    return this.db.serverSeq;
  }

  private upsertEntity(
    tenant: TenantBundle,
    entityType: SyncEntityType,
    entityId: string,
    payload: Record<string, unknown>,
    isDeleted: boolean,
    serverSeq: number,
  ): Record<string, unknown> {
    const normalized = {
      ...payload,
      id: entityId,
      company_id: tenant.company.id,
      is_deleted: isDeleted,
      server_seq: serverSeq,
      sync_status: "synced",
      updated_at: new Date().toISOString(),
    };

    const upsertInArray = <T extends { id: string }>(arr: T[] | undefined, item: T): T[] => {
      const safe = arr ?? [];
      const idx = safe.findIndex((x) => x.id === item.id);
      if (idx >= 0) {
        const next = [...safe];
        next[idx] = item;
        return next;
      }
      return [item, ...safe];
    };

    switch (entityType) {
      case "customers":
        tenant.customers = upsertInArray(tenant.customers, normalized as unknown as Customer);
        break;
      case "materials":
        tenant.materials = upsertInArray(
          tenant.materials as { id: string }[],
          normalized as { id: string },
        ) as Record<string, unknown>[];
        break;
      case "expenses":
        tenant.expenses = upsertInArray(
          tenant.expenses as { id: string }[],
          normalized as { id: string },
        ) as Record<string, unknown>[];
        break;
      case "job_files":
        tenant.job_files = upsertInArray(
          tenant.job_files as { id: string }[],
          normalized as { id: string },
        ) as Record<string, unknown>[];
        break;
      case "vouchers":
        tenant.vouchers = upsertInArray(
          tenant.vouchers as { id: string }[],
          normalized as { id: string },
        ) as Record<string, unknown>[];
        break;
      case "payroll_runs":
        tenant.payroll_runs = upsertInArray(
          tenant.payroll_runs as { id: string }[],
          normalized as { id: string },
        ) as Record<string, unknown>[];
        break;
      case "jobs":
        tenant.jobs = upsertInArray(tenant.jobs, normalized as unknown as Job);
        break;
      case "invoices":
        tenant.invoices = upsertInArray(tenant.invoices, normalized as unknown as Invoice);
        break;
      case "payments":
        tenant.payments = upsertInArray(tenant.payments, normalized as unknown as Payment);
        break;
      case "payment_allocations":
        tenant.allocations = upsertInArray(
          tenant.allocations,
          normalized as unknown as PaymentAllocation,
        );
        break;
      default:
        break;
    }

    return normalized;
  }

  push(companyId: string, req: SyncPushRequest): SyncPushResponse {
    const tenant = this.db.tenants[companyId];
    if (!tenant) {
      throw new Error(`Unknown company_id: ${companyId}`);
    }

    const now = new Date().toISOString();
    const results: SyncPushResponse["results"] = [];

    for (const mut of req.mutations) {
      if (mut.company_id !== companyId) {
        results.push({
          mutation_id: mut.mutation_id,
          status: "rejected",
          server_seq: null,
          error: "Tenant isolation violation: company_id mismatch.",
        });
        continue;
      }

      const existing = this.db.mutations[mut.mutation_id];
      if (existing) {
        results.push({
          mutation_id: mut.mutation_id,
          status: "duplicate",
          server_seq: existing.server_seq,
          error: null,
        });
        continue;
      }

      const seq = ++this.db.serverSeq;
      const isDeleted = mut.operation === "delete";
      const storedData = this.upsertEntity(
        tenant,
        mut.entity_type,
        mut.entity_id,
        mut.payload,
        isDeleted,
        seq,
      );

      this.db.mutations[mut.mutation_id] = {
        mutation_id: mut.mutation_id,
        company_id: companyId,
        device_id: mut.device_id,
        entity_type: mut.entity_type,
        entity_id: mut.entity_id,
        server_seq: seq,
        processed_at: now,
      };

      this.db.changeLog.push({
        entity_type: mut.entity_type,
        entity_id: mut.entity_id,
        company_id: companyId,
        server_seq: seq,
        is_deleted: isDeleted,
        data: storedData,
      });

      const device = tenant.devices.find((d) => d.id === req.device_id);
      if (device) {
        device.last_server_seq = seq;
        device.last_synced_at = now;
        device.updated_at = now;
      }

      results.push({
        mutation_id: mut.mutation_id,
        status: "accepted",
        server_seq: seq,
        error: null,
      });
    }

    this.save();
    return { results, server_time: now };
  }

  pull(companyId: string, cursor: number, limit = 100): SyncPullResponse {
    const changes = this.db.changeLog
      .filter((row) => row.company_id === companyId && row.server_seq > cursor)
      .sort((a, b) => a.server_seq - b.server_seq);

    const slice = changes.slice(0, limit);
    const nextCursor = slice.length > 0 ? slice[slice.length - 1]!.server_seq : cursor;

    return {
      cursor: nextCursor,
      has_more: changes.length > limit,
      changes: slice.map((c) => ({
        entity_type: c.entity_type,
        entity_id: c.entity_id,
        server_seq: c.server_seq,
        is_deleted: c.is_deleted,
        data: c.data,
      })),
      server_time: new Date().toISOString(),
    };
  }

  getDashboardSummary(companyId: string) {
    const tenant = this.db.tenants[companyId];
    if (!tenant) throw new Error(`Unknown company_id: ${companyId}`);

    const finalizedInvoices = tenant.invoices.filter(
      (i) => !i.is_deleted && i.status === "finalized",
    );
    const activeCustomers = tenant.customers.filter((c) => !c.is_deleted);
    const activeJobs = tenant.jobs.filter((j) => !j.is_deleted);
    const activePayments = tenant.payments.filter((p) => !p.is_deleted);

    const totalSales = sumMoney(finalizedInvoices.map((i) => i.total_amount));
    const totalTaxable = sumMoney(finalizedInvoices.map((i) => i.taxable_amount));
    const totalCgst = sumMoney(finalizedInvoices.map((i) => i.cgst_amount));
    const totalSgst = sumMoney(finalizedInvoices.map((i) => i.sgst_amount));
    const totalIgst = sumMoney(finalizedInvoices.map((i) => i.igst_amount));
    const totalCollected = sumMoney(activePayments.map((p) => p.amount));
    const openingBalance = sumMoney(activeCustomers.map((c) => c.opening_balance));
    const receivables = Math.max(0, sumMoney([totalSales, openingBalance, -totalCollected]));

    // Build GSTR-1 B2B / B2CS / HSN Summary
    const b2bInvoices = finalizedInvoices.filter((i) => Boolean(i.customer_gstin_snapshot));
    const b2csMap = new Map<
      string,
      { place_of_supply: string; gst_rate_percent: number; taxable_amount: number; tax_amount: number }
    >();
    const allLineResults: GstLineResult[] = [];

    for (const inv of finalizedInvoices) {
      for (const item of inv.items ?? []) {
        allLineResults.push({
          hsnSacCode: item.hsn_sac_code,
          unit: item.unit,
          quantity: item.quantity,
          grossAmount: item.taxable_amount + item.discount_amount,
          discountAmount: item.discount_amount,
          taxableAmount: item.taxable_amount,
          gstRatePercent: item.gst_rate_percent,
          cgstRatePercent: inv.igst_amount > 0 ? 0 : item.gst_rate_percent / 2,
          sgstRatePercent: inv.igst_amount > 0 ? 0 : item.gst_rate_percent / 2,
          igstRatePercent: inv.igst_amount > 0 ? item.gst_rate_percent : 0,
          cgstAmount: item.cgst_amount,
          sgstAmount: item.sgst_amount,
          igstAmount: item.igst_amount,
          totalTaxAmount: sumMoney([item.cgst_amount, item.sgst_amount, item.igst_amount]),
          lineTotal: item.line_total,
        });

        if (!inv.customer_gstin_snapshot) {
          const key = `${inv.place_of_supply}|${item.gst_rate_percent}`;
          const prev = b2csMap.get(key);
          const itemTax = sumMoney([item.cgst_amount, item.sgst_amount, item.igst_amount]);
          if (prev) {
            prev.taxable_amount = sumMoney([prev.taxable_amount, item.taxable_amount]);
            prev.tax_amount = sumMoney([prev.tax_amount, itemTax]);
          } else {
            b2csMap.set(key, {
              place_of_supply: inv.place_of_supply,
              gst_rate_percent: item.gst_rate_percent,
              taxable_amount: item.taxable_amount,
              tax_amount: itemTax,
            });
          }
        }
      }
    }

    // Customer aging buckets
    const nowMs = Date.now();
    const customerMap = new Map(activeCustomers.map((c) => [c.id, c]));
    const customerAging = activeCustomers.map((cust) => {
      const custInvoices = finalizedInvoices.filter((i) => i.customer_id === cust.id);
      const billed = sumMoney(custInvoices.map((i) => i.total_amount));
      const paid = sumMoney(
        activePayments.filter((p) => p.customer_id === cust.id).map((p) => p.amount),
      );
      const outstanding = Math.max(0, sumMoney([cust.opening_balance, billed, -paid]));
      const oldestMs = custInvoices.reduce<number | null>((oldest, inv) => {
        const ts = new Date(inv.invoice_date).getTime();
        if (Number.isNaN(ts)) return oldest;
        return oldest === null || ts < oldest ? ts : oldest;
      }, null);
      const ageDays = oldestMs === null ? 0 : Math.max(0, Math.floor((nowMs - oldestMs) / 86_400_000));
      const bucket =
        outstanding === 0
          ? "Settled"
          : ageDays <= 30
            ? "0–30 Days"
            : ageDays <= 60
              ? "31–60 Days"
              : "60+ Days";

      return {
        customer_id: cust.id,
        name: cust.name,
        gstin: cust.gstin,
        state_code: cust.state_code,
        billed,
        paid,
        outstanding,
        age_days: ageDays,
        bucket,
      };
    });

    const recentInvoices = finalizedInvoices.slice(0, 25).map((inv) => ({
      ...inv,
      customer_name: customerMap.get(inv.customer_id)?.name ?? "Customer",
    }));

    return {
      company: tenant.company,
      subscription: tenant.subscription,
      server_seq: this.db.serverSeq,
      kpis: {
        total_sales: totalSales,
        total_taxable: totalTaxable,
        total_gst: sumMoney([totalCgst, totalSgst, totalIgst]),
        cgst: totalCgst,
        sgst: totalSgst,
        igst: totalIgst,
        total_collected: totalCollected,
        receivables,
        invoice_count: finalizedInvoices.length,
        active_job_count: activeJobs.filter((j) => !["delivered", "cancelled"].includes(j.status))
          .length,
        customer_count: activeCustomers.length,
      },
      devices: tenant.devices,
      recent_invoices: recentInvoices,
      jobs: activeJobs,
      customer_aging: customerAging,
      gstr1: {
        b2b: b2bInvoices.map((i) => ({
          invoice_number: i.invoice_number,
          invoice_date: i.invoice_date,
          customer_name: customerMap.get(i.customer_id)?.name ?? "Customer",
          gstin: i.customer_gstin_snapshot,
          place_of_supply: i.place_of_supply,
          taxable_amount: i.taxable_amount,
          cgst_amount: i.cgst_amount,
          sgst_amount: i.sgst_amount,
          igst_amount: i.igst_amount,
          total_amount: i.total_amount,
        })),
        b2cs: Array.from(b2csMap.values()),
        hsn_summary: buildHsnSummary(allLineResults),
      },
      gstr3b: {
        outward_taxable: totalTaxable,
        cgst: totalCgst,
        sgst: totalSgst,
        igst: totalIgst,
        total_tax: sumMoney([totalCgst, totalSgst, totalIgst]),
      },
      generated_at: new Date().toISOString(),
    };
  }

  buildGstr1Csv(companyId: string): string {
    const summary = this.getDashboardSummary(companyId);
    const header = [
      "Invoice Number",
      "Invoice Date",
      "Customer",
      "GSTIN",
      "Place of Supply",
      "Taxable Value",
      "CGST",
      "SGST",
      "IGST",
      "Total Value",
    ].join(",");

    const rows = summary.recent_invoices.map((inv) =>
      [
        `"${inv.invoice_number}"`,
        `"${inv.invoice_date.slice(0, 10)}"`,
        `"${inv.customer_name.replace(/"/g, '""')}"`,
        `"${inv.customer_gstin_snapshot ?? "UNREGISTERED"}"`,
        `"${inv.place_of_supply}"`,
        inv.taxable_amount.toFixed(2),
        inv.cgst_amount.toFixed(2),
        inv.sgst_amount.toFixed(2),
        inv.igst_amount.toFixed(2),
        inv.total_amount.toFixed(2),
      ].join(","),
    );

    return [header, ...rows].join("\n");
  }

  buildTallyExportXml(companyId: string): string {
    const tenant = this.db.tenants[companyId];
    if (!tenant) throw new Error(`Unknown company_id: ${companyId}`);
    const entries: JournalEntry[] = tenant.invoices
      .filter((i) => !i.is_deleted && i.status === "finalized" && i.doc_type !== "delivery_challan")
      .map((inv) => {
        const lines = [
          {
            accountCode: "1100",
            accountName: "Accounts Receivable (Sundry Debtors)",
            debit: inv.total_amount,
            credit: 0,
          },
          {
            accountCode: "4001",
            accountName: "Printing & Job Sales",
            debit: 0,
            credit: inv.taxable_amount,
          },
        ];
        if (inv.cgst_amount > 0) {
          lines.push({ accountCode: "2201", accountName: "Output CGST Payable", debit: 0, credit: inv.cgst_amount });
        }
        if (inv.sgst_amount > 0) {
          lines.push({ accountCode: "2202", accountName: "Output SGST Payable", debit: 0, credit: inv.sgst_amount });
        }
        if (inv.igst_amount > 0) {
          lines.push({ accountCode: "2203", accountName: "Output IGST Payable", debit: 0, credit: inv.igst_amount });
        }
        return {
          id: inv.id,
          voucherType: "sales" as const,
          voucherNumber: inv.invoice_number,
          date: inv.invoice_date,
          narration: inv.notes ?? `GST Sales ${inv.invoice_number}`,
          lines,
        };
      });
    return buildTallyXml(tenant.company.legal_name, entries);
  }

  listTenantsAdmin() {
    return Object.values(this.db.tenants).map((t) => ({
      company_id: t.company.id,
      legal_name: t.company.legal_name,
      gstin: t.company.gstin,
      state_code: t.company.state_code,
      plan_code: t.subscription.plan_code,
      status: t.subscription.status,
      devices_count: t.devices.length,
      max_devices: t.subscription.max_devices,
      invoices_count: t.invoices.filter((i) => !i.is_deleted).length,
      storage_used_bytes: t.company.storage_used_bytes,
      storage_limit_bytes: t.subscription.storage_limit_bytes,
      current_period_end: t.subscription.current_period_end,
    }));
  }

  issueOfflineLicense(companyId: string, deviceId: string, secret: string) {
    const tenant = this.db.tenants[companyId];
    if (!tenant) throw new Error(`Unknown company_id: ${companyId}`);
    const now = new Date();
    const graceDays = Number(process.env.LICENSE_OFFLINE_GRACE_DAYS ?? 14);
    const payload: OfflineLicensePayload = {
      company_id: companyId,
      device_id: deviceId,
      plan_code: tenant.subscription.plan_code,
      status: tenant.subscription.status,
      max_devices: tenant.subscription.max_devices,
      storage_limit_bytes: tenant.subscription.storage_limit_bytes,
      issued_at: now.toISOString(),
      offline_grace_until: new Date(now.getTime() + graceDays * 86_400_000).toISOString(),
      subscription_period_end: tenant.subscription.current_period_end,
    };

    const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const sig = createHmac("sha256", secret).update(body).digest("base64url");
    return { token: `${body}.${sig}`, payload };
  }

  createSignedUploadStub(companyId: string, branchId: string, docType: string, fyCode: string, fileName: string) {
    const ext = fileName.includes(".") ? fileName.split(".").pop()!.toLowerCase() : "bin";
    const storageKey = `${companyId}/${branchId}/${docType}/${fyCode}/${randomUUID()}.${ext}`;
    const expiresAt = new Date(Date.now() + 15 * 60_000).toISOString();
    return {
      storage_key: storageKey,
      upload_url: `https://storage.local.press-billing.invalid/upload/${encodeURIComponent(storageKey)}`,
      expires_at: expiresAt,
    };
  }

  touchBiometricDevice(companyId: string, sn: string, ip: string, addedPunches = 0): BiometricDevice | null {
    const tenant = this.db.tenants[companyId];
    if (!tenant) return null;
    tenant.biometric_devices = tenant.biometric_devices ?? [];
    const now = new Date().toISOString();
    const existing = tenant.biometric_devices.find((d) => d.sn === sn);
    if (existing) {
      existing.last_seen_at = now;
      existing.ip = ip || existing.ip;
      existing.punch_count += addedPunches;
      this.save();
      return existing;
    }
    const created: BiometricDevice = {
      sn,
      label: `eSSL / ZKTeco (${sn.slice(-4) || sn})`,
      branch_code: "HO",
      last_seen_at: now,
      punch_count: addedPunches,
      ip: ip || "LAN",
    };
    tenant.biometric_devices.push(created);
    this.save();
    return created;
  }

  recordAdmsAttLog(companyId: string, sn: string, rawBody: string, ip = "LAN"): { inserted: number; total: number } {
    const tenant = this.db.tenants[companyId];
    if (!tenant) throw new Error(`Unknown company_id: ${companyId}`);
    tenant.attendance_punches = tenant.attendance_punches ?? [];

    const lines = rawBody
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    let inserted = 0;
    for (const line of lines) {
      const cols = line.split(/\t+/);
      const empCode = (cols[0] ?? "").trim().toUpperCase();
      const tsRaw = (cols[1] ?? "").trim();
      const statusCode = (cols[2] ?? "").trim();
      if (!empCode || !tsRaw) continue;
      const parsedDate = new Date(tsRaw.includes("T") ? tsRaw : tsRaw.replace(" ", "T"));
      const iso = Number.isNaN(parsedDate.getTime()) ? new Date().toISOString() : parsedDate.toISOString();
      const dup = tenant.attendance_punches.some(
        (p) => p.employee_code === empCode && p.timestamp.slice(0, 19) === iso.slice(0, 19),
      );
      if (dup) continue;
      const punchType: AttendancePunch["punch_type"] =
        statusCode === "0" || statusCode === "4"
          ? "in"
          : statusCode === "1" || statusCode === "5"
            ? "out"
            : "auto";
      tenant.attendance_punches.unshift({
        id: randomUUID(),
        company_id: companyId,
        employee_code: empCode,
        employee_name: null,
        source: "biometric_adms",
        punch_type: punchType,
        timestamp: iso,
        device_sn: sn || "ADMS-UNKNOWN",
        lat: null,
        lng: null,
        note: `ADMS status=${statusCode || "auto"}`,
      });
      inserted += 1;
    }

    this.touchBiometricDevice(companyId, sn || "ADMS-UNKNOWN", ip, inserted);
    if (inserted > 0) this.save();
    return { inserted, total: lines.length };
  }

  recordQrCheckIn(
    companyId: string,
    input: {
      employee_code: string;
      employee_name?: string | null;
      punch_type: "in" | "out" | "auto";
      lat?: number | null;
      lng?: number | null;
      note?: string | null;
      mode?: string;
    },
  ): AttendancePunch {
    const tenant = this.db.tenants[companyId];
    if (!tenant) throw new Error(`Unknown company_id: ${companyId}`);
    tenant.attendance_punches = tenant.attendance_punches ?? [];
    const punch: AttendancePunch = {
      id: randomUUID(),
      company_id: companyId,
      employee_code: input.employee_code.trim().toUpperCase(),
      employee_name: input.employee_name?.trim() || null,
      source: "mobile_qr",
      punch_type: input.punch_type || "auto",
      timestamp: new Date().toISOString(),
      device_sn: input.mode === "field" ? "MOBILE-QR-FIELD" : "MOBILE-QR-SHOP",
      lat: typeof input.lat === "number" && Number.isFinite(input.lat) ? input.lat : null,
      lng: typeof input.lng === "number" && Number.isFinite(input.lng) ? input.lng : null,
      note: input.note?.trim() || null,
    };
    tenant.attendance_punches.unshift(punch);
    this.save();
    return punch;
  }

  listAttendanceData(companyId: string, monthPrefix?: string) {
    const tenant = this.db.tenants[companyId];
    if (!tenant) throw new Error(`Unknown company_id: ${companyId}`);
    const punches = (tenant.attendance_punches ?? []).filter(
      (p) => !monthPrefix || p.timestamp.slice(0, 7) === monthPrefix,
    );
    return {
      punches,
      devices: tenant.biometric_devices ?? [],
    };
  }
}
