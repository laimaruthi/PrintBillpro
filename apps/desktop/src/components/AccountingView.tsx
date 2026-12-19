import { useMemo, useState } from "react";
import {
  amountInWordsInr,
  buildEInvoiceJson,
  buildEWayBillJson,
  buildGstr1Table13Summary,
  buildHsnSummary,
  buildTallyXml,
  calculateTds,
  computeBalanceSheet,
  computeProfitAndLoss,
  computeTrialBalance,
  DEFAULT_CHART_OF_ACCOUNTS,
  isValidGstin,
  TDS_SECTIONS,
  validateBalancedEntry,
  type GstLineResult,
  type JournalEntry,
  type TdsSection,
  type VoucherType,
} from "@press-billing/core";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Download,
  FileCode,
  FileSpreadsheet,
  Landmark,
  Pencil,
  Plus,
  Printer,
  Trash2,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { ConfirmDialog, type ConfirmDialogData } from "./ConfirmDialog";
import { LiveAttendancePanel } from "./LiveAttendancePanel";
import { downloadCsv } from "../store/csv";
import { formatDate, formatInr, newUuid } from "../store/format";
import { getNextNumberFromState } from "../store/numbering";
import { tr } from "../store/i18n";
import type {
  AttendanceRecord,
  LocalState,
  PayrollEmployee,
  PayrollRun,
  StaffAdvanceRecord,
  StaffSalaryPayment,
} from "../store/types";
import type { Payment } from "@press-billing/schema";

interface AccountingViewProps {
  state: LocalState;
  standaloneStaffMode?: boolean;
  onAddVoucher: (voucher: JournalEntry) => void;
  onToggleReconciled: (voucherId: string) => void;
  onRunPayroll: (run: PayrollRun, voucher: JournalEntry) => void;
  onUpdateAttendance: (key: string, record: AttendanceRecord) => void;
  onAddEmployee: (emp: PayrollEmployee) => void;
  onUpdateEmployee: (emp: PayrollEmployee) => void;
  onDeleteEmployee: (empId: string) => void;
  onAddStaffAdvance: (adv: StaffAdvanceRecord) => void;
  onUpdateStaffAdvance: (adv: StaffAdvanceRecord) => void;
  onDeleteStaffAdvance: (advId: string) => void;
  onRecordStaffSalaryPayment: (sal: StaffSalaryPayment, voucher: JournalEntry) => void;
  onUpdateStaffSalaryPayment: (sal: StaffSalaryPayment, voucher: JournalEntry) => void;
  onDeleteStaffSalaryPayment: (salId: string) => void;
}

