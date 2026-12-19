import { useState } from "react";
import { amountInWordsInr } from "@press-billing/core";
import type { Invoice } from "@press-billing/schema";
import { Mail, MessageCircle, Pencil, Printer, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { formatDate, formatInr, getStateName } from "../store/format";
import { getDeliveryMeta } from "../store/helpers";
import type { InvoiceBranding, InvoiceTheme, LocalState } from "../store/types";
import { ConfirmDialog, type ConfirmDialogData } from "./ConfirmDialog";

const ACCENT_PRESETS = ["#4f46e5", "#0284c7", "#059669", "#dc2626", "#d97706", "#0f172a"];
const THEME_OPTIONS: { id: InvoiceTheme; label: string }[] = [
  { id: "classic", label: "Classic" },
  { id: "modern", label: "Modern" },
  { id: "minimal", label: "Minimal" },
  { id: "accent", label: "Color Accent" },
  { id: "tally_box", label: "Tally Box" },
];

function formatSlashDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getFullYear()}`;
}

function fmtPlain2(num: number): string {
  return num.toFixed(2);
}

interface InvoicePrintModalProps {
  invoice: Invoice;
  state: LocalState;
  canCancel: boolean;
  onClose: () => void;
  onUpdateBranding: (branding: InvoiceBranding) => void;
  onUpdateDeliveryStatus: (invoiceId: string, status: Invoice["delivery_status"]) => void;
  onCancelInvoice?: (invoiceId: string) => void;
  onIssueCreditNote?: (invoice: Invoice) => void;
  onEditInvoice?: (invoice: Invoice) => void;
}

type GstCopyMode = "original" | "duplicate" | "triplicate" | "all3";

const COPY_LABELS: Record<Exclude<GstCopyMode, "all3">, string> = {
  original: "ORIGINAL FOR RECIPIENT",
  duplicate: "DUPLICATE FOR TRANSPORTER",
  triplicate: "TRIPLICATE FOR SUPPLIER",
};

const DOC_TITLES: Record<Invoice["doc_type"], string> = {
  tax_invoice: "TAX INVOICE",
  bill_of_supply: "BILL OF SUPPLY",
  delivery_challan: "DELIVERY CHALLAN",
  credit_note: "CREDIT NOTE",
  debit_note: "DEBIT NOTE",
};

function getDocTitle(invoice: Invoice, state: LocalState): string {
  if (state.invoiceExtras[invoice.id]?.is_proforma) return "PROFORMA INVOICE";
  return DOC_TITLES[invoice.doc_type];
}

export function InvoicePrintModal({
  invoice,
  state,
  canCancel,
  onClose,
  onUpdateBranding,
  onUpdateDeliveryStatus,
  onCancelInvoice,
  onIssueCreditNote,
  onEditInvoice,
}: InvoicePrintModalProps) {
  const [format, setFormat] = useState<"a4" | "thermal">("a4");
  const [copyMode, setCopyMode] = useState<GstCopyMode>("original");
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogData | null>(null);
  const [showShippingLabel, setShowShippingLabel] = useState(false);
  const branding = state.invoiceBranding;
  const customer = state.customers.find((c) => c.id === invoice.customer_id);
  const isIntra = invoice.place_of_supply === state.company.state_code;
  const deliveryMeta = getDeliveryMeta(invoice.delivery_status);
  const balanceDue = Math.max(0, invoice.total_amount - (invoice.advance_applied ?? 0));
  const amountWords = amountInWordsInr(invoice.total_amount);
  const docTitle = getDocTitle(invoice, state);
  const isProforma = Boolean(state.invoiceExtras[invoice.id]?.is_proforma);
  const copiesToRender: Exclude<GstCopyMode, "all3">[] =
    format === "thermal"
      ? ["original"]
      : copyMode === "all3"
        ? ["original", "duplicate", "triplicate"]
        : [copyMode];

  const upiUri = `upi://pay?pa=${encodeURIComponent(state.bankDetails.upi_id)}&pn=${encodeURIComponent(
    state.company.legal_name,
  )}&am=${balanceDue.toFixed(2)}&cu=INR&tn=${encodeURIComponent(invoice.invoice_number)}`;

  const phoneDigits = (customer?.phone ?? "").replace(/\D/g, "");
  const shareText = [
    `*${state.company.legal_name}*`,
    `${docTitle}: ${invoice.invoice_number}`,
    `Date: ${formatDate(invoice.invoice_date)}`,
    `Total: ${formatInr(invoice.total_amount)}`,
    invoice.advance_applied > 0 ? `Advance Adjusted: -${formatInr(invoice.advance_applied)}` : "",
    `Balance Due: ${formatInr(balanceDue)}`,
    `Delivery: ${deliveryMeta.label}`,
    state.bankDetails.upi_id ? `Pay via UPI: ${state.bankDetails.upi_id}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const whatsappUrl = `https://wa.me/${phoneDigits}?text=${encodeURIComponent(shareText)}`;
  const mailtoUrl = `mailto:${encodeURIComponent(customer?.email ?? "")}?subject=${encodeURIComponent(
    `${docTitle} ${invoice.invoice_number} — ${state.company.legal_name}`,
  )}&body=${encodeURIComponent(shareText.replace(/\*/g, ""))}`;

  const showUpiQr =
    balanceDue > 0 &&
    Boolean(state.bankDetails.upi_id) &&
    invoice.doc_type !== "delivery_challan" &&
    invoice.doc_type !== "credit_note";

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header no-print">
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <h3>
              {docTitle} — {invoice.invoice_number}
            </h3>
            <div className="tabs" style={{ padding: 3 }}>
              <button
                type="button"
                className={`tab ${format === "a4" ? "active" : ""}`}
                style={{ padding: "5px 10px", fontSize: 12 }}
                onClick={() => setFormat("a4")}
              >
                A4 Layout
              </button>
              <button
                type="button"
                className={`tab ${format === "thermal" ? "active" : ""}`}
                style={{ padding: "5px 10px", fontSize: 12 }}
                onClick={() => setFormat("thermal")}
              >
                80mm Thermal
              </button>
            </div>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div className="modal-body">
          {format === "a4" && (
            <div
              className="no-print"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                flexWrap: "wrap",
                padding: "8px 12px",
                background: "var(--surface-muted)",
                border: "1px solid var(--border)",
                borderRadius: 10,
              }}
            >
              <div className="toolbar" style={{ gap: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text-subtle)" }}>
                  Theme:
                </span>
                {THEME_OPTIONS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`btn btn-sm ${branding.theme === t.id ? "btn-primary" : ""}`}
                    style={{ padding: "4px 10px", fontSize: 12 }}
                    onClick={() => onUpdateBranding({ ...branding, theme: t.id })}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <div className="toolbar" style={{ gap: 6, flexWrap: "wrap" }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text-subtle)" }}>
                  Copy:
                </span>
                {(
                  [
                    { id: "original", label: "Original" },
                    { id: "duplicate", label: "Duplicate" },
                    { id: "triplicate", label: "Triplicate" },
                    { id: "all3", label: "All 3" },
                  ] as const
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`btn btn-sm ${copyMode === c.id ? "btn-primary" : ""}`}
                    style={{ padding: "4px 9px", fontSize: 11.5 }}
                    onClick={() => setCopyMode(c.id)}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              <div className="toolbar" style={{ gap: 6 }}>
                {ACCENT_PRESETS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    className={`color-swatch ${branding.accentColor === hex ? "active" : ""}`}
                    style={{ background: hex }}
                    title={`Accent ${hex}`}
                    onClick={() => onUpdateBranding({ ...branding, accentColor: hex })}
                  />
                ))}
                <input
                  type="color"
                  value={branding.accentColor}
                  title="Pick custom color"
                  onChange={(e) => onUpdateBranding({ ...branding, accentColor: e.target.value })}
                  style={{ width: 26, height: 24, border: 0, padding: 0, background: "transparent", cursor: "pointer" }}
                />
              </div>
            </div>
          )}

          {copiesToRender.map((copyKey, copyIdx) => {
          if (format === "a4" && branding.theme === "tally_box") {
            const extra = state.invoiceExtras[invoice.id];
            const panNo =
              state.company.gstin && state.company.gstin.length >= 12
                ? state.company.gstin.slice(2, 12)
                : "";
            const totalTax = invoice.cgst_amount + invoice.sgst_amount + invoice.igst_amount;
            const taxWords = amountInWordsInr(totalTax);

            // Split tax rows per distinct GST rate (e.g. 6% CGST + 6% SGST, 9% CGST + 9% SGST)
            const rateGroups = new Map<
              number,
              { rate: number; cgst: number; sgst: number; igst: number }
            >();
            for (const it of invoice.items) {
              const prev = rateGroups.get(it.gst_rate_percent) ?? {
                rate: it.gst_rate_percent,
                cgst: 0,
                sgst: 0,
                igst: 0,
              };
              prev.cgst += it.cgst_amount;
              prev.sgst += it.sgst_amount;
              prev.igst += it.igst_amount;
              rateGroups.set(it.gst_rate_percent, prev);
            }
            const sortedRates = Array.from(rateGroups.values()).sort((a, b) => a.rate - b.rate);

            // Group HSN/SAC tax summary rows
            const hsnGroups = new Map<
              string,
              { hsn: string; rate: number; taxable: number; cgst: number; sgst: number; igst: number }
            >();
            for (const it of invoice.items) {
              const key = `${it.hsn_sac_code}|${it.gst_rate_percent}`;
              const prev = hsnGroups.get(key) ?? {
                hsn: it.hsn_sac_code,
                rate: it.gst_rate_percent,
                taxable: 0,
                cgst: 0,
                sgst: 0,
                igst: 0,
              };
              prev.taxable += it.taxable_amount;
              prev.cgst += it.cgst_amount;
              prev.sgst += it.sgst_amount;
              prev.igst += it.igst_amount;
              hsnGroups.set(key, prev);
            }
            const hsnRows = Array.from(hsnGroups.values());
            const spacerCount = Math.max(0, 8 - invoice.items.length);

            return (
              <div
                key={copyKey}
                className={`invoice-paper tally-box-sheet ${copyIdx < copiesToRender.length - 1 ? "print-page-break" : ""}`}
                style={{ marginBottom: copyIdx < copiesToRender.length - 1 ? 18 : 0 }}
              >
                <div className="tb-top-bar">
                  <div className="tb-doc-title">
                    {docTitle}
                    {!isProforma && copyMode !== "original" && (
                      <span className="tb-copy-note"> ({COPY_LABELS[copyKey]})</span>
                    )}
                  </div>
                  <div className="tb-date-cell">{formatSlashDate(invoice.invoice_date)}</div>
                </div>

                <div className={`tb-company-bar ${branding.showLogo && branding.logoDataUrl ? "" : "no-logo"}`}>
                  {branding.showLogo && branding.logoDataUrl && (
                    <div className="tb-logo-slot">
                      <img src={branding.logoDataUrl} alt="Company Logo" className="tb-logo-img" />
                    </div>
                  )}
                  <div className="tb-company-info">
                    <div className="tb-company-name">{state.company.legal_name.toUpperCase()}</div>
                    {state.company.address && (
                      <div className="tb-company-line">{state.company.address.toUpperCase()}</div>
                    )}
                    <div className="tb-company-line">
                      GSTIN/UIN: {state.company.gstin ?? "UNREGISTERED"}
                    </div>
                    <div className="tb-company-line">
                      {panNo && <>PAN NO. {panNo} &nbsp;&nbsp;&nbsp;</>}
                      {getStateName(state.company.state_code).toUpperCase()}, CODE:{state.company.state_code}
                    </div>
                  </div>
                  {branding.showLogo && branding.logoDataUrl && <div className="tb-logo-spacer" />}
                </div>

                <div className="tb-buyer-grid">
                  <div className="tb-buyer-left">
                    <div className="tb-buyer-label">BUYER :</div>
                    <div className="tb-buyer-body">
                      <div className="tb-buyer-name">{(customer?.name ?? "CUSTOMER").toUpperCase()}</div>
                      {customer?.billing_address && (
                        <div className="tb-buyer-addr">{customer.billing_address}</div>
                      )}
                      {customer?.phone && <div className="tb-buyer-addr">Ph: {customer.phone}</div>}
                      <div className="tb-buyer-gstin">
                        GSTIN: {invoice.customer_gstin_snapshot ?? "UNREGISTERED"}
                      </div>
                    </div>
                  </div>

                  <div className="tb-buyer-right">
                    <div className="tb-meta-row">
                      <div className="tb-meta-key">
                        {invoice.doc_type === "delivery_challan"
                          ? "CHALLAN NO"
                          : invoice.doc_type === "credit_note"
                            ? "CREDIT NOTE"
                            : "INVOICE"}
                      </div>
                      <div className="tb-meta-val tb-meta-strong">{invoice.invoice_number}</div>
                    </div>
                    <div className="tb-meta-row">
                      <div className="tb-meta-key">PO NO</div>
                      <div className="tb-meta-val">
                        {extra?.po_number ?? ""}
                        {extra?.po_date ? ` (${formatSlashDate(extra.po_date)})` : ""}
                      </div>
                    </div>
                    <div className="tb-meta-row tb-meta-last">
                      <div className="tb-meta-key">DC NO</div>
                      <div className="tb-meta-val">
                        {[extra?.transport_name, extra?.vehicle_no].filter(Boolean).join(" / ")}
                      </div>
                    </div>
                  </div>
                </div>

                <table className="tb-items-table">
                  <thead>
                    <tr>
                      <th className="tb-col-sn">S.N</th>
                      <th className="tb-col-desc">DESCRIPTION OF GOODS</th>
                      <th className="tb-col-qty">QUANTITY</th>
                      <th className="tb-col-rate">RATE</th>
                      <th className="tb-col-amt">AMOUNT</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoice.items.map((item, idx) => (
                      <tr key={item.id} className="tb-item-row">
                        <td className="tb-center">{idx + 1}</td>
                        <td className="tb-desc">{item.description.toUpperCase()}</td>
                        <td className="tb-num">{item.quantity}</td>
                        <td className="tb-num">{fmtPlain2(item.unit_price)}</td>
                        <td className="tb-num">{fmtPlain2(item.taxable_amount)}</td>
                      </tr>
                    ))}
                    {Array.from({ length: spacerCount }).map((_, idx) => (
                      <tr key={`sp-${idx}`} className="tb-spacer-row">
                        <td>&nbsp;</td>
                        <td>&nbsp;</td>
                        <td>&nbsp;</td>
                        <td>&nbsp;</td>
                        <td>&nbsp;</td>
                      </tr>
                    ))}
                    <tr className="tb-subtotal-row">
                      <td colSpan={4} />
                      <td className="tb-num tb-bold">{fmtPlain2(invoice.taxable_amount)}</td>
                    </tr>
                    {isIntra ? (
                      sortedRates.flatMap((rg) => (
                        rg.rate === 0 && rg.cgst === 0 && rg.sgst === 0
                          ? []
                          : [
                              <tr key={`cgst-${rg.rate}`} className="tb-tax-row">
                                <td />
                                <td className="tb-center tb-bold">OUTPUT CGST</td>
                                <td className="tb-center tb-bold">{rg.rate / 2}%</td>
                                <td />
                                <td className="tb-num tb-bold">{fmtPlain2(rg.cgst)}</td>
                              </tr>,
                              <tr key={`sgst-${rg.rate}`} className="tb-tax-row">
                                <td />
                                <td className="tb-center tb-bold">OUTPUT SGST</td>
                                <td className="tb-center tb-bold">{rg.rate / 2}%</td>
                                <td />
                                <td className="tb-num tb-bold">{fmtPlain2(rg.sgst)}</td>
                              </tr>,
                            ]
                      ))
                    ) : (
                      sortedRates.map((rg) => (
                        <tr key={`igst-${rg.rate}`} className="tb-tax-row">
                          <td />
                          <td className="tb-center tb-bold">OUTPUT IGST</td>
                          <td className="tb-center tb-bold">{rg.rate}%</td>
                          <td />
                          <td className="tb-num tb-bold">{fmtPlain2(rg.igst)}</td>
                        </tr>
                      ))
                    )}
                    {invoice.round_off !== 0 && (
                      <tr className="tb-tax-row">
                        <td />
                        <td className="tb-center tb-bold">ROUND OFF</td>
                        <td />
                        <td />
                        <td className="tb-num tb-bold">{fmtPlain2(invoice.round_off)}</td>
                      </tr>
                    )}
                    <tr className="tb-grand-row">
                      <td colSpan={2} />
                      <td colSpan={2} className="tb-total-label">TOTAL</td>
                      <td className="tb-grand-val">{fmtPlain2(invoice.total_amount)}</td>
                    </tr>
                  </tbody>
                </table>

                <div className="tb-words-head">AMOUNT (IN WORDS)</div>
                <div className="tb-words-val">{amountWords}</div>

                <table className="tb-hsn-table">
                  <thead>
                    <tr>
                      <th rowSpan={2}>HSN/SAC</th>
                      <th rowSpan={2}>TAXABLE<br />VALUE</th>
                      {isIntra ? (
                        <>
                          <th colSpan={2}>CENTRAL TAX</th>
                          <th colSpan={2}>STATE TAX</th>
                        </>
                      ) : (
                        <th colSpan={2}>INTEGRATED TAX</th>
                      )}
                      <th rowSpan={2}>TOTAL<br />TAX AMOUNT</th>
                    </tr>
                    <tr>
                      <th>RATE</th>
                      <th>AMOUNT</th>
                      {isIntra && (
                        <>
                          <th>RATE</th>
                          <th>AMOUNT</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {hsnRows.map((row) => {
                      const rowTax = row.cgst + row.sgst + row.igst;
                      return (
                        <tr key={`${row.hsn}-${row.rate}`}>
                          <td className="tb-center tb-bold">{row.hsn}</td>
                          <td className="tb-num">{fmtPlain2(row.taxable)}</td>
                          {isIntra ? (
                            <>
                              <td className="tb-center">{row.rate / 2}%</td>
                              <td className="tb-num">{fmtPlain2(row.cgst)}</td>
                              <td className="tb-center">{row.rate / 2}%</td>
                              <td className="tb-num">{fmtPlain2(row.sgst)}</td>
                            </>
                          ) : (
                            <>
                              <td className="tb-center">{row.rate}%</td>
                              <td className="tb-num">{fmtPlain2(row.igst)}</td>
                            </>
                          )}
                          <td className="tb-num">{fmtPlain2(rowTax)}</td>
                        </tr>
                      );
                    })}
                    <tr className="tb-hsn-total">
                      <td className="tb-center tb-bold">TOTAL</td>
                      <td className="tb-num tb-bold">{fmtPlain2(invoice.taxable_amount)}</td>
                      {isIntra ? (
                        <>
                          <td />
                          <td className="tb-num tb-bold">{fmtPlain2(invoice.cgst_amount)}</td>
                          <td />
                          <td className="tb-num tb-bold">{fmtPlain2(invoice.sgst_amount)}</td>
                        </>
                      ) : (
                        <>
                          <td />
                          <td className="tb-num tb-bold">{fmtPlain2(invoice.igst_amount)}</td>
                        </>
                      )}
                      <td className="tb-num tb-bold">{fmtPlain2(totalTax)}</td>
                    </tr>
                  </tbody>
                </table>

                <div className="tb-words-head">TAX CHARGEABLE (IN WORDS)</div>
                <div className="tb-words-val">{taxWords}</div>

                <div className="tb-sign-row">
                  <div className="tb-sign-left">CUSTOMER SEAL AND SIGNATURE</div>
                  <div className="tb-sign-right">
                    <div className="tb-sign-for">
                      FOR. <strong>{state.company.legal_name.toUpperCase()}</strong>
                    </div>
                    {(branding.stampDataUrl || branding.signatureDataUrl) && (
                      <div className="tb-sign-images">
                        {branding.stampDataUrl && (
                          <img src={branding.stampDataUrl} alt="Stamp" style={{ maxHeight: 52, objectFit: "contain" }} />
                        )}
                        {branding.signatureDataUrl && (
                          <img src={branding.signatureDataUrl} alt="Signature" style={{ maxHeight: 40, objectFit: "contain" }} />
                        )}
                      </div>
                    )}
                    <div className="tb-sign-auth">AUTHORISED SIGNATORY</div>
                  </div>
                </div>
              </div>
            );
          }
          return (
          <div
            key={copyKey}
            className={`invoice-paper ${format === "thermal" ? "thermal" : `theme-${branding.theme}`} ${copyIdx < copiesToRender.length - 1 ? "print-page-break" : ""}`}
            style={{ "--inv-accent": branding.accentColor, marginBottom: copyIdx < copiesToRender.length - 1 ? 18 : 0 } as React.CSSProperties}
          >
            <div className="invoice-paper-head">
              <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                {branding.showLogo && branding.logoDataUrl && format === "a4" && (
                  <img
                    src={branding.logoDataUrl}
                    alt="Company logo"
                    style={{
                      width: 48,
                      height: 48,
                      objectFit: "contain",
                      borderRadius: 8,
                      background: "#fff",
                      padding: 2,
                      flexShrink: 0,
                    }}
                  />
                )}
                <div>
                  <h2>{state.company.legal_name}</h2>
                  <div style={{ fontSize: format === "thermal" ? 11 : 12.5, color: "#334155" }}>
                    {state.company.address}
                  </div>
                  <div style={{ fontSize: format === "thermal" ? 11 : 12.5, marginTop: 4 }}>
                    <strong>GSTIN:</strong> {state.company.gstin ?? "Unregistered"} |{" "}
                    <strong>State:</strong> {state.company.state_code} (
                    {getStateName(state.company.state_code)})
                  </div>
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontWeight: 800, fontSize: format === "thermal" ? 13 : 16 }}>
                  {docTitle}
                </div>
                {format === "a4" && !isProforma && (
                  <div style={{ fontSize: 10, fontWeight: 700, color: "#475569", letterSpacing: 0.4, marginTop: 2 }}>
                    ({COPY_LABELS[copyKey]})
                  </div>
                )}
                {isProforma && (
                  <div style={{ fontSize: 10, fontWeight: 700, color: "#b45309", marginTop: 2 }}>
                    ESTIMATE / NOT A TAX INVOICE
                  </div>
                )}
                <div style={{ marginTop: 4, fontSize: 12.5 }}>
                  <strong>
                    {invoice.doc_type === "delivery_challan"
                      ? "Challan No: "
                      : invoice.doc_type === "credit_note"
                        ? "Credit Note No: "
                        : "Bill / Invoice No: "}
                  </strong>
                  <span className="mono" style={{ fontWeight: 700 }}>{invoice.invoice_number}</span>
                </div>
                <div style={{ fontSize: 12, marginTop: 2 }}>
                  Date: {formatDate(invoice.invoice_date)}
                </div>
                <div style={{ fontSize: 12 }}>FY: {invoice.fy_code}</div>
              </div>
            </div>

            <div className="invoice-meta-grid">
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: "#64748b" }}>
                  Bill To
                </div>
                <div style={{ fontWeight: 700, fontSize: 14, marginTop: 2 }}>
                  {customer?.name ?? "Customer"}
                </div>
                {customer?.billing_address && <div>{customer.billing_address}</div>}
                {customer?.phone && <div>Phone: {customer.phone}</div>}
                <div>
                  <strong>GSTIN:</strong> {invoice.customer_gstin_snapshot ?? "Unregistered"}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: "#64748b" }}>
                  Supply Details
                </div>
                <div>
                  <strong>Place of Supply:</strong> {invoice.place_of_supply} —{" "}
                  {getStateName(invoice.place_of_supply)}
                </div>
                <div>
                  <strong>Tax Type:</strong>{" "}
                  {invoice.doc_type === "delivery_challan"
                    ? "Non-Taxable Dispatch"
                    : isIntra
                      ? "Intra-State (CGST + SGST)"
                      : "Inter-State (IGST)"}
                </div>
                <div>
                  <strong>Status:</strong> {invoice.status.toUpperCase()}
                </div>
                <div>
                  <strong>Delivery:</strong> {deliveryMeta.label}
                </div>
                {(() => {
                  const extra = state.invoiceExtras[invoice.id];
                  if (!extra) return null;
                  return (
                    <>
                      {extra.po_number && (
                        <div>
                          <strong>Buyer PO:</strong> <span className="mono">{extra.po_number}</span>
                          {extra.po_date ? ` (${formatDate(extra.po_date)})` : ""}
                        </div>
                      )}
                      {(extra.transport_name || extra.vehicle_no) && (
                        <div>
                          <strong>Transport:</strong> {[extra.transport_name, extra.vehicle_no].filter(Boolean).join(" • ")}
                        </div>
                      )}
                      {extra.is_rcm && (
                        <div>
                          <strong>Reverse Charge (RCM):</strong> <span style={{ color: "#b45309", fontWeight: 700 }}>YES</span>
                        </div>
                      )}
                      {extra.is_lut_export && (
                        <div>
                          <strong>Supply Under LUT:</strong>{" "}
                          <span className="mono">
                            {state.invoiceBranding.lutNumber || "Zero-Rated Export (0% GST)"}
                          </span>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>

            {format === "thermal" ? (
              <div style={{ borderTop: "1px dashed #94a3b8", borderBottom: "1px dashed #94a3b8", padding: "8px 0" }}>
                {invoice.items.map((item, idx) => (
                  <div
                    key={item.id}
                    style={{
                      padding: "6px 0",
                      borderBottom: idx < invoice.items.length - 1 ? "1px dotted #cbd5e1" : "none",
                    }}
                  >
                    <div style={{ fontWeight: 700 }}>{item.description}</div>
                    <div style={{ fontSize: 11, color: "#475569" }}>
                      HSN {item.hsn_sac_code} • GST {item.gst_rate_percent}%
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", marginTop: 2 }}>
                      <span>
                        {item.quantity} {item.unit} × {formatInr(item.unit_price)}
                      </span>
                      <strong>{formatInr(item.line_total)}</strong>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Description</th>
                      <th>HSN/SAC</th>
                      <th className="num">Qty</th>
                      <th className="num">Rate</th>
                      <th className="num">Taxable</th>
                      <th className="num">GST %</th>
                      <th className="num">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoice.items.map((item, idx) => (
                      <tr key={item.id}>
                        <td>{idx + 1}</td>
                        <td>
                          {item.description}
                          {(() => {
                            const pct = state.invoiceExtras[invoice.id]?.line_discount_pcts?.[idx];
                            if (pct && pct > 0) {
                              return (
                                <span style={{ display: "block", fontSize: 11, color: "#059669", fontWeight: 600 }}>
                                  Discount: {pct}% (−{formatInr(item.discount_amount)})
                                </span>
                              );
                            }
                            if (item.discount_amount > 0) {
                              return (
                                <span style={{ display: "block", fontSize: 11, color: "#059669", fontWeight: 600 }}>
                                  Discount: −{formatInr(item.discount_amount)}
                                </span>
                              );
                            }
                            return null;
                          })()}
                        </td>
                        <td className="mono">{item.hsn_sac_code}</td>
                        <td className="num">
                          {item.quantity} {item.unit}
                        </td>
                        <td className="num">{formatInr(item.unit_price)}</td>
                        <td className="num">{formatInr(item.taxable_amount)}</td>
                        <td className="num">{item.gst_rate_percent}%</td>
                        <td className="num">
                          <strong>{formatInr(item.line_total)}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div
              style={{
                display: "grid",
                gridTemplateColumns: format === "thermal" ? "1fr" : "1fr 290px",
                gap: 18,
                marginTop: 18,
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: 12, fontSize: 12.5 }}>
                <div
                  style={{
                    padding: "8px 10px",
                    background: "#f8fafc",
                    border: "1px solid #e2e8f0",
                    borderRadius: 6,
                  }}
                >
                  <strong>Amount in Words:</strong> {amountWords}
                </div>

                {showUpiQr && (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 14,
                      padding: 10,
                      border: "1px solid #cbd5e1",
                      borderRadius: 8,
                    }}
                  >
                    <QRCodeSVG value={upiUri} size={format === "thermal" ? 72 : 84} />
                    <div style={{ fontSize: 11.5, lineHeight: 1.5 }}>
                      <strong style={{ fontSize: 12.5 }}>Scan & Pay via UPI</strong>
                      <div className="mono">{state.bankDetails.upi_id}</div>
                      <div>
                        Bank: {state.bankDetails.bank_name} ({state.bankDetails.branch})
                      </div>
                      <div className="mono">
                        A/C: {state.bankDetails.account_number} | IFSC: {state.bankDetails.ifsc}
                      </div>
                    </div>
                  </div>
                )}

                {invoice.notes && (
                  <div>
                    <strong>Notes / Terms:</strong>
                    <div style={{ color: "#475569", marginTop: 2 }}>{invoice.notes}</div>
                  </div>
                )}
              </div>

              <div className="summary-box">
                <div className="summary-row">
                  <span>Taxable Amount</span>
                  <span>{formatInr(invoice.taxable_amount)}</span>
                </div>
                {isIntra ? (
                  <>
                    <div className="summary-row">
                      <span>CGST</span>
                      <span>{formatInr(invoice.cgst_amount)}</span>
                    </div>
                    <div className="summary-row">
                      <span>SGST</span>
                      <span>{formatInr(invoice.sgst_amount)}</span>
                    </div>
                  </>
                ) : (
                  <div className="summary-row">
                    <span>IGST</span>
                    <span>{formatInr(invoice.igst_amount)}</span>
                  </div>
                )}
                {invoice.round_off !== 0 && (
                  <div className="summary-row">
                    <span>Round Off</span>
                    <span>{formatInr(invoice.round_off)}</span>
                  </div>
                )}
                <div className="summary-row total">
                  <span>Grand Total</span>
                  <span>{formatInr(invoice.total_amount)}</span>
                </div>
                {(invoice.advance_applied ?? 0) > 0 && (
                  <>
                    <div className="summary-row" style={{ color: "#059669", fontWeight: 600 }}>
                      <span>Advance Adjusted</span>
                      <span>−{formatInr(invoice.advance_applied)}</span>
                    </div>
                    <div className="summary-row" style={{ fontWeight: 800 }}>
                      <span>Balance Due</span>
                      <span>{formatInr(balanceDue)}</span>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div
              style={{
                marginTop: 24,
                paddingTop: 10,
                borderTop: "1px dashed #cbd5e1",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-end",
                fontSize: 11.5,
                color: "#475569",
                gap: 12,
                flexWrap: "wrap",
              }}
            >
              <div>
                <div>Computer-generated GST document</div>
                {state.invoiceExtras[invoice.id]?.is_rcm && (
                  <div style={{ color: "#b45309", fontWeight: 700, marginTop: 2 }}>
                    Tax payable on Reverse Charge basis by recipient.
                  </div>
                )}
              </div>
              <div style={{ textAlign: "right" }}>
                {(state.invoiceBranding.stampDataUrl || state.invoiceBranding.signatureDataUrl) && (
                  <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "flex-end", gap: 10, marginBottom: 4 }}>
                    {state.invoiceBranding.stampDataUrl && (
                      <img
                        src={state.invoiceBranding.stampDataUrl}
                        alt="Company Stamp"
                        style={{ maxHeight: 54, objectFit: "contain", opacity: 0.9 }}
                      />
                    )}
                    {state.invoiceBranding.signatureDataUrl && (
                      <img
                        src={state.invoiceBranding.signatureDataUrl}
                        alt="Authorised Signature"
                        style={{ maxHeight: 42, objectFit: "contain" }}
                      />
                    )}
                  </div>
                )}
                <strong>For {state.company.legal_name}</strong>
                <div>(Authorised Signatory)</div>
              </div>
            </div>
          </div>
          );
          })}
        </div>

        <div className="modal-footer no-print" style={{ flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginRight: "auto", flexWrap: "wrap" }}>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-muted)" }}>
              Delivery:
            </label>
            <select
              className="select"
              style={{ width: 145, padding: "5px 8px", fontSize: 12.5 }}
              value={invoice.delivery_status}
              onChange={(e) =>
                onUpdateDeliveryStatus(invoice.id, e.target.value as Invoice["delivery_status"])
              }
            >
              <option value="not_delivered">Not Delivered</option>
              <option value="part_delivered">Part Delivered</option>
              <option value="delivered">Delivered</option>
            </select>
            {invoice.status !== "cancelled" && onEditInvoice && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  onEditInvoice(invoice);
                  onClose();
                }}
              >
                <Pencil size={13} /> Edit
              </button>
            )}
            {canCancel && invoice.doc_type === "tax_invoice" && invoice.status === "finalized" && onIssueCreditNote && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  onIssueCreditNote(invoice);
                  onClose();
                }}
              >
                Credit Note
              </button>
            )}
            {canCancel && invoice.status === "finalized" && onCancelInvoice && (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() =>
                  setConfirmDialog({
                    title: `Cancel ${invoice.invoice_number}?`,
                    message:
                      "This marks the finalized GST document as Cancelled and queues the update for cloud sync. Prefer issuing a Credit Note for GST returns.",
                    confirmLabel: "Yes, Cancel",
                    tone: "danger",
                    onConfirm: () => {
                      onCancelInvoice(invoice.id);
                      onClose();
                    },
                  })
                }
              >
                Cancel
              </button>
            )}
          </div>
          <button type="button" className="btn btn-sm" onClick={() => setShowShippingLabel(true)}>
            <Printer size={14} /> Shipping Label
          </button>
          <a className="btn btn-sm" href={whatsappUrl} target="_blank" rel="noreferrer" style={{ textDecoration: "none" }}>
            <MessageCircle size={14} /> WhatsApp
          </a>
          <a className="btn btn-sm" href={mailtoUrl} style={{ textDecoration: "none" }}>
            <Mail size={14} /> Email
          </a>
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>
            <Printer size={15} /> Print / PDF
          </button>
        </div>
      </div>
      {showShippingLabel && (
        <div className="modal-backdrop" onClick={() => setShowShippingLabel(false)}>
          <div className="modal" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header no-print">
              <h3>Parcel / Courier Shipping Label</h3>
              <button type="button" className="btn btn-sm" onClick={() => setShowShippingLabel(false)}><X size={15} /></button>
            </div>
            <div className="modal-body">
              <div className="invoice-paper" style={{ border: "2px solid #0f172a", padding: 18 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "2px solid #0f172a", paddingBottom: 8, marginBottom: 12 }}>
                  <strong style={{ fontSize: 16, letterSpacing: "0.04em" }}>PARCEL / DISPATCH</strong>
                  <span style={{ fontSize: 12 }}>
                    <strong>Bill No: </strong>
                    <span className="mono" style={{ fontWeight: 700 }}>{invoice.invoice_number}</span>
                  </span>
                </div>
                <div style={{ marginBottom: 14 }}>
                  <div style={{ fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", color: "#64748b" }}>Deliver To:</div>
                  <div style={{ fontSize: 17, fontWeight: 800, marginTop: 2 }}>{customer?.name ?? "Customer"}</div>
                  {customer?.billing_address && <div style={{ fontSize: 13.5, marginTop: 3, lineHeight: 1.45 }}>{customer.billing_address}</div>}
                  {customer?.phone && <div style={{ fontSize: 13.5, fontWeight: 700, marginTop: 4 }}>Ph: {customer.phone}</div>}
                  <div style={{ fontSize: 12, marginTop: 3 }}>State: {invoice.place_of_supply} — {getStateName(invoice.place_of_supply)}</div>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", borderTop: "1px dashed #64748b", paddingTop: 10 }}>
                  <div style={{ fontSize: 11.5, lineHeight: 1.45 }}>
                    <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", color: "#64748b" }}>From:</div>
                    <strong>{state.company.legal_name}</strong>
                    <div>{state.company.phone ?? ""}</div>
                    {state.invoiceExtras[invoice.id]?.transport_name && (
                      <div style={{ marginTop: 4 }}><strong>Via:</strong> {state.invoiceExtras[invoice.id]?.transport_name}</div>
                    )}
                    {state.invoiceExtras[invoice.id]?.vehicle_no && (
                      <div className="mono"><strong>Vehicle:</strong> {state.invoiceExtras[invoice.id]?.vehicle_no}</div>
                    )}
                  </div>
                  <QRCodeSVG value={`${invoice.invoice_number} | ${customer?.name ?? ""} | ${formatInr(invoice.total_amount)}`} size={68} />
                </div>
              </div>
            </div>
            <div className="modal-footer no-print">
              <button type="button" className="btn" onClick={() => setShowShippingLabel(false)}>Close</button>
              <button type="button" className="btn btn-primary" onClick={() => window.print()}><Printer size={15} /> Print Label</button>
            </div>
          </div>
        </div>
      )}

      {confirmDialog && (
        <ConfirmDialog
          dialog={confirmDialog}
          onClose={() => setConfirmDialog(null)}
        />
      )}
    </div>
  );
}

