import { jsPDF } from 'jspdf';
import { FeePayment, InstituteSettings, Student } from '../types';
import { formatDate, numberToWordsINR, getStudentFeeReminderInfo } from './formatters';
import { computeReceiptLedgerSummary, ReceiptFormat } from './receiptWhatsapp';

function formatRsPDF(amount: number): string {
  const num = Number(amount || 0);
  if (isNaN(num)) return 'Rs. 0/-';
  return `Rs. ${new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 0,
  }).format(num)}/-`;
}

function sanitizeFilePart(value: string): string {
  return (value || 'Receipt')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

const logoCache = new Map<string, string | null>();

/**
 * Loads an image URL (e.g. /logo.png or data URL) into a PNG data URL for jsPDF.
 * Cached in memory so repeated PDF generation preserves browser user activation.
 */
async function loadLogoDataUrl(src?: string): Promise<string | null> {
  if (!src || typeof window === 'undefined') return null;
  if (src.startsWith('data:image/png') || src.startsWith('data:image/jpeg')) {
    return src;
  }
  if (logoCache.has(src)) {
    return logoCache.get(src) ?? null;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => {
      logoCache.set(src, null);
      resolve(null);
    }, 900);

    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 200;
        canvas.height = img.naturalHeight || 200;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          logoCache.set(src, null);
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0);
        const dataUrl = canvas.toDataURL('image/png');
        logoCache.set(src, dataUrl);
        resolve(dataUrl);
      } catch {
        logoCache.set(src, null);
        resolve(null);
      }
    };

    img.onerror = () => {
      window.clearTimeout(timer);
      logoCache.set(src, null);
      resolve(null);
    };

    img.src = src;
  });
}

function getCachedLogoDataUrl(src?: string): string | null {
  if (!src) return null;
  if (src.startsWith('data:image/png') || src.startsWith('data:image/jpeg')) {
    return src;
  }
  return logoCache.get(src) ?? null;
}

/**
 * Preloads the institute logo into memory so synchronous PDF generation for
 * Web Share API preserves the browser user-gesture activation.
 */
export function preloadReceiptLogo(src?: string): void {
  const target = src || '/logo.png';
  if (!getCachedLogoDataUrl(target)) {
    void loadLogoDataUrl(target);
  }
}

