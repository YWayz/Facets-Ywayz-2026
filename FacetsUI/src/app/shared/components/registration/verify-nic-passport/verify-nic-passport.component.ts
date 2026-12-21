import { CommonModule } from '@angular/common';
import { Component, ElementRef, EventEmitter, Input, OnChanges, OnInit, Output, Renderer2, SimpleChanges, ViewChild, inject } from '@angular/core';
import { NgForm } from '@angular/forms';
import { ErrorResponse } from 'src/app/core/models/error-response.model';
import { ResponseResult } from 'src/app/core/models/response-result.model';
import { ToasterService } from 'src/app/core/services/toaster.service';
import { TeamMemberSearchModel } from 'src/app/modules/team-member/models/team-member-search.model';
import { TeamMemberService } from 'src/app/modules/team-member/services/team-member.service';
import { VisitorSearchModel } from 'src/app/modules/visitor/models/visitor-search.model';
import { VisitorsService } from 'src/app/modules/visitor/services/visitors.service';
import { sriLankanNicError } from 'src/app/public/register/validators/contact-validation';
import { MaterialModule } from 'src/app/shared/material.module';
import { SharedModule } from 'src/app/shared/shared.module';

@Component({
  selector: 'facets-verify-nic-passport',
  templateUrl: './verify-nic-passport.component.html',
  styleUrls: ['./verify-nic-passport.component.scss'],
  standalone: true,
  imports: [CommonModule, SharedModule, MaterialModule]
})
export class VerifyNicPassportComponent implements OnInit, OnChanges {

  isFormSubmitted = false;
  isBlocked = false;

  visitorSearchModel = new VisitorSearchModel();
  teamMemberSearchModel = new TeamMemberSearchModel();

  toasterService = inject(ToasterService);
  visitorsService = inject(VisitorsService);
  teamMemberService = inject(TeamMemberService);
  renderer2 = inject(Renderer2);

  @Input() searchValue: string;
  @Input() isPayLater: boolean = false;
  @Input() isDisableNicPassport: boolean = false;
  /** The redesigned staff registration wizard look. Other screens keep the original markup. */
  @Input() newDesign: boolean = false;
  @Input() memberType: 'visitor' | 'teamMember';
  @Input() selectedDocumentType: 'nic' | 'passport' = 'nic';
  @Output() sendVisitorSearchModel = new EventEmitter<VisitorSearchModel>();
  @Output() sendTeamMemberSearchModel = new EventEmitter<TeamMemberSearchModel>();
  @Output() sendSearchValueChange = new EventEmitter<boolean>();
  @ViewChild('verify', { static: false }) verify: ElementRef;

  ngOnInit(): void {
  }

  ngOnChanges(changes: SimpleChanges): void {
    if(this.isPayLater) {
      this.searchVisitor()
    }
  }

  changeSearchValue() {
    this.sendSearchValueChange.emit(true);
  }

  verificationProcess(verficationForm: NgForm) {
    if (this.memberType == 'visitor') {
      this.verifyVisitor(verficationForm)
    }
    else {
      this.verifyTeamMember(verficationForm)
    }
  }

  /** An NIC must be a real Sri Lankan NIC; passports are free text. Returns true (and says why) when the entry is refused. */
  private rejectInvalidNic(): boolean {
    if (this.selectedDocumentType !== 'nic') { return false; }

    const message = sriLankanNicError(this.searchValue ?? '');
    if (message) { this.toasterService.warning(message); }

    return message !== '';
  }

  verifyVisitor(verficationForm: NgForm) {
    this.isFormSubmitted = true;
    if (verficationForm.invalid) { return; }
    if (this.rejectInvalidNic()) { return; }

    this.isBlocked = true;
    this.searchVisitor();
  }

  searchVisitor() {
    this.visitorsService.searchVisitor(this.searchValue).subscribe({
      next: (result: ResponseResult<VisitorSearchModel>) => {
        this.isFormSubmitted = false;
        this.visitorSearchModel = result.data;
        if (this.visitorSearchModel.nicNumber != null) this.selectedDocumentType = 'nic';
        else if (this.visitorSearchModel.passportNumber != null) this.selectedDocumentType = 'passport';
        this.visitorSearchModel.visitorIdentityType = this.selectedDocumentType;
        if (this.selectedDocumentType == "nic") this.visitorSearchModel.nicNumber = this.searchValue;
        else if (this.selectedDocumentType == "passport") this.visitorSearchModel.passportNumber = this.searchValue;
        this.isBlocked = false;
        this.sendVisitorSearchModel.emit(result.data);
      },
      error: (err: ErrorResponse) => {
        this.isFormSubmitted = false;
        this.isBlocked = false;
        this.toasterService.error(err);
      }
    });
  }

  verifyTeamMember(verficationForm: NgForm) {
    this.isFormSubmitted = true;
    if (verficationForm.invalid) { return; }
    if (this.rejectInvalidNic()) { return; }

    this.isBlocked = true;
    this.teamMemberService.searchTeamMember(this.searchValue).subscribe({
      next: (result: ResponseResult<TeamMemberSearchModel>) => {
        this.isFormSubmitted = false;
        this.teamMemberSearchModel = result.data;
        if (this.teamMemberSearchModel.identityType == "NIC") {
          this.selectedDocumentType = "nic"
          this.teamMemberSearchModel.identityType == "NIC" ? this.teamMemberSearchModel.nicNumber = this.searchValue : this.teamMemberSearchModel.passportNumber = this.searchValue;
        } else if (this.teamMemberSearchModel.identityType == "Passport") {
          this.selectedDocumentType = "passport"
          this.teamMemberSearchModel.identityType == "Passport" ? this.teamMemberSearchModel.nicNumber = this.searchValue : this.teamMemberSearchModel.passportNumber = this.searchValue;
        } else {
          this.teamMemberSearchModel.identityType = this.selectedDocumentType;
          this.teamMemberSearchModel.identityType == "nic" ? this.teamMemberSearchModel.nicNumber = this.searchValue : this.teamMemberSearchModel.passportNumber = this.searchValue;
        }

        this.isBlocked = false;
        this.sendTeamMemberSearchModel.emit(result.data);
      },
      error: (err: ErrorResponse) => {
        this.isFormSubmitted = false;
        this.isBlocked = false;
        this.toasterService.error(err);
      }
    });
  }
}
