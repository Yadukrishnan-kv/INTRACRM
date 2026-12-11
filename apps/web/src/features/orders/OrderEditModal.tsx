import { useState } from 'react';
import { Modal } from '../../components/Modal';
import { useApiMutation } from '../../lib/hooks';
import { ordersApi, ordersKeys } from './api';
import type { OrderRow } from './types';

function todayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDaysYmd(ymd: string, days: number): string {
  const d = new Date(`${ymd}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function OrderEditModal({ order, onClose }: { order: OrderRow; onClose: () => void }) {
  const [orderConfirmedOn, setOrderConfirmedOn] = useState(order.orderConfirmedOn);
  const [advancePaymentReceivedOn, setAdvancePaymentReceivedOn] = useState(order.advancePaymentReceivedOn ?? '');
  const [expectedDeliveryOn, setExpectedDeliveryOn] = useState(order.expectedDeliveryOn ?? '');
  const [actualDeliveryOn, setActualDeliveryOn] = useState(order.actualDeliveryOn ?? '');
  const [notes, setNotes] = useState(order.notes ?? '');

  const save = useApiMutation<void>(
    () =>
      ordersApi.update(order.id, {
        orderConfirmedOn,
        advancePaymentReceivedOn: advancePaymentReceivedOn || null,
        expectedDeliveryOn: expectedDeliveryOn || null,
        actualDeliveryOn: actualDeliveryOn || null,
        notes: notes.trim(),
        version: order.version,
      }),
    { success: 'Order updated', invalidate: [ordersKeys.all], onSuccess: onClose },
  );

  const quickPick = (days: number) => setExpectedDeliveryOn(addDaysYmd(orderConfirmedOn, days));

  return (
    <Modal
      open
      title={`Order — ${order.quotationNumber}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={save.isPending}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? 'Saving…' : 'Save changes'}
          </button>
        </>
      }
    >
      <label className="field">
        <span>Order confirmed on</span>
        <input type="date" value={orderConfirmedOn} onChange={(e) => setOrderConfirmedOn(e.target.value)} />
      </label>
      <label className="field">
        <span>Advance payment received on</span>
        <input
          type="date"
          value={advancePaymentReceivedOn}
          onChange={(e) => setAdvancePaymentReceivedOn(e.target.value)}
        />
      </label>
      <label className="field">
        <span>Expected delivery date</span>
        <input type="date" value={expectedDeliveryOn} onChange={(e) => setExpectedDeliveryOn(e.target.value)} />
        <div className="btn-row" style={{ marginTop: 6 }}>
          <button type="button" className="chip" onClick={() => quickPick(10)}>
            +10 days
          </button>
          <button type="button" className="chip" onClick={() => quickPick(15)}>
            +15 days
          </button>
          <button type="button" className="chip" onClick={() => quickPick(20)}>
            +20 days
          </button>
        </div>
      </label>
      <label className="field">
        <span>Actual delivery date</span>
        <input type="date" value={actualDeliveryOn} onChange={(e) => setActualDeliveryOn(e.target.value)} />
        {!actualDeliveryOn ? (
          <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 6, alignSelf: 'flex-start' }} onClick={() => setActualDeliveryOn(todayYmd())}>
            Mark delivered today
          </button>
        ) : (
          <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 6, alignSelf: 'flex-start' }} onClick={() => setActualDeliveryOn('')}>
            Reopen (clear delivery date)
          </button>
        )}
      </label>
      <label className="field">
        <span>Notes (optional)</span>
        <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} />
      </label>
    </Modal>
  );
}
