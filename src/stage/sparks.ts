import * as THREE from 'three';
import { ALPHABET, ATLAS, carveAtlas } from '../engine/letters';

export interface Spark {
  at: THREE.Vector3;
  /** Metres per second. */
  go?: readonly [number, number, number];
  life: number;
  size: number;
  /** Metres it grows each second. */
  grow?: number;
  color: THREE.Color;
  alpha?: number;
  /** Which letter it is; without one, a soft round spot. */
  letter?: string;
  /** Share of its speed it loses each second. */
  drag?: number;
  /** Upwards push, in metres per second squared. */
  lift?: number;
  spin?: number;
}

const FLOATS = 16;
// Position, speed, colour, and the rest in this order.
const [LIFE, AGE, SIZE, GROW, ALPHA, DRAG, LIFT] = [9, 10, 11, 12, 13, 14, 15] as const;

/** Little things that fly and die. One draw for all those of a kind. */
export class Sparks {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly data: Float32Array;
  private readonly turn: Float32Array;
  private readonly place: THREE.InstancedBufferAttribute;
  private readonly look: THREE.InstancedBufferAttribute;
  private readonly tint: THREE.InstancedBufferAttribute;
  private alive = 0;

  /** `light` ones add up and shine; the others are smoke and dust. */
  constructor(
    private readonly most: number,
    light: boolean,
  ) {
    this.data = new Float32Array(most * FLOATS);
    this.turn = new Float32Array(most * 3);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
    );
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    const attribute = (size: number) => {
      const made = new THREE.InstancedBufferAttribute(new Float32Array(most * size), size);
      made.setUsage(THREE.DynamicDrawUsage);
      return made;
    };
    [this.place, this.look, this.tint] = [attribute(4), attribute(2), attribute(4)];
    geometry.setAttribute('aPlace', this.place);
    geometry.setAttribute('aLook', this.look);
    geometry.setAttribute('aTint', this.tint);
    geometry.instanceCount = 0;
    const atlas = new THREE.CanvasTexture(carveAtlas(96));
    atlas.generateMipmaps = true;
    atlas.minFilter = THREE.LinearMipmapLinearFilter;
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: light ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { tLetters: { value: atlas } },
      vertexShader: /* glsl */ `
        attribute vec4 aPlace, aTint;
        attribute vec2 aLook;
        varying vec2 vUv;
        varying vec4 vTint;
        varying float vLetter;
        void main() {
          float s = sin(aLook.x), c = cos(aLook.x);
          vec4 eye = viewMatrix * vec4(aPlace.xyz, 1.0);
          eye.xy += mat2(c, s, -s, c) * position.xy * aPlace.w;
          vUv = position.xy;
          vTint = aTint;
          vLetter = aLook.y;
          // What brushes the eye fades away instead of filling the screen.
          vTint.a *= smoothstep(0.3, 1.1, -eye.z);
          gl_Position = projectionMatrix * eye;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tLetters;
        varying vec2 vUv;
        varying vec4 vTint;
        varying float vLetter;
        void main() {
          float r = length(vUv);
          float shape = exp(-r * r * 4.5) - 0.012;
          if (vLetter >= 0.0) {
            vec2 cell = vec2(mod(vLetter, ${ATLAS.columns}.0), floor(vLetter / ${ATLAS.columns}.0));
            vec2 uv = (cell + vec2(vUv.x, -vUv.y) * 0.5 + 0.5) / vec2(${ATLAS.columns}.0, ${ATLAS.rows}.0);
            shape = texture2D(tLetters, vec2(uv.x, 1.0 - uv.y)).r + max(shape, 0.0) * 0.16;
          }
          float a = max(shape, 0.0) * vTint.a;
          if (a < 0.004) discard;
          gl_FragColor = vec4(vTint.rgb, a);
        }`,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = light ? 6 : 5;
  }

  throw(spark: Spark) {
    // When there is no room the oldest gives way.
    const i = this.alive < this.most ? this.alive++ : Math.floor(Math.random() * this.most);
    const { at, go = [0, 0, 0], color } = spark;
    this.data.set(
      [
        at.x,
        at.y,
        at.z,
        ...go,
        color.r,
        color.g,
        color.b,
        spark.life,
        0,
        spark.size,
        spark.grow ?? 0,
        spark.alpha ?? 1,
        spark.drag ?? 0,
        spark.lift ?? 0,
      ],
      i * FLOATS,
    );
    this.turn.set(
      [
        spark.letter ? (Math.random() - 0.5) * 0.5 : Math.random() * 6,
        spark.spin ?? 0,
        spark.letter ? ALPHABET.indexOf(spark.letter) : -1,
      ],
      i * 3,
    );
  }

  update(dt: number) {
    const { data, turn } = this;
    for (let i = 0; i < this.alive;) {
      const at = i * FLOATS;
      data[at + AGE]! += dt;
      if (data[at + AGE]! >= data[at + LIFE]!) {
        this.alive--;
        data.copyWithin(at, this.alive * FLOATS, (this.alive + 1) * FLOATS);
        turn.copyWithin(i * 3, this.alive * 3, (this.alive + 1) * 3);
        continue;
      }
      const slow = Math.exp(-data[at + DRAG]! * dt);
      data[at + 4]! += data[at + LIFT]! * dt;
      for (let k = 0; k < 3; k++) {
        data[at + 3 + k]! *= slow;
        data[at + k]! += data[at + 3 + k]! * dt;
      }
      data[at + SIZE]! += data[at + GROW]! * dt;
      turn[i * 3]! += turn[i * 3 + 1]! * dt;
      const t = data[at + AGE]! / data[at + LIFE]!;
      const seen = Math.min(1, t * 7) * (1 - t) ** 0.8 * data[at + ALPHA]!;
      this.place.setXYZW(i, data[at]!, data[at + 1]!, data[at + 2]!, data[at + SIZE]!);
      this.look.setXY(i, turn[i * 3]!, turn[i * 3 + 2]!);
      this.tint.setXYZW(i, data[at + 6]!, data[at + 7]!, data[at + 8]!, seen);
      i++;
    }
    this.mesh.geometry.instanceCount = this.alive;
    this.mesh.visible = this.alive > 0;
    if (this.alive > 0)
      for (const attribute of [this.place, this.look, this.tint]) {
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, this.alive * attribute.itemSize);
        attribute.needsUpdate = true;
      }
  }

  clear() {
    this.alive = 0;
  }
}
