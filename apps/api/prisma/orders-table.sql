-- =============================================================================
-- INTRA LEADS — Orders & Delivery Tracking
-- Idempotent. One order row per Won quotation.
--
-- No new permissions: viewing reuses billing:read (same audience as Accounts
-- today — everyone who can see billing can see orders), editing reuses
-- billing:payment_record (Founder/Admin/BM/Sales Manager — same audience
-- that can record payments).
-- =============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS orders (
  id uuid PRIMARY KEY DEFAULT app.uuid_v7(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  lead_id uuid NOT NULL REFERENCES leads(id) ON DELETE RESTRICT,
  quotation_id uuid NOT NULL REFERENCES quotations(id) ON DELETE RESTRICT,
  invoice_id uuid REFERENCES billing_invoices(id) ON DELETE SET NULL,
  assigned_to_membership_id uuid REFERENCES memberships(id) ON DELETE SET NULL,
  order_confirmed_on date NOT NULL,
  advance_payment_received_on date,
  expected_delivery_on date,
  actual_delivery_on date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,
  deleted_at timestamptz,
  deleted_by uuid,
  version integer NOT NULL DEFAULT 1,
  CONSTRAINT chk_orders_version CHECK (version >= 1)
);

CREATE UNIQUE INDEX IF NOT EXISTS orders_quotation_unique_idx
  ON orders (quotation_id) WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS orders_tenant_delivery_idx
  ON orders (tenant_id, expected_delivery_on) WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS orders_tenant_assignee_idx
  ON orders (tenant_id, assigned_to_membership_id) WHERE deleted_at IS NULL;

-- Backfill: every already-Won quotation gets an order row (confirmation date =
-- when it was won; advance-payment date = its earliest recorded payment, if
-- any), so nothing that was won before this feature shipped falls through.
INSERT INTO orders (tenant_id, lead_id, quotation_id, invoice_id, assigned_to_membership_id, order_confirmed_on, advance_payment_received_on)
SELECT
  q.tenant_id,
  q.lead_id,
  q.id,
  bi.id,
  q.assigned_to_membership_id,
  COALESCE(q.won_at, q.updated_at)::date,
  (
    SELECT MIN(bp.paid_on)
    FROM billing_payments bp
    WHERE bp.invoice_id = bi.id AND bp.deleted_at IS NULL
  )
FROM quotations q
LEFT JOIN LATERAL (
  SELECT id FROM billing_invoices
  WHERE quotation_id = q.id AND deleted_at IS NULL
  ORDER BY created_at ASC
  LIMIT 1
) bi ON true
WHERE q.status = 'won'
  AND q.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM orders o WHERE o.quotation_id = q.id AND o.deleted_at IS NULL
  );

COMMIT;
