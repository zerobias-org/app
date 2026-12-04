/**
 * The default stair: what the viewer draws in a stair space when the data has no steps of its own (or only steps
 * without heights). Pure geometry, in the space's own feet (x east, y south, origin its top-left corner).
 *
 * - Shape from the space: wide enough for two flights side by side → a U-stair (two flights, a landing at the far end);
 *   narrower → one straight flight along the space.
 * - The entry is the doorway into the stair on this floor. The floor below steps on at the foot (role `up`): flight 1
 *   starts under the doorway. The floor above steps off at the head (role `down`): flight 2 (or the straight flight's
 *   top) ends under its doorway. So both floors, each from its own doorway, describe the same stair.
 * - Risers split the storey evenly (about 7.5 in); treads are 10 in, shortened if the space is too short for them.
 */

export interface StairPt { x: number; y: number }
export interface StairRect { x: number; y: number; w: number; d: number }

/** One step: its tread, and which riser it is (1 = the first step up from the lower floor). */
export interface StairStep extends StairRect { riser: number; flight: 1 | 2 }

export interface StairLayout {
  shape: 'U' | 'straight';
  /** Risers from floor to floor; riserFt is each one's height. */
  risers: number;
  riserFt: number;
  steps: StairStep[];
  landing: (StairRect & { riser: number }) | null;
  /** The walking line for the plan arrow, start to head; `label` is UP from the floor below, DN from the floor above. */
  arrow: StairPt[];
  label: 'UP' | 'DN';
  /** Floor below only: the cut line across the up flight; what is past it (higher) is drawn faint. */
  cut: [StairPt, StairPt] | null;
  /** Steps (by riser) and the landing above the cut plane, drawn faint on the floor below. */
  aboveCut: Set<number>;
}

/** Side of the space the stair is entered from, and the doorway's span along it (ft from the edge's start). */
export interface StairEntry {
  side: 'N' | 'E' | 'S' | 'W';
  from: number;
  to: number;
}

export const RISER_TARGET_FT = 7.5 / 12;
export const TREAD_FT = 10 / 12;
/** Two flights of at least ~3 ft plus the rail between them. */
export const U_MIN_WIDTH_FT = 6.6;
const RAIL_FT = 0.3;
const NOSE_FT = 0.5;
const CUT_AT = 0.72;

/**
 * Lay out the stair in a w × d space. `entry` null: entered from the north, west half. `role`: `up` on the floor the
 * stair rises from, `down` on the floor it arrives at. `storey`: floor-to-floor height (ft).
 */
