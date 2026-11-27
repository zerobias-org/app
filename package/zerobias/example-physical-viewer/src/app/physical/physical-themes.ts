import { PHYSICAL_COLORS, physicalColorOf } from './physical-colors';

/*
 * The physical view's themes: each decides what colour a record is drawn in (`paintColor`) and the scene's grid and
 * selection colours (`PhysicalThemeConfig`). The canvas is transparent, so the app theme (light / dark) is the backdrop.
 * Framework- and three-free so the component can use it without loading three.js.
 *
 * Add a theme: its id here, a `PHYSICAL_THEMES` entry, a `paintColor` case, a name in physical-strings.ts, and (if it
 * colours by something other than the record's own colour) a legend in the viewer's `buildLegend` / `buildLegendRamp`.
 */

export type PhysicalThemeId = 'kind' | 'room' | 'height' | 'alerts';

export const PHYSICAL_THEME_IDS: PhysicalThemeId[] = ['kind', 'room', 'height', 'alerts'];

export interface PhysicalThemeConfig {
  grid: [string, string];
  /** The selection colour: the selected object's thick outline, halo and floor ring. */
  select: string;
}

const DEFAULT_CONFIG: PhysicalThemeConfig = { grid: ['#30363d', '#1c2128'], select: '#ffffff' };

export const PHYSICAL_THEMES: Record<PhysicalThemeId, PhysicalThemeConfig> = {
  kind: DEFAULT_CONFIG,
  room: DEFAULT_CONFIG,
  height: DEFAULT_CONFIG,
  alerts: DEFAULT_CONFIG,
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

/** What the scene knows about a record that some themes colour by. */
export interface PhysicalPaintContext {
  /** Index of the record's top-level space among the level's top-level spaces (sorted by id). */
  rootIndex: number;
  /** Height of the record's top above the floor, in feet. */
  top: number;
  /** The worst open alert on the record, or (spaces) on anything in it; null when none. */
  alert?: string | null;
}

/** The colour a record is drawn in under a theme. */
export function paintColor(theme: PhysicalThemeId, o: any, t: string, ctx: PhysicalPaintContext): string {
  switch (theme) {
    case 'room':
      return ROOM_PALETTE[Math.max(0, ctx.rootIndex) % ROOM_PALETTE.length];
    case 'height':
      return t === 'PhysicalSpace' ? '#6e7681' : rampColor(HEIGHT_RAMP, ctx.top);
    case 'alerts':
      return ctx.alert ? ALERT_COLORS[ctx.alert] ?? ALERT_COLORS['Medium'] : t === 'PhysicalSpace' ? ALERT_NONE.space : ALERT_NONE.other;
    default:
      return physicalColorOf(o, t) ?? PHYSICAL_COLORS.kind['OTHER'];
  }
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