export function generateFeeReceiptPdfSync(
  payment: FeePayment,
  student: Student | undefined,
  settings: InstituteSettings,
  allPayments: FeePayment[] = [],
  format: ReceiptFormat = 'statement',
  explicitLogoDataUrl?: string | null
): { blob: Blob; file: File; filename: string } {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210
  const margin = 14;
  const contentWidth = pageWidth - margin * 2; // 182
  const instituteName = settings.instituteName || 'Tech Vision Computer Class';
  const tagline = settings.tagline || 'IT Education • Learn Today, Earn Tomorrow';
  const phone = settings.phone || '+91 9408585485';
  const email = settings.email || 'info@techvisionahmedabad.in';
  const website = settings.website || 'techvisioncomputer.com';
  const address =
    settings.address ||
    '403, Sahitya Arcade, Prime Hospital Building, Haridarshan Cross Road, Naroda, Ahmedabad - 382330';

  const studentName = student?.fullName || payment.studentName;
  const studentGr = student?.grNo || student?.studentId || payment.studentId;
  const studentMobile = student?.mobile || 'N/A';
  const courseName = student?.courseName || 'Computer Course';
  const batchName = student?.batchName || 'Regular Lab Batch';
  const paymentMode = (payment.paymentMethod || 'cash').replace(/_/g, ' ').toUpperCase();
  const ledger = computeReceiptLedgerSummary(payment, student, allPayments);
  const logoDataUrl =
    explicitLogoDataUrl !== undefined
      ? explicitLogoDataUrl
      : getCachedLogoDataUrl(settings.logoUrl || '/logo.png');

  if (format === 'statement') {
    // =========================================================================
    // FORMAT 2: EXECUTIVE FEE STATEMENT RECEIPT
    // =========================================================================
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.4);
    doc.roundedRect(margin - 2, 10, contentWidth + 4, 244, 3, 3, 'S');

    // Clean top accent bar (slate-900 + emerald edge)
    doc.setFillColor(15, 23, 42);
    doc.roundedRect(margin - 2, 10, contentWidth + 4, 36, 3, 3, 'F');
    doc.rect(margin - 2, 34, contentWidth + 4, 12, 'F');
    doc.setFillColor(16, 185, 129);
    doc.rect(margin - 2, 46, contentWidth + 4, 1.5, 'F');

    let titleStartX = margin + 4;
    if (logoDataUrl) {
      try {
        doc.setFillColor(255, 255, 255);
        doc.roundedRect(margin + 3, 15, 21, 21, 2.5, 2.5, 'F');
        doc.addImage(logoDataUrl, 'PNG', margin + 4.5, 16.5, 18, 18);
        titleStartX = margin + 28;
      } catch {
        titleStartX = margin + 4;
      }
    }

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15.5);
    doc.text(instituteName.toUpperCase(), titleStartX, 21.5);

    doc.setTextColor(103, 232, 249);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.text(tagline.slice(0, 72), titleStartX, 26.8);

    doc.setTextColor(203, 213, 225);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    const addrLines = doc.splitTextToSize(address, 92);
    doc.text(addrLines.slice(0, 2), titleStartX, 31.8);
    doc.text(`Ph: ${phone}  |  Web: ${website}`, titleStartX, 40.8);

    // Right Document Header Block
    const badgeW = 50;
    const badgeX = pageWidth - margin - badgeW - 2;
    doc.setFillColor(16, 185, 129);
    doc.roundedRect(badgeX, 15, badgeW, 7.5, 1.5, 1.5, 'F');
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('FEE STATEMENT RECEIPT', badgeX + badgeW / 2, 20, { align: 'center' });

    doc.setTextColor(248, 250, 252);
    doc.setFont('courier', 'bold');
    doc.setFontSize(10.5);
    doc.text(payment.receiptNo, badgeX + badgeW / 2, 29, { align: 'center' });

    doc.setTextColor(148, 163, 184);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(`Date: ${formatDate(payment.paymentDate)}`, badgeX + badgeW / 2, 35, { align: 'center' });

    // Student & Payment Metadata Grid
    let y = 53;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.35);
    doc.roundedRect(margin + 2, y, contentWidth - 4, 38, 2, 2, 'FD');

    const midX = margin + contentWidth / 2;
    doc.line(midX, y + 4, midX, y + 34);

    const drawMeta = (label: string, val: string, x: number, rowY: number, maxW = 78) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(100, 116, 139);
      doc.text(label.toUpperCase(), x, rowY);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.2);
      doc.setTextColor(15, 23, 42);
      const clipped = doc.splitTextToSize(val || '—', maxW)[0] || '—';
      doc.text(clipped, x, rowY + 4.2);
    };

    drawMeta('Student Name', studentName, margin + 6, y + 7, 80);
    drawMeta('GR.No / Student ID', studentGr, margin + 6, y + 17.5, 42);
    drawMeta('Mobile Number', studentMobile, margin + 50, y + 17.5, 36);
    drawMeta('Course & Batch', `${courseName} (${batchName})`, margin + 6, y + 28, 80);

    drawMeta('Receipt Number', payment.receiptNo, midX + 5, y + 7, 42);
    drawMeta('Payment Date', formatDate(payment.paymentDate), midX + 48, y + 7, 36);
    drawMeta('Payment Mode', paymentMode, midX + 5, y + 17.5, 42);
    drawMeta('Transaction / Ref ID', payment.transactionRef || 'Counter Receipt', midX + 48, y + 17.5, 36);
    drawMeta('Received By', 'Pinky Panchal (Founder)', midX + 5, y + 28, 80);

    // Fee Statement Ledger Table
    y += 45;
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('COURSE FEE STATEMENT & PAYMENT BREAKDOWN', margin + 2, y);
    y += 3;

    // Table Header
    doc.setFillColor(15, 23, 42);
    doc.rect(margin + 2, y, contentWidth - 4, 8.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('PARTICULARS', margin + 6, y + 5.6);
    doc.text('CALCULATION / DETAILS', margin + 78, y + 5.6);
    doc.text('AMOUNT', pageWidth - margin - 6, y + 5.6, { align: 'right' });
    y += 8.5;

    const drawLedgerRow = (
      title: string,
      detail: string,
      amountText: string,
      opts?: {
        bg?: readonly [number, number, number];
        border?: readonly [number, number, number];
        amountColor?: readonly [number, number, number];
        titleColor?: readonly [number, number, number];
        boldRow?: boolean;
        rowHeight?: number;
      }
    ) => {
      const rh = opts?.rowHeight || 13;
      const bg = opts?.bg || [255, 255, 255];
      const border = opts?.border || [226, 232, 240];
      const amountColor = opts?.amountColor || [15, 23, 42];
      const titleColor = opts?.titleColor || [15, 23, 42];

      doc.setFillColor(bg[0], bg[1], bg[2]);
      doc.setDrawColor(border[0], border[1], border[2]);
      doc.rect(margin + 2, y, contentWidth - 4, rh, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(opts?.boldRow ? 9.5 : 9);
      doc.setTextColor(titleColor[0], titleColor[1], titleColor[2]);
      doc.text(title, margin + 6, y + rh / 2 + 1.2);

      doc.setFont('helvetica', opts?.boldRow ? 'bold' : 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(71, 85, 105);
      const detailClip = doc.splitTextToSize(detail, 76)[0] || detail;
      doc.text(detailClip, margin + 78, y + rh / 2 + 1.2);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(opts?.boldRow ? 10.5 : 9.5);
      doc.setTextColor(amountColor[0], amountColor[1], amountColor[2]);
      doc.text(amountText, pageWidth - margin - 6, y + rh / 2 + 1.2, { align: 'right' });

      y += rh;
    };

    const netFeeDetail =
      ledger.discount > 0
        ? `Course Fee ${formatRsPDF(ledger.grossCourseFee)} - Discount ${formatRsPDF(ledger.discount)}`
        : `${courseName} Payable Fee`;

    drawLedgerRow('1. Net Course Fee', netFeeDetail, formatRsPDF(ledger.netCourseFee), {
      bg: [248, 250, 252],
    });

    drawLedgerRow(
      '2. Previously Paid Fees',
      ledger.previouslyPaid > 0
        ? 'Total paid prior to this receipt'
        : 'No previous fee installment',
      formatRsPDF(ledger.previouslyPaid)
    );

    drawLedgerRow(
      '3. Paid in This Receipt',
      payment.remarks ? payment.remarks : `Current payment via ${paymentMode}`,
      payment.isReversal ? `${formatRsPDF(payment.amount)} (Reversed)` : formatRsPDF(ledger.thisReceiptAmount),
      {
        amountColor: payment.isReversal ? [220, 38, 38] : [5, 150, 105],
      }
    );

    drawLedgerRow(
      '4. Total Fees Paid (Incl. This)',
      ledger.totalPaidFormulaPDF,
      formatRsPDF(ledger.totalPaidIncludingThis),
      {
        bg: [236, 253, 245],
        border: [167, 243, 208],
        titleColor: [6, 95, 70],
        amountColor: [5, 150, 105],
        boldRow: true,
        rowHeight: 14,
      }
    );

    drawLedgerRow(
      '5. Remaining Balance Fees',
      ledger.remainingFees > 0
        ? `${formatRsPDF(ledger.netCourseFee)} - ${formatRsPDF(ledger.totalPaidIncludingThis)} Balance Due`
        : 'All course fees cleared',
      ledger.remainingFees > 0 ? formatRsPDF(ledger.remainingFees) : 'Rs. 0/- (Cleared)',
      {
        bg: ledger.remainingFees > 0 ? [255, 241, 242] : [240, 253, 244],
        border: ledger.remainingFees > 0 ? [254, 205, 211] : [187, 247, 208],
        titleColor: ledger.remainingFees > 0 ? [159, 18, 57] : [22, 101, 52],
        amountColor: ledger.remainingFees > 0 ? [220, 38, 38] : [5, 150, 105],
        boldRow: true,
        rowHeight: 14,
      }
    );

    // Amount in words box
    y += 4;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin + 2, y, contentWidth - 4, 13, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text('THIS RECEIPT AMOUNT IN WORDS:', margin + 6, y + 5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(numberToWordsINR(payment.amount), margin + 6, y + 10);
    y += 17;

    if (student && ledger.remainingFees > 0) {
      const reminder = getStudentFeeReminderInfo(student, allPayments.length > 0 ? allPayments : [payment]);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(180, 83, 9);
      doc.text(
        `Note: Next monthly installment due date: ${formatDate(reminder.reminderDate)}`,
        margin + 2,
        y
      );
      y += 6;
    }

    // PAID / REVERSED Stamp Seal
    const stampY = Math.max(y + 10, 206);
    if (payment.isReversal) {
      doc.setDrawColor(220, 38, 38);
      doc.setTextColor(220, 38, 38);
    } else {
      doc.setDrawColor(16, 185, 129);
      doc.setTextColor(5, 150, 105);
    }
    doc.setLineWidth(0.7);
    doc.roundedRect(pageWidth / 2 - 16, stampY - 7, 32, 11, 2, 2, 'S');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(payment.isReversal ? 'REVERSED' : 'PAID', pageWidth / 2, stampY + 0.5, {
      align: 'center',
    });

    // Signatures Row
    const sigY = 232;
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.35);
    doc.line(margin + 6, sigY, margin + 58, sigY);
    doc.line(pageWidth - margin - 58, sigY, pageWidth - margin - 6, sigY);

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('Pinky Panchal (Founder)', margin + 32, sigY - 2, {
      align: 'center',
    });
    doc.text(instituteName, pageWidth - margin - 32, sigY - 2, { align: 'center' });

    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text('Authorized Receiver', margin + 32, sigY + 4, { align: 'center' });
    doc.text('Institute Seal & Signatory', pageWidth - margin - 32, sigY + 4, { align: 'center' });

    // Footer Bar
    doc.setDrawColor(226, 232, 240);
    doc.line(margin + 2, 242, pageWidth - margin - 2, 242);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Thank you for learning with ${instituteName}!  •  Email: ${email}  •  Ph: ${phone}`,
      pageWidth / 2,
      248,
      { align: 'center' }
    );
  } else {
    // =========================================================================
    // FORMAT 1: CLASSIC RECEIPT
    // =========================================================================
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.4);
    doc.roundedRect(margin - 2, 10, contentWidth + 4, 208, 3, 3, 'S');

    doc.setFillColor(15, 23, 42);
    doc.roundedRect(margin - 2, 10, contentWidth + 4, 38, 3, 3, 'F');
    doc.rect(margin - 2, 36, contentWidth + 4, 12, 'F');

    doc.setFillColor(16, 185, 129);
    doc.rect(margin - 2, 48, contentWidth + 4, 1.5, 'F');

    let titleStartX = margin + 4;
    if (logoDataUrl) {
      try {
        doc.setFillColor(255, 255, 255);
        doc.roundedRect(margin + 3, 15.5, 22, 22, 2.5, 2.5, 'F');
        doc.addImage(logoDataUrl, 'PNG', margin + 4.5, 17, 19, 19);
        titleStartX = margin + 29;
      } catch {
        titleStartX = margin + 4;
      }
    }

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text(instituteName.toUpperCase(), titleStartX, 22);

    doc.setTextColor(103, 232, 249);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(tagline.slice(0, 72), titleStartX, 27.5);

    doc.setTextColor(203, 213, 225);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    const addressLines = doc.splitTextToSize(address, 96);
    doc.text(addressLines.slice(0, 2), titleStartX, 33);
    doc.text(`Ph: ${phone}  |  Web: ${website}`, titleStartX, 42);

    const badgeW = 46;
    const badgeX = pageWidth - margin - badgeW - 2;
    doc.setFillColor(16, 185, 129);
    doc.roundedRect(badgeX, 15.5, badgeW, 7.5, 1.5, 1.5, 'F');
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('OFFICIAL FEE RECEIPT', badgeX + badgeW / 2, 20.5, { align: 'center' });

    doc.setTextColor(248, 250, 252);
    doc.setFont('courier', 'bold');
    doc.setFontSize(10);
    doc.text(payment.receiptNo, badgeX + badgeW / 2, 29.5, { align: 'center' });

    doc.setTextColor(148, 163, 184);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(`Date: ${formatDate(payment.paymentDate)}`, badgeX + badgeW / 2, 35.5, {
      align: 'center',
    });

    let y = 55;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.35);
    doc.roundedRect(margin + 2, y, contentWidth - 4, 42, 2, 2, 'FD');

    const midX = margin + contentWidth / 2;
    doc.line(midX, y + 4, midX, y + 38);

    const drawField = (label: string, val: string, x: number, rowY: number, maxW = 76) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(label.toUpperCase(), x, rowY);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      const clipped = doc.splitTextToSize(val || '—', maxW)[0] || '—';
      doc.text(clipped, x, rowY + 4.3);
    };

    drawField('Received With Thanks From', studentName, margin + 6, y + 7.5, 80);
    drawField('GR.No / Student ID', studentGr, margin + 6, y + 18.5, 42);
    drawField('Student Mobile', studentMobile, margin + 50, y + 18.5, 36);
    drawField('Enrolled Course & Batch', `${courseName} (${batchName})`, margin + 6, y + 29.5, 80);

    drawField('Receipt Number', payment.receiptNo, midX + 5, y + 7.5, 42);
    drawField('Payment Date', formatDate(payment.paymentDate), midX + 48, y + 7.5, 36);
    drawField('Payment Mode', paymentMode, midX + 5, y + 18.5, 42);
    drawField('Ref / Transaction ID', payment.transactionRef || 'Counter Receipt', midX + 48, y + 18.5, 36);
    drawField('Received By', 'Pinky Panchal (Founder)', midX + 5, y + 29.5, 80);

    y += 49;
    doc.setFillColor(15, 23, 42);
    doc.rect(margin + 2, y, contentWidth - 4, 8.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('PARTICULARS / FEE DESCRIPTION', margin + 6, y + 5.7);
    doc.text('AMOUNT', pageWidth - margin - 6, y + 5.7, { align: 'right' });

    y += 8.5;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.rect(margin + 2, y, contentWidth - 4, 24, 'FD');

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(`Course Tuition & Practical Lab Fee — ${courseName}`, margin + 6, y + 8);

    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const remarkText = payment.remarks
      ? `Remarks: ${payment.remarks}`
      : `Fee payment recorded via ${paymentMode}`;
    doc.text(doc.splitTextToSize(remarkText, 122)[0] || remarkText, margin + 6, y + 14.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(5, 150, 105);
    doc.text(formatRsPDF(payment.amount), pageWidth - margin - 6, y + 11, { align: 'right' });

    y += 24;
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(167, 243, 208);
    doc.rect(margin + 2, y, contentWidth - 4, 15, 'FD');

    doc.setTextColor(6, 95, 70);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('AMOUNT IN WORDS:', margin + 6, y + 6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(numberToWordsINR(payment.amount), margin + 6, y + 11.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(6, 78, 59);
    doc.text(`TOTAL PAID: ${formatRsPDF(payment.amount)}`, pageWidth - margin - 6, y + 9.5, {
      align: 'right',
    });

    y += 22;
    if (student) {
      doc.setTextColor(51, 65, 85);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.text('STUDENT FEE ACCOUNT SUMMARY', margin + 2, y);
      y += 3;

      const colW = (contentWidth - 4) / 4;
      const summaryBoxes = [
        { label: 'Net Course Fee', value: formatRsPDF(ledger.netCourseFee), color: [15, 23, 42] as const },
        { label: 'Discount Allowed', value: formatRsPDF(ledger.discount), color: [71, 85, 105] as const },
        { label: 'Total Paid (Incl. This)', value: formatRsPDF(ledger.totalPaidIncludingThis), color: [5, 150, 105] as const },
        {
          label: 'Remaining Balance',
          value: ledger.remainingFees > 0 ? formatRsPDF(ledger.remainingFees) : 'Rs. 0 (Cleared)',
          color: ledger.remainingFees > 0 ? ([220, 38, 38] as const) : ([5, 150, 105] as const),
        },
      ];

      summaryBoxes.forEach((box, idx) => {
        const bx = margin + 2 + idx * colW;
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(226, 232, 240);
        doc.rect(bx, y, colW, 16, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7);
        doc.setTextColor(100, 116, 139);
        doc.text(box.label.toUpperCase(), bx + 3, y + 5.5);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(box.color[0], box.color[1], box.color[2]);
        doc.text(box.value, bx + 3, y + 12);
      });

      y += 20;
      if (ledger.remainingFees > 0) {
        const reminder = getStudentFeeReminderInfo(student, allPayments.length > 0 ? allPayments : [payment]);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(180, 83, 9);
        doc.text(
          `Note: Next monthly installment due date: ${formatDate(reminder.reminderDate)}`,
          margin + 2,
          y
        );
        y += 6;
      }
    }

    const stampY = Math.max(y + 6, 172);
    if (payment.isReversal) {
      doc.setDrawColor(220, 38, 38);
      doc.setTextColor(220, 38, 38);
    } else {
      doc.setDrawColor(16, 185, 129);
      doc.setTextColor(5, 150, 105);
    }
    doc.setLineWidth(0.7);
    doc.roundedRect(pageWidth / 2 - 16, stampY - 7, 32, 11, 2, 2, 'S');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(payment.isReversal ? 'REVERSED' : 'PAID', pageWidth / 2, stampY + 0.5, {
      align: 'center',
    });

    const sigY = 198;
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.35);
    doc.line(margin + 6, sigY, margin + 58, sigY);
    doc.line(pageWidth - margin - 58, sigY, pageWidth - margin - 6, sigY);

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('Pinky Panchal (Founder)', margin + 32, sigY - 2, {
      align: 'center',
    });
    doc.text(instituteName, pageWidth - margin - 32, sigY - 2, { align: 'center' });

    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text('Authorized Receiver', margin + 32, sigY + 4, { align: 'center' });
    doc.text('Institute Seal & Signatory', pageWidth - margin - 32, sigY + 4, { align: 'center' });

    doc.setDrawColor(226, 232, 240);
    doc.line(margin + 2, 207, pageWidth - margin - 2, 207);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Thank you for learning with ${instituteName}!  •  Email: ${email}  •  Ph: ${phone}`,
      pageWidth / 2,
      213,
      { align: 'center' }
    );
  }

  const safeReceipt = sanitizeFilePart(payment.receiptNo);
  const safeStudent = sanitizeFilePart(studentName);
  const filename = `Receipt_${safeReceipt}_${safeStudent}.pdf`;
  const blob = doc.output('blob');
  const file = new File([blob], filename, { type: 'application/pdf' });

  return { blob, file, filename };
}

