import * as THREE from 'three';
import { clock } from './air';

/** Where the traveller is, for what bends when they pass. */
export const walker = { value: new THREE.Vector3(0, -99, 0) };

/**
 * Pushes in world space and turns the push back to the space of each plant, so light and
 * shadow follow it. `basis` is the turn and size of the plant, `root` where it grows.
 */
const WIND = /* glsl */ `
uniform float uTime;
uniform sampler2D uNoise;
vec3 breeze(vec3 world, vec3 root, float bend, float flutter) {
  float gust = texture2D(uNoise, world.xz * 0.011 - vec2(uTime * 0.034, uTime * 0.012)).r;
  float wave = sin(uTime * 1.6 + root.x * 0.31 + root.z * 0.23) * 0.5 + 0.5;
  vec3 push = vec3(1.0, 0.0, 0.35) * bend * (gust * 1.7 - 0.45 + wave * 0.32);
  push += vec3(sin(uTime * 5.3 + world.y * 3.1 + world.z * 2.0), sin(uTime * 4.1 + world.x * 3.7),
               sin(uTime * 4.7 + world.x * 2.3 + world.y * 1.9)) * flutter * (0.35 + gust);
  return push;
}`;

type Shader = THREE.WebGLProgramParametersWithUniforms;

/** Adds the wind to a material. `body` moves `transformed`; `more` may touch the rest. */
export function blow(
  material: THREE.Material,
  noise: THREE.Texture,
  key: string,
  body: string,
  more?: (shader: Shader) => void,
) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime: clock, uNoise: { value: noise }, uWalker: walker });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${WIND}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${body}`);
    more?.(shader);
  };
  material.customProgramCacheKey = () => key;
}

/** For plants drawn as instances with a matrix. */
export const swayInstance = (bend: string, flutter: string) => /* glsl */ `{
  mat3 basis = mat3(instanceMatrix);
  vec3 root = instanceMatrix[3].xyz;
  vec3 push = breeze(basis * transformed + root, root, ${bend}, ${flutter});
  transformed += transpose(basis) * push / dot(basis[0], basis[0]);
}`;
