import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, ViewEncapsulation, computed, effect, inject, input, output, signal, untracked,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTabsModule } from '@angular/material/tabs';
import { MatTooltipModule } from '@angular/material/tooltip';
import { json } from '@codemirror/lang-json';
import {
  ZbCodeEditorComponent, ZbEmptyStateContainerComponent, ZbSimpleListComponent, ZbSimpleListItemComponent, ZbSimplePanelComponent,
} from '@zerobias-org/ngx-library';
import { PhysicalDataService, type PhysicalAlert, type PhysicalLinkedPlan, type PhysicalView } from './physical-data.service';
import { PhysicalAlertList } from './physical-alert-list';
import { PhysicalFloorCarousel } from './physical-floor-carousel';
import { PhysicalTextPipe } from './physical-strings';
import type { PhysicalLayer, PhysicalScene } from './physical-scene';
import {
  HEIGHT_RAMP, MAGMA, PHYSICAL_THEME_IDS, PhysicalThemeId, SECOPS_DEVICE, SECOPS_LOCK, SECOPS_LOCK_LEGEND,
  ALERT_COLORS, ALERT_NONE, ALERT_SEVERITIES, worseSeverity,
} from './physical-themes';
import { PHYSICAL_VIEWER_FLAGS } from './physical-viewer-flags';

export interface PhysicalOutlineRow {
  id: string;
  name: string;
  type: string;
  depth: number;
  /** The color the record is drawn in, for its icon. */
  color: string | null;
}

export interface PhysicalLegendEntry {
  key: string;
  /** i18n key of the group heading the entry sits under. */
  group: string;
  /** The record class's icon, or null for a swatch-only entry. */
  icon: string | null;
  /** Display text (data values, names), or null to translate `labelKey`. */
  label: string | null;
  labelKey: string | null;
  color: string;
  /** How many records on the level are drawn in it; null where not counted. */
  count: number | null;
}

/** A continuous colour scale (height, thermal). */
export interface PhysicalLegendRamp {
  gradient: string;
  /** Scale end labels: i18n keys when `translate`, else display text. */
  low: string;
  high: string;
  translate: boolean;
  /** i18n key of the note under the scale. */
  noteKey: string;
}

export interface PhysicalInspectorRow {
  label: string;
  value: string;
}

const THEME_STORAGE_KEY = 'zb-physical-viewer-theme';
const INSPECTOR_WIDTH_STORAGE_KEY = 'zb-physical-viewer-inspector-width';
const INSPECTOR_WIDTH = { default: 364, min: 280, maxShare: 0.6 };
/** Narrower than this, the outline and inspector float over the canvas instead of sitting beside it. */
const OVERLAY_BELOW_PX = 1100;
const CATEGORY = 'Generic.PhysicalViewer.Category.';
const LEGEND = 'Generic.PhysicalViewer.ThemeLegend.';

const LAYERS: PhysicalLayer[] = ['rooms', 'zones', 'walls', 'openings', 'assets', 'objects', 'devices', 'coverage', 'labels', 'drawing', 'grid'];
const TYPE_ORDER = ['PhysicalSpace', 'PhysicalOpening', 'PhysicalAsset', 'PhysicalObject', 'SecurityDevice'] as const;
/** The inspector's tabs. */
type InspectorTab = 'alerts' | 'details' | 'raw';

/**
 * The Details tab's fields, in order. `enum` values like RACK_ROW read "Rack row", `link` shows the linked record's
 * name, `flag` reads Yes / No.
 */
const INSPECTOR_FIELDS: { key: string; label: string; format?: 'enum' | 'link' | 'flag' }[] = [
  { key: 'description', label: 'Description' },
  { key: 'note', label: 'Note' },
  { key: 'spaceType', label: 'Space type', format: 'enum' },
  { key: 'kind', label: 'Kind', format: 'enum' },
  { key: 'componentType', label: 'Component type', format: 'enum' },
  { key: 'placedIn', label: 'Placed in', format: 'link' },
  { key: 'physical', label: 'Physical', format: 'flag' },
  { key: 'virtual', label: 'Virtual', format: 'flag' },
  { key: 'sourceSystem', label: 'Source system' },
];

/** NETWORK_DEVICE → Network device. */
const humanise = (value: string): string => {
  const words = String(value).toLowerCase().replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
};

const linkId = (link: unknown): string | null =>
  link == null ? null : typeof link === 'string' ? link : (link as { id?: string }).id ?? null;

