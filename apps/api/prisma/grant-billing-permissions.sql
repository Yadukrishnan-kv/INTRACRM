-- Grants billing:read and billing:sync to every role that already has quotation:read
-- (per decision: same roles that can download/view quotations should see and sync billing/invoices).
-- Idempotent — safe to re-run.
INSERT INTO role_permissions (role_id, permission_id)
SELECT rp.role_id, p.id
FROM role_permissions rp
JOIN permissions src ON src.id = rp.permission_id AND src.code = 'quotation:read'
CROSS JOIN permissions p
WHERE p.code IN ('billing:read', 'billing:sync')
ON CONFLICT (role_id, permission_id) DO NOTHING;
