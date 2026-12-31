// The movement and collision code that the server and the browser share. The browser runs the same
// steps for its own character, so walking feels immediate, and the server stays in charge.
//
// Every position is the middle of the bottom of a thing: y = 0 stands on the ground.

export type Vec3 = [number, number, number];

/** Steps of a character per second. The world itself ticks at TICK_HZ. */
const STEP_HZ = 60;
export const TICK_HZ = 30;
export const STEP = 1 / STEP_HZ;
export const TICK = 1 / TICK_HZ;
export const STEP_UP = 0.45;
export const RADIUS = 0.35;
export const HEIGHT = 1.6;
export const EYE = 1.35;

export interface Solid {
  id: number;
  kind: 'box' | 'cyl';
  x: number;
  y: number;
  z: number;
  /** Half width and half depth; a cylinder has its radius in hx. */
  hx: number;
  hz: number;
  h: number;
  cos: number;
  sin: number;
  /** Only its top counts: one jumps up through it and lands on it. */
  top?: boolean;
  /** How fast it moves and turns right now. Whoever leaves it takes this along. */
  vx?: number;
  vz?: number;
  w?: number;
}

export function makeSolid(id: number, kind: 'box' | 'cyl', pos: readonly number[], size: readonly number[], yaw: number, top = false): Solid {
  return {
    id,
    kind,
    x: pos[0]!,
    y: pos[1]!,
    z: pos[2]!,
    hx: size[0]! / 2,
    hz: size[2]! / 2,
    h: size[1]!,
    cos: Math.cos(yaw),
    sin: Math.sin(yaw),
    top,
  };
}

/** Remembers how a solid has moved in dt seconds. */
export function moving(was: Solid, now: Solid, dt: number) {
  now.vx = (now.x - was.x) / dt;
  now.vz = (now.z - was.z) / dt;
  now.w = turned(was, now) / dt;
}
const turned = (was: Solid, now: Solid) => Math.atan2(now.sin * was.cos - now.cos * was.sin, now.cos * was.cos + now.sin * was.sin);

/** The speed of a solid at one point: away from its middle a turning one is faster. */
export function speedAt(s: Solid | undefined, x: number, z: number): [number, number] {
  if (!s) return [0, 0];
  const w = s.w ?? 0;
  return [(s.vx ?? 0) + w * (z - s.z), (s.vz ?? 0) - w * (x - s.x)];
}

const CELL = 4;
const key = (cx: number, cz: number) => (cx + 2048) * 4096 + (cz + 2048);

/** The solids, in a grid so that a step looks only at what is near. */
export class SolidWorld {
  solids = new Map<number, Solid>();
  private cells = new Map<number, Set<Solid>>();
  private where = new Map<number, number[]>();
  /** Very large solids are looked at everywhere, and not written into thousands of cells. */
  private wide = new Set<Solid>();
  /** Height of the endless ground, or null for none. */
  ground: number | null = 0;
  /** Called with every solid that comes or goes; without one when all of them go. */
  onChange: ((s?: Solid) => void) | null = null;

  set(s: Solid) {
    this.remove(s.id);
    this.solids.set(s.id, s);
    const ex = s.kind === 'cyl' ? s.hx : Math.abs(s.hx * s.cos) + Math.abs(s.hz * s.sin);
    const ez = s.kind === 'cyl' ? s.hx : Math.abs(s.hx * s.sin) + Math.abs(s.hz * s.cos);
    this.onChange?.(s);
    if ((ex * ez * 4) / CELL ** 2 > 2000) {
      this.wide.add(s);
      return;
    }
    const keys: number[] = [];
    for (let cx = Math.floor((s.x - ex) / CELL); cx <= Math.floor((s.x + ex) / CELL); cx++)
      for (let cz = Math.floor((s.z - ez) / CELL); cz <= Math.floor((s.z + ez) / CELL); cz++) {
        const k = key(cx, cz);
        let set = this.cells.get(k);
        if (!set) this.cells.set(k, (set = new Set()));
        set.add(s);
        keys.push(k);
      }
    this.where.set(s.id, keys);
  }

  remove(id: number) {
    const s = this.solids.get(id);
    if (!s) return;
    for (const k of this.where.get(id) ?? []) this.cells.get(k)?.delete(s);
    this.where.delete(id);
    this.wide.delete(s);
    this.solids.delete(id);
    this.onChange?.(s);
  }

  clear() {
    this.solids.clear();
    this.cells.clear();
    this.wide.clear();
    this.where.clear();
    this.onChange?.();
  }

