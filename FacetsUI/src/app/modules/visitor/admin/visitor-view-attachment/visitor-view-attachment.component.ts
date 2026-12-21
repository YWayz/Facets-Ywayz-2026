import { Component } from '@angular/core';
import { SharedModule } from 'src/app/shared/shared.module';
import {
  SAMPLE_ID_ATTACHMENTS,
  SAMPLE_OTHER_ATTACHMENTS,
  VisitorAttachment,
} from '../visitor-admin.data';

/**
 * Attachments tab — ID documents + other attachments. Each image opens in the
 * lightbox. Uploads reuse the existing facets-attachment-nic-passport /
 * facets-attachment-other capture components (the trigger buttons are wrapped in
 * the new layout; the capture components themselves are not replaced). Container
 * wires VisitorsService.getVisitorDocuments() + uploadDocument().
 */
@Component({
  selector: 'facets-admin-visitor-view-attachment',
  templateUrl: './visitor-view-attachment.component.html',
  styleUrls: ['./visitor-view-attachment.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class AdminVisitorViewAttachmentComponent {
  idAttachments: VisitorAttachment[] = SAMPLE_ID_ATTACHMENTS;
  otherAttachments: VisitorAttachment[] = SAMPLE_OTHER_ATTACHMENTS;

  upload(_section: 'id' | 'other'): void {
    // Opens the existing capture flow (facets-attachment-nic-passport / -other).
  }
}
