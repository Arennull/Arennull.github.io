import type { Audio, Echo, Place } from '../engine/audio';
import type { Cue, Session } from '../game/session';
import { FULL_HEALTH, NAME_ORDER } from '../game/story';
import {
  ALTAR,
  HOME_DOORS,
  inWorkshop,
  NPCS,
  THINGS,
  WORKSHOP,
  WORKSHOP_DOOR,
  type Zone,
} from '../world/level';
import { BRIDGE, riverDistance, riverZ, RUINS, smoothstep, WATER_LEVEL } from '../world/terrain';

/** What everything sounds like: turns what happens in the game into sound. */

const HEARTH = inWorkshop(2.6, -2.2);
/** D, F and A over a low D: the name is a chord, and the beacon the same chord, open. */
const NAME_TONES = { bridge: 146.8, grove: 220, lookout: 293.7 } as const;
const ECHO: Record<Zone, Echo> = {
  workshop: 'room',
  ruins: 'ruins',
  grove: 'trees',
  road: 'valley',
  village: 'valley',
  river: 'valley',
  lookout: 'valley',
};
const WELL = THINGS.find((thing) => thing.kind === 'look' && thing.id === 'well')!;
const MARKS = THINGS.filter((thing) => thing.kind === 'rub');
/** Metres he walks between one foot and the other. */
const STONE_STRIDE = 0.95;
/** Below this share of health the heart is heard. */
const WEAK = 0.35;

const between = (from: number, to: number) => from + Math.random() * (to - from);
const away = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z);

export class Soundscape {
  private hammerIn = 1;
  private bellIn = 40;
  private quiet = 0;
  private beatIn = 0;
  private beat = 0;
  /** Seconds until each of the small things of the valley sounds again. */
  private readonly next = { door: 12, pebble: 5, whistle: 4, mark: 2, drip: 1, cloth: 6, creak: 8 };
  private heartIn = 0;
  /** A door that someone has opened and has yet to close. */
  private ajar: { at: Place; closes: number } | null = null;
  private foeWalked = 0;
  private foeAt: { x: number; z: number } | null = null;

  constructor(private readonly audio: Audio) {}

  title() {
    void this.audio.music('title');
    this.audio.walls('outside', 0);
    this.audio.echo(null);
    this.audio.bed('brook', 0);
    this.audio.bed('wind_trees', 0);
    this.audio.bed('wind', 0.5);
    this.audio.bed('forest', 0.35);
    this.audio.bed('river', 0);
    this.audio.bed('fire', 0);
  }

  /** What sounds by itself, from where the camera is. */
  live(game: Session, eye: Place, yaw: number, dt: number) {
    const { audio } = this;
    const { me, zone } = game;
    const inside = zone === 'workshop';
    audio.hear(eye, yaw);
    // Through the open door comes a little of the other side.
    audio.walls(inside ? 'inside' : 'outside', 1 - smoothstep(1, 7, away(me, WORKSHOP_DOOR)));
    audio.echo(ECHO[zone]);

    // The whole river sounds, but mostly its nearest water.
    const x = me.x;
    const water = { x, y: WATER_LEVEL, z: riverZ(x) };
    audio.bed('river', riverDistance(me.x, me.z) < 90 ? 1 : 0, water, 9);
    // Under the arches the water has less room, and says so.
    const piers = { x: BRIDGE[0], y: WATER_LEVEL, z: BRIDGE[1] };
    audio.bed('brook', away(me, piers) < 40 ? 1 : 0, piers, 5);
    const wood = zone === 'grove' ? 1 : zone === 'ruins' ? 0.12 : 0.45;
    audio.bed('forest', wood);
    const high = smoothstep(6, 24, me.y);
    const gust = 0.75 + 0.25 * Math.sin(game.played * 0.23) * Math.sin(game.played * 0.09 + 1);
    audio.bed('wind_trees', (zone === 'grove' ? 1.1 : 0.35) * gust);
    audio.bed('wind', (0.35 + high * 0.65) * gust);
    const hearth = { x: HEARTH.x, y: me.y + 0.6, z: HEARTH.z };
    const near = Math.hypot(me.x - WORKSHOP.x, me.z - WORKSHOP.z) < 26;
    audio.bed('fire', near ? 1 : 0, hearth, 2.2, 'inside');

    // Edric works while nobody talks to him.
    this.hammerIn -= dt;
    const busy = game.scene.kind === 'talk' && game.scene.npc === 'edric';
    if (this.hammerIn <= 0 && !busy) {
      this.hammerIn = Math.random() < 0.3 ? 3.4 + Math.random() * 3 : 1.02;
      if (near || Math.hypot(me.x - WORKSHOP.x, me.z - WORKSHOP.z) < 45)
        audio.shot('anvil', {
          at: { ...NPCS.edric, y: me.y + 1 },
          gain: 0.36,
          near: 3,
          side: 'inside',
        });
    }
    this.bellIn -= dt;
    if (this.bellIn <= 0) {
      this.bellIn = 110 + Math.random() * 90;
      if (!game.duel)
        audio.shot('bell_distant', {
          at: { x: -40, y: 12, z: 70 },
          gain: 0.7,
          near: 20,
          mix: 'ambience',
        });
    }
    this.life(game, high * gust, dt);
    this.body(game, high * gust, dt);
    this.sentinel(game, dt);
    this.score(game, dt);
  }