/**
 * A read-only view of one floor plan — rooms, zones, openings, assets, objects and security devices drawn in 2D / 3D
 * over the plan's drawing. Data from {@link PhysicalDataService}; the WebGL scene lives in `physical-scene.ts`, loaded
 * on demand so three.js stays out of the main bundle. Ported from the portal's zb-physical-viewer.
 */
@Component({
  selector: 'app-physical-viewer',
  imports: [
    MatButtonModule, MatButtonToggleModule, MatCheckboxModule, MatIconModule, MatMenuModule, MatTabsModule, MatTooltipModule,
    ZbCodeEditorComponent, ZbEmptyStateContainerComponent, ZbSimpleListComponent, ZbSimpleListItemComponent, ZbSimplePanelComponent,
    PhysicalTextPipe, PhysicalFloorCarousel, PhysicalAlertList,
  ],
  templateUrl: './physical-viewer.html',
  styleUrl: './physical-viewer.scss',
  // Global styles: the CSS2D labels are DOM the scene creates outside Angular's view encapsulation. Every rule is
  // scoped under `app-physical-viewer`.
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.overlay-panels]': 'overlay()',
  },
})
export class PhysicalViewer {

  public readonly boundaryId = input<string | null>(null);
  /** Source id of the floor plan to show (e.g. `plan-a/floorplan`). */
  public readonly planId = input<string | null>(null);
  /** AuditGraph object id of that plan — picks it when several pipelines collected the same source id. */
  public readonly planObjectId = input<string | null>(null);
  /** A floor picked in the floor switcher: the host shows that plan (e.g. by updating the route). */
  public readonly planSelected = output<PhysicalLinkedPlan>();

  public readonly layerKeys = LAYERS;
  public readonly themeIds = PHYSICAL_THEME_IDS.filter((id) => PHYSICAL_VIEWER_FLAGS.enabledThemes.includes(id));
  /** Demo switches (physical-viewer-flags.ts). */
  public readonly showViewToggle = PHYSICAL_VIEWER_FLAGS.viewToggle;
  public readonly showThemes = PHYSICAL_VIEWER_FLAGS.themes;
  /** Icon per class; a class not listed here has none (the template falls back). */
  public readonly typeIcons: Partial<Record<string, string>> = {
    FloorPlan: 'architecture', PhysicalSpace: 'crop_square', PhysicalOpening: 'door_front', PhysicalAsset: 'inventory_2',
    PhysicalObject: 'category', SecurityDevice: 'videocam',
  };

  public loading = signal(true);
  /** The floors linked to this plan (shared stair, shared drawing), lowest first; the carousel shows from two. */
  public floors = signal<PhysicalLinkedPlan[]>([]);
  /** The floor being shown, by source id. */
  public activeFloor = signal<string | null>(null);
  /** Floors whose level has loaded (the carousel marks the others as still loading). */
  public floorReady = signal<Record<string, boolean>>({});
  /** The carousel lists the top floor first, like a building section. */
  public floorsTopDown = computed(() => [...this.floors()].reverse());
  public belowFloorId = computed(() => this.floorNeighbour(this.activeFloor(), -1)?.id ?? null);
  public canFloorUp = computed(() => !!this.floorNeighbour(this.activeFloor(), 1));
  public canFloorDown = computed(() => !!this.floorNeighbour(this.activeFloor(), -1));
  public view = signal<PhysicalView | null>(null);
  public mode = signal<'2d' | '3d'>(PHYSICAL_VIEWER_FLAGS.defaultView);
  /** First-person walk through the plan (3D). */
  public walking = signal(false);
  /** Every layer on except the drawing underlay, which starts off (the plan reads cleaner without it). */
  public layers = signal<Record<string, boolean>>(Object.fromEntries(LAYERS.map((l) => [l, l !== 'drawing'])));
  public selectedId = signal<string | null>(null);
  public theme = signal<PhysicalThemeId>(this.storedTheme());
  /** Record id → the colour the scene draws it in under the current theme. */
  public colors = signal<Record<string, string>>({});

