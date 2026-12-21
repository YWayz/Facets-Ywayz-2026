import { Component, OnInit, TemplateRef, ViewChild, Inject } from '@angular/core';
import { Router } from '@angular/router';
import { ADMIN_BASE } from 'src/app/modules/admin-shell/admin-base.token';
import { SharedModule } from 'src/app/shared/shared.module';
import { DataTableColumn } from 'src/app/shared/components/app-data-table/app-data-table.component';
import { AppConfirmDialogService } from 'src/app/shared/components/app-confirm-dialog/app-confirm-dialog.service';
import { AdminRoleRow, SAMPLE_ROLES, SAMPLE_PERMISSION_GROUPS } from '../user-admin.data';
import { toPermissionTopics, totalCount } from '../permission-mapper';

@Component({
  selector: 'facets-admin-role-list',
  templateUrl: './role-list.component.html',
  styleUrls: ['./role-list.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class AdminRoleListComponent implements OnInit {
  roles: AdminRoleRow[] = SAMPLE_ROLES;
  // Total catalogue size, derived from the (backend-shaped) permission groups.
  readonly totalPermissions = totalCount(toPermissionTopics(SAMPLE_PERMISSION_GROUPS));
  columns: DataTableColumn[] = [];

  @ViewChild('permsCell', { static: true }) permsCell!: TemplateRef<unknown>;
  @ViewChild('actionsCell', { static: true }) actionsCell!: TemplateRef<unknown>;

  constructor(private router: Router, private confirm: AppConfirmDialogService, @Inject(ADMIN_BASE) public base: string) {}

  ngOnInit(): void {
    this.columns = [
      { key: 'name', label: 'Role Name' },
      { key: 'permissionCount', label: 'Permissions', template: this.permsCell },
      { key: 'actions', label: 'Actions', align: 'right', template: this.actionsCell },
    ];
  }

  newRole(): void {
    this.router.navigate([this.base, 'role', 'create']);
  }

  viewRole(role: AdminRoleRow): void {
    this.router.navigate([this.base, 'role', role.id]);
  }

  editRole(role: AdminRoleRow): void {
    this.router.navigate([this.base, 'role', role.id, 'edit']);
  }

  deleteRole(role: AdminRoleRow): void {
    this.confirm
      .confirm({
        title: 'Delete role',
        message: `This role is assigned to ${role.assignedUsers} ${
          role.assignedUsers === 1 ? 'user' : 'users'
        }. Deleting it will remove their access. This cannot be undone.`,
        confirmLabel: 'Delete role',
        cancelLabel: 'Cancel',
      })
      .subscribe((ok) => {
        if (ok) {
          // Container wires UserRoleService.deleteRole(role.id) + refresh at integration.
          this.roles = this.roles.filter((r) => r.id !== role.id);
        }
      });
  }
}
