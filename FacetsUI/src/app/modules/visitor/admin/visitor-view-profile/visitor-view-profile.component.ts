import { Component, EventEmitter, OnInit, Output } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { SharedModule } from 'src/app/shared/shared.module';
import { AppConfirmDialogService } from 'src/app/shared/components/app-confirm-dialog/app-confirm-dialog.service';
import { AppSelectOption } from 'src/app/shared/components/app-select/app-select.component';
import { VisitorBlacklistDialogComponent } from '../visitor-blacklist-dialog/visitor-blacklist-dialog.component';
import { VisitorCancelDialogComponent } from '../visitor-cancel-dialog/visitor-cancel-dialog.component';
import { SAMPLE_COUNTRIES, SAMPLE_PROFILE, VisitorProfile } from '../visitor-admin.data';

/**
 * Profile tab — view/edit personal info, profile image (opens in the lightbox),
 * and the blacklist / remove-blacklist / cancel-registration entry points. The
 * blacklist opens the (restyled) VisitorBlacklistDialogComponent; this is the
 * visitor-management blacklist path only — Phase 4's pass-ops dialog is separate.
 */
@Component({
  selector: 'facets-admin-visitor-view-profile',
  templateUrl: './visitor-view-profile.component.html',
  styleUrls: ['./visitor-view-profile.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class AdminVisitorViewProfileComponent implements OnInit {
  @Output() fullNameChange = new EventEmitter<string>();

  profile: VisitorProfile = { ...SAMPLE_PROFILE };
  editing = false;
  readonly countryOptions: AppSelectOption[] = SAMPLE_COUNTRIES.map((c) => ({ label: c, value: c }));

  constructor(private dialog: MatDialog, private confirm: AppConfirmDialogService) {}

  ngOnInit(): void {
    // Container loads VisitorsService.getById(); emit the name up to visitor-view.
    this.fullNameChange.emit(`${this.profile.firstName} ${this.profile.lastName}`);
  }

  get fullName(): string {
    return `${this.profile.firstName} ${this.profile.lastName}`;
  }

  toggleEdit(): void {
    this.editing = !this.editing;
  }

  save(): void {
    // Container calls VisitorsService.update(id, model).
    this.editing = false;
    this.fullNameChange.emit(this.fullName);
  }

  blacklist(): void {
    this.dialog
      .open(VisitorBlacklistDialogComponent, {
        data: { visitorName: this.fullName },
        panelClass: 'facets-admin-dialog',
        autoFocus: false,
      })
      .afterClosed()
      .subscribe((ok) => {
        if (ok) {
          // Container calls VisitorsService.markAsBlacklisted(id, model), then refetches.
          this.profile = { ...this.profile, status: 'BlackListed' };
        }
      });
  }

  removeFromBlacklist(): void {
    this.confirm
      .confirm({
        title: 'Remove from blacklist',
        message: `Restore ${this.fullName} to active status?`,
        confirmLabel: 'Remove',
        cancelLabel: 'Cancel',
      })
      .subscribe((ok) => {
        if (ok) {
          // Container calls VisitorsService.removeFromBlackList(id).
          this.profile = { ...this.profile, status: 'Active' };
        }
      });
  }

  cancelRegistration(): void {
    this.dialog.open(VisitorCancelDialogComponent, {
      data: { visitorName: this.fullName },
      panelClass: 'facets-admin-dialog',
      autoFocus: false,
    });
  }
}
