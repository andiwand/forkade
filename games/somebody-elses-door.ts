// Somebody Else's Door: an institute at night. One hunts, the others run, and everybody has a door that takes all but themselves.
const { box, ball } = PART;

const [HALF_W, HALF_D, HIGH] = [17, 12, 2.9];
const [WALK, FASTER] = [5, 1.2];
/** The two ends of a door are at least so far apart on foot. */
const APART = 12;
/** Seconds: to set one end, until it is shut, for the hunter to get through, dark after each passage, and away after being caught. */
const [SET, CLOSE, SLOW, REST, AWAY] = [1.2, 0.8, 0.8, 1, 4];
/** So near on foot the hunter must be to somebody who goes through, for a lamp. And so near one shuts one's own door. */
const [HUNTED, HAND] = [12, 4];
/** So far ahead of the hunter the red light comes out of the other end of a door, on foot. */
const GLOW = 13;
/** The hunter begins in the courtyard, and waits so many seconds. */
const [COURT, HEAD]: [Pos, number] = [[-4, 0.1, 1.2], 4];
const [TALL, WIDE, SILL] = [2.3, 1.5, 0.95];
const [RED, LAMP, FREE] = ['#ff5a3c', '#fff0c0', '#465663'];
const COLORS = ['#5aaee0', '#e6bd4f', '#74c988', '#b18ce6', '#e88fbb', '#e4e8ec', '#3fc4b4', '#c08a55'];

/** What runners do with their door, for a whole match. nerve: they run when the hunter is so near on foot. slow: seconds until they react. */
const HABITS = [
  { name: 'reader', nerve: 8, slow: 0.35 }, // looks through the glass: is he coming, or after somebody else?
  { name: 'quick', nerve: 10, slow: 0.25 }, // shuts behind the first one, always
  { name: 'patient', nerve: 8, slow: 0.4 }, // wants two lamps
  { name: 'nervous', nerve: 13, slow: 0.3 }, // leaves the door early
];
/** What they do as the hunter: run after the nearest, go through the door with the most lamps, or wait where a door comes out. */
const KINDS = ['chaser', 'warden', 'waiter'];

// The walls: the axis they run along, where, then from and to of each solid piece, and of each one with windows. Openings are where nothing is.
// All lines are on whole metres, for the map below. The two sides are turned against each other.
const WALLS = [-1, 1].flatMap((k): ['x' | 'z', number, number[], number[]][] => [
  ['x', k * HALF_D, [-HALF_W, HALF_W], []],
  ['z', k * HALF_W, [-HALF_D, HALF_D], []],
  ['x', k * 7, [-HALF_W, -15, -13, -9, -7, -6, k * 2, k * 6, 6, 7, 9, 13, 15, HALF_W], [-k, k * 2, -k * 3, -k * 6]],
  ['z', k * 6, [-HALF_D, -11, -9, -7, 7, 9, 11, HALF_D], [-3, 3]],
  ['z', k * 10, [-7, -3, 3, 7], [-3, -1, 1, 3]],
  // The courtyard: one sees right through it.
  ['x', k * 3, [], [-6, k * 3 - 1, k * 3 + 1, 6]],
]);
/** Places for doors: x, z and where they look to. */
const PLACES: [number, number, number, number][] = [
  ...[-1, 1].flatMap((k): [number, number, number, number][] => [
    ...[-14, -9, -3, 3, 9, 14].map((x): [number, number, number, number] => [x, k * HALF_D, 0, -k]),
    ...[-4, 4].map((z): [number, number, number, number] => [k * HALF_W, z, -k, 0]),
    [k * 4, k * 7, 0, -k],
    [k * 10, -k * 5, -k, 0],
  ]),
];
/** More places to run to: the corners of the corridor, the courtyard, and the ways out of the rooms. */
const CORNERS: Pos[] = [-1, 1].flatMap((k): Pos[] => [
  ...[-5, 0, 5].map((z): Pos => [k * 8, 0, z]),
  ...[-6, 6].map((z): Pos => [k * 14, 0, z]),
  ...[-10, 10].map((z): Pos => [k * 6, 0, z]),
  [0, 0, k * 5],
  [k * 3, 0, 0],
]);
const TABLES = [
  [0, -9.5, 4, 1.2],
  [0, 9.5, 4, 1.2],
  [-13.5, 0, 1.2, 4],
  [13.5, 0, 1.2, 4],
];

interface Frame {
  i: number;
  at: Pos;
  n: Pos;
  turn: number;
  /** In front of it, where one stands. */
  spot: Pos;
  /** Some metres away, with it in view and room for the camera behind. null when there is no such place. */
  start: Pos | null;
  /** How far it is on foot from there to everywhere. */
  far: number[];
  owner: Player | null;
  gate: Thing;
  grip: Thing;
  pane: Thing;
  bars: Thing;
  veil: Thing;
  shutter: Thing;
  spill: Thing;
}

