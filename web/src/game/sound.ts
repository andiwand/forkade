// All sounds are made here from tones and noise, so there are no files to load.
import { save, saved } from '../lib/saved.ts';
import type { Ride, Vec3 } from '../../../shared/physics.ts';
import type { Tone } from '../../../shared/protocol.ts';
import { Music } from './music.ts';

type Out = { c: AudioContext; o: AudioNode; t: number };

export class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private bed: { stop: () => void; kind: string } | null = null;
  /** The engines of things, by their ids. */
  private motors = new Map<number, { set: (speed: number, v: number, pan: number) => void; stop: () => void }>();
  private engine: { kind: string; o: OscillatorNode; g: GainNode; stop: () => void } | null = null;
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
    this.ctx = this.master = this.bed = this.engine = null;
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
  private from(p: Vec3) {
    const dx = p[0] - this.ear.p[0];
    const dz = p[2] - this.ear.p[2];
    const d = Math.hypot(dx, p[1] - this.ear.p[1], dz);
    return { near: 1 / (1 + (d / 7) ** 2), pan: d > 0.5 ? ((dx * Math.cos(this.ear.yaw) - dz * Math.sin(this.ear.yaw)) / d) * Math.min(0.8, d / 6) : 0 };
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
        tone(210, 110, 0.05, 0.16, 'triangle');
        hiss(1100, 500, 0.045, 0.2);
        tone(180, 100, 0.05, 0.13, 'triangle', 0.09);
        hiss(900, 420, 0.045, 0.16, 'bandpass', 0.09);
        break;
      case 'neigh':
        for (let i = 0; i < 9; i++) tone(1150 - i * 70 + (i % 2) * 190, 1050 - i * 70, 0.09, 0.13, 'sawtooth', i * 0.075);
        hiss(1500, 700, 0.7, 0.12);
        break;
      case 'meow':
        tone(620, 880, 0.13, 0.13, 'triangle');
        tone(880, 480, 0.3, 0.13, 'triangle', 0.12);
        tone(1760, 960, 0.28, 0.03, 'sawtooth', 0.12);
        break;
      case 'chirp':
        for (const at of [0, 0.11, 0.24]) tone(2500 + at * 2600, 3500 - at * 1500, 0.07, 0.07, 'sine', at);
        break;
      case 'baa':
        // A voice that trembles.
        for (let i = 0; i < 6; i++) tone(350 - i * 12 + (i % 2) * 48, 318 - i * 12, 0.1, 0.11, 'sawtooth', i * 0.08);
        break;
      case 'bark':
        for (const at of [0, 0.19]) {
          tone(520, 210, 0.11, 0.24, 'sawtooth', at);
          hiss(1300, 600, 0.09, 0.22, 'bandpass', at);
        }
        break;
      default:
        tone(900, 900, 0.03, 0.2, 'square');
    }
  }

  /** The engines of all things that have one. Only the nearest few are heard. */
  running(list: { id: number; p: Vec3; speed: number }[]) {
    if (!this.ctx || !this.master) return;
    const heard = list
      .map((m) => ({ ...m, ...this.from(m.p) }))
      .filter((m) => m.near > 0.03)
      .sort((a, b) => b.near - a.near)
      .slice(0, 5);
    for (const [id, m] of this.motors) {
      if (heard.some((o) => o.id === id)) continue;
      m.stop();
      this.motors.delete(id);
    }
    for (const m of heard) {
      if (!this.motors.has(m.id)) this.motors.set(m.id, this.truck(this.ctx, this.master));
      this.motors.get(m.id)!.set(m.speed, m.near, m.pan);
    }
  }

  /** A big engine: two deep voices, and the air it breathes. */
  private truck(c: AudioContext, out: AudioNode) {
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

  /** The engine under oneself, higher the faster it goes. null switches it off. */
  motor(ride: Ride | null, speed: number) {
    // Only the hooves of a horse are heard, and they are steps.
    const kind = ride === 'drive' || ride === 'fly' || ride === 'sled' || ride === 'plane' ? ride : null;
    if (this.engine && this.engine.kind !== kind) {
      this.engine.stop();
      this.engine = null;
    }
    if (!kind || !this.ctx || !this.master) return;
    if (!this.engine) {
      const c = this.ctx;
      const o = c.createOscillator();
      const f = c.createBiquadFilter();
      const g = c.createGain();
      f.type = 'lowpass';
      g.gain.value = 0.0001;
      if (kind === 'drive' || kind === 'plane') {
        o.type = 'sawtooth';
        f.frequency.value = kind === 'plane' ? 300 : 420;
        o.connect(f).connect(g).connect(this.master);
      } else if (kind === 'sled') {
        // Runners on the snow.
        const s = c.createBufferSource();
        s.buffer = this.noise;
        s.loop = true;
        f.type = 'bandpass';
        f.frequency.value = 1500;
        s.connect(f).connect(g).connect(this.master);
        s.start();
        o.addEventListener('ended', () => s.stop());
      } else {
        // The blades chop the wind.
        const s = c.createBufferSource();
        const chop = c.createGain();
        s.buffer = this.noise;
        s.loop = true;
        o.type = 'triangle';
        f.frequency.value = 520;
        chop.gain.value = 0;
        o.connect(chop.gain);
        s.connect(f).connect(chop).connect(g).connect(this.master);
        s.start();
        o.addEventListener('ended', () => s.stop());
      }
      o.start();
      this.engine = {
        kind,
        o,
        g,
        stop: () => {
          g.gain.setTargetAtTime(0.0001, c.currentTime, 0.06);
          o.stop(c.currentTime + 0.4);
        },
      };
    }
    const t = this.ctx.currentTime;
    this.engine.o.frequency.setTargetAtTime(kind === 'drive' ? 48 + speed * 6 : kind === 'plane' ? 46 + speed * 2.6 : 10 + speed * 0.25, t, 0.12);
    this.engine.g.gain.setTargetAtTime(kind === 'drive' || kind === 'plane' ? 0.05 : kind === 'sled' ? 0.0001 + Math.min(0.09, speed * 0.006) : 0.11, t, 0.2);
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
