# Press Billing SaaS (Phase 1 Foundation)

Multi-tenant SaaS platform for printing press companies featuring an **offline-first Windows billing app**, **cloud storage**, **automatic two-way sync**, **online owner dashboard**, and **India GST** compliance.

## Monorepo Layout

```text
press-billing-saas/
├── packages/
│   ├── core/          # @press-billing/core — India GST math, GSTIN validation, FY numbering, pluggable press pricing
│   └── schema/        # @press-billing/schema — Multi-tenant Zod contracts for entities, outbox sync, and offline licensing
├── supabase/
│   └── migrations/    # Multi-tenant PostgreSQL schema, monotonic server_seq sync cursors, and RLS policies
├── package.json
├── pnpm-workspace.yaml
├── tsconfig.base.json
└── .env.example
```

Planned next folders:
- `apps/desktop/` — Tauri v2 + React + SQLite offline-first Windows app (Phase 2)
- `apps/web-dashboard/` — Next.js owner dashboard + SaaS Super-Admin panel (Phase 4 & 5)
- `packages/invoice-templates/` — Shared A4, A5, and 80mm thermal GST invoice templates

## Windows Setup (Prerequisites)

Node.js, `pnpm`, and Git were not found in your PATH yet. Install them with `winget` in PowerShell, then restart your terminal:

```powershell
winget install OpenJS.NodeJS.LTS
winget install Git.Git
npm install -g pnpm@9
```

*(For Phase 2 desktop packaging with Tauri v2, you will also need Rust via `winget install Rustlang.Rustup` and the Microsoft C++ Build Tools.)*

## Install, Build & Test

```powershell
pnpm install
pnpm build
pnpm typecheck
pnpm test
```

## Database Setup (Supabase)

1. Create a Supabase project and copy `.env.example` to `.env`.
2. Apply `supabase/migrations/20261218000001_initial_multitenant_schema.sql` using the Supabase SQL Editor or Supabase CLI (`supabase db push`).
3. Create a **private** Storage bucket named `press-files` using path prefix `{company_id}/{branch_id}/{doc_type}/{fy_code}/{uuid}.{ext}`.
4. Configure your Auth hook / edge function to include `company_id` and `role_code` in JWT claims so Row Level Security enforces tenant isolation automatically.
