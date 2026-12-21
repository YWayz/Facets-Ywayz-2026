import { Injectable } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { map, Observable } from 'rxjs';
import { AppConfirmDialogComponent, AppConfirmDialogData } from './app-confirm-dialog.component';

/**
 * Ergonomic entry point for the confirm dialog — the single replacement for the
 * three legacy modal patterns (raw Bootstrap modal markup, ad-hoc Material
 * dialogs, and the old ConfirmationModalComponent).
 *
 * Usage:
 *   this.confirm.confirm({ title: 'Delete event?', message: '...' })
 *     .subscribe(ok => { if (ok) { ... } });
 */
@Injectable({ providedIn: 'root' })
export class AppConfirmDialogService {
  constructor(private dialog: MatDialog) {}

  confirm(data: AppConfirmDialogData): Observable<boolean> {
    return this.dialog
      .open(AppConfirmDialogComponent, {
        data,
        panelClass: 'app-confirm-dialog__panel',
        minWidth: '360px',
        maxWidth: '480px',
        autoFocus: false,
        restoreFocus: true,
      })
      .afterClosed()
      .pipe(map((result) => result === true));
  }
}