  public planName = computed(() => this.view()?.level.FloorPlan[0]?.name ?? '');
  public outline = computed(() => this.buildOutline(this.view()));
  public legend = computed(() => this.buildLegend(this.outline(), this.theme()));
  public legendRamp = computed(() => this.buildLegendRamp(this.theme()));
  public hasDrawing = computed(() => !!this.view()?.level.File.length);
  public showLegend = signal(false);
  public selected = computed(() => this.entryOf(this.selectedId()));
  /** The boundary's open alerts (loaded with the plan). */
  public alerts = signal<PhysicalAlert[]>([]);
  /** Alerts by the plan record they are about: subjects' object ids matched to the records' AuditGraph objects. */
  public alertsBySource = computed(() => {
    const view = this.view();
    const out = new Map<string, PhysicalAlert[]>();
    if (!view) {
      return out;
    }
    const sourceOf = new Map(Object.entries(view.objects).filter(([, o]) => o.id).map(([source, o]) => [o.id!.toString(), source]));
    for (const alert of this.alerts()) {
      for (const objectId of alert.objectIds) {
        const source = sourceOf.get(objectId);
        if (source) {
          out.set(source, [...(out.get(source) ?? []), alert]);
        }
      }
    }
    return out;
  });
  private hasSelectedAlerts = computed(() => this.selectedAlerts().length > 0);
  /** The open alerts on the selected record, or (a space) on anything in it. */
  public selectedAlerts = computed((): Array<PhysicalAlert & { color: string }> => {
    const id = this.selectedId();
    const level = this.view()?.level;
    if (!id || !level) {
      return [];
    }
    const parent = new Map<string, string | null>();
    for (const records of Object.values(level)) {
      for (const r of records as any[]) {
        parent.set(r.id, linkId(r.placedIn));
      }
    }
    const within = (source: string) => {
      for (let at: string | null | undefined = source, n = 0; at && n < 50; at = parent.get(at), n++) {
        if (at === id) {
          return true;
        }
      }
      return false;
    };
    const seen = new Map<string, PhysicalAlert>();
    for (const [source, alerts] of this.alertsBySource()) {
      if (within(source)) {
        alerts.forEach((a) => seen.set(a.id, a));
      }
    }
    return [...seen.values()]
      .sort((a, b) => ALERT_SEVERITIES.indexOf(a.severity as any) - ALERT_SEVERITIES.indexOf(b.severity as any))
      .map((a) => ({ ...a, color: ALERT_COLORS[a.severity] ?? ALERT_COLORS['Medium'] }));
  });
  /**
   * The selected object's full data: its AuditGraph version's `data` — every field the object has. Until that has
   * loaded (or when the object has no AuditGraph version), the record the scene drew from, which holds only what the
   * floor plan query fetches.
   */
  public selectedData = computed(() => this.selectedVersion()?.data ?? this.selected()?.record ?? null);
  /** The Details tab's rows, from the full object data. */
  public inspector = computed(() => this.buildInspector(this.selectedData()));
  /** The full object data as pretty JSON, for the Raw tab's read-only code editor. */
  public rawJson = computed(() => {
    const data = this.selectedData();
    return data ? JSON.stringify(data, null, 2) : '';
  });
  public readonly jsonExtensions = [json()];
  public selectedObject = computed(() => this.view()?.objects[this.selectedId() ?? ''] ?? null);
  /** The inspector folded to a thin rail. */
  public inspectorCollapsed = signal(false);
  public outlineCollapsed = signal(false);
  /** The inspector's width, set by dragging its left edge. */
  public inspectorWidth = signal(this.storedInspectorWidth());
  /** Small viewer: the outline and inspector float over the canvas ("over") instead of beside it ("side"). */
  public overlay = signal(false);
  /** The inspector's open tab. Selecting an object opens Alerts when it has any, otherwise Details. */
  public inspectorTab = signal<InspectorTab>('details');
  /** The inspector's tabs, in order: Alerts only when the selected object has alerts. */
  public inspectorTabs = computed((): InspectorTab[] => (this.hasSelectedAlerts() ? ['alerts', 'details', 'raw'] : ['details', 'raw']));
  public inspectorTabIndex = computed(() => Math.max(0, this.inspectorTabs().indexOf(this.inspectorTab())));
  /** The selected object's latest AuditGraph version — its full data feeds the Details / Raw tabs. */
  public selectedVersion = signal<any>(null);
  public versionLoading = signal(false);

  private canvasHost = viewChild.required<ElementRef<HTMLElement>>('canvasHost');
  private physicalData = inject(PhysicalDataService);
  private versionToken = 0;
  private host: ElementRef<HTMLElement> = inject(ElementRef);
  private resizeStart: { x: number; width: number } | null = null;
  private scene: PhysicalScene | null = null;
  private loadToken = 0;
  private floorsToken = 0;
  private switchToken = 0;
  /** Loaded (or loading) floors of the current set, by plan source id; cleared when another building is opened. */
  private floorViews = new Map<string, Promise<PhysicalView | null>>();
  private floorViewsDone = new Map<string, PhysicalView>();
  private floorsBoundary: string | null = null;
  private drawingUrl: string | null = null;
  /** The floor whose level is in the scene now (`activeFloor` moves first, while a switch waits for its floor). */
  private shownFloor: string | null = null;

