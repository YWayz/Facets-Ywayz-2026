import { Component, EventEmitter, OnDestroy, OnInit, Output, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Subject, Subscription, debounceTime, distinctUntilChanged } from 'rxjs';
import { SharedModule } from 'src/app/shared/shared.module';
import { QrScanDialogComponent } from './qr-scan-dialog.component';

@Component({
  selector: 'facets-visitor-search-bar',
  templateUrl: './visitor-search-bar.component.html',
  styleUrls: ['./visitor-search-bar.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class VisitorSearchBarComponent implements OnInit, OnDestroy {
  @Output() searchChange = new EventEmitter<string>();
  /** Emits the decoded QR string (e.g. an attendance-schedule / visitor id) from a scan. */
  @Output() visitorScanned = new EventEmitter<string>();

  value = '';

  private dialog = inject(MatDialog);
  private input$ = new Subject<string>();
  private sub?: Subscription;

  ngOnInit(): void {
    this.sub = this.input$
      .pipe(debounceTime(300), distinctUntilChanged())
      .subscribe((v) => this.searchChange.emit(v));
  }

  onInput(value: string): void {
    this.value = value;
    this.input$.next(value);
  }

  openScanner(): void {
    this.dialog
      .open(QrScanDialogComponent, {
        panelClass: 'facets-dark-dialog',
        width: '380px',
        maxWidth: '92vw',
        autoFocus: false,
      })
      .afterClosed()
      .subscribe((result?: string) => {
        if (result) {
          this.visitorScanned.emit(result);
        }
      });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }
}
