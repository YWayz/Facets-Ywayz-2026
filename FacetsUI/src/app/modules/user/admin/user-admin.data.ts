import { BackendPermissionGroup } from './permission-mapper';

/**
 * Representative sample data for the redesigned Users & Roles screens. These are
 * presentational components; a container/resolver replaces this with UserService
 * / UserRoleService / UserPermissionService data at integration. Permission
 * groups are in the real backend shape (PermissionModel[]) so the screens
 * exercise the real toPermissionTopics() mapping.
 */

// Index signature so rows satisfy app-data-table's Record<string, unknown>[]
// input while keeping the named fields typed.
export interface AdminUserRow {
  [key: string]: unknown;
  id: string;
  fullName: string;
  email: string;
  role: string;
}

export interface AdminRoleRow {
  [key: string]: unknown;
  id: string;
  name: string;
  permissionCount: number;
  assignedUsers: number;
  isDefault: boolean;
}

export const SAMPLE_USERS: AdminUserRow[] = [
  { id: 'u1', fullName: 'Amara Wickramasinghe', email: 'amara@facets.lk', role: 'Super Admin' },
  { id: 'u2', fullName: 'Dilan Perera', email: 'dilan@facets.lk', role: 'Event Manager' },
  { id: 'u3', fullName: 'Nethmi Fernando', email: 'nethmi@facets.lk', role: 'Registration Officer' },
  { id: 'u4', fullName: 'Kasun Jayasuriya', email: 'kasun@facets.lk', role: 'Registration Officer' },
  { id: 'u5', fullName: 'Sanduni Rathnayake', email: 'sanduni@facets.lk', role: 'Pass Verifier' },
];

// permissionCount values are ≤ the catalogue total (21 items across the groups
// below); the list screen derives that total from SAMPLE_PERMISSION_GROUPS.
export const SAMPLE_ROLES: AdminRoleRow[] = [
  { id: 'r1', name: 'Administrator', permissionCount: 21, assignedUsers: 1, isDefault: true },
  { id: 'r2', name: 'Event Manager', permissionCount: 14, assignedUsers: 1, isDefault: false },
  { id: 'r3', name: 'Registration Officer', permissionCount: 8, assignedUsers: 2, isDefault: false },
  { id: 'r4', name: 'Pass Verifier', permissionCount: 3, assignedUsers: 1, isDefault: false },
];

export const ROLE_OPTIONS = SAMPLE_ROLES.map((r) => ({ label: r.name, value: r.id }));

/** Backend-shaped permission catalogue (GET security/app-permissions). */
export const SAMPLE_PERMISSION_GROUPS: BackendPermissionGroup[] = [
  {
    key: 'Events',
    isAllPermission: false,
    value: [
      { key: 'event.create', displayName: 'Create events', isSelected: true },
      { key: 'event.view', displayName: 'View events', isSelected: true },
      { key: 'event.update', displayName: 'Edit events', isSelected: true },
      { key: 'event.delete', displayName: 'Delete events', isSelected: false },
    ],
  },
  {
    key: 'Visitors',
    isAllPermission: false,
    value: [
      { key: 'visitor.create', displayName: 'Register visitors', isSelected: true },
      { key: 'visitor.view', displayName: 'View visitors', isSelected: true },
      { key: 'visitor.update', displayName: 'Edit visitors', isSelected: true },
      { key: 'visitor.delete', displayName: 'Delete visitors', isSelected: false },
    ],
  },
  {
    key: 'Passes',
    isAllPermission: false,
    value: [
      { key: 'pass.generate', displayName: 'Generate passes', isSelected: true },
      { key: 'pass.verify', displayName: 'Verify passes', isSelected: true },
      { key: 'pass.revoke', displayName: 'Revoke passes', isSelected: false },
    ],
  },
  {
    key: 'Reports',
    isAllPermission: false,
    value: [
      { key: 'report.view', displayName: 'View reports', isSelected: true },
      { key: 'report.export', displayName: 'Export reports', isSelected: false },
    ],
  },
  {
    key: 'Users',
    isAllPermission: false,
    value: [
      { key: 'user.create', displayName: 'Create users', isSelected: false },
      { key: 'user.view', displayName: 'View users', isSelected: true },
      { key: 'user.edit', displayName: 'Edit users', isSelected: false },
      { key: 'user.delete', displayName: 'Delete users', isSelected: false },
    ],
  },
  {
    key: 'Roles',
    isAllPermission: false,
    value: [
      { key: 'role.create', displayName: 'Create roles', isSelected: false },
      { key: 'role.view', displayName: 'View roles', isSelected: true },
      { key: 'role.update', displayName: 'Edit roles', isSelected: false },
      { key: 'role.delete', displayName: 'Delete roles', isSelected: false },
    ],
  },
];
