import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-filter-bar',
  templateUrl: './app-filter-bar.component.html',
  styleUrls: ['./app-filter-bar.component.scss'],
})
export class AppFilterBarComponent {
  @Input() title?: string;
}