  near(x: number, z: number, r: number): Solid[] {
    const x0 = Math.floor((x - r) / CELL);
    const x1 = Math.floor((x + r) / CELL);
    const z0 = Math.floor((z - r) / CELL);
    const z1 = Math.floor((z + r) / CELL);
    if (x0 === x1 && z0 === z1) return [...this.wide, ...(this.cells.get(key(x0, z0)) ?? [])];
    const out = new Set<Solid>(this.wide);
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) for (const s of this.cells.get(key(cx, cz)) ?? []) out.add(s);
    return [...out];
  }

  /** Height of the highest top under a point that is not above maxY, or null. */
  floorAt(x: number, z: number, maxY: number, r = 0, not = 0): number | null {
    let best = this.ground !== null && this.ground <= maxY ? this.ground : null;
    for (const s of this.near(x, z, r)) {
      const top = s.y + s.h;
      if (s.id !== not && top <= maxY && (best === null || top > best) && overlaps(s, x, z, r)) best = top;
    }
    return best;
  }

  /** First solid on a ray (dir has length 1). */
  raycast(o: Vec3, d: Vec3, max: number, skip?: (id: number) => boolean): { id: number; t: number } | null {
    let best: { id: number; t: number } | null = null;
    if (this.ground !== null && d[1] < 0) {
      const t = (this.ground - o[1]) / d[1];
      if (t >= 0 && t <= max) best = { id: 0, t };
    }
    // Walk along the ray by cells; the solids of each cell once. A step is half a cell, and it may go through a corner between two:
    // then a cell is at most 0.71 m away.
    const seen = new Set<Solid>();
    const flat = Math.hypot(d[0], d[2]);
    const steps = Math.max(1, Math.ceil((max * flat) / (CELL / 2)));
    for (let i = 0; i <= steps; i++) {
      const t0 = (max * i) / steps;
      if (best && t0 - CELL > best.t) break;
      for (const s of this.near(o[0] + d[0] * t0, o[2] + d[2] * t0, 0.75)) {
        if (seen.has(s)) continue;
        seen.add(s);
        if (skip?.(s.id)) continue;
        const t = raySolid(s, o, d);
        if (t !== null && t <= max && (!best || t < best.t)) best = { id: s.id, t };
      }
    }
    return best;
  }
}

export function overlaps(s: Solid, x: number, z: number, r: number): boolean {
  const dx = x - s.x;
  const dz = z - s.z;
  if (s.kind === 'cyl') return dx * dx + dz * dz < (s.hx + r) ** 2;
  const lx = Math.abs(dx * s.cos - dz * s.sin);
  const lz = Math.abs(dx * s.sin + dz * s.cos);
  const ox = Math.max(0, lx - s.hx);
  const oz = Math.max(0, lz - s.hz);
  return r === 0 ? ox === 0 && oz === 0 : ox * ox + oz * oz < r * r;
}

/** How deep a box is inside a solid, and the shortest way out: [x, z, depth]. Seen from above. */
function inside(b: Solid, s: Solid): [number, number, number] | null {
  const dx = b.x - s.x;
  const dz = b.z - s.z;
  // Along the sides of a box: x to its right, z behind it.
  const sides = (o: Solid): [number, number][] => [
    [o.cos, -o.sin],
    [o.sin, o.cos],
  ];
  const [bx, bz] = sides(b) as [[number, number], [number, number]];
  const axes = [bx, bz];
  if (s.kind === 'box') axes.push(...sides(s));
  else {
    // From the nearest point of the box to the middle of the cylinder.
    const lx = -(dx * bx[0] + dz * bx[1]);
    const lz = -(dx * bz[0] + dz * bz[1]);
    const ex = lx - Math.max(-b.hx, Math.min(b.hx, lx));
    const ez = lz - Math.max(-b.hz, Math.min(b.hz, lz));
    const l = Math.hypot(ex, ez);
    if (l > 1e-6) axes.push([(bx[0] * ex + bz[0] * ez) / l, (bx[1] * ex + bz[1] * ez) / l]);
  }
  const wide = (o: Solid, x: number, z: number) => (o.kind === 'cyl' ? o.hx : o.hx * Math.abs(x * o.cos - z * o.sin) + o.hz * Math.abs(x * o.sin + z * o.cos));
  let best: [number, number, number] | null = null;
  for (const [x, z] of axes) {
    const d = dx * x + dz * z;
    const depth = wide(b, x, z) + wide(s, x, z) - Math.abs(d);
    if (depth <= 1e-4) return null;
    if (!best || depth < best[2]) best = d < 0 ? [-x, -z, depth] : [x, z, depth];
  }
  return best;
}

/** Where a box comes to on its way from `b` to a place and a turn, when it slides along everything solid. `skip`: what
 *  is not in its way. What is lower than a step doesn't stop it either. */
