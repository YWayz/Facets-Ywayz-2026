import { Component, EventEmitter, Input, Output } from '@angular/core';
import { SharedModule } from 'src/app/shared/shared.module';
import { PassField, passFields } from '../pass-template.data';

/**
 * The draggable field palette (redesign of pass-template-value). Presentational
 * chrome only: it lists the fields and forwards native dragstart events; the
 * fabric.js canvas receives the drop and creates the object — that logic is
 * untouched and lives in the existing pass-template component.
 */
@Component({
  selector: 'facets-pass-template-value-panel',
  templateUrl: './pass-template-value-panel.component.html',
  styleUrls: ['./pass-template-value-panel.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class PassTemplateValuePanelComponent {
  @Input() memberType: 'visitor' | 'teamMember' = 'visitor';
  /** Field ids already placed on the canvas — shown muted with a "placed" badge. */
  @Input() placedIds: string[] = [];

  @Output() fieldDragStart = new EventEmitter<{ field: PassField; event: DragEvent }>();

  get fields(): PassField[] {
    return passFields(this.memberType);
  }

  isPlaced(field: PassField): boolean {
    return this.placedIds.includes(field.id);
  }

  onDragStart(field: PassField, event: DragEvent): void {
    // Forward to the container, which delegates to the existing canvas drag logic.
    this.fieldDragStart.emit({ field, event });
  }
}
