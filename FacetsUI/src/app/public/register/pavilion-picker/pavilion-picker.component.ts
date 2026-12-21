import { Component, EventEmitter, Input, Output } from '@angular/core';
import { SharedModule } from 'src/app/shared/shared.module';
import { PavilionOption, PavilionSessionOption } from '../models/registration.models';

/**
 * Optional pavilion sessions, shown on the payment step when the event has pavilions open to the chosen pass type
 * (the old online form had a pavilion step). Only sessions on the days being registered are listed.
 */
@Component({
  selector: 'facets-pavilion-picker',
  templateUrl: './pavilion-picker.component.html',
  styleUrls: ['./pavilion-picker.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class PavilionPickerComponent {
  @Input() options: PavilionOption[] = [];
  /** The days being registered (event-date ids). Empty = every day. */
  @Input() dayIds: string[] = [];
  @Input() selected: string[] = [];
  /** What the chosen sessions add to the total, from the server's quote. */
  @Input() amountText = '';
  @Input() disabled = false;
  @Output() selectedChange = new EventEmitter<string[]>();

  /** Sri Lanka time, whatever the visitor's own time zone is. */
  readonly tz = '+0530';

  sessionsOf(option: PavilionOption): PavilionSessionOption[] {
    return option.sessions.filter((s) => this.dayIds.length === 0 || this.dayIds.includes(s.eventDateId));
  }

  get visibleOptions(): PavilionOption[] {
    return this.options.filter((o) => this.sessionsOf(o).length > 0);
  }

  isSelected(id: string): boolean {
    return this.selected.includes(id);
  }

  toggle(id: string): void {
    if (this.disabled) {
      return;
    }
    this.selectedChange.emit(this.isSelected(id) ? this.selected.filter((x) => x !== id) : [...this.selected, id]);
  }
}
