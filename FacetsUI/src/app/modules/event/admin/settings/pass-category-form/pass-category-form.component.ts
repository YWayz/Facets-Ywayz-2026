import { Component, Inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { SharedModule } from 'src/app/shared/shared.module';
import { PassCategoryRow } from '../settings-admin.data';

export interface PassCategoryFormData {
  isEdit: boolean;
  category?: PassCategoryRow;
}

/**
 * Create / edit a pass category. Matches the live dialog:
 * - Pass Type (Custom_Visitor / TeamMember) is chosen only on CREATE — fixed after.
 * - isDefault (auto-created) categories hide name/description/type; only the
 *   colour is editable.
 */
@Component({
  selector: 'facets-pass-category-form',
  templateUrl: './pass-category-form.component.html',
  styleUrls: ['./pass-category-form.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class PassCategoryFormComponent {
  name = '';
  description = '';
  passCategoryType: 'Custom_Visitor' | 'TeamMember' = 'Custom_Visitor';
  color = '#FFFFFF';
  submitted = false;

  readonly isEdit: boolean;
  readonly isDefault: boolean;

  constructor(
    private dialogRef: MatDialogRef<PassCategoryFormComponent, boolean>,
    @Inject(MAT_DIALOG_DATA) public data: PassCategoryFormData
  ) {
    this.isEdit = data.isEdit;
    this.isDefault = data.category?.isDefault ?? false;
    if (data.category) {
      this.name = data.category.name;
      this.description = data.category.description;
      this.color = data.category.color;
      this.passCategoryType = data.category.passTypeName === 'Team Member' ? 'TeamMember' : 'Custom_Visitor';
    }
  }

  get title(): string {
    return this.isEdit ? 'Edit Pass Category' : 'New Pass Category';
  }

  get nameInvalid(): boolean {
    return this.submitted && !this.isDefault && !this.name.trim();
  }

  save(): void {
    this.submitted = true;
    if (this.nameInvalid) {
      return;
    }
    // Container calls PassCategoryService.create()/update() with color + type.
    this.dialogRef.close(true);
  }

  cancel(): void {
    this.dialogRef.close(false);
  }
}
