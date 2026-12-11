import PDFDocument from 'pdfkit';
import { DEFAULT_LOGO_DATA_URL } from '../../quotations/application/default-logo';
import { pdfAmount } from '../../quotations/application/quotation-pdf';

export type ReceiptPdfInput = {
  tenantName: string;
  companyName: string;
  logoDataUrl: string;
  receiptNumber: string;
  paidOn: string;
  customerName: string | null;
  customerPhone: string | null;
  location: string | null;
  invoiceNumber: string;
  amountPaidMinor: number;
  method: string | null;
  note: string | null;
  totalMinor: number;
};

const TEAL = '#12b0a0';
const BLUE = '#0b5d52';
const BEIGE = '#f1ede4';
const INK = '#111111';
const LINE = '#222222';

function pdfDate(iso: string): string {
  const d = new Date(iso);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d.getDate()}-${months[d.getMonth()]}-${d.getFullYear()}`;
}

function logoBuffer(dataUrl: string): Buffer | null {
  const match = /^data:image\/(png|jpe?g);base64,(.+)$/i.exec(dataUrl);
  return match?.[2] ? Buffer.from(match[2], 'base64') : null;
}

/** A dedicated, minimal receipt — payment confirmation only, no quotation item/DP/margin breakdown. */
export async function buildReceiptPdf(input: ReceiptPdfInput): Promise<Buffer> {
  const company = input.companyName || input.tenantName || '';
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 28 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const X = 28;
    const W = 539;
    let y = 28;
    doc.lineWidth(0.6).strokeColor(LINE);

    const cell = (x: number, top: number, w: number, h: number, fill?: string) => {
      if (fill) doc.rect(x, top, w, h).fillAndStroke(fill, LINE);
      else doc.rect(x, top, w, h).stroke();
    };
    const text = (
      value: string,
      x: number,
      top: number,
      w: number,
      opts: { size?: number; bold?: boolean; color?: string; align?: 'left' | 'center' | 'right' } = {},
    ) => {
      doc
        .font(opts.bold ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(opts.size ?? 9)
        .fillColor(opts.color ?? INK)
        .text(value, x + 6, top, { width: w - 12, align: opts.align ?? 'left' });
    };

    // Header
    cell(X, y, W, 70);
    const logo = logoBuffer(input.logoDataUrl) ?? logoBuffer(DEFAULT_LOGO_DATA_URL);
    if (logo) {
      doc.image(logo, X + 8, y + 8, { fit: [190, 54] });
    } else {
      text(company, X + 5, y + 24, 300, { size: 20, bold: true, color: BLUE });
    }
    text('RECEIPT', X + W - 220, y + 26, 215, { size: 16, bold: true, color: TEAL, align: 'right' });
    y += 70;

    // Receipt no. / date
    cell(X, y, W, 26, BEIGE);
    text(`RECEIPT NO. ${input.receiptNumber}`, X, y + 7, W / 2, { bold: true });
    text(`DATE: ${pdfDate(input.paidOn)}`, X + W / 2, y + 7, W / 2, { bold: true, align: 'right' });
    y += 26;

    // Customer details
    const rowH = 22;
    const row = (label: string, value: string) => {
      cell(X, y, 150, rowH);
      text(label, X, y + 6, 150, { bold: true, size: 8 });
      cell(X + 150, y, W - 150, rowH);
      text(value, X + 150, y + 6, W - 150);
      y += rowH;
    };
    row('Customer Name', input.customerName ?? '');
    if (input.customerPhone) row('Phone', input.customerPhone);
    if (input.location) row('Location', input.location);
    row('Invoice No.', input.invoiceNumber);
    row('Payment Method', input.method ?? '');
    if (input.note) row('Note', input.note);
    y += 10;

    // Invoice total, shown just above the highlighted amount-paid box.
    row('Invoice Total', `Rs. ${pdfAmount(input.totalMinor, true)}`);

    // Amount paid
    cell(X, y, W, 40, TEAL);
    text('AMOUNT PAID', X, y + 10, W / 2, { bold: true, color: '#ffffff', align: 'center', size: 11 });
    text(`Rs. ${pdfAmount(input.amountPaidMinor, true)}`, X + W / 2, y + 8, W / 2, {
      bold: true,
      color: '#ffffff',
      align: 'center',
      size: 15,
    });
    y += 40;

    y += 20;
    text('This is a system-generated receipt.', X, y, W, { size: 7.5, color: '#555555', align: 'center' });

    doc.end();
  });
}
