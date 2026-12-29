import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Heightfield } from '../world/heightfield';
import type { Plant, PlantId } from '../world/level';
import { blow, swayInstance } from './wind';
import { solidGeometry } from './models';
import { pixels } from './pixels';
import { growFir, isFir } from './fir';
import { made } from './kinds';
import { reliefNormals, type Surfaces } from './surfaces';

interface Look {
  /** Leaves are grey in the file: the colour is given here. */
  tint: string;
  leaf?: boolean;
  /** How much of the light of the sky gets through. */
  glow?: number;
}
const LOOKS: Record<string, Look> = {
  bark: { tint: '#b9ab97' },
  bark_dead: { tint: '#a39b8e' },
  bark_twisted: { tint: '#a99a86' },
  leaves_oak: { tint: '#464730', leaf: true, glow: 0.04 },
  needles: { tint: '#33372f', leaf: true, glow: 0.02 },
  leaves_twisted: { tint: '#4f482f', leaf: true, glow: 0.04 },
  herbs: { tint: '#3b3c2f', leaf: true, glow: 0.03 },
  flowers: { tint: '#7d7565', leaf: true, glow: 0.03 },
  rocks: { tint: '#5d5e59' },
};
/** Autumn has begun with some trees and not yet with the others. */
const TURNING = ['#ffffff', '#ffffff', '#f4ead0', '#e6d0a8', '#dcc0a0', '#e8eedc'].map(
  (hex) => new THREE.Color(hex),
);
const LOW: ReadonlySet<PlantId> = new Set(['bush', 'bush_flowers', 'fern']);

interface Batch {
  geometry: THREE.BufferGeometry;
  mesh: THREE.InstancedMesh;
}
interface Species {
  plants: { matrix: THREE.Matrix4; at: Plant; tint: THREE.Color }[];
  low: boolean;
  near: Batch[];
  middle: Batch[];
  far: Batch[];
}

export interface Reach {
  /** Metres at which a tree is drawn with everything, and casts a shadow. */
  near: number;
  shadow: number;
  /** Beyond this, bushes and ferns are not drawn. */
  low: number;
}

/** Trees, bushes and stones: whole when near, light when far. */
export class Plants {
  readonly group = new THREE.Group();
  private readonly species: Species[] = [];
  private readonly last = new THREE.Vector3(Infinity, 0, 0);
  private reach: Reach = { near: 34, shadow: 90, low: 80 };

  constructor(
    file: GLTF,
    plants: readonly Plant[],
    field: Heightfield,
    noise: THREE.Texture,
    surfaces: Surfaces,
    bough: THREE.Texture,
  ) {
    file.scene.updateMatrixWorld(true);
    const materials = new Map<string, [THREE.Material, THREE.Material]>();
    const looks = (source: THREE.MeshStandardMaterial) => {
      const known = materials.get(source.name);
      if (known) return known;
      const made = dress(source, noise, surfaces);
      materials.set(source.name, made);
      return made;
    };
    const names = [...new Set(plants.map((p) => p.model))];
    for (const name of names) {
      const mine = plants.filter((p) => p.model === name);
      const batches = (node: string, casts: boolean): Batch[] => {
        const root = isFir(node) ? growFir(node, bough) : file.scene.getObjectByName(node);
        if (!root) throw new Error(`nature.glb: ${node}`);
        const out: Batch[] = [];
        root.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return;
          const source = o.material as THREE.MeshStandardMaterial;
          const geometry = solidGeometry(o as THREE.Mesh);
          if (LOOKS[source.name]?.leaf && !LOW.has(name)) roundNormals(geometry);
          const [material, depth] = looks(source);
          const mesh = new THREE.InstancedMesh(geometry, material, mine.length);
          mesh.customDepthMaterial = depth;
          mesh.castShadow = casts;
          mesh.receiveShadow = true;
          // Everything round the eye is in there: there is nothing to cull.
          mesh.frustumCulled = false;
          mesh.setColorAt(0, TURNING[0]!);
          mesh.count = 0;
          this.group.add(mesh);
          out.push({ geometry, mesh });
        });
        return out;
      };
      const dummy = new THREE.Object3D();
      this.species.push({
        low: LOW.has(name),
        plants: mine.map((at) => {
          const grain = Math.abs(at.x * 7.31 + at.z * 3.17) % 1;
          dummy.position.set(at.x, field.around(at.x, at.z) - 0.07 * at.size, at.z);
          dummy.rotation.set(0, at.turn, 0);
          dummy.scale.setScalar(at.size);
          dummy.updateMatrix();
          const hue = name === 'bush' ? Math.floor(grain * 6) : 0;
          return {
            matrix: dummy.matrix.clone(),
            at,
            tint: TURNING[hue]!.clone().multiplyScalar(0.82 + ((grain * 13) % 1) * 0.36),
          };
        }),
        near: batches(name, true),
        middle: batches(`${name}_far`, !LOW.has(name)),
        far: LOW.has(name) ? [] : batches(`${name}_far`, false),
      });
    }
  }

  set(reach: Reach) {
    this.reach = reach;
    this.last.x = Infinity;
  }

  /** Shares out the plants again when the eye has moved enough. */
  update(eye: THREE.Vector3) {
    if (this.last.distanceToSquared(eye) < 9) return;
    this.last.copy(eye);
    const { near, shadow, low } = this.reach;
    for (const kind of this.species) {
      const count = { near: 0, middle: 0, far: 0 };
      for (const { matrix, at, tint } of kind.plants) {
        const gone = Math.hypot(at.x - eye.x, at.z - eye.z);
        if (kind.low && gone > low) continue;
        const where = gone < near ? 'near' : kind.low || gone < shadow ? 'middle' : 'far';
        for (const { mesh } of kind[where]) {
          mesh.setMatrixAt(count[where], matrix);
          mesh.setColorAt(count[where], tint);
        }
        count[where]++;
      }
      for (const where of ['near', 'middle', 'far'] as const)
        for (const { mesh } of kind[where]) {
          mesh.count = count[where];
          mesh.visible = mesh.count > 0;
          mesh.instanceMatrix.needsUpdate = true;
          mesh.instanceColor!.needsUpdate = true;
        }
    }
  }
}

