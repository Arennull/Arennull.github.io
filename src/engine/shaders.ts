import { ATLAS_COLUMNS } from './glyphs';
import { RAMP_STEPS, RAMP_VARIANTS } from './materials';

/** Samples taken of the scene for each character cell: four per region. */
export const SAMPLES_X = 4;
export const SAMPLES_Y = 6;

export const FULLSCREEN_VERTEX = /* glsl */ `
void main() {
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

/**
 * Turns the small picture of the scene into letters, one pixel per cell.
 * Where two surfaces meet, the letter follows the outline of the nearest one;
 * everywhere else it comes from the alphabet of the material, by brightness.
 */
export const CELL_FRAGMENT = /* glsl */ `
precision highp float;
precision highp int;
layout(location = 0) out vec4 outInk;
layout(location = 1) out vec4 outPaper;

uniform sampler2D uColor;
uniform sampler2D uData;
uniform sampler2D uTable;
uniform sampler2D uRamps;
uniform sampler2D uSpriteInk;
uniform sampler2D uSpriteData;
uniform float uFireId;
/** Materials from this one on are worn by the knight. */
uniform float uWornId;

const int N = ${SAMPLES_X * SAMPLES_Y};
const float LUMA_GAMMA = 0.8;

float luma(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }

void main() {
  ivec2 cell = ivec2(gl_FragCoord.xy);
  vec3 colors[N];
  float depths[N];
  float materials[N];
  float nearest = 2.0;
  float detail = 0.0;
  float closest = 0.0;

  for (int i = 0; i < N; i++) {
    // Samples run from the top left, like the regions of a glyph.
    ivec2 offset = ivec2(i % ${SAMPLES_X}, ${SAMPLES_Y - 1} - i / ${SAMPLES_X});
    ivec2 at = cell * ivec2(${SAMPLES_X}, ${SAMPLES_Y}) + offset;
    vec4 data = texelFetch(uData, at, 0);
    colors[i] = texelFetch(uColor, at, 0).rgb;
    depths[i] = data.b + data.a / 255.0;
    materials[i] = data.r;
    if (depths[i] < nearest) {
      nearest = depths[i];
      detail = data.g;
      closest = materials[i];
    }
  }

  // The knight is cut out from the world as a whole, and in each cell only the
  // stuff that fills most of it gives the colour: mixed, they would all be mud.
  bool worn = closest > uWornId - 0.002;
  float most = closest;
  if (worn) {
    int votes[3] = int[3](0, 0, 0);
    for (int i = 0; i < N; i++) {
      if (materials[i] < uWornId - 0.002) continue;
      votes[min(int((materials[i] - uWornId) * 255.0 + 0.5), 2)] += 1;
    }
    int best = votes[1] > votes[0] ? 1 : 0;
    if (votes[2] * 2 > votes[best]) best = 2;
    most = uWornId + float(best) / 255.0;
  }

  float reach = nearest * 1.22 + 0.004;
  vec3 front = vec3(0.0);
  vec3 back = vec3(0.0);
  float count = 0.0;
  float inked = 0.0;
  float material = 0.0;
  int filled[6] = int[6](0, 0, 0, 0, 0, 0);
  for (int i = 0; i < N; i++) {
    if (worn ? materials[i] > uWornId - 0.002 : depths[i] <= reach) {
      if (!worn || abs(materials[i] - most) < 0.002) {
        front += colors[i];
        inked += 1.0;
      }
      count += 1.0;
      material = worn ? most : materials[i];
      filled[(i / ${SAMPLES_X * 2}) * 2 + (i % ${SAMPLES_X}) / 2] += 1;
    } else {
      back += colors[i];
    }
  }
  front /= max(inked, 1.0);
  back = count < float(N) ? back / (float(N) - count) : front;

  float glyph;
  vec3 ink;
  vec3 paper;
  float light = pow(clamp(luma(front), 0.0, 1.0), LUMA_GAMMA);
  int id = int(material * 255.0 + 0.5);
  bool outline = count > 2.5 && count < float(N) - 1.5;
  if (outline) {
    int index = 0;
    for (int r = 5; r >= 0; r--) index = index * 5 + filled[r];
    glyph = texelFetch(uTable, ivec2(index % 125, index / 125), 0).r;
    ink = front * 1.9 + 0.05;
    paper = worn ? front * 0.3 : mix(back, front, 0.2) * 0.42;
  } else {
    if (count <= 2.5) front = back;
    int stage = int(clamp(light * float(${RAMP_STEPS}), 0.0, ${RAMP_STEPS - 1}.0));
    int variant = int(clamp(detail * float(${RAMP_VARIANTS}), 0.0, ${RAMP_VARIANTS - 1}.0));
    glyph = texelFetch(uRamps, ivec2(stage, id * ${RAMP_VARIANTS} + variant), 0).r;
    ink = front * 1.75 + 0.03;
    paper = front * (worn ? 0.5 : 0.42);
  }
  // The sky is the only thing with no letters of its own: it writes stars where it shines.
  if (id == 0 && !outline) {
    paper = front * 0.62;
    float star = 0.0;
    vec3 starColor = front;
    for (int i = 0; i < N; i++) {
      float shine = luma(colors[i]) - luma(front);
      if (shine > star) { star = shine; starColor = colors[i]; }
    }
    glyph = star > 0.34 ? 10.0 / 255.0 : star > 0.2 ? 11.0 / 255.0 : star > 0.09 ? 14.0 / 255.0 : 0.0;
    ink = starColor * 1.2;
  }
  bool burns = abs(material - uFireId) < 0.002 || material > uWornId + 1.5 / 255.0;
  float glow = burns ? 1.0 : 0.0;

  // People, beasts and sparks share the same grid, hidden by whatever stands in front.
  vec4 sprite = texelFetch(uSpriteInk, cell, 0);
  vec4 spriteData = texelFetch(uSpriteData, cell, 0);
  float spriteDepth = spriteData.r + spriteData.g / 255.0;
  if (spriteDepth > 0.0 && spriteDepth <= nearest + 0.004) {
    glyph = sprite.a;
    ink = sprite.rgb;
    paper = mix(ink * 0.26, paper, spriteData.a);
    glow = spriteData.b;
  }

  outInk = vec4(ink, glyph);
  outPaper = vec4(paper, glow);
}
`;

/** Spreads the light of whatever burns over the cells around it. */
export const GLOW_FRAGMENT = /* glsl */ `
precision highp float;
layout(location = 0) out vec4 outColor;
uniform sampler2D uInk;
uniform sampler2D uPaper;
uniform sampler2D uPrevious;
uniform vec2 uStep;
uniform bool uFirst;

