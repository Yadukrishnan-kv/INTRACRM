export type PaymentReportInput = {
  amountMinor: number;
  method: string | null;
  paidOn: string;
  invoicePaymentStatus: string;
  assigneeMembershipId: string | null;
  assigneeName: string | null;
};

export type PaymentReportView = {
  generatedAt: string;
  totals: {
    count: number;
    amountMinor: number;
    averageMinor: number | null;
  };
  byMethod: { method: string; count: number; amountMinor: number }[];
  byInvoiceStatus: { status: string; count: number; amountMinor: number }[];
  byAssignee: { membershipId: string | null; name: string | null; count: number; amountMinor: number }[];
  byMonth: { month: string; count: number; amountMinor: number }[];
};

export function summarizePayments(rows: PaymentReportInput[]): Omit<PaymentReportView, 'generatedAt'> {
  const byMethod = new Map<string, { count: number; amountMinor: number }>();
  const byInvoiceStatus = new Map<string, { count: number; amountMinor: number }>();
  const byAssignee = new Map<string, { membershipId: string | null; name: string | null; count: number; amountMinor: number }>();
  const byMonth = new Map<string, { count: number; amountMinor: number }>();

  let totalAmount = 0;
  for (const row of rows) {
    totalAmount += row.amountMinor;

    const methodKey = row.method ?? 'other';
    const method = byMethod.get(methodKey) ?? { count: 0, amountMinor: 0 };
    method.count += 1;
    method.amountMinor += row.amountMinor;
    byMethod.set(methodKey, method);

    const status = byInvoiceStatus.get(row.invoicePaymentStatus) ?? { count: 0, amountMinor: 0 };
    status.count += 1;
    status.amountMinor += row.amountMinor;
    byInvoiceStatus.set(row.invoicePaymentStatus, status);

    const assigneeKey = row.assigneeMembershipId ?? 'unassigned';
    const assignee = byAssignee.get(assigneeKey) ?? {
      membershipId: row.assigneeMembershipId,
      name: row.assigneeName,
      count: 0,
      amountMinor: 0,
    };
    assignee.count += 1;
    assignee.amountMinor += row.amountMinor;
    byAssignee.set(assigneeKey, assignee);

    const monthKey = row.paidOn.slice(0, 7);
    const month = byMonth.get(monthKey) ?? { count: 0, amountMinor: 0 };
    month.count += 1;
    month.amountMinor += row.amountMinor;
    byMonth.set(monthKey, month);
  }

  return {
    totals: {
      count: rows.length,
      amountMinor: totalAmount,
      averageMinor: rows.length ? Math.round(totalAmount / rows.length) : null,
    },
    byMethod: [...byMethod.entries()]
      .map(([method, v]) => ({ method, ...v }))
      .sort((a, b) => b.amountMinor - a.amountMinor),
    byInvoiceStatus: [...byInvoiceStatus.entries()]
      .map(([status, v]) => ({ status, ...v }))
      .sort((a, b) => b.amountMinor - a.amountMinor),
    byAssignee: [...byAssignee.values()].sort((a, b) => b.amountMinor - a.amountMinor),
    byMonth: [...byMonth.entries()].map(([month, v]) => ({ month, ...v })).sort((a, b) => (a.month < b.month ? -1 : 1)),
  };
}
