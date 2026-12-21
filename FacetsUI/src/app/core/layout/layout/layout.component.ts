import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { getMenuItems } from '../navigation.data';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { EventModel } from 'src/app/modules/event/models/event.model';
import { EventService } from 'src/app/modules/event/services/event.service';
import { SearchRequestModel } from '../../models/search-request.model';
import { ToasterService } from '../../services/toaster.service';
import { KeyValue } from '../../models/key-value.model';
import { appConstant } from '../../extensions/app-constants';
import { AuthService } from 'src/app/modules/auth/services/auth.service';
import { isNull } from '../../extensions/helpers';
import { LogoutModel } from 'src/app/modules/auth/models/logout.model';
import { ErrorResponse } from '../../models/error-response.model';
import { SharedService } from '../../services/shared.service';
import { LookupsService } from '../../services/lookups.service';
import { ResponseResult } from '../../models/response-result.model';
import { PassGenerationPermissions } from '../../extensions/permission-constants';

@Component({
  selector: 'facets-layout',
  templateUrl: './layout.component.html',
  styleUrls: ['./layout.component.scss']
})
export class LayoutComponent implements OnInit, OnDestroy {

  // Starts collapsed to the icon rail on phones and small tablets so the page content (for example the gate scanner) has room.
  openSidebar: boolean = typeof window === 'undefined' || window.innerWidth >= 900;
  // true while a screen migrated to the new design is shown (route data { design: 'new' }); other screens keep the
  // legacy compatibility scope (.legacy-admin) until they are migrated.
  newDesign = false;
  isSuperAdmin = false

  menuSidebar = getMenuItems();
  events = new Array<EventModel>();
  eventKeyValues = new Array<KeyValue<string, string>>();
  searchModel = new SearchRequestModel(100, 1);
  activeEventName = "No Active Exhibitions"
  firstName: string | undefined = "";
  lastName: string | undefined = "";
  userRole = "";

  passGenerationPermissions = PassGenerationPermissions;

  router = inject(Router) as Router;
  eventService = inject(EventService);
  toasterService = inject(ToasterService);
  authService = inject(AuthService);
  sharedService = inject(SharedService);
  lookupService = inject(LookupsService);
  private document = inject(DOCUMENT);

  constructor() {
    const authData = this.authService.authData;
    authData!.roles[0] == "superadmin" ? this.isSuperAdmin = true : this.isSuperAdmin = false;
    
    this.firstName = authData?.firstName;
    this.lastName = authData?.lastName;
    this.userRole = authData!.roles[0];

    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => this.updateDesign());

    this.getEvents();

    this.sharedService.isEventStatusChanged.subscribe((p: Boolean) => {
      if (p)
        this.getEvents();
    })

  }

  // Dialogs, menus and select panels of the not-yet-migrated admin screens render in the CDK overlay (outside the
  // content area), so the legacy compatibility scope has to be on the overlay container while the admin is open.
  ngOnInit(): void {
    this.updateDesign();
  }

  private updateDesign(): void {
    let route = this.router.routerState.snapshot.root;
    while (route.firstChild) route = route.firstChild;
    this.newDesign = route.data?.['design'] === 'new';
    this.document.querySelector('.cdk-overlay-container')?.classList.toggle('legacy-admin', !this.newDesign);
  }

  ngOnDestroy(): void {
    this.document.querySelector('.cdk-overlay-container')?.classList.remove('legacy-admin');
  }

  getEvents() {
    this.lookupService.getActiveAssignedEvents().subscribe({
      next: (res: ResponseResult<KeyValue<string, string>[]>) => {
        this.eventKeyValues = res.data;
        this.sharedService.setEventStatus(false);
        this.setDefaultEvent();
      },
      error: (err: ErrorResponse) => {
        this.toasterService.error(err);
      }
    });
  }

  setDefaultEvent() {
    if (this.eventKeyValues.length == 0)
      return;

    let selectedEventId = localStorage.getItem(appConstant.selectedEventId);
    if (selectedEventId != null) {
      this.activeEventName = this.eventKeyValues.find(p => p.key == selectedEventId)?.value!;
      return;
    }

    let event = this.eventKeyValues[0];
    this.activeEventName = event.value;
    localStorage.setItem(appConstant.selectedEventId, event.key)
  }

  showSubmenu(itemEl: HTMLElement) {
    itemEl.classList.toggle("showMenu");
  }

  logout() {
    this.authService.logout(new LogoutModel(this.authService.userId!)).subscribe({
      next: () => {
        localStorage.clear();
        this.router.navigate(['login']);
      },
      error: (err: ErrorResponse) => {
        localStorage.clear();
        this.router.navigate(['login']);
        this.toasterService.error(err);
      }
    })
  }

  userProfile() {
    this.router.navigate(['admin/user-management/user-profile']);
  }

  changeEvent(event: KeyValue<string, string>) {
    this.activeEventName = event.value;
    localStorage.setItem("SelectedEventId", event.key);
    this.router.navigate(['/admin']);
  }
}
