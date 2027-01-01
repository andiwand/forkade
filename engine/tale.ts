// What a match was like, and not only whether it works: who was ahead and for how long, when nothing happened, how
// long people had to wait, and where the biggest moment was. The playtest tells it, and tools/look.ts takes its pictures by it.
import { TICK_HZ } from '../shared/physics.ts';
import type { GameEvent, MatchResult, ScoreRow } from '../shared/protocol.ts';
import type { Room } from './room.ts';

/** In numbers, so that several matches can be laid side by side. Times are in seconds of play. */
export interface Tale {
  seconds: number;
  ended: boolean;
  /** The team or the player that won, or null for nobody, or everybody together. */
  winner: string | null;
  /** How often somebody else was ahead, or null where there is nobody to be ahead of. */
  leads: number | null;
  /** From which share of the match on the winner was ahead to the end, 0 to 1. Late is exciting. */
  decided: number | null;
  /** First and second at the end. */
  first: number;
  second: number;
  /** The longest time in which nothing happened, and when it began. */
  quiet: [secs: number, from: number];
  /** The share of the time that people were out, and the longest that one of them had to wait. */
  out: number;
  wait: number;
  /** What one player heard and saw: how many of each kind. */
  sounds: Record<string, number>;
  fx: Record<string, number>;
  banners: number;
  shakes: number;
  /** When play began, when it was over, and when the most happened, in ticks of the room. */
  began: number;
  over: number;
  peak: number;
}

/** These happen all the time, and are no news. */
const USUAL = new Set(['swing', 'bump', 'emote', 'jump', 'shot']);
/** How much each tells of a big moment. */
const WEIGHT: Record<string, number> = { banner: 5, shake: 3, fx: 1, sound: 0.3, synth: 0.3 };

export class Teller {
  private room: Room;
  private began = -1;
  private over = -1;
  private last = new Map<number, string>();
  private counted = 0;
  private ahead: string | null = null;
  private leads = 0;
  /** Since when the one who is ahead has been. */
  private since = 0;
  private news = 0;
  private quiet: [number, number] = [0, 0];
  private outs = new Map<number, number>();
  private wait = 0;
  private outTicks = 0;
  private allTicks = 0;
  private heat: number[] = [];
  private sounds: Record<string, number> = {};
  private fx: Record<string, number> = {};
  private banners = 0;
  private shakes = 0;

  constructor(room: Room) {
    this.room = room;
  }

  /** What one player gets to hear and see. */
  hear(json: string) {
    if (!json.includes('"ev":')) return;
    for (const e of (JSON.parse(json) as { ev?: GameEvent[] }).ev ?? []) {
      this.warm(WEIGHT[e.e] ?? 0);
      if (e.e === 'sound') this.sounds[e.n] = (this.sounds[e.n] ?? 0) + 1;
      else if (e.e === 'fx') this.fx[e.n] = (this.fx[e.n] ?? 0) + 1;
      else if (e.e === 'shake') this.shakes++;
      else if (e.e === 'banner') this.banners++;
      if (e.e === 'banner' || e.e === 'feed' || e.e === 'shake') this.news = this.room.ticks;
    }
  }
  private warm(by: number) {
    const s = Math.floor(this.room.ticks / TICK_HZ);
    this.heat[s] = (this.heat[s] ?? 0) + by;
  }
  /** Teams where there are some, or else each for themselves. */
  private sides(rows: ScoreRow[]): [string, number][] {
    const teams = this.room.teams;
    if (teams.length < 2) return rows.map((r) => [r.name, r.score]);
    return teams.map((t, i) => [t.name, rows.reduce((n, r) => n + (r.team === i ? r.score : 0), 0)]);
  }

  /** After each tick. */
  tick() {
    const { room } = this;
    const t = room.ticks;
    if (room.phase === 'over') {
      if (this.over < 0) {
        this.hush(t);
        this.over = t;
      }
      return;
    }
    if (room.phase !== 'play') return;
    if (this.began < 0) this.began = this.news = this.since = t;
    const rows = room.scores();
    for (const r of rows) {
      const now = r.score + '/' + r.alive;
      const was = this.last.get(r.id);
      this.last.set(r.id, now);
      if (was !== undefined && was !== now) {
        // Points that come each second are no news either.
        if (was.split('/')[1] !== String(r.alive)) this.warm(r.alive ? 1 : 5);
        else this.warm(0.5);
        this.news = t;
      }
      this.allTicks++;
      if (r.alive) this.outs.delete(r.id);
      else {
        this.outTicks++;
        const from = this.outs.get(r.id) ?? t;
        this.outs.set(r.id, from);
        this.wait = Math.max(this.wait, t - from);
      }
    }
    let n = 0;
    for (const [k, v] of Object.entries(room.counts)) if (!USUAL.has(k)) n += v;
    if (n !== this.counted) this.news = t;
    this.counted = n;
    this.hush(t);
    const [a, b] = this.sides(rows).sort((x, y) => y[1] - x[1]);
    if (!a || !b || a[1] === b[1] || a[0] === this.ahead) return;
    if (this.ahead !== null) this.leads++;
    this.ahead = a[0];
    this.since = t;
  }
  private hush(t: number) {
    if (t - this.news > this.quiet[0]) this.quiet = [t - this.news, this.news];
  }

