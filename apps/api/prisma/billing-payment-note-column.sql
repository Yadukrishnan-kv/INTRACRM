-- Adds a free-text reference/note field to manually recorded payments
-- (e.g. a cheque number or UPI transaction ID). Idempotent.
ALTER TABLE billing_payments ADD COLUMN IF NOT EXISTS note text;
