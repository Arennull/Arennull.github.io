import * as THREE from 'three';
import type { Rgb } from '../engine/CellLayer';
import { materialId, type Material } from '../engine/materials';
import { BURNING_LEVEL, COLOR_INK, METAL_INK, marked, type Hero, type Weapon } from '../game/hero';
import { Builder } from './builder';
import { smoothstep } from './terrain';

/** Metres from the ground to the hips, and from there to the neck. */
const HIPS = 1.12;
const NECK = 0.84;
/** Metres of ground for a full cycle of both legs. */
const STRIDE = 5.4;

const LEATHER: Rgb = [0.42, 0.28, 0.18];
const DARK: Rgb = [0.05, 0.05, 0.08];
const BRASS: Rgb = [0.95, 0.76, 0.38];
const EMBER: Rgb = [1, 0.72, 0.28];
const SHAFT: Rgb = [0.52, 0.36, 0.22];
const CLOTH = materialId('cloth');

/** Things the knight does once, over whatever else is going on: seconds each one takes. */
const ACTS = {
  /** Shows the weapon off. */
  flourish: 1.5,
  /** Brings it down. */
  swing: 0.75,
  /** Points it at something far. */
  cast: 0.9,
  /** Holds it up to the sky. */
  raise: 2.6,
  /** Hides behind the shield. */
  brace: 1.6,
  /** Looks at the cape over one shoulder. */
  admire: 1.8,
} as const;
export type Act = keyof typeof ACTS;

/** Angles in radians: limbs hang when they are 0, and swing forwards when they grow. */
interface Pose {
  armRight: number;
  elbowRight: number;
  /** Away from the body. */
  openRight: number;
  /** 0 holds the weapon square to the forearm; -1.5, in line with it. */
  wrist: number;
  /** Turns the weapon like a propeller. */
  spin: number;
  armLeft: number;
  elbowLeft: number;
  openLeft: number;
  twist: number;
  lean: number;
  nod: number;
  look: number;
}

