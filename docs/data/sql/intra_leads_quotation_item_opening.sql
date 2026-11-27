-- =============================================================================
-- INTRA LEADS — quotation line item "opening" (door hand: LH/RH)
-- Apply after intra_leads_quotation_pricing.sql
-- Idempotent.
-- =============================================================================

BEGIN;

ALTER TABLE quotation_items
    ADD COLUMN IF NOT EXISTS opening text;

ALTER TABLE quotation_items
    DROP CONSTRAINT IF EXISTS chk_quotation_items_opening;
ALTER TABLE quotation_items
    ADD CONSTRAINT chk_quotation_items_opening
        CHECK (opening IS NULL OR opening IN ('LH', 'RH'));

COMMENT ON COLUMN quotation_items.opening IS
    'Door opening hand (LH/RH). Mutually exclusive with width/height in the UI and PDF — doors show opening, windows show size.';

COMMIT;
