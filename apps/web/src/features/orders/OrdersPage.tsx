import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { P } from '../../auth/permissions';
import { Badge, EmptyState, ErrorState, PageHeader, Spinner } from '../../components/ui';
import { formatDate, formatMoney } from '../../lib/format';
import { ordersApi, ordersKeys } from './api';
import { OrderEditModal } from './OrderEditModal';
import type { DeliveryState, OrderRow } from './types';

const FILTERS: { id: string; label: string }[] = [
  { id: '', label: 'All' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'due_today', label: 'Due Today' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'unscheduled', label: 'Not scheduled' },
  { id: 'delivered', label: 'Delivered' },
];

const COUNTDOWN_TONE: Record<DeliveryState, string> = {
  overdue: 'danger',
  due_today: 'warning',
  upcoming: 'success',
  unscheduled: 'neutral',
  delivered: 'success',
};

export function OrdersPage() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const state = params.get('state') ?? '';
  const q = params.get('q') ?? '';
  const [editing, setEditing] = useState<OrderRow | null>(null);

  const setFilter = (id: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (id) next.set('state', id);
        else next.delete('state');
        return next;
      },
      { replace: true },
    );
  const setQ = (value: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set('q', value);
        else next.delete('q');
        return next;
      },
      { replace: true },
    );

  const query = { state: state || undefined, q: q || undefined };
  const list = useQuery({ queryKey: ordersKeys.list(query), queryFn: () => ordersApi.list(query) });
  const canManage = can(P.billingPaymentRecord);

  return (
    <>
      <PageHeader
        title="Orders"
        subtitle="Confirmed orders — track advance payments and expected delivery dates."
      />

      <div className="toolbar accounts-toolbar">
        <input
          type="search"
          className="input"
          placeholder="Search by quotation, invoice, or customer"
          aria-label="Search orders"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      <div className="btn-row chip-scroll accounts-chip-row" role="group" aria-label="Delivery status">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            className={`chip${state === f.id ? ' chip-active' : ''}`}
            aria-pressed={state === f.id}
            onClick={() => setFilter(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>

      {list.isLoading ? (
        <Spinner />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : !list.data || list.data.length === 0 ? (
        <EmptyState>No orders match this filter.</EmptyState>
      ) : (
        <div className="card table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Quotation</th>
                <th>Customer</th>
                <th>Assignee</th>
                <th>Confirmed</th>
                <th>Advance received</th>
                <th>Expected delivery</th>
                <th>Status</th>
                <th className="num">Total</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {list.data.map((o) => (
                <tr key={o.id}>
                  <td>
                    <Link to={`/quotations/${o.quotationId}`}>{o.quotationNumber}</Link>
                    {o.invoiceNumber ? <div className="muted small">{o.invoiceNumber}</div> : null}
                  </td>
                  <td>{o.customerName ?? '—'}</td>
                  <td>{o.assigneeName ?? '—'}</td>
                  <td>{formatDate(o.orderConfirmedOn)}</td>
                  <td>{o.advancePaymentReceivedOn ? formatDate(o.advancePaymentReceivedOn) : '—'}</td>
                  <td>{o.expectedDeliveryOn ? formatDate(o.expectedDeliveryOn) : '—'}</td>
                  <td>
                    <Badge value={o.countdown.label} tone={COUNTDOWN_TONE[o.countdown.state]} />
                  </td>
                  <td className="num">{formatMoney(o.totalMinor, o.currency)}</td>
                  <td>
                    {canManage ? (
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(o)}>
                        Manage
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing ? <OrderEditModal order={editing} onClose={() => setEditing(null)} /> : null}
    </>
  );
}
