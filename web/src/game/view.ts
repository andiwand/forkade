// The picture of a room: it keeps what the server has told, moves everything smoothly between two
// messages, runs the player's own steps ahead of the server, and draws.
import * as THREE from 'three';
import { turnsBearer } from './bearer.ts';
import { Pace, loadGraphics, saveGraphics, type Graphics } from './graphics.ts';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { StylePass } from './style.ts';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { DEFAULT_LOOK } from '../../../shared/look.ts';
import { bodyKind } from '../../../shared/models.ts';
import {
  RUNNERS,
  SADDLE,
  CAMERA_BACK,
  EYE,
  STEP,
  SolidWorld,
  TICK,
  TICK_HZ,
  aimRay,
  rayCylinder,
  raySolid,
  RIDE,
  ROAD,
  PLANE,
  steers,
  lookDir,
  makeSolid,
  moving,
  newCharState,
  carry,
  stepChar,
  type CameraMode,
  type CharParams,
  type CharState,
  type Solid,
  type Vec3,
} from '../../../shared/physics.ts';
import {
  BTN,
  type ActorView,
  type CameraShot,
  type EntView,
  type GameEvent,
  type InputStep,
  type MeState,
  type SceneInfo,
  type ServerMsg,
  type WorldView,
} from '../../../shared/protocol.ts';
import { Beast, BEASTS, forgetBeasts } from './beast.ts';
import { Creature } from './creature.ts';
import { Critter, CRITTERS, forgetCritters } from './critter.ts';
import { Dino, DINOS, forgetDinos } from './dino.ts';
import { Dragon, forgetDragons } from './dragon.ts';
import { Archer } from './bow.ts';
import { Blows } from './blows.ts';
import { Build, degrees, type Pose } from './build.ts';
import { Character, forgetCharacters, heldAt, pointed, putts } from './character.ts';
import { Environment } from './environment.ts';
import { Fx } from './fx.ts';
import type { Input } from './input.ts';
import { faint, material } from './materials.ts';
import { box, COATS, forgetModels, limbsOf, model, modelDef, normalSize, ownModels, round } from './models.ts';
import { Sound, type Running } from './sound.ts';
import { Grey } from './grey.ts';
import { Ribbon } from './ribbon.ts';
import { Rope } from './rope.ts';
import { Sheet } from './sheet.ts';
import { dropMirror, MINE, mirror, mirrors, nextMirror } from './mirror.ts';
import { drawHoles, Hole, holes } from './hole.ts';
import { TextSprite } from './text.ts';

/** How far behind the server the others are shown, in ticks. Two messages are then always there. */
const BEHIND = 3;
const MOST_BEHIND = 9;
const LIGHTS = 8;
/** How high the hips of somebody who sits are above their feet. */
const HIP = 0.4;
/** How far beside a ball one stands to putt. */
const BESIDE = 0.62;

interface Sample {
  k: number;
  p: Vec3;
  r: number;
}
class Track {
  list: Sample[] = [];
  push(k: number, p: Vec3 | undefined, r: number | undefined) {
    const last = this.list.at(-1);
    // Nothing came for a while because nothing moved: it starts moving now, not back then.
    if (last && k - last.k > 1) this.list.push({ ...last, k: k - 1 });
    this.list.push({ k, p: p ?? last?.p ?? [0, 0, 0], r: r ?? last?.r ?? 0 });
    if (this.list.length > 24) this.list.splice(0, this.list.length - 16);
  }
  /** Whether it was on its way a moment before. */
  moves(k: number) {
    const [a, b] = this.list.slice(-2);
    return !!a && !!b && k - b.k < 3 && Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]) > 0.05 * (b.k - a.k);
  }
  at(k: number, out: { p: Vec3; r: number }) {
    const l = this.list;
    let i = l.length - 1;
    while (i > 0 && l[i]!.k > k) i--;
    const a = l[i]!;
    const b = l[i + 1];
    const t = b ? Math.max(0, Math.min(1, (k - a.k) / (b.k - a.k))) : 0;
    if (!b || t === 0 || Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]) > 3.5) {
      out.p = t > 0.5 ? b!.p : a.p;
      out.r = a.r;
      return;
    }
    out.p = [a.p[0] + (b.p[0] - a.p[0]) * t, a.p[1] + (b.p[1] - a.p[1]) * t, a.p[2] + (b.p[2] - a.p[2]) * t];
    out.r = a.r + angle(b.r - a.r) * t;
  }
}
const angle = (d: number) => Math.atan2(Math.sin(d), Math.cos(d));
/** Where a place on a floor is, after the floor has gone from one place to another and turned. */
const around = (p: Vec3, from: Vec3, to: Vec3, turn: number): Vec3 => {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const [x, z] = [p[0] - from[0], p[2] - from[2]];
  return [to[0] + x * c + z * s, to[1] + p[1] - from[1], to[2] - x * s + z * c];
};

/** A place ahead (or behind, less than 0) of somebody who drives a curve, and to the side of it. bend: how much
 *  they turn with each metre. Returns x and z in the world, and how much farther that place has turned. */
const onCurve = (p: Vec3, yaw: number, bend: number, x: number, ahead: number): [number, number, number] => {
  const t = Math.max(-1.2, Math.min(1.2, bend * ahead));
  const [go, left] = Math.abs(t) < 1e-3 ? [ahead, 0] : [(Math.sin(t) / t) * ahead, ((1 - Math.cos(t)) / t) * ahead];
  const lx = x * Math.cos(t) - left;
  const lz = -go - x * Math.sin(t);
  return [p[0] + lx * Math.cos(yaw) + lz * Math.sin(yaw), p[2] - lx * Math.sin(yaw) + lz * Math.cos(yaw), t];
};

interface Actor {
  id: string;
  v: ActorView;
  track: Track;
  ch: Character;
  p: Vec3;
  speed: number;
  vy: number;
  /** Over the ground, x and z. */
  go: [number, number];
  yaw: number;
  /** On a sled: how much its way turns with each metre. */
  bend: number;
  /** In a plane: how it lies in the air, how far it leans into the curve, and how far it has rolled out of control. */
  lies: THREE.Quaternion | null;
  roll: number;
  tumble: number;
  /** Beside the place where it is, to putt: 1 on the left, -1 on the right. */
  beside: number;
  faint: boolean;
  tag: TextSprite | null;
  bubble: TextSprite | null;
  said: { text: string; until: number } | null;
  turnUntil: number;
  seat: number | null;
}
interface Ent {
  id: number;
  v: EntView;
  track: Track;
  g: THREE.Group;
  body: THREE.Group;
  meshes: THREE.Mesh[];
  /** An animal that walks by itself. */
  beast: Beast | Critter | null;
  dragon: Dragon | null;
  dino: Dino | null;
  /** A model of the game that has limbs. */
  creature: Creature | null;
  /** What it is made of, while one sees through it because it is in front of the camera. */
  thin: [THREE.Mesh, THREE.Material | THREE.Material[]][] | null;
  /** How far its picture is tilted now, and the tilts that the server has told, each with its tick. */
  tilt: Vec3;
  tilts: { k: number; t: Vec3 }[];
  /** 1 when the tilt changes with every tick, 0 when it comes in single steps. */
  even: number;
  /** How far it leans with who carries it: to the front and to the side. */
  sway: [number, number];
  /** How fast its picture moves over the ground, and up. */
  speed: number;
  vy: number;
  turn: number;
  /** Geometry that belongs to this thing alone. */
  own: { dispose(): void }[];
  size: Vec3;
  tag: TextSprite | null;
  p: Vec3;
  r: number;
  phase: number;
  /** The tick in which it was set free from a character, and how far its picture was from its place then. */
  freed: number;
  slip: THREE.Vector3;
  was: EntView['to'];
  ribbon: Ribbon | null;
  faint: boolean;
  rope: Rope | null;
  /** The view through it. */
  hole: Hole | null;
  sheet: Sheet | null;
  /** The tick in which it was taken away on its way. It is seen until the picture has come to that moment. */
  gone: number | null;
}

interface ViewEvents {
  onEvent(e: GameEvent): void;
  onMode(m: CameraMode): void;
  /** false: another world comes. true: all of it is there, and it is drawn without a jerk. */
  onReady(ready: boolean): void;
  /** Whether one can jump right now. */
  onJumps(can: boolean): void;
  /** One looks somewhere else than one aims, or not any more. */
  onAside(aside: boolean): void;
  onPrompt(p: { text: string; using: number; at: { x: number; y: number } | null } | null): void;
  onStats(s: { fps: number; ping: number; calls: number }): void;
  /** Whom one watches now: empty when they have no name, and null when nobody is there. */
  onFollow(name: string | null): void;
}

/** Stretches something that is n big to a size. */
const fit = (o: THREE.Object3D, size: Vec3, n: Vec3) => o.scale.set(size[0] / n[0], size[1] / n[1], size[2] / n[2]);

export class View {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(62, 1, 0.08, 420);
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private style: StylePass;
  readonly env: Environment;
  private fx: Fx;
  private grey: Grey;
  readonly sound = new Sound();
  private lights: THREE.PointLight[] = [];
  private actors = new Map<string, Actor>();
  private ents = new Map<number, Ent>();
  private world = new SolidWorld();
  info: SceneInfo | null = null;
  private wv: WorldView = {};
  /** The time in the world: it runs slower in slow motion. */
  private clock = 0;
  private mode: CameraMode = 'third';

  private offset = Infinity;
  /** Events that wait for something that flies. */
  private later: [number, GameEvent][] = [];
  /** How many ticks behind the server things are drawn: more while its messages come unevenly. */
  private behind = BEHIND;
  private uneven = 0;
  private k = 0;
  private renderK = 0;

  private char: CharState = newCharState(0, 0, 0);
  private prev: CharState = newCharState(0, 0, 0);
  /** The weapon in the picture, when one sees through the own eyes. */
  private hands = new THREE.Group();
  private archer: Archer | null = null;
  private inHands: string | null = null;
  private slip = new THREE.Vector3();
  /** How far the picture of the floor under the character is behind the real one. */
  private late: { on: number; by: Vec3; turn: number } = { on: 0, by: [0, 0, 0], turn: 0 };
  /** The same for the turn, when one has got on or off. */
  private slipTurn = 0;
  /** Where one looks in the picture: a turning floor is drawn late, too. */
  private yaw = 0;
  private aside = false;
  /** The solids that have moved with the last message. */
  private movers = new Set<number>();
  private params: CharParams | null = null;
  private blows = new Blows();
  private pending: InputStep[] = [];
  private outbox: InputStep[] = [];
  private seq = 0;
  private acc = 0;
  me: MeState | null = null;
  private deadSince = 0;
  private spot = new THREE.Vector3();
  private quat = new THREE.Quaternion();
  /** A camera that the game has set for this player. */
  private shot: CameraShot | null = null;
  private tuneSeed = 7;
  private watching: string | null = null;
  /** For who only watches: everybody at once, from above. */
  above = false;
  private middle: Vec3 = [0, 0, 0];
  private high = 20;

  private focus = new THREE.Vector3();
  private back = CAMERA_BACK;
  /** How big who one follows is: the camera goes back for a giant, and comes near for a dwarf. */
  private big = 1;
  /** Where the camera behind a car, a helicopter or a plane looks. Behind a plane it also looks up and down, and leans a bit. */
  private trail = 0;
  private tip = 0;
  private shaking = 0;
  private last = 0;
  private frame = 0;
  private scale = 1;
  private slow = 0;
  private fps = 60;
  private size = { w: 0, h: 0 };
  private anonymous = false;
  ping = 0;
  /** Set by the page: draws nothing while a big panel covers everything. */
  paused = false;
  /** Somebody builds by hand. */
  build: Build | null = null;
  /** The world has just begun anew, and its things are not there yet. */
  private anew = false;
  /** Since when the match stands still, or null. */
  private halted: number | null = null;
  /** Whether the page shows the world, when its first message came, and how many pictures in a row came in time since. */
  private ready = false;
  private began = 0;
  private calm = 0;
  private worlds = 0;

