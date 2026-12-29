import { WATER_LEVEL } from '../world/terrain';
import { ink, MOON_GLSL } from './air';
import { ATLAS_COLUMNS, glyphIndex } from './glyphs';
import { kind, KINDS, STEPS, WAYS } from './kinds';

/** Looks at the scene for each letter: four for each of its six regions. */
const LOOKS_X = 4;
const LOOKS_Y = 6;
const LOOKS = LOOKS_X * LOOKS_Y;

const glyph = (char: string) => `${glyphIndex(char)}.0`;

/** What the letters and the blades of grass share: how light turns into ink. */
const INK = /* glsl */ `
uniform vec4 uInks[${KINDS.length}];
uniform float uGains[${KINDS.length}];
/** From 0 to 1, as the eye counts it. */
float lightOf(vec3 c, int id) {
  return pow(clamp(1.0 - exp(-dot(c, vec3(0.3, 0.55, 0.15)) * 3.4 * uGains[id]), 0.0, 1.0), 0.62);
}
vec3 inkOf(vec3 c, int id, float light) {
  float most = max(c.r, max(c.g, c.b));
  vec3 hue = c / max(most, 1e-4);
  hue = mix(hue * hue, uInks[id].rgb, uInks[id].a);
  // What burns goes beyond white, so that the glow can find it.
  return hue * (0.1 + 0.9 * light * light) * clamp(most, 1.0, 3.0);
}
vec4 seen(sampler2D picture, vec2 uv) {
  vec4 s = textureLod(picture, uv, 0.0);
  // One point that is not a number would blacken everything once the glow spreads it.
  if (!(dot(s.rgb, vec3(1.0)) < 1e5)) s.rgb = vec3(0.0);
  return s;
}
bool thin(float id) { return abs(id - ${kind('blade')}) < 0.3 || abs(id - ${kind('flower')}) < 0.3; }`;

