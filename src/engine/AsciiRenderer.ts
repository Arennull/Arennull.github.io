import * as THREE from 'three';
import { CellLayer } from './CellLayer';
import {
  INK_GLYPHS,
  LEVELS,
  LINE_GLYPHS,
  buildShapeTable,
  drawAtlas,
  measureCoverage,
} from './glyphs';
import {
  FIRST_WORN,
  MATERIALS,
  RAMP_STEPS,
  RAMP_VARIANTS,
  materialId,
  rampTexels,
} from './materials';
import {
  CELL_FRAGMENT,
  FULLSCREEN_VERTEX,
  GLOW_FRAGMENT,
  PRINT_FRAGMENT,
  SAMPLES_X,
  SAMPLES_Y,
} from './shaders';

const TABLE_SIDE = LEVELS ** 3;
const MAX_PIXEL_RATIO = 2;

function dataTexture(
  data: Uint8Array,
  width: number,
  height: number,
  format: THREE.PixelFormat,
): THREE.DataTexture {
  const texture = new THREE.DataTexture(data, width, height, format, THREE.UnsignedByteType);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

function target(width: number, height: number, count: number, depthBuffer = false) {
  return new THREE.WebGLRenderTarget(width, height, {
    count,
    depthBuffer,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    generateMipmaps: false,
  });
}

const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: FULLSCREEN_VERTEX,
    fragmentShader,
    uniforms,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
  });

/** Draws a scene as coloured letters. */
export class AsciiRenderer {
  readonly layer = new CellLayer();
  /** Glyph by outline, for solid shapes drawn from script. */
  readonly inkTable: Uint8Array;
  readonly lineTable: Uint8Array;
  cols = 0;
  rows = 0;
  /** 0 is black, 1 is the full picture. */
  fade = 1;

