-- Corrects the 'sales_achievement' KPI, which was seeded with unit='percent'
-- (a leftover from the unrelated performance-score weighting catalog) instead
-- of 'minor_currency'. Because of this, the target create/edit forms (which
-- only multiply by 100 when the KPI's unit is minor_currency) skipped that
-- conversion, so every existing sales_achievement target row holds a raw
-- whole-rupee amount (e.g. 1,300,000 meaning ₹13,00,000) instead of paise.
--
-- The Monthly Sales Target screen happens to render this correctly today —
-- it also gates its own /100 on the KPI's (currently wrong) unit, so two
-- wrongs cancel out. The Performance/"Target & Achievement" screen does NOT
-- gate on the unit (it assumes the field is always minor-currency) and so
-- unconditionally divides by 100, showing ₹13,000 instead of ₹13,00,000.
--
-- Fixing only the unit flag, without first correcting already-stored rows,
-- would flip which screen is wrong (Monthly Sales Target would then also
-- divide the still-raw-rupee value by 100). So this migration does both in
-- one step, gated so it only ever applies the data correction once.
-- Idempotent — safe to re-run.
BEGIN;

UPDATE targets
SET target_value = target_value * 100
WHERE metric_code = 'sales_achievement'
  AND deleted_at IS NULL
  AND EXISTS (
    SELECT 1 FROM kpi_definitions k WHERE k.code = 'sales_achievement' AND k.unit = 'percent'
  );

UPDATE kpi_definitions
SET unit = 'minor_currency'
WHERE code = 'sales_achievement' AND unit <> 'minor_currency';

COMMIT;
