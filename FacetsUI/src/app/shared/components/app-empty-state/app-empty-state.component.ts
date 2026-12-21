import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-empty-state',
  templateUrl: './app-empty-state.component.html',
  styleUrls: ['./app-empty-state.component.scss'],
})
export class AppEmptyStateComponent {
  @Input() message = '';
  @Input() subMessage?: string;
}
