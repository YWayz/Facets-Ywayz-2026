import { CommonModule } from '@angular/common';
import { HttpClientModule } from '@angular/common/http';
import { NgModule } from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { AuthorizationDirective } from "./directives/authorization.directive";
import { BlockUiComponent } from './modals/block-ui/block-ui.component';
import { MaterialModule } from './material.module';
import { ConfirmationModalComponent } from './modals/confirmation-modal/confirmation-modal.component';
import { CamCaptureComponent } from './components/cam-capture/cam-capture.component';
import { WebcamModule } from 'ngx-webcam';
import { ImageAttachmentCaptureComponent } from './components/image-attachment-capture/image-attachment-capture.component';
import { TwoDigitDecimalNumberDirective } from './directives/two-digit-decimal-number.directive';
import { NoRecordsComponent } from './components/no-records/no-records.component';
import { AccessDeniedComponent } from './components/access-denied/access-denied.component';
import { PageNotFoundComponent } from './components/page-not-found/page-not-found.component';
import { FileDragDropDirective } from './directives/file-drag-drop.directive';
import { MultiImageAttachmentCaptureComponent } from './components/multi-image-attachment-capture/multi-image-attachment-capture.component';
import { ZXingScannerModule } from '@zxing/ngx-scanner';
import { QrScannerComponent } from './components/qr-scanner/qr-scanner.component';
import { LOAD_WASM, NgxScannerQrcodeModule } from 'ngx-scanner-qrcode';
import { AppBadgeComponent } from './components/app-badge/app-badge.component';
import { AppAlertBannerComponent } from './components/app-alert-banner/app-alert-banner.component';
import { AppPanelComponent } from './components/app-panel/app-panel.component';
import { AppStatCardComponent } from './components/app-stat-card/app-stat-card.component';
import { AppPageHeaderComponent } from './components/app-page-header/app-page-header.component';
import { AppTabBarComponent } from './components/app-tab-bar/app-tab-bar.component';
import { AppEmptyStateComponent } from './components/app-empty-state/app-empty-state.component';
import { AppLoadingOverlayComponent } from './components/app-loading-overlay/app-loading-overlay.component';
import { AppFieldComponent } from './components/app-field/app-field.component';
import { AppSelectComponent } from './components/app-select/app-select.component';
import { AppConfirmDialogComponent } from './components/app-confirm-dialog/app-confirm-dialog.component';
import { AppFileUploadComponent } from './components/app-file-upload/app-file-upload.component';
import { AppWebcamCaptureComponent } from './components/app-webcam-capture/app-webcam-capture.component';
import { AppTopbarComponent } from './components/app-topbar/app-topbar.component';
import { AppSidebarComponent } from './components/app-sidebar/app-sidebar.component';
import { AppShellComponent } from './components/app-shell/app-shell.component';
import { AppQrDisplayComponent } from './components/app-qr-display/app-qr-display.component';
import { AppStepperComponent } from './components/app-stepper/app-stepper.component';
import { AppDataTableComponent } from './components/app-data-table/app-data-table.component';
import { AppToggleComponent } from './components/app-toggle/app-toggle.component';
import { AppPermissionListComponent } from './components/app-permission-list/app-permission-list.component';
import { AppFilterBarComponent } from './components/app-filter-bar/app-filter-bar.component';
import { AppDateRangePickerComponent } from './components/app-date-range-picker/app-date-range-picker.component';
import { AppExportButtonComponent } from './components/app-export-button/app-export-button.component';
import { QRCodeModule } from 'angularx-qrcode';
import { OverlayModule } from '@angular/cdk/overlay';
import { LightboxDirective } from './components/app-image-lightbox/lightbox.directive';
import { TimepickerModule } from 'ngx-bootstrap/timepicker';
import { ColorPickerModule } from 'ngx-color-picker';
import { ImageCropperModule } from 'ngx-image-cropper';

LOAD_WASM().subscribe((res: any) => { });

@NgModule({
  declarations: [
    BlockUiComponent,
    ConfirmationModalComponent,
    CamCaptureComponent,
    ImageAttachmentCaptureComponent,
    TwoDigitDecimalNumberDirective,
    NoRecordsComponent,
    AuthorizationDirective,
    AccessDeniedComponent,
    PageNotFoundComponent,
    FileDragDropDirective,
    MultiImageAttachmentCaptureComponent,
    QrScannerComponent,
    AppBadgeComponent,
    AppAlertBannerComponent,
    AppPanelComponent,
    AppStatCardComponent,
    AppPageHeaderComponent,
    AppTabBarComponent,
    AppEmptyStateComponent,
    AppLoadingOverlayComponent,
    AppFieldComponent,
    AppSelectComponent,
    AppConfirmDialogComponent,
    AppFileUploadComponent,
    AppWebcamCaptureComponent,
    AppTopbarComponent,
    AppSidebarComponent,
    AppShellComponent,
    AppQrDisplayComponent,
    AppStepperComponent,
    AppDataTableComponent,
    AppToggleComponent,
    AppPermissionListComponent,
    AppFilterBarComponent,
    AppDateRangePickerComponent,
    AppExportButtonComponent,
    LightboxDirective
  ],
  imports: [
    CommonModule,
    FormsModule,
    HttpClientModule,
    ReactiveFormsModule,
    RouterModule,
    MaterialModule,
    WebcamModule,
    ZXingScannerModule,
    NgxScannerQrcodeModule,
    TimepickerModule.forRoot(),
    ColorPickerModule,
    ImageCropperModule,
    QRCodeModule,
    OverlayModule
  ],
  exports: [
    CommonModule,
    FormsModule,
    HttpClientModule,
    ReactiveFormsModule,
    RouterModule,
    MaterialModule,
    BlockUiComponent,
    ConfirmationModalComponent,
    CamCaptureComponent,
    ImageAttachmentCaptureComponent,
    TwoDigitDecimalNumberDirective,
    NoRecordsComponent,
    AuthorizationDirective,
    AccessDeniedComponent,
    PageNotFoundComponent,
    FileDragDropDirective,
    MultiImageAttachmentCaptureComponent,
    ZXingScannerModule,
    QrScannerComponent,
    NgxScannerQrcodeModule,
    TimepickerModule,
    ColorPickerModule,
    ImageCropperModule,
    AppBadgeComponent,
    AppAlertBannerComponent,
    AppPanelComponent,
    AppStatCardComponent,
    AppPageHeaderComponent,
    AppTabBarComponent,
    AppEmptyStateComponent,
    AppLoadingOverlayComponent,
    AppFieldComponent,
    AppSelectComponent,
    AppConfirmDialogComponent,
    AppFileUploadComponent,
    AppWebcamCaptureComponent,
    AppTopbarComponent,
    AppSidebarComponent,
    AppShellComponent,
    AppQrDisplayComponent,
    AppStepperComponent,
    AppDataTableComponent,
    AppToggleComponent,
    AppPermissionListComponent,
    AppFilterBarComponent,
    AppDateRangePickerComponent,
    AppExportButtonComponent,
    QRCodeModule,
    LightboxDirective
  ]
})
export class SharedModule { }
