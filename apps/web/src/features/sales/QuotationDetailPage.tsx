import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { P } from '../../auth/permissions';
import { fromLocalInput, TextArea, TextField, toLocalInput } from '../../components/form';
import { ConfirmModal, Modal } from '../../components/Modal';
import { Badge, EmptyState, ErrorState, PageHeader, Spinner } from '../../components/ui';
import { formatBps, formatDateTime, formatMoney } from '../../lib/format';
import { errorMessage } from '../../api/client';
import { useToast } from '../../components/toast';
import { useApiMutation } from '../../lib/hooks';
import { leadKeys, leadsApi } from '../leads/api';
import { StageChangeModal, useLeadInvalidation, type StageMoveRequest } from '../leads/LeadWidgets';
import { RecordPaymentModal } from '../accounts/RecordPaymentModal';
import { salesApi, type QuotationPdfOptions } from './api';
import { QuotationPdfOptionsModal } from './QuotationPdfOptionsModal';
import { salesKeys } from './keys';
import {
  addDaysYmd,
  canDownloadQuotationPdf,
  displayQuotationTitle,
  formatDay,
  isDraft,
  isEditable,
  isPending,
  predictionLabel,
  predictionPercent,
  quotationItemToInput,
  quotationTone,
  statusActionLabel,
  statusActions,
  warrantyTone,
} from './logic';
import { QUOTATION_STATUSES, QUOTATION_STATUS_LABELS, type Quotation, type QuotationItem } from './types';
import './sales.css';

type Dialog =
  | { kind: 'send' }
  | { kind: 'schedule' }
  | { kind: 'log' }
  | { kind: 'lost' }
  | { kind: 'leadLost'; reason: string }
  | { kind: 'status'; status: string }
  | { kind: 'delete' }
  | { kind: 'deleteLine'; line: QuotationItem }
  | { kind: 'revertWon' }
  | null;

export function QuotationDetailPage() {
  const { quotationId = '' } = useParams();
  const query = useQuery({ queryKey: salesKeys.quotation(quotationId), queryFn: () => salesApi.quotation(quotationId) });
  if (query.isLoading) return <Spinner />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  return <QuotationDetail q={query.data!} />;
}