  graphics: Graphics = loadGraphics();

  private input: Input;
  private send: (m: { t: 'in'; i: InputStep[]; k: number; y?: number | null }) => void;
  private on: ViewEvents;

  constructor(canvas: HTMLCanvasElement, input: Input, send: (m: { t: 'in'; i: InputStep[]; k: number; y?: number | null }) => void, on: ViewEvents) {
    this.input = input;
    this.send = send;
    this.on = on;
    this.renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance', antialias: false });
    const r = this.renderer;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.NeutralToneMapping;
    r.info.autoReset = false;
    this.env = new Environment(r, this.scene);
    this.fx = new Fx(this.scene);
    this.grey = new Grey(this.scene);
    for (let i = 0; i < LIGHTS; i++) {
      const l = new THREE.PointLight('#fff', 0, 10, 1.6);
      this.lights.push(l);
      this.scene.add(l);
    }
    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4) });
    this.composer = new EffectComposer(r, target);
    this.camera.add(this.hands);
    this.scene.add(this.camera);
    this.style = new StylePass(this.camera);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.4, 0.5, 0.95);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(this.style);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.camera.layers.enable(MINE);
    this.setGraphics(this.graphics);
    this.frame = requestAnimationFrame(this.loop);
  }

  // --- From the server ---

  message(m: ServerMsg) {
    if (m.t === 'scene') this.open(m.scene);
    else if (m.t === 's') this.snapshot(m);
  }

  private open(s: SceneInfo) {
    for (const a of this.actors.values()) this.dropActor(a);
    for (const e of this.ents.values()) this.dropEnt(e);
    this.actors.clear();
    this.ents.clear();
    this.later = [];
    this.world.clear();
    this.fx.clear();
    this.grey.clear();
    this.hold(null);
    this.anew = true;
    forgetModels();
    forgetCharacters();
    forgetBeasts();
    forgetCritters();
    forgetDragons();
    forgetDinos();
    this.info = s;
    this.ready = false;
    this.calm = 0;
    this.worlds++;
    // Who builds sees no curtain: the next picture has it all.
    if (this.build) this.ready = true;
    else this.on.onReady(false);
    this.halted = null;
    this.input.still = false;
    this.input.glance.clear();
    this.input.plane = null;
    this.wv = {};
    this.env.wind.set(0, 0, 0);
    this.setMode(s.camera);
    this.offset = Infinity;
    this.k = 0;
    this.pending = [];
    this.outbox = [];
    this.blows = new Blows();
    // The steps keep counting: old ones that arrive late must not look newer than the next ones.
    this.params = null;
    this.input.wheels = null;
    this.input.soars = 0;
    this.me = null;
    this.watching = null;
    this.on.onFollow(null);
    this.deadSince = 0;
    this.shaking = 0;
    this.shot = null;
    this.big = 1;
    this.tuneSeed = 7 + Math.floor(Math.random() * 1000);
    this.anonymous = false;
    this.realm(true);
    this.build?.opened();
  }

  private realm(atOnce = false) {
    if (!this.info) return;
    this.env.set(this.info.realm, this.wv, atOnce);
    const r = this.env.realm;
    this.world.ground = r.ground.on ? 0 : null;
    this.glow();
    this.sound.ambience(r.air);
    ownModels(this.wv.models ?? {});
    this.sound.music.play(this.wv.music === null ? null : { style: r.music, ...this.wv.music }, this.tuneSeed);
    // A camera of one's own stays.
    if (this.wv.camera) this.setMode(this.shot?.mode ?? this.wv.camera);
  }

  private snapshot(m: Extract<ServerMsg, { t: 's' }>) {
    const now = performance.now() / 1000;
    const first = !this.k;
    if (first) this.began = now;
    const since = Math.max(1, m.k - this.k) * TICK * (m.w?.pace ?? this.wv.pace ?? 1);
    this.k = m.k;
    const o = now - m.k * TICK;
    // The fastest message shows the clock of the server best; the estimate follows slowly.
    this.offset = this.offset === Infinity || Math.abs(o - this.offset) > 1 ? o : o < this.offset ? o : this.offset + (o - this.offset) * 0.01;
    this.uneven = Math.min(MOST_BEHIND, Math.max(this.uneven - 0.02, (o - this.offset) * TICK_HZ + 1.5));
    if (m.top && !!m.top.paused !== (this.halted !== null)) {
      this.halted = m.top.paused ? now : null;
      this.prev = { ...this.char };
    }
    if (m.w) {
      this.wv = { ...this.wv, ...m.w };
      this.env.wind.set(...(this.wv.wind ?? [0, 0, 0]));
      this.sound.slow(this.wv.pace ?? 1);
      // The wind and slow motion change nothing else.
      if (Object.keys(m.w).some((k) => k !== 'wind' && k !== 'pace')) this.realm(first);
    }
    if (m.g !== undefined) this.grey.set(m.g);
    for (const [id, v] of Object.entries(m.a ?? {})) {
      let a = this.actors.get(id);
      if (!v) {
        if (a) this.dropActor(a);
        this.actors.delete(id);
        continue;
      }
      if (!a) {
        a = {
          id,
          v: {},
          track: new Track(),
          ch: new Character(),
          p: v.p ?? [0, 0, 0],
          speed: 0,
          vy: 0,
          go: [0, 0],
          yaw: v.r ?? 0,
          bend: 0,
          lies: null,
          roll: 0,
          tumble: 0,
          beside: 0,
          faint: false,
          tag: null,
          bubble: null,
          said: null,
          turnUntil: 0,
          seat: null,
        };
        const x = a;
        a.ch.step = () => this.sound.play('step', x.p, this.isMe(x) ? 0.6 : 0.9);
        this.scene.add(a.ch.root);
        this.actors.set(id, a);
        if (v.name === null && this.info?.you !== null && v.look) this.anonymous ||= this.isMe(a);
      }
      Object.assign(a.v, v);
      if (v.p || v.r !== undefined) a.track.push(m.k, v.p, v.r);
      if (v.look || v.paint !== undefined || v.weapon !== undefined || v.glow !== undefined) {
        // It is made faint again in the next frame, with what is new.
        if (a.faint) faint(a.ch.root, (a.faint = false));
        a.ch.dress(a.v.look ?? DEFAULT_LOOK, a.v.paint, a.v.weapon, a.v.glow);
      }
    }
    const halt = this.movers;
    this.movers = new Set();
    let floor: [Solid, Solid] | null = null;
    for (const [key, v] of Object.entries(m.e ?? {})) {
      const id = Number(key);
      let e = this.ents.get(id);
      if (!v || v.gone) {
        this.world.remove(id);
        if (!e) continue;
        if (v?.p) e.track.push(m.k, v.p, undefined);
        // What flies is shown a moment late, so it is seen until it has arrived.
        if (!document.hidden && e.track.moves(m.k) && !e.v.to && !e.v.hidden && (e.v.by ?? null) === null) e.gone = m.k;
        else {
          this.dropEnt(e);
          this.ents.delete(id);
        }
        continue;
      }
      if (!e) {
        const g = new THREE.Group();
        const body = new THREE.Group();
        g.add(body);
        this.scene.add(g);
        e = {
          id,
          v: {},
          track: new Track(),
          g,
          body,
          meshes: [],
          tilt: [...(v.tilt ?? ([0, 0, 0] as Vec3))],
          tilts: [],
          even: 0,
          sway: [0, 0],
          beast: null,
          dragon: null,
          dino: null,
          creature: null,
          thin: null,
          speed: 0,
          vy: 0,
          turn: 0,
          own: [],
          size: [1, 1, 1],
          tag: null,
          p: [0, 0, 0],
          r: 0,
          phase: (id * 2.399) % 6.28,
          freed: -1,
          slip: new THREE.Vector3(),
          was: null,
          ribbon: null,
          faint: false,
          rope: null,
          hole: null,
          sheet: null,
          gone: null,
        };
        this.ents.set(id, e);
      }
      const old = { ...e.v };
      Object.assign(e.v, v);
      if (old.to && v.to === null) {
        // It stays with the character until the picture has come to this moment.
        e.was = old.to;
        // The own character is shown as it is now, and not a moment late like the others.
        e.freed = old.to[0] === this.info?.you ? -1 : m.k;
        e.track.list = [];
      }
      if (v.tilt) {
        if (!e.tilts.length) e.tilts.push({ k: -Infinity, t: old.tilt ?? v.tilt });
        // What a script moves in a tick arrives with the next one. So the ropes of a swing wait for its seat.
        e.tilts.push({ k: m.k + 1, t: v.tilt });
        if (e.tilts.length > 24) e.tilts.splice(0, 8);
      }
      if (v.p || v.r !== undefined) e.track.push(m.k, v.p, v.r);
      if (
        v.shape !== undefined ||
        v.model !== undefined ||
        v.size ||
        v.color ||
        v.color2 !== undefined ||
        v.color3 !== undefined ||
        v.style !== undefined ||
        v.mat ||
        v.pattern
      )
        this.shape(e, old);
      if (v.size) e.sheet?.fit(v.size);
      if (
        v.p ||
        v.r !== undefined ||
        v.size ||
        v.shape !== undefined ||
        v.model !== undefined ||
        v.solid !== undefined ||
        v.hidden !== undefined ||
        v.by !== undefined ||
        v.loose !== undefined
      ) {
        const was = this.world.solids.get(id);
        this.solid(e);
        const s = this.world.solids.get(id);
        if ((v.p || v.r !== undefined) && was && s && Math.hypot(s.x - was.x, s.y - was.y, s.z - was.z) < 1.5) {
          moving(was, s, since);
          this.movers.add(id);
          if (id === this.char.on) floor = [was, s];
        }
      }
    }
    for (const [id, news] of Object.entries(m.c ?? {})) {
      const e = this.ents.get(Number(id));
      if (!e) continue;
      if (!e.sheet) {
        e.sheet = new Sheet();
        e.sheet.fit(e.v.size ?? e.size);
        e.body.add(e.sheet.mesh);
      }
      e.sheet.change(news);
    }
    for (const id of halt) {
      const s = this.movers.has(id) ? undefined : this.world.solids.get(id);
      if (s) s.vx = s.vz = s.w = 0;
    }
    // The floor has moved on, and takes the character along.
    if (floor) {
      carry(this.prev, ...(floor as [Solid, Solid]));
      this.input.yaw += carry(this.char, ...(floor as [Solid, Solid]));
    }
    if (m.me) this.correct(m.me);
    const ended = m.ev ? [...this.ents.values()].filter((e) => e.gone === m.k) : [];
    for (const ev of m.ev ?? []) {
      // What happens where something flies to waits until it is there in the picture.
      const at = 'p' in ev && ev.p;
      const waits = at && ended.some((e) => Math.hypot(...e.track.list.at(-1)!.p.map((x, i) => x - at[i]!)) < 2.5);
      if (waits) this.later.push([m.k, ev]);
      else this.event(ev);
    }
  }

  private isMe(a: Actor): boolean {
    return String(this.info?.you) === a.id;
  }

  private solid(e: Ent) {
    const v = e.v;
    if (!v.solid || v.hidden || (v.by ?? null) !== null || v.to) {
      this.world.remove(e.id);
      return;
    }
    const s = makeSolid(e.id, bodyKind(v.model ? modelDef(v.model) : null, v.shape), v.p ?? [0, 0, 0], v.size ?? [1, 1, 1], v.r ?? 0, v.solid === 'top');
    this.world.set(s);
  }

  private shape(e: Ent, old: EntView) {
    const v = e.v;
    const size = v.size ?? [1, 1, 1];
    if (e.dragon && v.model === old.model && v.color === old.color && v.color2 === old.color2) {
      fit(e.dragon.root, size, normalSize('dragon'));
      e.dragon.breathe(v.color3 ?? null);
      return;
    }
    if (e.dino && v.model === old.model && v.color === old.color && v.color2 === old.color2) return e.dino.grow(size[1] / normalSize(v.model!)[1]);
    if (e.beast && v.model === old.model && v.color === old.color && v.color2 === old.color2 && v.color3 === old.color3 && v.style === old.style) {
      fit(e.beast.root, size, normalSize(v.model!));
      return;
    }
    const same = v.model === old.model && v.color === old.color && v.color2 === old.color2 && v.mat === old.mat;
    if (e.creature && same) {
      fit(e.creature.root.parent!, size, normalSize(v.model!));
      return;
    }
    const only =
      e.meshes.length &&
      v.model === old.model &&
      v.shape === old.shape &&
      v.color === old.color &&
      v.color2 === old.color2 &&
      v.mat === old.mat &&
      v.pattern === old.pattern;
    if (only) {
      // Only the size: stretching is cheaper than building.
      const n = v.model ? normalSize(v.model) : e.size;
      for (const m of e.meshes) fit(m, size, n);
      return;
    }
    e.body.clear();
    if (e.sheet) e.body.add(e.sheet.mesh);
    e.hole?.stay();
    e.faint = false;
    // A ball that has rolled turns around its middle.
    e.body.position.set(0, 0, 0);
    e.body.quaternion.identity();
    e.beast = null;
    e.dragon = null;
    e.dino = null;
    const was = v.model === old.model ? e.creature : null;
    e.creature = null;
    e.thin = null;
    e.own.forEach((g) => g.dispose());
    e.own = [];
    e.meshes = [];
    e.size = [...size];
    if (v.model === 'dragon') {
      const d = (e.dragon = new Dragon(v.color === '#cccccc' || !v.color ? COATS.dragon![0] : v.color, v.color2 ?? COATS.dragon![1]));
      fit(d.root, size, normalSize('dragon'));
      d.breathe(v.color3 ?? null);
      d.onStep = () => this.sound.play('swing', e.p, 0.22);
      e.own.push(d);
      e.body.add(d.root);
      return;
    }
    if (v.model && DINOS.has(v.model)) {
      const coat = COATS[v.model]!;
      const d = (e.dino = new Dino(v.model, v.color === '#cccccc' || !v.color ? coat[0] : v.color, v.color2 ?? coat[1]));
      d.grow(size[1] / normalSize(v.model)[1], true);
      d.onStep = (big) => this.stomp(e, big);
      e.body.add(d.root);
      return;
    }
    if (v.model && (BEASTS.has(v.model) || CRITTERS.has(v.model))) {
      const n = normalSize(v.model);
      const coat = COATS[v.model]!;
      const [a, b] = [v.color === '#cccccc' || !v.color ? coat[0] : v.color, v.color2 ?? coat[1]];
      e.beast = CRITTERS.has(v.model) ? new Critter(v.model, a, b) : new Beast(v.model, a, b, v.color3 ?? coat[2], v.style);
      fit(e.beast.root, size, n);
      e.beast.onStep = () => this.sound.play(v.model === 'horse' ? 'hoof' : 'step', e.p, v.model === 'horse' ? 0.8 : 0.35);
      e.body.add(e.beast.root);
      return;
    }
    const limbs = v.model ? limbsOf(v.model, v.color === '#cccccc' ? undefined : v.color, v.color2 ?? undefined) : null;
    if (v.model && limbs) {
      const n = normalSize(v.model);
      const c = (e.creature = new Creature(limbs, n[1], v.mat, !old.model));
      if (was) c.goOn(was);
      if (size[1] > 1.9) c.onStep = () => this.stomp(e, size[1] / 1.4);
      const g = new THREE.Group().add(c.root);
      fit(g, size, n);
      e.body.add(g);
      return;
    }
    if (v.model) {
      const n = normalSize(v.model);
      for (const p of model(v.model, v.color === '#cccccc' ? undefined : v.color, v.color2 ?? undefined)) {
        const m = new THREE.Mesh(p.geometry, material(v.mat === 'ghost' ? 'ghost' : p.kind));
        fit(m, size, n);
        m.castShadow = !['glow', 'glass', 'clear', 'beam'].includes(p.kind);
        m.receiveShadow = p.kind !== 'glow';
        e.meshes.push(m);
      }
      if (v.model === 'mirror') {
        const glass = mirror(0.86, 1.78);
        if (glass) {
          glass.position.set(0, 1.1, -0.09);
          e.meshes[0]!.add(glass);
          e.own.push({ dispose: () => dropMirror(glass) });
        }
      }
    } else if (v.shape !== 'none') {
      const mat = v.mat ?? 'matte';
      const g =
        v.shape === 'box' || !v.shape
          ? // Pieces of a lawn or a carpet lie side by side without a seam.
            box(size, v.color ?? '#cccccc', (mat === 'matte' || mat === 'metal') && v.pattern !== 'grass' && v.pattern !== 'carpet')
          : round(v.shape, size, v.color ?? '#cccccc');
      e.own.push(g);
      const m = new THREE.Mesh(g, material(mat, v.pattern ?? 'none'));
      m.castShadow = (mat === 'matte' || mat === 'metal') && size[1] > 0.07;
      m.receiveShadow = mat !== 'glow' && mat !== 'ghost';
      e.meshes.push(m);
    }
    if (e.meshes.length) e.body.add(...e.meshes);
  }

  /** Whether something so big stands between the camera and who it follows. */
  private blocks(p: Vec3, size: Vec3): boolean {
    if (this.mode !== 'third') return false;
    const { x, y, z } = this.camera.position;
    const [dx, dy, dz] = [this.focus.x - x, this.focus.y - y, this.focus.z - z];
    const [px, py, pz] = [p[0] - x, p[1] + size[1] * 0.5 - y, p[2] - z];
    // The place on the line of sight that is nearest to it, but not as far as the one who is followed.
    const k = Math.max(0, Math.min(0.85, (px * dx + pz * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(px - dx * k, pz - dz * k) < size[2] * 0.36 && Math.abs(py - dy * k) < size[1] * 0.6;
  }
  /** Small feet patter. The ground shakes a little near a very big one. */
  private stomp(e: Ent, big: number) {
    if (big < 1.4) return this.sound.play('step', e.p, 0.4 + big * 0.4);
    this.sound.synth([{ from: 78 - big * 9, to: 34, secs: 0.13 + big * 0.03, volume: Math.min(0.5, big * 0.17) }], e.p);
    const d = Math.hypot(e.p[0] - this.focus.x, e.p[2] - this.focus.z);
    if (d > 0.5) this.shaking = Math.max(this.shaking, Math.min(0.14, big * 0.05) * Math.max(0, 1 - d / (big * 5)));
  }

  private dropEnt(e: Ent) {
    e.g.removeFromParent();
    e.own.forEach((g) => g.dispose());
    e.ribbon?.dispose();
    e.rope?.dispose();
    e.hole?.dispose();
    e.sheet?.dispose();
    e.tag?.dispose();
  }
  private dropActor(a: Actor) {
    a.ch.dispose();
    a.tag?.dispose();
    a.bubble?.dispose();
  }

  private event(e: GameEvent) {
    if (e.e === 'sound') {
      if (!(e.own && this.blows.heard())) this.sound.play(e.n, e.p, e.v);
    } else if (e.e === 'fx') {
      // Nothing is drawn, so nothing would ever go away again.
      if (document.hidden) return;
      const near = Math.hypot(e.p[0] - this.focus.x, e.p[2] - this.focus.z) < 90;
      if (near) this.fx.play(e.n, e.p, e.color, e.size, e.to);
      if (e.n === 'lightning') this.shaking = Math.max(this.shaking, 0.25);
    } else if (e.e === 'shake') this.shaking = Math.max(this.shaking, e.v);
    else if (e.e === 'swing') {
      const a = this.actors.get(String(e.a));
      if (a && !(e.own && this.blows.told(this.seq - (this.me?.ack ?? 0)))) this.swing(a, a.v.r ?? a.yaw);
    } else if (e.e === 'move') {
      this.actors.get(String(e.a))?.ch.act(e.n, e.secs);
    } else if (e.e === 'act') this.ents.get(e.id)?.creature?.act(e.n, e.secs);
    else if (e.e === 'turn') this.input.yaw = e.r;
    else if (e.e === 'synth') this.sound.synth(e.tones, e.p, e.v);
    else if (e.e === 'camera') {
      this.shot = e.cam;
      this.setMode(e.cam?.mode ?? this.wv.camera ?? this.info!.camera);
    } else this.on.onEvent(e);
  }

  /** y: where they strike to, also when they are still turning there. */
  private swing(a: Actor, y: number) {
    a.ch.swing = 1;
    a.turnUntil = performance.now() + 650;
    // A blade leaves an arc of light in the air. An axe is no blade: it goes into something.
    const blade = { sword: '#dff3ff', club: '#ffd9a0' }[a.v.weapon ?? ''];
    if (!blade || document.hidden) return;
    const k = a.v.scale ?? 1;
    this.fx.play('slash', [a.p[0], a.p[1] + 0.85 * k, a.p[2]], blade, 1.55 * k, [a.p[0] - Math.sin(y), 0, a.p[2] - Math.cos(y)]);
  }
  /** The own weapon, before the server knows about it. */
  private strike(own: Actor) {
    this.swing(own, this.input.yaw);
    const how = this.me!.blow![1];
    if (how !== 'throw') this.sound.play(how, [own.p[0], own.p[1] + 1, own.p[2]], how === 'swing' ? 0.6 : 1);
  }

  /** Someone said something in the chat: a bubble, unless the game hides who is who. */
  said(name: string, text: string) {
    for (const a of this.actors.values())
      if (a.v.name === name) a.said = { text: text.length > 90 ? text.slice(0, 88) + '…' : text, until: performance.now() + 2500 + text.length * 60 };
  }

  // --- The own character ---

  private correct(m: MeState) {
    this.me = m;
    const first = !this.params;
    if (first || m.params.jump > 0 !== this.params!.jump > 0) this.on.onJumps(m.params.jump > 0);
    this.params = m.params;
    const before = { ...this.char };
    const [x, y, z, vx, vy, vz, ground, air, on, fx, fz, yaw = this.input.yaw, nose = 0, tank = 1, loop = 0] = m.s;
    this.char = { x, y, z, vx, vy, vz, ground: !!ground, air, on, fx, fz, yaw, nose, tank, loop };
    this.pending = this.pending.filter((i) => i.s > m.ack);
    for (const i of this.pending) this.step(i);
    const d = new THREE.Vector3(before.x - this.char.x, before.y - this.char.y, before.z - this.char.z);
    if (first || d.length() > 2.5) {
      this.prev = { ...this.char };
      this.slip.set(0, 0, 0);
      if (first) this.input.yaw = this.actors.get(String(this.info?.you))?.v.r ?? 0;
    } else {
      // The picture slides to the corrected place instead of jumping.
      this.slip.add(d);
      this.prev.x -= d.x;
      this.prev.y -= d.y;
      this.prev.z -= d.z;
    }
  }

  private hold(weapon: string | null) {
    if (weapon === this.inHands) return;
    this.inHands = weapon;
    this.hands.clear();
    this.archer?.dispose();
    this.archer = null;
    if (!weapon) return;
    if (weapon === 'bow') {
      this.archer = new Archer(this.actors.get(String(this.info?.you))?.v.look);
      this.hands.position.set(0, 0, 0);
      this.hands.rotation.set(0, 0, 0);
      this.hands.add(this.archer.root);
      this.hands.traverse((o) => o.layers.set(MINE));
      return;
    }
    for (const p of model(weapon)) this.hands.add(new THREE.Mesh(p.geometry, material(p.kind)));
    const h = normalSize(weapon)[1];
    this.hands.position.set(0.3, pointed(weapon) ? -h - 0.14 : -h * 0.6, -0.62);
    this.hands.rotation.set(pointed(weapon) ? 0 : -0.5, 0.05, 0);
    this.hands.traverse((o) => o.layers.set(MINE));
  }

  private step(i: InputStep) {
    if (!this.params) return;
    const b = (bit: number) => !!(i.b & bit);
    stepChar(this.char, { mx: i.mx, mz: i.mz, jump: b(BTN.jump), sprint: b(BTN.sprint), down: b(BTN.crouch), yaw: i.r, pitch: i.p }, this.params, this.world);
  }

  // --- Every frame ---

  private loop = (t: number) => {
    this.frame = requestAnimationFrame(this.loop);
    if (!this.pace.draws(t, this.graphics.rate)) return;
    const now = t / 1000;
    const real = now - this.last;
    const dt = Math.min(0.1, Math.max(0.0001, real));
    this.last = now;
    this.input.still = this.halted !== null && !this.build;
    this.input.poll(dt);
    this.input.settle(dt);
    if (!this.info) return;
    const pace = (this.input.pace = this.wv.pace ?? 1);
    const slow = dt * pace;
    this.clock += slow;
    if (!this.paused) this.quality(real);
    this.behind += (Math.max(BEHIND, this.uneven) - this.behind) * (1 - Math.exp(-dt * 4));
    this.renderK = (performance.now() / 1000 - this.offset) * TICK_HZ - this.behind;
    const own = this.actors.get(String(this.info.you));
    const halted = this.halted !== null && this.ready;
    this.acc = halted ? 0 : Math.min(0.2, this.acc + dt);
    while (this.acc >= STEP) {
      this.acc -= STEP;
      if (!own || !this.params) continue;
      const c = this.char;
      const ahead = -c.vx * Math.sin(this.input.yaw) - c.vz * Math.cos(this.input.yaw);
      // A horse turns on the spot, and dogs nearly do. A car has to roll.
      this.input.soars = this.params.ride === 'fly' && this.params.soar ? Math.min(1, 0.35 + this.params.grip * 0.65) : 0;
      this.input.wheels = !steers(this.params.ride) ? null : this.params.ride === 'drive' ? ahead : Math.max(this.params.ride === 'gallop' ? 2.8 : 1.6, ahead);
      // In the air it flies straight on, so the nose hardly turns.
      if (this.input.wheels !== null && !c.ground) this.input.wheels = Math.max(-0.8, Math.min(0.8, this.input.wheels));
      this.input.turns = !!this.shot?.follow && this.ents.has(this.shot.follow);
      this.input.plane = this.params.ride === 'plane' ? { yaw: c.yaw, nose: c.nose } : null;
      this.input.follow = this.wv.follow ?? 0;
      const i = this.input.step(++this.seq);
      this.prev = { ...this.char };
      this.step(i);
      this.pending.push(i);
      if (this.blows.step(i.b, this.me?.blow, this.me?.ammo ?? null)) this.strike(own);
      this.outbox.push(i);
      if (this.pending.length > 120) this.pending.shift();
    }
    if (this.outbox.length >= 2) {
      this.send({ t: 'in', i: this.outbox, k: Math.max(0, Math.round(this.renderK)), y: this.info.you });
      this.outbox = [];
    }
    this.slip.multiplyScalar(Math.exp(-dt * 12));
    this.slipTurn *= Math.exp(-dt * 12);
    // What is on its way still arrives, and then all of it stands like in a picture. One can look around.
    const still = halted && now - this.halted! > 0.3 && !this.build;
    if (!still) {
      this.moveActors(slow, own, pace);
      this.moveEnts(slow, this.clock);
    }
    this.look(dt, now, own);
    this.sound.running(still ? [] : this.engines(own));
    this.lamps(slow, this.clock);
    if (!still) this.grey.update(slow);
    this.env.colour(this.grey.share);
    this.fx.upright = this.mode === 'side';
    if (!still) this.fx.update(slow);
    this.prompt();
    if (!this.ready && this.k) {
      this.calm = real < 0.12 ? this.calm + 1 : 0;
      const waited = now - this.began;
      // A slow computer shows it as it is. The first world takes longer, because everything is made for the first time.
      if ((this.calm > 5 && waited > 0.4) || waited > (this.worlds > 1 ? 2.5 : 8)) this.on.onReady((this.ready = true));
    }
    if (this.paused) return;
    this.renderer.info.reset();
    // First these, or they would use up the turn of a mirror.
    drawHoles(this.renderer, this.scene, this.camera);
    nextMirror(this.camera);
    this.composer.render(dt);
  };

  /** What one sees right now, without the texts of the page, as a data URL. */
  picture(type = 'image/jpeg', width = 960): string {
    // The picture is gone after the frame, so it is drawn again right before. Without names: they are too small to read there.
    this.camera.layers.disable(MINE);
    this.composer.render(0);
    this.camera.layers.enable(MINE);
    const from = this.renderer.domElement;
    const c = document.createElement('canvas');
    c.width = width;
    c.height = Math.round((width * 9) / 16);
    const k = Math.min(from.width / c.width, from.height / c.height);
    const [w, h] = [c.width * k, c.height * k];
    c.getContext('2d')!.drawImage(from, (from.width - w) / 2, (from.height - h) / 2, w, h, 0, 0, c.width, c.height);
    return c.toDataURL(type, 0.8);
  }

  /** pace: how fast time runs in the world. dt is of that time, but how somebody looks around is not slowed down. */
  private moveActors(dt: number, own: Actor | undefined, pace: number) {
    const at = { p: [0, 0, 0] as Vec3, r: 0 };
    const floor = { p: [0, 0, 0] as Vec3, r: 0 };
    const now = performance.now();
    const names: Actor[] = [];
    /** What each of them has with them, so that nobody goes through all things. */
    const carried = new Map<number, Ent[]>();
    for (const e of this.ents.values())
      for (const id of new Set([e.v.by, e.v.to?.[0]])) if (typeof id === 'number') carried.has(id) ? carried.get(id)!.push(e) : carried.set(id, [e]);
    for (const a of this.actors.values()) {
      let old = a.p;
      const me = a === own && this.params;
      if (me) {
        const k = this.acc / STEP;
        const c = this.char;
        const b = this.prev;
        at.p = [b.x + (c.x - b.x) * k + this.slip.x, b.y + (c.y - b.y) * k + this.slip.y, b.z + (c.z - b.z) * k + this.slip.z];
        // Things are drawn a moment late. Who stands on one is drawn where the picture of it is.
        const e = c.on ? this.ents.get(c.on) : undefined;
        const late: Vec3 = [0, 0, 0];
        let turn = 0;
        if (e?.v.p) {
          e.track.at(this.renderK, floor);
          turn = angle(floor.r - (e.v.r ?? 0));
          const to = around(at.p, e.v.p, floor.p, turn);
          for (const i of [0, 1, 2]) late[i] = to[i]! - at.p[i]!;
        }
        if (c.on !== this.late.on) {
          // Getting on or off is smooth.
          const o = this.late.by;
          this.slip.add(new THREE.Vector3(o[0] - late[0], o[1] - late[1], o[2] - late[2]).clampLength(0, 2));
          at.p = [at.p[0] + o[0] - late[0], at.p[1] + o[1] - late[1], at.p[2] + o[2] - late[2]];
          this.slipTurn += this.late.turn - turn;
        }
        this.late = { on: c.on, by: late, turn };
        this.yaw = at.r = this.input.yaw + turn + this.slipTurn;
        if (this.params?.ride === 'plane') at.r = b.yaw + angle(c.yaw - b.yaw) * k + turn + this.slipTurn;
        at.p = [at.p[0] + late[0], at.p[1] + late[1], at.p[2] + late[2]];
      } else a.track.at(this.renderK, at);
      a.p = [...at.p];
      // Being carried is not walking: speed counts from the floor.
      const ride = a.v.on ? this.ents.get(a.v.on) : undefined;
      if (ride) {
        ride.track.at(this.renderK, floor);
        const turn = angle(floor.r - ride.r);
        old = around(old, ride.p, floor.p, turn);
        a.yaw += turn;
        if (a.seat !== null) a.seat += turn;
      }
      const dx = at.p[0] - old[0];
      const dz = at.p[2] - old[2];
      const far = Math.hypot(dx, dz) > 2;
      const v = far ? 0 : Math.hypot(dx, dz) / dt;
      a.speed += (v - a.speed) * (1 - Math.exp(-dt * 18));
      const soft = 1 - Math.exp(-dt * 9);
      a.go = [a.go[0] + ((far ? 0 : dx / dt) - a.go[0]) * soft, a.go[1] + ((far ? 0 : dz / dt) - a.go[1]) * soft];
      a.vy += ((far ? 0 : (at.p[1] - old[1]) / dt) - a.vy) * (1 - Math.exp(-dt * 18));
      // Characters look where they walk, or where they aim when that matters. Players and NPCs
      // follow the same rule, so nobody can be told by it.
      let holds = false;
      let stuck = false;
      let saddled = false;
      for (const e of carried.get(Number(a.id)) ?? []) {
        if (e.v.by === Number(a.id)) holds = true;
        if (e.v.to?.[0] === Number(a.id)) {
          stuck ||= turnsBearer(e.v.to, e.v.size ?? e.size);
          if (e.dragon) saddled = true;
        }
      }
      // From above, who has a tool in the hand looks where they walk too, and turns around to hit.
      // What nobody sees doesn't aim: the dog that somebody plays looks where it runs.
      const aims =
        (stuck && !a.v.hidden) ||
        (!!a.v.weapon && (this.mode !== 'top' || pointed(a.v.weapon) || a.v.weapon.includes('bow'))) ||
        this.mode === 'first' ||
        (a.v.pose ?? 'stand') !== 'stand' ||
        !!((a.v.f ?? 1) & 32) ||
        now < a.turnUntil;
      // Who sits on a seat stays the way it stands. A gesture turns nobody around.
      if (a.v.emote === 'sit') a.seat ??= !((a.v.f ?? 1) & 128) ? a.yaw : me ? at.r : (a.v.r ?? at.r);
      else a.seat = null;
      const want = a.seat !== null ? a.seat : aims ? at.r : a.speed > 0.7 && v > 0.3 ? Math.atan2(-dx, -dz) : a.yaw;
      const turned = angle(want - a.yaw) * (1 - Math.exp((-dt / pace) * (aims ? 22 : 12)));
      a.yaw += turned;
      if (a.v.ride === 'sled') {
        const bend = Math.max(-0.2, Math.min(0.2, turned / dt / Math.max(4, a.speed)));
        a.bend += (bend - a.bend) * (1 - Math.exp(-dt * 6));
        // One stands behind, where the sled has been a moment ago.
        [at.p[0], at.p[2]] = onCurve(a.p, a.yaw, a.bend, 0, -RUNNERS);
      } else a.bend = 0;
      // Beside the ball, and across the way it goes.
      const side = (a.v.f ?? 1) & 6 ? 0 : putts(a.v.pose);
      const step = side && side * a.beside < 0 ? side : a.beside + (side - a.beside) * (1 - Math.exp(-dt * 9));
      const stepped = Math.abs(step - a.beside);
      a.beside = Math.abs(step) < 0.002 ? 0 : step;
      if (a.beside) at.p = [at.p[0] - Math.cos(a.yaw) * BESIDE * a.beside, at.p[1], at.p[2] + Math.sin(a.yaw) * BESIDE * a.beside];
      const root = a.ch.root;
      root.position.set(...at.p);
      root.rotation.set(0, a.yaw - a.bend * RUNNERS - (a.beside * Math.PI) / 2, 0);
      if (a.v.ride === 'plane') this.inPlane(a, turned, dt);
      else a.lies = null;
      root.scale.setScalar(a.v.scale ?? 1);
      const hidden = !!a.v.hidden || !!((a.v.f ?? 1) & 64) || (this.mode === 'first' && a === own && !this.watching);
      root.visible = !hidden;
      const d = this.camera.position.distanceTo(root.position);
      // Who is carried stands still: the last bit is only the network.
      // On a ride it is the ride that walks.
      const riding = !!a.v.ride && a.v.ride !== 'glide';
      if (a.v.ride === 'gallop') root.position.y += SADDLE;
      // Above the floor of the helicopter, with the feet inside.
      if (a.v.ride === 'fly') root.position.y += 0.34;
      const flies = !!a.lies;
      // Who sits in a plane or on a dragon holds on when it tumbles. On a dragon one sits as on a horse.
      const pulls = me && this.blows.draw !== null ? { ...a.v, draw: this.blows.draw } : a.v;
      const how = flies || saddled ? { ...pulls, ...(saddled && { ride: 'gallop' as const }), f: (a.v.f ?? 1) & ~2 } : pulls;
      a.ch.animate(
        dt,
        how,
        riding || (ride && a.speed < 0.7) ? 0 : Math.max(a.speed, stepped < 0.5 ? (stepped * BESIDE) / dt : 0),
        flies ? 0 : a.vy,
        holds,
        flies ? 0 : me ? this.input.pitch : (a.v.pitch ?? 0),
      );
      // Names over the heads of the others.
      const high = (flies ? 2.7 : a.v.ride === 'gallop' ? 2.85 : 1.95) * (a.v.scale ?? 1);
      const name = a === own || hidden || a.faint ? null : a.v.name;
      if (name && d < 45) {
        if (!a.tag) this.scene.add((a.tag = new TextSprite()).sprite);
        a.tag.set(
          name,
          'name',
          a.v.teamColor ?? '#ffffff',
          a.v.hp !== null && a.v.hp !== undefined && a.v.maxHp ? Math.round((a.v.hp / a.v.maxHp) * 20) / 20 : null,
        );
        a.tag.sprite.visible = true;
        a.tag.sprite.position.set(at.p[0], at.p[1] + high, at.p[2]);
        a.tag.fit(d, 0.8);
        names.push(a);
      } else if (a.tag) a.tag.sprite.visible = false;
      if (a.said && a.said.until < now) a.said = null;
      const say = hidden ? null : (a.v.say ?? a.said?.text);
      if (say && d < 40) {
        if (!a.bubble) this.scene.add((a.bubble = new TextSprite()).sprite);
        a.bubble.set(say, 'say');
        a.bubble.sprite.visible = true;
        a.bubble.sprite.position.set(at.p[0], at.p[1] + high + (name ? 0.35 * Math.max(0.75, d / 9) : 0.05), at.p[2]);
        a.bubble.fit(d, 0.9);
      } else if (a.bubble) a.bubble.sprite.visible = false;
    }
    this.stack(names, dt);
  }

  /** How somebody in a plane lies in the air: along the way they fly, leaning into the curve. It needs nothing from the
   *  server, so it is the same for oneself and for the others, also in a loop. */
  private inPlane(a: Actor, turned: number, dt: number) {
    const ahead = -a.go[0] * Math.sin(a.yaw) - a.go[1] * Math.cos(a.yaw);
    const fast = Math.min(1, Math.max(0, Math.hypot(ahead, a.vy) - 1) / 4);
    a.roll += (Math.max(-1.05, Math.min(1.05, (turned / dt) * 0.62)) * fast - a.roll) * (1 - Math.exp(-dt * 6));
    const TURN = Math.PI * 2;
    if ((a.v.f ?? 1) & 2) a.tumble += dt * 8;
    // It goes on to the end of the roll.
    else if (a.tumble) a.tumble = a.tumble % TURN < 0.3 && a.tumble > 0.3 ? 0 : a.tumble + dt * 8;
    a.lies ??= new THREE.Quaternion();
    a.lies.setFromEuler(new THREE.Euler(Math.atan2(a.vy, ahead) * fast, a.yaw, a.roll + a.tumble, 'YXZ'));
    const root = a.ch.root;
    root.quaternion.copy(a.lies);
    root.position.set(...this.onPlane(a, [0, PLANE.seat[0], PLANE.seat[1]]));
  }
  /** Where a place on a plane is, when it turns around its middle. */
  private onPlane(a: Actor, at: Vec3): Vec3 {
    const o = this.spot.set(at[0], at[1] - PLANE.middle, at[2]).applyQuaternion(a.lies!);
    return [a.p[0] + o.x, a.p[1] + PLANE.middle + o.y, a.p[2] + o.z];
  }

  /** Where names would lie over each other, one of them moves up. */
  private stack(names: Actor[], dt: number) {
    const cam = this.camera;
    const high = Math.tan((cam.fov * Math.PI) / 360);
    const shown: number[][] = [];
    for (const { tag, bubble } of names) {
      const s = tag!.sprite;
      const d = cam.position.distanceTo(s.position);
      const p = this.spot.copy(s.position).project(cam);
      if (p.z > 1) continue;
      const w = s.scale.x / 2 / (d * high * cam.aspect);
      const h = (s.scale.y / (d * high)) * 0.85;
      // One that has moved needs a little more room to come back, so that nothing jumps.
      const room = tag!.lift > 0.3 ? 1.12 : 0.95;
      let y = p.y;
      for (const [x, low, wide, tall] of shown.sort((a, b) => a[1]! - b[1]!))
        if (Math.abs(x! - p.x) < (wide! + w) * room && y < low! + tall! && y + h > low!) y = low! + tall!;
      shown.push([p.x, y, w, h]);
      tag!.lift += (Math.min(4, ((y - p.y) / h) * 0.85) - tag!.lift) * (1 - Math.exp(-dt * 9));
      s.center.y = -tag!.lift;
      if (bubble) bubble.sprite.center.y = (-tag!.lift * s.scale.y) / bubble.sprite.scale.y;
    }
  }

  private moveEnts(dt: number, now: number) {
    const at = { p: [0, 0, 0] as Vec3, r: 0 };
    const signs: { tag: TextSprite; d: number }[] = [];
    const mouths = new Map<number, NonNullable<Beast['mouth']>>();
    const held: Ent[] = [];
    while (this.later.length && this.later[0]![0] <= this.renderK) {
      const [k, ev] = this.later.shift()!;
      // Not all at once for who comes back from another tab.
      if (this.renderK - k < 30) this.event(ev);
    }
    for (const e of this.ents.values()) {
      const v = e.v;
      if (e.gone !== null && this.renderK >= e.gone) {
        this.dropEnt(e);
        this.ents.delete(e.id);
        continue;
      }
      e.g.visible = !v.hidden;
      if (v.hidden) {
        if (e.tag) e.tag.sprite.visible = false;
        e.ribbon?.dispose();
        e.ribbon = null;
        e.rope?.dispose();
        e.rope = null;
        // Nobody sees it turn, so it comes back as it is then.
        if (v.tilt) e.tilt = [...v.tilt];
        e.tilts = [];
        continue;
      }
      const size = v.size ?? e.size;
      let lies: THREE.Quaternion | null = null;
      const holder = v.by !== null && v.by !== undefined ? this.actors.get(String(v.by)) : null;
      let k = 1;
      if (holder) {
        const h = heldAt(size);
        const y = holder.yaw;
        at.p = [holder.p[0] + Math.sin(y) * h.z, holder.p[1] + h.y, holder.p[2] + Math.cos(y) * h.z];
        at.r = y;
        k = h.k;
        e.g.visible = holder.ch.root.visible || this.mode === 'first';
      } else {
        // What is fixed to a character is drawn from the picture of the character, so the two never part.
        if (e.was && this.renderK >= e.freed) {
          e.track.at(this.renderK, at);
          e.slip.set(e.p[0] - at.p[0], e.p[1] - at.p[1], e.p[2] - at.p[2]).clampLength(0, 3);
          e.was = null;
        }
        const to = v.to ?? e.was;
        const a = to && this.actors.get(String(to[0]));
        if (a) {
          const cos = Math.cos(a.yaw);
          const sin = Math.sin(a.yaw);
          at.p = [a.p[0] + to[1] * cos + to[3] * sin, a.p[1] + to[2], a.p[2] - to[1] * sin + to[3] * cos];
          at.r = a.yaw + (v.r ?? 0);
          if (a.bend) {
            const [x, z, turn] = onCurve(a.p, a.yaw, a.bend, to[1], -to[3]);
            [at.p[0], at.p[2]] = [x, z];
            at.r += turn;
          }
          if (a.lies) {
            lies = a.lies;
            at.p = this.onPlane(a, [to[1], to[2], to[3]]);
          } else if (to[4] || to[5]) {
            // It leans into where its bearer goes, around their feet: so all that they carry leans as one.
            e.sway = [(a.go[0] * sin + a.go[1] * cos) * (to[4] ?? 0), (a.go[1] * sin - a.go[0] * cos) * (to[5] ?? 0)];
            lies = this.swayed(a.yaw, e.sway);
            const o = this.spot.set(to[1], to[2], to[3]).applyQuaternion(lies);
            at.p = [a.p[0] + o.x, a.p[1] + o.y, a.p[2] + o.z];
          } else e.sway = [0, 0];
          // A game can hide the character and show what it carries: a dog is that way.
          // But not when it is oneself and the camera has no room behind it.
          const close = a.id === String(this.info?.you) && this.mode === 'third' && this.back < 1.7 * (a.v.scale ?? 1);
          e.g.visible = a.ch.root.visible || (!!a.v.hidden && !close) || this.mode === 'first';
        } else {
          e.was = null;
          e.track.at(this.renderK, at);
          e.slip.multiplyScalar(Math.exp(-dt * 7));
          at.p = [at.p[0] + e.slip.x, at.p[1] + e.slip.y, at.p[2] + e.slip.z];
          // Set free, it comes upright again while it goes to its place.
          if (e.sway[0] || e.sway[1]) {
            const k = Math.exp(-dt * 7);
            e.sway = Math.hypot(...e.sway) < 0.002 ? [0, 0] : [e.sway[0] * k, e.sway[1] * k];
            lies = this.swayed(at.r - (v.r ?? 0), e.sway);
          }
        }
      }
      // Rolling balls turn.
      if (v.model === 'ball' && !holder) {
        const dx = at.p[0] - e.p[0];
        const dz = at.p[2] - e.p[2];
        const d = Math.hypot(dx, dz);
        if (d > 0.0005 && d < 2) {
          const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(dz / d, 0, -dx / d), d / (size[0] / 2));
          e.body.position.set(0, size[1] / 2, 0);
          e.body.quaternion.premultiply(q);
          for (const m of e.meshes) m.position.y = -size[1] / 2;
        }
      } else {
        const s = v.shake ? Math.sin(now * 55 + e.phase) * 0.06 * v.shake : 0;
        // One that comes in steps is made smooth, unless it is set to something quite different.
        const to = v.to?.[0] === this.info?.you ? (v.tilt ?? [0, 0, 0]) : this.tiltOf(e, dt);
        const ease = Math.max(e.even, 1 - Math.exp(-dt * 12));
        for (const i of [0, 1, 2]) {
          const d = angle(to[i]! - e.tilt[i]!);
          e.tilt[i] = Math.abs(d) > 1.7 ? to[i]! : e.tilt[i]! + d * ease;
        }
        const [tx, ty, tz] = e.tilt;
        e.body.rotation.set(tx + s, (v.spin ? (now * v.spin * 6.283) % 6.283 : 0) + ty, tz + s * 0.7);
      }
      if (e.beast || e.dragon || e.dino || e.creature) {
        const by = v.to && this.actors.get(String(v.to[0]));
        // Who carries it knows how fast it runs, also on a floor that moves.
        const [now, up] = by ? [by.speed, by.vy] : [Math.hypot(at.p[0] - e.p[0], at.p[2] - e.p[2]) / dt, (at.p[1] - e.p[1]) / dt];
        const k = 1 - Math.exp(-dt * 14);
        if (now < 60) {
          e.speed += (now - e.speed) * k;
          e.vy += (up - e.vy) * k;
        }
        const turn = angle(at.r - e.r) / dt;
        if (Math.abs(turn) < 12) e.turn += (turn - e.turn) * (1 - Math.exp(-dt * 8));
        e.beast?.move(dt, e.speed, e.vy, e.turn);
        e.creature?.move(dt, e.speed, e.vy, e.turn, size[1] / normalSize(v.model!)[1]);
        e.dino?.move(dt, { speed: e.speed, up: e.vy, turn: e.turn, dizzy: !!by && !!((by.v.f ?? 1) & 2), emote: by ? by.v.emote : null });
        e.dino?.veil(by !== this.actors.get(String(this.info?.you)) && this.blocks(at.p, size));
        if (e.dragon) {
          const f = by?.v.f ?? 1;
          e.dragon.move(dt, {
            speed: e.speed,
            up: e.vy,
            turn: e.turn,
            rests: !by && e.speed < 0.4 && Math.abs(e.vy) < 0.4,
            dizzy: !!by && !!(f & 2),
            ridden: !!by,
          });
        }
        if (e.beast && by && by.v.ride === 'gallop') {
          // The rider leans into the curve with the horse.
          const lean = (by.ch.root.rotation.z = e.beast.lean);
          by.ch.root.position.set(
            at.p[0] - Math.sin(lean) * SADDLE * Math.cos(at.r),
            at.p[1] + SADDLE * Math.cos(lean) + e.beast.root.position.y * 1.4,
            at.p[2] + Math.sin(lean) * SADDLE * Math.sin(at.r),
          );
        }
      }
      // Whoever is a giant looks through the tops of trees, and past what giants wear.
      if (this.big > 1.2 || e.thin) {
        const thin = !!v.model && !v.solid && !e.dino && !e.faint && size[0] < 14 && this.blocks(at.p, v.to ? [0, size[1] * 2, size[2] * 3] : size);
        if (thin && v.to) e.g.visible = false;
        else if (thin && !e.thin) {
          e.thin = (e.creature?.meshes ?? e.meshes).map((m) => [m, m.userData.own ?? m.material]);
          for (const [m] of e.thin) {
            m.userData.own = null;
            m.material = material('veil');
          }
        } else if (!thin && e.thin) {
          for (const [m, own] of e.thin) {
            m.userData.own = null;
            if (m.userData.full) m.userData.full = own;
            else m.material = own;
          }
          e.thin = null;
        }
      }
      if (v.trail && e.g.visible && !document.hidden) {
        const mid = size[1] / 2;
        this.fx.trail([e.p[0], e.p[1] + mid, e.p[2]], [at.p[0], at.p[1] + mid, at.p[2]], v.trail, Math.min(0.34, Math.max(0.09, Math.min(...size) * 0.42)));
      }
      e.p = [...at.p];
      e.r = at.r;
      e.g.position.set(at.p[0], at.p[1] + (v.bob ? (Math.sin(now * 2.4 + e.phase) + 1) * v.bob * 0.5 : 0), at.p[2]);
      e.g.rotation.set(0, at.r, 0);
      if (lies) e.g.quaternion.copy(lies).multiply(this.quat.setFromAxisAngle(this.spot.set(0, 1, 0), v.r ?? 0));
      e.g.scale.setScalar(k);
      // What an animal carries in front of it is in its mouth. An animal is somebody hidden who has one on.
      if (e.beast instanceof Beast && e.beast.mouth) {
        e.beast.mouth.visible = false;
        if (v.to) mouths.set(v.to[0], e.beast.mouth);
      } else if (v.to && v.to[3] < -0.3 && size[0] < 0.6 && !e.beast) held.push(e);
      const rider = e.dragon && v.to && this.actors.get(String(v.to[0]));
      if (rider) {
        // In the saddle, however it leans, flaps or tumbles.
        const root = rider.ch.root;
        e.g.updateWorldMatrix(false, true);
        e.dragon!.saddle.getWorldQuaternion(root.quaternion);
        e.dragon!.saddle.getWorldPosition(root.position).add(this.spot.set(0, -HIP, 0).applyQuaternion(root.quaternion));
      }
      if (v.ribbon) {
        const color = v.color ?? '#ffffff';
        e.ribbon ??= new Ribbon(this.scene);
        e.ribbon.update(dt, now + e.phase, at.p, { ...v.ribbon, color, color2: v.color2 ?? color, shown: e.g.visible }, this.camera.position);
      } else if (e.ribbon) {
        e.ribbon.dispose();
        e.ribbon = null;
      }
      if (v.label) {
        if (!e.tag) this.scene.add((e.tag = new TextSprite()).sprite);
        const d = this.camera.position.distanceTo(e.g.position);
        const seen = e.g.visible && d < 55;
        e.tag.sprite.visible = seen;
        e.tag.set(v.label, 'label', '#fff6e0');
        e.tag.sprite.position.set(at.p[0], at.p[1] + size[1] * k + 0.12, at.p[2]);
        e.tag.fit(d);
        if (seen) signs.push({ tag: e.tag, d });
      } else if (e.tag) {
        e.tag.dispose();
        e.tag = null;
      }
    }
    this.thin(signs);
    for (const e of held) {
      const mouth = mouths.get(e.v.to![0]);
      if (!mouth) continue;
      mouth.visible = true;
      const size = e.v.size ?? e.size;
      const k = Math.min(1, mouth.size / Math.max(...size));
      e.g.scale.setScalar(k);
      mouth.getWorldPosition(e.g.position);
      e.g.position.y -= (size[1] * k) / 2;
    }
    // After all things have their place, because a rope goes from one to another, and a hole as well.
    for (const e of this.ents.values()) {
      const out = e.v.through === null || e.v.through === undefined ? null : this.ents.get(e.v.through);
      if (out && e.g.visible) {
        e.hole ??= new Hole(e.body);
        e.hole.set(e.v.size ?? e.size, e.v.shape === 'none', e.v.color ?? '#cccccc', out.body, out.v.size ?? out.size);
      } else if (e.hole) {
        e.hole.dispose();
        e.hole = null;
      }
      const { rope, color = '#ffffff', color2, hidden, mat = 'matte' } = e.v;
      if (!rope || hidden || !e.g.visible) {
        e.rope?.dispose();
        e.rope = null;
        continue;
      }
      e.rope ??= new Rope(this.scene);
      e.rope.mesh.castShadow = mat === 'matte' || mat === 'metal';
      const end = rope.to >= 0 ? this.ents.get(rope.to) : undefined;
      e.rope.update(dt, now, e.p, end?.p ?? null, { ...rope, color, color2: color2 ?? color }, material(mat));
    }
  }

  /** The tilt at the moment that is drawn, so that it fits to the place. */
  private tiltOf(e: Ent, dt: number): Vec3 {
    const l = e.tilts;
    while (l.length > 1 && l[1]!.k <= this.renderK) l.shift();
    const [a, b] = l;
    const steady = !!b && b.k - a!.k <= 1;
    e.even = Math.max(0, Math.min(1, e.even + (steady ? dt : -dt) * 6));
    if (!a || !b) return a?.t ?? e.v.tilt ?? [0, 0, 0];
    const t = Math.max(0, this.renderK - b.k + 1);
    return a.t.map((v, i) => v + angle(b.t[i]! - v) * t) as Vec3;
  }
  private swayed = (yaw: number, [front, side]: [number, number]) =>
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw).multiply(this.quat.setFromEuler(new THREE.Euler(front, 0, side)));

  /** Where signs would lie over each other, only the nearest is shown. */
  private thin(signs: { tag: TextSprite; d: number }[]) {
    const cam = this.camera;
    const high = Math.tan((cam.fov * Math.PI) / 360);
    const shown: number[][] = [];
    for (const { tag, d } of signs.sort((a, b) => a.d - b.d)) {
      const s = tag.sprite;
      const p = this.spot.copy(s.position).project(cam);
      if (p.z > 1) continue;
      const w = s.scale.x / 2 / (d * high * cam.aspect);
      const h = s.scale.y / 2 / (d * high);
      // One that was away needs a little more room to come back, so that nothing flickers.
      const room = tag.away ? 1.15 : 1;
      tag.away = shown.some(([x, y, a, b]) => Math.abs(x! - p.x) < (a! + w) * room && Math.abs(y! - p.y) < (b! + h) * room);
      if (tag.away) s.visible = false;
      else shown.push([p.x, p.y, w, h]);
    }
  }

  /** The actor that the camera follows: oneself, or somebody else after death. */
  private followed(own: Actor | undefined, now: number): Actor | undefined {
    // Who is hidden but has something fixed to them is that thing: a dog, or a ghost.
    const gone = !!own?.v.hidden && ![...this.ents.values()].some((e) => e.v.to?.[0] === Number(own.id) && !e.v.hidden);
    const dead = !own || !!((own.v.f ?? 1) & 4) || gone;
    if (!dead) {
      this.deadSince = 0;
      this.watching = null;
      return own;
    }
    if (!this.deadSince) this.deadSince = now;
    if (own && now - this.deadSince < 2.2) return own;
    const alive = [...this.actors.values()].filter((a) => !((a.v.f ?? 1) & 4) && !a.v.hidden && a !== own);
    const named = alive.filter((a) => a.v.name);
    const others = this.anonymous || (this.input.guest && !named.length) ? alive : named;
    if (!others.length) {
      if (this.watching) this.on.onFollow(null);
      this.watching = null;
      return own;
    }
    const i = others.findIndex((a) => a.id === this.watching);
    if (i < 0 || this.input.clicked()) {
      const next = others[(i + 1) % others.length]!;
      this.watching = next.id;
      this.on.onFollow(next.v.name ?? '');
    }
    return this.actors.get(this.watching!) ?? own;
  }

  /** Begins to build, or ends it. */
  building(on: ConstructorParameters<typeof Build>[0]['on'] | null): Build | null {
    this.build?.dispose();
    this.build = null;
    if (!on) return null;
    const [x, , z] = this.focus.toArray();
    const put = (id: number, v: EntView | null) => {
      const e = this.ents.get(id);
      if (e) this.dropEnt(e);
      this.ents.delete(id);
      if (v) this.snapshot({ t: 's', k: this.k, e: { [id]: v } });
    };
    this.build = new Build({ camera: this.camera, scene: this.scene, ents: this.ents, put, at: [x, 0, z], on });
    this.build.resize(this.size.w, this.size.h);
    return this.build;
  }
  /** The models that the game has made. */
  models = () => this.wv.models ?? {};
  /** So many of them stand there. */
  count = (model: string) => [...this.ents.values()].filter((e) => e.v.model === model).length;
  /** Where a thing of the match really stands, whatever a hand does with it. */
  stands(id: number): Pose | null {
    const e = this.ents.get(id);
    return e ? { id, pos: [...e.p], turn: degrees(e.v.r ?? e.r), size: [...(e.v.size ?? e.size)] } : null;
  }
  /** What stands inside of a thing and has a body but no picture. */
  inside(p: Pose): Pose[] {
    const [w, h, d] = p.size;
    const r = (p.turn * Math.PI) / 180;
    return [...this.ents.values()].flatMap((e) => {
      if (e.id === p.id || e.v.shape !== 'none' || e.v.model || !e.v.solid || e.v.hidden) return [];
      const [x, y, z] = e.p.map((v, i) => v - p.pos[i]!) as Vec3;
      const size = e.v.size ?? e.size;
      const [a, b] = [x * Math.cos(r) - z * Math.sin(r), x * Math.sin(r) + z * Math.cos(r)];
      const far = Math.abs(a) > w / 2 + 0.05 || Math.abs(b) > d / 2 + 0.05 || y < -0.3 || y > h;
      const big = Math.max(size[0], size[2]) > Math.max(w, d) * 1.15 || size[1] > h * 1.6 + 0.5;
      return far || big ? [] : [this.stands(e.id)!];
    });
  }
  /** What a thing of the match looks like. */
  thing = (id: number): EntView | null => this.ents.get(id)?.v ?? null;

  private look(dt: number, now: number, own: Actor | undefined) {
    if (this.build) {
      this.hold(null);
      if (this.anew && this.ents.size > 1) {
        this.anew = false;
        this.build.settled();
      }
      this.build.update(dt);
      const at = this.build.focused;
      this.focus.copy(at);
      this.sound.ear = { p: [at.x, at.y + 1, at.z], yaw: 0 };
      this.env.update(dt, at, this.camera, 60);
      this.renderer.toneMappingExposure = this.env.realm.exposure;
      return;
    }
    const f = this.followed(own, now);
    const cam = this.camera;
    const p: Vec3 = f ? f.p : [0, 1, 0];
    const jump = Math.hypot(p[0] - this.focus.x, p[2] - this.focus.z) > 6;
    const k = f === own && !jump ? 1 : jump ? 1 : 1 - Math.exp(-dt * 10);
    this.focus.x += (p[0] - this.focus.x) * k;
    this.focus.z += (p[2] - this.focus.z) * k;
    // Steps and small bumps should not shake the picture.
    this.focus.y += (p[1] - this.focus.y) * (jump ? 1 : 1 - Math.exp(-dt * 16));
    const c = { x: this.focus.x, y: this.focus.y, z: this.focus.z };
    // Behind whom one watches, until one looks around by oneself.
    if (this.input.guest && f && this.input.needsLock && now * 1000 - this.input.turned > 5000) {
      const k = 1 - Math.exp(-dt * 1.6);
      this.input.yaw += angle((f.v.r ?? 0) - this.input.yaw) * k;
      this.input.pitch += (-0.16 - this.input.pitch) * k;
    }
    const { pitch, glance } = this.input;
    const yaw = f === own && own ? this.yaw : this.input.yaw;
    const aside = Math.hypot(glance.yaw, glance.pitch) > 0.03;
    if (aside !== this.aside) this.on.onAside((this.aside = aside));
    // The weapon points to where one aims, and not to where one looks.
    this.hands.visible = !aside;
    this.hold(this.mode === 'first' && f && f === own && !this.shot?.at ? (own.v.weapon ?? null) : null);
    let wide = 24;
    let fov = 62;
    if (this.mode === 'top') {
      const h = this.wv.height ?? 15;
      cam.position.set(c.x, c.y + h, c.z + h * 0.52);
      cam.lookAt(c.x, c.y + 0.6, c.z - h * 0.03);
      wide = Math.max(22, h * 1.7);
      fov = 46;
    } else if (this.mode === 'side') {
      const h = this.wv.height ?? 11;
      cam.position.set(c.x, c.y + 2.6, c.z + h);
      cam.lookAt(c.x, c.y + 1.5, c.z);
      fov = 50;
    } else if (this.mode === 'first' && f === own) {
      cam.position.set(c.x, c.y + EYE + 0.1, c.z);
      cam.rotation.set(pitch + glance.pitch, yaw + glance.yaw, 0, 'YXZ');
      this.archer?.move(this.blows.draw ?? own?.v.draw ?? 0, dt, yaw, pitch, own?.speed ?? 0);
      // A drawn bow looks closer.
      fov = 74 - 16 * (this.archer?.bow.pull ?? 0);
    } else {
      // Behind a car or a helicopter it stays in the middle, and swings after the turns.
      const ride = f?.v.ride && f.v.ride !== 'glide' ? f.v.ride : null;
      const flies = ride === 'plane';
      // Whom one watches has no stick here.
      const [to, up] = flies && f !== own ? [f!.yaw, 0] : [yaw, pitch];
      this.trail = ride ? this.trail + angle(to - this.trail) * (1 - Math.exp(-dt * (flies ? 4.5 : steers(ride) ? 5 : 14))) : yaw;
      this.tip = flies ? this.tip + (up * 0.7 - this.tip) * (1 - Math.exp(-dt * 4)) : pitch;
      this.big += ((f?.v.scale ?? 1) - this.big) * (jump ? 1 : 1 - Math.exp(-dt * 2.5));
      const { big } = this;
      const [head, tilt] = [this.trail + glance.yaw, this.tip + glance.pitch];
      const ray = aimRay(c, head, tilt, 'third', ride, big);
      const { o } = ray;
      const d = steers(ride) ? lookDir(head, ROAD + glance.pitch) : ray.d;
      // The shoulder point may be inside a wall next to the character.
      const side: Vec3 = [o[0] - c.x, 0, o[2] - c.z];
      const sl = Math.hypot(side[0], side[2]) || 0.001;
      // A fence that nobody sees doesn't stop the camera.
      const fence = (id: number) => {
        const v = this.ents.get(id)?.v;
        return v?.shape === 'none' && !v.model && Math.min(v.size?.[0] ?? 1, v.size?.[2] ?? 1, flies ? (v.size?.[1] ?? 1) : 1) <= 0.5;
      };
      const wall = this.world.raycast([c.x, o[1], c.z], [side[0] / sl, 0, side[2] / sl], sl + 0.2, fence);
      const free = wall ? Math.max(0, wall.t - 0.2) / sl : 1;
      const s: Vec3 = [c.x + side[0] * free, o[1], c.z + side[2] * free];
      const far = Math.max(this.wv.height ?? CAMERA_BACK, ride ? RIDE[ride].back : 0) * (ride ? 1 : big);
      if (!ride) s[1] += Math.max(0, far - CAMERA_BACK * big) * 0.42;
      // The shadows reach as far as one sees.
      wide *= Math.max(1, big * 0.6);
      const hit = this.world.raycast(s, [-d[0], -d[1], -d[2]], far + 0.25, fence);
      const want = hit ? Math.max(0.5, hit.t - 0.25) : far;
      this.back += (want - this.back) * (want < this.back ? 1 : 1 - Math.exp(-dt * 6));
      cam.position.set(s[0] - d[0] * this.back, s[1] - d[1] * this.back, s[2] - d[2] * this.back);
      cam.rotation.set(Math.asin(d[1]), head, 0, 'YXZ');
      if (own && f === own) own.ch.root.visible &&= this.back > 0.9;
      if (own && this.input.buttons & BTN.sprint && own.speed > 5.5) fov = 67;
      if (flies) {
        wide = 58;
        fov = f === own && this.input.buttons & BTN.jump && this.char.tank > 0 ? 74 : 65;
        // The horizon leans only a little.
        if (this.graphics.shake !== 'off') cam.rotateZ(f!.roll * 0.11);
        // A bit down, so that the plane is above the bars.
        cam.rotateX(-0.08);
      }
    }
    if (this.above) {
      const all = [...this.actors.values()].filter((a) => !((a.v.f ?? 1) & 4) && !a.v.hidden);
      const [xs, zs] = [all.map((a) => a.p[0]), all.map((a) => a.p[2])];
      const [w, e, n, s] = all.length ? [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] : [-6, 6, -6, 6];
      const k = jump ? 1 : 1 - Math.exp(-dt * 1.5);
      const to: Vec3 = [(w + e) / 2, all.length ? Math.max(...all.map((a) => a.p[1])) : 0, (n + s) / 2];
      this.middle = this.middle.map((v, i) => v + (to[i]! - v) * k) as Vec3;
      this.high += (Math.min(60, 13 + Math.max((e - w) / Math.max(1, cam.aspect), s - n) * 0.95) - this.high) * k;
      const [x, y, z] = this.middle;
      cam.position.set(x, y + this.high, z + this.high * 0.7);
      cam.lookAt(x, y, z);
      wide = Math.max(24, this.high * 1.6);
      fov = 50;
    }
    if (this.shot?.at) {
      cam.position.set(...this.shot.at);
      cam.lookAt(...(this.shot.to ?? [c.x, c.y + 1, c.z]));
    }
    const lead = this.shot?.follow ? this.ents.get(this.shot.follow) : undefined;
    if (lead) {
      // One looks where one steers, and the thing comes after.
      const [to, tilt] = [yaw + glance.yaw, pitch + glance.pitch];
      const d = lookDir(to, tilt);
      const { back = 3, up = 0 } = this.shot!;
      if (this.lead.distanceTo(this.spot.set(...lead.p)) > 4) this.lead.copy(this.spot);
      else this.lead.lerp(this.spot, 1 - Math.exp(-dt * 22));
      const { x, y, z } = this.lead;
      cam.position.set(x - d[0] * back, Math.max(0.3, y + 0.35 + up - d[1] * back), z - d[2] * back);
      // Down to the thing, but a little over it, so that one sees where it goes.
      cam.rotation.set(Math.max(-1.5, tilt - Math.atan2(up, back) * 0.75), to, 0, 'YXZ');
    }
    this.clear(lead, own);
    if (this.shot?.fov) fov = Math.max(15, Math.min(110, this.shot.fov));
    // A fixed picture shows its whole width, also on a phone that is held upright.
    if (this.shot?.at && cam.aspect < 1.5) fov = Math.min(110, (Math.atan((Math.tan((fov * Math.PI) / 360) * 1.5) / cam.aspect) * 360) / Math.PI);
    // A closer picture turns slower, so aiming feels the same.
    this.input.zoom = this.mode === 'first' ? Math.min(1, cam.fov / 74) : 1;
    // The weapon keeps its size in the picture.
    this.hands.scale.setScalar(0.8 * Math.tan((cam.fov * Math.PI) / 360) * 1.33);
    if (Math.abs(cam.fov - fov) > 0.05) {
      cam.fov += (fov - cam.fov) * (1 - Math.exp(-dt * 7));
      cam.updateProjectionMatrix();
    }
    const calm = this.graphics.shake === 'off';
    const rock = calm ? 0 : (this.wv.rock ?? 0);
    if (rock) {
      cam.rotateZ(Math.sin(now * 0.8) * 0.055 * rock);
      cam.rotateX(Math.sin(now * 0.6 + 1) * 0.03 * rock);
    }
    if (this.shaking > 0.01 && !calm) {
      const s = Math.min(1, this.shaking) * 0.05;
      cam.rotateX(Math.sin(now * 71) * s);
      cam.rotateY(Math.sin(now * 57 + 2) * s);
      this.shaking *= Math.exp(-dt * 5);
    }
    cam.updateMatrixWorld();
    this.sound.ear = { p: [c.x, c.y + 1, c.z], yaw: this.mode === 'top' || this.mode === 'side' ? 0 : yaw + glance.yaw };
    this.input.aimFrom(cam, [c.x, c.y + 0.95, c.z]);
    let ship: THREE.Object3D | null = null;
    for (const e of this.ents.values()) if (e.v.model === 'ship' && !e.v.hidden) ship = e.meshes[0] ?? null;
    this.env.ship(ship);
    this.env.update(dt * (this.wv.pace ?? 1), this.focus, cam, wide);
    this.renderer.toneMappingExposure = this.env.realm.exposure;
  }

  private lead = new THREE.Vector3();
  private led = false;
  /** Nothing hides the thing that the camera follows, or the first part of its way: what stands there gets faint. */
  private clear(lead: Ent | undefined, own: Actor | undefined) {
    // Without one there is only something to do right after it: what was faint is as usual again.
    if (!lead && !this.led) return;
    this.led = !!lead;
    const cam = this.camera.position;
    const o: Vec3 = [cam.x, cam.y, cam.z];
    const to = lead ? [this.lead.x - cam.x, this.lead.y + 0.3 - cam.y, this.lead.z - cam.z] : [0, 0, 1];
    const far = Math.hypot(...to);
    const d = to.map((v) => v / far) as Vec3;
    const hides = (t: number | null) => !!lead && t !== null && t < far - 0.3;
    for (const e of this.ents.values()) {
      const tall = (e.v.size?.[1] ?? 0) > 0.9 && e !== lead && !e.v.hidden && !e.v.to && e.v.shape !== 'none';
      // A little more than its box, and all around for what turns, such as sails.
      const [w, h, l] = tall ? e.v.size! : [0, 0, 0];
      const turns = e.v.tilt && Math.abs(e.v.tilt[2]) > 5 ? h : 0;
      const box = tall && makeSolid(0, 'box', [e.p[0], e.p[1] - turns, e.p[2]], e.v.model ? [w + 0.5, h + turns, l + 0.5] : [w, h, l], e.r);
      // Also what is right in front of the camera.
      const now = box && (hides(raySolid(box, o, d)) || (!!lead && !!e.v.model && Math.hypot(e.p[0] - o[0], e.p[2] - o[2]) < 2.4));
      if (now !== e.faint) faint(e.body, (e.faint = now));
    }
    for (const a of this.actors.values()) {
      const { x, y, z } = a.ch.root.position;
      // Also beside the way that it is going to take.
      const [ax, az] = lead ? [x - this.lead.x, z - this.lead.z] : [0, 0];
      const ahead = -ax * Math.sin(this.yaw) - az * Math.cos(this.yaw);
      const off = Math.abs(ax * Math.cos(this.yaw) - az * Math.sin(this.yaw));
      const near = Math.hypot(x - o[0], z - o[2]) < 2.6;
      const now = a !== own && !!lead && (near || hides(rayCylinder(o, d, x, y, z, 0.55, 1.9)) || (ahead > -0.5 && ahead < 5 && off < 0.6));
      if (now !== a.faint) faint(a.ch.root, (a.faint = now));
    }
  }

  /** What drives, flies or slides, and is heard. Horses have hooves, and dragons have wings. */
  private engines(own: Actor | undefined): Running[] {
    const list: Running[] = [];
    const flap = new Set<number>();
    for (const [id, e] of this.ents) {
      if (e.dragon && e.v.to) flap.add(e.v.to[0]);
      if (typeof e.v.motor === 'number' && !e.v.hidden) list.push({ id: 'e' + id, kind: 'truck', p: e.p, speed: e.v.motor });
    }
    for (const [id, a] of this.actors) {
      const kind = a.v.ride;
      if (!kind || kind === 'glide' || kind === 'gallop' || a.v.hidden || flap.has(Number(id))) continue;
      const mine = a === own;
      list.push({ id: 'a' + id + kind, kind, p: mine ? null : a.p, speed: mine && !this.watching ? Math.hypot(this.char.vx, this.char.vz) : a.speed });
    }
    return list;
  }

  /** The eight brightest lamps near the camera become real lights. */
  private lamps(dt: number, now: number) {
    const near: { e: Ent; w: number }[] = [];
    for (const e of this.ents.values()) {
      const l = e.v.light;
      if (!l || e.v.hidden || l.power <= 0) continue;
      const d = Math.hypot(e.p[0] - this.focus.x, e.p[2] - this.focus.z);
      near.push({ e, w: (l.power + 4) / (1 + Math.max(0, d - l.range * 0.6) ** 2 * 0.05) });
    }
    near.sort((a, b) => b.w - a.w);
    const want = new Map(near.slice(0, LIGHTS).map((n) => [n.e.id, n.e]));
    const k = 1 - Math.exp(-dt * 9);
    for (const l of this.lights) {
      const e = want.get(l.userData.id as number);
      if (e) {
        want.delete(e.id);
        const v = e.v.light!;
        const s = e.v.size ?? e.size;
        l.position.set(e.p[0], e.p[1] + Math.min(s[1] * 0.85, 3), e.p[2]);
        l.color.set(v.color);
        l.distance = v.range * 1.5;
        const flicker = 1 + Math.sin(now * 11 + e.phase) * 0.05 + Math.sin(now * 17.3 + e.phase * 3) * 0.04;
        l.intensity += (v.power * 1.6 * flicker - l.intensity) * k;
        continue;
      }
      l.intensity -= l.intensity * k;
      if (l.intensity < 0.05) {
        l.intensity = 0;
        l.userData.id = -1;
      }
    }
    for (const e of want.values()) {
      const l = this.lights.find((x) => (x.userData.id ?? -1) === -1);
      if (l) l.userData.id = e.id;
    }
  }

  private shown = '';
  private prompt() {
    const e = this.me?.near ? this.ents.get(this.me.near) : null;
    if (!e || this.watching) {
      if (this.shown) this.on.onPrompt(null);
      this.shown = '';
      return;
    }
    const v = new THREE.Vector3(e.p[0], e.p[1] + Math.min(1.5, (e.v.size ?? e.size)[1] * 0.6), e.p[2]).project(this.camera);
    const text = e.v.use ?? (e.v.carry ? 'Pick up' : 'Use');
    const x = Math.round((v.x * 0.5 + 0.5) * this.size.w);
    const y = Math.round((-v.y * 0.5 + 0.5) * this.size.h);
    const key = text + x + ',' + y + this.me!.using;
    if (key === this.shown) return;
    this.shown = key;
    this.on.onPrompt({
      text,
      using: this.me!.using,
      at: v.z < 1 ? { x: Math.max(80, Math.min(this.size.w - 80, x)), y: Math.max(90, Math.min(this.size.h - 150, y)) } : null,
    });
  }

  // --- Size and quality ---

  resize(w: number, h: number) {
    this.size = { w, h };
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.build?.resize(w, h);
    this.apply();
  }

  setGraphics(g: Graphics) {
    this.graphics = { ...g };
    saveGraphics(this.graphics);
    mirrors(g.mirrors === 'on');
    holes(g.mirrors === 'on');
    this.scale = 1;
    this.slow = 0;
    this.env.shadows(g.shadows);
    for (const t of [this.composer.renderTarget1, this.composer.renderTarget2]) {
      const samples = g.smooth === 'on' ? 4 : 0;
      if (t.samples === samples) continue;
      t.samples = samples;
      t.dispose();
    }
    this.glow();
    if (this.size.w) this.apply();
  }

  private glow() {
    this.bloom.strength = this.env.realm.bloom * { off: 0, soft: 0.5, full: 1 }[this.graphics.glow];
    this.bloom.enabled = this.bloom.strength > 0;
    this.style.set(this.env.realm.style, this.graphics.style === 'on');
  }

  private apply() {
    const ratio = Math.min(2, devicePixelRatio) * { auto: this.scale, full: 1, less: 0.75, half: 0.5 }[this.graphics.sharp];
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.size.w, this.size.h, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(this.size.w, this.size.h);
  }

  private pace = new Pace();
  private good = 0;
  private patience = 10;
  private tried = false;
  private before = 0;
  private rest = 0;
  private counted = 0;
  private since = 0;
  /** Fewer pixels when frames take too long, more again when there is time. */
  private quality(real: number) {
    this.counted++;
    this.since += real;
    if (this.since < 1) return;
    this.fps = Math.round(this.counted / this.since);
    this.counted = this.since = 0;
    this.on.onStats({ fps: this.fps, ping: this.ping, calls: this.renderer.info.render.calls });
    if (document.hidden || this.graphics.sharp !== 'auto') return;
    this.rest = Math.max(0, this.rest - 1);
    // With a limit, fewer frames are no sign of a slow machine.
    const most = this.graphics.rate === 'off' ? 60 : Math.min(60, Number(this.graphics.rate));
    if (this.fps < most * 0.8 && this.scale > 0.45 && !this.rest) {
      this.good = 0;
      if (++this.slow < 2) return;
      this.slow = -4;
      if (this.before && this.fps < this.before * 1.05) {
        // The last step has not helped, so it isn't the pixels. Then they may as well be sharp.
        this.scale = Math.min(1, this.scale + 0.12);
        this.before = 0;
        this.rest = 120;
      } else {
        this.before = this.fps;
        this.scale = Math.max(0.45, this.scale - 0.12);
        // It was too much again: longer until the next try.
        if (this.tried) this.patience = Math.min(300, this.patience * 3);
        this.tried = false;
      }
      this.apply();
      return;
    }
    if (this.slow > 0) this.slow = 0;
    else if (this.slow < 0) this.slow++;
    else this.before = 0;
    this.good = this.fps >= most * 0.95 ? this.good + 1 : 0;
    if (this.scale < 1 && this.good >= this.patience) {
      this.good = 0;
      this.tried = true;
      this.scale = Math.min(1, this.scale + 0.12);
      this.apply();
    }
  }

  /** For tests and for the curious. */
  stats() {
    const r = this.renderer.info;
    return {
      fps: this.fps,
      scale: this.scale,
      calls: r.render.calls,
      triangles: r.render.triangles,
      geometries: r.memory.geometries,
      textures: r.memory.textures,
      things: this.ents.size,
      actors: this.actors.size,
      tick: this.k,
      slip: this.slip.length(),
      pos: [this.char.x, this.char.y, this.char.z],
    };
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    for (const a of this.actors.values()) this.dropActor(a);
    for (const e of this.ents.values()) this.dropEnt(e);
    this.sound.dispose();
    this.grey.clear();
    this.env.dispose();
    this.style.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  /** How one looks at the world. A game can change it at any time. */
  private setMode(mode: CameraMode) {
    this.mode = this.input.mode = mode;
    if (!this.input.needsLock) this.input.unlock();
    this.on.onMode(mode);
  }
}
