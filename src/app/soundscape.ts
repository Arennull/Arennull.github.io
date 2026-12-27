import type { Audio, Place } from '../engine/audio';
import type { Cue, Session } from '../game/session';
import { NAME_ORDER } from '../game/story';
import { ALTAR, inWorkshop, NPCS, WORKSHOP } from '../world/level';
import { riverDistance, riverZ, smoothstep, WATER_LEVEL } from '../world/terrain';

/** What everything sounds like: turns what happens in the game into sound. */

const HEARTH = inWorkshop(2.6, -2.2);
/** D, F and A over a low D: the name is a chord, and the beacon the same chord, open. */
const NAME_TONES = { bridge: 146.8, grove: 220, lookout: 293.7 } as const;

export class Soundscape {
  private hammerIn = 1;
  private bellIn = 40;
  private quiet = 0;
  private beatIn = 0;
  private beat = 0;

  constructor(private readonly audio: Audio) {}

  title() {
    void this.audio.music('title');
    this.audio.indoors(0);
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
    audio.indoors(inside ? 1 : 0);

    // The whole river sounds, but mostly its nearest water.
    const x = me.x;
    const water = { x, y: WATER_LEVEL, z: riverZ(x) };
    audio.bed('river', riverDistance(me.x, me.z) < 90 ? 1 : 0, water, 9);
    const wood = zone === 'grove' ? 1 : zone === 'ruins' ? 0.12 : 0.45;
    audio.bed('forest', wood);
    audio.bed('wind_trees', zone === 'grove' ? 0.9 : 0.3);
    const high = smoothstep(6, 24, me.y);
    const gust = 0.75 + 0.25 * Math.sin(game.played * 0.23) * Math.sin(game.played * 0.09 + 1);
    audio.bed('wind', (0.35 + high * 0.65) * gust);
    const hearth = { x: HEARTH.x, y: me.y + 0.6, z: HEARTH.z };
    const near = Math.hypot(me.x - WORKSHOP.x, me.z - WORKSHOP.z) < 26;
    audio.bed('fire', near ? 1 : 0, hearth, 2.2);

    // Edric works while nobody talks to him.
    this.hammerIn -= dt;
    const busy = game.scene.kind === 'talk' && game.scene.npc === 'edric';
    if (this.hammerIn <= 0 && !busy) {
      this.hammerIn = Math.random() < 0.3 ? 3.4 + Math.random() * 3 : 1.02;
      if (near || Math.hypot(me.x - WORKSHOP.x, me.z - WORKSHOP.z) < 45)
        audio.shot('anvil', { at: { ...NPCS.edric, y: me.y + 1 }, gain: 0.5, near: 3 });
    }
    this.bellIn -= dt;
    if (this.bellIn <= 0) {
      this.bellIn = 110 + Math.random() * 90;
      if (!game.duel)
        audio.shot('bell_distant', { at: { x: -40, y: 12, z: 70 }, gain: 0.7, near: 20 });
    }
    this.score(game, dt);
  }

  /** Music comes and goes: long walks deserve some silence. */
  private score(game: Session, dt: number) {
    const { audio } = this;
    this.quiet += dt;
    if (game.scene.kind === 'ritual' || game.lit < 40) {
      if (game.story.stone === 'placed') void audio.music('victory');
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
    this.beatIn -= dt;
    if (this.beatIn > 0 || mood === 'fallen' || mood === 'rising') return;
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
