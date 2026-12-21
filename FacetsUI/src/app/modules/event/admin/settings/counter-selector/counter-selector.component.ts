import { Component, Inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { SharedModule } from 'src/app/shared/shared.module';
import { COUNTER_TYPE_LABEL, SelectableCounter, SAMPLE_SELECTABLE_COUNTERS } from '../settings-admin.data';

export interface CounterSelectorData {
  counters: SelectableCounter[];
}

/**
 * Claim-a-counter modal shown when a staff member starts a live registration
 * session (payment mode PayAtPassGeneration or online Pay Later, and no counter
 * assigned). Redesigned as a card picker (per decision): the offered counters are
 * PaymentOnly + RegistrationAndPayment, unlocked. It cannot be dismissed without
 * choosing (opened with disableClose); it returns the selected counter via
 * MatDialogRef and the container performs the assignment + navigation.
 */
@Component({
  selector: 'facets-counter-selector',
  templateUrl: './counter-selector.component.html',
  styleUrls: ['./counter-selector.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class CounterSelectorComponent {
  readonly counters: SelectableCounter[];
  readonly typeLabel = COUNTER_TYPE_LABEL;
  selectedId: string | null = null;

  constructor(
    private dialogRef: MatDialogRef<CounterSelectorComponent, SelectableCounter>,
    @Inject(MAT_DIALOG_DATA) public data: CounterSelectorData
  ) {
    this.counters = data?.counters?.length ? data.counters : SAMPLE_SELECTABLE_COUNTERS;
  }

  select(counter: SelectableCounter): void {
    this.selectedId = counter.id;
  }

  begin(): void {
    const chosen = this.counters.find((c) => c.id === this.selectedId);
    if (chosen) {
      this.dialogRef.close(chosen);
    }
  }
}
