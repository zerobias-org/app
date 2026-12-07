import * as THREE from 'three';

/*
 * Equipment models (POC): the 3D model of each real-world equipment spec in the catalog, by spec id.
 *
 * Stand-ins: low-poly models built in code. With real models, `equipmentModel` would load the spec's glTF / GLB file
 * (GLTFLoader, cached per spec) and scale it to the spec's size; callers wouldn't change.
 *
 * Model space: feet; centred on x / z with the base at y = 0; width along x, depth along z, BACK at -z (bed head,
 * chair back, cabinet back) — so a placement's yaw turns the back toward a wall.
 */

export interface ModelSize {
  width: number;
  depth: number;
  height: number;
  /** Printed on the model's asset-tag sticker, where it has one. */
  assetTag?: string | null;
}

/** True when the catalog has a model for this spec. */
export const hasEquipmentModel = (specId: string | null | undefined): boolean => !!specId && specId in BUILDERS;

/** A fresh model of the spec (the caller owns and disposes it), or null when the spec has none. */
export function equipmentModel(specId: string | null | undefined, size: ModelSize): THREE.Group | null {
  const build = specId ? BUILDERS[specId] : undefined;
  return build ? build(size) : null;
}

export const mat = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra });

export function box(w: number, h: number, d: number, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  return m;
}

export function cyl(r: number, h: number, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 16), material);
  m.position.set(x, y, z);
  return m;
}

/** A canvas-drawn texture (labels, tiles, screens). */
export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function sticker(text: string, w: number, h: number): THREE.Mesh {
  const tex = canvasTexture(256, 96, (g) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 256, 96);
    g.strokeStyle = '#1a1a1a';
    g.lineWidth = 6;
    g.strokeRect(3, 3, 250, 90);
    g.fillStyle = '#1a1a1a';
    g.font = 'bold 44px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 128, 50);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
}

