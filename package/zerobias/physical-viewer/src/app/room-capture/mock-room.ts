import * as THREE from 'three';

import { box, canvasTexture, cyl, equipmentModel, mat } from './equipment-models';
import { RoomItem, RoomLayout, Wall, specById } from './room-layout';

/*
 * Room capture (POC) test data: mock rooms with a KNOWN layout, rendered to "photos" from eye height around the room.
 * Feeding these to the rough-in gives a repeatable test, and `compareToTruth` scores the answer.
 *
 * Same conventions as room-layout.ts: feet; plan x east → three x, plan y south → three z, height → three y;
 * yaw clockwise from above (three rotation.y = -yaw). Models come from equipment-models.ts (back at -z).
 */

const item = (id: string, specId: string, x: number, y: number, yaw: number, assetTag: string | null = null): RoomItem => {
  const spec = specById(specId)!;
  return {
    id, label: spec.name, specId, assetTag, x, y, width: spec.width, depth: spec.depth, height: spec.height, yaw,
    confidence: 'high', photos: [], notes: 'Mock room ground truth',
  };
};

type Shot = [from: [number, number, number], to: [number, number, number]];

export interface MockScenario {
  id: string;
  name: string;
  truth: RoomLayout;
  /** Camera spots (three coords: x east, y up, z south), each looking at a point. */
  shots: Shot[];
  look: {
    background: string;
    wall: string;
    ceiling: string;
    baseboard: string;
    floor: (g: CanvasRenderingContext2D) => void;
    /** Feet covered by one repeat of the floor texture. */
    floorRepeatFt: number;
    door: { leaf: string; glass: boolean };
    window: { bottom: number; top: number };
  };
  /** Lights and decor that aren't equipment (accent walls, signs, pendants). */
  dress: (scene: THREE.Scene, room: RoomLayout['room']) => void;
}

const EYE = 5.2;
const SIZE = { w: 1280, h: 960 };

// ---- Scenarios --------------------------------------------------------------------------------------------------

const PATIENT_ROOM: MockScenario = {
  id: 'patient-room',
  name: 'Patient room',
  truth: {
    room: { name: 'Mock patient room 412', width: 14, depth: 16, height: 9 },
    openings: [
      { id: 'door', type: 'DOOR', wall: 'S', offset: 9, width: 3.5 },
      { id: 'window', type: 'WINDOW', wall: 'E', offset: 4, width: 7 },
    ],
    items: [
      item('bed', 'bed', 7, 4.1, 0, 'BED-0412'),
      item('monitor', 'monitor', 4.4, 0.6, 0),
      item('iv', 'iv-pump', 9.8, 2.6, 0, 'IVP-2207'),
      item('table', 'overbed-table', 7, 6.4, 0),
      item('recliner', 'recliner', 12.2, 6.5, 90),
      item('chair', 'guest-chair', 12.5, 11, 90),
      item('sink', 'sink', 3, 15.15, 180),
      item('sharps', 'sharps', 5, 15.75, 180),
      item('cabinet', 'cabinet', 0.75, 9.5, 270),
    ],
    caveats: [],
  },
  shots: [
    [[13, EYE, 14.8], [7, 3, 4.8]],    // from the door corner
    [[1, EYE, 15], [7, 3, 8]],         // by the sink
    [[1.2, EYE, 1.2], [7, 3, 9.6]],    // headwall, left of bed
    [[12.8, EYE, 1.2], [4.9, 3, 8]],   // headwall, by window
    [[7, EYE + 0.5, 15.2], [7, 2, 2]], // foot of room, facing bed
    [[2.5, EYE, 8], [14, 3.5, 7]],     // facing the window
  ],
  look: {
    background: '#dfe6ea',
    wall: '#e9e4da',
    ceiling: '#f4f4f2',
    baseboard: '#6d6a64',
    floor: (g) => tiles(g, '#cdc6b8', '#b3ab9c'),
    floorRepeatFt: 8,
    door: { leaf: '#a0714f', glass: false },
    window: { bottom: 3, top: 7 },
  },
  dress: (scene, room) => {
    scene.add(new THREE.HemisphereLight('#ffffff', '#8a8a80', 1.6));
    for (const z of [4, 11]) {
      ceilingPanel(scene, room, room.width / 2, z, '#fff8ee', 40);
    }
    const sun = new THREE.DirectionalLight('#fff3dd', 1.2);
    sun.position.set(room.width + 10, 12, 6);
    scene.add(sun);
    // Headwall accent behind the bed, with a medical-gas / power panel.
    scene.add(box(8, 6, 0.05, mat('#9fb7c4'), 7, 3.5, 0.03));
    scene.add(box(4.5, 0.6, 0.15, mat('#d9dde0'), 7, 5.3, 0.1));
    for (let i = 0; i < 5; i++) {
      scene.add(cyl(0.08, 0.06, mat(['#2e7d32', '#1565c0', '#fbc02d', '#1565c0', '#e0e0e0'][i]), 5.3 + i * 0.85, 5.3, 0.2).rotateX(Math.PI / 2));
    }
  },
};

