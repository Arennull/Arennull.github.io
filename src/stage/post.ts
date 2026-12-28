import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

const VERTEX =
  'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** Shade where things meet, from depth alone and at half the size. */
const SHADE = /* glsl */ `
uniform sampler2D tDepth;
uniform vec2 uTexel;
uniform mat4 uInverse;
uniform float uFocal;
uniform float uAspect;
varying vec2 vUv;
vec3 viewAt(vec2 uv) {
  vec4 p = uInverse * vec4(uv * 2.0 - 1.0, textureLod(tDepth, uv, 0.0).x * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}
void main() {
  vec3 p = viewAt(vUv);
  float dist = -p.z;
  if (dist > 90.0) { gl_FragColor = vec4(1.0, dist, 0.0, 1.0); return; }
  vec3 r = viewAt(vUv + vec2(uTexel.x, 0.0)) - p, l = p - viewAt(vUv - vec2(uTexel.x, 0.0));
  vec3 t = viewAt(vUv + vec2(0.0, uTexel.y)) - p, b = p - viewAt(vUv - vec2(0.0, uTexel.y));
  vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
  const float RADIUS = 0.8;
  float spread = min(RADIUS * uFocal / dist * 0.5, 0.12);
  float angle = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
  float sum = 0.0;
  for (int i = 0; i < 12; i++) {
    float f = (float(i) + 0.6) / 12.0;
    float a = angle + float(i) * 2.399963;
    vec3 v = viewAt(vUv + vec2(cos(a) / uAspect, sin(a)) * spread * f) - p;
    float d2 = dot(v, v);
    sum += max(dot(v, n) - 0.03 - dist * 0.002, 0.0) / (d2 + 0.08) * step(d2, RADIUS * RADIUS * 2.5);
  }
  float shade = clamp(1.0 - sum * 0.21, 0.0, 1.0);
  gl_FragColor = vec4(mix(shade, 1.0, smoothstep(45.0, 90.0, dist)), dist, 0.0, 1.0);
}`;

const BLUR = /* glsl */ `
uniform sampler2D tShade;
uniform vec2 uStep;
varying vec2 vUv;
void main() {
  vec2 c = texture2D(tShade, vUv).xy;
  float sum = c.x, total = 1.0;
  for (int i = -3; i <= 3; i++) {
    if (i == 0) continue;
    vec2 s = texture2D(tShade, vUv + uStep * float(i)).xy;
    float w = max(0.0, 1.0 - abs(s.y - c.y) / (0.04 * c.y + 0.1)) * (1.0 - abs(float(i)) * 0.2);
    sum += s.x * w;
    total += w;
  }
  gl_FragColor = vec4(sum / total, c.y, 0.0, 1.0);
}`;

