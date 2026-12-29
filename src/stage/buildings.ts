import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLYPHS } from '../../content/world';
import { carvePanel } from '../engine/letters';
import type { RubbingId } from '../game/story';
import { inWorkshop, STRUCTURES, WORKSHOP, type Placed } from '../world/level';
import type { Heightfield } from '../world/heightfield';
import { clock, ink, PALETTE } from './air';
import { made, type Kind } from './kinds';
import { atRest, solidGeometry } from './models';
import { clad, type SurfaceId, type Surfaces, type Wear } from './surfaces';

/** A light that somebody lit. The nearest ones to the eye become real lights. */
export interface Lamp {
  at: THREE.Vector3;
  power: number;
  reach: number;
  color: THREE.Color;
  /** How much it trembles, from 0 to 1. */
  live: number;
}
export type PanelId = RubbingId | 'beacon' | 'stone';
export interface Panel {
  mesh: THREE.Mesh;
  /** How much its letters shine. */
  glow: { value: number };
  /** Its middle, and where it looks, in the world. */
  at: THREE.Vector3;
  front: THREE.Vector3;
}

const CELL = 52;
/** From the foot of the beacon to its fire. */
export const FIRE_HEIGHT = 13.95;
const PANELS: Record<PanelId, readonly string[]> = {
  bridge: ['*', GLYPHS.bridge.glyph, '~'],
  grove: ['*', GLYPHS.grove.glyph, '~'],
  lookout: ['*', GLYPHS.lookout.glyph, '~'],
  beacon: ['*', '~', '*'],
  stone: ['*'],
};
const PANEL_OF: Partial<Record<Placed['model'], PanelId>> = {
  standing_stone_a: 'bridge',
  standing_stone_b: 'grove',
  standing_stone_c: 'lookout',
  beacon: 'beacon',
};

/** The letters of a panel: cut in shade, and full of light when `glow` rises. */
function panelMaterial(id: PanelId, tall: number, glow: { value: number }) {
  const width = 256;
  const picture = new THREE.CanvasTexture(
    carvePanel(PANELS[id], width, Math.min(1024, Math.round(width * tall))),
  );
  picture.flipY = false;
  picture.anisotropy = 8;
  const material = made(
    new THREE.MeshStandardMaterial({ color: '#4b4c46', roughness: 0.95, map: picture }),
    'stone',
  );
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uGlow: glow, uTime: clock });
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uGlow, uTime;\nfloat gCut;')
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        gCut = texture2D(map, vMapUv).r;
        float rim = texture2D(map, vMapUv + vec2(0.012, 0.012 * float(${(1 / tall).toFixed(3)}))).r;
        diffuseColor.rgb *= mix(1.0, 0.22, gCut);
        diffuseColor.rgb += max(rim - gCut, 0.0) * 0.16;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `#include <emissivemap_fragment>
        float beat = 0.82 + 0.18 * sin(uTime * 1.7 - vMapUv.y * 5.0);
        float halo = texture2D(map, vMapUv, 4.0).r;
        totalEmissiveRadiance += ${ink(PALETTE.rune, 2.6)} * uGlow * beat * (gCut + halo * 0.3);`,
      );
  };
  material.customProgramCacheKey = () => 'panel';
  return material;
}

