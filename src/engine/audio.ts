import type { Mix } from '../app/settings';

interface Loop {
  file: string;
  /** Seconds. A piece without them plays once. */
  loopStart?: number;
  loopEnd?: number;
  gain: number;
}
export interface SoundList {
  steps: Record<string, string[]>;
  beds: Record<string, Loop>;
  shots: Record<string, string[]>;
  music: Record<string, Loop>;
}
interface Bed {
  gain: GainNode;
  panner: PannerNode | null;
  level: number;
}
export interface Place {
  x: number;
  y: number;
  z: number;
}
/** What gives a sound back: the walls of a room, ruins, trees, or the far side of the valley. */
export type Echo = 'room' | 'ruins' | 'trees' | 'valley';
/** Where a sound is made. Walls stand between the inside and the outside. */
type Side = 'inside' | 'outside';

/** Seconds of tail, how loud, how much of the treble survives, and seconds of first answer. */
const ECHOES: Record<Echo, { tail: number; gain: number; bright: number; far: number }> = {
  room: { tail: 1.1, gain: 0.45, bright: 0.5, far: 0.006 },
  ruins: { tail: 2.8, gain: 0.3, bright: 0.32, far: 0.03 },
  trees: { tail: 0.9, gain: 0.14, bright: 0.2, far: 0.05 },
  valley: { tail: 3.4, gain: 0.2, bright: 0.14, far: 0.42 },
};
/** Hertz that go through a wall. */
const WALL = { inside: 620, outside: 700 };
const OPEN = 20_000;
/** Milliseconds until an echo that is fading can no longer be heard. */
const LET_GO = 4000;

/** Sounds at once, at most: the oldest gives way. */
const VOICES = 28;

/**
 * The sound of the game, on the browser's own audio. Nothing sounds before the first
 * press, and everything carries on in silence when there is no audio at all.
 */
/** Milliseconds before asking again for a piece that did not come. */
const RETRY = 15_000;

export class Audio {
  private readonly ctx: AudioContext | null;
  private readonly buses: Record<Mix, GainNode> | null = null;
  /** What comes from outside goes through here, to be muffled indoors. */
  private readonly outside: BiquadFilterNode | null = null;
  /** And this is what sounds inside, heard through the door from the street. */
  private readonly inside: BiquadFilterNode | null = null;
  private readonly within: GainNode | null = null;
  private readonly echoes: Partial<Record<Echo, { send: GainNode; walls: ConvolverNode }>> = {};
  private echoing: Echo | null = null;
  private hiss: AudioBuffer | null = null;
  private ear: Place = { x: 0, y: 0, z: 0 };
  private readonly buffers = new Map<string, Promise<AudioBuffer | null>>();
  /** The music, still packed: unpacked it would take two hundred megabytes. */
  private readonly packed = new Map<string, Promise<ArrayBuffer>>();
  private readonly beds = new Map<string, Bed>();
  private readonly voices = new Set<AudioBufferSourceNode>();
  private readonly last = new Map<string, number>();
  private playing: { name: string; gain: GainNode; source: AudioBufferSourceNode } | null = null;
  private wanted: string | null = null;
  private list: SoundList | null = null;