function QuotationDetail({ q }: { q: Quotation }) {
  const { can } = useAuth();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<Dialog>(null);
  const close = () => setDialog(null);
  // Quotation status changes can move the lead along the pipeline, and can
  // change who gets sales-achievement credit (status change, reassignment),
  // so lead views and every achievement-derived screen are refreshed too.
  const invalidate = [
    salesKeys.quotationsAll,
    leadKeys.all,
    leadKeys.detail(q.leadId),
    ['timeline'],
    ['dashboard'],
    ['performance'],
    ['targets'],
    ['analytics'],
  ];
  const opts = (success: string) => ({ success, invalidate, onSuccess: close });

  const send = useApiMutation(
    (body: { nextFollowUpAt?: string; expectedCloseOn?: string; notes?: string }) =>
      salesApi.sendQuotation(q.id, { version: q.version, ...body }),
    opts('Quotation sent'),
  );
  const followUp = useApiMutation(
    (body: { nextFollowUpAt?: string; expectedCloseOn?: string; note?: string; logged?: boolean }) =>
      salesApi.quotationFollowUp(q.id, { version: q.version, ...body }),
    opts('Follow-up saved'),
  );
  const canMarkLeadLost = can(P.leadChangeStage) && q.leadLifecycleStatus === 'open';
  const status = useApiMutation(
    (body: { status: string; reason?: string }) => salesApi.changeQuotationStatus(q.id, { version: q.version, ...body }),
    {
      success: (r: Quotation) =>
        r.status === 'won' && r.leadLifecycleStatus === 'won' ? 'Quotation won — lead moved to Won' : 'Status updated',
      invalidate,
      onSuccess: (_r: Quotation, vars: { status: string; reason?: string }) => {
        // A rejected quotation may be re-quoted, so the lead is not closed
        // automatically — offer it instead.
        if (vars.status === 'lost' && canMarkLeadLost) setDialog({ kind: 'leadLost', reason: vars.reason ?? '' });
        else close();
      },
    },
  );
  const remove = useApiMutation(() => salesApi.deleteQuotation(q.id), {
    success: q.status === 'won' ? 'Quotation deleted' : 'Draft quotation deleted',
    invalidate,
    onSuccess: () => navigate('/quotations', { replace: true }),
  });
  const revertWon = useApiMutation(() => salesApi.revertWonQuotation(q.id, { version: q.version }), opts('Reverted to Approved'));
  const deleteLine = useApiMutation(
    (line: QuotationItem) =>
      salesApi.updateQuotation(q.id, {
        version: q.version,
        items: q.items.filter((r) => r.id !== line.id).map(quotationItemToInput),
      }),
    opts('Line deleted'),
  );

  const warranties = useQuery({
    queryKey: salesKeys.warranties({ quotationId: q.id }),
    queryFn: () => salesApi.warranties({ quotationId: q.id }).then((r) => r.data),
    enabled: can(P.warrantyRead),
  });

  const canManageWon = can(P.quotationManageWon);
  const canViewMargin = can(P.quotationViewMargin);
  const canEdit = isDraft(q) && can(P.quotationCreate);
  const canRevise = (isEditable(q) || (q.status === 'won' && canManageWon)) && !isDraft(q) && can(P.quotationCreate);
  const canDeleteWon = q.status === 'won' && canManageWon && can(P.quotationDelete);
  const canRevertWon = q.status === 'won' && canManageWon;
  const canSend = can(P.quotationSend);
  const next = can(P.quotationAccept) ? statusActions(q) : [];
  const canIssueWarranty = can(P.warrantyCreate) && (q.status === 'approved' || q.status === 'won');
  const canDownloadPdf = canDownloadQuotationPdf(q);
  const pdfTitle = canDownloadPdf ? undefined : 'Available while the quotation is in draft, or once it is approved';
  const canDownloadInvoice = q.status === 'won' && can(P.billingRead);
  const [invoiceDownloading, setInvoiceDownloading] = useState(false);
  const downloadInvoice = async () => {
    setInvoiceDownloading(true);
    try {
      await salesApi.invoicePdf(q.id, q.quotationNumber);
    } finally {
      setInvoiceDownloading(false);
    }
  };

  // "Record payment" is only offered once the quotation has gone approved → won
  // (the invoice is auto-generated at that point) and there's still a balance due.
  const canSeePayments = q.status === 'won' && can(P.billingPaymentRecord);
  const billing = useQuery({
    queryKey: leadKeys.sub(q.leadId, 'billing'),
    queryFn: () => leadsApi.billing(q.leadId),
    enabled: canSeePayments,
  });
  const invoice = billing.data?.invoices.find((inv) => inv.quotationId === q.id) ?? null;
  const canRecordPayment = canSeePayments && !!invoice && invoice.balanceMinor > 0;
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [pdfOptionsOpen, setPdfOptionsOpen] = useState(false);
  const [pdfDownloading, setPdfDownloading] = useState(false);
  const downloadPdfWithOptions = async (options: QuotationPdfOptions) => {
    setPdfDownloading(true);
    try {
      await salesApi.quotationPdf(q.id, q.quotationNumber, options);
      setPdfOptionsOpen(false);
    } finally {
      setPdfDownloading(false);
    }
  };
  const busy = send.isPending || followUp.isPending || status.isPending || remove.isPending || deleteLine.isPending || revertWon.isPending;
  const currentIndex = QUOTATION_STATUSES.indexOf(q.status as (typeof QUOTATION_STATUSES)[number]);

  return (
    <>
      <Link to="/quotations" className="back-link">
        ← Quotations
      </Link>
      <PageHeader
        title={displayQuotationTitle(q)}
        subtitle={
          <>
            {q.quotationNumber} <Badge value={QUOTATION_STATUS_LABELS[q.status] ?? q.status} tone={quotationTone(q.status)} /> {formatMoney(q.totalMinor, q.currency)}
          </>
        }
        actions={
          <div className="btn-row">
            <button
              type="button"
              className="btn btn-ghost"
              disabled={!canDownloadPdf}
              title={pdfTitle}
              onClick={() => setPdfOptionsOpen(true)}
            >
              Download PDF
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={!canDownloadPdf}
              title={pdfTitle}
              onClick={() => {
                void salesApi.quotationPdf(q.id, q.quotationNumber);
                const phone = (q.customerPhone ?? '').replace(/\D/g, '');
                const text = `Quotation ${q.quotationNumber} for ${q.customerName ?? 'you'}: ${formatMoney(q.totalMinor, q.currency)}. Please find the attached PDF.`;
                window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
              }}
            >
              Share on WhatsApp
            </button>
            {canDownloadInvoice ? (
              <button type="button" className="btn btn-ghost" disabled={invoiceDownloading} onClick={() => void downloadInvoice()}>
                {invoiceDownloading ? 'Downloading…' : 'Convert to Invoice'}
              </button>
            ) : null}
            {canRecordPayment ? (
              <button type="button" className="btn btn-primary" onClick={() => setPaymentModalOpen(true)}>
                Record payment
              </button>
            ) : null}
            {canRevise ? (
              <Link className="btn btn-ghost" to={`/quotations/${q.id}/edit`}>
                Revise quotation
              </Link>
            ) : null}
            {canRevertWon ? (
              <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setDialog({ kind: 'revertWon' })}>
                Revert Won
              </button>
            ) : null}
            {canDeleteWon ? (
              <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setDialog({ kind: 'delete' })}>
                Delete
              </button>
            ) : null}
            {canEdit ? (
              <>
                <Link className="btn btn-ghost" to={`/quotations/${q.id}/edit`}>
                  Edit
                </Link>
                <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setDialog({ kind: 'delete' })}>
                  Delete
                </button>
              </>
            ) : null}
            {isDraft(q) && canSend ? (
              <button type="button" className="btn btn-primary" disabled={busy} onClick={() => setDialog({ kind: 'send' })}>
                Send quotation
              </button>
            ) : null}
          </div>
        }
      />

      <div className="detail-grid">
        <section className="card">
          <h2>Details</h2>
          <div className="sales-steps" aria-label="Status progression">
            {QUOTATION_STATUSES.map((s, i) => (
              <span
                key={s}
                aria-current={s === q.status ? 'step' : undefined}
                className={`sales-step${s === q.status ? ' sales-step-current' : i < currentIndex && q.status !== 'lost' ? ' sales-step-done' : ''}`}
              >
                {QUOTATION_STATUS_LABELS[s]}
              </span>
            ))}
          </div>
          <dl className="facts">
            <div>
              <dt>Lead</dt>
              <dd>
                <Link to={`/leads/${q.leadId}`}>{q.leadNumber ? `${q.leadNumber} · ${q.leadTitle ?? ''}` : 'Open lead'}</Link>
              </dd>
            </div>
            <div>
              <dt>Customer</dt>
              <dd>{q.customerName ?? '—'}</dd>
            </div>
            <div>
              <dt>Assignee</dt>
              <dd>{q.assigneeName ?? '—'}</dd>
            </div>
            <div>
              <dt>Valid until</dt>
              <dd>{formatDay(q.validUntilOn)}</dd>
            </div>
            <div>
              <dt>Sent</dt>
              <dd>{formatDateTime(q.sentAt)}</dd>
            </div>
            {q.wonAt ? (
              <div>
                <dt>Won</dt>
                <dd>{formatDateTime(q.wonAt)}</dd>
              </div>
            ) : null}
            {q.lostAt ? (
              <div>
                <dt>Lost</dt>
                <dd>{formatDateTime(q.lostAt)}</dd>
              </div>
            ) : null}
          </dl>
          {q.notes?.trim() ? (
            <>
              <h3>Notes</h3>
              <p className="prewrap">{q.notes}</p>
            </>
          ) : null}
          {q.terms?.trim() ? (
            <>
              <h3>Terms</h3>
              <p className="prewrap">{q.terms}</p>
            </>
          ) : null}
          {q.specs.length ? (
            <>
              <div className="list-row">
                <h3>Product specification and technical details</h3>
                {canEdit ? (
                  <Link className="btn btn-ghost btn-sm" to={`/quotations/${q.id}/edit`}>
                    Edit
                  </Link>
                ) : null}
              </div>
              <dl className="facts">
                {q.specs.map((row, i) => (
                  <div key={i}>
                    <dt>{row.label}</dt>
                    <dd>{row.value}</dd>
                  </div>
                ))}
              </dl>
            </>
          ) : null}
          {q.lostReason?.trim() ? (
            <>
              <h3>Loss reason</h3>
              <p className="prewrap">{q.lostReason}</p>
            </>
          ) : null}
        </section>

        <section className="card stack">
          <div>
            <h2>Closing prediction</h2>
            {q.closingPrediction ? (
              <>
                <div className="list-row">
                  <strong>{predictionLabel(q)}</strong>
                </div>
                <div className="bar" style={{ margin: '8px 0' }}>
                  <span style={{ width: `${predictionPercent(q)}%` }} />
                </div>
                <ul className="small muted" style={{ margin: 0, paddingLeft: 18 }}>
                  {q.closingPrediction.reasons.slice(0, 3).map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="muted">—</p>
            )}
          </div>
          <dl className="facts">
            <div>
              <dt>Expected close date</dt>
              <dd>{q.expectedCloseOn ? formatDay(q.expectedCloseOn) : 'Not set'}</dd>
            </div>
            <div>
              <dt>Next reminder</dt>
              <dd>{q.nextFollowUpAt ? formatDateTime(q.nextFollowUpAt) : 'No reminder scheduled'}</dd>
            </div>
            <div>
              <dt>Last followed up</dt>
              <dd>{formatDateTime(q.lastFollowedUpAt)}</dd>
            </div>
          </dl>
          {q.followUpNote?.trim() ? <p className="prewrap">{q.followUpNote}</p> : null}
          <div className="btn-row">
            {isPending(q) && canSend ? (
              <>
                <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setDialog({ kind: 'log' })}>
                  Log follow-up
                </button>
                <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setDialog({ kind: 'schedule' })}>
                  Schedule reminder
                </button>
              </>
            ) : null}
            {canIssueWarranty ? (
              <Link className="btn btn-ghost" to={`/warranties/create?leadId=${q.leadId}&quotationId=${q.id}`}>
                Issue warranty
              </Link>
            ) : null}
          </div>
          {next.length ? (
            <div className="btn-row">
              {next.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`btn ${s === 'lost' ? 'btn-danger' : s === 'won' ? 'btn-primary' : 'btn-ghost'}`}
                  disabled={busy}
                  onClick={() => setDialog(s === 'lost' ? { kind: 'lost' } : { kind: 'status', status: s })}
                >
                  {statusActionLabel(s, QUOTATION_STATUS_LABELS)}
                </button>
              ))}
            </div>
          ) : null}
        </section>

        <section className="card span-2 table-wrap">
          <h2 className="sales-pad-head">Line items</h2>
          {q.items.length === 0 ? (
            <EmptyState>No line items</EmptyState>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Description</th>
                  <th className="num">Size (W×H)</th>
                  <th className="num">Opening</th>
                  <th className="num">Qty</th>
                  <th className="num">Unit price</th>
                  <th className="num">Tax</th>
                  <th className="num">Line total</th>
                  {canEdit ? <th aria-label="Actions" /> : null}
                </tr>
              </thead>
              <tbody>
                {q.items.map((line) => (
                  <tr key={line.id}>
                    <td>{line.itemCode ?? '—'}</td>
                    <td>
                      {line.description}
                      {line.productName ? <div className="muted small">{line.productName}</div> : null}
                    </td>
                    <td className="num">{line.width != null || line.height != null ? `${line.width ?? '—'} × ${line.height ?? '—'}` : '—'}</td>
                    <td className="num">{line.opening ?? '—'}</td>
                    <td className="num">{line.quantity}</td>
                    <td className="num">{formatMoney(line.unitPriceMinor, q.currency)}</td>
                    <td className="num">{line.taxBps ? formatBps(line.taxBps) : '—'}</td>
                    <td className="num">{formatMoney(line.lineTotalMinor, q.currency)}</td>
                    {canEdit ? (
                      <td className="num">
                        <div className="btn-row sales-row-actions">
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            disabled={busy || q.items.length === 1}
                            title={q.items.length === 1 ? 'Keep at least one line item' : undefined}
                            onClick={() => setDialog({ kind: 'deleteLine', line })}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {canEdit && q.items.length === 1 ? (
            <p className="muted small sales-pad-note">
              A quotation needs at least one line item, so the last one can't be deleted.
            </p>
          ) : null}
          {q.charges.length ? (
            <>
              <h3 className="sales-pad-head">Additional charges</h3>
              <table className="table">
                <tbody>
                  {q.charges.map((c, i) => (
                    <tr key={i}>
                      <td>{c.description}</td>
                      <td className="num">{c.taxBps ? formatBps(c.taxBps) : '—'}</td>
                      <td className="num">{formatMoney(c.amountMinor, q.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : null}
          <div className="sales-pad-foot">
            <dl className="sales-totals">
              <dt>Subtotal</dt>
              <dd>{formatMoney(q.subtotalMinor, q.currency)}</dd>
              <dt>Total discount</dt>
              <dd>−{formatMoney(q.discountMinor, q.currency)}</dd>
              <dt>{q.gstInclusive ? 'GST (included)' : 'GST'}</dt>
              <dd>{formatMoney(q.taxMinor, q.currency)}</dd>
              {canViewMargin && q.items.some((i) => i.vendorPriceMinor != null) ? (
                <>
                  <dt>Profit after discount (internal)</dt>
                  <dd>{formatMoney(q.profitMinor, q.currency)}</dd>
                </>
              ) : null}
              <dt className="sales-grand">Total</dt>
              <dd className="sales-grand">{formatMoney(q.totalMinor, q.currency)}</dd>
            </dl>
          </div>
        </section>

        {q.revisions.length ? (
          <section className="card span-2">
            <h2>Revision history</h2>
            <ul className="list">
              {[...q.revisions].reverse().map((r) => (
                <li key={r.revision}>
                  <div className="list-row">
                    <strong>Revision {r.revision}</strong>
                    <span>{formatMoney(r.totalMinor, q.currency)}</span>
                  </div>
                  <span className="muted small">
                    Replaced {r.savedAt.slice(0, 10)} · subtotal {formatMoney(r.subtotalMinor, q.currency)}, discount{' '}
                    {formatMoney(r.discountMinor, q.currency)}, GST {formatMoney(r.taxMinor, q.currency)}
                  </span>
                </li>
              ))}
              <li>
                <div className="list-row">
                  <strong>Revision {q.revision} (current)</strong>
                  <span>{formatMoney(q.totalMinor, q.currency)}</span>
                </div>
              </li>
            </ul>
          </section>
        ) : null}

        {can(P.warrantyRead) && (warranties.data?.length ?? 0) > 0 ? (
          <section className="card span-2">
            <h2>Warranty cards</h2>
            <ul className="list">
              {warranties.data!.map((w) => (
                <li key={w.id}>
                  <div className="list-row">
                    <Link to={`/warranties/${w.id}`}>{w.cardNumber}</Link>
                    <Badge value={w.statusLabel} tone={warrantyTone(w.status)} />
                  </div>
                  <span className="muted small">
                    {formatDay(w.warrantyStartOn)} – {formatDay(w.warrantyEndOn)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      {dialog?.kind === 'send' ? (
        <SendDialog q={q} busy={send.isPending} onClose={close} onSubmit={(b) => send.mutate(b)} />
      ) : null}
      {dialog?.kind === 'schedule' ? (
        <ScheduleDialog q={q} busy={followUp.isPending} onClose={close} onSubmit={(b) => followUp.mutate(b)} />
      ) : null}
      {dialog?.kind === 'log' ? (
        <NoteDialog
          title="Log follow-up"
          label="Notes"
          initial={q.followUpNote ?? ''}
          required={false}
          busy={followUp.isPending}
          onClose={close}
          onSubmit={(note) => followUp.mutate({ note: note || undefined, logged: true })}
        />
      ) : null}
      {dialog?.kind === 'lost' ? (
        <NoteDialog
          title="Mark lost"
          label="Loss reason"
          initial={q.lostReason ?? ''}
          required
          danger
          busy={status.isPending}
          onClose={close}
          onSubmit={(reason) => status.mutate({ status: 'lost', reason })}
        />
      ) : null}
      {dialog?.kind === 'leadLost' ? (
        <MarkLeadLostDialog q={q} reason={dialog.reason} onClose={close} />
      ) : null}
      <ConfirmModal
        open={dialog?.kind === 'status'}
        title={dialog?.kind === 'status' ? statusActionLabel(dialog.status, QUOTATION_STATUS_LABELS) : ''}
        message={
          dialog?.kind === 'status'
            ? `Move ${q.quotationNumber} to ${QUOTATION_STATUS_LABELS[dialog.status] ?? dialog.status}?`
            : ''
        }
        busy={status.isPending}
        onClose={close}
        onConfirm={() => dialog?.kind === 'status' && status.mutate({ status: dialog.status })}
      />
      <ConfirmModal
        open={dialog?.kind === 'revertWon'}
        title="Revert Won"
        message={`Move ${q.quotationNumber} back to Approved and remove its auto-created invoice/order? This is blocked if a payment has already been recorded against it.`}
        confirmLabel="Revert"
        danger
        busy={revertWon.isPending}
        onClose={close}
        onConfirm={() => revertWon.mutate(undefined)}
      />
      <ConfirmModal
        open={dialog?.kind === 'delete'}
        title="Delete quotation"
        message={
          q.status === 'won'
            ? `Delete ${q.quotationNumber}? It is marked Won — this cannot be undone.`
            : 'Delete this draft quotation?'
        }
        confirmLabel="Delete"
        danger
        busy={remove.isPending}
        onClose={close}
        onConfirm={() => remove.mutate(undefined)}
      />
      <ConfirmModal
        open={dialog?.kind === 'deleteLine'}
        title="Delete line"
        message={dialog?.kind === 'deleteLine' ? `Remove “${dialog.line.description}” from this quotation?` : ''}
        confirmLabel="Delete"
        danger
        busy={deleteLine.isPending}
        onClose={close}
        onConfirm={() => dialog?.kind === 'deleteLine' && deleteLine.mutate(dialog.line)}
      />
      {paymentModalOpen && invoice ? (
        <RecordPaymentModal
          invoiceId={invoice.id}
          balanceMinor={invoice.balanceMinor}
          currency={invoice.currency}
          onClose={() => setPaymentModalOpen(false)}
          extraInvalidateKeys={[leadKeys.sub(q.leadId, 'billing')]}
        />
      ) : null}
      <QuotationPdfOptionsModal
        open={pdfOptionsOpen}
        onClose={() => setPdfOptionsOpen(false)}
        onDownload={downloadPdfWithOptions}
        busy={pdfDownloading}
        canViewMargin={canViewMargin}
      />
    </>
  );
}

/** After a quotation is lost: optionally close its lead as Lost too. */
function MarkLeadLostDialog({ q, reason, onClose }: { q: Quotation; reason: string; onClose: () => void }) {
  const board = useQuery({ queryKey: leadKeys.board, queryFn: leadsApi.board, staleTime: 60_000 });
  const lead = useQuery({ queryKey: leadKeys.detail(q.leadId), queryFn: () => leadsApi.get(q.leadId) });
  const invalidate = useLeadInvalidation();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const stages = board.data?.columns.map((c) => c.stage) ?? [];
  const lostStage = stages.find((s) => s.isLost);

  if (!board.data || !lead.data) {
    return (
      <Modal open title="Mark lead as lost?" onClose={onClose}>
        {board.isError || lead.isError ? <ErrorState error={board.error ?? lead.error} /> : <Spinner />}
      </Modal>
    );
  }
  if (!lostStage) {
    onClose();
    return null;
  }
  const submit = async (req: StageMoveRequest) => {
    setBusy(true);
    try {
      await leadsApi.changeStage(q.leadId, { ...req, version: lead.data.version });
      await invalidate(q.leadId);
      toast.success('Lead marked as lost');
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <StageChangeModal
      open
      stages={stages}
      lossReasons={board.data.lossReasons}
      currentStageId={lead.data.stageId}
      fixedStageId={lostStage.id}
      initialNote={reason}
      intro={
        <>
          {q.quotationNumber} is marked lost. Close lead <strong>{q.leadNumber ?? 'this lead'}</strong> as lost too? Choose
          “Cancel” to keep the lead open for a revised quotation.
        </>
      }
      busy={busy}
      onClose={onClose}
      onSubmit={submit}
    />
  );
}

function SendDialog({
  q, busy, onClose, onSubmit,
}: {
  q: Quotation;
  busy: boolean;
  onClose: () => void;
  onSubmit: (b: { nextFollowUpAt?: string; expectedCloseOn?: string }) => void;
}) {
  const [nextAt, setNextAt] = useState('');
  const [close, setClose] = useState(q.expectedCloseOn?.slice(0, 10) ?? '');
  return (
    <Modal
      open
      title="Send quotation"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => onSubmit({ nextFollowUpAt: fromLocalInput(nextAt), expectedCloseOn: close || undefined })}
          >
            {busy ? 'Sending…' : 'Send'}
          </button>
        </>
      }
    >
      <div className="stack">
        <p className="muted" style={{ margin: 0 }}>
          Sending locks {q.quotationNumber} for editing and starts follow-up tracking.
        </p>
        <TextField label="First follow-up (optional)" type="datetime-local" value={nextAt} onValue={setNextAt} />
        <TextField label="Expected close date (optional)" type="date" value={close} onValue={setClose} />
      </div>
    </Modal>
  );
}

function ScheduleDialog({
  q, busy, onClose, onSubmit,
}: {
  q: Quotation;
  busy: boolean;
  onClose: () => void;
  onSubmit: (b: { nextFollowUpAt?: string; expectedCloseOn?: string }) => void;
}) {
  // Mobile defaults: reminder in 2 days, close in 14 days when unset.
  const [when, setWhen] = useState(() => toLocalInput(new Date(Date.now() + 2 * 86_400_000).toISOString()));
  const [close, setClose] = useState(q.expectedCloseOn?.slice(0, 10) ?? addDaysYmd(new Date(), 14));
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal
      open
      title="Schedule reminder"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => {
              const iso = fromLocalInput(when);
              if (!iso) return setError('Pick a date and time.');
              if (new Date(iso).getTime() < Date.now() - 60_000) return setError('Pick a time in the future.');
              setError(null);
              onSubmit({ nextFollowUpAt: iso, expectedCloseOn: close || undefined });
            }}
          >
            {busy ? 'Saving…' : 'Save'}
          </button>
        </>
      }
    >
      <div className="stack">
        <TextField label="Next reminder" type="datetime-local" required value={when} error={error ?? undefined} onValue={setWhen} />
        <TextField label="Expected close date" type="date" value={close} onValue={setClose} />
      </div>
    </Modal>
  );
}

function NoteDialog({
  title, label, initial, required, danger, busy, onClose, onSubmit,
}: {
  title: string;
  label: string;
  initial: string;
  required: boolean;
  danger?: boolean;
  busy: boolean;
  onClose: () => void;
  onSubmit: (text: string) => void;
}) {
  const [text, setText] = useState(initial);
  const [error, setError] = useState<string | undefined>();
  return (
    <Modal
      open
      title={title}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}
            disabled={busy}
            onClick={() => {
              const value = text.trim();
              if (required && !value) return setError(`${label} is required.`);
              onSubmit(value);
            }}
          >
            {busy ? 'Saving…' : 'Save'}
          </button>
        </>
      }
    >
      <TextArea label={label} rows={3} required={required} value={text} maxLength={2000} error={error} onValue={setText} />
    </Modal>
  );
}
