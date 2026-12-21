import { Component, OnInit, TemplateRef, ViewChild } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { SharedModule } from 'src/app/shared/shared.module';
import { DataTableColumn } from 'src/app/shared/components/app-data-table/app-data-table.component';
import { AppConfirmDialogService } from 'src/app/shared/components/app-confirm-dialog/app-confirm-dialog.service';
import { PassCategoryFormComponent } from '../pass-category-form/pass-category-form.component';
import { PassCategoryRow, SAMPLE_PASS_CATEGORIES } from '../settings-admin.data';

@Component({
  selector: 'facets-pass-category-list',
  templateUrl: './pass-category-list.component.html',
  styleUrls: ['./pass-category-list.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class PassCategoryListComponent implements OnInit {
  categories: PassCategoryRow[] = SAMPLE_PASS_CATEGORIES;
  columns: DataTableColumn[] = [];
  deleteError = '';

  @ViewChild('typeCell', { static: true }) typeCell!: TemplateRef<unknown>;
  @ViewChild('genCell', { static: true }) genCell!: TemplateRef<unknown>;
  @ViewChild('actionsCell', { static: true }) actionsCell!: TemplateRef<unknown>;

  constructor(private dialog: MatDialog, private confirm: AppConfirmDialogService) {}

  ngOnInit(): void {
    this.columns = [
      { key: 'name', label: 'Pass Category' },
      { key: 'description', label: 'Description' },
      { key: 'passTypeName', label: 'Pass Type', template: this.typeCell },
      { key: 'gen', label: 'Pass Generation Type', template: this.genCell },
      { key: 'actions', label: 'Actions', align: 'right', template: this.actionsCell },
    ];
  }

  newCategory(): void {
    this.dialog.open(PassCategoryFormComponent, {
      data: { isEdit: false },
      panelClass: 'facets-admin-dialog',
      autoFocus: false,
    });
  }

  editCategory(cat: PassCategoryRow): void {
    this.dialog.open(PassCategoryFormComponent, {
      data: { isEdit: true, category: cat },
      panelClass: 'facets-admin-dialog',
      autoFocus: false,
    });
  }

  /** Visitor rows only: Common Pass (on) vs Per Day Pass (off) — saves instantly. */
  onGenTypeToggle(cat: PassCategoryRow, isCommon: boolean): void {
    cat.visitorPassCategoryType = isCommon ? 'CommonPass' : 'PerDayPass';
    // Container calls PassCategoryService.updateVisitorPassCategoryType() immediately.
  }

  deleteCategory(cat: PassCategoryRow): void {
    this.confirm
      .confirm({
        title: 'Delete pass category',
        message: `This will permanently remove ${cat.name}. Categories with existing registrations cannot be deleted.`,
        confirmLabel: 'Delete',
        cancelLabel: 'Cancel',
      })
      .subscribe((ok) => {
        if (!ok) {
          return;
        }
        // Container calls PassCategoryService.delete(); surface a backend rejection here.
        this.categories = this.categories.filter((c) => c.id !== cat.id);
      });
  }
}
