import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Badge, EmptyState, ErrorState, PageHeader, Spinner } from '../../components/ui';
import { formatDate, formatMoney, humanize } from '../../lib/format';
import { useCursorList } from '../../lib/hooks';
import { accountsApi, accountsKeys } from './api';
import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS } from './types';
import './accounts.css';

function paymentStatusTone(status: string): string | undefined {
  if (status === 'paid') return 'success';
  if (status === 'overdue') return 'danger';
  if (status === 'partial') return 'warning';
  return undefined;
}

export function PaymentsPage() {
  const [params, setParams] = useSearchParams();
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const setMany = (values: Record<string, string>) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(values)) {
        if (v) next.set(k, v);
        else next.delete(k);
      }
      return next;
    }, { replace: true });

  const q = params.get('q') ?? '';
  const method = params.get('method') ?? '';
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';

  const query = {
    q: q || undefined,
    method: method || undefined,
    from: from ? new Date(from).toISOString() : undefined,
    to: to ? new Date(new Date(to).getTime() + 86_400_000).toISOString() : undefined,
  };
  const list = useCursorList(accountsKeys.payments(query), (cursor) => accountsApi.payments(query, cursor));

  const downloadReceipt = async (paymentId: string, receiptNumber: string) => {
    setDownloadingId(paymentId);
    try {
      await accountsApi.receiptPdf(paymentId, receiptNumber);
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <>
      <Link className="back-link" to="/accounts">
        ← Accounts
      </Link>
      <PageHeader title="Payment history" subtitle="Every payment recorded against an invoice, tenant-wide." />

      <div className="toolbar accounts-toolbar">
        <input
          type="search"
          className="input"
          placeholder="Search by invoice or customer"
          aria-label="Search by invoice or customer"
          value={q}
          onChange={(e) => setMany({ q: e.target.value })}
        />
        <select className="input" aria-label="Method" value={method} onChange={(e) => setMany({ method: e.target.value })}>
          <option value="">All methods</option>
          {PAYMENT_METHODS.map((m) => (
            <option key={m} value={m}>
              {PAYMENT_METHOD_LABELS[m]}
            </option>
          ))}
        </select>
        <input type="date" className="input" aria-label="From date" value={from} max={to || undefined} onChange={(e) => setMany({ from: e.target.value })} />
        <input type="date" className="input" aria-label="To date" value={to} min={from || undefined} onChange={(e) => setMany({ to: e.target.value })} />
        {q || method || from || to ? (
          <button type="button" className="btn btn-ghost" onClick={() => setMany({ q: '', method: '', from: '', to: '' })}>
            Clear
          </button>
        ) : null}
      </div>

      {list.isLoading ? (
        <Spinner />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : list.items.length === 0 ? (
        <EmptyState>No payments match this filter.</EmptyState>
      ) : (
        <div className="card table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Paid on</th>
                <th>Invoice</th>
                <th>Customer</th>
                <th>Assignee</th>
                <th>Method</th>
                <th>Status</th>
                <th className="num">Amount</th>
                <th>Details</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {list.items.map((p) => (
                <tr key={p.id}>
                  <td>{formatDate(p.paidOn)}</td>
                  <td>
                    <Link to={`/accounts/${p.invoiceId}`}>{p.invoiceNumber}</Link>
                    {p.quotationNumber ? <div className="muted small">{p.quotationNumber}</div> : null}
                  </td>
                  <td>{p.customerName ?? '—'}</td>
                  <td>{p.assigneeName ?? '—'}</td>
                  <td>{p.method ? PAYMENT_METHOD_LABELS[p.method] ?? humanize(p.method) : '—'}</td>
                  <td>
                    <Badge value={humanize(p.invoicePaymentStatus)} tone={paymentStatusTone(p.invoicePaymentStatus)} />
                  </td>
                  <td className="num">{formatMoney(p.amountMinor, p.currency)}</td>
                  <td>
                    <div className="muted small">Receipt {p.externalId}</div>
                    {p.note ? <div className="muted small">{p.note}</div> : null}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={downloadingId === p.id}
                      onClick={() => downloadReceipt(p.id, p.externalId)}
                    >
                      {downloadingId === p.id ? 'Downloading…' : 'Receipt'}
                    </button>
                    <Link className="btn btn-ghost btn-sm" to={`/accounts/${p.invoiceId}`}>
                      Edit
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {list.hasNextPage ? (
            <div className="table-footer">
              <button type="button" className="btn btn-ghost" onClick={() => list.fetchNextPage()} disabled={list.isFetchingNextPage}>
                {list.isFetchingNextPage ? 'Loading…' : 'Load more'}
              </button>
            </div>
          ) : null}
        </div>
      )}
    </>
  );
}
