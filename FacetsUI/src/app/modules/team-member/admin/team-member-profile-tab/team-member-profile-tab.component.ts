import { Component, EventEmitter, OnInit, Output } from '@angular/core';
import { SharedModule } from 'src/app/shared/shared.module';
import {
  TITLE_OPTIONS,
  TM_COUNTRY_OPTIONS,
  TM_PASS_CATEGORY_OPTIONS,
  SAMPLE_TM_PROFILE,
  TeamMemberProfile,
  TeamMemberStatus,
} from '../team-member-admin.data';

/**
 * Profile tab — view/edit the team member's details, image opens in the lightbox.
 * Emits the name + status up to the container (for the page header + actions).
 * Container wires TeamMemberService.getTeamMemberById / updateTeamMember / uploadImage.
 */
@Component({
  selector: 'facets-admin-team-member-profile-tab',
  templateUrl: './team-member-profile-tab.component.html',
  styleUrls: ['./team-member-profile-tab.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class AdminTeamMemberProfileTabComponent implements OnInit {
  @Output() fullNameChange = new EventEmitter<string>();
  @Output() statusChange = new EventEmitter<TeamMemberStatus>();

  profile: TeamMemberProfile = { ...SAMPLE_TM_PROFILE };
  editing = false;

  readonly titleOptions = TITLE_OPTIONS;
  readonly countryOptions = TM_COUNTRY_OPTIONS;
  readonly passCategoryOptions = TM_PASS_CATEGORY_OPTIONS;

  ngOnInit(): void {
    this.fullNameChange.emit(this.fullName);
    this.statusChange.emit(this.profile.status);
  }

  get fullName(): string {
    return `${this.profile.title} ${this.profile.firstName} ${this.profile.lastName}`.trim();
  }

  toggleEdit(): void {
    this.editing = !this.editing;
  }

  save(): void {
    // Container calls TeamMemberService.updateTeamMember(id, model).
    this.editing = false;
    this.fullNameChange.emit(this.fullName);
  }
}
