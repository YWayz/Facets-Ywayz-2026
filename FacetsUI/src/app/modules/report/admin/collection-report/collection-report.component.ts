import { Component } from '@angular/core';
import { SharedModule } from 'src/app/shared/shared.module';
import {
  COLLECTION_PERIOD_OPTIONS,
  COUNTER_OPTIONS,
  PASS_CATEGORY_OPTIONS,
  REGISTRATION_USER_OPTIONS,
  SAMPLE_COLLECTION,
  CollectionRow,
} from '../report-admin.data';

/**
 * Collection report — payment-method breakdown (card vs cash) per description,
 * with a bold gold Total row. This matches the live CollectionReportModel; the
 * date-wise Count/Amount matrix in the SRS needs a backend model that doesn't
 * exist yet (dateWiseCollection is dead/commented). Hand-rolled table rather
 * than app-data-table, whose flat [columns] can't express the numeric grouping.
 * Scoped to the globally-selected event; period filters on payment date.
 */
@Component({
  selector: 'facets-collection-report',
  templateUrl: './collection-report.component.html',
  styleUrls: ['./collection-report.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class CollectionReportComponent {
  readonly periodOptions = COLLECTION_PERIOD_OPTIONS;
  readonly counterOptions = COUNTER_OPTIONS;
  readonly passCategoryOptions = PASS_CATEGORY_OPTIONS;
  readonly userOptions = REGISTRATION_USER_OPTIONS;

  period: 'specific' | 'range' = 'range';
  specificDate: Date | null = null;
  startDate: Date | null = null;
  endDate: Date | null = null;

  showFilters = false;
  counterIds: string[] = [];
  passCategoryIds: string[] = [];
  registrationUserIds: string[] = [];

  rows: CollectionRow[] = SAMPLE_COLLECTION;

  get hasData(): boolean {
    return this.rows.length > 0;
  }

  applyFilters(): void {
    this.showFilters = false;
    // Container reloads ReportService.getCollectionReport with the filters.
  }

  clearFilters(): void {
    this.counterIds = [];
    this.passCategoryIds = [];
    this.registrationUserIds = [];
  }

  export(): void {
    // Container calls ExcelService.generateExcel('Collection', headers, rows).
  }
}
