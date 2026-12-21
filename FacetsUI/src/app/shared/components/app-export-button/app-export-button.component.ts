import { Component, EventEmitter, Input, Output } from '@angular/core';

export type ExportFormat = 'excel' | 'csv' | 'pdf';

const FORMAT_BADGE: Record<ExportFormat, string> = {
  excel: 'XLSX',
  csv: 'CSV',
  pdf: 'PDF',
};

@Component({
  selector: 'app-export-button',
  templateUrl: './app-export-button.component.html',
  styleUrls: ['./app-export-button.component.scss'],
})
export class AppExportButtonComponent {
  @Input() label = 'Export';
  @Input() format: ExportFormat = 'excel';
  @Input() loading = false;

  @Output() exportClick = new EventEmitter<void>();

  get badge(): string {
    return FORMAT_BADGE[this.format];
  }

  onClick(): void {
    if (this.loading) {
      return;
    }
    this.exportClick.emit();
  }
}
