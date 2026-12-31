// Tee Party: minigolf for everybody at once. The balls roll by the rules in this file: flat shapes, heights and small steps.
const FELT = 0.1; // how high the felt lies over the lawn
const BALL = 0.15;
const CUP = 0.31;
const BOARD = 0.14; // half as wide as the boards around a hole
const G = 9.8;
const DRAG = 2.4; // how much speed the felt takes, per second
const WIND = 1.15; // seconds for the hardest putt
const STANCE = 0.62; // how far beside the ball one stands
/** For the first putt, the second one, and so on. */
const POINTS = [10, 7, 5, 4, 3, 2, 1];
const worth = (n) => POINTS[Math.min(n, POINTS.length) - 1];
const speedOf = (pull) => 1 + 10.5 * pull ** 1.3;
const pullOf = (speed) => clamp((speed - 1) / 10.5, 0.02, 1) ** (1 / 1.3);
const COLORS = ['#ff5a4d', '#2f8fff', '#ffc928', '#9b5cff', '#ff7fc0', '#ff8f1f', '#22c7c0', '#f4f1ea'];
const LAWN = '#8ccf6a';
const STONE = '#d8cdb8';
/** A round lane with four corners, as a line. */
const around = (x0, z0, x1, z1) => [x0, z0, x1, z0, x1, z1, x0, z1, x0, z0];
/** The sails of the mill, and the ferry, at a time. */
const MILL = { z: -1.2, hub: 2.32, turn: (t) => t * 52 };
const FERRY = { from: -0.8, to: -3.6, half: 0.95, x: (t) => Math.sin(t * 0.95) * 1.2 };
const LOOP = { z: 0.2, r: 1.25, x: 0.43 };
const BOWL = { x: 0, z: -6.2, r: 3.6, y: 0.12, k: 0.26 };
const RIM = BOWL.y + BOWL.k * BOWL.r;
/** In the middle of the bowl it is flat. */
const PLATE = 1.35;
const LOW = BOWL.y + BOWL.k * PLATE;

/** Places out of a flat list of x and z. */
const pairs = (list = []) => list.flatMap((x, i) => (i % 2 ? [] : [[x, list[i + 1]]]));
// Every hole goes from the tee at z = 8.6 to where z is less. floor: x0, z0, x1, z1, and its height at x0 and z0 with how much
// it rises along x and z. boards: lines of x and z. walls: the same, but one sees something else there. way: how one gets there.
const HOLES = [
  {
    name: 'Round the Corner',
    hint: 'The slanted board helps',
    big: true,
    colors: ['#3fae6a', '#c9874f', '#ff6b5a'],
    cup: [6.4, -4],
    way: [0, 8.6, -0.4, -3.6, 6.4, -4],
    floor: [
      [-2.2, -6.4, 2.2, 10.4],
      [2.2, -6.4, 8.8, -1.6],
    ],
    boards: [[-2.2, -3.4, -2.2, 10.4, 2.2, 10.4, 2.2, -1.6, 8.8, -1.6, 8.8, -6.4, 0.8, -6.4, -2.2, -3.4]],
    crowd: [3.4, -7.6, 1, 0],
  },
  {
    name: 'The Old Mill',
    hint: 'Between the sails',
    // Where something high stands, and how far one goes around it.
    tall: [-2.1, 3.7],
    colors: ['#4bb58a', '#e9dcc0', '#d9534a'],
    cup: [0.35, -7.4],
    way: [0, 8.6, 0, -0.4, 0, -3.6, 0.35, -7.4],
    floor: [
      [-2.2, -10.2, 2.2, -3],
      [-2.2, -1.2, 2.2, 10.4],
      [-2.2, -3, 2.2, -1.2, { y: 0.02, gz: 0.044, flat: true }],
    ],
    boards: [around(-2.2, -10.2, 2.2, 10.4), [-2.2, -1.2, -0.65, -1.2], [0.65, -1.2, 2.2, -1.2], [-2.2, -3, -0.65, -3], [0.65, -3, 2.2, -3]],
    walls: [
      [-0.65, -1.2, -0.65, -3],
      [0.65, -1.2, 0.65, -3],
    ],
    solid: [[-2.2, -3.1, 2.2, -1.1]],
  },
  {
    name: 'Loop the Loop',
    hint: 'Hard enough to get around',
    colors: ['#5b8def', '#ffd23f', '#ff5d8f'],
    cup: [0.5, -6.8],
    way: [0, 8.6, -0.43, 1.2, 0.43, -0.8, 0.5, -6.8],
    floor: [[-2.2, -9.6, 2.2, 10.4]],
    boards: [around(-2.2, -9.6, 2.2, 10.4), [-2.2, 0.2, 2.2, 0.2]],
    loop: true,
    tall: [0.2, 2.3],
  },
  {
    name: 'The Ski Jump',
    hint: 'No brakes!',
    big: true,
    colors: ['#58b9c9', '#ffffff', '#ff8f3c'],
    cup: [0, -6.9],
    way: [0, 8.6, 0, 2, 0, -3.4, 0, -6.9],
    floor: [
      [-2.2, 3.7, 2.2, 10.4],
      [-2.2, 1.3, 2.2, 3.7, { y: 0.88, gz: -0.325 }],
      [-2.8, -9.8, 2.8, -2.1],
    ],
    boards: [
      [-2.2, 1.3, -2.2, 3.7, -2.2, 10.4, 2.2, 10.4, 2.2, 3.7, 2.2, 1.3],
      [-2.8, -2.1, -2.8, -9.8, 2.8, -9.8, 2.8, -2.1],
    ],
    water: [[-9, -2.1, 9, 1.3]],
    crowd: [4.2, -4.6, 0, -1],
  },
  {
    name: 'The Leaning Lawn',
    hint: 'Everything rolls to the left',
    big: true,
    colors: ['#a5c94a', '#8a5a3c', '#7a5cff'],
    cup: [-1, -6.6],
    way: [0, 8.6, 2, 0.6, 1.9, -1.4, -1, -6.6],
    floor: [[-3, -9.4, 3, 10.4, { gx: 0.19, drag: 0.85 }]],
    boards: [around(-3, -9.4, 3, 10.4), [-3, -0.4, 0.9, -0.4]],
    crowd: [-4.2, -4.6, 0, -1],
  },
  {
    name: 'The Ferry',
    hint: 'Wait for the bridge',
    big: true,
    colors: ['#46a86f', '#b5683c', '#ffcf3f'],
    cup: [-0.6, -8],
    way: [0, 8.6, 0, 0, 0, -4.4, -0.6, -8],
    floor: [
      [-2.2, -0.8, 2.2, 10.4],
      [-2.2, -10.4, 2.2, -3.6],
    ],
    boards: [
      [-2.2, -0.8, -2.2, 10.4, 2.2, 10.4, 2.2, -0.8],
      [-2.2, -3.6, -2.2, -10.4, 2.2, -10.4, 2.2, -3.6],
    ],
    water: [[-13, -3.6, 13, -0.8]],
    ferry: true,
    crowd: [3.4, -5.4, 0, -1],
  },
  {
    name: 'Rabbit Holes',
    hint: 'In at red, out at red',
    colors: ['#6abf5e', '#a8703f', '#ff9f43'],
    cup: [1.15, -6.4],
    way: [0, 8.6, -1.5, 1, 1.15, -1.8, 1.15, -6.4],
    floor: [[-2.2, -9.2, 2.2, 10.4]],
    boards: [around(-2.2, -9.2, 2.2, 10.4)],
    walls: [
      [-2.2, 0.5, 2.2, 0.5],
      [-2.2, -1.3, 2.2, -1.3],
    ],
    solid: [[-2.2, -1.5, 2.2, 0.7]],
    holes: [
      { x: -1.5, out: 1.15, color: '#ff4f45' },
      { x: 0.9, out: -1.5, color: '#3b82ff' },
    ],
  },
  {
    name: 'The Whirlpool',
    hint: 'Up the ramp, and round it goes',
    colors: ['#3aa6a0', '#f3e2c0', '#ff6f91'],
    cup: [0, -6.2],
    way: [1.4, 8.6, 1.8, -1.6, 0, -6.2],
    floor: [
      [-0.6, 3.6, 3.5, 10.4],
      [-0.6, -1.2, 3.5, 3.6, { y: RIM, gz: (FELT - RIM) / 4.8 }],
      [-0.6, -5.4, 3.5, -1.2, { y: RIM, bare: true }],
    ],
    boards: [
      [-0.9, -2.76, -0.6, -2.66, -0.6, -1.2, -0.6, 3.6, -0.6, 10.4, 3.5, 10.4, 3.5, 3.6, 3.5, -1.2, 3.5, -5.36],
      [...V.ring(BOWL.r, 24), [BOWL.r, 0, 0]].flatMap((p) => [p[0], p[2] + BOWL.z]),
    ],
    bowl: true,
    crowd: [4.8, -4.4, 0, -1],
  },
  {
    name: 'Bumper Garden',
    hint: 'They kick',
    big: true,
    colors: ['#8e6fd8', '#ffe9c9', '#ff5fa2'],
    cup: [0, -6.6],
    way: [0, 8.6, 1.1, 0, 1.2, -3.4, 0, -6.6],
    floor: [[-3.4, -9.4, 3.4, 10.4]],
    boards: [around(-3.4, -9.4, 3.4, 10.4)],
    bumps: [0, 2.6, -2, 0.6, 2, 0.6, 0, -1.6, -2.1, -3.6, 2.1, -3.6],
    crowd: [4.6, -4.4, 0, -1],
  },
].map((def) => ({ ...def, way: pairs(def.way), bumps: pairs(def.bumps) }));
const BUMP = 0.42;

