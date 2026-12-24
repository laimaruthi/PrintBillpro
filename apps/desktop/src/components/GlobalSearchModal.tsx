import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Briefcase, FileText, LayoutGrid, Search, Users, X } from "lucide-react";
import { formatDate, formatInr } from "../store/format";
import type { LocalState, NavSection } from "../store/types";

interface GlobalSearchModalProps {
  open: boolean;
  state: LocalState;
  allowedSections: NavSection[];
  onClose: () => void;
  onNavigate: (section: NavSection) => void;
  onViewInvoice: (invoiceId: string) => void;
}

const TOOL_ITEMS: { id: NavSection; label: string; keywords: string }[] = [
  { id: "dashboard", label: "Dashboard & Custom Views", keywords: "overview kpi chart home" },
  { id: "invoices", label: "GST Invoices, DC & Credit Notes", keywords: "bill proforma receipt bulk print" },
  { id: "jobs", label: "Job Cards & Estimates", keywords: "offset digital flex packaging artwork quote" },
  { id: "customers", label: "Customers & Party Ledger", keywords: "client party gstin csv" },
  { id: "payments", label: "Payments, Cheques & Aging Report", keywords: "advance split upi cash whatsapp overdue" },
  { id: "inventory", label: "Inventory, Expenses (ITC), Vendors & PO", keywords: "stock paper ink sku rate card" },
  { id: "accounting", label: "Accounting, GST Returns & Tally XML", keywords: "gstr1 gstr3b gstr9 pnl balance sheet bank tds" },
  { id: "staff_salary", label: "Staff & Salary + Biometric/QR", keywords: "payroll attendance pf lop advance payslip" },
  { id: "auto_press", label: "Auto Press & Job Work", keywords: "die inward outward dc metal" },
  { id: "sync", label: "Cloud Sync, Settings & Help Guide", keywords: "backup license update branch role help pdf manual" },
];