const STANDING: Pose = {
  armRight: 0.12,
  elbowRight: 1.12,
  openRight: 0.2,
  wrist: 0.12,
  spin: 0,
  armLeft: 0.3,
  elbowLeft: 1.05,
  openLeft: 0.18,
  twist: 0,
  lean: 0,
  nod: 0,
  look: 0,
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Moves part of a pose towards another. */
function blend(pose: Pose, to: Partial<Pose>, weight: number) {
  for (const key of Object.keys(to) as (keyof Pose)[]) {
    pose[key] = mix(pose[key], to[key]!, weight);
  }
}

/** Up at the start, down at the end. */
const envelope = (t: number, rise = 0.2, fall = 0.25) =>
  smoothstep(0, rise, t) * (1 - smoothstep(1 - fall, 1, t));

function act(pose: Pose, kind: Act, t: number) {
  const hold = envelope(t);
  if (kind === 'raise') {
    blend(pose, { armRight: 2.95, elbowRight: 0.12, wrist: -1.45, openRight: 0.12 }, hold);
    blend(pose, { nod: 0.35, lean: -0.08, armLeft: 0.1, elbowLeft: 0.7 }, hold);
  } else if (kind === 'cast') {
    // Back first, then all the way forward.
    const back = envelope(t, 0.18, 0.7);
    blend(pose, { armRight: -0.5, elbowRight: 1.7, twist: -0.5 }, back);
    blend(
      pose,
      { armRight: 1.65, elbowRight: 0.05, wrist: -1.4, twist: 0.42, lean: 0.22 },
      smoothstep(0.24, 0.42, t) * (1 - smoothstep(0.75, 1, t)),
    );
  } else if (kind === 'swing') {
    blend(
      pose,
      { armRight: 2.8, elbowRight: 0.9, wrist: 0.2, twist: -0.3, lean: -0.12 },
      envelope(t, 0.3, 0.55),
    );
    blend(
      pose,
      { armRight: 0.85, elbowRight: 0.15, wrist: -0.75, twist: 0.35, lean: 0.4 },
      smoothstep(0.38, 0.52, t) * (1 - smoothstep(0.75, 1, t)),
    );
  } else if (kind === 'flourish') {
    blend(pose, { armRight: 1.25, elbowRight: 0.35, openRight: 0.55, twist: 0.12 }, hold);
    pose.spin += smoothstep(0.12, 0.82, t) * Math.PI * 4;
  } else if (kind === 'brace') {
    blend(
      pose,
      { armLeft: 1.25, elbowLeft: 1.0, openLeft: -0.25, twist: -0.3, lean: 0.24, nod: -0.2 },
      envelope(t, 0.12, 0.3),
    );
  } else {
    blend(pose, { look: 1.1, twist: 0.35, openLeft: 0.7, elbowLeft: 0.5 }, hold);
  }
}

// ───────────── The parts ─────────────

const NONE = new THREE.Matrix4();

/** Paints solids on a joint: sizes in metres, from the joint outwards. */
class Part {
  private readonly builder = new Builder();

  tube(
    [top, bottom, height]: [number, number, number],
    [x, y, z]: [number, number, number],
    color: Rgb,
    material: Material,
    flat = 1,
    sides = 9,
  ) {
    return this.solid(
      new THREE.CylinderGeometry(top, bottom, height, sides).scale(1, 1, flat).translate(x, y, z),
      color,
      material,
    );
  }

  box(size: [number, number, number], at: [number, number, number], color: Rgb, kind: Material) {
    return this.solid(new THREE.BoxGeometry(...size).translate(...at), color, kind);
  }

  ball(radius: number, [x, y, z]: [number, number, number], color: Rgb, kind: Material, tall = 1) {
    return this.solid(
      new THREE.SphereGeometry(radius, 9, 6).scale(1, tall, 1).translate(x, y, z),
      color,
      kind,
    );
  }

  solid(geometry: THREE.BufferGeometry, color: Rgb, kind: Material) {
    this.builder.add(geometry, color, kind, NONE);
    return this;
  }

  mesh(material: THREE.Material) {
    const mesh = new THREE.Mesh(this.builder.build(), material);
    mesh.frustumCulled = false;
    return mesh;
  }
}

/** A wing or a horn on one side of the helm. */
function feathers(part: Part, side: number, color: Rgb) {
  for (const [i, [long, lift]] of (
    [
      [0.62, 1.15],
      [0.5, 0.85],
      [0.36, 0.5],
    ] as const
  ).entries()) {
    part.solid(
      new THREE.BoxGeometry(0.05, long, 0.15)
        .translate(0, long / 2, 0)
        .rotateX(0.55 - lift * 0.2 + i * 0.35)
        .rotateZ(-side * 0.28)
        .translate(side * 0.25, 0.3 - i * 0.02, 0.03 + i * 0.07),
      color,
      'steel',
    );
  }
}

function helm(hero: Hero): Part {
  const metal = METAL_INK[hero.metal];
  const { cloth } = COLOR_INK[hero.color];
  const part = new Part();
  part
    .tube([0.25, 0.27, 0.42], [0, 0.24, 0], metal, 'steel', 1.08)
    .ball(0.25, [0, 0.44, 0], metal, 'steel', 0.72)
    // The slit, and the cross of brass over it.
    .box([0.4, 0.07, 0.1], [0, 0.31, -0.24], DARK, 'cloth')
    .box([0.055, 0.44, 0.06], [0, 0.26, -0.28], BRASS, 'steel')
    .box([0.34, 0.045, 0.05], [0, 0.39, -0.265], BRASS, 'steel');
  switch (hero.helm) {
    case 'plume':
      for (let i = 0; i < 7; i++) {
        const angle = -0.75 + i * 0.42;
        const reach = 0.42 + Math.sin((i / 6) * Math.PI) * 0.08;
        part.ball(
          0.13 - i * 0.006,
          [0, 0.4 + Math.cos(angle) * reach, Math.sin(angle) * reach],
          cloth,
          'cloth',
        );
      }
      part.ball(0.1, [0, 0.12, 0.44], cloth, 'cloth', 1.6);
      break;
    case 'wings':
      for (const side of [-1, 1]) feathers(part, side, [0.95, 0.94, 0.88]);
      break;
    case 'horns':
      for (const side of [-1, 1]) {
        for (let i = 0; i < 5; i++) {
          const bend = i * 0.34;
          part.ball(
            0.095 - i * 0.015,
            [side * (0.28 + Math.sin(bend + 0.35) * 0.24), 0.36 + (1 - Math.cos(bend)) * 0.42, 0],
            [0.93, 0.86, 0.7],
            'steel',
            1.25,
          );
        }
      }
      break;
    case 'crown':
      part.tube([0.29, 0.27, 0.1], [0, 0.47, 0], BRASS, 'steel', 1.05);
      for (let i = 0; i < 7; i++) {
        const angle = (i / 7) * Math.PI * 2;
        part.solid(
          new THREE.ConeGeometry(0.06, 0.26, 4).translate(
            Math.sin(angle) * 0.27,
            0.63,
            -Math.cos(angle) * 0.28,
          ),
          BRASS,
          'steel',
        );
      }
      part.ball(0.05, [0, 0.49, -0.31], cloth, 'cloth');
      break;
    case 'hood':
      part
        .ball(0.33, [0, 0.36, 0.07], cloth, 'cloth', 1.05)
        .tube([0.03, 0.2, 0.34], [0, 0.66, 0.14], cloth, 'cloth')
        .tube([0.3, 0.44, 0.22], [0, 0.02, 0.05], cloth, 'cloth');
      break;
  }
  return part;
}

/** The weapon points to -z from the hand. Returns how far its tip is. */
function arm(part: Part, weapon: Weapon, metal: Rgb, cloth: Rgb, burning: boolean): number {
  const along = (geometry: THREE.BufferGeometry, z: number) =>
    geometry.rotateX(-Math.PI / 2).translate(0, 0, z);
  const shaft = (from: number, to: number) =>
    part.solid(
      along(new THREE.CylinderGeometry(0.04, 0.04, to - from, 6), -(from + to) / 2),
      SHAFT,
      'cloth',
    );
  const edge = burning ? EMBER : ([1, 1, 1] as const).map((v, i) => mix(metal[i]!, v, 0.45));
  const blade = edge as unknown as Rgb;
  const kind: Material = burning ? 'ember' : 'steel';
  switch (weapon) {
    case 'sword':
      shaft(-0.16, 0.1);
      part
        .ball(0.07, [0, 0, 0.18], BRASS, 'steel')
        .box([0.46, 0.08, 0.09], [0, 0, -0.13], BRASS, 'steel')
        .box([0.15, 0.05, 1.15], [0, 0, -0.75], blade, kind)
        .solid(
          along(new THREE.ConeGeometry(0.106, 0.24, 4).rotateY(Math.PI / 4), -1.44).scale(
            1,
            0.4,
            1,
          ),
          blade,
          kind,
        );
      return 1.5;
    case 'axe':
      shaft(-0.3, 1.25);
      for (const side of [-1, 1]) {
        part.solid(
          new THREE.CylinderGeometry(0.36, 0.36, 0.06, 10, 1, false, -0.95, 1.9)
            .rotateY(side > 0 ? Math.PI / 2 : -Math.PI / 2)
            .translate(side * 0.02, 0, -1),
          blade,
          kind,
        );
      }
      part.box([0.13, 0.1, 0.24], [0, 0, -1], BRASS, 'steel');
      return 1.3;
    case 'hammer':
      shaft(-0.3, 1.05);
      part
        .box([0.62, 0.26, 0.3], [0, 0, -1.1], metal, 'steel')
        .box([0.1, 0.32, 0.36], [0.27, 0, -1.1], blade, kind)
        .box([0.1, 0.32, 0.36], [-0.27, 0, -1.1], blade, kind);
      return 1.25;
    case 'spear':
      shaft(-0.85, 1.35);
      part
        .solid(along(new THREE.ConeGeometry(0.12, 0.42, 4), -1.55).scale(1, 0.5, 1), blade, kind)
        .box([0.34, 0.03, 0.26], [0.19, 0, -1.12], cloth, 'cloth')
        .box([0.16, 0.03, 0.14], [0.42, 0, -1.16], cloth, 'cloth');
      return 1.75;
  }
}

const SHIELD_HALF = [4, 4, 4, 4, 4, 4, 4, 3, 3, 2, 1];
const SHIELD_CELL = 0.1;
/** In front of the hand, or the glove would come through the emblem. */
const SHIELD_OUT = 0.17;

/** A shield made of small plates, so the emblem can be painted on it. It faces -z. */
function shield(hero: Hero): Part {
  const { cloth, mark } = COLOR_INK[hero.color];
  const metal = METAL_INK[hero.metal];
  const part = new Part();
  SHIELD_HALF.forEach((half, row) => {
    for (let col = -half; col <= half; col++) {
      const rim = Math.abs(col) === half || row === 0 || row === SHIELD_HALF.length - 1;
      const drawn = marked(hero.emblem, col + 3, row - 1);
      const x = col * SHIELD_CELL;
      part.box(
        [SHIELD_CELL * 1.02, SHIELD_CELL * 1.02, 0.05],
        [x, 0.46 - row * SHIELD_CELL, x * x * 0.5 - (rim ? 0.02 : 0) - SHIELD_OUT],
        drawn ? mark : rim ? metal : cloth,
        drawn || !rim ? 'cloth' : 'steel',
      );
    }
  });
  return part;
}

const CAPE = { cols: 11, rows: 15, top: 0.36, spread: 0.26, length: 1.62 };

/** The cape: a sheet moved by hand on every frame, with the emblem woven in. */
class Cape {
  readonly mesh: THREE.Mesh;
  private readonly position: THREE.BufferAttribute;
  private readonly points: Float32Array;

  constructor(hero: Hero, material: THREE.Material) {
    const { cols, rows } = CAPE;
    const { cloth, mark } = COLOR_INK[hero.color];
    const count = cols * rows * 6;
    const tint = new Float32Array(count * 3);
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const hem = row === rows - 1;
        // Seen from behind, the left of the drawing is on the left of the knight.
        const drawn = marked(hero.emblem, col - 2, row - 3);
        const shade = 0.86 + (col % 3) * 0.1;
        const color = hem || drawn ? mark : cloth.map((v) => v * shade);
        for (let i = 0; i < 6; i++) tint.set(color, ((row * cols + col) * 6 + i) * 3);
      }
    }
    const geometry = new THREE.BufferGeometry();
    this.position = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    this.position.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', this.position);
    geometry.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
    geometry.setAttribute(
      'kind',
      new THREE.BufferAttribute(new Float32Array(count).fill(CLOTH), 1),
    );
    this.points = new Float32Array((cols + 1) * (rows + 1) * 3);
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
  }

  /** `lift` is how much it flies, 0–1; `swing`, how far it goes to one side. */
  hang(lift: number, swing: number, time: number, lean: number) {
    const { cols, rows, top, spread, length } = CAPE;
    const step = length / rows;
    for (let col = 0; col <= cols; col++) {
      const u = (col / cols) * 2 - 1;
      let [y, z] = [0.76 - u * u * 0.05, 0.3 - u * u * 0.16];
      for (let row = 0; row <= rows; row++) {
        const v = row / rows;
        const wave =
          Math.sin(v * 5.5 - time * (3 + lift * 9) + u * 1.6) * (0.05 + lift * 0.3) * v +
          Math.sin(u * 6 + time * 1.3) * 0.05 * v;
        const angle = 0.1 + lift * (0.62 + v * 0.42) + wave - lean * 0.4 * (1 - lift);
        if (row > 0) {
          y -= Math.cos(angle) * step;
          z += Math.sin(angle) * step;
        }
        const at = (row * (cols + 1) + col) * 3;
        this.points[at] = u * (top + spread * v) + swing * v * v;
        this.points[at + 1] = y;
        this.points[at + 2] = z + Math.cos(u * 7) * 0.04 * v;
      }
    }
    const out = this.position.array as Float32Array;
    let into = 0;
    const put = (row: number, col: number) => {
      const from = (row * (cols + 1) + col) * 3;
      out[into++] = this.points[from]!;
      out[into++] = this.points[from + 1]!;
      out[into++] = this.points[from + 2]!;
    };
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        put(row, col);
        put(row + 1, col);
        put(row, col + 1);
        put(row, col + 1);
        put(row + 1, col);
        put(row + 1, col + 1);
      }
    }
    this.position.needsUpdate = true;
  }
}