// --- How a ball rolls ---

/** A hole that is ready to play on. k: how many times larger than usual the balls are. */
function lay(def, k) {
  const wall = (ax, az, bx, bz, more?) => ({
    ax,
    az,
    dx: bx - ax,
    dz: bz - az,
    l: (bx - ax) ** 2 + (bz - az) ** 2,
    x0: Math.min(ax, bx),
    x1: Math.max(ax, bx),
    z0: Math.min(az, bz),
    z1: Math.max(az, bz),
    vx: 0,
    ...more,
  });
  const lines = [...def.boards, ...(def.walls ?? [])];
  // Around the bowl nothing is where the ramp comes in.
  const open = (x, z) => def.bowl && Math.abs(Math.hypot(x, z - BOWL.z) - BOWL.r) < 0.1 && x > -0.75 && x < 3.55 && z > -5.6;
  const list = [];
  for (const l of lines)
    for (let i = 0; i + 3 < l.length; i += 2) if (!open((l[i] + l[i + 2]) / 2, (l[i + 1] + l[i + 3]) / 2)) list.push(wall(l[i], l[i + 1], l[i + 2], l[i + 3]));
  const floor = def.floor.map(([x0, z0, x1, z1, o]) => ({ x0, z0, x1, z1, y: FELT, gx: 0, gz: 0, drag: 1, vx: 0, ...o }));
  const h: any = { def, k, r: BALL * k, cup: CUP * k, walls: list, fixed: list.length, floor, wall };
  if (def.ferry) {
    floor.push({ x0: 0, z0: FERRY.to, x1: 0, z1: FERRY.from, y: FELT, gx: 0, gz: 0, drag: 1, vx: 0 });
    list.push(wall(0, FERRY.to, 0, FERRY.from), wall(0, FERRY.to, 0, FERRY.from));
  }
  if (def.name === 'The Old Mill') list.push(wall(0, MILL.z + 0.26, 0.4, MILL.z + 0.26));
  clock(h, 0);
  h.cy = heightAt(h, def.cup[0], def.cup[1]) ?? FELT;
  return h;
}
/** Puts what moves to where it is at a time. */
function clock(h, t) {
  h.t = t;
  if (h.def.ferry) {
    const x = FERRY.x(t);
    const vx = (FERRY.x(t + 0.01) - x) * 100;
    const f = h.floor[h.floor.length - 1];
    [f.x0, f.x1, f.vx] = [x - FERRY.half, x + FERRY.half, vx];
    for (const k of [0, 1]) {
      const w = h.walls[h.fixed + k];
      w.ax = w.x0 = w.x1 = x + (k * 2 - 1) * FERRY.half;
      w.vx = vx;
    }
  } else if (h.walls.length > h.fixed) {
    // The sail that is lowest just now.
    const a = V.bend(0, ((((MILL.turn(t) + 45) % 90) + 90) % 90) - 45) / 57.3;
    const w = h.walls[h.fixed];
    const x = (MILL.hub - 0.25) * Math.tan(a);
    w.ax = w.x0 = x - 0.12;
    w.x1 = x + 0.12;
    w.dx = 0.24;
    w.l = 0.24 ** 2;
    w.vx = (((MILL.hub - 0.25) / Math.cos(a) ** 2) * MILL.turn(1)) / 57.3;
  }
}

/** The floor under a place that is not higher than y, or null: then it is water. Its height is in found. */
let found = 0;
const FLAT = { gx: 0, gz: 0, drag: 0.8, vx: 0 };
function floorOf(h, x, z, y) {
  if (h.def.bowl) {
    const d = Math.hypot(x - BOWL.x, z - BOWL.z);
    if (d < BOWL.r) {
      found = BOWL.y + BOWL.k * Math.max(d, PLATE);
      return d < PLATE ? FLAT : BOWL;
    }
  }
  let best = null;
  for (const f of h.floor) {
    if (x < f.x0 || x > f.x1 || z < f.z0 || z > f.z1) continue;
    const at = f.y + f.gx * (x - f.x0) + f.gz * (z - f.z0);
    if (at <= y && (!best || at > found)) [best, found] = [f, at];
  }
  return best;
}
const heightAt = (h, x, z) => (floorOf(h, x, z, 9) ? found : null);

const newBall = (x, y, z) => ({ x, y, z, vx: 0, vy: 0, vz: 0, still: true, out: false, in: false, over: 0, fall: 0, loop: null, tube: null });
const pace = (b) => (b.loop ? Math.abs(b.loop.v) + 1 : b.tube ? 5 : b.y > (b.low ?? b.y) + 0.05 ? 5 : Math.hypot(b.vx, b.vz));

/** One small step of a ball, at most 14 cm. tell hears what happens: how hard, and what. */
function roll(h, b, dt: number, tell?) {
  if (b.in || b.out) return;
  if (b.loop) return ride(b, dt);
  if (b.tube) {
    if ((b.tube.left -= dt) > 0) return;
    Object.assign(b, { x: b.tube.to.out, z: -1.3 - BOARD - h.r - 0.05, vx: 0, vz: -Math.max(2.4, b.tube.v * 0.8), tube: null });
    tell?.('pop', 3);
    return;
  }
  const { r } = h;
  const f = floorOf(h, b.x, b.z, b.y + 0.2);
  b.low = f ? found : -9;
  if (f && b.y <= found + 0.03 && b.vy <= 0.4 + Math.abs((f.gx ?? 0.3) * b.vx + (f.gz ?? 0.3) * b.vz)) {
    // On the floor.
    if (b.vy < -1.6 && b.y < found) {
      tell?.('land', -b.vy);
      b.y = found;
      b.vy *= -0.32;
      b.vx *= 0.86;
      b.vz *= 0.86;
    } else {
      b.y = found;
      let { gx, gz, drag } = f;
      if (f === BOWL) {
        const d = Math.hypot(b.x - BOWL.x, b.z - BOWL.z) || 1;
        [gx, gz, drag] = [(BOWL.k * (b.x - BOWL.x)) / d, (BOWL.k * (b.z - BOWL.z)) / d, 0.24];
      }
      const pull = (G * 5) / 7;
      if (b.still) {
        if (f.vx) b.x += f.vx * dt;
        return;
      }
      b.vx -= gx * pull * dt;
      b.vz -= gz * pull * dt;
      // On the ferry the felt moves.
      const [ox, oz] = [b.vx - (f.vx ?? 0), b.vz];
      const v = Math.hypot(ox, oz);
      const slower = (DRAG * drag + 0.1 * v) * dt;
      if (v <= slower + 0.02 && Math.hypot(gx, gz) * pull < DRAG * drag) {
        [b.vx, b.vz, b.vy, b.still] = [0, 0, 0, true];
        return;
      }
      const left = Math.max(0, 1 - slower / (v || 1));
      b.vx = ox * left + (f.vx ?? 0);
      b.vz = oz * left;
      b.vy = gx * b.vx + gz * b.vz;
    }
  } else {
    b.still = false;
    b.vy -= G * dt;
  }
  b.x += b.vx * dt;
  b.z += b.vz * dt;
  b.y += b.vy * dt;
  if (b.y < -0.42) {
    b.out = true;
    return tell?.('splash', 5);
  }
  // Into the ground of the other side of the water.
  if (b.low < -1 && b.y < -0.02 && floorOf(h, b.x, b.z, 0.5)) {
    b.x -= b.vx * dt * 1.5;
    b.z -= b.vz * dt * 1.5;
    b.vx = b.vz = 0;
  }
  if (h.def.loop && b.vz < -1.2 && b.z < LOOP.z + 0.55 && b.z > LOOP.z && Math.abs(b.x + LOOP.x) < 0.42) {
    b.loop = { a: 0, v: -b.vz };
    return tell?.('loop', 3);
  }
  if (h.def.holes && b.vz < -0.3 && b.z < 0.5 + BOARD + r + 0.05 && b.z > 0)
    for (const to of h.def.holes)
      if (Math.abs(b.x - to.x) < 0.36) {
        b.tube = { to, left: 0.6, v: Math.hypot(b.vx, b.vz) };
        return tell?.('pop', 3);
      }
  for (let i = 0; i < h.def.bumps.length; i++) {
    const [x, z] = h.def.bumps[i];
    if (bounce(b, b.x - x, b.z - z, BUMP + r, 1, 0, 4.6)) tell?.('bump', 5, i);
  }
  for (const w of h.walls) {
    const gap = BOARD + r;
    if (b.x < w.x0 - gap || b.x > w.x1 + gap || b.z < w.z0 - gap || b.z > w.z1 + gap) continue;
    const u = w.l ? clamp(((b.x - w.ax) * w.dx + (b.z - w.az) * w.dz) / w.l, 0, 1) : 0;
    const hit = bounce(b, b.x - w.ax - w.dx * u, b.z - w.az - w.dz * u, gap, 0.74, w.vx, 0);
    if (hit > 0.7) tell?.('wall', hit);
  }
  // The cup. Who is too fast hops over it.
  const [cx, cz] = [b.x - h.def.cup[0], b.z - h.def.cup[1]];
  const d = Math.hypot(cx, cz);
  if (d < h.cup && b.y < h.cy + 0.12) {
    b.still = false;
    b.fall += G * dt;
    b.over += b.fall * dt;
    b.vx -= (cx / h.cup) * 16 * dt;
    b.vz -= (cz / h.cup) * 16 * dt;
    if (b.over > 0.1 * h.k || Math.hypot(b.vx, b.vz) < 0.5) {
      b.in = true;
      tell?.('in', 5);
    }
  } else if (b.over) {
    if (b.over > 0.02) {
      b.vx *= 0.8;
      b.vz *= 0.8;
      b.vy = 1.3;
      b.y += 0.05;
      tell?.('rim', 3);
    }
    b.over = b.fall = 0;
  }
}
/** Off something round: dx and dz come from its middle. Returns how hard, or 0. */
function bounce(b, dx, dz, gap, back, vx, least) {
  const d = Math.hypot(dx, dz);
  if (d >= gap) return 0;
  const [nx, nz] = d > 1e-6 ? [dx / d, dz / d] : [0, 1];
  b.x += nx * (gap - d);
  b.z += nz * (gap - d);
  const v = (b.vx - vx) * nx + b.vz * nz;
  if (v >= 0) return 0;
  const by = Math.max(-v * (1 + back), least - v);
  b.vx += nx * by;
  b.vz += nz * by;
  b.still = false;
  return -v || 0.01;
}
/** Around the loop. Without enough speed it comes back out. */
function ride(b, dt) {
  const l = b.loop;
  const r = LOOP.r - BALL;
  l.v -= Math.sin(l.a) * 7 * dt;
  l.a += (l.v / r) * dt;
  const turn = clamp(l.a, 0, 6.283);
  b.x = -LOOP.x + (2 * LOOP.x * turn) / 6.283;
  b.z = LOOP.z - r * Math.sin(turn) * 0.98;
  b.y = FELT + r * (1 - Math.cos(turn));
  if (l.a > 0 && l.a < 6.283) return;
  // The board lies right under the loop.
  b.z = LOOP.z + (l.a > 0 ? -1 : 1) * (BOARD + BALL + 0.02);
  Object.assign(b, { y: FELT, vx: 0, vy: 0, vz: -l.v, loop: null });
}
/** How many small steps a ball needs in a tick. */
const stepsOf = (b, dt: number) => Math.max(1, Math.ceil((pace(b) * dt) / 0.14));

