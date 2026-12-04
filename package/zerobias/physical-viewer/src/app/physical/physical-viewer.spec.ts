import { describe, it, expect, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { NavigationService } from '@zerobias-com/zerobias-angular-client';
import { PhysicalDataService, type PhysicalLinkedPlan } from './physical-data.service';
import { PhysicalViewer } from './physical-viewer';

// jsdom has no ResizeObserver; the viewer only uses it to pick its panel layout.
globalThis.ResizeObserver ??= class { observe(): void {} unobserve(): void {} disconnect(): void {} } as any;

const settle = async () => {
  for (let i = 0; i < 10; i++) {
    await new Promise((r) => setTimeout(r));
    TestBed.tick();
  }
};

describe('PhysicalViewer — floors', () => {
  it('loads the entry floor, then the others in the background, once each; shows the carousel; switches in place', async () => {
    const floors: PhysicalLinkedPlan[] = [
      { id: 'home/level-1', name: 'First', level: '1', objectId: 'o1', label: 'Level 1' },
      { id: 'home/level-2', name: 'Second', level: '2', objectId: 'o2', label: 'Level 2' },
    ];
    const data = {
      // Never resolves, so no WebGL scene is made in the test; a reload loop would still show as more calls.
      loadLevel: vi.fn(() => new Promise(() => undefined)),
      linkedPlans: vi.fn().mockResolvedValue(floors),
      loadAlerts: vi.fn().mockResolvedValue([]),
      loadObjectVersion: vi.fn().mockResolvedValue(null),
    };
    TestBed.configureTestingModule({ providers: [{ provide: PhysicalDataService, useValue: data }] });
    const fixture = TestBed.createComponent(PhysicalViewer);
    fixture.componentRef.setInput('boundaryId', 'b1');
    fixture.componentRef.setInput('planId', 'home/level-1');
    await settle();

    // The entry floor, then the other floor in the background — once each, however the signals settle.
    expect(data.loadLevel.mock.calls.map((c: unknown[]) => c[1])).toEqual(['home/level-1', 'home/level-2']);
    expect(data.linkedPlans).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.floors().map((f) => f.id)).toEqual(['home/level-1', 'home/level-2']);
    fixture.detectChanges();
    const items = [...fixture.nativeElement.querySelectorAll('app-physical-floor-carousel .floor-pip')] as HTMLElement[];
    expect(items.map((el) => el.getAttribute('aria-label'))).toEqual(['Level 2', 'Level 1']);   // top floor first
    expect(items[1].classList).toContain('active');

    // Opening another floor of the same building (e.g. the host put it in the URL) switches in place: no reload.
    fixture.componentRef.setInput('planId', 'home/level-2');
    await settle();
    expect(data.loadLevel).toHaveBeenCalledTimes(2);
    expect(data.linkedPlans).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.activeFloor()).toBe('home/level-2');
  });

  it('matches alerts to the plan records by their AuditGraph object ids, rolls them up into rooms', async () => {
    const level = {
      FloorPlan: [{ id: 'p', name: 'Plan', spaces: [] }],
      PhysicalSpace: [{ id: 'room-a', name: 'Records' }, { id: 'room-b', name: 'Office' }],
      PhysicalOpening: [{ id: 'door-a', name: 'Records Door', placedIn: { id: 'room-a' } }],
      PhysicalAsset: [{ id: 'safe', name: 'Cash Safe', placedIn: { id: 'room-b' } }],
      PhysicalObject: [], SecurityDevice: [], File: [],
    };
    const view = {
      level, planId: 'p', drawingUrl: null,
      objects: { 'room-a': { id: 'obj-room-a' }, 'door-a': { id: 'obj-door-a' }, safe: { id: 'obj-safe' }, 'room-b': { id: 'obj-room-b' } },
    };
    const alerts = [
      { id: 'a1', boundaryId: 'b1', title: 'Records: unlocked', severity: 'High', remediation: 'Lock it', alertType: 'query', objectIds: ['obj-room-a', 'obj-door-a'],
        botName: 'Locked rooms', alertLink: null, botLink: null, controls: [{ id: 'e1', standardId: null, label: 'PES-12', name: 'Access To Critical Systems', standard: 'SCF 2026.3', link: null }] },
      { id: 'a2', boundaryId: 'b1', title: 'Someone else\'s object', severity: 'Critical', remediation: null, alertType: 'query', objectIds: ['not-on-this-plan'],
        botName: null, controls: [], alertLink: null, botLink: null },
    ];
    const data = {
      loadLevel: vi.fn(() => new Promise(() => undefined)),
      linkedPlans: vi.fn().mockResolvedValue([]),
      loadAlerts: vi.fn().mockResolvedValue(alerts),
      loadObjectVersion: vi.fn().mockResolvedValue(null),
    };
    TestBed.configureTestingModule({
      providers: [provideNoopAnimations(), { provide: PhysicalDataService, useValue: data }, { provide: NavigationService, useValue: {} }],
    });
    const fixture = TestBed.createComponent(PhysicalViewer);
    fixture.componentRef.setInput('boundaryId', 'b1');
    fixture.componentRef.setInput('planId', 'p');
    await settle();
    const viewer = fixture.componentInstance;
    viewer.view.set(view as any);

    expect([...viewer.alertsBySource().keys()].sort()).toEqual(['door-a', 'room-a']);   // the other object isn't on the plan
    const activeTab = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      return (fixture.nativeElement.querySelector('.inspector-tabs .mdc-tab--active') as HTMLElement | null)?.textContent?.trim();
    };
    // Something without alerts first, so Details is open when an object with alerts is picked.
    viewer.selectedId.set('room-b');
    expect(await activeTab()).toBe('Details');
    viewer.selectedId.set('room-a');
    expect(await activeTab()).toBe('Alerts (1)');
    viewer.selectedId.set('room-b');
    expect(await activeTab()).toBe('Details');
    viewer.selectedId.set('room-a');
    expect(viewer.selectedAlerts().map((a) => a.title)).toEqual(['Records: unlocked']);
    expect(viewer.selectedAlerts()[0].controls.map((c) => c.label)).toEqual(['PES-12']);
    TestBed.tick();
    expect(viewer.inspectorTabs()).toEqual(['alerts', 'details', 'raw']);
    expect(viewer.inspectorTab()).toBe('alerts');   // an object with alerts opens on Alerts
    viewer.onInspectorTab(2);
    expect(viewer.inspectorTab()).toBe('raw');
    viewer.selectedId.set('room-b');
    expect(viewer.selectedAlerts()).toEqual([]);
    TestBed.tick();
    expect(viewer.inspectorTabs()).toEqual(['details', 'raw']);
    expect(viewer.inspectorTab()).toBe('details');  // no alerts: Details
    expect(viewer.inspectorTabIndex()).toBe(0);
  });
});