/** Equipment models: centred, width on x, depth on z, back at -z. */
const BUILDERS: Record<string, (it: ModelSize) => THREE.Group> = {
  bed: (it) => {
    const g = new THREE.Group();
    const { width: w, depth: d } = it;
    const frame = mat('#b9bec2', { metalness: 0.4 });
    g.add(box(w - 0.3, 0.5, d - 0.4, frame, 0, 1.15, 0));
    g.add(box(w - 0.2, 0.55, d - 0.5, mat('#7fa7c9'), 0, 1.65, 0.05));            // mattress
    g.add(box(w - 0.15, 0.25, d * 0.55, mat('#e8eef3'), 0, 1.98, d * 0.17));      // blanket
    g.add(box(w * 0.6, 0.3, 1.0, mat('#ffffff'), 0, 2.0, -d / 2 + 0.9));          // pillow
    g.add(box(w, 2.4, 0.2, mat('#8b9aa5'), 0, 2.0, -d / 2 + 0.1));               // headboard
    g.add(box(w, 1.6, 0.2, mat('#8b9aa5'), 0, 1.6, d / 2 - 0.1));                // footboard
    const tag = sticker(it.assetTag ?? '', 0.9, 0.34);
    tag.position.set(0, 1.9, d / 2 + 0.01);
    g.add(tag);
    for (const side of [-1, 1]) {
      g.add(box(0.06, 0.5, d * 0.35, frame, side * (w / 2), 2.2, -d * 0.2));       // head rails
      g.add(box(0.06, 0.5, d * 0.3, frame, side * (w / 2), 2.2, d * 0.18));        // foot rails
      for (const end of [-1, 1]) {
        g.add(cyl(0.05, 0.9, frame, side * (w / 2 - 0.3), 0.45, end * (d / 2 - 0.5)));
        g.add(cyl(0.18, 0.12, mat('#333333'), side * (w / 2 - 0.3), 0.18, end * (d / 2 - 0.5)).rotateZ(Math.PI / 2));
      }
    }
    return g;
  },
  monitor: () => {
    const g = new THREE.Group();
    const screenTex = canvasTexture(256, 192, (c) => {
      c.fillStyle = '#05080a';
      c.fillRect(0, 0, 256, 192);
      const wave = (y: number, color: string, amp: number) => {
        c.strokeStyle = color;
        c.lineWidth = 3;
        c.beginPath();
        for (let x = 0; x < 180; x += 2) {
          c.lineTo(x + 8, y + Math.sin(x / 7) * amp * (x % 40 < 6 ? 3 : 0.4));
        }
        c.stroke();
      };
      wave(40, '#36e36b', 10);
      wave(95, '#4fd2ff', 8);
      wave(150, '#ffd84a', 6);
      c.fillStyle = '#36e36b';
      c.font = 'bold 34px sans-serif';
      c.fillText('72', 196, 52);
      c.fillStyle = '#4fd2ff';
      c.fillText('98', 196, 108);
    });
    g.add(box(1.2, 0.9, 0.18, mat('#2b2f33'), 0, 5.2, 0.15));
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.75), new THREE.MeshBasicMaterial({ map: screenTex }));
    screen.position.set(0, 5.2, 0.25);
    g.add(screen);
    g.add(box(0.12, 0.12, 0.5, mat('#9aa0a6', { metalness: 0.5 }), 0, 5.2, -0.2)); // wall arm
    return g;
  },
  'iv-pump': (it) => {
    const g = new THREE.Group();
    const metal = mat('#c7ccd1', { metalness: 0.7, roughness: 0.3 });
    for (let i = 0; i < 5; i++) {
      const leg = box(0.9, 0.06, 0.08, metal, 0, 0.25, 0);
      leg.rotation.y = (i / 5) * Math.PI * 2;
      leg.translateX(0.45);
      g.add(leg);
      const a = (i / 5) * Math.PI * 2;
      g.add(cyl(0.07, 0.1, mat('#333333'), Math.cos(a) * 0.85, 0.08, -Math.sin(a) * 0.85));
    }
    g.add(cyl(0.04, 6, metal, 0, 3.2, 0));
    g.add(box(0.75, 1.0, 0.5, mat('#e6e8ea'), 0, 3.9, 0.2));                    // pump
    g.add(box(0.5, 0.3, 0.02, mat('#1b4f72', { emissive: '#1b4f72', emissiveIntensity: 0.6 }), 0, 4.2, 0.46));
    const tag = sticker(it.assetTag ?? '', 0.5, 0.18);
    tag.position.set(0, 3.6, 0.46);
    g.add(tag);
    g.add(box(0.5, 0.06, 0.06, metal, 0, 6.1, 0));                             // hooks
    g.add(box(0.35, 0.6, 0.12, mat('#e8f4ff', { transparent: true, opacity: 0.75 }), -0.2, 5.6, 0)); // bag
    return g;
  },
  'overbed-table': (it) => {
    const g = new THREE.Group();
    const metal = mat('#b0b5ba', { metalness: 0.5 });
    g.add(box(it.width, 0.08, it.depth, mat('#d9c7a6'), 0, 3.0, 0));
    g.add(box(0.25, 2.9, 0.25, metal, it.width / 2 - 0.3, 1.5, 0));
    g.add(box(0.3, 0.12, it.depth + 0.6, metal, it.width / 2 - 0.3, 0.15, 0.2));
    return g;
  },
  recliner: (it) => {
    const g = new THREE.Group();
    const vinyl = mat('#2f7f86', { roughness: 0.45 });
    g.add(box(it.width - 0.6, 0.5, it.depth - 0.8, vinyl, 0, 1.4, 0.2));
    const back = box(it.width - 0.6, 2.4, 0.5, vinyl, 0, 2.4, -it.depth / 2 + 0.45);
    back.rotation.x = -0.18;
    g.add(back);
    for (const side of [-1, 1]) {
      g.add(box(0.35, 1.2, it.depth - 0.4, vinyl, side * (it.width / 2 - 0.18), 1.6, 0));
    }
    g.add(box(it.width - 0.4, 1.0, it.depth - 0.4, mat('#555b60'), 0, 0.55, 0));
    return g;
  },
  'guest-chair': (it) => {
    const g = new THREE.Group();
    const wood = mat('#8a5a3b');
    g.add(box(it.width - 0.2, 0.25, it.depth - 0.2, mat('#5b6f8a'), 0, 1.5, 0));
    g.add(box(it.width - 0.2, 1.4, 0.15, mat('#5b6f8a'), 0, 2.3, -it.depth / 2 + 0.15));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        g.add(box(0.12, 1.4, 0.12, wood, sx * (it.width / 2 - 0.2), 0.7, sz * (it.depth / 2 - 0.2)));
      }
    }
    return g;
  },
  sink: (it) => {
    const g = new THREE.Group();
    const porcelain = mat('#f6f7f8', { roughness: 0.25 });
    g.add(box(it.width, 0.6, it.depth - 0.2, porcelain, 0, 2.7, 0.1));
    g.add(box(it.width - 0.5, 0.1, it.depth - 0.7, mat('#c9ced3'), 0, 3.0, 0.15));
    g.add(cyl(0.05, 0.6, mat('#c0c0c0', { metalness: 0.9, roughness: 0.2 }), 0, 3.3, -it.depth / 2 + 0.35));
    g.add(box(0.6, 0.9, 0.3, mat('#ffffff'), -0.6, 5.0, -it.depth / 2 + 0.15)); // soap dispenser
    g.add(box(0.9, 1.1, 0.35, mat('#dddddd'), 0.5, 5.0, -it.depth / 2 + 0.17)); // towels
    g.add(box(1.6, 2.0, 0.04, mat('#cfe0ea', { metalness: 0.6, roughness: 0.05 }), 0, 6.3, -it.depth / 2 + 0.02)); // mirror
    return g;
  },
  sharps: () => {
    const g = new THREE.Group();
    g.add(box(1.0, 1.3, 0.5, mat('#c62828'), 0, 4.2, 0));
    g.add(box(0.6, 0.12, 0.1, mat('#f2f2f2'), 0, 4.75, 0.26));
    return g;
  },
  cabinet: (it) => {
    const g = new THREE.Group();
    const wood = mat('#b08a5e');
    g.add(box(it.width, it.height, it.depth, wood, 0, it.height / 2, 0));
    g.add(box(it.width + 0.1, 0.1, it.depth + 0.1, mat('#e6e1d6'), 0, it.height + 0.05, 0));
    for (let r = 0; r < 3; r++) {
      g.add(box(it.width - 0.2, 0.03, 0.02, mat('#6b5236'), 0, 0.9 + r * 0.8, it.depth / 2 + 0.01));
      g.add(box(0.5, 0.06, 0.06, mat('#c0c0c0', { metalness: 0.8 }), 0, 0.6 + r * 0.8, it.depth / 2 + 0.04));
    }
    return g;
  },
  vent: (it) => {
    const g = new THREE.Group();
    const shell = mat('#e3e6e8');
    g.add(box(it.width - 0.2, 0.4, it.depth - 0.2, mat('#5f6368'), 0, 0.5, 0));            // cart base
    g.add(box(it.width - 0.5, 2.4, it.depth - 0.8, shell, 0, 1.9, -0.1));                   // unit
    g.add(box(1.3, 1.0, 0.1, mat('#1d2b36'), 0, 3.7, it.depth / 2 - 0.5));                  // screen
    g.add(box(1.1, 0.8, 0.02, mat('#2a7fb8', { emissive: '#2a7fb8', emissiveIntensity: 0.5 }), 0, 3.7, it.depth / 2 - 0.44));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        g.add(cyl(0.15, 0.12, mat('#333333'), sx * (it.width / 2 - 0.25), 0.15, sz * (it.depth / 2 - 0.25)).rotateZ(Math.PI / 2));
      }
    }
    const hose = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.06, 8, 24, Math.PI), mat('#9ec9e8'));
    hose.position.set(it.width / 2 - 0.1, 3.0, 0);
    hose.rotation.y = Math.PI / 2;
    g.add(hose);
    return g;
  },

  // ---- Restaurant bar ----------------------------------------------------------------------------------------
  'bar-counter': (it) => {
    const g = new THREE.Group();
    const front = mat('#5a3825');
    g.add(box(it.width, it.height - 0.15, it.depth - 0.4, front, 0, (it.height - 0.15) / 2, -0.1));          // die wall
    g.add(box(it.width + 0.2, 0.15, it.depth, mat('#1f1a17', { roughness: 0.25 }), 0, it.height - 0.07, 0)); // top
    for (let k = 0; k < 7; k++) {                                                                               // panels
      g.add(box(0.06, it.height - 0.8, 0.04, mat('#3f2718'), -it.width / 2 + (k + 0.5) * (it.width / 7), it.height / 2 - 0.2, it.depth / 2 - 0.29));
    }
    g.add(cyl(0.06, it.width - 0.4, mat('#b08d57', { metalness: 0.9, roughness: 0.3 }), 0, 0.7, it.depth / 2 + 0.05).rotateZ(Math.PI / 2)); // foot rail
    for (const x of [-2, -0.5, 1]) {                                                                            // tap tower
      g.add(cyl(0.05, 0.8, mat('#c0c0c0', { metalness: 0.9, roughness: 0.2 }), x + 2.5, it.height + 0.4, -0.5));
      g.add(box(0.12, 0.35, 0.12, mat(['#d4a017', '#2b2b2b', '#8b1e1e'][(x + 2) / 1.5 | 0]), x + 2.5, it.height + 0.85, -0.42));
    }
    return g;
  },
  'back-bar': (it) => {
    const g = new THREE.Group();
    const wood = mat('#3d2a1e');
    g.add(box(it.width, 3, it.depth, wood, 0, 1.5, 0));                                                     // base cabinet
    g.add(box(it.width, it.height - 3, 0.15, mat('#2a1d15'), 0, 3 + (it.height - 3) / 2, -it.depth / 2 + 0.08)); // back panel
    g.add(box(it.width - 1, 2.4, 0.05, mat('#9fb4bf', { metalness: 0.7, roughness: 0.1 }), 0, 4.3, -it.depth / 2 + 0.18)); // mirror
    const colors = ['#d9a441', '#3c6e47', '#8c2f39', '#c9c9c9', '#5b3a1e', '#2f4b7c'];
    for (const [r, y] of [[0, 3.6], [1, 5.0], [2, 6.3]] as const) {
      g.add(box(it.width, 0.08, it.depth - 0.4, wood, 0, y, 0.1));                                          // shelf
      for (let k = 0; k < 18; k++) {
        const bottle = cyl(0.11, 0.85, mat(colors[(k + r) % colors.length], { roughness: 0.2, transparent: true, opacity: 0.9 }),
          -it.width / 2 + 0.4 + k * ((it.width - 0.8) / 17), y + 0.47, 0.1);
        g.add(bottle);
      }
    }
    return g;
  },
  'bar-stool': (it) => {
    const g = new THREE.Group();
    const metal = mat('#2b2b2b', { metalness: 0.6, roughness: 0.4 });
    g.add(cyl(0.6, 0.18, mat('#7a1f1f', { roughness: 0.5 }), 0, it.height - 0.09, 0));                     // seat
    g.add(cyl(0.07, it.height - 0.3, metal, 0, (it.height - 0.3) / 2 + 0.1, 0));                            // column
    g.add(cyl(0.55, 0.06, metal, 0, 0.05, 0));                                                              // base
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.035, 8, 24), metal);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.9;
    g.add(ring);
    return g;
  },
  'beer-cooler': (it) => {
    const g = new THREE.Group();
    g.add(box(it.width, it.height, it.depth, mat('#1c1c1c', { metalness: 0.5, roughness: 0.4 }), 0, it.height / 2, 0));
    for (const side of [-1, 1]) {
      g.add(box(it.width / 2 - 0.2, it.height - 0.6, 0.04, new THREE.MeshBasicMaterial({ color: '#9fd6ef' }), side * it.width / 4, it.height / 2 + 0.1, it.depth / 2 + 0.01));
      for (let r = 0; r < 2; r++) {
        for (let k = 0; k < 5; k++) {
          g.add(cyl(0.1, 0.6, mat(['#6b3e1f', '#3c6e47', '#d9a441'][(k + r) % 3]), side * it.width / 4 - 0.7 + k * 0.35, 0.8 + r * 0.95, it.depth / 2 - 0.15));
        }
      }
    }
    return g;
  },
  pos: () => {
    const g = new THREE.Group();
    const top = 3.6; // stands on the bar counter
    g.add(box(0.7, 0.08, 0.6, mat('#222222'), 0, top + 0.04, 0));
    g.add(box(0.1, 0.5, 0.1, mat('#333333'), 0, top + 0.3, -0.1));
    const screen = box(1.0, 0.7, 0.06, mat('#111111'), 0, top + 0.75, 0);
    screen.rotation.x = -0.3;
    g.add(screen);
    const ui = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.6), new THREE.MeshBasicMaterial({ map: canvasTexture(128, 96, (c) => {
      c.fillStyle = '#f2f2f2'; c.fillRect(0, 0, 128, 96);
      c.fillStyle = '#2a7fb8';
      for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) c.fillRect(8 + k * 30, 10 + r * 28, 24, 20);
    }) }));
    ui.position.set(0, top + 0.76, 0.045);
    ui.rotation.x = -0.3;
    g.add(ui);
    return g;
  },
  tv: (it) => {
    const g = new THREE.Group();
    const mount = 6.5;
    g.add(box(it.width, it.height, 0.15, mat('#0d0d0d'), 0, mount, 0));
    const picture = new THREE.Mesh(new THREE.PlaneGeometry(it.width - 0.15, it.height - 0.15), new THREE.MeshBasicMaterial({ map: canvasTexture(256, 144, (c) => {
      const grad = c.createLinearGradient(0, 0, 0, 144);
      grad.addColorStop(0, '#2f7d32'); grad.addColorStop(1, '#1b5e20');
      c.fillStyle = grad; c.fillRect(0, 0, 256, 144);
      c.strokeStyle = '#e8f5e9'; c.lineWidth = 3; c.strokeRect(20, 20, 216, 104);
      c.beginPath(); c.moveTo(128, 20); c.lineTo(128, 124); c.stroke();
      c.fillStyle = '#111'; c.fillRect(0, 118, 256, 26);
      c.fillStyle = '#fff'; c.font = 'bold 18px sans-serif'; c.fillText('HOME 2 - 1 AWAY', 60, 137);
    }) }));
    picture.position.set(0, mount, 0.08);
    g.add(picture);
    return g;
  },
  booth: (it) => {
    const g = new THREE.Group();
    const vinyl = mat('#6d1a1a', { roughness: 0.45 });
    const wood = mat('#4a2f1f');
    for (const end of [-1, 1]) {                       // benches at each end of the depth, backs outward
      const z = end * (it.depth / 2 - 0.9);
      g.add(box(it.width, 1.5, 1.6, wood, 0, 0.75, z));
      g.add(box(it.width, 0.3, 1.6, vinyl, 0, 1.6, z));
      g.add(box(it.width, it.height - 1.5, 0.4, vinyl, 0, 1.5 + (it.height - 1.5) / 2, end * (it.depth / 2 - 0.2)));
    }
    g.add(box(it.width - 0.8, 0.12, 2.0, mat('#2b1d14', { roughness: 0.3 }), 0, 2.5, 0));   // table top
    g.add(box(0.25, 2.4, 0.25, mat('#1d1d1d'), 0, 1.25, 0));                                 // pedestal
    return g;
  },
  'high-top': (it) => {
    const g = new THREE.Group();
    g.add(box(it.width, 0.12, it.depth, mat('#5a3825', { roughness: 0.35 }), 0, it.height - 0.06, 0));
    g.add(cyl(0.09, it.height - 0.1, mat('#1d1d1d', { metalness: 0.6 }), 0, (it.height - 0.1) / 2, 0));
    g.add(box(1.6, 0.06, 1.6, mat('#1d1d1d', { metalness: 0.6 }), 0, 0.03, 0));
    return g;
  },
  'pool-table': (it) => {
    const g = new THREE.Group();
    const wood = mat('#5a2e16', { roughness: 0.45 });
    g.add(box(it.width, 0.5, it.depth, wood, 0, it.height - 0.25, 0));                                  // frame
    g.add(box(it.width - 0.7, 0.06, it.depth - 0.7, mat('#1f6b3a', { roughness: 0.95 }), 0, it.height + 0.02, 0)); // felt
    for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1], [0, -1], [0, 1]]) {
      g.add(cyl(0.2, 0.08, mat('#111111'), sx * (it.width / 2 - 0.35), it.height + 0.04, sz * (it.depth / 2 - 0.35)));
    }
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        g.add(box(0.5, it.height - 0.5, 0.5, wood, sx * (it.width / 2 - 0.6), (it.height - 0.5) / 2, sz * (it.depth / 2 - 0.6)));
      }
    }
    const balls = ['#f2f2f2', '#e8c21a', '#1d4fa8', '#c62828', '#6a1b9a', '#ef6c00', '#2e7d32', '#111111'];
    balls.forEach((c, k) => {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), mat(c, { roughness: 0.2 }));
      ball.position.set(k === 0 ? -it.width / 4 : it.width / 5 + (k % 3) * 0.2, it.height + 0.15, ((k % 4) - 1.5) * 0.22);
      g.add(ball);
    });
    return g;
  },
  arcade: (it) => {
    const g = new THREE.Group();
    const body = mat('#1a237e', { roughness: 0.5 });
    g.add(box(it.width, 3.2, it.depth - 0.6, body, 0, 1.6, -0.3));                                     // lower cabinet
    g.add(box(it.width, 0.25, 1.0, mat('#111111'), 0, 3.3, it.depth / 2 - 0.6));                       // control deck
    g.add(box(it.width, it.height - 3.4, it.depth - 1.2, body, 0, 3.4 + (it.height - 3.4) / 2, -0.6));  // upper
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(it.width - 0.5, 1.6), new THREE.MeshBasicMaterial({ map: canvasTexture(128, 96, (c) => {
      c.fillStyle = '#000'; c.fillRect(0, 0, 128, 96);
      c.fillStyle = '#ffeb3b'; c.beginPath(); c.arc(40, 50, 12, 0.3, Math.PI * 2 - 0.3); c.lineTo(40, 50); c.fill();
      c.fillStyle = '#ff4081'; for (let k = 0; k < 4; k++) c.fillRect(64 + k * 14, 47, 5, 5);
    }) }));
    screen.position.set(0, 4.4, it.depth / 2 - 1.19);
    g.add(screen);
    g.add(box(it.width, 0.6, 0.1, new THREE.MeshBasicMaterial({ color: '#ff4081' }), 0, it.height - 0.35, it.depth / 2 - 1.15)); // marquee
    for (const x of [-0.5, 0.3, 0.6]) {
      g.add(cyl(0.07, 0.12, mat(x < 0 ? '#e53935' : '#fdd835'), x, 3.48, it.depth / 2 - 0.5));
    }
    return g;
  },
  extinguisher: () => {
    const g = new THREE.Group();
    g.add(box(0.5, 0.1, 0.1, mat('#555555'), 0, 4.2, -0.2));                                     // bracket
    g.add(cyl(0.22, 1.6, mat('#c62828', { roughness: 0.35 }), 0, 3.4, 0));                        // cylinder
    g.add(cyl(0.08, 0.25, mat('#222222'), 0, 4.32, 0));                                           // valve
    g.add(box(0.35, 0.35, 0.02, mat('#ffffff'), 0, 3.5, 0.23));                                    // label
    return g;
  },
};
