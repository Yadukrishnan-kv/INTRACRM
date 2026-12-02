import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { CheckboxField, FormActions, FormError, TextField } from '../../components/form';
import { ErrorState, PageHeader, Spinner } from '../../components/ui';
import { useApiMutation } from '../../lib/hooks';
import { fieldApi } from '../field/api';
import { BackLink } from './shared';

function toTimeInput(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/** Automatically punches everyone out at a fixed time so forgotten clock-outs don't block the next day's punch-in. */
export function AttendanceSettingsPage() {
  const query = useQuery({ queryKey: ['attendance-settings'], queryFn: fieldApi.attendanceSettings });
  const [enabled, setEnabled] = useState(true);
  const [time, setTime] = useState('20:00');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const d = query.data;
    if (!d) return;
    setEnabled(d.autoPunchOutEnabled);
    setTime(toTimeInput(d.autoPunchOutHour, d.autoPunchOutMinute));
  }, [query.data]);

  const save = useApiMutation(fieldApi.updateAttendanceSettings, {
    success: 'Attendance settings saved',
    invalidate: [['attendance-settings']],
  });

  if (query.isLoading) return <Spinner />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;

  function onSave() {
    const match = /^(\d{1,2}):(\d{2})$/.exec(time);
    if (!match) return setError('Enter a valid time.');
    const hour = Number(match[1]);
    const minute = Number(match[2]);
    if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return setError('Enter a valid time.');
    setError(null);
    save.mutate({ enabled, autoPunchOutHour: hour, autoPunchOutMinute: minute });
  }

  return (
    <>
      <BackLink to="/settings/general" label="General settings" />
      <PageHeader title="Attendance settings" subtitle="Automatically punch out staff who forget to at the end of the day." />
      <div className="stack">
        <section className="card stack">
          <h2>Automatic punch-out</h2>
          <CheckboxField
            label="Automatically punch everyone out"
            hint="Closes any still-open attendance session once the clock passes this time, so staff can punch in normally the next day."
            checked={enabled}
            onValue={setEnabled}
          />
          <TextField
            label="Punch everyone out at"
            type="time"
            value={time}
            onValue={setTime}
            disabled={!enabled}
            hint="Tenant-local time. Defaults to 8:00 PM."
          />
        </section>

        <FormError message={error} />
        <FormActions>
          <button type="button" className="btn btn-primary" disabled={save.isPending} onClick={onSave}>
            {save.isPending ? 'Saving…' : 'Save settings'}
          </button>
        </FormActions>
      </div>
    </>
  );
}
