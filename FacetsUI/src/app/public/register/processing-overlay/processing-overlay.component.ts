import { Component, EventEmitter, Input, OnDestroy, Output } from '@angular/core';
import { SharedModule } from 'src/app/shared/shared.module';

@Component({
  selector: 'facets-processing-overlay',
  templateUrl: './processing-overlay.component.html',
  styleUrls: ['./processing-overlay.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class ProcessingOverlayComponent implements OnDestroy {
  label = 'Processing payment…';

  private timers: ReturnType<typeof setTimeout>[] = [];

  @Input()
  set visible(value: boolean) {
    this._visible = value;
    if (value) {
      this.runSequence();
    } else {
      this.clearTimers();
    }
  }
  get visible(): boolean {
    return this._visible;
  }
  private _visible = false;

  @Output() complete = new EventEmitter<void>();

  private runSequence(): void {
    this.clearTimers();
    this.label = 'Processing payment…';
    this.timers.push(setTimeout(() => (this.label = 'Verifying details…'), 1200));
    this.timers.push(
      setTimeout(() => {
        this._visible = false;
        this.complete.emit();
      }, 2400)
    );
  }

  private clearTimers(): void {
    this.timers.forEach((t) => clearTimeout(t));
    this.timers = [];
  }

  ngOnDestroy(): void {
    this.clearTimers();
  }
}
