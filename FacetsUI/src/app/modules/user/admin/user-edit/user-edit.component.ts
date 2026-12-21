import { Component, OnInit, Inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ADMIN_BASE } from 'src/app/modules/admin-shell/admin-base.token';
import { SharedModule } from 'src/app/shared/shared.module';
import { ROLE_OPTIONS, SAMPLE_USERS } from '../user-admin.data';

@Component({
  selector: 'facets-admin-user-edit',
  templateUrl: './user-edit.component.html',
  styleUrls: ['./user-edit.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class AdminUserEditComponent implements OnInit {
  readonly roleOptions = ROLE_OPTIONS;

  // Password change lives in the profile screen, not user management (per SRS).
  model = {
    firstName: '',
    lastName: '',
    email: '',
    username: '',
    roleId: null as string | null,
  };

  constructor(private route: ActivatedRoute, private router: Router, @Inject(ADMIN_BASE) public base: string) {}

  ngOnInit(): void {
    // Container resolves the real user via UserService.get(id). Sample prefill:
    const id = this.route.snapshot.paramMap.get('id');
    const user = SAMPLE_USERS.find((u) => u.id === id) ?? SAMPLE_USERS[0];
    const [firstName, ...rest] = user.fullName.split(' ');
    this.model = {
      firstName,
      lastName: rest.join(' '),
      email: user.email,
      username: user.email.split('@')[0],
      roleId: ROLE_OPTIONS.find((o) => o.label === user.role)?.value ?? null,
    };
  }

  update(): void {
    // Container maps `model` → UserModel and calls UserService.update(id) at integration.
    this.router.navigate([this.base, 'user']);
  }

  discard(): void {
    this.router.navigate([this.base, 'user']);
  }
}
