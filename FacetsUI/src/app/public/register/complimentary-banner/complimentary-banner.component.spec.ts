import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import { ComplimentaryBannerComponent } from './complimentary-banner.component';

describe('ComplimentaryBannerComponent', () => {
  let component: ComplimentaryBannerComponent;
  let fixture: ComponentFixture<ComplimentaryBannerComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ComplimentaryBannerComponent],
    }).overrideComponent(ComplimentaryBannerComponent, { set: { imports: [], schemas: [NO_ERRORS_SCHEMA] } });
    fixture = TestBed.createComponent(ComplimentaryBannerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('emits continueClicked when the button is pressed', () => {
    let fired = false;
    component.continueClicked.subscribe(() => (fired = true));
    fixture.nativeElement.querySelector('.comp-banner__continue').click();
    expect(fired).toBe(true);
  });
});
