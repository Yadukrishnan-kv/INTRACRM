import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { P } from '../../auth/permissions';
import { ConfirmModal } from '../../components/Modal';
import { Badge, EmptyState, ErrorState, PageHeader, Spinner } from '../../components/ui';
import { formatDateTime } from '../../lib/format';
import { useApiMutation, useCursorList } from '../../lib/hooks';
import { DateRangeFilter, FilterBar, SelectFilter, StaffFilter, useReportFilters } from '../reports/kit';
import { resourceLabel } from '../reports/logic';
import { activityLogApi, activityLogKeys } from './api';

const ACTION_TONES: Record<string, string> = {
  create: 'success',
  update: 'info',
  delete: 'danger',
  assign: 'info',
  status_change: 'warning',
  view: 'neutral',
  login: 'success',
  logout: 'neutral',
};

export function ActivityLogPage() {
  const { can } = useAuth();
  const canManage = can(P.auditManage);
  const qc = useQueryClient();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmOpen, setConfirmOpen] = useState(false);

  const filters = useReportFilters('instant', ['actorId', 'action', 'resourceType']);
  const catalog = useQuery({ queryKey: activityLogKeys.catalog, queryFn: activityLogApi.catalog, staleTime: 5 * 60_000 });
  const query = {
    action: filters.extras.action || undefined,
    resourceType: filters.extras.resourceType || undefined,
    actorId: filters.extras.actorId || undefined,
    from: filters.query.from,
    to: filters.query.to,
  };
  const list = useCursorList(activityLogKeys.list(query), (cursor) => activityLogApi.list(query, cursor));

  const bulkDelete = useApiMutation<string[], { deleted: number }>((ids) => activityLogApi.bulkDelete(ids), {
    success: (r) => `${r.deleted} ${r.deleted === 1 ? 'entry' : 'entries'} deleted`,
    onSuccess: () => {
      setSelected(new Set());
      setConfirmOpen(false);
      qc.invalidateQueries({ queryKey: activityLogKeys.all });
    },
  });

  const actionOptions = (catalog.data?.actions ?? []).map((a) => ({ value: a.action, label: a.name }));
  const resourceOptions = (catalog.data?.resources ?? []).map((r) => ({ value: r, label: resourceLabel(r) }));

  const allVisibleSelected = list.items.length > 0 && list.items.every((row) => selected.has(row.id));
  const toggleAllVisible = () => {
    setSelected((prev) => {
      if (allVisibleSelected) {
        const next = new Set(prev);
        list.items.forEach((row) => next.delete(row.id));
        return next;
      }
      const next = new Set(prev);
      list.items.forEach((row) => next.add(row.id));
      return next;
    });
  };
  const toggleOne = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <>
      <PageHeader
        title="Activity log"
        subtitle="Logins, logouts, page views, and every create/edit/delete across the system."
        actions={
          canManage && selected.size > 0 ? (
            <button type="button" className="btn btn-danger" onClick={() => setConfirmOpen(true)}>
              Delete selected ({selected.size})
            </button>
          ) : null
        }
      />
      <FilterBar filters={filters}>
        <DateRangeFilter filters={filters} />
        <SelectFilter filters={filters} param="action" label="All actions" options={actionOptions} />
        <SelectFilter filters={filters} param="resourceType" label="All resources" options={resourceOptions} />
        <StaffFilter filters={filters} param="actorId" label="All staff" />
      </FilterBar>

      {list.isLoading ? (
        <Spinner />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : list.items.length === 0 ? (
        <EmptyState>No activity matches these filters.</EmptyState>
      ) : (
        <div className="card table-wrap">
          <table className="table activity-log-table">
            <thead>
              <tr>
                {canManage ? (
                  <th>
                    <input type="checkbox" aria-label="Select all" checked={allVisibleSelected} onChange={toggleAllVisible} />
                  </th>
                ) : null}
                <th>Time</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Resource</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {list.items.map((row) => (
                <tr key={row.id}>
                  {canManage ? (
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Select entry ${row.id}`}
                        checked={selected.has(row.id)}
                        onChange={() => toggleOne(row.id)}
                      />
                    </td>
                  ) : null}
                  <td className="muted small">{formatDateTime(row.createdAt)}</td>
                  <td>{row.actorName ?? (row.actorType === 'system' ? 'System' : 'Unknown')}</td>
                  <td>
                    <Badge value={row.action} tone={ACTION_TONES[row.action]} />
                  </td>
                  <td>{resourceLabel(row.resourceType)}</td>
                  <td>
                    {row.summary ?? '—'}
                    {(row.from || row.to) && row.summary !== `${row.from ?? '—'} → ${row.to ?? '—'}` ? (
                      <div className="muted small">
                        {row.from ?? '—'} → {row.to ?? '—'}
                      </div>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {list.hasNextPage ? (
            <div className="table-footer">
              <button type="button" className="btn btn-ghost" onClick={() => list.fetchNextPage()} disabled={list.isFetchingNextPage}>
                {list.isFetchingNextPage ? 'Loading…' : 'Load more'}
              </button>
            </div>
          ) : null}
        </div>
      )}

      <ConfirmModal
        open={confirmOpen}
        title="Delete activity log entries"
        message={`Permanently delete ${selected.size} selected ${selected.size === 1 ? 'entry' : 'entries'}? This cannot be undone.`}
        confirmLabel="Delete"
        danger
        busy={bulkDelete.isPending}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => bulkDelete.mutate([...selected])}
      />
    </>
  );
}
