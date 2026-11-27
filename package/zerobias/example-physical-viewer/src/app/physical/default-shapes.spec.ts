import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { defaultShape, defaultShapeRule } from './default-shapes';

// jsdom has no 2D canvas; some equipment models draw a sticker texture on one.
beforeAll(() => {
  const noop = () => undefined;
  const ctx = new Proxy({}, { get: () => noop, set: () => true });
  HTMLCanvasElement.prototype.getContext = (() => ctx) as any;
});

const sizeOf = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());

describe('defaultShape', () => {
  it('picks a shape by the item name, the more specific name first', () => {
    expect(defaultShapeRule('Queen Bed')).toContain('bed');
    expect(defaultShapeRule('Hospital Bed')).toContain('bed');
    expect(defaultShapeRule('Sectional Sofa')).toContain('sofa');
    expect(defaultShapeRule('Bar Stool 3')).toContain('stool');
    expect(defaultShapeRule('Desk Chair')).toContain('chair');
    expect(defaultShapeRule('Reading Chair')).toContain('recliner');
    expect(defaultShapeRule('Dining Table')).toMatch(/table/);
    expect(defaultShapeRule('High-Top Table')).toContain('high-top');
    expect(defaultShapeRule('Pool Table 1')).toContain('pool table');
    expect(defaultShapeRule('Refrigerator')).toContain('refrigerator');
    expect(defaultShapeRule('Toilet (ADA)')).toContain('toilet');
    expect(defaultShapeRule('Lavatory')).toContain('lavatory');
    expect(defaultShapeRule('TV (75")')).toContain('tv');
  });

  it('keeps the box for anything it does not know, and for flat things (rugs, mats)', () => {
    expect(defaultShapeRule('Network Rack (42U)')).toBeNull();
    expect(defaultShapeRule('Automated Dispensing Cabinet ADC')).toContain('cabinet');   // a cabinet still reads as one
    expect(defaultShapeRule('Firewall')).toBeNull();
    expect(defaultShapeRule('Area Rug')).toBeNull();
    expect(defaultShape({ name: 'Walk-Off Mat' }, { w: 6, d: 3, h: 0.05 })).toBeNull();
    expect(defaultShape({ name: 'Firewall' }, { w: 2, d: 1, h: 1 })).toBeNull();
  });

  it('builds the shape inside the item’s footprint, base on the floor', () => {
    for (const [name, w, d, h] of [['King Bed', 6.5, 7, 2.5], ['Sofa', 7, 3, 2.5], ['Dining Table', 6, 3.5, 2.5],
      ['Refrigerator', 3, 2.6, 4], ['Toilet', 2.2, 2.8, 2], ['Desk', 6, 2.6, 2.5]] as const) {
      const shape = defaultShape({ name }, { w, d, h })!;
      expect(shape, name).not.toBeNull();
      const box = new THREE.Box3().setFromObject(shape);
      expect(box.min.y, name).toBeGreaterThanOrEqual(-1e-6);
      expect(sizeOf(shape).x, `${name} width`).toBeLessThanOrEqual(w + 0.25);
      expect(sizeOf(shape).z, `${name} depth`).toBeLessThanOrEqual(d + 0.25);
    }
  });

  it('lays a long shape along the item’s longer side', () => {
    const across = sizeOf(defaultShape({ name: 'Bed' }, { w: 7.5, d: 3.3, h: 2.5 })!);
    expect(across.x).toBeGreaterThan(across.z);
    const along = sizeOf(defaultShape({ name: 'Bed' }, { w: 3.3, d: 7.5, h: 2.5 })!);
    expect(along.z).toBeGreaterThan(along.x);
  });
});
