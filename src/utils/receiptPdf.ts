import { jsPDF } from 'jspdf';
import { FeePayment, InstituteSettings, Student } from '../types';
import { formatDate, numberToWordsINR } from './formatters';
import {
  computeReceiptLedgerSummary,
  isAdmissionFeePayment,
  ReceiptFormat,
} from './receiptWhatsapp';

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
 * Loads an image URL (e.g. /logo.png or data URL) into a PNG data URL for jsPDF & Canvas.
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
    }, 1200);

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

async function loadImageElement(dataUrl: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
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
  const isAdmissionFee = isAdmissionFeePayment(payment);
  const ledger = computeReceiptLedgerSummary(payment, student, allPayments);
  const logoDataUrl =
    explicitLogoDataUrl !== undefined
      ? explicitLogoDataUrl
      : getCachedLogoDataUrl(settings.logoUrl || '/logo.png');

  // Shared Royal Blue Palette
  const drawBlueHeader = (badgeText: string) => {
    doc.setFillColor(30, 58, 138); // blue-900
    doc.roundedRect(margin - 2, 10, contentWidth + 4, 36, 3, 3, 'F');
    doc.rect(margin - 2, 34, contentWidth + 4, 12, 'F');
    doc.setFillColor(56, 189, 248); // sky-400
    doc.rect(margin - 2, 46, contentWidth + 4, 1.8, 'F');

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

    doc.setTextColor(186, 230, 253); // sky-200
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.text(tagline.slice(0, 72), titleStartX, 26.8);

    doc.setTextColor(219, 234, 254); // blue-100
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    const addrLines = doc.splitTextToSize(address, 92);
    doc.text(addrLines.slice(0, 2), titleStartX, 31.8);
    doc.text(`Ph: ${phone}  |  Web: ${website}`, titleStartX, 40.8);

    const badgeW = 50;
    const badgeX = pageWidth - margin - badgeW - 2;
    doc.setFillColor(56, 189, 248);
    doc.roundedRect(badgeX, 15, badgeW, 7.5, 1.5, 1.5, 'F');
    doc.setTextColor(23, 37, 84); // blue-950
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.text(badgeText, badgeX + badgeW / 2, 20, { align: 'center' });

    doc.setTextColor(255, 255, 255);
    doc.setFont('courier', 'bold');
    doc.setFontSize(10.5);
    doc.text(payment.receiptNo, badgeX + badgeW / 2, 29, { align: 'center' });

    doc.setTextColor(219, 234, 254);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(`Date: ${formatDate(payment.paymentDate)}`, badgeX + badgeW / 2, 35, { align: 'center' });
  };

  const drawBlueStudentGrid = (startY: number) => {
    doc.setFillColor(239, 246, 255); // blue-50
    doc.setDrawColor(191, 219, 254); // blue-200
    doc.setLineWidth(0.35);
    doc.roundedRect(margin + 2, startY, contentWidth - 4, 38, 2, 2, 'FD');

    const midX = margin + contentWidth / 2;
    doc.line(midX, startY + 4, midX, startY + 34);

    const drawMeta = (label: string, val: string, x: number, rowY: number, maxW = 78) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(29, 78, 216); // blue-700
      doc.text(label.toUpperCase(), x, rowY);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.2);
      doc.setTextColor(23, 37, 84); // blue-950
      const clipped = doc.splitTextToSize(val || '—', maxW)[0] || '—';
      doc.text(clipped, x, rowY + 4.2);
    };

    drawMeta('Student Name', studentName, margin + 6, startY + 7, 80);
    drawMeta('GR.No / Student ID', studentGr, margin + 6, startY + 17.5, 42);
    drawMeta('Mobile Number', studentMobile, margin + 50, startY + 17.5, 36);
    drawMeta('Course & Batch', `${courseName} (${batchName})`, margin + 6, startY + 28, 80);

    drawMeta('Receipt Number', payment.receiptNo, midX + 5, startY + 7, 42);
    drawMeta('Payment Date', formatDate(payment.paymentDate), midX + 48, startY + 7, 36);
    drawMeta('Payment Mode', paymentMode, midX + 5, startY + 17.5, 42);
    drawMeta('Transaction / Ref ID', payment.transactionRef || 'Counter Receipt', midX + 48, startY + 17.5, 36);
    drawMeta('Received By', 'Pinky Panchal (Founder)', midX + 5, startY + 28, 80);
  };

  const drawNextPaymentDueBox = (startY: number): number => {
    if (ledger.remainingFees <= 0 || ledger.nextPaymentDates.length === 0) return startY;

    doc.setFillColor(254, 243, 199); // amber-100 highlight
    doc.setDrawColor(245, 158, 11); // amber-500 border
    doc.setLineWidth(0.5);
    doc.roundedRect(margin + 2, startY, contentWidth - 4, 15, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(146, 64, 14); // amber-900
    doc.text('NEXT PAYMENT DUE DATE(S)', margin + 6, startY + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(185, 28, 28); // red-700
    doc.text(`Remaining: ${formatRsPDF(ledger.remainingFees)}`, margin + 6, startY + 11.2);

    // Highlighted blue pill for immediate next due date + upcoming dates
    const firstDate = ledger.nextPaymentDates[0];
    const otherDates = ledger.nextPaymentDates.slice(1);
    const pillW = 39;
    const rightEnd = pageWidth - margin - 6;

    if (otherDates.length > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(30, 58, 138); // blue-900
      const othersText = otherDates.join('   |   ');
      doc.text(othersText, rightEnd, startY + 9.2, { align: 'right' });
      const othersWidth = doc.getTextWidth(othersText);
      const pillX = rightEnd - othersWidth - pillW - 5;
      doc.setFillColor(29, 78, 216); // blue-700
      doc.roundedRect(pillX, startY + 3.5, pillW, 8, 1.5, 1.5, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(8);
      doc.text(`Due: ${firstDate}`, pillX + pillW / 2, startY + 8.8, { align: 'center' });
    } else {
      const pillX = rightEnd - pillW;
      doc.setFillColor(29, 78, 216);
      doc.roundedRect(pillX, startY + 3.5, pillW, 8, 1.5, 1.5, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(8);
      doc.text(`Due: ${firstDate}`, pillX + pillW / 2, startY + 8.8, { align: 'center' });
    }

    return startY + 19;
  };

  const drawBlueFooterAndSignatures = (stampY: number, sigY: number, footerY: number) => {
    if (payment.isReversal) {
      doc.setDrawColor(220, 38, 38);
      doc.setTextColor(220, 38, 38);
    } else {
      doc.setDrawColor(29, 78, 216); // blue-700
      doc.setTextColor(29, 78, 216);
    }
    doc.setLineWidth(0.7);
    doc.roundedRect(pageWidth / 2 - 16, stampY - 7, 32, 11, 2, 2, 'S');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(payment.isReversal ? 'REVERSED' : 'PAID', pageWidth / 2, stampY + 0.5, {
      align: 'center',
    });

    doc.setDrawColor(147, 197, 253); // blue-300
    doc.setLineWidth(0.35);
    doc.line(margin + 6, sigY, margin + 58, sigY);
    doc.line(pageWidth - margin - 58, sigY, pageWidth - margin - 6, sigY);

    doc.setTextColor(23, 37, 84); // blue-950
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('Pinky Panchal (Founder)', margin + 32, sigY - 2, { align: 'center' });
    doc.text(instituteName, pageWidth - margin - 32, sigY - 2, { align: 'center' });

    doc.setTextColor(30, 64, 175); // blue-800
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text('Authorized Receiver', margin + 32, sigY + 4, { align: 'center' });
    doc.text('Institute Seal & Signatory', pageWidth - margin - 32, sigY + 4, { align: 'center' });

    doc.setDrawColor(191, 219, 254);
    doc.line(margin + 2, footerY - 6, pageWidth - margin - 2, footerY - 6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(30, 64, 175);
    doc.text(
      `Thank you for learning with ${instituteName}!  •  Email: ${email}  •  Ph: ${phone}`,
      pageWidth / 2,
      footerY,
      { align: 'center' }
    );
  };

  if (format === 'executive_blue') {
    // =========================================================================
    // FORMAT 2: EXECUTIVE BLUE PRO (KPI Band + Installment History)
    // =========================================================================
    doc.setDrawColor(191, 219, 254);
    doc.setLineWidth(0.45);
    doc.roundedRect(margin - 2, 10, contentWidth + 4, 248, 3, 3, 'S');
    drawBlueHeader(isAdmissionFee ? 'ADMISSION FEE RECEIPT' : 'EXECUTIVE BLUE RECEIPT');

    // 3-Card Blue KPI Strip
    let y = 52;
    const kpiW = (contentWidth - 8) / 3;
    const kpis = [
      {
        title: 'NET COURSE FEE',
        val: formatRsPDF(ledger.netCourseFee),
        sub: `Main ${formatRsPDF(ledger.grossCourseFee)} - Disc ${formatRsPDF(ledger.discount)}`,
        fill: [239, 246, 255] as const,
        border: [191, 219, 254] as const,
        titleClr: [29, 78, 216] as const,
        valClr: [23, 37, 84] as const,
        subClr: [30, 64, 175] as const,
      },
      {
        title: 'TOTAL PAID (INCL. THIS)',
        val: formatRsPDF(ledger.totalPaidIncludingThis),
        sub: ledger.totalPaidFormulaPDF,
        fill: [29, 78, 216] as const,
        border: [30, 64, 175] as const,
        titleClr: [186, 230, 253] as const,
        valClr: [255, 255, 255] as const,
        subClr: [224, 242, 254] as const,
      },
      {
        title: 'REMAINING BALANCE FEES',
        val: ledger.remainingFees > 0 ? formatRsPDF(ledger.remainingFees) : 'Rs. 0/- (Cleared)',
        sub: ledger.remainingFees > 0 ? 'Balance Pending' : 'Course Fee Cleared',
        fill: ledger.remainingFees > 0 ? ([255, 241, 242] as const) : ([240, 253, 244] as const),
        border: ledger.remainingFees > 0 ? ([254, 205, 211] as const) : ([187, 247, 208] as const),
        titleClr: ledger.remainingFees > 0 ? ([190, 18, 60] as const) : ([21, 128, 61] as const),
        valClr: ledger.remainingFees > 0 ? ([220, 38, 38] as const) : ([5, 150, 105] as const),
        subClr: ledger.remainingFees > 0 ? ([190, 18, 60] as const) : ([21, 128, 61] as const),
      },
    ];

    kpis.forEach((box, idx) => {
      const bx = margin + 2 + idx * (kpiW + 2);
      doc.setFillColor(box.fill[0], box.fill[1], box.fill[2]);
      doc.setDrawColor(box.border[0], box.border[1], box.border[2]);
      doc.roundedRect(bx, y, kpiW, 20, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(box.titleClr[0], box.titleClr[1], box.titleClr[2]);
      doc.text(box.title, bx + 3.5, y + 5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(box.valClr[0], box.valClr[1], box.valClr[2]);
      doc.text(box.val, bx + 3.5, y + 11.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(box.subClr[0], box.subClr[1], box.subClr[2]);
      doc.text(doc.splitTextToSize(box.sub, kpiW - 7)[0] || box.sub, bx + 3.5, y + 16.8);
    });

    y += 24;
    drawBlueStudentGrid(y);
    y += 44;

    // Installment History Table
    doc.setTextColor(23, 37, 84);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('INSTALLMENT HISTORY & THIS RECEIPT', margin + 2, y);
    y += 3;

    doc.setFillColor(30, 58, 138);
    doc.rect(margin + 2, y, contentWidth - 4, 8.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('RECEIPT / INSTALLMENT', margin + 6, y + 5.6);
    doc.text('DATE', margin + 74, y + 5.6);
    doc.text('MODE', margin + 108, y + 5.6);
    doc.text('AMOUNT', pageWidth - margin - 6, y + 5.6, { align: 'right' });
    y += 8.5;

    const historyItems =
      ledger.installmentHistory.length > 0
        ? ledger.installmentHistory.slice(-5)
        : [
            {
              receiptNo: payment.receiptNo,
              date: payment.paymentDate,
              method: paymentMode,
              amount: payment.amount,
              isCurrent: true,
            },
          ];

    historyItems.forEach((item) => {
      const rh = 10.5;
      if (item.isCurrent) {
        doc.setFillColor(239, 246, 255);
      } else {
        doc.setFillColor(255, 255, 255);
      }
      doc.setDrawColor(191, 219, 254);
      doc.rect(margin + 2, y, contentWidth - 4, rh, 'FD');

      doc.setFont('courier', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(23, 37, 84);
      doc.text(
        item.isCurrent
          ? `${item.receiptNo} (${isAdmissionFee ? 'ADMISSION FEE' : 'THIS RECEIPT'})`
          : item.receiptNo,
        margin + 6,
        y + 6.8
      );

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(30, 64, 175);
      doc.text(formatDate(item.date), margin + 74, y + 6.8);
      doc.text(item.method.slice(0, 14), margin + 108, y + 6.8);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      if (item.isCurrent) {
        doc.setTextColor(29, 78, 216);
      } else {
        doc.setTextColor(51, 65, 85);
      }
      doc.text(formatRsPDF(item.amount), pageWidth - margin - 6, y + 6.8, { align: 'right' });
      y += rh;
    });

    // Amount in words
    y += 4;
    doc.setFillColor(239, 246, 255);
    doc.setDrawColor(191, 219, 254);
    doc.roundedRect(margin + 2, y, contentWidth - 4, 13, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(29, 78, 216);
    doc.text('THIS RECEIPT AMOUNT IN WORDS:', margin + 6, y + 5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(23, 37, 84);
    doc.text(numberToWordsINR(payment.amount), margin + 6, y + 10);
    y += 17;

    y = drawNextPaymentDueBox(y);

    const stampY = Math.max(y + 8, 215);
    drawBlueFooterAndSignatures(stampY, 238, 253);
  } else if (format === 'statement') {
    // =========================================================================
    // FORMAT 1 (DEFAULT): BLUE FEE STATEMENT RECEIPT
    // =========================================================================
    doc.setDrawColor(191, 219, 254);
    doc.setLineWidth(0.45);
    doc.roundedRect(margin - 2, 10, contentWidth + 4, 255, 3, 3, 'S');
    drawBlueHeader(isAdmissionFee ? 'ADMISSION FEE RECEIPT' : 'FEE STATEMENT RECEIPT');
    drawBlueStudentGrid(51);

    // Fee Statement Ledger Table
    let y = 94;
    doc.setTextColor(23, 37, 84);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('COURSE FEE STATEMENT & PAYMENT BREAKDOWN', margin + 2, y);
    y += 3;

    doc.setFillColor(30, 58, 138); // blue-900
    doc.rect(margin + 2, y, contentWidth - 4, 8, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('PARTICULARS', margin + 6, y + 5.4);
    doc.text('CALCULATION / DETAILS', margin + 78, y + 5.4);
    doc.text('AMOUNT', pageWidth - margin - 6, y + 5.4, { align: 'right' });
    y += 8;

    const drawLedgerRow = (
      title: string,
      detail: string,
      amountText: string,
      opts?: {
        bg?: readonly [number, number, number];
        border?: readonly [number, number, number];
        amountColor?: readonly [number, number, number];
        titleColor?: readonly [number, number, number];
        detailColor?: readonly [number, number, number];
        boldRow?: boolean;
        rowHeight?: number;
      }
    ) => {
      const rh = opts?.rowHeight || 10.5;
      const bg = opts?.bg || [255, 255, 255];
      const border = opts?.border || [191, 219, 254];
      const amountColor = opts?.amountColor || [23, 37, 84];
      const titleColor = opts?.titleColor || [23, 37, 84];
      const detailColor = opts?.detailColor || [30, 64, 175];

      doc.setFillColor(bg[0], bg[1], bg[2]);
      doc.setDrawColor(border[0], border[1], border[2]);
      doc.rect(margin + 2, y, contentWidth - 4, rh, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(opts?.boldRow ? 9 : 8.5);
      doc.setTextColor(titleColor[0], titleColor[1], titleColor[2]);
      doc.text(title, margin + 6, y + rh / 2 + 1.1);

      doc.setFont('helvetica', opts?.boldRow ? 'bold' : 'normal');
      doc.setFontSize(8);
      doc.setTextColor(detailColor[0], detailColor[1], detailColor[2]);
      const detailClip = doc.splitTextToSize(detail, 76)[0] || detail;
      doc.text(detailClip, margin + 78, y + rh / 2 + 1.1);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(opts?.boldRow ? 10 : 9);
      doc.setTextColor(amountColor[0], amountColor[1], amountColor[2]);
      doc.text(amountText, pageWidth - margin - 6, y + rh / 2 + 1.1, { align: 'right' });

      y += rh;
    };

    drawLedgerRow(
      '1. Actual Course Fee (Main Price)',
      `${courseName} Standard Fee`,
      formatRsPDF(ledger.grossCourseFee),
      { detailColor: [30, 64, 175] }
    );

    drawLedgerRow(
      '2. Discount',
      ledger.discount > 0 ? 'Fee concession applied' : 'No discount applied',
      ledger.discount > 0 ? `- ${formatRsPDF(ledger.discount)}` : formatRsPDF(0),
      {
        amountColor: [5, 150, 105],
        detailColor: [71, 85, 105],
      }
    );

    drawLedgerRow(
      '3. Net Course Fee',
      `${formatRsPDF(ledger.grossCourseFee)} - ${formatRsPDF(ledger.discount)}`,
      formatRsPDF(ledger.netCourseFee),
      {
        bg: [239, 246, 255],
      }
    );

    drawLedgerRow(
      '4. Previously Paid Fees',
      ledger.previouslyPaid > 0
        ? 'Total paid prior to this receipt'
        : 'No previous fee installment',
      formatRsPDF(ledger.previouslyPaid),
      { detailColor: [71, 85, 105] }
    );

    drawLedgerRow(
      '5. Paid in This Receipt',
      payment.isReversal
        ? 'Reversed Entry'
        : isAdmissionFee
          ? `Admission Fee (${paymentMode})`
          : payment.remarks
            ? `${payment.remarks} (${paymentMode})`
            : `Current payment via ${paymentMode}`,
      payment.isReversal ? `${formatRsPDF(payment.amount)} (Reversed)` : formatRsPDF(ledger.thisReceiptAmount),
      {
        amountColor: payment.isReversal ? [220, 38, 38] : [29, 78, 216],
        detailColor: [71, 85, 105],
      }
    );

    drawLedgerRow(
      '6. Total Fees Paid (Incl. This)',
      ledger.totalPaidFormulaPDF,
      formatRsPDF(ledger.totalPaidIncludingThis),
      {
        bg: [219, 234, 254], // blue-100
        border: [147, 197, 253], // blue-300
        titleColor: [30, 58, 138],
        detailColor: [29, 78, 216],
        amountColor: [29, 78, 216],
        boldRow: true,
        rowHeight: 11.5,
      }
    );

    drawLedgerRow(
      '7. Remaining Balance Fees',
      ledger.remainingFees > 0
        ? `${formatRsPDF(ledger.netCourseFee)} - ${formatRsPDF(ledger.totalPaidIncludingThis)} Balance Due`
        : 'All course fees cleared',
      ledger.remainingFees > 0 ? formatRsPDF(ledger.remainingFees) : 'Rs. 0/- (Cleared)',
      {
        bg: ledger.remainingFees > 0 ? [255, 241, 242] : [240, 253, 244],
        border: ledger.remainingFees > 0 ? [254, 205, 211] : [187, 247, 208],
        titleColor: ledger.remainingFees > 0 ? [159, 18, 57] : [22, 101, 52],
        detailColor: ledger.remainingFees > 0 ? [190, 18, 60] : [21, 128, 61],
        amountColor: ledger.remainingFees > 0 ? [220, 38, 38] : [5, 150, 105],
        boldRow: true,
        rowHeight: 11.5,
      }
    );

    // Amount in words box
    y += 3;
    doc.setFillColor(239, 246, 255);
    doc.setDrawColor(191, 219, 254);
    doc.roundedRect(margin + 2, y, contentWidth - 4, 12, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(29, 78, 216);
    doc.text('THIS RECEIPT AMOUNT IN WORDS:', margin + 6, y + 4.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(23, 37, 84);
    doc.text(numberToWordsINR(payment.amount), margin + 6, y + 9.4);
    y += 15.5;

    y = drawNextPaymentDueBox(y);

    const stampY = Math.max(y + 8, 224);
    drawBlueFooterAndSignatures(stampY, 246, 260);
  } else {
    // =========================================================================
    // FORMAT 3: BLUE CLASSIC RECEIPT
    // =========================================================================
    doc.setDrawColor(191, 219, 254);
    doc.setLineWidth(0.45);
    doc.roundedRect(margin - 2, 10, contentWidth + 4, 224, 3, 3, 'S');
    drawBlueHeader(isAdmissionFee ? 'ADMISSION FEE RECEIPT' : 'OFFICIAL FEE RECEIPT');
    drawBlueStudentGrid(53);

    let y = 98;
    doc.setFillColor(30, 58, 138);
    doc.rect(margin + 2, y, contentWidth - 4, 8.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('PARTICULARS / FEE DESCRIPTION', margin + 6, y + 5.7);
    doc.text('AMOUNT', pageWidth - margin - 6, y + 5.7, { align: 'right' });

    y += 8.5;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(191, 219, 254);
    doc.rect(margin + 2, y, contentWidth - 4, 22, 'FD');

    doc.setTextColor(23, 37, 84);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(
      `${isAdmissionFee ? 'Admission Fee — ' : ''}Course Tuition & Lab Fee — ${courseName}`,
      margin + 6,
      y + 7.5
    );

    doc.setTextColor(30, 64, 175);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const remarkText = payment.remarks
      ? `Remarks: ${payment.remarks}`
      : `Fee payment recorded via ${paymentMode}`;
    doc.text(doc.splitTextToSize(remarkText, 122)[0] || remarkText, margin + 6, y + 14);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(29, 78, 216);
    doc.text(formatRsPDF(payment.amount), pageWidth - margin - 6, y + 11, { align: 'right' });

    y += 22;
    doc.setFillColor(239, 246, 255);
    doc.setDrawColor(147, 197, 253);
    doc.rect(margin + 2, y, contentWidth - 4, 15, 'FD');

    doc.setTextColor(29, 78, 216);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('AMOUNT IN WORDS:', margin + 6, y + 6);
    doc.setTextColor(23, 37, 84);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(numberToWordsINR(payment.amount), margin + 6, y + 11.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(30, 58, 138);
    doc.text(`TOTAL PAID: ${formatRsPDF(payment.amount)}`, pageWidth - margin - 6, y + 9.5, {
      align: 'right',
    });

    y += 21;
    if (student) {
      doc.setTextColor(30, 58, 138);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.text('STUDENT FEE ACCOUNT SUMMARY', margin + 2, y);
      y += 3;

      const colW = (contentWidth - 4) / 5;
      const summaryBoxes = [
        { label: 'Main Price', value: formatRsPDF(ledger.grossCourseFee), color: [23, 37, 84] as const },
        { label: 'Discount', value: formatRsPDF(ledger.discount), color: [5, 150, 105] as const },
        { label: 'Net Fee', value: formatRsPDF(ledger.netCourseFee), color: [23, 37, 84] as const },
        { label: 'Total Paid', value: formatRsPDF(ledger.totalPaidIncludingThis), color: [29, 78, 216] as const },
        {
          label: 'Remaining',
          value: ledger.remainingFees > 0 ? formatRsPDF(ledger.remainingFees) : 'Rs. 0 (Cleared)',
          color: ledger.remainingFees > 0 ? ([220, 38, 38] as const) : ([5, 150, 105] as const),
        },
      ];

      summaryBoxes.forEach((box, idx) => {
        const bx = margin + 2 + idx * colW;
        doc.setFillColor(239, 246, 255);
        doc.setDrawColor(191, 219, 254);
        doc.rect(bx, y, colW, 15, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.6);
        doc.setTextColor(29, 78, 216);
        doc.text(box.label.toUpperCase(), bx + 2.5, y + 5.5);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.8);
        doc.setTextColor(box.color[0], box.color[1], box.color[2]);
        doc.text(box.value, bx + 2.5, y + 11.5);
      });

      y += 19;
    }

    y = drawNextPaymentDueBox(y);

    const stampY = Math.max(y + 8, 193);
    drawBlueFooterAndSignatures(stampY, 216, 229);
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
 * Renders the receipt to a crisp Royal-Blue PNG Blob (with the class logo,
 * highlighted Next Payment Due Date(s), and full format layout) so clicking
 * Send WA + Paste (Ctrl+V) in WhatsApp pastes a complete, authoritative receipt image.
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
  const isAdmissionFee = isAdmissionFeePayment(payment);

  // Load institute logo cleanly (from memory cache or fetch) before drawing canvas
  const logoDataUrl = await loadLogoDataUrl(settings.logoUrl || '/logo.png');
  const logoImg = logoDataUrl ? await loadImageElement(logoDataUrl) : null;

  const hasDueBox = ledger.remainingFees > 0 && ledger.nextPaymentDates.length > 0;
  const extraDueH = hasDueBox ? 98 : 0;
  const baseH = format === 'statement' ? 1160 : format === 'executive_blue' ? 1130 : 940;

  const w = 960;
  const h = baseH + extraDueH;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  const drawRoundedRect = (
    rx: number,
    ry: number,
    rw: number,
    rh: number,
    rad: number,
    fillStyle?: string,
    strokeStyle?: string,
    lineW = 2
  ) => {
    ctx.beginPath();
    ctx.moveTo(rx + rad, ry);
    ctx.lineTo(rx + rw - rad, ry);
    ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + rad);
    ctx.lineTo(rx + rw, ry + rh - rad);
    ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - rad, ry + rh);
    ctx.lineTo(rx + rad, ry + rh);
    ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - rad);
    ctx.lineTo(rx, ry + rad);
    ctx.quadraticCurveTo(rx, ry, rx + rad, ry);
    ctx.closePath();
    if (fillStyle) {
      ctx.fillStyle = fillStyle;
      ctx.fill();
    }
    if (strokeStyle) {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineW;
      ctx.stroke();
    }
  };

  // Page Background & Blue Border
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#bfdbfe';
  ctx.lineWidth = 3;
  ctx.strokeRect(16, 16, w - 32, h - 32);

  // Royal Blue Gradient Header
  const headerGrad = ctx.createLinearGradient(16, 16, w - 16, 174);
  headerGrad.addColorStop(0, '#172554'); // blue-950
  headerGrad.addColorStop(0.55, '#1e3a8a'); // blue-900
  headerGrad.addColorStop(1, '#1e40af'); // blue-800
  ctx.fillStyle = headerGrad;
  ctx.fillRect(16, 16, w - 32, 154);

  // Sky Blue Bottom Accent Bar
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(16, 170, w - 32, 6);

  // Class Logo Badge
  let textStartX = 44;
  if (logoImg) {
    drawRoundedRect(38, 34, 104, 104, 14, '#ffffff', '#93c5fd', 2);
    ctx.drawImage(logoImg, 46, 42, 88, 88);
    textStartX = 160;
  }

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 27px system-ui, -apple-system, sans-serif';
  ctx.fillText(instituteName.toUpperCase(), textStartX, 64);

  ctx.fillStyle = '#bae6fd';
  ctx.font = '600 15px system-ui, -apple-system, sans-serif';
  ctx.fillText(tagline.slice(0, 60), textStartX, 91);

  ctx.fillStyle = '#dbeafe';
  ctx.font = '13.5px system-ui, -apple-system, sans-serif';
  ctx.fillText(address.slice(0, 62), textStartX, 118);
  ctx.fillText(`Ph: ${phone}  |  Web: ${website}`, textStartX, 141);

  // Right Receipt Badge
  const badgeLabel = isAdmissionFee
    ? 'ADMISSION FEE RECEIPT'
    : format === 'statement'
    ? 'FEE STATEMENT RECEIPT'
    : format === 'executive_blue'
    ? 'EXECUTIVE BLUE RECEIPT'
    : 'OFFICIAL FEE RECEIPT';
  drawRoundedRect(w - 258, 36, 218, 34, 8, '#38bdf8');
  ctx.fillStyle = '#172554';
  ctx.font = 'bold 13.5px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(badgeLabel, w - 149, 58);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(payment.receiptNo, w - 149, 102);

  ctx.fillStyle = '#dbeafe';
  ctx.font = '15px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Date: ${formatDate(payment.paymentDate)}`, w - 149, 130);
  ctx.textAlign = 'left';

  const drawField = (label: string, val: string, fx: number, fy: number) => {
    ctx.fillStyle = '#1d4ed8';
    ctx.font = 'bold 12px system-ui, -apple-system, sans-serif';
    ctx.fillText(label.toUpperCase(), fx, fy);
    ctx.fillStyle = '#172554';
    ctx.font = 'bold 17px system-ui, -apple-system, sans-serif';
    ctx.fillText((val || '—').slice(0, 36), fx, fy + 21);
  };

  let y = 198;

  // For Executive Blue, draw top 3-KPI strip before student dossier
  if (format === 'executive_blue') {
    const kpiW = (w - 104) / 3;
    const kpiCards = [
      {
        title: 'NET COURSE FEE',
        val: formatRsPDF(ledger.netCourseFee),
        sub: `Main ${formatRsPDF(ledger.grossCourseFee)} - Disc ${formatRsPDF(ledger.discount)}`,
        bg: '#eff6ff',
        border: '#bfdbfe',
        titleFg: '#1d4ed8',
        valFg: '#172554',
        subFg: '#1e40af',
      },
      {
        title: 'TOTAL PAID (INCL. THIS)',
        val: formatRsPDF(ledger.totalPaidIncludingThis),
        sub: ledger.totalPaidFormulaPDF,
        bg: '#1d4ed8',
        border: '#1e40af',
        titleFg: '#bae6fd',
        valFg: '#ffffff',
        subFg: '#dbeafe',
      },
      {
        title: 'REMAINING BALANCE FEES',
        val: ledger.remainingFees > 0 ? formatRsPDF(ledger.remainingFees) : 'Rs. 0/- (Cleared)',
        sub: ledger.remainingFees > 0 ? 'Balance Pending' : 'Course Fee Cleared',
        bg: ledger.remainingFees > 0 ? '#fff1f2' : '#f0fdf4',
        border: ledger.remainingFees > 0 ? '#fecdd3' : '#bbf7d0',
        titleFg: ledger.remainingFees > 0 ? '#be123c' : '#15803d',
        valFg: ledger.remainingFees > 0 ? '#dc2626' : '#059669',
        subFg: ledger.remainingFees > 0 ? '#be123c' : '#15803d',
      },
    ];

    kpiCards.forEach((card, idx) => {
      const cx = 40 + idx * (kpiW + 12);
      drawRoundedRect(cx, y, kpiW, 92, 10, card.bg, card.border, 2);
      ctx.fillStyle = card.titleFg;
      ctx.font = 'bold 11.5px system-ui, -apple-system, sans-serif';
      ctx.fillText(card.title, cx + 14, y + 25);

      ctx.fillStyle = card.valFg;
      ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(card.val, cx + 14, y + 54);

      ctx.fillStyle = card.subFg;
      ctx.font = '600 12.5px system-ui, -apple-system, sans-serif';
      ctx.fillText(card.sub.slice(0, 32), cx + 14, y + 78);
    });

    y += 110;
  }

  // Student Details Box (Blue Theme)
  drawRoundedRect(40, y, w - 80, 152, 10, '#eff6ff', '#bfdbfe', 2);

  ctx.beginPath();
  ctx.strokeStyle = '#bfdbfe';
  ctx.lineWidth = 2;
  ctx.moveTo(w / 2, y + 14);
  ctx.lineTo(w / 2, y + 138);
  ctx.stroke();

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

  y += 176;

  if (format === 'executive_blue') {
    // Installment History Table
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(40, y, w - 80, 42);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
    ctx.fillText('RECEIPT / INSTALLMENT', 58, y + 26);
    ctx.fillText('DATE', 380, y + 26);
    ctx.fillText('MODE', 550, y + 26);
    ctx.textAlign = 'right';
    ctx.fillText('AMOUNT', w - 58, y + 26);
    ctx.textAlign = 'left';
    y += 42;

    const historyItems =
      ledger.installmentHistory.length > 0
        ? ledger.installmentHistory.slice(-4)
        : [
            {
              receiptNo: payment.receiptNo,
              date: payment.paymentDate,
              method: paymentMode,
              amount: payment.amount,
              isCurrent: true,
            },
          ];

    historyItems.forEach((item) => {
      ctx.fillStyle = item.isCurrent ? '#eff6ff' : '#ffffff';
      ctx.fillRect(40, y, w - 80, 52);
      ctx.strokeStyle = '#bfdbfe';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(40, y, w - 80, 52);

      ctx.fillStyle = '#172554';
      ctx.font = 'bold 15px monospace';
      ctx.fillText(
        item.isCurrent
          ? `${item.receiptNo} (${isAdmissionFee ? 'ADMISSION FEE' : 'THIS RECEIPT'})`
          : item.receiptNo,
        58,
        y + 32
      );

      ctx.fillStyle = '#1e40af';
      ctx.font = '15px system-ui, -apple-system, sans-serif';
      ctx.fillText(formatDate(item.date), 380, y + 32);
      ctx.fillText(item.method.slice(0, 14), 550, y + 32);

      ctx.fillStyle = item.isCurrent ? '#1d4ed8' : '#334155';
      ctx.font = 'bold 17px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(formatRsPDF(item.amount), w - 58, y + 32);
      ctx.textAlign = 'left';
      y += 52;
    });
  } else if (format === 'statement') {
    // Table Header (Royal Blue)
    ctx.fillStyle = '#1e3a8a';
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
        title: '1. Actual Course Fee (Main Price)',
        detail: `${courseName} Standard Fee`,
        amt: formatRsPDF(ledger.grossCourseFee),
        bg: '#ffffff',
        fg: '#172554',
        amtFg: '#172554',
      },
      {
        title: '2. Discount',
        detail: ledger.discount > 0 ? 'Fee concession applied' : 'No discount applied',
        amt: ledger.discount > 0 ? `- ${formatRsPDF(ledger.discount)}` : formatRsPDF(0),
        bg: '#ffffff',
        fg: '#172554',
        amtFg: '#059669',
      },
      {
        title: '3. Net Course Fee',
        detail: `${formatRsPDF(ledger.grossCourseFee)} - ${formatRsPDF(ledger.discount)}`,
        amt: formatRsPDF(ledger.netCourseFee),
        bg: '#eff6ff',
        fg: '#172554',
        amtFg: '#172554',
      },
      {
        title: '4. Previously Paid Fees',
        detail: ledger.previouslyPaid > 0 ? 'Paid prior to this receipt' : 'No previous installment',
        amt: formatRsPDF(ledger.previouslyPaid),
        bg: '#ffffff',
        fg: '#172554',
        amtFg: '#334155',
      },
      {
        title: '5. Paid in This Receipt',
        detail: payment.isReversal
          ? 'Reversed Entry'
          : isAdmissionFee
            ? `Admission Fee (${paymentMode})`
            : payment.remarks
              ? `${payment.remarks} (${paymentMode})`
              : `Current payment (${paymentMode})`,
        amt: formatRsPDF(ledger.thisReceiptAmount),
        bg: '#ffffff',
        fg: '#172554',
        amtFg: payment.isReversal ? '#dc2626' : '#1d4ed8',
      },
      {
        title: '6. Total Fees Paid (Incl. This)',
        detail: ledger.totalPaidFormulaPDF,
        amt: formatRsPDF(ledger.totalPaidIncludingThis),
        bg: '#dbeafe',
        fg: '#1e3a8a',
        amtFg: '#1d4ed8',
      },
      {
        title: '7. Remaining Balance Fees',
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
      ctx.fillRect(40, y, w - 80, 54);
      ctx.strokeStyle = '#bfdbfe';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(40, y, w - 80, 54);

      ctx.fillStyle = r.fg;
      ctx.font = 'bold 15.5px system-ui, -apple-system, sans-serif';
      ctx.fillText(r.title, 58, y + 33);

      ctx.fillStyle = '#1e40af';
      ctx.font = '600 13.5px system-ui, -apple-system, sans-serif';
      ctx.fillText(r.detail.slice(0, 38), 400, y + 33);

      ctx.fillStyle = r.amtFg;
      ctx.font = 'bold 17.5px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(r.amt, w - 58, y + 33);
      ctx.textAlign = 'left';
      y += 54;
    });
  } else {
    // Blue Classic Summary
    ctx.fillStyle = '#1e3a8a';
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
    ctx.strokeStyle = '#bfdbfe';
    ctx.strokeRect(40, y, w - 80, 86);
    ctx.fillStyle = '#172554';
    ctx.font = 'bold 18px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      `${isAdmissionFee ? 'Admission Fee — ' : ''}Course Tuition & Lab Fee — ${courseName}`,
      58,
      y + 36
    );
    ctx.fillStyle = '#1e40af';
    ctx.font = '15px system-ui, -apple-system, sans-serif';
    ctx.fillText(payment.remarks || `Received via ${paymentMode}`, 58, y + 64);
    ctx.fillStyle = '#1d4ed8';
    ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(formatRsPDF(payment.amount), w - 58, y + 50);
    ctx.textAlign = 'left';
    y += 102;

    drawRoundedRect(40, y, w - 80, 68, 8, '#eff6ff', '#bfdbfe', 1.5);
    drawField('Main Price', formatRsPDF(ledger.grossCourseFee), 54, y + 24);
    drawField('Discount', formatRsPDF(ledger.discount), 228, y + 24);
    drawField('Net Fee', formatRsPDF(ledger.netCourseFee), 392, y + 24);
    drawField('Total Paid', formatRsPDF(ledger.totalPaidIncludingThis), 564, y + 24);
    drawField('Remaining', formatRsPDF(ledger.remainingFees), 748, y + 24);
    y += 84;
  }

  // Words Box
  y += 20;
  drawRoundedRect(40, y, w - 80, 56, 8, '#eff6ff', '#bfdbfe', 1.5);
  ctx.fillStyle = '#1d4ed8';
  ctx.font = 'bold 12px system-ui, -apple-system, sans-serif';
  ctx.fillText('THIS RECEIPT AMOUNT IN WORDS:', 58, y + 22);
  ctx.fillStyle = '#172554';
  ctx.font = 'bold 15px system-ui, -apple-system, sans-serif';
  ctx.fillText(numberToWordsINR(payment.amount), 58, y + 44);
  y += 72;

  // Highlighted Next Payment Due Date(s) Banner
  if (hasDueBox) {
    drawRoundedRect(40, y, w - 80, 80, 10, '#fef3c7', '#f59e0b', 2.5);
    ctx.fillStyle = '#92400e';
    ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
    ctx.fillText('NEXT PAYMENT DUE DATE(S)', 58, y + 28);

    ctx.fillStyle = '#b91c1c';
    ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
    ctx.fillText(`Remaining Fee: ${formatRsPDF(ledger.remainingFees)}`, 58, y + 56);

    const firstDate = ledger.nextPaymentDates[0];
    const otherDates = ledger.nextPaymentDates.slice(1);
    const pillW = 200;
    const rightEnd = w - 58;

    if (otherDates.length > 0) {
      ctx.font = 'bold 15px system-ui, -apple-system, sans-serif';
      const othersText = otherDates.join('  •  ');
      const othersW = ctx.measureText(othersText).width;
      const pillX = rightEnd - othersW - pillW - 18;
      drawRoundedRect(pillX, y + 18, pillW, 42, 8, '#1d4ed8');
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 15px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Next Due: ${firstDate}`, pillX + pillW / 2, y + 45);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#1e3a8a';
      ctx.fillText(othersText, rightEnd, y + 45);
      ctx.textAlign = 'left';
    } else {
      const pillX = rightEnd - pillW;
      drawRoundedRect(pillX, y + 18, pillW, 42, 8, '#1d4ed8');
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 15px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Next Due: ${firstDate}`, pillX + pillW / 2, y + 45);
      ctx.textAlign = 'left';
    }
  }

  // Stamp & Signatures
  const stampY = h - 100;
  drawRoundedRect(
    w / 2 - 74,
    stampY - 26,
    148,
    44,
    8,
    payment.isReversal ? '#fff1f2' : '#eff6ff',
    payment.isReversal ? '#dc2626' : '#1d4ed8',
    3
  );
  ctx.fillStyle = payment.isReversal ? '#dc2626' : '#1d4ed8';
  ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(payment.isReversal ? 'REVERSED' : 'PAID', w / 2, stampY + 4);

  // Signature labels
  ctx.fillStyle = '#172554';
  ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Pinky Panchal (Founder)', 52, h - 98);
  ctx.fillStyle = '#1e40af';
  ctx.font = '12px system-ui, -apple-system, sans-serif';
  ctx.fillText('Authorized Receiver', 52, h - 78);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#172554';
  ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
  ctx.fillText(instituteName, w - 52, h - 98);
  ctx.fillStyle = '#1e40af';
  ctx.font = '12px system-ui, -apple-system, sans-serif';
  ctx.fillText('Institute Seal & Signatory', w - 52, h - 78);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#1e40af';
  ctx.font = '13.5px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${instituteName}  •  Ph: ${phone}  •  ${website}`, w / 2, h - 32);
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
