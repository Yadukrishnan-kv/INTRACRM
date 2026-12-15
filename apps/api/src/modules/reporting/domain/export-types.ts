export const EXPORT_FORMATS = ['csv', 'xlsx', 'pdf'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export const EXPORT_DATASETS = [
  'leads',
  'follow-ups',
  'quotations',
  'sales',
  'performance',
  'leaderboard',
  'analytics',
  'funnel',
  'tracks',
] as const;
export type ExportDataset = (typeof EXPORT_DATASETS)[number];

export type ExportTable = {
  name: string;
  headers: string[];
  rows: string[][];
};

export type ExportDocument = {
  title: string;
  fileStem: string;
  generatedAt: string;
  tables: ExportTable[];
};

export type ExportFile = {
  fileName: string;
  mimeType: string;
  bytes: Buffer;
};

export function isExportFormat(value: string): value is ExportFormat {
  return (EXPORT_FORMATS as readonly string[]).includes(value);
}

export function mimeTypeFor(format: ExportFormat): string {
  switch (format) {
    case 'csv':
      return 'text/csv; charset=utf-8';
    case 'xlsx':
      return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    case 'pdf':
      return 'application/pdf';
  }
}

export function fileNameFor(stem: string, format: ExportFormat): string {
  return `${stem}.${format === 'xlsx' ? 'xlsx' : format}`;
}

export function rupees(minor: number): string {
  return (minor / 100).toFixed(2);
}

export function percent(bps: number | null | undefined): string {
  if (bps == null) {
    return '';
  }
  return `${(bps / 100).toFixed(0)}%`;
}

export function titleCase(code: string): string {
  return code.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

export function cell(value: string | number | null | undefined): string {
  if (value == null) {
    return '';
  }
  return String(value);
}

const NUMERIC_CELL_RULE = /^-?[\d,]+(\.\d+)?%?$/;

/** True if every non-empty value in this column looks like a number/currency/percent — used to right-align it in exports. */
export function isNumericColumn(table: ExportTable, columnIndex: number): boolean {
  let sawValue = false;
  for (const row of table.rows) {
    const value = row[columnIndex];
    if (!value) {
      continue;
    }
    sawValue = true;
    if (!NUMERIC_CELL_RULE.test(value)) {
      return false;
    }
  }
  return sawValue;
}

/**
 * Proportional column widths within `totalWidth`, sized to each column's longest
 * value (header or cell), with a floor so no column collapses to unreadable width.
 */
export function columnWidths(table: ExportTable, totalWidth: number, minWidth: number): number[] {
  const count = Math.max(table.headers.length, 1);
  const weights = table.headers.map((header, index) => {
    const longest = table.rows.reduce((max, row) => Math.max(max, (row[index] ?? '').length), header.length);
    return Math.min(Math.max(longest, 3), 32);
  });
  const totalWeight = weights.reduce((a, b) => a + b, 0) || count;
  const floor = Math.min(minWidth, totalWidth / count);
  let widths = weights.map((w) => Math.max((w / totalWeight) * totalWidth, floor));
  const overflow = widths.reduce((a, b) => a + b, 0) - totalWidth;
  if (overflow > 0) {
    const slack = widths.map((w) => Math.max(0, w - floor));
    const slackTotal = slack.reduce((a, b) => a + b, 0);
    if (slackTotal > 0) {
      widths = widths.map((w, i) => w - ((slack[i] ?? 0) / slackTotal) * overflow);
    }
  }
  return widths;
}
