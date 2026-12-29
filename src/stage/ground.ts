import * as THREE from 'three';
import { STRUCTURES, woodland } from '../world/level';
import { LINES, type Heightfield } from '../world/heightfield';
import { layered, roadDistance, RUINS, smoothstep, VILLAGE } from '../world/terrain';
import { ink } from './air';
import { kind as kindOf, made } from './kinds';
import { pixels } from './pixels';

/**
 * The tint of the meadow at a place. The ground and the foot of every blade of grass use
 * the same one, and that is why the grass grows out of it.
 */
export const MEADOW = /* glsl */ `
vec3 meadow(vec2 p, float wood) {
  float big = texture2D(uNoise, p * 0.0043).r;
  float mid = texture2D(uNoise, p * 0.029).g;
  float low = texture2D(uNoise, p * 0.011 + 0.37).b;
  vec3 c = mix(${ink('#3b402c')}, ${ink('#5d5b3b')}, smoothstep(0.36, 0.66, big * 0.55 + mid * 0.45));
  c = mix(c, ${ink('#746747')}, smoothstep(0.5, 0.72, low) * 0.7);
  return mix(c, ${ink('#2c2f22')}, wood * 0.7);
}`;

/** Four kinds of ground, with their relief in the alpha channel. */
export interface GroundMaps {
  grass: THREE.Texture;
  earth: THREE.Texture;
  rock: THREE.Texture;
  litter: THREE.Texture;
}
/** What each picture is on average, so that the palette rules over it. */
type Means = Record<keyof GroundMaps, THREE.Color>;

export async function loadGround(url: string): Promise<{ maps: GroundMaps; means: Means }> {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`${url}: ${answer.status}`);
  const picture = await answer.blob();
  const half = 768;
  const corner = async (x: number, y: number) => {
    const bitmap = await createImageBitmap(picture, x * half, y * half, half, half, {
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none',
    });
    const map = new THREE.Texture(bitmap);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.flipY = false;
    map.anisotropy = 8;
    map.needsUpdate = true;
    return { map, mean: average(bitmap) };
  };
  const [grass, earth, rock, litter] = await Promise.all([
    corner(0, 0),
    corner(1, 0),
    corner(0, 1),
    corner(1, 1),
  ]);
  return {
    maps: { grass: grass.map, earth: earth.map, rock: rock.map, litter: litter.map },
    means: { grass: grass.mean, earth: earth.mean, rock: rock.mean, litter: litter.mean },
  };
}

function average(bitmap: ImageBitmap): THREE.Color {
  const data = pixels(bitmap, 16);
  const [sum, one] = [new THREE.Color(0, 0, 0), new THREE.Color()];
  for (let i = 0; i < data.length; i += 4)
    sum.add(one.setRGB(data[i]! / 255, data[i + 1]! / 255, data[i + 2]! / 255, 'srgb'));
  return sum.multiplyScalar(4 / data.length);
}

/** How trodden the ground is, beyond the roads: doors, the market, the ruins. */
function trodden(x: number, z: number): number {
  let worn = 0;
  for (const s of STRUCTURES) {
    if (s.model === 'fence' || s.model === 'bridge' || s.model === 'ruins') continue;
    const wide = s.model.startsWith('house') || s.model === 'workshop' ? 7.4 : 3;
    worn = Math.max(worn, 1 - smoothstep(wide * 0.55, wide, Math.hypot(x - s.x, z - s.z)));
  }
  const square = 1 - smoothstep(4, 13, Math.hypot(x - VILLAGE[0], z - VILLAGE[1]));
  const court = 1 - smoothstep(9, 14, Math.hypot(x - RUINS[0], z - RUINS[1]));
  return Math.max(worn * 0.8, square * 0.75, court * 0.7);
}

