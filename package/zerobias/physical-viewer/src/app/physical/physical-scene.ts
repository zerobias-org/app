import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { defaultShape } from './default-shapes';
import { stairLayout, type StairEntry } from './stair-layout';
import { PHYSICAL_THEMES, PhysicalThemeConfig, PhysicalThemeId, paintColor, strictestLock, worseSeverity } from './physical-themes';

/*
 * The physical scene: a read-only WebGL view of one level of zerobias.base physical data (FloorPlan, PhysicalSpace,
 * PhysicalOpening, PhysicalAsset, PhysicalObject, SecurityDevice + the drawing File). Ported from the floor-planner
 * POC (playground/zb_poc_floor_planner). Framework-free on purpose: the Angular component loads this module with a
 * dynamic import so three.js lands in its own chunk.
 *
 * Model (source records, links by source id, t3 documents as `zerobias_zerobias_base_schema_<doc>`):
 *   1 world unit = 1 foot; drawing x → three x, drawing y (down) → three z, height → three y. World origin = the
 *   plan calibration origin on the drawing. Every object is a THREE.Group at its top-left corner, nested under its
 *   parent's group, so `placedIn` placements compose exactly like the data (yaw turns about that corner).
 */

export const T3 = 'zerobias_zerobias_base_schema_';
const TYPES = ['PhysicalSpace', 'PhysicalOpening', 'PhysicalAsset', 'PhysicalObject', 'SecurityDevice'] as const;
type PhysicalType = typeof TYPES[number] | 'FloorPlan';

export interface PhysicalSceneLevel {
  FloorPlan: any[];
  PhysicalSpace: any[];
  PhysicalOpening: any[];
  PhysicalAsset: any[];
  PhysicalObject: any[];
  SecurityDevice: any[];
  File?: any[];
}

export type PhysicalLayer = 'rooms' | 'zones' | 'walls' | 'openings' | 'assets' | 'objects' | 'devices' | 'coverage' | 'labels' | 'drawing' | 'grid';

export interface PhysicalSceneOptions {
  /** Walk mode reached the middle of a stair: the host shows the floor above (+1) or below (-1), if there is one. */
  onWalkFloor?: (step: 1 | -1) => void;
  /** Default shapes for everyday items (bed, sofa, table, …) where `modelFor` gives none. On unless set false. */
  defaultShapes?: boolean;
  /** A selection made in the scene (null = cleared). */
  onSelect?: (id: string | null) => void;
  /** The colour each record is drawn in under the current theme (record id → colour), after every change. */
  onColors?: (colors: Record<string, string>) => void;
  theme?: PhysicalThemeId;
  /**
   * The real-world 3D model of a record, drawn instead of its box in 3D (centred on x / z, base at y = 0, width along
   * x, depth along z, in feet). The box stays as an invisible pick / highlight target. Null = draw the box.
   */
  modelFor?: (record: any) => THREE.Object3D | null;
}

const UNIT_TO_FT: Record<string, number> = { FOOT: 1, INCH: 1 / 12, METRE: 3.28084, CENTIMETRE: 0.0328084, MILLIMETRE: 0.00328084 };
const COMPASS: Record<string, number> = { N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315 };
const WALL_HEIGHT = 8;
/** Height of one storey when floors are stacked (ft): the floor below sits this far down. */
const STOREY = 10;
/** How much of its own opacity the floor below keeps. */
const BELOW_OPACITY = 0.14;
/** Floor switch slide (3D), ms. */
const SLIDE_MS = 450;
/** Top of a doorway (ft): the wall carries on above it as a header. */
const DOOR_HEAD = 7;
/** Walk mode: eye height, body radius (ft), walking / running speed (ft/s), how near a door must be to open it. */
const EYE_FT = 5.4;
const BODY_FT = 0.8;
const WALK_FTS = 6;
const RUN_FTS = 13;
const REACH_FT = 5;
/** Mouse-look sensitivity (PointerLockControls' default is 1, which turns too fast for a floor plan). */
const LOOK_SPEED = 0.5;
/** A space named like a stair (or drawn on several floors) gets the default stair; its own step objects are not drawn. */
const STAIR_NAME = /\bstair/i;
const STAIR_PART = /\b(stair|steps?|treads?|flights?|landing)\b/i;
const WALL_THICKNESS = 0.25;
const ORTHO_HALF = 60;
const FLAT_PATTERN = /\b(rugs?|carpets?|mats?|runners?)\b/i;

const deg = (d: number) => (d * Math.PI) / 180;
const linkId = (link: unknown): string | null =>
  link == null ? null : typeof link === 'string' ? link : (link as { id?: string }).id ?? null;
const linkDoc = (link: unknown, name: string): any => (link && typeof link === 'object' ? (link as any)[T3 + name] : undefined);
const toFt = (v: unknown, unit?: string): number | null =>
  v == null || Number.isNaN(Number(v)) ? null : Number(v) * (UNIT_TO_FT[unit ?? 'FOOT'] ?? 1);

interface Pt { x: number; y: number; }

const EPS = 1e-6;

/** True when two non-adjacent edges of the closed polygon cross (a bow-tie / hourglass). */
function selfIntersects(pts: Pt[]): boolean {
  const n = pts.length;
  const cross = (a: Pt, b: Pt, c: Pt) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) {
        continue; // adjacent through the closing edge
      }
      const c = pts[j];
      const d = pts[(j + 1) % n];
      const d1 = cross(c, d, a);
      const d2 = cross(c, d, b);
      const d3 = cross(a, b, c);
      const d4 = cross(a, b, d);
      if (((d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS)) && ((d3 > EPS && d4 < -EPS) || (d3 < -EPS && d4 > EPS))) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Rebuild the ring of a rectilinear polygon from an unordered vertex set: every corner meets exactly one other corner
 * along its column and one along its row, so pairing sorted columns and rows gives the edges uniquely.
 */
function orderOrthogonal(pts: Pt[]): Pt[] | null {
  const n = pts.length;
  if (n < 4 || n % 2) {
    return null;
  }
  const idx = pts.map((_, i) => i);
  const pair = (major: 'x' | 'y', minor: 'x' | 'y'): number[] | null => {
    const sorted = [...idx].sort((a, b) => pts[a][major] - pts[b][major] || pts[a][minor] - pts[b][minor]);
    const mate = new Array<number>(n);
    for (let k = 0; k < n; k += 2) {
      const a = sorted[k];
      const b = sorted[k + 1];
      if (Math.abs(pts[a][major] - pts[b][major]) > EPS) {
        return null; // not rectilinear
      }
      mate[a] = b;
      mate[b] = a;
    }
    return mate;
  };
  const vertical = pair('x', 'y');
  const horizontal = pair('y', 'x');
  if (!vertical || !horizontal) {
    return null;
  }
  const ring: Pt[] = [];
  let cur = 0;
  let useVertical = true;
  for (let k = 0; k < n; k++) {
    ring.push(pts[cur]);
    cur = (useVertical ? vertical : horizontal)[cur];
    useVertical = !useVertical;
  }
  return cur === 0 && !selfIntersects(ring) ? ring : null;
}

/**
 * Polygon vertices as a ring. Collected footprints can arrive with their vertex order lost (the AuditGraph hands the
 * array back sorted by x, then y), which draws as a bow-tie. Rings that are already simple are kept as given.
 */
function asRing(pts: Pt[]): Pt[] {
  if (pts.length < 4 || !selfIntersects(pts)) {
    return pts;
  }
  const orthogonal = orderOrthogonal(pts);
  if (orthogonal) {
    return orthogonal;
  }
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  return [...pts].sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
}

export class PhysicalScene {

  private level: PhysicalSceneLevel | null = null;
  /** The floor under the shown one, drawn faint a storey down; nothing above the shown floor is drawn. */
  private below: PhysicalSceneLevel | null = null;
  private ghost = new THREE.Group();
  /**
   * Root spaces of the shown floor that are also on the floor below (a stairwell through both storeys): drawn from the
   * lower floor's level, so upstairs you look down the stairwell, and not drawn again in the faint floor below.
   */
  private shared = new Set<string>();
  /** Spaces drawn on more than one floor of the building (from the viewer, as floors load): stairwells. */
  private multiFloor = new Set<string>();
  /** Open alerts: source id → worst severity on that record (from the viewer); rolled up into its spaces. */
  private alerts = new Map<string, string>();
  private alertRollup = new Map<string, string>();

  // Doors that open (walk mode): each operable door's leaf on a pivot, how open it is (0..1) and where it is going.
  private doorLeaves = new Map<string, { pivot: THREE.Group; angle: number; slide: THREE.Vector3 | null; centre: Pt }>();
  private doorOpen = new Map<string, number>();
  private doorTarget = new Map<string, number>();

  // Walk mode: first person through the plan, walls and closed doors in the way, up and down the stair.
  private walking = false;
  private pointerLock: PointerLockControls | null = null;
  private keys = new Set<string>();
  private walkClock = new THREE.Clock();
  /** Wall pieces (plan ft) a walker can't pass; a door's piece only while it is closed. */
  private walkWalls: Array<{ a: Pt; b: Pt; door?: string }> = [];
  /** Stair treads and landings (plan ft) with the height of their top, world y. */
  private walkTreads: Array<{ x0: number; z0: number; x1: number; z1: number; top: number }> = [];
  private floorRequest: 1 | -1 | null = null;
  /** True while the floor below is being built: nothing of it is walked on, walked into or opened. */
  private buildingGhost = false;
  /** A floor switch in progress: both floors slide one storey (3D only). */
  private slide: { t0: number; from: number } | null = null;
  private index = new Map<string, any>();
  private typeOf = new Map<string, PhysicalType>();
  private children = new Map<string, string[]>();
  private groups = new Map<string, THREE.Group>();
  private primary = new Map<string, THREE.Mesh>();
  private pickables: THREE.Mesh[] = [];

  private selectedId: string | null = null;
  private hoverId: string | null = null;
  private view: '2d' | '3d' = '2d';
  private layers: Record<PhysicalLayer, boolean> = {
    rooms: true, zones: true, walls: true, openings: true, assets: true, objects: true, devices: true, coverage: true,
    labels: true, drawing: true, grid: true,
  };
  private drawing: THREE.Texture | null = null;
  private themeId: PhysicalThemeId = 'kind';
  private colors = new Map<string, string>();
  private lastColors = '';
  private sun = new THREE.DirectionalLight(0xffffff, 0.9);
  private ambient = new THREE.AmbientLight(0xffffff, 0.8);
  /** Walk mode: a lamp on the walker, so nearer surfaces are lighter and corners read. */
  private headlamp = new THREE.PointLight(0xffffff, 60, 60, 1.6);

