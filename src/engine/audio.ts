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
  private readonly hall: GainNode | null = null;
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
    this.outside = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 20000, Q: 0.3 });
    this.outside.connect(master);
    this.buses = {
      master,
      music: bus(master),
      ambience: bus(this.outside),
      effects: bus(master),
      interface: bus(master),
    };
    // A short stone room, made of noise that dies away.
    const reverb = ctx.createConvolver();
    const room = ctx.createBuffer(2, ctx.sampleRate * 1.6, ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = room.getChannelData(channel);
      for (let i = 0; i < data.length; i++)
        data[i] = (Math.random() * 2 - 1) * Math.exp((-5.5 * i) / data.length) * 0.5;
    }
    reverb.buffer = room;
    this.hall = new GainNode(ctx, { gain: 0 });
    this.buses.effects.connect(this.hall).connect(reverb).connect(master);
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
    }
  }

  /** 0 in the open, 1 between four walls. */
  indoors(share: number) {
    if (!this.ctx || !this.outside || !this.hall) return;
    const t = this.ctx.currentTime;
    this.outside.frequency.setTargetAtTime(share > 0.5 ? 620 : 20000, t, 0.25);
    this.hall.gain.setTargetAtTime(share * 0.5, t, 0.25);
  }

  hear(at: Place, yaw: number) {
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
    } = {},
  ) {
    const files = this.list?.shots[name];
    const file = files && this.any(name, files);
    if (file) void this.start(file, options.mix ?? 'effects', options);
  }

  private async start(
    file: string,
    mix: Mix,
    o: { at?: Place; gain?: number; rate?: number; near?: number; delay?: number },
  ) {
    const { ctx, buses } = this;
    if (!ctx || !buses || ctx.state !== 'running') return;
    const buffer = await this.buffer(file);
    if (!buffer) return;
    const source = new AudioBufferSourceNode(ctx, { buffer, playbackRate: o.rate ?? 1 });
    const gain = new GainNode(ctx, { gain: o.gain ?? 1 });
    source.connect(gain);
    if (o.at) gain.connect(this.panner(o.at, o.near ?? 3, 120)).connect(buses[mix]);
    else gain.connect(buses[mix]);
    this.voices.add(source);
    source.onended = () => {
      this.voices.delete(source);
      gain.disconnect();
    };
    if (this.voices.size > VOICES) this.voices.values().next().value?.stop();
    source.start(ctx.currentTime + (o.delay ?? 0));
  }

  /** Raises or lowers something that always sounds: wind, river, fire. */
  bed(name: string, level: number, at?: Place, near = 4) {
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
      if (made.panner) made.gain.connect(made.panner).connect(buses.ambience);
      else made.gain.connect(buses.ambience);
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

  /** A blow on a big skin drum. */
  drum(pitch: number, gain: number, delay = 0) {
    const { ctx, buses } = this;
    if (!ctx || !buses || ctx.state !== 'running') return;
    const t = ctx.currentTime + delay;
    const out = new GainNode(ctx, { gain: 0 });
    out.gain.setValueAtTime(gain, t);
    out.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
    const skin = new OscillatorNode(ctx, { frequency: pitch * 2.2 });
    skin.frequency.setValueAtTime(pitch * 2.2, t);
    skin.frequency.exponentialRampToValueAtTime(pitch, t + 0.09);
    skin.connect(out).connect(buses.music);
    skin.start(t);
    skin.stop(t + 0.75);
  }

  dispose() {
    void this.ctx?.close().catch(() => {});
  }
}
