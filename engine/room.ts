// A room runs one match (or the lobby): characters, physics, weapons, bots' legs and what each
// player may see. The rules come from the game's script in the sandbox. The room knows nothing
// about sockets or processes: messages go out through `send`, and somebody calls `tick`.
import {
  EYE,
  HEIGHT,
  RADIUS,
  TICK,
  lookDir,
  makeSolid,
  newCharState,
  overlaps,
  slide,
  stepChar,
  type CameraMode,
  type CharInput,
  type CharParams,
  type Vec3,
  STEP,
  STEER,
  RIDES,
  RUNNERS,
  rideSize,
  steers,
} from '../shared/physics.ts';
import {
  BTN,
  MOVES,
  type ClientMsg,
  type Manifest,
  type MatchResult,
  type Paused,
  type SceneInfo,
  type ScoreRow,
  type ServerMsg,
  type Settings,
} from '../shared/protocol.ts';
import type { Animals } from '../shared/animals.ts';
import { cleanLook, dressed, isColor, randomLook, type Look } from '../shared/look.ts';
import { EMOTES, FX, SOUNDS } from '../shared/models.ts';
import { fillTeams } from '../shared/teams.ts';
import { REALMS, type Realm } from '../shared/realms.ts';
import { POSE_ROOM, rideOf, turnTo, wideOf, yawOf, type Actor, type Ent, type Place } from './actors.ts';
import { arrive, idle, think, where } from './bots.ts';
import { cleanEvent, cleanGrey, cleanHud, cleanWeapon, count, finite, r2, r3, r4, vec, words } from './clean.ts';
import { aboutModel, cleanManifest, cleanSettings, teamsOf } from './manifest.ts';
import { Nav } from './nav.ts';
import { REWIND, Shots } from './shots.ts';
import { Things, rot } from './things.ts';
import { View } from './view.ts';
import { MAX_ERROR, Sandbox, ScriptError, lineOf, place } from './sandbox.ts';

type Point = [number, number];
/** The shortest way from one line to another on the floor, or null where they cross. */
function apart([a, b]: [Point, Point], [c, d]: [Point, Point]): Point | null {
  const side = (p: Point, q: Point, r: Point) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return null;
  let best: Point = [c[0] - a[0], c[1] - a[1]];
  const look = (p: Point, q: Point, r: Point, k: number) => {
    const [x, z] = [r[0] - q[0], r[1] - q[1]];
    const t = Math.max(0, Math.min(1, ((p[0] - q[0]) * x + (p[1] - q[1]) * z) / (x * x + z * z || 1)));
    const way: Point = [(q[0] + x * t - p[0]) * k, (q[1] + z * t - p[1]) * k];
    if (Math.hypot(...way) < Math.hypot(...best)) best = way;
  };
  for (const p of [a, b]) look(p, c, d, 1);
  for (const p of [c, d]) look(p, a, b, -1);
  return best;
}
const MAX_NPCS = 80;
/** Gestures that go together with walking. */
const ON_THE_WAY = new Set(['wave', 'laugh', 'point', 'clap', 'cry']);
const LOTS = 3e6;

/** Seconds from the word until a stopped match goes on, how long it stands at most, and how long until the next pause. */
const AGAIN = 3;
const LONGEST = 600;
const GAP = 5;

/** For so many steps a lobby knows where somebody was: three hours. */
const STAYS = 3 * 3600 * 30;

export interface Seat {
  pid: string | null;
  name: string;
  look: Look;
  animals?: Animals;
  /** The team that was chosen before the match. */
  team?: number | null;
  saved?: Record<string, unknown>;
}

export interface RoomOptions {
  code: string;
  match: string | null;
  settings?: unknown;
  seats: Seat[];
  seed?: number;
  /** With a seed: the time of the clock when it begins, in milliseconds. The clock of the script goes on from there with the steps. */
  now?: number;
  /** The lobby has no countdown and no end, and everybody who comes gets a new character. */
  lobby?: boolean;
  /** Names and colours instead of those of the game: a game night can have the same teams all the time. */
  teams?: Manifest['teams'] | null;
  games?: unknown;
  send: (pid: string, msg: ServerMsg) => void;
  onEnd?: (r: MatchResult) => void;
  onSave?: (pid: string, data: Record<string, unknown>) => void;
  /** line: where in the script, or 0. */
  onLog?: (kind: 'log' | 'error', text: string, line: number) => void;
  /** For a workshop: the script can be looked into. trace: and says at each line where it is. */
  lab?: { trace: boolean; births?: boolean };
  /** For tests: bots get what is on the screen of a person as well. So mistakes in hud() show up, and pictures have it. */
  huds?: boolean;
}

export class Room {
  manifest!: Manifest;
  settings: Settings = {};
  /** The teams of this match. Empty when everybody plays for themselves. */
  teams: Manifest['teams'] = [];
  phase: 'countdown' | 'play' | 'over' = 'countdown';
  time = 0;
  ticks = 0;
  errors = 0;
  private errorsFrom = 0;
  /** Names that a script has used and that don't exist: each is told once. */
  private odd = new Set<string>();
  finished = false;
  /** Milliseconds that the script has used, for the report of a playtest. */
  scriptMs = 0;
  worstMs = 0;
  /** Counts of what happened, for the report of a playtest. */
  counts: Record<string, number> = {};
  o: RoomOptions;
  private box!: Sandbox;
  realm!: Realm;
  matter = new Things(this);
  shown = new View(this);
  shots = new Shots(this);
  ents = this.matter.ents;
  world = this.matter.world;
  nav = new Nav(this.world);
  private navT = 0;
  actors = new Map<number, Actor>();
  private players: Actor[] = [];
  /** Where people were when they left this lobby. */
  private spots = new Map<string, { at: Place; tick: number }>();
  events: unknown[][] = [];
  rnd = dice(1);
  /** Draws the numbers that others see instead of who somebody is. */
  private chance = Math.random;
  private bumps = new Map<string, number>();
  move!: Realm['move'];
  camera: CameraMode = 'third';
  private saves = new Map<string, Record<string, unknown>>();
  timeLeft: number | null = null;
  /** Slow motion: how fast time runs, where that goes to, and for how many more seconds (0: until the game says so). */
  slow = { now: 1, to: 1, left: 0 };
  anonymous = false;
  killY = -12;
  phaseT = 0;
  private startPending = false;
  private result: MatchResult | null = null;
  private nextSeat = 1;
  private pubs = new Set<number>();

  private constructor(o: RoomOptions) {
    this.o = o;
  }

  static async open(o: RoomOptions): Promise<Room> {
    const room = new Room(o);
    await room.setup();
    return room;
  }

