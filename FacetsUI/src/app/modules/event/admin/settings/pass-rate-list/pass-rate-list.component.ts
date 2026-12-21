import { Component, OnInit, TemplateRef, ViewChild } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { SharedModule } from 'src/app/shared/shared.module';
import { DataTableColumn } from 'src/app/shared/components/app-data-table/app-data-table.component';
import { PassRateFormComponent } from '../pass-rate-form/pass-rate-form.component';
import { PassRateRow, SAMPLE_PASS_RATES } from '../settings-admin.data';

@Component({
  selector: 'facets-pass-rate-list',
  templateUrl: './pass-rate-list.component.html',
  styleUrls: ['./pass-rate-list.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class PassRateListComponent implements OnInit {
  rates: PassRateRow[] = SAMPLE_PASS_RATES;
  columns: DataTableColumn[] = [];

  // Registration window (from the event) that bounds the early-discount date.
  private readonly regStart = '2026-06-01';
  private readonly regEnd = '2026-07-26';

  @ViewChild('chargeCell', { static: true }) chargeCell!: TemplateRef<unknown>;
  @ViewChild('typeCell', { static: true }) typeCell!: TemplateRef<unknown>;
  @ViewChild('rateCell', { static: true }) rateCell!: TemplateRef<unknown>;
  @ViewChild('discountCell', { static: true }) discountCell!: TemplateRef<unknown>;
  @ViewChild('actionsCell', { static: true }) actionsCell!: TemplateRef<unknown>;

  constructor(private dialog: MatDialog) {}

  ngOnInit(): void {
    this.columns = [
      { key: 'passCategoryName', label: 'Pass Category' },
      { key: 'chargeable', label: 'Chargeable', align: 'center', template: this.chargeCell },
      { key: 'rateType', label: 'Rate Type', template: this.typeCell },
      { key: 'rate', label: 'Standard Rate', align: 'right', template: this.rateCell },
      { key: 'discount', label: 'Discount Rate', align: 'right', template: this.discountCell },
      { key: 'actions', label: 'Actions', align: 'right', template: this.actionsCell },
    ];
  }

  hasDiscount(row: PassRateRow): boolean {
    return (
      row.applyEarlyRegistrationDiscountedRate ||
      row.applyOnlineRegistrationDiscountedRate ||
      row.applyEntireEventDiscountedRate
    );
  }

  /** On → open the rate form (as the live list does); off → set non-chargeable directly. */
  onChargeableToggle(row: PassRateRow, on: boolean): void {
    if (on) {
      this.openForm(row);
    } else {
      row.isChargeable = false;
      // Container calls PassCategorySettingsService.updateIsChargeableStatus(false).
    }
  }

  editRates(row: PassRateRow): void {
    this.openForm(row);
  }

  private openForm(row: PassRateRow): void {
    this.dialog.open(PassRateFormComponent, {
      data: {
        categoryName: row.passCategoryName,
        isChargeable: row.isChargeable,
        rate: row,
        regStart: this.regStart,
        regEnd: this.regEnd,
      },
      panelClass: 'facets-admin-dialog',
      autoFocus: false,
    });
  }
}
