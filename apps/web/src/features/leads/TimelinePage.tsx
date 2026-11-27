import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { P } from '../../auth/permissions';
import { EmptyState, ErrorState, PageHeader, Spinner } from '../../components/ui';
import { useCursorList } from '../../lib/hooks';
import { addDays, parseYmd } from '../reports/dates';
import { leadKeys, leadsApi, timelineApi, type TimelineFilters } from './api';
import { TimelineItem } from './LeadWidgets';
import { TIMELINE_CATALOG } from './logic';
import './leads.css';

/** /timeline — tenant-wide activity feed; filter by employee + day for a daily activity review. */
export function TimelinePage() {
  const { can } = useAuth();
  // Same gate /leads/lookups uses server-side, so the picker matches who can actually read it
  // (an Admin/Founder-only "manage users" gate would hide this from Sales/Business Managers).
  const canFilterByEmployee = can(P.leadRead);
  const [params, setParams] = useSearchParams();
  const eventCode = params.get('event') ?? '';
  const membershipId = params.get('employee') ?? '';
  const date = params.get('date') ?? '';

  const day = date ? parseYmd(date) : null;
  const filters: TimelineFilters = {
    ...(eventCode ? { eventCode } : {}),
    ...(membershipId ? { membershipId } : {}),
    ...(day ? { from: day.toISOString(), to: addDays(day, 1).toISOString() } : {}),
  };

  const lookups = useQuery({
    queryKey: leadKeys.lookups,
    queryFn: leadsApi.lookups,
    staleTime: 5 * 60_000,
    enabled: canFilterByEmployee,
  });
  const catalog = useQuery({ queryKey: ['timeline', 'catalog'], queryFn: timelineApi.catalog, staleTime: 60 * 60_000 });
  const chips = catalog.data?.length ? catalog.data : TIMELINE_CATALOG;
  const feed = useCursorList(leadKeys.timeline(filters), (cursor) => timelineApi.list(filters, cursor));
  const summary = useQuery({
    queryKey: leadKeys.timelineSummary(filters),
    queryFn: () => timelineApi.summary(filters),
    enabled: Boolean(membershipId),
  });

  const setParam = (key: string, value: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );

  const select = (code: string) => setParam('event', code);
  const clearPersonFilters = () =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('employee');
        next.delete('date');
        return next;
      },
      { replace: true },
    );

  return (
    <>
      <PageHeader
        title="Timeline"
        subtitle="Lead changes, follow-ups, quotations, visits and messages across your team. Filter by employee and day for a daily activity review."
        actions={
          <button type="button" className="btn btn-ghost" onClick={() => feed.refetch()} disabled={feed.isFetching}>
            {feed.isFetching ? 'Refreshing…' : 'Refresh'}
          </button>
        }
      />

      <div className="toolbar" role="group" aria-label="Daily activity filters">
        {canFilterByEmployee && lookups.data?.staff.length ? (
          <select className="input" aria-label="Filter by employee" value={membershipId} onChange={(e) => setParam('employee', e.target.value)}>
            <option value="">All employees</option>
            {lookups.data.staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName}
                {s.designation ? ` · ${s.designation}` : ''}
              </option>
            ))}
          </select>
        ) : null}
        <input
          type="date"
          className="input"
          aria-label="Filter by day"
          value={date}
          onChange={(e) => setParam('date', e.target.value)}
        />
        {membershipId || date ? (
          <button type="button" className="btn btn-ghost btn-sm" onClick={clearPersonFilters}>
            Clear
          </button>
        ) : null}
      </div>

      {membershipId && summary.data && summary.data.length > 0 ? (
        <div className="leads-chips chip-scroll" role="group" aria-label="Activity summary">
          {summary.data.map((s) => (
            <span key={s.eventCode} className="chip">
              {s.title}: {s.count}
            </span>
          ))}
        </div>
      ) : null}

      <div className="leads-chips chip-scroll" role="group" aria-label="Event type">
        <button type="button" className={`chip${!eventCode ? ' chip-active' : ''}`} aria-pressed={!eventCode} onClick={() => select('')}>
          All
        </button>
        {chips.map((c) => (
          <button
            key={c.code}
            type="button"
            className={`chip${eventCode === c.code ? ' chip-active' : ''}`}
            aria-pressed={eventCode === c.code}
            onClick={() => select(c.code)}
          >
            {c.title}
          </button>
        ))}
      </div>

      {feed.isLoading ? (
        <Spinner />
      ) : feed.isError ? (
        <ErrorState error={feed.error} onRetry={() => feed.refetch()} />
      ) : feed.items.length === 0 ? (
        <EmptyState>
          {membershipId || date
            ? 'No activities match these filters.'
            : 'No timeline events. Lead changes, follow-ups, quotations, and visits appear here.'}
        </EmptyState>
      ) : (
        <section className="card">
          <ul className="leads-tl">
            {feed.items.map((e) => (
              <TimelineItem key={e.id} event={e} showLead />
            ))}
          </ul>
          {feed.hasNextPage ? (
            <div className="table-footer">
              <button type="button" className="btn btn-ghost" onClick={() => feed.fetchNextPage()} disabled={feed.isFetchingNextPage}>
                {feed.isFetchingNextPage ? 'Loading…' : 'Load more'}
              </button>
            </div>
          ) : null}
        </section>
      )}
    </>
  );
}
