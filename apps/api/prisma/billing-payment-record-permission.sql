-- =============================================================================
-- INTRA LEADS — "Record payment" permission for the Accounts feature
-- Idempotent.
--
-- Recording a manual payment against an invoice moves real money off a
-- customer's books, so it gets its own permission rather than reusing
-- billing:sync (which only covers re-pushing/pulling data from an external
-- billing gateway). Viewing invoices/payments still only needs billing:read.
--
-- System roles are global (tenant_id IS NULL), so granting here covers every
-- existing tenant. Only management-tier roles get this; individual sales
-- staff can still view the Accounts list/detail via billing:read.
-- =============================================================================

BEGIN;

INSERT INTO permissions (code, resource, action, description)
VALUES
    ('billing:payment_record', 'billing', 'payment_record', 'Record a manual payment (full or partial) against an invoice')
ON CONFLICT DO NOTHING;

WITH role_map (role_code, perm_code) AS (
    VALUES
        ('tenant.founder', 'billing:payment_record'),
        ('tenant.admin', 'billing:payment_record'),
        ('business.manager', 'billing:payment_record'),
        ('sales.manager', 'billing:payment_record')
)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM role_map rm
JOIN roles r ON r.code = rm.role_code AND r.tenant_id IS NULL AND r.deleted_at IS NULL
JOIN permissions p ON p.code = rm.perm_code
ON CONFLICT DO NOTHING;

COMMIT;
