import { Component, Input, Inject } from '@angular/core';
import { Router } from '@angular/router';
import { ADMIN_BASE } from 'src/app/modules/admin-shell/admin-base.token';
import { SharedModule } from 'src/app/shared/shared.module';

/**
 * Team-member printable pass — CHROME ONLY (same rule as Phase 6 Batch 5). This
 * component redesigns the print page shell, toolbar and print button; it does
 * NOT import fabric, generate the QR, loadFromJSON, or touch any canvas logic.
 * The <canvas> is rendered by id for the existing fabric renderer to attach to,
 * and the pass template still comes from TeamMemberPassService.getTemplate().
 * A print route — no admin sidebar, minimal header only.
 */
@Component({
  selector: 'facets-admin-team-member-pass-generation',
  templateUrl: './team-member-pass-generation.component.html',
  styleUrls: ['./team-member-pass-generation.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class AdminTeamMemberPassGenerationComponent {
  /** Canvas id the existing fabric renderer attaches to (aligned at integration). */
  @Input() canvasId = 'teamMemberPassCanvas';

  constructor(private router: Router, @Inject(ADMIN_BASE) public base: string) {}

  print(): void {
    window.print();
  }

  back(): void {
    this.router.navigate([this.base, 'team-member']);
  }
}
