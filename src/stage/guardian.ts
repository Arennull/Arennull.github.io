import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ALPHABET, ATLAS, carveAtlas } from '../engine/letters';
import type { Session } from '../game/session';
import { sentinelAct, sentinelGlow } from '../world/acting';
import { clock, ink, PALETTE } from './air';
import { made } from './kinds';
import { Body, type Repertoire } from './people';

const MARKS = [
  'Head',
  'spine_03',
  'spine_01',
  'pelvis',
  'lowerarm_l',
  'lowerarm_r',
  'hand_r',
  'calf_l',
  'calf_r',
  'upperarm_l',
  'upperarm_r',
] as const;

/** He was carved for a door, not for a man. */
const TALL = 1.3;

/** Orthavel: plates of stone round a stem of letters. Without them there is nothing. */
export class Guardian {
  readonly body: Body;
  private readonly glow = { value: 0 };
  private readonly gone = { value: 0 };
  private readonly anger = { value: 0 };
  private readonly bones: THREE.Object3D[];
  /** Where each part of him is, for the letters that leave him. */
  readonly marks: THREE.Vector3[];

  constructor(file: GLTF, repertoire: Repertoire, noise: THREE.Texture) {
    this.body = new Body(file, repertoire);
    this.body.root.scale.setScalar(TALL);
    this.bones = MARKS.map((name) => this.body.bone(name));
    this.marks = MARKS.map(() => new THREE.Vector3());
    const letters = new THREE.CanvasTexture(carveAtlas(64));
    file.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const source = o.material as THREE.MeshStandardMaterial;
      o.material = this.dress(source, letters, noise);
      if (source.name === 'sentinel_heart') o.castShadow = false;
    });
  }

  private dress(source: THREE.MeshStandardMaterial, letters: THREE.Texture, noise: THREE.Texture) {
    const kind = source.name;
    const material = made(source.clone(), kind === 'sentinel_stone' ? 'people' : 'glow');
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        uTime: clock,
        uGlow: this.glow,
        uGone: this.gone,
        uAnger: this.anger,
        tLetters: { value: letters },
        uNoise: { value: noise },
      });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vOwn;\nvarying vec2 vRun;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>\nvOwn = position;\nvRun = ${kind === 'sentinel_heart' ? 'vec2(0.0)' : 'uv'};`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          /* glsl */ `#include <common>
          uniform float uTime, uGlow, uGone, uAnger;
          uniform sampler2D tLetters, uNoise;
          varying vec3 vOwn;
          varying vec2 vRun;
          vec3 runeInk() { return mix(${ink(PALETTE.rune)}, vec3(1.0, 0.16, 0.07), uAnger); }`,
        )
        .replace(
          '#include <map_fragment>',
          /* glsl */ `#include <map_fragment>
          float crumb = texture2D(uNoise, vOwn.xy * 1.3 + vOwn.z * 0.7).r * 0.6
                      + texture2D(uNoise, vOwn.zy * 3.7).g * 0.4;
          float left = smoothstep(0.25, 0.75, crumb) - uGone * 1.15;
          if (left < 0.0) discard;`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          /* glsl */ `#include <emissivemap_fragment>
          totalEmissiveRadiance += runeInk() * 5.0 * (1.0 - smoothstep(0.0, 0.07, left)) * step(0.01, uGone);
          ${
            kind === 'sentinel_core'
              ? /* glsl */ `
          vec2 run = vec2(vRun.x * 2.0, vRun.y - uTime * (0.25 + uGlow * 0.5));
          vec2 cell = floor(run), in1 = fract(run);
          float pick = floor(fract(sin(dot(cell, vec2(12.9, 78.2))) * 43758.5) * ${ALPHABET.length}.0);
          vec2 uv = (vec2(mod(pick, ${ATLAS.columns}.0), floor(pick / ${ATLAS.columns}.0)) + in1) / vec2(${ATLAS.columns}.0, ${ATLAS.rows}.0);
          float sign1 = texture2D(tLetters, vec2(uv.x, 1.0 - uv.y), -1.0).r;
          totalEmissiveRadiance += runeInk() * (sign1 * 3.4 + 0.12) * uGlow;`
              : kind === 'sentinel_heart'
                ? /* glsl */ `
          totalEmissiveRadiance += runeInk() * (0.4 + 3.6 * uGlow) * (0.8 + 0.2 * sin(uTime * (1.6 + uAnger * 6.0)));`
                : /* glsl */ `
          // Cold light that escapes between the plates.
          float seam = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 4.0);
          totalEmissiveRadiance += runeInk() * seam * uGlow * 0.16;
          diffuseColor.rgb *= 0.92;`
          }`,
        );
    };
    material.customProgramCacheKey = () => kind;
    return material;
  }

  update(
    game: Session,
    at: { x: number; y: number; z: number; yaw: number },
    time: number,
    dt: number,
  ) {
    const { duel, story, settled } = game;
    const fallen = duel?.foe.mood === 'fallen' ? duel.foe.time : null;
    const gone = story.sentinel === 'broken' ? (fallen ?? Infinity) : 0;
    this.body.root.visible = gone < 2.4;
    if (!this.body.root.visible) return;
    this.gone.value = Math.min(1, Math.max(0, gone - 0.25) / 1.7);
    const ease = 1 - Math.exp(-6 * dt);
    this.glow.value += (sentinelGlow(game) - this.glow.value) * ease;
    const angry = duel?.foe.mood === 'windup' || duel?.foe.mood === 'strike' ? 1 : 0;
    this.anger.value += (angry - this.anger.value) * ease;
    this.body.put(at.x, at.y, at.z, at.yaw);
    this.body.pose(sentinelAct(game, time), settled === Infinity ? 10 : dt);
    this.body.root.updateMatrixWorld(true);
    this.bones.forEach((bone, i) => bone.getWorldPosition(this.marks[i]!));
  }

  get shining(): number {
    return this.body.root.visible ? this.glow.value * (1 - this.gone.value) : 0;
  }
}
