import { PHYSICAL_COLORS, physicalColorOf } from './physical-colors';

/*
 * The physical view's themes, ported from the floor-planner POC. A theme decides what colour each record is drawn in
 * (`paintColor`) and how the scene draws it (`PhysicalThemeConfig`); the component adds the theme's backdrop and label
 * styles from `.fx-<id>` in the SCSS. Framework- and three-free so the component can use it without loading three.js.
 *
 * Theme colours are fixed effect / brand palettes (a blueprint is navy in light and dark mode alike), so they are
 * literals here rather than --zb-* variables. Only the default theme follows the app theme.
 */

export type PhysicalThemeId =
  | 'kind' | 'room' | 'height' | 'blueprint' | 'mono' | 'hologram' | 'synthwave' | 'rain' | 'starship' | 'zerobias'
  | 'thermal' | 'sketch' | 'nightvision' | 'tron' | 'papermodel' | 'secops' | 'alerts';

export const PHYSICAL_THEME_IDS: PhysicalThemeId[] = [
  'kind', 'room', 'height', 'blueprint', 'mono', 'hologram', 'synthwave', 'rain', 'starship', 'zerobias',
  'thermal', 'sketch', 'nightvision', 'tron', 'papermodel', 'secops', 'alerts',
];

export interface PhysicalThemeConfig {
  /** Clear colour; null = transparent, so the component's backdrop (and the app theme) shows through. */
  background: string | null;
  grid: [string, string];
  /** Fills turn additive and faint, and every body gets bright edges. */
  glow?: boolean;
  /** Glow with almost no fill: the edges carry the shape. */
  edgesOnly?: boolean;
  /** Ink outlines over the fills (architect sketch). */
  ink?: string;
  wall?: string;
  wallOpacity?: number;
  /** Everything but security (doors, devices) fades back. */
  dimOthers?: boolean;
  coverageBoost?: number;
  /** Soft sun shadows on a shadow catcher (paper model). */
  shadows?: boolean;
  /**
   * The selection colour: the selected object's thick outline, halo and floor ring. Picked per theme to stand out
   * against that theme's own palette.
   */
  select: string;
}

export const PHYSICAL_THEMES: Record<PhysicalThemeId, PhysicalThemeConfig> = {
  kind: { background: null, grid: ['#30363d', '#1c2128'], select: '#ffffff' },
  room: { background: null, grid: ['#30363d', '#1c2128'], select: '#ffffff' },
  height: { background: null, grid: ['#30363d', '#1c2128'], select: '#ffffff' },
  blueprint: { background: '#0a1f3d', grid: ['#2f5d8f', '#173a63'], select: '#ffd33d' },
  mono: { background: null, grid: ['#30363d', '#1c2128'], select: '#ffffff' },
  hologram: { background: null, grid: ['#0f4c75', '#06253d'], glow: true, select: '#ffb000' },
  synthwave: { background: '#0d1117', grid: ['#ff2a6d', '#4a1550'], glow: true, select: '#ffffff' },
  rain: { background: '#0d1117', grid: ['#0a5c1a', '#062b0d'], glow: true, select: '#ffffff' },
  starship: { background: '#000000', grid: ['#3a2a14', '#1a130a'], select: '#ffffff' },
  zerobias: { background: null, grid: ['#00587c', '#00344b'], select: '#ffffff' },
  thermal: { background: '#05000d', grid: ['#2a0b3d', '#14061f'], select: '#00e5ff' },
  sketch: { background: null, grid: ['#cfc8b6', '#e6e0d0'], ink: '#2e2a24', wall: '#fbfaf6', wallOpacity: 0.55, select: '#b3261e' },
  nightvision: { background: null, grid: ['#14501a', '#072409'], glow: true, coverageBoost: 1.4, select: '#ffffff' },
  tron: { background: '#000000', grid: ['#00b8d4', '#00262c'], glow: true, edgesOnly: true, select: '#ff2a6d' },
  papermodel: { background: '#e9e4da', grid: ['#d3ccbe', '#e2dccf'], shadows: true, wall: '#d8c9a8', wallOpacity: 0.92, select: '#c62828' },
  secops: { background: '#0e1116', grid: ['#262c36', '#161b22'], dimOthers: true, coverageBoost: 1.6, select: '#ffffff' },
  alerts: { background: null, grid: ['#30363d', '#1c2128'], select: '#ffffff' },
};

