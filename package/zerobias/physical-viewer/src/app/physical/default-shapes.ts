import * as THREE from 'three';

import { box, cyl, equipmentModel, mat } from '../room-capture/equipment-models';

/*
 * Default shapes: a simple low-poly model for an everyday item, picked by its name (bed, sofa, chair, table, toilet,
 * fridge, …), so a plan reads in 3D without per-item models. No match → null, and the scene draws its box as before.
 *
 * Model space as in equipment-models.ts: feet, centred on x / z, base at y = 0, width on x, depth on z. Items carry no
 * facing in the data, so a shape with a long side (bed, sofa, tub, desk) lies along the item's longer side.
 */

export interface ShapeSize { w: number; d: number; h: number }

type Build = (s: ShapeSize) => THREE.Group;

/** Lay a shape built along z (long side = depth) along whichever side of the item is longer. */
function alongLongSide(build: Build): Build {
  return (s) => {
    if (s.d >= s.w) {
      return build(s);
    }
    const g = new THREE.Group();
    const inner = build({ w: s.d, d: s.w, h: s.h });
    inner.rotation.y = Math.PI / 2;
    g.add(inner);
    return g;
  };
}

/** One of the room-capture equipment models, sized to the item. */
const equipment = (specId: string): Build => (s) => equipmentModel(specId, { width: s.w, depth: s.d, height: s.h }) ?? new THREE.Group();

const wood = () => mat('#a77b52');
const darkWood = () => mat('#6e4f35');
const fabric = (c = '#6b7f99') => mat(c, { roughness: 0.9 });
const white = () => mat('#f4f5f6', { roughness: 0.3 });
const steel = () => mat('#c3c8cc', { metalness: 0.6, roughness: 0.35 });

const sofa: Build = alongLongSide((s) => {
  const g = new THREE.Group();
  const c = fabric('#7a8794');
  const arm = Math.min(0.6, s.w * 0.18);
  g.add(box(s.w, 1.0, s.d, c, 0, 0.5, 0));                                     // base + seat
  g.add(box(s.w - 0.1, 0.35, s.d - arm * 2, fabric('#8b97a3'), 0.15, 1.15, 0)); // cushions
  g.add(box(0.6, 1.6, s.d, c, -s.w / 2 + 0.3, 1.3, 0));                         // back
  for (const z of [-1, 1]) {
    g.add(box(s.w, 0.9, arm, c, 0, 1.25, z * (s.d / 2 - arm / 2)));             // arms
  }
  return g;
});

const table = (round: boolean): Build => (s) => {
  const g = new THREE.Group();
  const top = Math.max(1.2, Math.min(s.h || 2.5, 3.5));
  if (round) {
    const r = Math.min(s.w, s.d) / 2;
    g.add(cyl(r, 0.12, wood(), 0, top, 0));
    g.add(cyl(0.12, top, darkWood(), 0, top / 2, 0));
    g.add(cyl(r * 0.45, 0.08, darkWood(), 0, 0.04, 0));
    return g;
  }
  g.add(box(s.w, 0.12, s.d, wood(), 0, top, 0));
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      g.add(box(0.15, top, 0.15, darkWood(), x * (s.w / 2 - 0.15), top / 2, z * (s.d / 2 - 0.15)));
    }
  }
  return g;
};

const desk: Build = (s) => {
  const g = table(false)({ ...s, h: 2.5 });
  const drawer = Math.min(1.5, s.w * 0.3);
  g.add(box(drawer, 2.2, s.d - 0.2, darkWood(), s.w / 2 - drawer / 2 - 0.1, 1.1, 0));
  return g;
};

const cabinet = (color: string, minH: number): Build => (s) => {
  const g = new THREE.Group();
  const h = Math.max(minH, s.h || minH);
  g.add(box(s.w, h, s.d, mat(color), 0, h / 2, 0));
  const front = s.d <= s.w ? 1 : 0;   // drawer lines on the long face
  for (let r = 1; r < Math.max(2, Math.round(h / 0.9)); r++) {
    const y = (h * r) / Math.max(2, Math.round(h / 0.9));
    g.add(front ? box(s.w - 0.2, 0.03, s.d + 0.02, mat('#5a4330'), 0, y, 0) : box(s.w + 0.02, 0.03, s.d - 0.2, mat('#5a4330'), 0, y, 0));
  }
  return g;
};