/** Leaves lit as one round mass and not as hundreds of cards, each to its own side. */
function roundNormals(geometry: THREE.BufferGeometry) {
  geometry.computeBoundingBox();
  const centre = geometry.boundingBox!.getCenter(new THREE.Vector3());
  centre.y -= 0.8;
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const n = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    n.fromBufferAttribute(position, i).sub(centre).normalize();
    n.y += 0.35;
    n.normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
}

/** How light the parts of a picture that are seen are, from 0 to 1. */
function brightness(map: THREE.Texture): number {
  const data = pixels(map.image as ImageBitmap, 64);
  const one = new THREE.Color();
  let [sum, weight] = [0, 0];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3]! < 100) continue;
    one.setRGB(data[i]! / 255, data[i + 1]! / 255, data[i + 2]! / 255, THREE.SRGBColorSpace);
    sum += one.r * 0.21 + one.g * 0.72 + one.b * 0.07;
    weight++;
  }
  return weight ? sum / weight : 1;
}

function dress(
  source: THREE.MeshStandardMaterial,
  noise: THREE.Texture,
  surfaces: Surfaces,
): [THREE.Material, THREE.Material] {
  const look = LOOKS[source.name];
  if (!look) throw new Error(`nature.glb: ${source.name}`);
  const is = look.leaf ? 'leaf' : source.name === 'rocks' ? 'rock' : 'wood';
  const material = new THREE.MeshLambertMaterial({
    map: source.map,
    normalMap: look.leaf ? null : source.normalMap,
    color: look.tint,
    side: look.leaf ? THREE.DoubleSide : THREE.FrontSide,
    alphaTest: look.leaf ? 0.4 : 0,
  });
  made(material, source.name === 'flowers' ? 'people' : is);
  if (source.map) {
    source.map.anisotropy = 4;
    // The pictures of leaves and rocks are as dark as each one came out: that is evened out.
    if (!source.name.startsWith('bark'))
      material.color.multiplyScalar(1 / Math.max(0.08, brightness(source.map)));
  }
  const depth = new THREE.MeshDepthMaterial({
    map: look.leaf ? source.map : null,
    alphaTest: look.leaf ? 0.4 : 0,
    side: THREE.DoubleSide,
  });
  if (source.name.startsWith('bark')) {
    material.map = surfaces.bark.color;
    material.normalMap = surfaces.bark.relief;
    material.normalScale.set(1, -1);
  }
  if (source.name === 'rocks') return [material, depth];
  const trunk = '0.0028 * transformed.y * transformed.y';
  const body = look.leaf
    ? swayInstance(`${trunk} + 0.012 * step(transformed.y, 2.2) * transformed.y`, '0.03')
    : swayInstance(trunk, '0.0');
  blow(material, noise, `plant-${source.name}`, body, (shader) => {
    if (!look.leaf) return reliefNormals(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <normal_fragment_begin>',
        'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;',
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ${(look.glow ?? 0.1).toFixed(2)};`,
      );
  });
  blow(depth, noise, `plant-depth-${look.leaf ? 'leaf' : 'wood'}`, body);
  return [material, depth];
}