export function stairLayout(w: number, d: number, entry: StairEntry | null, role: 'up' | 'down', storey = 10): StairLayout {
  const side = entry?.side ?? (w <= d ? 'N' : 'W');
  // Frame: the entry edge along x (width W), into the space along y (length L).
  const [W, L] = side === 'N' || side === 'S' ? [w, d] : [d, w];
  // The doorway's span in frame x. Spans run from each edge's start, going round the space clockwise (N: west→east,
  // E: north→south, S: east→west, W: south→north), and `toSpace` lays the frame's x along each edge the same way.
  const span = entry ? [entry.from, entry.to] : [0, Math.min(3, W)];
  const toSpace = (r: StairRect): StairRect => {
    switch (side) {
      case 'N': return r;
      case 'S': return { x: w - r.x - r.w, y: d - r.y - r.d, w: r.w, d: r.d };
      case 'E': return { x: w - r.y - r.d, y: r.x, w: r.d, d: r.w };
      default: return { x: r.y, y: d - r.x - r.w, w: r.d, d: r.w };
    }
  };
  const pt = (p: StairPt): StairPt => {
    const r = toSpace({ x: p.x, y: p.y, w: 0, d: 0 });
    return { x: r.x, y: r.y };
  };

  const risers = Math.max(2, Math.round(storey / RISER_TARGET_FT));
  const riserFt = storey / risers;
  const label = role === 'up' ? 'UP' : 'DN';
  const centre = (span[0] + span[1]) / 2;

  if (W >= U_MIN_WIDTH_FT) {
    const fw = (W - RAIL_FT) / 2;
    const perFlight = Math.floor(risers / 2) - 1;          // treads per flight; the landing is the riser between
    const landingD = Math.max(fw, 3);
    const tread = Math.max(0.3, Math.min(TREAD_FT, (L - NOSE_FT - landingD) / perFlight));
    // Flight 1 starts under the doorway on the floor below; flight 2 ends under it on the floor above.
    const doorwayLeft = centre < W / 2;
    const flight1Left = role === 'up' ? doorwayLeft : !doorwayLeft;
    const x1 = flight1Left ? 0 : W - fw;
    const x2 = flight1Left ? W - fw : 0;
    const steps: StairStep[] = [];
    for (let i = 0; i < perFlight; i++) {
      steps.push({ ...toSpace({ x: x1, y: NOSE_FT + i * tread, w: fw, d: tread }), riser: i + 1, flight: 1 });
    }
    const landingY = NOSE_FT + perFlight * tread;
    const landingRiser = perFlight + 1;
    const landing = { ...toSpace({ x: 0, y: landingY, w: W, d: L - landingY }), riser: landingRiser };
    for (let j = 0; j < perFlight; j++) {
      steps.push({ ...toSpace({ x: x2, y: NOSE_FT + (perFlight - 1 - j) * tread, w: fw, d: tread }), riser: landingRiser + 1 + j, flight: 2 });
    }
    const c1 = x1 + fw / 2;
    const c2 = x2 + fw / 2;
    const cutY = NOSE_FT + perFlight * tread * CUT_AT;
    const turnY = landingY + (L - landingY) / 2;
    const arrow = role === 'up'
      ? [{ x: c1, y: NOSE_FT + 0.3 }, { x: c1, y: cutY - 0.4 }]
      : [{ x: c2, y: NOSE_FT + 0.3 }, { x: c2, y: turnY }, { x: c1, y: turnY }, { x: c1, y: NOSE_FT + 0.5 }];
    const aboveCut = new Set<number>();
    if (role === 'up') {
      steps.filter((s) => s.flight === 2 || s.riser > perFlight * CUT_AT).forEach((s) => aboveCut.add(s.riser));
      aboveCut.add(landingRiser);
    }
    return {
      shape: 'U', risers, riserFt, steps, landing, arrow: arrow.map(pt), label,
      cut: role === 'up' ? [pt({ x: x1, y: cutY + 0.5 }), pt({ x: x1 + fw, y: cutY - 0.5 })] : null,
      aboveCut,
    };
  }

  // Straight: one flight the length of the space. From the floor below the foot is at the doorway, rising away;
  // from the floor above the head is at the doorway (the same stair seen from its top).
  // The flight is centred in the space, so the floor below and the floor above (entering from opposite ends) agree.
  const treads = risers - 1;
  const tread = Math.max(0.3, Math.min(TREAD_FT, (L - 2 * NOSE_FT) / treads));
  const run = treads * tread;
  const start = (L - run) / 2;
  const steps: StairStep[] = [];
  for (let i = 0; i < treads; i++) {
    const y = role === 'up' ? start + i * tread : start + (treads - 1 - i) * tread;
    steps.push({ ...toSpace({ x: 0, y, w: W, d: tread }), riser: i + 1, flight: 1 });
  }
  const cutY = start + run * CUT_AT;
  const arrow = role === 'up'
    ? [{ x: W / 2, y: start + 0.3 }, { x: W / 2, y: cutY - 0.4 }]
    : [{ x: W / 2, y: start + 0.3 }, { x: W / 2, y: start + run - 0.3 }];
  const aboveCut = new Set<number>();
  if (role === 'up') {
    steps.filter((s) => s.riser > treads * CUT_AT).forEach((s) => aboveCut.add(s.riser));
  }
  return {
    shape: 'straight', risers, riserFt, steps, landing: null, arrow: arrow.map(pt), label,
    cut: role === 'up' ? [pt({ x: 0, y: cutY + 0.5 }), pt({ x: W, y: cutY - 0.5 })] : null,
    aboveCut,
  };
}
