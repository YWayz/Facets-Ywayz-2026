import { Component, OnInit, Inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ADMIN_BASE } from 'src/app/modules/admin-shell/admin-base.token';
import { SharedModule } from 'src/app/shared/shared.module';
import { PermissionTopic } from 'src/app/shared/components/app-permission-list/app-permission-list.component';
import { SAMPLE_ROLES, SAMPLE_PERMISSION_GROUPS } from '../user-admin.data';
import { toPermissionTopics } from '../permission-mapper';

@Component({
  selector: 'facets-admin-role-view',
  templateUrl: './role-view.component.html',
  styleUrls: ['./role-view.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class AdminRoleViewComponent implements OnInit {
  roleName = '';
  isDefault = false;
  permissions: PermissionTopic[] = [];

  constructor(private route: ActivatedRoute, private router: Router, @Inject(ADMIN_BASE) public base: string) {}

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    const role = SAMPLE_ROLES.find((r) => r.id === id) ?? SAMPLE_ROLES[0];
    this.roleName = role.name;
    this.isDefault = role.isDefault;

    // Container loads this role's permission template (UserPermissionService
    // .getPermissionsByRole) and maps it via toPermissionTopics(). Sample uses
    // the catalogue as-is; a system role has everything enabled.
    this.permissions = toPermissionTopics(SAMPLE_PERMISSION_GROUPS);
    if (this.isDefault) {
      this.permissions.forEach((t) => t.items.forEach((i) => (i.enabled = true)));
    }
  }

  editRole(): void {
    this.router.navigate([this.base, 'role', this.route.snapshot.paramMap.get('id'), 'edit']);
  }

  back(): void {
    this.router.navigate([this.base, 'role']);
  }
}