  private renderer: THREE.WebGLRenderer;
  private labelRenderer: CSS2DRenderer;
  private scene = new THREE.Scene();
  private world = new THREE.Group();
  private helpers = new THREE.Group();
  private orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1000, 5000);
  private perspCam = new THREE.PerspectiveCamera(45, 1, 0.5, 5000);
  private camera: THREE.Camera = this.orthoCam;
  private controls: OrbitControls | null = null;
  private raycaster = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private resizeObserver: ResizeObserver;
  private frame = 0;
  private needsRender = true;
  private lastView = '';
  private downAt: { x: number; y: number } | null = null;
  /** The ring under the selection: pulses out, then breathes. */
  private selectionRing: { mesh: THREE.Mesh; t0: number; radius: number } | null = null;
  /** Fat-line materials draw in pixels, so they need the canvas size; kept to update on resize. */
  private lineMaterials: LineMaterial[] = [];
  /** The thin outline drawn round the hovered object. */
  private hoverOutline: LineSegments2 | null = null;
  private disposed = false;

  constructor(private container: HTMLElement, private options: PhysicalSceneOptions = {}) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.domElement.style.display = 'block';
    container.appendChild(this.renderer.domElement);

    this.labelRenderer = new CSS2DRenderer();
    // Labels sit over the theme's overlay effects (scanlines etc.), which sit over the canvas.
    Object.assign(this.labelRenderer.domElement.style, { position: 'absolute', top: '0', left: '0', pointerEvents: 'none', zIndex: '1' });
    container.appendChild(this.labelRenderer.domElement);

    this.scene.add(this.ambient);
    this.sun.position.set(80, 200, 120);
    this.scene.add(this.sun, this.sun.target, this.world, this.helpers, this.ghost);
    this.ghost.position.y = -STOREY;
    this.orthoCam.up.set(0, 0, -1);

    // A lost context is restored by the browser if we ask; rebuild once it is back.
    this.renderer.domElement.addEventListener('webglcontextlost', (ev) => ev.preventDefault());
    this.renderer.domElement.addEventListener('webglcontextrestored', () => !this.disposed && this.rebuild());

    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.addEventListener('pointermove', this.onPointerMove);
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.addEventListener('pointerleave', this.onPointerLeave);
    this.renderer.domElement.addEventListener('dblclick', this.onDoubleClick);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.themeId = options.theme ?? 'kind';
    this.applyClearColor();
    this.setView('2d', false);
    this.animate();
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------------------------------------------

  /** Show a level. `fit` = false keeps the camera where it is (an editor re-showing the same room after a change). */
  public setLevel(level: PhysicalSceneLevel, fit = true): void {
    this.level = level;
    this.reindex();
    this.rebuild();
    if (fit) {
      this.fit();
    }
  }

  /** The floor under the shown one (another level of the same building), or null: drawn faint, a storey down, and
   *  not selectable. Its records are placed by its own plan, so floors line up when their plans share an origin. */
  public setFloorBelow(level: PhysicalSceneLevel | null): void {
    this.below = level;
    this.rebuild();
  }

  /**
   * Show another floor of the same building in place: the camera stays, the selection clears, and in 3D both floors
   * slide a storey — `up` when the new floor is above the old one (the old floor sinks to become the faint floor below).
   */
  public switchFloor(level: PhysicalSceneLevel, below: PhysicalSceneLevel | null, direction: 'up' | 'down'): void {
    this.level = level;
    this.below = below;
    this.selectedId = null;
    this.reindex();
    this.rebuild();
    this.slide = this.view === '3d' && !this.walking ? { t0: performance.now(), from: direction === 'up' ? STOREY : -STOREY } : null;
    this.applySlide(performance.now());
    if (this.walking) {
      // The new floor is drawn at height 0: the walker keeps their height in the building.
      this.perspCam.position.y += direction === 'up' ? -STOREY : STOREY;
      this.floorRequest = null;
    }
  }

  /**
   * First-person walk through the plan (3D). Click the view to look around (pointer lock), W A S D / arrows to move,
   * Shift to run, E or a click to open or close the door ahead; walking up or down the stair moves to that floor.
   */
  public setWalk(on: boolean): void {
    if (on === this.walking) {
      return;
    }
    if (on) {
      this.walking = true;
      if (this.view !== '3d') {
        this.setView('3d', false);
      }
      this.camera = this.perspCam;
      this.perspCam.fov = 70;
      this.perspCam.near = 0.1;
      this.perspCam.updateProjectionMatrix();
      if (this.controls) {
        this.controls.enabled = false;
      }
      this.rebuild();
      const start = this.walkStart();
      this.perspCam.position.set(start.x, this.groundAt(start.x, start.y) + EYE_FT, start.y);
      this.perspCam.rotation.set(0, 0, 0, 'YXZ');
      if (!this.pointerLock) {
        this.pointerLock = new PointerLockControls(this.perspCam, this.renderer.domElement);
        this.pointerLock.pointerSpeed = LOOK_SPEED;
      }
      this.ambient.intensity = 0.35;
      this.scene.add(this.perspCam);
      this.perspCam.add(this.headlamp);
      window.addEventListener('keydown', this.onWalkKeyDown);
      window.addEventListener('keyup', this.onWalkKeyUp);
      this.walkClock.getDelta();
    } else {
      this.walking = false;
      this.pointerLock?.unlock();
      this.keys.clear();
      window.removeEventListener('keydown', this.onWalkKeyDown);
      window.removeEventListener('keyup', this.onWalkKeyUp);
      this.ambient.intensity = 0.8;
      this.perspCam.remove(this.headlamp);
      this.scene.remove(this.perspCam);
      this.perspCam.fov = 45;
      this.perspCam.near = 0.5;
      this.perspCam.updateProjectionMatrix();
      this.setView('3d', false);
    }
    this.needsRender = true;
  }

  public isWalking(): boolean {
    return this.walking;
  }

  /** Open alerts by record (source id → worst severity), for the alerts theme. */
  public setAlerts(bySource: Record<string, string>): void {
    this.alerts = new Map(Object.entries(bySource));
    this.rebuild();
  }

  /** The spaces that are on more than one floor plan of the building; each is drawn as a stair. */
  public setMultiFloorSpaces(ids: Iterable<string>): void {
    const next = new Set(ids);
    if (next.size === this.multiFloor.size && [...next].every((id) => this.multiFloor.has(id))) {
      return;
    }
    this.multiFloor = next;
    this.rebuild();
  }

  public setView(view: '2d' | '3d', keepTarget = true): void {
    const target = keepTarget && this.controls ? this.controls.target.clone() : new THREE.Vector3();
    target.y = 0;
    this.view = view;
    if (view === '2d') {
      this.camera = this.orthoCam;
      this.orthoCam.position.set(target.x, 600, target.z);
      this.orthoCam.lookAt(target);
    } else {
      this.camera = this.perspCam;
      this.perspCam.position.set(target.x - 70, 110, target.z + 130);
      this.perspCam.lookAt(target);
    }
    this.makeControls(target);
    this.resize();
    this.rebuild();
  }

  public setLayer(layer: PhysicalLayer, on: boolean): void {
    this.layers[layer] = on;
    this.rebuild();
  }

  public setTheme(theme: PhysicalThemeId): void {
    this.themeId = PHYSICAL_THEMES[theme] ? theme : 'kind';
    this.applyClearColor();
    this.rebuild();
  }

  public getLayers(): Record<PhysicalLayer, boolean> {
    return { ...this.layers };
  }

  /** Load the drawing image as an underlay, placed by the plan's calibration. */
  public setDrawing(url: string | null): void {
    if (!url) {
      this.drawing?.dispose();
      this.drawing = null;
      this.rebuild();
      return;
    }
    new THREE.TextureLoader().load(url, (tex) => {
      if (this.disposed) {
        return;
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      this.drawing?.dispose();
      this.drawing = tex;
      this.rebuild();
    }, undefined, () => console.warn('[physical] drawing failed to load'));
  }

  /** Select an object (or clear). `focus` also frames the camera on it. */
  public select(id: string | null, focus = false): void {
    this.selectedId = id && this.index.has(id) ? id : null;
    this.rebuild();
    if (focus && this.selectedId) {
      this.focusId(this.selectedId);
    }
  }

  /** The object the view was opened from: select it and frame it (the selection ring pulses on any selection). */
  public highlight(id: string | null): void {
    if (!id || !this.index.has(id)) {
      return;
    }
    this.select(id, true);
  }

  public fit(): void {
    const box = new THREE.Box3();
    for (const id of this.rootIds()) {
      const g = this.groups.get(id);
      if (g) {
        box.expandByObject(g);
      }
    }
    if (box.isEmpty()) {
      box.setFromCenterAndSize(new THREE.Vector3(50, 0, 50), new THREE.Vector3(100, 1, 100));
    }
    this.focusBox(box);
  }

  public record(id: string): any {
    return this.index.get(id);
  }

  public typeOfId(id: string): PhysicalType | undefined {
    return this.typeOf.get(id);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.removeSelectionRing();
    this.resizeObserver.disconnect();
    this.controls?.dispose();
    this.clearGroup(this.world);
    this.clearGroup(this.helpers);
    this.clearGroup(this.ghost);
    window.removeEventListener('keydown', this.onWalkKeyDown);
    window.removeEventListener('keyup', this.onWalkKeyUp);
    this.pointerLock?.dispose();
    this.drawing?.dispose();
    this.renderer.dispose();
    // dispose() frees three's GPU resources but not the context itself, which otherwise lives on until garbage
    // collection; Chrome caps live contexts per page and, after enough losses, turns WebGL off until a restart.
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
    this.labelRenderer.domElement.remove();
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Model
  // ---------------------------------------------------------------------------------------------------------------

  private plan(): any {
    return this.level?.FloorPlan?.[0] ?? null;
  }

  private reindex(): void {
    this.index.clear();
    this.typeOf.clear();
    this.children.clear();
    const plan = this.plan();
    if (plan) {
      this.index.set(plan.id, plan);
      this.typeOf.set(plan.id, 'FloorPlan');
    }
    for (const t of TYPES) {
      for (const o of this.level?.[t] ?? []) {
        this.index.set(o.id, o);
        this.typeOf.set(o.id, t);
      }
    }
    for (const t of TYPES) {
      for (const o of this.level?.[t] ?? []) {
        const p = linkId(o.placedIn);
        if (p && this.index.has(p)) {
          const siblings = this.children.get(p) ?? [];
          siblings.push(o.id);
          this.children.set(p, siblings);
        }
      }
    }
  }

  private planScale() {
    const plan = this.plan() ?? {};
    const c = plan.calibration ?? {};
    const ext = plan.extent ?? {};
    const widthFt = toFt(ext.width, ext.unit) || 100;
    const imageWidth = c.imageWidth || widthFt * 12;
    return {
      pxPerFt: imageWidth / widthFt,
      originX: c.originX || 0,
      originY: c.originY || 0,
      imageWidth,
      imageHeight: c.imageHeight || imageWidth,
    };
  }

  private planEntry(spaceId: string): any {
    return this.plan()?.spaces?.find((l: unknown) => linkId(l) === spaceId) ?? null;
  }

  private isRootSpace(o: any): boolean {
    const p = linkId(o.placedIn);
    return this.typeOf.get(o.id) === 'PhysicalSpace' && !(p && this.index.has(p));
  }

  private rootIds(): string[] {
    const ids: string[] = [];
    for (const t of TYPES) {
      for (const o of this.level?.[t] ?? []) {
        const p = linkId(o.placedIn);
        if (!p || !this.index.has(p)) {
          ids.push(o.id);
        }
      }
    }
    return ids;
  }

  private ancestors(id: string): string[] {
    const out: string[] = [];
    let cur = linkId(this.index.get(id)?.placedIn);
    while (cur && this.index.has(cur) && !out.includes(cur)) {
      out.push(cur);
      cur = linkId(this.index.get(cur).placedIn);
    }
    return out;
  }

  private theme(): PhysicalThemeConfig {
    return PHYSICAL_THEMES[this.themeId] ?? PHYSICAL_THEMES.kind;
  }

  /** The colour a record is drawn in under the current theme; remembered for the outline / legend. */
  private paint(o: any, t: PhysicalType): string {
    const roots = (this.level?.PhysicalSpace ?? []).filter((s) => this.isRootSpace(s)).map((s) => s.id).sort();
    const chain = this.ancestors(o.id);
    const top = t === 'PhysicalSpace' ? 0 : this.localPlacement(o).z + this.sizeFt(o).h;
    const color = paintColor(this.themeId, o, t, {
      rootIndex: roots.indexOf(chain.length ? chain[chain.length - 1] : o.id),
      top,
      lock: t === 'PhysicalOpening' ? strictestLock(o) : null,
      alert: this.alertRollup.get(o.id) ?? null,
    });
    this.colors.set(o.id, color);
    return color;
  }

  private defaultHeight(o: any, t: PhysicalType): number {
    if ((t === 'PhysicalAsset' || t === 'PhysicalObject') && FLAT_PATTERN.test(o.name ?? '')) {
      return 0.05;
    }
    if (t === 'PhysicalSpace') {
      return WALL_HEIGHT;
    }
    if (t === 'PhysicalOpening') {
      return o.entryType === 'WINDOW' ? 4 : 7;
    }
    if (t === 'SecurityDevice') {
      return 0.4;
    }
    if (t === 'PhysicalObject') {
      return ({ FIXTURE: 2, OTHER: 1 } as Record<string, number>)[o.kind] ?? 1.5;
    }
    return ({ FURNITURE: 2.5, FIXTURE: 3, EQUIPMENT: 4, OTHER: 1.5 } as Record<string, number>)[o.kind] ?? 2.5;
  }

  private sizeFt(o: any): { w: number; d: number; h: number } {
    const t = this.typeOf.get(o.id);
    const ext = o.extent ?? {};
    let w = toFt(ext.width, ext.unit);
    let d = toFt(ext.depth, ext.unit);
    if ((w == null || d == null) && t === 'PhysicalSpace') {
      const pp = linkDoc(this.planEntry(o.id), 'planPosition');
      if (pp) {
        const s = this.planScale();
        w ??= pp.width / s.pxPerFt;
        d ??= pp.height / s.pxPerFt;
      }
    }
    return { w: w ?? 2, d: d ?? 2, h: toFt(ext.height, ext.unit) ?? this.defaultHeight(o, t ?? 'PhysicalObject') };
  }

  private localPlacement(o: any): { x: number; y: number; z: number; yaw: number } {
    const t = this.typeOf.get(o.id);
    if (this.isRootSpace(o)) {
      const pp = linkDoc(this.planEntry(o.id), 'planPosition');
      const s = this.planScale();
      return pp ? { x: (pp.x - s.originX) / s.pxPerFt, y: (pp.y - s.originY) / s.pxPerFt, z: 0, yaw: 0 } : { x: 0, y: 0, z: 0, yaw: 0 };
    }
    const p = linkDoc(o.placedIn, 'placement') ?? {};
    const parent = this.index.get(linkId(o.placedIn) ?? '');
    const ps = parent ? this.sizeFt(parent) : { w: 0, d: 0, h: 0 };
    const unit = p.unit ?? 'FOOT';
    const conv = (v: unknown, axis: number): number => (unit === 'PERCENT' ? ((Number(v) || 0) / 100) * axis : toFt(v || 0, unit) ?? 0);
    let z = p.z != null ? conv(p.z, ps.h) : 0;
    if (p.z == null) {
      if (t === 'PhysicalOpening' && o.entryType === 'WINDOW') {
        z = 3;
      }
      if (t === 'SecurityDevice') {
        z = (o.mount ?? 'CEILING') === 'CEILING' ? WALL_HEIGHT - 0.5 : o.mount === 'WALL' ? 6 : 0;
      }
    }
    return { x: conv(p.x, ps.w), y: conv(p.y, ps.d), z, yaw: Number(p.yaw) || 0 };
  }

  private footprintPoints(o: any): Pt[] {
    const sz = this.sizeFt(o);
    const fp = o.footprint;
    if (fp?.kind === 'POLYGON' && fp.vertices?.length >= 3) {
      return asRing(fp.vertices.map((v: any) => ({ x: toFt(v.x, fp.unit) ?? 0, y: toFt(v.y, fp.unit) ?? 0 })));
    }
    if (fp?.kind === 'CIRCLE' || fp?.kind === 'ELLIPSE') {
      const rx = fp.kind === 'CIRCLE' ? toFt(fp.radius, fp.unit) ?? sz.w / 2 : (toFt(fp.width, fp.unit) ?? sz.w) / 2;
      const ry = fp.kind === 'CIRCLE' ? rx : (toFt(fp.depth, fp.unit) ?? sz.d) / 2;
      return Array.from({ length: 32 }, (_, i) => {
        const a = (i / 32) * Math.PI * 2;
        return { x: sz.w / 2 + Math.cos(a) * rx, y: sz.d / 2 + Math.sin(a) * ry };
      });
    }
    return [{ x: 0, y: 0 }, { x: sz.w, y: 0 }, { x: sz.w, y: sz.d }, { x: 0, y: sz.d }];
  }

  private coveragePoints(shape: any, sz: { w: number; d: number }): Pt[] {
    const c = { x: sz.w / 2, y: sz.d / 2 };
    const unit = shape.unit ?? 'FOOT';
    if (shape.kind === 'ARC') {
      const r = toFt(shape.radius, unit) ?? 20;
      const span = Number(shape.angle) || 90;
      const f = String(shape.facing ?? 'S').toUpperCase();
      const head = f in COMPASS ? COMPASS[f] : Number(f) || 0;
      const pts = [c];
      for (let i = 0; i <= 24; i++) {
        const a = deg(head - span / 2 + (span * i) / 24);
        pts.push({ x: c.x + r * Math.sin(a), y: c.y - r * Math.cos(a) });
      }
      return pts;
    }
    if (shape.kind === 'CIRCLE') {
      const r = toFt(shape.radius, unit) ?? 10;
      return Array.from({ length: 32 }, (_, i) => ({ x: c.x + r * Math.cos((i / 32) * Math.PI * 2), y: c.y + r * Math.sin((i / 32) * Math.PI * 2) }));
    }
    if (shape.kind === 'POLYGON') {
      return asRing((shape.vertices ?? []).map((v: any) => ({ x: toFt(v.x, unit) ?? 0, y: toFt(v.y, unit) ?? 0 })));
    }
    const w = toFt(shape.width, unit) ?? 10;
    const d = toFt(shape.depth, unit) ?? 10;
    return [{ x: c.x - w / 2, y: c.y - d / 2 }, { x: c.x + w / 2, y: c.y - d / 2 }, { x: c.x + w / 2, y: c.y + d / 2 }, { x: c.x - w / 2, y: c.y + d / 2 }];
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Scene building
  // ---------------------------------------------------------------------------------------------------------------

  private clearGroup(group: THREE.Object3D): void {
    for (const c of [...group.children]) {
      group.remove(c);
      c.traverse((o: any) => {
        if (o.isCSS2DObject) {
          o.element.remove(); // three only fires 'removed' on the detached root
        }
        o.geometry?.dispose();
        for (const m of [].concat(o.material ?? [])) {
          (m as THREE.Material).dispose();
        }
      });
    }
  }

  private rebuild(): void {
    this.needsRender = true;
    this.clearGroup(this.world);
    this.clearGroup(this.helpers);
    this.pickables = [];
    this.groups.clear();
    this.primary.clear();
    this.hoverId = null;
    this.colors.clear();
    this.lineMaterials = [];
    this.hoverOutline = null; // cleared with the world it hung from
    if (!this.level) {
      return;
    }
    this.walkWalls = [];
    this.walkTreads = [];
    this.doorLeaves.clear();
    this.ghost.visible = !this.walking;
    this.rollUpAlerts();
    this.buildHelpers();
    this.shared = this.sharedWithBelow();
    for (const id of this.rootIds()) {
      this.buildNode(id, this.world);
      if (this.shared.has(id)) {
        this.groups.get(id)!.position.y -= STOREY;
      }
    }
    this.clearGroup(this.ghost);
    if (this.below) {
      this.buildGhost(this.below);
    }
    // Fresh groups only get world matrices on the next render; focus / fit / pulse measure them before that, and
    // three's Box3.setFromObject only refreshes the object itself — nested objects would measure as if at the origin.
    this.scene.updateMatrixWorld(true);
    this.applyShadows();
    this.emitColors();
    this.updateSelectionRing();
  }

  /**
   * Build the floor below into `ghost` with the same builders as the shown floor (so it follows the theme, layers and
   * 2D / 3D), then fade it. The builders work on the scene's model state, so that is swapped out for the build and put
   * back after: nothing of the floor below becomes selectable, hoverable, labelled or counted in the legend colours.
   */
  private buildGhost(level: PhysicalSceneLevel): void {
    const saved = {
      level: this.level, index: this.index, typeOf: this.typeOf, children: this.children, groups: this.groups,
      primary: this.primary, pickables: this.pickables, colors: this.colors, lineMaterials: this.lineMaterials,
      selectedId: this.selectedId, labels: this.layers.labels, shared: this.shared,
    };
    this.level = level;
    this.index = new Map();
    this.typeOf = new Map();
    this.children = new Map();
    this.groups = new Map();
    this.primary = new Map();
    this.pickables = [];
    this.colors = new Map();
    this.lineMaterials = [];
    this.selectedId = null;
    this.layers.labels = false;
    this.buildingGhost = true;
    try {
      this.reindex();
      for (const id of this.rootIds()) {
        if (!saved.shared.has(id)) {
          this.buildNode(id, this.ghost);
        }
      }
    } finally {
      this.buildingGhost = false;
      Object.assign(this, {
        level: saved.level, index: saved.index, typeOf: saved.typeOf, children: saved.children, groups: saved.groups,
        primary: saved.primary, pickables: saved.pickables, colors: saved.colors, lineMaterials: saved.lineMaterials,
        selectedId: saved.selectedId,
      });
      this.layers.labels = saved.labels;
    }
    this.ghost.traverse((o: any) => {
      if (!o.material) {
        return;
      }
      const fade = (m: THREE.Material): THREE.Material => {
        const c = m.clone();
        c.transparent = true;
        c.opacity = (m.opacity ?? 1) * BELOW_OPACITY;
        c.depthWrite = false;
        return c;
      };
      o.material = Array.isArray(o.material) ? o.material.map(fade) : fade(o.material);
      o.castShadow = false;
      o.renderOrder = -2;
    });
  }

  /** Each alerted record's severity, and the worst of it on every space it sits in. */
  private rollUpAlerts(): void {
    this.alertRollup.clear();
    for (const [id, severity] of this.alerts) {
      if (!this.index.has(id)) {
        continue;
      }
      for (const at of [id, ...this.ancestors(id)]) {
        this.alertRollup.set(at, worseSeverity(this.alertRollup.get(at) ?? null, severity)!);
      }
    }
  }

  /** Root spaces of the shown floor that the floor below has too (same id). */
  private sharedWithBelow(): Set<string> {
    const out = new Set<string>();
    if (!this.below) {
      return out;
    }
    const belowRoots = new Set((this.below.PhysicalSpace ?? []).filter((sp: any) => !linkId(sp.placedIn)).map((sp: any) => sp.id));
    for (const sp of this.level?.PhysicalSpace ?? []) {
      if (belowRoots.has(sp.id) && this.isRootSpace(sp)) {
        out.add(sp.id);
      }
    }
    return out;
  }

  /** Where the two floors are during a switch slide (eased); settled when there is no slide. */
  private applySlide(now: number): void {
    let offset = 0;
    if (this.slide) {
      const t = Math.min(1, (now - this.slide.t0) / SLIDE_MS);
      offset = this.slide.from * Math.pow(1 - t, 3);
      if (t >= 1) {
        this.slide = null;
      }
    }
    this.world.position.y = offset;
    this.ghost.position.y = -STOREY + offset;
    this.needsRender = true;
  }

  /** The top (ft above the floor) of the tallest thing placed in a record, at any depth. */
  private contentTop(id: string, base = 0, seen = new Set<string>()): number {
    let top = 0;
    for (const c of this.children.get(id) ?? []) {
      if (seen.has(c) || this.typeOf.get(c) === 'PhysicalOpening' || this.typeOf.get(c) === 'PhysicalSpace') {
        continue;
      }
      seen.add(c);
      const o = this.index.get(c);
      const z = base + this.localPlacement(o).z;
      top = Math.max(top, z + this.sizeFt(o).h, this.contentTop(c, z, seen));
    }
    return top;
  }

  /** Where a record sits on the plan (ft): its placement added up through its parents. */
  private absOf(id: string): Pt {
    let x = 0;
    let y = 0;
    const seen = new Set<string>();
    let cur: string | null = id;
    while (cur && this.index.has(cur) && !seen.has(cur)) {
      seen.add(cur);
      const o = this.index.get(cur);
      const p = this.localPlacement(o);
      x += p.x;
      y += p.y;
      const parent = linkId(o.placedIn);
      cur = parent && this.index.has(parent) ? parent : null;
    }
    return { x, y };
  }

  /**
   * The doorways in a space's walls: every opening that is not a window, placed in the space or connecting to it,
   * as spans (ft from the edge's start, sorted, merged) along each footprint edge it sits on. An opening sits in the
   * wall gap, so it touches the edge of the space on either side of the wall.
   */
  private doorways(o: any, pts: Pt[]): Array<Array<[number, number]>> {
    const spans = pts.map(() => [] as Array<[number, number]>);
    const origin = this.absOf(o.id);
    const TOL = 0.3;
    for (const op of this.level?.PhysicalOpening ?? []) {
      const mine = linkId(op.placedIn) === o.id || (op.connects ?? []).some((c: unknown) => linkId(c) === o.id);
      if (op.entryType === 'WINDOW' || !mine) {
        continue;
      }
      const at = this.absOf(op.id);
      const sz = this.sizeFt(op);
      const r = { x0: at.x - origin.x, y0: at.y - origin.y, x1: at.x - origin.x + sz.w, y1: at.y - origin.y + sz.d };
      pts.forEach((p, i) => {
        const q = pts[(i + 1) % pts.length];
        const horizontal = Math.abs(p.y - q.y) < EPS;
        const vertical = Math.abs(p.x - q.x) < EPS;
        const line = horizontal ? p.y : p.x;
        const [lo, hi] = horizontal ? [r.y0, r.y1] : [r.x0, r.x1];
        if ((!horizontal && !vertical) || line < lo - TOL || line > hi + TOL) {
          return;
        }
        const [e0, e1] = horizontal ? [p.x, q.x] : [p.y, q.y];
        const [o0, o1] = horizontal ? [r.x0, r.x1] : [r.y0, r.y1];
        const from = Math.max(Math.min(e0, e1), o0);
        const to = Math.min(Math.max(e0, e1), o1);
        if (to - from > 0.2) {
          const t0 = Math.abs(from - e0);
          const t1 = Math.abs(to - e0);
          spans[i].push([Math.min(t0, t1), Math.max(t0, t1)]);
        }
      });
    }
    return spans.map((list) => list.sort((a, b) => a[0] - b[0]).reduce((out, [a, b]) => {
      const last = out[out.length - 1];
      if (last && a <= last[1]) {
        last[1] = Math.max(last[1], b);
      } else {
        out.push([a, b]);
      }
      return out;
    }, [] as Array<[number, number]>));
  }

  private emitColors(): void {
    const colors = Object.fromEntries(this.colors);
    const signature = JSON.stringify(colors);
    if (signature !== this.lastColors) {
      this.lastColors = signature;
      this.options.onColors?.(colors);
    }
  }

  private applyClearColor(): void {
    const background = this.theme().background;
    this.renderer.setClearColor(background ?? '#000000', background ? 1 : 0);
    this.needsRender = true;
  }

  /** Paper model: soft sun shadows on a shadow catcher under the plan (only in that theme). */
  private applyShadows(): void {
    const on = !!this.theme().shadows;
    this.renderer.shadowMap.enabled = on;
    this.sun.castShadow = on;
    if (!on) {
      this.sun.position.set(80, 200, 120);
      this.sun.target.position.set(0, 0, 0);
      return;
    }
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const box = new THREE.Box3().setFromObject(this.world);
    if (box.isEmpty()) {
      return;
    }
    const c = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const r = Math.max(size.x, size.z) * 0.75 + 10;
    this.sun.position.set(c.x - r * 0.6, c.y + r * 1.2, c.z + r * 0.4);
    this.sun.target.position.copy(c);
    const cam = this.sun.shadow.camera;
    Object.assign(cam, { left: -r, right: r, top: r, bottom: -r, near: 1, far: r * 4 });
    cam.updateProjectionMatrix();
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0005;
    this.world.traverse((o: any) => {
      if (o.isMesh && o.material && !o.material.isMeshBasicMaterial) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    const catcher = new THREE.Mesh(new THREE.PlaneGeometry(r * 3, r * 3), new THREE.ShadowMaterial({ opacity: 0.22 }));
    catcher.rotation.x = -Math.PI / 2;
    catcher.position.set(c.x, 0.02, c.z);
    catcher.receiveShadow = true;
    this.helpers.add(catcher);
  }

  private buildHelpers(): void {
    const s = this.planScale();
    const wFt = s.imageWidth / s.pxPerFt;
    const dFt = s.imageHeight / s.pxPerFt;
    const cx = -s.originX / s.pxPerFt + wFt / 2;
    const cz = -s.originY / s.pxPerFt + dFt / 2;
    if (this.layers.grid) {
      const size = Math.ceil(Math.max(wFt, dFt) / 10) * 10 + 20;
      const grid = new THREE.GridHelper(size, size / 5, ...this.theme().grid);
      grid.position.set(cx, -0.05, cz);
      this.helpers.add(grid);
    }
    if (this.layers.drawing && this.drawing) {
      const geo = new THREE.PlaneGeometry(wFt, dFt);
      geo.rotateX(-Math.PI / 2);
      const plane = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: this.drawing, transparent: true, opacity: 0.55, depthWrite: false }));
      plane.position.set(cx, -0.02, cz);
      plane.renderOrder = -1;
      this.helpers.add(plane);
    }
  }

  private buildNode(id: string, parent: THREE.Object3D): void {
    const o = this.index.get(id);
    const t = this.typeOf.get(id) ?? 'PhysicalObject';
    const g = new THREE.Group();
    const p = this.localPlacement(o);
    g.position.set(p.x, t === 'PhysicalSpace' ? 0 : p.z, p.y);
    g.rotation.y = -deg(p.yaw);
    parent.add(g);
    this.groups.set(id, g);
    const selected = id === this.selectedId;
    if (t === 'PhysicalSpace') {
      this.buildSpace(o, g, selected);
    } else if (t === 'PhysicalOpening') {
      this.buildOpening(o, g, selected);
    } else if (t === 'SecurityDevice') {
      this.buildDevice(o, g, selected, p.z);
    } else {
      this.buildBody(o, t, g, selected);
    }
    const stair = t === 'PhysicalSpace' && this.isStair(o);
    for (const c of this.children.get(id) ?? []) {
      if (stair && STAIR_PART.test(this.index.get(c)?.name ?? '')) {
        continue;   // the default stair is drawn for the space
      }
      this.buildNode(c, g);
    }
  }

  private flatShape(pts: Pt[]): THREE.ShapeGeometry {
    const geo = new THREE.ShapeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x, p.y))));
    geo.rotateX(Math.PI / 2);
    return geo;
  }

  private outline(pts: Pt[], y: number, material: THREE.LineBasicMaterial | THREE.LineDashedMaterial): THREE.LineLoop {
    const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(p.x, y, p.y))), material);
    if ((material as THREE.LineDashedMaterial).isLineDashedMaterial) {
      line.computeLineDistances();
    }
    return line;
  }

  private polyline(pts: Pt[], y: number, color: string): THREE.Line {
    return new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(p.x, y, p.y))), new THREE.LineBasicMaterial({ color }));
  }

  private makePickable(mesh: THREE.Mesh, id: string, prio: number): void {
    mesh.userData = { id, prio };
    this.pickables.push(mesh);
    const current = this.primary.get(id);
    if (!current || (current.userData['prio'] ?? 0) <= prio) {
      this.primary.set(id, mesh);
    }
  }

  /** A fat line (default: the theme's selection colour); `positions` are segment pairs (x, y, z, x, y, z, ...). */
  private thickLine(positions: number[], width = 3, opacity = 1, color: THREE.ColorRepresentation = this.theme().select): LineSegments2 {
    const material = new LineMaterial({ color, linewidth: width, transparent: true, opacity, depthTest: false });
    material.resolution.set(this.container.clientWidth, this.container.clientHeight);
    this.lineMaterials.push(material);
    const line = new LineSegments2(new LineSegmentsGeometry().setPositions(positions), material);
    line.renderOrder = 20; // over the fills it outlines
    return line;
  }

  /**
   * The selected body: a thick outline of its edges and a halo shell (a slightly larger copy, back faces only, so it
   * shows as a rim around the object from any angle), both in the theme's selection colour.
   */
  private selectionHighlight(mesh: THREE.Mesh, selected: boolean): void {
    if (!selected || !mesh.visible) {
      return;
    }
    const edges = new THREE.EdgesGeometry(mesh.geometry, 20);
    const outline = this.thickLine(Array.from(edges.attributes['position'].array as Float32Array));
    edges.dispose();
    outline.position.copy(mesh.position);
    outline.rotation.copy(mesh.rotation);
    mesh.parent?.add(outline);

    const shell = mesh.geometry.clone();
    shell.computeBoundingBox();
    const box = shell.boundingBox ?? new THREE.Box3();
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const margin = 0.35; // feet around the object
    shell.translate(-center.x, -center.y, -center.z);
    shell.scale((size.x + margin) / (size.x || 1), (size.y + margin) / (size.y || 1), (size.z + margin) / (size.z || 1));
    shell.translate(center.x, center.y, center.z);
    const halo = new THREE.Mesh(shell, new THREE.MeshBasicMaterial({
      color: this.theme().select, side: THREE.BackSide, transparent: true, opacity: 0.35, depthWrite: false,
    }));
    halo.position.copy(mesh.position);
    halo.rotation.copy(mesh.rotation);
    mesh.parent?.add(halo);
  }

  /** A selected space: a thick outline round its footprint on the floor, and along the wall tops in 3D. */
  private spaceSelectionOutline(pts: Pt[], y: number, wallHeight: number | null): THREE.Object3D[] {
    const ring = (h: number) => pts.flatMap((a, i) => {
      const b = pts[(i + 1) % pts.length];
      return [a.x, h, a.y, b.x, h, b.y];
    });
    const lines = [this.thickLine(ring(y), 4)];
    if (wallHeight != null) {
      lines.push(this.thickLine(ring(wallHeight), 3));
    }
    return lines;
  }

  /** Glow themes: the fill goes additive and faint, and a bright edge outline carries the shape. */
  private glowify(mesh: THREE.Mesh, color: string, selected: boolean, fillOpacity = 0.16): void {
    if (!this.theme().glow || !mesh.visible) {
      return;
    }
    const m = mesh.material as any;
    m.transparent = true;
    m.blending = THREE.AdditiveBlending;
    m.depthWrite = false;
    const fill = this.theme().edgesOnly ? 0.035 : fillOpacity;
    m.opacity = selected ? fill * 2.2 : fill;
    m.emissive?.set(selected ? color : '#000000');
    mesh.userData['baseOpacity'] = m.opacity;
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 20), new THREE.LineBasicMaterial({
      color: selected ? '#ffffff' : color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending,
    }));
    edges.position.copy(mesh.position);
    edges.rotation.copy(mesh.rotation);
    mesh.parent?.add(edges);
  }

  /** Sketch: ink outlines over paper-white fills. */
  private inkify(mesh: THREE.Mesh, selected: boolean): void {
    const ink = this.theme().ink;
    if (!ink || !mesh.visible) {
      return;
    }
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 20), new THREE.LineBasicMaterial({ color: selected ? '#b3261e' : ink }));
    edges.position.copy(mesh.position);
    edges.rotation.copy(mesh.rotation);
    mesh.parent?.add(edges);
  }

  private label(o: any, g: THREE.Group, sz: { w: number; d: number; h: number }, small: boolean): void {
    const el = document.createElement('div');
    el.className = small ? 'zb-physical-label small' : `zb-physical-label${o.spaceType === 'ZONE' ? ' zone' : ''}`;
    el.textContent = o.name || o.id;
    if (!small) {
      const sub = document.createElement('span');
      sub.className = 'sub';
      sub.textContent = `${Math.round(sz.w * 10) / 10} × ${Math.round(sz.d * 10) / 10} ft`;
      el.appendChild(sub);
    }
    const label = new CSS2DObject(el);
    label.position.set(sz.w / 2, small ? sz.h + 0.5 : 0.2, sz.d / 2);
    g.add(label);
  }

  private buildSpace(o: any, g: THREE.Group, selected: boolean): void {
    const zone = o.spaceType === 'ZONE';
    const visible = this.layers[zone ? 'zones' : 'rooms'];
    const color = this.paint(o, 'PhysicalSpace');
    const pts = this.footprintPoints(o);
    const depth = this.ancestors(o.id).length;
    const floor = new THREE.Mesh(this.flatShape(pts), new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: this.walking && !zone ? 0.55 : selected ? 0.32 : zone ? 0.1 : 0.16, depthWrite: false, side: THREE.DoubleSide,
    }));
    floor.position.y = 0.01 + depth * 0.01;
    floor.renderOrder = depth;
    floor.visible = visible;
    if (this.theme().glow) {
      (floor.material as THREE.MeshBasicMaterial).blending = THREE.AdditiveBlending;
    }
    floor.userData['baseOpacity'] = (floor.material as THREE.MeshBasicMaterial).opacity;
    g.add(floor);
    if (visible) {
      this.makePickable(floor, o.id, zone ? 2 : 1);
      floor.userData['baseOpacity'] = (floor.material as THREE.MeshBasicMaterial).opacity;
    }
    const lineColor = selected ? this.theme().select : color;
    const lineMat = zone
      ? new THREE.LineDashedMaterial({ color: lineColor, dashSize: 1, gapSize: 0.6 })
      : new THREE.LineBasicMaterial({ color: lineColor });
    const line = this.outline(pts, 0.05 + depth * 0.01, lineMat);
    line.visible = visible;
    g.add(line);
    if (selected && visible) {
      const walls = !zone && this.view === '3d' && this.layers.walls ? this.sizeFt(o).h : null;
      g.add(...this.spaceSelectionOutline(pts, 0.08 + depth * 0.01, walls));
    }

    if (!zone && this.view === '3d' && this.layers.walls && visible) {
      // Walls are at least as tall as what stands in the room: a stair rising to the floor above stays inside its well.
      const wallHeight = Math.max(this.sizeFt(o).h, this.contentTop(o.id), this.isStair(o) ? STOREY : 0);
      const wallColor = this.theme().wall ?? (this.themeId === 'kind' ? '#c9d1d9' : color);
      const wallOpacity = this.walking ? 0.92 : this.theme().wallOpacity ?? 0.28;
      const wallMat = new THREE.MeshLambertMaterial({ color: wallColor, transparent: wallOpacity < 1, opacity: wallOpacity, depthWrite: wallOpacity > 0.9 });
      // A space shared with the floor below is drawn from that floor: its walls run up through both storeys, and the
      // shown floor's doorways into it sit a storey up.
      const sharedHere = this.shared.has(o.id);
      const height = wallHeight + (sharedHere ? STOREY : 0);
      const cutBottom = sharedHere ? STOREY : 0;
      const doorways = this.doorways(o, pts);
      const piece = (a: Pt, b: Pt, t0: number, t1: number, z0: number, z1: number) => {
        const len = t1 - t0;
        if (len < 0.05 || z1 - z0 < 0.05) {
          return;
        }
        const full = Math.hypot(b.x - a.x, b.y - a.y);
        const m = (t0 + t1) / 2 / full;
        const wall = new THREE.Mesh(new THREE.BoxGeometry(len, z1 - z0, WALL_THICKNESS), wallMat);
        wall.position.set(a.x + (b.x - a.x) * m, (z0 + z1) / 2, a.y + (b.y - a.y) * m);
        wall.rotation.y = Math.atan2(-(b.y - a.y), b.x - a.x);
        g.add(wall);
        this.glowify(wall, wallColor, false, 0.07);
        this.inkify(wall, false);
      };
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        if (len < 0.05) {
          continue;
        }
        // Wall between the doorways; below, over and above each doorway.
        let at = 0;
        for (const [c0, c1] of doorways[i]) {
          piece(a, b, at, c0, 0, height);
          piece(a, b, c0, c1, 0, cutBottom);
          piece(a, b, c0, c1, Math.min(height, cutBottom + DOOR_HEAD), height);
          this.addWalkWall(o, a, b, len, at, c0);
          at = c1;
        }
        piece(a, b, at, len, 0, height);
        this.addWalkWall(o, a, b, len, at, len);
      }
    }
    if (visible && this.isStair(o)) {
      this.buildStair(o, g, color);
    }
    if (this.layers.labels && visible && !this.walking) {
      this.label(o, g, this.sizeFt(o), false);
    }
  }

  /** A stair: a space named like one, or one drawn on more than one floor (a stairwell between them). */
  private isStair(o: any): boolean {
    return o?.spaceType !== 'ZONE' && (STAIR_NAME.test(o?.name ?? '') || this.multiFloor.has(o?.id));
  }

  /**
   * The default stair in a stair space (stair-layout.ts): steps as risers in 3D, plan symbols in 2D. On the floor the
   * stair rises from it is entered at its foot (UP, a cut line, what is above the cut faint); on the floor it arrives at
   * (the space is shared with the floor below) at its head (DN). The entry is this floor's doorway into the stair.
   */
  private buildStair(o: any, g: THREE.Group, color: string): void {
    const sz = this.sizeFt(o);
    const rect: Pt[] = [{ x: 0, y: 0 }, { x: sz.w, y: 0 }, { x: sz.w, y: sz.d }, { x: 0, y: sz.d }];
    const spans = this.doorways(o, rect);
    const sides: StairEntry['side'][] = ['N', 'E', 'S', 'W'];
    const at = spans.findIndex((list) => list.length > 0);
    const entry: StairEntry | null = at < 0 ? null : { side: sides[at], from: spans[at][0][0], to: spans[at][0][1] };
    const role = this.shared.has(o.id) ? 'down' : 'up';
    const layout = stairLayout(sz.w, sz.d, entry, role, STOREY);
    const plan = this.view === '2d';
    const faintOpacity = 0.22;
    const block = (r: { x: number; y: number; w: number; d: number }, z: number, h: number, faint: boolean) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(r.w, h, r.d), new THREE.MeshLambertMaterial({
        color, transparent: true, opacity: plan && faint ? faintOpacity : 0.85,
      }));
      mesh.position.set(r.x + r.w / 2, z + h / 2, r.y + r.d / 2);
      g.add(mesh);
      this.glowify(mesh, color, false, plan && faint ? 0.05 : 0.2);
      this.inkify(mesh, false);
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), new THREE.LineBasicMaterial({
        color, transparent: true, opacity: plan && faint ? 0.35 : 0.9,
      }));
      edges.position.copy(mesh.position);
      g.add(edges);
    };
    for (const step of layout.steps) {
      block(step, (step.riser - 1) * layout.riserFt, layout.riserFt, layout.aboveCut.has(step.riser));
    }
    if (layout.landing) {
      const top = layout.landing.riser * layout.riserFt;
      block(layout.landing, top - 0.5, 0.5, layout.aboveCut.has(layout.landing.riser));
    }
    this.rememberTreads(o, layout);
    if (!plan) {
      return;
    }
    // Plan symbols, above everything in the stairwell: the walking line with its arrowhead, UP / DN, the cut line.
    const y = STOREY + 0.2;
    g.add(this.polyline(layout.arrow, y, color));
    const [a, b] = layout.arrow.slice(-2);
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const head = (turn: number): Pt => ({ x: b.x - 0.6 * Math.cos(ang + turn), y: b.y - 0.6 * Math.sin(ang + turn) });
    g.add(this.polyline([head(0.5), b, head(-0.5)], y, color));
    if (layout.cut) {
      g.add(this.polyline(layout.cut, y, color));
    }
    if (this.layers.labels) {
      const el = document.createElement('div');
      el.className = 'zb-physical-label small';
      el.textContent = layout.label;
      const tag = new CSS2DObject(el);
      tag.position.set(layout.arrow[0].x, y, layout.arrow[0].y);
      g.add(tag);
    }
  }

  private buildBody(o: any, t: PhysicalType, g: THREE.Group, selected: boolean): void {
    const visible = this.layers[t === 'PhysicalObject' ? 'objects' : 'assets'];
    const sz = this.sizeFt(o);
    const color = this.paint(o, t);
    let geo: THREE.BufferGeometry;
    if (o.footprint?.vertices?.length >= 3 || o.footprint?.kind === 'CIRCLE' || o.footprint?.kind === 'ELLIPSE') {
      const pts = this.footprintPoints(o);
      geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x, p.y))), { depth: sz.h, bevelEnabled: false });
      geo.rotateX(Math.PI / 2);
      geo.translate(0, sz.h, 0);
    } else {
      geo = new THREE.BoxGeometry(sz.w, sz.h, sz.d);
      geo.translate(sz.w / 2, sz.h / 2, sz.d / 2);
    }
    const flat = sz.h <= 0.2;
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({
      color, transparent: true, emissive: selected ? '#444444' : '#000000',
      opacity: (flat ? 0.45 : t === 'PhysicalObject' ? 0.6 : 0.85) * (this.theme().dimOthers && !selected ? 0.3 : 1),
    }));
    mesh.position.y = 0.06;
    mesh.visible = visible;
    g.add(mesh);
    if (visible) {
      this.makePickable(mesh, o.id, flat ? 2.5 : t === 'PhysicalObject' ? 3 : 4);
    }
    const model = visible && this.view === '3d'
      ? this.options.modelFor?.(o) ?? (this.options.defaultShapes === false || this.theme().glow ? null : defaultShape(o, sz))
      : null;
    if (model) {
      // The model is what shows; the box stays only to pick and to frame the selection halo.
      (mesh.material as THREE.Material).visible = false;
      model.position.set(sz.w / 2, 0, sz.d / 2);
      g.add(model);
    } else {
      this.glowify(mesh, color, selected, flat ? 0.12 : 0.16);
      this.inkify(mesh, selected);
    }
    this.selectionHighlight(mesh, selected);
    if (selected && visible) {
      this.label(o, g, sz, true);
    }
  }

  private buildOpening(o: any, g: THREE.Group, selected: boolean): void {
    const visible = this.layers.openings;
    const sz = this.sizeFt(o);
    const color = this.paint(o, 'PhysicalOpening');
    // A doorless opening (no operation) is a gap in the wall: drawn as its threshold, not a block filling the doorway.
    const threshold = o.entryType !== 'WINDOW' && !o.operation;
    const h = threshold ? 0.06 : sz.h;
    const geo = new THREE.BoxGeometry(sz.w, h, sz.d);
    geo.translate(sz.w / 2, h / 2, sz.d / 2);
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({
      color, transparent: true, opacity: o.entryType === 'WINDOW' ? 0.6 : 0.9, emissive: selected ? '#444444' : '#000000',
    }));
    mesh.position.y = 0.07;
    mesh.visible = visible;
    g.add(mesh);
    if (!visible) {
      return;
    }
    this.makePickable(mesh, o.id, 5);
    this.glowify(mesh, color, selected, 0.25);
    this.inkify(mesh, selected);
    this.selectionHighlight(mesh, selected);
    this.hangDoorLeaf(o, g, mesh, sz);

    // Plan symbol: leaf + swing arc for hinged doors, a centre line for sliders / bi-folds.
    const horizontal = sz.w >= sz.d;
    const L = horizontal ? sz.w : sz.d;
    const floorY = -g.position.y + 0.08;
    if (['SWING', 'DOUBLE_ACTION', 'PIVOT'].includes(o.operation)) {
      const host = linkId(o.placedIn);
      const access = linkDoc((o.connects ?? []).find((c: unknown) => linkId(c) === host) ?? o.connects?.[0], 'spaceAccess') ?? {};
      const parent = this.index.get(host ?? '');
      let interior = 1;
      if (parent) {
        const ps = this.sizeFt(parent);
        const lp = this.localPlacement(o);
        interior = (horizontal ? Math.sign(ps.d / 2 - (lp.y + sz.d / 2)) : Math.sign(ps.w / 2 - (lp.x + sz.w / 2))) || 1;
      }
      const dir = access.swing === 'OUTWARD' ? -interior : interior;
      const atEnd = access.hinge === 'RIGHT';
      const hinge = horizontal ? { x: atEnd ? sz.w : 0, y: sz.d / 2 } : { x: sz.w / 2, y: atEnd ? sz.d : 0 };
      const along = horizontal ? { x: atEnd ? -1 : 1, y: 0 } : { x: 0, y: atEnd ? -1 : 1 };
      const perp = horizontal ? { x: 0, y: dir } : { x: dir, y: 0 };
      const arc: Pt[] = [];
      for (let i = 0; i <= 16; i++) {
        const a = (i / 16) * (Math.PI / 2);
        arc.push({ x: hinge.x + L * (along.x * Math.cos(a) + perp.x * Math.sin(a)), y: hinge.y + L * (along.y * Math.cos(a) + perp.y * Math.sin(a)) });
      }
      g.add(this.polyline(arc, floorY, color));
      g.add(this.polyline([hinge, { x: hinge.x + perp.x * L, y: hinge.y + perp.y * L }], floorY, color));
    } else if (o.operation === 'SLIDING' || o.operation === 'BI_FOLD') {
      const a = horizontal ? { x: 0, y: sz.d / 2 } : { x: sz.w / 2, y: 0 };
      const b = horizontal ? { x: sz.w, y: sz.d / 2 } : { x: sz.w / 2, y: sz.d };
      g.add(this.polyline([a, b], sz.h + 0.12, '#ffffff'));
    }
    if (selected) {
      this.label(o, g, sz, true);
    }
  }

  private buildDevice(o: any, g: THREE.Group, selected: boolean, z: number): void {
    const visible = this.layers.devices;
    const sz = this.sizeFt(o);
    const r = Math.max(0.5, sz.w / 2);
    const h = Math.max(0.3, sz.h);
    const geo = new THREE.CylinderGeometry(r, r, h, 20);
    geo.translate(sz.w / 2, h / 2, sz.d / 2);
    const color = this.paint(o, 'SecurityDevice');
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, emissive: selected ? '#552222' : '#000000' }));
    mesh.visible = visible;
    g.add(mesh);
    if (!visible) {
      return;
    }
    this.makePickable(mesh, o.id, 6);
    this.glowify(mesh, color, selected, 0.35);
    this.inkify(mesh, selected);
    this.selectionHighlight(mesh, selected);
    if (this.layers.coverage) {
      for (const shape of o.coverage ?? []) {
        const pts = this.coveragePoints(shape, sz);
        if (pts.length < 3) {
          continue;
        }
        const cov = new THREE.Mesh(this.flatShape(pts), new THREE.MeshBasicMaterial({
          color, transparent: true, opacity: (selected ? 0.22 : 0.12) * (this.theme().coverageBoost ?? 1), depthWrite: false, side: THREE.DoubleSide,
          blending: this.theme().glow ? THREE.AdditiveBlending : THREE.NormalBlending,
        }));
        cov.position.y = -z + 0.09;
        cov.renderOrder = 10;
        g.add(cov);
        g.add(this.outline(pts, -z + 0.1, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.6 })));
      }
    }
    if (selected) {
      this.label(o, g, sz, true);
    }
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Camera, rendering
  // ---------------------------------------------------------------------------------------------------------------

  private makeControls(target: THREE.Vector3): void {
    this.controls?.dispose();
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(target);
    this.controls.screenSpacePanning = true;
    this.controls.zoomToCursor = true;
    if (this.camera === this.orthoCam) {
      this.controls.enableRotate = false;
      this.controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    } else {
      this.controls.maxPolarAngle = deg(88);
      this.controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    }
    this.controls.update();
  }

  private resize(): void {
    this.needsRender = true;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.renderer.setSize(w, h);
    this.labelRenderer.setSize(w, h);
    for (const material of this.lineMaterials) {
      material.resolution.set(w, h);
    }
    const aspect = w / Math.max(1, h);
    Object.assign(this.orthoCam, { left: -ORTHO_HALF * aspect, right: ORTHO_HALF * aspect, top: ORTHO_HALF, bottom: -ORTHO_HALF });
    this.orthoCam.updateProjectionMatrix();
    this.perspCam.aspect = aspect;
    this.perspCam.updateProjectionMatrix();
  }

  private focusBox(box: THREE.Box3): void {
    const center = box.getCenter(new THREE.Vector3());
    center.y = 0;
    const size = box.getSize(new THREE.Vector3());
    if (this.camera === this.orthoCam) {
      const aspect = this.container.clientWidth / Math.max(1, this.container.clientHeight);
      this.orthoCam.zoom = Math.min((ORTHO_HALF * 2) / (size.z * 1.15 || 1), (ORTHO_HALF * 2 * aspect) / (size.x * 1.15 || 1), 40);
      this.orthoCam.position.set(center.x, 600, center.z);
      this.orthoCam.updateProjectionMatrix();
    } else {
      const dist = Math.max(size.x, size.z, 10) * 1.2;
      this.perspCam.position.set(center.x - dist * 0.45, dist * 0.8, center.z + dist * 0.85);
    }
    this.controls?.target.copy(center);
    this.controls?.update();
    this.needsRender = true;
  }

  private focusId(id: string): void {
    const g = this.groups.get(id);
    if (!g) {
      return;
    }
    const box = new THREE.Box3().setFromObject(g);
    box.expandByScalar(8);
    this.focusBox(box);
  }

  /**
   * The ring under the selection, in the theme's selection colour: it pulses out three times, then stays as a faint
   * ring that slowly breathes (a quarter foot in and out). Rebuilt with the scene; a new selection restarts the pulse.
   */
  private updateSelectionRing(): void {
    const keep = this.selectionRing && this.selectionRing.mesh.userData['id'] === this.selectedId;
    const t0 = keep && this.selectionRing ? this.selectionRing.t0 : performance.now();
    this.removeSelectionRing();
    const id = this.selectedId;
    const g = id ? this.groups.get(id) : null;
    const o = id ? this.index.get(id) : null;
    if (!g || !o) {
      return;
    }
    const sz = this.sizeFt(o);
    const c = g.localToWorld(new THREE.Vector3(sz.w / 2, 0, sz.d / 2));
    const radius = Math.max(sz.w, sz.d) / 2 + 0.75;
    const ring = new THREE.Mesh(new THREE.RingGeometry(radius, radius + 0.3, 96), new THREE.MeshBasicMaterial({
      color: this.theme().select, transparent: true, side: THREE.DoubleSide, depthWrite: false,
      blending: this.theme().glow ? THREE.AdditiveBlending : THREE.NormalBlending,
    }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(c.x, 0.15, c.z);
    ring.renderOrder = 15;
    ring.userData['id'] = id;
    this.scene.add(ring);
    this.selectionRing = { mesh: ring, t0, radius };
  }

  private removeSelectionRing(): void {
    if (!this.selectionRing) {
      return;
    }
    this.scene.remove(this.selectionRing.mesh);
    this.selectionRing.mesh.geometry.dispose();
    (this.selectionRing.mesh.material as THREE.Material).dispose();
    this.selectionRing = null;
    this.needsRender = true;
  }

  private animateSelectionRing(): void {
    const ring = this.selectionRing;
    if (!ring) {
      return;
    }
    const elapsed = (performance.now() - ring.t0) / 1000;
    const material = ring.mesh.material as THREE.MeshBasicMaterial;
    const pulse = 0.35; // seconds per pulse
    if (elapsed < pulse * 3) {
      // Pulse out 3 ft and fade, three times.
      const k = (elapsed % pulse) / pulse;
      const ease = 1 - (1 - k) * (1 - k); // ease-out: quick start, gentle finish
      ring.mesh.scale.setScalar(1 + (ease * 3) / ring.radius);
      material.opacity = 0.45 * (1 - k);
    } else {
      // Then breathe: a quarter foot in and out every 4 s, barely there. The last pulse fades to nothing, so the
      // breathing ring fades in (0.8 s, eased) rather than popping back at full strength.
      const since = elapsed - pulse * 3;
      const fadeIn = Math.min(1, since / 0.8);
      const phase = Math.sin((since / 4) * Math.PI * 2);
      ring.mesh.scale.setScalar(1 + (0.25 * phase) / ring.radius);
      material.opacity = (0.14 + 0.03 * phase) * fadeIn * (2 - fadeIn);
    }
    this.needsRender = true; // the ring is always moving, so the scene redraws every frame while something is selected
  }

  // Render on demand: only when the camera moved, the scene changed, or the selection ring is animating. OrbitControls'
  // own "changed" signal is useless for the ortho camera (r160+ reports a zoom change every update).
  private animate = (): void => {
    this.frame = requestAnimationFrame(this.animate);
    if (this.slide) {
      this.applySlide(performance.now());
    }
    this.animateSelectionRing();
    this.animateDoors();
    if (this.walking) {
      this.walkStep();
    } else {
      this.controls?.update();
    }
    this.camera.updateMatrixWorld();
    const e = this.camera.matrixWorld.elements;
    const sig = `${this.camera.uuid}|${(this.camera as THREE.OrthographicCamera).zoom ?? 1}|${e.map((v) => v.toFixed(5)).join(',')}`;
    if (sig !== this.lastView) {
      this.needsRender = true;
    }
    if (!this.needsRender || this.renderer.getContext().isContextLost()) {
      return;
    }
    this.needsRender = false;
    this.lastView = sig;
    this.renderer.render(this.scene, this.camera);
    this.labelRenderer.render(this.scene, this.camera);
  };

  // ---------------------------------------------------------------------------------------------------------------
  // Picking
  // ---------------------------------------------------------------------------------------------------------------

  private pick(ev: PointerEvent | MouseEvent): string | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickables, false);
    if (!hits.length) {
      return null;
    }
    hits.sort((a, b) => b.object.userData['prio'] - a.object.userData['prio'] || a.distance - b.distance);
    return hits[0].object.userData['id'];
  }

  private setHover(id: string | null): void {
    if (this.hoverId === id) {
      return;
    }
    const prev = this.primary.get(this.hoverId ?? '');
    if (prev) {
      this.applyHover(prev, false);
    }
    this.hoverId = id;
    const next = this.primary.get(id ?? '');
    if (next) {
      this.applyHover(next, true);
    }
    this.renderer.domElement.style.cursor = id ? 'pointer' : '';
  }

  /**
   * Hover: a stronger tint (room floors fill in; bodies glow in their own colour) and a thin, solid outline in the
   * object's own colour — so it can't be mistaken for the selection, which uses the theme's selection colour. The
   * selected object keeps its selection look and gets no hover outline.
   */
  private applyHover(mesh: THREE.Mesh, on: boolean): void {
    this.needsRender = true;
    const m = mesh.material as any;
    const selected = mesh.userData['id'] === this.selectedId;
    if (m.isMeshBasicMaterial) {
      m.opacity = on ? Math.min(0.45, mesh.userData['baseOpacity'] + 0.12) : mesh.userData['baseOpacity'];
    } else if (m.emissive && !selected) {
      if (on) {
        mesh.userData['baseEmissive'] = m.emissive.getHex();
        m.emissive.copy(m.color).multiplyScalar(0.18);
      } else {
        m.emissive.setHex(mesh.userData['baseEmissive'] ?? 0x000000);
      }
    }
    this.removeHoverOutline();
    if (on && !selected) {
      const edges = new THREE.EdgesGeometry(mesh.geometry, 20);
      this.hoverOutline = this.thickLine(Array.from(edges.attributes['position'].array as Float32Array), 1.5, 1, m.color);
      edges.dispose();
      this.hoverOutline.position.copy(mesh.position);
      this.hoverOutline.rotation.copy(mesh.rotation);
      mesh.parent?.add(this.hoverOutline);
    }
  }

  private removeHoverOutline(): void {
    const outline = this.hoverOutline;
    if (!outline) {
      return;
    }
    this.hoverOutline = null;
    outline.parent?.remove(outline);
    outline.geometry.dispose();
    outline.material.dispose();
    this.lineMaterials = this.lineMaterials.filter((material) => material !== outline.material);
  }

  private onPointerDown = (ev: PointerEvent): void => {
    if (this.walking) {
      this.downAt = null;
      if (this.pointerLock?.isLocked) {
        this.toggleNearestDoor();
      } else {
        this.pointerLock?.lock();
      }
      return;
    }
    this.downAt = ev.button === 0 ? { x: ev.clientX, y: ev.clientY } : null;
  };

  private onPointerMove = (ev: PointerEvent): void => {
    if (ev.buttons || this.walking) {
      return;
    }
    this.setHover(this.pick(ev));
  };

  private onPointerUp = (ev: PointerEvent): void => {
    if (!this.downAt || Math.hypot(ev.clientX - this.downAt.x, ev.clientY - this.downAt.y) > 3) {
      return; // a pan / orbit, not a click
    }
    this.downAt = null;
    const id = this.pick(ev);
    this.select(id);
    this.options.onSelect?.(this.selectedId);
  };

  private onPointerLeave = (): void => this.setHover(null);

  private onDoubleClick = (ev: MouseEvent): void => {
    if (this.walking) {
      return;
    }
    const id = this.pick(ev);
    if (id) {
      this.focusId(id);
    }
  };

  // ---------------------------------------------------------------------------------------------------------------
  // Doors and walk mode
  // ---------------------------------------------------------------------------------------------------------------

  /**
   * Put an operable door's leaf on a pivot so it can open: a swing door turns 90° on its hinge into the room it opens
   * into, a slider slides along its wall. Closed doors also go into the walk mode's walls.
   */
  private hangDoorLeaf(o: any, g: THREE.Group, mesh: THREE.Mesh, sz: { w: number; d: number; h: number }): void {
    const op = o.operation;
    if (o.entryType === 'WINDOW' || !op || this.buildingGhost) {
      return;
    }
    const horizontal = sz.w >= sz.d;
    const L = horizontal ? sz.w : sz.d;
    const swing = ['SWING', 'DOUBLE_ACTION', 'PIVOT'].includes(op);
    let hinge = { x: 0, z: 0 };
    let angle = 0;
    let slide: THREE.Vector3 | null = null;
    if (swing) {
      const host = linkId(o.placedIn);
      const access = linkDoc((o.connects ?? []).find((c: unknown) => linkId(c) === host) ?? o.connects?.[0], 'spaceAccess') ?? {};
      const parent = this.index.get(host ?? '');
      let interior = 1;
      if (parent) {
        const ps = this.sizeFt(parent);
        const lp = this.localPlacement(o);
        interior = (horizontal ? Math.sign(ps.d / 2 - (lp.y + sz.d / 2)) : Math.sign(ps.w / 2 - (lp.x + sz.w / 2))) || 1;
      }
      const dir = access.swing === 'OUTWARD' ? -interior : interior;
      const atEnd = access.hinge === 'RIGHT';
      hinge = horizontal ? { x: atEnd ? sz.w : 0, z: sz.d / 2 } : { x: sz.w / 2, z: atEnd ? sz.d : 0 };
      // rotation.y θ takes the leaf (along the wall) to point at the room it swings into (perpendicular, sign `dir`)
      angle = (Math.PI / 2) * dir * (horizontal ? (atEnd ? 1 : -1) : (atEnd ? -1 : 1));
    } else {
      slide = horizontal ? new THREE.Vector3(-L * 0.9, 0, 0) : new THREE.Vector3(0, 0, -L * 0.9);
    }
    const pivot = new THREE.Group();
    pivot.position.set(hinge.x, mesh.position.y, hinge.z);
    g.add(pivot);
    // The leaf and its outline (added next to it) move with the pivot.
    for (const part of g.children.filter((c) => c !== pivot && (c === mesh || (c.position.equals(mesh.position) && (c as any).isLineSegments)))) {
      g.remove(part);
      part.position.set(part.position.x - hinge.x, 0, part.position.z - hinge.z);
      pivot.add(part);
    }
    const at = this.absOf(o.id);
    this.doorLeaves.set(o.id, { pivot, angle, slide, centre: { x: at.x + sz.w / 2, y: at.y + sz.d / 2 } });
    this.applyDoor(o.id);
    if (this.walking) {
      const mid = horizontal ? sz.d / 2 : sz.w / 2;
      const a = horizontal ? { x: at.x, y: at.y + mid } : { x: at.x + mid, y: at.y };
      const b = horizontal ? { x: at.x + sz.w, y: at.y + mid } : { x: at.x + mid, y: at.y + sz.d };
      this.walkWalls.push({ a, b, door: o.id });
    }
  }

  private applyDoor(id: string): void {
    const leaf = this.doorLeaves.get(id);
    if (!leaf) {
      return;
    }
    const t = this.doorOpen.get(id) ?? 0;
    const eased = t * t * (3 - 2 * t);
    leaf.pivot.rotation.y = leaf.angle * eased;
    if (leaf.slide) {
      leaf.pivot.children.forEach((c) => c.position.set(leaf.slide!.x * eased, 0, leaf.slide!.z * eased));
    }
  }

  private animateDoors(): void {
    for (const [id, target] of this.doorTarget) {
      const now = this.doorOpen.get(id) ?? 0;
      if (Math.abs(now - target) < 1e-3) {
        continue;
      }
      this.doorOpen.set(id, now + Math.sign(target - now) * Math.min(Math.abs(target - now), 0.05));
      this.applyDoor(id);
      this.needsRender = true;
    }
  }

  /** Open or close the nearest door ahead of the walker, within reach. */
  private toggleNearestDoor(): void {
    const pos = this.perspCam.position;
    const ahead = new THREE.Vector3();
    this.perspCam.getWorldDirection(ahead);
    let best: { id: string; dist: number } | null = null;
    for (const [id, leaf] of this.doorLeaves) {
      const dx = leaf.centre.x - pos.x;
      const dz = leaf.centre.y - pos.z;
      const dist = Math.hypot(dx, dz);
      const facing = dist < 1 || (dx * ahead.x + dz * ahead.z) / dist > 0.25;
      if (dist < REACH_FT && facing && (!best || dist < best.dist)) {
        best = { id, dist };
      }
    }
    if (best) {
      const open = (this.doorTarget.get(best.id) ?? this.doorOpen.get(best.id) ?? 0) > 0.5;
      this.doorTarget.set(best.id, open ? 0 : 1);
    }
  }

  /** A wall piece of a space (from t0 to t1 ft along its edge a→b) as a walk-mode wall, in plan feet. */
  private addWalkWall(o: any, a: Pt, b: Pt, len: number, t0: number, t1: number): void {
    if (!this.walking || this.buildingGhost || t1 - t0 < 0.05) {
      return;
    }
    const at = this.absOf(o.id);
    const p = (t: number): Pt => ({ x: at.x + a.x + ((b.x - a.x) * t) / len, y: at.y + a.y + ((b.y - a.y) * t) / len });
    this.walkWalls.push({ a: p(t0), b: p(t1) });
  }

  /** A stair's treads and landing (their tops) and the rail between the flights, for walk mode. */
  private rememberTreads(o: any, layout: ReturnType<typeof stairLayout>): void {
    if (!this.walking || this.buildingGhost) {
      return;
    }
    const at = this.absOf(o.id);
    const base = this.shared.has(o.id) ? -STOREY : 0;
    const add = (r: { x: number; y: number; w: number; d: number }, top: number) =>
      this.walkTreads.push({ x0: at.x + r.x, z0: at.y + r.y, x1: at.x + r.x + r.w, z1: at.y + r.y + r.d, top: base + top });
    layout.steps.forEach((s) => add(s, s.riser * layout.riserFt));
    if (layout.landing) {
      add(layout.landing, layout.landing.riser * layout.riserFt);
    }
    // U-stair: a rail between the two flights, so you take the landing.
    const box = (flight: 1 | 2) => {
      const ss = layout.steps.filter((s) => s.flight === flight);
      return ss.length ? {
        x0: Math.min(...ss.map((s) => s.x)), x1: Math.max(...ss.map((s) => s.x + s.w)),
        y0: Math.min(...ss.map((s) => s.y)), y1: Math.max(...ss.map((s) => s.y + s.d)),
      } : null;
    };
    const f1 = box(1);
    const f2 = box(2);
    if (f1 && f2) {
      const [lo, hi] = f1.x1 <= f2.x0 + 0.01 ? [f1, f2] : f2.x1 <= f1.x0 + 0.01 ? [f2, f1] : [null, null];
      if (lo && hi) {
        const x = at.x + (lo.x1 + hi.x0) / 2;
        this.walkWalls.push({ a: { x, y: at.y + Math.min(f1.y0, f2.y0) }, b: { x, y: at.y + Math.max(f1.y1, f2.y1) } });
      } else {
        const [top, bottom] = f1.y1 <= f2.y0 + 0.01 ? [f1, f2] : [f2, f1];
        const y = at.y + (top.y1 + bottom.y0) / 2;
        this.walkWalls.push({ a: { x: at.x + Math.min(f1.x0, f2.x0), y }, b: { x: at.x + Math.max(f1.x1, f2.x1), y } });
      }
    }
  }

  /** The floor under a point: the top of a stair tread or landing there, else the floor (0). */
  private groundAt(x: number, z: number): number {
    let ground: number | null = null;
    for (const t of this.walkTreads) {
      if (x >= t.x0 && x <= t.x1 && z >= t.z0 && z <= t.z1) {
        ground = ground === null ? t.top : Math.max(ground, t.top);
      }
    }
    return ground ?? 0;
  }

  /** Where the walk starts: the selected space, else just inside the front door, else the first room. */
  private walkStart(): Pt {
    const centreOf = (id: string): Pt => {
      const at = this.absOf(id);
      const sz = this.sizeFt(this.index.get(id));
      return { x: at.x + sz.w / 2, y: at.y + sz.d / 2 };
    };
    if (this.selectedId && this.typeOf.get(this.selectedId) === 'PhysicalSpace') {
      return centreOf(this.selectedId);
    }
    const front = (this.level?.PhysicalOpening ?? []).find((op: any) => op.entryType === 'DOOR' && (op.connects ?? []).length === 1);
    const host = front ? linkId(front.placedIn) : null;
    if (front && host && this.index.has(host)) {
      const door = this.absOf(front.id);
      const sz = this.sizeFt(front);
      const room = centreOf(host);
      const c = { x: door.x + sz.w / 2, y: door.y + sz.d / 2 };
      const len = Math.hypot(room.x - c.x, room.y - c.y) || 1;
      const step = Math.min(3, len);
      return { x: c.x + ((room.x - c.x) / len) * step, y: c.y + ((room.y - c.y) / len) * step };
    }
    const first = this.rootIds().find((id) => this.typeOf.get(id) === 'PhysicalSpace' && this.index.get(id)?.spaceType !== 'ZONE');
    return first ? centreOf(first) : { x: 0, y: 0 };
  }

  private blocked(x: number, z: number): boolean {
    for (const w of this.walkWalls) {
      if (w.door && (this.doorOpen.get(w.door) ?? 0) > 0.5) {
        continue;
      }
      const dx = w.b.x - w.a.x;
      const dz = w.b.y - w.a.y;
      const len2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - w.a.x) * dx + (z - w.a.y) * dz) / len2));
      if (Math.hypot(x - (w.a.x + dx * t), z - (w.a.y + dz * t)) < BODY_FT) {
        return true;
      }
    }
    return false;
  }

  /** One frame of walking: move (sliding along walls), follow the stair, and ask for the next floor half-way up. */
  private walkStep(): void {
    const dt = Math.min(this.walkClock.getDelta(), 0.05);
    const cam = this.perspCam;
    const k = this.keys;
    const forward = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    const strafe = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    if (forward || strafe) {
      const ahead = new THREE.Vector3();
      cam.getWorldDirection(ahead);
      ahead.y = 0;
      ahead.normalize();
      const right = new THREE.Vector3(-ahead.z, 0, ahead.x);
      const move = ahead.multiplyScalar(forward).add(right.multiplyScalar(strafe)).normalize()
        .multiplyScalar((k.has('ShiftLeft') || k.has('ShiftRight') ? RUN_FTS : WALK_FTS) * dt);
      if (!this.blocked(cam.position.x + move.x, cam.position.z)) {
        cam.position.x += move.x;
      }
      if (!this.blocked(cam.position.x, cam.position.z + move.z)) {
        cam.position.z += move.z;
      }
    }
    const ground = this.groundAt(cam.position.x, cam.position.z);
    cam.position.y += (ground + EYE_FT - cam.position.y) * Math.min(1, dt * 12);
    if (this.floorRequest && Math.abs(ground) < STOREY / 2 - 1) {
      this.floorRequest = null;   // back near this floor (there was no floor that way): ask again next time
    }
    if (!this.floorRequest && this.options.onWalkFloor && Math.abs(ground) > STOREY / 2) {
      this.floorRequest = ground > 0 ? 1 : -1;
      this.options.onWalkFloor(this.floorRequest);
    }
    this.needsRender = true;
  }

  private onWalkKeyDown = (ev: KeyboardEvent): void => {
    if (!this.walking || (ev.target as HTMLElement)?.closest?.('input, textarea, [contenteditable]')) {
      return;
    }
    if (ev.code === 'KeyE') {
      this.toggleNearestDoor();
    }
    if (this.pointerLock?.isLocked && ev.code.startsWith('Arrow')) {
      ev.preventDefault();
    }
    this.keys.add(ev.code);
  };

  private onWalkKeyUp = (ev: KeyboardEvent): void => {
    this.keys.delete(ev.code);
  };
}
