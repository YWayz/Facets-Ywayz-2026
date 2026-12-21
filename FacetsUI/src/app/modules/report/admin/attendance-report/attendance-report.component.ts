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
 * Attendance report — who attended on the selected event date(s). Same filter
 * shape and columns as the visitor report; the difference is the backing
 * endpoint (attendancereport/visitor). Scoped to the globally-selected event.
 */
@Component({
  selector: 'facets-attendance-report',
  templateUrl: './attendance-report.component.html',
  styleUrls: ['./attendance-report.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class AttendanceReportComponent implements OnInit {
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
    // Container reloads ReportService.getAttendenceReport with the selected date ids.
  }

  applyFilters(): void {
    this.showFilters = false;
  }

  clearFilters(): void {
    this.countryIds = [];
    this.passCategoryIds = [];
    this.statusIds = [];
  }

  export(): void {
    // Container calls ExcelService.generateExcel('Attendance', headers, rows).
  }
}