  private async setup() {
    this.box = await Sandbox.open(this.o.code, (w, a) => this.ask(w, a), {
      lab: !!this.o.lab,
      trace: this.o.lab?.trace,
      births: this.o.lab?.births,
      now: this.o.seed === undefined ? undefined : (this.o.now ?? 0),
    });
    const seed = this.o.seed ?? Math.floor(Math.random() * 2 ** 31);
    // With a seed everything comes out the same each time. Without one nobody can work out who has which number.
    if (this.o.seed !== undefined) this.chance = dice(seed + 2);
    this.manifest = cleanManifest(JSON.parse(this.box.call('__manifest', '', 500)) as Record<string, unknown>);
    this.settings = cleanSettings(this.manifest, this.o.settings);
    this.realm = REALMS[this.manifest.realm];
    this.move = { ...this.realm.move };
    this.camera = this.manifest.camera;
    this.world.ground = this.realm.ground.on ? 0 : null;
    this.timeLeft = this.manifest.duration || null;
    for (const s of this.o.seats) this.players.push(this.makeActor(this.nextSeat++, s));
    this.teams = teamsOf(this.manifest, this.settings);
    if (this.o.teams?.length === this.teams.length) this.teams = this.o.teams;
    const teams = this.teams.length;
    if (teams)
      fillTeams(
        this.o.seats.map((s) => s.team),
        teams,
      ).forEach((t, i) => (this.players[i]!.team = t));
    const atOnce = this.o.lobby || this.manifest.counts;
    if (atOnce) this.phase = 'play';
    this.rnd = dice(seed + 1);
    const out = this.box.call(
      '__setup',
      JSON.stringify({
        seed,
        huds: !!this.o.huds,
        settings: this.settings,
        teams: this.teams,
        duration: this.timeLeft,
        games: this.o.games ?? [],
        roster: this.players.map((p, i) => this.row(p, this.o.seats[i]?.saved, this.o.seats[i]?.animals)),
      }),
      4000,
    );
    this.apply(JSON.parse(out) as unknown[][]);
    if (atOnce) this.startPending = true;
  }

  close() {
    this.box?.close();
  }

  private row(p: Actor, saved?: Record<string, unknown>, animals?: Animals | null) {
    return { id: p.id, name: p.name, bot: p.pid === null, look: p.look, team: p.team, saved: saved ?? {}, ...animals };
  }

  private makeActor(id: number, s: { pid: string | null; name: string; look: Look }, npc = false): Actor {
    let pub: number;
    do pub = 1 + Math.floor(this.chance() * 999999);
    while (this.pubs.has(pub));
    this.pubs.add(pub);
    this.shown.pubOf.set(id, pub);
    const a: Actor = {
      id,
      pub,
      pid: s.pid,
      name: s.name,
      npc,
      c: newCharState(0, 0, 0),
      yaw: 0,
      pitch: 0,
      camera: null,
      shot: null,
      last: null,
      best: Infinity,
      bestT: 0,
      gaveUp: null,
      buttons: 0,
      was: 0,
      inputs: [],
      ack: 0,
      budget: 4,
      silent: 99,
      viewTick: 0,
      stun: 0,
      dead: false,
      hold: null,
      weapon: null,
      ammo: 0,
      cool: 0,
      idle: 0,
      draw: 0,
      using: null,
      used: 0,
      usedUp: false,
      opens: -Infinity,
      emote: null,
      emoteT: 0,
      seated: false,
      ride: null,
      soar: 0,
      walked: 0,
      say: null,
      sayT: 0,
      fell: false,
      view: {},
      sent: new Map(),
      history: [],
      team: -1,
      score: 0,
      hp: 100,
      maxHp: 0,
      speed: 1,
      jump: 1,
      grip: 1,
      frozen: false,
      wish: [0, 0],
      headed: 0,
      posed: '',
      stood: null,
      cursor: null,
      hidden: false,
      ghost: false,
      nameHidden: false,
      look: npc ? s.look : dressed(s.look, this.manifest.costume),
      scale: 1,
      go: null,
      path: null,
      pathT: 0,
      stale: false,
      stuckT: 0,
      lastD: 0,
      side: 0,
      lookTo: null,
      useEnt: null,
      attack: null,
      press: 0,
    };
    this.actors.set(id, a);
    return a;
  }

  // --- People ---

  get people(): number {
    return this.players.filter((p) => p.pid).length;
  }

  /** Lets somebody in: into the place of a bot, or in the lobby as a new character. Who only watches gets none, and no
   *  script hears of them. */
  connect(pid: string, name: string, look: Look, saved: Record<string, unknown> = {}, watch = false, animals: Animals | null = null) {
    let a = this.players.find((p) => p.pid === pid) ?? null;
    if (!a && this.o.lobby && !watch) {
      a = this.makeActor(this.nextSeat++, { pid, name, look });
      this.players.push(a);
      this.events.push(['join', { ...this.row(a, saved, animals), at: this.spot(pid) }]);
    } else if (!a && !watch && this.phase !== 'over') {
      // Who comes back gets the own character again.
      const free = this.players.filter((p) => !p.pid);
      a = free.find((p) => p.last === pid) ?? free.find((p) => !p.dead && !p.last) ?? free.find((p) => !p.dead) ?? free[0] ?? null;
      if (a) {
        a.pid = pid;
        a.name = name;
        idle(a);
        // A new face in the crowd would tell who the player is.
        if (!this.anonymous) a.look = dressed(look, this.manifest.costume);
        this.events.push(['swap', a.id, name, false, this.anonymous ? null : a.look, saved, this.anonymous ? null : animals]);
      }
    }
    if (a) {
      a.inputs = [];
      a.ack = 0;
      a.silent = 99;
    }
    this.shown.viewers.set(pid, { pid, actor: a, things: new Set(), actors: new Set(), blind: new Set(), fresh: true, events: [], hud: '', top: '', me: '' });
    this.o.send(pid, { t: 'scene', scene: this.scene(a) });
    // The game may have set it before anybody was here, or before a connection broke.
    if (a?.shot) this.shown.viewers.get(pid)!.events.push({ e: 'camera', cam: a.shot });
  }

  /** Sees and hears what a bot does, which goes on playing: for playtests, and for pictures of them. */
  eyes(key: string, seat: number) {
    const a = this.players[seat] ?? null;
    this.shown.viewers.set(key, {
      pid: key,
      actor: a,
      things: new Set(),
      actors: new Set(),
      blind: new Set(),
      fresh: true,
      events: [],
      hud: '',
      top: '',
      me: '',
    });
    this.o.send(key, { t: 'scene', scene: this.scene(a) });
    if (a?.shot) this.shown.viewers.get(key)!.events.push({ e: 'camera', cam: a.shot });
  }

  /** A player who goes leaves the character to a bot, except in the lobby. */
  disconnect(pid: string) {
    const v = this.shown.viewers.get(pid);
    this.shown.viewers.delete(pid);
    const a = v?.actor ?? this.players.find((p) => p.pid === pid);
    if (!a) return;
    if (this.o.lobby) {
      if (a.hold) this.matter.letGo(a);
      for (const e of this.ents.values()) if (e.inside.delete(a.id)) this.events.push(['leave', a.id, e.id]);
      this.events.push(['part', a.id]);
      if (a.stood) this.spots.set(pid, { at: a.stood, tick: this.ticks });
      this.gone(a);
      this.players = this.players.filter((p) => p !== a);
      this.actors.delete(a.id);
      this.pubs.delete(a.pub);
    } else {
      a.last = pid;
      a.pid = null;
      a.name += ' (bot)';
      a.inputs = [];
      this.events.push(['swap', a.id, a.name, true, null, null, null]);
    }
  }

  /** Who comes back into a lobby, from a game or over a new connection, stands where they were, if there is still room. */
  private spot(pid: string): Place | null {
    for (const [id, s] of this.spots) if (this.ticks - s.tick > STAYS) this.spots.delete(id);
    const at = this.spots.get(pid)?.at;
    this.spots.delete(pid);
    if (!at) return null;
    const [x, y, z] = at;
    const floor = this.world.floorAt(x, z, y + 0.3, RADIUS * 0.6);
    const free = !this.world.near(x, z, RADIUS).some((s) => s.y < y + HEIGHT && s.y + s.h > y + 0.3 && overlaps(s, x, z, RADIUS * 0.9));
    return floor !== null && y - floor < 0.5 && free ? at : null;
  }

