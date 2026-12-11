-- =============================================================================
-- INTRA LEADS — audit:manage permission (bulk-delete activity log entries)
-- Idempotent. Apply after intra_leads_rbac_product_roles.sql.
--
-- DELETE /tracks (bulk)   requires audit:manage
--
-- System roles are global (tenant_id IS NULL), so granting here covers every
-- existing tenant. Restricted to Founder and Admin only — business managers
-- and sales staff do not receive this grant, unlike the lead/quotation delete
-- permissions which also cover business.manager.
-- =============================================================================

BEGIN;

INSERT INTO permissions (code, resource, action, description)
VALUES
    ('audit:manage', 'audit', 'manage', 'Bulk-delete activity log entries')
ON CONFLICT DO NOTHING;

WITH role_map (role_code, perm_code) AS (
    VALUES
        ('tenant.founder', 'audit:manage'),
        ('tenant.admin', 'audit:manage')
)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM role_map rm
JOIN roles r ON r.code = rm.role_code AND r.tenant_id IS NULL AND r.deleted_at IS NULL
JOIN permissions p ON p.code = rm.perm_code
ON CONFLICT DO NOTHING;

COMMIT;