const shelving: Build = (s) => {
  const g = new THREE.Group();
  const h = Math.max(5, s.h || 6);
  const m = steel();
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      g.add(box(0.08, h, 0.08, m, x * (s.w / 2 - 0.04), h / 2, z * (s.d / 2 - 0.04)));
    }
  }
  for (let i = 0; i < 5; i++) {
    g.add(box(s.w, 0.05, s.d, m, 0, 0.3 + (i * (h - 0.4)) / 4, 0));
  }
  return g;
};

const counter = (height: number): Build => (s) => {
  const g = new THREE.Group();
  g.add(box(s.w - 0.1, height - 0.15, s.d - 0.1, mat('#c9b79c'), 0, (height - 0.15) / 2, 0));
  g.add(box(s.w, 0.15, s.d, mat('#e3e0da', { roughness: 0.3 }), 0, height - 0.075, 0));
  return g;
};

const fridge: Build = (s) => {
  const g = new THREE.Group();
  const h = Math.max(5.5, s.h > 4 ? s.h : 6);
  g.add(box(s.w, h, s.d, white(), 0, h / 2, 0));
  g.add(box(s.w + 0.02, 0.04, s.d + 0.02, mat('#b8bcc0'), 0, h * 0.62, 0));
  g.add(box(0.06, 1.4, 0.06, steel(), s.w * 0.3, h * 0.78, s.d / 2 + 0.05));
  return g;
};

const appliance = (topper: 'drum' | 'burners' | 'none'): Build => (s) => {
  const g = new THREE.Group();
  const h = 3;
  g.add(box(s.w, h, s.d, white(), 0, h / 2, 0));
  if (topper === 'drum') {
    const door = cyl(Math.min(s.w, h) * 0.3, 0.06, mat('#9fb3c2', { metalness: 0.3, roughness: 0.2 }), 0, h * 0.5, s.d / 2 + 0.03);
    door.rotation.x = Math.PI / 2;
    g.add(door);
  } else if (topper === 'burners') {
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) {
        g.add(cyl(Math.min(s.w, s.d) * 0.14, 0.04, mat('#222222'), x * s.w * 0.22, h + 0.02, z * s.d * 0.22));
      }
    }
  }
  return g;
};

const toilet: Build = alongLongSide((s) => {
  const g = new THREE.Group();
  const p = white();
  g.add(box(s.w * 0.8, 1.2, Math.min(0.8, s.d * 0.3), p, 0, 2.1, -s.d / 2 + 0.4));   // tank against the wall
  const bowl = cyl(Math.min(s.w, s.d) * 0.33, 1.3, p, 0, 0.65, 0.2);
  bowl.scale.z = 1.25;
  g.add(bowl);
  g.add(cyl(Math.min(s.w, s.d) * 0.34, 0.08, mat('#e9eaec'), 0, 1.34, 0.2));
  return g;
});

const basin: Build = (s) => {
  const g = new THREE.Group();
  const r = Math.min(s.w, s.d) * 0.38;
  const b = cyl(r, 0.35, white(), 0, 2.85, 0);
  b.scale.z = 0.8;
  g.add(b);
  g.add(cyl(0.05, 0.5, steel(), 0, 3.2, -r * 0.9));
  return g;
};

const tub: Build = alongLongSide((s) => {
  const g = new THREE.Group();
  g.add(box(s.w, 1.8, s.d, white(), 0, 0.9, 0));
  g.add(box(s.w - 0.5, 0.05, s.d - 0.6, mat('#d7e6ef', { roughness: 0.15 }), 0, 1.6, 0));
  return g;
});

const shower: Build = (s) => {
  const g = new THREE.Group();
  g.add(box(s.w, 0.25, s.d, white(), 0, 0.125, 0));
  const glass = mat('#cfe6f2', { transparent: true, opacity: 0.25, roughness: 0.05 });
  g.add(box(s.w, 6.8, 0.05, glass, 0, 3.6, s.d / 2));
  g.add(box(0.05, 6.8, s.d, glass, s.w / 2, 3.6, 0));
  g.add(cyl(0.25, 0.05, steel(), 0, 6.6, -s.d / 2 + 0.4));
  return g;
};