  setLook(pid: string, look: Look, name: string, animals: Animals | null = null) {
    const a = this.players.find((p) => p.pid === pid);
    if (!a) return;
    a.name = name;
    if (this.anonymous) return;
    a.look = dressed(look, this.manifest.costume);
    this.events.push(['dress', a.id, a.look, animals]);
  }

  /** Nothing remembers a character that has left. The lobby runs for weeks. */
  private gone(a: Actor) {
    this.shown.hudOne.delete(a.id);
    for (const e of this.ents.values()) {
      e.inside.delete(a.id);
      if (e.stuck?.a === a) this.matter.stick(e, null);
    }
    this.shown.left.push(a.id);
  }

  /** Data for the script from outside, such as the list of games for the lobby. */
  tell(what: string, value: unknown) {
    this.events.push(['data', what, value]);
  }

  private scene(a: Actor | null): SceneInfo {
    return {
      match: this.o.match,
      game: this.manifest.name,
      title: this.manifest.name,
      about: this.manifest.about,
      controls: this.manifest.controls,
      realm: this.manifest.realm,
      camera: this.camera,
      you: a?.pub ?? null,
      teams: this.teams,
      scores: this.manifest.scores,
    };
  }

  message(pid: string, m: ClientMsg) {
    const a = this.shown.viewers.get(pid)?.actor;
    if (!a) return;
    if (m.t === 'in') {
      // Steps for the room before this one may still be on their way.
      if (!Array.isArray(m.i) || (m.y !== undefined && m.y !== a.pub)) return;
      a.viewTick = Math.max(0, count(m.k));
      for (const i of m.i.slice(0, 20)) {
        if (typeof i !== 'object' || !i || count(i.s) <= (a.inputs.at(-1)?.s ?? a.ack)) continue;
        const [mx, mz] = [finite(i.mx), finite(i.mz)];
        const far = Math.max(1, Math.hypot(mx, mz));
        // Only a step counts: who sends empty lists would hang in the air.
        a.silent = 0;
        a.inputs.push({
          s: count(i.s),
          mx: mx / far,
          mz: mz / far,
          b: finite(i.b) & 127,
          r: finite(i.r),
          p: Math.max(-1.55, Math.min(1.55, finite(i.p))),
          ...(Array.isArray(i.c) ? { c: [finite(i.c[0]), finite(i.c[1])] as [number, number] } : {}),
        });
      }
      if (a.inputs.length > 30) a.inputs.splice(0, a.inputs.length - 12);
    } else if (this.halt && m.t !== 'pause') {
      // Or all of it would happen at once when it goes on.
      return;
    } else if (m.t === 'act') {
      // The two buttons come with the steps, where the weapon and the hands are asked first.
      if (typeof m.n === 'string' && m.n !== 'primary' && m.n !== 'secondary' && this.live(a)) this.events.push(['action', a.id, m.n.slice(0, 20)]);
    } else if (m.t === 'emote') {
      if (!(EMOTES as readonly unknown[]).includes(m.n) || a.dead || a.stun > 0) return;
      a.emote = m.n;
      a.emoteT = 2.2;
      a.seated = false;
      this.count('emote');
      this.events.push(['emote', a.id, a.emote]);
    } else if (m.t === 'pause') this.pause(a, m.on === true);
  }

  // --- The pause ---

  /** Who has stopped the match, and in how many seconds it goes on. */
  get paused(): Paused | null {
    if (this.still) return { by: '', left: null };
    const h = this.halt;
    return h && { by: h.name, left: h.left === null ? null : Math.ceil(h.left) };
  }
  private halt: { by: Actor; name: string; left: number | null; since: number } | null = null;
  private nextHalt = 0;
  /** A workshop has stopped the time. Its steps don't count, but the browser goes on counting. */
  still = false;
  skew = 0;
  rest() {
    this.skew++;
    this.shown.snapshots();
  }
  /** Asks what stands in a workshop's script (script/lab.ts). */
  lab(order: { do: 'stops' | 'hit' | 'record' | 'take' | 'peek' | 'births'; lines?: number[] }): string {
    return this.finished ? '' : this.box.call('__lab', JSON.stringify(order), 400);
  }

  /** Everybody who plays can stop the match, and everybody can let it go on. Not in a lobby, where nobody would miss anything. */
  private pause(a: Actor, on: boolean) {
    if (this.o.lobby || this.phase !== 'play') return;
    if (!on) {
      if (this.halt) this.halt.left ??= AGAIN;
    } else if (this.halt) {
      // It can't be held for ever by asking again and again.
      if (!this.stale(this.halt)) this.halt.left = null;
    } else if (this.ticks >= this.nextHalt) this.halt = { by: a, name: a.name, left: null, since: this.ticks };
  }

  /** Nobody waits forever, and not for somebody who has left, and whose place a bot may have. */
  private stale(h: { by: Actor; since: number }): boolean {
    return !this.actors.has(h.by.id) || !h.by.pid || (this.ticks - h.since) * TICK > LONGEST;
  }

  /** true while everything stands still. */
  private halted(): boolean {
    const h = this.halt;
    if (!h) return false;
    this.ticks++;
    if (this.stale(h)) h.left ??= AGAIN;
    if (h.left !== null && (h.left -= TICK) <= 0) {
      this.halt = null;
      this.nextHalt = this.ticks + GAP / TICK;
    }
    // What they pressed in the meantime counts for nothing.
    for (const a of this.actors.values()) {
      if (!a.inputs.length) continue;
      const last = a.inputs.at(-1)!;
      a.ack = last.s;
      a.inputs = [];
    }
    this.shown.snapshots();
    return true;
  }

  count(k: string) {
    this.counts[k] = (this.counts[k] ?? 0) + 1;
  }

  /** For playtests: where the players are, how the score stands and how much there is. */
  peek(): { name: string; x: number; z: number; yaw: number }[] {
    return this.players.map((p) => ({ name: p.name, x: p.c.x, z: p.c.z, yaw: p.yaw }));
  }
  scores(): ScoreRow[] {
    return this.rows();
  }
  get things(): number {
    return this.ents.size;
  }

  // --- One tick ---

  tick() {
    if (this.finished || this.halted()) return;
    this.ticks++;
    this.phaseT += TICK;
    const dt = TICK * this.flow();
    if (this.phase === 'countdown' && this.phaseT >= 3.6) {
      this.phase = 'play';
      this.phaseT = 0;
      this.startPending = true;
      this.shown.all({ e: 'sound', n: 'whistle' });
    }
    if (this.phase === 'play') this.time += dt;

    if (this.ticks % 300 === 0) for (const [k, at] of this.bumps) if (at < this.ticks - 24) this.bumps.delete(k);
    this.navT += dt;
    if (this.navT > 0.8) {
      this.nav.refresh();
      this.navT = 0;
    }

    this.nav.spent = 0;
    this.matter.glides(dt);
    // All bots look before the first one moves, so nobody knows more because of the order.
    const bots = new Map<Actor, CharInput>();
    for (const a of this.actors.values()) {
      this.wear(a, dt);
      if (!a.pid) bots.set(a, { ...think(this, a, dt) });
    }
    for (const a of this.actors.values()) this.moveActor(a, bots.get(a));
    this.separate();
    for (const a of this.actors.values()) this.act(a, dt);
    this.matter.props(dt);
    this.matter.touches();
    for (const a of this.actors.values()) {
      a.history.push([a.c.x, a.c.y, a.c.z]);
      if (a.history.length > REWIND) a.history.shift();
      if (a.c.y < this.killY) {
        if (!a.fell) this.events.push(['fell', a.id]);
        a.fell = true;
      } else a.fell = false;
    }
    this.script(dt);
    this.shown.snapshots();
    if (this.phase === 'over' && this.phaseT > 4.5) this.finish();
  }