  /** Whether it is time for one of the small things, which then waits for its next turn. */
  private due(what: keyof Soundscape['next'], dt: number, from: number, to: number): boolean {
    this.next[what] -= dt;
    if (this.next[what] > 0) return false;
    this.next[what] = between(from, to);
    return true;
  }

  /** Small things that happen by themselves, each in its place and never on a beat. */
  private life(game: Session, windy: number, dt: number) {
    const { audio } = this;
    const { me, zone } = game;
    const y = me.y;
    if (zone === 'village' && this.due('door', dt, 22, 55)) {
      const door = HOME_DOORS[Math.floor(Math.random() * HOME_DOORS.length)];
      if (door) {
        const at = { ...door, y: y + 1.2 };
        audio.shot('door_open', { at, gain: 0.6, near: 4, mix: 'ambience' });
        this.ajar = { at, closes: between(2.4, 5) };
      }
    }
    if (this.ajar && (this.ajar.closes -= dt) <= 0) {
      audio.shot('door_close', { at: this.ajar.at, gain: 0.6, near: 4, mix: 'ambience' });
      this.ajar = null;
    }
    if (away(me, WELL) < 9 && this.due('drip', dt, 1.6, 6))
      audio.drip({ x: WELL.x, y: y - 1.5, z: WELL.z }, 0.09);
    if (zone === 'ruins' && !game.duel) {
      const side = Math.random() * Math.PI * 2;
      const at = { x: RUINS[0] + Math.sin(side) * 9, y: y + 2, z: RUINS[1] + Math.cos(side) * 9 };
      if (this.due('pebble', dt, 9, 26))
        audio.shot('stone_light', { at, gain: 0.45, rate: between(0.85, 1.2), near: 4 });
      if (this.due('whistle', dt, 5, 13))
        audio.brush({
          pitch: between(330, 620),
          seconds: between(2.6, 5),
          gain: 0.05 + 0.07 * windy,
          narrow: 14,
          at,
        });
    }
    // The letters nobody has read yet call, very low, whoever comes near.
    const mark = MARKS.find(
      (thing) => away(me, thing) < 16 && !game.story.rubbings.some((id) => id === thing.id),
    );
    if (mark && 'id' in mark && this.due('mark', dt, 4.5, 8)) {
      const pitch = Object.entries(NAME_TONES).find(([id]) => id === mark.id)?.[1];
      if (pitch) audio.tone(pitch, 4.5, 0.045, { x: mark.x, y: y + 1, z: mark.z });
    }
  }

  /** The traveller's own: the cloak in the wind, and the heart when things go badly. */
  private body(game: Session, windy: number, dt: number) {
    const { audio } = this;
    if (game.zone !== 'workshop' && windy > 0.2 && this.due('cloth', dt, 2.5, 7))
      audio.brush({ pitch: between(500, 900), seconds: between(0.3, 0.6), gain: 0.05 * windy });
    const share = game.story.health / FULL_HEALTH;
    if (!game.duel || share <= 0 || share > WEAK) {
      this.heartIn = 0;
      return;
    }
    this.heartIn -= dt;
    if (this.heartIn > 0) return;
    this.heartIn = 0.62 + share * 0.8;
    audio.drum(38, 0.5, 0, 'effects');
    audio.drum(34, 0.34, 0.2, 'effects');
  }

  /** He is made of stone: each step weighs, and even still he never quite settles. */
  private sentinel(game: Session, dt: number) {
    const { audio } = this;
    const { duel } = game;
    if (!duel) {
      this.foeAt = null;
      const waiting = game.zone === 'ruins' && game.story.sentinel === 'asleep';
      if (waiting && game.scene.kind === 'walk' && this.due('creak', dt, 12, 24))
        audio.shot('stone_grind', {
          at: { x: game.foe.x, y: game.me.y + 1.6, z: game.foe.z },
          gain: 0.22,
          rate: between(0.7, 0.9),
        });
      return;
    }
    const { x, z } = duel.foe;
    if (this.foeAt) this.foeWalked += away(this.foeAt, duel.foe);
    this.foeAt = { x, z };
    if (this.foeWalked < STONE_STRIDE) return;
    this.foeWalked = 0;
    const at = { x, y: game.me.y, z };
    audio.shot('stone_heavy', { at, gain: 0.34, rate: between(1.15, 1.35) });
  }

