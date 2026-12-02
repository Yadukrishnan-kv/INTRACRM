export type AttendanceSettings = {
  autoPunchOutEnabled: boolean;
  autoPunchOutHour: number;
  autoPunchOutMinute: number;
};

export const DEFAULT_AUTO_PUNCH_OUT_HOUR = 20;
export const DEFAULT_AUTO_PUNCH_OUT_MINUTE = 0;

const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
const int = (v: unknown, fallback: number, min: number, max: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.trunc(v))) : fallback;

/** Reads `tenant.settings.attendance`, filling defaults for anything missing. */
export function parseAttendanceSettings(tenantSettings: unknown): AttendanceSettings {
  const raw = ((tenantSettings as { attendance?: Record<string, unknown> } | null)?.attendance ?? {}) as Record<
    string,
    unknown
  >;
  return {
    autoPunchOutEnabled: bool(raw.autoPunchOutEnabled, true),
    autoPunchOutHour: int(raw.autoPunchOutHour, DEFAULT_AUTO_PUNCH_OUT_HOUR, 0, 23),
    autoPunchOutMinute: int(raw.autoPunchOutMinute, DEFAULT_AUTO_PUNCH_OUT_MINUTE, 0, 59),
  };
}
