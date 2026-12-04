import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, signal, untracked, viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ZbSimplePanelComponent } from '@zerobias-org/ngx-library';

import type { PhysicalScene } from '../physical/physical-scene';
import type { TruthComparison } from '../room-capture/mock-room';
import {
  EQUIPMENT_CATALOG, ROOM_SCENE_ID, ROUGH_IN_PROMPT, RoomItem, RoomLayout, RoomOpening, emptyLayout, linkItem, parseLayoutJson, specById,
  toSceneLevel,
} from '../room-capture/room-layout';

interface Photo { file: File; url: string; }
type ItemNumberField = 'x' | 'y' | 'width' | 'depth' | 'height' | 'yaw';
type RoomNumberField = 'width' | 'depth' | 'height';

const NUDGE_FT = 0.25;
/** The mock rooms (names only — the scenes load lazily with three.js). Ids match mock-room.ts MOCK_SCENARIOS. */
const MOCK_SCENARIO_NAMES = [
  { id: 'patient-room', name: 'Patient room' },
  { id: 'bar', name: 'Restaurant bar' },
] as const;
/** Saved blind rough-ins, per mock room. */
const MOCK_ROUGH_INS: Record<string, () => Promise<unknown>> = {
  'patient-room': () => import('../room-capture/mock-room-rough-in').then((m) => m.MOCK_ROUGH_IN),
  bar: () => import('../room-capture/mock-bar-rough-in').then((m) => m.MOCK_BAR_ROUGH_IN),
};
const MAX_PHOTOS = 20;

/**
 * Room capture (POC): photos of a room → Claude Code roughs in the room and the equipment in it (outside the page,
 * on the user's Claude plan, from the copied instructions) → the layout JSON is imported here → a person corrects
 * position / rotation / size and ties each item to a real-world equipment spec (whose size then wins) and asset tag.
 * The result shows live in the physical scene and downloads as JSON (the file a pipeline binding would read).
 */
@Component({
  selector: 'app-room-capture',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule, MatButtonToggleModule, MatFormFieldModule, MatIconModule, MatInputModule, MatMenuModule, MatSelectModule, MatTooltipModule,
    ZbSimplePanelComponent,
  ],
  templateUrl: './room-capture.html',
  styleUrl: './room-capture.scss',
  host: { '(document:keydown)': 'onKey($event)' },
})
export class RoomCapture {
  private readonly canvasHost = viewChild.required<ElementRef<HTMLElement>>('canvasHost');
  private scene: PhysicalScene | null = null;
  /** Re-fit the camera on the next scene update (first show, and after a rough-in) — not after each edit. */
  private fitNext = true;

  protected readonly maxPhotos = MAX_PHOTOS;
  /** The catalog grouped by where the equipment is found, for the equipment picker. */
  protected readonly catalogGroups = [...new Set(EQUIPMENT_CATALOG.map((s) => s.category))]
    .map((category) => ({ category, specs: EQUIPMENT_CATALOG.filter((s) => s.category === category) }));
  protected readonly roomId = ROOM_SCENE_ID;
  protected readonly photos = signal<Photo[]>([]);
  protected readonly layout = signal<RoomLayout>(emptyLayout());
  protected readonly selectedId = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly view = signal<'2d' | '3d'>('3d');
  protected readonly promptCopied = signal(false);
  /** The mock room whose photos are loaded (null = the user's own), so a rough-in can be scored against its layout. */
  protected readonly mockId = signal<string | null>(null);
  protected readonly mockScenarios = MOCK_SCENARIO_NAMES;
  protected readonly renderingMock = signal(false);
  protected readonly comparison = signal<TruthComparison | null>(null);

  protected readonly selectedItem = computed(() => this.layout().items.find((i) => i.id === this.selectedId()) ?? null);
  protected readonly selectedPhotos = computed(() => this.selectedItem()?.photos.join(', ') ?? '');
  protected readonly selectedSpec = computed(() => specById(this.selectedItem()?.specId ?? null) ?? null);
  protected readonly selectedOpening = computed(() => this.layout().openings.find((o) => o.id === this.selectedId()) ?? null);
  protected readonly linkedCount = computed(() => this.layout().items.filter((i) => i.specId).length);
  protected readonly itemRows = computed(() => this.layout().items.map((item) => ({ item, spec: specById(item.specId) ?? null })));

  constructor() {
    afterNextRender(() => this.initScene());
    effect(() => {
      const level = toSceneLevel(this.layout());
      const selected = untracked(this.selectedId);
      if (this.scene) {
        this.scene.setLevel(level, this.fitNext);
        this.fitNext = false;
        this.scene.select(selected);
      }
    });
    inject(DestroyRef).onDestroy(() => {
      this.photos().forEach((p) => URL.revokeObjectURL(p.url));
      this.scene?.dispose();
      this.scene = null;
    });
  }

