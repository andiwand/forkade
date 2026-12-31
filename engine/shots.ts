// Weapons: what a blow or a shot hits, and what is in the way.
import { EYE, HEIGHT, RADIUS, RUNNERS, SADDLE, aimRay, lookDir, makeSolid, rayCylinder, raySolid, rideSize, type Vec3 } from '../shared/physics.ts';
import { isColor } from '../shared/look.ts';
import { BTN, type Blow } from '../shared/protocol.ts';
import { rideOf, yawOf, type Actor, type Weapon } from './actors.ts';
import { r2, r3 } from './clean.ts';
import type { Room } from './room.ts';

/** So many steps back a shot looks for where somebody was. */
export const REWIND = 12;

const loud = (w: Weapon) => (w.damage > 60 ? 'bigshot' : 'shot');

/** How far a ray goes until it meets a ball, which may be flat or long, from outside. null: it doesn't. */
export function rayBall(pos: Vec3, size: Vec3, yaw: number, o: Vec3, d: Vec3): number | null {
  const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
  // As if the ball had a radius of 1 and its middle were the middle of the world.
  const into = (x: number, y: number, z: number): Vec3 => [
    (x * cos - z * sin) / (size[0] / 2 || 1e-6),
    y / (size[1] / 2 || 1e-6),
    (x * sin + z * cos) / (size[2] / 2 || 1e-6),
  ];
  const p = into(o[0] - pos[0], o[1] - pos[1] - size[1] / 2, o[2] - pos[2]);
  const v = into(...d);
  const a = v[0] ** 2 + v[1] ** 2 + v[2] ** 2;
  const b = p[0] * v[0] + p[1] * v[1] + p[2] * v[2];
  const c = p[0] ** 2 + p[1] ** 2 + p[2] ** 2 - 1;
  const root = b * b - a * c;
  if (c <= 0 || b >= 0 || root < 0) return null;
  return (-b - Math.sqrt(root)) / a;
}

export class Shots {
  private gauss = () => (this.room.rnd() + this.room.rnd() + this.room.rnd() - 1.5) * 1.2;
  private room: Room;

  constructor(room: Room) {
    this.room = room;
  }

  /** What the weapon of somebody would do at once, for their browser. */
  blow(a: Actor): Blow | undefined {
    const w = a.weapon;
    if (!w || a.hold || a.idle > this.room.ticks || !this.room.live(a) || this.room.slow.now !== 1) return undefined;
    if (w.kind === 'bow') return [r3(w.cooldown), w.model === 'bow' ? 'bow' : 'throw'];
    const how = w.kind === 'melee' ? 'swing' : loud(w);
    return w.auto ? [r3(w.cooldown), how, 1] : [r3(w.cooldown), how];
  }

  /** The line of the crosshair. It begins beside the head, or at the eyes when a wall is there. */
  sight(a: Actor): { o: Vec3; d: Vec3 } {
    const ray = aimRay(a.c, a.yaw, a.pitch, a.pid ? (a.camera ?? this.room.camera) : 'first', a.ride, a.scale);
    const eye: Vec3 = [a.c.x, a.c.y + (this.room.camera === 'top' ? 0.95 : EYE), a.c.z];
    return this.clear(eye, ray.o) ? ray : { o: eye, d: ray.d };
  }

