import * as THREE from 'three';
import { MATERIALS } from '../engine/materials';
import { BEACON, HALF, STRETCHES, WATER_LEVEL } from './terrain';

export const MAX_FIRES = 14;
/** How far the camera sees, in metres. */
export const FAR = 520;

const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Light and time, shared by everything in the valley. */
export function createLight() {
  return {
    uTime: { value: 0 },
    /** 0 while the kingdom is in the dark, 1 once the beacon burns. */
    uHope: { value: 0 },
    uCamera: { value: vec(0, 0, 0) },
    uSunDirection: { value: vec(-0.62, 0.42, -0.66).normalize() },
    /** Each fire: where it is, and how bright. */
    uFires: { value: Array.from({ length: MAX_FIRES }, () => new THREE.Vector4()) },
    /** Radius of the ring of light that spreads from the beacon, negative when there is none. */
    uWave: { value: -1 },
    /** Where the knight stands, and how dark the shadow is under the feet. */
    uFeet: { value: new THREE.Vector4() },
  };
}
export type Light = ReturnType<typeof createLight>;

const ids = MATERIALS.map((m, i) => `const float ${m.toUpperCase()} = ${i}.0;`).join('\n');

const COMMON = /* glsl */ `
precision highp float;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outData;
uniform float uTime;
uniform float uHope;
uniform vec3 uCamera;
uniform vec3 uSunDirection;
uniform vec4 uFires[${MAX_FIRES}];
uniform float uWave;
uniform vec4 uFeet;
${ids}

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

/** Colour of the sky, without stars. The horizon warms up towards the sun. */
vec3 skyColor(vec3 dir) {
  float up = clamp(dir.y, 0.0, 1.0);
  vec3 dusk = mix(vec3(0.20, 0.22, 0.36), vec3(0.045, 0.055, 0.14), pow(up, 0.45));
  vec3 dawn = mix(vec3(0.62, 0.40, 0.36), vec3(0.12, 0.17, 0.38), pow(up, 0.5));
  vec3 color = mix(dusk, dawn, uHope);
  float sun = max(dot(normalize(vec3(dir.x, dir.y * 1.8, dir.z)),
                      normalize(vec3(uSunDirection.x, 0.12, uSunDirection.z))), 0.0);
  color += mix(vec3(0.24, 0.10, 0.10), vec3(0.95, 0.50, 0.18), uHope) * pow(sun, 5.0) * (1.0 - up);
  return color;
}

void emit(vec3 at, vec3 color, float material, float detail) {
  float depth = clamp(length(at - uCamera) / ${FAR.toFixed(1)}, 0.0, 0.998);
  float high = floor(depth * 255.0);
  outColor = vec4(clamp(color, 0.0, 1.0), 1.0);
  outData = vec4(material / 255.0, clamp(detail, 0.0, 0.999), high / 255.0, depth * 255.0 - high);
}

/** Sunlight, firelight and distance, for anything solid. */
vec3 lit(vec3 at, vec3 normal, vec3 albedo) {
  float facing = max(dot(normal, uSunDirection), 0.0);
  vec3 ambient = mix(vec3(0.46, 0.52, 0.78), vec3(0.52, 0.53, 0.66), uHope) * (0.62 + 0.38 * normal.y);
  vec3 sun = mix(vec3(0.62, 0.62, 0.88), vec3(1.45, 1.05, 0.62), uHope) * facing;
  vec3 light = ambient + sun;
  for (int i = 0; i < ${MAX_FIRES}; i++) {
    vec3 to = uFires[i].xyz - at;
    float far = length(to);
    float reach = uFires[i].w / (1.0 + far * far * 0.012);
    light += vec3(1.5, 0.72, 0.26) * reach * (0.35 + 0.65 * max(dot(normal, to / far), 0.0));
  }
  float ring = length(at.xz - vec2(${BEACON[0].toFixed(1)}, ${BEACON[1].toFixed(1)})) - uWave;
  if (uWave > 0.0) light += vec3(2.2, 1.2, 0.45) * exp(-ring * ring * 0.02);
  // Without hope the colours of the kingdom are almost gone.
  float grey = dot(albedo, vec3(0.3, 0.59, 0.11));
  vec3 color = mix(vec3(grey) * vec3(0.85, 0.92, 1.12), albedo, 0.6 + 0.4 * uHope) * light;

  vec3 ray = at - uCamera;
  float far = length(ray);
  float haze = 1.0 - exp(-pow(far * 0.0042, 1.5));
  return mix(color, skyColor(ray / far), haze * 0.92);
}
`;

const material = (
  light: Light,
  vertexShader: string,
  body: string,
  side: THREE.Side = THREE.FrontSide,
) =>
  new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader,
    fragmentShader: COMMON + body,
    uniforms: light,
    side,
    blending: THREE.NoBlending,
  });

const stretches = STRETCHES.map(
  (ends) =>
    `vec4(${ends
      .flat()
      .map((v) => v.toFixed(2))
      .join(', ')})`,
).join(', ');

