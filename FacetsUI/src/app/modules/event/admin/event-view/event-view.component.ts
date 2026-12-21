import { Component, OnInit, Inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ADMIN_BASE } from 'src/app/modules/admin-shell/admin-base.token';
import { SharedModule } from 'src/app/shared/shared.module';
import { EventDetail, SAMPLE_EVENT_DETAIL } from '../event-admin.data';

/**
 * Read-only event detail — the redesign of the legacy event-profile screen.
 * Reached from the event list; the Edit action routes to event-edit.
 */
@Component({
  selector: 'facets-admin-event-view',
  templateUrl: './event-view.component.html',
  styleUrls: ['./event-view.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class AdminEventViewComponent implements OnInit {
  event: EventDetail = SAMPLE_EVENT_DETAIL;

  constructor(private route: ActivatedRoute, private router: Router, @Inject(ADMIN_BASE) public base: string) {}

  ngOnInit(): void {
    // Container resolves the real event via EventService.getById(id).
  }

  back(): void {
    this.router.navigate([this.base, 'event']);
  }

  edit(): void {
    this.router.navigate([this.base, 'event', this.event.id, 'edit']);
  }
}
