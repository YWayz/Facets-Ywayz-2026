import { Component, Inject } from '@angular/core';
import { Router } from '@angular/router';
import { ADMIN_BASE } from 'src/app/modules/admin-shell/admin-base.token';
import { SharedModule } from 'src/app/shared/shared.module';
import { AdminVisitorViewProfileComponent } from '../visitor-view-profile/visitor-view-profile.component';
import { AdminVisitorViewPassComponent } from '../visitor-view-pass/visitor-view-pass.component';
import { AdminVisitorViewAttachmentComponent } from '../visitor-view-attachment/visitor-view-attachment.component';
import { AdminVisitorViewActivityComponent } from '../visitor-view-activity/visitor-view-activity.component';

/**
 * Visitor detail container. Deliberately keeps mat-tab-group (NOT app-tab-bar):
 * the tab children each re-subscribe to the route params independently and rely
 * on Material's lazy matTabContent — normalising to app-tab-bar would break that.
 * The tab group is only restyled dark via the .facets-tabs class. The title is
 * the visitor's full name, received from the profile child (preserved pattern).
 */
@Component({
  selector: 'facets-admin-visitor-view',
  templateUrl: './visitor-view.component.html',
  styleUrls: ['./visitor-view.component.scss'],
  standalone: true,
  imports: [
    SharedModule,
    AdminVisitorViewProfileComponent,
    AdminVisitorViewPassComponent,
    AdminVisitorViewAttachmentComponent,
    AdminVisitorViewActivityComponent,
  ],
})
export class AdminVisitorViewComponent {
  fullName = '';

  constructor(private router: Router, @Inject(ADMIN_BASE) public base: string) {}

  back(): void {
    this.router.navigate([this.base, 'visitor', 'visitor-management']);
  }
}
