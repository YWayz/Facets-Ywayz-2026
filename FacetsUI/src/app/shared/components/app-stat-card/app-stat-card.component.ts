import { Component, Input } from '@angular/core';

export type AppStatCardColor = 'green' | 'amber' | 'red' | 'gold' | 'blue';
export type AppStatCardDeltaType = 'up' | 'down' | 'warn' | 'neutral';

@Component({
  selector: 'app-stat-card',
  templateUrl: './app-stat-card.component.html',
  styleUrls: ['./app-stat-card.component.scss'],
})
export class AppStatCardComponent {
  /** Left accent bar colour. Unset falls back to a neutral border tint. */
  @Input() color?: AppStatCardColor;
  @Input() label = '';
  @Input() value = '';
  @Input() delta?: string;
  @Input() deltaType: AppStatCardDeltaType = 'neutral';
}
