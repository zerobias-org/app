/*
 * The physical view's palette — shared by the WebGL scene and the component's outline / inspector icons. Kept out of
 * physical-scene.ts so the component can use it without pulling three.js into the main bundle.
 */
export const PHYSICAL_COLORS = {
  space: { ROOM: '#58a6ff', ZONE: '#d2a8ff', CORRIDOR: '#56d4dd', OTHER: '#8b949e' } as Record<string, string>,
  kind: {
    FURNITURE: '#a371f7', FIXTURE: '#3fb950', EQUIPMENT: '#d29922', NETWORK_DEVICE: '#39c5cf', SAFETY_EQUIPMENT: '#f85149',
    CONTAINER: '#bc8cff', SIGNAGE: '#e3b341', VEHICLE: '#ffa657', CONSUMABLE: '#7ee787', OTHER: '#8b949e',
  } as Record<string, string>,
  opening: { DOOR: '#f0883e', WINDOW: '#79c0ff' } as Record<string, string>,
  openingDefault: '#ffa657',
  device: '#ff7b72',
  selected: '#ffffff',
};

/** The color a record is drawn in: spaces by spaceType, assets / objects by kind, openings by entryType. */
export function physicalColorOf(record: any, type: string): string | null {
  switch (type) {
    case 'PhysicalSpace':
      return PHYSICAL_COLORS.space[record?.spaceType] ?? PHYSICAL_COLORS.space['ROOM'];
    case 'PhysicalOpening':
      return PHYSICAL_COLORS.opening[record?.entryType] ?? PHYSICAL_COLORS.openingDefault;
    case 'SecurityDevice':
      return PHYSICAL_COLORS.device;
    case 'PhysicalAsset':
    case 'PhysicalObject':
      return PHYSICAL_COLORS.kind[record?.kind] ?? PHYSICAL_COLORS.kind['OTHER'];
    default:
      return null;
  }
}
