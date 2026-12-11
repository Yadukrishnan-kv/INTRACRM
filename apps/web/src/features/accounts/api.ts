import { downloadFile, request, type ApiResult } from '../../api/client';
import type { AccountDetail, AccountInvoice, AccountInvoiceView, AccountPayment, AccountPaymentRow } from './types';

const data = <T,>(p: Promise<{ data: T }>) => p.then((r) => r.data);

const PAGE = 20;

export type AccountListQuery = {
  paymentStatus?: string;
  q?: string;
};

export type PaymentListQuery = {
  q?: string;
  method?: string;
  from?: string;
  to?: string;
};

export type RecordPaymentInput = {
  amountMinor: number;
  method?: string;
  paidOn: string;
  note?: string;
};

export type UpdatePaymentInput = RecordPaymentInput & { version?: number };

export const accountsApi = {
  list: (query: AccountListQuery, cursor?: string): Promise<ApiResult<AccountInvoice[]>> =>
    request<AccountInvoice[]>('/billing/invoices', {
      query: { limit: PAGE, cursor, paymentStatus: query.paymentStatus, q: query.q },
    }),
  payments: (query: PaymentListQuery, cursor?: string): Promise<ApiResult<AccountPaymentRow[]>> =>
    request<AccountPaymentRow[]>('/billing/payments', {
      query: { limit: PAGE, cursor, q: query.q, method: query.method, from: query.from, to: query.to },
    }),
  detail: (invoiceId: string) => data(request<AccountDetail>(`/billing/invoices/${invoiceId}`)),
  recordPayment: (invoiceId: string, body: RecordPaymentInput) =>
    data(
      request<{ invoice: AccountInvoiceView; payment: AccountPayment }>(`/billing/invoices/${invoiceId}/payments`, {
        method: 'POST',
        body,
      }),
    ),
  updatePayment: (paymentId: string, body: UpdatePaymentInput) =>
    data(
      request<{ invoice: AccountInvoiceView; payment: AccountPayment }>(`/billing/payments/${paymentId}`, {
        method: 'PATCH',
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
  payments: (q: PaymentListQuery) => ['accounts', 'payments', q] as const,
};