type AcctTab = "trial" | "daybook" | "statements" | "vouchers" | "recon" | "payroll" | "staff" | "taxdocs" | "gstr9" | "tally";

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function AccountingView({
  state,
  standaloneStaffMode = false,
  onAddVoucher,
  onToggleReconciled,
  onRunPayroll,
  onUpdateAttendance,
  onAddEmployee,
  onUpdateEmployee,
  onDeleteEmployee,
  onAddStaffAdvance,
  onUpdateStaffAdvance,
  onDeleteStaffAdvance,
  onRecordStaffSalaryPayment,
  onUpdateStaffSalaryPayment,
  onDeleteStaffSalaryPayment,
}: AccountingViewProps) {
  const [tab, setTab] = useState<AcctTab>(standaloneStaffMode ? "staff" : "trial");

  // Manual Voucher form
  const [vchType, setVchType] = useState<VoucherType>("contra");
  const [vchNarration, setVchNarration] = useState("Cash deposited to Bank");
  const [debitCode, setDebitCode] = useState("1002");
  const [creditCode, setCreditCode] = useState("1001");
  const [vchAmount, setVchAmount] = useState("5000");

  // Bank recon
  const [statementClosing, setStatementClosing] = useState("150000");

  // TDS quick calculator
  const [tdsGross, setTdsGross] = useState("25000");
  const [tdsSection, setTdsSection] = useState<TdsSection>("194J");
  const [payslipEmp, setPayslipEmp] = useState<PayrollEmployee | null>(null);
  const [payrollSubTab, setPayrollSubTab] = useState<"attendance" | "live" | "employees" | "advances" | "history">("attendance");
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogData | null>(null);
  const [statementEmp, setStatementEmp] = useState<PayrollEmployee | null>(null);
  const [historyFilterEmpId, setHistoryFilterEmpId] = useState("");

  // Employee modal state
  const [showEmpModal, setShowEmpModal] = useState(false);
  const [editingEmp, setEditingEmp] = useState<PayrollEmployee | null>(null);
  const [empName, setEmpName] = useState("");
  const [empDesig, setEmpDesig] = useState("");
  const [empPhone, setEmpPhone] = useState("");
  const [empJoinDate, setEmpJoinDate] = useState("");
  const [empBasic, setEmpBasic] = useState("18000");
  const [empAllow, setEmpAllow] = useState("2000");
  const [empPfEnabled, setEmpPfEnabled] = useState(false);
  const [empPf, setEmpPf] = useState("12");
  const [empTds, setEmpTds] = useState("");
  const [empBankAcct, setEmpBankAcct] = useState("");
  const [empIfsc, setEmpIfsc] = useState("");
  const [empUpi, setEmpUpi] = useState("");
  const [empOpeningAdv, setEmpOpeningAdv] = useState("0");
  const [empBranchId, setEmpBranchId] = useState(state.branches[0]?.id ?? "");
  const [empBioCode, setEmpBioCode] = useState("");
  const [empNotes, setEmpNotes] = useState("");

  // Advance modal state
  const [showAdvModal, setShowAdvModal] = useState(false);
  const [editingAdv, setEditingAdv] = useState<StaffAdvanceRecord | null>(null);
  const [advEmpId, setAdvEmpId] = useState(state.employees[0]?.id ?? "");
  const [advDate, setAdvDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [advAmount, setAdvAmount] = useState("");
  const [advMode, setAdvMode] = useState<Payment["mode"]>("upi");
  const [advRef, setAdvRef] = useState("");
  const [advNotes, setAdvNotes] = useState("");

  // Individual salary pay modal state
  const [paySalaryEmp, setPaySalaryEmp] = useState<PayrollEmployee | null>(null);
  const [editingSalaryPayment, setEditingSalaryPayment] = useState<StaffSalaryPayment | null>(null);
  const [paySalDate, setPaySalDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [paySalMode, setPaySalMode] = useState<Payment["mode"]>("bank_transfer");
  const [paySalAdvDeduct, setPaySalAdvDeduct] = useState("0");
  const [paySalApplyPf, setPaySalApplyPf] = useState(false);
  const [paySalRef, setPaySalRef] = useState("");
  const [paySalNotes, setPaySalNotes] = useState("");

  const [attendanceMonth, setAttendanceMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [gstr9Fy, setGstr9Fy] = useState(() => {
    const d = new Date();
    const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
    return `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
  });
  const [taxFrom, setTaxFrom] = useState("");
  const [taxTo, setTaxTo] = useState("");
  const [showGstr3bPrint, setShowGstr3bPrint] = useState(false);
  const [bookFilter, setBookFilter] = useState<"all" | "cash" | "bank">("all");
  const [bookFrom, setBookFrom] = useState("");
  const [bookTo, setBookTo] = useState("");

  // Auto-generate balanced double-entry journal entries from all business docs + manual vouchers
  const allEntries = useMemo<JournalEntry[]>(() => {
    const generated: JournalEntry[] = [];

    for (const inv of state.invoices) {
      if (inv.is_deleted || inv.status !== "finalized" || inv.doc_type === "delivery_challan") continue;
      const isCreditNote = inv.doc_type === "credit_note";
      const lines = isCreditNote
        ? [
            { accountCode: "4099", accountName: "Sales Returns / Credit Notes", debit: inv.taxable_amount, credit: 0 },
            ...(inv.cgst_amount > 0 ? [{ accountCode: "2201", accountName: "Output CGST Payable", debit: inv.cgst_amount, credit: 0 }] : []),
            ...(inv.sgst_amount > 0 ? [{ accountCode: "2202", accountName: "Output SGST Payable", debit: inv.sgst_amount, credit: 0 }] : []),
            ...(inv.igst_amount > 0 ? [{ accountCode: "2203", accountName: "Output IGST Payable", debit: inv.igst_amount, credit: 0 }] : []),
            { accountCode: "1100", accountName: "Accounts Receivable (Sundry Debtors)", debit: 0, credit: inv.total_amount },
          ]
        : [
            { accountCode: "1100", accountName: "Accounts Receivable (Sundry Debtors)", debit: inv.total_amount, credit: 0 },
            { accountCode: "4001", accountName: "Printing & Job Sales", debit: 0, credit: inv.taxable_amount },
            ...(inv.cgst_amount > 0 ? [{ accountCode: "2201", accountName: "Output CGST Payable", debit: 0, credit: inv.cgst_amount }] : []),
            ...(inv.sgst_amount > 0 ? [{ accountCode: "2202", accountName: "Output SGST Payable", debit: 0, credit: inv.sgst_amount }] : []),
            ...(inv.igst_amount > 0 ? [{ accountCode: "2203", accountName: "Output IGST Payable", debit: 0, credit: inv.igst_amount }] : []),
          ];
      // Adjust tiny round-off paise against Sales so every entry strictly balances
      const check = validateBalancedEntry(lines);
      if (Math.abs(check.difference) >= 0.01 && Math.abs(check.difference) <= 1.0) {
        const salesLine = lines.find((l) => l.accountCode === "4001" || l.accountCode === "4099");
        if (salesLine) {
          if (salesLine.credit > 0) salesLine.credit = Math.round((salesLine.credit + check.difference) * 100) / 100;
          else salesLine.debit = Math.round((salesLine.debit - check.difference) * 100) / 100;
        }
      }
      generated.push({
        id: inv.id,
        voucherType: "sales",
        voucherNumber: inv.invoice_number,
        date: inv.invoice_date,
        narration: `${inv.doc_type.replace("_", " ").toUpperCase()} ${inv.invoice_number}`,
        lines,
      });
    }

    for (const exp of state.expenses) {
      const cashOrBank = exp.mode === "cash" ? { code: "1001", name: "Cash in Hand" } : { code: "1002", name: "Bank Account" };
      const expAcct =
        exp.category === "paper_purchase"
          ? { code: "5001", name: "Paper & Raw Material Purchase" }
          : exp.category === "ink_plates"
            ? { code: "5002", name: "Ink & CTP Plates" }
            : exp.category === "outsource_finishing"
              ? { code: "5003", name: "Outsource Finishing & Binding" }
              : exp.category === "electricity"
                ? { code: "5004", name: "Electricity & Utilities" }
                : exp.category === "maintenance"
                  ? { code: "5005", name: "Machine Maintenance" }
                  : { code: "5099", name: "Other Operating Expenses" };

      generated.push({
        id: exp.id,
        voucherType: "purchase",
        voucherNumber: exp.bill_no,
        date: exp.date,
        narration: `${exp.vendor_name} — ${exp.notes || exp.category}`,
        lines: [
          { accountCode: expAcct.code, accountName: expAcct.name, debit: exp.taxable_amount, credit: 0 },
          ...(exp.cgst_amount > 0 ? [{ accountCode: "1201", accountName: "Input CGST (ITC)", debit: exp.cgst_amount, credit: 0 }] : []),
          ...(exp.sgst_amount > 0 ? [{ accountCode: "1202", accountName: "Input SGST (ITC)", debit: exp.sgst_amount, credit: 0 }] : []),
          ...(exp.igst_amount > 0 ? [{ accountCode: "1203", accountName: "Input IGST (ITC)", debit: exp.igst_amount, credit: 0 }] : []),
          { accountCode: cashOrBank.code, accountName: cashOrBank.name, debit: 0, credit: exp.amount },
        ],
      });
    }

    for (const p of state.payments) {
      if (p.is_deleted) continue;
      const cashOrBank = p.mode === "cash" ? { code: "1001", name: "Cash in Hand" } : { code: "1002", name: "Bank Account" };
      generated.push({
        id: p.id,
        voucherType: "receipt",
        voucherNumber: p.reference_no ?? p.id.slice(0, 8),
        date: p.payment_date,
        narration: `${p.payment_kind === "advance" ? "Customer Advance" : "Receipt"} (${p.mode.toUpperCase()})`,
        lines: [
          { accountCode: cashOrBank.code, accountName: cashOrBank.name, debit: p.amount, credit: 0 },
          { accountCode: "1100", accountName: "Accounts Receivable (Sundry Debtors)", debit: 0, credit: p.amount },
        ],
      });
    }

    return [...state.vouchers, ...generated].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    );
  }, [state.invoices, state.expenses, state.payments, state.vouchers]);

  const tb = useMemo(() => computeTrialBalance(allEntries), [allEntries]);
  const pl = useMemo(() => computeProfitAndLoss(tb), [tb]);
  const bs = useMemo(() => computeBalanceSheet(tb), [tb]);

  // Input ITC vs Output GST
  const outputGst = state.invoices
    .filter((i) => !i.is_deleted && i.status === "finalized" && i.doc_type !== "delivery_challan")
    .reduce((s, i) => s + (i.doc_type === "credit_note" ? -1 : 1) * (i.cgst_amount + i.sgst_amount + i.igst_amount), 0);
  const inputItc = state.expenses.reduce(
    (s, e) => s + e.cgst_amount + e.sgst_amount + e.igst_amount,
    0,
  );
  const netGstPayable = Math.round((outputGst - inputItc) * 100) / 100;

  // Bank entries for Reconciliation
  const bankEntries = allEntries.filter((e) => e.lines.some((l) => l.accountCode === "1002"));
  const bankBookBalance = tb.rows.find((r) => r.accountCode === "1002")?.netDebit ?? 0;
  const clearedBalance = bankEntries
    .filter((e) => state.reconciledVoucherIds.includes(e.id))
    .reduce((sum, e) => {
      const bankLine = e.lines.find((l) => l.accountCode === "1002");
      return sum + (bankLine ? bankLine.debit - bankLine.credit : 0);
    }, 0);
  const stmtDiff = Math.round(((Number(statementClosing) || 0) - bankBookBalance) * 100) / 100;

  const tdsPreview = calculateTds(Number(tdsGross) || 0, tdsSection);

  function handlePostVoucher(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(vchAmount);
    if (!Number.isFinite(amt) || amt <= 0 || debitCode === creditCode) return;
    const drAcct = DEFAULT_CHART_OF_ACCOUNTS.find((a) => a.code === debitCode)!;
    const crAcct = DEFAULT_CHART_OF_ACCOUNTS.find((a) => a.code === creditCode)!;
    onAddVoucher({
      id: newUuid(),
      voucherType: vchType,
      voucherNumber: getNextNumberFromState(state, "voucher"),
      date: new Date().toISOString(),
      narration: vchNarration.trim() || `${vchType} entry`,
      lines: [
        { accountCode: drAcct.code, accountName: drAcct.name, debit: amt, credit: 0 },
        { accountCode: crAcct.code, accountName: crAcct.name, debit: 0, credit: amt },
      ],
    });
    setVchAmount("");
  }

  function getEmpAdvanceStats(empId: string) {
    const emp = state.employees.find((e) => e.id === empId);
    const opening = emp?.opening_advance ?? 0;
    const given = state.staffAdvances
      .filter((a) => a.employee_id === empId)
      .reduce((s, a) => s + a.amount, 0);
    const recovered = state.staffSalaryPayments
      .filter((p) => p.employee_id === empId)
      .reduce((s, p) => s + p.advance_deducted, 0);
    const totalSalaryPaid = state.staffSalaryPayments
      .filter((p) => p.employee_id === empId)
      .reduce((s, p) => s + p.net_paid, 0);
    return {
      opening,
      given,
      recovered,
      pending: Math.max(0, opening + given - recovered),
      totalSalaryPaid,
    };
  }

  function openAddEmployeeModal() {
    setEditingEmp(null);
    setEmpName("");
    setEmpDesig("");
    setEmpPhone("");
    setEmpJoinDate(new Date().toISOString().slice(0, 10));
    setEmpBasic("18000");
    setEmpAllow("2000");
    setEmpPfEnabled(false);
    setEmpPf("12");
    setEmpTds("");
    setEmpBankAcct("");
    setEmpIfsc("");
    setEmpUpi("");
    setEmpOpeningAdv("0");
    setEmpBranchId(state.branches[0]?.id ?? "");
    setEmpBioCode(`E${String(state.employees.length + 1).padStart(2, "0")}`);
    setEmpNotes("");
    setShowEmpModal(true);
  }

  function openEditEmployeeModal(emp: PayrollEmployee) {
    setEditingEmp(emp);
    setEmpName(emp.name);
    setEmpDesig(emp.designation);
    setEmpPhone(emp.phone ?? "");
    setEmpJoinDate(emp.joining_date ?? "");
    setEmpBasic(String(emp.monthly_basic));
    setEmpAllow(String(emp.monthly_allowance));
    setEmpPfEnabled(emp.pf_percent > 0);
    setEmpPf(emp.pf_percent > 0 ? String(emp.pf_percent) : "12");
    setEmpTds(emp.tds_section ?? "");
    setEmpBankAcct(emp.bank_account ?? "");
    setEmpIfsc(emp.ifsc ?? "");
    setEmpUpi(emp.upi_id ?? "");
    setEmpOpeningAdv(String(emp.opening_advance ?? 0));
    setEmpBranchId(emp.branch_id ?? state.branches[0]?.id ?? "");
    setEmpBioCode(emp.biometric_code ?? "");
    setEmpNotes(emp.notes ?? "");
    setShowEmpModal(true);
  }

  function handleSaveEmployeeForm(e: React.FormEvent) {
    e.preventDefault();
    if (!empName.trim() || !empDesig.trim()) return;
    const payload: PayrollEmployee = {
      id: editingEmp?.id ?? newUuid(),
      name: empName.trim(),
      designation: empDesig.trim(),
      monthly_basic: Math.max(0, Number(empBasic) || 0),
      monthly_allowance: Math.max(0, Number(empAllow) || 0),
      pf_percent: empPfEnabled ? Math.max(0, Math.min(100, Number(empPf) || 12)) : 0,
      tds_section: (empTds as TdsSection) || null,
      phone: empPhone.trim() || null,
      joining_date: empJoinDate || null,
      bank_account: empBankAcct.trim() || null,
      ifsc: empIfsc.trim().toUpperCase() || null,
      upi_id: empUpi.trim() || null,
      opening_advance: Math.max(0, Number(empOpeningAdv) || 0),
      branch_id: empBranchId || null,
      biometric_code: empBioCode.trim().toUpperCase() || null,
      is_active: editingEmp?.is_active ?? true,
      notes: empNotes.trim(),
    };
    if (editingEmp) onUpdateEmployee(payload);
    else onAddEmployee(payload);
    setShowEmpModal(false);
    setEditingEmp(null);
  }

  function openGiveAdvanceModal(empId?: string) {
    setEditingAdv(null);
    setAdvEmpId(empId || state.employees[0]?.id || "");
    setAdvDate(new Date().toISOString().slice(0, 10));
    setAdvAmount("");
    setAdvMode("upi");
    setAdvRef("");
    setAdvNotes("");
    setShowAdvModal(true);
  }

  function openEditAdvanceModal(adv: StaffAdvanceRecord) {
    setEditingAdv(adv);
    setAdvEmpId(adv.employee_id);
    setAdvDate(adv.date.slice(0, 10));
    setAdvAmount(String(adv.amount));
    setAdvMode(adv.mode);
    setAdvRef(adv.reference_no);
    setAdvNotes(adv.notes);
    setShowAdvModal(true);
  }

  function handleSaveAdvanceForm(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(advAmount);
    if (!advEmpId || !Number.isFinite(amt) || amt <= 0) return;
    const payload: StaffAdvanceRecord = {
      id: editingAdv?.id ?? newUuid(),
      employee_id: advEmpId,
      date: advDate,
      amount: amt,
      mode: advMode,
      reference_no: advRef.trim() || `ADV-${String(state.staffAdvances.length + 1).padStart(3, "0")}`,
      notes: advNotes.trim(),
    };
    if (editingAdv) onUpdateStaffAdvance(payload);
    else onAddStaffAdvance(payload);
    setEditingAdv(null);
    setShowAdvModal(false);
  }

  function openPaySalaryModal(emp: PayrollEmployee) {
    const advStats = getEmpAdvanceStats(emp.id);
    const calc = calcEmployeePay(emp);
    setEditingSalaryPayment(null);
    setPaySalaryEmp(emp);
    setPaySalDate(new Date().toISOString().slice(0, 10));
    setPaySalMode("bank_transfer");
    setPaySalApplyPf(emp.pf_percent > 0);
    setPaySalAdvDeduct(String(Math.min(advStats.pending, Math.max(0, calc.net))));
    setPaySalRef("");
    setPaySalNotes(`Monthly salary ${attendanceMonth}`);
  }

  function openEditSalaryPaymentModal(sal: StaffSalaryPayment) {
    const emp = state.employees.find((e) => e.id === sal.employee_id);
    if (!emp) return;
    setEditingSalaryPayment(sal);
    setPaySalaryEmp(emp);
    setAttendanceMonth(sal.month_key);
    setPaySalDate(sal.pay_date.slice(0, 10));
    setPaySalMode(sal.mode);
    setPaySalApplyPf(sal.pf_amount > 0);
    setPaySalAdvDeduct(String(sal.advance_deducted));
    setPaySalRef(sal.reference_no);
    setPaySalNotes(sal.notes);
  }

  function handleSaveSalaryPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!paySalaryEmp) return;
    const baseCalc = calcEmployeePay(paySalaryEmp);
    const effectivePfPercent = paySalApplyPf ? (paySalaryEmp.pf_percent > 0 ? paySalaryEmp.pf_percent : 12) : 0;
    const calc = {
      ...baseCalc,
      pf: paySalApplyPf ? (paySalaryEmp.pf_percent > 0 ? baseCalc.pf : Math.round((paySalaryEmp.monthly_basic * 12) / 100)) : 0,
      net: 0,
    };
    calc.net = Math.max(0, Math.round((calc.gross - calc.pf - calc.tds) * 100) / 100);
    const advStats = getEmpAdvanceStats(paySalaryEmp.id);
    const maxAdv = advStats.pending + (editingSalaryPayment?.advance_deducted ?? 0);
    const advDed = Math.min(maxAdv, Math.max(0, Number(paySalAdvDeduct) || 0), calc.net);
    const finalNet = Math.max(0, Math.round((calc.net - advDed) * 100) / 100);
    const id = editingSalaryPayment?.id ?? newUuid();
    const sal: StaffSalaryPayment = {
      id,
      employee_id: paySalaryEmp.id,
      month_key: editingSalaryPayment?.month_key ?? attendanceMonth,
      pay_date: paySalDate,
      gross_amount: calc.gross,
      lop_deduction: calc.lopDeduction,
      ot_pay: calc.otPay,
      pf_amount: calc.pf,
      tds_amount: calc.tds,
      advance_deducted: advDed,
      net_paid: finalNet,
      mode: paySalMode,
      reference_no: paySalRef.trim() || `SAL-${attendanceMonth.replace("-", "")}-${paySalaryEmp.name.slice(0, 3).toUpperCase()}`,
      notes: [paySalNotes.trim(), paySalApplyPf ? `PF ${effectivePfPercent}%` : "No PF"].filter(Boolean).join(" • "),
    };
    const cashAcct = paySalMode === "cash" ? { code: "1001", name: "Cash in Hand" } : { code: "1002", name: "Bank Account" };
    const voucher: JournalEntry = {
      id,
      voucherType: "payroll",
      voucherNumber: sal.reference_no,
      date: new Date(paySalDate).toISOString(),
      narration: `Salary Paid — ${paySalaryEmp.name} (${sal.month_key})${advDed > 0 ? ` • Adv. Ded. ₹${advDed}` : ""}`,
      lines: [
        { accountCode: "5006", accountName: "Salaries & Wages", debit: calc.gross, credit: 0 },
        ...(finalNet > 0 ? [{ accountCode: cashAcct.code, accountName: cashAcct.name, debit: 0, credit: finalNet }] : []),
        ...(advDed > 0 ? [{ accountCode: "1300", accountName: "Staff Salary Advances", debit: 0, credit: advDed }] : []),
        ...(calc.pf > 0 ? [{ accountCode: "2310", accountName: "PF / Statutory Payable", debit: 0, credit: calc.pf }] : []),
        ...(calc.tds > 0 ? [{ accountCode: "2300", accountName: "TDS Payable", debit: 0, credit: calc.tds }] : []),
      ],
    };
    if (editingSalaryPayment) onUpdateStaffSalaryPayment(sal, voucher);
    else onRecordStaffSalaryPayment(sal, voucher);
    setEditingSalaryPayment(null);
    setPaySalaryEmp(null);
  }

  function getAttendance(empId: string): AttendanceRecord {
    return (
      state.attendanceRecords[`${attendanceMonth}_${empId}`] ?? {
        working_days: 26,
        present_days: 26,
        paid_leave: 0,
        lop_days: 0,
        permission_hours: 0,
        overtime_hours: 0,
      }
    );
  }

  function calcEmployeePay(emp: PayrollEmployee) {
    const att = getAttendance(emp.id);
    const workDays = Math.max(1, att.working_days || 26);
    const baseGross = emp.monthly_basic + emp.monthly_allowance;
    const perDay = baseGross / workDays;
    const otRate = perDay / 8;
    const lopDeduction = Math.round(perDay * Math.max(0, att.lop_days || 0));
    const permDeduction = Math.round(otRate * Math.max(0, att.permission_hours || 0));
    const otPay = Math.round(otRate * Math.max(0, att.overtime_hours || 0));
    const gross = Math.max(0, baseGross - lopDeduction - permDeduction + otPay);
    const pf = Math.round((Math.max(0, emp.monthly_basic - (emp.monthly_basic / workDays) * Math.max(0, att.lop_days || 0)) * emp.pf_percent) / 100);
    const tds = emp.tds_section ? calculateTds(gross, emp.tds_section).tdsAmount : 0;
    const net = Math.max(0, Math.round((gross - pf - tds) * 100) / 100);
    return { att, baseGross, lopDeduction, permDeduction, otPay, gross, pf, tds, net };
  }

  function handleRunMonthlyPayroll() {
    const computed = state.employees.map((e) => calcEmployeePay(e));
    const gross = computed.reduce((s, c) => s + c.gross, 0);
    const pf = computed.reduce((s, c) => s + c.pf, 0);
    const tds = computed.reduce((s, c) => s + c.tds, 0);
    const net = Math.round((gross - pf - tds) * 100) / 100;
    const now = new Date();
    const [yr, mo] = attendanceMonth.split("-").map(Number);
    const monthDate = new Date(yr || now.getFullYear(), (mo || now.getMonth() + 1) - 1, 1);
    const monthLabel = monthDate.toLocaleString("en-IN", { month: "short", year: "numeric" });
    const runId = newUuid();

    const voucher: JournalEntry = {
      id: runId,
      voucherType: "payroll",
      voucherNumber: `PAY-${attendanceMonth.replace("-", "")}`,
      date: now.toISOString(),
      narration: `Monthly Payroll Run — ${monthLabel} (${state.employees.length} staff, incl. LOP/OT adjustments)`,
      lines: [
        { accountCode: "5006", accountName: "Salaries & Wages", debit: gross, credit: 0 },
        { accountCode: "1002", accountName: "Bank Account", debit: 0, credit: net },
        ...(pf > 0 ? [{ accountCode: "2310", accountName: "PF / Statutory Payable", debit: 0, credit: pf }] : []),
        ...(tds > 0 ? [{ accountCode: "2300", accountName: "TDS Payable", debit: 0, credit: tds }] : []),
      ],
    };
    onRunPayroll(
      {
        id: runId,
        month_label: monthLabel,
        run_date: now.toISOString(),
        gross_total: gross,
        pf_total: pf,
        tds_total: tds,
        net_paid: net,
        employee_count: state.employees.length,
      },
      voucher,
    );
  }

  function handleExportTally() {
    const xml = buildTallyXml(state.company.legal_name, allEntries);
    downloadTextFile(
      `tally-export-${new Date().toISOString().slice(0, 10)}.xml`,
      xml,
      "application/xml",
    );
  }

  function handleExportEInvoice(invoiceId: string) {
    const inv = state.invoices.find((i) => i.id === invoiceId);
    if (!inv) return;
    const cust = state.customers.find((c) => c.id === inv.customer_id);
    const payload = buildEInvoiceJson({
      sellerGstin: state.company.gstin ?? "27AAPFU0939F1ZV",
      sellerLegalName: state.company.legal_name,
      sellerStateCode: state.company.state_code,
      buyerGstin: inv.customer_gstin_snapshot ?? "URP",
      buyerLegalName: cust?.name ?? "Customer",
      buyerStateCode: inv.place_of_supply,
      invoiceNumber: inv.invoice_number,
      invoiceDateIso: inv.invoice_date,
      taxableAmount: inv.taxable_amount,
      cgstAmount: inv.cgst_amount,
      sgstAmount: inv.sgst_amount,
      igstAmount: inv.igst_amount,
      totalAmount: inv.total_amount,
      items: inv.items.map((it) => ({
        description: it.description,
        hsnSacCode: it.hsn_sac_code,
        quantity: it.quantity,
        unit: it.unit,
        unitPrice: it.unit_price,
        taxableAmount: it.taxable_amount,
        gstRatePercent: it.gst_rate_percent,
        cgstAmount: it.cgst_amount,
        sgstAmount: it.sgst_amount,
        igstAmount: it.igst_amount,
        lineTotal: it.line_total,
      })),
    });
    downloadTextFile(
      `einvoice-${inv.invoice_number.replace(/\//g, "-")}.json`,
      JSON.stringify(payload, null, 2),
      "application/json",
    );
  }

  function handleExportEWayBill(invoiceId: string) {
    const inv = state.invoices.find((i) => i.id === invoiceId);
    if (!inv) return;
    const cust = state.customers.find((c) => c.id === inv.customer_id);
    const payload = buildEWayBillJson({
      fromGstin: state.company.gstin ?? "27AAPFU0939F1ZV",
      fromTrdName: state.company.legal_name,
      fromStateCode: Number(state.company.state_code) || 27,
      toGstin: inv.customer_gstin_snapshot ?? "URP",
      toTrdName: cust?.name ?? "Customer",
      toStateCode: Number(inv.place_of_supply) || 27,
      docNo: inv.invoice_number,
      docDateIso: inv.invoice_date,
      totalValue: inv.taxable_amount,
      cgstValue: inv.cgst_amount,
      sgstValue: inv.sgst_amount,
      igstValue: inv.igst_amount,
      items: inv.items.map((it) => ({
        productName: it.description,
        hsnCode: it.hsn_sac_code,
        quantity: it.quantity,
        qtyUnit: it.unit,
        taxableAmount: it.taxable_amount,
        gstRatePercent: it.gst_rate_percent,
      })),
    });
    downloadTextFile(
      `ewaybill-${inv.invoice_number.replace(/\//g, "-")}.json`,
      JSON.stringify(payload, null, 2),
      "application/json",
    );
  }

  // Tax Filing Period Filtered Records & Exports
  const taxInvoices = state.invoices.filter((i) => {
    if (i.is_deleted || i.status !== "finalized" || i.doc_type === "delivery_challan") return false;
    const d = i.invoice_date.slice(0, 10);
    if (taxFrom && d < taxFrom) return false;
    if (taxTo && d > taxTo) return false;
    return true;
  });
  const taxPurchases = state.expenses.filter((e) => {
    const d = e.date.slice(0, 10);
    if (taxFrom && d < taxFrom) return false;
    if (taxTo && d > taxTo) return false;
    return true;
  });
  const taxOutCgst = taxInvoices.reduce((s, i) => s + (i.doc_type === "credit_note" ? -1 : 1) * i.cgst_amount, 0);
  const taxOutSgst = taxInvoices.reduce((s, i) => s + (i.doc_type === "credit_note" ? -1 : 1) * i.sgst_amount, 0);
  const taxOutIgst = taxInvoices.reduce((s, i) => s + (i.doc_type === "credit_note" ? -1 : 1) * i.igst_amount, 0);
  const taxOutTaxable = taxInvoices.reduce((s, i) => s + (i.doc_type === "credit_note" ? -1 : 1) * i.taxable_amount, 0);
  const taxInCgst = taxPurchases.reduce((s, e) => s + e.cgst_amount, 0);
  const taxInSgst = taxPurchases.reduce((s, e) => s + e.sgst_amount, 0);
  const taxInIgst = taxPurchases.reduce((s, e) => s + e.igst_amount, 0);
  const taxInTotal = taxInCgst + taxInSgst + taxInIgst;
  const taxOutTotal = taxOutCgst + taxOutSgst + taxOutIgst;
  const taxNetPayable = Math.max(0, Math.round((taxOutTotal - taxInTotal) * 100) / 100);

  const taxLines: GstLineResult[] = taxInvoices.flatMap((inv) =>
    inv.items.map((it) => ({
      hsnSacCode: it.hsn_sac_code,
      unit: it.unit,
      quantity: it.quantity,
      grossAmount: it.taxable_amount + it.discount_amount,
      discountAmount: it.discount_amount,
      taxableAmount: it.taxable_amount,
      gstRatePercent: it.gst_rate_percent,
      cgstRatePercent: inv.igst_amount > 0 ? 0 : it.gst_rate_percent / 2,
      sgstRatePercent: inv.igst_amount > 0 ? 0 : it.gst_rate_percent / 2,
      igstRatePercent: inv.igst_amount > 0 ? it.gst_rate_percent : 0,
      cgstAmount: it.cgst_amount,
      sgstAmount: it.sgst_amount,
      igstAmount: it.igst_amount,
      totalTaxAmount: it.cgst_amount + it.sgst_amount + it.igst_amount,
      lineTotal: it.line_total,
    })),
  );
  const hsnSummaryRows = buildHsnSummary(taxLines);
  const custMap = new Map(state.customers.map((c) => [c.id, c]));

  const readinessChecks = [
    {
      label: "Company GSTIN configured & valid",
      ok: Boolean(state.company.gstin && isValidGstin(state.company.gstin)),
    },
    {
      label: "All GST invoice numbers <= 16 chars",
      ok: taxInvoices.every((i) => i.invoice_number.length <= 16),
    },
    {
      label: "HSN/SAC code present on all invoice items",
      ok: taxInvoices.every((i) => i.items.every((it) => it.hsn_sac_code.trim().length >= 2)),
    },
    {
      label: "Double-entry Trial Balance is balanced",
      ok: tb.isBalanced,
    },
    {
      label: "Taxable ITC bills carry vendor GSTIN",
      ok: taxPurchases
        .filter((e) => e.gst_rate_percent > 0)
        .every((e) => Boolean(e.vendor_gstin && e.vendor_gstin.length === 15)),
    },
  ];

  function handleExportGstr1Csv() {
    const header = "Doc Type,Invoice Number,Date,Customer,GSTIN,Place of Supply,Taxable,CGST,SGST,IGST,Total";
    const rows = taxInvoices.map((i) =>
      [
        i.doc_type,
        `"${i.invoice_number}"`,
        i.invoice_date.slice(0, 10),
        `"${(custMap.get(i.customer_id)?.name ?? "Customer").replace(/"/g, '""')}"`,
        `"${i.customer_gstin_snapshot ?? "URP"}"`,
        i.place_of_supply,
        i.taxable_amount.toFixed(2),
        i.cgst_amount.toFixed(2),
        i.sgst_amount.toFixed(2),
        i.igst_amount.toFixed(2),
        i.total_amount.toFixed(2),
      ].join(","),
    );
    downloadTextFile("gstr1-sales-register.csv", [header, ...rows].join("\n"), "text/csv");
  }

  function handleExportGstr1Json() {
    const period = taxFrom ? `${taxFrom.slice(5, 7)}${taxFrom.slice(0, 4)}` : "ALL";
    const json = {
      gstin: state.company.gstin ?? "",
      fp: period,
      b2b: taxInvoices
        .filter((i) => i.doc_type === "tax_invoice" && i.customer_gstin_snapshot)
        .map((i) => ({
          ctin: i.customer_gstin_snapshot,
          inv: [
            {
              inum: i.invoice_number,
              idt: i.invoice_date.slice(0, 10),
              val: i.total_amount,
              pos: i.place_of_supply,
              itms: i.items.map((it, idx) => ({
                num: idx + 1,
                itm_det: {
                  rt: it.gst_rate_percent,
                  txval: it.taxable_amount,
                  camt: it.cgst_amount,
                  samt: it.sgst_amount,
                  iamt: it.igst_amount,
                },
              })),
            },
          ],
        })),
      b2cs: taxInvoices
        .filter((i) => i.doc_type === "tax_invoice" && !i.customer_gstin_snapshot)
        .map((i) => ({
          pos: i.place_of_supply,
          txval: i.taxable_amount,
          camt: i.cgst_amount,
          samt: i.sgst_amount,
          iamt: i.igst_amount,
        })),
      cdnr: taxInvoices
        .filter((i) => i.doc_type === "credit_note")
        .map((i) => ({
          nt_num: i.invoice_number,
          nt_dt: i.invoice_date.slice(0, 10),
          ref_inv: i.reference_invoice_id,
          val: i.total_amount,
          txval: i.taxable_amount,
        })),
      hsn: { data: hsnSummaryRows },
    };
    downloadTextFile(`gstr1-portal-${period}.json`, JSON.stringify(json, null, 2), "application/json");
  }

  function handleExportPurchaseItcCsv() {
    const header = "Date,Vendor,Vendor GSTIN,Bill No,Category,Taxable,GST %,Input CGST,Input SGST,Input IGST,Total Bill";
    const rows = taxPurchases.map((e) =>
      [
        e.date.slice(0, 10),
        `"${e.vendor_name.replace(/"/g, '""')}"`,
        `"${e.vendor_gstin ?? "UNREGISTERED"}"`,
        `"${e.bill_no}"`,
        e.category,
        e.taxable_amount.toFixed(2),
        e.gst_rate_percent,
        e.cgst_amount.toFixed(2),
        e.sgst_amount.toFixed(2),
        e.igst_amount.toFixed(2),
        e.amount.toFixed(2),
      ].join(","),
    );
    downloadTextFile("gstr2b-purchase-itc-register.csv", [header, ...rows].join("\n"), "text/csv");
  }

  function handleExportHsnCsv() {
    const header = "HSN/SAC,Unit,Qty,GST %,Taxable Value,CGST,SGST,IGST,Total Tax";
    const rows = hsnSummaryRows.map((h) =>
      [
        h.hsnSacCode,
        h.unit,
        h.totalQuantity,
        h.gstRatePercent,
        h.taxableAmount.toFixed(2),
        h.cgstAmount.toFixed(2),
        h.sgstAmount.toFixed(2),
        h.igstAmount.toFixed(2),
        h.totalTaxAmount.toFixed(2),
      ].join(","),
    );
    downloadTextFile("hsn-sac-summary.csv", [header, ...rows].join("\n"), "text/csv");
  }

  function handleExportTdsCsv() {
    const header = "Month,Staff Count,Gross Salary,PF Deducted,TDS Deducted,Net Paid";
    const rows = state.payrollRuns.map((r) =>
      [
        `"${r.month_label}"`,
        r.employee_count,
        r.gross_total.toFixed(2),
        r.pf_total.toFixed(2),
        r.tds_total.toFixed(2),
        r.net_paid.toFixed(2),
      ].join(","),
    );
    downloadTextFile("tds-payroll-summary.csv", [header, ...rows].join("\n"), "text/csv");
  }

  return (
    <>
      {!standaloneStaffMode && (
      <div className="grid-4">
        <div className="kpi-card">
          <div className="kpi-top"><span>Trial Balance Status</span><div className="kpi-icon green"><CheckCircle2 size={18} /></div></div>
          <div className="kpi-value" style={{ color: tb.isBalanced ? "var(--success)" : "var(--danger)" }}>
            {tb.isBalanced ? "Balanced" : "Check"}
          </div>
          <div className="kpi-meta">{allEntries.length} posted double-entry vouchers</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span>Output GST</span><div className="kpi-icon"><BookOpen size={18} /></div></div>
          <div className="kpi-value">{formatInr(outputGst)}</div>
          <div className="kpi-meta">Less Input ITC: {formatInr(inputItc)}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span>Net GST Payable (3B)</span><div className="kpi-icon amber"><Landmark size={18} /></div></div>
          <div className="kpi-value">{formatInr(Math.max(0, netGstPayable))}</div>
          <div className="kpi-meta">Output GST − Input GST ITC</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span>Net Profit (P&L)</span><div className="kpi-icon green"><Users size={18} /></div></div>
          <div className="kpi-value" style={{ color: pl.netProfit >= 0 ? "var(--success)" : "var(--danger)" }}>
            {formatInr(pl.netProfit)}
          </div>
          <div className="kpi-meta">Balance Sheet {bs.isBalanced ? "Balanced ✓" : "Diff"}</div>
        </div>
      </div>
      )}

      <div className="card">
        {!standaloneStaffMode && (
        <div className="card-header">
          <div className="tabs">
            <button className={`tab ${tab === "trial" ? "active" : ""}`} onClick={() => setTab("trial")}>Trial Balance</button>
            <button className={`tab ${tab === "daybook" ? "active" : ""}`} onClick={() => setTab("daybook")}>{tr(state.language, "btn_day_book")}</button>
            <button className={`tab ${tab === "statements" ? "active" : ""}`} onClick={() => setTab("statements")}>P&L & Balance Sheet</button>
            <button className={`tab ${tab === "vouchers" ? "active" : ""}`} onClick={() => setTab("vouchers")}>Journal & Contra</button>
            <button className={`tab ${tab === "recon" ? "active" : ""}`} onClick={() => setTab("recon")}>Bank Recon</button>
            <button className={`tab ${tab === "payroll" ? "active" : ""}`} onClick={() => setTab("payroll")}>TDS & Payroll</button>
            <button className={`tab ${tab === "staff" ? "active" : ""}`} onClick={() => setTab("staff")}>Staff Salary & Advances</button>
            <button className={`tab ${tab === "taxdocs" ? "active" : ""}`} onClick={() => setTab("taxdocs")}>Tax Filing Docs</button>
            <button className={`tab ${tab === "gstr9" ? "active" : ""}`} onClick={() => setTab("gstr9")}>GSTR-9 Annual</button>
            <button className={`tab ${tab === "tally" ? "active" : ""}`} onClick={() => setTab("tally")}>Tally XML & e-Invoice</button>
          </div>
          <button className="btn btn-primary btn-sm" onClick={handleExportTally}>
            <Download size={14} /> Export Tally XML
          </button>
        </div>
        )}

        {tab === "daybook" && (() => {
          const rows = allEntries
            .filter((e) => {
              const d = e.date.slice(0, 10);
              if (bookFrom && d < bookFrom) return false;
              if (bookTo && d > bookTo) return false;
              if (bookFilter === "cash") return e.lines.some((l) => l.accountCode === "1001");
              if (bookFilter === "bank") return e.lines.some((l) => l.accountCode === "1002");
              return true;
            })
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
            .map((e) => {
              const targetLine =
                bookFilter === "cash"
                  ? e.lines.find((l) => l.accountCode === "1001")
                  : bookFilter === "bank"
                    ? e.lines.find((l) => l.accountCode === "1002")
                    : null;
              const dr = targetLine ? targetLine.debit : e.lines.reduce((s, l) => s + l.debit, 0);
              const cr = targetLine ? targetLine.credit : e.lines.reduce((s, l) => s + l.credit, 0);
              return { ...e, dr, cr };
            });

          const totalDr = rows.reduce((s, r) => s + r.dr, 0);
          const totalCr = rows.reduce((s, r) => s + r.cr, 0);

          return (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div className="toolbar" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
                <div className="toolbar" style={{ gap: 8 }}>
                  <select className="select" style={{ width: 170 }} value={bookFilter} onChange={(e) => setBookFilter(e.target.value as typeof bookFilter)}>
                    <option value="all">Day Book (All Entries)</option>
                    <option value="cash">Cash Book (1001)</option>
                    <option value="bank">Bank Book (1002)</option>
                  </select>
                  <input className="input" type="date" style={{ width: 148 }} value={bookFrom} onChange={(e) => setBookFrom(e.target.value)} />
                  <input className="input" type="date" style={{ width: 148 }} value={bookTo} onChange={(e) => setBookTo(e.target.value)} />
                </div>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    downloadCsv(
                      `${bookFilter}-book-${new Date().toISOString().slice(0, 10)}.csv`,
                      ["Date", "Voucher #", "Type", "Narration", "Debit (₹)", "Credit (₹)"],
                      rows.map((r) => [formatDate(r.date), r.voucherNumber, r.voucherType, r.narration, r.dr.toFixed(2), r.cr.toFixed(2)]),
                    )
                  }
                >
                  <Download size={14} /> {tr(state.language, "export_csv")}
                </button>
              </div>
              <div className="grid-3">
                <div className="summary-box">
                  <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>Entries Shown</div>
                  <strong style={{ fontSize: 18 }}>{rows.length}</strong>
                </div>
                <div className="summary-box">
                  <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                    {bookFilter === "all" ? "Total Debit" : "Total Receipts (In)"}
                  </div>
                  <strong style={{ fontSize: 18, color: "var(--success)" }}>{formatInr(totalDr)}</strong>
                </div>
                <div className="summary-box">
                  <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                    {bookFilter === "all" ? "Total Credit" : "Total Payments (Out)"}
                  </div>
                  <strong style={{ fontSize: 18, color: "var(--danger)" }}>{formatInr(totalCr)}</strong>
                </div>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Voucher #</th>
                      <th>Type</th>
                      <th>Particulars / Narration</th>
                      <th className="num">{bookFilter === "all" ? "Debit (₹)" : "In (₹)"}</th>
                      <th className="num">{bookFilter === "all" ? "Credit (₹)" : "Out (₹)"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.length === 0 ? (
                      <tr><td colSpan={6} className="empty-state">{tr(state.language, "lbl_no_records")}</td></tr>
                    ) : rows.map((r) => (
                      <tr key={r.id}>
                        <td className="nowrap">{formatDate(r.date)}</td>
                        <td className="mono">{r.voucherNumber}</td>
                        <td><span className="badge badge-slate">{r.voucherType.toUpperCase()}</span></td>
                        <td>{r.narration}</td>
                        <td className="num" style={{ color: r.dr > 0 ? "var(--success)" : undefined }}>{r.dr > 0 ? formatInr(r.dr) : "—"}</td>
                        <td className="num" style={{ color: r.cr > 0 ? "var(--danger)" : undefined }}>{r.cr > 0 ? formatInr(r.cr) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()}

        {tab === "trial" && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Ledger Account</th>
                  <th>Group</th>
                  <th className="num">Debit (₹)</th>
                  <th className="num">Credit (₹)</th>
                </tr>
              </thead>
              <tbody>
                {tb.rows.map((r) => (
                  <tr key={r.accountCode}>
                    <td className="mono">{r.accountCode}</td>
                    <td><strong>{r.accountName}</strong></td>
                    <td><span className="badge badge-slate">{r.type}</span></td>
                    <td className="num">{r.netDebit > 0 ? formatInr(r.netDebit) : "—"}</td>
                    <td className="num">{r.netCredit > 0 ? formatInr(r.netCredit) : "—"}</td>
                  </tr>
                ))}
                <tr style={{ background: "var(--surface-muted)", fontWeight: 800 }}>
                  <td colSpan={3}>Total Trial Balance</td>
                  <td className="num">{formatInr(tb.totalDebit)}</td>
                  <td className="num">{formatInr(tb.totalCredit)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {tab === "statements" && (
          <div className="grid-2">
            <div className="summary-box">
              <strong style={{ fontSize: 15 }}>Profit & Loss Statement</strong>
              {pl.incomeRows.map((r) => (
                <div className="summary-row" key={r.accountCode}>
                  <span>{r.accountName}</span>
                  <span style={{ color: "var(--success)" }}>{formatInr(r.netCredit - r.netDebit)}</span>
                </div>
              ))}
              {pl.expenseRows.map((r) => (
                <div className="summary-row" key={r.accountCode}>
                  <span>{r.accountName}</span>
                  <span style={{ color: "var(--danger)" }}>−{formatInr(r.netDebit - r.netCredit)}</span>
                </div>
              ))}
              <div className="summary-row total">
                <span>Net Profit</span>
                <span>{formatInr(pl.netProfit)}</span>
              </div>
            </div>

            <div className="summary-box">
              <strong style={{ fontSize: 15 }}>Balance Sheet ({bs.isBalanced ? "Balanced ✓" : "Check"})</strong>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: "var(--text-subtle)" }}>ASSETS</div>
              {bs.assets.map((r) => (
                <div className="summary-row" key={r.accountCode}>
                  <span>{r.accountName}</span>
                  <span>{formatInr(r.netDebit - r.netCredit)}</span>
                </div>
              ))}
              <div className="summary-row" style={{ fontWeight: 700, borderTop: "1px solid var(--border)", paddingTop: 6 }}>
                <span>Total Assets</span>
                <span>{formatInr(bs.totalAssets)}</span>
              </div>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: "var(--text-subtle)", marginTop: 6 }}>LIABILITIES & EQUITY</div>
              {[...bs.liabilities, ...bs.equity].map((r) => (
                <div className="summary-row" key={r.accountCode}>
                  <span>{r.accountName}</span>
                  <span>{formatInr(r.netCredit - r.netDebit)}</span>
                </div>
              ))}
              <div className="summary-row">
                <span>Current Period Profit</span>
                <span>{formatInr(bs.currentPeriodProfit)}</span>
              </div>
              <div className="summary-row total">
                <span>Total Liabilities & Equity</span>
                <span>{formatInr(bs.totalLiabilitiesAndEquity)}</span>
              </div>
            </div>
          </div>
        )}

        {tab === "vouchers" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <form onSubmit={handlePostVoucher} className="form-grid-3" style={{ alignItems: "end" }}>
              <div className="field">
                <label>Voucher Type</label>
                <select className="select" value={vchType} onChange={(e) => setVchType(e.target.value as VoucherType)}>
                  <option value="contra">Contra (Cash ↔ Bank)</option>
                  <option value="journal">Journal Entry</option>
                  <option value="payment">Payment Voucher</option>
                  <option value="receipt">Receipt Voucher</option>
                </select>
              </div>
              <div className="field">
                <label>Debit Account (Dr.)</label>
                <select className="select" value={debitCode} onChange={(e) => setDebitCode(e.target.value)}>
                  {DEFAULT_CHART_OF_ACCOUNTS.map((a) => (
                    <option key={a.code} value={a.code}>{a.code} — {a.name}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Credit Account (Cr.)</label>
                <select className="select" value={creditCode} onChange={(e) => setCreditCode(e.target.value)}>
                  {DEFAULT_CHART_OF_ACCOUNTS.map((a) => (
                    <option key={a.code} value={a.code}>{a.code} — {a.name}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Amount (₹)</label>
                <input className="input" required type="number" min="0.01" step="0.01" value={vchAmount} onChange={(e) => setVchAmount(e.target.value)} />
              </div>
              <div className="field">
                <label>Narration</label>
                <input className="input" value={vchNarration} onChange={(e) => setVchNarration(e.target.value)} />
              </div>
              <div className="field">
                <button type="submit" className="btn btn-primary"><Plus size={14} /> Post Balanced Voucher</button>
              </div>
            </form>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Date</th><th>Voucher #</th><th>Type</th><th>Narration</th><th className="num">Amount</th></tr>
                </thead>
                <tbody>
                  {allEntries.slice(0, 20).map((e) => (
                    <tr key={e.id}>
                      <td>{formatDate(e.date)}</td>
                      <td className="mono">{e.voucherNumber}</td>
                      <td><span className="badge badge-indigo">{e.voucherType}</span></td>
                      <td>{e.narration}</td>
                      <td className="num"><strong>{formatInr(e.lines.reduce((s, l) => s + l.debit, 0))}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "recon" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="grid-3">
              <div className="summary-box">
                <span style={{ fontSize: 12, color: "var(--text-subtle)" }}>Bank Book Balance</span>
                <strong style={{ fontSize: 20 }}>{formatInr(bankBookBalance)}</strong>
              </div>
              <div className="summary-box">
                <span style={{ fontSize: 12, color: "var(--text-subtle)" }}>Cleared Entries Net</span>
                <strong style={{ fontSize: 20, color: "var(--success)" }}>{formatInr(clearedBalance)}</strong>
              </div>
              <div className="field">
                <label>Bank Statement Closing Balance (₹)</label>
                <input className="input" type="number" value={statementClosing} onChange={(e) => setStatementClosing(e.target.value)} />
                <span className={`field-hint ${Math.abs(stmtDiff) < 0.01 ? "ok" : "err"}`}>
                  Difference: {formatInr(stmtDiff)}
                </span>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Cleared</th><th>Date</th><th>Voucher</th><th>Narration</th><th className="num">Deposit (Dr)</th><th className="num">Withdrawal (Cr)</th></tr>
                </thead>
                <tbody>
                  {bankEntries.map((e) => {
                    const bankLine = e.lines.find((l) => l.accountCode === "1002")!;
                    const checked = state.reconciledVoucherIds.includes(e.id);
                    return (
                      <tr key={e.id}>
                        <td>
                          <input type="checkbox" checked={checked} onChange={() => onToggleReconciled(e.id)} />
                        </td>
                        <td>{formatDate(e.date)}</td>
                        <td className="mono">{e.voucherNumber}</td>
                        <td>{e.narration}</td>
                        <td className="num" style={{ color: "var(--success)" }}>{bankLine.debit > 0 ? formatInr(bankLine.debit) : "—"}</td>
                        <td className="num" style={{ color: "var(--danger)" }}>{bankLine.credit > 0 ? formatInr(bankLine.credit) : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "payroll" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div className="split-2-1">
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div className="toolbar" style={{ justifyContent: "space-between" }}>
                  <div>
                    <strong>Monthly Payroll Run History</strong>
                    <div style={{ fontSize: 12.5, color: "var(--text-subtle)" }}>
                      Bulk monthly salary vouchers posted to accounting (manage individual staff, advances & attendance in <strong>Staff Salary & Advances</strong>).
                    </div>
                  </div>
                  <div className="toolbar" style={{ gap: 8 }}>
                    <button type="button" className="btn btn-sm" onClick={() => setTab("staff")}>
                      <Users size={14} /> Open Staff Salary & Advances
                    </button>
                    <button type="button" className="btn btn-sm" onClick={handleExportTdsCsv}>
                      <Download size={14} /> Export TDS CSV
                    </button>
                  </div>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Month</th>
                        <th>Run Date</th>
                        <th className="num">Staff</th>
                        <th className="num">Gross</th>
                        <th className="num">PF</th>
                        <th className="num">TDS</th>
                        <th className="num">Net Paid</th>
                      </tr>
                    </thead>
                    <tbody>
                      {state.payrollRuns.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="empty-state">
                            No bulk payroll runs posted yet. Use the calculator on the right to post a monthly run.
                          </td>
                        </tr>
                      ) : (
                        state.payrollRuns.map((run) => (
                          <tr key={run.id}>
                            <td><strong>{run.month_label}</strong></td>
                            <td className="nowrap">{formatDate(run.run_date)}</td>
                            <td className="num">{run.employee_count}</td>
                            <td className="num">{formatInr(run.gross_total)}</td>
                            <td className="num">{formatInr(run.pf_total)}</td>
                            <td className="num">{formatInr(run.tds_total)}</td>
                            <td className="num"><strong style={{ color: "var(--success)" }}>{formatInr(run.net_paid)}</strong></td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="summary-box">
                <strong>TDS Quick Calculator</strong>
                <select className="select" value={tdsSection} onChange={(e) => setTdsSection(e.target.value as TdsSection)}>
                  {Object.entries(TDS_SECTIONS).map(([k, v]) => (
                    <option key={k} value={k}>{v.label} ({v.ratePercent}%)</option>
                  ))}
                </select>
                <input className="input" type="number" value={tdsGross} onChange={(e) => setTdsGross(e.target.value)} />
                <div className="summary-row"><span>TDS Deducted</span><strong>{formatInr(tdsPreview.tdsAmount)}</strong></div>
                <div className="summary-row total"><span>Net Payable</span><span>{formatInr(tdsPreview.netPayable)}</span></div>
                <button className="btn btn-primary" onClick={handleRunMonthlyPayroll}>
                  Post Bulk Payroll Run ({state.employees.length} Staff)
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === "staff" && (() => {
          const totalMonthlyPayroll = state.employees.reduce((s, e) => s + calcEmployeePay(e).net, 0);
          const totalPendingAdv = state.employees.reduce((s, e) => s + getEmpAdvanceStats(e.id).pending, 0);
          const totalSalaryPaidAll = state.staffSalaryPayments.reduce((s, p) => s + p.net_paid, 0);
          const monthPaidIds = new Set(
            state.staffSalaryPayments.filter((p) => p.month_key === attendanceMonth).map((p) => p.employee_id),
          );
          const empMap = new Map(state.employees.map((e) => [e.id, e]));

          return (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div className="grid-4">
              <div className="kpi-card" style={{ padding: 14 }}>
                <div className="kpi-top"><span>Total Staff</span><div className="kpi-icon"><Users size={16} /></div></div>
                <div className="kpi-value" style={{ fontSize: 22 }}>{state.employees.length}</div>
                <div className="kpi-meta">{monthPaidIds.size} paid for {attendanceMonth}</div>
              </div>
              <div className="kpi-card" style={{ padding: 14 }}>
                <div className="kpi-top"><span>Est. Monthly Net</span><div className="kpi-icon green"><CheckCircle2 size={16} /></div></div>
                <div className="kpi-value" style={{ fontSize: 22 }}>{formatInr(totalMonthlyPayroll)}</div>
                <div className="kpi-meta">After LOP, OT, PF & TDS</div>
              </div>
              <div className="kpi-card" style={{ padding: 14 }}>
                <div className="kpi-top"><span>Pending Staff Advances</span><div className="kpi-icon amber"><Wallet size={16} /></div></div>
                <div className="kpi-value" style={{ fontSize: 22 }}>{formatInr(totalPendingAdv)}</div>
                <div className="kpi-meta">Auto-deductible on salary pay</div>
              </div>
              <div className="kpi-card" style={{ padding: 14 }}>
                <div className="kpi-top"><span>Total Salaries Paid</span><div className="kpi-icon"><Landmark size={16} /></div></div>
                <div className="kpi-value" style={{ fontSize: 22 }}>{formatInr(totalSalaryPaidAll)}</div>
                <div className="kpi-meta">{state.staffSalaryPayments.length} salary payouts recorded</div>
              </div>
            </div>

            <div className="toolbar" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
              <div className="tabs">
                <button type="button" className={`tab ${payrollSubTab === "attendance" ? "active" : ""}`} onClick={() => setPayrollSubTab("attendance")}>
                  Attendance & Pay
                </button>
                <button type="button" className={`tab ${payrollSubTab === "live" ? "active" : ""}`} onClick={() => setPayrollSubTab("live")}>
                  Live Biometric & QR
                </button>
                <button type="button" className={`tab ${payrollSubTab === "employees" ? "active" : ""}`} onClick={() => setPayrollSubTab("employees")}>
                  All Employees ({state.employees.length})
                </button>
                <button type="button" className={`tab ${payrollSubTab === "advances" ? "active" : ""}`} onClick={() => setPayrollSubTab("advances")}>
                  Advances ({state.staffAdvances.length})
                </button>
                <button type="button" className={`tab ${payrollSubTab === "history" ? "active" : ""}`} onClick={() => setPayrollSubTab("history")}>
                  Salary Paid History ({state.staffSalaryPayments.length})
                </button>
              </div>
              <div className="toolbar" style={{ gap: 8 }}>
                <button type="button" className="btn btn-sm" onClick={() => openGiveAdvanceModal()}>
                  <Wallet size={14} /> Give Advance
                </button>
                <button type="button" className="btn btn-primary btn-sm" onClick={openAddEmployeeModal}>
                  <UserPlus size={14} /> Add Employee
                </button>
              </div>
            </div>

            {payrollSubTab === "live" && (
              <LiveAttendancePanel
                state={state}
                attendanceMonth={attendanceMonth}
                onUpdateAttendance={onUpdateAttendance}
              />
            )}

            {payrollSubTab === "attendance" && (
              <>
                <div className="toolbar" style={{ justifyContent: "space-between" }}>
                  <div style={{ fontSize: 13, color: "var(--text-subtle)" }}>
                    Enter <strong>LOP (Unpaid Leave)</strong> and <strong>Overtime Hours</strong>, then click <strong>Pay Salary</strong> to auto-deduct pending advance & post voucher.
                  </div>
                  <div className="toolbar" style={{ gap: 8 }}>
                    <label style={{ fontSize: 12.5, fontWeight: 600 }}>Month:</label>
                    <input
                      className="input"
                      type="month"
                      style={{ width: 155, padding: "5px 8px" }}
                      value={attendanceMonth}
                      onChange={(e) => setAttendanceMonth(e.target.value)}
                    />
                  </div>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Employee</th>
                        <th style={{ width: 64 }}>Days</th>
                        <th style={{ width: 66 }}>Present</th>
                        <th style={{ width: 62 }}>LOP</th>
                        <th style={{ width: 62 }}>Perm</th>
                        <th style={{ width: 62 }}>OT</th>
                        <th className="num">Adj. Gross</th>
                        <th className="num">Net / Adv.</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {state.employees.map((emp) => {
                        const calc = calcEmployeePay(emp);
                        const adv = getEmpAdvanceStats(emp.id);
                        const isPaid = monthPaidIds.has(emp.id);
                        const key = `${attendanceMonth}_${emp.id}`;
                        const patchAtt = (patch: Partial<AttendanceRecord>) =>
                          onUpdateAttendance(key, { ...calc.att, ...patch });
                        return (
                          <tr key={emp.id}>
                            <td>
                              <strong>{emp.name}</strong>
                              <div style={{ fontSize: 11, color: "var(--text-subtle)" }}>
                                {emp.designation} {emp.tds_section ? `• ${emp.tds_section}` : ""}
                              </div>
                            </td>
                            <td>
                              <input className="input" type="number" min="1" max="31" style={{ padding: "4px 6px", width: 54 }} value={calc.att.working_days} onChange={(e) => patchAtt({ working_days: Math.max(1, Number(e.target.value) || 26) })} />
                            </td>
                            <td>
                              <input
                                className="input"
                                type="number"
                                min="0"
                                max="31"
                                style={{ padding: "4px 6px", width: 54 }}
                                value={calc.att.present_days}
                                onChange={(e) => {
                                  const pres = Math.max(0, Number(e.target.value) || 0);
                                  patchAtt({
                                    present_days: pres,
                                    lop_days: Math.max(0, calc.att.working_days - pres - calc.att.paid_leave),
                                  });
                                }}
                              />
                            </td>
                            <td>
                              <input className="input" type="number" min="0" max="31" step="0.5" style={{ padding: "4px 6px", width: 52 }} value={calc.att.lop_days} onChange={(e) => patchAtt({ lop_days: Math.max(0, Number(e.target.value) || 0) })} />
                            </td>
                            <td>
                              <input className="input" type="number" min="0" max="60" step="0.5" style={{ padding: "4px 6px", width: 52 }} value={calc.att.permission_hours ?? 0} onChange={(e) => patchAtt({ permission_hours: Math.max(0, Number(e.target.value) || 0) })} title="Permission / late-in hours deducted hourly" />
                            </td>
                            <td>
                              <input className="input" type="number" min="0" step="0.5" style={{ padding: "4px 6px", width: 52 }} value={calc.att.overtime_hours} onChange={(e) => patchAtt({ overtime_hours: Math.max(0, Number(e.target.value) || 0) })} />
                            </td>
                            <td className="num">
                              <div>{formatInr(calc.gross)}</div>
                              {calc.lopDeduction > 0 && <div style={{ fontSize: 10.5, color: "var(--danger)" }}>LOP −{formatInr(calc.lopDeduction)}</div>}
                              {calc.permDeduction > 0 && <div style={{ fontSize: 10.5, color: "var(--danger)" }}>Perm −{formatInr(calc.permDeduction)}</div>}
                              {calc.otPay > 0 && <div style={{ fontSize: 10.5, color: "var(--success)" }}>OT +{formatInr(calc.otPay)}</div>}
                            </td>
                            <td className="num">
                              <strong>{formatInr(calc.net)}</strong>
                              {adv.pending > 0 && (
                                <div style={{ fontSize: 10.5, color: "#b45309", fontWeight: 600 }}>
                                  Adv: {formatInr(adv.pending)}
                                </div>
                              )}
                            </td>
                            <td>
                              <div className="toolbar" style={{ gap: 5, flexWrap: "nowrap" }}>
                                {isPaid ? (
                                  <span className="badge badge-green">Paid</span>
                                ) : (
                                  <button type="button" className="btn btn-primary btn-sm" onClick={() => openPaySalaryModal(emp)}>
                                    Pay
                                  </button>
                                )}
                                <button type="button" className="btn btn-sm" title="Payslip PDF" onClick={() => setPayslipEmp(emp)}>
                                  <Printer size={13} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {payrollSubTab === "employees" && (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Employee & Contact</th>
                      <th>Branch / Joined</th>
                      <th className="num">Basic + Allow.</th>
                      <th className="num">Adv. Balance</th>
                      <th className="num">Total Paid</th>
                      <th>Bank / UPI</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.employees.map((emp) => {
                      const stats = getEmpAdvanceStats(emp.id);
                      const brCode = emp.branch_id
                        ? state.branches.find((b) => b.id === emp.branch_id)?.code ?? "HO"
                        : "All";
                      return (
                        <tr key={emp.id}>
                          <td>
                            <strong>{emp.name}</strong>
                            <div style={{ fontSize: 11.5, color: "var(--text-subtle)" }}>
                              {emp.designation} {emp.phone ? `• ${emp.phone}` : ""}
                              {emp.biometric_code ? <span className="badge badge-indigo" style={{ marginLeft: 6, fontSize: 10, padding: "1px 6px" }}>{emp.biometric_code}</span> : null}
                            </div>
                          </td>
                          <td>
                            <span className="badge badge-slate">{brCode}</span>
                            {emp.joining_date && (
                              <div style={{ fontSize: 11, color: "var(--text-subtle)", marginTop: 2 }}>
                                Since {formatDate(emp.joining_date)}
                              </div>
                            )}
                          </td>
                          <td className="num">
                            <strong>{formatInr(emp.monthly_basic + emp.monthly_allowance)}</strong>
                            <div style={{ fontSize: 11, color: "var(--text-subtle)", marginTop: 2, display: "flex", gap: 4, justifyContent: "flex-end", flexWrap: "wrap" }}>
                              {emp.pf_percent > 0 ? (
                                <span className="badge badge-indigo" style={{ fontSize: 10, padding: "1px 6px" }}>PF {emp.pf_percent}%</span>
                              ) : (
                                <span className="badge badge-slate" style={{ fontSize: 10, padding: "1px 6px" }}>No PF</span>
                              )}
                              {emp.tds_section ? <span className="badge badge-amber" style={{ fontSize: 10, padding: "1px 6px" }}>{emp.tds_section}</span> : null}
                            </div>
                          </td>
                          <td className="num">
                            {stats.pending > 0 ? (
                              <span className="badge badge-amber">{formatInr(stats.pending)}</span>
                            ) : (
                              <span style={{ color: "var(--text-subtle)" }}>₹0.00</span>
                            )}
                          </td>
                          <td className="num"><strong>{formatInr(stats.totalSalaryPaid)}</strong></td>
                          <td style={{ fontSize: 11.5 }}>
                            {emp.bank_account ? <div className="mono">{emp.bank_account}</div> : null}
                            {emp.upi_id ? <div className="mono" style={{ color: "var(--text-subtle)" }}>{emp.upi_id}</div> : !emp.bank_account ? "—" : null}
                          </td>
                          <td>
                            <div className="toolbar" style={{ gap: 5, flexWrap: "nowrap" }}>
                              <button type="button" className="btn btn-sm" title="Give Advance" onClick={() => openGiveAdvanceModal(emp.id)}>
                                <Wallet size={13} />
                              </button>
                              <button type="button" className="btn btn-sm" title="Salary & Advance Statement PDF" onClick={() => setStatementEmp(emp)}>
                                <Printer size={13} />
                              </button>
                              <button type="button" className="btn btn-sm" title="Edit Employee" onClick={() => openEditEmployeeModal(emp)}>
                                <Pencil size={13} />
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-danger"
                                title="Delete Employee"
                                onClick={() =>
                                  setConfirmDialog({
                                    title: `Remove "${emp.name}"?`,
                                    message: "Remove this employee from payroll master? Past salary vouchers stay intact.",
                                    confirmLabel: "Remove",
                                    tone: "danger",
                                    onConfirm: () => onDeleteEmployee(emp.id),
                                  })
                                }
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {payrollSubTab === "advances" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div className="toolbar" style={{ justifyContent: "space-between" }}>
                  <div className="toolbar" style={{ gap: 8 }}>
                    <select className="select" style={{ width: 210 }} value={historyFilterEmpId} onChange={(e) => setHistoryFilterEmpId(e.target.value)}>
                      <option value="">All Employees</option>
                      {state.employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                    </select>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      downloadCsv(
                        `staff-advances-${new Date().toISOString().slice(0, 10)}.csv`,
                        ["Date", "Employee", "Mode", "Ref #", "Amount", "Notes"],
                        state.staffAdvances
                          .filter((a) => !historyFilterEmpId || a.employee_id === historyFilterEmpId)
                          .map((a) => [a.date, empMap.get(a.employee_id)?.name ?? "", a.mode, a.reference_no, a.amount.toFixed(2), a.notes]),
                      )
                    }
                  >
                    <Download size={14} /> Export Advances CSV
                  </button>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr><th>Date</th><th>Employee</th><th>Mode</th><th>Ref #</th><th className="num">Amount</th><th>Notes</th><th>Action</th></tr>
                    </thead>
                    <tbody>
                      {state.staffAdvances.filter((a) => !historyFilterEmpId || a.employee_id === historyFilterEmpId).length === 0 ? (
                        <tr><td colSpan={7} className="empty-state">No staff salary advances recorded yet.</td></tr>
                      ) : (
                        state.staffAdvances
                          .filter((a) => !historyFilterEmpId || a.employee_id === historyFilterEmpId)
                          .map((a) => (
                            <tr key={a.id}>
                              <td className="nowrap">{formatDate(a.date)}</td>
                              <td><strong>{empMap.get(a.employee_id)?.name ?? "Removed Staff"}</strong></td>
                              <td><span className="badge badge-indigo">{a.mode.replace("_", " ")}</span></td>
                              <td className="mono">{a.reference_no}</td>
                              <td className="num"><strong style={{ color: "#b45309" }}>{formatInr(a.amount)}</strong></td>
                              <td>{a.notes || "—"}</td>
                              <td>
                                <div className="toolbar" style={{ gap: 5, flexWrap: "nowrap" }}>
                                  <button type="button" className="btn btn-sm" title="Edit Advance" onClick={() => openEditAdvanceModal(a)}>
                                    <Pencil size={13} />
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-danger"
                                    title="Delete Advance"
                                    onClick={() =>
                                      setConfirmDialog({
                                        title: "Delete Advance Entry?",
                                        message: `Remove ${formatInr(a.amount)} advance record?`,
                                        confirmLabel: "Delete",
                                        tone: "danger",
                                        onConfirm: () => onDeleteStaffAdvance(a.id),
                                      })
                                    }
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {payrollSubTab === "history" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div className="toolbar" style={{ justifyContent: "space-between" }}>
                  <select className="select" style={{ width: 210 }} value={historyFilterEmpId} onChange={(e) => setHistoryFilterEmpId(e.target.value)}>
                    <option value="">All Employees</option>
                    {state.employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                  </select>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      downloadCsv(
                        `staff-salary-history-${new Date().toISOString().slice(0, 10)}.csv`,
                        ["Month", "Pay Date", "Employee", "Mode", "Ref #", "Gross", "LOP Ded", "OT Pay", "PF", "TDS", "Adv Deducted", "Net Paid", "Notes"],
                        state.staffSalaryPayments
                          .filter((p) => !historyFilterEmpId || p.employee_id === historyFilterEmpId)
                          .map((p) => [
                            p.month_key,
                            p.pay_date,
                            empMap.get(p.employee_id)?.name ?? "",
                            p.mode,
                            p.reference_no,
                            p.gross_amount.toFixed(2),
                            p.lop_deduction.toFixed(2),
                            p.ot_pay.toFixed(2),
                            p.pf_amount.toFixed(2),
                            p.tds_amount.toFixed(2),
                            p.advance_deducted.toFixed(2),
                            p.net_paid.toFixed(2),
                            p.notes,
                          ]),
                      )
                    }
                  >
                    <Download size={14} /> Export Salary CSV
                  </button>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr><th>Month / Paid</th><th>Employee</th><th>Mode / Ref</th><th className="num">Gross</th><th className="num">PF / TDS</th><th className="num">Adv. Ded.</th><th className="num">Net Paid</th><th>Action</th></tr>
                    </thead>
                    <tbody>
                      {state.staffSalaryPayments.filter((p) => !historyFilterEmpId || p.employee_id === historyFilterEmpId).length === 0 ? (
                        <tr><td colSpan={8} className="empty-state">No individual salary payouts recorded yet. Click "Pay" under Attendance & Pay.</td></tr>
                      ) : (
                        state.staffSalaryPayments
                          .filter((p) => !historyFilterEmpId || p.employee_id === historyFilterEmpId)
                          .map((p) => (
                            <tr key={p.id}>
                              <td className="nowrap">
                                <strong>{p.month_key}</strong>
                                <div style={{ fontSize: 11, color: "var(--text-subtle)" }}>{formatDate(p.pay_date)}</div>
                              </td>
                              <td><strong>{empMap.get(p.employee_id)?.name ?? "Removed Staff"}</strong></td>
                              <td>
                                <span className="badge badge-indigo">{p.mode.replace("_", " ")}</span>
                                <div className="mono" style={{ fontSize: 11, color: "var(--text-subtle)", marginTop: 2 }}>{p.reference_no}</div>
                              </td>
                              <td className="num">{formatInr(p.gross_amount)}</td>
                              <td className="num">−{formatInr(p.pf_amount + p.tds_amount)}</td>
                              <td className="num" style={{ color: p.advance_deducted > 0 ? "#b45309" : "var(--text-subtle)" }}>
                                {p.advance_deducted > 0 ? `−${formatInr(p.advance_deducted)}` : "—"}
                              </td>
                              <td className="num"><strong style={{ color: "var(--success)" }}>{formatInr(p.net_paid)}</strong></td>
                              <td>
                                <div className="toolbar" style={{ gap: 5, flexWrap: "nowrap" }}>
                                  <button type="button" className="btn btn-sm" title="Edit Salary Payout" onClick={() => openEditSalaryPaymentModal(p)}>
                                    <Pencil size={13} />
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-danger"
                                    title="Delete Salary Payout"
                                    onClick={() =>
                                      setConfirmDialog({
                                        title: "Delete Salary Payout?",
                                        message: `Remove ${p.month_key} salary payout (${formatInr(p.net_paid)}) and its linked voucher?`,
                                        confirmLabel: "Delete",
                                        tone: "danger",
                                        onConfirm: () => onDeleteStaffSalaryPayment(p.id),
                                      })
                                    }
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
          );
        })()}

        {tab === "taxdocs" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div className="toolbar" style={{ justifyContent: "space-between" }}>
              <div className="toolbar">
                <label style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-muted)" }}>Filing Period:</label>
                <input className="input" type="date" style={{ width: 150, padding: "6px 8px" }} value={taxFrom} onChange={(e) => setTaxFrom(e.target.value)} />
                <span style={{ fontSize: 12, color: "var(--text-subtle)" }}>to</span>
                <input className="input" type="date" style={{ width: 150, padding: "6px 8px" }} value={taxTo} onChange={(e) => setTaxTo(e.target.value)} />
                {(taxFrom || taxTo) && (
                  <button type="button" className="btn btn-sm" onClick={() => { setTaxFrom(""); setTaxTo(""); }}>All Dates</button>
                )}
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowGstr3bPrint(true)}>
                <Printer size={14} /> Print GSTR-3B Summary PDF
              </button>
            </div>

            <div className="grid-2">
              <div className="summary-box">
                <strong style={{ fontSize: 15 }}>CA Filing Readiness Checklist</strong>
                {readinessChecks.map((chk) => (
                  <div key={chk.label} className="summary-row" style={{ alignItems: "center" }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                      {chk.ok ? (
                        <CheckCircle2 size={15} style={{ color: "var(--success)" }} />
                      ) : (
                        <AlertTriangle size={15} style={{ color: "var(--warning)" }} />
                      )}
                      {chk.label}
                    </span>
                    <span className={`badge ${chk.ok ? "badge-green" : "badge-amber"}`}>
                      {chk.ok ? "Ready" : "Check"}
                    </span>
                  </div>
                ))}
              </div>

              <div className="summary-box">
                <strong style={{ fontSize: 15 }}>GSTR-3B Tax Computation Preview</strong>
                <div className="summary-row"><span>Outward Taxable Value ({taxInvoices.length} docs)</span><strong>{formatInr(taxOutTaxable)}</strong></div>
                <div className="summary-row"><span>Output GST (CGST + SGST + IGST)</span><strong>{formatInr(taxOutTotal)}</strong></div>
                <div className="summary-row" style={{ color: "var(--success)" }}><span>Less: Input GST ITC ({taxPurchases.length} bills)</span><strong>−{formatInr(taxInTotal)}</strong></div>
                <div className="summary-row total"><span>Net GST Payable in Cash</span><span>{formatInr(taxNetPayable)}</span></div>
              </div>
            </div>

            <div className="grid-3">
              <button type="button" className="card" style={{ textAlign: "left", cursor: "pointer" }} onClick={handleExportGstr1Json}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700 }}><FileCode size={17} style={{ color: "var(--primary)" }} /> GSTR-1 Portal JSON</div>
                <div style={{ fontSize: 12.5, color: "var(--text-subtle)", marginTop: 4 }}>B2B, B2CS, CDNR & HSN JSON</div>
              </button>
              <button type="button" className="card" style={{ textAlign: "left", cursor: "pointer" }} onClick={handleExportGstr1Csv}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700 }}><FileSpreadsheet size={17} style={{ color: "var(--success)" }} /> GSTR-1 Sales CSV</div>
                <div style={{ fontSize: 12.5, color: "var(--text-subtle)", marginTop: 4 }}>Excel sales register for CA</div>
              </button>
              <button type="button" className="card" style={{ textAlign: "left", cursor: "pointer" }} onClick={handleExportPurchaseItcCsv}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700 }}><FileSpreadsheet size={17} style={{ color: "var(--warning)" }} /> GSTR-2B / ITC CSV</div>
                <div style={{ fontSize: 12.5, color: "var(--text-subtle)", marginTop: 4 }}>Purchase bills & Input GST</div>
              </button>
              <button type="button" className="card" style={{ textAlign: "left", cursor: "pointer" }} onClick={handleExportHsnCsv}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700 }}><Download size={17} style={{ color: "var(--primary)" }} /> HSN / SAC Summary CSV</div>
                <div style={{ fontSize: 12.5, color: "var(--text-subtle)", marginTop: 4 }}>{hsnSummaryRows.length} grouped HSN/SAC rows</div>
              </button>
              <button type="button" className="card" style={{ textAlign: "left", cursor: "pointer" }} onClick={handleExportTdsCsv}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700 }}><Download size={17} style={{ color: "var(--danger)" }} /> TDS / Payroll CSV</div>
                <div style={{ fontSize: 12.5, color: "var(--text-subtle)", marginTop: 4 }}>{state.payrollRuns.length} payroll runs (24Q/26Q)</div>
              </button>
              <button type="button" className="card" style={{ textAlign: "left", cursor: "pointer" }} onClick={handleExportTally}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700 }}><FileCode size={17} style={{ color: "var(--info)" }} /> TallyPrime XML</div>
                <div style={{ fontSize: 12.5, color: "var(--text-subtle)", marginTop: 4 }}>All {allEntries.length} double-entry vouchers</div>
              </button>
            </div>

            {(() => {
              const t13 = buildGstr1Table13Summary(
                state.invoices
                  .filter((i) => !i.is_deleted)
                  .map((i) => ({
                    docType: i.doc_type,
                    number: i.invoice_number,
                    status: i.status,
                  })),
              );
              return (
                <div className="summary-box" style={{ gap: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <strong style={{ fontSize: 15 }}>GSTR-1 Table 13 — Documents Issued (Serial Summary)</strong>
                    <span className="badge badge-indigo">{t13.length} active series</span>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Nature of Document</th>
                          <th>Sr. No. From</th>
                          <th>Sr. No. To</th>
                          <th className="num">Total Number</th>
                          <th className="num">Cancelled</th>
                          <th className="num">Net Issued</th>
                        </tr>
                      </thead>
                      <tbody>
                        {t13.length === 0 ? (
                          <tr><td colSpan={6} className="empty-state">No finalized documents yet.</td></tr>
                        ) : t13.map((r) => (
                          <tr key={r.docType}>
                            <td><strong>{r.nature}</strong></td>
                            <td className="mono">{r.fromSerial}</td>
                            <td className="mono">{r.toSerial}</td>
                            <td className="num">{r.totalIssued}</td>
                            <td className="num" style={{ color: r.cancelled > 0 ? "var(--danger)" : undefined }}>{r.cancelled}</td>
                            <td className="num"><strong style={{ color: "var(--success)" }}>{r.netIssued}</strong></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {tab === "tally" && (
          <div className="grid-2">
            <div className="summary-box">
              <strong style={{ fontSize: 15 }}>TallyPrime One-Click Export</strong>
              <p style={{ margin: 0, fontSize: 13, color: "var(--text-subtle)" }}>
                Exports all {allEntries.length} Sales, Purchase (with Input GST ITC), Receipt, Contra, Journal, and Payroll vouchers as TallyPrime-compatible XML (`Gateway → Import Data → Vouchers`).
              </p>
              <button className="btn btn-primary" style={{ width: "fit-content" }} onClick={handleExportTally}>
                <FileCode size={15} /> Download TallyPrime XML
              </button>
            </div>

            <div className="summary-box">
              <strong style={{ fontSize: 15 }}>NIC E-Invoice v1.1 & E-Way Bill JSON</strong>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {state.invoices.filter((i) => i.doc_type === "tax_invoice").map((inv) => (
                  <div key={inv.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span className="mono">{inv.invoice_number} ({formatInr(inv.total_amount)})</span>
                    <div className="toolbar" style={{ gap: 6 }}>
                      <button className="btn btn-sm" onClick={() => handleExportEInvoice(inv.id)}>
                        <Download size={13} /> E-Inv
                      </button>
                      <button className="btn btn-sm" onClick={() => handleExportEWayBill(inv.id)}>
                        <Download size={13} /> E-Way
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {showGstr3bPrint && (
        <div className="modal-backdrop" onClick={() => setShowGstr3bPrint(false)}>
          <div className="modal wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header no-print">
              <h3>GSTR-3B Tax Computation Summary (CA Filing Copy)</h3>
              <button type="button" className="btn btn-sm" onClick={() => setShowGstr3bPrint(false)}>
                <X size={15} />
              </button>
            </div>
            <div className="modal-body">
              <div className="invoice-paper theme-classic">
                <div className="invoice-paper-head">
                  <div>
                    <h2>{state.company.legal_name}</h2>
                    <div style={{ fontSize: 12.5 }}>GSTIN: <strong>{state.company.gstin ?? "Unregistered"}</strong></div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontWeight: 800, fontSize: 16 }}>GSTR-3B SUMMARY</div>
                    <div style={{ fontSize: 12 }}>
                      Period: {taxFrom || "Start"} to {taxTo || "Present"}
                    </div>
                  </div>
                </div>
                <table>
                  <thead>
                    <tr>
                      <th>Nature of Supply</th>
                      <th className="num">Taxable Value (₹)</th>
                      <th className="num">CGST (₹)</th>
                      <th className="num">SGST (₹)</th>
                      <th className="num">IGST (₹)</th>
                      <th className="num">Total Tax (₹)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><strong>3.1 Outward Taxable Supplies (Net of Credit Notes)</strong></td>
                      <td className="num">{formatInr(taxOutTaxable)}</td>
                      <td className="num">{formatInr(taxOutCgst)}</td>
                      <td className="num">{formatInr(taxOutSgst)}</td>
                      <td className="num">{formatInr(taxOutIgst)}</td>
                      <td className="num"><strong>{formatInr(taxOutTotal)}</strong></td>
                    </tr>
                    <tr>
                      <td><strong>4. Eligible Input Tax Credit (ITC) — Purchases</strong></td>
                      <td className="num">{formatInr(taxPurchases.reduce((s, e) => s + e.taxable_amount, 0))}</td>
                      <td className="num">{formatInr(taxInCgst)}</td>
                      <td className="num">{formatInr(taxInSgst)}</td>
                      <td className="num">{formatInr(taxInIgst)}</td>
                      <td className="num" style={{ color: "#059669" }}><strong>−{formatInr(taxInTotal)}</strong></td>
                    </tr>
                    <tr style={{ fontWeight: 800, background: "#f1f5f9" }}>
                      <td colSpan={5}>Net GST Payable in Cash (Output Tax − Input ITC)</td>
                      <td className="num">{formatInr(taxNetPayable)}</td>
                    </tr>
                  </tbody>
                </table>
                <div style={{ marginTop: 14, fontSize: 12.5 }}>
                  <strong>In Words:</strong> {amountInWordsInr(taxNetPayable)}
                </div>
                <div style={{ marginTop: 28, display: "flex", justifyContent: "space-between", fontSize: 12, color: "#475569" }}>
                  <span>Prepared by PrintBill Pro — Verify with CA prior to portal filing</span>
                  <span>Authorised Signatory</span>
                </div>
              </div>
            </div>
            <div className="modal-footer no-print">
              <button type="button" className="btn" onClick={() => setShowGstr3bPrint(false)}>Close</button>
              <button type="button" className="btn btn-primary" onClick={() => window.print()}>
                <Printer size={14} /> Print / Save PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === "gstr9" && (() => {
        const startYear = Number(gstr9Fy.split("-")[0]) || new Date().getFullYear();
        const fyStart = `${startYear}-04-01`;
        const fyEnd = `${startYear + 1}-03-31`;
        const inFy = (iso: string) => {
          const d = iso.slice(0, 10);
          return d >= fyStart && d <= fyEnd;
        };
        const fyInvs = state.invoices.filter(
          (i) =>
            !i.is_deleted &&
            i.status === "finalized" &&
            i.doc_type !== "delivery_challan" &&
            !state.invoiceExtras[i.id]?.is_proforma &&
            inFy(i.invoice_date),
        );
        const b2b = fyInvs.filter((i) => i.doc_type !== "credit_note" && i.doc_type !== "bill_of_supply" && Boolean(i.customer_gstin_snapshot) && !state.invoiceExtras[i.id]?.is_lut_export);
        const b2c = fyInvs.filter((i) => i.doc_type !== "credit_note" && i.doc_type !== "bill_of_supply" && !i.customer_gstin_snapshot && !state.invoiceExtras[i.id]?.is_lut_export);
        const lut = fyInvs.filter((i) => i.doc_type !== "credit_note" && Boolean(state.invoiceExtras[i.id]?.is_lut_export));
        const exempt = fyInvs.filter((i) => i.doc_type === "bill_of_supply");
        const cns = fyInvs.filter((i) => i.doc_type === "credit_note");
        const rcmInvs = fyInvs.filter((i) => i.doc_type !== "credit_note" && Boolean(state.invoiceExtras[i.id]?.is_rcm));
        const fyExps = state.expenses.filter((e) => inFy(e.date));

        const sumTax = (arr: typeof fyInvs) => ({
          taxable: arr.reduce((s, i) => s + i.taxable_amount, 0),
          cgst: arr.reduce((s, i) => s + i.cgst_amount, 0),
          sgst: arr.reduce((s, i) => s + i.sgst_amount, 0),
          igst: arr.reduce((s, i) => s + i.igst_amount, 0),
        });
        const b2bSum = sumTax(b2b);
        const b2cSum = sumTax(b2c);
        const lutSum = sumTax(lut);
        const exSum = sumTax(exempt);
        const cnSum = sumTax(cns);
        const rcmSum = sumTax(rcmInvs);
        const netOut = {
          taxable: b2bSum.taxable + b2cSum.taxable + lutSum.taxable + exSum.taxable - cnSum.taxable,
          cgst: b2bSum.cgst + b2cSum.cgst - cnSum.cgst,
          sgst: b2bSum.sgst + b2cSum.sgst - cnSum.sgst,
          igst: b2bSum.igst + b2cSum.igst - cnSum.igst,
        };
        const itcSum = {
          cgst: fyExps.reduce((s, e) => s + (e.cgst_amount || 0), 0),
          sgst: fyExps.reduce((s, e) => s + (e.sgst_amount || 0), 0),
          igst: fyExps.reduce((s, e) => s + (e.igst_amount || 0), 0),
        };
        const totalOutTax = netOut.cgst + netOut.sgst + netOut.igst;
        const totalItcTax = itcSum.cgst + itcSum.sgst + itcSum.igst;
        const annualRows = [
          ["4B — Supplies made to registered persons (B2B)", b2bSum.taxable, b2bSum.cgst, b2bSum.sgst, b2bSum.igst],
          ["4A — Supplies made to unregistered persons (B2C)", b2cSum.taxable, b2cSum.cgst, b2cSum.sgst, b2cSum.igst],
          ["4C — Zero-rated supplies under LUT (Exports)", lutSum.taxable, 0, 0, 0],
          ["4I — Less: Credit Notes issued", -cnSum.taxable, -cnSum.cgst, -cnSum.sgst, -cnSum.igst],
          ["5D — Exempt / Bill of Supply", exSum.taxable, 0, 0, 0],
          ["4G — Reverse Charge (RCM) supplies (info)", rcmSum.taxable, rcmSum.cgst, rcmSum.sgst, rcmSum.igst],
        ] as const;

        return (
          <div className="card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div className="toolbar" style={{ justifyContent: "space-between" }}>
              <div>
                <strong style={{ fontSize: 15 }}>GSTR-9 Annual GST Return Summary</strong>
                <div style={{ fontSize: 12.5, color: "var(--text-subtle)" }}>
                  Auto-consolidated annual roll-up for CA filing ({fyStart} to {fyEnd})
                </div>
              </div>
              <div className="toolbar" style={{ gap: 8 }}>
                <select className="select" style={{ width: 135 }} value={gstr9Fy} onChange={(e) => setGstr9Fy(e.target.value)}>
                  <option value="2024-25">FY 2024-25</option>
                  <option value="2025-26">FY 2025-26</option>
                  <option value="2026-27">FY 2026-27</option>
                  <option value="2027-28">FY 2027-28</option>
                </select>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    downloadCsv(
                      `gstr9-annual-FY${gstr9Fy}.csv`,
                      ["Table / Section", "Taxable Value", "CGST", "SGST", "IGST", "Total Tax"],
                      [
                        ...annualRows.map(([lbl, t, c, s, i]) => [lbl, t.toFixed(2), c.toFixed(2), s.toFixed(2), i.toFixed(2), (c + s + i).toFixed(2)]),
                        ["Net Outward Liability", netOut.taxable.toFixed(2), netOut.cgst.toFixed(2), netOut.sgst.toFixed(2), netOut.igst.toFixed(2), totalOutTax.toFixed(2)],
                        ["6A — Total ITC Availed (Purchases)", "", itcSum.cgst.toFixed(2), itcSum.sgst.toFixed(2), itcSum.igst.toFixed(2), totalItcTax.toFixed(2)],
                        ["Net Cash Tax Payable / (ITC Credit)", "", (netOut.cgst - itcSum.cgst).toFixed(2), (netOut.sgst - itcSum.sgst).toFixed(2), (netOut.igst - itcSum.igst).toFixed(2), (totalOutTax - totalItcTax).toFixed(2)],
                      ],
                    )
                  }
                >
                  <Download size={14} /> Export GSTR-9 CSV
                </button>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
                  <Printer size={14} /> Print Summary
                </button>
              </div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>GSTR-9 Table / Description</th>
                    <th className="num">Taxable Value</th>
                    <th className="num">CGST</th>
                    <th className="num">SGST</th>
                    <th className="num">IGST</th>
                    <th className="num">Total Tax</th>
                  </tr>
                </thead>
                <tbody>
                  {annualRows.map(([label, t, c, s, i]) => (
                    <tr key={label}>
                      <td>{label}</td>
                      <td className="num">{formatInr(t)}</td>
                      <td className="num">{formatInr(c)}</td>
                      <td className="num">{formatInr(s)}</td>
                      <td className="num">{formatInr(i)}</td>
                      <td className="num"><strong>{formatInr(c + s + i)}</strong></td>
                    </tr>
                  ))}
                  <tr style={{ background: "var(--surface-muted)", fontWeight: 700 }}>
                    <td>Net Annual Outward Liability (Part II)</td>
                    <td className="num">{formatInr(netOut.taxable)}</td>
                    <td className="num">{formatInr(netOut.cgst)}</td>
                    <td className="num">{formatInr(netOut.sgst)}</td>
                    <td className="num">{formatInr(netOut.igst)}</td>
                    <td className="num">{formatInr(totalOutTax)}</td>
                  </tr>
                  <tr style={{ color: "var(--success)", fontWeight: 600 }}>
                    <td>6A — Input Tax Credit Availed (Part III)</td>
                    <td className="num">—</td>
                    <td className="num">−{formatInr(itcSum.cgst)}</td>
                    <td className="num">−{formatInr(itcSum.sgst)}</td>
                    <td className="num">−{formatInr(itcSum.igst)}</td>
                    <td className="num">−{formatInr(totalItcTax)}</td>
                  </tr>
                  <tr style={{ fontWeight: 800 }}>
                    <td>{totalOutTax - totalItcTax >= 0 ? "Net Annual Tax Payable (Cash)" : "Annual ITC Credit Carried Forward"}</td>
                    <td className="num">—</td>
                    <td className="num">{formatInr(netOut.cgst - itcSum.cgst)}</td>
                    <td className="num">{formatInr(netOut.sgst - itcSum.sgst)}</td>
                    <td className="num">{formatInr(netOut.igst - itcSum.igst)}</td>
                    <td className="num" style={{ color: totalOutTax - totalItcTax >= 0 ? "var(--primary)" : "var(--success)" }}>
                      {formatInr(Math.abs(totalOutTax - totalItcTax))}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {showEmpModal && (
        <div className="modal-backdrop" onClick={() => setShowEmpModal(false)}>
          <form className="modal" style={{ maxWidth: 640 }} onClick={(e) => e.stopPropagation()} onSubmit={handleSaveEmployeeForm}>
            <div className="modal-header">
              <h3>{editingEmp ? `Edit Employee — ${editingEmp.name}` : "Add Staff Employee"}</h3>
              <button type="button" className="btn btn-sm" aria-label="Close" title="Close" onClick={() => setShowEmpModal(false)}><X size={15} /></button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field"><label>Full Name *</label><input className="input" required value={empName} onChange={(e) => setEmpName(e.target.value)} placeholder="e.g. Ramesh Yadav" /></div>
                <div className="field"><label>Designation / Role *</label><input className="input" required value={empDesig} onChange={(e) => setEmpDesig(e.target.value)} placeholder="e.g. Binding Operator" /></div>
                <div className="field"><label>Phone</label><input className="input" value={empPhone} onChange={(e) => setEmpPhone(e.target.value)} placeholder="+91 98..." /></div>
                <div className="field"><label>Joining Date</label><input className="input" type="date" value={empJoinDate} onChange={(e) => setEmpJoinDate(e.target.value)} /></div>
                <div className="field"><label>Monthly Basic (₹)</label><input className="input" type="number" min="0" value={empBasic} onChange={(e) => setEmpBasic(e.target.value)} /></div>
                <div className="field"><label>Monthly Allowance (₹)</label><input className="input" type="number" min="0" value={empAllow} onChange={(e) => setEmpAllow(e.target.value)} /></div>
                <div className="field">
                  <label>PF Option</label>
                  <select
                    className="select"
                    value={empPfEnabled ? "yes" : "no"}
                    onChange={(e) => {
                      const on = e.target.value === "yes";
                      setEmpPfEnabled(on);
                      if (on && (!Number(empPf) || Number(empPf) <= 0)) setEmpPf("12");
                    }}
                  >
                    <option value="no">Without PF (0% — Exempt)</option>
                    <option value="yes">With PF (Deduct %)</option>
                  </select>
                </div>
                {empPfEnabled && (
                  <div className="field">
                    <label>PF Rate (%)</label>
                    <input className="input" type="number" min="0.5" max="100" step="0.5" value={empPf} onChange={(e) => setEmpPf(e.target.value)} placeholder="12" />
                  </div>
                )}
                <div className="field">
                  <label>TDS Section (Optional)</label>
                  <select className="select" value={empTds} onChange={(e) => setEmpTds(e.target.value)}>
                    <option value="">None (Salaried)</option>
                    {Object.entries(TDS_SECTIONS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </select>
                </div>
                <div className="field"><label>Bank Account No.</label><input className="input mono" value={empBankAcct} onChange={(e) => setEmpBankAcct(e.target.value)} /></div>
                <div className="field"><label>IFSC Code</label><input className="input mono" value={empIfsc} onChange={(e) => setEmpIfsc(e.target.value)} /></div>
                <div className="field"><label>UPI ID</label><input className="input mono" value={empUpi} onChange={(e) => setEmpUpi(e.target.value)} placeholder="name@upi" /></div>
                <div className="field"><label>Opening Advance Balance (₹)</label><input className="input" type="number" min="0" value={empOpeningAdv} onChange={(e) => setEmpOpeningAdv(e.target.value)} /></div>
                <div className="field">
                  <label>Assigned Branch</label>
                  <select className="select" value={empBranchId} onChange={(e) => setEmpBranchId(e.target.value)}>
                    {state.branches.map((b) => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}
                  </select>
                </div>
                <div className="field"><label>Biometric / QR Code</label><input className="input mono" value={empBioCode} onChange={(e) => setEmpBioCode(e.target.value)} placeholder="E01" /></div>
                <div className="field"><label>Notes</label><input className="input" value={empNotes} onChange={(e) => setEmpNotes(e.target.value)} placeholder="Shift / skills / ID notes" /></div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setShowEmpModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">{editingEmp ? "Update Employee" : "Save Employee"}</button>
            </div>
          </form>
        </div>
      )}

      {showAdvModal && (
        <div className="modal-backdrop" onClick={() => { setEditingAdv(null); setShowAdvModal(false); }}>
          <form className="modal" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()} onSubmit={handleSaveAdvanceForm}>
            <div className="modal-header">
              <h3>{editingAdv ? "Edit Staff Salary Advance" : "Give Staff Salary Advance"}</h3>
              <button type="button" className="btn btn-sm" aria-label="Close" title="Close" onClick={() => { setEditingAdv(null); setShowAdvModal(false); }}><X size={15} /></button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field span-2">
                  <label>Employee *</label>
                  <select className="select" value={advEmpId} onChange={(e) => setAdvEmpId(e.target.value)}>
                    {state.employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name} (Pending Adv: {formatInr(getEmpAdvanceStats(e.id).pending)})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field"><label>Date *</label><input className="input" type="date" required value={advDate} onChange={(e) => setAdvDate(e.target.value)} /></div>
                <div className="field"><label>Advance Amount (₹) *</label><input className="input" type="number" required min="1" step="0.01" value={advAmount} onChange={(e) => setAdvAmount(e.target.value)} placeholder="2000" /></div>
                <div className="field">
                  <label>Mode</label>
                  <select className="select" value={advMode} onChange={(e) => setAdvMode(e.target.value as Payment["mode"])}>
                    <option value="upi">UPI</option>
                    <option value="cash">Cash</option>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="cheque">Cheque</option>
                  </select>
                </div>
                <div className="field"><label>Ref / UTR</label><input className="input mono" value={advRef} onChange={(e) => setAdvRef(e.target.value)} placeholder="ADV-..." /></div>
                <div className="field span-2"><label>Notes</label><input className="input" value={advNotes} onChange={(e) => setAdvNotes(e.target.value)} placeholder="Reason / recovery plan" /></div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => { setEditingAdv(null); setShowAdvModal(false); }}>Cancel</button>
              <button type="submit" className="btn btn-primary">{editingAdv ? "Update Advance" : "Record Advance"}</button>
            </div>
          </form>
        </div>
      )}

      {paySalaryEmp && (() => {
        const baseCalc = calcEmployeePay(paySalaryEmp);
        const effPfPct = paySalApplyPf ? (paySalaryEmp.pf_percent > 0 ? paySalaryEmp.pf_percent : 12) : 0;
        const effPf = paySalApplyPf ? (paySalaryEmp.pf_percent > 0 ? baseCalc.pf : Math.round((paySalaryEmp.monthly_basic * 12) / 100)) : 0;
        const calc = {
          ...baseCalc,
          pf: effPf,
          net: Math.max(0, Math.round((baseCalc.gross - effPf - baseCalc.tds) * 100) / 100),
        };
        const advStats = getEmpAdvanceStats(paySalaryEmp.id);
        const maxAdv = advStats.pending + (editingSalaryPayment?.advance_deducted ?? 0);
        const advDed = Math.min(maxAdv, Math.max(0, Number(paySalAdvDeduct) || 0), calc.net);
        const finalNet = Math.max(0, Math.round((calc.net - advDed) * 100) / 100);
        return (
          <div className="modal-backdrop" onClick={() => { setEditingSalaryPayment(null); setPaySalaryEmp(null); }}>
            <form className="modal" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()} onSubmit={handleSaveSalaryPayment}>
              <div className="modal-header">
                <h3>{editingSalaryPayment ? "Edit Salary Payout" : "Pay Salary"} — {paySalaryEmp.name} ({editingSalaryPayment?.month_key ?? attendanceMonth})</h3>
                <button type="button" className="btn btn-sm" aria-label="Close" title="Close" onClick={() => { setEditingSalaryPayment(null); setPaySalaryEmp(null); }}><X size={15} /></button>
              </div>
              <div className="modal-body" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div className="tabs" style={{ width: "fit-content" }}>
                  <button type="button" className={`tab ${!paySalApplyPf ? "active" : ""}`} onClick={() => setPaySalApplyPf(false)}>
                    Without PF (0%)
                  </button>
                  <button type="button" className={`tab ${paySalApplyPf ? "active" : ""}`} onClick={() => setPaySalApplyPf(true)}>
                    With PF ({paySalaryEmp.pf_percent > 0 ? paySalaryEmp.pf_percent : 12}%)
                  </button>
                </div>
                <div className="summary-box">
                  <div className="summary-row"><span>Adjusted Gross (LOP/OT incl.)</span><strong>{formatInr(calc.gross)}</strong></div>
                  <div className="summary-row">
                    <span>{paySalApplyPf ? `Less: PF (${effPfPct}%)` : "PF"} {calc.tds > 0 ? "+ TDS" : ""}</span>
                    <span style={{ color: calc.pf + calc.tds > 0 ? "var(--danger)" : "var(--text-subtle)" }}>
                      {calc.pf + calc.tds > 0 ? `−${formatInr(calc.pf + calc.tds)}` : "₹0.00 (No PF)"}
                    </span>
                  </div>
                  <div className="summary-row"><span>Pending Staff Advance</span><strong style={{ color: "#b45309" }}>{formatInr(advStats.pending)}</strong></div>
                  <div className="summary-row total"><span>Final Net to Pay</span><span>{formatInr(finalNet)}</span></div>
                </div>
                <div className="form-grid">
                  <div className="field"><label>Payment Date *</label><input className="input" type="date" required value={paySalDate} onChange={(e) => setPaySalDate(e.target.value)} /></div>
                  <div className="field">
                    <label>Payment Mode</label>
                    <select className="select" value={paySalMode} onChange={(e) => setPaySalMode(e.target.value as Payment["mode"])}>
                      <option value="bank_transfer">Bank Transfer</option>
                      <option value="upi">UPI</option>
                      <option value="cash">Cash</option>
                      <option value="cheque">Cheque</option>
                    </select>
                  </div>
                  <div className="field">
                    <label>Deduct Advance (max {formatInr(maxAdv)})</label>
                    <input className="input" type="number" min="0" max={maxAdv} step="0.01" value={paySalAdvDeduct} onChange={(e) => setPaySalAdvDeduct(e.target.value)} />
                  </div>
                  <div className="field"><label>Ref / UTR</label><input className="input mono" value={paySalRef} onChange={(e) => setPaySalRef(e.target.value)} placeholder="NEFT / UPI Ref" /></div>
                  <div className="field span-2"><label>Notes</label><input className="input" value={paySalNotes} onChange={(e) => setPaySalNotes(e.target.value)} /></div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn" onClick={() => { setEditingSalaryPayment(null); setPaySalaryEmp(null); }}>Cancel</button>
                <button type="submit" className="btn btn-primary">{editingSalaryPayment ? `Update Payout ${formatInr(finalNet)}` : `Confirm & Record ${formatInr(finalNet)}`}</button>
              </div>
            </form>
          </div>
        );
      })()}

      {statementEmp && (() => {
        const stats = getEmpAdvanceStats(statementEmp.id);
        const empAdvs = state.staffAdvances.filter((a) => a.employee_id === statementEmp.id);
        const empSals = state.staffSalaryPayments.filter((p) => p.employee_id === statementEmp.id);
        return (
          <div className="modal-backdrop" onClick={() => setStatementEmp(null)}>
            <div className="modal wide" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header no-print">
                <h3>Employee Salary & Advance Statement — {statementEmp.name}</h3>
                <button type="button" className="btn btn-sm" aria-label="Close" title="Close" onClick={() => setStatementEmp(null)}><X size={15} /></button>
              </div>
              <div className="modal-body">
                <div className="invoice-paper">
                  <div className="invoice-paper-head">
                    <div>
                      <h2>{state.company.legal_name}</h2>
                      <div style={{ fontSize: 12, color: "#475569" }}>Staff Salary & Advance Ledger Statement</div>
                    </div>
                    <div style={{ textAlign: "right", fontSize: 12 }}>
                      <strong>{statementEmp.name}</strong>
                      <div>{statementEmp.designation}</div>
                      {statementEmp.phone && <div>{statementEmp.phone}</div>}
                    </div>
                  </div>
                  <div className="summary-box" style={{ marginBottom: 14 }}>
                    <div className="summary-row"><span>Monthly Basic + Allowance</span><strong>{formatInr(statementEmp.monthly_basic + statementEmp.monthly_allowance)}</strong></div>
                    <div className="summary-row"><span>Total Advances Given (incl. opening)</span><strong>{formatInr(stats.opening + stats.given)}</strong></div>
                    <div className="summary-row"><span>Total Advance Deducted in Salary</span><span style={{ color: "#059669" }}>−{formatInr(stats.recovered)}</span></div>
                    <div className="summary-row total"><span>Current Pending Advance Balance</span><span>{formatInr(stats.pending)}</span></div>
                  </div>
                  <h4 style={{ margin: "10px 0 6px" }}>Salary Payouts ({empSals.length})</h4>
                  <div className="table-wrap" style={{ marginBottom: 12 }}>
                    <table>
                      <thead><tr><th>Month</th><th>Paid Date</th><th>Mode</th><th className="num">Gross</th><th className="num">Adv. Ded.</th><th className="num">Net Paid</th></tr></thead>
                      <tbody>
                        {empSals.length === 0 ? <tr><td colSpan={6}>No salary payouts recorded yet.</td></tr> : empSals.map((s) => (
                          <tr key={s.id}><td>{s.month_key}</td><td>{formatDate(s.pay_date)}</td><td>{s.mode}</td><td className="num">{formatInr(s.gross_amount)}</td><td className="num">−{formatInr(s.advance_deducted)}</td><td className="num"><strong>{formatInr(s.net_paid)}</strong></td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <h4 style={{ margin: "10px 0 6px" }}>Advances Given ({empAdvs.length})</h4>
                  <div className="table-wrap">
                    <table>
                      <thead><tr><th>Date</th><th>Mode</th><th>Ref #</th><th>Notes</th><th className="num">Amount</th></tr></thead>
                      <tbody>
                        {empAdvs.length === 0 ? <tr><td colSpan={5}>No advances given.</td></tr> : empAdvs.map((a) => (
                          <tr key={a.id}><td>{formatDate(a.date)}</td><td>{a.mode}</td><td className="mono">{a.reference_no}</td><td>{a.notes || "—"}</td><td className="num"><strong>{formatInr(a.amount)}</strong></td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
              <div className="modal-footer no-print">
                <button type="button" className="btn" onClick={() => setStatementEmp(null)}>Close</button>
                <button type="button" className="btn btn-primary" onClick={() => window.print()}><Printer size={14} /> Print Statement PDF</button>
              </div>
            </div>
          </div>
        );
      })()}

      {confirmDialog && (
        <ConfirmDialog dialog={confirmDialog} onClose={() => setConfirmDialog(null)} />
      )}

      {payslipEmp && (() => {
        const pay = calcEmployeePay(payslipEmp);
        const [yr, mo] = attendanceMonth.split("-").map(Number);
        const month = new Date(yr || new Date().getFullYear(), (mo || new Date().getMonth() + 1) - 1, 1).toLocaleString("en-IN", { month: "long", year: "numeric" });
        return (
          <div className="modal-backdrop" onClick={() => setPayslipEmp(null)}>
            <div className="modal" style={{ maxWidth: 620 }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-header no-print">
                <h3>Salary Payslip — {payslipEmp.name}</h3>
                <button type="button" className="btn btn-sm" onClick={() => setPayslipEmp(null)}>
                  <X size={15} />
                </button>
              </div>
              <div className="modal-body">
                <div className="invoice-paper">
                  <div className="invoice-paper-head">
                    <div>
                      <h2>{state.company.legal_name}</h2>
                      <div style={{ fontSize: 12, color: "#475569" }}>Employee Salary Slip</div>
                    </div>
                    <div style={{ textAlign: "right", fontSize: 12.5 }}>
                      <strong>{month}</strong>
                      <div>{payslipEmp.designation}</div>
                    </div>
                  </div>
                  <div className="summary-box">
                    <div className="summary-row"><span>Employee Name</span><strong>{payslipEmp.name}</strong></div>
                    <div className="summary-row"><span>Attendance (Days / Present / LOP / OT)</span><strong>{pay.att.working_days} / {pay.att.present_days} / {pay.att.lop_days} / {pay.att.overtime_hours}h</strong></div>
                    <div className="summary-row"><span>Basic Salary</span><span>{formatInr(payslipEmp.monthly_basic)}</span></div>
                    <div className="summary-row"><span>Allowances</span><span>{formatInr(payslipEmp.monthly_allowance)}</span></div>
                    {pay.lopDeduction > 0 && (
                      <div className="summary-row" style={{ color: "#dc2626" }}><span>Less: LOP ({pay.att.lop_days} day)</span><span>−{formatInr(pay.lopDeduction)}</span></div>
                    )}
                    {pay.permDeduction > 0 && (
                      <div className="summary-row" style={{ color: "#dc2626" }}><span>Less: Permission ({pay.att.permission_hours} hrs)</span><span>−{formatInr(pay.permDeduction)}</span></div>
                    )}
                    {pay.otPay > 0 && (
                      <div className="summary-row" style={{ color: "#059669" }}><span>Add: Overtime ({pay.att.overtime_hours} hrs)</span><span>+{formatInr(pay.otPay)}</span></div>
                    )}
                    <div className="summary-row" style={{ fontWeight: 700, borderTop: "1px solid #cbd5e1", paddingTop: 6 }}><span>Gross Earnings</span><span>{formatInr(pay.gross)}</span></div>
                    <div className="summary-row" style={{ color: "#dc2626" }}><span>Less: PF ({payslipEmp.pf_percent}%)</span><span>−{formatInr(pay.pf)}</span></div>
                    {pay.tds > 0 && <div className="summary-row" style={{ color: "#dc2626" }}><span>Less: TDS ({payslipEmp.tds_section})</span><span>−{formatInr(pay.tds)}</span></div>}
                    {(() => {
                      const paidRec = state.staffSalaryPayments.find(
                        (p) => p.employee_id === payslipEmp.id && p.month_key === attendanceMonth,
                      );
                      const advDed = paidRec?.advance_deducted ?? 0;
                      const finalNet = paidRec ? paidRec.net_paid : pay.net;
                      return (
                        <>
                          {advDed > 0 && (
                            <div className="summary-row" style={{ color: "#b45309" }}>
                              <span>Less: Staff Advance Recovered</span>
                              <span>−{formatInr(advDed)}</span>
                            </div>
                          )}
                          <div className="summary-row total"><span>Net Pay</span><span>{formatInr(finalNet)}</span></div>
                          <div style={{ fontSize: 12, color: "#475569" }}><strong>In Words:</strong> {amountInWordsInr(finalNet)}</div>
                          {paidRec && (
                            <div style={{ fontSize: 11.5, color: "#059669", marginTop: 4 }}>
                              Paid on {formatDate(paidRec.pay_date)} via {paidRec.mode.replace("_", " ").toUpperCase()} • Ref: {paidRec.reference_no}
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>
              </div>
              <div className="modal-footer no-print">
                <button type="button" className="btn" onClick={() => setPayslipEmp(null)}>Close</button>
                <button type="button" className="btn btn-primary" onClick={() => window.print()}>
                  <Printer size={14} /> Print / PDF
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
}