/** Alert severities, worst first, and the colour the alerts theme draws each in. */
export const ALERT_SEVERITIES = ['Critical', 'High', 'Medium', 'Low', 'Info'] as const;
export const ALERT_COLORS: Record<string, string> = {
  Critical: '#ff4d8d', High: '#f85149', Medium: '#d29922', Low: '#58a6ff', Info: '#8b949e',
};
/** The alerts theme: rooms and things with no open alert. */
export const ALERT_NONE = { space: '#3d444d', other: '#6e7681' };

/** The worse of two severities (null = none). */
export function worseSeverity(a: string | null, b: string | null): string | null {
  const rank = (s: string | null) => (s ? ALERT_SEVERITIES.indexOf(s as any) : 99);
  return rank(a) <= rank(b) ? a : b;
}

const ROOM_PALETTE = ['#58a6ff', '#3fb950', '#f778ba', '#d29922', '#a371f7', '#39c5cf', '#ffa657', '#7ee787', '#ff7b72', '#e3b341', '#79c0ff', '#d2a8ff', '#56d4dd', '#bc8cff'];
export const HEIGHT_RAMP: [number, string][] = [[0, '#1f6feb'], [1.5, '#39c5cf'], [3, '#3fb950'], [5, '#d29922'], [8, '#f85149']];
export const MAGMA = ['#05000d', '#2c0b4f', '#6a1c80', '#b5367a', '#f1605d', '#feaf77', '#fcfdbf'];

const ZEROBIAS = {
  space: { ROOM: '#03aff0', ZONE: '#6aa84f', CORRIDOR: '#6d96b0', RACK_ROW: '#6aa84f', RACK: '#81cfff', OTHER: '#88b0cc' } as Record<string, string>,
  kind: {
    FURNITURE: '#20b7f8', FIXTURE: '#88b0cc', EQUIPMENT: '#81cfff', NETWORK_DEVICE: '#03aff0', SAFETY_EQUIPMENT: '#cc0000',
    CONTAINER: '#a3cce8', SIGNAGE: '#6aa84f', VEHICLE: '#a3cce8', OTHER: '#c6e7ff',
  } as Record<string, string>,
  opening: '#6aa84f',
  device: '#ffb300',
};
const STARSHIP = {
  space: { ROOM: '#9999ff', ZONE: '#cc99cc', CORRIDOR: '#ff9966', RACK_ROW: '#cc99cc', RACK: '#99ccff', OTHER: '#ffcc99' } as Record<string, string>,
  kind: {
    FURNITURE: '#ff9900', FIXTURE: '#cc99cc', EQUIPMENT: '#99ccff', NETWORK_DEVICE: '#9999ff', SAFETY_EQUIPMENT: '#cc6666',
    CONTAINER: '#ffcc66', SIGNAGE: '#ff9966', VEHICLE: '#ffcc66', OTHER: '#ffcc99',
  } as Record<string, string>,
  opening: '#ffcc66',
  device: '#cc6666',
};
const SYNTH_KIND: Record<string, string> = { FURNITURE: '#05d9e8', FIXTURE: '#ff2a6d', EQUIPMENT: '#f9c80e', OTHER: '#d1f7ff' };
const PAPER_KIND: Record<string, string> = {
  FURNITURE: '#e8dcc4', FIXTURE: '#d4c8ae', EQUIPMENT: '#c9d3d6', NETWORK_DEVICE: '#b8c7cc', SAFETY_EQUIPMENT: '#d99a8b',
  CONTAINER: '#d9c7a0', SIGNAGE: '#c7d1b5', VEHICLE: '#d9c7a0', OTHER: '#ddd3bf',
};

