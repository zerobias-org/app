import type { PhysicalSceneLevel } from '../physical/physical-scene';

/*
 * Room capture (POC): a room roughed in from photos, then corrected by hand.
 *
 * Coordinates are feet, origin = the room's north-west (top-left) corner, x east, y south — the same plan convention
 * the physical scene draws in (drawing x → x, drawing y down → y). Items are kept by CENTRE (easier for a model to
 * estimate and for a person to nudge) and converted to the scene's top-left-corner placement in `toSceneLevel`.
 */

export type Wall = 'N' | 'E' | 'S' | 'W';
export type Confidence = 'high' | 'medium' | 'low';
export type EquipmentKind = 'EQUIPMENT' | 'FURNITURE' | 'FIXTURE';

/** A known model of equipment: the real-world spec an item is tied to. Its size is the item's size once linked. */
export interface EquipmentSpec {
  id: string;
  name: string;
  manufacturer: string;
  model: string;
  kind: EquipmentKind;
  width: number;
  depth: number;
  height: number;
  /** How to recognise it in a photo (sent to the model). */
  cues: string;
  /** Where it's found — groups the catalog in the editor. */
  category: string;
}

export interface RoomOpening {
  id: string;
  type: 'DOOR' | 'WINDOW';
  wall: Wall;
  /** Feet along the wall from its start: N / S walls from the west end, E / W walls from the north end. */
  offset: number;
  width: number;
}

export interface RoomItem {
  id: string;
  label: string;
  /** The equipment spec it is tied to, or null when not linked (size is then the estimate). */
  specId: string | null;
  /** The specific physical unit (asset tag / serial) when known. */
  assetTag: string | null;
  x: number;
  y: number;
  width: number;
  depth: number;
  height: number;
  /** Degrees clockwise (seen from above) from the item's width running east. */
  yaw: number;
  confidence: Confidence;
  /** 1-based photo numbers it was seen in. */
  photos: number[];
  notes: string;
}

export interface RoomLayout {
  room: { name: string; width: number; depth: number; height: number };
  openings: RoomOpening[];
  items: RoomItem[];
  /** What the model was unsure about, for the person correcting it. */
  caveats: string[];
}

/**
 * The POC's equipment catalog: typical patient-room and restaurant-bar equipment with representative sizes (feet).
 * Stand-in data — the real catalog would come from the hospital's asset records / manufacturer specs.
 */
