-- =============================================================================
-- INTRA LEADS — activity timeline event-code catalog refresh
-- Apply after intra_leads_activity_timeline.sql
-- Idempotent. Widens chk_lead_activities_event_code to the full TIMELINE_EVENT
-- catalog (apps/api/src/modules/activities/domain/timeline-events.ts):
--   - adds the codes several features already write but the original
--     constraint never allowed (warranty_issued, call_started, whatsapp_sent,
--     sms_sent, customer_synced, invoice_synced, payment_received) — logging a
--     call/SMS/WhatsApp, syncing billing, or issuing a warranty was failing
--     with a 23514 check-violation before this ran;
--   - adds the new daily-activity-log event codes so follow-up completions,
--     reschedules, cancellations, and lead reassignments are their own
--     reportable type instead of being lumped under the generic 'system'.
-- =============================================================================

BEGIN;

ALTER TABLE lead_activities
    DROP CONSTRAINT IF EXISTS chk_lead_activities_event_code;

ALTER TABLE lead_activities
    ADD CONSTRAINT chk_lead_activities_event_code CHECK (
        event_code IN (
            'lead_created',
            'lead_updated',
            'lead_reassigned',
            'status_changed',
            'follow_up_added',
            'follow_up_completed',
            'follow_up_rescheduled',
            'follow_up_cancelled',
            'quotation_sent',
            'site_visit_added',
            'warranty_issued',
            'call_started',
            'whatsapp_sent',
            'sms_sent',
            'customer_synced',
            'invoice_synced',
            'payment_received',
            'note',
            'call',
            'email',
            'meeting',
            'sms',
            'whatsapp',
            'system'
        )
    );

COMMENT ON COLUMN lead_activities.event_code IS
    'Structured timeline event. See TIMELINE_EVENT in apps/api/src/modules/activities/domain/timeline-events.ts.';

COMMIT;
