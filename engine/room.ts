// A room runs one match (or the lobby): characters, physics, weapons, bots' legs and what each
// player may see. The rules come from the game's script in the sandbox. The room knows nothing
// about sockets or processes: messages go out through `send`, and somebody calls `tick`.
import {
  EYE,
  HEIGHT,
  RADIUS,
  SolidWorld,
  TICK,
  aimRay,
  lookDir,
  makeSolid,
  newCharState,
  overlaps,
  slide,
  rayCylinder,
  raySolid,
  stepChar,
  carry,
  floorSpeed,
  moving,
  speedAt,
  stepProp,
  type CameraMode,
  type CharInput,
  type CharParams,
  type CharState,
  type PropState,
  type Solid,
  type Vec3,
  STEP,
  STEER,
  RIDES,
  PLANE,
  RUNNERS,
  SADDLE,
  rideSize,
  steers,
  type Ride,
} from '../shared/physics.ts';
import {
  BTN,
  type ActorView,
  type CameraShot,
  type ClientMsg,
  type EntView,
  type GameEvent,
  type GreyView,
  type Hud,
  type InputStep,
  type OwnModel,
  type Manifest,
  type MatchResult,
  type SceneInfo,
  type ScoreRow,
  type ServerMsg,
  type Settings,
  type WorldView,
} from '../shared/protocol.ts';
import { STYLE, type Animals } from '../shared/animals.ts';
import { cleanLook, dressed, isColor, randomLook, type Look } from '../shared/look.ts';
import { EMOTES, FX, MODELS, PATTERNS, SOUNDS, bodyKind, type ModelDef } from '../shared/models.ts';
import { fillTeams } from '../shared/teams.ts';
import { REALMS, type Realm } from '../shared/realms.ts';
import { cleanEvent, cleanGrey, cleanWorld, count, finite, vec, words } from './clean.ts';
import { aboutModel, cleanManifest, cleanSettings, teamsOf } from './manifest.ts';
import { Nav } from './nav.ts';
import { MAX_ERROR, Sandbox, ScriptError, place } from './sandbox.ts';

/** So many ropes in one match. */
const ROPES = 60;
const MAX_THINGS = 2000;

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
const REWIND = 12;
const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
/** Where a thing looks, also when it is fixed to somebody who turns. */
const yawOf = (e: Ent) => e.yaw + (e.stuck?.a.yaw ?? 0);
/** Turns a place around the upright axis. */
const rot = (p: Vec3, by: number): Vec3 => [p[0] * Math.cos(by) + p[2] * Math.sin(by), p[1], p[2] * Math.cos(by) - p[0] * Math.sin(by)];
/** Gestures that go together with walking. */
const ON_THE_WAY = new Set(['wave', 'laugh', 'point', 'clap', 'cry']);
const LOTS = 3e6;

/** A place, and the turn there in degrees. */
type Place = [x: number, y: number, z: number, turn: number];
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

interface Weapon {
  kind: 'melee' | 'gun' | 'bow';
  model: string | null;
  damage: number;
  range: number;
  cooldown: number;
  spread: number;
  pellets: number;
  push: number;
  stun: number;
  auto: boolean;
  [k: string]: unknown;
}

interface Go {
  a?: number;
  e?: number;
  p?: Vec3;
  run: boolean;
  near: number;
}

interface Actor {
  id: number;
  /** The number others see. It doesn't tell players from NPCs. */
  pub: number;
  pid: string | null;
  name: string;
  npc: boolean;
  c: CharState;
  yaw: number;
  pitch: number;
  /** Who played this character before a bot took over. */
  last: string | null;
  /** The nearest it has been to its goal, and for how long it has not come nearer. */
  best: number;
  bestT: number;
  /** A place it could not get nearer to, and when. */
  gaveUp: { p: Vec3; at: number } | null;
  /** The mode of the camera that a game has set for this player alone. */
  camera: CameraMode | null;
  /** The picture that the script has chosen for this person. */
  shot: CameraShot | null;
  buttons: number;
  was: number;
  inputs: InputStep[];
  ack: number;
  budget: number;
  silent: number;
  viewTick: number;
  stun: number;
  dead: boolean;
  hold: Ent | null;
  weapon: Weapon | null;
  ammo: number;
  cool: number;
  /** How far the bow is drawn, 0 to 1. */
  draw: number;
  using: Ent | null;
  used: number;
  usedUp: boolean;
  /** When something was used that may open a panel, once. */
  opens: number;
  emote: string | null;
  emoteT: number;
  /** The game has sat this one down, looking to where `turn` says. */
  seated: boolean;
  ride: Ride | null;
  /** With 'fly': so high above the floor it soars, or 0. */
  soar: number;
  /** How long somebody walks in spite of the gesture. */
  walked: number;
  say: string | null;
  sayT: number;
  fell: boolean;
  view: Record<string, unknown>;
  sent: Map<string, string>;
  history: Vec3[];
  // What the script has set.
  team: number;
  score: number;
  hp: number;
  maxHp: number;
  speed: number;
  jump: number;
  grip: number;
  frozen: boolean;
  /** Where the keys want to go. */
  wish: [number, number];
  /** Where it has walked to, for those who must not know more. */
  headed: number;
  /** Pose and place for which there is room. */
  posed: string;
  /** Where it has last stood on something that stays where it is, and how it looked. For coming back into a lobby. */
  stood: Place | null;
  cursor: [number, number] | null;
  hidden: boolean;
  ghost: boolean;
  nameHidden: boolean;
  look: Look;
  scale: number;
  // Orders of a bot.
  go: Go | null;
  path: Vec3[] | null;
  pathT: number;
  /** The way leads to where it wanted to go before. */
  stale: boolean;
  stuckT: number;
  lastD: number;
  side: number;
  lookTo: Vec3 | null;
  useEnt: number | null;
  attack: { a: number; error: number; delay: number; seen: number; off: number } | null;
  press: number;
}

/** How far a pose reaches ahead and to the sides, in metres. */
const POSE_ROOM: Record<string, readonly [number, number] | undefined> = {
  crouch: [0.75, 0.4],
  curl: [0.95, 0.4],
  star: [0.4, 0.8],
  tpose: [0.4, 0.8],
  lean: [0.4, 0.85],
  statue: [0.6, 0.5],
  sit: [0.75, 0.4],
};

interface Ent {
  id: number;
  v: EntView;
  size: Vec3;
  pos: Vec3;
  yaw: number;
  only: Set<number> | null;
  /** What the script says about solid. What only some can see has no body at all, and what is loose only while it lies. */
  firm: boolean | 'top';
  reach: number;
  touch: boolean;
  inside: Set<number>;
  loose: PropState | null;
  fence: boolean;
  bounce: number;
  holder: Actor | null;
  /** The character that it moves along with, and where: x to the right, y up, -z ahead. */
  stuck: { a: Actor; at: Vec3 } | null;
  thrower: Actor | null;
  thrownT: number;
  /** On its way to a place, and to a turn. A part of something that turns goes in a bow: `off` is where it
   *  will be, seen from the middle of the whole at `to`, and `by` the angle that the whole turns. */
  glide: { from: Vec3; to: Vec3; t: number; secs: number; yaw: [number, number] | null; off: Vec3; by: number } | null;
  dirty: Record<string, unknown> | null;
  moved: boolean;
  /** The last tick in which it glided. */
  glided: number;
}

/** The dead have left their car. */
const rideOf = (a: Actor) => (a.dead ? null : a.ride);

interface Viewer {
  pid: string;
  actor: Actor | null;
  things: Set<number>;
  actors: Set<number>;
  fresh: boolean;
  events: GameEvent[];
  hud: string;
  top: string;
  me: string;
}

interface RoomOptions {
  code: string;
  match: string | null;
  settings?: unknown;
  seats: Seat[];
  seed?: number;
  /** The lobby has no countdown and no end, and everybody who comes gets a new character. */
  lobby?: boolean;
  /** Names and colours instead of those of the game: a game night can have the same teams all the time. */
  teams?: Manifest['teams'] | null;
  games?: unknown;
  send: (pid: string, msg: ServerMsg) => void;
  onEnd?: (r: MatchResult) => void;
  onSave?: (pid: string, data: Record<string, unknown>) => void;
  onLog?: (kind: 'log' | 'error', text: string) => void;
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
  private o: RoomOptions;
  private box!: Sandbox;
  private realm!: Realm;
  private world = new SolidWorld();
  /** What stops only loose things. Nothing else needs to know of it, not even the browsers. */
  private fences = new SolidWorld();
  private nav = new Nav(this.world);
  private navVersion = -1;
  private navT = 0;
  private actors = new Map<number, Actor>();
  private players: Actor[] = [];
  /** Where people were when they left this lobby. */
  private spots = new Map<string, { at: Place; tick: number }>();
  private ents = new Map<number, Ent>();
  private viewers = new Map<string, Viewer>();
  private events: unknown[][] = [];
  private rnd = dice(1);
  private gauss = () => (this.rnd() + this.rnd() + this.rnd() - 1.5) * 1.2;
  private bumps = new Map<string, number>();
  private view: WorldView = {};
  private ownModels = new Map<string, ModelDef>();
  /** What has changed in the view since the last message. */
  private viewNews: WorldView | null = null;
  /** The world without colour, and what has changed in it since the last message: each cell once, or all of it. */
  private grey: { view: Omit<GreyView, 'cells'>; cells: Uint8Array } | null = null;
  private greyNews = new Map<number, number>();
  private greyAll = false;
  /** When it was sent as a whole. The browsers plant a meadow for it, so not more than once a second. */
  private greyT = -Infinity;
  /** The things with a rope, and some that had one. */
  private ropes = new Set<number>();
  private toldRopes = false;
  private move!: Realm['move'];
  private camera: CameraMode = 'third';
  private hudAll: Hud = {};
  private hudOne = new Map<number, Hud>();
  private left: number[] = [];
  private saves = new Map<string, Record<string, unknown>>();
  private timeLeft: number | null = null;
  private anonymous = false;
  private killY = -12;
  private phaseT = 0;
  private startPending = false;
  private result: MatchResult | null = null;
  private nextSeat = 1;
  private pubs = new Set<number>();
  /** Public numbers by id, also of characters that have left. */
  private pubOf = new Map<number, number>();

