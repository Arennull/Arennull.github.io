import * as THREE from 'three';
import type { Heightfield } from '../world/heightfield';
import { growGrass, woodland } from '../world/level';
import { REACH, slope } from '../world/terrain';
import { ink, SUN_GLSL } from './air';
import { MEADOW } from './ground';
import { blow } from './wind';

const SIDE = 13;
const DENSITY = 9;

export interface Meadow {
  /** Metres at which the last blade is seen. */
  reach: number;
  /** Share of the blades that are drawn. */
  thick: number;
}

/**
 * A clump: seven blades and, for the ones that flower, a head on a stalk. `uv.y` is how
 * high along the blade, `uv.x` is 1 in the parts of the flower.
 */
function clump(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let blade = 0; blade < 7; blade++) {
    const turn = blade * 2.4;
    const out = 0.03 + (blade % 4) * 0.055;
    const height = 0.24 + ((blade * 5) % 7) * 0.036;
    const lean = 0.07 + ((blade * 3) % 5) * 0.04;
    const [dx, dz] = [Math.cos(turn), Math.sin(turn)];
    const first = positions.length / 3;
    for (let level = 0; level < 4; level++) {
      const t = level / 3;
      const width = 0.0165 * (1 - t * t * 0.8);
      const reach = out + lean * t * t;
      for (const s of level === 3 ? [0] : [-1, 1]) {
        positions.push(
          dx * reach - dz * width * s,
          height * t * (1 - 0.14 * t),
          dz * reach + dx * width * s,
        );
        uv.push(0, t);
      }
    }
    index.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
    index.push(first + 2, first + 3, first + 4, first + 3, first + 5, first + 4);
    index.push(first + 4, first + 5, first + 6);
  }
  for (const [x, z, h] of [
    [0.05, 0.02, 0.4],
    [-0.09, 0.07, 0.33],
    [0.02, -0.1, 0.36],
  ] as const) {
    const first = positions.length / 3;
    const r = 0.022;
    positions.push(x - r, h, z, x + r, h, z, x, h + 0.016, z - r, x, h + 0.016, z + r);
    positions.push(x, h - 0.02, z);
    uv.push(1, 1, 1, 1, 1, 1, 1, 1, 1, 0.8);
    index.push(first, first + 2, first + 1, first, first + 1, first + 3);
    index.push(first, first + 3, first + 4, first + 1, first + 2, first + 4);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      positions.map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

interface Cell {
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry>;
  x: number;
  z: number;
  count: number;
}

/** Grass only round the eye: it is sown ahead and forgotten behind. */
export class Grass {
  readonly group = new THREE.Group();
  private readonly cells = new Map<string, Cell | null>();
  private readonly blade = clump();
  private readonly material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  private readonly reach = { value: 48 };
  private thick = 1;

  constructor(
    private readonly field: Heightfield,
    noise: THREE.Texture,
  ) {
    blow(
      this.material,
      noise,
      'grass',
      /* glsl */ `{
        float up = uv.y, flower = uv.x;
        float kind = aLook.y;
        float gone = distance(aRoot.xz, cameraPosition.xz);
        // It shrinks before it ends, so no edge is seen, and the far blades are wider.
        float whole = 1.0 - smoothstep(uReach * 0.55, uReach * 0.97, gone);
        float size = aLook.x * whole;
        float tall = kind > 0.5 && kind < 1.5 ? 1.45 : 1.0;
        transformed *= vec3(size, size * tall, size);
        transformed.xz *= 1.0 + smoothstep(12.0, 45.0, gone) * 0.9;
        if (flower > 0.5 && kind < 1.5) transformed = vec3(0.0);
        float s = sin(aRoot.w), c = cos(aRoot.w);
        transformed.xz = mat2(c, s, -s, c) * transformed.xz;
        vec3 root = aRoot.xyz;
        vec3 push = breeze(root + transformed, root, 0.17 * up * up * tall, 0.013 * up);
        // Whoever walks through lays it aside.
        vec2 away = root.xz + transformed.xz - uWalker.xz;
        float near = length(away);
        float press = (1.0 - smoothstep(0.12, 0.72, near)) * step(abs(root.y - uWalker.y), 1.2);
        push.xz += away / max(near, 0.05) * press * 0.24 * up;
        push.y -= press * 0.17 * up * up;
        transformed += push;
        transformed += root;
        vec3 foot = meadow(root.xz, aLook.w);
        float patchy = texture2D(uNoise, root.xz * 0.06).r;
        vec3 tip = foot * 1.5 + vec3(0.05, 0.046, 0.012) * (0.3 + patchy * 1.7);
        if (kind > 0.5 && kind < 1.5) tip = mix(tip, ${ink('#b39c62')}, 0.72);
        vTint = mix(foot * 0.62, tip, smoothstep(0.0, 1.0, up));
        if (flower > 0.5) {
          float hue = fract(aRoot.w * 3.7);
          vTint = hue < 0.45 ? ${ink('#ece4cf')} : hue < 0.75 ? ${ink('#c9a7c4')} : ${ink('#e2bd57')};
        }
        vUpward = up;
      }`,
      (shader) => {
        Object.assign(shader.uniforms, { uReach: this.reach });
        shader.vertexShader = shader.vertexShader.replace(
          'vec3 breeze(',
          `attribute vec4 aRoot;\nattribute vec4 aLook;\nuniform vec3 uWalker;\nuniform float uReach;
          varying vec3 vTint;\nvarying float vUpward;\n${MEADOW}\nvec3 breeze(`,
        );
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            '#include <common>\nvarying vec3 vTint;\nvarying float vUpward;',
          )
          .replace('#include <map_fragment>', 'diffuseColor.rgb = vTint;')
          .replace(
            '#include <normal_fragment_begin>',
            'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;',
          )
          // Against the sun a blade shines through.
          .replace(
            '#include <emissivemap_fragment>',
            /* glsl */ `#include <emissivemap_fragment>
            {
              vec3 look = normalize(vAirWorld - cameraPosition);
              float against = pow(max(dot(look, ${SUN_GLSL}), 0.0), 3.0);
              totalEmissiveRadiance += vTint * vUpward * (0.05 + against * 0.85);
            }`,
          );
      },
    );
  }

  set({ reach, thick }: Meadow) {
    this.reach.value = reach;
    this.thick = thick;
  }

  /** Sows what is missing, nearest first, for at most `budget` milliseconds. */
  update(eye: THREE.Vector3, budget: number) {
    const reach = this.reach.value;
    const wanted: [string, number, number, number][] = [];
    const from = (v: number) => Math.floor((v - reach) / SIDE);
    const to = (v: number) => Math.floor((v + reach) / SIDE);
    for (let i = from(eye.x); i <= to(eye.x); i++)
      for (let j = from(eye.z); j <= to(eye.z); j++) {
        const id = `${i},${j}`;
        const [x, z] = [(i + 0.5) * SIDE, (j + 0.5) * SIDE];
        if (Math.max(Math.abs(x), Math.abs(z)) > REACH - SIDE / 2) continue;
        const gone = Math.hypot(x - eye.x, z - eye.z);
        if (!this.cells.has(id) && gone < reach + SIDE * 0.7) wanted.push([id, i, j, gone]);
      }
    wanted.sort((a, b) => a[3] - b[3]);
    const start = performance.now();
    for (const [id, i, j] of wanted) {
      this.cells.set(id, this.sow(i * SIDE, j * SIDE));
      if (performance.now() - start > budget) break;
    }
    for (const [id, cell] of this.cells) {
      if (!cell) continue;
      const gone = Math.hypot(cell.x - eye.x, cell.z - eye.z);
      if (gone > reach + SIDE * 3) {
        this.group.remove(cell.mesh);
        cell.mesh.geometry.dispose();
        this.cells.delete(id);
        continue;
      }
      const share = this.thick * (1 - 0.62 * Math.min(1, Math.max(0, gone - 14) / 26));
      cell.mesh.geometry.instanceCount = Math.ceil(cell.count * share);
      cell.mesh.visible = gone < reach + SIDE * 0.72;
    }
  }

  private sow(x: number, z: number): Cell | null {
    const tufts = growGrass(x, z, SIDE, DENSITY);
    if (tufts.length === 0) return null;
    const root = new Float32Array(tufts.length * 4);
    const look = new Float32Array(tufts.length * 4);
    let [low, high] = [Infinity, -Infinity];
    const wood = woodland(x + SIDE / 2, z + SIDE / 2);
    tufts.forEach((t, i) => {
      const y = this.field.at(t.x, t.z);
      low = Math.min(low, y);
      high = Math.max(high, y);
      root.set([t.x, y - 0.02, t.z, t.turn], i * 4);
      look.set([t.size, t.kind, slope(t.x, t.z), wood], i * 4);
    });
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = this.blade.index;
    for (const name of ['position', 'normal', 'uv'])
      geometry.setAttribute(name, this.blade.getAttribute(name));
    geometry.setAttribute('aRoot', new THREE.InstancedBufferAttribute(root, 4));
    geometry.setAttribute('aLook', new THREE.InstancedBufferAttribute(look, 4));
    geometry.instanceCount = tufts.length;
    const centre = new THREE.Vector3(x + SIDE / 2, (low + high) / 2, z + SIDE / 2);
    geometry.boundingSphere = new THREE.Sphere(centre, Math.hypot(SIDE * 0.71, high - low) + 0.8);
    const mesh = new THREE.Mesh(geometry, this.material);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    return { mesh, x: centre.x, z: centre.z, count: tufts.length };
  }
}
