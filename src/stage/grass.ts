import * as THREE from 'three';
import type { Heightfield } from '../world/heightfield';
import { growGrass, woodland } from '../world/level';
import { REACH, slope } from '../world/terrain';
import { ink, MOON_GLSL } from './air';
import { MEADOW } from './ground';
import { kind, made } from './kinds';
import { blow } from './wind';

const SIDE = 13;
const DENSITY = 9;
const FLOWER = 20;

export interface Meadow {
  /** Metres at which the last blade is seen. */
  reach: number;
  /** Share of the blades that are drawn. */
  thick: number;
}

/**
 * A clump of seven blades. `uv.y` is how high along the blade; `uv.x` says which of them it is
 * and, a quarter each, whether it is its left, its middle or its right. The blade has no width
 * here: it is given one on the screen. From `FLOWER` on, `uv` is the square of a flower.
 */
function clump(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let blade = 0; blade < 7; blade++) {
    const turn = blade * 2.4;
    const out = 0.03 + (blade % 4) * 0.055;
    const height = 0.19 + ((blade * 5) % 7) * 0.036;
    const lean = 0.07 + ((blade * 3) % 5) * 0.04;
    const [dx, dz] = [Math.cos(turn), Math.sin(turn)];
    const first = positions.length / 3;
    for (let level = 0; level < 4; level++) {
      const t = level / 3;
      const reach = out + lean * t * t;
      for (const s of level === 3 ? [0] : [-1, 1]) {
        positions.push(dx * reach, height * t * (1 - 0.14 * t), dz * reach);
        uv.push(blade + (s + 1) / 4, t);
      }
    }
    index.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
    index.push(first + 2, first + 3, first + 4, first + 3, first + 5, first + 4);
    index.push(first + 4, first + 5, first + 6);
  }
  const flower = positions.length / 3;
  for (const [x, y] of [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ] as const) {
    positions.push(0, 0.3, 0);
    uv.push(FLOWER + x, y);
  }
  index.push(flower, flower + 1, flower + 2, flower, flower + 2, flower + 3);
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
  private readonly material = made(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), {
    // Far away a blade is thinner than a point: there the meadow is written with letters.
    glsl: `vBlade.x > ${FLOWER}.0 - 0.5 ? ${kind('flower')} : vBlade.z > 30.0 ? ${kind('turf')} : ${kind('blade')}`,
  });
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
        bool flower = uv.x > ${FLOWER}.0 - 0.5;
        float up = flower ? 1.0 : uv.y;
        float kind = aLook.y;
        float gone = distance(aRoot.xz, cameraPosition.xz);
        // It shrinks before it ends, so no edge is seen.
        float whole = 1.0 - smoothstep(uReach * 0.55, uReach * 0.97, gone);
        float size = aLook.x * whole;
        float tall = kind > 0.5 ? 1.45 : 1.0;
        transformed *= vec3(size, size * tall, size);
        if (!flower) {
          // As thick as a stroke of a pen, near or far.
          float turn = floor(uv.x) * 2.4;
          float thick = (0.0011 * gone + 0.0008) * (1.0 - up * up * 0.7) * step(0.01, whole);
          transformed.xz += vec2(-sin(turn), cos(turn)) * (fract(uv.x) * 4.0 - 1.0) * thick;
        }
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
        vec3 tip = foot * 1.25 + vec3(0.03, 0.026, 0.012) * (0.2 + patchy * 1.6);
        if (kind > 0.5) tip = mix(tip, ${ink('#8f7d58')}, 0.75);
        // Each blade with a light of its own, and all of them dark at the foot.
        float own = fract(sin(dot(root.xz, vec2(12.9, 78.2)) + floor(uv.x) * 37.0) * 43758.5);
        vTint = mix(foot * 0.25, tip * (0.45 + own * own * 1.5), smoothstep(0.0, 0.8, up));
        vUpward = up;
        vBlade = vec3(uv, gone);
        if (flower) {
          float grown = step(0.93, fract(root.x * 7.13 + root.z * 3.71)) * step(aLook.w, 0.4) * whole * step(gone, 24.0);
          vec2 at = (vec2(uv.x - ${FLOWER}.0, uv.y) - 0.5) * 0.05 * max(1.0, gone * 0.11) * grown;
          transformed += vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * at.x
                       + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * at.y;
          vTint = ${ink('#dfe6ff', 0.8)};
        }
      }`,
      (shader) => {
        Object.assign(shader.uniforms, { uReach: this.reach });
        shader.vertexShader = shader.vertexShader.replace(
          'vec3 breeze(',
          `attribute vec4 aRoot;\nattribute vec4 aLook;\nuniform vec3 uWalker;\nuniform float uReach;
          varying vec3 vTint;\nvarying vec3 vBlade;\nvarying float vUpward;\n${MEADOW}\nvec3 breeze(`,
        );
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            '#include <common>\nvarying vec3 vTint;\nvarying vec3 vBlade;\nvarying float vUpward;',
          )
          .replace(
            '#include <map_fragment>',
            /* glsl */ `diffuseColor.rgb = vTint;
            if (vBlade.x > ${FLOWER}.0 - 0.5) {
              // An asterisk.
              vec2 q = vec2(vBlade.x - ${FLOWER}.5, vBlade.y - 0.5) * 2.0;
              float turn = mod(atan(q.y, q.x) + 0.5236, 1.0472) - 0.5236;
              if (abs(sin(turn)) * length(q) > 0.17 || length(q) > 1.0) discard;
            }`,
          )
          .replace(
            '#include <normal_fragment_begin>',
            'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;',
          )
          // Against the moon a blade shines through.
          .replace(
            '#include <emissivemap_fragment>',
            /* glsl */ `#include <emissivemap_fragment>
            {
              vec3 look = normalize(vAirWorld - cameraPosition);
              float against = pow(max(dot(look, ${MOON_GLSL}), 0.0), 3.0);
              totalEmissiveRadiance += vTint * vUpward * (0.01 + against * 0.4);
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