  constructor() {
    effect(() => {
      const boundaryId = this.boundaryId();
      const planId = this.planId();
      const planObjectId = this.planObjectId();
      if (boundaryId && planId) {
        // Untracked: the loads read and write signals of their own (floors, loading, view); tracking them here would
        // re-run this effect when they change, reloading the plan in a loop.
        untracked(() => this.open(boundaryId, planId, planObjectId));
      }
    });
    effect(() => {
      const bySource = this.alertsBySource();
      untracked(() => this.pushAlerts(bySource));
    });
    // A new selection, or alerts arriving for it, opens Alerts when there are any, otherwise Details.
    effect(() => {
      this.selectedId();
      const hasAlerts = this.hasSelectedAlerts();
      untracked(() => this.inspectorTab.set(hasAlerts ? 'alerts' : 'details'));
    });
    effect(() => {
      const objectId = this.selectedObject()?.id?.toString() ?? null;
      this.loadVersion(objectId);
    });
    // Watch the viewer's own width (a dialog can be narrow on a wide screen). Entering "over" folds the outline away
    // so the canvas isn't covered; leaving it unfolds the outline again.
    const hostObserver = new ResizeObserver(([entry]) => {
      const overlay = entry.contentRect.width < OVERLAY_BELOW_PX;
      if (overlay !== this.overlay()) {
        this.overlay.set(overlay);
        this.outlineCollapsed.set(overlay);
      }
    });
    hostObserver.observe(this.host.nativeElement);
    inject(DestroyRef).onDestroy(() => {
      hostObserver.disconnect();
      this.loadToken++;
      this.scene?.dispose();
      this.scene = null;
    });
  }

  public onInspectorTab(index: number): void {
    this.inspectorTab.set(this.inspectorTabs()[index] ?? 'details');
  }

  public onMode(mode: '2d' | '3d'): void {
    if (this.walking()) {
      this.scene?.setWalk(false);
      this.walking.set(false);
    }
    this.mode.set(mode);
    this.scene?.setView(mode);
  }

  /** Walk mode on / off: first person in 3D; off leaves the 3D view where it was. */
  public onToggleWalk(): void {
    const on = !this.walking();
    this.scene?.setWalk(on);
    this.walking.set(on);
    if (on) {
      this.mode.set('3d');
    }
  }

  public onLayer(layer: PhysicalLayer, on: boolean): void {
    this.layers.update((l) => ({ ...l, [layer]: on }));
    this.scene?.setLayer(layer, on);
  }

  public onToggleDrawing(): void {
    this.onLayer('drawing', !this.layers()['drawing']);
  }

  public onTheme(theme: PhysicalThemeId): void {
    this.theme.set(theme);
    this.scene?.setTheme(theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // storage unavailable — the choice just isn't remembered
    }
  }

  public onToggleLegend(): void {
    this.showLegend.update((show) => !show);
  }

  public onFit(): void {
    this.scene?.fit();
  }

  public onOutlineSelect(id: string): void {
    this.selectedId.set(id);
    this.scene?.select(id, true);
  }

  public onToggleInspector(): void {
    this.inspectorCollapsed.update((collapsed) => !collapsed);
  }

  public onToggleOutline(): void {
    this.outlineCollapsed.update((collapsed) => !collapsed);
  }

  /** Drag the inspector's left edge: pointer capture keeps the drag on the handle while the pointer moves. */
  public onResizeStart(event: PointerEvent): void {
    if (event.button !== 0) {
      return;
    }
    (event.target as HTMLElement).setPointerCapture(event.pointerId);
    this.resizeStart = { x: event.clientX, width: this.inspectorWidth() };
    event.preventDefault();
  }

  public onResizeMove(event: PointerEvent): void {
    if (!this.resizeStart) {
      return;
    }
    const max = this.host.nativeElement.clientWidth * INSPECTOR_WIDTH.maxShare;
    const width = this.resizeStart.width + (this.resizeStart.x - event.clientX);
    this.inspectorWidth.set(Math.round(Math.max(INSPECTOR_WIDTH.min, Math.min(max, width))));
  }