const JOIN = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tShade;
uniform float uShade;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tColor, vUv).rgb;
  // One pixel that is not a number would blacken everything once the glow spreads it.
  if (!(dot(c, vec3(1.0)) < 1e5)) c = vec3(0.0);
  // What shines keeps shining; the shade bites into the dim.
  float bright = smoothstep(0.8, 2.0, max(c.r, max(c.g, c.b)));
  float shade = mix(1.0, texture2D(tShade, vUv).x, uShade);
  gl_FragColor = vec4(c * mix(shade, 1.0, bright), 1.0);
}`;

const GRADE = /* glsl */ `
uniform sampler2D tColor;
uniform float uHurt;
varying vec2 vUv;
void main() {
  gl_FragColor = vec4(texture2D(tColor, vUv).rgb, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  vec3 c = gl_FragColor.rgb;
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // Greens and blues fade; what burns keeps its colour.
  float warm = smoothstep(0.16, 0.45, c.r - max(c.g * 0.92, c.b));
  c = mix(vec3(luma), c, mix(0.95, 1.2, warm) - uHurt * 0.4);
  // Cold in the shadows, straw in the light.
  c += mix(vec3(-0.012, 0.0, 0.014), vec3(0.016, 0.006, -0.016), smoothstep(0.1, 0.7, luma));
  c = clamp(c, 0.0, 1.0);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.6);
  vec2 v = vUv - 0.5;
  float edge = dot(v, v);
  c *= 1.0 - edge * 0.6;
  c = mix(c, vec3(0.3, 0.06, 0.05), uHurt * smoothstep(0.16, 0.5, edge) * 0.65);
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  gl_FragColor = vec4(c, 1.0);
}`;

export interface PostLook {
  samples: number;
  shade: boolean;
  bloom: boolean;
}

/** From the scene to the screen: shade, glow and colour. */
export class Post {
  private full: THREE.WebGLRenderTarget;
  private readonly joined: THREE.WebGLRenderTarget;
  private readonly halves: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private readonly shade: THREE.ShaderMaterial;
  private readonly blur: THREE.ShaderMaterial;
  private readonly join: THREE.ShaderMaterial;
  private readonly grade: THREE.ShaderMaterial;
  private readonly quad = new FullScreenQuad();
  private readonly bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.26, 0.7, 1.1);
  private readonly texel = new THREE.Vector2();
  private size = { width: 1, height: 1 };
  private look: PostLook = { samples: 4, shade: true, bloom: true };
  /** From 0 to 1: how badly the traveller is doing. */
  hurt = 0;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.PerspectiveCamera,
  ) {
    this.full = this.canvas(4);
    this.joined = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
    });
    const half = () =>
      new THREE.WebGLRenderTarget(1, 1, {
        type: THREE.HalfFloatType,
        format: THREE.RGFormat,
        depthBuffer: false,
      });
    this.halves = [half(), half()];
    const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
      new THREE.ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader,
        uniforms,
        depthTest: false,
        depthWrite: false,
      });
    this.shade = pass(SHADE, {
      tDepth: { value: null },
      uTexel: { value: new THREE.Vector2() },
      uInverse: { value: camera.projectionMatrixInverse },
      uFocal: { value: 1 },
      uAspect: { value: 1 },
    });
    this.blur = pass(BLUR, { tShade: { value: null }, uStep: { value: new THREE.Vector2() } });
    this.join = pass(JOIN, {
      tColor: { value: null },
      tShade: { value: this.halves[0].texture },
      uShade: { value: 0.92 },
    });
    this.grade = pass(GRADE, { tColor: { value: this.joined.texture }, uHurt: { value: 0 } });
  }

  private canvas(samples: number) {
    return new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      samples,
      depthTexture: new THREE.DepthTexture(1, 1),
    });
  }

  set(look: PostLook) {
    if (look.samples !== this.look.samples) {
      this.full.depthTexture?.dispose();
      this.full.dispose();
      this.full = this.canvas(look.samples);
      this.full.setSize(this.size.width, this.size.height);
    }
    this.look = look;
  }

  resize(width: number, height: number) {
    this.size = { width, height };
    this.full.setSize(width, height);
    this.joined.setSize(width, height);
    const [w, h] = [Math.ceil(width / 2), Math.ceil(height / 2)];
    for (const half of this.halves) half.setSize(w, h);
    this.bloom.setSize(width, height);
    this.texel.set(1 / w, 1 / h);
    (this.shade.uniforms.uTexel!.value as THREE.Vector2).set(1 / width, 1 / height);
  }

  private pass(material: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.quad.material = material;
    this.renderer.setRenderTarget(to);
    this.quad.render(this.renderer);
  }

  /** Prepares every material for the canvas it will really be drawn on. */
  warm(): Promise<unknown> {
    const { renderer } = this;
    renderer.setRenderTarget(this.full);
    const ready = renderer.compileAsync(this.scene, this.camera);
    renderer.setRenderTarget(null);
    return ready;
  }

  render() {
    const { renderer, camera, halves, blur, shade, look } = this;
    renderer.setRenderTarget(this.full);
    renderer.render(this.scene, camera);
    if (look.shade) {
      shade.uniforms.tDepth!.value = this.full.depthTexture;
      shade.uniforms.uFocal!.value = camera.projectionMatrix.elements[5];
      shade.uniforms.uAspect!.value = camera.aspect;
      this.pass(shade, halves[0]);
      const step = blur.uniforms.uStep!.value as THREE.Vector2;
      blur.uniforms.tShade!.value = halves[0].texture;
      step.set(this.texel.x, 0);
      this.pass(blur, halves[1]);
      blur.uniforms.tShade!.value = halves[1].texture;
      step.set(0, this.texel.y);
      this.pass(blur, halves[0]);
    }
    this.join.uniforms.tColor!.value = this.full.texture;
    this.join.uniforms.uShade!.value = look.shade ? 0.92 : 0;
    this.pass(this.join, this.joined);
    // It adds itself on top of what it is given.
    if (look.bloom) this.bloom.render(renderer, this.joined, this.joined, 0, false);
    this.grade.uniforms.uHurt!.value = this.hurt;
    this.pass(this.grade, null);
  }

  dispose() {
    for (const target of [this.full, this.joined, ...this.halves]) target.dispose();
    for (const material of [this.shade, this.blur, this.join, this.grade]) material.dispose();
    this.bloom.dispose();
    this.quad.dispose();
  }
}
