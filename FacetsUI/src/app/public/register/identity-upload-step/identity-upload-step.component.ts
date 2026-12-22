import { Component, EventEmitter, Input, OnDestroy, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SharedModule } from 'src/app/shared/shared.module';
import { AppSelectOption } from 'src/app/shared/components/app-select/app-select.component';
import { sriLankanNicError } from '../validators/contact-validation';
import { prepareImage } from './prepare-image';

export interface IdentityUploadResult {
  selfieFile: File | null;
  idFile: File | null;
  idType: string;
  idNumber: string;
  biometricConsent: boolean;
  termsConsent: boolean;
}

// Passport: letters/digits. (The NIC is checked structurally, see sriLankanNicError.)
const PASSPORT_PATTERN = /^[A-Za-z0-9]{5,15}$/;

// Same limits as the server (see ImageUploadRules): JPG or PNG pictures, up to 5 MB.
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES = ['image/jpeg', 'image/png'];

@Component({
  selector: 'facets-identity-upload-step',
  templateUrl: './identity-upload-step.component.html',
  styleUrls: ['./identity-upload-step.component.scss'],
  standalone: true,
  imports: [SharedModule, FormsModule],
})
export class IdentityUploadStepComponent implements OnDestroy {
  /**
   * What the visitor already entered. The shell throws this step away on Back, so it hands the values back
   * (files included) and nothing has to be selected again.
   */
  @Input() set initial(value: IdentityUploadResult | null) {
    if (!value) {
      return;
    }
    this.selfieFile = value.selfieFile;
    this.idFile = value.idFile;
    this.idType = value.idType;
    this.idNumber = value.idNumber;
    this.biometricConsent = value.biometricConsent;
    this.termsConsent = value.termsConsent;
  }

  /** True while the shell checks the ID against the records (a short wait before the payment step). */
  @Input() checking = false;

  /** The records check refused this ID (for example it belongs to a different mobile number). Cleared when the number is changed. */
  @Input() set checkError(value: string) {
    this.serverError = value || '';
  }
  serverError = '';

  @Output() uploadComplete = new EventEmitter<IdentityUploadResult>();
  /** What has been entered so far, handed up when the step closes (browser Back included) so nothing is lost. */
  @Output() draftChange = new EventEmitter<IdentityUploadResult>();
  @Output() back = new EventEmitter<void>();

  // The backend stores a NIC or a passport number, so those are the only choices (a licence number
  // used to be sent as a passport number).
  readonly idTypeOptions: AppSelectOption[] = [
    { label: 'Passport', value: 'passport' },
    { label: 'National ID (NIC)', value: 'nic' },
  ];

  selfieFile: File | null = null;
  idFile: File | null = null;
  idType = '';
  idNumber = '';
  biometricConsent = false;
  termsConsent = false;

  selfieError = '';
  idFileError = '';

  isSubmitted = false;
  idNumberTouched = false;

  async onSelfieSelected(files: File[]): Promise<void> {
    const result = await this.prepare(files[0] ?? null);
    this.selfieError = result.error;
    this.selfieFile = result.file;
  }

  async onIdSelected(files: File[]): Promise<void> {
    const result = await this.prepare(files[0] ?? null);
    this.idFileError = result.error;
    this.idFile = result.file;
  }

  /**
   * Keeps a scaled-down JPG copy of the picture in memory (see prepareImage): the file the phone hands over can be gone by the
   * time the registration is sent, and camera pictures are larger than the server accepts.
   */
  private async prepare(file: File | null): Promise<{ file: File | null; error: string }> {
    if (!file) {
      return { file: null, error: '' };
    }
    if (file.size === 0) {
      return { file: null, error: 'This file is empty. Please choose a JPG or PNG picture.' };
    }
    let prepared: File;
    try {
      prepared = await prepareImage(file);
    } catch {
      return { file: null, error: 'We could not read this file as a picture. Please choose a JPG or PNG picture.' };
    }
    if (!IMAGE_TYPES.includes(prepared.type)) {
      return { file: null, error: 'Please choose a JPG or PNG picture.' };
    }
    if (prepared.size > MAX_FILE_BYTES) {
      return { file: null, error: 'This file is too large (maximum 5 MB).' };
    }
    return { file: prepared, error: '' };
  }

  get idTypeInvalid(): boolean {
    return this.isSubmitted && !this.idType;
  }

  /** Empty string when the ID number is acceptable for the selected ID type. */
  get idNumberError(): string {
    const value = this.idNumber.trim();
    if (value.length === 0) {
      return 'ID number is required';
    }
    if (this.idType === 'nic') {
      return sriLankanNicError(value);
    }
    if (this.idType === 'passport' && !PASSPORT_PATTERN.test(value)) {
      return 'Enter a valid passport number (letters and digits only)';
    }
    return '';
  }

  get idNumberInvalid(): boolean {
    return (this.isSubmitted || this.idNumberTouched) && this.idNumberError !== '';
  }

  /** Tells the visitor what the number should look like for the chosen ID type. */
  get idNumberHint(): string {
    if (this.idType === 'nic') {
      return 'Old NIC: 9 digits and V (901234567V). New NIC: 12 digits (199012345678).';
    }
    if (this.idType === 'passport') {
      return 'Letters and digits only, as printed on your passport.';
    }
    return 'Choose the ID type first.';
  }

  /** Why the button will not go on, said out loud once the visitor has pressed it. */
  get problems(): string[] {
    const list: string[] = [];
    if (!this.selfieFile) { list.push('add a selfie photo'); }
    if (!this.idType) { list.push('choose your ID type'); }
    else if (this.idNumberError) { list.push('correct your ID number'); }
    if (!this.idFile) { list.push('add a photo of your ID document'); }
    if (!this.canGenerate) { list.push('accept both consents'); }
    return list;
  }

  get selfieMissing(): boolean {
    return this.isSubmitted && !this.selfieFile && !this.selfieError;
  }

  get idFileMissing(): boolean {
    return this.isSubmitted && !this.idFile && !this.idFileError;
  }

  get canGenerate(): boolean {
    return this.biometricConsent && this.termsConsent;
  }

  private snapshot(): IdentityUploadResult {
    return {
      selfieFile: this.selfieFile,
      idFile: this.idFile,
      idType: this.idType,
      idNumber: this.idNumber.trim(),
      biometricConsent: this.biometricConsent,
      termsConsent: this.termsConsent,
    };
  }

  /** A new ID number or type is a new question for the records check: drop the old answer. */
  onIdChanged(): void {
    this.serverError = '';
  }

  generate(): void {
    this.isSubmitted = true;
    if (this.problems.length > 0 || this.checking) {
      return;
    }
    this.serverError = '';
    this.uploadComplete.emit(this.snapshot());
  }

  ngOnDestroy(): void {
    this.draftChange.emit(this.snapshot());
  }
}
