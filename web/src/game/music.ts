// Music without files: a small band that plays chords, bass, melody and drums by a few rules. Each
// style is a page of these rules. A melody is made up once for a scene and comes back, so it sounds
// like a tune and not like dice.
import { save, saved } from '../lib/saved.ts';
import type { MusicWish } from '../../../shared/protocol.ts';
import { chord, notes, TUNES, type Tune } from './tunes.ts';

interface Style {
  bpm: number;
  /** Sixteenths in a bar: 16, or 12 for a waltz. */
  steps: number;
  root: number;
  scale: number[];
  /** Steps of the scale, one chord a bar. */
  chords: number[];
  lead: [OscillatorType, number, number];
  pad: [OscillatorType, number];
  bass: OscillatorType;
  /** Where in the bar: bass, chords, kick, snare, hat. */
  on: { bass: number[]; chord: number[]; kick: number[]; snare: number[]; hat: number[] };
  /** How often the melody plays a note. */
  busy: number;
  swing?: number;
  /** Plays chords one note after the other. */
  arp?: boolean;
}
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const LYDIAN = [0, 2, 4, 6, 7, 9, 11];

const STYLES: Record<string, Style> = {
  cosy: {
    bpm: 84,
    steps: 16,
    root: 53,
    scale: MAJOR,
    chords: [0, 5, 3, 4, 0, 2, 3, 4],
    lead: ['triangle', 0.1, 0.5],
    pad: ['sine', 0.05],
    bass: 'sine',
    on: { bass: [0, 6, 8], chord: [0, 4, 8, 12], kick: [0, 8], snare: [4, 12], hat: [2, 6, 10, 14] },
    busy: 0.34,
    swing: 0.3,
  },
  waltz: {
    bpm: 132,
    steps: 12,
    root: 50,
    scale: MAJOR,
    chords: [0, 0, 4, 4, 1, 4, 0, 4],
    lead: ['triangle', 0.09, 0.45],
    pad: ['triangle', 0.035],
    bass: 'triangle',
    on: { bass: [0], chord: [4, 8], kick: [], snare: [], hat: [] },
    busy: 0.42,
  },
  sunny: {
    bpm: 112,
    steps: 16,
    root: 55,
    scale: MAJOR,
    chords: [0, 3, 0, 4, 5, 3, 1, 4],
    lead: ['triangle', 0.1, 0.25],
    pad: ['triangle', 0.045],
    bass: 'triangle',
    on: { bass: [0, 6, 8, 14], chord: [4, 12], kick: [0, 8], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
    busy: 0.4,
    swing: 0.2,
  },
  quirky: {
    bpm: 104,
    steps: 16,
    root: 52,
    scale: LYDIAN,
    chords: [0, 1, 0, 4, 5, 1, 3, 4],
    lead: ['square', 0.035, 0.12],
    pad: ['triangle', 0.04],
    bass: 'triangle',
    on: { bass: [0, 3, 8, 11], chord: [2, 6, 10, 14], kick: [0, 10], snare: [4, 12], hat: [2, 6, 10, 14] },
    busy: 0.38,
  },
  dark: {
    bpm: 58,
    steps: 16,
    root: 45,
    scale: MINOR,
    chords: [0, 0, 5, 5, 3, 3, 4, 0],
    lead: ['sine', 0.07, 1.6],
    pad: ['sawtooth', 0.012],
    bass: 'sine',
    on: { bass: [0], chord: [0], kick: [0, 3], snare: [], hat: [] },
    busy: 0.12,
  },
  synthwave: {
    bpm: 108,
    steps: 16,
    root: 45,
    scale: MINOR,
    chords: [0, 0, 5, 6, 3, 3, 5, 4],
    lead: ['sawtooth', 0.03, 0.3],
    pad: ['sawtooth', 0.016],
    bass: 'sawtooth',
    on: { bass: [0, 2, 4, 6, 8, 10, 12, 14], chord: [0], kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14] },
    busy: 0.3,
    arp: true,
  },
  bouncy: {
    bpm: 126,
    steps: 16,
    root: 53,
    scale: MAJOR,
    chords: [0, 4, 0, 4, 3, 0, 4, 0],
    lead: ['square', 0.035, 0.12],
    pad: ['square', 0.014],
    bass: 'triangle',
    on: { bass: [0, 4, 8, 12], chord: [2, 6, 10, 14], kick: [0, 8], snare: [4, 12], hat: [2, 6, 10, 14] },
    busy: 0.5,
  },
  shanty: {
    bpm: 96,
    steps: 12,
    root: 50,
    scale: DORIAN,
    chords: [0, 6, 0, 4, 0, 6, 3, 0],
    lead: ['sawtooth', 0.026, 0.3],
    pad: ['sawtooth', 0.014],
    bass: 'triangle',
    on: { bass: [0, 6], chord: [0, 6], kick: [0, 6], snare: [], hat: [3, 9] },
    busy: 0.5,
  },
  tense: {
    bpm: 92,
    steps: 16,
    root: 47,
    scale: MINOR,
    chords: [0, 0, 1, 0, 5, 5, 1, 0],
    lead: ['triangle', 0.05, 0.2],
    pad: ['sawtooth', 0.014],
    bass: 'sawtooth',
    on: { bass: [0, 3, 6, 8, 11, 14], chord: [0], kick: [0, 8], snare: [], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
    busy: 0.16,
  },
  // These four are only for the tunes of the jukebox.
  rag: {
    bpm: 72,
    steps: 16,
    root: 48,
    scale: MAJOR,
    chords: [0],
    lead: ['triangle', 0.13, 0.22],
    pad: ['triangle', 0.05],
    bass: 'triangle',
    on: { bass: [0, 4, 8, 12], chord: [2, 6, 10, 14], kick: [], snare: [], hat: [] },
    busy: 0,
  },
  tiptoe: {
    bpm: 92,
    steps: 16,
    root: 45,
    scale: MINOR,
    chords: [0],
    lead: ['triangle', 0.13, 0.16],
    pad: ['triangle', 0.03],
    bass: 'triangle',
    on: { bass: [0, 4, 8, 12], chord: [2, 6, 10, 14], kick: [0, 8], snare: [4, 12], hat: [2, 6, 10, 14] },
    busy: 0,
  },
  deck: {
    bpm: 116,
    steps: 16,
    root: 50,
    scale: DORIAN,
    chords: [0],
    lead: ['sawtooth', 0.04, 0.2],
    pad: ['sawtooth', 0.012],
    bass: 'triangle',
    on: { bass: [0, 8], chord: [4, 12], kick: [0, 8], snare: [4, 12], hat: [] },
    busy: 0,
  },
  swing: {
    bpm: 126,
    steps: 16,
    root: 48,
    scale: MAJOR,
    chords: [0],
    lead: ['sawtooth', 0.045, 0.3],
    pad: ['triangle', 0.045],
    bass: 'triangle',
    on: { bass: [0, 4, 8, 12], chord: [4, 12], kick: [0, 8], snare: [4, 12], hat: [0, 4, 6, 8, 12, 14] },
    busy: 0,
    swing: 0.5,
  },
  space: {
    bpm: 72,
    steps: 16,
    root: 50,
    scale: LYDIAN,
    chords: [0, 1, 0, 4, 5, 1, 3, 1],
    lead: ['sine', 0.09, 1.1],
    pad: ['sine', 0.05],
    bass: 'sine',
    on: { bass: [0, 10], chord: [0], kick: [0], snare: [], hat: [6, 14] },
    busy: 0.2,
    arp: true,
  },
  court: {
    bpm: 104,
    steps: 12,
    root: 50,
    scale: DORIAN,
    chords: [0, 6, 0, 4, 2, 6, 0, 0],
    lead: ['triangle', 0.1, 0.2],
    pad: ['triangle', 0.035],
    bass: 'triangle',
    on: { bass: [0, 6], chord: [0, 4, 6, 10], kick: [0], snare: [], hat: [3, 6, 9] },
    busy: 0.55,
  },
  boss: {
    bpm: 144,
    steps: 16,
    root: 43,
    scale: MINOR,
    chords: [0, 0, 5, 4, 0, 0, 1, 4],
    lead: ['sawtooth', 0.035, 0.18],
    pad: ['sawtooth', 0.018],
    bass: 'sawtooth',
    on: { bass: [0, 2, 3, 6, 8, 10, 11, 14], chord: [0, 6, 12], kick: [0, 3, 8, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
    busy: 0.42,
  },
};

export class Music {
  volume = Number(saved('music') ?? 0.5);
  private out: GainNode | null = null;
  private song: GainNode | null = null;
  private ctx: AudioContext | null = null;
  private noise: AudioBuffer | null = null;
  private style: Style | null = null;
  private wish: MusicWish = {};
  private key = '';
  private tune: (number | null)[] = [];
  /** A real one, with its notes and one list of chords for each bar. */
  private known: { tune: Tune; notes: ReturnType<typeof notes>; chords: number[][][] } | null = null;
  private step = 0;
  private next = 0;
  private timer: ReturnType<typeof setInterval> | null = null;

  begin(ctx: AudioContext, noise: AudioBuffer) {
    if (this.ctx) return;
    this.ctx = ctx;
    this.noise = noise;
    this.out = ctx.createGain();
    this.out.gain.value = this.volume;
    this.out.connect(ctx.destination);
    this.timer = setInterval(() => this.plan(), 60);
    const key = this.key;
    this.key = '';
    if (key) this.play(this.wish);
  }

  /** In slow motion it is slower and deeper too. */
  pace = 1;

  setVolume(v: number) {
    this.volume = v;
    save('music', String(v));
    if (this.out) this.out.gain.value = v;
  }

  /** Goes over to another style; only tempo, energy and key change while it plays. */
  play(w: MusicWish | null, tuneSeed = 7) {
    const known = w?.tune && Object.hasOwn(TUNES, w.tune) ? TUNES[w.tune]! : null;
    const name = known ? 'tune ' + w!.tune : w ? (w.style ?? 'cosy') : '';
    this.wish = w ?? {};
    if (name === this.key) return;
    this.key = name || '';
    if (!this.ctx || !this.out) return;
    const now = this.ctx.currentTime;
    if (this.song) {
      const old = this.song;
      old.gain.setTargetAtTime(0, now, 0.35);
      setTimeout(() => old.disconnect(), 3000);
      this.song = null;
    }
    this.style = name ? (STYLES[known?.style ?? name] ?? STYLES.cosy!) : null;
    this.known = known && { tune: known, notes: notes(known), chords: known.chords.split(' ').map((b) => b.split(',').map(chord)) };
    if (!this.style) return;
    this.song = this.ctx.createGain();
    this.song.gain.setValueAtTime(0, now);
    this.song.gain.linearRampToValueAtTime(1, now + 1.2);
    this.song.connect(this.out);
    this.compose(this.style, tuneSeed + name.length * 31);
    this.step = 0;
    this.next = now + 0.15;
  }

  /** Eight bars: a phrase, an answer to it, the phrase again, and an end. */
  private compose(s: Style, seed: number) {
    let r = seed * 7919;
    const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
    let at = 4;
    const bars = (n: number, end: boolean) => {
      const out: (number | null)[] = [];
      for (let i = 0; i < n * s.steps; i++) {
        const strong = i % 4 === 0;
        const last = end && i >= (n - 1) * s.steps + s.steps / 2;
        if (last ? i % (s.steps / 2) !== 0 : i % 2 || rnd() > s.busy * (strong ? 1.7 : 0.9)) {
          out.push(null);
          continue;
        }
        at += last ? 0 : Math.round((rnd() - 0.5) * 5);
        at = Math.max(0, Math.min(9, at));
        // On the beat it is a note of the chord: relative to its root.
        out.push(strong || last ? [0, 2, 4, 7, 9][Math.min(4, Math.round(at / 2))]! : at);
      }
      return out;
    };
    const a = bars(2, false);
    this.tune = [...a, ...bars(2, true), ...a, ...bars(2, true)];
  }

  private note(s: Style, degree: number): number {
    const n = s.scale.length;
    return s.root + (this.wish.key ?? 0) + s.scale[((degree % n) + n) % n]! + 12 * Math.floor(degree / n);
  }

  private plan() {
    const c = this.ctx;
    const s = this.style;
    if (!c || !s || c.state !== 'running') return;
    if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.22) {
      const { tune, chords } = this.known ?? {};
      const round = tune ? Math.floor(this.step / (chords!.length * s.steps)) : 0;
      const bpm = tune ? tune.bpm * (tune.faster ? 1 + Math.min(4, round) * 0.22 : 1) : (this.wish.tempo ?? s.bpm);
      const len = 60 / Math.max(40, Math.min(220, bpm)) / 4 / this.pace ** 0.7;
      this.beat(s, this.step, this.next + (this.step % 2 ? len * (s.swing ?? 0) : 0), len);
      this.step++;
      this.next += len;
    }
  }

  private beat(s: Style, step: number, t: number, len: number) {
    const energy = this.wish.energy ?? 0.6;
    const i = step % s.steps;
    const bar = Math.floor(step / s.steps);
    const k = this.known;
    const degree = s.chords[bar % s.chords.length]!;
    const now = k?.chords[bar % k.chords.length];
    const tones = now?.[Math.floor((i / s.steps) * now.length)];
    /** A note of the chord: 0, 2 and 4 are its three, 7 is the first one again and higher. */
    const pitch = (d: number) => (tones ? tones[Math.floor((d % 7) / 2)]! + 12 * Math.floor(d / 7) : this.note(s, degree + d));
    const has = (l: number[]) => l.includes(i);
    if (has(s.on.bass))
      this.tone(
        pitch(i === 0 || s.on.bass.length < 3 ? 0 : k ? (i % 8 ? 4 : 0) : [0, 4, 0, 2][i % 4]!) - 12,
        t,
        len * 2.2,
        s.bass === 'sawtooth' ? 0.055 : 0.15,
        s.bass,
        420,
      );
    if (s.arp && energy > 0.35 && i % 2 === 0) this.tone(pitch([0, 2, 4, 7][(i / 2) % 4]!) + 12, t, len * 1.6, 0.022, 'square', 1800);
    if (has(s.on.chord)) {
      const long = s.on.chord.length === 1 ? s.steps * len : len * 2.4;
      for (const d of [0, 2, 4]) this.tone(pitch(d), t, long, s.pad[1], s.pad[0], s.pad[0] === 'sawtooth' ? 900 : 4000, s.on.chord.length === 1 ? 0.25 : 0.01);
    }
    const tune = k?.notes.get(step % (k.chords.length * s.steps));
    // Two of them, a bit apart, sound fuller.
    if (tune) for (const by of [0, 12]) this.tone(tune[0] + by, t, Math.max(len * 1.4, tune[1] * len * 0.95), s.lead[1] * (by ? 0.35 : 1), s.lead[0], 3200);
    // The melody rests every third time around.
    const lead = k ? null : this.tune[step % this.tune.length];
    if (lead !== null && lead !== undefined && energy > 0.25 && Math.floor(bar / 8) % 3 !== 2)
      this.tone(this.note(s, degree + lead) + 12, t, Math.max(len * 1.5, s.lead[2]), s.lead[1], s.lead[0], 2600);
    if (energy > 0.4) {
      if (has(s.on.kick)) this.kick(t);
      if (has(s.on.snare)) this.hit(t, 1900, 0.12, 0.09);
    }
    if (energy > 0.5 && has(s.on.hat)) this.hit(t, 8500, 0.035, 0.05);
  }

  private tone(midi: number, t: number, len: number, v: number, type: OscillatorType, cut: number, attack = 0.012) {
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    const f = c.createBiquadFilter();
    o.type = type;
    o.frequency.value = 440 * 2 ** ((midi - 69) / 12) * this.pace ** 0.4;
    f.type = 'lowpass';
    f.frequency.value = cut;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(attack + 0.05, len));
    o.connect(f).connect(g).connect(this.song!);
    o.start(t);
    o.stop(t + len + 0.1);
  }
  private kick(t: number) {
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(0.2, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g).connect(this.song!);
    o.start(t);
    o.stop(t + 0.22);
  }
  private hit(t: number, freq: number, len: number, v: number) {
    const c = this.ctx!;
    const s = c.createBufferSource();
    const f = c.createBiquadFilter();
    const g = c.createGain();
    s.buffer = this.noise;
    f.type = 'bandpass';
    f.frequency.value = freq;
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f).connect(g).connect(this.song!);
    s.start(t, Math.random());
    s.stop(t + len + 0.02);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.play(null);
  }
}
