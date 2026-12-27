import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CLIPS, type Act, type ClipId, type Half } from '../world/acting';

/** Bones that walk; the rest hold swords. */
const LEGS = /^(pelvis|thigh|calf|foot|ball)/;

/** The movements that every body shares. */
export class Repertoire {
  private readonly clips: ReadonlyMap<string, THREE.AnimationClip>;
  /** How high the hips are in the file, to fit them to each body. */
  private readonly hips: number;

  constructor(file: GLTF) {
    this.clips = new Map(file.animations.map((clip) => [clip.name, clip]));
    this.hips = file.scene.getObjectByName('pelvis')!.position.length();
  }

  cut(name: ClipId, half: Half | undefined, hips: number): THREE.AnimationClip {
    const source = this.clips.get(name);
    if (!source) throw new Error(`clips.glb: ${name}`);
    const clip = source.clone();
    clip.name = `${name}-${half ?? 'whole'}`;
    clip.tracks = clip.tracks.filter((track) => {
      const [bone, what] = track.name.split('.') as [string, string];
      // The game moves the body over the ground: the clip only bends it.
      if (what !== 'quaternion' && track.name !== 'pelvis.position') return false;
      return !half || LEGS.test(bone) === (half === 'legs');
    });
    for (const track of clip.tracks)
      if (track.name === 'pelvis.position')
        track.values = track.values.map((v) => v * (hips / this.hips));
    return clip;
  }
}

/** Someone with bones, who does what `acting` says. */
export class Body {
  readonly root = new THREE.Group();
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions = new Map<string, { action: THREE.AnimationAction; weight: number }>();
  private readonly hips: number;
  private readonly head: THREE.Object3D | null;
  private readonly glance = { yaw: 0, pitch: 0 };

  constructor(
    file: GLTF,
    private readonly repertoire: Repertoire,
    rim = 0.18,
  ) {
    this.root.add(file.scene);
    this.mixer = new THREE.AnimationMixer(file.scene);
    this.hips = this.bone('pelvis').position.length();
    this.head = file.scene.getObjectByName('Head') ?? null;
    file.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.castShadow = o.receiveShadow = true;
      // Its box is that of the first pose: it would vanish when it lies down.
      o.frustumCulled = false;
      const material = o.material as THREE.MeshStandardMaterial;
      if (rim > 0) edge(material, rim);
    });
  }

  bone(name: string): THREE.Object3D {
    const bone = this.root.getObjectByName(name);
    if (!bone) throw new Error(`There is no bone ${name}`);
    return bone;
  }

  put(x: number, y: number, z: number, yaw: number) {
    this.root.position.set(x, y, z);
    // The game counts from the north; the models look to the south.
    this.root.rotation.y = Math.PI - yaw;
  }

  pose(act: Act, dt: number) {
    const share = act.fade <= 0 ? 1 : 1 - Math.exp((-3 * dt) / act.fade);
    const wanted = new Map<string, number>();
    for (const part of act.parts) {
      if (part.weight <= 0.001) continue;
      const id = `${part.clip}-${part.half ?? 'whole'}`;
      let entry = this.actions.get(id);
      if (!entry) {
        const clip = this.repertoire.cut(part.clip, part.half, this.hips);
        const action = this.mixer.clipAction(clip);
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
        action.play();
        entry = { action, weight: 0 };
        this.actions.set(id, entry);
      }
      entry.action.time = Math.min(part.at, CLIPS[part.clip] - 0.001);
      wanted.set(id, part.weight);
    }
    for (const [id, entry] of this.actions) {
      entry.weight += ((wanted.get(id) ?? 0) - entry.weight) * share;
      if (entry.weight < 0.002 && !wanted.has(id)) entry.weight = 0;
      entry.action.enabled = entry.weight > 0;
      entry.action.paused = true;
      entry.action.setEffectiveWeight(entry.weight);
    }
    this.mixer.update(0);
  }

  /** Turns the head towards something, as far as a neck goes. */
  watch(target: THREE.Vector3 | null, yaw: number, dt: number) {
    if (!this.head) return;
    let [toYaw, toPitch] = [0, 0];
    const eyes = this.head.getWorldPosition(new THREE.Vector3());
    if (target) {
      const [dx, dy, dz] = [target.x - eyes.x, target.y - eyes.y, target.z - eyes.z];
      const turn = Math.atan2(dx, -dz) - yaw;
      toYaw = Math.atan2(Math.sin(turn), Math.cos(turn));
      toPitch = Math.atan2(dy, Math.hypot(dx, dz));
      if (Math.abs(toYaw) > 1.9) toYaw = toPitch = 0;
      toYaw = THREE.MathUtils.clamp(toYaw, -0.85, 0.85);
      toPitch = THREE.MathUtils.clamp(toPitch, -0.4, 0.4);
    }
    const share = 1 - Math.exp(-5 * dt);
    this.glance.yaw += (toYaw - this.glance.yaw) * share;
    this.glance.pitch += (toPitch - this.glance.pitch) * share;
    if (Math.abs(this.glance.yaw) + Math.abs(this.glance.pitch) < 0.002) return;
    const side = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
    const turn = new THREE.Quaternion()
      .setFromAxisAngle(new THREE.Vector3(0, 1, 0), -this.glance.yaw)
      .multiply(new THREE.Quaternion().setFromAxisAngle(side, this.glance.pitch));
    const above = this.head.parent!.getWorldQuaternion(new THREE.Quaternion());
    this.head.quaternion.premultiply(above.clone().invert().multiply(turn).multiply(above));
    this.head.updateMatrixWorld(true);
  }
}

/** A little light of its own and a cool edge, so that it stands out in the evening. */
function edge(material: THREE.MeshStandardMaterial, strength: number) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      /* glsl */ `#include <lights_fragment_end>
      float rim = pow(1.0 - saturate(dot(normal, geometryViewDir)), 3.0);
      totalEmissiveRadiance += diffuseColor.rgb * 0.05 + vec3(0.8, 0.95, 1.1) * rim * ${strength.toFixed(3)};`,
    );
  };
  material.customProgramCacheKey = () => `edge-${strength}`;
}
