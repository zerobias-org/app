import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, ViewEncapsulation, computed, effect, inject, input, signal, viewChild,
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
import { PhysicalDataService, type PhysicalView } from './physical-data.service';
import { PhysicalTextPipe } from './physical-strings';
import type { PhysicalLayer, PhysicalScene } from './physical-scene';
import {
  HEIGHT_RAMP, MAGMA, PHYSICAL_THEME_IDS, PhysicalThemeId, SECOPS_DEVICE, SECOPS_LOCK, SECOPS_LOCK_LEGEND,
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
/** Link fields on a source record — shown by the linked records' names, not their raw t3 documents. */
const LINK_FIELDS = ['placedIn', 'contains', 'plans', 'spaces', 'connects', 'openings', 'file'];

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
    PhysicalTextPipe,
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
  public view = signal<PhysicalView | null>(null);
  public mode = signal<'2d' | '3d'>(PHYSICAL_VIEWER_FLAGS.defaultView);
  public layers = signal<Record<string, boolean>>(Object.fromEntries(LAYERS.map((l) => [l, true])));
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
  public inspectorTab = signal(0);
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

  constructor() {
    effect(() => {
      const boundaryId = this.boundaryId();
      const planId = this.planId();
      const planObjectId = this.planObjectId();
      if (boundaryId && planId) {
        this.load(boundaryId, planId, planObjectId);
      }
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

  public onMode(mode: '2d' | '3d'): void {
    this.mode.set(mode);
    this.scene?.setView(mode);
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

  /** Load the floor plan and hand it to the scene (created on first load, from the lazily imported scene module). */
  private async load(boundaryId: string, planId: string, planObjectId: string | null): Promise<void> {
    const token = ++this.loadToken;
    this.loading.set(true);
    try {
      const [view, sceneModule] = await Promise.all([
        this.physicalData.loadLevel(boundaryId, planId, null, planObjectId),
        this.scene ? Promise.resolve(null) : import('./physical-scene'),
      ]);
      if (token !== this.loadToken) {
        return;
      }
      if (!this.scene && sceneModule) {
        this.scene = new sceneModule.PhysicalScene(this.canvasHost().nativeElement, {
          onSelect: (id) => this.selectedId.set(id),
          onColors: (colors) => this.colors.set(colors),
          theme: this.theme(),
        });
        if (this.mode() !== '2d') {
          this.scene.setView(this.mode());
        }
      }
      this.view.set(view);
      if (!view || !this.scene) {
        return;
      }
      this.scene.setLevel(view.level);
      this.scene.setDrawing(view.drawingUrl);
      this.selectedId.set(null);
    } finally {
      if (token === this.loadToken) {
        this.loading.set(false);
      }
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

  private buildInspector(record: any): PhysicalInspectorRow[] {
    if (!record) {
      return [];
    }
    const nameOf = (id: string | null) => (id ? this.entryOf(id)?.record.name ?? id : '');
    const rows: PhysicalInspectorRow[] = [];
    for (const [key, value] of Object.entries(record)) {
      if (value == null || value === '' || key === 'name') {
        continue;
      }
      let text: string;
      if (LINK_FIELDS.includes(key)) {
        text = ([] as unknown[]).concat(value).map((l) => nameOf(linkId(l))).filter(Boolean).join(', ');
      } else if (typeof value === 'object') {
        text = JSON.stringify(value);
      } else {
        text = String(value);
      }
      if (text) {
        rows.push({ label: key, value: text });
      }
    }
    return rows;
  }
}