export function slide(b: Solid, world: SolidWorld, to: Vec3, yaw: number, skip: (id: number) => boolean): Vec3 {
  const by = angle(yaw - Math.atan2(b.sin, b.cos));
  const way: Vec3 = [to[0] - b.x, to[1] - b.y, to[2] - b.z];
  const wide = Math.hypot(b.hx, b.hz);
  // Small steps, so that it never gets to the other side of a wall. A very long way ends early.
  const wish = Math.max(1, Math.ceil(Math.max(Math.hypot(way[0], way[2]), Math.abs(by) * wide) / Math.max(0.02, Math.min(0.12, b.hx, b.hz))));
  const n = Math.min(80, wish);
  for (const i of [0, 1, 2]) way[i]! *= n / wish;
  const start = yaw - by;
  const o = { ...b };
  for (let i = 1; i <= n; i++) {
    o.x += way[0] / n;
    o.y += way[1] / n;
    o.z += way[2] / n;
    o.cos = Math.cos(start + (by * i) / n);
    o.sin = Math.sin(start + (by * i) / n);
    for (let round = 0; round < 4; round++) {
      let deep: [number, number, number] | null = null;
      for (const s of world.near(o.x, o.z, wide)) {
        if (s.id === b.id || s.top || s.y >= o.y + o.h || s.y + s.h <= o.y + STEP_UP || skip(s.id)) continue;
        const d = inside(o, s);
        if (d && (!deep || d[2] > deep[2])) deep = d;
      }
      if (!deep) break;
      o.x += deep[0] * deep[2];
      o.z += deep[1] * deep[2];
    }
  }
  return [o.x, o.y, o.z];
}

export function raySolid(s: Solid, o: Vec3, d: Vec3): number | null {
  const px = o[0] - s.x;
  const pz = o[2] - s.z;
  const oy = o[1] - s.y;
  let t0 = 0;
  let t1 = Infinity;
  const slab = (p: number, v: number, lo: number, hi: number) => {
    if (Math.abs(v) < 1e-9) return p >= lo && p <= hi;
    let a = (lo - p) / v;
    let b = (hi - p) / v;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
    return t0 <= t1;
  };
  if (!slab(oy, d[1], 0, s.h)) return null;
  if (s.kind === 'box') {
    if (!slab(px * s.cos - pz * s.sin, d[0] * s.cos - d[2] * s.sin, -s.hx, s.hx)) return null;
    if (!slab(px * s.sin + pz * s.cos, d[0] * s.sin + d[2] * s.cos, -s.hz, s.hz)) return null;
    return t0;
  }
  const a = d[0] * d[0] + d[2] * d[2];
  const c = px * px + pz * pz - s.hx * s.hx;
  if (a < 1e-9) return c <= 0 ? t0 : null;
  const b = px * d[0] + pz * d[2];
  const disc = b * b - a * c;
  if (disc < 0) return null;
  const q = Math.sqrt(disc);
  t0 = Math.max(t0, (-b - q) / a);
  t1 = Math.min(t1, (-b + q) / a);
  return t0 <= t1 ? t0 : null;
}

/** A ray against an upright cylinder at pos, such as a character. */
export function rayCylinder(o: Vec3, d: Vec3, x: number, y: number, z: number, r: number, h: number): number | null {
  return raySolid({ id: 0, kind: 'cyl', x, y, z, hx: r, hz: r, h, cos: 1, sin: 0 }, o, d);
}

export interface CharState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  ground: boolean;
  /** Seconds since the feet were on something, for a late jump. */
  air: number;
  /** The solid under the feet, 0 for none. Who jumps up from it stays with it until the landing. */
  on: number;
  /** In the air: the speed that is left from a moving floor. Walking has nothing to do with it. */
  fx: number;
  fz: number;
  /** Only for a plane: where its nose points to and how far up, how much boost is left (0 to 1), and how much of a
   *  loop is flown. Everything else gets the turn from outside. */
  yaw: number;
  nose: number;
  tank: number;
  loop: number;
}

/** drive: a car. fly: a helicopter. plane: always goes forward. glide: a parachute, for as long as one is in the air. */
export const RIDES = ['drive', 'gallop', 'sled', 'fly', 'plane', 'glide'] as const;
export type Ride = (typeof RIDES)[number];
/** What a ride is like: how wide and high, how far behind it the camera is, and how well it holds the curve. */
export const RIDE = {
  drive: { radius: 0.75, height: 1.6, back: 6, grip: 9 },
  gallop: { radius: 0.75, height: 2.3, back: 6.8, grip: 11 },
  sled: { radius: 0.7, height: 1.8, back: 8.6, grip: 2.6 },
  fly: { radius: 1.1, height: 2.5, back: 9.5, grip: 0 },
  plane: { radius: 1.3, height: 2, back: 11.5, grip: 0 },
};
/** How a plane flies. turn: radians a second. up, down: how steep, at most. boost: so much faster, for `burn` seconds, and
 *  after `fill` seconds it is full again. A loop takes `loop` seconds and `cost` of the boost. middle: it turns around this
 *  height. seat: how high above the ground and how far back the pilot sits. */
export const PLANE = { turn: 1.65, up: 0.75, down: 0.95, boost: 1.5, burn: 2.6, fill: 8, loop: 1.35, cost: 0.4, middle: 1.05, seat: [1.02, 0.34] } as const;
/** How high one sits on a horse, and how far behind the middle one stands on the runners of a sled. */
export const SADDLE = 0.98;
export const RUNNERS = 2.4;
/** What is steered: one turns the nose and not the eyes. */
export const steers = (r: Ride | null | undefined): r is 'drive' | 'gallop' | 'sled' => r === 'drive' || r === 'gallop' || r === 'sled';
/** The size of a ride. A parachute has none. */
export const rideSize = (r: Ride | null | undefined) => (r && r !== 'glide' ? RIDE[r] : null);
/** How fast one sinks under a parachute, and how fast a car turns at most, in metres and radians per second. */
const GLIDE = 2.6;
export const STEER = 2.1;

