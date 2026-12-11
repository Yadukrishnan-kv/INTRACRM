import { request } from '../../api/client';
import type { OrderRow } from './types';

const data = <T,>(p: Promise<{ data: T }>) => p.then((r) => r.data);

export type OrderListQuery = {
  state?: string;
  assignedToMembershipId?: string;
  q?: string;
  from?: string;
  to?: string;
};

export type UpdateOrderInput = {
  orderConfirmedOn?: string;
  advancePaymentReceivedOn?: string | null;
  expectedDeliveryOn?: string | null;
  actualDeliveryOn?: string | null;
  assignedToMembershipId?: string | null;
  notes?: string;
  version?: number;
};

export const ordersApi = {
  list: (query: OrderListQuery) => data(request<OrderRow[]>('/orders', { query })),
  update: (orderId: string, body: UpdateOrderInput) =>
    data(request<OrderRow>(`/orders/${orderId}`, { method: 'PATCH', body })),
};

export const ordersKeys = {
  all: ['orders'] as const,
  list: (q: OrderListQuery) => ['orders', 'list', q] as const,
};
