import { Component, Inject } from '@angular/core';
import { Router } from '@angular/router';
import { ADMIN_BASE } from 'src/app/modules/admin-shell/admin-base.token';
import { SharedModule } from 'src/app/shared/shared.module';
import { PermissionTopic } from 'src/app/shared/components/app-permission-list/app-permission-list.component';
import { SAMPLE_PERMISSION_GROUPS } from '../user-admin.data';
import { toPermissionTopics, toEnabledKeys, enabledCount } from '../permission-mapper';

@Component({
  selector: 'facets-admin-role-create',
  templateUrl: './role-create.component.html',
  styleUrls: ['./role-create.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class AdminRoleCreateComponent {
  roleName = '';
  submitted = false;
  permissions: PermissionTopic[] = this.blankPermissions();

  constructor(private router: Router, @Inject(ADMIN_BASE) public base: string) {}

  /** Full catalogue, everything off — a new role starts with no access. */
  private blankPermissions(): PermissionTopic[] {
    const topics = toPermissionTopics(SAMPLE_PERMISSION_GROUPS);
    topics.forEach((t) => t.items.forEach((i) => (i.enabled = false)));
    return topics;
  }

  get showPermissionError(): boolean {
    return this.submitted && enabledCount(this.permissions) === 0;
  }

  onPermissionsChange(topics: PermissionTopic[]): void {
    this.permissions = topics;
  }

  save(): void {
    this.submitted = true;
    if (enabledCount(this.permissions) === 0) {
      return;
    }
    // Container builds UpdateUserRoleClaimModel { roleName, permissionNames } and
    // calls UserRoleService.create() — permissionNames come from the mapper:
    void toEnabledKeys(this.permissions);
    this.router.navigate([this.base, 'role']);
  }

  discard(): void {
    this.router.navigate([this.base, 'role']);
  }
}