export async function generateFeeReceiptPdfBlob(
  payment: FeePayment,
  student: Student | undefined,
  settings: InstituteSettings,
  allPayments: FeePayment[] = [],
  format: ReceiptFormat = 'statement'
): Promise<{ blob: Blob; file: File; filename: string }> {
  const logoDataUrl = await loadLogoDataUrl(settings.logoUrl || '/logo.png');
  return generateFeeReceiptPdfSync(
    payment,
    student,
    settings,
    allPayments,
    format,
    logoDataUrl
  );
}

/**
 * Generates and downloads the fee receipt PDF when the user explicitly chooses Download PDF.
 */
export async function downloadFeeReceiptPdf(
  payment: FeePayment,
  student: Student | undefined,
  settings: InstituteSettings,
  allPayments: FeePayment[] = [],
  format: ReceiptFormat = 'statement'
): Promise<string> {
  const { blob, filename } = await generateFeeReceiptPdfBlob(
    payment,
    student,
    settings,
    allPayments,
    format
  );
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return filename;
}

/**
 * Checks whether the current browser supports sharing a PDF File object via Web Share API.
 */
export function canNativeSharePdfFile(): boolean {
  if (typeof navigator === 'undefined') return false;
  if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
    return false;
  }
  try {
    const probe = new File(['%PDF-1.4'], 'receipt.pdf', { type: 'application/pdf' });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

/**
 * Renders the receipt to a crisp PNG Blob (matching Statement or Classic layout)
 * so desktop users can paste (Ctrl+V) directly into WhatsApp Web/Desktop
 * without downloading a file or writing any text.
 */
async function renderReceiptPngBlob(
  payment: FeePayment,
  student: Student | undefined,
  settings: InstituteSettings,
  allPayments: FeePayment[] = [],
  format: ReceiptFormat = 'statement'
): Promise<Blob> {
  const ledger = computeReceiptLedgerSummary(payment, student, allPayments);
  const instituteName = settings.instituteName || 'Tech Vision Computer Class';
  const tagline = settings.tagline || 'IT Education • Learn Today, Earn Tomorrow';
  const phone = settings.phone || '+91 9408585485';
  const website = settings.website || 'techvisioncomputer.com';
  const address =
    settings.address ||
    '403, Sahitya Arcade, Prime Hospital Building, Haridarshan Cross Road, Naroda, Ahmedabad - 382330';

  const studentName = student?.fullName || payment.studentName;
  const studentGr = student?.grNo || student?.studentId || payment.studentId;
  const studentMobile = student?.mobile || 'N/A';
  const courseName = student?.courseName || 'Computer Course';
  const batchName = student?.batchName || 'Regular Lab Batch';
  const paymentMode = (payment.paymentMethod || 'cash').replace(/_/g, ' ').toUpperCase();

  const w = 960;
  const h = format === 'statement' ? 1040 : 900;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  // Background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);

  // Outer Border
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 3;
  ctx.strokeRect(16, 16, w - 32, h - 32);

  // Executive Header
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(16, 16, w - 32, 148);
  ctx.fillStyle = '#10b981';
  ctx.fillRect(16, 164, w - 32, 6);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
  ctx.fillText(instituteName.toUpperCase(), 44, 62);

  ctx.fillStyle = '#67e8f9';
  ctx.font = '600 16px system-ui, -apple-system, sans-serif';
  ctx.fillText(tagline.slice(0, 68), 44, 90);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '14px system-ui, -apple-system, sans-serif';
  ctx.fillText(address.slice(0, 74), 44, 118);
  ctx.fillText(`Ph: ${phone}  |  Web: ${website}`, 44, 140);

  // Receipt Badge
  ctx.fillStyle = '#10b981';
  ctx.fillRect(w - 252, 38, 208, 34);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    format === 'statement' ? 'FEE STATEMENT RECEIPT' : 'OFFICIAL FEE RECEIPT',
    w - 148,
    60
  );

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(payment.receiptNo, w - 148, 102);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '15px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Date: ${formatDate(payment.paymentDate)}`, w - 148, 130);
  ctx.textAlign = 'left';

  // Student Details Box
  let y = 192;
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.fillRect(40, y, w - 80, 152);
  ctx.strokeRect(40, y, w - 80, 152);

  ctx.beginPath();
  ctx.moveTo(w / 2, y + 14);
  ctx.lineTo(w / 2, y + 138);
  ctx.stroke();

  const drawField = (label: string, val: string, fx: number, fy: number) => {
    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 12px system-ui, -apple-system, sans-serif';
    ctx.fillText(label.toUpperCase(), fx, fy);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 17px system-ui, -apple-system, sans-serif';
    ctx.fillText((val || '—').slice(0, 38), fx, fy + 21);
  };

  drawField('Student Name', studentName, 60, y + 32);
  drawField('GR.No / ID', studentGr, 60, y + 82);
  drawField('Mobile', studentMobile, 275, y + 82);
  drawField('Course & Batch', `${courseName} (${batchName})`, 60, y + 128);

  drawField('Payment Mode', paymentMode, w / 2 + 24, y + 32);
  drawField('Ref / Transaction ID', payment.transactionRef || 'Counter Receipt', w / 2 + 235, y + 32);
  drawField('Received By', 'Pinky Panchal (Founder)', w / 2 + 24, y + 82);
  if (payment.remarks) {
    drawField('Remarks', payment.remarks, w / 2 + 24, y + 128);
  }

  y += 178;

  if (format === 'statement') {
    // Table Header
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(40, y, w - 80, 42);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
    ctx.fillText('FEE STATEMENT PARTICULARS', 58, y + 26);
    ctx.fillText('CALCULATION / DETAILS', 400, y + 26);
    ctx.textAlign = 'right';
    ctx.fillText('AMOUNT', w - 58, y + 26);
    ctx.textAlign = 'left';
    y += 42;

    const rows = [
      {
        title: '1. Net Course Fee',
        detail:
          ledger.discount > 0
            ? `Course ${formatRsPDF(ledger.grossCourseFee)} - Discount ${formatRsPDF(ledger.discount)}`
            : `${courseName} Payable Fee`,
        amt: formatRsPDF(ledger.netCourseFee),
        bg: '#f8fafc',
        fg: '#0f172a',
        amtFg: '#0f172a',
      },
      {
        title: '2. Previously Paid Fees',
        detail: ledger.previouslyPaid > 0 ? 'Paid prior to this receipt' : 'No previous installment',
        amt: formatRsPDF(ledger.previouslyPaid),
        bg: '#ffffff',
        fg: '#0f172a',
        amtFg: '#334155',
      },
      {
        title: '3. Paid in This Receipt',
        detail: payment.remarks || `Current payment (${paymentMode})`,
        amt: formatRsPDF(ledger.thisReceiptAmount),
        bg: '#ffffff',
        fg: '#0f172a',
        amtFg: payment.isReversal ? '#dc2626' : '#059669',
      },
      {
        title: '4. Total Fees Paid (Incl. This)',
        detail: ledger.totalPaidFormulaPDF,
        amt: formatRsPDF(ledger.totalPaidIncludingThis),
        bg: '#ecfdf5',
        fg: '#065f46',
        amtFg: '#059669',
      },
      {
        title: '5. Remaining Balance Fees',
        detail:
          ledger.remainingFees > 0
            ? `${formatRsPDF(ledger.netCourseFee)} - ${formatRsPDF(ledger.totalPaidIncludingThis)} Balance`
            : 'Course fee fully paid',
        amt: ledger.remainingFees > 0 ? formatRsPDF(ledger.remainingFees) : 'Rs. 0/- (Cleared)',
        bg: ledger.remainingFees > 0 ? '#fff1f2' : '#f0fdf4',
        fg: ledger.remainingFees > 0 ? '#9f1239' : '#166534',
        amtFg: ledger.remainingFees > 0 ? '#dc2626' : '#059669',
      },
    ];

    rows.forEach((r) => {
      ctx.fillStyle = r.bg;
      ctx.fillRect(40, y, w - 80, 58);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(40, y, w - 80, 58);

      ctx.fillStyle = r.fg;
      ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
      ctx.fillText(r.title, 58, y + 35);

      ctx.fillStyle = '#475569';
      ctx.font = '600 14px system-ui, -apple-system, sans-serif';
      ctx.fillText(r.detail.slice(0, 36), 400, y + 35);

      ctx.fillStyle = r.amtFg;
      ctx.font = 'bold 18px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(r.amt, w - 58, y + 35);
      ctx.textAlign = 'left';
      y += 58;
    });
  } else {
    // Classic Summary
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(40, y, w - 80, 42);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
    ctx.fillText('FEE PARTICULARS', 58, y + 26);
    ctx.textAlign = 'right';
    ctx.fillText('AMOUNT', w - 58, y + 26);
    ctx.textAlign = 'left';
    y += 42;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(40, y, w - 80, 86);
    ctx.strokeStyle = '#e2e8f0';
    ctx.strokeRect(40, y, w - 80, 86);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 18px system-ui, -apple-system, sans-serif';
    ctx.fillText(`Course Tuition & Lab Fee — ${courseName}`, 58, y + 36);
    ctx.fillStyle = '#64748b';
    ctx.font = '15px system-ui, -apple-system, sans-serif';
    ctx.fillText(payment.remarks || `Received via ${paymentMode}`, 58, y + 64);
    ctx.fillStyle = '#059669';
    ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(formatRsPDF(payment.amount), w - 58, y + 50);
    ctx.textAlign = 'left';
    y += 104;

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(40, y, w - 80, 68);
    ctx.strokeStyle = '#e2e8f0';
    ctx.strokeRect(40, y, w - 80, 68);
    drawField('Net Fee', formatRsPDF(ledger.netCourseFee), 60, y + 24);
    drawField('Total Paid', formatRsPDF(ledger.totalPaidIncludingThis), 340, y + 24);
    drawField('Remaining Balance', formatRsPDF(ledger.remainingFees), 640, y + 24);
    y += 88;
  }

  // Words + PAID stamp + Footer
  y += 22;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(40, y, w - 80, 56);
  ctx.strokeStyle = '#e2e8f0';
  ctx.strokeRect(40, y, w - 80, 56);
  ctx.fillStyle = '#64748b';
  ctx.font = 'bold 12px system-ui, -apple-system, sans-serif';
  ctx.fillText('THIS RECEIPT AMOUNT IN WORDS:', 58, y + 22);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 15px system-ui, -apple-system, sans-serif';
  ctx.fillText(numberToWordsINR(payment.amount), 58, y + 44);

  // Stamp
  const stampY = h - 108;
  ctx.strokeStyle = payment.isReversal ? '#dc2626' : '#10b981';
  ctx.lineWidth = 3;
  ctx.strokeRect(w / 2 - 74, stampY - 26, 148, 44);
  ctx.fillStyle = payment.isReversal ? '#dc2626' : '#059669';
  ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(payment.isReversal ? 'REVERSED' : 'PAID', w / 2, stampY + 4);

  ctx.fillStyle = '#64748b';
  ctx.font = '14px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${instituteName}  •  Ph: ${phone}  •  ${website}`, w / 2, h - 36);
  ctx.textAlign = 'left';

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not generate receipt image'));
    }, 'image/png');
  });
}

/**
 * Copies the receipt image to the user's clipboard synchronously via ClipboardItem Promise
 * so WhatsApp Web/Desktop users can press Ctrl+V (Cmd+V) straight into the student's chat.
 */
export async function copyFeeReceiptImageToClipboard(
  payment: FeePayment,
  student: Student | undefined,
  settings: InstituteSettings,
  allPayments: FeePayment[] = [],
  format: ReceiptFormat = 'statement'
): Promise<boolean> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.clipboard?.write ||
    typeof ClipboardItem === 'undefined'
  ) {
    return false;
  }
  try {
    const item = new ClipboardItem({
      'image/png': renderReceiptPngBlob(payment, student, settings, allPayments, format),
    });
    await navigator.clipboard.write([item]);
    return true;
  } catch {
    return false;
  }
}
