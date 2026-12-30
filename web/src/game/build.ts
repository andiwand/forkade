// Building by hand: a camera that flies free, pointing at things, and handles to move, turn, lift and size them. What comes out of it is
// told to whoever has opened it; the script and the match change somewhere else.
import * as THREE from 'three';
import type { EntView } from '../../../shared/protocol.ts';
import type { Vec3 } from '../../../shared/physics.ts';

/** What the view knows of a thing. */
export interface Bit {
  id: number;
  v: EntView;
  g: THREE.Group;
  body: THREE.Group;
  size: Vec3;
  p: Vec3;
  r: number;
}
export interface Pose {
  id: number;
  pos: Vec3;
  /** In degrees. */
  turn: number;
  size: Vec3;
}
interface Events {
  onPick(ids: number[]): void;
  /** Somebody has let go of what they moved. */
  onMove(list: Pose[]): void;
  onAdd(v: EntView, pos: Vec3, turn: number): void;
  onHold(on: boolean): void;
  /** What was built stands there now. */
  onSettled(): void;
}
type Handle = 'turn' | 'lift' | 'size';
type Drag =
  | { do: 'wait'; x: number; y: number; id: number | null; add: boolean }
  | { do: 'pan'; from: THREE.Vector3 }
  | { do: 'orbit'; x: number; y: number }
  | { do: 'pinch'; far: number; turn: number; x: number; y: number }
  | { do: 'move'; from: THREE.Vector3; start: Pose[]; stands: boolean }
  | { do: Handle; x: number; y: number; start: Pose[]; angle: number; from: number };

const DEG = 180 / Math.PI;
/** In degrees, without what gets lost on the way to the browser. */
export const degrees = (r: number) => {
  const d = mod(r * DEG, 360);
  return Math.abs(d - Math.round(d)) < 0.06 ? Math.round(d) % 360 : Math.round(d * 100) / 100;
};
const SUN = '#ffd23f';
const SKY = '#5fe0ff';
const DARK = '#1a1430';
/** The number of a thing that is not in the match yet. */
export const NEW = -1;
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const spot = new THREE.Vector3();
const plane = new THREE.Plane();
const UP = new THREE.Vector3(0, 1, 0);
const mod = (a: number, n: number) => ((a % n) + n) % n;

export const kindOf = (v: EntView) => v.model ?? v.shape ?? 'box';

const paint = (color: string, opacity = 1) =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false, toneMapped: false, fog: false });

/** Corners around a thing, always equally thick on the screen, with a dark edge, so that they show also on bright ground. */
class Frame {
  readonly mesh = new THREE.Group();
  private bars: THREE.InstancedMesh[];
  private at = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  constructor(color: string, opacity: number) {
    this.bars = [paint(DARK, opacity * 0.55), paint(color, opacity)].map((m, i) => {
      const bars = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), m, 24);
      bars.frustumCulled = false;
      bars.renderOrder = 997 + i;
      return bars;
    });
    this.mesh.add(...this.bars);
  }
  set(b: Pose, k: number) {
    const [w, h, d] = b.size.map((v) => v + k * 0.5) as Vec3;
    this.q.setFromAxisAngle(UP, b.turn / DEG);
    const thick = k * 0.21;
    let i = 0;
    for (const x of [-1, 1])
      for (const y of [0, 1])
        for (const z of [-1, 1])
          for (let axis = 0; axis < 3; axis++) {
            const long = Math.min([w, h, d][axis]! * 0.32, k * 3.4);
            const size: Vec3 = [thick, thick, thick];
            size[axis] = long;
            const p: Vec3 = [(x * w) / 2, y * h - k * 0.25, (z * d) / 2];
            p[axis] = p[axis]! - (axis === 1 ? (y ? 1 : -1) : axis ? z : x) * (long / 2 - thick / 2);
            spot
              .set(...p)
              .applyQuaternion(this.q)
              .add(new THREE.Vector3(...b.pos));
            for (const [j, bars] of this.bars.entries())
              bars.setMatrixAt(i, this.at.compose(spot, this.q, new THREE.Vector3(...size).addScalar(j ? 0 : k * 0.16)));
            i++;
          }
    for (const bars of this.bars) bars.instanceMatrix.needsUpdate = true;
  }
  dispose() {
    this.mesh.removeFromParent();
    for (const bars of this.bars) {
      bars.geometry.dispose();
      (bars.material as THREE.Material).dispose();
      bars.dispose();
    }
  }
}

