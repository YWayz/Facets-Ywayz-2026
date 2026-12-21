import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserModule } from '@angular/platform-browser';

import { AppFileUploadComponent } from './app-file-upload.component';

describe('AppFileUploadComponent', () => {
  let component: AppFileUploadComponent;
  let fixture: ComponentFixture<AppFileUploadComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommonModule, BrowserModule],
      declarations: [AppFileUploadComponent]
    });
    fixture = TestBed.createComponent(AppFileUploadComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('emits the selected files as File[] on drop', () => {
    let emitted: File[] | undefined;
    component.fileSelected.subscribe((files) => (emitted = files));
    const file = new File(['x'], 'id.jpg', { type: 'image/jpeg' });
    const dt = new DataTransfer();
    dt.items.add(file);
    const event = new DragEvent('drop', { dataTransfer: dt });
    component.onDrop(event);
    expect(emitted?.length).toBe(1);
    expect(emitted?.[0].name).toBe('id.jpg');
    expect(component.selected[0].sizeLabel).toBe('1 B');
  });

  it('keeps only the first file when multiple is false', () => {
    const dt = new DataTransfer();
    dt.items.add(new File(['a'], 'a.jpg', { type: 'image/jpeg' }));
    dt.items.add(new File(['b'], 'b.jpg', { type: 'image/jpeg' }));
    component.multiple = false;
    component.onDrop(new DragEvent('drop', { dataTransfer: dt }));
    expect(component.selected.length).toBe(1);
  });
});
