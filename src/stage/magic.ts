import * as THREE from 'three';
import { GLYPHS } from '../../content/world';
import { ALPHABET } from '../engine/letters';
import type { Session } from '../game/session';
import type { RubbingId } from '../game/story';
import { SENTINEL, surfaceAt } from '../world/level';
import { GROVE, onBridge } from '../world/terrain';
import { hammerBlow } from '../world/acting';
import { FIRE_HEIGHT, type Buildings } from './buildings';
import { PALETTE } from './air';
import { Sparks } from './sparks';

const RUNE = new THREE.Color(PALETTE.rune).multiplyScalar(1.7);
const EMBER = new THREE.Color('#ff9440').multiplyScalar(2.2);
const GOLD = new THREE.Color('#ffd79a').multiplyScalar(1.8);
const RED = new THREE.Color('#ff5a40').multiplyScalar(1.8);
const DUST = new THREE.Color('#8b7a66');
const SMOKE = new THREE.Color('#8d9296');
const DROP = new THREE.Color('#b9c9c9');
const LEAVES = ['#a8803c', '#8f5f32', '#7d7a3a'].map((hex) => new THREE.Color(hex));
const MOTE = new THREE.Color('#ffe2ad').multiplyScalar(0.9);

const any = (list: string) => list[Math.floor(Math.random() * list.length)]!;
const about = (wide: number) => (Math.random() - 0.5) * 2 * wide;

/** What the traveller wakes in the air. It watches the game and remembers what it saw. */
export class Magic {
  readonly light = new Sparks(900, true);
  readonly dust = new Sparks(260, false);
  private gait = 0;

  private mood = '';
  private foeHealth = 100;
  private stance = '';
  private time = 0;
  private owed: Record<string, number> = {};
  private seen: Session | null = null;

  constructor(private readonly buildings: Buildings) {}

  /** So many each second, whatever the pace of the pictures. */
  private each(id: string, rate: number, dt: number, make: () => void) {
    let owed = (this.owed[id] ?? Math.random()) + rate * dt;
    for (; owed >= 1; owed--) make();
    this.owed[id] = owed;
  }

  update(
    game: Session | null,
    eye: THREE.Vector3,
    hands: { me: THREE.Vector3; edric: THREE.Vector3; foe: THREE.Vector3[] },
    time: number,
    dt: number,
    amount: number,
  ) {
    const before = this.time;
    this.time = time;
    if (dt > 0) {
      this.air(eye, dt * amount);
      if (game) this.follow(game, hands, dt, amount);
      if (hammerBlow(before, this.time) && eye.distanceTo(hands.edric) < 16)
        for (let i = 0; i < 7; i++)
          this.light.throw({
            at: hands.edric.clone(),
            go: [about(1.2), 0.6 + Math.random(), about(1.2)],
            life: 0.25 + Math.random() * 0.3,
            size: 0.012,
            color: EMBER,
            lift: -5,
          });
    }
    this.light.update(dt);
    this.dust.update(dt);
  }

  private air(eye: THREE.Vector3, dt: number) {
    this.buildings.smoke.forEach((mouth, i) => {
      if (eye.distanceTo(mouth) > 110) return;
      this.each(`smoke${i}`, 2.1, dt, () =>
        this.dust.throw({
          at: mouth.clone().add(new THREE.Vector3(about(0.15), 0.1, about(0.15))),
          go: [0.32 + about(0.1), 0.85 + about(0.15), 0.12],
          life: 9,
          size: 0.32,
          grow: 0.3,
          color: SMOKE,
          alpha: 0.2,
          spin: about(0.25),
          drag: 0.09,
        }),
      );
    });
    // Specks that catch the light, near the eye.
    this.each('motes', 7, dt, () =>
      this.light.throw({
        at: eye.clone().add(new THREE.Vector3(about(11), about(3), about(11))),
        go: [0.25 + about(0.15), about(0.08), 0.1 + about(0.1)],
        life: 5 + Math.random() * 3,
        size: 0.011 + Math.random() * 0.009,
        color: MOTE,
        alpha: 0.5,
      }),
    );
    const wood = Math.hypot(eye.x - GROVE[0], eye.z - GROVE[1]);
    if (wood < 34)
      this.each('leaves', 5, dt, () =>
        this.dust.throw({
          at: eye.clone().add(new THREE.Vector3(about(13), 3.5 + about(2), about(13))),
          go: [0.5 + about(0.4), -0.65, about(0.5)],
          life: 6,
          size: 0.045,
          color: LEAVES[Math.floor(Math.random() * 3)]!,
          alpha: 0.9,
          spin: about(3),
        }),
      );
    if (eye.distanceTo(this.buildings.hearth) < 16)
      this.each('hearth', 9, dt, () =>
        this.light.throw({
          at: this.buildings.hearth.clone().add(new THREE.Vector3(about(0.16), 0.15, about(0.34))),
          go: [about(0.08), 0.7 + Math.random() * 0.6, about(0.08)],
          life: 0.7 + Math.random() * 0.6,
          size: 0.012,
          color: EMBER,
        }),
      );
  }

