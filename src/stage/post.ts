import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { clock } from './air';
import { buildShapeTable, drawAtlas, measureCoverage, TABLE_SIDE } from './glyphs';
import { gains, inks, KINDS, letterTexels, STEPS, WAYS } from './kinds';
import { walker } from './wind';
import { PRINT, WRITE } from './writing';

const VERTEX = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** The last touch: the edges of the eye, the wounds, and the colours of the screen. */
const FINISH = /* glsl */ `
precision highp float;
layout(location = 0) out vec4 outColor;
uniform sampler2D tColor;
uniform vec2 uCanvas;
uniform float uHurt;
void main() {
  vec3 c = clamp(texelFetch(tColor, ivec2(gl_FragCoord.xy), 0).rgb, 0.0, 1.0);
  c = linearToOutputTexel(vec4(c, 1.0)).rgb;
  c = mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), uHurt * 0.4);
  vec2 v = gl_FragCoord.xy / uCanvas - 0.5;
  float edge = dot(v, v);
  c *= 1.0 - edge * 0.5;
  c = mix(c, vec3(0.3, 0.06, 0.05), uHurt * smoothstep(0.16, 0.5, edge) * 0.65);
  outColor = vec4(c, 1.0);
}`;

/** Lines of letters on the screen, whatever its size, and the least points one can have. */
const ROWS = 82;
const LEAST = 10;

function table(data: Uint8Array, width: number, height: number) {
  const texture = new THREE.DataTexture(data, width, height, THREE.RedFormat);
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

/** From the scene to the screen: it is written with letters, and what burns glows. */
export class Post {
  private readonly full = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthTexture: new THREE.DepthTexture(1, 1),
  });
  /** One point for each letter: its ink and which one it is, and what lies under it. */
  private readonly cells = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthBuffer: false,
    count: 2,
  });
  private readonly page = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    depthBuffer: false,
  });
  private readonly shapes = table(buildShapeTable(measureCoverage()), TABLE_SIDE, TABLE_SIDE);
  private readonly letters = table(letterTexels(), STEPS, KINDS.length * WAYS);
  private atlas: THREE.CanvasTexture | null = null;
  private readonly cell = new THREE.Vector2();
  private readonly write: THREE.ShaderMaterial;
  private readonly print: THREE.ShaderMaterial;
  private readonly finish: THREE.ShaderMaterial;
  private readonly quad = new FullScreenQuad();
  private readonly bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.55, 0.95);
  /** Whether what burns lights the air round it. */
  glow = true;
  /** From 0 to 1: how badly the traveller is doing. */
  hurt = 0;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.PerspectiveCamera,
    noise: THREE.Texture,
  ) {
    const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: VERTEX,
        fragmentShader,
        uniforms,
        depthTest: false,
        depthWrite: false,
        blending: THREE.NoBlending,
      });
    const [ink, paper] = this.cells.textures;
    const [uInks, uGains] = [{ value: inks() }, { value: gains() }];
    const tColor = { value: this.full.texture };
    const uCanvas = { value: new THREE.Vector2() };
    this.write = pass(WRITE, {
      uInks,
      uGains,
      tColor,
      tDepth: { value: this.full.depthTexture },
      tShapes: { value: this.shapes },
      tLetters: { value: this.letters },
      uNoise: { value: noise },
      uStep: { value: new THREE.Vector2() },
      uReach: { value: new THREE.Vector2(camera.near, camera.far) },
      uInverse: { value: camera.projectionMatrixInverse },
      uWorld: { value: camera.matrixWorld },
      uToScreen: { value: new THREE.Matrix4() },
      uWalker: walker,
      uTime: clock,
    });
    this.print = pass(PRINT, {
      uInks,
      uGains,
      tColor,
      tInk: { value: ink },
      tPaper: { value: paper },
      tAtlas: { value: null },
      uCell: { value: this.cell },
      uCanvas,
    });
    this.finish = pass(FINISH, {
      tColor: { value: this.page.texture },
      uCanvas,
      uHurt: { value: 0 },
    });
  }

  /** `share` is how much finer or coarser the scene is drawn than the letters. */
  resize(width: number, height: number, share: number) {
    this.full.setSize(Math.round(width * share), Math.round(height * share));
    this.page.setSize(width, height);
    this.bloom.setSize(width, height);
    const tall = Math.max(LEAST, Math.round(height / ROWS));
    const wide = Math.round(tall * 0.62);
    this.cells.setSize(Math.ceil(width / wide), Math.ceil(height / tall));
    (this.write.uniforms.uStep!.value as THREE.Vector2).set(wide / width, tall / height);
    (this.print.uniforms.uCanvas!.value as THREE.Vector2).set(width, height);
    if (this.cell.x === wide && this.cell.y === tall) return;
    this.cell.set(wide, tall);
    this.atlas?.dispose();
    this.atlas = new THREE.CanvasTexture(drawAtlas(wide, tall));
    this.atlas.minFilter = this.atlas.magFilter = THREE.NearestFilter;
    this.atlas.generateMipmaps = false;
    this.print.uniforms.tAtlas!.value = this.atlas;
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
    const { renderer, camera, page } = this;
    renderer.setRenderTarget(this.full);
    renderer.render(this.scene, camera);
    (this.write.uniforms.uToScreen!.value as THREE.Matrix4).multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    );
    this.pass(this.write, this.cells);
    this.pass(this.print, page);
    // It adds itself on top of what it is given.
    if (this.glow) this.bloom.render(renderer, page, page, 0, false);
    this.finish.uniforms.uHurt!.value = this.hurt;
    this.pass(this.finish, null);
  }

  dispose() {
    this.full.depthTexture?.dispose();
    for (const target of [this.full, this.cells, this.page]) target.dispose();
    for (const material of [this.write, this.print, this.finish]) material.dispose();
    for (const texture of [this.shapes, this.letters, this.atlas]) texture?.dispose();
    this.bloom.dispose();
    this.quad.dispose();
  }
}