export function makeGround(
  field: Heightfield,
  noise: THREE.Texture,
  { maps, means }: Awaited<ReturnType<typeof loadGround>>,
): THREE.Group {
  const { side } = field;
  const positions = new Float32Array(side * side * 3);
  // Distance to the road, how trodden, how wooded.
  const kind = new Float32Array(side * side * 3);
  for (let row = 0; row < side; row++)
    for (let col = 0; col < side; col++) {
      const i = row * side + col;
      const [x, z] = [LINES[col]!, LINES[row]!];
      positions.set([x, field.heights[i]!, z], i * 3);
      const near = Math.max(Math.abs(x), Math.abs(z)) < 150;
      const far = layered(x * 0.012 + 3, z * 0.012, 3, (n) => n);
      kind.set(
        near
          ? [
              Math.min(roadDistance(x, z), 12),
              trodden(x, z),
              Math.max(woodland(x, z), smoothstep(110, 140, Math.hypot(x, z)) * far),
            ]
          : [12, 0, smoothstep(0.42, 0.6, far)],
        i * 3,
      );
    }
  const index = field.indices();
  const whole = new THREE.BufferGeometry();
  whole.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  whole.setIndex(new THREE.BufferAttribute(index, 1));
  whole.computeVertexNormals();
  whole.setAttribute('aKind', new THREE.BufferAttribute(kind, 3));

  const material = made(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), {
    glsl: `gKind.x > 0.45 ? ${kindOf('turf')} : gKind.z > 0.5 ? ${kindOf('rock')} : ${kindOf('earth')}`,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uNoise: { value: noise },
      tGrass: { value: maps.grass },
      tEarth: { value: maps.earth },
      tRock: { value: maps.rock },
      tLitter: { value: maps.litter },
      mGrass: { value: means.grass },
      mEarth: { value: means.earth },
      mRock: { value: means.rock },
      mLitter: { value: means.litter },
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec3 aKind;\nvarying vec3 vKind;\nvarying vec3 vWorld;\nvarying vec3 vUp;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvKind = aKind; vWorld = position; vUp = normal;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        uniform sampler2D uNoise, tGrass, tEarth, tRock, tLitter;
        uniform vec3 mGrass, mEarth, mRock, mLitter;
        varying vec3 vKind, vWorld, vUp;
        ${MEADOW}
        // The same picture twice, turned and at another size, so that it never seems to repeat.
        vec4 broken(sampler2D map, vec2 p, float size) {
          vec4 a = texture2D(map, p * size);
          vec4 b = texture2D(map, vec2(p.x * 0.79 - p.y * 0.61, p.x * 0.61 + p.y * 0.79) * size * 0.43 + 0.31);
          return mix(a, b, smoothstep(0.38, 0.62, texture2D(uNoise, p * 0.043).a));
        }
        vec4 gKind;   // How much there is of grass, earth, rock and litter.
        float gRelief;`,
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        vec2 p = vWorld.xz;
        float steep = length(vUp.xz) / max(vUp.y, 0.05);
        vec4 mid = texture2D(uNoise, p * 0.031);
        vec4 fine = texture2D(uNoise, p * 0.17);
        vec4 grass = broken(tGrass, p, 0.36);
        vec4 earth = broken(tEarth, p, 0.33);
        vec4 litter = broken(tLitter, p, 0.4);
        // Beds of stone, folded, with cracks across; the pebbles only show up close.
        float side = abs(vUp.x) > abs(vUp.z) ? vWorld.z : vWorld.x;
        float fold = (mid.r - 0.5) * 4.0 + side * 0.12;
        float beds = texture2D(uNoise, vec2(side * 0.006, (vWorld.y + fold) * 0.045)).r;
        float thin = texture2D(uNoise, vec2(side * 0.021 + 0.4, (vWorld.y + fold) * 0.17)).g;
        float crack = texture2D(uNoise, vec2(side * 0.09, vWorld.y * 0.016 + 0.2)).b;
        float cliff = clamp(0.62 + (beds - 0.5) * 1.5 + (thin - 0.5) * 0.9 + (crack - 0.5) * 0.9, 0.12, 1.3);
        vec4 pebble = broken(tRock, p, 0.3);
        float close = (1.0 - smoothstep(14.0, 50.0, distance(vWorld, cameraPosition))) * smoothstep(0.62, 0.85, vUp.y);
        vec4 rock = mix(vec4(mRock * cliff, clamp(cliff * 0.75, 0.0, 1.0)), pebble, close * 0.75);

        float road = vKind.x + (mid.g - 0.5) * 1.4 + (fine.a - 0.5) * 0.9;
        float path = max(1.0 - smoothstep(0.9, 2.3, road), vKind.y * smoothstep(0.35, 0.6, mid.b + fine.r * 0.3));
        float stony = max(smoothstep(0.6, 1.02, steep + (mid.r - 0.5) * 0.45),
                          smoothstep(40.0, 74.0, vWorld.y + (mid.g - 0.5) * 46.0) * 0.9);
        float woods = vKind.z * smoothstep(0.3, 0.62, fine.b * 0.5 + mid.a * 0.5) * 0.85;
        float shore = 1.0 - smoothstep(0.3, 1.5, vWorld.y + (fine.g - 0.5) * 0.7);
        // What stands taller wins, so the borders are pebbles and blades and not a smear.
        vec4 want = vec4(1.0, max(path, shore) * 2.4, stony * 2.6, woods * 1.7);
        want *= vec4(0.35 + grass.a, 0.35 + earth.a, 0.35 + rock.a, 0.35 + litter.a);
        float top = max(max(want.x, want.y), max(want.z, want.w)) - 0.32;
        gKind = max(want - top, 0.0);
        gKind /= dot(gKind, vec4(1.0));

        vec3 green = meadow(p, vKind.z) * grass.rgb / mGrass;
        vec3 brown = mix(${ink('#4a3e34')}, ${ink('#5e5144')}, mid.r) * earth.rgb / mEarth;
        brown = mix(brown, brown * vec3(0.5, 0.52, 0.55), shore);
        vec3 grey = mix(${ink('#4b4d4a')}, ${ink('#65625a')}, mid.b) * rock.rgb / mRock;
        // Moss where the stone lies flat, and far woods as a darker cloth on the slopes.
        grey = mix(grey, ${ink('#3c422c')} * rock.a * 1.7, smoothstep(0.62, 0.86, vUp.y) * 0.55 * (1.0 - smoothstep(30.0, 60.0, vWorld.y)));
        vec3 leaves = ${ink('#46372a')} * litter.rgb / mLitter;
        diffuseColor.rgb = green * gKind.x + brown * gKind.y + grey * gKind.z + leaves * gKind.w;
        gRelief = dot(gKind, vec4(grass.a, earth.a, rock.a, litter.a));
        float far = smoothstep(105.0, 150.0, max(abs(p.x), abs(p.y)));
        diffuseColor.rgb = mix(diffuseColor.rgb, ${ink('#1f2723')} * (0.7 + fine.g * 0.6), far * vKind.z * (1.0 - stony) * 0.9);
        diffuseColor.rgb *= 0.72 + gRelief * 0.5;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor = mix(0.97, 0.5, (1.0 - smoothstep(0.05, 0.9, vWorld.y)) * 0.8 + gKind.y * 0.16);',
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `{
          // The relief of the picture, turned into slopes by how fast it changes on screen.
          vec3 dx = dFdx(vWorld), dy = dFdy(vWorld);
          float bump = gRelief * 0.026 * (1.0 - smoothstep(12.0, 45.0, distance(vWorld, cameraPosition)));
          vec3 up = normalize(vUp);
          vec3 r1 = cross(dy, up), r2 = cross(up, dx);
          float det = dot(dx, r1);
          vec3 slope = sign(det) * (dFdx(bump) * r1 + dFdy(bump) * r2);
          vec3 bent = normalize(abs(det) * up - slope);
          bent = normalize(bent + vec3(mid.b - 0.5, 0.0, mid.a - 0.5) * 0.3);
          normal = normalize(mat3(viewMatrix) * bent);
        }`,
      );
  };

  // In tiles that share their vertices, so what is behind is not drawn.
  const group = new THREE.Group();
  const cells = side - 1;
  const step = Math.ceil(cells / 9);
  const v = new THREE.Vector3();
  for (let r0 = 0; r0 < cells; r0 += step)
    for (let c0 = 0; c0 < cells; c0 += step) {
      const [r1, c1] = [Math.min(cells, r0 + step), Math.min(cells, c0 + step)];
      const part = new Uint32Array((r1 - r0) * (c1 - c0) * 6);
      let o = 0;
      for (let row = r0; row < r1; row++) {
        part.set(index.subarray((row * cells + c0) * 6, (row * cells + c1) * 6), o);
        o += (c1 - c0) * 6;
      }
      const box = new THREE.Box3();
      for (const i of part) box.expandByPoint(v.fromArray(positions, i * 3));
      const tile = new THREE.BufferGeometry();
      for (const name of ['position', 'normal', 'aKind'])
        tile.setAttribute(name, whole.getAttribute(name));
      tile.setIndex(new THREE.BufferAttribute(part, 1));
      tile.boundingBox = box;
      tile.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      const mesh = new THREE.Mesh(tile, material);
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  return group;
}
