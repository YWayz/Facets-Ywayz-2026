import { Component, Inject } from '@angular/core';
import { Router } from '@angular/router';
import { ADMIN_BASE } from 'src/app/modules/admin-shell/admin-base.token';
import { PassTemplateShellComponent } from '../pass-template-shell/pass-template-shell.component';
import { PassTemplateValuePanelComponent } from '../pass-template-value-panel/pass-template-value-panel.component';
import { PassTemplateCanvasAreaComponent } from '../pass-template-canvas-area/pass-template-canvas-area.component';
import { PassField, TemplateSize } from '../pass-template.data';

/**
 * Team-member pass template — identical chrome to the visitor variant, wired to
 * the member fabric.js canvas + member template endpoint at integration. Chrome
 * only; no fabric import, no canvas logic. (Member fields exclude Pass Rate /
 * Country — see passFields('teamMember').)
 */
@Component({
  selector: 'facets-admin-member-pass-template',
  templateUrl: './member-pass-template.component.html',
  styleUrls: ['./member-pass-template.component.scss'],
  standalone: true,
  imports: [PassTemplateShellComponent, PassTemplateValuePanelComponent, PassTemplateCanvasAreaComponent],
})
export class AdminMemberPassTemplateComponent {
  size: TemplateSize = 'A6';
  eventName = 'FACETS Sri Lanka 2026';
  placedIds: string[] = ['eventName', 'profileImage', 'fullName'];

  constructor(private router: Router, @Inject(ADMIN_BASE) public base: string) {}

  onTab(tab: 'visitor' | 'member'): void {
    if (tab === 'visitor') {
      this.router.navigate([this.base, 'event', 'configuration', 'event-pass', 'visitor']);
    }
  }

  onSize(size: TemplateSize): void {
    this.size = size;
  }

  onFieldDrag(_payload: { field: PassField; event: DragEvent }): void {}

  onCanvasDrop(_event: DragEvent): void {}

  onCanvasDragOver(event: DragEvent): void {
    event.preventDefault();
  }

  onRemove(): void {}

  onSave(): void {}

  onDiscard(): void {
    this.router.navigate([this.base, 'event']);
  }

  onBack(): void {
    this.router.navigate([this.base, 'event']);
  }
}
