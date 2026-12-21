import { Component, EventEmitter, Input, Output, ViewChild, TemplateRef, OnInit } from '@angular/core';
import { SharedModule } from 'src/app/shared/shared.module';
import { DataTableColumn } from 'src/app/shared/components/app-data-table/app-data-table.component';
import { VisitorSearchBarComponent } from '../visitor-search-bar/visitor-search-bar.component';
import { EventDatePill, PassGenVisitorRow, statusVariant } from '../pass-ops.models';

/**
 * Page content for the redesigned pass-generation screen. Rendered inside the
 * admin app-shell at the route level (not embedded here, to avoid duplicating
 * the admin chrome). Data-driven: the route container maps
 * VisitorRegistrationService.getVisitorPassesByDates + EventService.getById
 * (see Phase 4 recon) to these inputs.
 */
@Component({
  selector: 'facets-pass-generation-shell',
  templateUrl: './pass-generation-shell.component.html',
  styleUrls: ['./pass-generation-shell.component.scss'],
  standalone: true,
  imports: [SharedModule, VisitorSearchBarComponent],
})
export class PassGenerationShellComponent implements OnInit {
  @Input() eventDates: EventDatePill[] = [];
  @Input() selectedDateId: string | null = null;
  @Input() visitors: PassGenVisitorRow[] = [];

  @Output() dateSelect = new EventEmitter<string>();
  @Output() search = new EventEmitter<string>();
  @Output() scan = new EventEmitter<string>();
  @Output() visitorSelect = new EventEmitter<PassGenVisitorRow>();

  @ViewChild('statusCell', { static: true }) statusCell!: TemplateRef<unknown>;

  columns: DataTableColumn[] = [];
  readonly statusVariant = statusVariant;

  ngOnInit(): void {
    // statusCell is a static ViewChild, so it's resolved by ngOnInit — assemble
    // columns here (not ngAfterViewInit) to avoid ExpressionChanged errors.
    this.columns = [
      { key: 'fullName', label: 'Full Name' },
      { key: 'idNumber', label: 'ID Number' },
      { key: 'mobile', label: 'Mobile' },
      { key: 'passCategory', label: 'Pass Category' },
      { key: 'status', label: 'Status', align: 'right', template: this.statusCell },
    ];
  }

  get selectedDateLabel(): string {
    return this.eventDates.find((d) => d.id === this.selectedDateId)?.label ?? '';
  }
}
