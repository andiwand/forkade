// Ways for bots and NPCs: A* over a grid of half metres that is looked at only where needed.
import { overlaps, RADIUS, STEP_UP, type Solid, type SolidWorld, type Vec3 } from '../shared/physics.ts';

const CELL = 0.5;
/** What it has seen is kept in squares of so many cells, and forgotten square by square. */
const SQUARE = 16;
const square = (cx: number, cz: number) => (Math.floor(cx / SQUARE) + 512) * 1024 + Math.floor(cz / SQUARE) + 512;
const cell = (x: number, z: number) => (x + 4096) * 8192 + (z + 4096);
const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;
/** With so many cells around it, a place is not shut in. */
const POCKET = 120;
/** For so many refreshes it remembers how near to a target it came that can't be reached. */
const REMEMBER = 6;
const LIMIT = 5000;
/** So many cells from a target, a search that had to stop counts too. */
const CLOSE = 8;
const DROP = 1.3;
/** So far around a target in something solid it looks for its edge. */
const RINGS = 16;

export class Nav {
  private world: SolidWorld;
  /** Places looked at since the room has set it to 0: it stops asking when a tick has had enough. */
  spent = 0;
  private cache = new Map<number, Map<number, number | null>>();
  /** Targets that can't be reached: how near one came, in cells, and where, until when that counts, and from which cells.
   *  half: that search stopped before it had seen everything. */
  private failed = new Map<number, { left: number; until: number; at: [number, number]; from: Set<number>; half: boolean }>();
  private age = 0;
  /** Squares in which something solid has changed. */
  private stale = new Set<number>();
  constructor(world: SolidWorld) {
    this.world = world;
    world.onChange = (s) => this.changed(s);
  }

  private changed(s?: Solid) {
    if (!this.cache.size) return;
    // Half the diagonal of a box, and as far as somebody reaches who stands beside it.
    const r = s ? (s.kind === 'cyl' ? s.hx : Math.hypot(s.hx, s.hz)) + RADIUS + 0.1 : Infinity;
    if (!s || r > 40) return this.reset();
    const to = (v: number) => Math.floor(Math.round(v / CELL) / SQUARE) * SQUARE;
    for (let x = to(s.x - r); x <= to(s.x + r); x += SQUARE) for (let z = to(s.z - r); z <= to(s.z + r); z += SQUARE) this.stale.add(square(x, z));
  }

  /** Forgets everything it has seen. */
  reset() {
    this.cache.clear();
    this.stale.clear();
    this.failed.clear();
  }

  /** Forgets what is not true any more. The room calls it now and then, because things that move change all the time. */
  refresh() {
    for (const k of this.stale) this.cache.delete(k);
    this.stale.clear();
    this.age++;
    for (const [k, f] of this.failed) if (f.until <= this.age) this.failed.delete(k);
  }

  /** Height of the floor at a cell for somebody who comes from height y; null when one can't stand there. */
  private stand(cx: number, cz: number, y: number): number | null {
    // A number, because this is asked thousands of times for one way.
    const k = ((cx + 4096) * 8192 + (cz + 4096)) * 8192 + Math.round(y * 4) + 4096;
    const s = square(cx, cz);
    let seen = this.cache.get(s);
    if (!seen) this.cache.set(s, (seen = new Map()));
    const known = seen.get(k);
    if (known !== undefined) return known;
    const x = cx * CELL;
    const z = cz * CELL;
    const near = this.world.near(x, z, RADIUS + 0.1);
    const { ground } = this.world;
    let out = ground !== null && ground <= y + STEP_UP ? ground : null;
    for (const s of near) {
      const top = s.y + s.h;
      if (top <= y + STEP_UP && (out === null || top > out) && overlaps(s, x, z, 0.1)) out = top;
    }
    if (out !== null && out < y - DROP) out = null;
    if (out !== null)
      for (const s of near) {
        if (s.y >= out + 1.6 || s.y + s.h <= out + STEP_UP) continue;
        if (!overlaps(s, x, z, RADIUS + 0.03)) continue;
        out = null;
        break;
      }
    seen.set(k, out);
    return out;
  }

