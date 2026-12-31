// A match in the workshop of somebody who makes a game. It keeps the tape of all that came from outside, and since a match
// with the same seed and the same tape always goes the same way, one can go back to any moment, also with other code.
import { randomLook } from '../shared/look.ts';
import { TICK_HZ, type Vec3 } from '../shared/physics.ts';
import type { BuildChange, ClientMsg, LabLine, LabNews, LabOrder, LabStep, ServerMsg } from '../shared/protocol.ts';
import { Builder, Refused } from './build.ts';
import { count, finite, vec, words } from './clean.ts';
import type { Birth } from './origin.ts';
import { Room, type RoomOptions } from './room.ts';
import { traced } from './trace.ts';
import { withoutTypes } from './types.ts';

/** What came from outside, and before which step. */
type Entry = { frame: number } & (
  { t: 'connect'; pid: string; who: Parameters<Room['connect']> } | { t: 'disconnect'; pid: string } | { t: 'msg'; pid: string; m: ClientMsg }
);

/** After so many minutes the tape is full. */
const LONGEST = 30 * 60 * TICK_HZ;
/** So many steps at once, when it goes fast. Then the process says that it is alive. */
const PART = 150;
/** Who looks at what was played before is another one than who played it. */
const EYES = 'eyes:';

/** A script can answer whatever it likes, so only what belongs there goes on. */
const pairs = (x: unknown, most: number): [string, string][] =>
  Array.isArray(x)
    ? x
        .slice(0, most)
        .filter(Array.isArray)
        .map(([k, v]) => [words(k, 41), words(v, 400)])
    : [];
const stepsOf = (x: unknown): LabStep[] =>
  Array.isArray(x)
    ? x
        .slice(0, 2001)
        .filter(Array.isArray)
        .map(([line, names]) => [count(line), Object.fromEntries(pairs(Object.entries((names ?? {}) as object), 60))])
    : [];

