import { Component, OnInit, Inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ADMIN_BASE } from 'src/app/modules/admin-shell/admin-base.token';
import { SharedModule } from 'src/app/shared/shared.module';
import { PermissionTopic } from 'src/app/shared/components/app-permission-list/app-permission-list.component';
import { SAMPLE_ROLES, SAMPLE_PERMISSION_GROUPS } from '../user-admin.data';
import { toPermissionTopics, toEnabledKeys, enabledCount } from '../permission-mapper';

@Component({
  selector: 'facets-admin-role-edit',
  templateUrl: './role-edit.component.html',
  styleUrls: ['./role-edit.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class AdminRoleEditComponent implements OnInit {
  roleName = '';
  submitted = false;
  permissions: PermissionTopic[] = [];

  constructor(private route: ActivatedRoute, private router: Router, @Inject(ADMIN_BASE) public base: string) {}

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    const role = SAMPLE_ROLES.find((r) => r.id === id) ?? SAMPLE_ROLES[0];

    // The Administrator (system) role is not editable — a CanActivate guard owns
    // this redirect at integration; enforced here too so the screen is never shown.
    if (role.isDefault) {
      this.router.navigate([this.base, 'role', id]);
      return;
    }

    this.roleName = role.name;
    // Container loads the role's permission template + maps it. Sample: catalogue as-is.
    this.permissions = toPermissionTopics(SAMPLE_PERMISSION_GROUPS);
  }

  get showPermissionError(): boolean {
    return this.submitted && enabledCount(this.permissions) === 0;
  }

  onPermissionsChange(topics: PermissionTopic[]): void {
    this.permissions = topics;
  }

  update(): void {
    this.submitted = true;
    if (enabledCount(this.permissions) === 0) {
      return;
    }
    void toEnabledKeys(this.permissions);
    this.router.navigate([this.base, 'role']);
  }

  discard(): void {
    this.router.navigate([this.base, 'role']);
  }
}
