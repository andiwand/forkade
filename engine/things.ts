// The things of a room: how they come to be, what a script may change about them, where they lie, fly and stick, and whom they touch.
import {
  HEIGHT,
  RADIUS,
  SolidWorld,
  carry,
  floorSpeed,
  lookDir,
  makeSolid,
  moving,
  newCharState,
  overlaps,
  speedAt,
  stepProp,
  type Solid,
  type Vec3,
} from '../shared/physics.ts';
import { STYLE } from '../shared/animals.ts';
import { isColor } from '../shared/look.ts';
import { PATTERNS, bodyKind } from '../shared/models.ts';
import type { EntView } from '../shared/protocol.ts';
import { wideOf, yawOf, type Actor, type Ent } from './actors.ts';
import { count, finite, r2, r3, r4, vec, words } from './clean.ts';
import type { Room } from './room.ts';

/** So many ropes in one match. */
const ROPES = 60;
const MAX_THINGS = 2000;
/** Turns a place around the upright axis. */
export const rot = (p: Vec3, by: number): Vec3 => [p[0] * Math.cos(by) + p[2] * Math.sin(by), p[1], p[2] * Math.cos(by) - p[0] * Math.sin(by)];

export class Things {
  ents = new Map<number, Ent>();
  world = new SolidWorld();
  /** What stops only loose things. Nothing else needs to know of it, not even the browsers. */
  fences = new SolidWorld();
  /** The things with a rope, and some that had one. */
  private ropes = new Set<number>();
  private room: Room;

  constructor(room: Room) {
    this.room = room;
  }

  kick(e: Ent, v: Vec3, by: Actor | null) {
    const l = e.loose;
    if (!l || e.holder || e.stuck) return;
    l.vx += v[0];
    l.vy += v[1];
    l.vz += v[2];
    l.rest = false;
    if (by) {
      e.thrower = by;
      e.thrownT = this.room.ticks;
    }
  }

