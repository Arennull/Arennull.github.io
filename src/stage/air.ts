import * as THREE from 'three';
import { WORKSHOP, WORKSHOP_ROOM } from '../world/level';
import { kind } from './kinds';

/** The light of the valley: a clear night, with the moon over the mountains of the west. */
export const PALETTE = {
  fog: '#23273f',
  skyTop: '#0d0c1a',
  skyLow: '#2f3557',
  moon: '#d5defa',
  above: '#8f9ccc',
  fill: '#9fa6d8',
  below: '#33303f',
  fire: '#ff9440',
  rune: '#a7c9c4',
} as const;
export const MOON_DIR = new THREE.Vector3(-0.56, 0.46, -0.76).normalize();
export const MOON_POWER = 3;
export const AMBIENT = 1.1;
/** From the other side, so that what turns its back on the moon can still be read. */
export const FILL_DIR = new THREE.Vector3(0.5, 0.45, 0.8).normalize();
export const FILL_POWER = 0.9;

const linear = (hex: string, times = 1) => new THREE.Color(hex).multiplyScalar(times);
const vec3 = (r: number, g: number, b: number) =>
  `vec3(${r.toFixed(4)}, ${g.toFixed(4)}, ${b.toFixed(4)})`;
/** A colour written inside a shader. */
export function ink(hex: string, times = 1): string {
  const c = linear(hex, times);
  return vec3(c.r, c.g, c.b);
}
export const MOON_GLSL = vec3(MOON_DIR.x, MOON_DIR.y, MOON_DIR.z);

/** Seconds, for everything that sways or flows. */
export const clock = { value: 0 };
/** From 0 to 1: how much the beacon has changed the night. */
export const dawn = { value: 0 };

/** Colour of the far air by direction: paler towards the moon, and warm once the beacon burns. */
export const HAZE = /* glsl */ `
#ifndef HAZE
#define HAZE
vec3 hazeColor(vec3 dir, float dawn) {
  float s = max(dot(normalize(dir.xz + 1e-4), normalize(${MOON_GLSL}.xz)), 0.0);
  vec3 cool = mix(${ink(PALETTE.fog)}, ${ink('#5a4652')}, dawn * 0.5);
  return mix(cool, ${ink(PALETTE.skyLow)}, s * s * s * 0.7);
}
#endif`;

/**
 * Changes the fog of every material at once: distance, height, and mist that lies on the
 * river. What the fog does not need carries what everything has to know: `fogColor.r` is
 * the dawn, `fogColor.g` the clock.
 */
export function installAir(): void {
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = /* glsl */ `#ifdef USE_FOG
  varying vec3 vAirWorld;
#endif`;
  C.fog_vertex = /* glsl */ `#ifdef USE_FOG
  vAirWorld = transpose(mat3(viewMatrix)) * mvPosition.xyz + cameraPosition;
#endif`;
  C.fog_pars_fragment = /* glsl */ `#ifdef USE_FOG
  uniform vec3 fogColor;
  uniform float fogDensity;
  varying vec3 vAirWorld;
  ${HAZE}
  float airHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float airNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(airHash(i), airHash(i + vec2(1, 0)), f.x),
               mix(airHash(i + vec2(0, 1)), airHash(i + vec2(1, 1)), f.x), f.y);
  }
  float fogAmount(vec3 world) {
    vec3 ray = world - cameraPosition;
    float dist = length(ray);
    const float k = 1.0 / 15.0;
    float a = max(cameraPosition.y, 0.0) * k, b = max(world.y, 0.0) * k;
    float mean = abs(a - b) > 0.001 ? (exp(-a) - exp(-b)) / (b - a) : exp(-a);
    float optical = pow(dist * fogDensity, 1.7) + dist * 0.0036 * mean * (1.0 - 0.5 * fogColor.r);
    float x = world.x;
    float river = 1.0 + 8.0 * sin(x * 0.024 + 0.4) + 2.6 * sin(x * 0.061 + 1.3);
    float across = (world.z - river) / 14.0;
    vec2 drift = vec2(fogColor.g * 0.012, 0.0);
    float wisps = 0.3 + 1.5 * airNoise(world.xz * vec2(0.07, 0.16) - drift) * airNoise(world.xz * 0.23 + 7.0 - drift * 2.0);
    float mist = exp(-across * across) * exp(-max(world.y - 0.25, 0.0) / 1.4) * wisps;
    optical += mist * min(dist, 60.0) * 0.009 * (1.0 - 0.6 * fogColor.r);
    return 1.0 - exp(-optical);
  }
#endif`;
  C.fog_fragment = /* glsl */ `#ifdef USE_FOG
  gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeColor(vAirWorld - cameraPosition, fogColor.r), fogAmount(vAirWorld));
#endif`;

  // Under the roof of the workshop there is hardly any light from the sky.
  const { x, z, turn } = WORKSHOP;
  const [s, c] = [Math.sin(turn), Math.cos(turn)];
  C.aomap_fragment += /* glsl */ `
#ifdef USE_FOG
  {
    vec2 at = vAirWorld.xz - vec2(${x.toFixed(3)}, ${z.toFixed(3)});
    vec2 room = abs(vec2(at.x * ${c.toFixed(5)} - at.y * ${s.toFixed(5)}, at.x * ${s.toFixed(5)} + at.y * ${c.toFixed(5)}));
    vec2 deep = vec2(${(WORKSHOP_ROOM.w / 2).toFixed(2)}, ${(WORKSHOP_ROOM.d / 2).toFixed(2)}) - room;
    float inside = smoothstep(-0.12, 0.9, min(deep.x, deep.y)) * step(vAirWorld.y, 9.6);
    reflectedLight.indirectDiffuse *= mix(vec3(1.0), vec3(0.34, 0.3, 0.27), inside);
  }
#endif`;
}

