import * as THREE from 'three';
import { carve } from '../engine/letters';
import { made } from './kinds';
import type { Body } from './people';
import type { Surface } from './surfaces';

const COLS = 13;
const ROWS = 11;
const LENGTH = 1.02;
/** Metres across, at the shoulders and at the hem. */
const WIDE = { top: 0.62, hem: 1.12 } as const;
const STEP = 1 / 60;
/** Most metres that a point of the cloth goes in one step. */
const FASTEST = 0.11;

/** The madder cloak: a net of points that hang from the shoulders and mind the body. */
export class Cloak {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly now = new Float32Array(COLS * ROWS * 3);
  private readonly before = new Float32Array(COLS * ROWS * 3);
  private readonly left: THREE.Object3D;
  private readonly right: THREE.Object3D;
  private readonly neck: THREE.Object3D;
  /** Bones that push the cloth, in pairs, and how thick each pair is. */
  private readonly limbs: { a: THREE.Object3D; b: THREE.Object3D; r: number }[];
  private owed = 0;
  private time = 0;
  private fresh = true;
  private readonly last = new THREE.Vector3();

  constructor(body: Body, wool: Surface) {
    this.left = body.bone('upperarm_l');
    this.right = body.bone('upperarm_r');
    this.neck = body.bone('neck_01');
    const limb = (a: string, b: string, r: number) => ({ a: body.bone(a), b: body.bone(b), r });
    this.limbs = [
      limb('pelvis', 'spine_03', 0.185),
      limb('thigh_l', 'calf_l', 0.115),
      limb('thigh_r', 'calf_r', 0.115),
      limb('calf_l', 'foot_l', 0.095),
      limb('calf_r', 'foot_r', 0.095),
      limb('upperarm_l', 'lowerarm_l', 0.07),
      limb('upperarm_r', 'lowerarm_r', 0.07),
    ];
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(this.now, 3).setUsage(THREE.DynamicDrawUsage),
    );
    const uv: number[] = [];
    const index: number[] = [];
    for (let row = 0; row < ROWS; row++)
      for (let col = 0; col < COLS; col++) {
        uv.push(col / (COLS - 1), 1 - row / (ROWS - 1));
        if (row === ROWS - 1 || col === COLS - 1) continue;
        const i = row * COLS + col;
        index.push(i, i + COLS, i + 1, i + 1, i + COLS, i + COLS + 1);
      }
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(index);
    this.mesh = new THREE.Mesh(
      geometry,
      made(
        new THREE.MeshStandardMaterial({
          map: cloth(wool.color.image as ImageBitmap),
          normalMap: weave(wool.relief),
          normalScale: new THREE.Vector2(0.8, -0.8),
          side: THREE.DoubleSide,
          alphaTest: 0.5,
          roughness: 1,
          metalness: 0,
        }),
        'cloak',
      ),
    );
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
  }

  /** The wool is its own: the rest goes with the scene. */
  dispose() {
    this.mesh.material.map?.dispose();
    this.mesh.material.normalMap?.dispose();
  }

  /** After a jump in space the cloth begins again, hanging still. */
  reset() {
    this.fresh = true;
  }

  update(dt: number, yaw: number, floor: number, calm: boolean) {
    const [l, r, n] = [this.left, this.right, this.neck].map((bone) =>
      bone.getWorldPosition(new THREE.Vector3()),
    ) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
    const back = new THREE.Vector3(-Math.sin(yaw), 0, Math.cos(yaw));
    const row0 = Array.from({ length: COLS }, (_, col) => {
      // It covers the shoulders and closes in front of them.
      const u = (col / (COLS - 1)) * 1.24 - 0.12;
      const side = Math.abs(u * 2 - 1);
      const middle = Math.max(0, 1 - side ** 1.7);
      const p = l.clone().lerp(r, u);
      p.y += (n.y - p.y) * middle * 0.74 + 0.05 - Math.max(0, side - 0.9) * 0.16;
      return p.addScaledVector(back, 0.04 + middle * 0.09 - Math.max(0, side - 0.85) * 0.28);
    });
    // Whoever is suddenly elsewhere did not walk there.
    if (this.last.distanceToSquared(n) > 1.4) this.fresh = true;
    this.last.copy(n);
    if (this.fresh) {
      this.fresh = false;
      for (let row = 0; row < ROWS; row++)
        row0.forEach((p, col) => {
          const v = row / (ROWS - 1);
          const wide = 1 + v * 0.45;
          const at = (row * COLS + col) * 3;
          const middle = l.clone().add(r).multiplyScalar(0.5);
          this.now[at] = middle.x + (p.x - middle.x) * wide + back.x * v * 0.16;
          this.now[at + 1] = p.y - v * LENGTH;
          this.now[at + 2] = middle.z + (p.z - middle.z) * wide + back.z * v * 0.16;
        });
      this.before.set(this.now);
    }
    this.owed = Math.min(this.owed + dt, STEP * 5);
    const limbs = this.limbs.map(({ a, b, r: thick }) => ({
      a: a.getWorldPosition(new THREE.Vector3()),
      b: b.getWorldPosition(new THREE.Vector3()),
      r: thick,
    }));
    while (this.owed >= STEP) {
      this.owed -= STEP;
      this.time += STEP;
      this.step(row0, limbs, back, floor, calm);
    }
    // The top always follows the shoulders, also between one step and the next.
    row0.forEach((p, col) => this.now.set([p.x, p.y, p.z], col * 3));
    this.mesh.geometry.getAttribute('position').needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }

  private step(
    top: readonly THREE.Vector3[],
    limbs: readonly { a: THREE.Vector3; b: THREE.Vector3; r: number }[],
    back: THREE.Vector3,
    floor: number,
    calm: boolean,
  ) {
    const { now, before, time } = this;
    const gust =
      (calm ? 0.35 : 1) * (0.9 + Math.sin(time * 0.7) * 0.5 + Math.sin(time * 1.9) * 0.3);
    for (let i = COLS; i < COLS * ROWS; i++) {
      const at = i * 3;
      const flutter = Math.sin(time * 5.2 + i * 0.9) * 0.5;
      const push = [1.1 * gust + flutter, -9.2, 0.4 * gust + flutter * 0.5] as const;
      for (let k = 0; k < 3; k++) {
        const v = Math.max(-FASTEST, Math.min(FASTEST, now[at + k]! - before[at + k]!)) * 0.965;
        before[at + k] = now[at + k]!;
        now[at + k]! += v + push[k]! * STEP * STEP;
      }
    }
    top.forEach((p, col) => now.set([p.x, p.y, p.z], col * 3));
    const down = LENGTH / (ROWS - 1);
    for (let pass = 0; pass < 7; pass++) {
      for (let row = 0; row < ROWS; row++) {
        // It opens towards the hem.
        const across = (WIDE.top + (row / (ROWS - 1)) * (WIDE.hem - WIDE.top)) / (COLS - 1);
        for (let col = 0; col < COLS; col++) {
          const i = row * COLS + col;
          if (row > 0) this.tie(i - COLS, i, down, row === 1 ? 0 : 0.5);
          if (col > 0 && row > 0) this.tie(i - 1, i, across, 0.5);
          if (row > 1) this.tie(i - COLS * 2, i, down * 2, row === 2 ? 0 : 0.5, 0.25);
        }
      }
      for (let i = COLS; i < COLS * ROWS; i++) {
        const at = i * 3;
        for (const limb of limbs) this.keepOut(at, limb, back);
        if (now[at + 1]! < floor + 0.03) now[at + 1] = floor + 0.03;
      }
    }
  }

  /** Keeps two points at their distance. `share` is how much the first one gives. */
  private tie(a: number, b: number, length: number, share: number, force = 1) {
    const { now } = this;
    const [i, j] = [a * 3, b * 3];
    const [dx, dy, dz] = [now[j]! - now[i]!, now[j + 1]! - now[i + 1]!, now[j + 2]! - now[i + 2]!];
    const far = Math.hypot(dx, dy, dz) || 1e-5;
    const pull = ((far - length) / far) * force;
    now[i]! += dx * pull * share;
    now[i + 1]! += dy * pull * share;
    now[i + 2]! += dz * pull * share;
    const rest = 1 - share;
    now[j]! -= dx * pull * rest;
    now[j + 1]! -= dy * pull * rest;
    now[j + 2]! -= dz * pull * rest;
  }

  private keepOut(
    at: number,
    { a, b, r }: { a: THREE.Vector3; b: THREE.Vector3; r: number },
    back: THREE.Vector3,
  ) {
    const { now } = this;
    const [px, py, pz] = [now[at]!, now[at + 1]!, now[at + 2]!];
    const [ex, ey, ez] = [b.x - a.x, b.y - a.y, b.z - a.z];
    const t = Math.min(
      1,
      Math.max(
        0,
        ((px - a.x) * ex + (py - a.y) * ey + (pz - a.z) * ez) / (ex * ex + ey * ey + ez * ez),
      ),
    );
    const [dx, dy, dz] = [px - a.x - ex * t, py - a.y - ey * t, pz - a.z - ez * t];
    const far = Math.hypot(dx, dy, dz);
    if (far >= r) return;
    // Whatever got inside always comes out through the back.
    const behind = dx * back.x + dz * back.z;
    if (behind > 0 && far > 1e-4) {
      const out = r / far;
      now[at] = a.x + ex * t + dx * out;
      now[at + 1] = a.y + ey * t + dy * out;
      now[at + 2] = a.z + ez * t + dz * out;
    } else {
      now[at]! += back.x * (r - behind) * 0.6;
      now[at + 2]! += back.z * (r - behind) * 0.6;
    }
  }
}