const joint = (parent: THREE.Object3D, x: number, y: number, z: number) => {
  const node = new THREE.Group();
  node.position.set(x, y, z);
  parent.add(node);
  return node;
};

/** What moves the knight from outside. */
export interface Gait {
  x: number;
  y: number;
  z: number;
  /** 0 looks north, a quarter turn looks east. */
  heading: number;
  moving: boolean;
  /** Metres walked so far. */
  walked: number;
}

/** The knight the visitor has made: a body with joints that the engine turns into letters. */
export class Knight {
  readonly group = new THREE.Group();
  /** Where the weapon ends, in the world. */
  readonly tip = new THREE.Vector3();
  /** Where the lantern hangs, in the world. */
  readonly lamp = new THREE.Vector3();
  burning = false;

  private readonly hips = joint(this.group, 0, HIPS, 0);
  private readonly torso = joint(this.hips, 0, 0, 0);
  private readonly head = joint(this.torso, 0, NECK, 0);
  private readonly armRight = joint(this.torso, 0.5, 0.66, 0);
  private readonly elbowRight = joint(this.armRight, 0, -0.38, 0);
  private readonly handRight = joint(this.elbowRight, 0, -0.38, 0);
  private readonly armLeft = joint(this.torso, -0.5, 0.66, 0);
  private readonly elbowLeft = joint(this.armLeft, 0, -0.38, 0);
  private readonly handLeft = joint(this.elbowLeft, 0, -0.36, 0);
  private readonly legs = [0.19, -0.19].map((x) => {
    const thigh = joint(this.hips, x, -0.06, 0);
    return { thigh, knee: joint(thigh, 0, -0.5, 0) };
  });
  private readonly lantern = joint(this.hips, 0.5, -0.02, 0.04);
  private readonly point = joint(this.handRight, 0, 0, -1.5);
  private cape: Cape | null = null;
  private meshes: THREE.Mesh[] = [];

