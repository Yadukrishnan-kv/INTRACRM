export type AccountInvoice = {
  id: string;
  quotationId: string | null;
  quotationNumber: string | null;
  customerName: string | null;
  assigneeName: string | null;
  invoiceNumber: string;
  status: string;
  paymentStatus: string;
  currency: string;
  totalMinor: number;
  balanceMinor: number;
  wonAt: string | null;
  issuedOn: string | null;
};

export type AccountPayment = {
  id: string;
  invoiceId: string;
  version: number;
  provider: string;
  externalId: string;
  amountMinor: number;
  currency: string;
  method: string | null;
  status: string | null;
  note: string | null;
  paidOn: string;
  receivedAt: string;
};

export type AccountInvoiceView = {
  id: string;
  leadId: string;
  quotationId: string | null;
  provider: string;
  externalId: string;
  invoiceNumber: string;
  status: string;
  paymentStatus: string;
  currency: string;
  totalMinor: number;
  balanceMinor: number;
  issuedOn: string | null;
  dueOn: string | null;
  paidAt: string | null;
  syncStatus: string;
  lastSyncedAt: string | null;
  warning: string | null;
};

export type AccountPaymentRow = {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  quotationNumber: string | null;
  customerName: string | null;
  assigneeName: string | null;
  invoicePaymentStatus: string;
  externalId: string;
  amountMinor: number;
  currency: string;
  method: string | null;
  status: string | null;
  note: string | null;
  paidOn: string;
  receivedAt: string;
};

export type AccountDetail = {
  invoice: AccountInvoiceView;
  quotation: {
    quotationNumber: string;
    customerName: string | null;
    assigneeName: string | null;
    wonAt: string | null;
  } | null;
  payments: AccountPayment[];
};

export const PAYMENT_METHODS = ['cash', 'bank_transfer', 'upi', 'cheque', 'card', 'other'] as const;

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: 'Cash',
  bank_transfer: 'Bank transfer',
  upi: 'UPI',
  cheque: 'Cheque',
  card: 'Card',
  other: 'Other',
};
