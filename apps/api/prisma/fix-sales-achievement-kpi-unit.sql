-- Corrects the 'sales_achievement' KPI, which was seeded with unit='percent'
-- (a leftover from the unrelated performance-score weighting catalog) instead
-- of 'minor_currency'. Target rows against this metric already hold rupee
-- amounts (e.g. 1,200,000), so the UI was rendering them as raw numbers
-- instead of currency. Idempotent — safe to re-run.
UPDATE kpi_definitions
SET unit = 'minor_currency'
WHERE code = 'sales_achievement' AND unit <> 'minor_currency';
