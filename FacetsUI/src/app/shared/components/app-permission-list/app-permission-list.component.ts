import { Component, EventEmitter, Input, Output } from '@angular/core';

export interface PermissionItem {
  id: string;
  label: string;
  enabled: boolean;
}

export interface PermissionTopic {
  topic: string;
  items: PermissionItem[];
}

@Component({
  selector: 'app-permission-list',
  templateUrl: './app-permission-list.component.html',
  styleUrls: ['./app-permission-list.component.scss'],
})
export class AppPermissionListComponent {
  @Input() permissions: PermissionTopic[] = [];
  @Input() readonly = false;

  @Output() permissionsChange = new EventEmitter<PermissionTopic[]>();

  /** A topic's master toggle is on only when every item under it is enabled. */
  isTopicEnabled(topic: PermissionTopic): boolean {
    return topic.items.length > 0 && topic.items.every((i) => i.enabled);
  }

  toggleTopic(topic: PermissionTopic, value: boolean): void {
    if (this.readonly) {
      return;
    }
    topic.items.forEach((i) => (i.enabled = value));
    this.permissionsChange.emit(this.permissions);
  }

  toggleItem(item: PermissionItem, value: boolean): void {
    if (this.readonly) {
      return;
    }
    item.enabled = value;
    // Topic master state is derived (isTopicEnabled), so it recomputes itself.
    this.permissionsChange.emit(this.permissions);
  }
}
