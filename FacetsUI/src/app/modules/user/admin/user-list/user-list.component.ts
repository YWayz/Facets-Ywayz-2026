import { Component, OnInit, TemplateRef, ViewChild, Inject } from '@angular/core';
import { Router } from '@angular/router';
import { ADMIN_BASE } from 'src/app/modules/admin-shell/admin-base.token';
import { SharedModule } from 'src/app/shared/shared.module';
import { DataTableColumn } from 'src/app/shared/components/app-data-table/app-data-table.component';
import { AppConfirmDialogService } from 'src/app/shared/components/app-confirm-dialog/app-confirm-dialog.service';
import { AdminUserRow, SAMPLE_USERS } from '../user-admin.data';

@Component({
  selector: 'facets-admin-user-list',
  templateUrl: './user-list.component.html',
  styleUrls: ['./user-list.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class AdminUserListComponent implements OnInit {
  searchTerm = '';
  users: AdminUserRow[] = SAMPLE_USERS;
  columns: DataTableColumn[] = [];

  // static:true — resolved before ngOnInit, so columns can reference them there.
  @ViewChild('roleCell', { static: true }) roleCell!: TemplateRef<unknown>;
  @ViewChild('actionsCell', { static: true }) actionsCell!: TemplateRef<unknown>;

  constructor(private router: Router, private confirm: AppConfirmDialogService, @Inject(ADMIN_BASE) public base: string) {}

  ngOnInit(): void {
    this.columns = [
      { key: 'fullName', label: 'Full Name' },
      { key: 'email', label: 'Email' },
      { key: 'role', label: 'User Role', template: this.roleCell },
      { key: 'actions', label: 'Actions', align: 'right', template: this.actionsCell },
    ];
  }

  get filteredUsers(): AdminUserRow[] {
    const term = this.searchTerm.trim().toLowerCase();
    if (!term) {
      return this.users;
    }
    return this.users.filter(
      (u) => u.fullName.toLowerCase().includes(term) || u.email.toLowerCase().includes(term)
    );
  }

  newUser(): void {
    this.router.navigate([this.base, 'user', 'create']);
  }

  editUser(user: AdminUserRow): void {
    this.router.navigate([this.base, 'user', user.id, 'edit']);
  }

  deleteUser(user: AdminUserRow): void {
    this.confirm
      .confirm({
        title: 'Delete user',
        message: `This will permanently remove ${user.fullName} from the system. They will be logged out immediately.`,
        confirmLabel: 'Delete user',
        cancelLabel: 'Cancel',
      })
      .subscribe((ok) => {
        if (ok) {
          // Container wires UserService.deleteUser(user.id) + refresh at integration.
          this.users = this.users.filter((u) => u.id !== user.id);
        }
      });
  }
}
