// All sounds are made here from tones and noise, so there are no files to load.
import { save, saved } from '../lib/saved.ts';
import type { Vec3 } from '../../../shared/physics.ts';
import type { Tone } from '../../../shared/protocol.ts';
import { Music } from './music.ts';

type Out = { c: AudioContext; o: AudioNode; t: number };

interface Motor {
  set: (speed: number, v: number, pan: number) => void;
  stop: () => void;
}

/** Something with an engine. Without a place it is the one that one sits on. */
export interface Running {
  id: string;
  kind: 'truck' | 'drive' | 'fly' | 'sled' | 'plane';
  p: Vec3 | null;
  speed: number;
}

export class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private bed: { stop: () => void; kind: string } | null = null;
  /** The engines of things, by their ids. */
  private motors = new Map<string, Motor>();
  /** What should be heard, also when there is no sound yet. */
  private air = '';
  private last = new Map<string, number>();
  readonly music = new Music();
  ear: { p: Vec3; yaw: number } = { p: [0, 0, 0], yaw: 0 };
  volume = Number(saved('volume') ?? 0.7);

  /** Browsers allow sound only after a click or a key. */
  wake() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      const press = this.ctx.createDynamicsCompressor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(press).connect(this.ctx.destination);
      this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.music.begin(this.ctx, this.noise);
      this.ambience(this.air);
    }
    // Also after a call: a phone has more words for it than 'suspended'.
    if (this.ctx.state !== 'running') void this.ctx.resume();
  }

  dispose() {
    this.music.stop();
    void this.ctx?.close();
    this.motors.clear();
    this.ctx = this.master = this.bed = null;
  }

  setVolume(v: number) {
    this.volume = v;
    save('volume', String(v));
    if (this.master) this.master.gain.value = v;
  }

  /** Slow motion: every sound gets longer and deeper. */
  slow(pace: number) {
    this.music.pace = pace;
    this.deep = pace ** 0.4;
  }
  private deep = 1;

  private tone(x: Out, from: number, to: number, len: number, v: number, type: OscillatorType = 'sine', at = 0, hold = false) {
    [from, to, len, at] = [from * this.deep, to * this.deep, len / this.deep, at / this.deep];
    const o = x.c.createOscillator();
    const g = x.c.createGain();
    const t = x.t + at;
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + (hold ? 0.03 : 0.008));
    if (hold) g.gain.setValueAtTime(v, t + Math.max(0.03, len - 0.04));
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(len, hold ? 0.07 : 0));
    o.connect(g).connect(x.o);
    o.start(t);
    o.stop(t + Math.max(len, 0.07) + 0.02);
  }

  private hiss(x: Out, from: number, to: number, len: number, v: number, type: BiquadFilterType = 'bandpass', at = 0, q = 1, rise = 0.008) {
    [from, to, len, at] = [from * this.deep, to * this.deep, len / this.deep, at / this.deep];
    const s = x.c.createBufferSource();
    const f = x.c.createBiquadFilter();
    const g = x.c.createGain();
    const t = x.t + at;
    s.buffer = this.noise;
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + len);
    g.gain.setValueAtTime(rise > 0.01 ? v * 0.03 : 0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + rise);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f).connect(g).connect(x.o);
    s.start(t, Math.random());
    s.stop(t + len + 0.02);
  }

  /** A voice of an animal: a rough tone from the throat, and a mouth that opens and closes. Each list goes from the beginning to
   *  the end. pitch: in hertz. mouth: the tones that it lets through. loud: 0 to 1. breath: air next to the tone. rough: how much it growls.
   *  shake: how much it trembles, eleven times a second. */
  private voice(
    x: Out,
    {
      at = 0,
      secs,
      pitch,
      mouth,
      loud,
      v,
      breath = 0.2,
      rough = 0,
      shake = 0,
    }: {
      at?: number;
      secs: number;
      pitch: number[];
      mouth: number[][];
      loud: number[];
      v: number;
      breath?: number;
      rough?: number;
      shake?: number;
    },
  ) {
    const c = x.c;
    const len = secs / this.deep;
    const t = x.t + at / this.deep;
    /** Smooth from one to the next. */
    const curve = (list: number[], k = 1) =>
      Float32Array.from({ length: 48 }, (_, i) => {
        const p = (i / 47) * (list.length - 1);
        const j = Math.min(list.length - 2, Math.floor(p));
        const u = (1 - Math.cos((p - j) * Math.PI)) / 2;
        return (list[j]! + (list[j + 1]! - list[j]!) * u) * k;
      });
    const throat = c.createOscillator();
    const air = c.createBufferSource();
    const [tone, puff, out] = [c.createGain(), c.createGain(), c.createGain()];
    throat.type = 'sawtooth';
    throat.frequency.setValueCurveAtTime(curve(pitch, this.deep), t, len);
    air.buffer = this.noise;
    puff.gain.value = breath;
    const parts: AudioScheduledSourceNode[] = [throat, air];
    for (const [hz, much] of [
      [62, rough],
      [11, shake],
    ] as const) {
      if (!much) continue;
      const wave = c.createOscillator();
      const depth = c.createGain();
      wave.frequency.value = hz * this.deep;
      depth.gain.value = much * pitch[0]! * this.deep;
      wave.connect(depth).connect(throat.frequency);
      parts.push(wave);
      if (hz !== 11) continue;
      // Who trembles is also louder and softer.
      const swell = c.createGain();
      swell.gain.value = 0.4;
      wave.connect(swell).connect(tone.gain);
    }
    mouth.forEach((list, i) => {
      const f = c.createBiquadFilter();
      const g = c.createGain();
      f.type = 'bandpass';
      f.Q.value = 5 + i * 2;
      f.frequency.setValueCurveAtTime(curve(list, this.deep), t, len);
      g.gain.value = [1, 0.6, 0.25][i] ?? 0.15;
      tone.connect(f).connect(g).connect(out);
    });
    throat.connect(tone);
    air.connect(puff).connect(tone);
    out.gain.setValueCurveAtTime(curve(loud, v), t, len);
    out.connect(x.o);
    air.start(t, Math.random());
    for (const p of parts) {
      if (p !== air) p.start(t);
      p.stop(t + len);
    }
  }

  /** Tones that a game has made up. */
  synth(tones: Tone[], p?: Vec3, volume = 1) {
    if (!Array.isArray(tones)) return;
    // Only the same one twice is too much: a splash does not silence a horn.
    const x = this.place('synth' + (tones[0]?.from ?? ''), p, volume);
    if (!x) return;
    const n = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
    let at = 0;
    for (const t of tones.slice(0, 24)) {
      const from = n(t.from, 30, 12_000, 440);
      const secs = n(t.secs, 0.02, 4, 0.2);
      const v = n(t.volume, 0, 1, 0.3);
      if (t.type === 'noise') this.hiss(x, from, n(t.to, 30, 12_000, from), secs, v + 0.0002, 'bandpass', n(t.at, 0, 6, at));
      else this.tone(x, from, n(t.to, 30, 12_000, from), secs, v + 0.0002, t.type ?? 'triangle', n(t.at, 0, 6, at), t.hold);
      at = n(t.at, 0, 6, at) + secs;
    }
  }

  /** How loud something at a place is, 0 to 1, and how far to the left or right. */
  private from(p: Vec3, reach = 7) {
    const dx = p[0] - this.ear.p[0];
    const dz = p[2] - this.ear.p[2];
    const d = Math.hypot(dx, p[1] - this.ear.p[1], dz);
    return { near: 1 / (1 + (d / reach) ** 2), pan: d > 0.5 ? ((dx * Math.cos(this.ear.yaw) - dz * Math.sin(this.ear.yaw)) / d) * Math.min(0.8, d / 6) : 0 };
  }

  /** Where a sound goes out: nearer is louder, and left is left. null when nobody would hear it. */
  private place(name: string, p: Vec3 | undefined, volume: number): Out | null {
    if (!this.ctx || !this.master || this.ctx.state !== 'running') return null;
    const now = this.ctx.currentTime;
    // Ten at once sound like one, only louder.
    if (now - (this.last.get(name) ?? -1) < 0.035) return null;
    const { near, pan } = p ? this.from(p) : { near: 1, pan: 0 };
    const v = volume * near;
    if (p && v < 0.015) return null;
    this.last.set(name, now);
    const g = this.ctx.createGain();
    g.gain.value = Math.min(1.4, v);
    const s = this.ctx.createStereoPanner();
    s.pan.value = pan;
    g.connect(s).connect(this.master);
    return { c: this.ctx, o: g, t: now };
  }

  play(name: string, p?: Vec3, volume = 1) {
    const x = this.place(name, p, volume);
    if (!x) return;
    const r = 0.94 + Math.random() * 0.12;
    const tone = (a: number, b: number, len: number, vol: number, type?: OscillatorType, at?: number) => this.tone(x, a * r, b * r, len, vol, type, at);
    const hiss = (a: number, b: number, len: number, vol: number, type?: BiquadFilterType, at?: number, q?: number, rise?: number) =>
      this.hiss(x, a * r, b * r, len, vol, type, at, q, rise);
    const tune = (notes: number[], gap: number, vol: number, type: OscillatorType) =>
      notes.forEach((n, i) => this.tone(x, 440 * 2 ** (n / 12), 440 * 2 ** (n / 12), gap * 2.2, vol, type, i * gap));
    switch (name) {
      case 'pop':
        tone(320, 760, 0.09, 0.3);
        break;
      case 'ding':
        tone(1250, 1240, 0.5, 0.22);
        tone(2500, 2490, 0.3, 0.08);
        break;
      case 'coin':
        tone(988, 988, 0.08, 0.2, 'square');
        tone(1319, 1319, 0.3, 0.18, 'square', 0.07);
        break;
      case 'error':
        tone(190, 150, 0.22, 0.25, 'square');
        break;
      case 'whoosh':
        hiss(400, 1800, 0.25, 0.4);
        break;
      case 'swing':
        // It comes, is loudest when it is fastest, and is gone. The low part is the weight of it.
        hiss(420, 1150, 0.21, 0.42, 'bandpass', 0, 1.6, 0.13);
        hiss(170, 340, 0.2, 0.4, 'bandpass', 0.01, 1, 0.12);
        break;
      case 'punch':
        tone(170, 55, 0.16, 0.7);
        hiss(1200, 300, 0.08, 0.5, 'lowpass');
        break;
      case 'hurt':
        tone(420, 210, 0.2, 0.25, 'sawtooth');
        break;
      case 'shot':
        hiss(3500, 500, 0.16, 0.8, 'lowpass');
        tone(260, 60, 0.12, 0.6);
        break;
      case 'bigshot':
        hiss(4200, 200, 0.5, 1, 'lowpass');
        tone(150, 38, 0.4, 1);
        break;
      case 'reload':
        hiss(2600, 2600, 0.04, 0.4, 'bandpass', 0, 4);
        hiss(1800, 1800, 0.05, 0.5, 'bandpass', 0.16, 4);
        break;
      case 'explosion':
        hiss(2400, 60, 1.1, 1, 'lowpass');
        tone(110, 28, 0.8, 1);
        break;
      case 'splash':
        hiss(900, 2600, 0.35, 0.5);
        hiss(3000, 700, 0.5, 0.25, 'bandpass', 0.08);
        break;
      case 'crack':
        hiss(3200, 900, 0.07, 0.8);
        tone(700, 120, 0.06, 0.4, 'square');
        break;
      case 'break':
        for (let i = 0; i < 5; i++) hiss(2500 + Math.random() * 3500, 1500, 0.1, 0.35, 'bandpass', i * 0.035, 5);
        break;
      case 'bell':
        tone(660, 655, 1.6, 0.35);
        tone(1580, 1570, 0.9, 0.12);
        tone(2790, 2780, 0.5, 0.06);
        break;
      case 'fanfare':
        tune([3, 7, 10, 15, 10, 15], 0.11, 0.17, 'triangle');
        tune([-9, -9, -2, 3], 0.16, 0.12, 'square');
        break;
      case 'lose':
        tune([3, 2, 1, 0], 0.17, 0.2, 'triangle');
        break;
      case 'tick':
        tone(1100, 1000, 0.05, 0.25, 'square');
        break;
      case 'jump':
        tone(240, 560, 0.16, 0.22, 'triangle');
        break;
      case 'step':
        hiss(700, 260, 0.06, 0.13, 'lowpass');
        break;
      case 'powerup':
        tune([3, 8, 12, 15, 20], 0.06, 0.15, 'square');
        break;
      case 'horn':
        tone(147, 147, 1.1, 0.35, 'sawtooth');
        tone(220, 220, 1.1, 0.2, 'sawtooth');
        break;
      case 'roar':
        tone(95, 45, 1.2, 0.7, 'sawtooth');
        hiss(500, 120, 1.2, 0.6, 'lowpass');
        break;
      case 'thunder':
        hiss(500, 50, 2.2, 1, 'lowpass');
        hiss(2500, 300, 0.2, 0.6);
        break;
      case 'hammer':
        tone(900, 500, 0.06, 0.35, 'square');
        hiss(2200, 1200, 0.05, 0.5);
        break;
      case 'squish':
        tone(300, 90, 0.13, 0.4);
        hiss(700, 1700, 0.12, 0.3);
        break;
      case 'cough':
        hiss(900, 400, 0.12, 0.7);
        hiss(800, 350, 0.16, 0.6, 'bandpass', 0.2);
        break;
      case 'whistle':
        tone(2100, 2250, 0.12, 0.16);
        tone(2250, 2200, 0.35, 0.18, 'sine', 0.14);
        break;
      case 'hoof':
        // Two hooves, one after the other: a hollow knock, the weight on the ground, and a little earth.
        for (const [at, k, v] of [
          [0, 1, 1],
          [0.09, 0.86, 0.75],
        ] as const) {
          tone(430 * k, 405 * k, 0.05, 0.13 * v, 'sine', at);
          tone(980 * k, 940 * k, 0.025, 0.06 * v, 'sine', at);
          tone(95, 55, 0.07, 0.2 * v, 'sine', at);
          hiss(850 * k, 450, 0.05, 0.12 * v, 'bandpass', at);
        }
        break;
      case 'neigh':
        {
          // High at once, trembling all the way down, and at the end air through the nose.
          const secs = 1.05 + Math.random() * 0.3;
          this.voice(x, {
            secs,
            pitch: [620, 1180, 1120, 940, 720, 480, 330].map((f) => f * r),
            mouth: [
              [700, 1250, 1200, 1000, 800, 600, 480],
              [1700, 2400, 2300, 2000, 1700, 1400, 1200],
              [3000, 3600, 3500, 3200, 2900, 2700, 2500],
            ],
            loud: [0, 0.9, 1, 0.85, 0.65, 0.4, 0],
            v: 0.3,
            breath: 0.16,
            shake: 0.13,
          });
          for (let i = 0; i < 5; i++) hiss(620, 380, 0.05, 0.2 - i * 0.03, 'bandpass', secs - 0.06 + i * 0.045, 0.8);
        }
        break;
      case 'meow':
        {
          // The mouth is closed, opens wide and closes again: m, i, a, u. Each time a little different, now and then only short.
          const up = r * (0.92 + Math.random() * 0.2);
          this.voice(x, {
            secs: Math.random() < 0.3 ? 0.34 : 0.6 + Math.random() * 0.2,
            pitch: [470, 610, 690, 640, 520, 430].map((f) => f * up),
            mouth: [
              [420, 700, 1150, 1050, 750, 480],
              [1500, 2500, 2000, 1700, 1250, 950],
              [3300, 3700, 3500, 3300, 3000, 2800],
            ],
            loud: [0, 0.35, 1, 0.85, 0.4, 0],
            v: 0.75,
            breath: 0.09,
          });
        }
        break;
      case 'chirp':
        for (const at of [0, 0.11, 0.24]) tone(2500 + at * 2600, 3500 - at * 1500, 0.07, 0.07, 'sine', at);
        break;
      case 'baa':
        {
          // Lips closed, then a flat, trembling "aeh" through the nose. Some are small and high, some old and deep.
          const size = r * (0.8 + Math.random() * 0.45);
          this.voice(x, {
            secs: 0.6 + Math.random() * 0.35,
            pitch: [215, 265, 262, 255, 245, 205].map((f) => f * size),
            mouth: [
              [320, 720, 780, 760, 700, 480],
              [1000, 1750, 1850, 1800, 1650, 1300],
              [2500, 2800, 2850, 2800, 2700, 2500],
            ],
            loud: [0, 0.85, 1, 0.9, 0.7, 0],
            v: 0.5,
            breath: 0.12,
            rough: 0.05,
            shake: 0.07,
          });
        }
        break;
      case 'bark':
        // Once or twice, the second time a bit lower. The mouth snaps open and shut.
        for (const [i, k] of (Math.random() < 0.35 ? [1] : [1, 0.92]).entries())
          this.voice(x, {
            at: i * (0.23 + Math.random() * 0.05),
            secs: 0.17,
            pitch: [230, 390, 340, 250, 190].map((f) => f * r * k),
            mouth: [
              [420, 880, 800, 580, 400],
              [1050, 1550, 1400, 1150, 900],
              [2500, 2900, 2700, 2500, 2400],
            ],
            loud: [0, 1, 0.75, 0.25, 0],
            v: 0.8 * k,
            breath: 0.3,
            rough: 0.22,
          });
        break;
      default:
        tone(900, 900, 0.03, 0.2, 'square');
    }
  }

  /** The engines of all rides and things, also the own one. Only the nearest few are heard. */
  running(list: Running[]) {
    if (!this.ctx || !this.master) return;
    const heard = list
      .map((m) => ({ ...m, ...(m.p ? this.from(m.p, m.kind === 'fly' || m.kind === 'plane' ? 14 : 7) : { near: 1, pan: 0 }) }))
      .filter((m) => m.near > 0.03)
      .sort((a, b) => b.near - a.near)
      .slice(0, 6);
    for (const [id, m] of this.motors) {
      if (heard.some((o) => o.id === id)) continue;
      m.stop();
      this.motors.delete(id);
    }
    for (const m of heard) {
      if (!this.motors.has(m.id)) this.motors.set(m.id, m.kind === 'truck' ? this.truck(this.ctx, this.master) : this.ride(m.kind, this.ctx, this.master));
      this.motors.get(m.id)!.set(m.speed, m.near, m.pan);
    }
  }

  /** A big engine: two deep voices, and the air it breathes. */
  private truck(c: AudioContext, out: AudioNode): Motor {
    const [a, b, f, g, air, breath, puff] = [
      c.createOscillator(),
      c.createOscillator(),
      c.createBiquadFilter(),
      c.createGain(),
      c.createBufferSource(),
      c.createBiquadFilter(),
      c.createGain(),
    ];
    const side = c.createStereoPanner();
    a.type = 'sawtooth';
    b.type = 'triangle';
    f.type = 'lowpass';
    g.gain.value = 0.0001;
    air.buffer = this.noise;
    air.loop = true;
    breath.type = 'bandpass';
    breath.Q.value = 0.6;
    puff.gain.value = 0.12;
    a.connect(f);
    b.connect(f);
    f.connect(g);
    air.connect(breath).connect(puff).connect(g);
    g.connect(side).connect(out);
    for (const o of [a, b, air]) o.start();
    return {
      set: (speed: number, v: number, pan: number) => {
        const t = c.currentTime;
        const hz = (46 + speed * 4.2) * this.deep;
        a.frequency.setTargetAtTime(hz, t, 0.15);
        b.frequency.setTargetAtTime(hz * 2, t, 0.15);
        f.frequency.setTargetAtTime(190 + speed * 22, t, 0.15);
        breath.frequency.setTargetAtTime(320 + speed * 45, t, 0.15);
        g.gain.setTargetAtTime((0.07 + Math.min(12, speed) * 0.004) * v, t, 0.1);
        side.pan.setTargetAtTime(pan, t, 0.1);
      },
      stop: () => {
        g.gain.setTargetAtTime(0.0001, c.currentTime, 0.12);
        for (const o of [a, b, air]) o.stop(c.currentTime + 0.8);
      },
    };
  }

  /** What somebody rides: a car, a plane, a sled or a helicopter. Higher the faster it goes. */
  private ride(kind: Exclude<Running['kind'], 'truck'>, c: AudioContext, out: AudioNode): Motor {
    const [o, f, g, side] = [c.createOscillator(), c.createBiquadFilter(), c.createGain(), c.createStereoPanner()];
    const parts: AudioScheduledSourceNode[] = [o];
    /** Air, or snow. */
    const noise = (to: AudioNode) => {
      const s = c.createBufferSource();
      s.buffer = this.noise;
      s.loop = true;
      s.connect(f).connect(to).connect(g);
      parts.push(s);
    };
    f.type = 'lowpass';
    g.gain.value = 0.0001;
    g.connect(side).connect(out);
    if (kind === 'drive' || kind === 'plane') {
      o.type = 'sawtooth';
      f.frequency.value = kind === 'plane' ? 300 : 420;
      o.connect(f).connect(g);
    } else if (kind === 'sled') {
      // Runners on the snow.
      f.type = 'bandpass';
      f.frequency.value = 1500;
      noise(c.createGain());
    } else {
      // The blades chop the wind.
      const chop = c.createGain();
      o.type = 'triangle';
      f.frequency.value = 520;
      chop.gain.value = 0;
      o.connect(chop.gain);
      noise(chop);
    }
    for (const p of parts) p.start();
    return {
      set: (speed, v, pan) => {
        const t = c.currentTime;
        const hz = kind === 'drive' ? 48 + speed * 6 : kind === 'plane' ? 46 + speed * 2.6 : 10 + speed * 0.25;
        const loud = kind === 'sled' ? Math.min(0.09, speed * 0.006) : kind === 'fly' ? 0.11 : 0.05;
        o.frequency.setTargetAtTime(hz, t, 0.12);
        g.gain.setTargetAtTime(0.0001 + loud * v, t, 0.2);
        side.pan.setTargetAtTime(pan, t, 0.1);
      },
      stop: () => {
        g.gain.setTargetAtTime(0.0001, c.currentTime, 0.06);
        for (const p of parts) p.stop(c.currentTime + 0.4);
      },
    };
  }

  /** Wind, rain or crickets below everything else. */
  ambience(kind: string) {
    this.air = kind;
    if (!this.ctx || !this.master || this.bed?.kind === kind) return;
    this.bed?.stop();
    this.bed = null;
    const v = { rain: 0.05, snow: 0.03, fireflies: 0.012, leaves: 0.012, dust: 0.01 }[kind];
    if (!v) return;
    const s = this.ctx.createBufferSource();
    const f = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    s.buffer = this.noise;
    s.loop = true;
    f.type = 'lowpass';
    f.frequency.value = kind === 'rain' ? 1700 : 420;
    g.gain.value = v;
    s.connect(f).connect(g).connect(this.master);
    s.start();
    this.bed = { kind, stop: () => s.stop() };
  }
}
