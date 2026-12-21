import { Component, OnInit, TemplateRef, ViewChild, Inject } from '@angular/core';
import { Router } from '@angular/router';
import { ADMIN_BASE } from 'src/app/modules/admin-shell/admin-base.token';
import { Subject, debounceTime } from 'rxjs';
import { SharedModule } from 'src/app/shared/shared.module';
import { DataTableColumn } from 'src/app/shared/components/app-data-table/app-data-table.component';
import {
  TM_PASS_CATEGORY_OPTIONS,
  TM_STATUS_OPTIONS,
  SAMPLE_TEAM_MEMBERS,
  TeamMemberRow,
} from '../team-member-admin.data';

/**
 * Team-member list — event-scoped (reads eventId from SharedService/localStorage).
 * When no event is selected, a warning banner is shown ABOVE the table (not
 * instead of it), preserving the live behaviour.
 *
 * NOTE: the legacy TeamMemberViewComponent has a dead getTeamMember() method +
 * teamMember field unused by its template. Per the redesign rule we don't remove
 * dead code in a restyle pass — the legacy component is left untouched and this
 * redesign simply doesn't carry that method over.
 */
@Component({
  selector: 'facets-admin-team-member-view',
  templateUrl: './team-member-view.component.html',
  styleUrls: ['./team-member-view.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class AdminTeamMemberViewComponent implements OnInit {
  members: TeamMemberRow[] = SAMPLE_TEAM_MEMBERS;
  columns: DataTableColumn[] = [];

  /** Container sets this from SharedService.getEventId() (null → warning). */
  noEventSelected = false;

  readonly statusOptions = TM_STATUS_OPTIONS;
  readonly passCategoryOptions = TM_PASS_CATEGORY_OPTIONS;
  statusFilter: string | null = null;
  passCategoryFilter: string[] = [];

  private searchTerm$ = new Subject<string>();
  searchTerm = '';

  @ViewChild('categoryCell', { static: true }) categoryCell!: TemplateRef<unknown>;
  @ViewChild('statusCell', { static: true }) statusCell!: TemplateRef<unknown>;

  constructor(private router: Router, @Inject(ADMIN_BASE) public base: string) {}

  ngOnInit(): void {
    this.columns = [
      { key: 'fullName', label: 'Full Name' },
      { key: 'idNumber', label: 'ID Number' },
      { key: 'passCategory', label: 'Pass Category', template: this.categoryCell },
      { key: 'status', label: 'Status', template: this.statusCell },
    ];
    this.searchTerm$.pipe(debounceTime(300)).subscribe((t) => (this.searchTerm = t));
    // Container: EventTeamMemberService.viewTeamMembersByEvent(eventId, ...).
  }

  onSearch(value: string): void {
    this.searchTerm$.next(value);
  }

  get filtered(): TeamMemberRow[] {
    const term = this.searchTerm.trim().toLowerCase();
    return this.members.filter((m) => {
      const matchesTerm = !term || m.fullName.toLowerCase().includes(term) || m.idNumber.toLowerCase().includes(term);
      const matchesStatus = !this.statusFilter || m.status === this.statusFilter;
      return matchesTerm && matchesStatus;
    });
  }

  addMember(): void {
    this.router.navigate([this.base, 'team-member', 'create']);
  }

  openMember(row: TeamMemberRow): void {
    this.router.navigate([this.base, 'team-member', row.id]);
  }
}
