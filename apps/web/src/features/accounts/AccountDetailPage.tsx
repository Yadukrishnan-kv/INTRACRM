import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { P } from '../../auth/permissions';
import { Badge, EmptyState, ErrorState, PageHeader, Spinner } from '../../components/ui';
import { formatDate, formatMoney, humanize } from '../../lib/format';
import { accountsApi, accountsKeys } from './api';
import { RecordPaymentModal } from './RecordPaymentModal';
import { PAYMENT_METHOD_LABELS, type AccountPayment } from './types';

function paymentStatusTone(status: string): string | undefined {
  if (status === 'paid') return 'success';
  if (status === 'overdue') return 'danger';
  if (status === 'partial') return 'warning';
  return undefined;
}

export function AccountDetailPage() {
  const { invoiceId = '' } = useParams();
  const { can } = useAuth();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState<AccountPayment | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const query = useQuery({ queryKey: accountsKeys.detail(invoiceId), queryFn: () => accountsApi.detail(invoiceId) });

  const downloadReceipt = async (paymentId: string, receiptNumber: string) => {
    setDownloadingId(paymentId);
    try {
      await accountsApi.receiptPdf(paymentId, receiptNumber);
    } finally {
      setDownloadingId(null);
    }
  };

  if (query.isLoading) return <Spinner />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  const d = query.data;
  if (!d) return null;

  const canRecordPayment = can(P.billingPaymentRecord) && d.invoice.balanceMinor > 0;

  return (
    <>
      <Link to="/accounts" className="back-link">
        ← Accounts
      </Link>
      <PageHeader
        title={d.invoice.invoiceNumber}
        subtitle={
          <>
            {d.quotation?.customerName ?? '—'} <Badge value={humanize(d.invoice.paymentStatus)} tone={paymentStatusTone(d.invoice.paymentStatus)} />{' '}
            {formatMoney(d.invoice.totalMinor, d.invoice.currency)}
          </>
        }
        actions={
          canRecordPayment ? (
            <button type="button" className="btn btn-primary" onClick={() => setModalOpen(true)}>
              Record payment
            </button>
          ) : null
        }
      />

      <div className="detail-grid">
        <section className="card">
          <h2>Details</h2>
          <dl className="facts">
            <div>
              <dt>Quotation</dt>
              <dd>
                {d.invoice.quotationId ? (
                  <Link to={`/quotations/${d.invoice.quotationId}`}>{d.quotation?.quotationNumber ?? d.invoice.quotationId}</Link>
                ) : (
                  '—'
                )}
              </dd>
            </div>
            <div>
              <dt>Customer</dt>
              <dd>{d.quotation?.customerName ?? '—'}</dd>
            </div>
            <div>
              <dt>Assignee</dt>
              <dd>{d.quotation?.assigneeName ?? '—'}</dd>
            </div>
            <div>
              <dt>Won</dt>
              <dd>{d.quotation?.wonAt ? formatDate(d.quotation.wonAt) : '—'}</dd>
            </div>
            <div>
              <dt>Issued</dt>
              <dd>{d.invoice.issuedOn ? formatDate(d.invoice.issuedOn) : '—'}</dd>
            </div>
            <div>
              <dt>Total</dt>
              <dd>{formatMoney(d.invoice.totalMinor, d.invoice.currency)}</dd>
            </div>
            <div>
              <dt>Balance due</dt>
              <dd>{formatMoney(d.invoice.balanceMinor, d.invoice.currency)}</dd>
            </div>
            <div>
              <dt>Due by</dt>
              <dd>{d.invoice.dueOn ? formatDate(d.invoice.dueOn) : '—'}</dd>
            </div>
          </dl>
        </section>

        <section className="card">
          <h2>Payments</h2>
          {d.payments.length === 0 ? (
            <EmptyState>No payments recorded yet.</EmptyState>
          ) : (
            <ul className="list">
              {d.payments.map((p) => (
                <li key={p.id}>
                  <div className="list-row">
                    <strong>{formatMoney(p.amountMinor, p.currency)}</strong>
                    <span className="muted small">{formatDate(p.paidOn)}</span>
                  </div>
                  <span className="muted small">
                    {p.method ? PAYMENT_METHOD_LABELS[p.method] ?? humanize(p.method) : '—'} · Receipt {p.externalId}
                  </span>
                  {p.note ? <div className="muted small">{p.note}</div> : null}
                  <div className="list-row">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={downloadingId === p.id}
                      onClick={() => downloadReceipt(p.id, p.externalId)}
                    >
                      {downloadingId === p.id ? 'Downloading…' : 'Download receipt'}
                    </button>
                    {can(P.billingPaymentRecord) && p.provider === 'manual' ? (
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingPayment(p)}>
                        Edit
                      </button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {modalOpen ? (
        <RecordPaymentModal
          invoiceId={invoiceId}
          balanceMinor={d.invoice.balanceMinor}
          currency={d.invoice.currency}
          onClose={() => setModalOpen(false)}
        />
      ) : null}
      {editingPayment ? (
        <RecordPaymentModal
          invoiceId={invoiceId}
          balanceMinor={d.invoice.balanceMinor}
          currency={d.invoice.currency}
          payment={editingPayment}
          onClose={() => setEditingPayment(null)}
        />
      ) : null}
    </>
  );
}
