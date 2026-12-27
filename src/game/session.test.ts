import { describe, expect, it } from 'vitest';
import shapes from '../world/structures.json';
import { ALTAR, NPCS, SENTINEL, THINGS, WORKSHOP } from '../world/level';
import { BRIDGE, FORK, GROVE, LOOKOUT, RUINS, VILLAGE } from '../world/terrain';
import { Valley } from '../world/valley';
import { heading } from './duel';
import { IDLE, RITUAL_SECONDS, Session, type Cue, type Intent } from './session';
import { NAME_ORDER, newStory, objective } from './story';

const valley = new Valley(shapes);
const DT = 1 / 60;

/** Plays with the same wishes a person has: walk there, press the button, answer. */
class Player {
  cues: Cue[] = [];
  game: Session;
  constructor(game = new Session(valley)) {
    this.game = game;
  }
  tick(intent: Partial<Intent> = {}, yaw = 0) {
    this.game.tick({ ...IDLE, ...intent }, yaw, DT);
    this.cues.push(...this.game.takeCues());
  }
  wait(seconds: number) {
    for (let t = 0; t < seconds; t += DT) this.tick();
  }
  go(x: number, z: number, near = 1.2) {
    const { me } = this.game;
    for (let i = 0; i < 60 * 60; i++) {
      if (Math.hypot(x - me.x, z - me.z) < near) return;
      this.tick({ y: 1, run: true }, heading(x - me.x, z - me.z));
    }
    throw new Error(`Stuck at ${me.x.toFixed(1)}, ${me.z.toFixed(1)} on the way to ${x}, ${z}`);
  }
  along(...spots: (readonly [number, number])[]) {
    for (const [x, z] of spots) this.go(x, z);
  }
  use(kind: string, id?: string) {
    const offer = this.game.offer();
    expect(offer).toMatchObject(id ? { kind, id } : { kind });
    this.tick({ interact: true });
  }
  /** Listens to the end, always giving the first answer. */
  listen() {
    for (let i = 0; i < 40 && this.game.scene.kind !== 'walk'; i++) this.game.next(0);
    expect(this.game.scene.kind).toBe('walk');
    this.cues.push(...this.game.takeCues());
  }
}

const SOUTH = [BRIDGE[0], BRIDGE[1] + 14] as const;
const NORTH = [BRIDGE[0], BRIDGE[1] - 14] as const;
const GATE = [RUINS[0], RUINS[1] + 16] as const;
const UPHILL = [FORK, [-3, -30], [6, -41], [2, -52], [-6, -60], GATE] as const;
const thing = (kind: string, id: string) =>
  THINGS.find((t) => t.kind === kind && 'id' in t && t.id === id)!;

function meetEveryone(p: Player) {
  p.along([13, 84], [6, 74], [5, 63], VILLAGE, [0, 40], [3, 28]);
  p.go(NPCS.mara.x, NPCS.mara.z, 2);
  p.use('talk', 'mara');
  p.listen();
  expect(objective(p.game.story)).toBe('see_edric');
  p.along([0, 40], [6, WORKSHOP.z], [WORKSHOP.x - 2.6, WORKSHOP.z]);
  p.go(NPCS.edric.x, NPCS.edric.z, 1.9);
  p.use('talk', 'edric');
  p.listen();
  expect(objective(p.game.story)).toBe('learn_name');
  p.along([WORKSHOP.x - 2.6, WORKSHOP.z], [6, WORKSHOP.z], [0, 40], [3, 28]);
}
function rubEverything(p: Player) {
  for (const [id, way, back] of [
    ['bridge', [SOUTH], [SOUTH, NORTH, FORK]],
    [
      'grove',
      [[-10, -21], [-24, -20], [-36, -27], GROVE],
      [[-36, -27], [-24, -20], [-10, -21], FORK],
    ],
    [
      'lookout',
      [[16, -22], [30, -19], [42, -27], [54, -24], LOOKOUT],
      [
        [54, -24],
        [42, -27],
        [30, -19],
        [16, -22],
      ],
    ],
  ] as const) {
    p.along(...way);
    const at = thing('rub', id);
    p.go(at.x, at.z, 1.9);
    p.use('rub', id);
    p.wait(2.4);
    p.along(...back);
  }
  expect(objective(p.game.story)).toBe('face_sentinel');
}
function climb(p: Player) {
  p.along(...UPHILL, [SENTINEL.x, SENTINEL.z + 5]);
  p.go(SENTINEL.x, SENTINEL.z, 2.6);
  p.use('sentinel');
}
function finish(p: Player) {
  p.wait(3);
  p.go(p.game.stone.x, p.game.stone.z, 1.6);
  p.use('stone');
  p.wait(1.2);
  p.go(SENTINEL.x + 3.4, SENTINEL.z);
  p.go(ALTAR[0], ALTAR[1], 2.2);
  p.use('altar');
  p.wait(2 + RITUAL_SECONDS);
  expect(p.cues.some((c) => c.type === 'beacon')).toBe(true);
  expect(objective(p.game.story)).toBe('return_to_mara');
  p.along([SENTINEL.x + 3.4, SENTINEL.z], GATE, ...[...UPHILL].reverse(), NORTH, SOUTH);
  p.go(NPCS.mara.x, NPCS.mara.z, 2);
  p.use('talk', 'mara');
  p.listen();
  expect(p.game.story.ended).toBe(true);
}
/** Waits for the blow, rolls out of it and answers. */
function win(p: Player) {
  for (let i = 0; i < 60 * 240 && p.game.duel; i++) {
    const { duel, me } = p.game;
    if (!duel) return;
    const { foe } = duel;
    const to = heading(foe.x - me.x, foe.z - me.z);
    const far = Math.hypot(foe.x - me.x, foe.z - me.z);
    const open = foe.mood === 'recover' || foe.mood === 'stagger';
    const late = foe.mood === 'windup' && foe.time > (foe.blow === 'slam' ? 1.15 : 0.85);
    if (late) p.tick({ dodge: true, y: -1 }, to);
    else if (open && far < 2.2) p.tick({ attack: true }, to);
    else if (open) p.tick({ y: 1, run: true }, to);
    else p.tick({}, to);
  }
}