  private heading: number | null = null;
  private run = 0;
  private lift = 0;
  private swing = 0;
  private bank = 0;
  private doing: { kind: Act; since: number } | null = null;
  private time = 0;
  private stepped = 0;

  constructor(private readonly material: THREE.Material) {}

  /** Puts on what the visitor has picked. The higher the level, the more it burns. */
  dress(hero: Hero, level: number) {
    this.undress();
    const metal = METAL_INK[hero.metal];
    const shade = metal.map((v) => v * 0.72) as unknown as Rgb;
    const { cloth, mark } = COLOR_INK[hero.color];
    this.burning = level >= BURNING_LEVEL;
    const wear = (on: THREE.Object3D, part: Part) => {
      const mesh = part.mesh(this.material);
      this.meshes.push(mesh);
      on.add(mesh);
    };

    wear(
      this.torso,
      new Part()
        .tube([0.43, 0.31, 0.64], [0, 0.44, 0], metal, 'steel', 0.72)
        .tube([0.2, 0.36, 0.13], [0, 0.8, 0], shade, 'steel', 0.8)
        .tube([0.34, 0.34, 0.11], [0, 0.08, 0], LEATHER, 'cloth', 0.78)
        .box([0.12, 0.13, 0.05], [0, 0.08, -0.28], BRASS, 'steel')
        .box([0.38, 0.56, 0.05], [0, 0.44, -0.29], cloth, 'cloth')
        .box([0.14, 0.3, 0.05], [0, 0.46, -0.315], mark, 'cloth')
        .ball(0.25, [0.5, 0.72, 0], metal, 'steel', 0.82)
        .ball(0.25, [-0.5, 0.72, 0], metal, 'steel', 0.82)
        .tube([0.27, 0.27, 0.05], [0.5, 0.64, 0], BRASS, 'steel')
        .tube([0.27, 0.27, 0.05], [-0.5, 0.64, 0], BRASS, 'steel'),
    );
    wear(
      this.hips,
      new Part()
        .tube([0.33, 0.42, 0.3], [0, -0.12, 0], shade, 'steel', 0.8)
        .box([0.34, 0.6, 0.05], [0, -0.28, -0.34], cloth, 'cloth')
        .box([0.34, 0.07, 0.055], [0, -0.55, -0.342], mark, 'cloth'),
    );
    wear(this.head, helm(hero));
    for (const { thigh, knee } of this.legs) {
      wear(
        thigh,
        new Part()
          .tube([0.17, 0.13, 0.5], [0, -0.23, 0], shade, 'steel')
          .ball(0.15, [0, -0.5, -0.02], metal, 'steel'),
      );
      wear(
        knee,
        new Part()
          .tube([0.14, 0.11, 0.46], [0, -0.24, 0], metal, 'steel')
          .box([0.21, 0.13, 0.42], [0, -0.5, -0.08], shade, 'steel'),
      );
    }
    for (const [shoulder, elbow] of [
      [this.armRight, this.elbowRight],
      [this.armLeft, this.elbowLeft],
    ] as const) {
      wear(shoulder, new Part().tube([0.12, 0.11, 0.36], [0, -0.2, 0], shade, 'steel'));
      wear(
        elbow,
        new Part()
          .ball(0.13, [0, 0, 0], metal, 'steel')
          .tube([0.12, 0.14, 0.32], [0, -0.18, 0], metal, 'steel')
          .ball(0.12, [0, -0.38, 0], LEATHER, 'cloth'),
      );
    }
    const weapon = new Part();
    this.point.position.z = -arm(weapon, hero.weapon, metal, cloth, this.burning);
    wear(this.handRight, weapon);
    wear(this.handLeft, shield(hero));
    wear(
      this.lantern,
      new Part()
        .box([0.2, 0.05, 0.2], [0, -0.1, 0], LEATHER, 'cloth')
        .box([0.15, 0.2, 0.15], [0, -0.23, 0], EMBER, 'ember')
        .box([0.2, 0.05, 0.2], [0, -0.35, 0], LEATHER, 'cloth'),
    );
    this.cape = new Cape(hero, this.material);
    this.meshes.push(this.cape.mesh);
    this.torso.add(this.cape.mesh);
    this.cape.hang(this.lift, this.swing, this.time, 0);
  }