/** Chooses the letter of each cell. One point of the result is one letter. */
export const WRITE = /* glsl */ `
precision highp float;
precision highp int;
layout(location = 0) out vec4 outInk;
layout(location = 1) out vec4 outPaper;
uniform sampler2D tColor, tDepth, tShapes, tLetters, uNoise;
uniform vec2 uStep;
uniform vec2 uReach;
uniform mat4 uInverse, uWorld, uToScreen;
uniform vec3 uWalker;
uniform float uTime;
${INK}

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float farAt(vec2 uv) {
  float d = textureLod(tDepth, uv, 0.0).x;
  return uReach.x * uReach.y / (uReach.y - d * (uReach.y - uReach.x));
}
vec3 worldAt(vec2 uv, float far) {
  vec4 ray = uInverse * vec4(uv * 2.0 - 1.0, 1.0, 1.0);
  vec3 eye = ray.xyz / ray.w;
  return (uWorld * vec4(eye * (far / -eye.z), 1.0)).xyz;
}
vec2 screen(vec3 p) {
  vec4 q = uToScreen * vec4(p, 1.0);
  return q.xy / q.w * 0.5 + 0.5;
}

/** Where the look through a cell meets the plane of the river. */
vec2 onRiver(vec2 cell, float level) {
  vec3 eye = uWorld[3].xyz;
  vec3 ray = worldAt((cell + 0.5) * uStep, 1.0) - eye;
  return eye.xz + ray.xz * ((level - eye.y) / min(ray.y, -1e-3));
}

/** The river: what it gives back, the light that runs on it, and rings round whoever wades. */
vec4 writeWater(vec3 lit, float foam, vec3 at, vec2 cell) {
  vec3 eye = uWorld[3].xyz;
  float wave = textureLod(uNoise, at.xz * vec2(0.05, 0.085) - vec2(uTime * 0.012, 0.0), 0.0).r - 0.5;
  vec3 tilt = normalize(vec3(wave * 0.16, 1.0, wave * 0.1));
  vec3 back = reflect(normalize(at - eye), tilt);
  back.y = max(back.y, 0.02);

  vec3 color = vec3(0.0);
  float light = 0.0;
  float t = 0.25;
  for (int i = 0; i < 30; i++) {
    vec4 q = uToScreen * vec4(at + back * t, 1.0);
    vec2 uv = q.xy / q.w * 0.5 + 0.5;
    if (q.w < 0.1 || any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) break;
    float there = farAt(uv);
    if (there < q.w - 0.03 && q.w - there < 0.5 + t * 0.4) {
      vec4 s = seen(tColor, uv);
      int id = int(s.a + 0.5);
      if (id != ${KINDS.indexOf('water')}) {
        light = lightOf(s.rgb, id) * 0.92;
        color = inkOf(s.rgb, id, light) * 0.8;
        break;
      }
    }
    t *= 1.2;
  }
  // The moon breaks into a path of scales.
  float path = pow(max(dot(normalize(back.xz), normalize(${MOON_GLSL}.xz)), 0.0), 60.0);
  float scales = textureLod(uNoise, at.xz * vec2(0.11, 0.37) + vec2(uTime * 0.02, 0.0), 0.0).g;
  float shine = path * smoothstep(0.46, 0.6, scales);
  // And the rest is only told by a dash here and there, that goes with the current.
  float dash = textureLod(uNoise, at.xz * vec2(0.05, 0.6) - vec2(uTime * 0.012, 0.0), 0.0).a;
  float faint = smoothstep(0.5, 0.62, dash) * 0.34 + 0.1;
  vec3 cold = uInks[${KINDS.indexOf('water')}].rgb;
  if (shine * 0.9 > light) { light = shine * 0.9; color = vec3(0.8, 0.86, 1.0) * shine; }
  if (foam > light) { light = foam; color = vec3(0.62, 0.7, 0.86) * foam; }
  if (faint > light) { light = faint; color = cold * faint * 0.6; }

  // Sparks, runes and the beam of the beacon, that pass between the eye and the river.
  float passing = lightOf(lit, ${KINDS.indexOf('water')});
  if (passing > light) { light = passing; color = inkOf(lit, ${KINDS.indexOf('glow')}, passing); }

  float letter = ${glyph(' ')};
  float by = light + (hash(cell) - 0.5) * 0.12;
  if (by > 0.12) letter = ${glyph('.')};
  if (by > 0.24) letter = ${glyph('-')};
  if (by > 0.42) letter = ${glyph('~')};
  if (by > 0.68) letter = ${glyph('=')};
  if (by > 0.88) letter = ${glyph('#')};

  vec2 away = at.xz - uWalker.xz;
  float gone = length(away);
  // A ring is as thick as a letter, however far it is.
  // Behind the title nobody walks, and the walker waits far below.
  if (uWalker.y < ${(WATER_LEVEL - 0.02).toFixed(2)} && uWalker.y > -10.0 && gone > 0.2 && gone < 5.0) {
    vec3 round = vec3(length(onRiver(cell, at.y) - uWalker.xz),
                      length(onRiver(cell + vec2(1.0, 0.0), at.y) - uWalker.xz),
                      length(onRiver(cell + vec2(0.0, 1.0), at.y) - uWalker.xz));
    float wide = abs(round.y - round.x) + abs(round.z - round.x);
    float thick = clamp(wide * 0.8, 0.05, 0.5);
    float wave = fract(gone * 0.85 - uTime * 0.55);
    if (wave < thick) {
      vec2 here = screen(at), next = screen(at + vec3(-away.y, 0.0, away.x) / gone * 0.15);
      vec2 along = (next - here) / uStep * vec2(1.0, 1.7);
      float lean = along.x == 0.0 ? 9.0 : along.y / along.x;
      float side = step(screen(uWalker).x, here.x);
      letter = abs(lean) < 0.4 ? ${glyph('~')}
             : abs(lean) > 2.4 ? mix(${glyph('(')}, ${glyph(')')}, side)
             : lean > 0.0 ? ${glyph('/')} : ${glyph('\\')};
      color = max(color, vec3(0.55, 0.64, 0.9) * (1.0 - gone / 5.0));
    }
  }
  return vec4(color, letter);
}

void main() {
  vec2 cell = floor(gl_FragCoord.xy);
  vec4 looks[${LOOKS}];
  float fars[${LOOKS}];
  float nearest = 1e9;
  int first = 0;
  int solid = 0;
  for (int i = 0; i < ${LOOKS}; i++) {
    // From the top left, like the regions of a glyph.
    vec2 inside = vec2(float(i % ${LOOKS_X}), float(${LOOKS_Y - 1} - i / ${LOOKS_X})) + 0.5;
    vec2 uv = min((cell + inside / vec2(${LOOKS_X}.0, ${LOOKS_Y}.0)) * uStep, 0.9999);
    looks[i] = seen(tColor, uv);
    fars[i] = farAt(uv);
    if (thin(looks[i].a)) { fars[i] = 1e9; continue; }
    solid++;
    if (fars[i] < nearest) { nearest = fars[i]; first = i; }
  }
  outInk = outPaper = vec4(0.0);
  if (solid == 0) return;

  int id = int(looks[first].a + 0.5);
  bool wet = id == ${KINDS.indexOf('water')};
  // Where two things meet, the nearest one keeps the cell. The river has no colour to mix.
  float reach = nearest * 1.06 + 0.12;
  vec3 front = vec3(0.0);
  float brightest = -1.0;
  vec3 spark = vec3(0.0);
  int count = 0;
  int filled[6] = int[6](0, 0, 0, 0, 0, 0);
  for (int i = 0; i < ${LOOKS}; i++) {
    if (fars[i] > reach || wet != (int(looks[i].a + 0.5) == ${KINDS.indexOf('water')})) continue;
    front += looks[i].rgb;
    float shine = dot(looks[i].rgb, vec3(1.0));
    if (shine > brightest) { brightest = shine; spark = looks[i].rgb; }
    filled[(i / ${LOOKS_X * 2}) * 2 + (i % ${LOOKS_X}) / 2]++;
    count++;
  }
  front /= float(count);

  if (wet) {
    vec2 inside = vec2(float(first % ${LOOKS_X}), float(${LOOKS_Y - 1} - first / ${LOOKS_X})) + 0.5;
    vec2 uv = (cell + inside / vec2(${LOOKS_X}.0, ${LOOKS_Y}.0)) * uStep;
    outInk = writeWater(front, (looks[first].a - ${kind('water')}) / 0.8 + 0.5, worldAt(uv, nearest), cell);
    return;
  }

  float chance = hash(cell);
  // Nothing that grows shines, however wet the moon finds it.
  if (id == ${KINDS.indexOf('leaf')} || id == ${KINDS.indexOf('turf')}) {
    front = min(front, 0.9);
    spark = front;
  }
  // Stars, sparks and runes are smaller than a letter: the brightest look tells of them.
  float little = id == ${KINDS.indexOf('sky')} ? 0.8 : smoothstep(1.0, 2.5, max(spark.r, max(spark.g, spark.b))) * 0.7;
  front = mix(front, spark, little);
  if (max(front.r, max(front.g, front.b)) > 1.05) id = ${KINDS.indexOf('glow')};

  float light = lightOf(front, id);
  // Under the blades that are drawn one by one, the ground keeps quiet.
  if (id == ${KINDS.indexOf('turf')}) light *= mix(0.72, 1.0, smoothstep(8.0, 28.0, nearest));
  // People are never lost in the dark.
  if (id == ${KINDS.indexOf('people')} || id == ${KINDS.indexOf('cloak')}) light = mix(0.34, 1.0, light);
  float letter;
  if (count >= 4 && count < 19 && solid == ${LOOKS} && id != ${KINDS.indexOf('sky')}) {
    int index = 0;
    for (int r = 5; r >= 0; r--) index = index * 5 + filled[r];
    letter = texelFetch(tShapes, ivec2(index % 125, index / 125), 0).r * 255.0;
    light = min(1.0, light * 1.15 + 0.04);
  } else {
    float step1 = light * ${STEPS}.0 + (hash(cell + 71.0) - 0.5) * 0.8;
    int column = int(clamp(step1, 0.0, ${STEPS - 1}.0));
    letter = texelFetch(tLetters, ivec2(column, id * ${WAYS} + int(chance * ${WAYS}.0)), 0).r * 255.0;
  }
  vec3 ink = inkOf(front, id, light);
  outInk = vec4(ink * (0.86 + 0.28 * hash(cell + 13.0)), letter);
  float under = id == ${KINDS.indexOf('glow')} ? 0.22 : id == ${KINDS.indexOf('sky')} ? 0.0 : 0.045;
  outPaper = vec4(ink * under, 1.0);
}`;

