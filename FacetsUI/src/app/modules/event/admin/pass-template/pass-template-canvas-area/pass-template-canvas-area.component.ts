import { Component, EventEmitter, Input, Output } from '@angular/core';
import { SharedModule } from 'src/app/shared/shared.module';

/**
 * Dark container chrome around the fabric.js canvases. The <canvas> elements
 * themselves are rendered verbatim with the ids the existing fabric logic looks
 * up (canvasVisitor / canvasVisitorPreview etc.) — nothing about the canvas,
 * fabric init, drop handling or rendering is reimplemented here. Drop/dragover
 * are forwarded so the container can hand them to the existing canvas logic.
 */
@Component({
  selector: 'facets-pass-template-canvas-area',
  templateUrl: './pass-template-canvas-area.component.html',
  styleUrls: ['./pass-template-canvas-area.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class PassTemplateCanvasAreaComponent {
  @Input() editCanvasId = 'canvasVisitor';
  @Input() previewCanvasId = 'canvasVisitorPreview';

  @Output() canvasDrop = new EventEmitter<DragEvent>();
  @Output() canvasDragOver = new EventEmitter<DragEvent>();

  @Output() removeSelected = new EventEmitter<void>();

  onDrop(event: DragEvent): void {
    this.canvasDrop.emit(event);
  }

  onDragOver(event: DragEvent): void {
    this.canvasDragOver.emit(event);
  }
}
