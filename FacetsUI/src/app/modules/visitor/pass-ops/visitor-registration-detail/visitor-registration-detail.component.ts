import { Component, EventEmitter, Input, Output } from '@angular/core';
import { SharedModule } from 'src/app/shared/shared.module';
import { VisitorRegistrationDetail } from '../pass-ops.models';

@Component({
  selector: 'facets-visitor-registration-detail',
  templateUrl: './visitor-registration-detail.component.html',
  styleUrls: ['./visitor-registration-detail.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class VisitorRegistrationDetailComponent {
  @Input() detail!: VisitorRegistrationDetail;

  @Output() back = new EventEmitter<void>();
  @Output() generatePass = new EventEmitter<void>();
  @Output() blacklist = new EventEmitter<void>();
  /** Emits an attachment URL to open full-screen. */
  @Output() viewImage = new EventEmitter<string>();
}
