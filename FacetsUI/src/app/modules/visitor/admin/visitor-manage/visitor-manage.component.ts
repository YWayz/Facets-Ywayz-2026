import { Component, OnInit, TemplateRef, ViewChild, Inject } from '@angular/core';
import { FormControl } from '@angular/forms';
import { Router } from '@angular/router';
import { ADMIN_BASE } from 'src/app/modules/admin-shell/admin-base.token';
import { Observable, Subject, map, startWith, debounceTime } from 'rxjs';
import { SharedModule } from 'src/app/shared/shared.module';
import { DataTableColumn } from 'src/app/shared/components/app-data-table/app-data-table.component';
import {
  VISITOR_STATUS_OPTIONS,
  SAMPLE_COUNTRIES,
  SAMPLE_VISITORS,
  VisitorRow,
} from '../visitor-admin.data';

@Component({
  selector: 'facets-admin-visitor-manage',
  templateUrl: './visitor-manage.component.html',
  styleUrls: ['./visitor-manage.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class AdminVisitorManageComponent implements OnInit {
  visitors: VisitorRow[] = SAMPLE_VISITORS;
  columns: DataTableColumn[] = [];
  readonly statusOptions = VISITOR_STATUS_OPTIONS;
  statusFilter: string | null = null;

  // Country filter — the live filteredOptions + mat-autocomplete pattern (kept).
  countryCtrl = new FormControl('');
  filteredCountries!: Observable<string[]>;

  private searchTerm$ = new Subject<string>();
  searchTerm = '';

  @ViewChild('statusCell', { static: true }) statusCell!: TemplateRef<unknown>;

  constructor(private router: Router, @Inject(ADMIN_BASE) public base: string) {}

  ngOnInit(): void {
    this.columns = [
      { key: 'fullName', label: 'Full Name' },
      { key: 'idNumber', label: 'ID Number' },
      { key: 'mobile', label: 'Mobile' },
      { key: 'country', label: 'Country' },
      { key: 'status', label: 'Status', template: this.statusCell },
    ];

    this.filteredCountries = this.countryCtrl.valueChanges.pipe(
      startWith(''),
      map((value) => this.filterCountries(value ?? ''))
    );

    // Debounced search — container calls VisitorRegistrationService.getRegistrations().
    this.searchTerm$.pipe(debounceTime(300)).subscribe((term) => {
      this.searchTerm = term;
    });
  }

  private filterCountries(value: string): string[] {
    const v = value.toLowerCase();
    return SAMPLE_COUNTRIES.filter((c) => c.toLowerCase().includes(v));
  }

  onSearch(value: string): void {
    this.searchTerm$.next(value);
  }

  get filteredVisitors(): VisitorRow[] {
    const term = this.searchTerm.trim().toLowerCase();
    const country = (this.countryCtrl.value ?? '').trim().toLowerCase();
    return this.visitors.filter((vr) => {
      const matchesTerm =
        !term ||
        vr.fullName.toLowerCase().includes(term) ||
        vr.idNumber.toLowerCase().includes(term) ||
        vr.mobile.toLowerCase().includes(term);
      const matchesCountry = !country || vr.country.toLowerCase().includes(country);
      const matchesStatus = !this.statusFilter || vr.status === this.statusFilter;
      return matchesTerm && matchesCountry && matchesStatus;
    });
  }

  openVisitor(row: VisitorRow): void {
    this.router.navigate([this.base, 'visitor', 'visitor-management', row.visitorId, 'registrations', row.registrationId]);
  }
}
