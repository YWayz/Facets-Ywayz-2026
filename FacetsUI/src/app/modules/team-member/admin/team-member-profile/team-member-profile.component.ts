import { Component, Inject } from '@angular/core';
import { Router } from '@angular/router';
import { ADMIN_BASE } from 'src/app/modules/admin-shell/admin-base.token';
import { SharedModule } from 'src/app/shared/shared.module';
import { AppConfirmDialogService } from 'src/app/shared/components/app-confirm-dialog/app-confirm-dialog.service';
import { ToasterService } from 'src/app/core/services/toaster.service';
import { AppBadgeVariant } from 'src/app/shared/components/app-badge/app-badge.component';
import { AdminTeamMemberProfileTabComponent } from '../team-member-profile-tab/team-member-profile-tab.component';
import { AdminTeamMemberAttachmentComponent } from '../team-member-attachment/team-member-attachment.component';
import { AdminTeamMemberActivityComponent } from '../team-member-activity/team-member-activity.component';
import { SAMPLE_TM_PROFILE, TeamMemberStatus } from '../team-member-admin.data';

/**
 * Team-member detail container. Keeps mat-tab-group (restyled via .facets-tabs),
 * same decision as visitor-view. The header carries the actions; blacklist /
 * remove / cancel all run through app-confirm-dialog only — NO reason field, NO
 * until-date (the backend endpoints take no body). Existing service method names
 * are kept verbatim, including the live typos (blaklistTeamMember /
 * RemoveblaklistTeamMember).
 */
@Component({
  selector: 'facets-admin-team-member-profile',
  templateUrl: './team-member-profile.component.html',
  styleUrls: ['./team-member-profile.component.scss'],
  standalone: true,
  imports: [
    SharedModule,
    AdminTeamMemberProfileTabComponent,
    AdminTeamMemberAttachmentComponent,
    AdminTeamMemberActivityComponent,
  ],
})
export class AdminTeamMemberProfileComponent {
  private readonly id = SAMPLE_TM_PROFILE.id;
  fullName = '';
  status: TeamMemberStatus = SAMPLE_TM_PROFILE.status;

  constructor(
    private router: Router,
    private confirm: AppConfirmDialogService,
    private toaster: ToasterService,
    @Inject(ADMIN_BASE) public base: string
  ) {}

  get statusVariant(): AppBadgeVariant {
    return this.status === 'Active' ? 'success' : this.status === 'BlackListed' ? 'error' : 'muted';
  }

  get statusLabel(): string {
    return this.status === 'BlackListed' ? 'Blacklisted' : this.status;
  }

  back(): void {
    this.router.navigate([this.base, 'team-member']);
  }

  generatePass(): void {
    this.router.navigate([this.base, 'team-member', 'pass-generation', 'print', this.id]);
  }

  blacklist(): void {
    this.confirm
      .confirm({
        title: 'Blacklist team member',
        message: `${this.fullName} will be prevented from accessing FACETS events.`,
        confirmLabel: 'Blacklist',
        cancelLabel: 'Cancel',
      })
      .subscribe((ok) => {
        if (ok) {
          // Container: TeamMemberService.blaklistTeamMember(id) — live typo, do not rename.
          this.status = 'BlackListed';
          this.toaster.success('Team member has been blacklisted');
        }
      });
  }

  removeFromBlacklist(): void {
    this.confirm
      .confirm({
        title: 'Remove from blacklist',
        message: `${this.fullName} will regain access to FACETS events.`,
        confirmLabel: 'Remove',
        cancelLabel: 'Cancel',
      })
      .subscribe((ok) => {
        if (ok) {
          // Container: TeamMemberService.RemoveblaklistTeamMember(id) — live mixed-case, do not rename.
          this.status = 'Active';
          this.toaster.success('Team member removed from blacklist');
        }
      });
  }

  cancelFromEvent(): void {
    this.confirm
      .confirm({
        title: 'Cancel team member',
        message: `Remove ${this.fullName} from this event? This cannot be undone.`,
        confirmLabel: 'Cancel from event',
        cancelLabel: 'Keep',
      })
      .subscribe((ok) => {
        if (ok) {
          // Container: EventTeamMemberService.cancelTeamMemberEvent(eventId, id).
          this.router.navigate([this.base, 'team-member']);
        }
      });
  }
}