interface InvoiceBulkPrintModalProps {
  invoices: Invoice[];
  state: LocalState;
  onClose: () => void;
}

export function InvoiceBulkPrintModal({ invoices, state, onClose }: InvoiceBulkPrintModalProps) {
  const [copyKey, setCopyKey] = useState<Exclude<GstCopyMode, "all3">>("original");
  const branding = state.invoiceBranding;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header no-print">
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <h3>Bulk Print — {invoices.length} Document(s)</h3>
            <div className="tabs" style={{ padding: 3 }}>
              {(["original", "duplicate", "triplicate"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  className={`tab ${copyKey === k ? "active" : ""}`}
                  style={{ padding: "4px 10px", fontSize: 12, textTransform: "capitalize" }}
                  onClick={() => setCopyKey(k)}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            <X size={15} />
          </button>
        </div>
        <div className="modal-body" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {invoices.map((inv, invIdx) => {
            const customer = state.customers.find((c) => c.id === inv.customer_id);
            const isIntra = inv.place_of_supply === state.company.state_code;
            const title = getDocTitle(inv, state);
            const isProf = Boolean(state.invoiceExtras[inv.id]?.is_proforma);
            return (
              <div
                key={inv.id}
                className={`invoice-paper theme-${branding.theme} ${invIdx < invoices.length - 1 ? "print-page-break" : ""}`}
                style={{ "--inv-accent": branding.accentColor } as React.CSSProperties}
              >
                <div className="invoice-paper-head">
                  <div>
                    <h2>{state.company.legal_name}</h2>
                    <div style={{ fontSize: 12, color: "#334155" }}>{state.company.address}</div>
                    <div style={{ fontSize: 12, marginTop: 2 }}>
                      <strong>GSTIN:</strong> {state.company.gstin ?? "Unregistered"} | <strong>State:</strong> {state.company.state_code}
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontWeight: 800, fontSize: 15 }}>{title}</div>
                    {!isProf && (
                      <div style={{ fontSize: 10, fontWeight: 700, color: "#475569" }}>({COPY_LABELS[copyKey]})</div>
                    )}
                    <div className="mono" style={{ fontWeight: 700, marginTop: 3 }}>{inv.invoice_number}</div>
                    <div style={{ fontSize: 12 }}>Date: {formatDate(inv.invoice_date)}</div>
                  </div>
                </div>
                <div className="invoice-meta-grid">
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b" }}>BILL TO</div>
                    <strong>{customer?.name ?? "Customer"}</strong>
                    {customer?.billing_address && <div style={{ fontSize: 12 }}>{customer.billing_address}</div>}
                    <div style={{ fontSize: 12 }}>GSTIN: {inv.customer_gstin_snapshot ?? "Unregistered"}</div>
                  </div>
                  <div style={{ fontSize: 12 }}>
                    <div><strong>Place of Supply:</strong> {inv.place_of_supply} — {getStateName(inv.place_of_supply)}</div>
                    <div><strong>Tax:</strong> {isIntra ? "CGST + SGST" : "IGST"}</div>
                    <div><strong>Status:</strong> {inv.status.toUpperCase()}</div>
                  </div>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Description</th>
                        <th>HSN</th>
                        <th className="num">Qty</th>
                        <th className="num">Rate</th>
                        <th className="num">Taxable</th>
                        <th className="num">GST %</th>
                        <th className="num">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {inv.items.map((item, idx) => (
                        <tr key={item.id}>
                          <td>{idx + 1}</td>
                          <td>{item.description}</td>
                          <td className="mono">{item.hsn_sac_code}</td>
                          <td className="num">{item.quantity} {item.unit}</td>
                          <td className="num">{formatInr(item.unit_price)}</td>
                          <td className="num">{formatInr(item.taxable_amount)}</td>
                          <td className="num">{item.gst_rate_percent}%</td>
                          <td className="num"><strong>{formatInr(item.line_total)}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginTop: 12 }}>
                  <div style={{ fontSize: 11.5 }}>
                    <strong>Amount in words:</strong> {amountInWordsInr(inv.total_amount)}
                  </div>
                  <div className="summary-box" style={{ minWidth: 230 }}>
                    <div className="summary-row"><span>Taxable</span><span>{formatInr(inv.taxable_amount)}</span></div>
                    {isIntra ? (
                      <>
                        <div className="summary-row"><span>CGST</span><span>{formatInr(inv.cgst_amount)}</span></div>
                        <div className="summary-row"><span>SGST</span><span>{formatInr(inv.sgst_amount)}</span></div>
                      </>
                    ) : (
                      <div className="summary-row"><span>IGST</span><span>{formatInr(inv.igst_amount)}</span></div>
                    )}
                    <div className="summary-row total"><span>Grand Total</span><span>{formatInr(inv.total_amount)}</span></div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <div className="modal-footer no-print">
          <button type="button" className="btn" onClick={onClose}>Close</button>
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>
            <Printer size={15} /> Print All ({invoices.length})
          </button>
        </div>
      </div>
    </div>
  );
}