  fire(a: Actor, w: Weapon) {
    if (w.kind === 'gun' && a.ammo === 0) {
      if (a.buttons & ~a.was & BTN.primary) this.room.shown.at('click', [a.c.x, a.c.y + 1, a.c.z], 0.6, a);
      return;
    }
    a.cool = w.cooldown;
    this.room.count(w.kind === 'gun' ? 'shot' : 'swing');
    this.room.shown.strike({ e: 'swing', a: a.pub }, a);
    // Others stand where the shooter saw them.
    const back = a.pid ? Math.max(0, Math.min(REWIND - 1, this.room.ticks - a.viewTick)) : 0;
    const spot = (t: Actor): Vec3 => t.history.at(-1 - back) ?? [t.c.x, t.c.y, t.c.z];
    if (w.kind === 'melee') {
      const f = lookDir(a.yaw, 0);
      this.room.shown.strike({ e: 'sound', n: 'swing', p: [r2(a.c.x), r2(a.c.y + 1), r2(a.c.z)], v: 0.6 }, a);
      let hit = false;
      for (const t of this.room.actors.values()) {
        if (t === a || t.dead || t.ghost || t.hidden) continue;
        const p = spot(t);
        const dx = p[0] - a.c.x;
        const dz = p[2] - a.c.z;
        const d = Math.hypot(dx, dz);
        if (d > w.range || Math.abs(p[1] - a.c.y) > 1.5 || (d > 0.5 && (dx * f[0] + dz * f[2]) / d < 0.45)) continue;
        if (!this.clear([a.c.x, a.c.y + 1, a.c.z], [p[0], p[1] + 1, p[2]])) continue;
        hit = true;
        this.room.count('hit');
        this.room.events.push(['hit', t.id, a.id, w, d ? [dx / d, 0, dz / d] : f, r2(d)]);
      }
      for (const e of this.room.ents.values()) {
        if ((!e.v.solid && !e.loose) || e.stuck?.a === a || !this.room.matter.there(e, a)) continue;
        const dx = e.pos[0] - a.c.x;
        const dz = e.pos[2] - a.c.z;
        const d = Math.hypot(dx, dz);
        const reach = w.range + Math.max(e.size[0], e.size[2]) / 2;
        if (d > reach || d > 6 || (d > 0.4 && (dx * f[0] + dz * f[2]) / d < 0.6) || Math.abs(e.pos[1] - a.c.y) > 2) continue;
        // To its near side: the middle of a long wall may be behind something else.
        const k = Math.max(0, d - Math.max(e.size[0], e.size[2]) / 2) / (d || 1);
        if (!this.clear([a.c.x, a.c.y + 1, a.c.z], [a.c.x + dx * k, a.c.y + 1, a.c.z + dz * k], [e.id])) continue;
        if (e.loose) this.room.matter.kick(e, [f[0] * 8, 4, f[2] * 8], a);
        this.room.events.push(['hitThing', a.id, e.id, [r2(e.pos[0]), r2(a.c.y + 1), r2(e.pos[2])]]);
      }
      if (hit) this.room.shown.at('punch', [a.c.x + f[0], a.c.y + 1, a.c.z + f[2]], 1, a);
      return;
    }
    if (a.ammo > 0) a.ammo--;
    const ray = this.sight(a);
    // On a ride the camera looks somewhere else than the head.
    const pitch = Math.asin(Math.max(-1, Math.min(1, ray.d[1])));
    const muzzle: Vec3 = [a.c.x - Math.sin(a.yaw) * 0.5 + Math.cos(a.yaw) * 0.25, a.c.y + 1.05, a.c.z - Math.cos(a.yaw) * 0.5 - Math.sin(a.yaw) * 0.25];
    this.room.shown.strike({ e: 'sound', n: loud(w), p: muzzle.map(r2) as Vec3, v: 1 }, a);
    for (let n = 0; n < w.pellets; n++) {
      const s = w.spread / 57.3;
      const d = lookDir(a.yaw + this.gauss() * s, pitch + this.gauss() * s);
      const h = this.trace(ray.o, d, w.range, a, spot);
      const end: Vec3 = [ray.o[0] + d[0] * h.t, ray.o[1] + d[1] * h.t, ray.o[2] + d[2] * h.t];
      const pos = end.map(r2);
      this.room.shown.all({ e: 'fx', n: 'tracer', p: muzzle.map(r2) as Vec3, to: pos as Vec3, color: isColor(w.color) ? w.color : '#ffe9a8' }, a);
      if (h.a) {
        this.room.count('hit');
        this.room.events.push(['hit', h.a.id, a.id, w, [r3(d[0]), r3(d[1]), r3(d[2])], r2(h.t)]);
      } else if (h.e) {
        const e = this.room.ents.get(h.e);
        if (e?.loose) this.room.matter.kick(e, [d[0] * 6, 3, d[2] * 6], a);
        this.room.events.push(['hitThing', a.id, h.e, pos]);
      }
      if (n === 0) this.room.events.push(['shot', a.id, pos, h.a?.id ?? null, h.e || null]);
    }
  }

  trace(o: Vec3, d: Vec3, max: number, self: Actor | null, spot?: (t: Actor) => Vec3) {
    const s = this.room.world.raycast(o, d, max);
    let t = s?.t ?? max;
    let a: Actor | null = null;
    let e = s?.id ?? 0;
    const miss = !s;
    for (const x of this.room.actors.values()) {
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
    for (const x of this.room.ents.values()) {
      if (self && x.stuck?.a === self) continue;
      if (this.room.world.solids.has(x.id) || x.v.shape === 'none' || (self ? !this.room.matter.there(x, self) : x.holder || x.v.hidden)) continue;
      if (x.touch && !x.v.model && x.v.mat === 'ghost') continue;
      // A ball is round. In the box around a hill that is the top of a large one, everybody would aim at that hill.
      const h =
        x.v.shape === 'sphere' && !x.v.model
          ? rayBall(x.pos, x.size, yawOf(x), o, d)
          : raySolid(makeSolid(x.id, this.room.matter.kind(x), x.pos, x.size, yawOf(x)), o, d);
      if (h !== null && h < t) {
        t = h;
        a = null;
        e = x.id;
      }
    }
    return { t, a, e, miss: miss && !a && !e };
  }

  /** Nothing solid in between. through: things that don't count, such as the one that is looked at. */
  clear(a: Vec3, b: Vec3, through: number[] = []): boolean {
    const d: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const l = Math.hypot(...d);
    if (l < 0.01) return true;
    return !this.room.world.raycast(a, [d[0] / l, d[1] / l, d[2] / l], l - 0.02, (id) => through.includes(id));
  }
}