/** The threads of the wool, small on so much cloth. */
function weave(relief: THREE.Texture): THREE.Texture {
  const own = relief.clone();
  own.repeat.set(3, 3);
  return own;
}

/** Madder wool that has slept on the ground: faded, muddy at the hem, and torn there. */
function cloth(wool: CanvasImageSource): THREE.Texture {
  const [w, h] = [512, 512];
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [w, h];
  const pen = canvas.getContext('2d')!;
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  pen.fillStyle = '#5c2722';
  pen.fillRect(0, 0, w, h);
  pen.globalCompositeOperation = 'overlay';
  pen.globalAlpha = 0.75;
  for (let i = 0; i < 9; i++) pen.drawImage(wool, (i % 3) * 171, Math.floor(i / 3) * 171, 171, 171);
  pen.globalAlpha = 1;
  pen.globalCompositeOperation = 'source-over';
  const stain = (x: number, y: number, r: number, ink: string) => {
    const spot = pen.createRadialGradient(x, y, 0, x, y, r);
    spot.addColorStop(0, ink);
    spot.addColorStop(1, 'rgba(0,0,0,0)');
    pen.fillStyle = spot;
    pen.fillRect(x - r, y - r, r * 2, r * 2);
  };
  for (let i = 0; i < 60; i++)
    stain(
      random() * w,
      random() * h,
      30 + random() * 90,
      random() < 0.6 ? 'rgba(18,10,9,0.28)' : 'rgba(120,92,78,0.12)',
    );
  const mud = pen.createLinearGradient(0, h * 0.5, 0, h);
  mud.addColorStop(0, 'rgba(38,31,25,0)');
  mud.addColorStop(1, 'rgba(38,31,25,0.85)');
  pen.fillStyle = mud;
  pen.fillRect(0, 0, w, h);
  // The letters of the valley in old thread: they only show up close.
  pen.strokeStyle = 'rgba(150,128,98,0.4)';
  pen.lineWidth = 3;
  [...'~*~*~*~*~*~*'].forEach((letter, i) => carve(pen, letter, 12 + i * 42, h - 92, 20, 26));
  pen.globalCompositeOperation = 'destination-out';
  pen.fillStyle = '#000';
  for (let x = 0; x < w; x += 5 + random() * 9) {
    const [deep, wide] = [8 + random() ** 3 * 74, 3 + random() * 9];
    pen.beginPath();
    pen.moveTo(x - wide, h);
    pen.lineTo(x + (random() - 0.5) * 6, h - deep);
    pen.lineTo(x + wide, h);
    pen.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
