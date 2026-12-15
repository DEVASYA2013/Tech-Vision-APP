import { FeePayment, InstituteSettings, Student } from '../types';
import { formatWhatsAppPhone } from './birthdayHelpers';
import { formatDate, formatINR, numberToWordsINR } from './formatters';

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

/**
 * Builds the WhatsApp message for an official fee payment receipt.
 */
export function buildFeeReceiptWhatsAppMessage(
  payment: FeePayment,
  student: Student | undefined,
  settings: InstituteSettings
): string {
  const instituteName = settings.instituteName || 'Tech Vision Computer Class';
  const studentName = student?.fullName || payment.studentName;
  const studentIdLabel = student?.grNo || student?.studentId || payment.studentId;
  const modeLabel = payment.paymentMethod.replace(/_/g, ' ').toUpperCase();

  const lines: string[] = [
    `🧾 *OFFICIAL FEE RECEIPT*`,
    `*${instituteName}*`,
    ``,
    `Hello *${studentName}*!`,
    `Thank you for your fee payment. Here are your receipt details:`,
    ``,
    `• *Receipt No:* ${payment.receiptNo}`,
    `• *Payment Date:* ${formatDate(payment.paymentDate)}`,
    `• *GR.No / Student ID:* ${studentIdLabel}`,
  ];

  if (student?.courseName) {
    lines.push(`• *Course:* ${student.courseName}`);
  }
  if (student?.batchName) {
    lines.push(`• *Batch:* ${student.batchName}`);
  }

  lines.push(
    `• *Amount Paid:* ${formatINR(payment.amount)}`,
    `• *In Words:* ${numberToWordsINR(payment.amount)}`,
    `• *Payment Mode:* ${modeLabel}`
  );

  if (payment.transactionRef) {
    lines.push(`• *Transaction Ref:* ${payment.transactionRef}`);
  }
  if (payment.remarks) {
    lines.push(`• *Remarks:* ${payment.remarks}`);
  }

  lines.push(`• *Received By:* ${payment.recordedByStaffName || 'Authorized Staff'}`);

  if (student) {
    const remainingText =
      (student.outstandingBalance || 0) > 0
        ? formatINR(student.outstandingBalance)
        : '₹0 (Fully Paid)';
    lines.push(
      ``,
      `📊 *Fee Account Summary:*`,
      `• Total Net Fee: ${formatINR(student.netPayable)}`,
      `• Total Paid Till Date: ${formatINR(student.paidAmount)}`,
      `• Remaining Balance: *${remainingText}*`
    );
  }

  lines.push(
    ``,
    `Warm regards,`,
    `*${instituteName}*`,
    `📞 ${settings.phone || '+91 9408585485'}`,
    `📍 ${settings.address}`,
    `🌐 ${settings.website || 'techvisioncomputer.com'}`
  );

  return lines.join('\n');
}

/**
 * Returns a ready-to-open https://wa.me/... URL for sending a fee receipt, or null if phone is unavailable.
 */
export function buildFeeReceiptWhatsAppUrl(
  payment: FeePayment,
  student: Student | undefined,
  settings: InstituteSettings
): string | null {
  const waPhone = formatWhatsAppPhone(student?.mobile);
  if (!waPhone) return null;
  const message = buildFeeReceiptWhatsAppMessage(payment, student, settings);
  return `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`;
}
