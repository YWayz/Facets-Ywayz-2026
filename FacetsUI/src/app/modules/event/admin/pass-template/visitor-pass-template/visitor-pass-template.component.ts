import { Component, Inject } from '@angular/core';
import { Router } from '@angular/router';
import { ADMIN_BASE } from 'src/app/modules/admin-shell/admin-base.token';
import { PassTemplateShellComponent } from '../pass-template-shell/pass-template-shell.component';
import { PassTemplateValuePanelComponent } from '../pass-template-value-panel/pass-template-value-panel.component';
import { PassTemplateCanvasAreaComponent } from '../pass-template-canvas-area/pass-template-canvas-area.component';
import { PassField, TemplateSize } from '../pass-template.data';

/**
 * Visitor pass template — composes the redesigned chrome (shell + value panel +
 * canvas area) around the visitor fabric.js canvas. This component is chrome
 * only: it does NOT import fabric or reimplement any canvas logic. At
 * integration the existing PassTemplateService + fabric editor (unchanged) is
 * wired to the canvas ids (canvasVisitor / canvasVisitorPreview) and to the
 * drag/drop/save/remove hooks forwarded below — keeping fabric out of the chrome
 * bundle so the route stays lazy.
 */
@Component({
  selector: 'facets-admin-visitor-pass-template',
  templateUrl: './visitor-pass-template.component.html',
  styleUrls: ['./visitor-pass-template.component.scss'],
  standalone: true,
  imports: [PassTemplateShellComponent, PassTemplateValuePanelComponent, PassTemplateCanvasAreaComponent],
})
export class AdminVisitorPassTemplateComponent {
  size: TemplateSize = 'A6';
  eventName = 'FACETS Sri Lanka 2026';
  // Placed fields come from the existing canvas state at integration.
  placedIds: string[] = ['eventName', 'profileImage', 'qrCode', 'firstName'];

  constructor(private router: Router, @Inject(ADMIN_BASE) public base: string) {}

  onTab(tab: 'visitor' | 'member'): void {
    if (tab === 'member') {
      this.router.navigate([this.base, 'event', 'configuration', 'event-pass', 'member']);
    }
  }

  onSize(size: TemplateSize): void {
    this.size = size;
    // Existing canvas logic re-scales for A6/A7 (unchanged).
  }

  onFieldDrag(_payload: { field: PassField; event: DragEvent }): void {
    // Delegated to the existing canvas drag logic.
  }

  onCanvasDrop(_event: DragEvent): void {
    // Delegated to the existing fabric drop handler.
  }

  onCanvasDragOver(event: DragEvent): void {
    event.preventDefault();
  }

  onRemove(): void {
    // Existing canvas removeObjectFront() (unchanged).
  }

  onSave(): void {
    // Existing PassTemplateService save (unchanged).
  }

  onDiscard(): void {
    this.router.navigate([this.base, 'event']);
  }

  onBack(): void {
    this.router.navigate([this.base, 'event']);
  }
}
