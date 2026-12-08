import { downloadFile, request, type ApiResult } from '../../api/client';
import type { AccountDetail, AccountInvoice, AccountInvoiceView, AccountPayment } from './types';

const data = <T,>(p: Promise<{ data: T }>) => p.then((r) => r.data);

const PAGE = 20;

export type AccountListQuery = {
  paymentStatus?: string;
};

export type RecordPaymentInput = {
  amountMinor: number;
  method?: string;
  paidOn: string;
  note?: string;
};

export const accountsApi = {
  list: (query: AccountListQuery, cursor?: string): Promise<ApiResult<AccountInvoice[]>> =>
    request<AccountInvoice[]>('/billing/invoices', {
      query: { limit: PAGE, cursor, paymentStatus: query.paymentStatus },
    }),
  detail: (invoiceId: string) => data(request<AccountDetail>(`/billing/invoices/${invoiceId}`)),
  recordPayment: (invoiceId: string, body: RecordPaymentInput) =>
    data(
      request<{ invoice: AccountInvoiceView; payment: AccountPayment }>(`/billing/invoices/${invoiceId}/payments`, {
        method: 'POST',
        body,
      }),
    ),
  receiptPdf: (paymentId: string, receiptNumber: string) =>
    downloadFile(`/billing/payments/${paymentId}/receipt-pdf`, `${receiptNumber}.pdf`),
};

export const accountsKeys = {
  all: ['accounts'] as const,
  list: (q: AccountListQuery) => ['accounts', 'list', q] as const,
  detail: (invoiceId: string) => ['accounts', 'detail', invoiceId] as const,
};
