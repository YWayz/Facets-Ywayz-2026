import { Component, Inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { SharedModule } from 'src/app/shared/shared.module';
import { PavilionRateRow, SAMPLE_PAVILION_RATES } from '../settings-admin.data';

export interface PavilionRatesData {
  pavilionName: string;
}

/**
 * Set per-Visitor-category pavilion rates. Deliberately NOT the pass-rate model —
 * it's a single LKR amount per Visitor pass category, saved in bulk (team-member
 * categories are excluded upstream, matching the live pavilion-rates grid).
 */
@Component({
  selector: 'facets-pavilion-rates',
  templateUrl: './pavilion-rates.component.html',
  styleUrls: ['./pavilion-rates.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class PavilionRatesComponent {
  rates: PavilionRateRow[] = SAMPLE_PAVILION_RATES.map((r) => ({ ...r }));

  constructor(
    private dialogRef: MatDialogRef<PavilionRatesComponent, boolean>,
    @Inject(MAT_DIALOG_DATA) public data: PavilionRatesData
  ) {}

  save(): void {
    // Container maps to update-pass-category-pavilion-rate items and PUTs them.
    this.dialogRef.close(true);
  }

  cancel(): void {
    this.dialogRef.close(false);
  }
}
