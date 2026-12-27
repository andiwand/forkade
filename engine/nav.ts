// Ways for bots and NPCs: A* over a grid of half metres that is looked at only where needed.
import { overlaps, RADIUS, STEP_UP, type SolidWorld, type Vec3 } from '../shared/physics.ts';

const CELL = 0.5;
const LIMIT = 5000;
const DROP = 1.3;
/** So far around a target in something solid it looks for its edge. */
const RINGS = 16;

export class Nav {
  private world: SolidWorld;
  /** Places looked at since the room has set it to 0: it stops asking when a tick has had enough. */
  spent = 0;
  private cache = new Map<number, number | null>();
  constructor(world: SolidWorld) {
    this.world = world;
  }

  /** Forgets what it has seen. The room calls it when the solids have changed. */
  reset() {
    this.cache.clear();
  }

  /** Height of the floor at a cell for somebody who comes from height y; null when one can't stand there. */
  private stand(cx: number, cz: number, y: number): number | null {
    // A number, because this is asked thousands of times for one way.
    const k = ((cx + 4096) * 8192 + (cz + 4096)) * 8192 + Math.round(y * 4) + 4096;
    const known = this.cache.get(k);
    if (known !== undefined) return known;
    const x = cx * CELL;
    const z = cz * CELL;
    let out = this.world.floorAt(x, z, y + STEP_UP, 0.1);
    if (out !== null && out < y - DROP) out = null;
    if (out !== null)
      for (const s of this.world.near(x, z, RADIUS + 0.1)) {
        if (s.y >= out + 1.6 || s.y + s.h <= out + STEP_UP) continue;
        if (!overlaps(s, x, z, RADIUS + 0.03)) continue;
        out = null;
        break;
      }
    this.cache.set(k, out);
    return out;
  }

  /** How near to a target one can stand, in cells: 0 when it is free or far inside of something. */
  private edge(tx: number, tz: number, y: number, h: (x: number, z: number) => number): number {
    const [cx, cz] = [Math.round(tx), Math.round(tz)];
    let best = Infinity;
    // Ring after ring around it, until the next one is farther away than what was found.
    for (let r = 0; r <= RINGS && r - 0.5 <= best; r++)
      for (let dx = -r; dx <= r; dx++)
        for (let dz = -r; dz <= r; dz += Math.abs(dx) === r ? 1 : 2 * r) {
          const d = h(cx + dx, cz + dz);
          if (d < best && this.stand(cx + dx, cz + dz, y) !== null) best = d;
          if (!r) break;
        }
    return best < Infinity ? best : 0;
  }

  /** The corners of a way, or null when there is none. It ends as near to the target as it can. */
  path(from: Vec3, to: Vec3, near = 0.5): Vec3[] | null {
    const sx = Math.round(from[0] / CELL);
    const sz = Math.round(from[2] / CELL);
    const tx = to[0] / CELL;
    const tz = to[2] / CELL;
    type N = { x: number; z: number; y: number; g: number; f: number; up: N | null; done: boolean };
    const nodes = new Map<number, N>();
    const id = (x: number, z: number) => (x + 4096) * 8192 + (z + 4096);
    const h = (x: number, z: number) => {
      const dx = Math.abs(x - tx);
      const dz = Math.abs(z - tz);
      return Math.max(dx, dz) + 0.414 * Math.min(dx, dz);
    };
    // Of ways that are as long, the one that is farther along goes first. Over an open field all of them are.
    const guess = (x: number, z: number) => h(x, z) * 1.01;
    const heap: N[] = [];
    const push = (n: N) => {
      heap.push(n);
      let i = heap.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heap[p]!.f <= n.f) break;
        heap[i] = heap[p]!;
        i = p;
      }
      heap[i] = n;
    };
    const pop = (): N => {
      const top = heap[0]!;
      const last = heap.pop()!;
      if (heap.length) {
        let i = 0;
        for (;;) {
          let c = 2 * i + 1;
          if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1]!.f < heap[c]!.f) c++;
          if (heap[c]!.f >= last.f) break;
          heap[i] = heap[c]!;
          i = c;
        }
        heap[i] = last;
      }
      return top;
    };
    const start: N = { x: sx, z: sz, y: from[1], g: 0, f: h(sx, sz), up: null, done: false };
    nodes.set(id(sx, sz), start);
    push(start);
    let best = start;
    let count = 0;
    // The middle of something solid is never reached: its edge is the end, or all the field would be looked at.
    const enough = Math.max(near / CELL, 0.8, this.edge(tx, tz, to[1], h) + 1e-6);
    while (heap.length && count++ < LIMIT) {
      const n = pop();
      if (n.done) continue;
      n.done = true;
      const left = h(n.x, n.z);
      if (left < h(best.x, best.z)) best = n;
      if (left <= enough) {
        best = n;
        break;
      }
      for (let dx = -1; dx <= 1; dx++)
        for (let dz = -1; dz <= 1; dz++) {
          if (!dx && !dz) continue;
          const x = n.x + dx;
          const z = n.z + dz;
          const y = this.stand(x, z, n.y);
          if (y === null) continue;
          // Not diagonally through a corner.
          if (dx && dz && (this.stand(n.x + dx, n.z, n.y) === null || this.stand(n.x, n.z + dz, n.y) === null)) continue;
          const g = n.g + (dx && dz ? 1.414 : 1) + (y < n.y - STEP_UP ? 2 : 0);
          const k = id(x, z);
          const old = nodes.get(k);
          if (old && old.g <= g) continue;
          const made: N = { x, z, y, g, f: g + guess(x, z), up: n, done: false };
          nodes.set(k, made);
          push(made);
        }
    }
    this.spent += count;
    if (best === start) return null;
    const cells: N[] = [];
    for (let n: N | null = best; n; n = n.up) cells.push(n);
    cells.reverse();
    // Straighten: skip a corner when the straight line to a later one is free.
    const out: Vec3[] = [];
    let at = 0;
    while (at < cells.length - 1) {
      let to2 = Math.min(cells.length - 1, at + 24);
      while (to2 > at + 1 && !this.free(cells[at]!, cells[to2]!)) to2--;
      at = to2;
      const c = cells[at]!;
      out.push([c.x * CELL, c.y, c.z * CELL]);
    }
    return out;
  }

  private free(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): boolean {
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) * 1.5));
    let y = a.y;
    for (let i = 1; i <= n; i++) {
      const s = this.stand(Math.round(a.x + ((b.x - a.x) * i) / n), Math.round(a.z + ((b.z - a.z) * i) / n), y);
      if (s === null || Math.abs(s - y) > STEP_UP) return false;
      y = s;
    }
    return true;
  }
}