export const EQUIPMENT_CATALOG: readonly EquipmentSpec[] = [
  { id: 'bed', name: 'Patient bed', manufacturer: 'Generic', model: 'Med/surg bed', kind: 'EQUIPMENT', width: 3.3, depth: 7.5, height: 2.5,
    cues: 'adjustable hospital bed with side rails, head against the headwall', category: 'Patient room' },
  { id: 'monitor', name: 'Patient monitor', manufacturer: 'Generic', model: 'Bedside monitor', kind: 'EQUIPMENT', width: 1.2, depth: 0.7, height: 1.0,
    cues: 'screen with waveforms, usually on a wall arm or rolling stand beside the bed head', category: 'Patient room' },
  { id: 'iv-pump', name: 'IV pump on pole', manufacturer: 'Generic', model: 'Infusion pump + pole', kind: 'EQUIPMENT', width: 1.8, depth: 1.8, height: 6.0,
    cues: 'tall pole with a wheeled base, infusion pump boxes and bags hanging', category: 'Patient room' },
  { id: 'overbed-table', name: 'Overbed table', manufacturer: 'Generic', model: 'Overbed table', kind: 'FURNITURE', width: 3.0, depth: 1.3, height: 3.0,
    cues: 'C-shaped wheeled table that slides over the bed', category: 'Patient room' },
  { id: 'recliner', name: 'Patient recliner', manufacturer: 'Generic', model: 'Recliner chair', kind: 'FURNITURE', width: 2.6, depth: 3.0, height: 3.6,
    cues: 'large padded reclining chair, often by the window', category: 'Patient room' },
  { id: 'guest-chair', name: 'Guest chair', manufacturer: 'Generic', model: 'Side chair', kind: 'FURNITURE', width: 2.0, depth: 2.0, height: 3.0,
    cues: 'ordinary visitor chair', category: 'Patient room' },
  { id: 'sink', name: 'Hand-wash sink', manufacturer: 'Generic', model: 'Wall sink', kind: 'FIXTURE', width: 2.0, depth: 1.7, height: 3.0,
    cues: 'wall-mounted sink with soap / towel dispensers above', category: 'Patient room' },
  { id: 'cabinet', name: 'Supply cabinet', manufacturer: 'Generic', model: 'Wall cabinet', kind: 'FURNITURE', width: 3.0, depth: 1.5, height: 3.0,
    cues: 'cabinet or casework with drawers / doors against a wall', category: 'Patient room' },
  { id: 'sharps', name: 'Sharps container', manufacturer: 'Generic', model: 'Wall sharps bin', kind: 'FIXTURE', width: 1.0, depth: 0.5, height: 1.3,
    cues: 'small red box mounted on the wall', category: 'Patient room' },
  { id: 'vent', name: 'Ventilator', manufacturer: 'Generic', model: 'ICU ventilator', kind: 'EQUIPMENT', width: 1.8, depth: 2.0, height: 4.5,
    cues: 'wheeled cart with a screen and breathing circuit hoses', category: 'Patient room' },
  { id: 'bar-counter', name: 'Bar counter (14 ft)', manufacturer: 'Generic', model: 'Straight bar, 14 ft', kind: 'FURNITURE', width: 14, depth: 2.5, height: 3.6,
    cues: 'long serving counter with a dark top and a foot rail; bartender side behind it', category: 'Restaurant bar' },
  { id: 'back-bar', name: 'Back bar shelving', manufacturer: 'Generic', model: 'Back bar, 10 ft', kind: 'FURNITURE', width: 10, depth: 1.5, height: 7,
    cues: 'tall shelving of bottles behind the bar, against the wall', category: 'Restaurant bar' },
  { id: 'bar-stool', name: 'Bar stool', manufacturer: 'Generic', model: 'Backless stool', kind: 'FURNITURE', width: 1.4, depth: 1.4, height: 2.6,
    cues: 'round-seat stool with a footring, usually in a row along the bar', category: 'Restaurant bar' },
  { id: 'beer-cooler', name: 'Beer cooler', manufacturer: 'Generic', model: 'Glass-door back bar cooler', kind: 'EQUIPMENT', width: 4, depth: 2.2, height: 3,
    cues: 'low refrigerator with glass doors showing bottles', category: 'Restaurant bar' },
  { id: 'pos', name: 'POS terminal', manufacturer: 'Generic', model: 'Countertop POS', kind: 'EQUIPMENT', width: 1.1, depth: 0.9, height: 1.3,
    cues: 'touch-screen till standing on the bar counter', category: 'Restaurant bar' },
  { id: 'tv', name: 'Wall TV', manufacturer: 'Generic', model: '55" display', kind: 'EQUIPMENT', width: 4, depth: 0.3, height: 2.4,
    cues: 'flat screen mounted high on a wall', category: 'Restaurant bar' },
  { id: 'booth', name: 'Booth (2 benches + table)', manufacturer: 'Generic', model: 'Four-seat booth', kind: 'FURNITURE', width: 4.5, depth: 6, height: 3.8,
    cues: 'two high-backed upholstered benches facing each other across a table, end against a wall', category: 'Restaurant bar' },
  { id: 'high-top', name: 'High-top table', manufacturer: 'Generic', model: 'Bar-height table', kind: 'FURNITURE', width: 2.5, depth: 2.5, height: 3.5,
    cues: 'small square bar-height table on a single pedestal', category: 'Restaurant bar' },
  { id: 'pool-table', name: 'Pool table', manufacturer: 'Generic', model: '8 ft pool table', kind: 'FURNITURE', width: 8, depth: 4.5, height: 2.6,
    cues: 'green felt table with wooden rails and pockets', category: 'Restaurant bar' },
  { id: 'arcade', name: 'Arcade cabinet', manufacturer: 'Generic', model: 'Upright arcade', kind: 'EQUIPMENT', width: 2.4, depth: 2.6, height: 6,
    cues: 'tall upright game cabinet with a lit screen and control panel', category: 'Restaurant bar' },
  { id: 'extinguisher', name: 'Fire extinguisher', manufacturer: 'Generic', model: '10 lb ABC, wall bracket', kind: 'FIXTURE', width: 0.6, depth: 0.5, height: 2,
    cues: 'red cylinder on a wall bracket, often near an exit', category: 'Restaurant bar' },
];

