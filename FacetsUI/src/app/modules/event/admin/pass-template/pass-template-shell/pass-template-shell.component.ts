import { Component, EventEmitter, Input, Output } from '@angular/core';
import { SharedModule } from 'src/app/shared/shared.module';
import { AppTabBarItem } from 'src/app/shared/components/app-tab-bar/app-tab-bar.component';
import { SIZE_OPTIONS, TemplateSize } from '../pass-template.data';

/**
 * Chrome-only shell for the pass-template customiser: page header, Visitor/Member
 * tab switch, and the canvas toolbar (size selector + Save / Discard). It owns no
 * canvas logic — the fabric.js editor is projected into the body via <ng-content>
 * and driven entirely by the existing pass-template component/service.
 */
@Component({
  selector: 'facets-pass-template-shell',
  templateUrl: './pass-template-shell.component.html',
  styleUrls: ['./pass-template-shell.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class PassTemplateShellComponent {
  @Input() activeTab: 'visitor' | 'member' = 'visitor';
  @Input() size: TemplateSize = 'A6';
  @Input() eventName = '';

  @Output() tabChange = new EventEmitter<'visitor' | 'member'>();
  @Output() sizeChange = new EventEmitter<TemplateSize>();
  @Output() save = new EventEmitter<void>();
  @Output() discard = new EventEmitter<void>();
  @Output() back = new EventEmitter<void>();

  readonly sizeOptions = SIZE_OPTIONS;
  readonly tabs: AppTabBarItem[] = [
    { label: 'Visitor Pass', value: 'visitor' },
    { label: 'Member Pass', value: 'member' },
  ];

  onTab(value: string): void {
    this.tabChange.emit(value as 'visitor' | 'member');
  }

  onSize(value: TemplateSize): void {
    this.sizeChange.emit(value);
  }
}
