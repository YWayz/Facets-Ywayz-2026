import { AfterViewInit, Component, ElementRef, HostBinding, Input, inject } from '@angular/core';

let nextFieldId = 0;

@Component({
  selector: 'app-field',
  templateUrl: './app-field.component.html',
  styleUrls: ['./app-field.component.scss'],
})
export class AppFieldComponent implements AfterViewInit {
  @Input() label?: string;
  @Input() hint?: string;
  @Input() error?: string;
  @Input() invalid = false;

  readonly labelId = `app-field-label-${nextFieldId++}`;

  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Stamps a class on the host so projected controls can react via :host-context(.field--invalid). */
  @HostBinding('class.field--invalid')
  get isInvalid(): boolean {
    return this.invalid;
  }

  /**
   * The label is a visual caption next to the control, so give the projected control its name from it
   * (screen readers otherwise announce an unnamed "edit text"/"combobox").
   */
  ngAfterViewInit(): void {
    if (!this.label) {
      return;
    }
    // The projected control (and an app-select's inner mat-select) may be created just after this view.
    setTimeout(() => {
      const control = this.host.nativeElement.querySelector<HTMLElement>(
        'input:not([type=hidden]):not([type=checkbox]), textarea, select, mat-select'
      );
      if (control && !control.getAttribute('aria-label') && !control.getAttribute('aria-labelledby')) {
        control.setAttribute('aria-labelledby', this.labelId);
      }
    });
  }
}
