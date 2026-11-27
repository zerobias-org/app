import { describe, expect, it } from 'vitest';

import { stairLayout, type StairRect } from './stair-layout';

const inside = (r: StairRect, w: number, d: number) => r.x >= -1e-9 && r.y >= -1e-9 && r.x + r.w <= w + 1e-9 && r.y + r.d <= d + 1e-9;
/** Steps rounded to a micro-foot, to compare two floors' layouts of one stair. */
const rounded = (steps: StairRect[]) => steps.map((t) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v])));
const overlap = (a: StairRect, b: StairRect) => a.x < b.x + b.w - 1e-9 && b.x < a.x + a.w - 1e-9 && a.y < b.y + b.d - 1e-9 && b.y < a.y + a.d - 1e-9;

describe('stairLayout', () => {
  // Plan F's stairwell: 7.5 x 10.95 ft inside, entered from the hall on its north side.
  const W = 7.5;
  const D = 10.95;

  it('lays a U-stair in a wide stairwell: 16 risers, two flights of 7 and the landing, all inside, nothing overlapping', () => {
    const s = stairLayout(W, D, { side: 'N', from: 0, to: 3.6 }, 'up');
    expect(s.shape).toBe('U');
    expect(s.risers).toBe(16);
    expect(s.riserFt).toBeCloseTo(0.625);
    expect(s.steps.map((t) => t.riser)).toEqual([1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15]);
    expect(s.landing?.riser).toBe(8);
    const parts = [...s.steps, s.landing!];
    expect(parts.every((r) => inside(r, W, D))).toBe(true);
    for (let i = 0; i < parts.length; i++) {
      for (let j = i + 1; j < parts.length; j++) {
        expect(overlap(parts[i], parts[j]), `${i} / ${j}`).toBe(false);
      }
    }
  });

  it('starts flight 1 under the doorway on the floor below, and ends flight 2 under it on the floor above', () => {
    const below = stairLayout(W, D, { side: 'N', from: 0, to: 3.6 }, 'up');      // doorway on the west half
    expect(below.steps.find((t) => t.riser === 1)!.x).toBe(0);
    expect(below.steps.find((t) => t.riser === 1)!.y).toBeCloseTo(0.5);        // the first step is at the doorway
    expect(below.label).toBe('UP');
    expect(below.cut).not.toBeNull();
    expect(below.aboveCut.has(8)).toBe(true);                                    // the landing is above the cut
    expect(below.aboveCut.has(1)).toBe(false);

    const above = stairLayout(W, D, { side: 'N', from: 3.9, to: 7.5 }, 'down');  // doorway on the east half
    const top = above.steps.find((t) => t.riser === 15)!;
    expect(top.x).toBeCloseTo(3.9);
    expect(top.y).toBeCloseTo(0.5);                                              // the top step is at the doorway
    expect(above.label).toBe('DN');
    expect(above.cut).toBeNull();
    expect(above.aboveCut.size).toBe(0);
    // Both floors describe the same stair.
    expect(rounded(above.steps)).toEqual(rounded(below.steps));
  });

  it('lays a straight flight in a narrow stair: foot at the doorway below, head at the doorway above', () => {
    const below = stairLayout(3.5, 14, { side: 'S', from: 0, to: 3.5 }, 'up');
    expect(below.shape).toBe('straight');
    expect(below.landing).toBeNull();
    expect(below.steps).toHaveLength(15);
    const first = below.steps.find((t) => t.riser === 1)!;
    const last = below.steps.find((t) => t.riser === 15)!;
    expect(first.y).toBeGreaterThan(last.y);                                     // entered from the south: rises north
    expect(below.steps.every((r) => inside(r, 3.5, 14))).toBe(true);

    const above = stairLayout(3.5, 14, { side: 'N', from: 0, to: 3.5 }, 'down');
    expect(above.steps.find((t) => t.riser === 15)!.y).toBeLessThan(above.steps.find((t) => t.riser === 1)!.y);
    expect(rounded(above.steps)).toEqual(rounded(below.steps));                   // same stair from its top
  });

  it('turns with the entry side, and shortens the treads to fit a short space', () => {
    const east = stairLayout(10.95, 7.5, { side: 'E', from: 0, to: 3.6 }, 'up');
    expect(east.shape).toBe('U');
    expect([...east.steps, east.landing!].every((r) => inside(r, 10.95, 7.5))).toBe(true);
    expect(east.steps.find((t) => t.riser === 1)!.x).toBeGreaterThan(5);        // the foot is by the east wall

    const short = stairLayout(7.5, 8, { side: 'N', from: 0, to: 3 }, 'up');
    expect([...short.steps, short.landing!].every((r) => inside(r, 7.5, 8))).toBe(true);
    expect(short.steps[0].d).toBeLessThan(10 / 12);
  });

  it('defaults to entering from the north, west half, with no doorway', () => {
    const s = stairLayout(W, D, null, 'up');
    expect(s.steps.find((t) => t.riser === 1)!.x).toBe(0);
    expect(s.steps.find((t) => t.riser === 1)!.y).toBeCloseTo(0.5);
  });
});
