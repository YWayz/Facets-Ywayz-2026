import { PermissionTopic } from 'src/app/shared/components/app-permission-list/app-permission-list.component';

/**
 * Backend permission shape from `GET security/app-permissions` (PermissionModel[]).
 * The backend ALREADY returns permissions grouped by topic (`key` = topic,
 * `value` = its items) — no client-side grouping is needed, only a field rename
 * to the shared app-permission-list shape. This mapping lives here (container
 * layer), never inside app-permission-list, so the shared component always
 * receives the pre-grouped PermissionTopic[] and stays presentational.
 */
export interface BackendPermissionItem {
  displayName: string;
  key: string;
  isSelected: boolean;
}
export interface BackendPermissionGroup {
  key: string;
  value: BackendPermissionItem[];
  isAllPermission: boolean;
}

/** Rename backend groups → PermissionTopic[] (topic/items/id/label/enabled). */
export function toPermissionTopics(groups: BackendPermissionGroup[]): PermissionTopic[] {
  return groups.map((g) => ({
    topic: g.key,
    items: g.value.map((i) => ({ id: i.key, label: i.displayName, enabled: i.isSelected })),
  }));
}

/** Reverse: flatten enabled item ids → the string[] the save contract
 *  (UpdateUserRoleClaimModel.permissionNames) expects. */
export function toEnabledKeys(topics: PermissionTopic[]): string[] {
  return topics.flatMap((t) => t.items.filter((i) => i.enabled).map((i) => i.id));
}

export function enabledCount(topics: PermissionTopic[]): number {
  return topics.reduce((n, t) => n + t.items.filter((i) => i.enabled).length, 0);
}

export function totalCount(topics: PermissionTopic[]): number {
  return topics.reduce((n, t) => n + t.items.length, 0);
}
