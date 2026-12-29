import * as THREE from 'three';
import { LINES } from '../world/heightfield';
import { ground, riverHalf, riverZ, WATER_LEVEL } from '../world/terrain';
import { clock } from './air';
import { kind } from './kinds';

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
  geometry.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 3));
  geometry.setIndex(index);

  // It is not painted here: it is black, and the letters do the rest. How much foam there is goes
  // in the alpha, round the number of its kind, so that the lights of the night can fall on it.
  const material = new THREE.ShaderMaterial({
    uniforms: { uNoise: { value: noise }, uTime: clock },
    vertexShader: /* glsl */ `
      attribute vec3 aFlow;
      varying vec3 vFlow, vWorld;
      void main() {
        vFlow = aFlow;
        vWorld = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uNoise;
      uniform float uTime;
      varying vec3 vFlow, vWorld;
      void main() {
        // Seen along the current, which runs faster in the middle than by the banks.
        float depth = vFlow.x;
        vec2 run = vFlow.yz;
        if (depth < 0.0) discard;
        float swift = 0.55 + 0.45 * smoothstep(0.1, 1.6, depth);
        float churn = texture2D(uNoise, run * vec2(0.09, 0.2) - vec2(uTime * 0.055 * swift, 0.0)).g;
        float lace = texture2D(uNoise, run * vec2(0.26, 0.55) - vec2(uTime * 0.12 * swift, 0.0)).b;
        float foam = (1.0 - smoothstep(0.02, 0.4, depth + (churn - 0.5) * 0.6)) * smoothstep(0.42, 0.62, lace);
        // Round the feet of the bridge.
        foam += (1.0 - smoothstep(0.0, 1.5, abs(vWorld.x - 2.0) - 1.6)) * smoothstep(0.46, 0.64, lace) * 0.4;
        gl_FragColor = vec4(vec3(0.0), ${kind('water')} + (clamp(foam, 0.0, 1.0) - 0.5) * 0.8);
      }`,
  });
  return new THREE.Mesh(geometry, material);
}