  /** How fast time runs in this tick. It goes over from one to the other, so that nothing jerks. */
  private flow(): number {
    const s = this.slow;
    if (s.left > 0 && (s.left -= TICK) <= 0) s.to = 1;
    if (s.now === s.to) return s.now;
    const by = TICK * 4;
    s.now = Math.abs(s.to - s.now) <= by ? s.to : r2(s.now + Math.sign(s.to - s.now) * by);
    this.shown.show('pace', s.now);
    return s.now;
  }

  private finish() {
    if (this.finished) return;
    this.finished = true;
    this.keep();
    this.close();
    this.o.onEnd?.(this.result ?? { rows: this.rows().map((r) => ({ ...r, won: false })), reason: '' });
  }

  params(a: Actor): CharParams {
    const w = a.hold && !this.shown.model(a.hold.v.model)?.group.startsWith('item') ? 0.8 : 1;
    return {
      speed: this.move.speed * a.speed * w,
      sprint: this.move.sprint * a.speed * w,
      jump: this.move.jump * a.jump,
      // Who has fallen out of the world stays there, and doesn't take the camera along into the deep.
      gravity: a.dead && a.c.y < this.killY ? 0 : this.move.gravity,
      grip: this.move.grip * a.grip,
      frozen: a.frozen || a.stun > 0 || a.dead || this.phase === 'countdown',
      height: HEIGHT * a.scale,
      radius: RADIUS * a.scale,
      line: this.camera === 'side',
      ...(rideOf(a) && { ride: a.ride, ...(rideSize(a.ride) && { radius: rideSize(a.ride)!.radius, height: rideSize(a.ride)!.height }) }),
      ...(a.soar && rideOf(a) === 'fly' && { soar: a.soar }),
      ...(this.slow.now !== 1 && { pace: this.slow.now }),
    };
  }

  /** What gets less with the time. */
  private wear(a: Actor, dt: number) {
    a.stun = Math.max(0, a.stun - dt);
    a.cool = Math.max(0, a.cool - dt);
    if (a.emoteT > 0 && (a.emoteT -= dt) <= 0) a.emote = null;
    if (a.sayT > 0 && (a.sayT -= dt) <= 0) a.say = null;
    a.was = a.buttons;
  }

  /** i: what a bot wants. People have sent their steps. */
  private moveActor(a: Actor, i?: CharInput) {
    if (a.dead && a.c.y < this.killY) a.c.vx = a.c.vy = a.c.vz = 0;
    const p = this.params(a);
    const step = (i: CharInput) => {
      const hit = stepChar(a.c, { ...i, yaw: a.yaw, down: !!(a.buttons & BTN.crouch), ...(a.pid && { pitch: a.pitch }) }, p, this.world);
      if (hit > 9) this.events.push(['land', a.id, r2(hit)]);
      // A plane has its own mind about where it points to.
      if (p.ride === 'plane') [a.yaw, a.pitch] = [a.c.yaw, a.c.nose];
    };
    if (a.pid) {
      a.silent += TICK;
      a.budget = Math.min(16, a.budget + 2);
      let n = a.inputs.length > 8 ? 4 : a.inputs.length > 4 ? 3 : 2;
      let pressed = 0;
      while (n-- > 0 && a.inputs.length && a.budget > 0) {
        const i = a.inputs.shift()!;
        a.budget--;
        a.ack = i.s;
        // A car can't turn around at once.
        if (p.ride !== 'plane') {
          a.yaw = steers(a.ride) ? turnTo(a.yaw, i.r, STEER * 1.6 * STEP) : i.r;
          a.pitch = i.p;
        }
        a.buttons = i.b;
        a.wish = [i.mx, i.mz];
        a.cursor = i.c ?? null;
        if (!p.frozen) this.moves(a, i.mx || i.mz || i.b & BTN.jump);
        pressed |= i.b;
        step({ mx: i.mx, mz: i.mz, jump: !!(i.b & BTN.jump), sprint: !!(i.b & BTN.sprint) });
      }
      a.buttons = pressed || a.buttons;
      if (a.silent > 0.5) {
        a.buttons = 0;
        a.wish = [0, 0];
        for (let i = 0; i < 2; i++) step({ mx: 0, mz: 0, jump: false, sprint: false });
      }
    } else if (i) {
      // Also for whoever stands, or walks somewhere.
      if (a.buttons & BTN.jump && !a.dead && this.phase !== 'countdown') i.jump = true;
      a.cursor = null;
      if (!p.frozen) this.moves(a, i.mx || i.mz);
      step(i);
      step({ ...i, jump: i.jump && !!a.ride });
    }
    if (p.frozen) a.buttons &= ~(BTN.use | BTN.primary | BTN.secondary);
    this.roomFor(a);
    if (this.o.lobby && a.pid && a.c.ground && !a.ride && !a.dead && (this.ents.get(a.c.on)?.glided ?? -1) < 0)
      a.stood = [a.c.x, a.c.y, a.c.z, (a.yaw * 180) / Math.PI];
  }

  /** Who bends or stretches in a pose needs more room than somebody who stands, so walls push them away. */
  private roomFor(a: Actor) {
    const pose = a.dead ? undefined : POSE_ROOM[String(a.view.pose)];
    const now = pose ? [a.view.pose, a.yaw, a.c.x, a.c.z].join() : '';
    if (now === a.posed) return;
    if (pose)
      for (const [turn, far] of [
        [0, pose[0]],
        [Math.PI / 2, pose[1]],
        [-Math.PI / 2, pose[1]],
      ] as const) {
        const d = lookDir(a.yaw + turn, 0);
        const back: Vec3 = [-d[0], 0, -d[2]];
        for (const y of [0.3, 1.1]) {
          const o: Vec3 = [a.c.x, a.c.y + y, a.c.z];
          const wall = this.world.raycast(o, d, far);
          if (!wall) continue;
          // Not into what is on the other side.
          const free = (this.world.raycast(o, back, far + RADIUS)?.t ?? Infinity) - RADIUS;
          const by = Math.max(0, Math.min(far - wall.t, free));
          a.c.x += back[0] * by;
          a.c.z += back[2] * by;
        }
      }
    a.posed = pose ? [a.view.pose, a.yaw, a.c.x, a.c.z].join() : '';
  }

  /** Whoever walks stops sitting or dancing; one can still wave. */
  private moves(a: Actor, on: unknown) {
    // Of who is hidden one sees only the animal that they play, and it can roar while it runs.
    if (!on || !a.emote || a.hidden || ON_THE_WAY.has(a.emote)) a.walked = 0;
    // The last steps before sitting down don't count.
    else if ((a.walked += STEP) > 0.25) {
      a.emote = null;
      a.emoteT = 0;
    }
  }

  /** From the first dog to who stands behind on the sled. Everybody else is a point. */
  private reach(a: Actor): [Point, Point] {
    const [s, c] = [Math.sin(a.yaw), Math.cos(a.yaw)];
    const at = (z: number): Point => (a.ride === 'sled' ? [a.c.x + s * z, a.c.z + c * z] : [a.c.x, a.c.z]);
    return [at(-4.2), at(RUNNERS)];
  }

