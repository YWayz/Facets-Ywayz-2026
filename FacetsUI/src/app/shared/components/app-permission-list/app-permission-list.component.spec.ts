import { CommonModule } from '@angular/common';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AppPermissionListComponent, PermissionTopic } from './app-permission-list.component';

function fixtureData(): PermissionTopic[] {
  return [
    { topic: 'Manage Events', items: [
      { id: 'create', label: 'Create Event', enabled: true },
      { id: 'read', label: 'Read Event', enabled: true },
      { id: 'delete', label: 'Delete Event', enabled: false },
    ] },
  ];
}

describe('AppPermissionListComponent', () => {
  let component: AppPermissionListComponent;
  let fixture: ComponentFixture<AppPermissionListComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommonModule],
      declarations: [AppPermissionListComponent],
      schemas: [NO_ERRORS_SCHEMA], // <app-toggle> not declared in this isolated bed
    });
    fixture = TestBed.createComponent(AppPermissionListComponent);
    component = fixture.componentInstance;
    component.permissions = fixtureData();
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('topic master is on only when all items are enabled', () => {
    expect(component.isTopicEnabled(component.permissions[0])).toBe(false);
    component.permissions[0].items[2].enabled = true;
    expect(component.isTopicEnabled(component.permissions[0])).toBe(true);
  });

  it('toggling the topic cascades to all items', () => {
    component.toggleTopic(component.permissions[0], true);
    expect(component.permissions[0].items.every((i) => i.enabled)).toBe(true);
    component.toggleTopic(component.permissions[0], false);
    expect(component.permissions[0].items.every((i) => !i.enabled)).toBe(true);
  });

  it('readonly blocks changes', () => {
    component.readonly = true;
    component.toggleTopic(component.permissions[0], true);
    expect(component.permissions[0].items.some((i) => !i.enabled)).toBe(true);
  });
});
