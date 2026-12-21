import { Component, Inject } from '@angular/core';
import { Router } from '@angular/router';
import { ADMIN_BASE } from 'src/app/modules/admin-shell/admin-base.token';
import { SharedModule } from 'src/app/shared/shared.module';
import { ROLE_OPTIONS } from '../user-admin.data';

@Component({
  selector: 'facets-admin-user-create',
  templateUrl: './user-create.component.html',
  styleUrls: ['./user-create.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class AdminUserCreateComponent {
  readonly roleOptions = ROLE_OPTIONS;
  readonly passwordHint = 'Min 8 characters, uppercase, lowercase, number and symbol';

  submitted = false;

  model = {
    firstName: '',
    lastName: '',
    email: '',
    username: '',
    roleId: null as string | null,
    password: '',
    confirmPassword: '',
  };

  constructor(private router: Router, @Inject(ADMIN_BASE) public base: string) {}

  get passwordMismatch(): boolean {
    return (
      this.submitted &&
      !!this.model.confirmPassword &&
      this.model.password !== this.model.confirmPassword
    );
  }

  save(): void {
    this.submitted = true;
    if (this.passwordMismatch) {
      return;
    }
    // Container maps `model` → UserModel and calls UserService.create() at integration.
    this.router.navigate([this.base, 'user']);
  }

  discard(): void {
    this.router.navigate([this.base, 'user']);
  }
}