export interface CharParams {
  speed: number;
  sprint: number;
  jump: number;
  gravity: number;
  /** 1 is normal ground, 0.1 is ice. */
  grip: number;
  /** No walking or jumping: frozen or stunned. */
  frozen: boolean;
  height: number;
  /** In or under something that moves in its own way. */
  ride?: Ride | null;
  /** How far around the middle it bumps into things. */
  radius?: number;
  /** Seen from the side: one stays at z = 0. */
  line?: boolean;
  /** With 'fly': flies like a bird, at least so many metres above the floor. */
  soar?: number;
  /** Slow motion: this part of the usual time passes in a step. */
  pace?: number;
}

export interface CharInput {
  /** Wanted direction in the world, at most 1 long. In a plane it is the stick: mx to the right, mz less than 0 up. */
  mx: number;
  mz: number;
  jump: boolean;
  sprint: boolean;
  /** For rides: where it points to, and the button for going down. */
  yaw?: number;
  down?: boolean;
  /** Where one looks, up or down, in radians: who soars goes there. */
  pitch?: number;
}

export function newCharState(x: number, y: number, z: number): CharState {
  return { x, y, z, vx: 0, vy: 0, vz: 0, ground: false, air: 1, on: 0, fx: 0, fz: 0, yaw: 0, nose: 0, tank: 1, loop: 0 };
}

/** Takes a character along with the solid that it stands on, and turns it too. One step can't do it: the
 *  solids move once a tick. Returns the angle that it has turned. */
export function carry(c: CharState, was: Solid, now: Solid): number {
  if (!was.id || c.on !== was.id) return 0;
  const d = turned(was, now);
  const cos = Math.cos(d);
  const sin = Math.sin(d);
  const [x, z, vx, vz] = [c.x - was.x, c.z - was.z, c.vx, c.vz];
  c.x = now.x + x * cos + z * sin;
  c.z = now.z - x * sin + z * cos;
  c.vx = vx * cos + vz * sin;
  c.vz = vz * cos - vx * sin;
  c.yaw += d;
  if (c.ground) c.y += now.y - was.y;
  return d;
}

/** The speed of the floor under somebody, or what they have kept of it. */
export function floorSpeed(c: CharState, world: SolidWorld): [number, number] {
  return c.on ? speedAt(world.solids.get(c.on), c.x, c.z) : [c.fx, c.fz];
}

/** Stands on another floor now, or on none. In the air the speed of the last floor stays. On still ground
 *  one slides on with it, and something that moves takes everybody along at once. */
function getOff(c: CharState, to: Solid | null, world: SolidWorld) {
  const [vx, vz] = floorSpeed(c, world);
  if (!to?.vx && !to?.vz && !to?.w) {
    c.vx += vx;
    c.vz += vz;
  }
  c.fx = c.fz = 0;
}

/** Closer to a wanted speed, by a part of the way that depends on the time. */
const ease = (v: number, to: number, rate: number) => v + (to - v) * (1 - Math.exp(-rate));

/** The speed of a car. It rolls where it points to, and slides a little, or a lot while jump is held. */
function drive(c: CharState, input: CharInput, p: CharParams, dt: number) {
  if (!c.ground) return;
  const fx = -Math.sin(input.yaw ?? 0);
  const fz = -Math.cos(input.yaw ?? 0);
  const how = p.ride as 'drive' | 'gallop' | 'sled';
  // The brake of a sled bites into the snow, so it holds the curve better.
  const brake = how === 'sled' && input.jump;
  const go = p.frozen || brake ? 0 : input.mx * fx + input.mz * fz;
  const along = c.vx * fx + c.vz * fz;
  const across = c.vz * fx - c.vx * fz;
  const side = ease(across, 0, (how === 'drive' && input.jump ? 1.8 : brake ? 7 : RIDE[how].grip) * p.grip * dt);
  const pull = brake ? 1.5 : Math.abs(go) < 0.05 ? (how === 'gallop' ? 1.4 : 0.7) : go * along < 0 ? 3 : 1.3;
  // Most of the speed that a curve costs goes into the new direction.
  const v = ease(along, go * p.speed * (go < 0 ? 0.4 : 1), pull * p.grip * dt) + (Math.abs(across) - Math.abs(side)) * 0.14 * Math.sign(along);
  c.vx = fx * v - fz * side;
  c.vz = fz * v + fx * side;
}

/** How far down one looks when one looks straight ahead over the back of a ride. */
export const LEVEL = -0.12;
/** What is up to so much higher than the feet of who soars is flown over, and not into. */
const LIFT = 4.2;

/** The speed of a bird. It goes up and down where it looks, and jump and crouch help. A little up or down doesn't count,
 *  so that one stays level. It never touches the floor, and goes over what is low by itself. */
