import { Component, EventEmitter, Input, Output, TemplateRef } from '@angular/core';

export interface DataTableColumn {
  key: string;
  label: string;
  align?: 'left' | 'right' | 'center';
  /** Optional custom cell renderer. Receives { $implicit: row, value } as context. */
  template?: TemplateRef<unknown>;
}

@Component({
  selector: 'app-data-table',
  templateUrl: './app-data-table.component.html',
  styleUrls: ['./app-data-table.component.scss'],
})
export class AppDataTableComponent {
  @Input() columns: DataTableColumn[] = [];
  @Input() rows: Record<string, unknown>[] = [];
  /** When true, rows are clickable (hover affordance + rowClick output). */
  @Input() clickableRows = true;

  @Output() rowClick = new EventEmitter<Record<string, unknown>>();

  cellValue(row: Record<string, unknown>, key: string): unknown {
    return row[key];
  }
}