  /** How near to a target one can get, in cells: 0 when it is far inside of something. */
  private edge(tx: number, tz: number, y: number, h: (x: number, z: number) => number, start: number): number {
    const [cx, cz] = [Math.round(tx), Math.round(tz)];
    const shut = new Set<number>();
    for (let again = 0; again < 6; again++) {
      let best = Infinity;
      let at: [number, number] = [cx, cz];
      // Ring after ring around it, until the next one is farther away than what was found.
      for (let r = 0; r <= RINGS && r - 0.5 <= best; r++)
        for (let dx = -r; dx <= r; dx++)
          for (let dz = -r; dz <= r; dz += Math.abs(dx) === r ? 1 : 2 * r) {
            const d = h(cx + dx, cz + dz);
            if (d < best && !shut.has(cell(cx + dx, cz + dz)) && this.stand(cx + dx, cz + dz, y) !== null) [best, at] = [d, [cx + dx, cz + dz]];
            if (!r) break;
          }
      if (best === Infinity) return 0;
      if (!this.pocket(at, y, shut, start)) return best;
    }
    return 0;
  }

  /** Whether nobody can come to a cell from outside: the top of a stump, or a gap between two crates. Its cells go into
   *  `shut`. A small room is none for who starts inside of it. */
  private pocket(at: [number, number], y: number, shut: Set<number>, start: number): boolean {
    const seen = new Set([cell(...at)]);
    const todo: [number, number, number][] = [[...at, this.stand(...at, y)!]];
    for (let n; (n = todo.pop());) {
      if (seen.size > POCKET || seen.has(start)) return false;
      for (const [dx, dz] of SIDES) {
        const [x, z] = [n[0] + dx, n[1] + dz];
        const k = cell(x, z);
        if (seen.has(k)) continue;
        // One comes to it up a step, or down from something higher.
        const from = [this.stand(x, z, n[2]), this.stand(x, z, n[2] + DROP - STEP_UP)].find((f) => f !== null && n[2] - f <= STEP_UP);
        if (from === undefined || from === null) continue;
        seen.add(k);
        todo.push([x, z, from]);
      }
    }
    if (seen.has(start)) return false;
    for (const k of seen) shut.add(k);
    return true;
  }

  /** How near one came to a target in an earlier search that failed, when that says something for who starts here. */
  private tried(goal: number, sx: number, sz: number, h: (x: number, z: number) => number): number | null {
    const f = this.failed.get(goal);
    if (!f) return null;
    // Who leans on the wall there already, maybe in a cell where nobody can stand, gets no nearer.
    if (Math.max(Math.abs(sx - f.at[0]), Math.abs(sz - f.at[1])) <= 1) return Math.max(f.left, h(sx, sz));
    return f.from.has(cell(sx, sz)) || (f.half && h(sx, sz) > f.left + 1) ? f.left : null;
  }

  /** The corners of a way, or null when there is none. It ends as near to the target as it can. */
  path(from: Vec3, to: Vec3, near = 0.5): Vec3[] | null {
    const sx = Math.round(from[0] / CELL);
    const sz = Math.round(from[2] / CELL);
    const tx = to[0] / CELL;
    const tz = to[2] / CELL;
    type N = { x: number; z: number; y: number; g: number; f: number; up: N | null; done: boolean };
    const nodes = new Map<number, N>();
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
    nodes.set(cell(sx, sz), start);
    push(start);
    let best = start;
    let count = 0;
    // The middle of something solid is never reached: its edge is the end, or all the field would be looked at.
    const goal = cell(Math.round(tx), Math.round(tz));
    const enough = Math.max(near / CELL, 0.8, (this.tried(goal, sx, sz, h) ?? this.edge(tx, tz, to[1], h, cell(sx, sz))) + 1e-6);
    let there = false;
    while (heap.length && count++ < LIMIT) {
      const n = pop();
      if (n.done) continue;
      n.done = true;
      const left = h(n.x, n.z);
      if (left < h(best.x, best.z)) best = n;
      if (left <= enough) {
        best = n;
        there = true;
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
          const k = cell(x, z);
          const old = nodes.get(k);
          if (old && old.g <= g) continue;
          const made: N = { x, z, y, g, f: g + guess(x, z), up: n, done: false };
          nodes.set(k, made);
          push(made);
        }
    }
    this.spent += count;
    // One that stopped halfway to a place far away says nothing.
    const left = h(best.x, best.z);
    if (!there && (!heap.length || left < CLOSE))
      this.failed.set(goal, { left, until: this.age + REMEMBER, at: [best.x, best.z], from: new Set(nodes.keys()), half: !!heap.length });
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