export class Build {
  /** Moves in steps, and to the places of the neighbours. */
  snaps = true;
  picked: number[] = [];
  /** What is picked can not move. */
  stuck = false;
  /** What else goes along, shown but not picked. */
  also: number[] = [];
  private camera: THREE.PerspectiveCamera;
  private scene: THREE.Scene;
  private ents: Map<number, Bit>;
  private on: Events;
  private put: (id: number, v: EntView | null) => void;
  private size = { w: 1, h: 1 };
  // Where the camera looks, and where it is on its way to.
  private to = { at: new THREE.Vector3(), yaw: 0, pitch: 0.75, far: 24 };
  private now = { at: new THREE.Vector3(), yaw: 0, pitch: 0.75, far: 24 };
  private pointers = new Map<number, { x: number; y: number }>();
  private drag: Drag | null = null;
  private mouse: { x: number; y: number } | null = null;
  private hover: number | null = null;
  private keys = new Set<string>();
  private free = false;
  /** Things that are shown somewhere else than the match has them, until it has caught up. */
  private poses = new Map<number, Pose>();
  /** What comes next is new, and then it is picked. */
  awaits: { kind: string; pos: Vec3 }[] = [];
  /** Something goes away, and after that the things may have other numbers. */
  waits = false;
  /** What was picked in the last picture: a change of the script can give it another number. */
  private last: { id: number; kind: string; pos: Vec3 }[] = [];
  private holds: { v: EntView; turn: number } | null = null;
  private frames = new Map<string, Frame>();
  private tools = new THREE.Group();
  private ring: THREE.Mesh;
  private knob: THREE.Mesh;
  private arrow: THREE.Group;
  private cube: THREE.Mesh;
  private grid: THREE.LineSegments;
  private guides: [THREE.Mesh, THREE.Mesh];
  private lit: Handle | null = null;

