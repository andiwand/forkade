// The legs and eyes of bots and NPCs: they press the same buttons as people do, from the orders of a script.
import { EYE, PLANE, STEER, rideSize, steers, type CharInput, type SolidWorld, type Vec3 } from '../shared/physics.ts';
import { BTN } from '../shared/protocol.ts';
import { turnTo, type Actor, type Ent } from './actors.ts';
import type { Nav } from './nav.ts';

/** What they see of the room. */
export interface Field {
  readonly actors: Map<number, Actor>;
  readonly ents: Map<number, Ent>;
  readonly world: SolidWorld;
  readonly nav: Nav;
  readonly camera: string;
  readonly phase: string;
  readonly ticks: number;
  /** For the script. */
  readonly events: unknown[][];
  rnd(): number;
  canUse(a: Actor, e: Ent, less?: number): boolean;
  /** Nothing solid is between two places. */
  clear(a: Vec3, b: Vec3): boolean;
}

/** What a bot or an NPC presses, from its orders. */
export function think(f: Field, a: Actor, dt: number): CharInput {
  const none = { mx: 0, mz: 0, jump: false, sprint: false };
  a.buttons = a.press;
  a.press = 0;
  if (a.dead || f.phase === 'countdown') return none;
  let out: CharInput = none;
  if (a.useEnt !== null) {
    const e = f.ents.get(a.useEnt);
    if (!e || e.holder) {
      a.useEnt = null;
      a.go = null;
      f.events.push(['arrived', a.id]);
    } else if (f.canUse(a, e, 0.2)) {
      a.go = null;
      a.path = null;
      a.yaw = turnTo(a.yaw, Math.atan2(a.c.x - e.pos[0], a.c.z - e.pos[2]), dt * 10);
      a.buttons |= BTN.use;
      if (a.usedUp) {
        a.usedUp = false;
        a.useEnt = null;
        a.buttons &= ~BTN.use;
        f.events.push(['arrived', a.id]);
      }
      return none;
    } else if (!a.go) a.go = { e: e.id, run: false, near: 0.4 };
  }
  if (a.go) {
    const g = a.go;
    const t: Vec3 | null = g.p ?? (g.a !== undefined ? where(f, g.a) : g.e !== undefined ? (f.ents.get(g.e)?.pos ?? null) : null);
    if (!t) arrive(f, a);
    else {
      const far = Math.hypot(t[0] - a.c.x, t[2] - a.c.z);
      a.pathT -= dt;
      if (far < a.best - 0.3) {
        a.best = far;
        a.bestT = 0;
      } else a.bestT += dt;
      // Long enough for a way around a building. Whoever runs after a person goes on.
      if (a.bestT > 9 && g.a === undefined) {
        if (g.p) a.gaveUp = { p: g.p, at: f.ticks };
        a.useEnt = null;
        a.best = Infinity;
        a.bestT = 0;
        arrive(f, a);
        return out;
      }
      const near = Math.abs(t[1] - a.c.y) < (f.camera === 'side' ? 0.6 : a.ride === 'fly' ? 0.8 : a.ride === 'plane' ? Math.max(1.5, g.near) : 1.5);
      if (far <= g.near && near && a.useEnt === null) arrive(f, a);
      else if (a.ride === 'plane') out = pilot(f, a, t, g.run);
      else if (rideSize(a.ride)) out = steer(a, t, dt);
      else if (f.camera === 'side') out = sideways(f, a, t, g.run);
      else {
        // Who has a way goes on with it for a moment, also to a new place. And not everybody looks for one in the same tick.
        if ((!a.path || a.pathT <= (a.stale ? 0.5 : g.p ? -Infinity : 0)) && f.nav.spent < 5000) {
          a.stale = false;
          a.path = f.nav.path([a.c.x, a.c.y, a.c.z], t, g.near) ?? [t];
          a.pathT = 0.6 + f.rnd() * 0.4;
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
          if (g.p && far > g.near + 0.5) a.gaveUp = { p: g.p, at: f.ticks };
          if (g.p || far < g.near + 1) {
            a.useEnt = null;
            arrive(f, a);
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
            a.side = f.rnd() < 0.5 ? 1 : -1;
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
    const t = f.actors.get(a.attack.a);
    const w = a.weapon;
    if (!t || t.dead || t.hidden || !w) a.attack = null;
    else {
      const to: Vec3 = [t.c.x, t.c.y + 0.9, t.c.z];
      const eye: Vec3 = [a.c.x, a.c.y + EYE, a.c.z];
      const flat = Math.hypot(to[0] - eye[0], to[2] - eye[2]);
      const sees = flat < w.range + 0.5 && f.clear(eye, to);
      a.attack.seen = sees ? a.attack.seen + dt : 0;
      if (f.rnd() < dt * 2.5) a.attack.off = ((f.rnd() - 0.5) * 2 * a.attack.error) / 57.3;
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
function sideways(f: Field, a: Actor, t: Vec3, run: boolean): CharInput {
  const dx = t[0] - a.c.x;
  const up = t[1] - a.c.y;
  const mx = Math.abs(dx) < 0.12 ? 0 : Math.max(-1, Math.min(1, dx * 2));
  const gap = !!mx && f.world.floorAt(a.c.x + Math.sign(mx) * 0.6, 0, a.c.y + 0.3, 0.1) !== f.world.floorAt(a.c.x, 0, a.c.y + 0.3, 0.3);
  const jump = a.c.ground && (up > 0.5 ? Math.abs(dx) < 3 || gap : gap && up > -1);
  if (mx && !a.attack && !a.lookTo) a.yaw = turnTo(a.yaw, mx < 0 ? Math.PI / 2 : -Math.PI / 2, 0.4);
  return { mx, mz: 0, jump, sprint: run };
}

export function arrive(f: Field, a: Actor) {
  a.go = null;
  a.path = null;
  f.events.push(['arrived', a.id]);
}

export function where(f: Field, id: number): Vec3 | null {
  const t = f.actors.get(id);
  return t ? [t.c.x, t.c.y, t.c.z] : null;
}

/** A bot at a wheel or a stick goes straight to its place. The game chooses the way. */
function steer(a: Actor, t: Vec3, dt: number): CharInput {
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
function pilot(f: Field, a: Actor, t: Vec3, run: boolean): CharInput {
  const { c } = a;
  const [dx, dy, dz] = [t[0] - c.x, t[1] - c.y, t[2] - c.z];
  const d = Math.hypot(dx, dz);
  const off = Math.atan2(Math.sin(Math.atan2(-dx, -dz) - c.yaw), Math.cos(Math.atan2(-dx, -dz) - c.yaw));
  const curve = Math.hypot(c.vx, c.vz) / PLANE.turn;
  const wide = d < 2 * curve * Math.abs(Math.sin(off)) + 1 || (d < curve * 2 && Math.abs(off) > 1.6);
  let up = Math.atan2(dy, Math.max(4, d)) * 1.3;
  // Over or under whoever is just ahead.
  for (const o of f.actors.values()) {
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

export function idle(a: Actor) {
  a.go = a.path = a.lookTo = a.useEnt = a.attack = null;
  a.press = 0;
  a.wish = [0, 0];
  a.inputs = [];
}
