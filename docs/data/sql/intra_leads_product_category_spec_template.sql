-- =============================================================================
-- INTRA LEADS — per-category product specification template
-- Apply after intra_leads_catalog.sql
-- Idempotent.
-- =============================================================================

BEGIN;

ALTER TABLE product_categories
    ADD COLUMN IF NOT EXISTS spec_template jsonb NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN product_categories.spec_template IS
    'Configurable list of {label, value} spec rows that seed a new quotation''s specs when its lead belongs to this category.';

COMMIT;
