import { useState } from "react";
import { ArrowRightLeft, CheckCircle2, Download, FileCode2, FileSpreadsheet, Upload, X } from "lucide-react";
import {
  downloadMigrationSample,
  parseMigrationFile,
  SOFTWARE_GUIDES,
  type MigrationPreviewResult,
  type MigrationSourceSoftware,
  type MigrationTarget,
} from "../store/migration";
import type { LocalState } from "../store/types";
import { ConfirmDialog, type ConfirmDialogData } from "./ConfirmDialog";

interface DataMigrationPanelProps {
  state: LocalState;
  onApplyMigration: (result: MigrationPreviewResult) => void;
  onRestoreBackup: (restored: LocalState) => void;
}

export function DataMigrationPanel({
  state,
  onApplyMigration,
  onRestoreBackup,
}: DataMigrationPanelProps) {
  const [sourceSw, setSourceSw] = useState<MigrationSourceSoftware>("tally");
  const [target, setTarget] = useState<MigrationTarget>("auto");
  const [preview, setPreview] = useState<MigrationPreviewResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogData | null>(null);

  const guide = SOFTWARE_GUIDES.find((g) => g.id === sourceSw) ?? SOFTWARE_GUIDES[0]!;

  function handleFile(file: File) {
    setError(null);
    const lower = file.name.toLowerCase();
    if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
      setPreview(null);
      setError(
        `Binary Excel file "${file.name}" detected. Open it in Excel / Google Sheets → Save As → "CSV UTF-8 (.csv)", then upload that .csv file here.`,
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseMigrationFile(file.name, String(reader.result ?? ""), target, state);
      setPreview(parsed);
    };
    reader.onerror = () => {
      setError("Could not read file. Please check file permissions and try again.");
    };
    reader.readAsText(file);
  }

  const totalRecords = preview
    ? preview.customers.length +
      preview.vendors.length +
      preview.rateCard.length +
      preview.materials.length +
      preview.expenses.length
    : 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="card">
        <div className="card-header">
          <div>
            <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <ArrowRightLeft size={18} style={{ color: "var(--primary)" }} />
              Migrate Data from Other Billing Software
            </h2>
            <div style={{ fontSize: 12.5, color: "var(--text-subtle)", marginTop: 2 }}>
              Import Parties, Vendors, Rate Card, Stock, Opening Balances &amp; Expenses from TallyPrime XML, CSV, TSV, or JSON with duplicate protection.
            </div>
          </div>
          <span className="badge badge-indigo">XML • CSV • TSV • JSON</span>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
          {SOFTWARE_GUIDES.map((sw) => (
            <button
              key={sw.id}
              type="button"
              className={`btn btn-sm ${sourceSw === sw.id ? "btn-primary" : ""}`}
              onClick={() => setSourceSw(sw.id)}
            >
              {sw.name}
            </button>
          ))}
        </div>

        <div className="summary-box" style={{ marginBottom: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <strong style={{ fontSize: 13.5 }}>How to export from {guide.name}</strong>
            <span className="badge badge-slate">Formats: {guide.formats}</span>
          </div>
          <ol style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: 12.5, color: "var(--text-muted)", lineHeight: 1.55 }}>
            {guide.steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        </div>

        <div className="form-grid" style={{ marginBottom: 12 }}>
          <div className="field">
            <label>Import As (Dataset Type)</label>
            <select
              className="select"
              value={target}
              onChange={(e) => setTarget(e.target.value as MigrationTarget)}
            >
              <option value="auto">Auto-Detect from File Headers / XML</option>
              <option value="customers">Customers / Parties (Sundry Debtors)</option>
              <option value="vendors">Vendors / Suppliers (Sundry Creditors)</option>
              <option value="ratecard">Rate Card / Item Catalog</option>
              <option value="materials">Paper &amp; Raw Material Stock</option>
              <option value="expenses">Expenses / Purchase Bills (ITC)</option>
            </select>
          </div>
          <div className="field">
            <label>Download Sample CSV Templates</label>
            <div className="toolbar" style={{ gap: 6, flexWrap: "wrap" }}>
              {(
                [
                  { id: "customers", label: "Customers" },
                  { id: "vendors", label: "Vendors" },
                  { id: "ratecard", label: "Rate Card" },
                  { id: "materials", label: "Stock" },
                  { id: "expenses", label: "Expenses" },
                ] as const
              ).map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  className="btn btn-sm"
                  onClick={() => downloadMigrationSample(tpl.id)}
                >
                  <Download size={12} /> {tpl.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const file = e.dataTransfer.files?.[0];
            if (file) handleFile(file);
          }}
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            padding: "28px 18px",
            border: `2px dashed ${dragOver ? "var(--primary)" : "var(--border)"}`,
            borderRadius: 12,
            background: dragOver ? "var(--primary-soft)" : "var(--surface-muted)",
            cursor: "pointer",
            textAlign: "center",
            transition: "all 0.15s ease",
          }}
        >
          <div style={{ display: "flex", gap: 10, color: "var(--primary)" }}>
            <FileCode2 size={24} />
            <Upload size={24} />
            <FileSpreadsheet size={24} />
          </div>
          <strong style={{ fontSize: 14 }}>Click to upload or drag &amp; drop export file</strong>
          <span style={{ fontSize: 12, color: "var(--text-subtle)" }}>
            Supports <strong>Tally XML (.xml)</strong>, <strong>CSV (.csv)</strong>, <strong>TSV (.tsv)</strong>, <strong>PrintBill / Generic JSON (.json)</strong>
          </span>
          <input
            type="file"
            accept=".xml,.csv,.tsv,.json,.txt,.xlsx,.xls,text/xml,text/csv,application/json"
            style={{ display: "none" }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFile(file);
              e.target.value = "";
            }}
          />
        </label>

        {error && (
          <div className="badge badge-red" style={{ width: "100%", marginTop: 12, padding: "10px 12px", borderRadius: 8, whiteSpace: "normal", lineHeight: 1.4 }}>
            {error}
          </div>
        )}
      </div>

      {preview && (
        <div className="card">
          <div className="card-header">
            <div>
              <h2>Preview — {preview.fileName}</h2>
              <div style={{ fontSize: 12, color: "var(--text-subtle)", marginTop: 2 }}>
                Format detected: <strong>{preview.detectedFormat}</strong>
                {preview.notes.map((n, idx) => ` • ${n}`)}
              </div>
            </div>
            <div className="toolbar" style={{ gap: 8 }}>
              <button type="button" className="btn btn-sm" onClick={() => setPreview(null)}>
                <X size={14} /> Clear
              </button>
              {preview.fullBackupState ? (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() =>
                    setConfirmDialog({
                      title: "Restore Full JSON Backup?",
                      message: `Replace current local data with "${preview.fileName}" (${preview.fullBackupState!.customers.length} customers, ${preview.fullBackupState!.invoices.length} invoices, ${preview.fullBackupState!.jobs.length} jobs)?`,
                      confirmLabel: "Restore Backup",
                      tone: "warning",
                      onConfirm: () => {
                        onRestoreBackup(preview.fullBackupState!);
                        setPreview(null);
                      },
                    })
                  }
                >
                  <CheckCircle2 size={14} /> Restore Full Backup
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={totalRecords === 0}
                  onClick={() =>
                    setConfirmDialog({
                      title: `Import ${totalRecords} Record(s)?`,
                      message: `Add ${preview.customers.length} customer(s), ${preview.vendors.length} vendor(s), ${preview.rateCard.length} rate card item(s), ${preview.materials.length} stock item(s), and ${preview.expenses.length} expense bill(s). Duplicates (${preview.skippedDuplicates}) are automatically skipped.`,
                      confirmLabel: `Import ${totalRecords} Records`,
                      tone: "primary",
                      onConfirm: () => {
                        onApplyMigration(preview);
                        setPreview(null);
                      },
                    })
                  }
                >
                  <CheckCircle2 size={14} /> Import {totalRecords} Record(s)
                </button>
              )}
            </div>
          </div>

          <div className="grid-4" style={{ marginBottom: 14 }}>
            <div className="summary-box">
              <span style={{ fontSize: 11.5, color: "var(--text-subtle)" }}>Customers Ready</span>
              <strong style={{ fontSize: 18, color: "var(--primary)" }}>{preview.customers.length}</strong>
            </div>
            <div className="summary-box">
              <span style={{ fontSize: 11.5, color: "var(--text-subtle)" }}>Vendors Ready</span>
              <strong style={{ fontSize: 18, color: "var(--primary)" }}>{preview.vendors.length}</strong>
            </div>
            <div className="summary-box">
              <span style={{ fontSize: 11.5, color: "var(--text-subtle)" }}>Stock / Rate Card</span>
              <strong style={{ fontSize: 18, color: "var(--success)" }}>
                {preview.materials.length + preview.rateCard.length}
              </strong>
            </div>
            <div className="summary-box">
              <span style={{ fontSize: 11.5, color: "var(--text-subtle)" }}>Skipped (Dup / Invalid)</span>
              <strong style={{ fontSize: 18, color: "var(--warning)" }}>
                {preview.skippedDuplicates} / {preview.skippedInvalid}
              </strong>
            </div>
          </div>

          {!preview.fullBackupState && totalRecords > 0 && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>Name / Vendor</th>
                    <th>GSTIN / HSN</th>
                    <th>Phone / Unit</th>
                    <th className="num">Opening / Rate / Qty</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ...preview.customers.slice(0, 5).map((c) => ({
                      key: c.id,
                      type: "Customer",
                      name: c.name,
                      code: c.gstin ?? "Unregistered",
                      meta: c.phone ?? `State ${c.state_code}`,
                      val: `₹${c.opening_balance.toLocaleString("en-IN")}`,
                    })),
                    ...preview.vendors.slice(0, 5).map((v) => ({
                      key: v.id,
                      type: "Vendor",
                      name: v.name,
                      code: v.gstin ?? "Unregistered",
                      meta: v.phone ?? "—",
                      val: `₹${v.opening_payable.toLocaleString("en-IN")}`,
                    })),
                    ...preview.materials.slice(0, 5).map((m) => ({
                      key: m.id,
                      type: "Stock",
                      name: m.name,
                      code: m.hsn_code ?? m.category,
                      meta: m.unit,
                      val: `${m.stock_qty} @ ₹${m.default_rate}`,
                    })),
                    ...preview.rateCard.slice(0, 5).map((r) => ({
                      key: r.id,
                      type: "Rate Card",
                      name: r.name,
                      code: r.hsn_sac_code,
                      meta: r.unit,
                      val: `₹${r.default_rate} (${r.gst_rate_percent}%)`,
                    })),
                    ...preview.expenses.slice(0, 5).map((e) => ({
                      key: e.id,
                      type: "Expense",
                      name: e.vendor_name,
                      code: e.bill_no,
                      meta: e.category,
                      val: `₹${e.amount.toLocaleString("en-IN")}`,
                    })),
                  ].slice(0, 12).map((row) => (
                    <tr key={row.key}>
                      <td><span className="badge badge-indigo">{row.type}</span></td>
                      <td><strong>{row.name}</strong></td>
                      <td className="mono">{row.code}</td>
                      <td>{row.meta}</td>
                      <td className="num">{row.val}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {confirmDialog && (
        <ConfirmDialog dialog={confirmDialog} onClose={() => setConfirmDialog(null)} />
      )}
    </div>
  );
}
