import React from 'react';
import { Calendar } from 'lucide-react';
import { FeePayment, InstituteSettings, Student } from '../../types';
import { formatDate, formatINR, numberToWordsINR } from '../../utils/formatters';
import {
  computeReceiptLedgerSummary,
  isAdmissionFeePayment,
  ReceiptFormat,
} from '../../utils/receiptWhatsapp';

interface ReceiptPreviewCardProps {
  payment: FeePayment;
  student: Student | undefined;
  settings: InstituteSettings;
  allPayments: FeePayment[];
  format: ReceiptFormat;
  onSelectStudent?: (studentId: string, fallbackName?: string) => void;
}

const HighlightedDueDatesBox: React.FC<{
  nextPaymentDates: string[];
  remainingFees: number;
}> = ({ nextPaymentDates, remainingFees }) => {
  if (remainingFees <= 0 || nextPaymentDates.length === 0) return null;

  return (
    <div className="p-3.5 rounded-xl bg-amber-50 border-2 border-amber-400 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
      <div className="flex items-start sm:items-center gap-2.5">
        <div className="w-8 h-8 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
          <Calendar className="w-4 h-4" />
        </div>
        <div>
          <div className="text-[11px] font-black uppercase tracking-wider text-amber-900">
            Next Payment Due Date(s)
          </div>
          <div className="text-xs font-semibold text-amber-800">
            Remaining Balance: <span className="font-black text-rose-700 tabular-nums">{formatINR(remainingFees)}</span>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
        {nextPaymentDates.map((d, idx) => (
          <span
            key={d}
            className={`px-2.5 py-1 rounded-lg text-xs font-black ${
              idx === 0
                ? 'bg-blue-700 text-white shadow-xs'
                : 'bg-white border border-amber-300 text-blue-900'
            }`}
          >
            {idx === 0 ? `Next Due: ${d}` : d}
          </span>
        ))}
      </div>
    </div>
  );
};

