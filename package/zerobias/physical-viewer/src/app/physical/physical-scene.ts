import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { PHYSICAL_THEMES, PhysicalThemeConfig, PhysicalThemeId, paintColor, strictestLock } from './physical-themes';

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
  /** A selection made in the scene (null = cleared). */
  onSelect?: (id: string | null) => void;
  /** The colour each record is drawn in under the current theme (record id → colour), after every change. */
  onColors?: (colors: Record<string, string>) => void;
  theme?: PhysicalThemeId;
}

const UNIT_TO_FT: Record<string, number> = { FOOT: 1, INCH: 1 / 12, METRE: 3.28084, CENTIMETRE: 0.0328084, MILLIMETRE: 0.00328084 };
const COMPASS: Record<string, number> = { N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315 };
const WALL_HEIGHT = 8;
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

    this.scene.add(new THREE.AmbientLight(0xffffff, 0.8));
    this.sun.position.set(80, 200, 120);
    this.scene.add(this.sun, this.sun.target, this.world, this.helpers);
    this.orthoCam.up.set(0, 0, -1);

    // A lost context is restored by the browser if we ask; rebuild once it is back.
    this.renderer.domElement.addEventListener('webglcontextlost', (ev) => ev.preventDefault());
    this.renderer.domElement.addEventListener('webglcontextrestored', () => this.rebuild());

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

  public setLevel(level: PhysicalSceneLevel): void {
    this.level = level;
    this.reindex();
    this.rebuild();
    this.fit();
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
    this.drawing?.dispose();
    this.renderer.dispose();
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
    this.buildHelpers();
    for (const id of this.rootIds()) {
      this.buildNode(id, this.world);
    }
    // Fresh groups only get world matrices on the next render; focus / fit / pulse measure them before that, and
    // three's Box3.setFromObject only refreshes the object itself — nested objects would measure as if at the origin.
    this.scene.updateMatrixWorld(true);
    this.applyShadows();
    this.emitColors();
    this.updateSelectionRing();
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
    for (const c of this.children.get(id) ?? []) {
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
      color, transparent: true, opacity: selected ? 0.32 : zone ? 0.1 : 0.16, depthWrite: false, side: THREE.DoubleSide,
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
      const wallHeight = this.sizeFt(o).h;
      const wallColor = this.theme().wall ?? (this.themeId === 'kind' ? '#c9d1d9' : color);
      const wallOpacity = this.theme().wallOpacity ?? 0.28;
      const wallMat = new THREE.MeshLambertMaterial({ color: wallColor, transparent: wallOpacity < 1, opacity: wallOpacity, depthWrite: wallOpacity > 0.9 });
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        if (len < 0.05) {
          continue;
        }
        const wall = new THREE.Mesh(new THREE.BoxGeometry(len, wallHeight, WALL_THICKNESS), wallMat);
        wall.position.set((a.x + b.x) / 2, wallHeight / 2, (a.y + b.y) / 2);
        wall.rotation.y = Math.atan2(-(b.y - a.y), b.x - a.x);
        g.add(wall);
        this.glowify(wall, wallColor, false, 0.07);
        this.inkify(wall, false);
      }
    }
    if (this.layers.labels && visible) {
      this.label(o, g, this.sizeFt(o), false);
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
    this.glowify(mesh, color, selected, flat ? 0.12 : 0.16);
    this.inkify(mesh, selected);
    this.selectionHighlight(mesh, selected);
    if (selected && visible) {
      this.label(o, g, sz, true);
    }
  }

  private buildOpening(o: any, g: THREE.Group, selected: boolean): void {
    const visible = this.layers.openings;
    const sz = this.sizeFt(o);
    const color = this.paint(o, 'PhysicalOpening');
    const geo = new THREE.BoxGeometry(sz.w, sz.h, sz.d);
    geo.translate(sz.w / 2, sz.h / 2, sz.d / 2);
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
    this.animateSelectionRing();
    this.controls?.update();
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
    this.downAt = ev.button === 0 ? { x: ev.clientX, y: ev.clientY } : null;
  };

  private onPointerMove = (ev: PointerEvent): void => {
    if (ev.buttons) {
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
    const id = this.pick(ev);
    if (id) {
      this.focusId(id);
    }
  };
}