  public onResizeEnd(event: PointerEvent): void {
    if (!this.resizeStart) {
      return;
    }
    (event.target as HTMLElement).releasePointerCapture?.(event.pointerId);
    this.resizeStart = null;
    try {
      localStorage.setItem(INSPECTOR_WIDTH_STORAGE_KEY, String(this.inspectorWidth()));
    } catch {
      // storage unavailable — the width just isn't remembered
    }
  }

  /**
   * Show a plan: another floor of the building already open switches in place (no reload); anything else loads from
   * scratch, then its linked floors are found and loaded in the background.
   */
  private open(boundaryId: string, planId: string, planObjectId: string | null): void {
    if (boundaryId === this.floorsBoundary && this.floors().some((f) => f.id === planId)) {
      if (planId !== this.activeFloor()) {
        this.showFloor(planId);
      }
      return;
    }
    this.floorsBoundary = boundaryId;
    this.floorViews.clear();
    this.floorViewsDone.clear();
    this.floors.set([]);
    this.floorReady.set({});
    this.activeFloor.set(planId);
    this.load(boundaryId, planId, planObjectId);
    this.loadFloors(boundaryId, planId, planObjectId);
    this.alerts.set([]);
    this.physicalData.loadAlerts(boundaryId).then((alerts) => {
      if (this.floorsBoundary === boundaryId) {
        this.alerts.set(alerts);
      }
    });
  }

  /** Load the floor plan and hand it to the scene (created on first load, from the lazily imported scene module). */
  private async load(boundaryId: string, planId: string, planObjectId: string | null): Promise<void> {
    const token = ++this.loadToken;
    this.loading.set(true);
    const levelLoad = this.physicalData.loadLevel(boundaryId, planId, null, planObjectId);
    this.rememberFloor(planId, levelLoad);
    try {
      const [view, sceneModule] = await Promise.all([
        levelLoad,
        this.scene ? Promise.resolve(null) : import('./physical-scene'),
      ]);
      if (token !== this.loadToken) {
        return;
      }
      if (!this.scene && sceneModule) {
        this.scene = new sceneModule.PhysicalScene(this.canvasHost().nativeElement, {
          onSelect: (id) => this.selectedId.set(id),
          onColors: (colors) => this.colors.set(colors),
          onWalkFloor: (step) => this.onFloorStep(step),
          theme: this.theme(),
        });
        if (this.mode() !== '2d') {
          this.scene.setView(this.mode());
        }
        for (const [layer, on] of Object.entries(this.layers())) {
          if (!on) {
            this.scene.setLayer(layer as PhysicalLayer, false);
          }
        }
      }
      this.view.set(view);
      if (!view || !this.scene) {
        return;
      }
      this.scene.setLevel(view.level);
      this.pushAlerts(this.alertsBySource());
      this.shownFloor = planId;
      this.pushMultiFloorSpaces();
      this.scene.setFloorBelow(this.loadedFloorBelow(planId));
      this.setDrawing(view.drawingUrl);
      this.selectedId.set(null);
    } finally {
      if (token === this.loadToken) {
        this.loading.set(false);
      }
    }
  }

  /** A floor picked in the carousel: switch to it in place, and tell the host (which may put it in the URL). */
  public onFloor(planId: string): void {
    if (planId !== this.activeFloor()) {
      this.showFloor(planId);
    }
  }

  /** One floor up (+1) or down (-1) from the shown one. */
  public onFloorStep(step: 1 | -1): void {
    const next = this.floorNeighbour(this.activeFloor(), step);
    if (next) {
      this.onFloor(next.id);
    }
  }

  /**
   * Switch the canvas to another floor of the building: waits for that floor if it is still loading, then swaps the
   * level in the same scene (the camera stays; in 3D the floors slide a storey) with the floor under it drawn faint.
   */
  private async showFloor(planId: string): Promise<void> {
    const floors = this.floors();
    const to = floors.findIndex((f) => f.id === planId);
    const from = floors.findIndex((f) => f.id === this.activeFloor());
    if (to < 0) {
      return;
    }
    const token = ++this.switchToken;
    this.activeFloor.set(planId);
    const view = await (this.floorViews.get(planId) ?? this.loadFloorView(floors[to]));
    if (token !== this.switchToken || !this.scene) {
      return;
    }
    if (!view) {
      console.warn('[physical] floor did not load', planId);
      return;
    }
    this.scene.switchFloor(view.level, this.loadedFloorBelow(planId), to >= from ? 'up' : 'down');
    this.shownFloor = planId;
    this.setDrawing(view.drawingUrl);
    this.view.set(view);
    this.selectedId.set(null);
    this.planSelected.emit(floors[to]);
  }