/** How far it still is to the cup along the way. */
function wayLeft({ cup, way }, x, z) {
  let best = 99;
  let rest = 0;
  for (let i = way.length - 1; i > 0; i--) {
    const [[ax, az], [bx, bz]] = [way[i - 1], way[i]];
    const [dx, dz] = [bx - ax, bz - az];
    const l = Math.hypot(dx, dz);
    const u = clamp(((x - ax) * dx + (z - az) * dz) / (l * l), 0, 1);
    best = Math.min(best, Math.hypot(x - ax - dx * u, z - az - dz * u) * 1.4 + l * (1 - u) + rest);
    rest += l;
  }
  return Math.min(best, Math.hypot(x - cup[0], z - cup[1]) < 1.5 ? Math.hypot(x - cup[0], z - cup[1]) : 99);
}

// --- What it looks like ---

const { ball, cyl, cone, box, ring } = PART;
const BOTH = { both: true };
const MODELS = {
  pin: [
    [0.9, 2.3, 0.1],
    cyl([0, 1.15, 0], [0.06, 2.3, 0.06], '#fff8ec'),
    ball([0, 2.32, 0], [0.12, 0.12, 0.12], '#ffd23f'),
    cone([0.45, 1.95, 0], [0.56, 0.85, 0.04], 'A', { turn: [0, 0, -90] }),
  ],
  mill: [
    [3.4, 5, 1.9],
    box([1.12, 0.75, 0], [1.2, 1.5, 1.8], '#fbf1dc', BOTH),
    box([1.13, 0.2, 0], [1.26, 0.4, 1.88], '#b9a88e', BOTH),
    box([0, 1.36, 0], [3.44, 0.8, 1.8], '#fbf1dc'),
    box([0, 1.02, 0.86], [1.24, 0.16, 0.16], '#8a5a3c'),
    box([0, 1.02, -0.86], [1.24, 0.16, 0.16], '#8a5a3c'),
    box([0, 1.8, 0], [3.6, 0.16, 1.98], '#8a5a3c'),
    cyl([0, 2.5, 0], [2.3, 1.4, 1.7], '#fbf1dc'),
    cone([0, 4.0, 0], [2.9, 1.7, 2.2], 'A'),
    cyl([0, 3.18, 0], [2.42, 0.14, 1.8], '#8a5a3c'),
    ball([0, 4.9, 0], [0.2, 0.2, 0.2], '#ffd23f'),
    cyl([0, 2.32, 0.92], [0.24, 0.5, 0.24], '#8a5a3c', { turn: [90, 0, 0] }),
    box([1.1, 1.36, 0.9], [0.44, 0.44, 0.06], '#ffd98a', { both: true, mat: 'glow' }),
    box([1.1, 1.36, 0.93], [0.06, 0.46, 0.05], '#8a5a3c', BOTH),
    box([1.1, 1.36, 0.93], [0.46, 0.06, 0.05], '#8a5a3c', BOTH),
  ],
  sails: [
    [4.4, 2.2, 0.2],
    cyl([0, 0, 0.03], [0.36, 0.14, 0.36], '#ffd23f', { turn: [90, 0, 0] }),
    ...[0, 90, 180, 270].flatMap((a) => {
      const at = (x, y) => [x * Math.cos(a / 57.3) - y * Math.sin(a / 57.3), x * Math.sin(a / 57.3) + y * Math.cos(a / 57.3), 0];
      return [
        box(at(0, 1.1), [0.09, 2.14, 0.07], '#8a5a3c', { turn: [0, 0, a] }),
        box(at(0.02, 1.36), [0.48, 1.56, 0.03], 'A', { turn: [0, 0, a] }),
        ...[0.7, 1.36, 2.02].map((y) => box(at(0.02, y), [0.52, 0.05, 0.06], '#fff8ec', { turn: [0, 0, a] })),
      ];
    }),
  ],
  looping: [
    [2.2, 2.7, 2.7],
    ...Array.from({ length: 26 }, (_, i) => {
      const a = ((i + 0.5) / 26) * 6.283;
      const r = LOOP.r + 0.03;
      const at = [-LOOP.x + (LOOP.x * a) / 3.1416, LOOP.r - r * Math.cos(a), -r * Math.sin(a)];
      const turn = { turn: [a * 57.3, 0, 0] };
      return [
        box(at, [0.72, 0.06, 0.33], i % 2 ? 'A' : '#ffffff', turn),
        ...[-0.37, 0.37].map((x) => box([at[0] + x, LOOP.r - (r - 0.04) * Math.cos(a), -(r - 0.04) * Math.sin(a)], [0.05, 0.16, 0.33], 'B', turn)),
      ];
    }).flat(),
  ],
  molehill: [
    [5, 1, 2],
    cyl([0, 0, 0], [1.9, 4.9, 1.9], 'A', { turn: [0, 0, 90] }),
    ...[-1.9, -0.7, 0.3, 1.6, 2.1].map((x, i) => ball([x, 0.84 - (i % 2) * 0.1, (i % 3) * 0.3 - 0.3], [0.5, 0.36, 0.5], '#7ed069')),
    ...[-1.3, 0.05, 1.2].flatMap((x, i) => [
      cyl([x, 1, 0.1], [0.04, 0.3, 0.04], '#4f9455'),
      ball([x, 1.18, 0.1], [0.2, 0.14, 0.2], ['#ffffff', '#ffd23f', '#ff8fc0'][i]),
    ]),
  ],
  burrow: [
    [1, 0.9, 0.6],
    cyl([0, 0.24, 0], [0.98, 0.6, 0.98], 'A', { turn: [90, 0, 0] }),
    cyl([0, 0.24, 0], [0.76, 0.64, 0.76], '#33241f', { turn: [90, 0, 0] }),
  ],
  bumper: [
    [0.84, 0.75, 0.84],
    cyl([0, 0.2, 0], [0.78, 0.4, 0.78], '#fff8ec'),
    ring([0, 0.26, 0], [0.88, 0.14, 0.88], 'A'),
    cyl([0, 0.5, 0], [0.66, 0.12, 0.66], 'A'),
    ball([0, 0.55, 0], [0.5, 0.3, 0.5], '#ffffff'),
  ],
  kiosk: [
    [4, 3.9, 3],
    box([0, 0.6, 0], [3.6, 1.2, 2.6], 'A'),
    box([0, 1.22, 0], [3.8, 0.12, 2.8], '#fff3dc'),
    box([1.7, 1.9, 1.2], [0.14, 1.4, 0.14], '#8a5a3c', BOTH),
    box([0, 1.9, -1.2], [3.5, 1.4, 0.12], '#fff3dc'),
    ...Array.from({ length: 8 }, (_, i) => box([-1.75 + i * 0.5, 2.72, 0], [0.5, 0.12, 3.2], i % 2 ? '#ffffff' : 'B')),
    ...Array.from({ length: 8 }, (_, i) => ball([-1.75 + i * 0.5, 2.62, 1.6], [0.48, 0.3, 0.14], i % 2 ? '#ffffff' : 'B')),
    ball([0, 3.3, 0], [1.1, 1.1, 1.1], '#ffffff'),
    ...[-1.2, -0.4, 0.4, 1.2].map((x, i) => cyl([x, 1.5, 0.9], [0.22, 0.44, 0.22], COLORS[i])),
  ],
};

