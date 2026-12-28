import * as THREE from 'three';

/** Stone, wood and the like, from photographs. Each one is two pictures in public/assets. */
export const SURFACES = [
  'block',
  'wall',
  'plaster',
  'wood',
  'plank',
  'slate',
  'iron',
  'cloth',
  'bark',
] as const;
export type SurfaceId = (typeof SURFACES)[number];
export interface Surface {
  color: THREE.Texture;
  /** Slopes in red and green, roughness in blue. */
  relief: THREE.Texture;
}
export type Surfaces = Record<SurfaceId, Surface>;

/** One bough of fir, with what is not needles cut out. */
export async function loadBough(base: string): Promise<THREE.Texture> {
  const texture = await new THREE.TextureLoader().loadAsync(`${base}bough.webp`);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = false;
  return texture;
}

export async function loadSurfaces(base: string): Promise<Surfaces> {
  const loader = new THREE.TextureLoader();
  const load = async (name: string, color: boolean) => {
    const texture = await loader.loadAsync(`${base}${name}.webp`);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    if (color) texture.colorSpace = THREE.SRGBColorSpace;
    texture.flipY = false;
    texture.anisotropy = 8;
    return texture;
  };
  const pairs = await Promise.all(
    SURFACES.map(async (id) => {
      const [color, relief] = await Promise.all([load(id, true), load(`${id}_relief`, false)]);
      return [id, { color, relief }] as const;
    }),
  );
  return Object.fromEntries(pairs) as Surfaces;
}

/** In place of the usual one: the blue of a relief is its roughness, so its height is worked out. */
export const reliefNormals = (shader: { fragmentShader: string }) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <normal_fragment_maps>',
    /* glsl */ `{
      vec3 bent;
      bent.xy = (texture2D(normalMap, vNormalMapUv).xy * 2.0 - 1.0) * normalScale;
      bent.z = sqrt(max(1.0 - dot(bent.xy, bent.xy), 0.05));
      normal = normalize(tbn * bent);
    }`,
  );
};

export interface Wear {
  /** Times the picture fits in one unit of the coordinates of the model. */
  scale?: number;
  /** How deep the relief is. */
  depth?: number;
  /** How much moss and rain it has taken, from 0 to 1. */
  weather?: number;
  metal?: number;
  tint?: string;
}

/** Turns a material into a surface. The coordinates are those that the model already has. */
export function clad(
  material: THREE.MeshStandardMaterial,
  { color, relief }: Surface,
  noise: THREE.Texture,
  { scale = 1, depth = 1, weather = 0, metal = 0, tint = '#ffffff' }: Wear,
): THREE.MeshStandardMaterial {
  material.map = color;
  material.normalMap = relief;
  material.normalScale.set(depth, -depth);
  material.roughnessMap = material.metalnessMap = null;
  material.roughness = 1;
  material.metalness = metal;
  material.color.set(tint);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uNoise = { value: noise };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPlace;\nvarying vec3 vOut;')
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>\nvMapUv *= ${scale.toFixed(3)};\nvNormalMapUv *= ${scale.toFixed(3)};`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vOut = normalize(mat3(modelMatrix) * objectNormal);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform sampler2D uNoise;\nvarying vec3 vPlace;\nvarying vec3 vOut;',
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `#include <map_fragment>
        {
          float side = abs(vOut.x) > abs(vOut.z) ? vPlace.z : vPlace.x;
          vec2 broad = mix(vec2(side, vPlace.y), vPlace.xz, step(0.6, abs(vOut.y)));
          vec4 big = texture2D(uNoise, broad * 0.043 + 0.17);
          vec4 mid = texture2D(uNoise, broad * 0.19);
          // Rain draws long marks down; what lies flat gathers moss.
          float streak = texture2D(uNoise, vec2(side * 0.31, vPlace.y * 0.028 + 0.3)).b;
          float worn = 0.62 + big.r * 0.42 + mid.g * 0.34;
          worn *= mix(1.0, 0.62 + streak * 0.7, ${weather.toFixed(2)} * (1.0 - abs(vOut.y)));
          diffuseColor.rgb *= worn;
          float moss = smoothstep(0.5, 0.72, big.b * 0.55 + mid.a * 0.45 + vOut.y * 0.16);
          float light = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.66, 0.36) * (light * 0.7 + 0.012), moss * ${(weather * 0.8).toFixed(2)});
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor = clamp(texture2D(normalMap, vNormalMapUv).b * 1.05, 0.3, 1.0);',
      );
    reliefNormals(shader);
  };
  material.customProgramCacheKey = () => `clad-${scale}-${weather}`;
  return material;
}
