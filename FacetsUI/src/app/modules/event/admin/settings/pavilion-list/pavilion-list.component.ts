import { Component, OnInit, TemplateRef, ViewChild } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { SharedModule } from 'src/app/shared/shared.module';
import { DataTableColumn } from 'src/app/shared/components/app-data-table/app-data-table.component';
import { AppConfirmDialogService } from 'src/app/shared/components/app-confirm-dialog/app-confirm-dialog.service';
import { PavilionFormComponent } from '../pavilion-form/pavilion-form.component';
import { PavilionRatesComponent } from '../pavilion-rates/pavilion-rates.component';
import { PavilionRow, SAMPLE_PAVILIONS } from '../settings-admin.data';

@Component({
  selector: 'facets-pavilion-list',
  templateUrl: './pavilion-list.component.html',
  styleUrls: ['./pavilion-list.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class PavilionListComponent implements OnInit {
  pavilions: PavilionRow[] = SAMPLE_PAVILIONS;
  columns: DataTableColumn[] = [];
  deleteError = '';

  private readonly eventDates = [
    { id: 'd1', label: '25 Jul', iso: '2026-07-25' },
    { id: 'd2', label: '26 Jul', iso: '2026-07-26' },
  ];

  @ViewChild('sessionsCell', { static: true }) sessionsCell!: TemplateRef<unknown>;
  @ViewChild('statusCell', { static: true }) statusCell!: TemplateRef<unknown>;
  @ViewChild('rateCell', { static: true }) rateCell!: TemplateRef<unknown>;
  @ViewChild('actionsCell', { static: true }) actionsCell!: TemplateRef<unknown>;

  constructor(private dialog: MatDialog, private confirm: AppConfirmDialogService) {}

  ngOnInit(): void {
    this.columns = [
      { key: 'name', label: 'Pavilion Name' },
      { key: 'numberOfSession', label: 'Sessions', align: 'center', template: this.sessionsCell },
      { key: 'status', label: 'Active / Inactive', align: 'center', template: this.statusCell },
      { key: 'rate', label: 'Pavilion Rate', template: this.rateCell },
      { key: 'actions', label: 'Actions', align: 'right', template: this.actionsCell },
    ];
  }

  newPavilion(): void {
    this.dialog.open(PavilionFormComponent, {
      data: { isEdit: false, eventDates: this.eventDates },
      panelClass: 'facets-admin-dialog',
      autoFocus: false,
    });
  }

  editPavilion(row: PavilionRow): void {
    this.dialog.open(PavilionFormComponent, {
      data: { isEdit: true, pavilion: row, eventDates: this.eventDates },
      panelClass: 'facets-admin-dialog',
      autoFocus: false,
    });
  }

  setRates(row: PavilionRow): void {
    this.dialog.open(PavilionRatesComponent, {
      data: { pavilionName: row.name },
      panelClass: 'facets-admin-dialog',
      autoFocus: false,
    });
  }

  /** Status change is confirmed before applying (matches the live toggle). */
  onStatusToggle(row: PavilionRow, active: boolean): void {
    this.confirm
      .confirm({
        title: 'Update pavilion status',
        message: `Set ${row.name} to ${active ? 'Active' : 'Inactive'}?`,
        confirmLabel: 'Update',
        cancelLabel: 'Cancel',
      })
      .subscribe((ok) => {
        this.pavilions = this.pavilions.map((p) =>
          p.id === row.id ? { ...p, status: ok ? (active ? 'Active' : 'Inactive') : p.status } : p
        );
      });
  }

  deletePavilion(row: PavilionRow): void {
    this.confirm
      .confirm({
        title: 'Delete pavilion',
        message: `This will permanently delete ${row.name} and its sessions.`,
        confirmLabel: 'Delete',
        cancelLabel: 'Cancel',
      })
      .subscribe((ok) => {
        if (!ok) {
          return;
        }
        this.pavilions = this.pavilions.filter((p) => p.id !== row.id);
      });
  }
}