defineGame({
  name: 'Tee Party',
  about:
    'Minigolf for everybody at once. Nobody waits, and balls bump: knock the others off the line, or into the pond. Few putts make many points, and the last hole has giant balls.',
  story: `
    You play minigolf in a park, all at once, and the balls bump into each other.
    Aim: most points after a few holes. The fewer putts, the more points.

    1. One sees the whole hole for a moment, and then one's own ball. The holes are in another order each time, each with a trick of its own:
       a mill, a loop, a ferry, a ski jump, bumpers.
    2. Nobody waits for a turn. Hold to draw back, let go to putt, and go on as soon as the ball is slow. Dots show the first part of the way.
    3. Balls knock each other away, off the line or closer to the cup. Too fast, and the ball hops over the cup.
    4. A ball in the water comes back to where it lay. That costs a putt, but not when somebody else has pushed it in.
    5. Who is in stands beside the green. The first one gets a little more. When most are in, the others have to hurry.
    6. The last hole has giant balls, and its putts count double.

    Tense: a careful putt, or a hard one before the others are in the way? Wait for the mill, or go now?
    The end: a hole ends when all balls are in or the time is up. Who is not in gets nothing for it, and is back for the next one.
    In teams: only the best ball of each team counts, so the rest can get in the way of the other team.
    Never: waiting for one's turn. A ball that is knocked away before its first putt, or right where it came back from the water.
  `,
  realm: 'plaza',
  rating: 'everyone',
  players: { min: 1, max: 8, fill: 6 },
  modes: ['alone', 'teams'],
  use: [rounds({ count: 6, seconds: 45, ready: 5, pause: 3.5, banner: false, reason: 'All balls are in the shed' })],
  controls: [
    { key: 'Hold Click', label: 'Putt: the longer you hold, the harder' },
    { key: 'A D', label: 'Turn a little' },
    { key: 'Space', label: 'Face the way to the hole' },
  ],
  devices: { phone: 'good', tablet: 'good', laptop: 'good', gamepad: 'good' },
  tags: ['golf', 'balls', 'aiming'],

  setup(game) {
    game.world({
      ground: { on: false },
      water: { on: true, level: -0.34, waves: 0.03, color: '#3fb4cf' },
      sky: { top: '#4f9fe4', bottom: '#ffeccb', clouds: true },
      fog: { color: '#d3ebf0', near: 60, far: 170 },
      sun: { color: '#ffe9c0', intensity: 3, dir: [-0.55, 0.75, 0.45] },
      ambient: { sky: '#dff0ff', ground: '#9cb07c', intensity: 1.35 },
    });
    game.models(MODELS);
    // The last hole is one that is fine for giant balls.
    const last = pick(HOLES.filter((h) => h.big));
    const plan = shuffle(HOLES.filter((h) => h !== last));
    while (plan.length < game.rounds - 1) plan.push(...shuffle(HOLES.filter((h) => h !== last)));
    game.state = { plan: [...plan.slice(0, game.rounds - 1), last], h: null, first: Math.floor(rand(8)), jobs: 0 };
    this.park(game);
    const kinds = shuffle([0, 1, 2, 3, 4, 5, 6, 7]);
    for (const [i, p] of game.players.entries()) {
      const color = game.teams[p.team]?.color ?? COLORS[i];
      const base = game.spawn({ shape: 'none', size: [1.6, 0.1, 1.6], pos: [i * 2, -0.1, 12], solid: true });
      const thing = game.spawn({ model: 'ball', pos: [0, -5, 0], color, color2: game.teams.length ? COLORS[(i * 3 + 2) % 8] : '#ffffff', hidden: true });
      p.data = { color, base, thing, b: null, putts: 0, mode: 'watch', wind: 0, tries: 3 + kinds[i], wild: 1.5 - kinds[i] * 0.13, slow: 0.5 + (i % 3) * 0.45 };
      Object.assign(p, { speed: 0, jump: 0, look: { ...p.look, shirt: color }, glow: color });
    }
  },
  /** The shirt is the colour of the ball. */
  onDress(game, { player: p }) {
    p.look = { ...p.look, shirt: p.data.color };
  },
  spawnPoint: (game, p) => [game.players.indexOf(p) * 2, 0, 12, 0],

  // --- The park ---

  /** The lawn with holes cut into it for the water. */
  lawn(game: Game, from, holes, tag?) {
    let list = [from];
    for (const [x0, z0, x1, z1] of holes)
      list = list.flatMap(([a, b, c, d]) => {
        if (x0 >= c || x1 <= a || z0 >= d || z1 <= b) return [[a, b, c, d]];
        const [l, r] = [Math.max(a, x0), Math.min(c, x1)];
        return [
          [a, b, l, d],
          [r, b, c, d],
          [l, b, r, z0],
          [l, z1, r, d],
        ].filter((q) => q[2] - q[0] > 0.01 && q[3] - q[1] > 0.01);
      });
    for (const [a, b, c, d] of list)
      game.spawn({ pos: [(a + c) / 2, -0.8, (b + d) / 2], size: [c - a, 0.8, d - b], color: LAWN, pattern: tag ? 'carpet' : 'grass', tag });
    // Stones along the water.
    for (const [a, b, c, d] of holes)
      for (const [x, z, w, l] of [
        [(a + c) / 2, b - 0.1, c - a + 0.48, 0.28],
        [(a + c) / 2, d + 0.1, c - a + 0.48, 0.28],
        [a - 0.1, (b + d) / 2, 0.28, d - b - 0.08],
        [c + 0.1, (b + d) / 2, 0.28, d - b - 0.08],
      ])
        game.spawn({ pos: [x, -0.7, z], size: [w, 0.75, l], color: STONE, tag });
  },
  /** What stays for the whole match. */
  park(game: Game) {
    this.lawn(
      game,
      [-80, -80, 80, 80],
      [
        [-14, -14, 14, 14],
        [-27, -25, -17, -16],
      ],
    );
    for (const [x, z, turn] of [
      [-23, -20, 40],
      [-20.5, -22, 200],
    ])
      game.spawn({ model: 'duck', pos: [x, -0.42, z], turn, color: '#ffd23f', bob: 0.05 });
    game.spawn({ model: 'kiosk', pos: [18, 0, -9], turn: -115, color: '#ff8f7a', color2: '#ff5a4d' });
    for (const [x, z, turn] of [
      [17, 0, 90],
      [17, 4, 90],
      [-17, 2, -90],
      [-17, -5, -90],
    ])
      game.spawn({ model: 'bench', pos: [x, 0, z], turn, solid: false });
    const green = ['#6fb558', '#8cc860', '#5aa361', '#a3cf63'];
    for (let i = 0; i < 46; i++) {
      const pos = V.circle(rand(22, 46), i, 46);
      if (V.flat(pos, [18, 0, -9]) < 6 || V.flat(pos, [-22, 0, -20.5]) < 9) continue;
      const k = rand(0.9, 1.6);
      game.spawn({ model: pick(['tree', 'tree', 'pine']), pos, turn: rand(360), size: [2.6 * k, 4.2 * k, 2.6 * k], color: pick(green), solid: false });
    }
    for (let i = 0; i < 9; i++)
      game.spawn({ shape: 'sphere', pos: V.circle(88, i, 9, -16), size: [70, 26 + (i % 3) * 7, 44], turn: i * -40 + 90, color: i % 2 ? '#93c47a' : '#7fb673' });
    for (const p of V.ring(19.5, 26))
      if (V.flat(p, [18, 0, -9]) > 4 && V.flat(p, [-20, 0, -20]) > 9) game.spawn({ model: 'bush', pos: p, turn: rand(360), color: pick(green) });
  },

  /** Builds a hole with everything around it. */
  build(game: Game, def, big) {
    const s = game.state;
    game.clear('hole');
    const h: any = (s.h = lay(def, big ? 2.2 : 1));
    const [felt, wood, accent] = def.colors;
    const tag = 'hole';
    this.lawn(game, [-14, -14, 14, 14], def.water ?? [], tag);
    for (const f of def.floor) {
      const [x0, z0, x1, z1, o = {}] = f;
      if (o.bare) continue;
      this.slab(
        game,
        [(x0 + x1) / 2, 0, (z0 + z1) / 2],
        [x1 - x0, z1 - z0],
        heightAt(h, (x0 + x1) / 2, (z0 + z1) / 2),
        o.gx ?? 0,
        (o.flat ? 0 : o.gz) ?? 0,
        felt,
      );
    }
    if (def.bowl) this.bowl(game, felt);
    // The boards follow the floor up and down, with a post at each corner.
    const posts = new Set();
    for (const l of def.boards) {
      for (let i = 0; i + 3 < l.length; i += 2) {
        const [a, b] = [
          [l[i], 0, l[i + 1]],
          [l[i + 2], 0, l[i + 3]],
        ];
        if (!h.walls.some((w) => Math.hypot(w.ax - a[0], w.az - a[2]) + Math.hypot(w.ax + w.dx - b[0], w.az + w.dz - b[2]) < 0.01)) continue;
        const long = V.dist(a, b);
        const near = (p, q) =>
          def.bowl && l.length > 30 ? RIM : (heightAt(h, p[0] + (q[0] - p[0]) * (0.05 / long), p[2] + (q[2] - p[2]) * (0.05 / long)) ?? FELT);
        const [ya, yb] = [near(a, b), near(b, a)];
        const high = Math.max(ya, yb) + 0.46;
        const lean = Math.atan2(yb - ya, long);
        const mid = V.lerp(a, b, 0.5);
        const pos = V.go(V.at(mid, (ya + yb) / 2 + 0.26 - high * Math.cos(lean)), V.turn(a, b), high * Math.sin(lean));
        game.spawn({ pos, turn: V.turn(a, b), tilt: [lean * 57.3, 0, 0], size: [BOARD * 2, high, long / Math.cos(lean)], color: wood, tag });
        for (const [p, y] of [
          [a, ya],
          [b, yb],
        ] as [Pos, number][]) {
          const key = p[0].toFixed(1) + ',' + p[2].toFixed(1);
          if (posts.has(key) || (def.bowl && l.length > 30 && i % 8)) continue;
          posts.add(key);
          game.spawn({ shape: 'cyl', pos: V.at(p, -0.75), size: [0.4, y + 1.08, 0.4], color: accent, tag });
        }
      }
    }
    this.extras(game, def, accent, tag);
    // The cup and its flag.
    const [x, z] = def.cup;
    const tilt = def.name === 'The Leaning Lawn' ? [0, 0, Math.atan(0.19) * 57.3] : null;
    const y = h.cy;
    game.spawn({ shape: 'cyl', pos: [x, y - 0.02, z], tilt, size: [h.cup * 2, 0.035, h.cup * 2], color: '#26352b', tag });
    game.spawn({ shape: 'ring', pos: [x, y - 0.02, z], tilt, size: [h.cup * 2 + 0.1, 0.07, h.cup * 2 + 0.1], color: '#ffffff', tag });
    s.pin = game.spawn({ model: 'pin', pos: [x, y - 0.05, z], color: accent, tag });
    s.pinAt = [x, y - 0.05, z];
    s.up = false;
    // Flowers, and not on the way.
    const free = (p, gap) =>
      ![...def.floor.map((f) => f.slice(0, 4)), ...(def.water ?? []), ...(def.bowl ? [[-3.6, -9.8, 3.6, -2.6]] : [])].some(
        ([a, b, c, d]) => p[0] > a - gap && p[0] < c + gap && p[2] > b - gap && p[2] < d + gap,
      );
    for (let i = 0; i < 80; i++) {
      const at = [rand(-13, 13), 0, rand(-13, 13)];
      const [cx, cz] = def.crowd ?? [3.4, def.cup[1]];
      if (!free(at, i < 12 ? 1.9 : 0.6) || V.flat(at, [cx, 0, cz]) < 5) continue;
      if (i < 12) game.spawn({ model: 'bush', pos: at, turn: rand(360), color: pick(['#6fb558', '#8cc860', '#5aa361']), tag });
      else
        game.spawn({
          model: 'flower',
          pos: at,
          turn: rand(360),
          size: V.scale([0.3, 0.5, 0.3], rand(0.9, 1.5)),
          color: pick([accent, '#ffffff', '#ffd23f', '#ff9ecb']),
          tag,
        });
    }
  },
  /** A piece of felt, flat or leaning. */
  slab(game: Game, at, [w, d], y, gx, gz, color) {
    // The boards hide what is under one that leans sideways.
    const deep = gx ? 0.25 : y + 0.35 + Math.abs(gz * d) / 2;
    const [a, b] = [-Math.atan(gz), Math.atan(gx)];
    // It leans around the middle of its bottom.
    const pos = [at[0] + Math.sin(b) * deep, y - Math.cos(a) * Math.cos(b) * deep, at[2] - Math.sin(a) * deep];
    game.spawn({ pos, tilt: gx || gz ? [a * 57.3, 0, b * 57.3] : null, size: [w / Math.cos(b), deep, d / Math.cos(a)], color, pattern: 'carpet', tag: 'hole' });
  },
  bowl(game: Game, felt) {
    const n = 24;
    const a = Math.atan(BOWL.k);
    const deep = 0.4;
    for (let i = 0; i < n; i++) {
      const turn = (i + 0.5) * (360 / n);
      const mid = V.go([BOWL.x, BOWL.y + (BOWL.k * BOWL.r) / 2 - Math.cos(a) * deep, BOWL.z], turn, BOWL.r / 2 - Math.sin(a) * deep);
      const size = [BOWL.r * Math.tan(Math.PI / n) * 2 + 0.03, deep, BOWL.r / Math.cos(a)];
      game.spawn({ pos: mid, turn, tilt: [a * 57.3, 0, 0], size, color: i % 2 ? felt : '#48b8b1', pattern: 'carpet', tag: 'hole' });
    }
    game.spawn({
      shape: 'cyl',
      pos: [BOWL.x, LOW - 0.3, BOWL.z],
      size: [PLATE * 2 + 0.04, 0.3, PLATE * 2 + 0.04],
      color: '#57c7bd',
      pattern: 'carpet',
      tag: 'hole',
    });
    // The way in, up to the round edge.
    for (let i = 0; i < 12; i++) {
      const wide = 4.1 / 12;
      const x = -0.6 + (i + 0.5) * wide;
      const to = BOWL.z + Math.sqrt(BOWL.r ** 2 - x ** 2) - 0.05;
      game.spawn({ pos: [x, 0, (to - 1.2) / 2], size: [wide, RIM - 0.004, -1.2 - to], color: felt, pattern: 'carpet', tag: 'hole' });
    }
  },
  extras(game: Game, def, accent, tag) {
    const s = game.state;
    s.sails = s.ferry = null;
    s.bumps = [];
    if (def.name === 'The Old Mill') {
      game.spawn({ model: 'mill', pos: [0, 0, MILL.z - 0.9], color: accent, tag });
      s.sails = game.spawn({ model: 'sails', pos: [0, MILL.hub, MILL.z + 0.26], color: '#ff8f7a', tag });
    }
    if (def.loop) game.spawn({ model: 'looping', pos: [0, FELT, LOOP.z], color: accent, color2: '#ffd23f', tag });
    if (def.ferry) {
      s.ferry = game.spawn({
        pos: [0, -0.14, (FERRY.from + FERRY.to) / 2],
        size: [FERRY.half * 2 + 0.1, 0.24, FERRY.from - FERRY.to - 0.06],
        color: '#d79a5b',
        pattern: 'planks',
        tag,
      });
      for (const k of [-1, 1])
        game.spawn({ on: s.ferry, pos: [k * FERRY.half, -0.1, (FERRY.from + FERRY.to) / 2], size: [0.2, 0.48, 2.7], color: accent, tag });
    }
    if (def.holes) {
      game.spawn({ model: 'molehill', pos: [0, 0, -0.4], color: '#5fb352', tag });
      for (const { x, out, color } of def.holes) {
        game.spawn({ model: 'burrow', pos: [x, FELT, 0.42], color, tag });
        game.spawn({ model: 'burrow', pos: [out, FELT, -1.22], color, tag });
      }
    }
    for (const [x, z] of def.bumps) s.bumps.push(game.spawn({ model: 'bumper', pos: [x, FELT, z], color: accent, tag }));
    if (def.name === 'Round the Corner') {
      game.spawn({ model: 'rock', pos: [-1.75, 0, -5.9], size: [1.5, 0.9, 1.3], color: STONE, solid: false, tag });
      game.spawn({ model: 'bush', pos: [-0.9, 0.05, -6.05], size: [0.9, 0.7, 0.8], color: '#6fb558', tag });
      game.spawn({ model: 'bush', pos: [-1.95, 0.05, -4.9], size: [0.8, 0.7, 0.9], color: '#8cc860', tag });
    }
  },

  // --- A hole begins and ends ---

  onRound(game, { round }) {
    const s = game.state;
    const def = s.plan[round - 1];
    const big = round === game.rounds && round > 1;
    this.build(game, def, big);
    Object.assign(s, { t: 0, big, in: [], hurry: false });
    clock(s.h, 0);
    const n = game.players.length;
    const [tx, tz] = def.way[0];
    const cols = Math.min(big ? 3 : 4, n);
    for (const [i, p] of game.players.entries()) {
      const d = p.data;
      // Another place at the tee for each hole.
      const k = (i + s.first + round * 3) % n;
      const row = Math.floor(k / cols);
      const x = tx + ((k % cols) - (Math.min(cols, n - row * cols) - 1) / 2) * (big ? 1.45 : 1.05);
      const z = tz + (big ? row * 1.45 - 1.65 : row * 1.3 - 0.65);
      d.b = newBall(x, heightAt(s.h, x, z), z);
      Object.assign(d.b, { p, safe: Infinity, last: null, hit: null });
      Object.assign(d, { putts: 0, done: 0, wind: 0, plan: null, hop: null, first: false });
      Object.assign(d.thing, { hidden: false, size: [s.h.r * 2, s.h.r * 2, s.h.r * 2] });
      d.thing.pos = [x, d.b.y, z];
      this.dots(game, p, null);
      p.pose = 'stand';
      p.emote('wave', 0.01);
      p.give(null);
      this.stand(game, p, V.turn([x, 0, z], [def.way[1][0] * 0.5 + x * 0.5, 0, def.way[1][1]]));
      p.camera({ at: [def.crowd?.[0] < 0 ? 7 : -7.5, 8.5, 13.5], to: [def.cup[0] * 0.5, 0, -1], fov: 52 });
    }
    // First the whole hole, and then one's own ball: while it counts, one already looks around and aims.
    game.inRound.after((round === 1 ? 6 : 5) - 2.7, () => this.behind(game));
    game.banner(big ? 'Last hole: giant balls!' : 'Hole ' + round + ': ' + def.name, {
      sub: big ? def.name + '. The putts count double' : def.hint,
      color: big ? '#ffd23f' : '#ffffff',
      secs: 2.6,
    });
    if (big) {
      game.sound('horn');
      game.music({ tune: 'cancan', energy: 0.9 });
    }
  },
  /** The view to play with. */
  behind(game: Game) {
    const { big } = game.state;
    for (const p of game.players) p.camera({ follow: p.data.thing, back: big ? 7 : 5.6, up: big ? 3.1 : 2.3 });
  },
  onRoundEnd(game) {
    for (const p of game.players) {
      this.dots(game, p, null);
      if (p.data.mode === 'aim') p.pose = 'stand';
    }
  },
  onTimeUp(game) {
    this.finish(game);
  },
  /** Points for a ball that is in. */
  value: (game: Game, d) => (d.done ? worth(d.putts) * (game.state.big ? 2 : 1) + (d.first ? 1 : 0) : 0),
  finish(game: Game) {
    const s = game.state;
    if (!game.live) return;
    const { players, teams } = game;
    const val = (p) => this.value(game, p.data);
    const best = Math.max(...players.map(val));
    if (!best) return game.endRound({ text: 'Nobody got it in', sub: 'The hole wins' });
    if (!teams.length) {
      const winners = players.filter((p) => val(p) === best);
      const how = Math.min(...winners.map((p) => p.data.putts));
      return game.endRound({ winners, text: winners.map((p) => p.name).join(' and ') + (how > 1 ? ' with ' + how + ' putts' : ': a hole in one!') });
    }
    // The best ball of each team counts.
    const tops = teams.map((_, i) => game.team(i).reduce((a, b) => ((val(b) - val(a) || a.data.done - b.data.done) > 0 ? b : a)));
    // The points of a team are counted as if all teams were as many, so that has to be in the points of the one who gets them.
    const most = Math.max(...teams.map((_, i) => game.team(i).length));
    for (const p of tops) {
      p.score += (val(p) * game.team(p.team).length) / most;
      if (val(p)) p.tip('+' + val(p) + ' for your team');
    }
    const [a, b] = tops.map(val);
    const team = a === b ? undefined : a > b ? 0 : 1;
    game.endRound({
      ...(team === undefined ? { winners: [] } : { team }),
      text: team === undefined ? 'As good as each other' : teams[team].name + ': ' + tops[team].name + "'s ball",
      sub: tops.map((p, i) => teams[i].name + ' +' + val(p)).join(', '),
    });
  },

  // --- Balls ---

  tick(game, dt) {
    const s = game.state;
    const { h } = s;
    if (!h || !game.players[0].data.b) return;
    clock(h, (s.t += dt));
    // The picture of a tilt comes a bit late, so it goes ahead.
    if (s.sails) s.sails.tilt = [0, 0, ((MILL.turn(s.t + 0.085) + 180) % 360) - 180];
    if (s.ferry) s.ferry.moveTo([FERRY.x(s.t), s.ferry.pos[1], s.ferry.pos[2]], dt);
    const balls = game.players.map((p) => p.data.b);
    this.move(game, h, balls, dt);
    let near = false;
    for (const b of balls) {
      const { thing } = b.p.data;
      if (!b.in && !b.out && Math.hypot(b.x - h.def.cup[0], b.z - h.def.cup[1]) < 2.6) near = true;
      if (thing.hidden !== !!(b.gone || b.tube)) thing.hidden = !!(b.gone || b.tube);
      if (!thing.hidden && (Math.abs(thing.pos[0] - b.x) > 0.002 || Math.abs(thing.pos[1] - b.y) > 0.002 || Math.abs(thing.pos[2] - b.z) > 0.002)) {
        if (b.jump) thing.pos = [b.x, b.y, b.z];
        else thing.moveTo([b.x, b.y, b.z], dt);
      }
      b.jump = false;
    }
    if (near !== s.up) {
      s.up = near;
      s.pin.moveTo(V.add(s.pinAt, [0, near ? 1.5 : 0, 0]), 0.35);
    }
    for (const p of game.players) this.golfer(game, p, dt);
    if (game.live) this.think(game);
  },
  move(game: Game, h, balls, dt: number) {
    const live = balls.filter((b) => !b.gone);
    const n = Math.max(...live.map((b) => (b.still ? 1 : stepsOf(b, dt))), 1);
    for (let i = 0; i < n; i++) {
      for (const b of live) roll(h, b, dt / n, (what, hard, which) => this.heard(game, b, what, hard, which));
      for (let j = 0; j < live.length; j++) for (let k = j + 1; k < live.length; k++) this.knock(game, h, live[j], live[k]);
    }
    for (const b of live) {
      if (b.in) this.holed(game, b);
      else if (b.out) this.lost(game, b);
    }
  },
  /** Two balls meet. A ball that has not been played yet, or that has just come back, is not in the way. */
  knock(game: Game, h, a, b) {
    if (a.in || b.in || a.out || b.out || (a.still && b.still) || a.tube || b.tube || a.loop || b.loop) return;
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const d = Math.hypot(dx, dz);
    if (d >= h.r * 2 || Math.abs(a.y - b.y) > h.r * 1.6) return;
    const now = game.time;
    if (a.safe > now || b.safe > now) {
      // Not before they are apart again.
      for (const o of [a, b]) if (o.safe < Infinity) o.safe = Math.max(o.safe, now + 0.1);
      return;
    }
    const [nx, nz] = d > 1e-6 ? [dx / d, dz / d] : [1, 0];
    const gap = (h.r * 2 - d) / 2;
    a.x -= nx * gap;
    a.z -= nz * gap;
    b.x += nx * gap;
    b.z += nz * gap;
    const [va, vb] = [a.vx * nx + a.vz * nz, b.vx * nx + b.vz * nz];
    const by = (va - vb) * 0.96;
    if (by <= 0) return;
    a.vx -= nx * by;
    a.vz -= nz * by;
    b.vx += nx * by;
    b.vz += nz * by;
    a.still = b.still = false;
    // Whose ball was faster has done it.
    const [one, other] = Math.abs(va) > Math.abs(vb) ? [a, b] : [b, a];
    if (by > 0.6) other.hit = one.p;
    if (by > 0.8) {
      const at = [a.x, a.y, a.z];
      game.synth([{ from: 1500, to: 900, secs: 0.05, type: 'triangle', volume: clamp(by / 6, 0.15, 0.8) }], at);
      if (by > 3) game.fx('sparks', at, { color: '#ffffff', size: 0.5 });
    }
  },
  heard(game: Game, b, what, hard, which) {
    const at = [b.x, b.y, b.z];
    const volume = clamp(hard / 8, 0.1, 0.7);
    if (what === 'wall') game.synth([{ from: 420, to: 180, secs: 0.07, type: 'triangle', volume }], at);
    else if (what === 'land') game.synth([{ from: 220, to: 90, secs: 0.1, type: 'triangle', volume: 0.6 }], at);
    else if (what === 'rim') {
      game.synth([{ from: 900, to: 1300, secs: 0.08, type: 'triangle', volume: 0.4 }], at);
      b.p.tip('Too fast! It hopped over');
    } else if (what === 'pop') game.sound('pop', at, { volume: 0.6 });
    else if (what === 'loop') game.synth([{ from: 300, to: 900, secs: 0.5, type: 'sine', volume: 0.4 }], at);
    else if (what === 'bump') {
      game.state.bumps[which].during(0.2, { shake: 0.6 });
      game.synth([{ from: 260, to: 780, secs: 0.14, type: 'square', volume: 0.3 }], at);
      game.fx('ring', at, { color: game.state.h.def.colors[2], size: 0.6 });
    } else if (what === 'splash') game.fx('splash', [b.x, -0.2, b.z], { size: 1, sound: 'splash' });
  },

  /** Back to where it lay. That costs a putt, but not when somebody else has pushed it. */
  lost(game: Game, b) {
    const { p } = b;
    const d = p.data;
    const by = b.hit;
    b.gone = true;
    if (by) {
      game.feed(by.name + ' sent ' + p.name + ' for a swim');
      by.sound('ding');
      p.tip(by.name + ' pushed you in. That one is free');
    } else {
      d.putts++;
      p.tip('Splash! That costs a putt');
    }
    game.inRound.after(0.9, () => {
      const [x, y, z] = b.last;
      Object.assign(b, newBall(x, y, z), { gone: false, jump: true, safe: Infinity, hit: null });
      game.fx('ring', [x, y + 0.1, z], { color: d.color, size: 0.7, sound: 'pop', volume: 0.4 });
    });
  },
  holed(game: Game, b) {
    const s = game.state;
    const { p } = b;
    const d = p.data;
    b.gone = true;
    // Too late for the points of this hole.
    if (!game.live) return;
    d.done = game.time;
    d.first = !s.in.length;
    s.in.push(p);
    d.plan = null;
    this.dots(game, p, null);
    const at = [b.x, b.y + 0.3, b.z];
    game.synth(
      [0, 1, 2, 3].map((i) => ({ from: 700 - i * 70, to: 500 - i * 60, secs: 0.05, at: i * 0.07, type: 'triangle', volume: 0.6 - i * 0.1 })),
      at,
    );
    const points = this.value(game, d);
    const one = d.putts === 1;
    const text = d.putts + (one ? ' putt' : ' putts') + (d.first ? ', and the first one in' : '');
    if (!game.teams.length) p.gain(points);
    p.banner(one ? 'Hole in one!' : b.hit ? 'In! Thank you, ' + b.hit.name : 'In!', {
      sub: (game.teams.length ? '' : '+' + points + ': ') + text,
      color: one ? '#ffd23f' : '#9be37a',
      secs: 1.8,
    });
    game.fx('confetti', at, { color: d.color, size: one ? 2.4 : 0.8 });
    if (one) {
      game.sound('fanfare');
      game.feed('A hole in one for ' + p.name + '!');
      for (const k of [0.3, 0.6, 0.9])
        game.after(k, () => game.fx('confetti', V.add(at, [rand(-1, 1), 1 + k, rand(-1, 1)]), { color: pick(COLORS), size: 1.6 }));
    } else game.sound('ding', p);
    // To the others beside the green.
    const [x, z, dx, dz] = s.h.def.crowd ?? [3.4, s.h.def.cup[1] + 1.6, 0, -1];
    const k = (s.in.length - 1) * 1.2;
    p.pose = 'stand';
    game.after(0.35, () => {
      if (d.done) this.hop(game, p, [x + dx * k, 0, z + dz * k], 'done');
    });
    const n = game.players.length;
    if (s.in.length === n) return void game.inRound.after(1.2, () => this.finish(game));
    if (!s.hurry && s.in.length >= Math.ceil(n * 0.6)) {
      s.hurry = true;
      if (game.timeLeft > 15) game.setTimer(15);
      for (const o of game.players) if (!o.data.done) o.tip('Most are in. ' + Math.ceil(Math.min(15, game.timeLeft)) + ' seconds left');
    }
  },

  // --- Golfers ---

  /** Whether somebody can stand there. */
  room(h, x, z) {
    if (h.def.solid?.some(([a, b, c, d]) => x > a - 0.3 && x < c + 0.3 && z > b - 0.3 && z < d + 0.3)) return null;
    if (h.def.bumps.some(([a, b]) => Math.hypot(x - a, z - b) < BUMP + 0.3)) return null;
    if (h.def.loop && Math.abs(x) < 1.1 && Math.abs(z - LOOP.z) < 1.5) return null;
    const y = heightAt(h, x, z);
    if (y !== null) {
      // On a board, when the ball lies beside it.
      const on = h.walls.some((w) => {
        const u = w.l ? clamp(((x - w.ax) * w.dx + (z - w.az) * w.dz) / w.l, 0, 1) : 0;
        return Math.hypot(x - w.ax - w.dx * u, z - w.az - w.dz * u) < BOARD + 0.12;
      });
      return on ? y + 0.26 : y;
    }
    return (h.def.water ?? []).some(([a, b, c, d]) => x > a - 0.2 && x < c + 0.2 && z > b - 0.2 && z < d + 0.2) ? null : 0;
  },
  /** Where one stands to putt: on the left of the ball, or on the right when there is no room. */
  stance(game: Game, p: Player) {
    const { b } = p.data;
    const { h } = game.state;
    const side = V.dir(p.turn - 90);
    const far = STANCE + (h.k - 1) * 0.2;
    const see = (k) => this.room(h, b.x - side[0] * k * far, b.z - side[2] * k * far);
    const [left, right] = [see(1), see(-1)];
    // Who is on one side stays there as long as it goes.
    const now = p.pose === 'puttleft' ? (right !== null ? -1 : left !== null ? 1 : -1) : left !== null || right === null ? 1 : -1;
    const pose: Pose = now > 0 ? 'putt' : 'puttleft';
    return { pose, y: (now > 0 ? left : right) ?? b.y };
  },
  /** Puts somebody next to their ball, with the club. */
  stand(game: Game, p: Player, turn?) {
    const d = p.data;
    const { b } = d;
    d.mode = 'aim';
    d.hop = null;
    const { pose, y } = this.stance(game, p);
    d.base.pos = [b.x, y - 0.1, b.z];
    p.teleport([b.x, y, b.z], turn ?? p.turn);
    p.pose = pose;
    if (!p.weapon) p.give({ kind: 'bow', model: 'putter', range: 20, cooldown: WIND });
  },
  /** Everybody gets around in one big jump, like a figure in a board game. */
  hop(game: Game, p: Player, to, then) {
    const d = p.data;
    const from = [...p.pos];
    const far = V.flat(from, to);
    if (then === 'aim' && far < 0.3) return this.stand(game, p);
    d.mode = 'hop';
    d.hop = { from, to, then, at: 0, secs: clamp(0.32 + far * 0.035, 0.35, 0.8), high: 0.8 + far * 0.16 };
    // Around the mill and the loop, not through them.
    const { tall } = game.state.h.def;
    if (tall && (from[2] - tall[0]) * (to[2] - tall[0]) < 0) Object.assign(d.hop, { side: from[0] + to[0] < 0 ? -tall[1] : tall[1], secs: d.hop.secs + 0.35 });
    d.base.pos = V.at(to, -3);
    p.pose = 'stand';
    game.sound('jump', p, { volume: 0.35 });
  },

  golfer(game: Game, p: Player, dt: number) {
    const d = p.data;
    const { b, hop } = d;
    if (hop) {
      const u = Math.min(1, (hop.at += dt) / hop.secs);
      const at = V.lerp(hop.from, hop.to, hop.side ? u * u * (3 - 2 * u) : u);
      if (hop.side) at[0] += (hop.side - at[0]) * Math.sin(u * Math.PI) ** 0.4;
      at[1] += Math.sin(u * Math.PI) * hop.high;
      p.teleport(at);
      if (u < 1) return;
      game.fx('dust', hop.to, { color: '#ffffff', size: 0.4 });
      d.hop = null;
      if (hop.then === 'aim' && !b.in && !b.gone) return this.stand(game, p);
      d.mode = hop.then === 'aim' ? 'watch' : hop.then;
      d.base.pos = V.at(hop.to, hop.to[1] - 0.1);
      p.teleport(hop.to);
      if (d.mode === 'done') {
        p.give(null);
        p.emote(d.putts < 3 ? 'dance' : 'clap', d.putts < 3 ? 6 : 3);
      }
      return;
    }
    const slow = !b.gone && !b.in && !b.tube && !b.loop && pace(b) < 0.3;
    const off = Math.hypot(b.x - p.pos[0], b.z - p.pos[2]);
    if (d.mode === 'watch') {
      if (game.time > (d.swung ?? 0) + 0.55) {
        if (p.pose !== 'stand') p.pose = 'stand';
        if (slow) this.hop(game, p, [b.x, b.y, b.z], 'aim');
      }
    } else if (d.mode === 'aim') {
      if (!slow || b.gone || off > 0.5) {
        // Somebody has knocked it away.
        d.mode = 'watch';
        d.plan = null;
        this.dots(game, p, null);
      } else {
        if (b.still && !h0(game, b).vx) b.last = [b.x, b.y, b.z];
        const { pose, y } = this.stance(game, p);
        if (pose !== p.pose) p.pose = pose;
        const to = [b.x, y - 0.1, b.z];
        if (V.dist(d.base.pos, to) > 0.012) d.base.moveTo(to, dt);
      }
    }
    if (p.isBot) return;
    if (p.input.jump && game.live && p.ready('face', 0.6)) p.teleport(p.pos, V.turn([b.x, 0, b.z], this.next(game, b)));
    // The longer one holds, the harder.
    d.wind = game.live && p.input.primary && !d.done ? Math.min(1, d.wind + dt / WIND) : 0;
    const aims = d.wind > 0.04 && d.mode === 'aim';
    if (!aims) return void (d.dots && this.dots(game, p, null));
    if (p.ready('dots', 0.06)) this.dots(game, p, this.trace(game, b, p.turn, d.wind));
  },
  /** Where to go from here: the last place on the way that one sees, or the cup. */
  next(game: Game, b) {
    const { h } = game.state;
    const { way } = h.def;
    const left = wayLeft(h.def, b.x, b.z);
    const to = way.slice(1).find(([x, z]) => wayLeft(h.def, x, z) < left - 1.2) ?? way[way.length - 1];
    return [to[0], 0, to[1]];
  },

  onLoose(game, { player: p, pull }) {
    const d = p.data;
    this.dots(game, p, null);
    if (p.isBot || !game.live || d.mode !== 'aim' || d.done || pull < 0.04) return;
    this.putt(game, p, p.turn, speedOf(pull));
  },
  putt(game: Game, p: Player, turn, speed) {
    const d = p.data;
    const { b } = d;
    const v = V.scale(V.dir(turn), speed);
    b.last ??= [b.x, b.y, b.z];
    Object.assign(b, { vx: v[0], vz: v[2], vy: 0, still: false, hit: null, safe: game.time + 0.5 });
    d.putts++;
    Object.assign(d, { mode: 'watch', swung: game.time, wind: 0, plan: null });
    game.synth([{ from: 1100, to: 500, secs: 0.05, type: 'triangle', volume: 0.35 + speed / 22 }], p);
  },

  /** The first part of the way of a putt. */
  trace(game: Game, b, turn, pull) {
    const { h, t } = game.state;
    const speed = speedOf(pull);
    const v = V.scale(V.dir(turn), speed);
    const o = Object.assign(newBall(b.x, b.y, b.z), { vx: v[0], vz: v[2], still: false });
    const gap = 0.24 + pull * 0.3;
    const list = [];
    let far = 0;
    for (let i = 0; i < 40 && list.length < 8; i++) {
      const n = stepsOf(o, 1 / 30);
      for (let j = 0; j < n && list.length < 8; j++) {
        const [x, z] = [o.x, o.z];
        roll(h, o, 1 / 30 / n);
        far += Math.hypot(o.x - x, o.z - z);
        if (far > gap * (list.length + 1)) list.push([o.x, o.y + 0.08, o.z]);
      }
      if (o.still || o.in || o.out || o.tube || o.loop) break;
    }
    clock(h, t);
    return { list, pull };
  },
  dots(game: Game, p: Player, way) {
    const d = p.data;
    if (!way) {
      d.dots?.forEach((t) => t.remove());
      d.dots = null;
      return;
    }
    const color = way.pull > 0.8 ? '#ff5a3c' : way.pull > 0.45 ? '#ffb02e' : '#fff27a';
    d.dots ??= Array.from({ length: 8 }, (_, i) =>
      game.spawn({ shape: 'sphere', pos: [0, -4, 0], size: V.scale([1, 1, 1], 0.15 - i * 0.009), color, mat: 'glow', only: p }),
    );
    d.dots.forEach((t, i) => {
      const at = way.list[i];
      if (t.hidden !== !at) t.hidden = !at;
      if (t.color !== color) t.color = color;
      if (at) t.pos = at;
    });
  },

  hud(game, p) {
    const d = p.data;
    const s = game.state;
    if (!s.h) return {};
    const twice = s.big ? 2 : 1;
    const mates = game.teams.length ? game.team(p.team).filter((o) => o !== p && o.data.done) : [];
    const first = best(mates, (p) => -p.data.putts);
    const next = d.putts + 1;
    let objective = 'Hold to draw back, let go to putt';
    if (d.done) objective = 'In with ' + d.putts + (d.putts > 1 ? ' putts' : ' putt') + '. Wait for the others';
    else if (first && first.data.putts <= next) objective = first.name + "'s ball counts for your team. Get in the way of the others!";
    else if (d.putts) objective = 'Putt ' + next + ': ' + worth(next) * twice + ' points when it goes in';
    return { objective, crosshair: false };
  },

  // --- Bots try some putts in their heads, and take the best ---

  bot(game, p) {
    const d = p.data;
    if (!game.live || d.mode !== 'aim' || d.done || d.plan) return;
    const at = game.time + d.slow + rand(0.5, 1.3);
    d.plan = { at, t: game.state.t + at - game.time, tries: 0, best: null, o: null };
  },
  /** A few steps in each tick, for one bot after the other. */
  think(game: Game) {
    const s = game.state;
    const { h, t } = s;
    let steps = 70;
    const all = game.players.filter((p) => p.isBot && p.data.plan);
    for (let i = 0; i < all.length; i++) {
      const p = all[(i + s.jobs) % all.length];
      const { plan } = p.data;
      while (steps > 0 && plan.tries < p.data.tries) steps -= this.imagine(h, p.data, plan);
    }
    s.jobs++;
    clock(h, t);
    for (const p of all) this.act(game, p);
  },
  imagine(h, d, plan) {
    const { b } = d;
    if (!plan.o) {
      // Straight to one of the next places, or anywhere near that.
      const left = wayLeft(h.def, b.x, b.z);
      const to = h.def.way.slice(1).filter(([x, z]) => wayLeft(h.def, x, z) < left - 0.6);
      const [x, z] = to.length ? (chance(0.45) ? to[to.length - 1] : pick(to.slice(0, 2))) : h.def.cup;
      const turn = V.turn([b.x, 0, b.z], [x, 0, z]) + rand(-1, 1) ** 3 * (plan.tries < 2 ? 4 : 28);
      const far = Math.hypot(x - b.x, z - b.z) + (chance(0.4) ? rand(0, 7) : 0);
      const speed = clamp(Math.sqrt(2 * DRAG * 1.12 * far) * rand(0.98, 1.25) + 0.5, 1.2, 11.5);
      const v = V.scale(V.dir(turn), speed);
      plan.o = Object.assign(newBall(b.x, b.y, b.z), { vx: v[0], vz: v[2], still: false });
      Object.assign(plan, { turn, speed, now: plan.t });
    }
    const { o } = plan;
    let used = 0;
    while (used < 24) {
      clock(h, (plan.now += 1 / 30));
      const n = stepsOf(o, 1 / 30);
      for (let j = 0; j < n; j++) roll(h, o, 1 / 30 / n);
      used += n;
      if (!o.still && !o.in && !o.out && plan.now < plan.t + 7) continue;
      const cost = o.in ? -5 : o.out ? 40 : wayLeft(h.def, o.x, o.z);
      if (!plan.best || cost < plan.best.cost) plan.best = { cost, turn: plan.turn, speed: plan.speed };
      plan.tries = o.in ? 99 : plan.tries + 1;
      plan.o = null;
      break;
    }
    return used + 2;
  },
  /** Draws back in time, and lets go. */
  act(game: Game, p: Player) {
    const d = p.data;
    const { plan } = d;
    if (d.mode !== 'aim') return;
    if (!plan.best) return void (plan.at = Math.max(plan.at, game.time + 0.3));
    // The hands are not as good as the head.
    plan.off ??= [(rand(-1, 1) + rand(-1, 1)) * 1.5 * d.wild, 1 + (rand(-1, 1) + rand(-1, 1)) * 0.05 * d.wild];
    const turn = plan.best.turn + plan.off[0];
    const speed = clamp(plan.best.speed * plan.off[1], 1.1, 11.5);
    p.lookAt(V.go([d.b.x, 1, d.b.z], turn, 6));
    if (game.time >= plan.at) this.putt(game, p, turn, speed);
    else if (game.time > plan.at - pullOf(speed) * WIND) p.press('primary');
  },
});
/** The floor that a ball lies on. */
const h0 = (game: Game, b) => floorOf(game.state.h, b.x, b.z, b.y + 0.2) ?? BOWL;