// --- The map on which distances on foot are counted: one number for each square metre ---
const [COLS, ROWS] = [HALF_W * 2 + 1, HALF_D * 2 + 1];
const free: boolean[] = [];
/** The nearest free one: whoever leans on a wall is on this side of it. */
const cell = (at: Place) => {
  const [x, , z] = V.at(at);
  const [col, row] = [clamp(Math.round(x), -HALF_W, HALF_W), clamp(Math.round(z), -HALF_D, HALF_D)];
  let [found, least] = [col + HALF_W + (row + HALF_D) * COLS, 99];
  if (free[found]) return found;
  for (let c = col - 1; c <= col + 1; c++)
    for (let r = row - 1; r <= row + 1; r++) {
      const [i, d] = [c + HALF_W + (r + HALF_D) * COLS, (c - x) ** 2 + (r - z) ** 2];
      if (Math.abs(c) < HALF_W && Math.abs(r) < HALF_D && free[i] && d < least) [found, least] = [i, d];
    }
  return found;
};
const field = (from: number): number[] => {
  const far = Array(COLS * ROWS).fill(99);
  const rings: number[][] = [[from]];
  far[from] = 0;
  // In steps of a fifth of a metre: 5 straight, 7 across.
  for (let d = 0; d < rings.length; d++)
    for (const c of rings[d] ?? []) {
      if (far[c] * 5 < d - 0.5) continue;
      for (let k = 0; k < 9; k++) {
        const [dx, dz] = [(k % 3) - 1, Math.floor(k / 3) - 1];
        const [to, cost] = [c + dx + dz * COLS, dx && dz ? 7 : 5];
        if (!free[to] || (d + cost) / 5 >= far[to] - 0.01) continue;
        if (cost === 7 && !(free[c + dx] && free[c + dz * COLS])) continue;
        far[to] = (d + cost) / 5;
        (rings[d + cost] ??= []).push(to);
      }
    }
  return far;
};

const open = (f: Frame) => f.owner?.data.ends.length === 2;
const other = (f: Frame): Frame => f.owner!.data.ends.find((e: Frame) => e !== f);
const hum = (game: Game, at: Place, from: number, to: number, secs: number, volume: number, type: Tone['type'] = 'sawtooth') =>
  game.synth([{ from, to, secs, type, volume, hold: true }], at);

