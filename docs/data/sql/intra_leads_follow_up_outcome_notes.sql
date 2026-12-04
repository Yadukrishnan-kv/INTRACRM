-- =============================================================================
-- INTRA LEADS — follow-up outcome notes
-- Apply after intra_leads_follow_ups.sql
-- Idempotent.
--
-- follow_ups.notes holds the *scheduling* note ("what needs to be done next").
-- Completing a follow-up used to overwrite that same column with the outcome
-- text ("what happened"), destroying the original note. outcome_notes is a
-- separate column so both are kept and both remain visible after completion.
-- =============================================================================

BEGIN;

ALTER TABLE follow_ups
    ADD COLUMN IF NOT EXISTS outcome_notes text;

COMMENT ON COLUMN follow_ups.notes IS 'Scheduling note: what needs to be done for this follow-up.';
COMMENT ON COLUMN follow_ups.outcome_notes IS 'Outcome note captured when the follow-up is completed; kept separate from notes so the original scheduling note is preserved.';

COMMIT;