// Security ops: a door takes the colour of its strictest side; devices by role.
const LOCK_RANK = ['FREE', 'OTHER', 'KEY', 'CODE', 'CREDENTIAL_OR_KEY', 'CREDENTIAL', 'NO_EGRESS'];
export const SECOPS_LOCK: Record<string, string> = {
  FREE: '#3fb950', OTHER: '#8b949e', KEY: '#d29922', CODE: '#a371f7', CREDENTIAL_OR_KEY: '#58a6ff', CREDENTIAL: '#2f81f7', NO_EGRESS: '#f85149',
};
/** [device types, colour, i18n suffix] */
export const SECOPS_DEVICE: [string[], string, string][] = [
  [['CARD_READER', 'KEYPAD', 'BIOMETRIC_READER', 'INTERCOM'], '#39c5cf', 'Readers'],
  [['ELECTRONIC_LOCK', 'DOOR_CONTACT', 'REX_BUTTON'], '#f0883e', 'Locks'],
  [['CAMERA'], '#ff7b72', 'Cameras'],
  [['MOTION_SENSOR', 'GLASS_BREAK_SENSOR', 'SMOKE_DETECTOR', 'TEMPERATURE_SENSOR', 'HUMIDITY_SENSOR', 'WATER_LEAK_SENSOR'], '#e3b341', 'Sensors'],
  [['ALARM_PANEL', 'SIREN', 'OTHER'], '#d2a8ff', 'Panels'],
];
/** Lock values in legend order, with their i18n suffix. */
export const SECOPS_LOCK_LEGEND: [string, string][] = [
  ['CREDENTIAL', 'Badge'], ['CREDENTIAL_OR_KEY', 'BadgeOrKey'], ['CODE', 'Code'], ['KEY', 'Key'], ['NO_EGRESS', 'NoEntry'], ['FREE', 'Free'],
];

/** What the scene knows about a record that some themes colour by. */
export interface PhysicalPaintContext {
  /** Index of the record's top-level space among the level's top-level spaces (sorted by id). */
  rootIndex: number;
  /** Height of the record's top above the floor, in feet. */
  top: number;
  /** The record's strictest lock across its `connects` (openings only). */
  lock: string | null;
  /** The worst open alert on the record, or (spaces) on anything in it; null when none. */
  alert?: string | null;
}

const T3 = 'zerobias_zerobias_base_schema_';

export function strictestLock(opening: any): string | null {
  let best: string | null = null;
  for (const link of opening?.connects ?? []) {
    const lock = link && typeof link === 'object' ? link[T3 + 'spaceAccess']?.locking : null;
    if (lock && (best == null || LOCK_RANK.indexOf(lock) > LOCK_RANK.indexOf(best))) {
      best = lock;
    }
  }
  return best;
}

