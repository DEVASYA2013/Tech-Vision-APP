import { FeePayment, InstituteSettings, Student } from '../types';
import { formatWhatsAppPhone } from './birthdayHelpers';
import {
  formatDate,
  formatINR,
  getCycleDateForMonthOffset,
  getStudentFeeReminderInfo,
} from './formatters';

export type ReceiptFormat = 'statement' | 'executive_blue' | 'classic';

export function parseSavedReceiptFormat(): ReceiptFormat {
  try {
    const saved = localStorage.getItem('tv_receipt_format');
    if (saved === 'classic' || saved === 'executive_blue' || saved === 'statement') {
      return saved;
    }
    return 'statement';
  } catch {
    return 'statement';
  }
}

export interface ReceiptInstallmentItem {
  receiptNo: string;
  date: string;
  method: string;
  amount: number;
  isCurrent: boolean;
}

export interface ReceiptLedgerSummary {
  netCourseFee: number;
  discount: number;
  grossCourseFee: number;
  previouslyPaid: number;
  thisReceiptAmount: number;
  totalPaidIncludingThis: number;
  remainingFees: number;
  priorInstallmentAmounts: number[];
  totalPaidFormulaUI: string;
  totalPaidFormulaPDF: string;
  nextPaymentDates: string[];
  nextDueStatusText: string;
  installmentHistory: ReceiptInstallmentItem[];
}

function formatRsSimple(amount: number): string {
  const num = Number(amount || 0);
  if (isNaN(num)) return 'Rs. 0';
  return `Rs. ${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(num)}`;
}

/**
 * Resolves the Student record associated with a FeePayment.
 */
export function findStudentForPayment(
  payment: FeePayment,
  students: Student[]
): Student | undefined {
  const pid = (payment.studentId || '').trim().toLowerCase();
  if (pid) {
    const byId = students.find(
      (s) =>
        (s.studentId || '').trim().toLowerCase() === pid ||
        (s.grNo || '').trim().toLowerCase() === pid ||
        (s.id || '').trim().toLowerCase() === pid
    );
    if (byId) return byId;
  }

  const pName = (payment.studentName || '').trim().toLowerCase();
  if (pName) {
    return students.find((s) => (s.fullName || '').trim().toLowerCase() === pName);
  }

  return undefined;
}

/**
 * Computes exact chronological fee statement totals for a given receipt:
 * - Net Course Fee (e.g. 8000)
 * - Previously Paid before this receipt (e.g. 2000)
 * - This Receipt Amount (e.g. 3000)
 * - Total Fees Paid Including This Receipt (e.g. 2000 + 3000 = 5000)
 * - Remaining Fees after this receipt (e.g. 3000)
 * - Next upcoming payment due dates (DD/MM/YYYY)
 */