/** Prints the letters, and over them the grass, which is thin enough to be itself. */
export const PRINT = /* glsl */ `
precision highp float;
precision highp int;
layout(location = 0) out vec4 outColor;
uniform sampler2D tColor, tInk, tPaper, tAtlas;
uniform ivec2 uCell;
uniform vec2 uCanvas;
${INK}

void main() {
  ivec2 pixel = ivec2(gl_FragCoord.xy);
  ivec2 cell = pixel / uCell;
  ivec2 inside = pixel - cell * uCell;
  vec4 ink = texelFetch(tInk, cell, 0);
  int glyph = int(ink.a + 0.5);
  ivec2 slot = ivec2(glyph % ${ATLAS_COLUMNS}, glyph / ${ATLAS_COLUMNS});
  int top = textureSize(tAtlas, 0).y - 1;
  ivec2 at = ivec2(slot.x * uCell.x + inside.x, top - (slot.y * uCell.y + uCell.y - 1 - inside.y));
  float shape = texelFetch(tAtlas, at, 0).r;
  vec3 night = ${ink('#0b0a16')};
  vec3 color = night + texelFetch(tPaper, cell, 0).rgb + ink.rgb * shape;

  vec4 here = seen(tColor, gl_FragCoord.xy / uCanvas);
  if (thin(here.a)) {
    int id = int(here.a + 0.5);
    color = night + inkOf(here.rgb, id, lightOf(here.rgb, id));
  }
  outColor = vec4(color, 1.0);
}`;