  private constructor(o: RoomOptions) {
    this.o = o;
  }

  static async open(o: RoomOptions): Promise<Room> {
    const room = new Room(o);
    await room.setup();
    return room;
  }

  private async setup() {
    this.box = await Sandbox.open(this.o.code, (w, a) => this.ask(w, a));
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
    const seed = this.o.seed ?? Math.floor(Math.random() * 2 ** 31);
    this.rnd = dice(seed + 1);
    const out = this.box.call(
      '__setup',
      JSON.stringify({
        seed,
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
    do pub = 1 + Math.floor(Math.random() * 999999);
    while (this.pubs.has(pub));
    this.pubs.add(pub);
    this.pubOf.set(id, pub);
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
        this.idle(a);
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
    this.viewers.set(pid, { pid, actor: a, things: new Set(), actors: new Set(), fresh: true, events: [], hud: '', top: '', me: '' });
    this.o.send(pid, { t: 'scene', scene: this.scene(a) });
    // The game may have set it before anybody was here, or before a connection broke.
    if (a?.shot) this.viewers.get(pid)!.events.push({ e: 'camera', cam: a.shot });
  }

  /** A player who goes leaves the character to a bot, except in the lobby. */
  disconnect(pid: string) {
    const v = this.viewers.get(pid);
    this.viewers.delete(pid);
    const a = v?.actor ?? this.players.find((p) => p.pid === pid);
    if (!a) return;
    if (this.o.lobby) {
      if (a.hold) this.letGo(a);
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
    this.hudOne.delete(a.id);
    for (const e of this.ents.values()) {
      e.inside.delete(a.id);
      if (e.stuck?.a === a) this.stick(e, null);
    }
    this.left.push(a.id);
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
    const a = this.viewers.get(pid)?.actor;
    if (!a) return;
    if (m.t === 'in') {
      // Steps for the room before this one may still be on their way.
      if (!Array.isArray(m.i) || (m.y !== undefined && m.y !== a.pub)) return;
      a.silent = 0;
      a.viewTick = Math.max(0, count(m.k));
      for (const i of m.i.slice(0, 20)) {
        if (typeof i !== 'object' || !i || count(i.s) <= (a.inputs.at(-1)?.s ?? a.ack)) continue;
        const [mx, mz] = [finite(i.mx), finite(i.mz)];
        const far = Math.max(1, Math.hypot(mx, mz));
        a.inputs.push({
          s: count(i.s),
          mx: mx / far,
          mz: mz / far,
          b: finite(i.b) & 63,
          r: finite(i.r),
          p: Math.max(-1.55, Math.min(1.55, finite(i.p))),
          ...(Array.isArray(i.c) ? { c: [finite(i.c[0]), finite(i.c[1])] as [number, number] } : {}),
        });
      }
      if (a.inputs.length > 30) a.inputs.splice(0, a.inputs.length - 12);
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
    }
  }

  private count(k: string) {
    this.counts[k] = (this.counts[k] ?? 0) + 1;
  }

  /** For playtests: where the players are, how the score stands and how much there is. */
  peek(): { name: string; x: number; z: number }[] {
    return this.players.map((p) => ({ name: p.name, x: p.c.x, z: p.c.z }));
  }
  scores(): ScoreRow[] {
    return this.rows();
  }
  get things(): number {
    return this.ents.size;
  }

  // --- One tick ---

  tick() {
    if (this.finished) return;
    const dt = TICK;
    this.ticks++;
    this.phaseT += dt;
    if (this.phase === 'countdown' && this.phaseT >= 3.6) {
      this.phase = 'play';
      this.phaseT = 0;
      this.startPending = true;
      this.all({ e: 'sound', n: 'whistle' });
    }
    if (this.phase === 'play') this.time += dt;

    if (this.ticks % 300 === 0) for (const [k, at] of this.bumps) if (at < this.ticks - 24) this.bumps.delete(k);
    this.navT += dt;
    if (this.world.version !== this.navVersion && this.navT > 0.8) {
      this.nav.reset();
      this.navVersion = this.world.version;
      this.navT = 0;
    }

    this.nav.spent = 0;
    this.glides(dt);
    for (const a of this.actors.values()) this.moveActor(a, dt);
    this.separate();
    for (const a of this.actors.values()) this.act(a, dt);
    this.props(dt);
    this.touches();
    for (const a of this.actors.values()) {
      a.history.push([a.c.x, a.c.y, a.c.z]);
      if (a.history.length > REWIND) a.history.shift();
      if (a.c.y < this.killY) {
        if (!a.fell) this.events.push(['fell', a.id]);
        a.fell = true;
      } else a.fell = false;
    }
    this.script(dt);
    this.snapshots();
    if (this.phase === 'over' && this.phaseT > 4.5) this.finish();
  }

  private finish() {
    if (this.finished) return;
    this.finished = true;
    this.keep();
    this.close();
    this.o.onEnd?.(this.result ?? { rows: this.rows().map((r) => ({ ...r, won: false })), reason: '' });
  }

  private params(a: Actor): CharParams {
    const w = a.hold && !this.model(a.hold.v.model)?.group.startsWith('item') ? 0.8 : 1;
    return {
      speed: this.move.speed * a.speed * w * (a.buttons & BTN.crouch && !a.ride ? 0.5 : 1),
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
    };
  }

  private moveActor(a: Actor, dt: number) {
    a.stun = Math.max(0, a.stun - dt);
    a.cool = Math.max(0, a.cool - dt);
    if (a.emoteT > 0 && (a.emoteT -= dt) <= 0) a.emote = null;
    if (a.sayT > 0 && (a.sayT -= dt) <= 0) a.say = null;
    a.was = a.buttons;
    if (a.dead && a.c.y < this.killY) a.c.vx = a.c.vy = a.c.vz = 0;
    const p = this.params(a);
    const step = (i: CharInput) => {
      const hit = stepChar(a.c, { ...i, yaw: a.yaw, down: !!(a.buttons & BTN.crouch), ...(a.pid && { pitch: a.pitch }) }, p, this.world);
      if (hit > 9) this.events.push(['land', a.id, r2(hit)]);
      // A plane has its own mind about where it points to.
      if (p.ride === 'plane') [a.yaw, a.pitch] = [a.c.yaw, a.c.nose];
    };
    if (a.pid) {
      a.silent += dt;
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
    } else {
      const i = { ...this.think(a, dt) };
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

  /** What a bot or an NPC presses, from its orders. */
  private think(a: Actor, dt: number): CharInput {
    const none = { mx: 0, mz: 0, jump: false, sprint: false };
    a.buttons = a.press;
    a.press = 0;
    if (a.dead || this.phase === 'countdown') return none;
    let out: CharInput = none;
    if (a.useEnt !== null) {
      const e = this.ents.get(a.useEnt);
      if (!e || e.holder) {
        a.useEnt = null;
        a.go = null;
        this.events.push(['arrived', a.id]);
      } else if (this.canUse(a, e, 0.2)) {
        a.go = null;
        a.path = null;
        a.yaw = turnTo(a.yaw, Math.atan2(a.c.x - e.pos[0], a.c.z - e.pos[2]), dt * 10);
        a.buttons |= BTN.use;
        if (a.usedUp) {
          a.usedUp = false;
          a.useEnt = null;
          a.buttons &= ~BTN.use;
          this.events.push(['arrived', a.id]);
        }
        return none;
      } else if (!a.go) a.go = { e: e.id, run: false, near: 0.4 };
    }
    if (a.go) {
      const g = a.go;
      const t: Vec3 | null = g.p ?? (g.a !== undefined ? this.where(g.a) : g.e !== undefined ? (this.ents.get(g.e)?.pos ?? null) : null);
      if (!t) this.arrive(a);
      else {
        const far = Math.hypot(t[0] - a.c.x, t[2] - a.c.z);
        a.pathT -= dt;
        if (far < a.best - 0.3) {
          a.best = far;
          a.bestT = 0;
        } else a.bestT += dt;
        // Long enough for a way around a building. Whoever runs after a person goes on.
        if (a.bestT > 9 && g.a === undefined) {
          if (g.p) a.gaveUp = { p: g.p, at: this.ticks };
          a.useEnt = null;
          a.best = Infinity;
          a.bestT = 0;
          this.arrive(a);
          return out;
        }
        const near = Math.abs(t[1] - a.c.y) < (this.camera === 'side' ? 0.6 : a.ride === 'fly' ? 0.8 : a.ride === 'plane' ? Math.max(1.5, g.near) : 1.5);
        if (far <= g.near && near && a.useEnt === null) this.arrive(a);
        else if (a.ride === 'plane') out = this.pilot(a, t, g.run);
        else if (rideSize(a.ride)) out = this.steer(a, t, dt);
        else if (this.camera === 'side') out = this.sideways(a, t, g.run);
        else {
          // Who has a way goes on with it for a moment, also to a new place. And not everybody looks for one in the same tick.
          if ((!a.path || a.pathT <= (a.stale ? 0.5 : g.p ? -Infinity : 0)) && this.nav.spent < 5000) {
            a.stale = false;
            a.path = this.nav.path([a.c.x, a.c.y, a.c.z], t, g.near) ?? [t];
            a.pathT = 0.6 + this.rnd() * 0.4;
            a.lastD = Infinity;
            a.stuckT = 0;
          }
          if (!a.path) return out;
          while (a.path.length && Math.hypot(a.path[0]![0] - a.c.x, a.path[0]![2] - a.c.z) < 0.3) {
            a.path.shift();
            a.lastD = Infinity;
          }
          const next = a.path[0];
          if (!next) {
            a.path = null;
            // As near as one can get.
            if (g.p && far > g.near + 0.5) a.gaveUp = { p: g.p, at: this.ticks };
            if (g.p || far < g.near + 1) {
              a.useEnt = null;
              this.arrive(a);
            }
          } else {
            const dx = next[0] - a.c.x;
            const dz = next[2] - a.c.z;
            const d = Math.hypot(dx, dz) || 1;
            let mx = dx / d;
            let mz = dz / d;
            a.stuckT += dt;
            let jump = false;
            if (d < a.lastD - 0.25) {
              a.lastD = d;
              a.stuckT = 0;
            } else if (a.stuckT > 0.8) {
              jump = true;
              a.side = this.rnd() < 0.5 ? 1 : -1;
              if (a.stuckT > 1.6) {
                a.path = null;
                a.pathT = 0;
              }
            }
            if (a.stuckT > 0.8) {
              const s = a.side * 0.8;
              [mx, mz] = [mx - mz * s, mz + mx * s];
            }
            const slow = g.run ? 1 : Math.min(1, 0.4 + d);
            out = { mx: mx * slow, mz: mz * slow, jump, sprint: g.run };
            if (!a.attack && !a.lookTo) {
              a.yaw = turnTo(a.yaw, Math.atan2(-mx, -mz), dt * 9);
              a.pitch = 0;
            }
          }
        }
      }
    }
    if (out.sprint) a.buttons |= BTN.sprint;
    if (a.attack && !a.dead) {
      const t = this.actors.get(a.attack.a);
      const w = a.weapon;
      if (!t || t.dead || t.hidden || !w) a.attack = null;
      else {
        const to: Vec3 = [t.c.x, t.c.y + 0.9, t.c.z];
        const eye: Vec3 = [a.c.x, a.c.y + EYE, a.c.z];
        const flat = Math.hypot(to[0] - eye[0], to[2] - eye[2]);
        const sees = flat < w.range + 0.5 && this.clear(eye, to);
        a.attack.seen = sees ? a.attack.seen + dt : 0;
        if (this.rnd() < dt * 2.5) a.attack.off = ((this.rnd() - 0.5) * 2 * a.attack.error) / 57.3;
        if (sees || flat < 8) {
          a.yaw = turnTo(a.yaw, Math.atan2(eye[0] - to[0], eye[2] - to[2]) + a.attack.off, dt * 10);
          a.pitch = Math.atan2(to[1] - eye[1], flat) + a.attack.off * 0.4;
        }
        // A bow shoots when one lets go.
        if (a.attack.seen > a.attack.delay && a.cool <= 0 && a.ammo !== 0 && a.draw < 1) a.buttons |= BTN.primary;
        if (flat > (w.kind === 'melee' ? w.range : w.pellets > 1 ? 60 / Math.max(1, w.spread) : Infinity)) a.buttons &= ~BTN.primary;
      }
    } else if (a.lookTo) {
      const t = a.lookTo;
      const flat = Math.hypot(t[0] - a.c.x, t[2] - a.c.z);
      a.yaw = turnTo(a.yaw, Math.atan2(a.c.x - t[0], a.c.z - t[2]), dt * 8);
      a.pitch = Math.atan2(t[1] - a.c.y - EYE, flat);
    }
    return out;
  }

  /** Seen from the side there is no way to look for: straight there, and a jump for what is higher or over a gap. */
  private sideways(a: Actor, t: Vec3, run: boolean): CharInput {
    const dx = t[0] - a.c.x;
    const up = t[1] - a.c.y;
    const mx = Math.abs(dx) < 0.12 ? 0 : Math.max(-1, Math.min(1, dx * 2));
    const gap = !!mx && this.world.floorAt(a.c.x + Math.sign(mx) * 0.6, 0, a.c.y + 0.3, 0.1) !== this.world.floorAt(a.c.x, 0, a.c.y + 0.3, 0.3);
    const jump = a.c.ground && (up > 0.5 ? Math.abs(dx) < 3 || gap : gap && up > -1);
    if (mx && !a.attack && !a.lookTo) a.yaw = turnTo(a.yaw, mx < 0 ? Math.PI / 2 : -Math.PI / 2, 0.4);
    return { mx, mz: 0, jump, sprint: run };
  }

  private arrive(a: Actor) {
    a.go = null;
    a.path = null;
    this.events.push(['arrived', a.id]);
  }

  private where(id: number): Vec3 | null {
    const t = this.actors.get(id);
    return t ? [t.c.x, t.c.y, t.c.z] : null;
  }

  /** A bot at a wheel or a stick goes straight to its place. The game chooses the way. */
  private steer(a: Actor, t: Vec3, dt: number): CharInput {
    const dx = t[0] - a.c.x;
    const dz = t[2] - a.c.z;
    const d = Math.hypot(dx, dz);
    const want = d > 0.5 ? Math.atan2(-dx, -dz) : a.yaw;
    a.yaw = turnTo(a.yaw, want, dt * STEER);
    if (steers(a.ride)) {
      const off = Math.abs(Math.atan2(Math.sin(want - a.yaw), Math.cos(want - a.yaw)));
      // It waits for its nose in a tight turn, and backs up when something is in the way.
      const back = a.bestT > 1.2 && a.bestT % 2 > 1.2;
      const go = back ? -1 : off > 1.2 ? 0.4 : 1;
      // A press of jump lets a horse jump, a car slide and a sled brake.
      return { mx: -Math.sin(a.yaw) * go, mz: -Math.cos(a.yaw) * go, jump: !!(a.buttons & BTN.jump), sprint: false };
    }
    const dy = t[1] - a.c.y;
    if (a.soar) {
      // Like a bird: where its nose points, and slower when that is not yet where it wants to go.
      const off = Math.abs(Math.atan2(Math.sin(want - a.yaw), Math.cos(want - a.yaw)));
      const go = Math.min(1, d / 4) * (off > 1.1 ? 0.35 : 1);
      if (dy < -0.4) a.buttons |= BTN.crouch;
      return { mx: -Math.sin(a.yaw) * go, mz: -Math.cos(a.yaw) * go, jump: dy > 0.4, sprint: false };
    }
    // Over what is in the way.
    const up = dy > 0.4 || (a.bestT > 1.5 && d > 2);
    if (!up && dy < -0.4) a.buttons |= BTN.crouch;
    // It brakes early, because it goes on by itself.
    const k = Math.min(1, d / 5) / (d || 1);
    return { mx: dx * k, mz: dz * k, jump: up, sprint: false };
  }

  /** A bot in a plane. What is near and not ahead can't be reached in one curve: it flies on, and turns with more room. */
  private pilot(a: Actor, t: Vec3, run: boolean): CharInput {
    const { c } = a;
    const [dx, dy, dz] = [t[0] - c.x, t[1] - c.y, t[2] - c.z];
    const d = Math.hypot(dx, dz);
    const off = Math.atan2(Math.sin(Math.atan2(-dx, -dz) - c.yaw), Math.cos(Math.atan2(-dx, -dz) - c.yaw));
    const curve = Math.hypot(c.vx, c.vz) / PLANE.turn;
    const wide = d < 2 * curve * Math.abs(Math.sin(off)) + 1 || (d < curve * 2 && Math.abs(off) > 1.6);
    let up = Math.atan2(dy, Math.max(4, d)) * 1.3;
    // Over or under whoever is just ahead.
    for (const o of this.actors.values()) {
      if (o === a || o.dead || o.ride !== 'plane') continue;
      const [x, y, z] = [o.c.x - c.x, o.c.y - c.y, o.c.z - c.z];
      const gap = Math.hypot(x, z);
      if (gap < 12 && Math.abs(y) < 4 && (x * c.vx + z * c.vz) / (gap || 1) > 4) up += (y || o.id - a.id) > 0 ? -0.55 : 0.55;
    }
    // The stick is full at 0.7.
    const turn = wide ? 0 : Math.max(-1, Math.min(1, -off * 2.2)) * 0.7;
    const climb = Math.max(-1, Math.min(1, up / (up > 0 ? PLANE.up : PLANE.down))) * 0.7;
    return { mx: turn, mz: -climb, jump: run || !!(a.buttons & BTN.jump), sprint: false };
  }

  private idle(a: Actor) {
    a.go = a.path = a.lookTo = a.useEnt = a.attack = null;
    a.press = 0;
    a.wish = [0, 0];
    a.inputs = [];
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
        // Who has wings needs more room.
        const wide = (x: Actor) => (x.soar && x.ride === 'fly' ? 1.8 : (rideSize(x.ride)?.radius ?? RADIUS * x.scale));
        // The small walk between the legs of a giant.
        if (!a.ride && !b.ride && Math.max(a.scale, b.scale) > 2 * Math.min(a.scale, b.scale)) continue;
        const min = wide(a) + wide(b);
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

  private canUse(a: Actor, e: Ent, less = 0): boolean {
    if (!e.v.use && !e.v.carry) return false;
    if (e.holder || e.v.hidden || (e.only && !e.only.has(a.id))) return false;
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

  private findUse(a: Actor): Ent | null {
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
  private live(a: Actor) {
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
        } else if (a.hold) this.letGo(a);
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
          else this.take(a, e, true);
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
        this.letGo(a, [d[0] * 13 + a.c.vx * 0.5, d[1] * 13 + 1, d[2] * 13 + a.c.vz * 0.5]);
        a.cool = 0.4;
        return;
      }
    }
    const w = a.weapon;
    if (w?.kind === 'bow') {
      // Drawn while the button is held; letting go shoots.
      if (a.buttons & BTN.primary && a.ammo !== 0 && !a.hold) a.draw = Math.min(1, a.draw + dt / w.cooldown);
      else if (a.draw) {
        // A quick press is a mistake with a bow, and a short throw with anything else.
        if (a.draw > 0.2 || w.model !== 'bow') {
          if (a.ammo > 0) a.ammo--;
          if (w.model !== 'bow') this.all({ e: 'swing', a: a.pub });
          this.events.push(['loose', a.id, r2(a.draw)]);
        }
        a.draw = 0;
      }
      return;
    }
    if (w && !a.hold && a.cool <= 0 && (down & BTN.primary || (w.auto && a.buttons & BTN.primary))) this.fire(a, w);
  }

  private take(a: Actor, e: Ent, tell: boolean) {
    if (a.hold) this.letGo(a);
    this.stick(e, null);
    a.hold = e;
    e.holder = a;
    e.glide = null;
    this.body(e);
    this.patch(e, 'by', a.pub);
    if (tell) this.events.push(['pickup', a.id, e.id]);
    this.at('pop', [a.c.x, a.c.y, a.c.z], 0.5);
  }

  /** Fixes a thing to a character, or sets it free where it is. */
  private stick(e: Ent, a: Actor | null, at: Vec3 = [0, 0, 0], lean: number[] = []) {
    if (!a && !e.stuck) return;
    if (a && e.holder) this.letGo(e.holder, undefined, false);
    e.glide = null;
    e.stuck = a && { a, at };
    this.patch(e, 'to', a && ([a.pub, ...at.map(r3), ...lean.map(r3)] as EntView['to']));
    if (a) this.follow(e);
    this.place(e, e.pos);
    // Browsers begin a new way from here, so they need all of it.
    if (!a) Object.assign((e.dirty ??= {}), { p: e.pos.map(r2), r: r3(e.yaw) });
  }
  private follow(e: Ent) {
    const { a, at } = e.stuck!;
    const p = rot(at, a.yaw);
    e.pos = [a.c.x + p[0], a.c.y + p[1], a.c.z + p[2]];
    e.moved = true;
  }

  private letGo(a: Actor, v?: Vec3, tell = true) {
    const e = a.hold;
    if (!e) return;
    a.hold = null;
    e.holder = null;
    const f = lookDir(a.yaw, 0);
    const y = a.c.y + (v ? 1.2 : 0.5);
    // In front, but not in a wall.
    const o: Vec3 = [a.c.x, y, a.c.z];
    const free = this.world.raycast(o, f, 0.8, (id) => id === e.id);
    const d = free ? Math.max(0, free.t - 0.3) : 0.55;
    this.place(e, [a.c.x + f[0] * d, y, a.c.z + f[2] * d]);
    this.patch(e, 'by', null);
    const l = e.loose;
    if (l) {
      // It keeps the speed of the floor that one stands on.
      const [fx, fz] = floorSpeed(a.c, this.world);
      l.vx = fx + (v ? v[0] : a.c.vx);
      l.vy = v ? v[1] : 0;
      l.vz = fz + (v ? v[2] : a.c.vz);
      l.on = 0;
      l.rest = false;
    }
    if (v) {
      e.thrower = a;
      e.thrownT = this.ticks;
      this.count('throw');
      this.at('whoosh', o, 0.6);
      this.all({ e: 'swing', a: a.pub });
    }
    if (tell) this.events.push(['drop', a.id, e.id, !!v]);
  }

  private fire(a: Actor, w: Weapon) {
    if (w.kind === 'gun' && a.ammo === 0) {
      if (a.buttons & ~a.was & BTN.primary) this.at('click', [a.c.x, a.c.y + 1, a.c.z], 0.6);
      return;
    }
    a.cool = w.cooldown;
    this.count(w.kind === 'gun' ? 'shot' : 'swing');
    this.all({ e: 'swing', a: a.pub });
    // Others stand where the shooter saw them.
    const back = a.pid ? Math.max(0, Math.min(REWIND - 1, this.ticks - a.viewTick)) : 0;
    const spot = (t: Actor): Vec3 => t.history.at(-1 - back) ?? [t.c.x, t.c.y, t.c.z];
    if (w.kind === 'melee') {
      const f = lookDir(a.yaw, 0);
      this.at('swing', [a.c.x, a.c.y + 1, a.c.z], 0.6);
      let hit = false;
      for (const t of this.actors.values()) {
        if (t === a || t.dead || t.ghost || t.hidden) continue;
        const p = spot(t);
        const dx = p[0] - a.c.x;
        const dz = p[2] - a.c.z;
        const d = Math.hypot(dx, dz);
        if (d > w.range || Math.abs(p[1] - a.c.y) > 1.5 || (d > 0.5 && (dx * f[0] + dz * f[2]) / d < 0.45)) continue;
        if (!this.clear([a.c.x, a.c.y + 1, a.c.z], [p[0], p[1] + 1, p[2]])) continue;
        hit = true;
        this.count('hit');
        this.events.push(['hit', t.id, a.id, w, d ? [dx / d, 0, dz / d] : f, r2(d)]);
      }
      for (const e of this.ents.values()) {
        if ((!e.v.solid && !e.loose) || e.holder || e.v.hidden) continue;
        const dx = e.pos[0] - a.c.x;
        const dz = e.pos[2] - a.c.z;
        const d = Math.hypot(dx, dz);
        const reach = w.range + Math.max(e.size[0], e.size[2]) / 2;
        if (d > reach || d > 6 || (d > 0.4 && (dx * f[0] + dz * f[2]) / d < 0.6) || Math.abs(e.pos[1] - a.c.y) > 2) continue;
        if (e.loose) this.kick(e, [f[0] * 8, 4, f[2] * 8], a);
        this.events.push(['hitThing', a.id, e.id, [r2(e.pos[0]), r2(a.c.y + 1), r2(e.pos[2])]]);
      }
      if (hit) this.at('punch', [a.c.x + f[0], a.c.y + 1, a.c.z + f[2]], 1);
      return;
    }
    if (a.ammo > 0) a.ammo--;
    let ray = aimRay(a.c, a.yaw, a.pitch, a.pid ? (a.camera ?? this.camera) : 'first', a.ride, a.scale);
    // On a ride the camera looks somewhere else than the head.
    const pitch = Math.asin(Math.max(-1, Math.min(1, ray.d[1])));
    const eye: Vec3 = [a.c.x, a.c.y + (this.camera === 'top' ? 0.95 : EYE), a.c.z];
    if (!this.clear(eye, ray.o)) ray = { o: eye, d: ray.d };
    const muzzle: Vec3 = [a.c.x - Math.sin(a.yaw) * 0.5 + Math.cos(a.yaw) * 0.25, a.c.y + 1.05, a.c.z - Math.cos(a.yaw) * 0.5 - Math.sin(a.yaw) * 0.25];
    this.at(w.damage > 60 ? 'bigshot' : 'shot', muzzle, 1);
    for (let n = 0; n < w.pellets; n++) {
      const s = w.spread / 57.3;
      const d = lookDir(a.yaw + this.gauss() * s, pitch + this.gauss() * s);
      const h = this.trace(ray.o, d, w.range, a, spot);
      const end: Vec3 = [ray.o[0] + d[0] * h.t, ray.o[1] + d[1] * h.t, ray.o[2] + d[2] * h.t];
      const pos = end.map(r2);
      this.all({ e: 'fx', n: 'tracer', p: muzzle.map(r2) as Vec3, to: pos as Vec3, color: isColor(w.color) ? w.color : '#ffe9a8' });
      if (h.a) {
        this.count('hit');
        this.events.push(['hit', h.a.id, a.id, w, [r3(d[0]), r3(d[1]), r3(d[2])], r2(h.t)]);
      } else if (h.e) {
        const e = this.ents.get(h.e);
        if (e?.loose) this.kick(e, [d[0] * 6, 3, d[2] * 6], a);
        this.events.push(['hitThing', a.id, h.e, pos]);
      }
      if (n === 0) this.events.push(['shot', a.id, pos, h.a?.id ?? null, h.e || null]);
    }
  }

  private trace(o: Vec3, d: Vec3, max: number, self: Actor | null, spot?: (t: Actor) => Vec3) {
    const s = this.world.raycast(o, d, max);
    let t = s?.t ?? max;
    let a: Actor | null = null;
    let e = s?.id ?? 0;
    const miss = !s;
    for (const x of this.actors.values()) {
      if (x === self || x.dead || x.ghost || x.hidden) continue;
      const [px, py, pz] = spot ? spot(x) : ([x.c.x, x.c.y, x.c.z] as Vec3);
      // Where one sees them: high on a horse, or behind the sled.
      const back = rideOf(x) === 'sled' ? RUNNERS : 0;
      const up = rideOf(x) === 'gallop' ? SADDLE : 0;
      const p = [px + Math.sin(x.yaw) * back, py, pz + Math.cos(x.yaw) * back] as const;
      const h = rayCylinder(
        o,
        d,
        p[0],
        p[1],
        p[2],
        (up ? rideSize(x.ride)!.radius : RADIUS * x.scale) + 0.05,
        up + (x.buttons & BTN.crouch ? 1.2 : HEIGHT + 0.05) * x.scale,
      );
      if (h !== null && h < t) {
        t = h;
        a = x;
        e = 0;
      }
    }
    // Things without a body can still be aimed at, but not what one rides or wears.
    for (const x of this.ents.values()) {
      if (self && x.stuck?.a === self) continue;
      if (this.world.solids.has(x.id) || x.holder || x.v.hidden || x.v.shape === 'none' || (x.only && self && !x.only.has(self.id))) continue;
      if (x.touch && !x.v.model && x.v.mat === 'ghost') continue;
      const h = raySolid(makeSolid(x.id, this.kind(x), x.pos, x.size, yawOf(x)), o, d);
      if (h !== null && h < t) {
        t = h;
        a = null;
        e = x.id;
      }
    }
    return { t, a, e, miss: miss && !a && !e };
  }

  /** Nothing solid in between. through: things that don't count, such as the one that is looked at. */
  private clear(a: Vec3, b: Vec3, through: number[] = []): boolean {
    const d: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const l = Math.hypot(...d);
    if (l < 0.01) return true;
    return !this.world.raycast(a, [d[0] / l, d[1] / l, d[2] / l], l - 0.02, (id) => through.includes(id));
  }

  // --- Things ---

  private kick(e: Ent, v: Vec3, by: Actor | null) {
    const l = e.loose;
    if (!l || e.holder || e.stuck) return;
    l.vx += v[0];
    l.vy += v[1];
    l.vz += v[2];
    l.rest = false;
    if (by) {
      e.thrower = by;
      e.thrownT = this.ticks;
    }
  }

  private glides(dt: number) {
    for (const e of this.ents.values()) {
      const g = e.glide;
      if (!g) {
        // It has come to a halt.
        const s = e.glided === this.ticks - 1 && this.world.solids.get(e.id);
        if (s) s.vx = s.vz = s.w = 0;
        continue;
      }
      g.t = Math.min(g.secs, g.t + dt);
      const k = g.t / g.secs;
      const bow = rot(g.off, -g.by * (1 - k));
      const p: Vec3 = [0, 1, 2].map((i) => g.from[i]! + (g.to[i]! - g.from[i]!) * k + bow[i]!) as Vec3;
      const was = this.world.solids.get(e.id);
      if (g.yaw) {
        e.yaw = g.yaw[0] + (g.yaw[1] - g.yaw[0]) * k;
        this.patch(e, 'r', r4(e.yaw));
      }
      this.place(e, p);
      this.along(e, was, dt);
      if (k >= 1) e.glide = null;
    }
  }

  /** A solid thing has moved, and takes along who and what is on it, and what is on that. */
  private along(e: Ent, was: Solid | undefined, dt: number, deep = 0) {
    e.glided = this.ticks;
    const now = this.world.solids.get(e.id);
    if (!was || !now) return;
    moving(was, now, dt);
    for (const a of this.actors.values()) {
      const d = carry(a.c, was, now);
      // People turn in their own browser, and send where they look.
      if (!a.pid) a.yaw += d;
    }
    for (const t of this.ents.values()) {
      const l = t.loose;
      if (l?.on !== e.id || t.holder) continue;
      const c = { ...newCharState(l.x, l.y, l.z), vx: l.vx, vz: l.vz, ground: true, on: e.id };
      const d = carry(c, was, now);
      t.pos = [c.x, c.y, c.z];
      Object.assign(l, { x: c.x, y: c.y, z: c.z, vx: c.vx, vz: c.vz });
      t.moved = true;
      this.patch(t, 'p', t.pos.map(r2));
      if (d) {
        t.yaw += d;
        this.patch(t, 'r', r4(t.yaw));
      }
      if (!t.v.solid || deep > 5) continue;
      const before = this.world.solids.get(t.id);
      this.body(t);
      this.along(t, before, dt, deep + 1);
    }
  }

  private place(e: Ent, p: Vec3) {
    e.pos = p;
    e.moved = true;
    this.patch(e, 'p', p.map(r2));
    if (e.loose) {
      e.loose.x = p[0];
      e.loose.y = p[1];
      e.loose.z = p[2];
      e.loose.vx = e.loose.vy = e.loose.vz = 0;
      e.loose.rest = false;
      e.loose.on = -1;
    }
    this.body(e);
  }

  /** Puts the body of a solid thing where the thing is. */
  private body(e: Ent) {
    this.world.remove(e.id);
    this.fences.remove(e.id);
    // What only some can see stops nobody: the others would run into nothing.
    const there = !e.holder && !e.stuck && !e.v.hidden && !e.only && (!e.loose || e.loose.rest);
    this.patch(e, 'solid', !e.only && (there || !e.loose) && e.firm);
    if (!there || !(e.firm || e.fence)) return;
    const s = makeSolid(e.id, this.kind(e), e.pos, e.size, e.yaw, e.v.solid === 'top');
    (e.fence ? this.fences : this.world).set(s);
  }

  /** A loose thing that is solid gets its body when it lies still and nobody stands in it, and loses it when it moves. */
  private lies(e: Ent) {
    if (!e.firm || !e.loose || !e.loose.rest === !e.v.solid) return;
    const s = makeSolid(e.id, this.kind(e), e.pos, e.size, e.yaw);
    for (const a of e.loose.rest ? this.actors.values() : [])
      if (!a.ghost && !a.dead && a.c.y < s.y + s.h - 0.05 && a.c.y + HEIGHT > s.y && overlaps(s, a.c.x, a.c.z, RADIUS)) return;
    this.body(e);
  }

  private patch(e: Ent, k: string, v: unknown) {
    const view = e.v as Record<string, unknown>;
    const old = view[k];
    if (old === v || (Array.isArray(v) && Array.isArray(old) && v.length === old.length && v.every((x, i) => x === old[i]))) return;
    view[k] = v;
    (e.dirty ??= {})[k] = v;
  }

  private props(dt: number) {
    for (const e of this.ents.values()) {
      if (e.stuck) {
        this.follow(e);
        continue;
      }
      const l = e.loose;
      if (!l) continue;
      if (e.holder) {
        const c = e.holder.c;
        e.pos = [c.x, c.y + 0.9, c.z];
        e.moved = true;
        continue;
      }
      // Walking into a loose thing pushes it.
      for (const a of this.actors.values()) {
        // What lies in the way as something solid is not kicked around.
        if (a.dead || a.ghost || e.v.solid) continue;
        const dx = l.x - a.c.x;
        const dz = l.z - a.c.z;
        const min = l.r + RADIUS * a.scale;
        if (dx * dx + dz * dz > min * min || l.y > a.c.y + HEIGHT * a.scale || l.y + l.h < a.c.y) continue;
        // What counts is the speed between the two, also when both are on a train.
        const [fx, fz] = floorSpeed(a.c, this.world);
        const [ox, oz] = l.on > 0 ? speedAt(this.world.solids.get(l.on), l.x, l.z) : [0, 0];
        const rx = l.vx + ox - fx;
        const rz = l.vz + oz - fz;
        const v = Math.hypot(rx, l.vy, rz);
        const own = e.thrower === a && this.ticks - e.thrownT < 12;
        if (v > 5.5 && !own) {
          const flat = Math.hypot(rx, rz) || 1;
          this.count('throwHit');
          this.events.push(['propHit', e.id, a.id, e.thrower?.id ?? null, r2(v), [r3(rx / flat), 0, r3(rz / flat)]]);
          this.at('punch', [l.x, l.y, l.z], 0.8);
          l.vx = rx * -0.25 + fx - ox;
          l.vz = rz * -0.25 + fz - oz;
          l.vy = 2;
        } else if (!own) {
          const d = Math.hypot(dx, dz) || 1;
          const speed = Math.hypot(a.c.vx, a.c.vz);
          if (speed > 0.5) {
            l.vx = (dx / d) * speed * 1.25 + fx - ox;
            l.vz = (dz / d) * speed * 1.25 + fz - oz;
            if (l.bounce > 0.5) {
              l.vy = Math.max(l.vy, speed * 0.4);
              e.thrower = a;
              e.thrownT = this.ticks;
            }
            l.rest = false;
          }
        }
      }
      if (l.rest) {
        if (l.y < this.killY - 10) continue;
        // The floor below may have gone.
        if ((this.ticks + e.id) % 6 === 0) {
          const f = this.world.floorAt(l.x, l.z, l.y + 0.05, l.r * 0.6, e.id);
          if (f === null || f < l.y - 0.02) l.rest = false;
        }
        this.lies(e);
        if (l.rest) continue;
      }
      this.lies(e);
      const hit = stepProp(l, this.world, this.move.gravity, dt, this.fences);
      if (hit > 4) this.events.push(['propLand', e.id, r2(hit)]);
      e.pos = [l.x, l.y, l.z];
      e.moved = true;
      this.patch(e, 'p', e.pos.map(r2));
      if (l.y < this.killY - 10) l.rest = true;
    }
  }

  private touches() {
    for (const e of this.ents.values()) {
      if (!e.touch) continue;
      const cos = Math.cos(yawOf(e));
      const sin = Math.sin(yawOf(e));
      for (const a of this.actors.values()) {
        const dx = a.c.x - e.pos[0];
        const dz = a.c.z - e.pos[2];
        let inside =
          !a.dead && !e.v.hidden && !e.holder && !(e.only && !e.only.has(a.id)) && a.c.y < e.pos[1] + e.size[1] + 0.1 && a.c.y + HEIGHT * a.scale > e.pos[1];
        const wide = RADIUS * a.scale;
        if (inside)
          inside =
            this.kind(e) === 'cyl'
              ? Math.hypot(dx, dz) < e.size[0] / 2 + wide
              : Math.abs(dx * cos - dz * sin) < e.size[0] / 2 + wide && Math.abs(dx * sin + dz * cos) < e.size[2] / 2 + wide;
        if (inside !== e.inside.has(a.id)) {
          if (inside) e.inside.add(a.id);
          else e.inside.delete(a.id);
          this.events.push([inside ? 'touch' : 'leave', a.id, e.id]);
        }
      }
    }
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
    this.o.onLog?.('error', message + (where ? ' at ' + where : ''));
    if (this.finished) return;
    this.result = { rows: this.rows().map((r) => ({ ...r, won: false })), reason: 'The game crashed', error: message + (where ? '\n' + where : '') };
    this.finish();
  }

  private flags(a: Actor): number {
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
        return this.clear([a[0], a[1] + 1, a[2]], [b[0], b[1] + 1, b[2]], [count(args[2]), count(args[3])]);
      }
      case 'see': {
        const a = this.actors.get(count(args[0]));
        const o = (args[1] ?? {}) as { a?: number; p?: unknown; e?: unknown };
        const t = o.a !== undefined ? this.where(count(o.a)) : vec(o.p);
        if (!a || !t || (o.a !== undefined && this.actors.get(o.a)?.hidden)) return false;
        if (Math.hypot(t[0] - a.c.x, t[2] - a.c.z) > finite(args[2], 60)) return false;
        return this.clear([a.c.x, a.c.y + EYE, a.c.z], [t[0], t[1] + 1, t[2]], [count(o.e)]);
      }
      case 'ray':
      case 'aim': {
        let o: Vec3;
        let d: Vec3;
        let self: Actor | null = null;
        const range = Math.min(200, finite(args[what === 'aim' ? 1 : 2], 40));
        if (what === 'aim') {
          self = this.actors.get(finite(args[0])) ?? null;
          if (!self) return { pos: [0, 0, 0], dist: 0, color: '#ffffff' };
          ({ o, d } = aimRay(self.c, self.yaw, self.pitch, self.pid ? (self.camera ?? this.camera) : 'first', self.ride, self.scale));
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
        const h = this.trace(o, d, range, self);
        if (what === 'ray' && h.miss) return null;
        const e = this.ents.get(h.e);
        const color = h.a ? h.a.look.shirt : (e?.v.color ?? (h.miss ? this.realm.sky.bottom : (this.view.ground?.color ?? this.realm.ground.color)));
        return { pos: [0, 1, 2].map((i) => r2(o[i]! + d[i]! * h.t)), dist: r2(h.t), a: h.a?.id ?? null, e: h.e || null, color };
      }
    }
    return null;
  }

  private error(hook: string, text: string, stack = '') {
    text = text.slice(0, MAX_ERROR);
    // A few now and then do no harm in a lobby that runs for weeks.
    if (this.time - this.errorsFrom > 300) {
      this.errorsFrom = this.time;
      this.errors = 0;
    }
    this.errors++;
    this.o.onLog?.('error', hook + ': ' + text + (stack ? ' at ' + place(stack) : ''));
    if (this.errors === 60) this.fail('Too many errors. The last: ' + text, place(stack));
  }

  /** What does not exist would just not show, and nobody would know why. */
  private known(what: string, list: readonly string[], name: string) {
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
          this.spawn(count(c[1]), c[2] as Record<string, unknown>);
          break;
        case 'E=': {
          const e = this.ents.get(count(c[1]));
          if (e) this.change(e, c[2] as Record<string, unknown>);
          break;
        }
        case 'E-': {
          const e = this.ents.get(count(c[1]));
          if (!e) break;
          if (e.holder) e.holder.hold = null;
          this.ents.delete(e.id);
          this.fences.remove(e.id);
          this.world.remove(e.id);
          break;
        }
        case 'stick': {
          const e = this.ents.get(count(c[1]));
          const lean = Array.isArray(c[4]) ? [0, 1].map((i) => Math.max(-0.2, Math.min(0.2, finite((c[4] as unknown[])[i])))) : [];
          if (e) this.stick(e, this.actors.get(count(c[2])) ?? null, vec(c[3]), lean);
          break;
        }
        case 'glide': {
          const e = this.ents.get(count(c[1]));
          if (e) this.stick(e, null);
          if (e) {
            const [to, off, by] = [vec(c[2]), vec(c[5] ?? [0, 0, 0]), finite(c[6])];
            const o = rot(off, -by);
            e.glide = {
              from: [e.pos[0] - o[0], e.pos[1] - o[1], e.pos[2] - o[2]],
              to,
              t: 0,
              secs: Math.max(TICK, finite(c[3], 1)),
              yaw: typeof c[4] === 'number' ? [e.yaw, finite(c[4], e.yaw)] : null,
              off,
              by,
            };
          }
          break;
        }
        case 'push': {
          const e = this.ents.get(count(c[1]));
          if (e) this.kick(e, vec(c[2]), null);
          break;
        }
        case 'N+': {
          if ([...this.actors.values()].filter((a) => a.npc).length >= MAX_NPCS) {
            this.error('npc', 'at most ' + MAX_NPCS + ' NPCs');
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
          if (a.hold) this.letGo(a, undefined, false);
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
          this.addModel(words(c[1], 60), c[2] as Record<string, unknown>);
          break;
        case 'world':
          this.changeWorld(c[1] as Record<string, unknown>);
          break;
        case 'grey': {
          const view = cleanGrey(c[1]);
          this.grey = view && { view, cells: new Uint8Array(view.nx * view.nz) };
          this.greyNews.clear();
          this.greyAll = true;
          break;
        }
        case 'grey=': {
          const { cells } = this.grey ?? {};
          const list = Array.isArray(c[1]) ? c[1] : [];
          for (let i = 0; cells && i < Math.min(list.length, cells.length * 2); i += 2) {
            const at = count(list[i]);
            if (at < 0 || at >= cells.length) continue;
            cells[at] = Math.max(0, Math.min(9, Math.round(finite(list[i + 1]))));
            this.greyNews.set(at, cells[at]!);
          }
          break;
        }
        case 'hud': {
          const h = cleanHud(c[2]);
          if (c[1] === null) this.hudAll = h;
          else if (this.actors.has(count(c[1]))) this.hudOne.set(count(c[1]), h);
          break;
        }
        case 'tell': {
          if (tells++ > 150) break;
          const ev = cleanEvent(c[2]);
          if (!ev) break;
          if (ev.e === 'fx') this.known('fx', FX, ev.n);
          if (ev.e === 'sound') this.known('sound', SOUNDS, ev.n);
          if (c[1] === null) {
            if (ev.e !== 'ui') this.all(ev);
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
            for (const v of this.viewers.values()) if (v.actor === a && v.events.length < 300) v.events.push(ev);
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
          if (JSON.stringify(data).length <= 8192) this.saves.set(a.pid, data as Record<string, unknown>);
          break;
        }
        case 'end':
          this.end(Array.isArray(c[1]) ? c[1].map(count) : [], words(c[2], 200));
          break;
        case 'log':
          if (logs++ < 20) this.o.onLog?.('log', words(c[1], 500));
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
    this.all({
      e: 'banner',
      text: alone
        ? reason || 'The end'
        : team
          ? team.name + ' wins!'
          : names.length === 0
            ? 'Nobody wins'
            : names.length > 3
              ? names.length + ' winners!'
              : names.join(' & ') + (names.length > 1 ? ' win!' : ' wins!'),
      sub: alone ? '' : reason,
      secs: 5,
      color: team?.color ?? '#ffd23f',
    });
    this.all({ e: 'sound', n: names.length ? 'fanfare' : 'lose' });
    for (const id of winners) {
      const a = this.actors.get(id);
      if (!a) continue;
      if (!a.dead) {
        a.emote = 'dance';
        a.emoteT = 9;
      }
      this.all({ e: 'fx', n: 'confetti', p: [r2(a.c.x), r2(a.c.y + 2), r2(a.c.z)] });
    }
  }

  private spawn(id: number, o: Record<string, unknown>) {
    if (id < 1) return;
    if (this.ents.size >= MAX_THINGS) {
      if (this.ents.size === MAX_THINGS) this.error('spawn', 'at most ' + MAX_THINGS + ' things');
      return;
    }
    const model = typeof o.model === 'string' ? o.model : null;
    const def = this.model(model);
    if (model && !def) {
      this.error('spawn', 'unknown model "' + model + '"');
      delete o.model;
    }
    const e: Ent = {
      id,
      v: { p: [0, 0, 0], r: 0, size: [1, 1, 1], shape: 'box', color: '#cccccc' },
      size: def ? [...def.size] : [1, 1, 1],
      pos: [0, 0, 0],
      yaw: 0,
      only: null,
      firm: false,
      reach: 2,
      touch: false,
      inside: new Set(),
      loose: null,
      fence: false,
      bounce: 0.25,
      holder: null,
      stuck: null,
      thrower: null,
      thrownT: 0,
      glide: null,
      dirty: null,
      moved: true,
      glided: -1,
    };
    if (def) e.v.size = [...def.size];
    this.ents.set(id, e);
    this.change(e, o);
  }

  private change(e: Ent, o: Record<string, unknown>) {
    let body = false;
    for (const [k, v] of Object.entries(o)) {
      switch (k) {
        case 'pos':
          e.glide = null;
          this.stick(e, null);
          this.place(e, vec(v));
          break;
        case 'turn':
          e.yaw = finite(v);
          if (e.glide) e.glide.yaw = null;
          this.patch(e, 'r', r3(e.yaw));
          body = true;
          break;
        case 'size':
          if (v === null) break;
          e.size = vec(v).map((x) => Math.max(0.02, Math.min(400, Math.abs(x)))) as Vec3;
          this.patch(e, 'size', e.size.map(r3));
          body = true;
          break;
        case 'shape': {
          const s = ['box', 'cyl', 'sphere', 'cone', 'ring', 'none'].includes(v as string) ? (v as string) : 'box';
          if (s !== v) this.error('spawn', 'unknown shape "' + words(v, 30) + '"');
          this.patch(e, 'shape', s);
          body = true;
          break;
        }
        case 'model':
          this.patch(e, 'model', typeof v === 'string' && this.model(v) ? v : null);
          body = true;
          break;
        case 'color':
        case 'color2':
        case 'color3':
          if (v === null) {
            if (k !== 'color') this.patch(e, k, null);
            break;
          }
          if (!isColor(v)) {
            this.error('color', 'colours look like "#ff8800", not ' + JSON.stringify(v));
            break;
          }
          this.patch(e, k, v);
          break;
        case 'style': {
          const own: Record<string, string> = {};
          for (const [part, list] of Object.entries(STYLE)) {
            const word = words((v as Record<string, unknown> | null)?.[part], 16);
            if (word) this.known('style', list, word);
            if ((list as readonly string[]).includes(word)) own[part] = word;
          }
          this.patch(e, 'style', v ? own : null);
          break;
        }
        case 'solid':
          e.fence = v === 'things';
          e.firm = v === 'top' ? 'top' : !!v && !e.fence;
          this.patch(e, 'solid', !e.only && e.firm);
          body = true;
          break;
        case 'hidden':
          this.patch(e, 'hidden', !!v);
          body = true;
          break;
        case 'loose':
          e.loose = v ? { x: e.pos[0], y: e.pos[1], z: e.pos[2], vx: 0, vy: 0, vz: 0, r: 0.2, h: 0.4, bounce: e.bounce, rest: false, on: -1 } : null;
          this.patch(e, 'loose', !!v);
          body = true;
          break;
        case 'bounce':
          e.bounce = Math.max(0, Math.min(0.95, finite(v, 0.25)));
          if (e.loose) e.loose.bounce = e.bounce;
          break;
        case 'touch':
          e.touch = !!v;
          // On again, it asks anew who is there.
          if (!v) e.inside.clear();
          break;
        case 'only':
          e.only = Array.isArray(v) ? new Set(v.map(count)) : null;
          this.patch(e, 'solid', !e.only && e.firm);
          body = true;
          break;
        case 'reach':
          e.reach = Math.max(0.8, Math.min(8, finite(v, 2)));
          break;
        case 'use':
        case 'label':
          this.patch(e, k, typeof v === 'string' ? v.slice(0, 60) : null);
          break;
        case 'light': {
          const l = v as { color?: unknown; power?: unknown; range?: unknown } | null;
          this.patch(
            e,
            'light',
            l ? { color: isColor(l.color) ? l.color : '#ffffff', power: Math.min(60, finite(l.power, 6)), range: Math.min(60, finite(l.range, 8)) } : null,
          );
          break;
        }
        case 'tilt':
          this.patch(e, 'tilt', v ? vec(v).map((x) => r3(x / 57.29578)) : [0, 0, 0]);
          break;
        case 'ribbon': {
          const o = v as { long?: unknown; wide?: unknown } | null;
          this.patch(
            e,
            'ribbon',
            o ? { long: r2(Math.max(0, Math.min(120, finite(o.long, 8)))), wide: r2(Math.max(0.05, Math.min(3, finite(o.wide, 0.5)))) } : null,
          );
          break;
        }
        case 'rope': {
          const o = v as { points?: unknown; wide?: unknown; flow?: unknown; to?: unknown } | null;
          // Each one is a mesh that changes all the time, so there are only so many.
          if (o && !e.v.rope) {
            if (this.ropes.size >= ROPES) for (const id of this.ropes) if (!this.ents.get(id)?.v.rope) this.ropes.delete(id);
            if (this.ropes.size >= ROPES) {
              // Said once: a script may try it in every tick.
              if (!this.toldRopes) this.error('rope', 'at most ' + ROPES + ' ropes');
              this.toldRopes = true;
              break;
            }
            this.ropes.add(e.id);
          }
          this.patch(
            e,
            'rope',
            o
              ? {
                  points: (Array.isArray(o.points) ? o.points : []).slice(0, 40).map((p) => vec(p).map(r2)),
                  wide: r2(Math.max(0.02, Math.min(1, finite(o.wide, 0.12)))),
                  flow: r2(Math.max(-30, Math.min(30, finite(o.flow)))),
                  to: count(o.to),
                }
              : null,
          );
          break;
        }
        case 'spin':
        case 'bob':
        case 'hold':
        case 'shake':
          this.patch(e, k, finite(v));
          break;
        case 'mat':
          this.patch(e, 'mat', ['matte', 'glow', 'glass', 'metal', 'ghost'].includes(v as string) ? v : 'matte');
          break;
        case 'pattern':
          if (v) this.known('pattern', PATTERNS, words(v, 16));
          this.patch(e, 'pattern', words(v, 16) || 'none');
          break;
        case 'carry':
          this.patch(e, 'carry', !!v);
          break;
      }
    }
    if (e.loose) {
      e.loose.r = Math.min(0.6, Math.max(0.1, Math.min(e.size[0], e.size[2]) / 2));
      e.loose.h = e.size[1];
    }
    if (body) this.body(e);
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
          for (const v of this.viewers.values()) if (v.actor === a) v.events.push({ e: 'turn', r: r3(y) });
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
        if (a.hold) this.letGo(a);
        this.idle(a);
        break;
      case 'revive':
        a.dead = false;
        a.stun = 0;
        break;
      case 'weapon':
        a.weapon = cleanWeapon(x);
        if (a.weapon?.model && !this.model(a.weapon.model as string)) {
          this.error('give', 'unknown model "' + String(a.weapon.model) + '"');
          a.weapon.model = null;
        }
        a.ammo = a.weapon ? finite((x as Record<string, unknown>).ammo, -1) : 0;
        a.cool = 0.2;
        a.draw = 0;
        break;
      case 'ammo':
        a.ammo = finite(x);
        break;
      case 'hold':
        if (typeof x === 'number') {
          const e = this.ents.get(x);
          if (e) this.take(a, e, false);
        } else this.letGo(a, undefined, false);
        break;
      case 'say':
        a.say = words(x, 120);
        a.sayT = finite(y, 2.5);
        break;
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
          this.arrive(a);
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

  private kind(e: Ent): 'box' | 'cyl' {
    return bodyKind(this.model(e.v.model), e.v.shape);
  }
  private model(name: string | null | undefined): ModelDef | null {
    return name ? (Object.hasOwn(MODELS, name) ? MODELS[name]! : (this.ownModels.get(name) ?? null)) : null;
  }

  /** A model that a script has made out of simple parts. The browsers get it with the world. */
  private addModel(name: string, o: Record<string, unknown>) {
    if (!name || name.length > 40 || Object.hasOwn(MODELS, name)) return this.error('model', 'the name "' + name.slice(0, 40) + '" is taken or too long');
    if (this.ownModels.size >= 60) return this.error('model', 'at most 60 models');
    const abs = (v: unknown) => vec(v).map((x) => Math.max(0.01, Math.min(60, Math.abs(x)))) as Vec3;
    const all = o.parts as Record<string, unknown>[];
    if (all.length > 80) this.error('model', 'at most 80 parts, and "' + name + '" has ' + all.length);
    const parts = all.slice(0, 80).map((p): OwnModel['parts'][number] => ({
      shape: this.part(p.shape),
      ...(isColor(p.color) || p.color === 'A' || p.color === 'B' ? { color: p.color as string } : {}),
      at: vec(p.at).map(r3) as Vec3,
      size: abs(p.size).map(r3) as Vec3,
      ...(p.turn ? { turn: vec(p.turn) } : {}),
      ...(['glow', 'metal', 'glass'].includes(p.mat as string) ? { mat: p.mat as 'glow' } : {}),
    }));
    const solid = o.solid === 'cyl' ? 'cyl' : o.solid ? 'box' : null;
    const size = abs(o.size);
    const made = { size, solid, parts };
    const old = this.view.models?.[name];
    // The browsers have built the first one already.
    if (old) return JSON.stringify(old) === JSON.stringify(made) ? undefined : this.error('model', 'there is already another "' + name + '"');
    this.ownModels.set(name, { size, group: 'own', ...(solid ? { solid } : {}) });
    this.show('models', { ...this.view.models, [name]: made });
  }

  private part(shape: unknown): OwnModel['parts'][number]['shape'] {
    const all = ['box', 'cyl', 'sphere', 'cone', 'ring', 'rock'] as const;
    if (shape !== undefined) this.known('shape', all, words(shape, 20));
    return all.find((s) => s === shape) ?? 'box';
  }

  private changeWorld(o: Record<string, unknown>) {
    if (!o || typeof o !== 'object') return;
    const g = o.ground as { on?: boolean } | undefined;
    if (g && typeof g.on === 'boolean') this.world.ground = g.on ? 0 : null;
    if (o.move && typeof o.move === 'object')
      for (const k of ['speed', 'sprint', 'jump', 'gravity', 'grip'] as const) {
        const v = (o.move as Record<string, unknown>)[k];
        if (typeof v === 'number') this.move[k] = Math.max(0.01, Math.min(60, v));
      }
    const { move: _, ...rest } = o;
    const { camera, ...clean } = cleanWorld(rest, (text) => this.error('world', text));
    for (const [k, v] of Object.entries(clean)) {
      const base = (this.view as Record<string, unknown>)[k] ?? (this.realm as unknown as Record<string, unknown>)[k];
      this.show(k, v && typeof v === 'object' && !Array.isArray(v) && base && typeof base === 'object' ? { ...base, ...v } : v);
    }
    if (camera) this.show('camera', (this.camera = camera));
    // Each change has a fade of its own, or none.
    if (this.viewNews && clean.fade === undefined) this.show('fade', 0);
  }
  private show(k: string, v: unknown) {
    const view = this.view as Record<string, unknown>;
    if (JSON.stringify(view[k]) === JSON.stringify(v)) return;
    view[k] = v;
    this.viewNews = { ...this.viewNews, [k]: v };
  }

  // --- What the players see ---

  private all(ev: GameEvent) {
    for (const v of this.viewers.values()) if (v.events.length < 300) v.events.push(ev);
  }

  private at(n: string, p: Vec3, v: number) {
    this.all({ e: 'sound', n, p: p.map(r2) as Vec3, v });
  }

  private scoreRow(p: Actor): ScoreRow {
    return { id: p.pub, name: p.name, score: p.score, team: p.team, bot: !p.pid, alive: !p.dead, pid: p.pid };
  }

  private rows(): ScoreRow[] {
    return this.players.map((p) => this.scoreRow(p)).sort((a, b) => b.score - a.score);
  }

  private heading(a: Actor): number {
    if (Math.hypot(a.c.vx, a.c.vz) > 0.7) a.headed = Math.atan2(-a.c.vx, -a.c.vz);
    return a.headed;
  }

  private actorView(a: Actor): Record<string, unknown> {
    const secret = this.anonymous;
    return {
      p: [r2(a.c.x), r2(a.c.y), r2(a.c.z)],
      // Who stands and looks around is a person, so then it stays as they walked. Nobody would see it anyway.
      r: r2(secret && !a.weapon && (a.view.pose ?? 'stand') === 'stand' ? this.heading(a) : a.yaw),
      // Bots look straight ahead when they walk, so this would tell who is no bot.
      pitch: secret ? 0 : r2(a.pitch),
      name: a.nameHidden || secret ? null : a.name || null,
      look: a.look,
      team: secret ? -1 : a.team,
      teamColor: secret ? null : (this.teams[a.team]?.color ?? null),
      f: this.flags(a) & (secret ? ~32 : ~0),
      hp: a.maxHp > 0 && !secret ? Math.round(a.hp) : null,
      maxHp: secret ? 0 : a.maxHp,
      emote: a.emote,
      pose: rideOf(a) === 'glide' ? (a.c.ground ? 'stand' : 'hang') : rideOf(a) && a.ride !== 'sled' ? 'sit' : 'stand',
      ride: rideOf(a),
      paint: null,
      weapon: a.weapon?.model ?? null,
      draw: Math.round(a.draw * 20) / 20,
      hidden: a.hidden,
      say: a.say,
      scale: a.scale,
      glow: null,
      ...a.view,
      on: a.c.on && this.ents.get(a.c.on)?.glided === this.ticks ? a.c.on : 0,
    };
  }

  private snapshots() {
    if (!this.viewers.size) {
      for (const e of this.ents.values()) e.dirty = null;
      this.greyNews.clear();
      for (const id of this.left.splice(0)) this.pubOf.delete(id);
      return;
    }
    const full = new Map<number, string>();
    const patch = new Map<number, string>();
    for (const a of this.actors.values()) {
      const parts: string[] = [];
      const all: string[] = [];
      for (const [k, v] of Object.entries(this.actorView(a))) {
        const s = JSON.stringify(v ?? null);
        const part = '"' + k + '":' + s;
        all.push(part);
        if (a.sent.get(k) !== s) {
          a.sent.set(k, s);
          parts.push(part);
        }
      }
      full.set(a.id, '"' + a.pub + '":{' + all.join(',') + '}');
      if (parts.length) patch.set(a.id, '"' + a.pub + '":{' + parts.join(',') + '}');
    }
    const entFull = new Map<number, string>();
    const entPatch = new Map<number, string>();
    for (const e of this.ents.values())
      if (e.dirty) {
        entPatch.set(e.id, '"' + e.id + '":' + JSON.stringify(e.dirty));
        e.dirty = null;
      }
    const fullOf = (e: Ent) => {
      let s = entFull.get(e.id);
      if (!s) entFull.set(e.id, (s = '"' + e.id + '":' + JSON.stringify(e.v)));
      return s;
    };
    const rows = this.o.lobby ? null : this.rows().map((r) => (this.anonymous ? { ...r, id: 0, alive: true, team: -1 } : r));
    // The order of the list must not tell who was here first.
    const crowd = [...this.actors.values()];
    if (this.anonymous) crowd.sort((x, y) => x.pub - y.pub);
    const begins = this.phase === 'countdown' ? Math.ceil(3.6 - this.phaseT) : null;
    const time = this.timeLeft === null ? null : Math.ceil(this.timeLeft);
    const phase = this.manifest.counts && this.phase === 'play' && this.time < this.manifest.counts ? 'intro' : this.phase;

    // Whoever is new gets the whole grid, the others what has changed.
    const greyFull = () => JSON.stringify(this.grey && { ...this.grey.view, cells: this.grey.cells.join('') });
    const greyNow = this.greyAll && this.time - this.greyT >= 1;
    if (greyNow) this.greyT = this.time;
    // Where a lot has changed, all of it is shorter.
    const much = this.greyNews.size > (this.grey?.cells.length ?? 0) / 3;
    const greyPatch = greyNow || (!this.greyAll && much) ? greyFull() : !this.greyAll && this.greyNews.size ? JSON.stringify([...this.greyNews].flat()) : '';

    for (const v of this.viewers.values()) {
      const me = v.actor;
      const a: string[] = [];
      for (const x of crowd) {
        if (!v.actors.has(x.id)) {
          v.actors.add(x.id);
          a.push(full.get(x.id)!);
        } else if (patch.has(x.id)) a.push(patch.get(x.id)!);
      }
      for (const id of v.actors)
        if (!this.actors.has(id)) {
          v.actors.delete(id);
          a.push('"' + this.pubOf.get(id) + '":null');
        }
      const e: string[] = [];
      for (const x of this.ents.values()) {
        const sees = !x.only || (me !== null && x.only.has(me.id));
        if (sees && !v.things.has(x.id)) {
          v.things.add(x.id);
          e.push(fullOf(x));
        } else if (!sees && v.things.has(x.id)) {
          v.things.delete(x.id);
          e.push('"' + x.id + '":null');
        } else if (sees && entPatch.has(x.id)) e.push(entPatch.get(x.id)!);
      }
      for (const id of v.things)
        if (!this.ents.has(id)) {
          v.things.delete(id);
          e.push('"' + id + '":null');
        }
      let out = '{"t":"s","k":' + this.ticks;
      if (a.length) out += ',"a":{' + a.join(',') + '}';
      if (e.length) out += ',"e":{' + e.join(',') + '}';
      if (me) {
        const c = me.c;
        const using = me.using?.v.hold ? Math.min(1, me.used / me.using.v.hold) : 0;
        const s = JSON.stringify({
          ack: me.ack,
          s: [
            r3(c.x),
            r3(c.y),
            r3(c.z),
            r3(c.vx),
            r3(c.vy),
            r3(c.vz),
            c.ground ? 1 : 0,
            r3(c.air),
            c.on,
            r3(c.fx),
            r3(c.fz),
            ...(rideOf(me) === 'plane' ? [r4(c.yaw), r4(c.nose), r4(c.tank), r4(c.loop)] : []),
          ],
          params: this.params(me),
          hp: me.maxHp > 0 ? [Math.ceil(me.hp), me.maxHp] : null,
          ammo: me.weapon && me.weapon.kind !== 'melee' && me.ammo >= 0 ? me.ammo : null,
          using: r2(using),
          near: me.using?.id ?? (me.dead || me.frozen || this.phase !== 'play' ? null : (this.findUse(me)?.id ?? null)),
        });
        if (s !== v.me) {
          v.me = s;
          out += ',"me":' + s;
        }
      }
      if (v.events.length) out += ',"ev":' + JSON.stringify(v.events);
      v.events = [];
      const news = v.fresh ? this.view : this.viewNews;
      if (news && Object.keys(news).length) out += ',"w":' + JSON.stringify(news);
      const grey = v.fresh && this.grey ? greyFull() : greyPatch;
      if (grey) out += ',"g":' + grey;
      const hud = JSON.stringify({ ...this.hudAll, ...(me ? this.hudOne.get(me.id) : {}) });
      if (hud !== v.hud) {
        v.hud = hud;
        out += ',"hud":' + hud;
      }
      const top = JSON.stringify({ time: this.phase === 'countdown' ? begins : time, scores: rows, you: me?.pub ?? null, phase });
      if (v.top !== top) {
        v.top = top;
        out += ',"top":' + top;
      }
      v.fresh = false;
      this.o.send(v.pid, new Raw(out + '}') as unknown as ServerMsg);
    }
    for (const id of this.left.splice(0)) this.pubOf.delete(id);
    this.viewNews = null;
    this.greyNews.clear();
    if (greyNow) this.greyAll = false;
  }
}

/** A message that is already JSON. */
export class Raw {
  json: string;
  constructor(json: string) {
    this.json = json;
  }
}

function turnTo(from: number, to: number, max: number): number {
  let d = (to - from) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  return from + Math.max(-max, Math.min(max, d));
}

/** The same numbers for the same seed, like in the script. */
const dice = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

function cleanWeapon(v: unknown): Weapon | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  return {
    ...o,
    kind: o.kind === 'gun' || o.kind === 'bow' ? o.kind : 'melee',
    model: typeof o.model === 'string' ? o.model.slice(0, 40) : null,
    damage: finite(o.damage),
    range: Math.max(0.5, Math.min(200, finite(o.range, 2))),
    cooldown: Math.max(0.05, finite(o.cooldown, 0.5)),
    spread: Math.max(0, finite(o.spread)),
    pellets: Math.max(1, Math.min(16, Math.round(finite(o.pellets, 1)))),
    push: finite(o.push),
    stun: finite(o.stun),
    auto: !!o.auto,
  };
}

function cleanHud(v: unknown): Hud {
  if (!v || typeof v !== 'object') return {};
  const o = v as Hud;
  const h: Hud = {};
  if (typeof o.objective === 'string') h.objective = o.objective.slice(0, 200);
  if (Array.isArray(o.lines)) h.lines = o.lines.slice(0, 12).map((l) => words(l, 100));
  if (Array.isArray(o.bars))
    h.bars = o.bars.slice(0, 6).map((b) => ({
      label: words(b?.label, 30),
      value: finite(b?.value),
      max: finite(b?.max, 100) || 1,
      color: isColor(b?.color) ? b.color : '#63c74d',
    }));
  if (Array.isArray(o.slots))
    h.slots = o.slots.slice(0, 9).map((s) => ({
      key: words(s?.key, 12),
      label: words(s?.label, 20),
      active: !!s?.active,
      ...(isColor(s?.color) ? { color: s.color } : {}),
      ...(typeof s?.count === 'number' ? { count: s.count } : {}),
    }));
  if (Array.isArray(o.keys)) h.keys = o.keys.slice(0, 8).map((k) => ({ key: words(k?.key, 12), label: words(k?.label, 40) }));
  if (typeof o.crosshair === 'boolean') h.crosshair = o.crosshair;
  if (Array.isArray(o.draw))
    h.draw = o.draw.slice(0, 40).map((d) => ({
      kind: d?.kind === 'box' || d?.kind === 'circle' ? d.kind : 'text',
      x: r2(finite(d?.x)),
      y: r2(finite(d?.y)),
      ...(typeof d?.w === 'number' ? { w: r2(d.w) } : {}),
      ...(typeof d?.h === 'number' ? { h: r2(d.h) } : {}),
      ...(typeof d?.size === 'number' ? { size: r2(d.size) } : {}),
      ...(d?.text !== undefined ? { text: words(d.text, 200) } : {}),
      ...(isColor(d?.color) ? { color: d.color } : {}),
      ...(d?.align === 'left' || d?.align === 'right' ? { align: d.align } : {}),
    }));
  if (typeof o.dark === 'number') h.dark = Math.max(0, Math.min(1, o.dark));
  return h;
}