  glides(dt: number) {
    for (const e of this.ents.values()) {
      const g = e.glide;
      if (!g) {
        // It has come to a halt. In a pause time goes on without this, so that may be longer ago than a step.
        const s = e.glided >= 0 && e.glided < this.room.ticks && this.world.solids.get(e.id);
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
    e.glided = this.room.ticks;
    const now = this.world.solids.get(e.id);
    if (!was || !now) return;
    moving(was, now, dt);
    for (const a of this.room.actors.values()) {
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
    for (const a of e.loose.rest ? this.room.actors.values() : [])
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

  /** Whether a thing is there at all for somebody: they see it, and nobody has it in the hand. */
  there(e: Ent, a: Actor): boolean {
    return !e.v.hidden && !e.holder && !(e.only && !e.only.has(a.id));
  }

  props(dt: number) {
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
      for (const a of this.room.actors.values()) {
        // What lies in the way as something solid is not kicked around.
        if (a.dead || a.ghost || e.v.solid || !this.there(e, a)) continue;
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
        const own = e.thrower === a && this.room.ticks - e.thrownT < 12;
        if (v > 5.5 && !own) {
          const flat = Math.hypot(rx, rz) || 1;
          this.room.count('throwHit');
          this.room.events.push(['propHit', e.id, a.id, e.thrower?.id ?? null, r2(v), [r3(rx / flat), 0, r3(rz / flat)]]);
          this.room.shown.at('punch', [l.x, l.y, l.z], 0.8);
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
              e.thrownT = this.room.ticks;
            }
            l.rest = false;
          }
        }
      }
      if (l.rest) {
        if (l.y < this.room.killY - 10) continue;
        // The floor below may have gone.
        if ((this.room.ticks + e.id) % 6 === 0) {
          const f = this.world.floorAt(l.x, l.z, l.y + 0.05, l.r * 0.6, e.id);
          if (f === null || f < l.y - 0.02) l.rest = false;
        }
        this.lies(e);
        if (l.rest) continue;
      }
      this.lies(e);
      const hit = stepProp(l, this.world, this.room.move.gravity, dt, this.fences);
      if (hit > 4) this.room.events.push(['propLand', e.id, r2(hit)]);
      e.pos = [l.x, l.y, l.z];
      e.moved = true;
      this.patch(e, 'p', e.pos.map(r2));
      if (l.y < this.room.killY - 10) l.rest = true;
    }
  }

  touches() {
    for (const e of this.ents.values()) {
      if (!e.touch) continue;
      // What floats is there to be taken.
      const near = e.near ?? (e.v.bob ? 0.4 : 0);
      const cos = Math.cos(yawOf(e));
      const sin = Math.sin(yawOf(e));
      for (const a of this.room.actors.values()) {
        const dx = a.c.x - e.pos[0];
        const dz = a.c.z - e.pos[2];
        let inside = !a.dead && this.there(e, a) && a.c.y < e.pos[1] + e.size[1] + 0.1 && a.c.y + HEIGHT * a.scale > e.pos[1];
        const wide = wideOf(a) + near;
        if (inside)
          inside =
            this.kind(e) === 'cyl'
              ? Math.hypot(dx, dz) < e.size[0] / 2 + wide
              : Math.abs(dx * cos - dz * sin) < e.size[0] / 2 + wide && Math.abs(dx * sin + dz * cos) < e.size[2] / 2 + wide;
        if (inside !== e.inside.has(a.id)) {
          if (inside) e.inside.add(a.id);
          else e.inside.delete(a.id);
          this.room.events.push([inside ? 'touch' : 'leave', a.id, e.id]);
        }
      }
    }
  }

  spawn(id: number, o: Record<string, unknown>) {
    if (id < 1) return;
    if (this.ents.size >= MAX_THINGS) {
      return this.room.once('spawn', 'at most ' + MAX_THINGS + ' things');
    }
    const model = typeof o.model === 'string' ? o.model : null;
    const def = this.room.shown.model(model);
    if (model && !def) {
      this.room.error('spawn', 'unknown model "' + model + '"');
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
      near: null,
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

  change(e: Ent, o: Record<string, unknown>) {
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
          if (s !== v) this.room.error('spawn', 'unknown shape "' + words(v, 30) + '"');
          this.patch(e, 'shape', s);
          body = true;
          break;
        }
        case 'model':
          this.patch(e, 'model', typeof v === 'string' && this.room.shown.model(v) ? v : null);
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
            this.room.error('color', 'colours look like "#ff8800", not ' + JSON.stringify(v));
            break;
          }
          this.patch(e, k, v);
          break;
        case 'style': {
          const own: Record<string, string> = {};
          for (const [part, list] of Object.entries(STYLE)) {
            const word = words((v as Record<string, unknown> | null)?.[part], 16);
            if (word) this.room.known('style', list, word);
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
          e.near = typeof v === 'number' ? Math.max(0, Math.min(3, finite(v))) : null;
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
        case 'trail':
          this.patch(e, 'trail', isColor(v) ? v : null);
          break;
        case 'rope': {
          const o = v as { points?: unknown; wide?: unknown; flow?: unknown; to?: unknown } | null;
          // Each one is a mesh that changes all the time, so there are only so many.
          if (o && !e.v.rope) {
            if (this.ropes.size >= ROPES) for (const id of this.ropes) if (!this.ents.get(id)?.v.rope) this.ropes.delete(id);
            if (this.ropes.size >= ROPES) {
              this.room.once('rope', 'at most ' + ROPES + ' ropes');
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
        case 'through':
          this.patch(e, 'through', v === null || v === undefined ? null : count(v));
          break;
        case 'motor':
          this.patch(e, 'motor', v === null ? null : r2(Math.max(0, Math.min(60, Math.abs(finite(v))))));
          break;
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
          if (v) this.room.known('pattern', PATTERNS, words(v, 16));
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

  kind(e: Ent): 'box' | 'cyl' {
    return bodyKind(this.room.shown.model(e.v.model), e.v.shape);
  }

  take(a: Actor, e: Ent, tell: boolean) {
    if (a.hold) this.letGo(a);
    this.stick(e, null);
    a.hold = e;
    e.holder = a;
    e.glide = null;
    this.body(e);
    this.patch(e, 'by', a.pub);
    if (tell) this.room.events.push(['pickup', a.id, e.id]);
    this.room.shown.at('pop', [a.c.x, a.c.y, a.c.z], 0.5, a);
  }

  /** Fixes a thing to a character, or sets it free where it is. */
  stick(e: Ent, a: Actor | null, at: Vec3 = [0, 0, 0], lean: number[] = []) {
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

  letGo(a: Actor, v?: Vec3, tell = true) {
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
      e.thrownT = this.room.ticks;
      this.room.count('throw');
      this.room.shown.at('whoosh', o, 0.6, a);
      this.room.shown.all({ e: 'swing', a: a.pub }, a);
    }
    if (tell) this.room.events.push(['drop', a.id, e.id, !!v]);
  }
}
