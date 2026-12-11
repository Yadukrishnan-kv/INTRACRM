export type DeliveryState = 'delivered' | 'overdue' | 'due_today' | 'upcoming' | 'unscheduled';

export type DeliveryCountdown = {
  state: DeliveryState;
  daysRemaining: number | null;
  label: string;
};

export type OrderRow = {
  id: string;
  leadId: string;
  quotationId: string;
  quotationNumber: string;
  invoiceId: string | null;
  invoiceNumber: string | null;
  invoicePaymentStatus: string | null;
  customerName: string | null;
  customerPhone: string | null;
  totalMinor: number;
  currency: string;
  assigneeMembershipId: string | null;
  assigneeName: string | null;
  orderConfirmedOn: string;
  advancePaymentReceivedOn: string | null;
  expectedDeliveryOn: string | null;
  actualDeliveryOn: string | null;
  notes: string | null;
  version: number;
  countdown: DeliveryCountdown;
};
