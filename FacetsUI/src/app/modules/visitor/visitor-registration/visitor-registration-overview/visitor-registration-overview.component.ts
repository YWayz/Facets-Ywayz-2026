import { Component, ElementRef, OnInit, ViewChild, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ErrorResponse } from 'src/app/core/models/error-response.model';
import { ResponseResult } from 'src/app/core/models/response-result.model';
import { SharedService, StaffRegistrationSummary } from 'src/app/core/services/shared.service';
import { ToasterService } from 'src/app/core/services/toaster.service';
import { CounterAssignmentStatusModel } from 'src/app/modules/event/models/counter-assignment-status.model';
import { PavilionService } from 'src/app/modules/event/services/pavilion.service';
import { RegistrationCounterService } from 'src/app/modules/event/services/registration-counter.service';

@Component({
  selector: 'facets-visitor-registration-overview',
  templateUrl: './visitor-registration-overview.component.html',
  styleUrls: ['./visitor-registration-overview.component.scss']
})
export class VisitorRegistrationOverviewComponent implements OnInit {

  isCounterSelection = false;
  isProfile = false;
  isOtp = false;
  isAttachment = false;
  isPass = false;
  isPavilion = false;
  isPayment = false;
  isRegistrationSuccess = false;
  hasCounterAssigned = false;
  isPavilionSessionExist = false;
  visitorId: string;
  finalAmount: number;
  selectedPassCategories: string[];

  counterTypes: string[] = ['RegistrationOnly', 'RegistrationAndPayment'];

  router = inject(Router);
  registrationCounterService = inject(RegistrationCounterService);
  pavilionService = inject(PavilionService);
  toasterService = inject(ToasterService);
  sharedService = inject(SharedService);

  /** The steps shown in the stepper, in order. Counter only when the user has none; Pavilions only when the event has pavilions. */
  get steps(): { label: string; state: 'done' | 'now' | '' }[] {
    const list = [
      ...(this.hasCounterAssigned ? [] : [{ label: 'Counter', now: this.isCounterSelection }]),
      { label: 'Profile', now: this.isProfile },
      { label: 'Attachments', now: this.isAttachment },
      { label: 'Pass', now: this.isPass },
      ...(this.isPavilionSessionExist ? [{ label: 'Pavilions', now: this.isPavilion }] : []),
      { label: 'Payment', now: this.isPayment },
      { label: 'Registered', now: this.isRegistrationSuccess },
    ];

    const current = list.findIndex(s => s.now);

    return list.map((s, i) => ({ label: s.label, state: current < 0 ? '' : i < current ? 'done' : i === current ? 'now' : '' }));
  }

  /** The summary panel is shown on the steps that collect details (not on the counter step or the final screen). */
  get showSummary(): boolean {
    return this.isProfile || this.isAttachment || this.isPass || this.isPavilion || this.isPayment;
  }

  get summary() {
    return this.sharedService.staffSummary;
  }

  ngOnInit(): void {
    this.sharedService.staffSummary = new StaffRegistrationSummary();
    this.isOtp = this.router.url.endsWith('/visitor/register') ? false : true;
    this.sharedService.isUpdateProfile = false;
    this.sharedService.isUpdatePass = false;
    this.sharedService.isUpdateAttachment = false;
    this.checkCounterAssignment();
    this.checkPavilionSessionsExist();
  }

  setPassCategoryData(passCategories: string[]) {
    this.selectedPassCategories = passCategories;
  }

  setPayment(finalAmount: number) {
    this.finalAmount = finalAmount;
  }
  
  goToRegistrationCounter() {
    this.isCounterSelection = true;
    this.isProfile = false;
  }

  goToProfile(visitorId?: string) {
    this.isCounterSelection = false;
    this.isProfile = true;
    this.isAttachment = false;
    this.hasCounterAssigned = true;
    if(visitorId != undefined) this.visitorId = visitorId;
  }

  goToAttachment(visitorId: string) {
    this.isProfile = false;
    this.isAttachment = true;
    this.isPass = false;
    this.visitorId = visitorId;
  }

  goToPass(visitorId: string) {
    this.isProfile = false;
    this.isAttachment = false;
    this.isPass = true;
    this.visitorId = visitorId;
  }

  goToPavilion(visitorId?: string) {
    this.isProfile = false;
    this.isAttachment = false;
    this.isPass = false;
    this.isPavilion = true;
    this.isPayment = false;
    if(visitorId != undefined) this.visitorId = visitorId;
  }

  goToPayment() {
    this.isProfile = false;
    this.isAttachment = false;
    this.isPass = false;
    this.isPavilion = false;
    this.isPayment = true;
  }

  goToPaymentBack() {
    this.goToPass(this.visitorId);
    this.isPavilion = false;
    this.isPayment = false;
  }

  goToRegisterSuccess() {
    this.isProfile = false;
    this.isAttachment = false;
    this.isPass = false;
    this.isPavilion = false;
    this.isPayment = false;
    this.isRegistrationSuccess = true;
  }

  checkCounterAssignment() {
    this.registrationCounterService.registrationCounterAssignment(this.counterTypes).subscribe({
      next: (result: ResponseResult<CounterAssignmentStatusModel>) => {
        this.hasCounterAssigned = result.data.hasCounterAssigned;
        this.hasCounterAssigned ? this.goToProfile() : this.goToRegistrationCounter(); 
      },
      error: (err: ErrorResponse) => {
        this.toasterService.error(err);
      }
    })
  }

  checkPavilionSessionsExist() {
    this.pavilionService.checkPavilionSessionsExist().subscribe({
      next: (result: ResponseResult<boolean>) => {
        this.isPavilionSessionExist = result.data;
      },
      error: (err: ErrorResponse) => {
        this.toasterService.error(err);
      }
    })
  }
}
