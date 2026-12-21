import { Component, OnInit, ViewChild, Inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ADMIN_BASE } from 'src/app/modules/admin-shell/admin-base.token';
import { MatCalendar } from '@angular/material/datepicker';
import { SharedModule } from 'src/app/shared/shared.module';
import { EventFormBase } from '../event-create/event-create.component';
import { SAMPLE_EVENT_DETAIL } from '../event-admin.data';

@Component({
  selector: 'facets-admin-event-edit',
  templateUrl: './event-edit.component.html',
  styleUrls: ['../event-create/event-create.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class AdminEventEditComponent extends EventFormBase implements OnInit {
  @ViewChild('calendar') override calendar?: MatCalendar<Date>;

  constructor(public router: Router, private route: ActivatedRoute, @Inject(ADMIN_BASE) public base: string) {
    super();
  }

  ngOnInit(): void {
    // Container resolves the real event via EventService.getById(id). Sample prefill:
    const d = SAMPLE_EVENT_DETAIL;
    this.name = d.name;
    this.description = d.description;
    this.selectedDates = [...d.eventDates];
    this.regStart = new Date(d.regStart);
    this.regEnd = new Date(d.regEnd);
  }

  update(): void {
    if (!this.valid()) {
      return;
    }
    // Container maps to EventModel, calls EventService.update() then uploadImage().
    this.router.navigate([this.base, 'event', SAMPLE_EVENT_DETAIL.id]);
  }
}
