import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-page-header',
  templateUrl: './app-page-header.component.html',
  styleUrls: ['./app-page-header.component.scss'],
})
export class AppPageHeaderComponent {
  @Input() eyebrow?: string;
  @Input() title = '';
  @Input() subtitle?: string;
}
