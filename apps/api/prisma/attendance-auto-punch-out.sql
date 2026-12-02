ALTER TABLE attendance_sessions ADD COLUMN IF NOT EXISTS auto_punched_out boolean NOT NULL DEFAULT false;