  /** Music comes and goes: long walks deserve some silence. */
  private score(game: Session, dt: number) {
    const { audio } = this;
    this.quiet += dt;
    if (game.story.stone === 'placed' && game.lit < 40) {
      void audio.music('victory');
      return;
    }
    if (game.duel) {
      void audio.music(null);
      this.drums(game.duel.foe, dt);
    } else if (game.zone === 'workshop') void audio.music('inn');
    else if (game.zone === 'ruins') void audio.music(null);
    else if (this.quiet % 210 < 125) void audio.music('explore');
    else void audio.music(null);
  }

  /** The fight has only drums, which hurry while he raises his sword. */
  private drums({ mood, health }: { mood: string; health: number }, dt: number) {
    if (mood === 'fallen' || mood === 'rising') return;
    this.beatIn -= dt;
    if (this.beatIn > 0) return;
    const hurry = mood === 'windup' ? 0.5 : 1;
    this.beatIn += (0.46 - 0.1 * (1 - health / 100)) * hurry;
    const strong = this.beat % 4 === 0;
    if (strong || this.beat % 8 === 3 || this.beat % 8 === 6 || hurry < 1)
      this.audio.drum(strong ? 46 : 62, strong ? 0.8 : 0.42);
    this.beat++;
  }

  cue(cue: Cue, game: Session) {
    const { audio } = this;
    const foe = game.duel?.foe ?? game.foe;
    const him = { x: foe.x, y: game.me.y + 1.4, z: foe.z };
    switch (cue.type) {
      case 'step':
        audio.step(cue.surface, cue.run ? 0.55 : 0.32);
        // Cloth and straps go with the body.
        audio.brush({
          pitch: between(1500, 2300),
          seconds: cue.run ? 0.2 : 0.28,
          gain: cue.run ? 0.045 : 0.022,
        });
        break;
      case 'line':
        audio.shot('page', { mix: 'interface', gain: 0.35 });
        break;
      case 'gesture':
        if (cue.gesture === 'rub') audio.shot('inscription');
        else if (cue.gesture === 'take') audio.shot('pickup');
        else if (cue.gesture === 'eat') audio.shot('eat');
        else if (cue.gesture === 'place') audio.shot('stone_grind', { gain: 0.8, delay: 0.7 });
        break;
      case 'glyph': {
        const { scene } = game;
        const said = scene.kind === 'naming' ? scene.said.at(-1) : undefined;
        if (cue.right && said) audio.tone(NAME_TONES[said], 3.2, 0.2, him);
        else audio.tone(103.8, 2, 0.16, him);
        break;
      }
      case 'named':
        for (const id of NAME_ORDER) audio.tone(NAME_TONES[id], 7, 0.16, him);
        audio.shot('stone_grind', { at: him, gain: 0.9, delay: 0.5 });
        break;
      case 'beacon': {
        const altar = { x: ALTAR[0], y: game.me.y + 2, z: ALTAR[1] };
        for (const [i, pitch] of [73.4, 146.8, 220, 293.7, 370].entries())
          setTimeout(() => audio.tone(pitch, 9, 0.15, altar), i * 700);
        break;
      }
      case 'story':
        if (cue.event.type === 'rubbed') {
          const id = cue.event.id;
          setTimeout(() => audio.tone(NAME_TONES[id], 4, 0.16), 900);
        } else if (cue.event.type === 'ended' || cue.event.type === 'met')
          audio.shot('objective', { mix: 'interface', gain: 0.5 });
        break;
      case 'duel':
        this.duel(cue.event.type, him, cue.event.type === 'strike' ? cue.event.blow : 'cleave');
        break;
      default:
        break;
    }
  }

  private duel(type: string, him: Place, blow: 'cleave' | 'slam') {
    const { audio } = this;
    if (type === 'swing') audio.shot('sword_swing', { gain: 0.7 });
    else if (type === 'dodged') audio.shot('roll', { gain: 0.7 });
    else if (type === 'hit_foe') audio.shot('sword_stone', { at: him, gain: 0.9 });
    else if (type === 'blocked') audio.shot('block', { gain: 0.9 });
    else if (type === 'parried') {
      audio.shot('block', { rate: 1.25 });
      audio.tone(440, 1.4, 0.12, him);
    } else if (type === 'hurt') audio.shot('body_hit', { gain: 0.9 });
    else if (type === 'windup') audio.shot('stone_grind', { at: him, gain: 0.55, rate: 1.3 });
    else if (type === 'strike') {
      audio.shot('sword_swing', { at: him, gain: 0.9, rate: 0.6 });
      if (blow === 'slam') audio.shot('stone_heavy', { at: him, delay: 0.12 });
    } else if (type === 'foe_down') {
      audio.shot('stone_heavy', { at: him });
      audio.shot('stone_grind', { at: him, rate: 0.8 });
    }
  }
}