describe('PhysicalViewer — details', () => {
  it('shows only the fields a person reads, readable and in order', () => {
    TestBed.configureTestingModule({ providers: [{ provide: PhysicalDataService, useValue: {} }] });
    const viewer = TestBed.createComponent(PhysicalViewer).componentInstance as any;
    viewer.entryOf = (id: string) => (id === 'b1' ? { record: { name: 'Building 1' }, type: 'PhysicalSpace', color: null } : null);
    const rows = viewer.buildInspector({
      id: 'r1', name: 'Kitchen', revision: 3, level: '1', extent: { width: 10 }, contains: [{ id: 'x' }],
      description: 'Main kitchen', note: '  ', spaceType: 'RACK_ROW', kind: 'NETWORK_DEVICE', componentType: 'HARDWARE',
      placedIn: { id: 'b1' }, physical: true, virtual: false, sourceSystem: { name: 'Revit' },
    });
    expect(rows).toEqual([
      { label: 'Description', value: 'Main kitchen' },
      { label: 'Space type', value: 'Rack row' },
      { label: 'Kind', value: 'Network device' },
      { label: 'Component type', value: 'Hardware' },
      { label: 'Placed in', value: 'Building 1' },
      { label: 'Physical', value: 'Yes' },
      { label: 'Virtual', value: 'No' },
      { label: 'Source system', value: 'Revit' },
    ]);
    expect(viewer.buildInspector(null)).toEqual([]);
  });
});