function soar(c: CharState, input: CharInput, p: CharParams, world: SolidWorld, dt: number) {
  const yaw = input.yaw ?? 0;
  const ahead = clamp01(-(input.mx * Math.sin(yaw) + input.mz * Math.cos(yaw)));
  const look = (input.pitch ?? LEVEL) - LEVEL;
  const slope = Math.sign(look) * clamp01((Math.abs(look) - 0.1) * 2) * ahead;
  const buttons = (input.jump ? 1 : 0) - (input.down ? 1 : 0);
  const climb = p.frozen ? 0 : buttons || slope;
  const k = p.frozen ? 0 : p.speed;
  // Faster on the way down.
  const v = k * (1 - climb * 0.15);
  // Who has little grip needs a wide turn.
  const rate = 1.9 * p.grip * dt;
  c.vx = ease(c.vx, input.mx * v, rate);
  c.vz = ease(c.vz, input.mz * v, rate);
  c.vy = ease(c.vy, climb * k * 0.6, 3.5 * dt);
  const r = p.radius ?? RADIUS;
  const under = (s: number) => world.floorAt(c.x + c.vx * s, c.z + c.vz * s, c.y + LIFT, r) ?? -Infinity;
  const above = c.y - Math.max(under(0), under(0.35)) - (p.soar ?? 0);
  if (above < 0) c.vy = Math.max(c.vy, Math.min(9, -above * 6));
  else c.vy = Math.max(c.vy, -above * 4 - 0.02);
}
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** The speed of a helicopter: up with jump, down with crouch, and it hangs in the air without. */
function fly(c: CharState, input: CharInput, p: CharParams, dt: number) {
  const k = p.frozen ? 0 : p.speed;
  const rate = (c.ground && !input.jump ? 6 : 1.7) * dt;
  c.vx = ease(c.vx, c.ground && !input.jump ? 0 : input.mx * k, rate);
  c.vz = ease(c.vz, c.ground && !input.jump ? 0 : input.mz * k, rate);
  c.vy = ease(c.vy, ((input.jump ? 1 : 0) - (input.down ? 1 : 0)) * k * 0.55, 3 * dt);
}

const between = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
/** The same angle between -π and π: the short way around. */
export const angle = (d: number) => Math.atan2(Math.sin(d), Math.cos(d));

/** What a plane does by itself when something solid is ahead: turns and climbs (right and up are more than 0) to where it is
 *  free, the more the nearer it is. That holds for hills as well as for a fence or a lid that nobody sees. */
function evade(c: CharState, world: SolidWorld, speed: number, turn: number, climb: number): [number, number] {
  const range = Math.max(8, speed * 1.5);
  const [rx, rz] = [Math.cos(c.yaw), -Math.sin(c.yaw)];
  const free = (yaw: number, nose: number, low = 0, side = 0) => {
    const hit = world.raycast([c.x + rx * side, c.y + PLANE.middle - low, c.z + rz * side], lookDir(c.yaw + yaw, nose), range);
    // Over the ground there is another help.
    return hit?.id ? hit.t : range;
  };
  // With both wings and the wheels, and also along the curve that it flies.
  const curve = Math.abs(turn) > 0.3 ? free(-turn * 0.5, c.nose) : range;
  const ahead = Math.min(free(0, c.nose, 0, 1.3), free(0, c.nose, 0, -1.3), free(0, c.nose, 1.3), curve);
  if (ahead >= range) return [turn, climb];
  const k = Math.min(1, 2.2 * (1 - ahead / range));
  // Rather over it, but only where it gets up in time with its wheels, and rather to where one steers anyway.
  const first = turn < 0 ? -1 : 1;
  let best = -1;
  let way: [number, number] = [first, 0];
  const look = (far: number, x: number, y: number) => {
    if (far > best + 0.5) [best, way] = [far, [x, y]];
  };
  look(free(0, Math.min(0.55, c.nose + 0.35), 1.6) * 2, 0, 1);
  // Two looks to each side: whoever has begun to turn to one goes on with it.
  for (const x of [first, -first]) look(free(-x * 0.7, c.nose) + free(-x * 0.3, c.nose), x, 0);
  look(free(0, c.nose - 0.35) * 2, 0, -1);
  return way[0] ? [turn + (way[0] - turn) * k, climb] : [turn, climb + (way[1] - climb) * k];
}

