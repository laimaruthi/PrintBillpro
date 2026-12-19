export interface EInvoiceInput {
  sellerGstin: string;
  sellerLegalName: string;
  sellerStateCode: string;
  buyerGstin: string;
  buyerLegalName: string;
  buyerStateCode: string;
  invoiceNumber: string;
  invoiceDateIso: string;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalAmount: number;
  items: readonly {
    description: string;
    hsnSacCode: string;
    quantity: number;
    unit: string;
    unitPrice: number;
    taxableAmount: number;
    gstRatePercent: number;
    cgstAmount: number;
    sgstAmount: number;
    igstAmount: number;
    lineTotal: number;
  }[];
}

function toNicDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "01/04/2026";
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(
    2,
    "0",
  )}/${d.getUTCFullYear()}`;
}

/**
 * Generates an India NIC GST E-Invoice v1.1 JSON payload ready to submit
 * through any authorized GSP provider (ClearTax, Masters India, WhiteBooks).
 */
export function buildEInvoiceJson(input: EInvoiceInput) {
  return {
    Version: "1.1",
    TranDtls: { TaxSch: "GST", SupTyp: "B2B", RegRev: "N", IgstOnIntra: "N" },
    DocDtls: {
      Typ: "INV",
      No: input.invoiceNumber,
      Dt: toNicDate(input.invoiceDateIso),
    },
    SellerDtls: {
      Gstin: input.sellerGstin,
      LglNm: input.sellerLegalName,
      Stcd: input.sellerStateCode,
    },
    BuyerDtls: {
      Gstin: input.buyerGstin,
      LglNm: input.buyerLegalName,
      Pos: input.buyerStateCode,
      Stcd: input.buyerStateCode,
    },
    ItemList: input.items.map((item, idx) => ({
      SlNo: String(idx + 1),
      PrdDesc: item.description,
      IsServc: item.hsnSacCode.startsWith("99") ? "Y" : "N",
      HsnCd: item.hsnSacCode,
      Qty: item.quantity,
      Unit: item.unit,
      UnitPrice: item.unitPrice,
      TotAmt: item.taxableAmount,
      AssAmt: item.taxableAmount,
      GstRt: item.gstRatePercent,
      CgstAmt: item.cgstAmount,
      SgstAmt: item.sgstAmount,
      IgstAmt: item.igstAmount,
      TotItemVal: item.lineTotal,
    })),
    ValDtls: {
      AssVal: input.taxableAmount,
      CgstVal: input.cgstAmount,
      SgstVal: input.sgstAmount,
      IgstVal: input.igstAmount,
      TotInvVal: input.totalAmount,
    },
  };
}

export interface EWayBillInput {
  fromGstin: string;
  fromTrdName: string;
  fromStateCode: number;
  toGstin: string;
  toTrdName: string;
  toStateCode: number;
  docNo: string;
  docDateIso: string;
  totalValue: number;
  cgstValue: number;
  sgstValue: number;
  igstValue: number;
  transDistanceKm?: number;
  vehicleNo?: string;
  items: readonly {
    productName: string;
    hsnCode: string;
    quantity: number;
    qtyUnit: string;
    taxableAmount: number;
    gstRatePercent: number;
  }[];
}

/**
 * Generates an India GST E-Way Bill JSON payload ready for upload or
 * GSP submission (required for goods movement above threshold, e.g. ₹50,000).
 */
export function buildEWayBillJson(input: EWayBillInput) {
  return {
    version: "1.0.0421",
    billLists: [
      {
        supplyType: "O",
        subSupplyType: "1",
        docType: "INV",
        docNo: input.docNo,
        docDate: toNicDate(input.docDateIso),
        fromGstin: input.fromGstin,
        fromTrdName: input.fromTrdName,
        fromStateCode: input.fromStateCode,
        toGstin: input.toGstin || "URP",
        toTrdName: input.toTrdName,
        toStateCode: input.toStateCode,
        totalValue: input.totalValue,
        cgstValue: input.cgstValue,
        sgstValue: input.sgstValue,
        igstValue: input.igstValue,
        totInvValue: input.totalValue + input.cgstValue + input.sgstValue + input.igstValue,
        transMode: "1",
        transDistance: String(input.transDistanceKm ?? 25),
        vehicleNo: input.vehicleNo ?? "",
        itemList: input.items.map((item) => ({
          productName: item.productName,
          hsnCode: Number(item.hsnCode.replace(/\D/g, "")) || 4911,
          quantity: item.quantity,
          qtyUnit: item.qtyUnit,
          taxableAmount: item.taxableAmount,
          sgstRate: input.igstValue > 0 ? 0 : item.gstRatePercent / 2,
          cgstRate: input.igstValue > 0 ? 0 : item.gstRatePercent / 2,
          igstRate: input.igstValue > 0 ? item.gstRatePercent : 0,
        })),
      },
    ],
  };
}
