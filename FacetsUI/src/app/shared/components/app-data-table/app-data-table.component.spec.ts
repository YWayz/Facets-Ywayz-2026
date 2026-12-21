import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AppDataTableComponent } from './app-data-table.component';

describe('AppDataTableComponent', () => {
  let component: AppDataTableComponent;
  let fixture: ComponentFixture<AppDataTableComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommonModule],
      declarations: [AppDataTableComponent]
    });
    fixture = TestBed.createComponent(AppDataTableComponent);
    component = fixture.componentInstance;
    component.columns = [
      { key: 'name', label: 'Full Name' },
      { key: 'id', label: 'ID Number' },
    ];
    component.rows = [
      { name: 'John Smith', id: '9412345678V' },
      { name: 'Amara Perera', id: 'N1234567' },
    ];
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('renders a header per column and a row per record', () => {
    expect(fixture.nativeElement.querySelectorAll('.app-data-table__th').length).toBe(2);
    expect(fixture.nativeElement.querySelectorAll('.app-data-table__row').length).toBe(2);
  });

  it('emits rowClick with the row when clickable', () => {
    let clicked: any;
    component.rowClick.subscribe((r) => (clicked = r));
    fixture.nativeElement.querySelector('.app-data-table__row').click();
    expect(clicked.name).toBe('John Smith');
  });

  it('does not emit rowClick when clickableRows is false', () => {
    component.clickableRows = false;
    fixture.detectChanges();
    let count = 0;
    component.rowClick.subscribe(() => count++);
    fixture.nativeElement.querySelector('.app-data-table__row').click();
    expect(count).toBe(0);
  });
});
