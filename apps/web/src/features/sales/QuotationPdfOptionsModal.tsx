import { useState } from 'react';
import { Modal } from '../../components/Modal';
import type { QuotationPdfOptions } from './api';

/** Lets the user pick which fields to hide before downloading/printing a
 * quotation or invoice PDF — the existing "Download PDF" button stays as the
 * one-click, everything-visible default; this is the customizable option. */
export function QuotationPdfOptionsModal({
  open,
  onClose,
  onDownload,
  busy,
  canViewMargin,
}: {
  open: boolean;
  onClose: () => void;
  onDownload: (options: QuotationPdfOptions) => void;
  busy?: boolean;
  /** Actors without quotation:view_margin never see DP rate/profit — the server
   * enforces this regardless, so the checkboxes are simply not offered here. */
  canViewMargin: boolean;
}) {
  const [hideDpMargin, setHideDpMargin] = useState(false);
  const [hideProfit, setHideProfit] = useState(false);

  return (
    <Modal
      open={open}
      title="Download PDF"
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
            onClick={() => onDownload({ hideDpMargin, hideProfit })}
          >
            {busy ? 'Preparing…' : 'Download'}
          </button>
        </>
      }
    >
      <p className="muted small">Choose which fields to hide before generating the PDF.</p>
      {canViewMargin ? (
        <>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '10px 0' }}>
            <input type="checkbox" checked={hideDpMargin} onChange={(e) => setHideDpMargin(e.target.checked)} />
            <span>Hide DP rate (Opening, DP Unit Price, DP Total, Margin %, Margin)</span>
          </label>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '10px 0' }}>
            <input type="checkbox" checked={hideProfit} onChange={(e) => setHideProfit(e.target.checked)} />
            <span>Hide profit amount</span>
          </label>
        </>
      ) : (
        <p className="muted small">DP rate and profit margin are hidden from this PDF.</p>
      )}
    </Modal>
  );
}
