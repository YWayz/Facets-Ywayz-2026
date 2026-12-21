import { Component, EventEmitter, Input, Output } from '@angular/core';

export interface AppTabBarItem {
  label: string;
  value: string;
}

@Component({
  selector: 'app-tab-bar',
  templateUrl: './app-tab-bar.component.html',
  styleUrls: ['./app-tab-bar.component.scss'],
})
export class AppTabBarComponent {
  @Input() tabs: AppTabBarItem[] = [];
  @Input() activeTab?: string;
  @Output() tabChange = new EventEmitter<string>();

  select(value: string): void {
    if (value === this.activeTab) {
      return;
    }
    this.tabChange.emit(value);
  }
}