  /** The carousel's floors, then every other floor loaded in the background (nearest to the shown one first). */
  private async loadFloors(boundaryId: string, planId: string, planObjectId: string | null): Promise<void> {
    const token = ++this.floorsToken;
    const floors = await this.physicalData.linkedPlans(boundaryId, planId, planObjectId);
    if (token !== this.floorsToken) {
      return;
    }
    this.floors.set(floors);
    const here = floors.findIndex((f) => f.id === planId);
    const others = floors
      .map((floor, i) => ({ floor, distance: Math.abs(i - here) }))
      .filter(({ floor }) => floor.id !== planId)
      .sort((a, b) => a.distance - b.distance);
    for (const { floor } of others) {
      if (token !== this.floorsToken) {
        return;
      }
      if (!this.floorViews.has(floor.id)) {
        this.loadFloorView(floor);
      }
    }
  }

  private loadFloorView(floor: PhysicalLinkedPlan): Promise<PhysicalView | null> {
    const boundaryId = this.boundaryId();
    if (!boundaryId) {
      return Promise.resolve(null);
    }
    const load = this.physicalData.loadLevel(boundaryId, floor.id, null, floor.objectId).catch((error) => {
      console.warn('[physical] floor failed to load', floor.id, error);
      return null;
    });
    this.rememberFloor(floor.id, load);
    return load;
  }

  /** Keep a floor's load; once it lands, mark it ready and, if it is under the shown floor, draw it there. */
  private rememberFloor(planId: string, load: Promise<PhysicalView | null>): void {
    this.floorViews.set(planId, load);
    load.then((view) => {
      if (this.floorViews.get(planId) !== load || !view) {
        return;
      }
      this.floorViewsDone.set(planId, view);
      this.floorReady.update((ready) => ({ ...ready, [planId]: true }));
      this.pushMultiFloorSpaces();
      if (this.scene && this.floorNeighbour(this.shownFloor, -1)?.id === planId) {
        this.scene.setFloorBelow(view.level);
      }
    }, () => undefined);
  }

  /** The worst open alert on each record, for the scene's alerts theme. */
  private pushAlerts(bySource: Map<string, PhysicalAlert[]>): void {
    const worst: Record<string, string> = {};
    for (const [source, alerts] of bySource) {
      worst[source] = alerts.reduce<string | null>((w, a) => worseSeverity(w, a.severity), null) ?? 'Medium';
    }
    this.scene?.setAlerts(worst);
  }

  /** Tell the scene which spaces are on more than one loaded floor (stairwells): it draws them as stairs. */
  private pushMultiFloorSpaces(): void {
    const floorsWith = new Map<string, number>();
    for (const view of this.floorViewsDone.values()) {
      for (const space of view.level.PhysicalSpace ?? []) {
        if (!space.placedIn) {
          floorsWith.set(space.id, (floorsWith.get(space.id) ?? 0) + 1);
        }
      }
    }
    this.scene?.setMultiFloorSpaces([...floorsWith].filter(([, n]) => n > 1).map(([id]) => id));
  }

  /** The loaded level of the floor under `planId`, or null (none, or not loaded yet — it is drawn once it lands). */
  private loadedFloorBelow(planId: string): PhysicalView['level'] | null {
    const below = this.floorNeighbour(planId, -1);
    return below ? this.floorViewsDone.get(below.id)?.level ?? null : null;
  }

  private floorNeighbour(planId: string | null, step: 1 | -1): PhysicalLinkedPlan | null {
    const floors = this.floors();
    const i = floors.findIndex((f) => f.id === planId);
    return i < 0 ? null : floors[i + step] ?? null;
  }

  /** The drawing only reloads when it changes (floors of one sheet share it). */
  private setDrawing(url: string | null): void {
    if (url !== this.drawingUrl) {
      this.drawingUrl = url;
      this.scene?.setDrawing(url);
    }
  }

  private async loadVersion(objectId: string | null): Promise<void> {
    const token = ++this.versionToken;
    this.selectedVersion.set(null);
    if (!objectId) {
      this.versionLoading.set(false);
      return;
    }
    this.versionLoading.set(true);
    try {
      const latest = await this.physicalData.loadObjectVersion(objectId);
      if (token === this.versionToken) {
        this.selectedVersion.set(latest);
      }
    } catch (error) {
      console.warn('[physical] failed to load object version', error);
    } finally {
      if (token === this.versionToken) {
        this.versionLoading.set(false);
      }
    }
  }