  /** A letter that rises and turns round something. */
  letter(at: THREE.Vector3, text: string, color: THREE.Color, wide = 0.3, size = 0.075) {
    this.light.throw({
      at: at.clone().add(new THREE.Vector3(about(wide), about(wide), about(wide))),
      go: [about(0.25), 0.25 + Math.random() * 0.55, about(0.25)],
      life: 1.3 + Math.random() * 1.5,
      size: size * (0.7 + Math.random() * 0.6),
      color,
      letter: any(text),
      drag: 0.5,
      spin: about(0.6),
    });
  }

  private follow(
    game: Session,
    hands: { me: THREE.Vector3; foe: THREE.Vector3[] },
    dt: number,
    amount: number,
  ) {
    const { story, me, duel, gesture } = game;
    if (this.seen !== game) {
      this.seen = game;
      this.gait = game.gait;
      this.mood = this.stance = '';
      this.foeHealth = 100;
    }
    const pace = Math.hypot(me.vx, me.vz);
    if (Math.floor(game.gait) !== Math.floor(this.gait) && pace > 2.4) this.step(game, amount);
    this.gait = game.gait;

    // While it is being copied, the inscription goes from the stone to the notebook.
    const panels = this.buildings.panels;
    if (gesture?.kind === 'rub') {
      const id = story.rubbings.at(-1) as RubbingId;
      const panel = panels[id];
      this.each('rub', 26 * Math.sin(Math.min(1, gesture.time / 2.2) * Math.PI), dt, () => {
        const from = panel.at.clone().addScaledVector(panel.front, 0.06);
        const to = hands.me.clone().sub(from);
        this.light.throw({
          at: from.add(new THREE.Vector3(about(0.25), about(0.5), about(0.25))),
          go: [to.x * 0.75 + about(0.2), to.y * 0.75 + 0.35, to.z * 0.75 + about(0.2)],
          life: 1.3,
          size: 0.05,
          color: RUNE,
          letter: any(GLYPHS[id].glyph),
          drag: 0.4,
          spin: about(1),
        });
      });
    }

    this.guard(game, hands, dt, amount);

    if (story.stone === 'free' && game.settled > 1.5)
      this.each('stone', 5, dt, () =>
        this.letter(
          this.buildings.panels.stone.mesh.getWorldPosition(new THREE.Vector3()),
          '*~',
          RUNE,
          0.25,
          0.05,
        ),
      );
    if (game.scene.kind === 'ritual') this.ritual(game.scene.time, dt, amount);
    else if (story.stone === 'placed') this.each('fire', 14, dt * amount, () => this.flame(0.35));
    if (duel?.me.stance !== this.stance) {
      if (duel?.me.stance === 'dodge')
        for (let i = 0; i < 6; i++) this.puff(me.x, me.y, me.z, 0.28);
      this.stance = duel?.me.stance ?? '';
    }
  }

  private step(game: Session, amount: number) {
    const { me } = game;
    const surface = surfaceAt(me.x, me.z, me.y, onBridge(me.x, me.z));
    if (surface === 'water')
      for (let i = 0; i < 9 * amount; i++)
        this.dust.throw({
          at: new THREE.Vector3(me.x + about(0.15), 0.05, me.z + about(0.15)),
          go: [me.vx * 0.3 + about(0.8), 1.2 + Math.random(), me.vz * 0.3 + about(0.8)],
          life: 0.45,
          size: 0.025,
          color: DROP,
          alpha: 0.7,
          lift: -7,
        });
    else if (surface === 'earth') this.puff(me.x, me.y, me.z, 0.13);
  }

  private puff(x: number, y: number, z: number, alpha: number) {
    this.dust.throw({
      at: new THREE.Vector3(x + about(0.15), y + 0.06, z + about(0.15)),
      go: [about(0.35), 0.22, about(0.35)],
      life: 1.1,
      size: 0.12,
      grow: 0.34,
      color: DUST,
      alpha,
      drag: 1.4,
      spin: about(0.6),
    });
  }