  private readonly gl: THREE.WebGLRenderer;
  private readonly screen = new THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>();
  private readonly screenScene = new THREE.Scene();
  private readonly screenCamera = new THREE.Camera();
  private readonly cellPass: THREE.ShaderMaterial;
  private readonly glowPass: THREE.ShaderMaterial;
  private readonly printPass: THREE.ShaderMaterial;
  private readonly fixed: THREE.Texture[];
  /** Everything that has to be made again when the window changes size. */
  private sized: { dispose(): void }[] = [];
  private sceneTarget = target(1, 1, 2, true);
  private cellTarget = target(1, 1, 2);
  private glowTargets = [target(1, 1, 1), target(1, 1, 1)] as const;
  private spriteInk = dataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat);
  private spriteData = dataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat);

  constructor(canvas: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false });
    this.gl.autoClear = false;
    const coverage = measureCoverage();
    this.lineTable = buildShapeTable(coverage, LINE_GLYPHS);
    this.inkTable = buildShapeTable(coverage, INK_GLYPHS);
    const table = dataTexture(this.lineTable, TABLE_SIDE, TABLE_SIDE, THREE.RedFormat);
    const ramps = dataTexture(
      rampTexels(),
      RAMP_STEPS,
      MATERIALS.length * RAMP_VARIANTS,
      THREE.RedFormat,
    );
    this.fixed = [table, ramps];

    this.cellPass = pass(CELL_FRAGMENT, {
      uColor: { value: null },
      uData: { value: null },
      uTable: { value: table },
      uRamps: { value: ramps },
      uSpriteInk: { value: null },
      uSpriteData: { value: null },
      uFireId: { value: materialId('fire') / 255 },
      uWornId: { value: materialId(FIRST_WORN) / 255 },
    });
    this.glowPass = pass(GLOW_FRAGMENT, {
      uInk: { value: null },
      uPaper: { value: null },
      uPrevious: { value: null },
      uStep: { value: new THREE.Vector2() },
      uFirst: { value: true },
    });
    this.printPass = pass(PRINT_FRAGMENT, {
      uInk: { value: null },
      uPaper: { value: null },
      uGlow: { value: null },
      uAtlas: { value: null },
      uCell: { value: [1, 1] },
      uGrid: { value: [1, 1] },
      uCanvas: { value: new THREE.Vector2() },
      uFade: { value: 1 },
    });
    this.screen.geometry = new THREE.BufferGeometry().setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
    );
    this.screen.frustumCulled = false;
    this.screenScene.add(this.screen);
  }

  /** `cellWidth` and `cellHeight` are in CSS pixels. Returns the aspect ratio for the camera. */
  resize(width: number, height: number, cellWidth: number, cellHeight: number): number {
    const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    this.gl.setPixelRatio(1);
    this.gl.setSize(Math.round(width * ratio), Math.round(height * ratio), false);
    const cell: [number, number] = [Math.round(cellWidth * ratio), Math.round(cellHeight * ratio)];
    this.cols = Math.ceil((width * ratio) / cell[0]);
    this.rows = Math.ceil((height * ratio) / cell[1]);
    this.layer.resize(this.cols, this.rows);

    this.disposeSized();
    this.sceneTarget = target(this.cols * SAMPLES_X, this.rows * SAMPLES_Y, 2, true);
    this.cellTarget = target(this.cols, this.rows, 2);
    this.glowTargets = [target(this.cols, this.rows, 1), target(this.cols, this.rows, 1)];
    this.glowTargets[1].texture.magFilter = THREE.LinearFilter;
    this.spriteInk = dataTexture(this.layer.ink, this.cols, this.rows, THREE.RGBAFormat);
    this.spriteData = dataTexture(this.layer.data, this.cols, this.rows, THREE.RGBAFormat);
    const atlas = new THREE.CanvasTexture(drawAtlas(cell[0], cell[1]));
    atlas.minFilter = THREE.NearestFilter;
    atlas.magFilter = THREE.NearestFilter;
    atlas.generateMipmaps = false;
    this.sized = [
      this.sceneTarget,
      this.cellTarget,
      ...this.glowTargets,
      this.spriteInk,
      this.spriteData,
      atlas,
    ];

    const [color, data] = this.sceneTarget.textures;
    const [ink, paper] = this.cellTarget.textures;
    const cells = this.cellPass.uniforms;
    cells.uColor!.value = color;
    cells.uData!.value = data;
    cells.uSpriteInk!.value = this.spriteInk;
    cells.uSpriteData!.value = this.spriteData;
    this.glowPass.uniforms.uInk!.value = ink;
    this.glowPass.uniforms.uPaper!.value = paper;
    const print = this.printPass.uniforms;
    print.uInk!.value = ink;
    print.uPaper!.value = paper;
    print.uGlow!.value = this.glowTargets[1].texture;
    print.uAtlas!.value = atlas;
    print.uCell!.value = cell;
    print.uGrid!.value = [this.cols, this.rows];
    print.uCanvas!.value.set(this.gl.domElement.width, this.gl.domElement.height);
    return (this.cols * cell[0]) / (this.rows * cell[1]);
  }

  render(scene: THREE.Scene, camera: THREE.Camera) {
    this.spriteInk.needsUpdate = true;
    this.spriteData.needsUpdate = true;
    this.gl.setRenderTarget(this.sceneTarget);
    this.gl.clear();
    this.gl.render(scene, camera);

    this.run(this.cellPass, this.cellTarget);
    const glow = this.glowPass.uniforms;
    glow.uFirst!.value = true;
    glow.uPrevious!.value = null;
    glow.uStep!.value.set(1, 0);
    this.run(this.glowPass, this.glowTargets[0]);
    glow.uFirst!.value = false;
    glow.uPrevious!.value = this.glowTargets[0].texture;
    glow.uStep!.value.set(0, 1);
    this.run(this.glowPass, this.glowTargets[1]);
    this.printPass.uniforms.uFade!.value = this.fade;
    this.run(this.printPass, null);
  }

  private run(material: THREE.ShaderMaterial, into: THREE.WebGLRenderTarget | null) {
    this.screen.material = material;
    this.gl.setRenderTarget(into);
    this.gl.render(this.screenScene, this.screenCamera);
  }

  private disposeSized() {
    for (const item of this.sized) item.dispose();
    this.sized = [];
  }

  dispose() {
    this.disposeSized();
    for (const texture of this.fixed) texture.dispose();
    for (const material of [this.cellPass, this.glowPass, this.printPass]) material.dispose();
    this.screen.geometry.dispose();
    this.gl.dispose();
  }
}
