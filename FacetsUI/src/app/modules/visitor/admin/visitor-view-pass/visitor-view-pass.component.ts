import { Component } from '@angular/core';
import { SharedModule } from 'src/app/shared/shared.module';
import { PassSchedule, SAMPLE_PASSES } from '../visitor-admin.data';

/**
 * Pass tab — the visitor's pass registration(s) + attendance schedules with
 * invoiced amounts. Container wires VisitorRegistrationService
 * .getVisitorPassRegistration() + InvoiceService.getInvoicesByRegistration().
 */
@Component({
  selector: 'facets-admin-visitor-view-pass',
  templateUrl: './visitor-view-pass.component.html',
  styleUrls: ['./visitor-view-pass.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class AdminVisitorViewPassComponent {
  passes: PassSchedule[] = SAMPLE_PASSES;
}