export function makeSky(noise: THREE.Texture): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uNoise: { value: noise }, uTime: clock, uDawn: dawn },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uNoise;
      uniform float uTime, uDawn;
      varying vec3 vDir;
      ${HAZE}
      float chance(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      void main() {
        vec3 d = normalize(vDir);
        vec3 sky = mix(hazeColor(d, uDawn), ${ink(PALETTE.skyTop)}, smoothstep(0.0, 0.32, d.y));
        vec2 uv = d.xz / (max(d.y, 0.0) + 0.16);
        float cloud = texture2D(uNoise, uv * vec2(0.05, 0.09) + vec2(uTime * 0.0008, 0.0)).r * 0.6
                    + texture2D(uNoise, uv * vec2(0.17, 0.23) - vec2(uTime * 0.0012, 0.1)).g * 0.4;
        float veil = smoothstep(0.5, 0.72, cloud) * smoothstep(0.02, 0.2, d.y);
        float near = max(dot(d, ${MOON_GLSL}), 0.0);
        sky += ${ink(PALETTE.skyLow)} * veil * (0.5 + pow(near, 6.0) * 2.4);
        sky += ${ink(PALETTE.moon)} * pow(near, 60.0) * 0.12;

        // Few stars, and as many small ones as the letters let through.
        vec3 grid = d * 46.0, box = floor(grid);
        float own = chance(box);
        vec3 place = box + 0.3 + 0.4 * vec3(chance(box + 1.0), chance(box + 2.0), chance(box + 3.0));
        float star = 1.0 - smoothstep(0.02, 0.12, length(grid - place));
        star *= step(0.9, own) * (0.3 + 7.0 * (own - 0.9) * (0.75 + 0.25 * sin(uTime * 1.7 + own * 900.0)));
        sky += ${ink(PALETTE.moon, 0.3)} * star * (1.0 - veil * 0.8) * smoothstep(0.04, 0.2, d.y);

        // The moon, with its seas.
        float disc = smoothstep(0.99755, 0.99785, near);
        vec3 side = normalize(cross(${MOON_GLSL}, vec3(0.0, 1.0, 0.0)));
        vec2 face = vec2(dot(d, side), d.y - ${MOON_GLSL}.y) * 7.0;
        float seas = smoothstep(0.4, 0.62, texture2D(uNoise, face * 0.6 + 0.2).r);
        sky = mix(sky, ${ink(PALETTE.moon)} * mix(1.0, 0.34, seas), disc);
        gl_FragColor = vec4(sky, ${kind('sky')});
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), material);
  sky.frustumCulled = false;
  sky.renderOrder = 10;
  return sky;
}

/** Noise that repeats, four channels of it: clouds, gusts, patches and ripples. */
export function makeNoise(size = 256): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  let seed = 1234;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const soft = (t: number) => t * t * (3 - 2 * t);
  for (let channel = 0; channel < 4; channel++) {
    const octaves = [8, 16, 32, 64].map((n) => ({
      n,
      grid: Float32Array.from({ length: n * n }, random),
    }));
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        let [sum, weight, total] = [0, 0.5, 0];
        for (const { n, grid } of octaves) {
          const [fx, fy] = [(x / size) * n, (y / size) * n];
          const [ix, iy] = [Math.floor(fx), Math.floor(fy)];
          const [u, v] = [soft(fx - ix), soft(fy - iy)];
          const at = (i: number, j: number) => grid[(j % n) * n + (i % n)]!;
          const a = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * u;
          const b = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * u;
          sum += (a + (b - a) * v) * weight;
          total += weight;
          weight *= 0.55;
        }
        data[(y * size + x) * 4 + channel] = Math.round((sum / total) * 255);
      }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
