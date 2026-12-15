import PDFDocument from 'pdfkit';
import { columnWidths, ExportDocument, ExportTable, isNumericColumn } from './export-types';

const USABLE_WIDTH = 720;
const MIN_COL_WIDTH = 50;
const CELL_PADDING = 5;
const HEADER_ROW_HEIGHT = 18;
const ROW_HEIGHT = 15;
const TABLE_TOP_LIMIT = 500;
const ROW_BOTTOM_LIMIT = 525;

function drawRow(
  pdf: PDFKit.PDFDocument,
  startX: number,
  y: number,
  values: string[],
  widths: number[],
  numeric: boolean[],
) {
  let x = startX;
  values.forEach((value, index) => {
    const width = widths[index] ?? MIN_COL_WIDTH;
    pdf.text(value, x + CELL_PADDING, y, {
      width: width - CELL_PADDING * 2,
      align: numeric[index] ? 'right' : 'left',
      ellipsis: true,
      lineBreak: false,
    });
    x += width;
  });
}

function drawHeader(pdf: PDFKit.PDFDocument, table: ExportTable, startX: number, y: number, widths: number[], numeric: boolean[]) {
  const totalWidth = widths.reduce((a, b) => a + b, 0);
  pdf.rect(startX, y - 3, totalWidth, HEADER_ROW_HEIGHT).fill('#eef2f5');
  pdf.fillColor('#12202b').font('Helvetica-Bold').fontSize(8);
  drawRow(pdf, startX, y, table.headers, widths, numeric);
  pdf.font('Helvetica');
}

export async function renderPdf(doc: ExportDocument): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const pdf = new PDFDocument({ size: 'A4', margin: 40, layout: 'landscape' });
    const chunks: Buffer[] = [];
    pdf.on('data', (chunk: Buffer) => chunks.push(chunk));
    pdf.on('end', () => resolve(Buffer.concat(chunks)));
    pdf.on('error', reject);

    pdf.font('Helvetica-Bold').fontSize(16).fillColor('#12202b').text(doc.title);
    pdf.font('Helvetica');
    pdf.moveDown(0.2);
    pdf.fontSize(9).fillColor('#5b6b76').text(`Generated ${doc.generatedAt}`);
    pdf.moveDown(0.8);

    for (const table of doc.tables) {
      if (pdf.y > TABLE_TOP_LIMIT) {
        pdf.addPage();
      }
      pdf.font('Helvetica-Bold').fontSize(12).fillColor('#12202b').text(table.name);
      pdf.font('Helvetica');
      pdf.moveDown(0.3);

      const widths = columnWidths(table, USABLE_WIDTH, MIN_COL_WIDTH);
      const numeric = table.headers.map((_, index) => isNumericColumn(table, index));
      const startX = pdf.x;
      let y = pdf.y;

      drawHeader(pdf, table, startX, y, widths, numeric);
      y += HEADER_ROW_HEIGHT;
      pdf.fontSize(8);

      table.rows.forEach((row, rowIndex) => {
        if (y > ROW_BOTTOM_LIMIT) {
          pdf.addPage();
          y = pdf.y;
          drawHeader(pdf, table, startX, y, widths, numeric);
          y += HEADER_ROW_HEIGHT;
          pdf.fontSize(8);
        }
        if (rowIndex % 2 === 1) {
          pdf.rect(startX, y - 2, widths.reduce((a, b) => a + b, 0), ROW_HEIGHT).fill('#f7f9fa');
        }
        pdf.fillColor('#12202b');
        drawRow(pdf, startX, y, row, widths, numeric);
        y += ROW_HEIGHT;
      });
      pdf.y = y + 12;
      pdf.x = startX;
    }

    pdf.end();
  });
}