export function computeReceiptLedgerSummary(
  payment: FeePayment,
  student: Student | undefined,
  allPayments: FeePayment[] = []
): ReceiptLedgerSummary {
  const studentKeys = new Set<string>();
  if (student?.studentId) studentKeys.add(student.studentId.trim().toLowerCase());
  if (student?.grNo) studentKeys.add(student.grNo.trim().toLowerCase());
  if (student?.id) studentKeys.add(student.id.trim().toLowerCase());
  if (payment.studentId) studentKeys.add(payment.studentId.trim().toLowerCase());

  const validStudentPayments = allPayments
    .filter((p) => !p.isReversal && studentKeys.has((p.studentId || '').trim().toLowerCase()))
    .sort((a, b) => {
      const dateCmp = (a.paymentDate || '').localeCompare(b.paymentDate || '');
      if (dateCmp !== 0) return dateCmp;
      const createdCmp = (a.createdAt || '').localeCompare(b.createdAt || '');
      if (createdCmp !== 0) return createdCmp;
      return (a.receiptNo || '').localeCompare(b.receiptNo || '');
    });

  const discount = Math.max(0, Number(student?.discount || 0));
  const currentReceiptAmount = payment.isReversal ? 0 : Number(payment.amount || 0);

  let netCourseFee = student
    ? Number(student.netPayable ?? Math.max(0, Number(student.totalCourseFee || 0) - discount))
    : currentReceiptAmount;

  const grossCourseFee = student
    ? Number(student.totalCourseFee || 0) > 0
      ? Number(student.totalCourseFee)
      : netCourseFee + discount
    : netCourseFee + discount;

  let previouslyPaid = 0;
  let priorInstallmentAmounts: number[] = [];
  let installmentHistory: ReceiptInstallmentItem[] = [];

  if (payment.isReversal) {
    previouslyPaid = Number(student?.paidAmount || 0);
  } else {
    const idx = validStudentPayments.findIndex((p) => p.id === payment.id);
    if (idx >= 0) {
      const totalAllValidPayments = validStudentPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
      const unloggedOpeningPaid = student
        ? Math.max(0, Number(student.paidAmount || 0) - totalAllValidPayments)
        : 0;
      const priorList = validStudentPayments.slice(0, idx);
      priorInstallmentAmounts = [
        ...(unloggedOpeningPaid > 0 ? [unloggedOpeningPaid] : []),
        ...priorList.map((p) => Number(p.amount || 0)),
      ];
      previouslyPaid = priorInstallmentAmounts.reduce((s, amt) => s + amt, 0);
      installmentHistory = [
        ...(unloggedOpeningPaid > 0
          ? [
              {
                receiptNo: 'OPENING',
                date: student?.admissionDate || payment.paymentDate,
                method: 'Admission',
                amount: unloggedOpeningPaid,
                isCurrent: false,
              },
            ]
          : []),
        ...validStudentPayments.slice(0, idx + 1).map((p) => ({
          receiptNo: p.receiptNo,
          date: p.paymentDate,
          method: (p.paymentMethod || 'cash').replace(/_/g, ' ').toUpperCase(),
          amount: Number(p.amount || 0),
          isCurrent: p.id === payment.id,
        })),
      ];
    } else {
      const totalLogged = validStudentPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
      const unloggedOpeningPaid = student
        ? Math.max(0, Number(student.paidAmount || 0) - (totalLogged + currentReceiptAmount))
        : 0;
      priorInstallmentAmounts = [
        ...(unloggedOpeningPaid > 0 ? [unloggedOpeningPaid] : []),
        ...validStudentPayments.map((p) => Number(p.amount || 0)),
      ];
      previouslyPaid = priorInstallmentAmounts.reduce((s, amt) => s + amt, 0);
      installmentHistory = [
        ...(unloggedOpeningPaid > 0
          ? [
              {
                receiptNo: 'OPENING',
                date: student?.admissionDate || payment.paymentDate,
                method: 'Admission',
                amount: unloggedOpeningPaid,
                isCurrent: false,
              },
            ]
          : []),
        ...validStudentPayments.map((p) => ({
          receiptNo: p.receiptNo,
          date: p.paymentDate,
          method: (p.paymentMethod || 'cash').replace(/_/g, ' ').toUpperCase(),
          amount: Number(p.amount || 0),
          isCurrent: false,
        })),
        {
          receiptNo: payment.receiptNo,
          date: payment.paymentDate,
          method: (payment.paymentMethod || 'cash').replace(/_/g, ' ').toUpperCase(),
          amount: currentReceiptAmount,
          isCurrent: true,
        },
      ];
    }
  }

  const totalPaidIncludingThis = payment.isReversal
    ? previouslyPaid
    : previouslyPaid + currentReceiptAmount;

  if (!student) {
    netCourseFee = totalPaidIncludingThis;
  }

  const remainingFees = Math.max(0, netCourseFee - totalPaidIncludingThis);

  const totalPaidFormulaUI =
    previouslyPaid > 0
      ? `${formatINR(previouslyPaid)} + ${formatINR(currentReceiptAmount)} = ${formatINR(totalPaidIncludingThis)}`
      : `${formatINR(0)} + ${formatINR(currentReceiptAmount)} = ${formatINR(totalPaidIncludingThis)}`;

  const totalPaidFormulaPDF =
    previouslyPaid > 0
      ? `${formatRsSimple(previouslyPaid)} + ${formatRsSimple(currentReceiptAmount)} = ${formatRsSimple(totalPaidIncludingThis)}/-`
      : `${formatRsSimple(0)} + ${formatRsSimple(currentReceiptAmount)} = ${formatRsSimple(totalPaidIncludingThis)}/-`;

  // Compute next 3 upcoming monthly payment due dates if balance remains
  let nextPaymentDates: string[] = [];
  let nextDueStatusText = 'All Course Fees Cleared';

  if (student && remainingFees > 0) {
    const paymentHistory = allPayments.length > 0 ? allPayments : [payment];
    const reminder = getStudentFeeReminderInfo(
      {
        ...student,
        outstandingBalance: remainingFees,
      },
      paymentHistory
    );
    const hasManualOverride =
      Boolean(student.feeReminderDate) && /^\d{4}-\d{2}-\d{2}$/.test(student.feeReminderDate!);

    const rawDates = hasManualOverride
      ? [
          student.feeReminderDate!,
          getCycleDateForMonthOffset(student.feeReminderDate!, 1),
          getCycleDateForMonthOffset(student.feeReminderDate!, 2),
        ]
      : [
          getCycleDateForMonthOffset(reminder.anchorDate, reminder.currentCycleIndex),
          getCycleDateForMonthOffset(reminder.anchorDate, reminder.currentCycleIndex + 1),
          getCycleDateForMonthOffset(reminder.anchorDate, reminder.currentCycleIndex + 2),
        ];

    nextPaymentDates = rawDates.map((d) => formatDate(d));
    nextDueStatusText = reminder.statusText;
  }

  return {
    netCourseFee,
    discount,
    grossCourseFee,
    previouslyPaid,
    thisReceiptAmount: currentReceiptAmount,
    totalPaidIncludingThis,
    remainingFees,
    priorInstallmentAmounts,
    totalPaidFormulaUI,
    totalPaidFormulaPDF,
    nextPaymentDates,
    nextDueStatusText,
    installmentHistory,
  };
}

/**
 * Formats the student's mobile number for wa.me links, or returns null if invalid/missing.
 */
export function getPaymentStudentWhatsAppPhone(
  payment: FeePayment,
  students: Student[],
  explicitStudent?: Student
): string | null {
  const target = explicitStudent || findStudentForPayment(payment, students);
  return formatWhatsAppPhone(target?.mobile);
}

export function isAdmissionFeePayment(payment: FeePayment): boolean {
  return /admission/i.test(payment.remarks || '');
}

/**
 * Returns a direct https://wa.me/<phone> URL for opening the particular student's
 * WhatsApp chat WITHOUT pre-filling or writing any text message.
 */
export function buildFeeReceiptWhatsAppUrl(
  _payment: FeePayment,
  student: Student | undefined,
  _settings?: InstituteSettings
): string | null {
  const waPhone = formatWhatsAppPhone(student?.mobile);
  if (!waPhone) return null;
  return `https://wa.me/${waPhone}`;
}
