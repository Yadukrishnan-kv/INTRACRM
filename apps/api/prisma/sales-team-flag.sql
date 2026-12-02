ALTER TABLE teams ADD COLUMN IF NOT EXISTS is_sales_team boolean NOT NULL DEFAULT false;
UPDATE teams SET is_sales_team = true
  WHERE deleted_at IS NULL AND is_sales_team = false
    AND (name ILIKE '%sales%' OR code ILIKE '%sales%');
