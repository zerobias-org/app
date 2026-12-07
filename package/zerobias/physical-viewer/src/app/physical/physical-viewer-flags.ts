import { PHYSICAL_THEME_IDS, type PhysicalThemeId } from './physical-themes';

/*
 * Demo switches for the physical viewer — the component reads these once, so flipping a value here is the whole change.
 */
export const PHYSICAL_VIEWER_FLAGS = {
  /** The 2D / 3D toggle in the toolbar. Off: the viewer stays in `defaultView`. */
  viewToggle: true,
  /** The theme menu in the toolbar. Off: always the default "By kind" theme, and a remembered theme is ignored. */
  themes: true,
  /**
   * The themes the menu offers (in physical-themes.ts order). The rest stay in the code, switched off; a remembered
   * theme that's switched off falls back to "By kind".
   */
  enabledThemes: [...PHYSICAL_THEME_IDS] as PhysicalThemeId[],
  /** The view the viewer opens in (and keeps, when the toggle is off). */
  defaultView: '2d' as '2d' | '3d',
};