  // ---- Photos -------------------------------------------------------------------------------------------------

  protected onPhotosPicked(event: Event): void {
    this.leaveMock();
    const input = event.target as HTMLInputElement;
    this.addPhotos(Array.from(input.files ?? []));
    input.value = '';
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.leaveMock();
    this.addPhotos(Array.from(event.dataTransfer?.files ?? []));
  }

  protected removePhoto(photo: Photo): void {
    this.mockId.set(null);
    URL.revokeObjectURL(photo.url);
    this.photos.update((list) => list.filter((p) => p !== photo));
  }

  /**
   * The whole flow in one click: a mock room's photos (rendered from a known layout), the rough-in Claude wrote from
   * those photos alone (a blind run, saved with the scenario), and its score against the known layout.
   */
  protected async loadMockRoom(scenarioId: string): Promise<void> {
    this.renderingMock.set(true);
    try {
      const [{ renderMockPhotos, compareToTruth, mockScenario }, roughIn] = await Promise.all([
        import('../room-capture/mock-room'),
        MOCK_ROUGH_INS[scenarioId]?.() ?? Promise.resolve(null),
      ]);
      const files = await renderMockPhotos(scenarioId);
      this.photos().forEach((p) => URL.revokeObjectURL(p.url));
      this.photos.set(files.map((file) => ({ file, url: URL.createObjectURL(file) })));
      this.mockId.set(scenarioId);
      this.comparison.set(null);
      this.fitNext = true;
      this.select(null);
      if (roughIn) {
        const layout = parseLayoutJson(JSON.stringify(roughIn));
        this.layout.set(layout);
        this.comparison.set(compareToTruth(layout, mockScenario(scenarioId).truth));
      } else {
        this.layout.set({ ...emptyLayout(), room: { ...mockScenario(scenarioId).truth.room, name: 'Room' } });
      }
      this.error.set(null);
    } catch (e) {
      this.error.set(`Couldn't load the mock room: ${e instanceof Error ? e.message : e}`);
    } finally {
      this.renderingMock.set(false);
    }
  }

  /** Load the mock room's true layout into the editor (to see what a perfect rough-in looks like). */
  protected async showMockTruth(): Promise<void> {
    const id = this.mockId();
    if (!id) {
      return;
    }
    const { mockScenario } = await import('../room-capture/mock-room');
    this.fitNext = true;
    this.select(null);
    this.layout.set(structuredClone(mockScenario(id).truth));
  }

  /** Copy the rough-in instructions (catalog + JSON shape) to paste into Claude Code along with the photos. */
  protected async copyPrompt(): Promise<void> {
    await navigator.clipboard.writeText(ROUGH_IN_PROMPT);
    this.promptCopied.set(true);
    setTimeout(() => this.promptCopied.set(false), 2500);
  }

  /** Load a rough-in (Claude's JSON, or a layout this page downloaded); scored when the photos are the mock room's. */
  protected async onImportPicked(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    this.error.set(null);
    try {
      const layout = parseLayoutJson(await file.text());
      this.fitNext = true;
      this.select(null);
      this.layout.set(layout);
      const mockId = this.mockId();
      if (mockId) {
        const { compareToTruth, mockScenario } = await import('../room-capture/mock-room');
        this.comparison.set(compareToTruth(layout, mockScenario(mockId).truth));
      }
    } catch (e) {
      this.error.set(`Couldn't read ${file.name}: ${e instanceof Error ? e.message : e}`);
    }
  }

  // ---- Selection / view ---------------------------------------------------------------------------------------

  protected select(id: string | null): void {
    this.selectedId.set(id);
    this.scene?.select(id, false);
  }

  protected setView(view: '2d' | '3d'): void {
    this.view.set(view);
    this.scene?.setView(view);
    this.scene?.fit(); // each view frames the room on its own
  }

  protected fit(): void {
    this.scene?.fit();
  }

  // ---- Editing ------------------------------------------------------------------------------------------------

  protected setRoom(field: RoomNumberField, event: Event): void {
    const value = Number((event.target as HTMLInputElement).value);
    if (Number.isFinite(value) && value > 0) {
      this.layout.update((l) => ({ ...l, room: { ...l.room, [field]: value } }));
    }
  }

  protected setItemNumber(id: string, field: ItemNumberField, event: Event): void {
    const value = Number((event.target as HTMLInputElement).value);
    if (Number.isFinite(value)) {
      this.updateItem(id, (i) => ({ ...i, [field]: field === 'yaw' ? norm360(value) : value }));
    }
  }

  protected setItemText(id: string, field: 'label' | 'assetTag', event: Event): void {
    const value = (event.target as HTMLInputElement).value.trim();
    this.updateItem(id, (i) => ({ ...i, [field]: field === 'assetTag' ? value || null : value }));
  }

  protected link(id: string, specId: string | null): void {
    this.updateItem(id, (i) => linkItem(i, specId));
  }