export function GlobalSearchModal({
  open,
  state,
  allowedSections,
  onClose,
  onNavigate,
  onViewInvoice,
}: GlobalSearchModalProps) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const customerMap = useMemo(
    () => new Map(state.customers.map((c) => [c.id, c])),
    [state.customers],
  );

  const q = query.trim().toLowerCase();

  const matchingTools = useMemo(
    () =>
      TOOL_ITEMS.filter(
        (t) =>
          allowedSections.includes(t.id) &&
          (!q || t.label.toLowerCase().includes(q) || t.keywords.includes(q)),
      ),
    [allowedSections, q],
  );

  const matchingInvoices = useMemo(() => {
    const active = state.invoices.filter((i) => !i.is_deleted);
    if (!q) return active.slice(0, 4);
    return active
      .filter((inv) => {
        const custName = customerMap.get(inv.customer_id)?.name ?? "";
        return (
          inv.invoice_number.toLowerCase().includes(q) ||
          custName.toLowerCase().includes(q) ||
          (inv.customer_gstin_snapshot ?? "").toLowerCase().includes(q)
        );
      })
      .slice(0, 6);
  }, [state.invoices, customerMap, q]);

  const matchingCustomers = useMemo(() => {
    const active = state.customers.filter((c) => !c.is_deleted);
    if (!q) return active.slice(0, 3);
    return active
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.phone ?? "").toLowerCase().includes(q) ||
          (c.gstin ?? "").toLowerCase().includes(q),
      )
      .slice(0, 5);
  }, [state.customers, q]);

  const matchingJobs = useMemo(() => {
    const active = state.jobs.filter((j) => !j.is_deleted);
    if (!q) return active.slice(0, 3);
    return active
      .filter((j) => {
        const custName = customerMap.get(j.customer_id)?.name ?? "";
        return (
          j.job_number.toLowerCase().includes(q) ||
          j.title.toLowerCase().includes(q) ||
          custName.toLowerCase().includes(q)
        );
      })
      .slice(0, 5);
  }, [state.jobs, customerMap, q]);

  if (!open) return null;

  const hasAny =
    matchingTools.length > 0 ||
    matchingInvoices.length > 0 ||
    matchingCustomers.length > 0 ||
    matchingJobs.length > 0;

  return (
    <div className="modal-backdrop cmdk-backdrop" onClick={onClose}>
      <div className="cmdk-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Quick Search">
        <div className="cmdk-input-row">
          <Search size={17} style={{ color: "var(--primary)", flexShrink: 0 }} />
          <input
            ref={inputRef}
            type="text"
            className="cmdk-input"
            placeholder="Jump to any module, invoice #, customer, GSTIN, or job..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="button" className="cmdk-esc" onClick={onClose}>
            <X size={13} /> Esc
          </button>
        </div>

        <div className="cmdk-results">
          {!hasAny && (
            <div className="empty-state" style={{ padding: 28 }}>
              No results found for &ldquo;{query}&rdquo;.
            </div>
          )}

          {matchingTools.length > 0 && (
            <div className="cmdk-group">
              <div className="cmdk-group-title">Modules &amp; Tools</div>
              {matchingTools.map((tool) => (
                <button
                  key={tool.id}
                  type="button"
                  className="cmdk-item"
                  onClick={() => {
                    onNavigate(tool.id);
                    onClose();
                  }}
                >
                  <LayoutGrid size={15} className="cmdk-icon" />
                  <span className="cmdk-label">{tool.label}</span>
                  <ArrowRight size={13} className="cmdk-arrow" />
                </button>
              ))}
            </div>
          )}

          {matchingInvoices.length > 0 && (
            <div className="cmdk-group">
              <div className="cmdk-group-title">Invoices (Click to Preview)</div>
              {matchingInvoices.map((inv) => (
                <button
                  key={inv.id}
                  type="button"
                  className="cmdk-item"
                  onClick={() => {
                    onViewInvoice(inv.id);
                    onClose();
                  }}
                >
                  <FileText size={15} className="cmdk-icon" />
                  <div className="cmdk-main">
                    <span className="cmdk-label mono">{inv.invoice_number}</span>
                    <span className="cmdk-sub">
                      {customerMap.get(inv.customer_id)?.name ?? "Customer"} • {formatDate(inv.invoice_date)}
                    </span>
                  </div>
                  <strong className="cmdk-meta">{formatInr(inv.total_amount)}</strong>
                </button>
              ))}
            </div>
          )}

          {matchingCustomers.length > 0 && (
            <div className="cmdk-group">
              <div className="cmdk-group-title">Customers</div>
              {matchingCustomers.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className="cmdk-item"
                  onClick={() => {
                    onNavigate("customers");
                    onClose();
                  }}
                >
                  <Users size={15} className="cmdk-icon" />
                  <div className="cmdk-main">
                    <span className="cmdk-label">{c.name}</span>
                    <span className="cmdk-sub">{c.phone ?? "No phone"}{c.gstin ? ` • ${c.gstin}` : ""}</span>
                  </div>
                  <ArrowRight size={13} className="cmdk-arrow" />
                </button>
              ))}
            </div>
          )}

          {matchingJobs.length > 0 && (
            <div className="cmdk-group">
              <div className="cmdk-group-title">Press Jobs</div>
              {matchingJobs.map((j) => (
                <button
                  key={j.id}
                  type="button"
                  className="cmdk-item"
                  onClick={() => {
                    onNavigate("jobs");
                    onClose();
                  }}
                >
                  <Briefcase size={15} className="cmdk-icon" />
                  <div className="cmdk-main">
                    <span className="cmdk-label">{j.title}</span>
                    <span className="cmdk-sub">
                      {j.job_number} • {customerMap.get(j.customer_id)?.name ?? "Customer"}
                    </span>
                  </div>
                  <span className="badge badge-indigo" style={{ fontSize: 10 }}>{j.status}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
