import { P } from '../../auth/permissions';
import { guarded, type FeatureModule } from '../types';
import { ActivityLogPage } from './ActivityLogPage';

export const activityLogModule: FeatureModule = {
  routes: [{ path: 'activity-log', element: guarded([P.auditRead], <ActivityLogPage />) }],
  nav: [{ to: '/activity-log', label: 'Activity log', section: 'Admin', anyOf: [P.auditRead], order: 60 }],
};
