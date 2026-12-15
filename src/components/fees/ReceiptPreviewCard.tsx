import React from 'react';
import { FeePayment, InstituteSettings, Student } from '../../types';
import { formatDate, formatINR, numberToWordsINR, getStudentFeeReminderInfo } from '../../utils/formatters';
import { computeReceiptLedgerSummary, ReceiptFormat } from '../../utils/receiptWhatsapp';

interface ReceiptPreviewCardProps {
  payment: FeePayment;
  student: Student | undefined;
  settings: InstituteSettings;
  allPayments: FeePayment[];
  format: ReceiptFormat;
  onSelectStudent?: (studentId: string, fallbackName?: string) => void;
}

export const ReceiptPreviewCard: React.FC<ReceiptPreviewCardProps> = ({
  payment,
  student,
  settings,
  allPayments,
  format,
  onSelectStudent,
}) => {
  const ledger = computeReceiptLedgerSummary(payment, student, allPayments);
  const reminder =
    student && ledger.remainingFees > 0
      ? getStudentFeeReminderInfo(student, allPayments.length > 0 ? allPayments : [payment])
      : null;

  const studentDisplayName = student?.fullName || payment.studentName;
  const studentIdLabel = student?.grNo || student?.studentId || payment.studentId;
  const paymentModeLabel = (payment.paymentMethod || 'cash').replace(/_/g, ' ').toUpperCase();

  if (format === 'statement') {
    return (
      <div className="bg-white border border-slate-300 rounded-xl overflow-hidden print:border-none">
        {/* Institutional Header */}
        <div className="bg-slate-900 px-6 py-5 text-white border-b-4 border-emerald-500 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-white p-1.5 shrink-0 flex items-center justify-center">
              <img
                src={settings.logoUrl || '/logo.png'}
                alt={settings.instituteName}
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black tracking-tight text-white">
                {settings.instituteName}
              </h2>
              <p className="text-[11px] font-semibold text-cyan-300">
                {settings.tagline || 'Learn Today, Earn Tomorrow'}
              </p>
              <p className="text-[10px] text-slate-300 mt-0.5 leading-snug max-w-md">
                {settings.address} · Ph: {settings.phone} · {settings.website || 'techvisioncomputer.com'}
              </p>
            </div>
          </div>

          <div className="sm:text-right shrink-0">
            <div className="inline-block px-3 py-1 bg-emerald-500 text-slate-950 text-[10px] font-black tracking-wider rounded-md">
              FEE STATEMENT RECEIPT
            </div>
            <div className="font-mono font-black text-sm text-white mt-1.5 tabular-nums">
              {payment.receiptNo}
            </div>
            <div className="text-[11px] text-slate-300 tabular-nums">
              Date: {formatDate(payment.paymentDate)}
            </div>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {/* Student & Payment Dossier Grid */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="space-y-2.5 sm:border-r sm:border-slate-200 sm:pr-4">
              <div>
                <div className="text-[11px] font-semibold text-slate-500">Student Name</div>
                {onSelectStudent ? (
                  <button
                    type="button"
                    onClick={() => onSelectStudent(payment.studentId, payment.studentName)}
                    className="font-black text-sm text-slate-900 hover:text-cyan-700 hover:underline underline-offset-2 cursor-pointer transition text-left"
                    title={`View full profile for ${studentDisplayName}`}
                  >
                    {studentDisplayName}
                  </button>
                ) : (
                  <div className="font-black text-sm text-slate-900">{studentDisplayName}</div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold text-slate-500">GR.No / Student ID</div>
                  <div className="font-mono font-bold text-cyan-800 tabular-nums">{studentIdLabel}</div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] font-semibold text-slate-500">Mobile Number</div>
                  <div className="font-mono font-bold text-slate-800 tabular-nums">
                    {student?.mobile || '—'}
                  </div>
                </div>
              </div>

              {student?.courseName && (
                <div>
                  <div className="text-[11px] font-semibold text-slate-500">Enrolled Course &amp; Batch</div>
                  <div className="font-bold text-slate-800">
                    {student.courseName} {student.batchName ? `(${student.batchName})` : ''}
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold text-slate-500">Payment Mode</div>
                  <div className="font-black text-slate-900">{paymentModeLabel}</div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] font-semibold text-slate-500">Ref / Transaction ID</div>
                  <div className="font-mono font-bold text-slate-800 tabular-nums">
                    {payment.transactionRef || 'Counter Receipt'}
                  </div>
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold text-slate-500">Received By</div>
                <div className="font-bold text-slate-800">Pinky Panchal (Founder)</div>
              </div>

              {payment.remarks && (
                <div>
                  <div className="text-[11px] font-semibold text-slate-500">Remarks</div>
                  <div className="text-slate-700 font-medium">{payment.remarks}</div>
                </div>
              )}
            </div>
          </div>

          {/* Course Fee Statement Breakdown Ledger */}
          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="bg-slate-900 text-white px-4 py-2.5 grid grid-cols-12 text-xs font-bold">
              <div className="col-span-5">Fee Statement Particulars</div>
              <div className="col-span-4">Calculation / Details</div>
              <div className="col-span-3 text-right">Amount</div>
            </div>

            <div className="divide-y divide-slate-200 text-xs">
              {/* Row 1: Net Course Fee */}
              <div className="px-4 py-3 bg-slate-50/70 grid grid-cols-12 items-center gap-2">
                <div className="col-span-5 font-bold text-slate-900">Net Course Fee</div>
                <div className="col-span-4 text-slate-600">
                  {ledger.discount > 0
                    ? `Course ${formatINR(ledger.grossCourseFee)} − Discount ${formatINR(ledger.discount)}`
                    : student?.courseName || 'Total Payable Course Fee'}
                </div>
                <div className="col-span-3 text-right font-black text-slate-900 tabular-nums text-sm">
                  {formatINR(ledger.netCourseFee)}
                </div>
              </div>

              {/* Row 2: Previously Paid Fees */}
              <div className="px-4 py-3 bg-white grid grid-cols-12 items-center gap-2">
                <div className="col-span-5 font-semibold text-slate-800">Previously Paid Fees</div>
                <div className="col-span-4 text-slate-500">
                  {ledger.previouslyPaid > 0
                    ? 'Paid prior to this receipt'
                    : 'No prior fee installment'}
                </div>
                <div className="col-span-3 text-right font-bold text-slate-700 tabular-nums text-sm">
                  {formatINR(ledger.previouslyPaid)}
                </div>
              </div>

              {/* Row 3: Paid in This Receipt */}
              <div className="px-4 py-3 bg-white grid grid-cols-12 items-center gap-2">
                <div className="col-span-5 font-bold text-slate-900">Paid in This Receipt</div>
                <div className="col-span-4 text-slate-500">
                  {payment.isReversal ? 'Reversed Entry' : `Current payment (${paymentModeLabel})`}
                </div>
                <div
                  className={`col-span-3 text-right font-black tabular-nums text-sm ${
                    payment.isReversal ? 'text-rose-600' : 'text-emerald-700'
                  }`}
                >
                  {formatINR(payment.amount)}
                </div>
              </div>

              {/* Row 4: Total Fees Paid Including This Receipt */}
              <div className="px-4 py-3.5 bg-emerald-50 grid grid-cols-12 items-center gap-2">
                <div className="col-span-5 font-black text-emerald-950">
                  Total Fees Paid (Incl. This Receipt)
                </div>
                <div className="col-span-4 font-mono font-bold text-emerald-800 tabular-nums">
                  {ledger.totalPaidFormulaUI}
                </div>
                <div className="col-span-3 text-right font-black text-emerald-700 tabular-nums text-base">
                  {formatINR(ledger.totalPaidIncludingThis)}
                </div>
              </div>

              {/* Row 5: Remaining Balance Fees */}
              <div
                className={`px-4 py-3.5 grid grid-cols-12 items-center gap-2 ${
                  ledger.remainingFees > 0 ? 'bg-rose-50/80' : 'bg-emerald-50/50'
                }`}
              >
                <div
                  className={`col-span-5 font-black ${
                    ledger.remainingFees > 0 ? 'text-rose-950' : 'text-emerald-950'
                  }`}
                >
                  Remaining Balance Fees
                </div>
                <div
                  className={`col-span-4 font-mono font-semibold tabular-nums ${
                    ledger.remainingFees > 0 ? 'text-rose-700' : 'text-emerald-700'
                  }`}
                >
                  {ledger.remainingFees > 0
                    ? `${formatINR(ledger.netCourseFee)} − ${formatINR(ledger.totalPaidIncludingThis)}`
                    : 'Course fee fully paid'}
                </div>
                <div
                  className={`col-span-3 text-right font-black tabular-nums text-base ${
                    ledger.remainingFees > 0 ? 'text-rose-700' : 'text-emerald-700'
                  }`}
                >
                  {ledger.remainingFees > 0 ? formatINR(ledger.remainingFees) : '₹0 (Cleared)'}
                </div>
              </div>
            </div>
          </div>

          {/* Amount in Words & Optional Due Date Note */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div>
              <span className="font-semibold text-slate-500">This Receipt Amount in Words: </span>
              <span className="font-bold text-slate-900">{numberToWordsINR(payment.amount)}</span>
            </div>
            {reminder && (
              <div className="font-semibold text-amber-800 tabular-nums shrink-0">
                Next Installment Due: {formatDate(reminder.reminderDate)}
              </div>
            )}
          </div>

          {/* PAID Stamp & Signatures */}
          <div className="pt-4 flex items-end justify-between gap-4 text-xs text-slate-600">
            <div className="text-center">
              <div className="w-44 border-b border-slate-400 pb-1 font-semibold text-slate-800">
                Pinky Panchal (Founder)
              </div>
              <div className="text-[11px] text-slate-500 mt-1">Authorized Receiver</div>
            </div>
            <div
              className={`px-4 py-1 rounded-lg border-2 font-black tracking-widest text-xs uppercase ${
                payment.isReversal
                  ? 'border-rose-500 text-rose-600 bg-rose-50'
                  : 'border-emerald-500 text-emerald-700 bg-emerald-50'
              }`}
            >
              {payment.isReversal ? 'REVERSED' : 'PAID'}
            </div>
            <div className="text-center">
              <div className="w-36 border-b border-slate-400 pb-1 font-semibold text-slate-800">
                {settings.instituteName}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">Institute Seal &amp; Signature</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ===========================================================================
  // FORMAT 1: CLASSIC RECEIPT
  // ===========================================================================
  return (
    <div className="bg-white border border-slate-300 rounded-2xl overflow-hidden shadow-xs print:border-none">
      <div className="bg-slate-900 px-6 py-5 text-white border-b-4 border-emerald-500 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-white p-1.5 shrink-0 flex items-center justify-center shadow-sm">
            <img
              src={settings.logoUrl || '/logo.png'}
              alt={settings.instituteName}
              className="w-full h-full object-contain"
            />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-black tracking-tight text-white uppercase">
              {settings.instituteName}
            </h2>
            <p className="text-[11px] font-semibold text-cyan-300">
              {settings.tagline || 'Learn Today, Earn Tomorrow'}
            </p>
            <p className="text-[10px] text-slate-300 mt-0.5 leading-snug max-w-md">
              {settings.address} • Ph: {settings.phone} • {settings.website || 'techvisioncomputer.com'}
            </p>
          </div>
        </div>

        <div className="sm:text-right shrink-0">
          <span className="inline-block px-3 py-1 bg-emerald-500 text-slate-950 text-[10px] font-black uppercase tracking-widest rounded-md">
            Official Fee Receipt
          </span>
          <div className="font-mono font-black text-sm text-white mt-1.5 tabular-nums">
            {payment.receiptNo}
          </div>
          <div className="text-[11px] text-slate-300 tabular-nums">
            Date: {formatDate(payment.paymentDate)}
          </div>
        </div>
      </div>

      <div className="p-6 space-y-5">
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="space-y-2 sm:border-r sm:border-slate-200 sm:pr-4">
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-400">Received With Thanks From</div>
              {onSelectStudent ? (
                <button
                  type="button"
                  onClick={() => onSelectStudent(payment.studentId, payment.studentName)}
                  className="font-black text-sm text-slate-900 hover:text-cyan-700 hover:underline underline-offset-2 cursor-pointer transition text-left"
                  title={`View full profile for ${studentDisplayName}`}
                >
                  {studentDisplayName}
                </button>
              ) : (
                <div className="font-black text-sm text-slate-900">{studentDisplayName}</div>
              )}
            </div>
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-400">GR.No / ID</div>
                <div className="font-mono font-bold text-cyan-800">{studentIdLabel}</div>
              </div>
              <div className="text-right">
                <div className="text-[10px] font-bold uppercase text-slate-400">Mobile</div>
                <div className="font-mono font-bold text-slate-800">{student?.mobile || '—'}</div>
              </div>
            </div>
            {student?.courseName && (
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-400">Course &amp; Batch</div>
                <div className="font-bold text-slate-800">
                  {student.courseName} {student.batchName ? `(${student.batchName})` : ''}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-400">Payment Mode</div>
                <div className="font-black text-slate-900 uppercase">{paymentModeLabel}</div>
              </div>
              <div className="text-right">
                <div className="text-[10px] font-bold uppercase text-slate-400">Ref / Transaction ID</div>
                <div className="font-mono font-bold text-slate-800">
                  {payment.transactionRef || 'Counter Receipt'}
                </div>
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-400">Received By</div>
              <div className="font-bold text-slate-800">Pinky Panchal (Founder)</div>
            </div>
            {payment.remarks && (
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-400">Remarks</div>
                <div className="text-slate-700 font-medium">{payment.remarks}</div>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-emerald-200 overflow-hidden">
          <div className="bg-slate-900 text-white px-4 py-2 flex justify-between text-[11px] font-bold uppercase tracking-wider">
            <span>Fee Particulars</span>
            <span>Amount</span>
          </div>
          <div className="p-4 bg-white flex items-center justify-between gap-4 border-b border-emerald-100">
            <div>
              <div className="font-bold text-slate-900 text-sm">
                Course Tuition &amp; Lab Fee{student?.courseName ? ` — ${student.courseName}` : ''}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {payment.remarks || `Received via ${payment.paymentMethod.toUpperCase()}`}
              </div>
            </div>
            <div className="font-black text-xl text-emerald-700 shrink-0 tabular-nums">
              {formatINR(payment.amount)}
            </div>
          </div>
          <div className="px-4 py-3 bg-emerald-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="text-emerald-900">
              <strong className="uppercase text-[10px] tracking-wider block text-emerald-700">Amount in Words</strong>
              <span className="font-semibold">{numberToWordsINR(payment.amount)}</span>
            </div>
            <div className="text-right font-black text-emerald-950 text-sm tabular-nums">
              TOTAL PAID: {formatINR(payment.amount)}
            </div>
          </div>
        </div>

        {student && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-[10px] text-slate-400 font-bold uppercase">Net Fee</div>
              <div className="font-black text-slate-900 mt-0.5 tabular-nums">{formatINR(ledger.netCourseFee)}</div>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-[10px] text-slate-400 font-bold uppercase">Discount</div>
              <div className="font-black text-slate-700 mt-0.5 tabular-nums">{formatINR(ledger.discount)}</div>
            </div>
            <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200">
              <div className="text-[10px] text-emerald-700 font-bold uppercase">Total Paid</div>
              <div className="font-black text-emerald-700 mt-0.5 tabular-nums">
                {formatINR(ledger.totalPaidIncludingThis)}
              </div>
            </div>
            <div
              className={`p-2.5 rounded-lg border ${
                ledger.remainingFees > 0 ? 'bg-rose-50 border-rose-200' : 'bg-emerald-50 border-emerald-200'
              }`}
            >
              <div
                className={`text-[10px] font-bold uppercase ${
                  ledger.remainingFees > 0 ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                Remaining
              </div>
              <div
                className={`font-black mt-0.5 tabular-nums ${
                  ledger.remainingFees > 0 ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                {formatINR(ledger.remainingFees)}
              </div>
            </div>
          </div>
        )}

        <div className="pt-4 flex items-end justify-between gap-4 text-xs text-slate-600">
          <div className="text-center">
            <div className="w-44 border-b border-slate-400 pb-1 font-semibold text-slate-800">
              Pinky Panchal (Founder)
            </div>
            <div className="text-[10px] text-slate-400 mt-1">Authorized Receiver</div>
          </div>
          <div
            className={`px-4 py-1 rounded-lg border-2 font-black tracking-widest text-xs uppercase ${
              payment.isReversal
                ? 'border-rose-500 text-rose-600 bg-rose-50'
                : 'border-emerald-500 text-emerald-700 bg-emerald-50'
            }`}
          >
            {payment.isReversal ? 'REVERSED' : 'PAID'}
          </div>
          <div className="text-center">
            <div className="w-36 border-b border-slate-400 pb-1 font-semibold text-slate-800">
              {settings.instituteName}
            </div>
            <div className="text-[10px] text-slate-400 mt-1">Institute Seal &amp; Signature</div>
          </div>
        </div>
      </div>
    </div>
  );
};
