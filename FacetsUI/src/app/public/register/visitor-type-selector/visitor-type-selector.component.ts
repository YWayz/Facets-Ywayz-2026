import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SharedModule } from 'src/app/shared/shared.module';
import { AppBadgeVariant } from 'src/app/shared/components/app-badge/app-badge.component';
import { VisitorType } from '../models/registration.models';

const VARIANT_COLOR: Record<AppBadgeVariant, string> = {
  info: 'var(--color-info)',
  success: 'var(--color-success)',
  error: 'var(--color-error)',
  gold: 'var(--color-gold)',
  warning: 'var(--color-warning)',
  muted: 'var(--color-muted)',
};

@Component({
  selector: 'facets-visitor-type-selector',
  templateUrl: './visitor-type-selector.component.html',
  styleUrls: ['./visitor-type-selector.component.scss'],
  standalone: true,
  imports: [SharedModule, FormsModule],
})
export class VisitorTypeSelectorComponent {
  @Input() types: VisitorType[] = [];
  @Input() selectedTypeId: string | null = null;
  @Input() inviteCode = '';

  @Output() typeSelected = new EventEmitter<VisitorType>();
  @Output() inviteCodeChange = new EventEmitter<string>();
  @Output() continue = new EventEmitter<void>();

  select(type: VisitorType): void {
    this.selectedTypeId = type.id;
    this.typeSelected.emit(type);
  }

  onInviteCodeInput(value: string): void {
    this.inviteCode = value;
    this.inviteCodeChange.emit(value);
  }

  variantColor(variant: AppBadgeVariant): string {
    return VARIANT_COLOR[variant];
  }

  get selectedType(): VisitorType | undefined {
    return this.types.find((t) => t.id === this.selectedTypeId);
  }

  get canContinue(): boolean {
    const sel = this.selectedType;
    if (!sel) {
      return false;
    }
    return sel.requiresInviteCode ? this.inviteCode.trim().length > 0 : true;
  }
}
