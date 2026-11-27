-- =============================================================================
-- INTRA LEADS — lead title becomes optional, add free-text "note" column
-- Apply after intra_leads_lead_management.sql and intra_leads_lead_district.sql
-- Idempotent.
-- =============================================================================

BEGIN;

ALTER TABLE leads
    ALTER COLUMN title DROP NOT NULL;

ALTER TABLE leads
    ADD COLUMN IF NOT EXISTS note text;

COMMENT ON COLUMN leads.title IS 'Lead title/headline. Optional — leads may be created without one.';
COMMENT ON COLUMN leads.note IS 'Selected note tags (chip multi-select), stored as a comma-separated string.';

COMMIT;
