// Response shapes for GET /tracks, /tracks/catalog (see apps/api/src/modules/audit).

export type ActivityEntry = {
  id: string;
  action: string;
  actionName: string;
  resourceType: string;
  resourceId: string | null;
  actorId: string | null;
  actorName: string | null;
  actorType: string;
  summary: string | null;
  number: string | null;
  from: string | null;
  to: string | null;
  requestId: string | null;
  deviceId: string | null;
  createdAt: string;
};

export type ActivityCatalog = {
  actions: { action: string; name: string; description: string }[];
  resources: string[];
};
