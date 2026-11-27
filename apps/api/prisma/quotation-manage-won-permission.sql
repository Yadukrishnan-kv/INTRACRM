-- =============================================================================
-- INTRA LEADS — Admin/Manager override for Won quotations
-- Idempotent. Apply after rbac-delete-permissions.sql.
--
-- PATCH /quotations/:id and DELETE /quotations/:id now allow a Won quotation
-- to be edited/deleted when the actor holds quotation:manage_won (previously
-- a won-or-lost quotation was permanently locked for everyone). A quotation
-- edited after Won still records a revision snapshot, same as any other
-- post-send edit — the prior figures are kept in quotation history.
--
-- Also grants quotation:delete to sales.manager, since "Manager" in this
-- product means both sales.manager and business.manager, but only
-- business.manager had delete rights before (see rbac-delete-permissions.sql).
--
-- System roles are global (tenant_id IS NULL), so granting here covers every
-- existing tenant. Sales/field staff intentionally do not receive these grants.
-- =============================================================================

BEGIN;

INSERT INTO permissions (code, resource, action, description)
VALUES
    ('quotation:manage_won', 'quotation', 'manage_won', 'Edit or delete a quotation after it has been marked Won')
ON CONFLICT DO NOTHING;

WITH role_map (role_code, perm_code) AS (
    VALUES
        ('tenant.founder', 'quotation:manage_won'),
        ('tenant.admin', 'quotation:manage_won'),
        ('business.manager', 'quotation:manage_won'),
        ('sales.manager', 'quotation:manage_won'),
        ('sales.manager', 'quotation:delete')
)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM role_map rm
JOIN roles r ON r.code = rm.role_code AND r.tenant_id IS NULL AND r.deleted_at IS NULL
JOIN permissions p ON p.code = rm.perm_code
ON CONFLICT DO NOTHING;

COMMIT;