  private storedInspectorWidth(): number {
    try {
      const stored = Number(localStorage.getItem(INSPECTOR_WIDTH_STORAGE_KEY));
      return stored >= INSPECTOR_WIDTH.min ? stored : INSPECTOR_WIDTH.default;
    } catch {
      return INSPECTOR_WIDTH.default;
    }
  }

  private storedTheme(): PhysicalThemeId {
    if (!PHYSICAL_VIEWER_FLAGS.themes) {
      return 'kind';
    }
    try {
      const stored = localStorage.getItem(THEME_STORAGE_KEY) as PhysicalThemeId;
      return PHYSICAL_VIEWER_FLAGS.enabledThemes.includes(stored) ? stored : 'kind';
    } catch {
      return 'kind';
    }
  }

  private entryOf(id: string | null): { record: any; type: string; color: string | null } | null {
    const level = this.view()?.level;
    if (!id || !level) {
      return null;
    }
    for (const [type, records] of Object.entries(level)) {
      const record = (records as any[]).find((r) => r.id === id);
      if (record) {
        return { record, type, color: this.colors()[id] ?? null };
      }
    }
    return null;
  }

  private buildOutline(view: PhysicalView | null): PhysicalOutlineRow[] {
    const colors = this.colors();
    if (!view) {
      return [];
    }
    const level = view.level;
    const records = new Map<string, { record: any; type: string }>();
    for (const type of TYPE_ORDER) {
      for (const record of level[type]) {
        records.set(record.id, { record, type });
      }
    }
    const children = new Map<string | null, string[]>();
    for (const [id, { record }] of records) {
      const parent = linkId(record.placedIn);
      const key = parent && records.has(parent) ? parent : null;
      children.set(key, [...(children.get(key) ?? []), id]);
    }
    const byName = (a: string, b: string) => {
      const ra = records.get(a);
      const rb = records.get(b);
      const ta = TYPE_ORDER.indexOf(ra?.type as any);
      const tb = TYPE_ORDER.indexOf(rb?.type as any);
      return ta - tb || String(ra?.record.name ?? a).localeCompare(String(rb?.record.name ?? b));
    };
    const rows: PhysicalOutlineRow[] = [];
    const plan = level.FloorPlan[0];
    if (plan) {
      rows.push({ id: plan.id, name: plan.name ?? plan.id, type: 'FloorPlan', depth: 0, color: null });
    }
    const walk = (parent: string | null, depth: number, seen: Set<string>) => {
      for (const id of (children.get(parent) ?? []).sort(byName)) {
        if (seen.has(id)) {
          continue;
        }
        seen.add(id);
        const found = records.get(id);
        if (!found) {
          continue;
        }
        const { record, type } = found;
        rows.push({ id, name: record.name ?? id, type, depth, color: colors[id] ?? null });
        walk(id, depth + 1, seen);
      }
    };
    walk(null, plan ? 1 : 0, new Set());
    return rows;
  }