describe('the whole chapter, played', () => {
  it('is won by saying his name', () => {
    const p = new Player();
    meetEveryone(p);
    rubEverything(p);
    climb(p);
    expect(p.game.encounterChoices()).toContain('name');
    p.game.decide('name');
    for (const id of NAME_ORDER) p.game.say(id);
    expect(p.game.story.sentinel).toBe('named');
    p.listen();
    finish(p);
    expect(p.game.story.health).toBe(100);
    expect(p.game.played).toBeLessThan(15 * 60);
  });

  it('is won by fighting, without having met anyone', () => {
    const p = new Player();
    p.along([13, 84], [6, 74], [5, 63], VILLAGE, [0, 40], [3, 28], SOUTH, NORTH);
    climb(p);
    while (p.game.encounterChoices().length === 0) p.game.next();
    expect(p.game.encounterChoices()).not.toContain('name');
    p.game.decide('force');
    win(p);
    expect(p.game.story.sentinel).toBe('broken');
    p.listen();
    finish(p);
  });

  it('losing costs the climb and nothing else', () => {
    const p = new Player(
      new Session(valley, {
        story: { ...newStory(), met: ['mara'], rubbings: ['bridge'] },
        position: [SENTINEL.x, 0, SENTINEL.z + 2.4],
        yaw: 0,
        played: 0,
      }),
    );
    p.use('sentinel');
    while (p.game.encounterChoices().length === 0) p.game.next();
    p.game.decide('force');
    p.wait(1);
    p.game.story = { ...p.game.story, health: 20 };
    // Leaving half way is as if it had not begun.
    expect(p.game.record().story).toMatchObject({ health: 100, sentinel: 'asleep' });
    for (let i = 0; i < 60 * 90 && !p.cues.some((c) => c.type === 'woke'); i++) p.tick();
    expect(p.cues.some((c) => c.type === 'woke')).toBe(true);
    p.wait(2);
    p.listen();
    expect(p.game.story).toMatchObject({ health: 100, sentinel: 'asleep', rubbings: ['bridge'] });
    expect(Math.hypot(p.game.me.x - RUINS[0], p.game.me.z - RUINS[1])).toBeGreaterThan(14);
    expect(p.game.record().story).toBe(p.game.story);
  });

  it('a wrong name is forgiven once', () => {
    const p = new Player(
      new Session(valley, {
        story: { ...newStory(), rubbings: [...NAME_ORDER] },
        position: [SENTINEL.x, 0, SENTINEL.z + 2.4],
        yaw: 0,
        played: 0,
      }),
    );
    p.use('sentinel');
    p.game.decide('name');
    for (const id of [...NAME_ORDER].reverse()) p.game.say(id);
    p.game.next();
    expect(p.game.scene.kind).toBe('naming');
    for (const id of [...NAME_ORDER].reverse()) p.game.say(id);
    p.game.next();
    expect(p.game.duel).not.toBeNull();
  });

  it('bread is found, kept and eaten when it is needed', () => {
    const at = thing('loaf', 'market');
    const p = new Player();
    p.along([13, 84], [6, 74], [5, 63]);
    p.go(at.x, at.z, 2);
    p.use('loaf', 'market');
    p.wait(1.2);
    expect(p.game.story.bread).toBe(1);
    p.tick({ eat: true });
    p.wait(2);
    expect(p.game.story.bread).toBe(1);
    expect(p.game.offer()?.kind).not.toBe('loaf');
  });

  it('walking sounds different on each ground', () => {
    const p = new Player();
    p.along([13, 84], [6, 74], [5, 63], VILLAGE, [0, 40], [3, 28], SOUTH, NORTH);
    const surfaces = new Set(p.cues.flatMap((c) => (c.type === 'step' ? [c.surface] : [])));
    expect(surfaces).toContain('stone');
    expect(surfaces.has('earth') || surfaces.has('grass')).toBe(true);
    expect(p.cues.filter((c) => c.type === 'place').length).toBeGreaterThanOrEqual(2);
  });
});
