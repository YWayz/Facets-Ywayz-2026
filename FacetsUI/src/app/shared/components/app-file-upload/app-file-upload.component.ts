import { Component, EventEmitter, Input, OnDestroy, Output } from '@angular/core';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';

interface SelectedFile {
  file: File;
  name: string;
  sizeLabel: string;
  previewUrl?: SafeUrl;
  objectUrl?: string;
}

@Component({
  selector: 'app-file-upload',
  templateUrl: './app-file-upload.component.html',
  styleUrls: ['./app-file-upload.component.scss'],
})
export class AppFileUploadComponent implements OnDestroy {
  @Input() title = 'Drop a file here, or click to browse';
  @Input() hint = '';
  @Input() accept = '';
  @Input() multiple = false;

  @Output() fileSelected = new EventEmitter<File[]>();

  selected: SelectedFile[] = [];
  isDragOver = false;

  constructor(private sanitizer: DomSanitizer) {}

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver = true;
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver = false;
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver = false;
    if (event.dataTransfer?.files?.length) {
      this.ingest(event.dataTransfer.files);
    }
  }

  onInputChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files?.length) {
      this.ingest(input.files);
    }
    // Reset so selecting the same file again still fires change.
    input.value = '';
  }

  private ingest(fileList: FileList): void {
    this.revokeAll();
    const files = Array.from(fileList);
    const chosen = this.multiple ? files : files.slice(0, 1);

    this.selected = chosen.map((file) => {
      const item: SelectedFile = {
        file,
        name: file.name,
        sizeLabel: this.formatSize(file.size),
      };
      if (file.type.startsWith('image/')) {
        item.objectUrl = URL.createObjectURL(file);
        item.previewUrl = this.sanitizer.bypassSecurityTrustUrl(item.objectUrl);
      }
      return item;
    });

    this.fileSelected.emit(this.selected.map((s) => s.file));
  }

  private formatSize(bytes: number): string {
    if (bytes < 1024) {
      return `${bytes} B`;
    }
    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  private revokeAll(): void {
    this.selected.forEach((s) => {
      if (s.objectUrl) {
        URL.revokeObjectURL(s.objectUrl);
      }
    });
  }

  ngOnDestroy(): void {
    this.revokeAll();
  }
}