  private guard(
    game: Session,
    hands: { me: THREE.Vector3; foe: THREE.Vector3[] },
    dt: number,
    amount: number,
  ) {
    const { duel, story, scene, settled } = game;
    const bones = hands.foe;
    const somewhere = () => bones[Math.floor(Math.random() * bones.length)]!;
    if (duel) {
      const { foe } = duel;
      if (foe.mood !== this.mood) {
        if (foe.mood === 'strike' && foe.blow === 'slam') this.quake(foe.x, foe.z, foe.yaw, game);
        if (foe.mood === 'fallen') this.burst(bones, amount);
        this.mood = foe.mood;
      }
      if (foe.health < this.foeHealth) {
        const at = hands.me.clone().lerp(new THREE.Vector3(foe.x, hands.me.y, foe.z), 0.62);
        for (let i = 0; i < 16; i++)
          this.light.throw({
            at: at.clone(),
            go: [about(2.6), about(1.6) + 1.2, about(2.6)],
            life: 0.3 + Math.random() * 0.35,
            size: 0.016,
            color: GOLD,
            lift: -7,
          });
        for (let i = 0; i < 6; i++) this.letter(at, ALPHABET, RUNE, 0.2, 0.08);
      }
      this.foeHealth = foe.health;
      if (foe.mood === 'rising')
        this.each('rise', 38, dt * amount, () => this.letter(somewhere(), 'ORTHAVEL', RUNE));
      if (foe.mood === 'windup')
        this.each('wind', 34, dt * amount, () => this.letter(somewhere(), 'ORTHAVEL', RED, 0.2));
      if (foe.mood === 'stalk')
        this.each('stalk', 7, dt * amount, () =>
          this.letter(somewhere(), 'ORTHAVEL', RUNE, 0.25, 0.06),
        );
    } else {
      this.mood = '';
      this.foeHealth = 100;
      if (scene.kind === 'naming')
        this.each('naming', 6 + scene.said.length * 22, dt * amount, () =>
          this.letter(somewhere(), 'ORTHAVEL', RUNE),
        );
      else if (story.sentinel === 'named' && settled < 5)
        this.each('named', 46 * (1 - settled / 5), dt * amount, () =>
          this.letter(somewhere(), 'ORTHAVEL', GOLD, 0.4),
        );
      else if (
        story.sentinel === 'asleep' &&
        Math.hypot(game.me.x - SENTINEL.x, game.me.z - SENTINEL.z) < 22
      )
        this.each('asleep', 1.4, dt * amount, () =>
          this.letter(somewhere(), 'ORTHAVEL', RUNE, 0.2, 0.05),
        );
    }
  }

  /** He comes undone: every letter that held him goes its own way. */
  private burst(bones: readonly THREE.Vector3[], amount: number) {
    for (let i = 0; i < 260 * amount; i++) {
      const at = bones[i % bones.length]!;
      this.light.throw({
        at: at.clone().add(new THREE.Vector3(about(0.25), about(0.25), about(0.25))),
        go: [about(1.5), 0.5 + Math.random() * 2, about(1.5)],
        life: 1.5 + Math.random() * 2.8,
        size: 0.05 + Math.random() * 0.07,
        color: Math.random() < 0.3 ? GOLD : RUNE,
        letter: any('ORTHAVEL'),
        drag: 0.9,
        lift: 0.35,
        spin: about(1.6),
      });
    }
    for (let i = 0; i < 22; i++) {
      const at = bones[i % bones.length]!;
      this.puff(at.x, at.y, at.z, 0.32);
    }
  }

  private quake(x: number, z: number, yaw: number, game: Session) {
    const [ax, az] = [x + Math.sin(yaw) * 2.1, z - Math.cos(yaw) * 2.1];
    for (let i = 0; i < 14; i++) this.puff(ax + about(0.8), game.me.y, az + about(0.8), 0.4);
  }

  private flame(wide: number) {
    this.light.throw({
      at: this.buildings.fire.clone().add(new THREE.Vector3(about(wide), 0, about(wide))),
      go: [about(0.4) + 0.3, 1.6 + Math.random() * 1.6, about(0.4)],
      life: 0.9 + Math.random() * 1.4,
      size: 0.03,
      color: EMBER,
      lift: 0.4,
    });
  }

  /** The letters climb round the tower until there is fire above. */
  private ritual(time: number, dt: number, amount: number) {
    const { fire } = this.buildings;
    const foot = fire.y - FIRE_HEIGHT + 0.4;
    if (time < 6)
      this.each('climb', 95 * Math.min(1, time), dt * amount, () => {
        const turn = Math.random() * Math.PI * 2;
        const far = 1.15 + Math.random() * 0.5;
        this.light.throw({
          at: new THREE.Vector3(
            fire.x + Math.cos(turn) * far,
            foot + Math.random() * 1.5,
            fire.z + Math.sin(turn) * far,
          ),
          go: [-Math.sin(turn) * 1.3, 3.6 + Math.random() * 1.4, Math.cos(turn) * 1.3],
          life: 2.6,
          size: 0.09,
          color: Math.random() < 0.35 ? GOLD : RUNE,
          letter: any('ORTHAVEL*~'),
          drag: 0.12,
          spin: about(0.8),
        });
      });
    if (time > 3) this.each('fire', 60, dt * amount, () => this.flame(0.5));
  }
}