const BAR: MockScenario = {
  id: 'bar',
  name: 'Restaurant bar',
  truth: {
    room: { name: 'Mock bar — The Copper Tap', width: 24, depth: 20, height: 10 },
    openings: [
      { id: 'entry', type: 'DOOR', wall: 'S', offset: 2, width: 3.5 },
      { id: 'storefront', type: 'WINDOW', wall: 'S', offset: 8, width: 10 },
      { id: 'exit', type: 'DOOR', wall: 'E', offset: 15, width: 3 },
    ],
    items: [
      item('back-bar', 'back-bar', 12, 0.75, 0),
      item('cooler', 'beer-cooler', 20.5, 1.1, 0),
      item('counter', 'bar-counter', 12, 5.75, 0),
      item('pos', 'pos', 7.5, 5.5, 180, 'POS-01'),
      ...[7, 9.5, 12, 14.5, 17].map((x, i) => item(`stool-${i + 1}`, 'bar-stool', x, 8, 0)),
      item('tv', 'tv', 0.15, 6, 270),
      item('booth-1', 'booth', 3, 11, 270),
      item('booth-2', 'booth', 3, 16.5, 270),
      item('high-top-1', 'high-top', 10, 13, 0),
      item('high-top-2', 'high-top', 13.5, 16.5, 0),
      item('pool', 'pool-table', 19.5, 12.5, 90),
      item('arcade', 'arcade', 21.8, 18.7, 180),
      item('extinguisher', 'extinguisher', 23.75, 13.5, 90),
    ],
    caveats: [],
  },
  shots: [
    [[3.8, EYE, 18.8], [14, 3, 6]],     // just inside the entry
    [[23.2, EYE, 16.6], [8, 3, 6]],     // east side, beside the arcade
    [[1.2, EYE, 2.8], [16, 3, 12]],     // west end of the bar
    [[23, EYE, 3.5], [8, 3, 12]],       // north-east corner, by the cooler
    [[12, EYE + 0.3, 17], [12, 3.5, 2]], // middle of the room, facing the bar
    [[5.5, EYE, 9], [22, 3, 13]],       // from the booths, facing the pool table
  ],
  look: {
    background: '#1b1b1b',
    wall: '#2f4a3a',
    ceiling: '#262321',
    baseboard: '#2a1d15',
    floor: (g) => planks(g),
    floorRepeatFt: 8,
    door: { leaf: '#3a2a1f', glass: true },
    window: { bottom: 1.5, top: 8.5 },
  },
  dress: (scene, room) => {
    scene.add(new THREE.HemisphereLight('#ffe9cf', '#3a2f28', 1.3));
    for (const x of [7, 12, 17]) { // pendants over the bar
      scene.add(cyl(0.02, 2.5, mat('#111111'), x, room.height - 1.25, 5.5));
      scene.add(cyl(0.45, 0.6, mat('#b87333', { metalness: 0.8, roughness: 0.35 }), x, room.height - 2.8, 5.5));
      scene.add(new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffe0a3' }))
        .translateX(x).translateY(room.height - 3.15).translateZ(5.5));
      const p = new THREE.PointLight('#ffcf8a', 30, 18, 1.6);
      p.position.set(x, room.height - 3.3, 5.5);
      scene.add(p);
    }
    for (const [x, z] of [[6, 13], [13, 15], [19.5, 12.5]] as const) {
      ceilingPanel(scene, room, x, z, '#ffe2b8', 28, 1.2);
    }
    const day = new THREE.DirectionalLight('#dfefff', 0.8);
    day.position.set(12, 8, room.depth + 12);
    scene.add(day);
    // Wainscot on the long walls, and signs.
    scene.add(box(room.width, 3.2, 0.06, mat('#4a3020'), room.width / 2, 1.6, 0.05));
    scene.add(box(0.06, 3.2, room.depth, mat('#4a3020'), 0.05, 1.6, room.depth / 2));
    const neon = new THREE.Mesh(new THREE.PlaneGeometry(4, 1.3), new THREE.MeshBasicMaterial({ transparent: true, map: canvasTexture(256, 84, (c) => {
      c.clearRect(0, 0, 256, 84);
      c.shadowColor = '#ff6ec7'; c.shadowBlur = 18; c.fillStyle = '#ffd1f0';
      c.font = 'bold 54px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('THE COPPER TAP', 128, 44, 240);
    }) }));
    neon.position.set(12, 8.4, 0.2);
    scene.add(neon);
    const exitSign = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.45), new THREE.MeshBasicMaterial({ map: canvasTexture(128, 48, (c) => {
      c.fillStyle = '#0d5e2b'; c.fillRect(0, 0, 128, 48);
      c.fillStyle = '#e8ffe8'; c.font = 'bold 34px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('EXIT', 64, 26);
    }) }));
    exitSign.position.set(room.width - 0.12, 7.9, 16.5);
    exitSign.rotation.y = -Math.PI / 2;
    scene.add(exitSign);
  },
};

