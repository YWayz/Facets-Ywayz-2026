import { Component } from '@angular/core';

/**
 * Layout shell: a CSS grid with the topbar spanning the top row and the sidebar
 * + main content below. Topbar and sidebar are projected (select="app-topbar" /
 * "app-sidebar"); the default slot is the scrollable main area, where the
 * consumer places <router-outlet> — keeping app-shell decoupled from routing.
 *
 *   <app-shell>
 *     <app-topbar ...></app-topbar>
 *     <app-sidebar ...></app-sidebar>
 *     <router-outlet></router-outlet>
 *   </app-shell>
 */
@Component({
  selector: 'app-shell',
  templateUrl: './app-shell.component.html',
  styleUrls: ['./app-shell.component.scss'],
})
export class AppShellComponent {}