  protected nudge(id: string, dx: number, dy: number): void {
    this.updateItem(id, (i) => ({ ...i, x: round2(i.x + dx), y: round2(i.y + dy) }));
  }

  protected rotate(id: string, by: number): void {
    this.updateItem(id, (i) => ({ ...i, yaw: norm360(i.yaw + by) }));
  }

  protected addItem(): void {
    const { room } = this.layout();
    const id = `item-${Date.now()}`;
    const item: RoomItem = {
      id, label: 'New item', specId: null, assetTag: null, x: room.width / 2, y: room.depth / 2, width: 2, depth: 2, height: 3,
      yaw: 0, confidence: 'high', photos: [], notes: 'Added by hand',
    };
    this.layout.update((l) => ({ ...l, items: [...l.items, item] }));
    this.select(id);
  }

  protected removeItem(id: string): void {
    this.layout.update((l) => ({ ...l, items: l.items.filter((i) => i.id !== id) }));
    this.select(null);
  }

  protected setOpening(id: string, field: 'offset' | 'width', event: Event): void {
    const value = Number((event.target as HTMLInputElement).value);
    if (Number.isFinite(value) && value >= 0) {
      this.updateOpening(id, (o) => ({ ...o, [field]: value }));
    }
  }

  protected setOpeningWall(id: string, wall: RoomOpening['wall']): void {
    this.updateOpening(id, (o) => ({ ...o, wall }));
  }

  protected addOpening(type: RoomOpening['type']): void {
    const id = `opening-${Date.now()}`;
    this.layout.update((l) => ({ ...l, openings: [...l.openings, { id, type, wall: 'S', offset: 1, width: type === 'DOOR' ? 3.5 : 4 }] }));
    this.select(id);
  }

  protected removeOpening(id: string): void {
    this.layout.update((l) => ({ ...l, openings: l.openings.filter((o) => o.id !== id) }));
    this.select(null);
  }

  /** The corrected layout + the scene records, as the JSON a pipeline file binding would read. */
  protected download(): void {
    const layout = this.layout();
    const blob = new Blob([JSON.stringify({ layout, physical: toSceneLevel(layout) }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${layout.room.name.replace(/[^\w-]+/g, '-').toLowerCase() || 'room'}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  /** Arrow keys nudge the selected item (shift = 1 ft), R / shift+R rotate 15°, Delete removes. Not while typing. */
  protected onKey(event: KeyboardEvent): void {
    const id = this.selectedItem()?.id;
    const target = event.target as HTMLElement | null;
    if (!id || target?.closest('input, textarea, mat-select, [contenteditable]')) {
      return;
    }
    const step = event.shiftKey ? 1 : NUDGE_FT;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[event.key]) {
      this.nudge(id, ...moves[event.key]);
    } else if (event.key === 'r' || event.key === 'R') {
      this.rotate(id, event.shiftKey ? -15 : 15);
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      this.removeItem(id);
    } else {
      return;
    }
    event.preventDefault();
  }

  // ---- Private ------------------------------------------------------------------------------------------------

  private leaveMock(): void {
    if (this.mockId()) {
      this.mockId.set(null);
      this.comparison.set(null);
    }
  }

  private addPhotos(files: File[]): void {
    const room = MAX_PHOTOS - this.photos().length;
    const added = files.filter((f) => f.type.startsWith('image/')).slice(0, room).map((file) => ({ file, url: URL.createObjectURL(file) }));
    this.photos.update((list) => [...list, ...added]);
  }

  private updateItem(id: string, change: (item: RoomItem) => RoomItem): void {
    this.layout.update((l) => ({ ...l, items: l.items.map((i) => (i.id === id ? change(i) : i)) }));
  }

  private updateOpening(id: string, change: (o: RoomOpening) => RoomOpening): void {
    this.layout.update((l) => ({ ...l, openings: l.openings.map((o) => (o.id === id ? change(o) : o)) }));
  }

  private async initScene(): Promise<void> {
    const [{ PhysicalScene }, { equipmentModel }] = await Promise.all([
      import('../physical/physical-scene'),
      import('../room-capture/equipment-models'),
    ]);
    this.scene = new PhysicalScene(this.canvasHost().nativeElement, {
      onSelect: (id) => this.selectedId.set(id === ROOM_SCENE_ID ? null : id),
      // Items linked to a real-world spec show its model in 3D; unlinked items stay boxes.
      modelFor: (record) => equipmentModel(record.modelId, {
        width: record.extent?.width, depth: record.extent?.depth, height: record.extent?.height, assetTag: record.assetTag,
      }),
    });
    this.scene.setView(this.view());
    this.scene.setLevel(toSceneLevel(this.layout()));
    this.fitNext = false;
  }
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const norm360 = (deg: number) => ((Math.round(deg) % 360) + 360) % 360;