  /**
   * The legend for the current theme. Themes that colour by data value list each colour drawn on this level, grouped
   * by class, with the values that use it; "By room" lists the top-level rooms; security ops lists door locks and
   * device roles. Height and thermal are a scale ({@link buildLegendRamp}) and list nothing here.
   */
  private buildLegend(rows: PhysicalOutlineRow[], theme: PhysicalThemeId): PhysicalLegendEntry[] {
    if (theme === 'height' || theme === 'thermal') {
      return [];
    }
    if (theme === 'alerts') {
      const counts = new Map<string, number>();
      for (const alerts of this.alertsBySource().values()) {
        const worst = alerts.reduce<string | null>((w, a) => worseSeverity(w, a.severity), null) ?? 'Medium';
        counts.set(worst, (counts.get(worst) ?? 0) + 1);
      }
      const rowsFor = ALERT_SEVERITIES.filter((s) => counts.has(s)).map((s) => ({
        key: `alert:${s}`, group: LEGEND + 'Alerts', icon: null, label: s, labelKey: null, color: ALERT_COLORS[s], count: counts.get(s)!,
      }));
      return [...rowsFor,
        { key: 'alert:none', group: LEGEND + 'Alerts', icon: null, label: 'No open alert', labelKey: null, color: ALERT_NONE.other, count: null }];
    }
    if (theme === 'secops') {
      const locks = SECOPS_LOCK_LEGEND.map(([lock, suffix]) => ({
        key: `lock:${lock}`, group: LEGEND + 'Doors', icon: null, label: null, labelKey: LEGEND + suffix, color: SECOPS_LOCK[lock], count: null,
      }));
      const devices = SECOPS_DEVICE.map(([, color, suffix]) => ({
        key: `device:${suffix}`, group: LEGEND + 'Devices', icon: null, label: null, labelKey: LEGEND + suffix, color, count: null,
      }));
      return [...locks, ...devices];
    }
    const entries = new Map<string, PhysicalLegendEntry & { values: Set<string> }>();
    for (const row of rows) {
      if (!row.color) {
        continue;
      }
      if (theme === 'room') {
        if (row.type !== 'PhysicalSpace' || row.depth !== 1) {
          continue; // one entry per top-level room
        }
        entries.set(row.id, {
          key: row.id, group: CATEGORY + 'PhysicalSpace', icon: this.typeIcons[row.type] ?? null, label: row.name, labelKey: null,
          color: row.color, count: null, values: new Set(),
        });
        continue;
      }
      const record = this.entryOf(row.id)?.record;
      const value = row.type === 'PhysicalSpace' ? record?.spaceType ?? 'ROOM'
        : row.type === 'PhysicalOpening' ? record?.entryType
        : row.type === 'PhysicalAsset' || row.type === 'PhysicalObject' ? record?.kind ?? 'OTHER'
        : null;
      const key = `${row.type}:${row.color}`;
      let entry = entries.get(key);
      if (!entry) {
        entry = { key, group: CATEGORY + row.type, icon: this.typeIcons[row.type] ?? null, label: null, labelKey: CATEGORY + row.type, color: row.color, count: 0, values: new Set() };
        entries.set(key, entry);
      }
      entry.count = (entry.count ?? 0) + 1;
      if (value) {
        entry.values.add(humanise(value));
      }
    }
    return [...entries.values()]
      .map(({ values, ...entry }) => (values.size ? { ...entry, label: [...values].sort().join(', '), labelKey: null } : entry))
      .sort((a, b) => TYPE_ORDER.indexOf(a.group.slice(CATEGORY.length) as any) - TYPE_ORDER.indexOf(b.group.slice(CATEGORY.length) as any)
        || (a.label ?? '').localeCompare(b.label ?? ''));
  }

  private buildLegendRamp(theme: PhysicalThemeId): PhysicalLegendRamp | null {
    if (theme === 'height') {
      return {
        gradient: `linear-gradient(to right, ${HEIGHT_RAMP.map(([ft, color]) => `${color} ${(ft / HEIGHT_RAMP[HEIGHT_RAMP.length - 1][0]) * 100}%`).join(', ')})`,
        low: `${HEIGHT_RAMP[0][0]} ft`, high: `${HEIGHT_RAMP[HEIGHT_RAMP.length - 1][0]}+ ft`, translate: false, noteKey: LEGEND + 'HeightNote',
      };
    }
    if (theme === 'thermal') {
      return { gradient: `linear-gradient(to right, ${MAGMA.join(', ')})`, low: LEGEND + 'Cool', high: LEGEND + 'Hot', translate: true, noteKey: LEGEND + 'ThermalNote' };
    }
    return null;
  }

  /** Only the fields a person reads; everything else is on the Raw tab. Empty fields are left out. */
  private buildInspector(record: any): PhysicalInspectorRow[] {
    if (!record) {
      return [];
    }
    const text = (value: unknown): string => (value != null && typeof value === 'object'
      ? String((value as { name?: unknown }).name ?? (value as { id?: unknown }).id ?? JSON.stringify(value))
      : String(value ?? '')).trim();
    const format = (value: unknown, as?: 'enum' | 'link' | 'flag'): string => {
      if (value == null || value === '') {
        return '';
      }
      if (as === 'flag') {
        return value === true || value === 'true' ? 'Yes' : 'No';
      }
      if (as === 'link') {
        const id = linkId(value);
        return id ? this.entryOf(id)?.record.name ?? text(value) : '';
      }
      const plain = text(value);
      return as === 'enum' && plain ? humanise(plain) : plain;
    };
    return INSPECTOR_FIELDS
      .map(({ key, label, format: as }) => ({ label, value: format(record[key], as) }))
      .filter((row) => row.value !== '');
  }
}
