import { Component, OnInit, inject } from '@angular/core';
import { UserProfileService } from '../../user/services/user-profile.service';
import { ResponseResult } from 'src/app/core/models/response-result.model';
import { UserProfileModel } from '../../user/models/user-profile.model';
import { AuthService } from '../../auth/services/auth.service';
import { EventService } from '../../event/services/event.service';
import { EventDetailModel } from '../../event/models/event-detail.model';
import { VisitorRegistrationService } from '../../visitor/services/visitor-registration.service';
import { SearchRequestModel } from 'src/app/core/models/search-request.model';
import { appConstant } from 'src/app/core/extensions/app-constants';
import { getMenuItems } from 'src/app/core/layout/navigation.data';

interface QuickLink {
  name: string;
  icon: string;
  route: string;
  group: string;
}

@Component({
  selector: 'facets-dashboard',
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.scss']
})
export class DashboardComponent implements OnInit {

  user = new UserProfileModel();

  userProfileService = inject(UserProfileService);
  authService = inject(AuthService);
  eventService = inject(EventService);
  visitorRegistrationService = inject(VisitorRegistrationService);

  // Shortcuts to the screens this user may open (same permission rule as the sidebar menu).
  quickLinks: QuickLink[] = [];

  event: EventDetailModel | null = null;
  firstEventDate: string | null = null;
  lastEventDate: string | null = null;
  registrationOpen = false;
  daysUntilEvent: number | null = null;
  registeredVisitors: number | null = null;

  ngOnInit(): void {
    this.getUserById(this.authService.userId!);
    this.buildQuickLinks();
    this.loadEvent();
    this.loadRegisteredVisitors();
  }

  getUserById(id: string) {
    this.userProfileService.getById(id).subscribe({
      next: (res: ResponseResult<UserProfileModel>) => {
        this.user = res.data;
      },
    })
  }

  private buildQuickLinks(): void {
    const links: QuickLink[] = [];
    for (const item of getMenuItems()) {
      if (!this.authService.hasPermissionAuthorization(item.permissions)) continue;
      if (item.sub_menu.length === 0) {
        if (item.link) links.push({ name: item.link_name, icon: item.icon, route: item.link, group: item.link_name });
        continue;
      }
      for (const sub of item.sub_menu) {
        if (sub.link && this.authService.hasPermissionAuthorization(sub.permissions)) {
          links.push({ name: sub.link_name, icon: item.icon, route: sub.link, group: item.link_name });
        }
      }
    }
    this.quickLinks = links;
  }

  private loadEvent(): void {
    const eventId = localStorage.getItem(appConstant.selectedEventId);
    if (!eventId) return;

    this.eventService.getById(eventId).subscribe({
      next: (res: ResponseResult<EventDetailModel>) => {
        const event = res.data;
        this.event = event;

        const dates = (event.eventDates ?? []).map(d => d.value).filter(Boolean).sort();
        this.firstEventDate = dates[0] ?? null;
        this.lastEventDate = dates[dates.length - 1] ?? null;

        const now = Date.now();
        this.registrationOpen = new Date(event.visitorRegistrationStartDate).getTime() <= now
          && now <= new Date(event.visitorRegistrationEndDate).getTime();

        if (this.firstEventDate) {
          const days = Math.ceil((new Date(this.firstEventDate).getTime() - now) / 86400000);
          this.daysUntilEvent = days > 0 ? days : 0;
        }
      },
      error: () => { /* the dashboard still works without the event summary */ }
    });
  }

  private loadRegisteredVisitors(): void {
    // Same listing call the Visitors Management screen uses; one row is enough to read the total.
    this.visitorRegistrationService.getRegistrations(new SearchRequestModel(1, 1), '', '', '').subscribe({
      next: (res) => { this.registeredVisitors = res.totalRecordCount; },
      error: () => { /* users without the visitor view permission simply do not see this figure */ }
    });
  }
}
