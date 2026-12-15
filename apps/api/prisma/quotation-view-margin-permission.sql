-- =============================================================================
-- INTRA LEADS — DP rate / margin visibility permission
-- Idempotent. Apply after quotation-manage-won-permission.sql.
--
-- The DP (vendor/dealer) rate and internal profit margin on a quotation were
-- visible to anyone with quotation:read — in the API response, the default
-- PDF download, and the quotation detail page — including to sales staff who
-- hand quotations straight to customers. New permission quotation:view_margin
-- gates all of that; sales.staff does NOT receive it, matching the existing
-- Admin/Manager-only pattern used by quotation:manage_won.
--
-- System roles are global (tenant_id IS NULL), so granting here covers every
-- existing tenant.
-- =============================================================================

BEGIN;

INSERT INTO permissions (code, resource, action, description)
VALUES
    ('quotation:view_margin', 'quotation', 'view_margin', 'View DP/vendor rate and profit margin on a quotation')
ON CONFLICT DO NOTHING;

WITH role_map (role_code, perm_code) AS (
    VALUES
        ('tenant.founder', 'quotation:view_margin'),
        ('tenant.admin', 'quotation:view_margin'),
        ('business.manager', 'quotation:view_margin')
)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM role_map rm
JOIN roles r ON r.code = rm.role_code AND r.tenant_id IS NULL AND r.deleted_at IS NULL
JOIN permissions p ON p.code = rm.perm_code
ON CONFLICT DO NOTHING;

COMMIT;