export const specById = (id: string | null): EquipmentSpec | undefined => EQUIPMENT_CATALOG.find((s) => s.id === id);

/** An empty room to start editing from (also what shows before any photos are read). */
export function emptyLayout(): RoomLayout {
  return { room: { name: 'Patient room', width: 14, depth: 16, height: 9 }, openings: [], items: [], caveats: [] };
}

/** Tie an item to a spec: the spec's size replaces the estimate; position and rotation are kept. */
export function linkItem(item: RoomItem, specId: string | null): RoomItem {
  const spec = specById(specId);
  if (!spec) {
    return { ...item, specId: null };
  }
  return { ...item, specId: spec.id, label: item.label || spec.name, width: spec.width, depth: spec.depth, height: spec.height };
}

/** Instructions to paste into Claude Code with the photos: it reads them and writes a layout JSON to import. */
export const ROUGH_IN_PROMPT = `Rough in a floor-plan layout of one room from the photos I've attached (or the image files I name).
Write the result as JSON to room-layout.json (or a path I give), then tell me where it is.

Coordinates: feet, seen from above. Origin = the room's north-west corner; x runs east, y runs south. The wall behind
the bed's headboard, or behind the bar, is NORTH (otherwise the wall the first photo faces); keep that consistent.

How to work:
- The photos overlap and show the same room from different spots; each physical item appears once.
- Use the catalog's known sizes as rulers (floor tiles and doors help too). When an item matches a catalog entry, use
  its id and its exact width / depth / height.
- Items not in the catalog: include them with an estimated size and specId null if they matter to the layout.
  Skip small loose things.
- Things against a wall sit flush with it. Read any asset-tag stickers you can.
- yaw = degrees clockwise seen from above; 0 = width runs west-east with its back to the north wall. Backed against
  the east wall = 90, south wall = 180, west wall = 270.
- Rough is fine: record uncertainty in caveats and per-item confidence instead of leaving things out.

Equipment catalog (feet, width x depth x height):
${EQUIPMENT_CATALOG.map((s) => `- ${s.id}: ${s.name} ${s.width} x ${s.depth} x ${s.height} (${s.cues})`).join('\n')}

JSON shape:
{
  "room": { "name": string, "width": number, "depth": number, "height": number },
  "openings": [ { "type": "DOOR" | "WINDOW", "wall": "N" | "E" | "S" | "W",
    "offset": number (ft along the wall to the near edge: N/S walls from the west end, E/W walls from the north end),
    "width": number } ],
  "items": [ { "label": string, "specId": string | null, "assetTag": string | null,
    "x": number (centre, ft east of the west wall), "y": number (centre, ft south of the north wall),
    "width": number, "depth": number, "height": number, "yaw": number,
    "confidence": "high" | "medium" | "low", "photos": number[] (1-based), "notes": string } ],
  "caveats": string[]
}`;

/**
 * A layout from JSON: a rough-in written by Claude (Claude Code reads the photos and writes this shape), or a file
 * this page downloaded (`{ layout, physical }`). Ids and missing fields are filled in; throws on anything unusable.
 */
export function parseLayoutJson(text: string): RoomLayout {
  const raw = JSON.parse(text);
  const src = raw?.layout ?? raw;
  const num = (v: unknown, fallback: number) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
  const wall = (v: unknown): Wall => (['N', 'E', 'S', 'W'].includes(String(v)) ? (String(v) as Wall) : 'S');
  const conf = (v: unknown): Confidence => (['high', 'medium', 'low'].includes(String(v)) ? (String(v) as Confidence) : 'medium');
  if (!src?.room || !Array.isArray(src.items)) {
    throw new Error('Not a room layout: expected "room" and "items".');
  }
  const room = { name: String(src.room.name ?? 'Room'), width: num(src.room.width, 14), depth: num(src.room.depth, 16), height: num(src.room.height, 9) };
  return {
    room,
    openings: (src.openings ?? []).map((o: any, i: number): RoomOpening => ({
      id: String(o.id ?? `opening-${i + 1}`),
      type: o.type === 'WINDOW' ? 'WINDOW' : 'DOOR',
      wall: wall(o.wall),
      offset: num(o.offset, 0),
      width: num(o.width, 3),
    })),
    items: src.items.map((it: any, i: number): RoomItem => ({
      id: String(it.id ?? `item-${i + 1}`),
      label: String(it.label ?? specById(it.specId)?.name ?? `Item ${i + 1}`),
      specId: specById(it.specId) ? String(it.specId) : null,
      assetTag: it.assetTag ? String(it.assetTag) : null,
      x: num(it.x, room.width / 2),
      y: num(it.y, room.depth / 2),
      width: num(it.width, 2),
      depth: num(it.depth, 2),
      height: num(it.height, 3),
      yaw: ((Math.round(num(it.yaw, 0)) % 360) + 360) % 360,
      confidence: conf(it.confidence),
      photos: Array.isArray(it.photos) ? it.photos.map(Number).filter(Number.isFinite) : [],
      notes: String(it.notes ?? ''),
    })),
    caveats: Array.isArray(src.caveats) ? src.caveats.map(String) : [],
  };
}