  tell(end: MatchResult | null): Tale {
    const began = Math.max(0, this.began);
    const over = this.over < 0 ? this.room.ticks : this.over;
    const long = Math.max(1, over - began);
    const secs = (t: number) => Math.round((t / TICK_HZ) * 10) / 10;
    const rows = end?.rows ?? this.room.scores();
    const sides = this.sides(rows).sort((x, y) => y[1] - x[1]);
    const won = end?.rows.filter((r) => r.won) ?? [];
    const teams = this.room.teams;
    const alone = won.length === 1 || (teams.length > 1 && won.length > 0 && won.every((r) => r.team === won[0]!.team));
    const winner = !alone || rows.length < 2 ? null : teams.length > 1 ? (teams[won[0]!.team]?.name ?? null) : won[0]!.name;
    // All of them win or lose together, so nobody is ahead of anybody.
    const against = sides.length > 1 && !(end && !winner && (won.length === 0 || won.length === rows.length));
    // Three seconds count together. The beginning and the end have pictures of their own.
    let peak = began + long / 2;
    let most = 0;
    for (let s = Math.ceil((began + long * 0.2) / TICK_HZ); s < (began + long * 0.93) / TICK_HZ; s++) {
      const h = (this.heat[s - 1] ?? 0) * 0.5 + (this.heat[s] ?? 0) + (this.heat[s + 1] ?? 0) * 0.5;
      if (h > most) [most, peak] = [h, (s + 0.7) * TICK_HZ];
    }
    return {
      seconds: secs(long),
      ended: !!end,
      winner,
      leads: against ? this.leads : null,
      decided: !against || !winner ? null : winner === this.ahead ? Math.round(((this.since - began) / long) * 100) / 100 : 1,
      first: sides[0]?.[1] ?? 0,
      second: sides[1]?.[1] ?? 0,
      quiet: [secs(this.quiet[0]), secs(this.quiet[1] - began)],
      out: Math.round((this.outTicks / Math.max(1, this.allTicks)) * 100) / 100,
      wait: secs(this.wait),
      sounds: this.sounds,
      fx: this.fx,
      banners: this.banners,
      shakes: this.shakes,
      began,
      over,
      peak: Math.round(peak),
    };
  }
}

const list = (o: Record<string, number>) =>
  Object.entries(o)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([k, n]) => k + ' ' + n)
    .join(', ') || 'none';
const percent = (n: number) => Math.round(n * 100) + ' %';

/** Lines for the report of one match. */
export function told(t: Tale): string[] {
  return [
    t.leads === null
      ? 'Ahead: nobody, they win or lose together.'
      : `Ahead: changed ${t.leads} times` + (t.decided === null ? '.' : `, and the winner was ahead for good after ${percent(t.decided)} of the match.`),
    `Quiet: at most ${t.quiet[0]} s without news, from ${t.quiet[1]} s on. Out: ${percent(t.out)} of the time of all players, and one of them for ${t.wait} s.`,
    `One player heard: ${list(t.sounds)}. Saw: ${list(t.fx)}; banners ${t.banners}, shakes ${t.shakes}.`,
  ];
}

const middle = (l: number[]) => l.toSorted((a, b) => a - b)[Math.floor(l.length / 2)]!;
const span = (l: number[], of: (n: number) => string | number = (n) => n) =>
  l.length ? `${of(Math.min(...l))} to ${of(Math.max(...l))}, mostly ${of(middle(l))}` : 'never';

/** Several matches of one game, each with another seed. */
export function compared(all: Tale[]): string {
  const wins = new Map<string, number>();
  for (const t of all) wins.set(t.winner ?? 'nobody alone', (wins.get(t.winner ?? 'nobody alone') ?? 0) + 1);
  const leads = all.flatMap((t) => t.leads ?? []);
  const decided = all.flatMap((t) => t.decided ?? []);
  return [
    `${all.length} matches, ${all.filter((t) => t.ended).length} of them ended by themselves.`,
    'Seconds: ' + span(all.map((t) => Math.round(t.seconds))),
    ...(leads.length ? ['Changes of who is ahead: ' + span(leads)] : []),
    ...(decided.length ? ['Winner ahead for good after: ' + span(decided, percent)] : []),
    'First and second: ' + all.map((t) => t.first + '/' + t.second).join(', '),
    'Longest quiet time, s: ' + span(all.map((t) => t.quiet[0])),
    'Longest wait of somebody who is out, s: ' + span(all.map((t) => t.wait)),
    'Won: ' +
      [...wins]
        .sort((a, b) => b[1] - a[1])
        .map(([k, n]) => k + ' ' + n)
        .join(', '),
  ].join('\n');
}