/** The speed of a plane. It goes where its nose points to: slower up and faster down. */
function flyPlane(c: CharState, input: CharInput, p: CharParams, world: SolidWorld, dt: number) {
  const v = Math.hypot(c.vx, c.vy, c.vz);
  // With no speed at all it comes down and stands.
  const lands = p.speed < 1 && !p.frozen;
  const looping = c.loop > 0;
  let turn = p.frozen ? 0 : between(input.mx * 1.42, -1, 1);
  let climb = p.frozen || looping ? 0 : between(-input.mz * 1.42, -1, 1);
  // Who is held at the start stays as they are.
  if (!c.ground && !looping && !lands && (!p.frozen || v > 3)) [turn, climb] = evade(c, world, v, turn, climb);

  if (input.down && !looping && !p.frozen && !lands && !c.ground && c.tank >= PLANE.cost) {
    c.tank -= PLANE.cost;
    c.loop = 1e-6;
  }
  const boost = input.jump && !p.frozen && !lands && c.tank > 0;
  if (boost) {
    c.tank -= dt / PLANE.burn;
    // Quite empty, it needs a moment.
    if (c.tank <= 0) c.tank = -0.15;
  } else c.tank = Math.min(1, c.tank + dt / PLANE.fill);
  if (c.loop > 0 && (c.loop += dt / PLANE.loop) >= 1) c.loop = 0;

  if (v > 1 || !c.ground) c.yaw -= turn * PLANE.turn * Math.min(1.3, p.grip) * (looping ? 0.3 : 1) * dt;
  c.nose = ease(c.nose, lands ? 0 : climb * (climb > 0 ? PLANE.up : PLANE.down), 3.2 * dt);
  // Near the floor below and ahead it can sink only slowly, and then not at all.
  let floor = -Infinity;
  for (const t of [0, 0.4, 0.8]) floor = Math.max(floor, world.floorAt(c.x + c.vx * t, c.z + c.vz * t, c.y + 1) ?? -Infinity);
  const least = Math.asin(between(((1.8 - (c.y - floor)) * 1.6) / Math.max(6, v), -1, 0.35));
  if (!lands && v > 1 && c.nose < least) c.nose = Math.min(least, c.nose + 5 * dt);

  const d = lookDir(c.yaw, c.nose + c.loop * Math.PI * 2);
  const along = c.vx * d[0] + c.vy * d[1] + c.vz * d[2];
  const want = p.speed * (looping ? 1.1 : (boost ? PLANE.boost : 1) * (1 - 0.35 * Math.sin(c.nose)));
  const rest = Math.exp(-(looping ? 10 : 7) * dt);
  const slip = Math.sqrt(Math.max(0, v * v - along * along)) * rest;
  // A curve costs no speed: what it slides less, it flies faster. But who goes quite another way than the nose has to
  // begin anew, and who has lost control only rolls on.
  const had = v > 0.01 ? Math.sqrt(Math.max(0, v * v - slip * slip)) * between((along / v) * 1.35, 0, 1) : 0;
  const s = ease(had, p.frozen ? (v > 1 ? Math.min(v, want * 0.7) : 0) : lands ? 0 : want, (boost ? 2.6 : 1.2) * dt);
  const sinks = ease(c.vy, -3, 2 * dt);
  c.vx = d[0] * s + (c.vx - d[0] * along) * rest;
  c.vy = d[1] * s + (c.vy - d[1] * along) * rest;
  c.vz = d[2] * s + (c.vz - d[2] * along) * rest;
  if (lands) c.vy = sinks;
}

