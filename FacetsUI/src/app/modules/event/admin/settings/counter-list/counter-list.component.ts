import { Component, OnInit, TemplateRef, ViewChild } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { SharedModule } from 'src/app/shared/shared.module';
import { DataTableColumn } from 'src/app/shared/components/app-data-table/app-data-table.component';
import { AppConfirmDialogService } from 'src/app/shared/components/app-confirm-dialog/app-confirm-dialog.service';
import { CounterFormComponent } from '../counter-form/counter-form.component';
import { CounterRow, CounterType, COUNTER_TYPE_LABEL, SAMPLE_COUNTERS } from '../settings-admin.data';

@Component({
  selector: 'facets-counter-list',
  templateUrl: './counter-list.component.html',
  styleUrls: ['./counter-list.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class CounterListComponent implements OnInit {
  counters: CounterRow[] = SAMPLE_COUNTERS;
  columns: DataTableColumn[] = [];
  deleteError = '';

  counterTypeLabel(row: Record<string, unknown>): string {
    return COUNTER_TYPE_LABEL[row['counterType'] as CounterType] ?? '';
  }

  @ViewChild('typeCell', { static: true }) typeCell!: TemplateRef<unknown>;
  @ViewChild('statusCell', { static: true }) statusCell!: TemplateRef<unknown>;
  @ViewChild('actionsCell', { static: true }) actionsCell!: TemplateRef<unknown>;

  constructor(private dialog: MatDialog, private confirm: AppConfirmDialogService) {}

  ngOnInit(): void {
    this.columns = [
      { key: 'name', label: 'Counter' },
      { key: 'description', label: 'Description' },
      { key: 'counterType', label: 'Counter Type', template: this.typeCell },
      { key: 'status', label: 'Status', template: this.statusCell },
      { key: 'actions', label: 'Actions', align: 'right', template: this.actionsCell },
    ];
  }

  newCounter(): void {
    this.dialog.open(CounterFormComponent, { data: { isEdit: false }, panelClass: 'facets-admin-dialog', autoFocus: false });
  }

  editCounter(row: CounterRow): void {
    this.dialog.open(CounterFormComponent, { data: { isEdit: true, counter: row }, panelClass: 'facets-admin-dialog', autoFocus: false });
  }

  /** A locked counter can only be unlocked (never locked from the UI) — the
   *  confirm names the current holder, matching the live behaviour. */
  unlockCounter(row: CounterRow): void {
    this.confirm
      .confirm({
        title: 'Unlock counter',
        message: `The counter is in use by ${row.userName ?? 'another user'}. Are you sure you want to unlock it?`,
        confirmLabel: 'Unlock',
        cancelLabel: 'Cancel',
      })
      .subscribe((ok) => {
        if (ok) {
          row.isLocked = false;
          row.userName = null;
          // Container calls RegistrationCounterService.unlock(id).
        }
      });
  }

  deleteCounter(row: CounterRow): void {
    this.confirm
      .confirm({
        title: 'Delete counter',
        message: `This will permanently delete ${row.name}. A counter can't be deleted while it's in use or has registrations.`,
        confirmLabel: 'Delete',
        cancelLabel: 'Cancel',
      })
      .subscribe((ok) => {
        if (!ok) {
          return;
        }
        // Container calls RegistrationCounterService.delete(); surface a backend rejection here.
        this.counters = this.counters.filter((c) => c.id !== row.id);
      });
  }
}
