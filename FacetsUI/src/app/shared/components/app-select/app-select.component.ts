import { Component, ElementRef, ViewChild, forwardRef, Input } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

export interface AppSelectOption {
  label: string;
  value: any;
}

@Component({
  selector: 'app-select',
  templateUrl: './app-select.component.html',
  styleUrls: ['./app-select.component.scss'],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => AppSelectComponent),
      multi: true,
    },
  ],
})
export class AppSelectComponent implements ControlValueAccessor {
  @Input() options: AppSelectOption[] = [];
  @Input() placeholder = '';
  /** When true, the control holds an array of values and mat-select renders checkboxes. */
  @Input() multiple = false;
  /** Adds a search box to the open list (use for long lists such as countries). */
  @Input() searchable = false;
  /** Accessible name for the control (app-field labels are visual only). */
  @Input() ariaLabel = "";

  @ViewChild("searchInput") private searchInput?: ElementRef<HTMLInputElement>;

  query = "";

  get filteredOptions(): AppSelectOption[] {
    const q = this.query.trim().toLowerCase();
    return q ? this.options.filter((o) => o.label.toLowerCase().includes(q)) : this.options;
  }

  onOpenedChange(opened: boolean): void {
    if (opened) {
      // Focus the search box so the visitor can start typing straight away.
      setTimeout(() => this.searchInput?.nativeElement.focus());
    } else {
      this.query = "";
      this.onTouched();
    }
  }

  touch(): void {
    this.onTouched();
  }

  value: any = null;
  disabled = false;

  private onChange: (value: any) => void = () => {};
  private onTouched: () => void = () => {};

  // --- ControlValueAccessor (makes [(ngModel)] / [formControl] work) ---
  writeValue(value: any): void {
    this.value = value;
  }
  registerOnChange(fn: (value: any) => void): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
  setDisabledState(isDisabled: boolean): void {
    this.disabled = isDisabled;
  }

  handleSelection(value: any): void {
    this.value = value;
    this.onChange(value);
    this.onTouched();
  }
}