  constructor(o: {
    camera: THREE.PerspectiveCamera;
    scene: THREE.Scene;
    ents: Map<number, Bit>;
    put: (id: number, v: EntView | null) => void;
    at: Vec3;
    on: Events;
  }) {
    this.camera = o.camera;
    this.scene = o.scene;
    this.ents = o.ents;
    this.put = o.put;
    this.on = o.on;
    // From where one looked before, up into the air.
    const look = o.camera.getWorldDirection(new THREE.Vector3());
    this.to.at.set(...o.at);
    this.to.yaw = Math.atan2(-look.x, -look.z);
    this.now = {
      at: this.to.at.clone(),
      yaw: this.to.yaw,
      pitch: Math.max(0.1, Math.asin(-look.y)),
      far: Math.max(3, o.camera.position.distanceTo(this.to.at)),
    };
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 72).rotateX(Math.PI / 2), paint(SUN, 0.75));
    this.knob = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), paint(SUN));
    this.arrow = new THREE.Group();
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.5, 20), paint(SKY));
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.4, 8), paint(SKY, 0.8));
    rod.position.y = -1.6;
    this.arrow.add(head, rod);
    this.cube = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.3, 1.3), paint('#ffffff'));
    // Each of them has a dark edge too.
    const edge = (m: THREE.Mesh, by: number) => {
      const back = new THREE.Mesh(m.geometry, paint(DARK, 0.45));
      back.scale.setScalar(by);
      back.renderOrder = 999;
      m.add(back);
    };
    this.tools.add(this.ring, this.knob, this.arrow, this.cube);
    this.tools.traverse((m) => (m.renderOrder = 1000));
    edge(this.knob, 1.25);
    edge(head, 1.3);
    edge(this.cube, 1.25);
    const under = new THREE.Mesh(new THREE.TorusGeometry(1, 0.024, 6, 72).rotateX(Math.PI / 2), paint(DARK, 0.4));
    under.renderOrder = 999;
    this.ring.add(under);
    this.grid = lines();
    const guide = () => new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), paint('#ff5d8f', 0.95));
    this.guides = [guide(), guide()];
    for (const g of this.guides) g.visible = false;
    this.scene.add(this.tools, this.grid, ...this.guides);
  }

  dispose() {
    this.hold(null);
    for (const f of this.frames.values()) f.dispose();
    for (const o of [this.tools, this.grid, ...this.guides]) {
      o.removeFromParent();
      o.traverse((m) => {
        if (!(m instanceof THREE.Mesh || m instanceof THREE.LineSegments)) return;
        (m.geometry as THREE.BufferGeometry).dispose();
        (m.material as THREE.Material).dispose();
      });
    }
  }

  // --- What is there ---

  /** The thing with its place as one sees it now. */
  private pose(e: Bit): Pose {
    return this.poses.get(e.id) ?? { id: e.id, pos: [...e.p], turn: degrees(e.v.r ?? e.r), size: [...(e.v.size ?? e.size)] };
  }
  poseOf(id: number): Pose | null {
    const e = this.ents.get(id);
    return e ? this.pose(e) : null;
  }
  /** Ground, floors and hills: one grabs the world there, and picks it only with two clicks. */
  private wide(e: Bit) {
    const [w, h, d] = e.v.size ?? e.size;
    return (w * d > 60 && h < 1.2) || Math.max(w, d) > 34;
  }
  private there = (e: Bit) => !e.v.hidden && e.g.visible && e.v.shape !== 'none' && (e.v.by ?? null) === null && !e.v.to && e.id !== NEW;
  private aim(x: number, y: number) {
    ndc.set((x / this.size.w) * 2 - 1, 1 - (y / this.size.h) * 2);
    ray.setFromCamera(ndc, this.camera);
  }
  /** What one points at. wide: also the ground. */
  private at(x: number, y: number, wide = false): number | null {
    this.aim(x, y);
    const box = new THREE.Box3();
    let best: { id: number; d: number } | null = null;
    for (const e of this.ents.values()) {
      if (!this.there(e)) continue;
      const { pos, size } = this.pose(e);
      const r = Math.hypot(size[0], size[2]) / 2 + 0.1;
      box.min.set(pos[0] - r, pos[1] - 0.1, pos[2] - r);
      box.max.set(pos[0] + r, pos[1] + size[1] + 0.1, pos[2] + r);
      if (!ray.ray.intersectBox(box, spot)) continue;
      const hit = ray.intersectObject(e.body, true)[0]?.distance;
      // Between the legs of a chair is still the chair.
      const d = hit ?? (Math.max(...size) < 3.5 ? spot.distanceTo(ray.ray.origin) + r * 1.5 : Infinity);
      if (d < (best?.d ?? Infinity)) best = { id: e.id, d };
    }
    const e = best && this.ents.get(best.id);
    return e && (wide || !this.wide(e)) ? e.id : null;
  }
  /** Where the line of sight meets this height. */
  private onto(x: number, y: number, high: number): THREE.Vector3 | null {
    this.aim(x, y);
    plane.set(UP, -high);
    const p = ray.ray.intersectPlane(plane, new THREE.Vector3());
    return p && p.distanceTo(this.camera.position) < 400 ? p : null;
  }
  /** How high the ground is there, or what stands on it. */
  private floor(x: number, z: number, high: number, not: number[]): number {
    let top = -Infinity;
    for (const e of this.ents.values()) {
      if (not.includes(e.id) || e.v.hidden || e.id === NEW || (!e.v.solid && !this.wide(e))) continue;
      const { pos, size, turn } = this.pose(e);
      const [dx, dz] = [x - pos[0], z - pos[2]];
      const [c, s] = [Math.cos(turn / DEG), Math.sin(turn / DEG)];
      if (Math.abs(dx * c - dz * s) > size[0] / 2 || Math.abs(dx * s + dz * c) > size[2] / 2) continue;
      const y = pos[1] + size[1];
      if (y > top && y < high + 1.6) top = y;
    }
    return top === -Infinity || (top < 0 && top > -0.6) ? 0 : top;
  }

  // --- What somebody does ---

  pick(ids: number[], tell = true) {
    this.picked = ids.filter((id) => this.ents.has(id));
    this.stuck = false;
    this.also = [];
    if (tell) this.on.onPick(this.picked);
  }
  /** Takes a new thing in the hand, or lets it go. */
  hold(v: EntView | null, turn = 0) {
    if (!v && !this.holds) return;
    this.holds = v && { v, turn };
    this.put(NEW, null);
    this.poses.delete(NEW);
    if (v) {
      this.pick([]);
      this.put(NEW, { ...v, p: [0, -500, 0], r: 0, solid: false });
      if (this.mouse) this.carry(this.mouse.x, this.mouse.y);
    }
    this.on.onHold(!!v);
  }
  private carry(x: number, y: number) {
    const e = this.ents.get(NEW);
    const h = this.holds;
    if (!e || !h) return;
    // On what one points at: a cup goes onto the table, and not below it.
    let p = this.onto(x, y, 0) ?? this.now.at.clone();
    const id = this.at(x, y, true);
    const hit = id === null ? undefined : ray.intersectObject(this.ents.get(id)!.body, true)[0];
    if (hit && hit.point.y > 0.05) p = hit.point;
    const [px, pz] = [this.step(p.x), this.step(p.z)];
    this.poses.set(NEW, { id: NEW, pos: [px, this.floor(px, pz, p.y + 0.1, []), pz], turn: h.turn, size: [...(e.v.size ?? e.size)] });
  }
  /** Puts down what is in the hand. */
  place(again = false) {
    const p = this.poses.get(NEW);
    if (!p || !this.holds) return;
    const { v, turn } = this.holds;
    this.awaits = [{ kind: kindOf(v), pos: p.pos }];
    this.on.onAdd(v, p.pos, turn);
    // It stays where it is until the match has it.
    if (!again) {
      this.holds = null;
      this.on.onHold(false);
    }
  }
  /** In the middle of what one sees: for who has no mouse to carry it there. */
  middle() {
    this.carry(this.size.w / 2, this.size.h * 0.45);
  }

  down(id: number, x: number, y: number, how: { button: number; shift: boolean; touch: boolean }) {
    this.pointers.set(id, { x, y });
    this.mouse = { x, y };
    if (this.pointers.size === 2) {
      // The second finger: whatever the first one has begun does not count.
      this.stop();
      const [a, b] = [...this.pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
      this.drag = { do: 'pinch', far: Math.hypot(a.x - b.x, a.y - b.y), turn: Math.atan2(b.y - a.y, b.x - a.x), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      return;
    }
    if (how.button > 0) return void (this.drag = { do: 'orbit', x, y });
    if (this.holds) {
      this.carry(x, y);
      return void (this.drag = null);
    }
    if (this.waits) return void (this.drag = { do: 'wait', x, y, id: null, add: false });
    const tool = this.tool(x, y, how.touch ? 30 : 20);
    if (tool) {
      const main = this.poseOf(this.picked[0]!)!;
      const c = this.flat(main.pos);
      this.drag = { do: tool, x, y, start: this.all(), angle: Math.atan2(y - c.y, x - c.x), from: this.lifted(x, y, main) };
      return;
    }
    this.drag = { do: 'wait', x, y, id: this.at(x, y), add: how.shift };
  }
  move(id: number, x: number, y: number) {
    const was = this.pointers.get(id);
    if (was) this.pointers.set(id, { x, y });
    this.mouse = { x, y };
    let d = this.drag;
    if (this.holds) return this.carry(x, y);
    if (!d) return;
    if (d.do === 'wait') {
      if (Math.hypot(x - d.x, y - d.y) < 5) return;
      // From here on it is no click. Something that is under the finger moves, and anything else moves the world.
      if (d.id !== null && !(this.stuck && this.picked.includes(d.id))) {
        if (!this.picked.includes(d.id)) this.pick([d.id]);
        const main = this.poseOf(d.id)!;
        const from = this.onto(d.x, d.y, main.pos[1]);
        if (from) {
          // The one under the finger leads.
          const lead = d.id;
          this.picked = [lead, ...this.picked.filter((x) => x !== lead)];
          const stands = Math.abs(this.floor(main.pos[0], main.pos[2], main.pos[1], this.picked) - main.pos[1]) < 0.06;
          this.drag = d = { do: 'move', from, start: this.all(), stands };
        }
      }
      if (d.do === 'wait') {
        const from = this.onto(d.x, d.y, this.now.at.y);
        this.drag = d = from ? { do: 'pan', from } : { do: 'orbit', x, y };
      }
    }
    if (d.do === 'pan') {
      const p = this.onto(x, y, this.now.at.y);
      if (!p) return;
      this.to.at.add(d.from).sub(p);
      // It sticks to the finger, so there is nothing to follow slowly.
      this.now.at.copy(this.to.at);
      this.aimCamera();
    } else if (d.do === 'orbit') {
      this.to.yaw -= (x - d.x) * 0.0055;
      this.to.pitch += (y - d.y) * 0.0045;
      [d.x, d.y] = [x, y];
    } else if (d.do === 'pinch') {
      const [a, b] = [...this.pointers.values()];
      if (!a || !b) return;
      const [far, turn, mx, my] = [Math.hypot(a.x - b.x, a.y - b.y), Math.atan2(b.y - a.y, b.x - a.x), (a.x + b.x) / 2, (a.y + b.y) / 2];
      this.to.far *= d.far / Math.max(20, far);
      this.to.yaw += Math.atan2(Math.sin(turn - d.turn), Math.cos(turn - d.turn));
      const [p, q] = [this.onto(d.x, d.y, this.now.at.y), this.onto(mx, my, this.now.at.y)];
      if (p && q) this.to.at.add(p).sub(q);
      Object.assign(d, { far, turn, x: mx, y: my });
      Object.assign(this.now, { yaw: this.to.yaw, far: this.to.far });
      this.now.at.copy(this.to.at);
      this.aimCamera();
    } else if (d.do === 'move') this.shift(d, x, y);
    else this.handle(d as Extract<Drag, { do: Handle }>, x, y);
  }
  up(id: number, x: number, y: number, how: { shift: boolean; touch: boolean }) {
    this.pointers.delete(id);
    const d = this.drag;
    this.drag = null;
    if (how.touch) this.mouse = null;
    if (this.holds) {
      if (d === null) this.place(how.shift);
      return;
    }
    if (d?.do === 'pinch') return;
    if (d?.do === 'wait') {
      if (d.id === null) return this.pick([]);
      if (d.add) this.pick(this.picked.includes(d.id) ? this.picked.filter((x) => x !== d.id) : [...this.picked, d.id]);
      else this.pick([d.id]);
    } else if (d && 'start' in d) this.done(d.start);
  }
  /** Also the ground and whole floors can be picked. */
  twice(x: number, y: number) {
    const id = this.at(x, y, true);
    if (id !== null) this.pick([id]);
  }
  wheel(x: number, y: number, by: number) {
    const k = Math.exp(Math.max(-60, Math.min(60, by)) * 0.0045);
    const far = Math.max(2.5, Math.min(140, this.to.far * k));
    // What is under the mouse stays there.
    const p = this.onto(x, y, this.to.at.y);
    if (p && p.distanceTo(this.to.at) < this.to.far * 3) this.to.at.lerp(p, 1 - far / this.to.far);
    this.to.far = far;
  }
  leave() {
    if (!this.drag) this.mouse = null;
  }
  key(code: string, down: boolean, free: boolean) {
    this.free = free;
    if (down) this.keys.add(code);
    else this.keys.delete(code);
  }
  release() {
    this.keys.clear();
    this.pointers.clear();
    this.stop();
  }
  get drags(): boolean {
    return !!this.drag && 'start' in this.drag;
  }
  /** Everything back to where it was when somebody took it. */
  stop() {
    const d = this.drag;
    this.drag = null;
    this.guides.forEach((g) => (g.visible = false));
    if (d && 'start' in d) for (const p of d.start) this.poses.delete(p.id);
  }
  /** Turns what is picked, or what is in the hand. */
  turn(by: number) {
    if (this.holds) {
      this.holds.turn = mod(this.holds.turn + by, 360);
      const p = this.poses.get(NEW);
      if (p) p.turn = this.holds.turn;
      return;
    }
    const start = this.all();
    if (!start.length) return;
    this.around(start, by);
    this.done(start);
  }
  /** A little to one side, as one sees it. */
  nudge(x: number, z: number, y = 0) {
    const start = this.all();
    if (!start.length) return;
    const by = this.snaps ? 0.25 : 0.05;
    const quarter = (Math.round(this.now.yaw / (Math.PI / 2)) * Math.PI) / 2;
    const [c, s] = [Math.round(Math.cos(quarter)), Math.round(Math.sin(quarter))];
    for (const p of start) this.poses.set(p.id, { ...p, pos: [p.pos[0] + (x * c + z * s) * by, p.pos[1] + y * by, p.pos[2] + (z * c - x * s) * by] });
    this.done(start);
  }
  /** The camera goes to what is picked, or to the middle of the world. */
  focus() {
    const p = this.picked.map((id) => this.poseOf(id)).find(Boolean);
    this.to.at.set(...(p?.pos ?? ([0, 0, 0] as Vec3)));
    this.to.far = p ? Math.max(6, Math.hypot(...p.size) * 3) : 40;
  }

  private all = (): Pose[] => this.picked.flatMap((id) => this.poseOf(id) ?? []);
  private step = (v: number, by = 0.25) => (this.snaps !== this.free ? Math.round(v / by) * by : Math.round(v * 100) / 100);
  private done(start: Pose[]) {
    this.guides.forEach((g) => (g.visible = false));
    const list = start.flatMap((s) => {
      const p = this.poses.get(s.id);
      const same =
        !p ||
        (Math.hypot(p.pos[0] - s.pos[0], p.pos[1] - s.pos[1], p.pos[2] - s.pos[2]) < 0.006 &&
          Math.abs(p.turn - s.turn) < 0.1 &&
          Math.abs(p.size[1] - s.size[1]) < 0.006);
      if (same) this.poses.delete(s.id);
      return same ? [] : [p];
    });
    if (list.length) this.on.onMove(list);
  }

  private shift(d: Extract<Drag, { do: 'move' }>, x: number, y: number) {
    const main = d.start[0]!;
    const p = this.onto(x, y, main.pos[1]);
    if (!p) return;
    let [nx, nz] = [this.step(main.pos[0] + p.x - d.from.x), this.step(main.pos[2] + p.z - d.from.z)];
    this.guides.forEach((g) => (g.visible = false));
    if (this.snaps !== this.free) {
      // In one line with a neighbour is what one mostly wants.
      const [wx, wz] = [main.pos[0] + p.x - d.from.x, main.pos[2] + p.z - d.from.z];
      const near = [...this.ents.values()]
        .filter((e) => this.there(e) && !this.wide(e) && !this.picked.includes(e.id))
        .map((e) => this.pose(e).pos)
        .filter((q) => Math.hypot(q[0] - wx, q[2] - wz) < 16)
        .sort((a, b) => Math.hypot(a[0] - wx, a[2] - wz) - Math.hypot(b[0] - wx, b[2] - wz));
      const gap = Math.max(0.12, this.now.far * 0.008);
      const [sx, sz] = [near.find((q) => Math.abs(q[0] - wx) < gap), near.find((q) => Math.abs(q[2] - wz) < gap)];
      if (sx) nx = Math.round(sx[0] * 100) / 100;
      if (sz) nz = Math.round(sz[2] * 100) / 100;
      const high = main.pos[1] + 0.06;
      const thick = this.now.far * 0.0022;
      for (const [i, q] of [sx, sz].entries()) {
        const g = this.guides[i]!;
        if (!q) continue;
        g.visible = true;
        g.position.set((nx + q[0]) / 2, high, (nz + q[2]) / 2);
        g.scale.set(i ? Math.abs(nx - q[0]) + 0.6 : thick, thick, i ? thick : Math.abs(nz - q[2]) + 0.6);
      }
    }
    const ny = d.stands ? this.floor(nx, nz, main.pos[1], this.picked) : main.pos[1];
    const by: Vec3 = [nx - main.pos[0], ny - main.pos[1], nz - main.pos[2]];
    for (const s of d.start) this.poses.set(s.id, { ...s, pos: s.pos.map((v, i) => Math.round((v + by[i]!) * 100) / 100) as Vec3 });
  }
  private around(start: Pose[], by: number) {
    const [cx, , cz] = start[0]!.pos;
    const [c, s] = [Math.cos(by / DEG), Math.sin(by / DEG)];
    for (const p of start) {
      const [dx, dz] = [p.pos[0] - cx, p.pos[2] - cz];
      const pos: Vec3 = [Math.round((cx + dx * c + dz * s) * 100) / 100, p.pos[1], Math.round((cz + dz * c - dx * s) * 100) / 100];
      this.poses.set(p.id, { ...p, pos, turn: Math.round(mod(p.turn + by, 360) * 10) / 10 });
    }
  }
  private handle(d: Extract<Drag, { do: Handle }>, x: number, y: number) {
    const main = d.start[0]!;
    if (d.do === 'turn') {
      const c = this.flat(main.pos);
      const by = -(Math.atan2(y - c.y, x - c.x) - d.angle) * DEG;
      const goal = main.turn + by;
      this.around(d.start, (this.snaps !== this.free ? Math.round(goal / 15) * 15 : Math.round(goal)) - main.turn);
    } else if (d.do === 'lift') {
      const by = this.step(main.pos[1] + this.lifted(x, y, main) - d.from) - main.pos[1];
      for (const p of d.start) this.poses.set(p.id, { ...p, pos: [p.pos[0], Math.round((p.pos[1] + by) * 100) / 100, p.pos[2]] });
    } else {
      const c = this.flat(main.pos);
      const k = Math.max(0.1, Math.min(10, Math.hypot(x - c.x, y - c.y) / Math.max(12, Math.hypot(d.x - c.x, d.y - c.y))));
      const by = this.snaps !== this.free ? Math.max(0.1, Math.round(k * 10) / 10) : k;
      const [cx, cy, cz] = main.pos;
      for (const p of d.start) {
        const pos: Vec3 = [cx + (p.pos[0] - cx) * by, cy + (p.pos[1] - cy) * by, cz + (p.pos[2] - cz) * by];
        this.poses.set(p.id, {
          ...p,
          pos: pos.map((v) => Math.round(v * 100) / 100) as Vec3,
          size: p.size.map((v) => Math.max(0.05, Math.round(v * by * 100) / 100)) as Vec3,
        });
      }
    }
  }
  /** How high the mouse is, right above or below the thing. */
  private lifted(x: number, y: number, p: Pose): number {
    this.aim(x, y);
    const look = this.camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
    plane.setFromNormalAndCoplanarPoint(look, new THREE.Vector3(...p.pos));
    return ray.ray.intersectPlane(plane, spot)?.y ?? p.pos[1];
  }
  private flat(p: THREE.Vector3 | Vec3) {
    const v = (Array.isArray(p) ? spot.set(...p) : spot.copy(p)).project(this.camera);
    return { x: ((v.x + 1) / 2) * this.size.w, y: ((1 - v.y) / 2) * this.size.h, z: v.z };
  }
  private tool(x: number, y: number, near: number): Handle | null {
    if (!this.tools.visible) return null;
    let best: { name: Handle; d: number } | null = null;
    for (const [name, m] of [
      ['turn', this.knob],
      ['lift', this.arrow],
      ['size', this.cube],
    ] as const) {
      const s = this.flat(m.getWorldPosition(new THREE.Vector3()));
      const d = Math.hypot(s.x - x, s.y - y);
      if (s.z < 1 && d < near && (!best || d < best.d)) best = { name, d };
    }
    return best?.name ?? null;
  }

  // --- The match ---

  /** It has begun anew, with what was built. */
  opened() {
    this.poses.clear();
    if (this.holds) {
      const { v, turn } = this.holds;
      this.put(NEW, { ...v, p: [0, -500, 0], r: 0, solid: false });
      this.holds = { v, turn };
      if (this.mouse) this.carry(this.mouse.x, this.mouse.y);
    }
  }
  /** Everything is there again. */
  settled() {
    if (this.awaits.length) {
      const all = [...this.ents.values()].filter((e) => e.id !== NEW);
      const news = this.awaits.flatMap(
        (a) => all.filter((e) => kindOf(e.v) === a.kind && Math.hypot(...e.p.map((v, i) => v - a.pos[i]!)) < 0.1).at(-1)?.id ?? [],
      );
      this.awaits = [];
      if (!this.holds) this.pick(news);
    } else {
      const all = [...this.ents.values()].filter((e) => e.id !== NEW);
      const left = this.last.flatMap(({ id, kind, pos }) => {
        const alike = all.filter((e) => kindOf(e.v) === kind);
        const there = alike.filter((e) => Math.hypot(...e.p.map((v, i) => v - pos[i]!)) < 0.02);
        // At its place, or it is the one that has gone back to where it was.
        return (there.find((e) => e.id === id) ?? there[0] ?? alike.find((e) => e.id === id))?.id ?? [];
      });
      if (String(left) !== String(this.picked)) this.pick(left);
    }
    this.waits = false;
    this.on.onSettled();
  }
  /** It did not work out: all goes back. */
  undone() {
    this.poses.clear();
    this.waits = false;
    this.awaits = [];
    this.put(NEW, null);
  }

  // --- Each picture ---

  get focused(): THREE.Vector3 {
    return this.now.at;
  }
  resize(w: number, h: number) {
    this.size = { w, h };
  }
  private aimCamera() {
    const { at, yaw, pitch, far } = this.now;
    const c = this.camera;
    c.position.set(at.x + Math.sin(yaw) * Math.cos(pitch) * far, Math.max(at.y + Math.sin(pitch) * far, 0.3), at.z + Math.cos(yaw) * Math.cos(pitch) * far);
    c.lookAt(at);
    c.updateMatrixWorld();
  }
  update(dt: number) {
    const { to, now } = this;
    const on = (...codes: string[]) => (codes.some((c) => this.keys.has(c)) ? 1 : 0);
    const [ax, az] = [on('KeyD') - on('KeyA'), on('KeyS') - on('KeyW')];
    const speed = dt * (6 + to.far * 0.9);
    to.at.x += (ax * Math.cos(to.yaw) + az * Math.sin(to.yaw)) * speed;
    to.at.z += (az * Math.cos(to.yaw) - ax * Math.sin(to.yaw)) * speed;
    to.pitch = Math.max(0.06, Math.min(1.5, to.pitch));
    to.far = Math.max(2.5, Math.min(140, to.far));
    for (const k of ['x', 'z'] as const) to.at[k] = Math.max(-300, Math.min(300, to.at[k]));
    const k = 1 - Math.exp(-dt * 14);
    now.at.lerp(to.at, k);
    now.yaw += (to.yaw - now.yaw) * k;
    now.pitch += (to.pitch - now.pitch) * k;
    now.far += (to.far - now.far) * k;
    if (this.camera.fov !== 50) {
      this.camera.fov = 50;
      this.camera.updateProjectionMatrix();
    }
    this.aimCamera();

    // A roof between the camera and the room below it is in the way.
    for (const e of this.ents.values()) {
      const [w, , d] = e.v.size ?? e.size;
      if (w * d > 14 && e.p[1] > now.at.y + 2 && e.p[1] < this.camera.position.y && !this.picked.includes(e.id)) e.g.visible = false;
    }
    for (const [id, p] of this.poses) {
      const e = this.ents.get(id);
      if (!e) continue;
      e.g.visible = true;
      e.g.position.set(...p.pos);
      e.g.rotation.set(0, p.turn / DEG, 0);
      const was = e.v.size ?? e.size;
      e.g.scale.set(p.size[0] / was[0], p.size[1] / was[1], p.size[2] / was[2]);
    }
    if (this.picked.every((id) => this.ents.has(id))) this.last = this.all().map((p) => ({ id: p.id, kind: kindOf(this.ents.get(p.id)!.v), pos: p.pos }));
    const busy = !!this.drag && this.drag.do !== 'wait';
    this.hover = this.mouse && !busy && !this.holds ? this.at(this.mouse.x, this.mouse.y) : null;
    this.lit =
      this.drag && ['turn', 'lift', 'size'].includes(this.drag.do)
        ? (this.drag.do as Handle)
        : this.mouse && !busy
          ? this.tool(this.mouse.x, this.mouse.y, 20)
          : null;

    // Around what is picked, what goes along, and what one points at.
    const wanted = new Map<string, [Pose, string, number]>();
    const frame = (id: number, color: string, opacity: number) => {
      const p = this.poseOf(id);
      if (p) wanted.set(color + id, [p, color, opacity]);
    };
    for (const id of this.picked) frame(id, SUN, 1);
    for (const id of this.also.slice(0, 80)) if (!this.picked.includes(id)) frame(id, SKY, 0.8);
    if (this.hover !== null && !this.picked.includes(this.hover) && !this.lit) frame(this.hover, '#ffffff', 0.75);
    if (this.holds) frame(NEW, SUN, 1);
    for (const [key, f] of this.frames)
      if (!wanted.has(key)) {
        f.dispose();
        this.frames.delete(key);
      }
    for (const [key, [p, color, opacity]] of wanted) {
      let f = this.frames.get(key);
      if (!f) {
        this.frames.set(key, (f = new Frame(color, opacity)));
        this.scene.add(f.mesh);
      }
      f.set(p, this.camera.position.distanceTo(spot.set(...p.pos)) * 0.012);
    }

    const main = this.holds ? null : this.all()[0];
    this.tools.visible = !!main && !this.stuck && !(this.drag?.do === 'move');
    if (main) {
      const s = this.camera.position.distanceTo(spot.set(...main.pos)) * 0.0135;
      const r = Math.max(Math.hypot(main.size[0], main.size[2]) / 2 + s * 1.5, s * 5);
      this.ring.position.set(main.pos[0], main.pos[1] + 0.05, main.pos[2]);
      this.ring.scale.set(r, Math.min(3, r), r);
      // The knob shows where the front is, and the size is on the other side.
      const front = main.turn / DEG;
      this.knob.position.set(main.pos[0] + Math.sin(front) * r, main.pos[1] + 0.05, main.pos[2] + Math.cos(front) * r);
      this.arrow.position.set(main.pos[0], main.pos[1] + main.size[1] + s * 5, main.pos[2]);
      const side = this.now.yaw + Math.PI / 2;
      this.cube.position.set(main.pos[0] + Math.sin(side) * r * 0.8, main.pos[1] + main.size[1] + s, main.pos[2] + Math.cos(side) * r * 0.8);
      this.cube.rotation.y = front;
      for (const [name, m] of [
        ['turn', this.knob],
        ['lift', this.arrow],
        ['size', this.cube],
      ] as const)
        m.scale.setScalar(s * (this.lit === name ? 1.35 : 1));
    }
    const moving = this.drag?.do === 'move' || !!this.holds;
    const near = this.holds ? this.poses.get(NEW) : main;
    this.grid.visible = moving && !!near && this.snaps !== this.free;
    if (this.grid.visible) this.grid.position.set(Math.round(near!.pos[0]), near!.pos[1] + 0.04, Math.round(near!.pos[2]));
  }
  /** What the mouse looks like. */
  get cursor(): string {
    if (this.holds) return 'copy';
    if (this.drag && this.drag.do !== 'wait') return 'grabbing';
    return this.lit ? 'grab' : this.hover !== null ? (this.picked.includes(this.hover) ? (this.stuck ? 'not-allowed' : 'move') : 'pointer') : 'default';
  }
}

/** A grid of metres that fades out to all sides. */
function lines(): THREE.LineSegments {
  const [at, colour]: [number[], number[]] = [[], []];
  const R = 9;
  const c = new THREE.Color('#ffffff');
  const dot = (x: number, z: number) => {
    at.push(x, 0, z);
    colour.push(c.r, c.g, c.b, Math.max(0, 1 - Math.hypot(x, z) / R) * 0.5);
  };
  for (let i = -R; i <= R; i++)
    for (let j = -R; j < R; j++) {
      dot(i, j);
      dot(i, j + 1);
      dot(j, i);
      dot(j + 1, i);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 4));
  const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, fog: false }));
  l.visible = false;
  return l;
}