  private undress() {
    for (const mesh of this.meshes) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
    this.meshes = [];
  }

  act(kind: Act) {
    this.doing = { kind, since: this.time };
  }

  /** Forgets where it was looking, for when it is moved from one place to another. */
  cut() {
    this.heading = null;
  }

  /** Returns whether a foot has just touched the ground. `calm` moves nothing by itself. */
  update(gait: Gait, dt: number, calm: boolean): boolean {
    this.time += dt;
    const { time } = this;
    const ease = (rate: number) => (calm ? 1 : 1 - Math.exp(-dt * rate));

    let turned = 0;
    if (this.heading === null || calm) this.heading = gait.heading;
    else {
      const left = gait.heading - this.heading;
      turned = Math.atan2(Math.sin(left), Math.cos(left)) * ease(11);
      this.heading += turned;
    }
    const spin = dt > 0 ? turned / dt : 0;
    this.run += ((gait.moving ? 1 : 0) - this.run) * ease(8);
    const wind = calm ? 0 : 0.05 + 0.05 * Math.sin(time * 0.9) + 0.04 * Math.sin(time * 2.3);
    this.lift += ((calm ? 0.04 : wind + this.run * 0.74) - this.lift) * ease(3.2);
    this.swing += (Math.max(-0.5, Math.min(0.5, spin * 0.1)) - this.swing) * ease(5);
    this.bank += (Math.max(-0.22, Math.min(0.22, spin * 0.05)) * this.run - this.bank) * ease(6);

    const phase = (gait.walked / STRIDE) * Math.PI * 2;
    const { run } = this;
    const breath = calm ? 0 : Math.sin(time * 1.7);
    const pose: Pose = { ...STANDING };
    pose.armRight += breath * 0.03;
    pose.elbowRight += breath * 0.03;
    pose.armLeft += breath * 0.035;
    pose.lean = breath * 0.012;
    if (!calm) {
      // Now and then something moves among the trees.
      pose.look = Math.sin(time * 0.43) * smoothstep(0.35, 0.8, Math.sin(time * 0.31)) * 0.75;
      pose.nod = Math.sin(time * 0.57) * 0.05;
    }
    const stroke = Math.sin(phase);
    blend(
      pose,
      {
        armRight: -0.1 - stroke * 0.72,
        elbowRight: 1.45,
        openRight: 0.26,
        wrist: 0.55,
        armLeft: 0.1 + stroke * 0.5,
        elbowLeft: 1.35,
        twist: stroke * 0.2,
        lean: 0.3,
        nod: 0.2,
        look: 0,
      },
      run,
    );
    if (this.doing) {
      const t = (time - this.doing.since) / ACTS[this.doing.kind];
      if (t >= 1 || calm) this.doing = null;
      else act(pose, this.doing.kind, t);
    }

    this.group.position.set(gait.x, gait.y, gait.z);
    this.group.rotation.set(0, -this.heading, 0);
    // Two bounces in every cycle, one for each foot.
    const bounce = Math.abs(Math.cos(phase)) * 0.13 - 0.1;
    this.hips.position.y = HIPS - 0.02 + run * bounce + breath * 0.008 * (1 - run);
    this.hips.rotation.set(0, run * stroke * -0.12, this.bank);
    this.torso.rotation.set(-pose.lean, pose.twist, 0);
    this.head.rotation.set(pose.nod + pose.lean * 0.5, -pose.twist - pose.look, 0);
    this.armRight.rotation.set(pose.armRight, 0, pose.openRight);
    this.elbowRight.rotation.x = pose.elbowRight;
    this.handRight.rotation.set(pose.wrist, 0, -pose.openRight * 0.6 + pose.spin);
    this.armLeft.rotation.set(pose.armLeft, 0, -pose.openLeft);
    this.elbowLeft.rotation.x = pose.elbowLeft;
    // Whatever the arm does, the shield stays upright and turned a little outwards.
    const tilt = -pose.armLeft - pose.elbowLeft + pose.lean;
    this.handLeft.rotation.set(tilt, 0.42 + run * 0.5, pose.openLeft);

    this.legs.forEach(({ thigh, knee }, i) => {
      const p = phase + i * Math.PI;
      const stand = i === 0 ? -0.05 : 0.1;
      thigh.rotation.x = mix(stand, 0.28 + Math.sin(p) * 0.85, run);
      thigh.rotation.z = mix(i === 0 ? 0.09 : -0.09, 0, run);
      knee.rotation.x = -mix(i === 0 ? 0.03 : 0.12, 0.22 + 1.35 * Math.max(0, Math.cos(p)), run);
    });
    this.lantern.rotation.set(
      calm ? 0 : Math.sin(phase * 2) * 0.35 * run + Math.sin(time * 1.4) * 0.05,
      0,
      calm ? 0 : this.swing * 1.2,
    );
    this.cape?.hang(this.lift, this.swing, calm ? 0 : time, pose.lean);

    this.group.updateMatrixWorld(true);
    this.point.getWorldPosition(this.tip);
    this.lantern.getWorldPosition(this.lamp);
    this.lamp.y -= 0.23;

    const steps = Math.floor(phase / Math.PI + 0.5);
    const landed = gait.moving && steps !== this.stepped;
    this.stepped = steps;
    return landed;
  }

  dispose() {
    this.undress();
  }
}
