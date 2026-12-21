import { Component, Input } from '@angular/core';

export type AppStepperState = 'done' | 'active' | 'upcoming';

@Component({
  selector: 'app-stepper',
  templateUrl: './app-stepper.component.html',
  styleUrls: ['./app-stepper.component.scss'],
})
export class AppStepperComponent {
  @Input() steps: string[] = [];
  /** Zero-based index of the current step. */
  @Input() currentStep = 0;

  stepState(index: number): AppStepperState {
    if (index < this.currentStep) {
      return 'done';
    }
    if (index === this.currentStep) {
      return 'active';
    }
    return 'upcoming';
  }
}