/** The colour a record is drawn in under a theme. */
export function paintColor(theme: PhysicalThemeId, o: any, t: string, ctx: PhysicalPaintContext): string {
  const base = physicalColorOf(o, t) ?? PHYSICAL_COLORS.kind['OTHER'];
  switch (theme) {
    case 'room':
      return ROOM_PALETTE[Math.max(0, ctx.rootIndex) % ROOM_PALETTE.length];
    case 'height':
      return t === 'PhysicalSpace' ? '#6e7681' : rampColor(HEIGHT_RAMP, ctx.top);
    case 'blueprint':
      return t === 'PhysicalSpace' ? '#8cc4ff' : t === 'PhysicalOpening' ? '#ffffff' : '#cfe6ff';
    case 'mono':
      return t === 'PhysicalSpace' ? '#8b949e' : '#c9d1d9';
    case 'hologram':
      return t === 'PhysicalSpace' ? '#2b8fd6' : t === 'PhysicalOpening' ? '#b8f0ff' : '#4fc3ff';
    case 'synthwave':
      if (t === 'PhysicalSpace') {
        return o.spaceType === 'ZONE' ? '#ff2a6d' : '#b967ff';
      }
      if (t === 'PhysicalOpening') {
        return '#ff6c11';
      }
      return t === 'SecurityDevice' ? '#f9c80e' : SYNTH_KIND[o.kind] ?? '#05d9e8';
    case 'rain':
      return t === 'PhysicalSpace' ? '#00a82d' : t === 'PhysicalObject' ? '#00c837' : '#00ff41';
    case 'starship':
      if (t === 'PhysicalSpace') {
        return STARSHIP.space[o.spaceType] ?? STARSHIP.space['ROOM'];
      }
      if (t === 'PhysicalOpening') {
        return STARSHIP.opening;
      }
      return t === 'SecurityDevice' ? STARSHIP.device : STARSHIP.kind[o.kind] ?? STARSHIP.kind['OTHER'];
    case 'zerobias':
      if (t === 'PhysicalSpace') {
        return ZEROBIAS.space[o.spaceType] ?? ZEROBIAS.space['ROOM'];
      }
      if (t === 'PhysicalOpening') {
        return ZEROBIAS.opening;
      }
      return t === 'SecurityDevice' ? ZEROBIAS.device : ZEROBIAS.kind[o.kind] ?? ZEROBIAS.kind['OTHER'];
    case 'thermal':
      return magma(heatOf(o, t, ctx.top));
    case 'sketch':
      if (t === 'PhysicalSpace') {
        return o.spaceType === 'ZONE' ? '#8a8170' : '#3a352d';
      }
      if (t === 'PhysicalOpening') {
        return '#8a8170';
      }
      return t === 'SecurityDevice' ? '#b3261e' : '#fbfaf6';
    case 'nightvision':
      if (t === 'PhysicalSpace') {
        return o.spaceType === 'ZONE' ? '#2fae3c' : '#1f7a2a';
      }
      if (t === 'PhysicalOpening') {
        return '#9cff9c';
      }
      if (t === 'SecurityDevice') {
        return '#8dff8d';
      }
      return t === 'PhysicalObject' ? '#2a8f36' : '#39d353';
    case 'tron':
      if (t === 'PhysicalSpace') {
        return o.spaceType === 'ZONE' ? '#ff9e00' : '#00e5ff';
      }
      if (t === 'PhysicalOpening') {
        return '#ffffff';
      }
      return t === 'SecurityDevice' ? '#ff9e00' : '#00e5ff';
    case 'papermodel':
      if (t === 'PhysicalSpace') {
        return o.spaceType === 'ZONE' ? '#cdbf9f' : '#b9aa8b';
      }
      if (t === 'PhysicalOpening') {
        return '#9c8a6b';
      }
      return t === 'SecurityDevice' ? '#c96f5a' : PAPER_KIND[o.kind] ?? PAPER_KIND['OTHER'];
    case 'alerts':
      return ctx.alert ? ALERT_COLORS[ctx.alert] ?? ALERT_COLORS['Medium'] : t === 'PhysicalSpace' ? ALERT_NONE.space : ALERT_NONE.other;
    case 'secops':
      if (t === 'PhysicalSpace') {
        return '#2d333b';
      }
      if (t === 'PhysicalOpening') {
        return o.entryType === 'WINDOW' ? '#444c56' : SECOPS_LOCK[ctx.lock ?? ''] ?? '#6e7681'; // windows aren't access points
      }
      if (t === 'SecurityDevice') {
        return SECOPS_DEVICE.find(([types]) => types.includes(o.deviceType))?.[1] ?? '#d2a8ff';
      }
      return '#30363d';
    default:
      return base;
  }
}

/** Thermal: how hot an object reads — its top above the floor, plus a load for powered kinds. */
function heatOf(o: any, t: string, top: number): number {
  if (t === 'PhysicalSpace') {
    return ({ ZONE: 0.14, RACK_ROW: 0.3, RACK: 0.55 } as Record<string, number>)[o.spaceType] ?? 0.08;
  }
  const load = t === 'SecurityDevice' ? 0.3 : ({ EQUIPMENT: 0.45, NETWORK_DEVICE: 0.4, VEHICLE: 0.15 } as Record<string, number>)[o.kind] ?? 0;
  return 0.18 + Math.min(0.4, top / 20) + load;
}

function magma(v: number): string {
  const x = Math.max(0, Math.min(1, v)) * (MAGMA.length - 1);
  const i = Math.min(MAGMA.length - 2, Math.floor(x));
  return lerpHex(MAGMA[i], MAGMA[i + 1], x - i);
}

function rampColor(ramp: [number, string][], value: number): string {
  for (let i = 1; i < ramp.length; i++) {
    const [h0, c0] = ramp[i - 1];
    const [h1, c1] = ramp[i];
    if (value <= h1 || i === ramp.length - 1) {
      return lerpHex(c0, c1, Math.max(0, Math.min(1, (value - h0) / (h1 - h0))));
    }
  }
  return ramp[0][1];
}

function lerpHex(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (shift: number) => Math.round(((pa >> shift) & 255) + ((((pb >> shift) & 255) - ((pa >> shift) & 255)) * t));
  return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
}