export const ReceiptPreviewCard: React.FC<ReceiptPreviewCardProps> = ({
  payment,
  student,
  settings,
  allPayments,
  format,
  onSelectStudent,
}) => {
  const ledger = computeReceiptLedgerSummary(payment, student, allPayments);
  const studentDisplayName = student?.fullName || payment.studentName;
  const studentIdLabel = student?.grNo || student?.studentId || payment.studentId;
  const paymentModeLabel = (payment.paymentMethod || 'cash').replace(/_/g, ' ').toUpperCase();
  const isAdmissionFee = isAdmissionFeePayment(payment);

  const renderHeader = (badgeLabel: string) => (
    <div className="bg-gradient-to-r from-blue-950 via-blue-900 to-blue-800 px-6 py-5 text-white border-b-4 border-sky-400 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-center gap-3.5">
        <div className="w-14 h-14 rounded-xl bg-white p-1.5 shrink-0 flex items-center justify-center shadow-sm">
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
          <p className="text-[11px] font-semibold text-sky-200">
            {settings.tagline || 'Learn Today, Earn Tomorrow'}
          </p>
          <p className="text-[10px] text-blue-100 mt-0.5 leading-snug max-w-md">
            {settings.address} · Ph: {settings.phone} · {settings.website || 'techvisioncomputer.com'}
          </p>
        </div>
      </div>

      <div className="sm:text-right shrink-0">
        <div className="inline-block px-3 py-1 bg-sky-400 text-blue-950 text-[10px] font-black tracking-wider rounded-md uppercase">
          {badgeLabel}
        </div>
        <div className="font-mono font-black text-sm text-white mt-1.5 tabular-nums">
          {payment.receiptNo}
        </div>
        <div className="text-[11px] text-blue-100 tabular-nums">
          Date: {formatDate(payment.paymentDate)}
        </div>
      </div>
    </div>
  );

  const renderSignatures = () => (
    <div className="pt-4 flex items-end justify-between gap-4 text-xs text-blue-900/80">
      <div className="text-center">
        <div className="w-44 border-b border-blue-300 pb-1 font-semibold text-blue-950">
          Pinky Panchal (Founder)
        </div>
        <div className="text-[11px] text-blue-700/80 mt-1">Authorized Receiver</div>
      </div>
      <div
        className={`px-4 py-1 rounded-lg border-2 font-black tracking-widest text-xs uppercase ${
          payment.isReversal
            ? 'border-rose-500 text-rose-600 bg-rose-50'
            : 'border-blue-600 text-blue-700 bg-blue-50'
        }`}
      >
        {payment.isReversal ? 'REVERSED' : 'PAID'}
      </div>
      <div className="text-center">
        <div className="w-44 border-b border-blue-300 pb-1 font-semibold text-blue-950">
          {settings.instituteName}
        </div>
        <div className="text-[11px] text-blue-700/80 mt-1">Institute Seal &amp; Signature</div>
      </div>
    </div>
  );

  const renderStudentGrid = () => (
    <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
      <div className="space-y-2.5 sm:border-r sm:border-blue-200 sm:pr-4">
        <div>
          <div className="text-[11px] font-semibold text-blue-700">Student Name</div>
          {onSelectStudent ? (
            <button
              type="button"
              onClick={() => onSelectStudent(payment.studentId, payment.studentName)}
              className="font-black text-sm text-blue-950 hover:text-blue-700 hover:underline underline-offset-2 cursor-pointer transition text-left"
              title={`View full profile for ${studentDisplayName}`}
            >
              {studentDisplayName}
            </button>
          ) : (
            <div className="font-black text-sm text-blue-950">{studentDisplayName}</div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-semibold text-blue-700">GR.No / Student ID</div>
            <div className="font-mono font-bold text-blue-900 tabular-nums">{studentIdLabel}</div>
          </div>
          <div className="text-right">
            <div className="text-[11px] font-semibold text-blue-700">Mobile Number</div>
            <div className="font-mono font-bold text-blue-950 tabular-nums">
              {student?.mobile || '—'}
            </div>
          </div>
        </div>

        {student?.courseName && (
          <div>
            <div className="text-[11px] font-semibold text-blue-700">Enrolled Course &amp; Batch</div>
            <div className="font-bold text-blue-950">
              {student.courseName} {student.batchName ? `(${student.batchName})` : ''}
            </div>
          </div>
        )}
      </div>

      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-semibold text-blue-700">Payment Mode</div>
            <div className="font-black text-blue-950">{paymentModeLabel}</div>
          </div>
          <div className="text-right">
            <div className="text-[11px] font-semibold text-blue-700">Ref / Transaction ID</div>
            <div className="font-mono font-bold text-blue-950 tabular-nums">
              {payment.transactionRef || 'Counter Receipt'}
            </div>
          </div>
        </div>

        <div>
          <div className="text-[11px] font-semibold text-blue-700">Received By</div>
          <div className="font-bold text-blue-950">Pinky Panchal (Founder)</div>
        </div>

        {payment.remarks && (
          <div>
            <div className="text-[11px] font-semibold text-blue-700">Remarks</div>
            <div className="text-blue-900 font-medium">{payment.remarks}</div>
          </div>
        )}
      </div>
    </div>
  );

  // ===========================================================================
  // FORMAT 2: EXECUTIVE BLUE PRO (installment history + blue KPI summary)
  // ===========================================================================
  if (format === 'executive_blue') {
    return (
      <div className="bg-white border border-blue-200 rounded-xl overflow-hidden print:border-none">
        {renderHeader(isAdmissionFee ? 'ADMISSION FEE RECEIPT' : 'EXECUTIVE BLUE RECEIPT')}

        <div className="p-6 space-y-5">
          {/* 3-Card Blue Financial KPI Band */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200">
              <div className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
                Net Course Fee
              </div>
              <div className="text-lg font-black text-blue-950 mt-0.5 tabular-nums">
                {formatINR(ledger.netCourseFee)}
              </div>
              <div className="text-[11px] text-blue-800 font-semibold mt-0.5 tabular-nums">
                Main Price {formatINR(ledger.grossCourseFee)} − Disc {formatINR(ledger.discount)}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-blue-700 text-white border border-blue-800">
              <div className="text-[10px] font-bold uppercase tracking-wider text-sky-200">
                Total Fees Paid (Incl. This)
              </div>
              <div className="text-lg font-black text-white mt-0.5 tabular-nums">
                {formatINR(ledger.totalPaidIncludingThis)}
              </div>
              <div className="text-[11px] font-mono font-semibold text-sky-100 mt-0.5 tabular-nums">
                {ledger.totalPaidFormulaUI}
              </div>
            </div>

            <div
              className={`p-3.5 rounded-xl border ${
                ledger.remainingFees > 0
                  ? 'bg-rose-50 border-rose-200'
                  : 'bg-emerald-50 border-emerald-200'
              }`}
            >
              <div
                className={`text-[10px] font-bold uppercase tracking-wider ${
                  ledger.remainingFees > 0 ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                Remaining Balance Fees
              </div>
              <div
                className={`text-lg font-black mt-0.5 tabular-nums ${
                  ledger.remainingFees > 0 ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                {ledger.remainingFees > 0 ? formatINR(ledger.remainingFees) : '₹0 (Cleared)'}
              </div>
              <div
                className={`text-[11px] mt-0.5 ${
                  ledger.remainingFees > 0 ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                {ledger.remainingFees > 0 ? 'Balance Pending' : 'Course Fee Cleared'}
              </div>
            </div>
          </div>

          {renderStudentGrid()}

          {/* Installment History + Current Receipt Table */}
          <div className="rounded-xl border border-blue-200 overflow-hidden">
            <div className="bg-blue-900 text-white px-4 py-2.5 grid grid-cols-12 text-xs font-bold">
              <div className="col-span-4">Installment / Receipt</div>
              <div className="col-span-3">Date</div>
              <div className="col-span-2">Mode</div>
              <div className="col-span-3 text-right">Amount</div>
            </div>

            <div className="divide-y divide-blue-100 text-xs">
              {ledger.installmentHistory.length > 0 ? (
                ledger.installmentHistory.map((item) => (
                  <div
                    key={`${item.receiptNo}-${item.date}`}
                    className={`px-4 py-2.5 grid grid-cols-12 items-center gap-2 ${
                      item.isCurrent ? 'bg-blue-50 font-bold' : 'bg-white'
                    }`}
                  >
                    <div className="col-span-4 font-mono text-blue-950 flex flex-wrap items-center gap-1.5">
                      <span>{item.receiptNo}</span>
                      {item.isCurrent && (
                        <span className="px-1.5 py-0.5 rounded bg-blue-700 text-white text-[9px] font-black uppercase">
                          {isAdmissionFee ? 'Admission Fee' : 'This Receipt'}
                        </span>
                      )}
                    </div>
                    <div className="col-span-3 text-blue-900/80 tabular-nums">
                      {formatDate(item.date)}
                    </div>
                    <div className="col-span-2 text-blue-800 font-semibold">{item.method}</div>
                    <div
                      className={`col-span-3 text-right font-black tabular-nums ${
                        item.isCurrent ? 'text-blue-700 text-sm' : 'text-slate-700'
                      }`}
                    >
                      {formatINR(item.amount)}
                    </div>
                  </div>
                ))
              ) : (
                <div className="px-4 py-3 bg-blue-50 grid grid-cols-12 items-center gap-2 font-bold">
                  <div className="col-span-4 font-mono text-blue-950">{payment.receiptNo}</div>
                  <div className="col-span-3 text-blue-900/80 tabular-nums">
                    {formatDate(payment.paymentDate)}
                  </div>
                  <div className="col-span-2 text-blue-800">{paymentModeLabel}</div>
                  <div className="col-span-3 text-right font-black text-blue-700 text-sm tabular-nums">
                    {formatINR(payment.amount)}
                  </div>
                </div>
              )}

              <div className="px-4 py-3 bg-blue-900/5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="text-blue-950">
                  <span className="font-semibold text-blue-700">This Receipt Amount in Words: </span>
                  <span className="font-bold">{numberToWordsINR(payment.amount)}</span>
                </div>
                <div className="font-black text-blue-800 tabular-nums text-sm">
                  Paid Now: {formatINR(payment.amount)}
                </div>
              </div>
            </div>
          </div>

          <HighlightedDueDatesBox
            nextPaymentDates={ledger.nextPaymentDates}
            remainingFees={ledger.remainingFees}
          />

          {renderSignatures()}
        </div>
      </div>
    );
  }

  // ===========================================================================
  // FORMAT 1 (DEFAULT): BLUE STATEMENT RECEIPT
  // ===========================================================================
  if (format === 'statement') {
    return (
      <div className="bg-white border border-blue-200 rounded-xl overflow-hidden print:border-none">
        {renderHeader(isAdmissionFee ? 'ADMISSION FEE RECEIPT' : 'FEE STATEMENT RECEIPT')}

        <div className="p-6 space-y-5">
          {renderStudentGrid()}

          {/* Course Fee Statement Breakdown Ledger */}
          <div className="rounded-xl border border-blue-200 overflow-hidden">
            <div className="bg-blue-900 text-white px-4 py-2.5 grid grid-cols-12 text-xs font-bold">
              <div className="col-span-5">Fee Statement Particulars</div>
              <div className="col-span-4">Calculation / Details</div>
              <div className="col-span-3 text-right">Amount</div>
            </div>

            <div className="divide-y divide-blue-100 text-xs">
              <div className="px-4 py-3 bg-white grid grid-cols-12 items-center gap-2">
                <div className="col-span-5 font-semibold text-blue-950">
                  Actual Course Fee (Main Price)
                </div>
                <div className="col-span-4 text-blue-800/80">
                  {student?.courseName || 'Standard Course Price'}
                </div>
                <div className="col-span-3 text-right font-bold text-blue-950 tabular-nums text-sm">
                  {formatINR(ledger.grossCourseFee)}
                </div>
              </div>

              <div className="px-4 py-3 bg-white grid grid-cols-12 items-center gap-2">
                <div className="col-span-5 font-semibold text-blue-950">Discount</div>
                <div className="col-span-4 text-slate-500">
                  {ledger.discount > 0 ? 'Fee concession applied' : 'No discount applied'}
                </div>
                <div className="col-span-3 text-right font-bold text-emerald-700 tabular-nums text-sm">
                  {ledger.discount > 0 ? `− ${formatINR(ledger.discount)}` : formatINR(0)}
                </div>
              </div>

              <div className="px-4 py-3 bg-blue-50/50 grid grid-cols-12 items-center gap-2">
                <div className="col-span-5 font-bold text-blue-950">Net Course Fee</div>
                <div className="col-span-4 font-mono text-blue-800/90 tabular-nums">
                  {`${formatINR(ledger.grossCourseFee)} − ${formatINR(ledger.discount)}`}
                </div>
                <div className="col-span-3 text-right font-black text-blue-950 tabular-nums text-sm">
                  {formatINR(ledger.netCourseFee)}
                </div>
              </div>

              <div className="px-4 py-3 bg-white grid grid-cols-12 items-center gap-2">
                <div className="col-span-5 font-semibold text-blue-950">Previously Paid Fees</div>
                <div className="col-span-4 text-slate-500">
                  {ledger.previouslyPaid > 0
                    ? 'Paid prior to this receipt'
                    : 'No prior fee installment'}
                </div>
                <div className="col-span-3 text-right font-bold text-slate-700 tabular-nums text-sm">
                  {formatINR(ledger.previouslyPaid)}
                </div>
              </div>

              <div className="px-4 py-3 bg-white grid grid-cols-12 items-center gap-2">
                <div className="col-span-5 font-bold text-blue-950">Paid in This Receipt</div>
                <div className="col-span-4 text-slate-600 font-medium">
                  {payment.isReversal
                    ? 'Reversed Entry'
                    : isAdmissionFee
                      ? `Admission Fee (${paymentModeLabel})`
                      : payment.remarks
                        ? `${payment.remarks} (${paymentModeLabel})`
                        : `Current payment (${paymentModeLabel})`}
                </div>
                <div
                  className={`col-span-3 text-right font-black tabular-nums text-sm ${
                    payment.isReversal ? 'text-rose-600' : 'text-blue-700'
                  }`}
                >
                  {formatINR(payment.amount)}
                </div>
              </div>

              <div className="px-4 py-3.5 bg-blue-50 grid grid-cols-12 items-center gap-2">
                <div className="col-span-5 font-black text-blue-950">
                  Total Fees Paid (Incl. This Receipt)
                </div>
                <div className="col-span-4 font-mono font-bold text-blue-800 tabular-nums">
                  {ledger.totalPaidFormulaUI}
                </div>
                <div className="col-span-3 text-right font-black text-blue-700 tabular-nums text-base">
                  {formatINR(ledger.totalPaidIncludingThis)}
                </div>
              </div>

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

          <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200 text-xs">
            <span className="font-semibold text-blue-700">This Receipt Amount in Words: </span>
            <span className="font-bold text-blue-950">{numberToWordsINR(payment.amount)}</span>
          </div>

          <HighlightedDueDatesBox
            nextPaymentDates={ledger.nextPaymentDates}
            remainingFees={ledger.remainingFees}
          />

          {renderSignatures()}
        </div>
      </div>
    );
  }

  // ===========================================================================
  // FORMAT 3: BLUE CLASSIC RECEIPT
  // ===========================================================================
  return (
    <div className="bg-white border border-blue-200 rounded-2xl overflow-hidden shadow-xs print:border-none">
      {renderHeader(isAdmissionFee ? 'ADMISSION FEE RECEIPT' : 'OFFICIAL FEE RECEIPT')}

      <div className="p-6 space-y-5">
        {renderStudentGrid()}

        <div className="rounded-xl border border-blue-200 overflow-hidden">
          <div className="bg-blue-900 text-white px-4 py-2 flex justify-between text-[11px] font-bold uppercase tracking-wider">
            <span>Fee Particulars</span>
            <span>Amount</span>
          </div>
          <div className="p-4 bg-white flex items-center justify-between gap-4 border-b border-blue-100">
            <div>
              <div className="font-bold text-blue-950 text-sm">
                {isAdmissionFee ? 'Admission Fee — ' : ''}
                Course Tuition &amp; Lab Fee{student?.courseName ? ` — ${student.courseName}` : ''}
              </div>
              <div className="text-[11px] text-blue-700/80 mt-0.5">
                {payment.remarks || `Received via ${paymentModeLabel}`}
              </div>
            </div>
            <div className="font-black text-xl text-blue-700 shrink-0 tabular-nums">
              {formatINR(payment.amount)}
            </div>
          </div>
          <div className="px-4 py-3 bg-blue-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="text-blue-950">
              <strong className="uppercase text-[10px] tracking-wider block text-blue-700">Amount in Words</strong>
              <span className="font-semibold">{numberToWordsINR(payment.amount)}</span>
            </div>
            <div className="text-right font-black text-blue-950 text-sm tabular-nums">
              TOTAL PAID: {formatINR(payment.amount)}
            </div>
          </div>
        </div>

        {student && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
            <div className="p-2.5 rounded-lg bg-blue-50/60 border border-blue-200">
              <div className="text-[10px] text-blue-700 font-bold uppercase">Main Price</div>
              <div className="font-black text-blue-950 mt-0.5 tabular-nums">{formatINR(ledger.grossCourseFee)}</div>
            </div>
            <div className="p-2.5 rounded-lg bg-blue-50/60 border border-blue-200">
              <div className="text-[10px] text-blue-700 font-bold uppercase">Discount</div>
              <div className="font-black text-emerald-700 mt-0.5 tabular-nums">{formatINR(ledger.discount)}</div>
            </div>
            <div className="p-2.5 rounded-lg bg-blue-50/60 border border-blue-200">
              <div className="text-[10px] text-blue-700 font-bold uppercase">Net Fee</div>
              <div className="font-black text-blue-950 mt-0.5 tabular-nums">{formatINR(ledger.netCourseFee)}</div>
            </div>
            <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-300">
              <div className="text-[10px] text-blue-700 font-bold uppercase">Total Paid</div>
              <div className="font-black text-blue-700 mt-0.5 tabular-nums">
                {formatINR(ledger.totalPaidIncludingThis)}
              </div>
            </div>
            <div
              className={`p-2.5 rounded-lg border col-span-2 sm:col-span-1 ${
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

        <HighlightedDueDatesBox
          nextPaymentDates={ledger.nextPaymentDates}
          remainingFees={ledger.remainingFees}
        />

        {renderSignatures()}
      </div>
    </div>
  );
};