export const groundMaterial = (light: Light) =>
  material(
    light,
    /* glsl */ `
out vec3 vAt;
out vec3 vNormal;
void main() {
  vAt = position;
  vNormal = normal;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`,
    /* glsl */ `
in vec3 vAt;
in vec3 vNormal;
const vec4 ROADS[${STRETCHES.length}] = vec4[${STRETCHES.length}](${stretches});

float roadDistance(vec2 p) {
  float best = 1e6;
  for (int i = 0; i < ${STRETCHES.length}; i++) {
    vec2 a = ROADS[i].xy;
    vec2 d = ROADS[i].zw - a;
    float t = clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0);
    best = min(best, length(p - a - d * t));
  }
  return best;
}

void main() {
  vec3 normal = normalize(vNormal);
  float patches = noise(vAt.xz * 0.09);
  float detail = noise(vAt.xz * 1.7);
  float tuft = noise(vAt.xz * 0.8 + 40.0);
  float steep = 1.0 - normal.y;
  float material = GRASS;
  vec3 color = mix(vec3(0.20, 0.42, 0.16), vec3(0.52, 0.60, 0.20), patches) * (0.55 + 0.9 * tuft);
  float flower = step(0.965, hash(floor(vAt.xz * 1.6)));
  color = mix(color, vec3(0.95, 0.85, 0.45), flower * step(vAt.y, 14.0) * step(steep, 0.2));

  float wander = (noise(vAt.xz * 0.35) - 0.5) * 1.6;
  if (vAt.y < 0.9 + wander * 0.4) { material = PATH; color = vec3(0.58, 0.52, 0.36); }
  if (roadDistance(vAt.xz) < 1.5 + wander * 0.5) { material = PATH; color = vec3(0.72, 0.58, 0.38); }
  float bare = steep + (vAt.y - 26.0) * 0.006 + wander * 0.05;
  if (bare > 0.26 && vAt.y > 5.0) {
    material = ROCK;
    color = mix(vec3(0.36, 0.35, 0.40), vec3(0.54, 0.50, 0.50), noise(vAt.xz * 0.3 + vAt.y * 0.2));
  }
  if (vAt.y + wander * 7.0 - steep * 34.0 > 38.0) { material = SNOW; color = vec3(0.92, 0.95, 1.0); }
  color *= 1.0 - uFeet.w * (1.0 - smoothstep(0.35, 1.25, length(vAt - uFeet.xyz)));
  emit(vAt, lit(vAt, normal, color), material, detail);
}`,
  );

export const waterMaterial = (light: Light) =>
  material(
    light,
    /* glsl */ `
out vec3 vAt;
void main() {
  vAt = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`,
    /* glsl */ `
in vec3 vAt;
void main() {
  vec2 flow = vAt.xz * vec2(0.55, 0.22) + vec2(0.0, -uTime * 0.55);
  float ripple = noise(flow * 1.7) * 0.6 + noise(flow * 3.9 + 7.0) * 0.4;
  vec3 ray = normalize(vAt - uCamera);
  vec3 normal = normalize(vec3((ripple - 0.5) * 0.5, 1.0, (noise(flow * 2.3 + 31.0) - 0.5) * 0.5));
  vec3 mirrored = reflect(ray, normal);
  float edge = pow(1.0 - max(dot(-ray, normal), 0.0), 2.0);
  vec3 deep = mix(vec3(0.05, 0.12, 0.20), vec3(0.06, 0.26, 0.38), uHope);
  vec3 color = mix(deep, skyColor(mirrored) * 1.25, 0.25 + 0.65 * edge);
  color += step(0.71, ripple) * mix(vec3(0.16, 0.20, 0.28), vec3(0.50, 0.46, 0.34), uHope);
  for (int i = 0; i < ${MAX_FIRES}; i++) {
    vec3 to = normalize(uFires[i].xyz - vAt);
    float far = length(uFires[i].xyz - vAt);
    color += vec3(1.0, 0.5, 0.15) * uFires[i].w * pow(max(dot(mirrored, to), 0.0), 24.0) / (1.0 + far * 0.03);
  }
  emit(vAt, color, WATER, fract(ripple * 2.0 + uTime * 0.1));
}`,
  );

/** Props carry their own colour and material in every vertex. */
export const propMaterial = (light: Light) =>
  material(
    light,
    /* glsl */ `
in vec3 tint;
in float kind;
out vec3 vAt;
out vec3 vTint;
flat out float vKind;
uniform float uTime;
void main() {
  vec4 at = modelMatrix * vec4(position, 1.0);
  vTint = tint;
  #ifdef USE_INSTANCING
    at = instanceMatrix * at;
    // Tree tops give a little to the wind.
    at.x += sin(uTime * 1.3 + at.z * 0.3 + at.x * 0.2) * 0.02 * position.y;
    vTint *= 0.75 + 0.5 * fract(instanceMatrix[3].x * 7.31 + instanceMatrix[3].z * 3.17);
  #endif
  vAt = at.xyz;
  vKind = kind;
  gl_Position = projectionMatrix * viewMatrix * at;
}`,
    /* glsl */ `
in vec3 vAt;
in vec3 vTint;
flat in float vKind;
void main() {
  vec3 normal = normalize(cross(dFdx(vAt), dFdy(vAt)));
  float detail = noise(vec2(vAt.x + vAt.z, vAt.y) * 2.3);
  emit(vAt, lit(vAt, normal, vTint * (0.85 + 0.3 * detail)), vKind, detail);
}`,
    THREE.DoubleSide,
  );