const lamp: Build = (s) => {
  const g = new THREE.Group();
  const tall = (s.h || 0) > 3;
  const h = tall ? 5 : 2;
  g.add(cyl(0.05, h, steel(), 0, h / 2, 0));
  g.add(cyl(Math.min(s.w, s.d) * 0.35, 0.05, darkWood(), 0, 0.03, 0));
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.55, 0.7, 16, 1, true), mat('#f1e3c4', { side: THREE.DoubleSide }));
  shade.position.set(0, h, 0);
  g.add(shade);
  return g;
};

const plant: Build = (s) => {
  const g = new THREE.Group();
  const r = Math.min(s.w, s.d) / 2;
  g.add(cyl(r * 0.7, 1.2, mat('#8d5b3e'), 0, 0.6, 0));
  const leaves = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat('#3f7d3a', { roughness: 0.9 }));
  leaves.position.set(0, 2.2, 0);
  leaves.scale.y = 1.3;
  g.add(leaves);
  return g;
};

const bench: Build = alongLongSide((s) => {
  const g = new THREE.Group();
  g.add(box(s.w, 0.15, s.d, wood(), 0, 1.5, 0));
  for (const z of [-1, 1]) {
    g.add(box(s.w - 0.2, 1.5, 0.15, darkWood(), 0, 0.75, z * (s.d / 2 - 0.3)));
  }
  return g;
});

/** First match wins: more specific names before general ones. */
const RULES: Array<[RegExp, Build | null]> = [
  [/\b(rug|mat|runner|carpet)s?\b/i, null],                                          // flat: keeps the scene's sheet
  [/\bpool table\b/i, equipment('pool-table')],
  [/\barcade\b/i, equipment('arcade')],
  [/\bextinguisher\b/i, equipment('extinguisher')],
  [/\b(vital|patient) (signs )?monitor\b/i, equipment('monitor')],
  [/\b(tv|television|display|screen)\b/i, equipment('tv')],
  [/\b(sofa|sectional|couch|loveseat|booth)\b/i, sofa],
  [/\b(recliner|armchair|lounge chair|reading chair|massage chair|triage recliner|phlebotomy chair)\b/i, equipment('recliner')],
  [/\bstool\b/i, equipment('bar-stool')],
  [/\bchairs?\b/i, equipment('guest-chair')],
  [/\b(bed|crib|pack-n-play|exam table|procedure table)\b/i, alongLongSide(equipment('bed'))],
  [/\bbench\b/i, bench],
  [/\bdesk\b/i, desk],
  [/\b(high-top|bistro|breakfast|side|kids|round) table\b/i, table(true)],
  [/\btable\b/i, table(false)],
  [/\b(refrigerator|fridge|freezer|beverage cooler|ice machine)\b/i, fridge],
  [/\b(washer|dryer)\b/i, appliance('drum')],
  [/\b(range|stove|cooktop|griddle)\b/i, appliance('burners')],
  [/\b(dishwasher|microwave|oven)\b/i, appliance('none')],
  [/\btoilet\b/i, toilet],
  [/\b(tub|bathtub)\b/i, tub],
  [/\bshower\b/i, shower],
  [/\b(sink|lavatory|basin)\b/i, basin],
  [/\b(counter|vanity|island|casework|kitchenette)\b/i, counter(3)],
  [/\b(shelf|shelving|shelves|bookshelf|bookcase)\b/i, shelving],
  [/\b(wardrobe|locker|lockers)\b/i, cabinet('#8f969c', 6)],
  [/\b(dresser|nightstand|cabinet|chest|console|file|safe)\b/i, cabinet('#b08a5e', 2)],
  [/\b(lamp|light)\b/i, lamp],
  [/\b(plant|planter|tree)\b/i, plant],
];

/** The default model for an item, or null to keep its box. */
export function defaultShape(record: { name?: string | null }, size: ShapeSize): THREE.Object3D | null {
  const name = record?.name ?? '';
  const build = RULES.find(([pattern]) => pattern.test(name))?.[1];
  return build && size.w > 0.05 && size.d > 0.05 ? build(size) : null;
}

/** For tests: the rule (its pattern) an item name falls under, or null when it keeps its box. */
export function defaultShapeRule(name: string): string | null {
  const rule = RULES.find(([pattern]) => pattern.test(name));
  return rule?.[1] ? rule[0].source : null;
}