export const MOCK_SCENARIOS: readonly MockScenario[] = [PATIENT_ROOM, BAR];

export const mockScenario = (id: string): MockScenario => MOCK_SCENARIOS.find((m) => m.id === id) ?? PATIENT_ROOM;

// ---- Rendering --------------------------------------------------------------------------------------------------

/** Photos of a mock room as JPEG files, from its camera spots at eye height (a phone held up). */
export async function renderMockPhotos(scenarioId: string): Promise<File[]> {
  const scenario = mockScenario(scenarioId);
  const scene = buildScene(scenario);
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(SIZE.w, SIZE.h, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const camera = new THREE.PerspectiveCamera(72, SIZE.w / SIZE.h, 0.1, 100);

  const files: File[] = [];
  for (const [i, [from, to]] of scenario.shots.entries()) {
    camera.position.set(...from);
    camera.lookAt(...to);
    renderer.render(scene, camera);
    const blob = await new Promise<Blob>((resolve, reject) =>
      renderer.domElement.toBlob((b) => (b ? resolve(b) : reject(new Error('render failed'))), 'image/jpeg', 0.9));
    files.push(new File([blob], `${scenario.id}-${i + 1}.jpg`, { type: 'image/jpeg' }));
  }
  renderer.dispose();
  scene.traverse((o: any) => {
    o.geometry?.dispose();
    for (const m of [].concat(o.material ?? [])) {
      (m as any).map?.dispose();
      (m as THREE.Material).dispose();
    }
  });
  return files;
}

// ---- Scoring ---------------------------------------------------------------------------------------------------

export interface TruthComparison {
  room: { width: [number, number]; depth: [number, number] };
  matched: { label: string; error: number }[];
  missed: string[];
  extra: string[];
  meanError: number | null;
}

/** How close a rough-in is to the mock room: room size, and centre distance (ft) per equipment type found. */
export function compareToTruth(estimate: RoomLayout, truth: RoomLayout): TruthComparison {
  const left = [...estimate.items];
  const matched: TruthComparison['matched'] = [];
  const missed: string[] = [];
  for (const t of truth.items) {
    let best = -1;
    let bestDist = Infinity;
    left.forEach((e, i) => {
      const d = Math.hypot(e.x - t.x, e.y - t.y);
      if (e.specId === t.specId && d < bestDist) {
        best = i;
        bestDist = d;
      }
    });
    if (best < 0) {
      missed.push(t.label);
    } else {
      matched.push({ label: t.label, error: Math.round(bestDist * 10) / 10 });
      left.splice(best, 1);
    }
  }
  const mean = matched.length ? matched.reduce((s, m) => s + m.error, 0) / matched.length : null;
  return {
    room: { width: [estimate.room.width, truth.room.width], depth: [estimate.room.depth, truth.room.depth] },
    matched,
    missed,
    extra: left.map((e) => e.label),
    meanError: mean == null ? null : Math.round(mean * 10) / 10,
  };
}

// ---- The mock room scene ---------------------------------------------------------------------------------------

function buildScene(scenario: MockScenario): THREE.Scene {
  const { room, openings, items } = scenario.truth;
  const { look } = scenario;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(look.background);
  scenario.dress(scene, room);

  const floorTex = canvasTexture(512, 512, look.floor);
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(room.width / look.floorRepeatFt, room.depth / look.floorRepeatFt);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(room.width, room.depth), mat('#ffffff', { map: floorTex }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(room.width / 2, 0, room.depth / 2);
  scene.add(floor);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(room.width, room.depth), mat(look.ceiling));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(room.width / 2, room.height, room.depth / 2);
  scene.add(ceiling);

  const wallMat = mat(look.wall);
  const t = 0.2;
  scene.add(box(room.width, room.height, t, wallMat, room.width / 2, room.height / 2, -t / 2));            // N
  scene.add(box(room.width, room.height, t, wallMat, room.width / 2, room.height / 2, room.depth + t / 2)); // S
  scene.add(box(t, room.height, room.depth, wallMat, -t / 2, room.height / 2, room.depth / 2));            // W
  scene.add(box(t, room.height, room.depth, wallMat, room.width + t / 2, room.height / 2, room.depth / 2)); // E
  const base = mat(look.baseboard);
  scene.add(box(room.width, 0.35, 0.05, base, room.width / 2, 0.18, 0.03));
  scene.add(box(room.width, 0.35, 0.05, base, room.width / 2, 0.18, room.depth - 0.03));
  scene.add(box(0.05, 0.35, room.depth, base, 0.03, 0.18, room.depth / 2));
  scene.add(box(0.05, 0.35, room.depth, base, room.width - 0.03, 0.18, room.depth / 2));

  for (const o of openings) {
    const g = onWall(o.wall, o.offset + o.width / 2, room);
    if (o.type === 'DOOR') {
      g.add(box(o.width + 0.4, 7.4, 0.12, mat('#8d8f91'), 0, 3.7, 0.06));                                    // frame
      g.add(box(o.width, 7, 0.1, mat(look.door.leaf), 0, 3.5, 0.12));                                        // leaf
      g.add(box(0.5, 0.08, 0.15, mat('#c0c0c0', { metalness: 0.8 }), -o.width / 2 + 0.5, 3.4, 0.2));          // handle
      const glass = look.door.glass ? { w: o.width - 0.6, h: 5, y: 3.9 } : { w: 0.6, h: 1.4, y: 5 };
      g.add(box(glass.w, glass.h, 0.03, new THREE.MeshBasicMaterial({ color: '#cfe8ff' }), 0, glass.y, 0.18)); // glass
    } else {
      const { bottom, top } = look.window;
      const h = top - bottom;
      g.add(box(o.width + 0.4, h + 0.4, 0.15, mat('#8d8f91'), 0, bottom + h / 2, 0.08));                     // frame
      g.add(box(o.width, h, 0.05, new THREE.MeshBasicMaterial({ color: '#cfe8ff' }), 0, bottom + h / 2, 0.16)); // glass
      for (let k = 1; k < Math.round(o.width / 3.5); k++) {                                                   // mullions
        g.add(box(0.12, h, 0.06, mat('#8d8f91'), -o.width / 2 + k * (o.width / Math.round(o.width / 3.5)), bottom + h / 2, 0.2));
      }
      g.add(box(o.width + 0.6, 0.12, 0.8, mat('#d8d2c4'), 0, bottom - 0.1, 0.4));                             // sill
    }
    scene.add(g);
  }

  for (const it of items) {
    const model = equipmentModel(it.specId, it);
    if (model) {
      model.position.set(it.x, 0, it.y);
      model.rotation.y = -(it.yaw * Math.PI) / 180;
      scene.add(model);
    }
  }
  return scene;
}

/** A frame on a wall's inner face: local x runs along the wall, local z points into the room, origin at `u`. */
function onWall(wall: Wall, u: number, room: RoomLayout['room']): THREE.Group {
  const g = new THREE.Group();
  const at: Record<Wall, [number, number, number]> = {
    N: [u, 0, 0], S: [u, room.depth, Math.PI], W: [0, u, Math.PI / 2], E: [room.width, u, -Math.PI / 2],
  };
  const [x, z, rot] = at[wall];
  g.position.set(x, 0, z);
  g.rotation.y = rot;
  return g;
}

function ceilingPanel(scene: THREE.Scene, room: RoomLayout['room'], x: number, z: number, color: string, power: number, size = 2): void {
  const p = new THREE.PointLight(color, power, 30, 1.6);
  p.position.set(x, room.height - 0.5, z);
  scene.add(p);
  scene.add(box(size, 0.05, size * 2, new THREE.MeshBasicMaterial({ color: '#ffffff' }), x, room.height - 0.03, z));
}

/** 2 ft tiles over a texture that covers 8 ft. */
function tiles(g: CanvasRenderingContext2D, fill: string, grout: string): void {
  g.fillStyle = fill;
  g.fillRect(0, 0, 512, 512);
  g.strokeStyle = grout;
  g.lineWidth = 3;
  for (let i = 0; i <= 512; i += 128) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke();
  }
}

/** Wood planks, 8 per 8 ft (1 ft wide), staggered joints. */
function planks(g: CanvasRenderingContext2D): void {
  const tones = ['#7a5232', '#6e4a2c', '#835a37', '#704b2e'];
  for (let r = 0; r < 8; r++) {
    g.fillStyle = tones[r % tones.length];
    g.fillRect(0, r * 64, 512, 64);
    g.fillStyle = '#4a311d';
    g.fillRect(0, r * 64, 512, 3);
    const joint = ((r * 197) % 384) + 64;
    g.fillRect(joint, r * 64, 3, 64);
  }
}
