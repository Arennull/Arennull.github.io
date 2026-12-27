import * as THREE from 'three';
import { clock, ink } from './air';

/** A fire: a sheet that always faces the eye, and in it tongues that rise. */
export class Fire {
  readonly mesh: THREE.Mesh;
  readonly power = { value: 1 };

  constructor(at: THREE.Vector3, width: number, height: number, noise: THREE.Texture) {
    const geometry = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    this.mesh = new THREE.Mesh(
      geometry,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uNoise: { value: noise },
          uTime: clock,
          uPower: this.power,
          uSize: { value: new THREE.Vector2(width, height) },
        },
        vertexShader: /* glsl */ `
          uniform vec2 uSize;
          uniform float uPower;
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec3 root = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
            vec3 side = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
            vec3 world = root + side * position.x * uSize.x + vec3(0.0, position.y * uSize.y * (0.4 + 0.6 * uPower), 0.0);
            gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D uNoise;
          uniform float uTime, uPower;
          varying vec2 vUv;
          void main() {
            vec2 p = vec2(vUv.x * 2.0 - 1.0, vUv.y);
            float lick = texture2D(uNoise, vec2(p.x * 0.16, p.y * 0.13 - uTime * 0.21)).r - 0.5;
            float fine = texture2D(uNoise, vec2(p.x * 0.4 + 0.3, p.y * 0.3 - uTime * 0.46)).g - 0.5;
            p.x += (lick * 1.5 + fine * 0.5) * p.y;
            float wide = 0.62 * pow(clamp(1.0 - p.y, 0.0, 1.0), 0.75) * smoothstep(-0.06, 0.12, p.y);
            float body = 1.0 - smoothstep(wide * 0.35, wide + 0.02, abs(p.x) + fine * 0.22);
            body *= 1.0 - smoothstep(0.55, 1.0, p.y + lick * 0.7);
            vec3 c = mix(${ink('#ff5a16', 1.7)}, ${ink('#ffc46b', 3.4)}, smoothstep(0.25, 0.95, body * (1.15 - p.y)));
            gl_FragColor = vec4(c, clamp(body, 0.0, 1.0) * uPower);
          }`,
      }),
    );
    this.mesh.position.copy(at);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
  }
}

/** The light of the beacon that goes round the valley, as if the air could be seen. */
export class Beam {
  readonly group = new THREE.Group();
  readonly light = new THREE.SpotLight('#ffcf8d', 0, 260, 0.2, 0.75, 0.75);
  private readonly power = { value: 0 };
  private readonly air: THREE.Mesh;

  constructor(at: THREE.Vector3) {
    const length = 210;
    const cone = new THREE.CylinderGeometry(22, 1.5, length, 24, 1)
      .translate(0, length / 2, 0)
      .rotateX(Math.PI / 2);
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uPower: this.power },
      vertexShader: /* glsl */ `
        varying vec3 vSeen, vFrom, vAxis;
        varying float vFar;
        void main() {
          vFar = position.z / ${length}.0;
          vec4 eye = modelViewMatrix * vec4(position, 1.0);
          vSeen = eye.xyz;
          vFrom = (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          vAxis = mat3(modelViewMatrix) * vec3(0.0, 0.0, 1.0);
          gl_Position = projectionMatrix * eye;
        }`,
      // How much lit air each line of sight goes through: by how near it passes to the axis.
      fragmentShader: /* glsl */ `
        uniform float uPower;
        varying vec3 vSeen, vFrom, vAxis;
        varying float vFar;
        void main() {
          vec3 ray = normalize(vSeen), axis = normalize(vAxis);
          float along = dot(ray, axis);
          float across = max(1.0 - along * along, 0.004);
          float t = (dot(vFrom, ray) - along * dot(vFrom, axis)) / across;
          float s = clamp((along * dot(vFrom, ray) - dot(vFrom, axis)) / across, 0.0, ${length}.0);
          vec3 gap = ray * max(t, 0.0) - vFrom - axis * s;
          float wide = 0.35 + s * ${(15 / length).toFixed(4)} * 0.55;
          float near = exp(-dot(gap, gap) / (wide * wide));
          float lit = near * min(1.0 / sqrt(across), 3.0) * exp(-s / 85.0) * (1.0 - smoothstep(0.35, 0.98, vFar));
          gl_FragColor = vec4(${ink('#ffcd86', 1.5)}, clamp(lit * 0.3, 0.0, 1.0) * uPower);
        }`,
    });
    this.air = new THREE.Mesh(cone, material);
    this.air.frustumCulled = false;
    this.air.renderOrder = 7;
    this.group.position.copy(at);
    this.group.add(this.air, this.light, this.light.target);
    // What is seen in the air goes almost level; what it lights is the ground.
    this.light.target.position.set(0, -17, 100);
  }

  /** `yaw` as in the game: 0 is north and grows to the east. */
  update(power: number, yaw: number) {
    this.power.value = power;
    // Only the air is hidden: a light that appears makes every material be built again.
    this.air.visible = power > 0.001;
    this.light.intensity = power * 1500;
    this.group.rotation.set(0, Math.PI - yaw, 0);
    this.air.rotation.x = 0.03;
  }
}