/** One step of a character. It changes c, and returns how fast it hit the floor, or 0. */
export function stepChar(c: CharState, input: CharInput, p: CharParams, world: SolidWorld, dt = STEP * (p.pace ?? 1)): number {
  const radius = p.radius ?? RADIUS;
  let mx = p.frozen ? 0 : input.mx;
  let mz = p.frozen || p.line ? 0 : input.mz;
  const len = Math.hypot(mx, mz);
  if (len > 1) {
    mx /= len;
    mz /= len;
  }
  const glides = p.ride === 'glide' && !c.ground;
  // Who crouches is slow, also with the key for running.
  const speed = glides ? p.speed * 1.5 : (input.sprint ? p.sprint : p.speed) * (input.down && !p.ride ? 0.5 : 1);
  const wx = mx * speed;
  const wz = mz * speed;
  // A character that was pushed faster than it can run slides on for a moment.
  const pushed = Math.hypot(c.vx, c.vz) > Math.max(speed, 1) * 1.15;
  const rate = (c.ground ? (pushed ? 4 : 14) * p.grip : pushed ? 0.8 : 5) * dt;
  const k = 1 - Math.exp(-rate);
  if (steers(p.ride)) drive(c, { ...input, mx, mz }, p, dt);
  else if (p.ride === 'fly' && p.soar) soar(c, { ...input, mx, mz }, p, world, dt);
  else if (p.ride === 'fly') fly(c, { ...input, mx, mz }, p, dt);
  else if (p.ride === 'plane') flyPlane(c, { ...input, mx, mz }, p, world, dt);
  else {
    c.vx += (wx - c.vx) * k;
    c.vz += (wz - c.vz) * k;
  }
  if ((!p.ride || p.ride === 'glide' || p.ride === 'gallop') && input.jump && !p.frozen && c.air < 0.12 && c.vy <= 0.01) {
    c.vy = p.jump;
    c.air = 1;
    c.ground = false;
  }
  if (p.ride !== 'fly' && p.ride !== 'plane') c.vy = Math.max(-40, c.vy - p.gravity * dt);
  // A parachute brakes the fall.
  if (glides && c.vy < -GLIDE) c.vy = Math.min(-GLIDE, c.vy + (p.gravity + (-GLIDE - c.vy) * 7) * dt);

  const wasGround = c.ground;
  const near = world.near(c.x, c.z, radius + 1.2);
  c.x += (c.vx + c.fx) * dt;
  c.z += (c.vz + c.fz) * dt;
  const [bx, bz] = [c.x, c.z];
  const [ux, uz] = [c.vx, c.vz];
  const step = wasGround ? STEP_UP : 0.12;
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const s of near) {
      if (s.top || s.y >= c.y + p.height || s.y + s.h <= c.y + step) continue;
      moved = pushOut(c, s, radius) || moved;
    }
    if (!moved) break;
  }
  let crash = 0;
  if (p.ride === 'plane' && (c.vx !== ux || c.vz !== uz)) {
    // It bounces off, and its nose comes along.
    const [dx, dz] = [c.vx - ux, c.vz - uz];
    crash = Math.hypot(dx, dz);
    c.vx += dx * 0.6;
    c.vz += dz * 0.6;
    c.loop = 0;
    c.yaw += angle(Math.atan2(-c.vx, -c.vz) - c.yaw) * Math.min(1, crash / 10);
  }
  // A wall stops this speed as well.
  const into = c.fx * (c.x - bx) + c.fz * (c.z - bz);
  if (into < 0) {
    const n = (c.x - bx) ** 2 + (c.z - bz) ** 2;
    c.fx -= ((c.x - bx) * into) / n;
    c.fz -= ((c.z - bz) * into) / n;
  }

  if (p.line) c.z = c.vz = c.fz = 0;

  // Up and down.
  const from = c.y;
  c.y += c.vy * dt;
  let landed = 0;
  let floor = -Infinity;
  let on: Solid | null = null;
  if (world.ground !== null) floor = world.ground;
  for (const s of near) {
    const top = s.y + s.h;
    if (top > floor && top <= from + step + 0.001 && overlaps(s, c.x, c.z, RADIUS * 0.75)) {
      floor = top;
      on = s;
    }
  }
  // Walking down a step keeps the feet on the floor.
  const stick = wasGround && c.vy <= 0 ? STEP_UP : 0;
  if (c.vy <= 0 && c.y <= floor + stick) {
    if (!wasGround) landed = -c.vy;
    c.y = floor;
    c.vy = 0;
    c.ground = true;
    c.air = 0;
    if ((on?.id ?? 0) !== c.on || c.fx || c.fz) getOff(c, on, world);
    c.on = on?.id ?? 0;
  } else {
    c.ground = false;
    c.air += dt;
    // A jump starts the count at 1. Falling and long flights let go of the floor.
    if (c.on && (c.air < 1 || c.air > 2)) {
      [c.fx, c.fz] = floorSpeed(c, world);
      c.on = 0;
    }
    if (c.vy > 0)
      for (const s of near)
        if (!s.top && s.y >= from + p.height - 0.05 && s.y < c.y + p.height && overlaps(s, c.x, c.z, RADIUS * 0.75)) {
          c.y = Math.max(from, s.y - p.height);
          if (p.ride === 'plane' && !p.frozen) {
            // Under a lid it flies on along it, also out of a loop.
            const v = Math.hypot(c.vx, c.vy, c.vz);
            // A loop that has hardly begun costs nothing.
            if (c.loop > 0 && c.loop < 0.25) c.tank = Math.min(1, c.tank + PLANE.cost);
            c.loop = 0;
            c.nose = Math.min(0, c.nose);
            [c.vx, c.vz] = [-Math.sin(c.yaw) * v, -Math.cos(c.yaw) * v];
          }
          c.vy = 0;
        }
  }
  return Math.max(landed, crash);
}

/** Moves a circle out of a solid, and takes away the speed into it. */
function pushOut(c: { x: number; z: number; vx: number; vz: number }, s: Solid, r: number, bounce = 0): boolean {
  const dx = c.x - s.x;
  const dz = c.z - s.z;
  let nx: number;
  let nz: number;
  let depth: number;
  if (s.kind === 'cyl') {
    const d = Math.hypot(dx, dz);
    depth = s.hx + r - d;
    if (depth <= 0) return false;
    nx = d > 1e-6 ? dx / d : 1;
    nz = d > 1e-6 ? dz / d : 0;
  } else {
    const lx = dx * s.cos - dz * s.sin;
    const lz = dx * s.sin + dz * s.cos;
    const qx = Math.max(-s.hx, Math.min(s.hx, lx));
    const qz = Math.max(-s.hz, Math.min(s.hz, lz));
    let ax = lx - qx;
    let az = lz - qz;
    const d = Math.hypot(ax, az);
    if (d >= r) return false;
    if (d > 1e-6) {
      ax /= d;
      az /= d;
      depth = r - d;
    } else {
      // The middle is inside: out through the nearest side.
      const px = s.hx - Math.abs(lx);
      const pz = s.hz - Math.abs(lz);
      if (px < pz) {
        ax = lx < 0 ? -1 : 1;
        az = 0;
        depth = px + r;
      } else {
        ax = 0;
        az = lz < 0 ? -1 : 1;
        depth = pz + r;
      }
    }
    nx = ax * s.cos + az * s.sin;
    nz = -ax * s.sin + az * s.cos;
  }
  c.x += nx * depth;
  c.z += nz * depth;
  const into = c.vx * nx + c.vz * nz;
  if (into < 0) {
    c.vx -= into * nx * (1 + bounce);
    c.vz -= into * nz * (1 + bounce);
  }
  return true;
}