/** What a browser says about building, with nothing in it that does not belong there. */
function tidy(c: BuildChange): BuildChange {
  const num = (v: unknown, most: number) => Math.max(-most, Math.min(most, Number(v) || 0));
  const three = (v: unknown, most: number) => [0, 1, 2].map((i) => num((v as number[])[i], most)) as Vec3;
  if ('add' in c) {
    const add = { ...c.add };
    if (JSON.stringify(add).length > 2000) throw new Refused('That is too much for one thing');
    return { add, ...(c.like === undefined ? {} : { like: Number(c.like) }) };
  }
  return {
    id: Number(c.id),
    ...(Array.isArray(c.pos) ? { pos: three(c.pos, 1000) } : {}),
    ...(c.turn === undefined ? {} : { turn: num(c.turn, 3600) }),
    ...(Array.isArray(c.size) ? { size: three(c.size, 400).map((v) => Math.max(0.05, v)) as Vec3 } : {}),
    ...(typeof c.color === 'string' && /^#[0-9a-f]{6}$/i.test(c.color) ? { color: c.color } : {}),
    ...(c.gone ? { gone: true } : {}),
    ...(c.all ? { all: true } : {}),
  };
}

export class Lab {
  room!: Room;
  private o: RoomOptions;
  private code: string;
  private seed: number;
  private began = Date.now();
  private tape: Entry[] = [];
  private next = 0;
  private frame = 0;
  private end = 0;
  private still = false;
  /** What was played before comes again. */
  private again = false;
  private busy = false;
  private muted = false;
  /** The code is other code than before. */
  private fresh = false;
  private stops: number[] = [];
  private people = new Map<string, Parameters<Room['connect']>>();
  private lines: LabLine[] = [];
  private told = '';
  private tells = 0;
  private ms = 0;
  private work: Promise<void> = Promise.resolve();
  /** Where it shall go back to, as long as it has not begun. More of the same wishes only change it. */
  private goal: { frame: number; look: boolean } | null = null;
  /** The step after which the world of the match is there. */
  private built = 0;
  /** So many mistakes the script makes anyway until then. */
  private faults: number | null = null;
  private builder = new Builder((code, other) => this.births(code, !!other));
  private tell: (n: LabNews) => void;

  private constructor(o: RoomOptions, tell: (n: LabNews) => void) {
    this.o = o;
    this.code = o.code;
    this.seed = o.seed ?? Math.floor(Math.random() * 2 ** 31);
    this.tell = tell;
  }

  static async open(o: RoomOptions, tell: (n: LabNews) => void): Promise<Lab> {
    const lab = new Lab(o, tell);
    lab.room = await lab.make(o.code, false);
    // Nobody wants to see the countdown each time.
    while (lab.room.phase === 'countdown') lab.step();
    lab.end = lab.frame;
    lab.built = lab.frame + 3;
    return lab;
  }

  /** The same match from its beginning. */
  private make(code: string, trace: boolean, mute = false, more: { seed?: number; births?: () => void } = {}): Promise<Room> {
    let at: Room | null = null;
    return Room.open({
      ...this.o,
      code,
      seed: more.seed ?? this.seed,
      now: this.began,
      lab: { trace, births: !!more.births },
      send: (pid, m) => !mute && this.send(pid, m),
      // What is tried out here leaves no trace, and no end is the last one.
      onEnd: undefined,
      onSave: undefined,
      onLog: (kind, text, line) => {
        if (kind === 'error') more.births?.();
        // What was played already is not said again, but other code makes other mistakes.
        if (!mute && (!this.muted || (this.fresh && kind === 'error'))) this.log(kind, text, line, at);
      },
    }).then((r) => (at = r));
  }

  /** While something comes again, people get what their eyes see, and not what their character got then. */
  private send(pid: string, m: ServerMsg) {
    if (this.muted) return;
    if (pid.startsWith(EYES)) this.o.send(pid.slice(EYES.length), m);
    else if (!this.again) this.o.send(pid, m);
  }

  log(kind: LabLine['kind'], text: string, line = 0, room: Room | null = this.room ?? null) {
    const at = room ? Math.round(room.time * 10) / 10 : null;
    const same = this.lines.find((l) => l.text === text && l.line === line);
    if (same) same.n++;
    else if (this.lines.length < 200) this.lines.push({ kind, text, line, at, n: 1 });
  }

  // --- What comes from outside ---

  connect(...who: Parameters<Room['connect']>) {
    this.people.set(who[0], who);
    this.told = '';
    this.run(() => (this.again ? this.watch(who) : this.put({ frame: this.frame, t: 'connect', pid: who[0], who })));
  }
  disconnect(pid: string) {
    this.people.delete(pid);
    this.run(() => {
      if (this.again) this.room.disconnect(EYES + pid);
      else this.put({ frame: this.frame, t: 'disconnect', pid });
    });
  }
  message(pid: string, m: ClientMsg) {
    if (m.t === 'lab') return this.order(m.order);
    if (this.busy || this.still || this.again || m.t === 'pause') return;
    // The tape counts the steps of the match only.
    this.put({ frame: this.frame, t: 'msg', pid, m: m.t === 'in' ? { ...m, k: Number(m.k) - this.room.skew } : m });
  }
  private put(e: Entry) {
    this.tape.push(e);
    this.next = this.tape.length;
    this.play(e, this.room);
  }
  private play(e: Entry, room: Room) {
    if (e.t === 'connect') room.connect(...e.who);
    else if (e.t === 'disconnect') room.disconnect(e.pid);
    else room.message(e.pid, e.m);
  }
  private watch([pid, name]: Parameters<Room['connect']>) {
    this.room.connect(EYES + pid, name, randomLook(), {}, true);
  }

  // --- Time ---

  /** One step of the world, with what came before it when it comes again. */
  private step() {
    if (this.again) this.next = this.feed(this.room, this.next);
    const before = this.room.scriptMs;
    this.room.tick();
    this.ms += (this.room.scriptMs - before - this.ms) * 0.05;
    this.frame++;
    if (!this.again) this.end = this.frame;
  }
  /** Gives a room what came before the step that it is at. */
  private feed(room: Room, next: number, frame = this.frame): number {
    for (; this.tape[next] && this.tape[next]!.frame <= frame; next++) this.play(this.tape[next]!, room);
    return next;
  }

  /** Thirty times a second. */
  tick() {
    if (this.busy) return;
    const over = this.room.finished;
    if (over || this.end >= LONGEST) this.still = true;
    this.room.still = this.still;
    if (!this.still) {
      this.step();
      if (this.stops.length && Number(this.room.lab({ do: 'hit' }))) void this.run(() => this.halt());
      else if (this.again && this.frame >= this.end) {
        this.still = true;
        this.log('note', 'This is as far as you have played');
      }
    } else if (!over) this.room.rest();
    if (++this.tells % 10 === 0) this.news();
  }

  /** One of the lines has been reached. */
  private async halt() {
    this.still = true;
    await this.look(true);
  }

  private news() {
    if (this.lines.length) this.tell({ k: 'log', lines: this.lines.splice(0) });
    let seen: Pick<Extract<LabNews, { k: 'now' }>, 'state' | 'players' | 'things'> = { state: [], players: [], things: 0 };
    try {
      if (!this.room.finished) {
        const { state, players, things } = JSON.parse(this.room.lab({ do: 'peek' })) as Record<string, unknown>;
        seen = { state: pairs(state, 60), players: pairs(players, 16), things: count(things) };
      }
    } catch {
      // A script can break also this. Then there is nothing to see.
    }
    const now: LabNews = {
      k: 'now',
      frame: this.frame,
      end: this.end,
      still: this.still,
      again: this.again,
      busy: this.busy,
      over: this.room.finished,
      ms: Math.round(this.ms * 100) / 100,
      stops: this.stops,
      ...seen,
    };
    const json = JSON.stringify(now);
    if (json !== this.told) this.tell(now);
    this.told = json;
  }

  // --- What somebody wants ---

  /** One after the other, and nothing else happens meanwhile. */
  private run(f: () => unknown): Promise<void> {
    return (this.work = this.work.then(async () => {
      this.busy = true;
      try {
        await f();
      } catch (e) {
        const where = (e as { where?: string }).where ?? '';
        this.log('error', (e as Error).message + (where ? ' ' + where : ''), Number(/:(\d+)/.exec(where)?.[1] ?? 0));
      }
      this.busy = false;
      if (this.room) this.news();
    }));
  }
  /** For tests: when everything is done. */
  settled(): Promise<void> {
    return this.work;
  }

  /** Going back plays everything again, so many presses in a row are one way. */
  private back(frame: number, look: boolean) {
    const waits = this.goal;
    this.goal = { frame: Math.max(0, Math.min(this.end, frame)), look: look || !!waits?.look };
    if (waits) return;
    void this.run(async () => {
      const to = this.goal!;
      this.goal = null;
      this.still = true;
      await this.go(to.frame);
      if (to.look) await this.look();
    });
  }

  order(o: LabOrder) {
    const n = o.do === 'step' ? Math.max(-300, Math.min(300, Math.round(Number(o.n)) || 1)) : 0;
    if (n < 0) return this.back((this.goal?.frame ?? this.frame) + n, true);
    if (o.do === 'go') return this.back(Math.round(Number(o.frame)) || 0, false);
    void this.run(async () => {
      if (o.do === 'still') {
        this.still = o.on === true;
        if (!this.still && this.again && (o.mine === true || this.frame >= this.end)) this.take();
      } else if (o.do === 'step') {
        this.still = true;
        for (let i = 0; i < n && !this.room.finished && !(this.again && this.frame >= this.end); i++) this.step();
        await this.look();
      } else if (o.do === 'stops') {
        const had = this.stops.length > 0;
        this.stops = Array.isArray(o.lines) ? [...new Set(o.lines.map(Number))].filter((l) => l > 0 && l < 1e5).slice(0, 50) : [];
        // Only a script that says where it is can stop there.
        if (had !== this.stops.length > 0) await this.go(this.frame);
        else this.mark(this.room);
      } else if (o.do === 'steps') await this.look();
      else if (o.do === 'build') await this.build(o.change);
      else if (o.do === 'about') {
        try {
          this.tell({ k: 'thing', thing: await this.builder.about(this.code, Number(o.id)) });
        } catch (e) {
          if (!(e instanceof Refused)) throw e;
          this.tell({ k: 'thing', thing: { id: Number(o.id), line: 0, chance: true, all: [], new: false } });
        }
      }
    });
  }

  // --- Building by hand ---

  /** The code that somebody has built and that runs already. */
  private builds = '';
  private async build(change?: BuildChange[]) {
    this.still = true;
    const before = this.code;
    let code = before;
    let why: string | undefined;
    if (change) {
      try {
        code = await this.builder.all(before, Array.isArray(change) ? change.slice(0, 60).map(tidy) : []);
      } catch (e) {
        if (!(e instanceof Refused)) throw e;
        why = e.message;
      }
    }
    if (code !== before) {
      this.code = this.builds = code;
      this.faults = null;
    }
    if (code !== before || !change) await this.go(Math.min(this.built, this.end));
    if (change) return this.tell({ k: 'built', before, code, ...(why ? { why } : {}) });
    try {
      await this.builder.ready(code);
    } catch (e) {
      if (!(e instanceof Refused)) throw e;
      this.tell({ k: 'built', before, code, why: e.message });
    }
  }
  /** What a script makes until the world is there. other: in a match with other chances. */
  private async births(code: string, other: boolean): Promise<Birth[] | null> {
    let wrong = 0;
    let room: Room | null = null;
    try {
      room = await this.make(code, false, true, { ...(other ? { seed: this.seed + 1 } : {}), births: () => wrong++ });
      let next = 0;
      for (let f = 0; f < this.built && !room.finished; f++) {
        next = this.feed(room, next, f);
        room.tick();
      }
      // So that the process can say that it is alive.
      await new Promise((r) => setImmediate(r));
      if (!other) this.faults ??= wrong;
      if (room.finished || (!other && wrong > this.faults!)) return null;
      return (JSON.parse(room.lab({ do: 'births' })) as unknown[][]).slice(0, 4000).map(([id, kind, pos, turn, size, calls, how, was, hidden]) => ({
        id: count(id),
        kind: words(kind, 60),
        pos: vec(pos),
        turn: finite(turn),
        size: vec(size),
        calls: (Array.isArray(calls) ? calls.slice(0, 12) : []).filter(Array.isArray).map(([l, c]) => [Math.min(1e5, count(l)), Math.min(1e5, count(c))]),
        how: how && typeof how === 'object' && !Array.isArray(how) ? (how as Birth['how']) : {},
        was: words(was, 120),
        hidden: !!hidden,
      }));
    } catch {
      return null;
    } finally {
      room?.close();
    }
  }

  /** Other code for the same match: everything so far happens again with it, and then it goes on. */
  change(code: string): Promise<void> {
    return this.run(async () => {
      const old = this.code;
      // What was built by hand runs already when the editor has it.
      if (code === this.builds) return;
      this.code = code;
      this.builds = '';
      this.faults = null;
      this.fresh = true;
      try {
        await this.go(this.frame);
        // Who builds by hand sees it, and steps back often.
        if (!this.still || this.frame > this.built) this.log('note', 'The new code runs, from the same moment on');
      } catch (e) {
        this.code = old;
        throw e;
      } finally {
        this.fresh = false;
      }
    });
  }

  /** From here on it is played anew, and what came after is forgotten. */
  private take() {
    this.again = false;
    this.tape = this.tape.slice(0, this.next);
    this.end = this.frame;
    for (const who of this.people.values()) {
      this.room.disconnect(EYES + who[0]);
      this.put({ frame: this.frame, t: 'connect', pid: who[0], who });
    }
  }

  private mark(room: Room) {
    if (this.stops.length) room.lab({ do: 'stops', lines: this.places() });
  }
  /** Where it stops: a line on which nothing happens stands for the next one on which something does. */
  private places(): number[] {
    const lines = [...traced(withoutTypes(this.code).code).matchAll(/__line\((\d+),/g)].map((m) => Number(m[1]));
    return this.stops.map((s) => lines.reduce((best, l) => (l >= s && l < best ? l : best), Infinity)).filter(Number.isFinite);
  }

  /** A new room that has come as far as this step. */
  private async until(frame: number, trace: boolean, mute: boolean): Promise<{ room: Room; next: number; at: number }> {
    const room = await this.make(this.code, trace, mute);
    let next = 0;
    let f = 0;
    for (; f < frame && !room.finished; f++) {
      next = this.feed(room, next, f);
      room.tick();
      if (f % PART === PART - 1) await new Promise((r) => setImmediate(r));
    }
    return { room, next, at: f };
  }

  private async go(frame: number) {
    // Who plays right now goes on playing, when it is the same moment.
    const live = !this.again && frame === this.end;
    this.muted = true;
    try {
      let { room, next, at } = await this.until(frame, this.stops.length > 0, false);
      if (room.finished && at > 1) {
        // With this code it was over earlier. What there was to see last is better than nothing.
        room.close();
        frame = at - 1;
        this.fresh = false;
        this.still = true;
        ({ room, next } = await this.until(frame, this.stops.length > 0, false));
        this.log('note', 'The match is over here', 0, room);
      }
      const old = this.room;
      // The browser has seen later steps than this one.
      room.skew = Math.max(0, old.ticks + old.skew + 1 - room.ticks);
      this.room = room;
      old.close();
      this.frame = frame;
      this.next = next;
      this.again = !live;
      this.mark(room);
      if (this.stops.length && !room.finished) room.lab({ do: 'hit' });
    } finally {
      this.muted = false;
    }
    this.room.still = this.still;
    if (live) this.take();
    else for (const who of this.people.values()) this.watch(who);
  }

  /** What the script did in the last step. Another room finds out, so nothing changes in this one. */
  private async look(stop = false) {
    const frame = this.frame - 1;
    if (frame < 0) return;
    const { room, next } = await this.until(frame, true, true);
    try {
      this.feed(room, next, frame);
      if (room.finished) return;
      room.lab({ do: 'record' });
      room.tick();
      if (room.finished) return void this.tell({ k: 'steps', frame, steps: [], cut: false, stop: 0 });
      const took = JSON.parse(room.lab({ do: 'take' })) as Record<string, unknown>;
      const steps = stepsOf(took.steps);
      const places = stop ? this.places() : [];
      const at = steps.findIndex(([line]) => places.includes(line));
      this.tell({ k: 'steps', frame, steps, cut: took.cut === true, stop: Math.max(0, at) });
    } finally {
      room.close();
    }
  }
}
