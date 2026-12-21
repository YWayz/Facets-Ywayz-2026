import { Component, Inject } from '@angular/core';
import { Router } from '@angular/router';
import { ADMIN_BASE } from 'src/app/modules/admin-shell/admin-base.token';
import { SharedModule } from 'src/app/shared/shared.module';
import {
  ID_TYPE_OPTIONS,
  TITLE_OPTIONS,
  TM_COUNTRY_OPTIONS,
  TM_PASS_CATEGORY_OPTIONS,
} from '../team-member-admin.data';

/**
 * Add a team member — search an existing member by NIC/passport to pre-fill, then
 * register + assign to the event. Container wires TeamMemberService.register /
 * updateTeamMember / uploadImage / uploadDocument and
 * EventTeamMemberService.assignEventAndPassCategory at integration.
 */
@Component({
  selector: 'facets-admin-team-member-create',
  templateUrl: './team-member-create.component.html',
  styleUrls: ['./team-member-create.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class AdminTeamMemberCreateComponent {
  readonly idTypeOptions = ID_TYPE_OPTIONS;
  readonly titleOptions = TITLE_OPTIONS;
  readonly passCategoryOptions = TM_PASS_CATEGORY_OPTIONS;
  readonly countryOptions = TM_COUNTRY_OPTIONS;

  searchIdType: string | null = 'nic';
  searchIdNumber = '';
  foundExisting = false;

  model = {
    title: 'Mr' as string,
    firstName: '',
    lastName: '',
    passCategory: null as string | null,
    country: null as string | null,
    mobile: '',
    email: '',
    address: '',
  };

  constructor(private router: Router, @Inject(ADMIN_BASE) public base: string) {}

  search(): void {
    // Container calls TeamMemberService.getByIdentity(); on hit, pre-fill + flag.
    this.foundExisting = true;
    this.model = {
      ...this.model,
      title: 'Mr',
      firstName: 'Dinesh',
      lastName: 'Rathnayake',
      country: 'Sri Lanka',
      mobile: '+94 77 555 1212',
    };
  }

  onProfileImage(_files: File[]): void {}
  onIdDocument(_files: File[]): void {}
  onOtherAttachments(_files: File[]): void {}

  save(): void {
    // register()/updateTeamMember() + uploads + assignEventAndPassCategory().
    this.router.navigate([this.base, 'team-member']);
  }

  discard(): void {
    this.router.navigate([this.base, 'team-member']);
  }
}
