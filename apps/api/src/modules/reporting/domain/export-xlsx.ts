import ExcelJS from 'exceljs';
import { ExportDocument, isNumericColumn } from './export-types';

const MIN_COLUMN_WIDTH = 10;
const MAX_COLUMN_WIDTH = 34;

function sheetName(name: string, used: Set<string>): string {
  const base = name.replace(/[\\/*?:[\]]/g, ' ').slice(0, 31) || 'Sheet';
  let candidate = base;
  let n = 2;
  while (used.has(candidate.toLowerCase())) {
    const suffix = ` (${n})`;
    candidate = `${base.slice(0, Math.max(1, 31 - suffix.length))}${suffix}`;
    n += 1;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

export async function renderXlsx(doc: ExportDocument): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'INTRA LEADS';
  workbook.created = new Date(doc.generatedAt);
  const used = new Set<string>();
  const cover = workbook.addWorksheet(sheetName('Summary', used));
  cover.addRow([doc.title]);
  cover.addRow(['Generated', doc.generatedAt]);
  cover.getRow(1).font = { bold: true, size: 14 };
  for (const table of doc.tables) {
    const sheet = workbook.addWorksheet(sheetName(table.name, used));
    const numeric = table.headers.map((_, index) => isNumericColumn(table, index));
    sheet.columns = table.headers.map((header, index) => {
      const longest = table.rows.reduce((max, row) => Math.max(max, (row[index] ?? '').length), header.length);
      return {
        header,
        width: Math.min(Math.max(longest + 2, MIN_COLUMN_WIDTH), MAX_COLUMN_WIDTH),
        style: { alignment: { horizontal: numeric[index] ? 'right' : 'left' } },
      };
    });
    sheet.getRow(1).font = { bold: true };
    sheet.getRow(1).alignment = { horizontal: 'left' };
    for (const row of table.rows) {
      sheet.addRow(row);
    }
  }
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