  constructor(private readonly base: string) {
    let ctx: AudioContext | null = null;
    try {
      ctx = new AudioContext({ latencyHint: 'interactive' });
    } catch {
      // No audio device, or not allowed: a silent game is still a game.
    }
    this.ctx = ctx;
    if (!ctx) return;
    const limiter = new DynamicsCompressorNode(ctx, {
      threshold: -6,
      ratio: 12,
      attack: 0.003,
      release: 0.2,
    });
    limiter.connect(ctx.destination);
    const bus = (to: AudioNode) => {
      const gain = ctx.createGain();
      gain.connect(to);
      return gain;
    };
    // Measured in play, everything together came out eight decibels too quiet.
    const loud = new GainNode(ctx, { gain: 2.5 });
    loud.connect(limiter);
    const master = bus(loud);
    const wall = () => {
      const filter = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: OPEN, Q: 0.3 });
      filter.connect(master);
      return filter;
    };
    this.outside = wall();
    this.inside = wall();
    this.within = bus(this.inside);
    this.buses = {
      master,
      music: bus(master),
      ambience: bus(this.outside),
      effects: bus(master),
      interface: bus(master),
    };
    for (const echo of Object.keys(ECHOES) as Echo[]) {
      const send = new GainNode(ctx, { gain: 0 });
      this.buses.effects.connect(send);
      this.inside.connect(send);
      const walls = new ConvolverNode(ctx, { buffer: this.answer(echo) });
      walls.connect(master);
      this.echoes[echo] = { send, walls };
    }
    this.hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const noise = this.hiss.getChannelData(0);
    for (let i = 0; i < noise.length; i++) noise[i] = Math.random() * 2 - 1;
  }

  /** What a place gives back to a clap: a few clear answers, and noise that dies away. */
  private answer(echo: Echo): AudioBuffer {
    const ctx = this.ctx!;
    const { tail, bright, far } = ECHOES[echo];
    const rate = ctx.sampleRate;
    const answer = ctx.createBuffer(2, Math.ceil(rate * (far + tail)), rate);
    for (let channel = 0; channel < 2; channel++) {
      const data = answer.getChannelData(channel);
      const first = Math.floor(far * rate);
      let dull = 0;
      for (let i = first; i < data.length; i++) {
        const age = (i - first) / (tail * rate);
        // The treble is the first to go.
        dull += (Math.random() * 2 - 1 - dull) * (bright * (1 - age) + 0.02);
        data[i] = dull * Math.exp(-6.2 * age);
      }
      for (const [at, level] of [
        [1, 0.5],
        [1.7, 0.3],
        [2.6, 0.18],
      ] as const) {
        const i = Math.floor(first * at * (channel ? 1.07 : 1));
        for (let k = 0; k < 40 && i + k < data.length; k++) data[i + k]! += level * (1 - k / 40);
      }
    }
    return answer;
  }

  async load(): Promise<void> {
    if (!this.ctx) return;
    try {
      const answer = await fetch(`${this.base}manifest.json`);
      this.list = (await answer.json()) as SoundList;
    } catch {
      return;
    }
    const { steps, shots, beds, music } = this.list;
    await Promise.all(
      [...Object.values(steps), ...Object.values(shots)]
        .flat()
        .concat(Object.values(beds).map((bed) => bed.file))
        .map((file) => this.buffer(file)),
    );
    for (const { file } of Object.values(music)) this.pack(file).catch(() => {});
  }

  private pack(file: string): Promise<ArrayBuffer> {
    let found = this.packed.get(file);
    if (!found) {
      found = fetch(this.base + file).then((answer) => answer.arrayBuffer());
      // What failed may be asked for again.
      found.catch(() => this.packed.delete(file));
      this.packed.set(file, found);
    }
    return found;
  }

  private buffer(file: string): Promise<AudioBuffer | null> {
    let found = this.buffers.get(file);
    if (!found) {
      const { ctx } = this;
      found = ctx
        ? fetch(this.base + file)
            .then((answer) => answer.arrayBuffer())
            .then((bytes) => ctx.decodeAudioData(bytes))
            .catch(() => null)
        : Promise.resolve(null);
      this.buffers.set(file, found);
    }
    return found;
  }

  /** Has to be called from a press: browsers keep audio locked until then. */
  unlock() {
    if (this.ctx?.state === 'suspended' && !this.asleep) void this.ctx.resume().catch(() => {});
  }
  private asleep = false;
  /** Everything stops while the game is not being looked at. */
  sleep(asleep: boolean) {
    this.asleep = asleep;
    if (!this.ctx) return;
    void (asleep ? this.ctx.suspend() : this.ctx.resume()).catch(() => {});
  }

  volumes(volume: Record<Mix, number>, muted: boolean) {
    if (!this.ctx || !this.buses) return;
    for (const mix of Object.keys(this.buses) as Mix[]) {
      const level = mix === 'master' && muted ? 0 : volume[mix] ** 2;
      this.buses[mix].gain.setTargetAtTime(level, this.ctx.currentTime, 0.04);
      if (mix === 'ambience') this.within?.gain.setTargetAtTime(level, this.ctx.currentTime, 0.04);
    }
  }

  /** Which side of the walls one is on, and how much comes in by the door: from 0 to 1. */
  walls(side: Side, door: number) {
    if (!this.ctx || !this.outside || !this.inside) return;
    const t = this.ctx.currentTime;
    const through = (shut: number) => shut * (9000 / shut) ** door;
    this.outside.frequency.setTargetAtTime(
      side === 'inside' ? through(WALL.outside) : OPEN,
      t,
      0.2,
    );
    this.inside.frequency.setTargetAtTime(side === 'inside' ? OPEN : through(WALL.inside), t, 0.2);
  }

  /** What answers to the sounds from now on. */
  echo(echo: Echo | null) {
    if (!this.ctx || echo === this.echoing) return;
    this.echoing = echo;
    for (const [name, { send, walls }] of Object.entries(this.echoes)) {
      if (name === echo) send.connect(walls);
      send.gain.setTargetAtTime(name === echo ? ECHOES[echo].gain : 0, this.ctx.currentTime, 0.5);
    }
    // An echo costs as long as it is fed, even with silence: those left behind are let go.
    setTimeout(() => {
      for (const [name, { send }] of Object.entries(this.echoes))
        if (name !== this.echoing) send.disconnect();
    }, LET_GO);
  }

  hear(at: Place, yaw: number) {
    this.ear = at;
    const listener = this.ctx?.listener;
    if (!listener || !this.ctx) return;
    const [fx, fz] = [Math.sin(yaw), -Math.cos(yaw)];
    if (listener.positionX) {
      const t = this.ctx.currentTime;
      const set = (param: AudioParam, value: number) => param.setTargetAtTime(value, t, 0.03);
      set(listener.positionX, at.x);
      set(listener.positionY, at.y);
      set(listener.positionZ, at.z);
      set(listener.forwardX, fx);
      set(listener.forwardZ, fz);
      listener.forwardY.value = 0;
    } else {
      // Firefox still only has the old way.
      listener.setPosition(at.x, at.y, at.z);
      listener.setOrientation(fx, 0, fz, 0, 1, 0);
    }
  }

  private panner(at: Place, near: number, far: number): PannerNode {
    return new PannerNode(this.ctx!, {
      panningModel: 'equalpower',
      distanceModel: 'inverse',
      refDistance: near,
      maxDistance: far,
      rolloffFactor: 1.2,
      positionX: at.x,
      positionY: at.y,
      positionZ: at.z,
    });
  }

  private any(group: string, files: readonly string[]): string | undefined {
    // Never the same one twice in a row.
    const before = this.last.get(group) ?? -1;
    let pick = Math.floor(Math.random() * files.length);
    if (pick === before && files.length > 1) pick = (pick + 1) % files.length;
    this.last.set(group, pick);
    return files[pick];
  }

  step(surface: string, gain: number) {
    const files = this.list?.steps[surface];
    const file = files && this.any(`step ${surface}`, files);
    if (file) void this.start(file, 'effects', { gain, rate: 0.94 + Math.random() * 0.12 });
  }

  shot(
    name: string,
    options: {
      at?: Place;
      gain?: number;
      rate?: number;
      mix?: Mix;
      near?: number;
      delay?: number;
      side?: Side;
    } = {},
  ) {
    const files = this.list?.shots[name];
    const file = files && this.any(name, files);
    if (file) void this.start(file, options.mix ?? 'effects', options);
  }

  private async start(
    file: string,
    mix: Mix,
    o: {
      at?: Place;
      gain?: number;
      rate?: number;
      near?: number;
      delay?: number;
      side?: Side;
    },
  ) {
    const { ctx, buses } = this;
    if (!ctx || !buses || ctx.state !== 'running') return;
    const buffer = await this.buffer(file);
    if (!buffer) return;
    const source = new AudioBufferSourceNode(ctx, { buffer, playbackRate: o.rate ?? 1 });
    const gain = new GainNode(ctx, { gain: o.gain ?? 1 });
    source.connect(gain);
    const out = o.side === 'inside' ? this.within! : buses[mix];
    if (o.at) this.afar(gain, o.at, o.near ?? 3).connect(out);
    else gain.connect(out);
    this.voices.add(source);
    source.onended = () => {
      this.voices.delete(source);
      gain.disconnect();
    };
    if (this.voices.size > VOICES) this.voices.values().next().value?.stop();
    source.start(ctx.currentTime + (o.delay ?? 0));
  }

  /** Put in its place, and with less treble the farther it is: the air keeps it. */
  private afar(sound: AudioNode, at: Place, near: number): AudioNode {
    const away = Math.hypot(at.x - this.ear.x, at.y - this.ear.y, at.z - this.ear.z);
    const air = new BiquadFilterNode(this.ctx!, {
      type: 'lowpass',
      frequency: Math.max(700, 18_000 * Math.exp(-away / 28)),
      Q: 0.3,
    });
    return sound.connect(air).connect(this.panner(at, near, 120));
  }

  /** Raises or lowers something that always sounds: wind, river, fire. */
  bed(name: string, level: number, at?: Place, near = 4, side: Side = 'outside') {
    const loop = this.list?.beds[name];
    const { ctx, buses } = this;
    if (!ctx || !buses || !loop) return;
    let bed = this.beds.get(name);
    if (!bed) {
      if (level <= 0) return;
      const made: Bed = {
        gain: new GainNode(ctx, { gain: 0 }),
        panner: at ? this.panner(at, near, 160) : null,
        level: 0,
      };
      bed = made;
      this.beds.set(name, made);
      const out = side === 'inside' ? this.within! : buses.ambience;
      if (made.panner) made.gain.connect(made.panner).connect(out);
      else made.gain.connect(out);
      void this.buffer(loop.file).then((buffer) => {
        if (buffer) this.looping(buffer, loop).connect(made.gain);
      });
    }
    const t = ctx.currentTime;
    if (at && bed.panner) {
      bed.panner.positionX.setTargetAtTime(at.x, t, 0.1);
      bed.panner.positionY.setTargetAtTime(at.y, t, 0.1);
      bed.panner.positionZ.setTargetAtTime(at.z, t, 0.1);
    }
    if (Math.abs(level - bed.level) < 0.01) return;
    bed.level = level;
    bed.gain.gain.setTargetAtTime(level * loop.gain, t, 0.7);
  }

  private looping(buffer: AudioBuffer, loop: Loop): AudioBufferSourceNode {
    const { loopStart, loopEnd } = loop;
    const source = new AudioBufferSourceNode(this.ctx!, { buffer });
    if (loopStart !== undefined && loopEnd !== undefined)
      Object.assign(source, { loop: true, loopStart, loopEnd });
    source.start(0, loopStart ?? 0);
    return source;
  }

  /** Changes the music, one piece fading into the next. Null is silence. */
  async music(name: string | null) {
    if (name === this.wanted) return;
    this.wanted = name;
    const { ctx, buses } = this;
    const loop = name === null ? undefined : this.list?.music[name];
    if (!ctx || !buses) return;
    // The copy is because unpacking eats what it is given.
    const buffer = loop
      ? await this.pack(loop.file)
          .then((bytes) => ctx.decodeAudioData(bytes.slice(0)))
          .catch(() => null)
      : null;
    if (this.wanted !== name) return;
    const t = ctx.currentTime;
    if (this.playing) {
      const { gain, source } = this.playing;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setTargetAtTime(0, t, 0.9);
      source.stop(t + 5);
      this.playing = null;
    }
    if (!name || !loop) return;
    if (!buffer) {
      setTimeout(() => {
        if (this.wanted === name) this.wanted = null;
      }, RETRY);
      return;
    }
    const gain = new GainNode(ctx, { gain: 0 });
    const source = this.looping(buffer, loop);
    source.connect(gain).connect(buses.music);
    gain.gain.setTargetAtTime(loop.gain, t, 1.2);
    this.playing = { name, gain, source };
  }

  /** A struck letter: a few pure tones that do not quite agree, as in old bells. */
  tone(pitch: number, seconds: number, gain = 0.2, at?: Place) {
    const { ctx, buses } = this;
    if (!ctx || !buses || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const out = new GainNode(ctx, { gain: 0 });
    out.gain.linearRampToValueAtTime(gain, t + 0.02);
    out.gain.setTargetAtTime(0, t + 0.05, seconds / 4);
    if (at) out.connect(this.panner(at, 5, 200)).connect(buses.effects);
    else out.connect(buses.effects);
    for (const [ratio, share] of [
      [1, 0.6],
      [2.004, 0.25],
      [2.76, 0.1],
      [5.4, 0.04],
    ] as const) {
      const wave = new OscillatorNode(ctx, { frequency: pitch * ratio });
      wave.connect(new GainNode(ctx, { gain: share })).connect(out);
      wave.start(t);
      wave.stop(t + seconds * 1.5);
    }
  }

  /**
   * Air that brushes past something: cloth, or stone when it is narrow and slow. `narrow`
   * makes it whistle.
   */
  brush(o: { pitch: number; seconds: number; gain: number; narrow?: number; at?: Place }) {
    const { ctx, buses } = this;
    if (!ctx || !buses || !this.hiss || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const source = new AudioBufferSourceNode(ctx, { buffer: this.hiss, loop: true });
    const band = new BiquadFilterNode(ctx, {
      type: 'bandpass',
      frequency: o.pitch * 0.8,
      Q: o.narrow ?? 0.8,
    });
    band.frequency.linearRampToValueAtTime(o.pitch, t + o.seconds * 0.45);
    band.frequency.linearRampToValueAtTime(o.pitch * 0.75, t + o.seconds);
    const out = new GainNode(ctx, { gain: 0 });
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(o.gain, t + o.seconds * 0.4);
    out.gain.linearRampToValueAtTime(0, t + o.seconds);
    source.connect(band).connect(out);
    if (o.at) this.afar(out, o.at, 6).connect(buses.effects);
    else out.connect(buses.effects);
    source.start(t, Math.random() * 1.5);
    source.stop(t + o.seconds);
  }

  /** A drop that falls in deep water. */
  drip(at: Place, gain: number) {
    const { ctx, buses } = this;
    if (!ctx || !buses || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const pitch = 620 + Math.random() * 420;
    const drop = new OscillatorNode(ctx, { frequency: pitch });
    drop.frequency.setValueAtTime(pitch, t);
    drop.frequency.exponentialRampToValueAtTime(pitch * 2.1, t + 0.09);
    const out = new GainNode(ctx, { gain: 0 });
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(gain, t + 0.004);
    out.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    drop.connect(out);
    this.afar(out, at, 2).connect(buses.effects);
    drop.start(t);
    drop.stop(t + 0.2);
  }

  /** A blow on a big skin drum. */
  drum(pitch: number, gain: number, delay = 0, mix: Mix = 'music') {
    const { ctx, buses } = this;
    if (!ctx || !buses || ctx.state !== 'running') return;
    const t = ctx.currentTime + delay;
    const out = new GainNode(ctx, { gain: 0 });
    out.gain.setValueAtTime(gain, t);
    out.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
    const skin = new OscillatorNode(ctx, { frequency: pitch * 2.2 });
    skin.frequency.setValueAtTime(pitch * 2.2, t);
    skin.frequency.exponentialRampToValueAtTime(pitch, t + 0.09);
    skin.connect(out).connect(buses[mix]);
    skin.start(t);
    skin.stop(t + 0.75);
  }

  dispose() {
    void this.ctx?.close().catch(() => {});
  }
}
