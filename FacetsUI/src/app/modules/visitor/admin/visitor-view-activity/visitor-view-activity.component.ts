import { Component } from '@angular/core';
import { SharedModule } from 'src/app/shared/shared.module';
import { ActivityType, SAMPLE_ACTIVITIES, VisitorActivity } from '../visitor-admin.data';

/**
 * Activity tab — the visitor audit log as a timeline. Container wires
 * VisitorsService.getVisitorActivities() with the same pagination params.
 */
@Component({
  selector: 'facets-admin-visitor-view-activity',
  templateUrl: './visitor-view-activity.component.html',
  styleUrls: ['./visitor-view-activity.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class AdminVisitorViewActivityComponent {
  activities: VisitorActivity[] = SAMPLE_ACTIVITIES;

  dotClass(type: ActivityType): string {
    const map: Record<ActivityType, string> = {
      registration: 'timeline__dot--success',
      pass: 'timeline__dot--info',
      cancellation: 'timeline__dot--error',
      blacklist: 'timeline__dot--error',
      'blacklist-removal': 'timeline__dot--muted',
    };
    return map[type];
  }
}
