import { useNavigate, useSearchParams } from 'react-router-dom';
import { Badge, EmptyState, ErrorState, PageHeader, Spinner } from '../../components/ui';
import { formatDate, formatMoney, humanize } from '../../lib/format';
import { useCursorList } from '../../lib/hooks';
import { accountsApi, accountsKeys } from './api';
import './accounts.css';

const FILTERS = [
  { id: '', label: 'All' },
  { id: 'unpaid', label: 'Unpaid' },
  { id: 'partial', label: 'Partial' },
  { id: 'paid', label: 'Paid' },
  { id: 'overdue', label: 'Overdue' },
];

function paymentStatusTone(status: string): string | undefined {
  if (status === 'paid') return 'success';
  if (status === 'overdue') return 'danger';
  if (status === 'partial') return 'warning';
  return undefined;
}

export function AccountsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const paymentStatus = params.get('status') ?? '';
  const q = params.get('q') ?? '';
  const setFilter = (id: string) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    if (id) next.set('status', id); else next.delete('status');
    return next;
  }, { replace: true });
  const setQ = (value: string) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    if (value) next.set('q', value); else next.delete('q');
    return next;
  }, { replace: true });
  const query = { paymentStatus: paymentStatus || undefined, q: q || undefined };
  const list = useCursorList(accountsKeys.list(query), (cursor) => accountsApi.list(query, cursor));

  return (
    <>
      <PageHeader title="Accounts" subtitle="Won quotations with an invoice — track collections and download receipts." />

      <div className="toolbar accounts-toolbar">
        <input
          type="search"
          className="input"
          placeholder="Search by invoice or customer"
          aria-label="Search by invoice or customer"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      <div className="btn-row chip-scroll accounts-chip-row" role="group" aria-label="Payment status">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            className={`chip${paymentStatus === f.id ? ' chip-active' : ''}`}
            aria-pressed={paymentStatus === f.id}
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
      ) : list.items.length === 0 ? (
        <EmptyState>No invoices match this filter.</EmptyState>
      ) : (
        <div className="card table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Invoice</th>
                <th>Customer</th>
                <th>Assignee</th>
                <th>Status</th>
                <th className="num">Total</th>
                <th className="num">Balance due</th>
                <th>Won</th>
              </tr>
            </thead>
            <tbody>
              {list.items.map((inv) => (
                <tr key={inv.id} className="row-link" onClick={() => navigate(`/accounts/${inv.id}`)}>
                  <td>
                    {inv.invoiceNumber}
                    {inv.quotationNumber ? <div className="muted small">{inv.quotationNumber}</div> : null}
                  </td>
                  <td>{inv.customerName ?? '—'}</td>
                  <td>{inv.assigneeName ?? '—'}</td>
                  <td>
                    <Badge value={humanize(inv.paymentStatus)} tone={paymentStatusTone(inv.paymentStatus)} />
                  </td>
                  <td className="num">{formatMoney(inv.totalMinor, inv.currency)}</td>
                  <td className="num">{formatMoney(inv.balanceMinor, inv.currency)}</td>
                  <td>{inv.wonAt ? formatDate(inv.wonAt) : '—'}</td>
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
