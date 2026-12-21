import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import { WalletActionsComponent } from './wallet-actions.component';
import { ToasterService } from 'src/app/core/services/toaster.service';

describe('WalletActionsComponent', () => {
  let component: WalletActionsComponent;
  let fixture: ComponentFixture<WalletActionsComponent>;
  const toasterSpy = { info: jasmine.createSpy('info') };

  beforeEach(() => {
    toasterSpy.info.calls.reset();
    TestBed.configureTestingModule({
      imports: [WalletActionsComponent],
      providers: [{ provide: ToasterService, useValue: toasterSpy }],
    }).overrideComponent(WalletActionsComponent, { set: { imports: [], schemas: [NO_ERRORS_SCHEMA] } });
    fixture = TestBed.createComponent(WalletActionsComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('emits and toasts "coming soon" for each stub action', () => {
    const fired: string[] = [];
    component.appleWalletClick.subscribe(() => fired.push('apple'));
    component.googleWalletClick.subscribe(() => fired.push('google'));
    component.downloadPdfClick.subscribe(() => fired.push('pdf'));

    component.onApple();
    component.onGoogle();
    component.onDownload();

    expect(fired).toEqual(['apple', 'google', 'pdf']);
    expect(toasterSpy.info).toHaveBeenCalledTimes(3);
    expect(toasterSpy.info).toHaveBeenCalledWith('Coming soon — backend integration pending');
  });
});
