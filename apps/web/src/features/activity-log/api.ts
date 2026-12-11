import { request, type ApiResult } from '../../api/client';
import type { ActivityCatalog, ActivityEntry } from './types';

const PAGE = 30;

export type ActivityListQuery = {
  action?: string;
  resourceType?: string;
  actorId?: string;
  from?: string;
  to?: string;
};

export const activityLogApi = {
  list: (query: ActivityListQuery, cursor?: string): Promise<ApiResult<ActivityEntry[]>> =>
    request<ActivityEntry[]>('/tracks', { query: { limit: PAGE, cursor, ...query } }),
  catalog: (): Promise<ActivityCatalog> => request<ActivityCatalog>('/tracks/catalog').then((r) => r.data),
  bulkDelete: (ids: string[]): Promise<{ deleted: number }> =>
    request<{ deleted: number }>('/tracks', { method: 'DELETE', body: { ids } }).then((r) => r.data),
};

export const activityLogKeys = {
  all: ['activity-log'] as const,
  list: (q: ActivityListQuery) => ['activity-log', 'list', q] as const,
  catalog: ['activity-log', 'catalog'] as const,
};
