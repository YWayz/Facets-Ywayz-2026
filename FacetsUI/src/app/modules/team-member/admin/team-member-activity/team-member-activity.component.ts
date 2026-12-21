import { Component } from '@angular/core';
import { SharedModule } from 'src/app/shared/shared.module';
import { SAMPLE_TM_ACTIVITIES, TmActivity, TmActivityType } from '../team-member-admin.data';

/**
 * Activities tab — team-member audit log timeline. Container wires
 * TeamMemberService.getTeamMemberActivities(id, eventId, params).
 */
@Component({
  selector: 'facets-admin-team-member-activity',
  templateUrl: './team-member-activity.component.html',
  styleUrls: ['./team-member-activity.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class AdminTeamMemberActivityComponent {
  activities: TmActivity[] = SAMPLE_TM_ACTIVITIES;

  dotClass(type: TmActivityType): string {
    const map: Record<TmActivityType, string> = {
      registration: 'timeline__dot--success',
      cancellation: 'timeline__dot--error',
      pass: 'timeline__dot--info',
    };
    return map[type];
  }
}