export interface PropState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  r: number;
  h: number;
  bounce: number;
  rest: boolean;
  /** The solid that it lies on, 0 for none. -1: it was put somewhere, and the first floor takes it along. */
  on: number;
}

/** One step of a loose thing (a thrown chair, a ball). Fences stop only these. Returns the speed of a hit, or 0. */
export function stepProp(p: PropState, world: SolidWorld, gravity: number, dt: number, fences?: SolidWorld): number {
  // No step is longer than the thing is thick, so nothing gets through a wall.
  const parts = Math.min(16, Math.max(1, Math.ceil((Math.hypot(p.vx, p.vy, p.vz) * dt) / Math.max(0.1, Math.min(0.3, p.r)))));
  const d = dt / parts;
  let hit = 0;
  for (let i = 0; i < parts; i++) {
    p.vy -= gravity * d;
    p.x += p.vx * d;
    p.z += p.vz * d;
    const near = world.near(p.x, p.z, p.r + 0.5);
    if (fences?.solids.size) near.push(...fences.near(p.x, p.z, p.r + 0.5));
    for (const s of near) {
      if (s.y >= p.y + p.h || s.y + s.h <= p.y + 0.1) continue;
      const before = Math.hypot(p.vx, p.vz);
      if (pushOut(p, s, p.r, p.bounce)) hit = Math.max(hit, before);
    }
    const from = p.y;
    p.y += p.vy * d;
    let floor = world.ground ?? -Infinity;
    let on: Solid | null = null;
    for (const s of near) {
      const top = s.y + s.h;
      if (!overlaps(s, p.x, p.z, p.r * 0.6)) continue;
      if (top > floor && top <= from + 0.12) {
        floor = top;
        on = s;
      }
      if (p.vy > 0 && !s.top && s.y >= from + p.h - 0.05 && s.y < p.y + p.h) {
        p.y = Math.max(from, s.y - p.h);
        p.vy *= -p.bounce;
      }
    }
    const lies = p.y <= floor && p.vy <= 0;
    const now = lies ? (on?.id ?? 0) : 0;
    if (p.on > 0 && now !== p.on) {
      const [vx, vz] = speedAt(world.solids.get(p.on), p.x, p.z);
      p.vx += vx;
      p.vz += vz;
    }
    if (now && now !== p.on && p.on >= 0) {
      const [vx, vz] = speedAt(on!, p.x, p.z);
      p.vx -= vx;
      p.vz -= vz;
    }
    if (lies || p.on > 0) p.on = now;
    if (lies) {
      p.y = floor;
      hit = Math.max(hit, -p.vy);
      p.vy = -p.vy * p.bounce;
      if (p.vy < 1) p.vy = 0;
      const keep = Math.exp(-(p.bounce > 0.5 ? 0.9 : 5) * d);
      p.vx *= keep;
      p.vz *= keep;
    }
  }
  p.rest = Math.hypot(p.vx, p.vz) < 0.08 && p.vy === 0 && world.floorAt(p.x, p.z, p.y + 0.05, p.r * 0.6) !== null;
  if (p.rest) p.vx = p.vz = 0;
  return hit;
}

export type CameraMode = 'third' | 'first' | 'top' | 'side';

export function lookDir(yaw: number, pitch: number): Vec3 {
  const c = Math.cos(pitch);
  return [-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c];
}

/** Where the third-person camera stands without walls: behind the right shoulder. */
export const CAMERA_BACK = 4.2;
const CAMERA_SIDE = 0.55;
export const CAMERA_UP = 1.75;

/** How far down one looks from behind a car, a horse or a sled. */
export const ROAD = -0.26;

/** The ray through the crosshair, starting beside the character and not at the camera. Behind a car or a helicopter
 *  it starts above the middle and looks a bit down. scale: how big somebody on foot is. */
export function aimRay(
  c: { x: number; y: number; z: number },
  yaw: number,
  pitch: number,
  mode: CameraMode,
  ride: Ride | null = null,
  scale = 1,
): { o: Vec3; d: Vec3 } {
  if (mode === 'third' && ride && ride !== 'glide') {
    const up = CAMERA_UP + (RIDE[ride].back - CAMERA_BACK) * 0.42;
    return { o: [c.x, c.y + up, c.z], d: lookDir(yaw, steers(ride) ? ROAD : Math.max(-1.35, pitch - 0.22)) };
  }
  const d = lookDir(yaw, mode === 'top' || mode === 'side' ? 0 : pitch);
  if (mode !== 'third') return { o: [c.x, c.y + (mode === 'first' ? EYE + 0.1 : 0.95), c.z], d };
  return {
    o: [c.x + Math.cos(yaw) * CAMERA_SIDE * scale, c.y + CAMERA_UP * scale, c.z - Math.sin(yaw) * CAMERA_SIDE * scale],
    d,
  };
}