  /** Characters don't stand in each other. Fast contact is a bump. */
  private separate() {
    const list = [...this.actors.values()].filter((a) => !a.dead && !a.ghost);
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i]!;
        const b = list[j]!;
        let dx = b.c.x - a.c.x;
        let dz = b.c.z - a.c.z;
        if (a.ride === 'sled' || b.ride === 'sled') {
          if (dx * dx + dz * dz > 81) continue;
          const way = apart(this.reach(a), this.reach(b));
          // Where two cross, they go apart at their middles.
          if (way) [dx, dz] = way;
          else [dx, dz] = [dx * 0.1, dz * 0.1];
        }
        // The small walk between the legs of a giant.
        if (!a.ride && !b.ride && Math.max(a.scale, b.scale) > 2 * Math.min(a.scale, b.scale)) continue;
        const min = wideOf(a) + wideOf(b);
        const d2 = dx * dx + dz * dz;
        if (d2 >= min * min || Math.abs(a.c.y - b.c.y) > HEIGHT * (a.soar && b.soar ? 1.6 : 0.9 * Math.min(a.scale, b.scale))) continue;
        const d = Math.sqrt(d2) || 0.01;
        const nx = d2 ? dx / d : 1;
        const nz = d2 ? dz / d : 0;
        const k = (min - d) * 0.25;
        a.c.x -= nx * k;
        a.c.z -= nz * k;
        b.c.x += nx * k;
        b.c.z += nz * k;
        const va = a.c.vx * nx + a.c.vz * nz;
        const vb = -(b.c.vx * nx + b.c.vz * nz);
        const force = va + vb;
        // Cars and helicopters bounce off.
        if (a.ride && b.ride && force > 0)
          for (const [x, k] of [
            [a.c, -0.6],
            [b.c, 0.6],
          ] as const) {
            x.vx += nx * force * k;
            x.vz += nz * force * k;
          }
        if (force < 2.5) continue;
        const key = a.id + ':' + b.id;
        if ((this.bumps.get(key) ?? -9) > this.ticks - 24) continue;
        this.bumps.set(key, this.ticks);
        this.count('bump');
        // The one who ran into the other comes first.
        this.events.push(va >= vb ? ['bump', a.id, b.id, r2(force)] : ['bump', b.id, a.id, r2(force)]);
      }
  }

  canUse(a: Actor, e: Ent, less = 0): boolean {
    if (!e.v.use && !e.v.carry) return false;
    if (!this.matter.there(e, a)) return false;
    const dy = e.pos[1] - a.c.y;
    if (dy > 2.2 || dy < -1.6) return false;
    // From the side of the thing, not from its middle.
    const dx = a.c.x - e.pos[0];
    const dz = a.c.z - e.pos[2];
    const cos = Math.cos(yawOf(e));
    const sin = Math.sin(yawOf(e));
    const lx = Math.max(0, Math.abs(dx * cos - dz * sin) - e.size[0] / 2);
    const lz = Math.max(0, Math.abs(dx * sin + dz * cos) - e.size[2] / 2);
    return Math.hypot(lx, lz) <= e.reach - 0.6 - less;
  }

  findUse(a: Actor): Ent | null {
    let best: Ent | null = null;
    let bestD = Infinity;
    const f = lookDir(a.yaw, 0);
    for (const e of this.ents.values()) {
      if (!e.v.use && !e.v.carry) continue;
      if (!this.canUse(a, e) || (a.hold && e.v.carry && !e.v.use)) continue;
      const dx = e.pos[0] - a.c.x;
      const dz = e.pos[2] - a.c.z;
      const d = Math.hypot(dx, dz);
      // An animal that runs around with somebody lets everything else go first: the horse beside it, a door.
      const s = d - ((dx * f[0] + dz * f[2]) / (d || 1)) * 0.8 + (e.stuck?.a.npc ? 1.5 : 0);
      if (s < bestD) {
        bestD = s;
        best = e;
      }
    }
    return best;
  }

  /** Whether somebody can do something now. */
  live(a: Actor) {
    return !a.dead && a.stun <= 0 && !a.frozen && this.phase === 'play';
  }

  private act(a: Actor, dt: number) {
    const down = a.buttons & ~a.was;
    const live = this.live(a);
    // Use: at once, or by holding the key.
    if (!live || !(a.buttons & BTN.use)) {
      a.using = null;
      a.used = 0;
    } else {
      if (down & BTN.use) {
        const e = a.useEnt !== null ? (this.ents.get(a.useEnt) ?? null) : this.findUse(a);
        if (e) {
          a.using = e;
          a.used = 0;
          if (e.v.hold) this.events.push(['work', a.id, e.id]);
        } else if (a.hold) this.matter.letGo(a);
      }
      const e = a.using;
      if (e) {
        if (!this.ents.has(e.id) || !this.canUse(a, e)) {
          a.using = null;
          a.used = 0;
        } else if ((a.used += dt) >= (e.v.hold ?? 0)) {
          a.using = null;
          a.used = 0;
          a.usedUp = true;
          a.opens = this.time;
          this.count('use');
          if (e.v.use) this.events.push(['use', a.id, e.id]);
          else this.matter.take(a, e, true);
        }
      }
    }
    if (!live) {
      a.draw = 0;
      return;
    }
    if (down & BTN.secondary) this.events.push(['action', a.id, 'secondary']);
    if (down & BTN.primary) {
      this.events.push(['action', a.id, 'primary']);
      if (a.hold) {
        const d = lookDir(a.yaw, Math.max(-0.4, Math.min(1.2, a.pitch + 0.22)));
        this.matter.letGo(a, [d[0] * 13 + a.c.vx * 0.5, d[1] * 13 + 1, d[2] * 13 + a.c.vz * 0.5]);
        a.cool = 0.4;
        a.idle = this.ticks + 13;
        return;
      }
    }
    const w = a.weapon;
    if (w?.kind === 'bow') {
      // Drawn while the button is held; letting go shoots.
      if (a.buttons & BTN.primary && a.ammo !== 0 && !a.hold) a.draw = Math.min(1, a.draw + dt / w.cooldown);
      else if (a.draw) {
        // A quick press is a mistake with a bow, and a short throw with anything else.
        // Whose hands are full by now, or who has no arrow left, only lets the string go.
        if (!(a.buttons & BTN.primary) && !a.hold && a.ammo !== 0 && (a.draw > 0.2 || w.model !== 'bow')) {
          if (a.ammo > 0) a.ammo--;
          if (w.model !== 'bow') this.shown.strike({ e: 'swing', a: a.pub }, a);
          this.events.push(['loose', a.id, r2(a.draw)]);
        }
        a.draw = 0;
      }
      return;
    }
    if (w && !a.hold && a.cool <= 0 && (down & BTN.primary || (w.auto && a.buttons & BTN.primary))) this.shots.fire(a, w);
  }

  /** Nothing solid is between two places. Bots ask it too. */
  clear(a: Vec3, b: Vec3, through?: number[]): boolean {
    return this.shots.clear(a, b, through);
  }

  // --- The script ---

  private script(dt: number) {
    const a: unknown[] = [];
    for (const x of this.actors.values())
      a.push([
        x.id,
        r2(x.c.x),
        r2(x.c.y),
        r2(x.c.z),
        r2(x.c.vx),
        r2(x.c.vy),
        r2(x.c.vz),
        r3(x.yaw),
        r3(x.pitch),
        this.flags(x),
        x.ammo,
        x.buttons,
        r2(x.wish[0]),
        r2(x.wish[1]),
        x.cursor && r2(x.cursor[0]),
        x.cursor && r2(x.cursor[1]),
        r2(Math.max(0, x.c.tank)),
        x.c.loop > 0,
      ]);
    const e: unknown[] = [];
    for (const x of this.ents.values())
      if (x.moved) {
        x.moved = false;
        e.push([x.id, r2(x.pos[0]), r2(x.pos[1]), r2(x.pos[2]), r4(x.yaw)]);
      }
    const ev = this.events;
    this.events = [];
    const run = this.phase === 'play';
    const start = this.startPending;
    this.startPending = false;
    const t0 = performance.now();
    try {
      const out = this.box.call('__frame', JSON.stringify({ dt, a, e, ev, run, start }), 400);
      if (out.length > LOTS) throw new ScriptError('The script says too much at once');
      const ms = performance.now() - t0;
      this.scriptMs += ms;
      this.worstMs = Math.max(this.worstMs, ms);
      this.apply(JSON.parse(out) as unknown[][]);
    } catch (err) {
      this.fail(err instanceof ScriptError ? err.message : String(err), err instanceof ScriptError ? err.where : '');
    }
    if (this.ticks % 30 === 0) this.keep();
  }

  /** What games save goes to the database once a second at most, and only the last of it. */
  private keep() {
    for (const [pid, data] of this.saves) this.o.onSave?.(pid, data);
    this.saves.clear();
  }

  /** A script that can't go on ends the match. */
  private fail(message: string, where: string) {
    this.o.onLog?.('error', message + (where ? ' ' + where : ''), lineOf(where));
    if (this.finished) return;
    this.result = { rows: this.rows().map((r) => ({ ...r, won: false })), reason: 'The game crashed', error: message + (where ? '\n' + where : '') };
    this.finish();
  }

  flags(a: Actor): number {
    return (
      (a.c.ground ? 1 : 0) |
      (a.stun > 0 ? 2 : 0) |
      (a.dead ? 4 : 0) |
      (a.buttons & BTN.crouch && !a.ride ? 8 : 0) |
      (a.buttons & BTN.sprint && Math.hypot(a.c.vx, a.c.vz) > 1 ? 16 : 0) |
      (a.using ? 32 : 0) |
      // Who fell out of the world, or into the water, is gone. Nobody floats around there.
      (a.dead && a.c.y < this.killY ? 64 : 0) |
      (a.seated ? 128 : 0)
    );
  }

  private ask(what: string, args: unknown[]): unknown {
    switch (what) {
      case 'model':
        return aboutModel(String(args[0]));
      case 'look': {
        let s = finite(args[0]) + 1;
        // NPCs wear what the players wear. Otherwise the clothes would tell them apart.
        return dressed(
          randomLook(() => {
            s = Math.sin(s * 12.9898 + 4.1) * 43758.5453;
            return (s = s - Math.floor(s));
          }),
          this.manifest.costume,
        );
      }
      case 'floor':
        return this.world.floorAt(finite(args[0]), finite(args[1]), 100);
      case 'slide': {
        const e = this.ents.get(count(args[0]));
        if (!e) return null;
        const b = makeSolid(e.id, 'box', e.pos, e.size, e.yaw);
        const parts = new Set(Array.isArray(args[3]) ? args[3] : []);
        // What is loose goes out of the way.
        return slide(b, this.world, vec(args[1]), finite(args[2], e.yaw), (id) => parts.has(id) || !!this.ents.get(id)?.loose).map(r3);
      }
      case 'line': {
        const a = vec(args[0]);
        const b = vec(args[1]);
        return this.shots.clear([a[0], a[1] + 1, a[2]], [b[0], b[1] + 1, b[2]], [count(args[2]), count(args[3])]);
      }
      case 'see': {
        const a = this.actors.get(count(args[0]));
        const o = (args[1] ?? {}) as { a?: number; p?: unknown; e?: unknown };
        const t = o.a !== undefined ? where(this, count(o.a)) : vec(o.p);
        if (!a || !t || (o.a !== undefined && this.actors.get(o.a)?.hidden)) return false;
        if (Math.hypot(t[0] - a.c.x, t[2] - a.c.z) > finite(args[2], 60)) return false;
        return this.shots.clear([a.c.x, a.c.y + EYE, a.c.z], [t[0], t[1] + 1, t[2]], [count(o.e)]);
      }
      case 'ray':
      case 'aim': {
        let o: Vec3;
        let d: Vec3;
        let self: Actor | null = null;
        const range = Math.min(200, finite(args[what === 'aim' ? 1 : 2], 40));
        if (what === 'aim') {
          self = this.actors.get(finite(args[0])) ?? null;
          if (!self) return { from: [0, 0, 0], pos: [0, 0, 0], dist: 0, color: '#ffffff' };
          ({ o, d } = this.shots.sight(self));
        } else {
          [o, d] = [vec(args[0]), vec(args[1])];
          // Not left to the script: a long one would take a very long time.
          const l = Math.hypot(...d) || 1;
          d = [d[0] / l, d[1] / l, d[2] / l];
        }
        if (what === 'ray' && args[3]) {
          const s = this.world.raycast(o, d, range);
          return s && { pos: [0, 1, 2].map((i) => r3(o[i]! + d[i]! * s.t)), dist: r3(s.t), e: s.id || null, a: null };
        }
        const h = this.shots.trace(o, d, range, self);
        if (what === 'ray' && h.miss) return null;
        const e = this.ents.get(h.e);
        const color = h.a ? h.a.look.shirt : (e?.v.color ?? (h.miss ? this.realm.sky.bottom : (this.shown.view.ground?.color ?? this.realm.ground.color)));
        return { from: o.map(r3), pos: [0, 1, 2].map((i) => r2(o[i]! + d[i]! * h.t)), dist: r2(h.t), a: h.a?.id ?? null, e: h.e || null, color };
      }
    }
    return null;
  }

  error(hook: string, text: string, stack = '') {
    if (this.finished) return;
    text = text.slice(0, MAX_ERROR);
    // A few now and then do no harm in a lobby that runs for weeks.
    if (this.time - this.errorsFrom > 300) {
      this.errorsFrom = this.time;
      this.errors = 0;
    }
    this.errors++;
    const where = place(stack);
    this.o.onLog?.('error', hook + ': ' + text + (where ? ' ' + where : ''), lineOf(where));
    if (this.errors === 60 && !this.o.lab) this.fail('Too many errors. The last: ' + text, place(stack));
  }

  /** A limit is told once: a script may run into it in every tick, and so many mistakes would end the match. */
  once(hook: string, text: string) {
    if (this.odd.has(text)) return;
    this.odd.add(text);
    this.error(hook, text);
  }

  /** What does not exist would just not show, and nobody would know why. */
  known(what: string, list: readonly string[], name: string) {
    if (list.includes(name) || this.odd.has(name) || this.odd.size > 40) return;
    this.odd.add(name);
    this.error(what, 'there is no "' + name + '"; there are: ' + list.join(', '));
  }

  private apply(cmds: unknown[][]) {
    let tells = 0;
    let logs = 0;
    for (const c of cmds) {
      switch (c[0]) {
        case 'E+':
          this.matter.spawn(count(c[1]), c[2] as Record<string, unknown>);
          break;
        case 'E=': {
          const e = this.ents.get(count(c[1]));
          if (e) this.matter.change(e, c[2] as Record<string, unknown>);
          break;
        }
        case 'E-': {
          const e = this.ents.get(count(c[1]));
          if (!e) break;
          if (e.holder) e.holder.hold = null;
          if (e.dirty?.p) this.shown.ended.set(e.id, e.dirty.p as Vec3);
          this.ents.delete(e.id);
          this.matter.fences.remove(e.id);
          this.world.remove(e.id);
          break;
        }
        case 'stick': {
          const e = this.ents.get(count(c[1]));
          const lean = Array.isArray(c[4]) ? [0, 1].map((i) => Math.max(-0.2, Math.min(0.2, finite((c[4] as unknown[])[i])))) : [];
          // Whether its bearer goes on looking where they walk.
          if (lean.length && (c[4] as unknown[])[2]) lean.push(1);
          if (e) this.matter.stick(e, this.actors.get(count(c[2])) ?? null, vec(c[3]), lean);
          break;
        }
        case 'glide': {
          const e = this.ents.get(count(c[1]));
          if (e) this.matter.stick(e, null);
          if (e) {
            const [to, off, by] = [vec(c[2]), vec(c[5] ?? [0, 0, 0]), finite(c[6])];
            const o = rot(off, -by);
            e.glide = {
              from: [e.pos[0] - o[0], e.pos[1] - o[1], e.pos[2] - o[2]],
              to,
              t: 0,
              secs: Math.max(TICK * this.slow.now, finite(c[3], 1)),
              yaw: typeof c[4] === 'number' ? [e.yaw, finite(c[4], e.yaw)] : null,
              off,
              by,
            };
          }
          break;
        }
        case 'push': {
          const e = this.ents.get(count(c[1]));
          if (e) this.matter.kick(e, vec(c[2]), this.actors.get(count(c[3])) ?? null);
          break;
        }
        case 'N+': {
          if ([...this.actors.values()].filter((a) => a.npc).length >= MAX_NPCS) {
            this.once('npc', 'at most ' + MAX_NPCS + ' NPCs');
            break;
          }
          const o = c[2] as Record<string, unknown>;
          const a = this.makeActor(count(c[1]), { pid: null, name: typeof o.name === 'string' ? o.name.slice(0, 24) : '', look: cleanLook(o.look) }, true);
          const p = vec(o.pos);
          a.c = newCharState(...p);
          a.yaw = finite(o.turn);
          break;
        }
        case 'N-': {
          const a = this.actors.get(count(c[1]));
          if (!a?.npc) break;
          if (a.hold) this.matter.letGo(a, undefined, false);
          this.actors.delete(a.id);
          this.pubs.delete(a.pub);
          this.gone(a);
          break;
        }
        case 'A=': {
          const a = this.actors.get(count(c[1]));
          if (a) this.changeActor(a, c[2] as Record<string, unknown>);
          break;
        }
        case 'A!': {
          const a = this.actors.get(count(c[1]));
          if (a) this.order(a, words(c[2], 20), c[3], c[4]);
          break;
        }
        case 'model':
          this.shown.addModel(words(c[1], 60), c[2] as Record<string, unknown>);
          break;
        case 'world':
          this.shown.changeWorld(c[1] as Record<string, unknown>);
          break;
        case 'slow':
          this.slow.to = Math.max(0.1, Math.min(1, finite(c[1], 1)));
          this.slow.left = Math.max(0, Math.min(60, finite(c[2])));
          break;
        case 'grey': {
          const view = cleanGrey(c[1]);
          this.shown.grey = view && { view, cells: new Uint8Array(view.nx * view.nz) };
          this.shown.greyNews.clear();
          this.shown.greyAll = true;
          break;
        }
        case 'grey=': {
          const { cells } = this.shown.grey ?? {};
          const list = Array.isArray(c[1]) ? c[1] : [];
          for (let i = 0; cells && i < Math.min(list.length, cells.length * 2); i += 2) {
            const at = count(list[i]);
            if (at < 0 || at >= cells.length) continue;
            cells[at] = Math.max(0, Math.min(9, Math.round(finite(list[i + 1]))));
            this.shown.greyNews.set(at, cells[at]!);
          }
          break;
        }
        case 'sheet':
          this.shown.sheets.change(count(c[1]), c[2], count(c[3]), c[4], c[5] as Record<string, unknown> | undefined);
          break;
        case 'hud': {
          const h = cleanHud(c[2]);
          if (c[1] === null) this.shown.hudAll = h;
          else if (this.actors.has(count(c[1]))) this.shown.hudOne.set(count(c[1]), h);
          break;
        }
        case 'tell': {
          if (tells++ > 150) break;
          const ev = cleanEvent(c[2]);
          if (!ev) break;
          if (ev.e === 'fx') this.known('fx', FX, ev.n);
          if (ev.e === 'sound') this.known('sound', SOUNDS, ev.n);
          if (c[1] === null) {
            if (ev.e !== 'ui') this.shown.all(ev);
          } else {
            const a = this.actors.get(count(c[1]));
            if (!a) break;
            // Only the doors of a lobby open panels, one each time: a script could keep somebody in them.
            if (ev.e === 'ui') {
              if (!this.manifest.lobby || this.time - a.opens > 5) break;
              a.opens = -Infinity;
            }
            // A camera of one's own also changes where one aims.
            if (ev.e === 'camera') {
              a.camera = ev.cam?.mode ?? null;
              a.shot = ev.cam;
            }
            for (const v of this.shown.viewers.values()) if (v.actor === a && v.events.length < 300) v.events.push(ev);
          }
          break;
        }
        case 'top':
          this.timeLeft = typeof c[1] === 'number' ? c[1] : null;
          this.anonymous = !!c[2] && this.phase !== 'over';
          this.killY = finite(c[3], -12);
          break;
        case 'save': {
          const a = this.actors.get(count(c[1]));
          const data = c[2];
          if (!a?.pid || !data || typeof data !== 'object' || Array.isArray(data)) break;
          if (JSON.stringify(data).length <= 8000) this.saves.set(a.pid, data as Record<string, unknown>);
          else this.error('save', 'at most 8000 letters for each player');
          break;
        }
        case 'end':
          this.end(Array.isArray(c[1]) ? c[1].map(count) : [], words(c[2], 200));
          break;
        case 'log':
          if (logs++ < 20) this.o.onLog?.('log', words(c[1], 500), lineOf(place(words(c[2], 2000))));
          break;
        case 'err':
          this.error(words(c[1], 40), words(c[2], 500), words(c[3], 2000));
          break;
      }
      if (this.finished) return;
    }
  }

  private end(winners: number[], reason: string) {
    if (this.phase === 'over' || this.o.lobby) return;
    this.phase = 'over';
    this.phaseT = 0;
    this.anonymous = false;
    const rows = this.players.map((p) => ({ ...this.scoreRow(p), won: winners.includes(p.id) }));
    rows.sort((a, b) => Number(b.won) - Number(a.won) || b.score - a.score);
    this.result = { rows, reason, scores: this.manifest.scores };
    // Nobody wins against nobody.
    const alone = rows.length === 1;
    const names = rows.filter((r) => r.won).map((r) => r.name);
    const team = this.teams.length && names.length ? this.teams[rows.find((r) => r.won)!.team] : null;
    this.shown.all({
      e: 'banner',
      text: alone
        ? reason || 'The end'
        : team
          ? team.name + ' wins!'
          : names.length === 0
            ? 'Nobody wins'
            : names.length > 2 && names.length === rows.length
              ? 'You all win!'
              : names.length > 3
                ? names.length + ' winners!'
                : names.join(' & ') + (names.length > 1 ? ' win!' : ' wins!'),
      sub: alone ? '' : reason,
      secs: 5,
      color: team?.color ?? '#ffd23f',
    });
    this.shown.all({ e: 'sound', n: names.length ? 'fanfare' : 'lose' });
    for (const id of winners) {
      const a = this.actors.get(id);
      if (!a) continue;
      if (!a.dead) {
        a.emote = 'dance';
        a.emoteT = 9;
      }
      this.shown.all({ e: 'fx', n: 'confetti', p: [r2(a.c.x), r2(a.c.y + 2), r2(a.c.z)] });
    }
  }

  private changeActor(a: Actor, o: Record<string, unknown>) {
    for (const [k, v] of Object.entries(o)) {
      if (k === 'score') a.score = typeof v === 'number' && Math.abs(v) < 1e12 ? Math.round(v * 10) / 10 : 0;
      else if (k === 'team') a.team = Math.round(finite(v, -1));
      else if (k === 'hp' || k === 'maxHp') a[k] = finite(v);
      else if (k === 'speed' || k === 'jump' || k === 'grip') a[k] = Math.max(0, Math.min(5, finite(v, 1)));
      else if (k === 'scale') a.scale = Math.max(0.3, Math.min(5, finite(v, 1)));
      else if (k === 'frozen' || k === 'hidden' || k === 'nameHidden' || k === 'ghost') a[k] = !!v;
      else if (k === 'look') a.look = cleanLook(v, a.look);
      else if (k === 'paint') {
        const p = (v ?? null) as Record<string, unknown> | null;
        a.view.paint = p && Object.fromEntries(['head', 'top', 'legs'].filter((x) => isColor(p[x])).map((x) => [x, p[x]]));
      } else if (k === 'soar') a.soar = Math.max(0, Math.min(10, finite(v)));
      else if (k === 'ride') {
        const ride = RIDES.find((r) => r === v) ?? null;
        if (ride === 'plane' && a.ride !== ride) Object.assign(a.c, { yaw: a.yaw, nose: 0, tank: 1, loop: 0 });
        a.ride = ride;
      } else if (k === 'pose') {
        // Standing is no pose of its own: who has a ride sits in it.
        if (typeof v === 'string' && v !== 'stand') a.view.pose = v.slice(0, 16);
        else delete a.view.pose;
      } else if (k === 'glow') a.view.glow = isColor(v) ? v : null;
    }
  }

  private order(a: Actor, what: string, x: unknown, y: unknown) {
    switch (what) {
      case 'teleport': {
        const p = vec(x);
        a.c = newCharState(...p);
        a.history = [];
        a.path = null;
        if (typeof y === 'number' && Number.isFinite(y)) {
          a.yaw = y;
          for (const v of this.shown.viewers.values()) if (v.actor === a) v.events.push({ e: 'turn', r: r3(y) });
        }
        a.c.yaw = a.yaw;
        break;
      }
      case 'push': {
        const v = vec(x);
        a.c.vx += v[0];
        // Only a push upwards stops a fall.
        a.c.vy = (v[1] > 0 ? Math.max(a.c.vy, 0) : a.c.vy) + v[1];
        a.c.vz += v[2];
        if (v[1] > 0) {
          a.c.ground = false;
          a.c.air = 1;
        }
        break;
      }
      case 'stun':
        a.stun = Math.max(a.stun, Math.min(10, finite(x, 1)));
        break;
      case 'die':
        a.dead = true;
        this.count('death');
        if (a.hold) this.matter.letGo(a);
        idle(a);
        break;
      case 'revive':
        a.dead = false;
        a.stun = 0;
        break;
      case 'weapon':
        a.weapon = cleanWeapon(x);
        if (a.weapon?.model && !this.shown.model(a.weapon.model as string)) {
          this.error('give', 'unknown model "' + String(a.weapon.model) + '"');
          a.weapon.model = null;
        }
        a.ammo = a.weapon ? finite((x as Record<string, unknown>).ammo, -1) : 0;
        // Who changes to another weapon and back is not ready any sooner.
        a.cool = Math.max(a.cool, 0.2);
        a.idle = this.ticks + 7;
        a.draw = 0;
        break;
      case 'ammo':
        a.ammo = finite(x);
        break;
      case 'hold':
        if (typeof x === 'number') {
          const e = this.ents.get(x);
          if (e) this.matter.take(a, e, false);
        } else this.matter.letGo(a, undefined, false);
        break;
      case 'say':
        a.say = words(x, 120);
        a.sayT = finite(y, 2.5);
        break;
      case 'act': {
        const n = MOVES.find((m) => m === x);
        if (n) this.shown.all({ e: 'move', a: a.pub, n, ...(y ? { secs: r3(Math.max(0.1, Math.min(5, finite(y, 0.5)))) } : {}) });
        break;
      }
      case 'emote':
        a.emote = typeof x === 'string' ? x.slice(0, 16) : null;
        a.emoteT = finite(y, 2);
        a.seated = a.emote === 'sit';
        break;
      case 'go': {
        const g = x as Record<string, unknown>;
        const p = g.p ? vec(g.p) : null;
        const near = (q: Vec3 | undefined) => !!p && !!q && Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 0.5;
        const same = a.go && a.go.a === g.a && a.go.e === g.e && (p ? near(a.go.p) : !a.go.p);
        // It was as near as it can get a moment ago: looking for the same way again finds nothing new.
        if (near(a.gaveUp?.p) && this.ticks - a.gaveUp!.at < 45) {
          arrive(this, a);
          break;
        }
        if (!same) a.best = Infinity;
        a.useEnt = null;
        a.lookTo = null;
        a.go = { run: !!g.run, near: Math.max(0.3, finite(g.near, 0.5)) };
        if (p) a.go.p = p;
        if (typeof g.a === 'number') a.go.a = g.a;
        if (typeof g.e === 'number') a.go.e = g.e;
        if (!same) a.stale = true;
        break;
      }
      case 'useThing':
        if (a.useEnt === count(x)) break;
        a.useEnt = count(x);
        a.best = Infinity;
        a.usedUp = false;
        a.lookTo = null;
        a.path = null;
        a.go = { e: a.useEnt, run: !!y, near: 0.4 };
        break;
      case 'stop':
        a.go = a.path = a.useEnt = a.attack = null;
        break;
      case 'look':
        a.lookTo = vec(x);
        break;
      case 'attack': {
        const t = x as { a: number; error: number; delay: number } | null;
        if (!t) a.attack = null;
        else if (a.attack?.a === t.a) Object.assign(a.attack, { error: finite(t.error, 4), delay: finite(t.delay, 0.3) });
        else a.attack = { a: count(t.a), error: finite(t.error, 4), delay: finite(t.delay, 0.3), seen: 0, off: 0 };
        break;
      }
      case 'press':
        if (Object.hasOwn(BTN, words(x, 20))) a.press |= BTN[x as keyof typeof BTN];
        // What is no button of the body is an action, as when a person presses it.
        else if (this.live(a)) this.events.push(['action', a.id, words(x, 20)]);
        break;
    }
  }

  private scoreRow(p: Actor): ScoreRow {
    return { id: p.pub, name: p.name, score: p.score, team: p.team, bot: !p.pid, alive: !p.dead, pid: p.pid };
  }

  rows(): ScoreRow[] {
    return this.players.map((p) => this.scoreRow(p)).sort((a, b) => b.score - a.score);
  }
}

/** The same numbers for the same seed, like in the script. */
export const dice = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
