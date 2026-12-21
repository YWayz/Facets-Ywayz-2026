import { Component, OnInit, TemplateRef, ViewChild, Inject } from '@angular/core';
import { Router } from '@angular/router';
import { ADMIN_BASE } from 'src/app/modules/admin-shell/admin-base.token';
import { SharedModule } from 'src/app/shared/shared.module';
import { DataTableColumn } from 'src/app/shared/components/app-data-table/app-data-table.component';
import { AppConfirmDialogService } from 'src/app/shared/components/app-confirm-dialog/app-confirm-dialog.service';
import { AdminEventRow, SAMPLE_EVENTS } from '../event-admin.data';

@Component({
  selector: 'facets-admin-event-list',
  templateUrl: './event-list.component.html',
  styleUrls: ['./event-list.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class AdminEventListComponent implements OnInit {
  events: AdminEventRow[] = SAMPLE_EVENTS;
  columns: DataTableColumn[] = [];

  /** Set when the backend rejects a delete (e.g. registrations exist). */
  deleteError = '';

  readonly descriptionMax = 60;

  @ViewChild('descCell', { static: true }) descCell!: TemplateRef<unknown>;
  @ViewChild('statusCell', { static: true }) statusCell!: TemplateRef<unknown>;
  @ViewChild('activateCell', { static: true }) activateCell!: TemplateRef<unknown>;
  @ViewChild('actionsCell', { static: true }) actionsCell!: TemplateRef<unknown>;

  constructor(private router: Router, private confirm: AppConfirmDialogService, @Inject(ADMIN_BASE) public base: string) {}

  ngOnInit(): void {
    this.columns = [
      { key: 'name', label: 'Event Name' },
      { key: 'description', label: 'Description', template: this.descCell },
      { key: 'dateRange', label: 'Dates' },
      { key: 'status', label: 'Status', template: this.statusCell },
      { key: 'activate', label: 'Activate', align: 'center', template: this.activateCell },
      { key: 'actions', label: 'Actions', align: 'right', template: this.actionsCell },
    ];
  }

  truncate(text: string): string {
    return text.length > this.descriptionMax ? text.slice(0, this.descriptionMax).trimEnd() + '…' : text;
  }

  newEvent(): void {
    this.router.navigate([this.base, 'event', 'create']);
  }

  viewEvent(event: AdminEventRow): void {
    this.router.navigate([this.base, 'event', event.id]);
  }

  openSettings(event: AdminEventRow): void {
    // Batch 4 — event configuration/settings landing.
    this.router.navigate([this.base, 'event', event.id, 'settings']);
  }

  /**
   * Activate requires confirmation (it publishes the event to the public site);
   * inactivate is lower-stakes and applies directly (per SRS).
   */
  onActivateToggle(event: AdminEventRow, next: boolean): void {
    if (!next) {
      this.setActive(event.id, false);
      return;
    }
    this.confirm
      .confirm({
        title: 'Activate event',
        message: `Activating ${event.name} will make it visible on the public registration site. Continue?`,
        confirmLabel: 'Activate',
        cancelLabel: 'Cancel',
      })
      .subscribe((ok) => this.setActive(event.id, ok)); // ok === false reverts the toggle
  }

  /** Immutable update so the app-toggle cell re-renders to the resolved state. */
  private setActive(id: string, active: boolean): void {
    // Container calls EventService.updateStatus(id, { eventStatus }).
    this.events = this.events.map((e) => (e.id === id ? { ...e, active } : e));
  }

  deleteEvent(event: AdminEventRow): void {
    this.confirm
      .confirm({
        title: 'Delete event',
        message: `This will permanently delete ${event.name} and all its settings. Registrations must be cleared first.`,
        confirmLabel: 'Delete event',
        cancelLabel: 'Cancel',
      })
      .subscribe((ok) => {
        if (!ok) {
          return;
        }
        // Container calls EventService.deleteEvent(id); the backend rejects if
        // registrations exist — surface that message in the alert banner.
        this.events = this.events.filter((e) => e.id !== event.id);
        this.deleteError = '';
      });
  }
}
