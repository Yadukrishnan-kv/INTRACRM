import type { QueryKey } from '@tanstack/react-query';
import { useState } from 'react';
import { Modal } from '../../components/Modal';
import { formatMoney } from '../../lib/format';
import { useApiMutation } from '../../lib/hooks';
import { accountsApi, accountsKeys } from './api';
import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS } from './types';
import type { AccountPayment } from './types';

function todayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

export function RecordPaymentModal({
  invoiceId,
  balanceMinor,
  currency,
  payment,
  onClose,
  extraInvalidateKeys = [],
}: {
  invoiceId: string;
  balanceMinor: number;
  currency: string;
  /** When editing an existing entry, pass it here — the modal switches to edit mode. */
  payment?: AccountPayment;
  onClose: () => void;
  /** Extra query keys to invalidate on success, beyond the Accounts list/detail (e.g. the lead's billing snapshot). */
  extraInvalidateKeys?: QueryKey[];
}) {
  const isEdit = !!payment;
  // Editing doesn't reduce headroom by the entry's own current amount.
  const maxAmountMinor = isEdit ? balanceMinor + payment.amountMinor : balanceMinor;
  const [amount, setAmount] = useState(() => ((payment?.amountMinor ?? balanceMinor) / 100).toFixed(2));
  const [method, setMethod] = useState(payment?.method ?? '');
  const [paidOn, setPaidOn] = useState(payment?.paidOn ?? todayYmd());
  const [note, setNote] = useState(payment?.note ?? '');

  const record = useApiMutation<void>(
    () =>
      isEdit
        ? accountsApi.updatePayment(payment.id, {
            amountMinor: Math.round(Number(amount) * 100),
            method: method || undefined,
            paidOn,
            note: note.trim() || undefined,
            version: payment.version,
          })
        : accountsApi.recordPayment(invoiceId, {
            amountMinor: Math.round(Number(amount) * 100),
            method: method || undefined,
            paidOn,
            note: note.trim() || undefined,
          }),
    {
      success: isEdit ? 'Payment updated' : 'Payment recorded',
      invalidate: [accountsKeys.all, ...extraInvalidateKeys],
      onSuccess: onClose,
    },
  );

  const amountMinor = Math.round((Number(amount) || 0) * 100);
  const valid = amountMinor > 0 && amountMinor <= maxAmountMinor && paidOn.length === 10;
  const remainingMinor = Math.max(maxAmountMinor - amountMinor, 0);

  return (
    <Modal
      open
      title={isEdit ? 'Edit payment' : 'Record payment'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={record.isPending}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" disabled={!valid || record.isPending} onClick={() => record.mutate()}>
            {record.isPending ? 'Saving…' : isEdit ? 'Save changes' : 'Record payment'}
          </button>
        </>
      }
    >
      <label className="field">
        <span>Amount ({currency})</span>
        <input type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <small className="muted">Balance due: {formatMoney(remainingMinor, currency)}</small>
        {amountMinor > maxAmountMinor ? <small className="field-error">Amount exceeds the outstanding balance.</small> : null}
      </label>
      <label className="field">
        <span>Method</span>
        <select value={method} onChange={(e) => setMethod(e.target.value)}>
          <option value="">Select method</option>
          {PAYMENT_METHODS.map((m) => (
            <option key={m} value={m}>
              {PAYMENT_METHOD_LABELS[m]}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Paid on</span>
        <input type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
      </label>
      <label className="field">
        <span>Note (optional)</span>
        <input type="text" placeholder="e.g. cheque #1234" value={note} onChange={(e) => setNote(e.target.value)} maxLength={255} />
      </label>
    </Modal>
  );
}