/** Glass with a fire behind it, that is never quite still. */
function glowMaterial(): THREE.Material {
  const material = made(new THREE.MeshBasicMaterial({ color: '#ffffff' }), 'glow');
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = clock;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWorld = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec3 vWorld;')
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        vec3 room = floor(vWorld * 0.55);
        float own = fract(sin(dot(room, vec3(12.9, 78.2, 37.7))) * 43758.5);
        float live = 0.88 + 0.12 * sin(uTime * (2.3 + own * 3.0) + own * 40.0) * sin(uTime * 7.1 + own * 9.0);
        float pane = 0.78 + 0.22 * sin(vWorld.y * 9.0 + own * 6.0) * sin((vWorld.x + vWorld.z) * 8.0);
        diffuseColor.rgb = mix(${ink('#c4551a', 0.8)}, ${ink('#e8923f', 1.5)}, own * 0.6 + 0.2) * live * pane;`,
      );
  };
  return material;
}

export class Buildings {
  readonly group = new THREE.Group();
  readonly lamps: Lamp[] = [];
  readonly panels = {} as Record<PanelId, Panel>;
  /** Mouths of the chimneys. */
  readonly smoke: THREE.Vector3[] = [];
  /** The lost stone, wherever the game says it is. */
  readonly keystone = new THREE.Group();
  readonly hearth: THREE.Vector3;
  readonly fire: THREE.Vector3;

  constructor(file: GLTF, field: Heightfield, surfaces: Surfaces, noise: THREE.Texture) {
    file.scene.updateMatrixWorld(true);
    const materials = new Map<string, THREE.Material>();
    const piles = new Map<string, { name: string; parts: THREE.BufferGeometry[] }>();
    const glow = glowMaterial();
    const parts = new Map<string, { name: string; geometry: THREE.BufferGeometry }[]>();
    const split = (model: string) => {
      const known = parts.get(model);
      if (known) return known;
      const root = file.scene.getObjectByName(model);
      if (!root) throw new Error(`structures.glb: ${model}`);
      const out: { name: string; geometry: THREE.BufferGeometry }[] = [];
      root.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const source = o.material as THREE.MeshStandardMaterial;
        if (!materials.has(source.name))
          materials.set(
            source.name,
            source.name === 'window_glow' ? glow : rested(source, surfaces, noise),
          );
        const geometry = solidGeometry(o as THREE.Mesh, root);
        // Everything of one stuff is joined, and to be joined they must be alike.
        if (!geometry.getAttribute('uv'))
          geometry.setAttribute(
            'uv',
            new THREE.BufferAttribute(
              new Float32Array(geometry.getAttribute('position').count * 2),
              2,
            ),
          );
        out.push({ name: source.name, geometry });
      });
      parts.set(model, out);
      return out;
    };

    const place = new THREE.Matrix4();
    const [turn, one] = [new THREE.Quaternion(), new THREE.Vector3(1, 1, 1)];
    const up = new THREE.Vector3(0, 1, 0);
    for (const at of STRUCTURES) {
      const base = at.y ?? field.at(at.x, at.z);
      place.compose(new THREE.Vector3(at.x, base, at.z), turn.setFromAxisAngle(up, at.turn), one);
      const models = at.model === 'workshop' ? ['workshop', 'workshop_roof'] : [at.model];
      for (const model of models)
        for (const { name, geometry } of split(model)) {
          if (name === 'rune_panel') {
            this.addPanel(PANEL_OF[at.model]!, geometry, place, this.group);
            continue;
          }
          const id = `${name}|${Math.floor(at.x / CELL)}|${Math.floor(at.z / CELL)}`;
          const pile = piles.get(id) ?? { name, parts: [] };
          pile.parts.push(geometry.clone().applyMatrix4(place));
          piles.set(id, pile);
        }
      if (at.model.startsWith('house')) this.settle(split(at.model), place);
    }
    for (const { name, parts: pile } of piles.values()) {
      const mesh = new THREE.Mesh(mergeGeometries(pile), materials.get(name));
      mesh.castShadow = name !== 'window_glow';
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }

    for (const { name, geometry } of split('keystone')) {
      if (name === 'rune_panel')
        this.addPanel('stone', geometry, new THREE.Matrix4(), this.keystone);
      else {
        const mesh = new THREE.Mesh(geometry, materials.get(name));
        mesh.castShadow = mesh.receiveShadow = true;
        this.keystone.add(mesh);
      }
    }

    const floor = field.at(WORKSHOP.x, WORKSHOP.z);
    const inside = (u: number, h: number, v: number) => {
      const { x, z } = inWorkshop(u, v);
      return new THREE.Vector3(x, floor + h, z);
    };
    this.hearth = inside(-3.62, 0.3, 0);
    this.lamps.push(
      { ...lamp(inside(-3.0, 1.05, 0), 15, 9), live: 1 },
      { ...lamp(inside(1.9, 2.3, -0.6), 6.5, 7), live: 0.35 },
      { ...lamp(inside(0, 2.2, 3.9), 6, 8), live: 0.3 },
    );
    const beacon = STRUCTURES.find((s) => s.model === 'beacon')!;
    this.fire = new THREE.Vector3(
      beacon.x,
      field.at(beacon.x, beacon.z) + FIRE_HEIGHT,
      beacon.z + 0.11,
    );
  }

  private addPanel(
    id: PanelId,
    geometry: THREE.BufferGeometry,
    place: THREE.Matrix4,
    into: THREE.Object3D,
  ) {
    const shape = geometry.clone().applyMatrix4(place);
    shape.computeBoundingBox();
    const size = shape.boundingBox!.getSize(new THREE.Vector3());
    const pieces = id === 'beacon' ? 5 : 1;
    const tall = Math.max(1, size.y / pieces / Math.max(0.1, Math.hypot(size.x, size.z)));
    const glow = { value: 0 };
    const mesh = new THREE.Mesh(shape, panelMaterial(id, tall, glow));
    mesh.receiveShadow = true;
    into.add(mesh);
    const front = new THREE.Vector3();
    const normal = shape.getAttribute('normal');
    const n = new THREE.Vector3();
    for (let i = 0; i < normal.count; i++) front.add(n.fromBufferAttribute(normal, i));
    this.panels[id] = {
      mesh,
      glow,
      at: shape.boundingBox!.getCenter(new THREE.Vector3()),
      front: front.normalize(),
    };
  }

  /** Finds in a house where its door shines and where it smokes. */
  private settle(
    parts: readonly { name: string; geometry: THREE.BufferGeometry }[],
    place: THREE.Matrix4,
  ) {
    const [sum, v, n] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    let count = 0;
    let top = -Infinity;
    const crown: THREE.Vector3[] = [];
    for (const { name, geometry } of parts) {
      const position = geometry.getAttribute('position');
      const normal = geometry.getAttribute('normal');
      for (let i = 0; i < position.count; i++) {
        v.fromBufferAttribute(position, i);
        if (name === 'window_glow' && n.fromBufferAttribute(normal, i).z > 0.7 && v.y < 3) {
          sum.add(v);
          count++;
        }
        if (name === 'stone' || name === 'ashlar' || name === 'block') {
          if (v.y > top + 0.4) crown.length = 0;
          if (v.y > top - 0.25) crown.push(v.clone());
          top = Math.max(top, v.y);
        }
      }
    }
    if (count > 0) {
      sum
        .divideScalar(count)
        .add(new THREE.Vector3(0, 0.2, 1.3))
        .applyMatrix4(place);
      this.lamps.push(lamp(sum, 7, 10));
    }
    if (top > 5) {
      const mouth = crown.reduce((a, b) => a.add(b), new THREE.Vector3());
      this.smoke.push(mouth.divideScalar(crown.length).applyMatrix4(place));
    }
  }
}

const lamp = (at: THREE.Vector3, power: number, reach: number): Lamp => ({
  at,
  power,
  reach,
  color: new THREE.Color(PALETTE.fire),
  live: 0.2,
});

/** What each stuff of the file is really made of. The pictures fit about two metres. */
const STUFF: Record<string, [SurfaceId, Wear]> = {
  block: ['block', { scale: 0.8, depth: 1.1, weather: 0.9 }],
  stone: ['wall', { scale: 0.9, depth: 1.2, weather: 0.9 }],
  ashlar: ['wall', { scale: 0.9, depth: 1.2, weather: 0.9 }],
  rocktrim: ['block', { scale: 1.4, depth: 1.1, weather: 0.9 }],
  plaster: ['plaster', { scale: 0.9, depth: 0.8, weather: 0.9 }],
  wood: ['wood', { scale: 1.2, depth: 1, weather: 0.55 }],
  furniture: ['plank', { scale: 0.8, depth: 1, weather: 0.2 }],
  roof: ['slate', { scale: 1.3, depth: 1.2, weather: 0.6 }],
  roof_moss: ['slate', { scale: 1.1, depth: 1.2, weather: 1 }],
  iron: ['iron', { scale: 1, depth: 0.7, metal: 0.55 }],
  iron_orn: ['iron', { scale: 1.4, depth: 0.7, metal: 0.55 }],
};

/** The letters each stuff is written with; what is not here is stone. */
const MADE_OF: Partial<Record<string, Kind>> = {
  wood: 'wood',
  furniture: 'wood',
  paint: 'wood',
  props: 'wood',
  roof: 'roof',
  roof_moss: 'roof',
  vine: 'leaf',
};

function rested(
  source: THREE.MeshStandardMaterial,
  surfaces: Surfaces,
  noise: THREE.Texture,
): THREE.Material {
  const copy = made(source.clone(), MADE_OF[source.name] ?? 'stone');
  copy.vertexColors = true;
  const stuff = STUFF[source.name];
  if (stuff) return clad(copy, surfaces[stuff[0]], noise, stuff[1]);
  copy.map = atRest(source.map);
  copy.normalMap = atRest(source.normalMap);
  copy.roughnessMap = atRest(source.roughnessMap);
  copy.metalnessMap = atRest(source.metalnessMap);
  if (source.name === 'vine') {
    copy.alphaTest = 0.4;
    copy.color.set('#6d6a58');
  }
  return copy;
}
