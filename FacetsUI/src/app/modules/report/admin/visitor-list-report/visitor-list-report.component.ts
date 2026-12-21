import { Component, OnInit, TemplateRef, ViewChild } from '@angular/core';
import { SharedModule } from 'src/app/shared/shared.module';
import { DataTableColumn } from 'src/app/shared/components/app-data-table/app-data-table.component';
import {
  COUNTRY_OPTIONS,
  PASS_CATEGORY_OPTIONS,
  PERIOD_OPTIONS,
  STATUS_OPTIONS,
  SAMPLE_EVENT_DATES,
  SAMPLE_VISITORS,
  EventDateChip,
  VisitorReportRow,
} from '../report-admin.data';

/**
 * Visitor detail report — rendered inside reports-shell's router-outlet. Scoped
 * to the globally-selected event (topbar switcher); event dates are a filter
 * (chips), not a column. Container feeds ReportService.getVisitorReport and
 * wires Excel export via core ExcelService.
 */
@Component({
  selector: 'facets-visitor-list-report',
  templateUrl: './visitor-list-report.component.html',
  styleUrls: ['./visitor-list-report.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class VisitorListReportComponent implements OnInit {
  readonly periodOptions = PERIOD_OPTIONS;
  readonly countryOptions = COUNTRY_OPTIONS;
  readonly passCategoryOptions = PASS_CATEGORY_OPTIONS;
  readonly statusOptions = STATUS_OPTIONS;

  eventDates: EventDateChip[] = SAMPLE_EVENT_DATES.map((d) => ({ ...d }));
  period: 'all' | 'specific' | 'range' = 'all';
  specificDate: Date | null = null;
  startDate: Date | null = null;
  endDate: Date | null = null;

  showFilters = false;
  countryIds: string[] = [];
  passCategoryIds: string[] = [];
  statusIds: string[] = [];

  rows: VisitorReportRow[] = SAMPLE_VISITORS;
  columns: DataTableColumn[] = [];

  @ViewChild('categoryCell', { static: true }) categoryCell!: TemplateRef<unknown>;
  @ViewChild('statusCell', { static: true }) statusCell!: TemplateRef<unknown>;

  ngOnInit(): void {
    this.columns = [
      { key: 'fullName', label: 'Full Name' },
      { key: 'identification', label: 'ID No.' },
      { key: 'country', label: 'Country' },
      { key: 'passCategory', label: 'Pass Category', template: this.categoryCell },
      { key: 'mobileNo', label: 'Mobile No.' },
      { key: 'email', label: 'Email' },
      { key: 'company', label: 'Company' },
      { key: 'status', label: 'Status', align: 'center', template: this.statusCell },
    ];
  }

  get hasDates(): boolean {
    return this.eventDates.some((d) => d.selected);
  }

  toggleDate(date: EventDateChip): void {
    date.selected = !date.selected;
    // Container reloads ReportService.getVisitorReport with the selected date ids.
  }

  applyFilters(): void {
    this.showFilters = false;
    // Container reloads with countryIds / passCategoryIds / statusIds.
  }

  clearFilters(): void {
    this.countryIds = [];
    this.passCategoryIds = [];
    this.statusIds = [];
  }

  export(): void {
    // Container calls ExcelService.generateExcel('Visitor', headers, rows).
  }
}
