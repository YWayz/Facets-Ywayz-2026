import { Component } from '@angular/core';
import { SharedModule } from 'src/app/shared/shared.module';
import {
  SAMPLE_TM_ID_ATTACHMENTS,
  SAMPLE_TM_OTHER_ATTACHMENTS,
  TmAttachment,
} from '../team-member-admin.data';

/**
 * Attachments tab — ID + other documents, each opens in the lightbox. Uploads
 * reuse the existing capture flow. Container wires
 * TeamMemberService.getTeamMemberDocuments() + uploadDocument().
 */
@Component({
  selector: 'facets-admin-team-member-attachment',
  templateUrl: './team-member-attachment.component.html',
  styleUrls: ['./team-member-attachment.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class AdminTeamMemberAttachmentComponent {
  idAttachments: TmAttachment[] = SAMPLE_TM_ID_ATTACHMENTS;
  otherAttachments: TmAttachment[] = SAMPLE_TM_OTHER_ATTACHMENTS;

  upload(_section: 'id' | 'other'): void {}
}