/** What the knight wears: metal shines, cloth keeps its colour in the dark and embers burn. */
export const wornMaterial = (light: Light) =>
  material(
    light,
    /* glsl */ `
in vec3 tint;
in float kind;
out vec3 vAt;
out vec3 vTint;
flat out float vKind;
void main() {
  vec4 at = modelMatrix * vec4(position, 1.0);
  vAt = at.xyz;
  vTint = tint;
  vKind = kind;
  gl_Position = projectionMatrix * viewMatrix * at;
}`,
    /* glsl */ `
in vec3 vAt;
in vec3 vTint;
flat in float vKind;
void main() {
  float detail = noise(vec2(vAt.x + vAt.z, vAt.y) * 9.0);
  if (vKind > EMBER - 0.5) {
    float flicker = 0.86 + 0.14 * sin(uTime * 11.0 + vAt.y * 9.0) * sin(uTime * 4.7 + vAt.x * 5.0);
    emit(vAt, vTint * flicker, EMBER, detail);
    return;
  }
  vec3 normal = normalize(cross(dFdx(vAt), dFdy(vAt)));
  vec3 view = normalize(uCamera - vAt);
  if (dot(normal, view) < 0.0) normal = -normal;
  vec3 color = lit(vAt, normal, vTint) * 0.8 + vTint * 0.2;
  // Edges turn dark, as if inked: it tells an arm from the chest behind it.
  color *= 0.34 + 0.66 * smoothstep(0.08, 0.62, dot(normal, view));
  if (vKind < STEEL + 0.5) {
    // Metal mirrors the sky above and the ground below, and catches every light.
    float up = reflect(-view, normal).y;
    color *= 0.4 + 0.72 * smoothstep(-0.45, 0.8, up);
    float glint = pow(max(dot(normal, normalize(view + uSunDirection)), 0.0), 22.0) * 0.55;
    vec3 shine = vec3(0.86, 0.92, 1.0) * glint;
    for (int i = 0; i < ${MAX_FIRES}; i++) {
      vec3 to = uFires[i].xyz - vAt;
      float far = length(to);
      float reach = uFires[i].w / (1.0 + far * far * 0.012);
      shine += vec3(1.0, 0.66, 0.3) * reach * pow(max(dot(normal, normalize(view + to / far)), 0.0), 18.0);
    }
    color += shine * (0.35 + 0.65 * vTint);
  }
  emit(vAt, color, vKind, detail);
}`,
    THREE.DoubleSide,
  );

export const skyMaterial = (light: Light) => {
  const sky = material(
    light,
    /* glsl */ `
out vec3 vDirection;
void main() {
  vDirection = position;
  vec4 at = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = at.xyww;
}`,
    /* glsl */ `
in vec3 vDirection;
void main() {
  vec3 dir = normalize(vDirection);
  vec3 color = skyColor(dir);
  vec2 dome = vec2(atan(dir.x, dir.z) * 44.0, dir.y * 56.0);
  vec2 cell = floor(dome);
  float seed = hash(cell);
  float spot = length(fract(dome) - 0.5);
  float twinkle = 0.65 + 0.35 * sin(uTime * (0.6 + seed * 2.0) + seed * 40.0);
  float star = step(0.93, seed) * step(spot, 0.16) * twinkle * smoothstep(0.05, 0.3, dir.y);
  color += vec3(0.85, 0.9, 1.0) * star * (0.25 + 0.75 * fract(seed * 91.7)) * (1.0 - uHope * 0.55);
  float drift = noise(dir.xz / (dir.y + 0.18) * 1.6 + uTime * 0.012) * 0.65
              + noise(dir.xz / (dir.y + 0.18) * 4.1 - uTime * 0.02) * 0.35;
  float cloud = smoothstep(0.52, 0.85, drift) * smoothstep(0.02, 0.2, dir.y);
  color = mix(color, mix(vec3(0.16, 0.17, 0.28), vec3(0.95, 0.62, 0.50), uHope), cloud * 0.45);
  outColor = vec4(clamp(color, 0.0, 1.0), 1.0);
  outData = vec4(SKY, 0.0, 1.0, 0.0);
}`,
    THREE.BackSide,
  );
  sky.depthWrite = false;
  return sky;
};

/** A flat sheet of water under the whole valley. */
export const waterGeometry = () =>
  new THREE.PlaneGeometry(HALF * 2, HALF * 2, 24, 24)
    .rotateX(-Math.PI / 2)
    .translate(0, WATER_LEVEL, 0);