const T3 = 'zerobias_zerobias_base_schema_'; // = physical-scene's T3 (not imported: the scene module is lazy-loaded)
const WALL_DEPTH = 0.5;
const PLAN_ID = 'room-capture-plan';
const ROOM_ID = 'room-capture-room';
const PX_PER_FT = 12; // the scene's default plan scale when the plan has no calibration

/** The layout as physical-scene records: one FloorPlan, one room, its openings and items (as assets). */
export function toSceneLevel(layout: RoomLayout): PhysicalSceneLevel {
  const { room } = layout;
  const inRoom = (placement: Record<string, unknown>) => ({ id: ROOM_ID, [T3 + 'placement']: { unit: 'FOOT', ...placement } });

  const openings = layout.openings.map((o) => {
    const alongNS = o.wall === 'N' || o.wall === 'S';
    const x = alongNS ? o.offset : o.wall === 'E' ? room.width - WALL_DEPTH / 2 : -WALL_DEPTH / 2;
    const y = alongNS ? (o.wall === 'S' ? room.depth - WALL_DEPTH / 2 : -WALL_DEPTH / 2) : o.offset;
    return {
      id: o.id,
      name: o.type === 'DOOR' ? 'Door' : 'Window',
      entryType: o.type,
      operation: o.type === 'DOOR' ? 'SWING' : undefined,
      extent: { width: alongNS ? o.width : WALL_DEPTH, depth: alongNS ? WALL_DEPTH : o.width, unit: 'FOOT' },
      placedIn: inRoom({ x, y }),
    };
  });

  const assets = layout.items.map((i) => {
    // The scene places (and rotates) an object by its top-left corner; the layout keeps centres.
    const a = (i.yaw * Math.PI) / 180;
    const hx = i.width / 2;
    const hy = i.depth / 2;
    const cornerX = i.x - (hx * Math.cos(a) - hy * Math.sin(a));
    const cornerY = i.y - (hx * Math.sin(a) + hy * Math.cos(a));
    return {
      id: i.id,
      name: i.label,
      kind: specById(i.specId)?.kind ?? 'EQUIPMENT',
      // Linked to a real-world spec: the viewer draws that spec's 3D model (see equipment-models.ts).
      modelId: specById(i.specId)?.id ?? null,
      assetTag: i.assetTag,
      extent: { width: i.width, depth: i.depth, height: i.height, unit: 'FOOT' },
      placedIn: inRoom({ x: cornerX, y: cornerY, yaw: i.yaw }),
    };
  });

  return {
    FloorPlan: [{
      id: PLAN_ID,
      name: room.name,
      extent: { width: room.width, depth: room.depth, unit: 'FOOT' },
      spaces: [{ id: ROOM_ID, [T3 + 'planPosition']: { x: 0, y: 0, width: room.width * PX_PER_FT, height: room.depth * PX_PER_FT } }],
    }],
    PhysicalSpace: [{ id: ROOM_ID, name: room.name, spaceType: 'ROOM', extent: { width: room.width, depth: room.depth, height: room.height, unit: 'FOOT' } }],
    PhysicalOpening: openings,
    PhysicalAsset: assets,
    PhysicalObject: [],
    SecurityDevice: [],
  };
}

export const ROOM_SCENE_ID = ROOM_ID;
