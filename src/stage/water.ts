import * as THREE from 'three';
import { LINES } from '../world/heightfield';
import { ground, riverHalf, riverZ, WATER_LEVEL } from '../world/terrain';
import { clock, dawn, HAZE, ink, PALETTE } from './air';

/** The river: a ribbon that follows its bed and knows how deep it is at every point. */
export function makeWater(noise: THREE.Texture): THREE.Mesh {
  const across = 56;
  const positions: number[] = [];
  /** Depth, metres along the river, and across it from -1 to 1. */
  const flow: number[] = [];
  const index: number[] = [];
  let along = 0;
  let [bx, bz] = [LINES[0]!, riverZ(LINES[0]!)];
  LINES.forEach((x, i) => {
    const middle = riverZ(x);
    along += Math.hypot(x - bx, middle - bz);
    [bx, bz] = [x, middle];
    const half = riverHalf(x) + 9;
    for (let j = 0; j <= across; j++) {
      const side = (j / across - 0.5) * 2;
      const z = middle + side * half;
      positions.push(x, WATER_LEVEL, z);
      flow.push(WATER_LEVEL - ground(x, z), along, side * half);
      if (i > 0 && j > 0) {
        const b = i * (across + 1) + j;
        const a = b - across - 1;
        index.push(a - 1, a, b - 1, a, b, b - 1);
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      positions.map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  geometry.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 3));
  geometry.setIndex(index);

  const material = new THREE.MeshStandardMaterial({
    roughness: 0.13,
    metalness: 0,
    transparent: true,
    depthWrite: false,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uNoise: { value: noise }, uTime: clock, uDawn: dawn });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec3 aFlow;\nvarying vec3 vFlow;\nvarying vec3 vWorld;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvFlow = aFlow; vWorld = position;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        uniform sampler2D uNoise;
        uniform float uTime, uDawn;
        varying vec3 vFlow, vWorld;
        ${HAZE}
        vec2 ripple(vec2 p) {
          float here = texture2D(uNoise, p).r;
          return vec2(here - texture2D(uNoise, p + vec2(0.012, 0.0)).r,
                      here - texture2D(uNoise, p + vec2(0.0, 0.012)).r);
        }`,
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        // Seen along the current, which runs faster in the middle than by the banks.
        float depth = vFlow.x;
        vec2 run = vFlow.yz;
        float swift = 0.55 + 0.45 * smoothstep(0.1, 1.6, depth);
        float deep = smoothstep(0.05, 1.9, depth);
        diffuseColor.rgb = mix(${ink('#6f7a58', 0.9)}, ${ink(PALETTE.water, 0.42)}, deep);
        float churn = texture2D(uNoise, run * vec2(0.09, 0.2) - vec2(uTime * 0.055 * swift, 0.0)).g;
        float lace = texture2D(uNoise, run * vec2(0.26, 0.55) - vec2(uTime * 0.12 * swift, 0.0)).b;
        float streak = texture2D(uNoise, run * vec2(0.035, 0.42) - vec2(uTime * 0.04, 0.0)).a;
        float foam = (1.0 - smoothstep(0.05, 0.62, depth + (churn - 0.5) * 0.7)) * smoothstep(0.4, 0.62, lace);
        foam += smoothstep(0.63, 0.74, streak) * smoothstep(0.42, 0.66, lace) * 0.42;
        // Round the feet of the bridge.
        foam += (1.0 - smoothstep(0.0, 1.5, abs(vWorld.x - 2.0) - 1.6)) * smoothstep(0.46, 0.64, lace) * 0.22;
        foam = clamp(foam, 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.68, 0.65), foam);
        diffuseColor.a = clamp(mix(0.4, 0.97, smoothstep(0.0, 1.3, depth)) + foam * 0.7, 0.0, 1.0)
                       * smoothstep(-0.03, 0.09, depth);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        vec2 tilt = ripple(run * vec2(0.05, 0.085) - vec2(uTime * 0.02 * swift, 0.0)) * 2.0
                  + ripple(run * vec2(0.17, 0.22) - vec2(uTime * 0.06 * swift, uTime * 0.008)) * 1.25;
        tilt *= 1.0 - 0.75 * smoothstep(25.0, 130.0, distance(vWorld, cameraPosition));
        vec3 surface = normalize(vec3(tilt.x, 1.0, tilt.y));
        normal = normalize(mat3(viewMatrix) * surface);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `{
          vec3 view = normalize(vWorld - cameraPosition);
          vec3 up = reflect(view, surface);
          float fresnel = 0.03 + 0.97 * pow(1.0 - clamp(dot(-view, surface), 0.0, 1.0), 4.2);
          vec3 sky = mix(hazeColor(up, uDawn), ${ink(PALETTE.skyTop, 1.1)}, smoothstep(0.03, 0.45, up.y));
          // The wooded banks darken whatever comes back at a low angle.
          sky = mix(${ink('#26302a')}, sky, smoothstep(0.03, 0.22, up.y + tilt.x * 0.25));
          totalEmissiveRadiance += sky * fresnel * 0.9 * (1.0 - foam);
          diffuseColor.rgb *= 1.0 - fresnel;
          diffuseColor.a = max(diffuseColor.a, fresnel * smoothstep(-0.03, 0.09, depth));
        }`,
      );
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.renderOrder = 2;
  return mesh;
}