defineGame({
  name: "Somebody Else's Door",
  about:
    'An institute at night. One of you hunts. Everybody else has a door with two ends that takes all the others, but never its owner. Who escapes the hunter through your door lights a lamp on it. Shut it before the hunter comes through, and the lamps are yours.',
  story: `
    An empty institute at night. One of you hunts. There are doors that lead somewhere else, but your own never takes you.
    Aim: let others escape through your door, and shut it before the hunter comes through.

    1. In each round somebody else hunts, and is a little faster than the others.
    2. Set the two ends of your door in two frames. Everybody sees through the glass where it leads.
    3. It takes everybody but you, and the hunter too, only slower. After each passage it is dark for a moment.
    4. Who escapes through it with the hunter near lights a lamp on it. Shut it, and the lamps are yours.
       If the hunter comes through first, they are out, and good for the hunter.
    5. You have to stand near it to shut it. It shuts slowly, and then it is gone: set it somewhere else.

    What one knows of the hunter: steps, a red light that goes ahead, also through the doors, and what one sees through windows and glass.
    Tense: is he coming through, or after somebody else? Shut it now for one lamp, or stay for the second?
    For the hunter: after the one who runs, through the door with the lamps, or to where it comes out?
    The end: everybody has hunted equally often. Being caught costs a point, which the hunter gets, and one is back in seconds. The most points win.
    Never: a match in which somebody never hunts. A hunter without a warning. A door that hides where it leads. A room with only one way out.
  `,
  realm: 'nightwood',
  costume: 'own',
  rating: '12',
  music: { style: 'dark', energy: 0.12, tempo: 54 },
  players: { min: 3, max: 8, fill: 6 },
  use: [bounds({ size: [HALF_W * 2, HALF_D * 2] }), rounds({ count: 6, seconds: 60, pause: 4.5, ready: 3, banner: false, reason: 'Everybody has hunted' })],
  controls: [{ key: 'E', label: 'Set an end of your door (hold), or shut it' }],
  tags: ['chase', 'one against all'],

  // --- The building ---
  setup(game) {
    game.world({
      sky: { top: '#04070d', bottom: '#101c28', stars: true },
      fog: { color: '#1a2632', near: 30, far: 90 },
      sun: { color: '#c3d6ea', intensity: 1.1 },
      ambient: { sky: '#b4c8dc', ground: '#6a7680', intensity: 1.9 },
      ground: { color: '#3b444c', pattern: 'none' },
      air: 'none',
      style: 'soft',
      move: { speed: WALK, sprint: WALK, jump: 0 },
    });
    game.block([0, 0, 0], [HALF_W * 2, 0.04, HALF_D * 2], '#6f7b83', { pattern: 'tiles' });
    game.block([0, 0.02, 0], [12, 0.05, 6], '#4b6656');
    free.splice(0, free.length, ...Array.from({ length: COLS * ROWS }, () => true));
    const block = (x: number, z: number, w: number, d: number) => {
      for (let i = 0; i < free.length; i++)
        if (Math.abs((i % COLS) - HALF_W - x) < w / 2 + 0.3 && Math.abs(Math.floor(i / COLS) - HALF_D - z) < d / 2 + 0.3) free[i] = false;
    };
    const lines = WALLS.flatMap(([along, at, ...kinds]) =>
      kinds.flatMap((list, windows) => list.flatMap((a, i) => (i % 2 ? [] : [{ along, at, a, b: list[i + 1], windows }]))),
    );
    for (const { along, at, a, b, windows } of lines) {
      const [mid, long] = [(a + b) / 2, Math.abs(b - a)];
      const wall = (y: number, h: number, thick: number, color: string, long2 = long, more?: ThingOptions, off = 0) =>
        game.block(along === 'x' ? [mid + off, y, at] : [at, y, mid + off], along === 'x' ? [long2, h, thick] : [thick, h, long2], color, more);
      block(along === 'x' ? mid : at, along === 'x' ? at : mid, along === 'x' ? long : 0.3, along === 'x' ? 0.3 : long);
      if (!windows) wall(0, HIGH, 0.3, '#a5b2bb', long + 0.3);
      else {
        // One looks through, and nobody climbs through.
        wall(0, SILL, 0.24, '#8796a1');
        wall(HIGH - 0.35, 0.35, 0.24, '#8796a1', long, { solid: false });
        for (let k = 0; k <= Math.round(long / 1.5); k++)
          wall(SILL, HIGH - SILL - 0.3, 0.1, '#3a444c', 0.08, { solid: false }, -long / 2 + (k * long) / Math.round(long / 1.5));
      }
    }
    for (const [x, z, w, d] of TABLES) {
      game.block([x, 0, z], [w, 0.8, d], '#6b5c50');
      game.spawn({ model: 'lamp', pos: [x, 0.8, z], size: [0.4, 0.6, 0.4], color: '#c6d6e0', light: { color: '#cfe0ea', power: 8, range: 9 } });
      block(x, z, w, d);
    }
    game.spawn({ model: 'deadtree', pos: [0, 0, 0], color: '#3c4650', solid: true });
    block(0, 0, 0.6, 0.6);
    for (const k of [-1, 1]) game.spawn({ model: 'bookshelf', pos: [k * 16.4, 0, k * -8], turn: k * -90, color: '#3f3a36' });
    // Cold light in the corridor, and in the rooms with tables. The only red is the hunter's.
    for (const [x, , z] of CORNERS.filter((c) => c[0] * c[2] === 0 && Math.abs(c[0]) !== 3))
      game.spawn({ pos: [x, HIGH - 0.1, z], size: [0.9, 0.06, 0.12], color: '#7fb2c8', mat: 'glow', light: { color: '#b5d2e2', power: 10, range: 10 } });

    const rim = (color: Color, mat?: Part['mat'], lit = -1) => [
      box([-WIDE / 2 - 0.09, TALL / 2, 0], [0.18, TALL, 0.2], color, { mat, both: true }),
      box([0, TALL + 0.09, 0], [WIDE + 0.36, 0.18, 0.2], color, { mat }),
      ...(lit < 0
        ? []
        : Array.from({ length: 5 }, (_, i) =>
            ball([(i - 2) * 0.32, TALL + 0.36, -0.04], [0.23, 0.23, 0.16], i < lit ? LAMP : '#161c22', { mat: i < lit ? 'glow' : 'matte' }),
          )),
    ];
    const size: Point = [WIDE + 0.36, TALL + 0.5, 0.2];
    game.model('bare', {
      size,
      solid: null,
      parts: [...rim('A'), box([0, TALL / 2, 0.06], [WIDE, TALL, 0.04], '#26323c'), box([0, TALL + 0.3, 0], [1.1, 0.12, 0.12], '#dff1fa', { mat: 'glow' })],
    });
    for (let lit = 0; lit <= 5; lit++) game.model('gate' + lit, { size, solid: null, parts: rim('A', 'glow', lit) });
    // What the owner has in front of the glass: one still sees through, and nobody thinks that one can walk through.
    game.model('bars', {
      size: [WIDE, TALL, 0.08],
      solid: null,
      parts: [
        box([0, TALL / 2, 0.03], [WIDE, TALL, 0.01], '#05090d', { mat: 'glass' }),
        ...[-0.6, -0.36, -0.12, 0.12, 0.36, 0.6].map((x) => box([x, TALL / 2, 0], [0.05, TALL, 0.05], '#0c1116')),
        ...[0.5, 1.7].map((y) => box([0, y, 0], [WIDE, 0.06, 0.05], '#0c1116')),
      ],
    });
    const frames = PLACES.map(([x, z, nx, nz], i): Frame => {
      const n: Pos = [nx, 0, nz];
      const at = V.add([x, 0, z], V.scale(n, 0.2));
      const turn = V.turn(n);
      const spot = V.add(at, V.scale(n, 0.85));
      const part = (by: number, more: ThingOptions) => game.spawn({ pos: V.add(at, V.scale(n, by)), turn, size: [WIDE, TALL, 0.04], hidden: true, ...more });
      return {
        ...{ i, at, n, turn, spot, start: null, far: field(cell(spot)), owner: null },
        gate: game.spawn({ model: 'bare', pos: at, turn, color: FREE }),
        pane: part(0.05, { mat: 'glow' }),
        bars: part(0.14, { model: 'bars', size: [WIDE, TALL, 0.08], only: [] }),
        veil: part(0.1, { color: '#0a0f14' }),
        shutter: part(0.18, { color: '#6d7a84', mat: 'metal', pattern: 'stripes' }),
        grip: game.spawn({ shape: 'none', pos: V.add(at, V.scale(n, 0.2)), size: [0.6, 1, 0.3], use: 'Set your door here', only: [] }),
        spill: game.spawn({ shape: 'none', pos: V.add(at, V.scale(n, 1.4)), size: [0.1, 1.6, 0.1] }),
      };
    });
    game.spawnPoints = frames.slice(0, 8).map((f) => [f.spot[0], 0.1, f.spot[2], f.turn]);
    // People run first, to learn the door before they hunt.
    const order = [...shuffle(game.players.filter((p) => p.isBot)), ...shuffle(game.players.filter((p) => !p.isBot))];
    const [from, kind] = [randInt(0, HABITS.length - 1), randInt(0, 2)];
    game.players.forEach((p, i) => {
      p.data = { habit: HABITS[(i + from) % HABITS.length], kind: KINDS[(i + kind) % KINDS.length], color: COLORS[i], told: {} };
      p.paint = { top: COLORS[i] };
    });
    // Everybody hunts equally often: twice when there are few.
    game.rounds = order.length * Math.max(1, Math.round(game.rounds / order.length));
    const corners = CORNERS.map((spot) => ({ spot, far: field(cell(spot)), owner: null }));
    game.state = { frames, corners, order, hunter: null, near: Array(COLS * ROWS).fill(99), lamp: null, beam: null };
  },

  /** Once, when the walls stand. */
  starts(game: Game) {
    for (const f of game.state.frames as Frame[]) {
      const places = free.flatMap((ok, i): Pos[] => (ok && f.far[i] > 3 && f.far[i] < 8 ? [[(i % COLS) - HALF_W, 0.1, Math.floor(i / COLS) - HALF_D]] : []));
      const room = (at: Pos) => {
        const away = V.norm(V.sub(V.at(at), V.at(f.at)));
        const eye = V.add(at, [0, 1.5, 0]);
        if (V.dot(away, f.n) < 0.4 || !game.canSee(eye, V.add(f.spot, [0, 1.5, 0]))) return 0;
        return (game.raycast(eye, away, 4.5, { solid: true })?.dist ?? 4.5) + V.dot(away, f.n);
      };
      const at = best(places, room);
      f.start = at && room(at) > 4 ? at : null;
    }
  },
  place: (p: Player, f: Frame) => p.teleport(f.start!, V.turn(f.start!, f.at)),

  onRound(game, { round }) {
    const s = game.state;
    const hunter: Player = (s.hunter = s.order[(round - 1) % s.order.length]);
    for (const f of s.frames as Frame[]) this.clear(f);
    if (round === 1) this.starts(game);
    const far = shuffle((s.frames as Frame[]).filter((f) => f.start && f.far[cell(COURT)] > 11));
    game.players.forEach((p, i) => {
      const is = p === hunter;
      p.role = is ? 'hunter' : 'player';
      Object.assign(p, { hidden: false, ghost: false, speed: is ? FASTER : 1, glow: is ? RED : null });
      p.paint = is ? { top: '#1b1f24', legs: '#1b1f24' } : { top: p.data.color };
      Object.assign(p.data, { ends: [], lit: new Set(), closing: 0, dark: 0, push: 0, block: null, out: 0, heard: 99 });
      Object.assign(p.data, { want: null, wish: 0, goal: null, next: 0, prey: null, work: 0, last: null, stay: 0 });
      p.camera(null);
      if (is) p.teleport(COURT, -90);
      else this.place(p, far[i % far.length]);
      p.banner(is ? 'You hunt' : hunter.name + ' hunts', {
        sub: is ? 'Everybody you touch is a point. Their doors take you too' : 'Set your door in two frames. It takes everybody but you',
        color: is ? RED : p.data.color,
        secs: 4,
      });
    });
    s.lamp?.remove();
    s.beam?.remove();
    s.lamp = game.spawn({ shape: 'none', pos: [0, 0, 0], size: [0.1, 1.8, 0.1], light: { color: RED, power: 60, range: 12 } });
    s.beam = game.spawn({ model: 'beam', color: RED, size: [2.6, 2.6, 6] });
    s.beam.attach(hunter, [0, 1.15, -0.4]);
    this.grips(game);
  },
  onGo(game) {
    const { hunter } = game.state;
    hunter.frozen = true;
    game.inRound.after(HEAD, () => {
      hunter.frozen = false;
      hum(game, hunter, 98, 92, 1.6, 0.4);
      hunter.banner('Go', { color: RED, secs: 1 });
    });
  },

  // --- Doors ---
  clear(f: Frame) {
    f.owner = null;
    Object.assign(f.gate, { model: 'bare', color: FREE });
    f.pane.through = null;
    for (const t of [f.pane, f.bars, f.veil, f.shutter]) t.hidden = true;
    f.spill.light = null;
  },
  /** Who can do what at which frame. The prompt is only there for them. */
  grips(game: Game) {
    const s = game.state;
    for (const f of s.frames as Frame[]) {
      const { owner } = f;
      const own = owner && owner.data.ends.length === 2 && !owner.data.closing;
      const only = owner ? (own ? [owner] : []) : game.players.filter((p) => p !== s.hunter && this.fits(p, f));
      Object.assign(f.grip, own ? { use: 'Shut your door', hold: 0, reach: HAND } : { use: 'Set your door here', hold: SET, reach: 1.9 }, { only });
    }
  },
  fits: (p: Player, f: Frame) => !f.owner && p.data.ends.length < 2 && (p.data.ends as Frame[]).every((e) => e.far[cell(f.spot)] >= APART),
  onWork(game, { thing }) {
    hum(game, thing, 180, 260, SET, 0.25, 'triangle');
  },
  onUse(game, { player, thing }) {
    const f = (game.state.frames as Frame[]).find((x) => x.grip === thing);
    if (!f || !game.live || player.data.out) return;
    if (f.owner === player) this.shut(game, player);
    // Not through the wall that it hangs on.
    else if (V.dot(V.sub(V.at(player), f.at), f.n) > 0) this.set(game, player, f);
  },
  set(game: Game, p: Player, f: Frame) {
    const d = p.data;
    if (!this.fits(p, f)) return;
    f.owner = p;
    d.ends.push(f);
    const both = d.ends.length === 2;
    for (const e of d.ends as Frame[]) {
      Object.assign(e.gate, { model: 'gate0', color: d.color });
      Object.assign(e.pane, { hidden: false, color: both ? d.color : '#26303a' });
      Object.assign(e.bars, { hidden: false, only: [p] });
      if (both) game.fx('ring', e.spot, { color: d.color, size: 1.6 });
      game.synth([{ from: both ? 196 : 147, to: both ? 294 : 147, secs: 0.7, type: 'triangle', volume: 0.4 }], e.at);
    }
    Object.assign(d, { lit: new Set(), closing: 0, dark: 0, stay: game.time });
    if (both && !d.told.open) p.tip('Open for all others. Stay near, and shut it when somebody has come through');
    if (!both) p.tip('Now the other end, farther away');
    d.told.open = both;
    this.grips(game);
  },
  shut(game: Game, p: Player) {
    const d = p.data;
    if (d.ends.length < 2 || d.closing || !d.ends.some((e: Frame) => V.flat(p, e.at) < HAND + 0.6)) return;
    d.closing = game.time + CLOSE;
    for (const e of d.ends as Frame[]) {
      e.shutter.hidden = false;
      hum(game, e.at, 210, 90, CLOSE, 0.22);
    }
    this.grips(game);
  },
  closed(game: Game, p: Player) {
    const d = p.data;
    const lit = d.lit.size;
    for (const e of d.ends as Frame[]) {
      game.sound('hammer', e.at, { volume: 0.7 });
      if (lit) game.fx('pillar', e.spot, { color: LAMP, size: 1.2 });
      this.clear(e);
    }
    if (lit) {
      p.gain(lit * 2, lit > 1 ? 'for ' + lit + ' who got away' : 'for ' + [...d.lit][0].name);
      game.synth(
        [392, 494, 587, 784, 988].slice(0, lit + 1).map((from, i) => ({ from, secs: 0.9, at: i * 0.12, volume: 0.4 })),
        p,
      );
    }
    Object.assign(d, { ends: [], lit: new Set(), closing: 0 });
    this.grips(game);
  },
  lamps(p: Player) {
    for (const e of p.data.ends as Frame[]) e.gate.model = 'gate' + Math.min(5, p.data.lit.size);
  },

  /** Somebody at the front of an open end. */
  doorway(game: Game, p: Player, dt: number) {
    const s = game.state;
    const d = p.data;
    if (d.block && V.flat(p, d.block.at) > 1.7) d.block = null;
    const at = V.at(p);
    let pushing = false;
    for (const f of s.frames as Frame[]) {
      const { owner, n } = f;
      if (!owner || f === d.block || Math.abs(at[0] - f.at[0]) > 1.4 || Math.abs(at[2] - f.at[2]) > 1.4) continue;
      const off = V.sub(at, f.at);
      if (V.dot(off, n) > 0.95 || Math.abs(off[0] * n[2] - off[2] * n[0]) > 0.75) continue;
      // Only who walks into it. A bot says which one it wants.
      if (p.isBot ? d.want !== f : p.input.x * n[0] + p.input.z * n[2] > -0.3 && p.vel[0] * n[0] + p.vel[2] * n[2] > -0.3) continue;
      if (!open(f)) continue;
      if (owner === p) {
        if (p.ready('own', 1.5)) {
          p.push(V.scale(n, 4));
          game.synth([{ from: 95, to: 60, secs: 0.4, type: 'triangle', volume: 0.7 }], p);
          p.tip('Your own door never takes you');
        }
        continue;
      }
      if (owner.data.dark > game.time) continue;
      const to = other(f);
      if (p === s.hunter) {
        pushing = true;
        if (!d.push) {
          game.fx('charge', V.add(to.spot, [0, 1, 0]), { color: RED, size: 1.5 });
          for (const e of [f, to]) hum(game, e.at, 70, 210, SLOW, 0.45);
        }
        d.push += dt;
        if (d.push < SLOW) continue;
      }
      this.pass(game, p, owner, f, to);
      pushing = false;
      break;
    }
    if (!pushing) d.push = 0;
  },
  pass(game: Game, p: Player, owner: Player, f: Frame, to: Frame) {
    const s = game.state;
    const o = owner.data;
    const hunted = s.near[cell(p)] < HUNTED;
    p.teleport([to.spot[0], 0.05, to.spot[2]], to.turn);
    p.push(V.scale(to.n, 2));
    Object.assign(p.data, { block: to, want: null, next: 0 });
    o.dark = game.time + REST;
    for (const e of [f, to]) {
      e.veil.during(REST, { hidden: false });
      game.sound('whoosh', e.at, { volume: 0.5 });
    }
    if (p === s.hunter) {
      s.near = field(cell(to.spot));
      if (!o.lit.size) return;
      p.gain(o.lit.size, 'for the lamps of ' + owner.name);
      owner.banner('Your lamps are out', { sub: 'The hunter came through your door', color: RED, secs: 2 });
      game.sound('break', to.at, { volume: 0.8 });
      o.lit.clear();
      return this.lamps(owner);
    }
    // Whoever hunts and has seen it knows where somebody went.
    if (V.flat(s.hunter, f.at) < 16 && game.canSee(s.hunter, f.spot)) s.hunter.data.last = { f, to, who: p, at: game.time };
    if (!hunted || o.lit.has(p)) return;
    o.lit.add(p);
    this.lamps(owner);
    for (const e of [f, to]) game.synth([{ from: 660, to: 990, secs: 0.8, volume: 0.4 }], e.at);
    p.tip('The door of ' + owner.name);
    owner.banner(p.name + ' got away', {
      sub: o.lit.size > 1 ? o.lit.size + ' lamps on your door' : 'A lamp on your door. Shut it, and it is yours',
      color: LAMP,
      secs: 2,
    });
  },

  // --- The hunter ---
  caught(game: Game, p: Player) {
    const s = game.state;
    const h: Player = s.hunter;
    const d = p.data;
    p.score--;
    h.gain(1, p.name);
    game.fx('smoke', p, { color: '#20262c', size: 1.2 });
    game.synth([{ from: 330, to: 82, secs: 0.8, type: 'triangle', volume: 0.6 }], p);
    p.banner('Caught', { sub: 'Back in ' + AWAY + ' seconds', color: RED, secs: 2 });
    Object.assign(d, { out: game.time + AWAY, want: null, wish: 0, goal: null });
    Object.assign(p, { hidden: true, ghost: true, frozen: true });
    // Meanwhile one sees whom the hunter goes for next.
    p.camera({ follow: s.beam, back: 7, up: 5 });
    h.data.next = 0;
  },
  back(game: Game, p: Player) {
    const s = game.state;
    const f: Frame = pick(
      shuffle((s.frames as Frame[]).filter((f) => f.start))
        .sort((a, b) => s.near[cell(b.spot)] - s.near[cell(a.spot)])
        .slice(0, 4),
    );
    p.camera(null);
    this.place(p, f);
    Object.assign(p, { hidden: false, ghost: false, frozen: false });
    p.data.out = 0;
  },

  tick(game, dt) {
    const s = game.state;
    if (!game.live) return;
    const h: Player = s.hunter;
    if (h.ready('map', 0.2)) this.light(game);
    for (const p of game.players) {
      const d = p.data;
      if (d.ends.length === 2 && d.closing) {
        const k = clamp(1 - (d.closing - game.time) / CLOSE, 0.02, 1);
        for (const e of d.ends as Frame[]) {
          e.shutter.size = [WIDE, TALL * k, 0.05];
          e.shutter.pos = V.at(e.shutter, TALL * (1 - k));
        }
        if (game.time >= d.closing) this.closed(game, p);
      }
      // It shuts also when its owner is caught meanwhile.
      if (d.out) {
        if (game.time > d.out) this.back(game, p);
        continue;
      }
      if (h.frozen) continue;
      this.doorway(game, p, dt);
      if (p !== h && !d.out && V.flat(p, h) < 1.15 && game.canSee(h, p)) this.caught(game, p);
    }
  },
  /** Five times a second: how far it is from the hunter to everywhere, the light ahead, and the light and the steps that come through doors. */
  light(game: Game) {
    const s = game.state;
    const h: Player = s.hunter;
    s.near = field(cell(h));
    const dir = V.dir(h.turn);
    const free = game.raycast(V.add(h.pos, [0, 1.2, 0]), dir, 6, { solid: true })?.dist ?? 6;
    s.lamp.moveTo(V.at(V.go(h, h.turn, Math.max(0.3, Math.min(5, free - 0.8)))), 0.2);
    const step = h.pace > 1 && h.ready('step', 0.38);
    const thud = (at: Place, volume: number) => game.synth([{ from: 92, to: 46, secs: 0.16, type: 'triangle', volume: 1 }], at, { volume });
    if (step) thud(h, 1);
    const people = game.players.filter((p) => !p.isBot);
    for (const p of game.players) {
      if (p === h || p.data.ends.length < 2) continue;
      for (const e of p.data.ends as Frame[]) {
        const to = other(e);
        // The red comes out of the glass before the hunter does.
        const k = Math.max(0, 1 - s.near[cell(to.spot)] / GLOW);
        const power = Math.round(k * 5) * 10;
        if ((e.spill.light?.power ?? 0) !== power) e.spill.light = power ? { color: RED, power, range: 7 } : null;
        if (step && k > 0.1) thud(e.at, 0.35 + k * 0.5);
        // Only a few can be drawn, so only where somebody is near.
        const look = people.some((q) => V.flat(q, e.at) < 15) ? to.pane : null;
        if (e.pane.through !== look) e.pane.through = look;
      }
    }
    for (const p of game.players) if (p !== h && !p.data.out) this.sense(game, p);
  },
  /** What somebody knows about the hunter: how far on foot, when seen or heard, or by the red light that comes out of a door. */
  sense(game: Game, p: Player) {
    const s = game.state;
    const d = p.data;
    const far = s.near[cell(p)];
    const seen = V.flat(p, s.hunter) < 28 && (p.facing(s.hunter) > 0 || far < 6) && game.canSee(p, s.hunter);
    d.heard = seen ? far : V.flat(p, s.hunter) < 16 && s.hunter.pace > 1 ? far + rand(-2, 2) : Math.min(99, d.heard + 1.5);
    for (const f of s.frames as Frame[]) {
      if (!open(f) || V.flat(p, f.at) > 6 || f.owner!.data.closing) continue;
      const red = s.near[cell(other(f).spot)];
      if (red < GLOW - 2) d.heard = Math.min(d.heard, red + f.far[cell(p)] + 5);
    }
  },
  onTimeUp(game) {
    if (!game.live) return;
    const next = game.state.order[game.round % game.state.order.length];
    const best = game.ranking()[0]!;
    game.endRound({ text: best.name + ' is ahead with ' + best.score, sub: game.round < game.rounds ? next.name + ' hunts next' : '', color: '#dfe8ee' });
  },
  onRoundEnd(game) {
    for (const p of game.players) {
      p.camera(null);
      p.stop?.();
    }
  },

  hud(game, p) {
    const s = game.state;
    const d = p.data;
    const say = (objective: string | null) => ({ crosshair: false, objective });
    if (!game.live) return say(null);
    if (p === s.hunter) return say(p.frozen ? 'Wait. Look where the doors are' : 'Touch them. Going through a door with lamps gives a point for each');
    if (d.out) return say('Back in ' + Math.ceil(d.out - game.time));
    const [n, lit] = [d.ends.length, d.lit.size];
    const list = n < 2 ? (s.frames as Frame[]).filter((f) => this.fits(p, f)) : lit ? (d.ends as Frame[]) : [];
    const at = best(list, (f) => -f.far[cell(p)])?.at;
    p.point(at && V.flat(p, at) > 3 ? at : null, { up: 3, color: d.color });
    if (n < 2) return say(n ? 'Set the other end of your door, farther away' : 'Set your door in a frame');
    if (lit) return say('Shut your door: ' + lit * 2 + ' points. If the hunter comes through, they are gone');
    return say('Stay near your door for others. For you there are the doors of the others');
  },

  // --- Bots ---
  bot(game, bot) {
    const s = game.state;
    const d = bot.data;
    if (!game.live || d.out || bot.frozen) return bot === s.hunter || !game.live ? bot.stop() : undefined;
    if (bot === s.hunter) return this.hunt(game, bot);
    this.mind(game, bot);
    const near = d.heard;
    const mine = d.ends.length === 2;
    // Somebody is on the way through one's door: then one stays a little longer.
    const nerve = d.habit.nerve - (mine && (d.lit.size || d.closing) ? 3 : 0);
    if (near < nerve || (d.goal === 'flee' && near < nerve + 5)) return this.flee(game, bot);
    Object.assign(d, { goal: null, want: null });
    if (!mine) {
      const list = (s.frames as Frame[]).filter((f) => this.fits(bot, f) && f.far[cell(bot)] < s.near[cell(f.spot)] + 4);
      if (!list.includes(d.place)) d.place = best(list, (f) => -f.far[cell(bot)] - rand(5));
      if (!d.place) return bot.wander({ run: true });
      if (V.flat(bot, d.place.spot) > 0.9) {
        d.work = 0;
        return bot.goTo(d.place.spot, { run: true, near: 0.4 });
      }
      bot.lookAt(d.place.at);
      if (!d.work) game.hook('onWork', { player: bot, thing: d.place.grip });
      if ((d.work += 0.2) >= SET) {
        d.work = 0;
        this.set(game, bot, d.place);
      }
      return;
    }
    // At the end that is farther from the hunter. After a while at the other one: it is time to see what happens there.
    if (!d.post?.owner || d.post.owner !== bot || game.time > d.stay) {
      const [a, b] = d.ends as Frame[];
      d.post = d.post === a ? b : d.post === b ? a : s.near[cell(a.spot)] > s.near[cell(b.spot)] ? a : b;
      d.stay = game.time + rand(9, 16);
    }
    if (V.flat(bot, d.post.spot) > 3.4) return bot.goTo(d.post.spot, { run: true, near: 1 });
    // They step from one foot to the other and look: into the glass, and over the shoulder.
    if (game.time < d.next) return;
    d.next = game.time + rand(0.7, 1.8);
    if (chance(0.6)) bot.goTo(V.add(V.go(d.post.spot, d.post.n, rand(0.3, 1.6)), V.scale([d.post.n[2], 0, d.post.n[0]], rand(-1.6, 1.6))), { near: 0.3 });
    else bot.lookAt(chance(0.7) ? d.post.at : V.go(bot, rand(360), 4));
  },
  /** Shut it now? Whoever stands in front of their door sees through the glass who is on the other side. */
  mind(game: Game, bot: Player) {
    const s = game.state;
    const d = bot.data;
    if (d.ends.length < 2 || d.closing) return;
    const here = (d.ends as Frame[]).find((e) => V.flat(bot, e.at) < HAND);
    if (!here) return void (d.wish = 0);
    const there = other(here);
    const inside = (p: Player) => V.dot(V.sub(V.at(p), there.at), there.n) > 0 && V.flat(p, there.at) < 11 && game.canSee(there.spot, p);
    // On foot to the nearer end, as far as one can know it: seen in the glass, or the red light that comes out of it.
    const red = s.near[cell(there.spot)];
    const he = Math.min(d.heard, red < 8 || inside(s.hunter) ? red : 99);
    const comer = game.players.find(
      (q) => q !== bot && q !== s.hunter && !q.data.out && !d.lit.has(q) && inside(q) && there.far[cell(q)] < 7 && V.dot(q.vel, there.n) < -2,
    );
    const lit = d.lit.size;
    const want = {
      reader: lit > 0 && !comer && (s.near[cell(there.spot)] === he ? he < 8 : he < 6),
      quick: lit > 0,
      patient: lit > 1 || (lit > 0 && he < 4),
      nervous: (lit > 0 && he < 11) || (he < 5 && !comer),
    }[d.habit.name as string];
    if (!want) d.wish = 0;
    else d.wish ||= game.time + d.habit.slow + rand(0.3);
    if (d.wish && game.time > d.wish) {
      d.wish = 0;
      bot.lookAt(here.at);
      this.shut(game, bot);
    }
  },
  /** To a door of somebody else, or around the corners to where the hunter is far from. */
  flee(game: Game, bot: Player) {
    const s = game.state;
    const d = bot.data;
    if (d.goal === 'flee' && game.time < d.next && (!d.want || open(d.want))) return;
    const from = cell(bot);
    const list = [...s.frames, ...s.corners].flatMap((f: Frame) => {
      const [walk, his] = [f.far[from], s.near[cell(f.spot)]];
      // Not where the hunter is first.
      if (walk / WALK > his / (WALK * FASTER) - 0.15) return [];
      const o = f.owner;
      const ready =
        open(f) &&
        o !== bot &&
        f !== d.block &&
        walk < 18 &&
        o!.data.dark - game.time < walk / WALK &&
        !(o!.data.closing && walk / WALK > o!.data.closing - game.time);
      const out: { f: Frame; want: Frame | null; v: number }[] = [{ f, want: null, v: his - 0.4 * walk + rand(-2, 2) }];
      if (ready) {
        out.push({ f, want: f, v: Math.min(25, s.near[cell(other(f).spot)]) - walk + 7 + rand(-3, 3) });
      }
      return out;
    });
    const go = best(list, (x) => x.v);
    Object.assign(d, { goal: 'flee', next: game.time + rand(0.4, 0.8), want: go?.want ?? null });
    if (!go) return bot.flee(s.hunter, { run: true });
    bot.goTo(go.f.spot, { run: true, near: go.want ? 0.3 : 1 });
  },
  hunt(game: Game, bot: Player) {
    const s = game.state;
    const d = bot.data;
    const at = cell(bot);
    if (d.want && !open(d.want)) d.want = null;
    // At the glass it takes a moment to get through.
    if (d.want && V.flat(bot, d.want.spot) < 0.8) return bot.goTo(d.want.spot, { near: 0.3 });
    if (game.time < d.next) return;
    d.next = game.time + rand(0.3, 0.6);
    const live = game.players.filter((p) => p !== bot && !p.data.out);
    const seen = live.filter((p) => (V.flat(bot, p) < 24 && bot.facing(p) > -0.2 && game.canSee(bot, p)) || (V.flat(bot, p) < 7 && p.pace > 3));
    const prey = best(seen, (p) => -s.near[cell(p)] + (p === d.prey ? 3 : 0) + rand(2));
    const close = prey ? s.near[cell(prey)] : 99;
    const go = (f: Frame) => {
      d.want = f;
      bot.goTo(f.spot, { run: true, near: 0.3 });
    };
    const last = d.last && game.time - d.last.at < 1.5 && open(d.last.f) ? d.last : null;
    d.last = null;
    if (last && !(prey && close < 5)) {
      // Behind them, or around the corner to where they come out.
      d.want = null;
      if (d.kind === 'waiter' && last.to.far[at] < 16) return bot.goTo(last.to.spot, { run: true });
      if (d.kind !== 'waiter' || last.f.far[at] < 6) return go(last.f);
    }
    // The door with the most lamps, when it is worth the way. One sees the lamps from everywhere in the room and through the windows.
    const doors = (s.frames as Frame[]).filter((f) => open(f) && !f.owner!.data.closing && f !== d.block && f.far[at] < 22);
    const rich = best(doors, (f) => f.owner!.data.lit.size * (d.kind === 'warden' ? 9 : 4) - f.far[at] + rand(2));
    if (rich && rich.owner!.data.lit.size && close > (d.kind === 'warden' ? 5 : 9) && rich.far[at] < rich.owner!.data.lit.size * 9 + 4) return go(rich);
    if (prey) {
      d.prey = prey;
      // Through a door, when that is shorter.
      const long = (f: Frame) => f.far[at] + other(f).far[cell(prey)];
      const way = best(doors, (f) => -long(f));
      if (way && long(way) + 6 < close) return go(way);
      d.want = null;
      return bot.goTo(prey, { run: true, near: 0.2 });
    }
    d.prey = d.want = null;
    // Nobody in sight: look at doors, where somebody has to stand.
    if (bot.arrived || !d.look || chance(0.08)) d.look = pick(doors.length ? doors : (s.frames as Frame[]));
    if (d.kind === 'chaser' && doors.includes(d.look) && V.flat(bot, d.look.spot) < 5) return go(d.look);
    bot.goTo(V.go(d.look.spot, d.look.n, 1), { run: true, near: 1.2 });
  },
});