void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  ivec2 size = textureSize(uInk, 0);
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = -7; i <= 7; i++) {
    ivec2 p = clamp(at + ivec2(uStep * float(i)), ivec2(0), size - 1);
    float weight = exp(-float(i * i) / 18.0);
    vec3 light = uFirst
      ? texelFetch(uInk, p, 0).rgb * texelFetch(uPaper, p, 0).a
      : texelFetch(uPrevious, p, 0).rgb;
    sum += light * weight;
    total += weight;
  }
  outColor = vec4(sum / total, 1.0);
}
`;

/** Prints every cell: its letter over its paper, plus the glow around it. */
export const PRINT_FRAGMENT = /* glsl */ `
precision highp float;
precision highp int;
layout(location = 0) out vec4 outColor;
uniform sampler2D uInk;
uniform sampler2D uPaper;
uniform sampler2D uGlow;
uniform sampler2D uAtlas;
uniform ivec2 uCell;
uniform ivec2 uGrid;
uniform vec2 uCanvas;
uniform float uFade;

void main() {
  ivec2 pixel = ivec2(gl_FragCoord.x, uCanvas.y - gl_FragCoord.y);
  ivec2 cell = pixel / uCell;
  ivec2 inside = pixel - cell * uCell;
  ivec2 at = ivec2(cell.x, uGrid.y - 1 - cell.y);
  vec4 ink = texelFetch(uInk, at, 0);
  vec4 paper = texelFetch(uPaper, at, 0);
  int glyph = int(ink.a * 255.0 + 0.5);
  ivec2 slot = ivec2(glyph % ${ATLAS_COLUMNS}, glyph / ${ATLAS_COLUMNS});
  ivec2 texel = slot * uCell + inside;
  float shape = texelFetch(uAtlas, ivec2(texel.x, textureSize(uAtlas, 0).y - 1 - texel.y), 0).r;

  vec2 grid = vec2(pixel) / vec2(uCell * uGrid);
  vec3 glow = texture(uGlow, vec2(grid.x, 1.0 - grid.y)).rgb;
  vec3 color = mix(paper.rgb, ink.rgb, shape) + glow * 0.75;
  vec2 centred = gl_FragCoord.xy / uCanvas - 0.5;
  color *= 1.0 - dot(centred, centred) * 0.75;
  outColor = vec4(color * uFade, 1.0);
}
`;
