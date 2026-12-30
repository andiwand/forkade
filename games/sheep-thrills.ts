// Sheep Thrills: everybody rides a dragon. Swoop, carry a sheep home, and singe whoever carries one home as well.
const { ball, cyl, ring, rock, cone, box } = PART;

const TIME = 210;
/** How far from the middle the nests stand, how high, and where the valley ends. */
const RING = 33;
const HIGH = 5;
const EDGE = 50;
/** The way of the sheep around what stands in the valley: x, z, radius. */
const LAKE = [0, 0, 8];
const MILL = [50, -21, 5];
const TOWER = [-50, 21, 5];
const ROCKS = [
  [17, -13, 2.8],
  [-17, 13, 2.8],
  [13, 15, 2.2],
  [-13, -15, 2.2],
  [-3, 24, 2],
  [3, -24, 2],
];
const BLOCKS = [LAKE, MILL, TOWER, ...ROCKS];
/** Small, middle and large: from how many sheep on, how big, how fast, and how well it takes a curve. */
const SIZES = [
  { from: 0, scale: 0.92, speed: 1, grip: 1 },
  { from: 4, scale: 1.12, speed: 0.93, grip: 0.78 },
  { from: 8, scale: 1.34, speed: 0.86, grip: 0.6 },
];
const BODY = [6.4, 3, 5.6];
const SOOT = '#5a5360';
const BREATH = 0.8;
const LEDGE = [0, 5.7, -57];
/** Seconds over a nest until a sheep lets go: long where there are few, short where there are many. */
const TUG = (n) => clamp(2.1 - n * 0.12, 0.9, 1.9);
/** So long nobody gets another one out of the same nest. */
const SHUT = 6;
const flat = (x, z) => Math.hypot(x, z) || 0.01;
/** Where number i sits in a nest: the first ones around the edge, the others on top of them. */
const seat = (i) => {
  const layer = Math.floor(i / 11);
  const n = i % 11;
  const [r, k, of] = n < 7 ? [1.55, n, 7] : [0.6, n - 7, 4];
  return V.circle(r * (1 - layer * 0.12), k + layer * 0.5, of, 0.3 + layer * 0.75 + (n < 7 ? 0 : 0.35));
};

defineGame({
  name: 'Sheep Thrills',
  about:
    'Your dragon collects sheep. Swoop low over one, and the claws take it by themselves. Carry it home to your nest, or tug one out of the nest of somebody else. Fire makes others let go, and what they took from you flies back home. And better be quiet: somebody old sleeps on the volcano.',
  story: `
    You ride a dragon over a green valley, and each rider has a nest that should be full of sheep.
    Aim: have the most sheep at the end. Only those in the nest count, not the one in the claws.

    1. Swoop low over a sheep, and the claws take it. Carry it home, one at a time. New ones come to the meadow for a while.
    2. Or tug one out of the nest of somebody else. That takes a moment, longer where there are few, and the owner is warned.
       Who flies off with a stolen one is slower.
    3. Fire makes others let go. Who singes the thief of their own sheep has it back in the nest at once. Any other
       sheep floats down with a parachute.
       The breath is soon used up, and comes back slowly.
    4. With more sheep the dragon grows: its fire reaches farther, but it is slower and turns worse.
    5. Near the end an old dragon wakes up on the volcano. It goes to the fullest nest and throws sheep out, then to the next one.
       Fire chases it away, but it takes several hits.

    Tense: fetch one more, or look after the nest? Who leads is slower, and gets the visit of the old one.
    The end: the time is up, or the whole flock is in one nest. Nobody is out: who is singed is only dazed for a moment.
    In teams a team shares one nest, and its fire does nothing to its own riders.
    Never: singed again right away, or in the first moments. A nest that is robbed again at once. A sheep that is lost for good.
  `,
  realm: 'castle',
  rating: 'everyone',
  players: { min: 1, max: 8, fill: 5 },
  modes: ['alone', 'teams'],
  duration: TIME,
  use: [bounds({ radius: EDGE, high: 60 })],
  controls: [
    { key: 'W A S D', label: 'Fly where you look' },
    { key: 'Click', label: 'Fire: they let go of their sheep' },
    { key: 'Space', label: 'Up' },
    { key: 'C', label: 'Down' },
  ],
  devices: { phone: 'good', tablet: 'good', laptop: 'good', gamepad: 'good' },
  tags: ['flying', 'dragons', 'sheep'],

  setup(game) {
    game.state = { sheep: [], nests: [], old: null, more: 0 };
    this.valley(game);
    const homes = game.teams.length
      ? game.teams.map((t, i) => ({ ...t, who: game.team(i) }))
      : game.players.map((p) => ({ name: p.name, color: p.look.shirt, who: [p] }));
    // No place is anybody's for ever, so none is an advantage.
    shuffle(homes).forEach((h, i) => this.nest(game, h, V.circle(RING, i, homes.length, HIGH)));
    for (const p of game.players) {
      const nest = game.state.nests.find((n) => n.who.includes(p));
      const side = nest.who.indexOf(p) - (nest.who.length - 1) / 2;
      const turn = V.turn(nest.at, [0, 0, 0]);
      p.data = { nest, sheep: null, breath: 1, fire: 0, size: 0, spot: [...V.add(V.go(nest.at, turn - 90, side * 6), [0, 2.4, 0]), turn] };
      p.data.bold = rand();
      p.data.sly = rand();
      p.data.dragon = p.mount('fly', { model: 'dragon', color: nest.color, color2: '#ffe7a8' });
      p.soar = 1.3;
      this.grow(p);
      // Only the rider sees which sheep is next, and where home is.
      p.data.mark = game.spawn({ shape: 'ring', size: [2.6, 0.1, 2.6], mat: 'glow', color: '#fff6c8', hidden: true, only: p });
      p.data.home = game.spawn({ shape: 'cyl', pos: V.add(nest.at, [0, 1, 0]), size: [5.6, 16, 5.6], mat: 'ghost', color: '#fff6c8', hidden: true, only: p });
    }
    const flock = 10 + game.players.length * 4;
    for (let i = 0; i < flock * 0.6; i++) this.sheep(game, 6);
    game.state.more = Math.floor(flock * 0.4);
  },
  spawnPoint: (game, p) => p.data.spot,

  // --- The valley ---
  valley(game: Game) {
    game.world({
      move: { speed: 13.5 },
      height: 11,
      ground: { pattern: 'grass', color: '#8cc063' },
      sky: { top: '#3f97e0', bottom: '#ffe9c4', clouds: true },
      fog: { color: '#dcecdf', near: 85, far: 270 },
      sun: { color: '#fff0cc', intensity: 3.1, dir: [0.55, 0.7, 0.4] },
      air: 'none',
    });
    game.model('perch', {
      size: [6.4, 5, 6.4],
      solid: 'cyl',
      parts: [
        rock([0, 1.7, 0], [7, 5, 6.8], '#a89a8c'),
        rock([0.2, 3.3, 0], [5.8, 3, 5.6], '#b8ab9b', { turn: [0, 40, 0] }),
        rock([-2.4, 0.5, 1.6], [3, 2.2, 2.6], '#988b80'),
        rock([2.2, 0.4, -2], [2.6, 1.8, 2.4], '#988b80', { turn: [0, 70, 0] }),
        ball([0, 4.78, 0], [4.6, 0.7, 4.6], '#7fb35a'),
      ],
    });
    game.model('nest', {
      size: [5, 1, 5],
      parts: [
        cyl([0, 0.16, 0], [4.4, 0.32, 4.4], '#d9b36a'),
        ...[
          [5, 0.62, 0.3, '#8a6240'],
          [5.1, 0.5, 0.62, '#a3764c'],
          [4.8, 0.44, 0.88, '#b98a58'],
        ].map(([w, h, y, color]: any[]) => ring([0, y, 0], [w, h, w], color)),
        ...Array.from({ length: 16 }, (_, i) =>
          cyl(V.circle(2.3, i, 16, 0.55 + (i % 3) * 0.17), [0.09, 1.7, 0.09], i % 3 ? '#7a5434' : '#c79a62', { turn: [i % 2 ? 74 : 104, -i * 22.5 + 90, 0] }),
        ),
      ],
    });
    game.model('mill', {
      size: [6, 10, 6],
      solid: 'cyl',
      parts: [
        ...[0, 1, 2, 3].map((i) => cyl([0, 1 + i * 2, 0], [5.4 - i * 0.55, 2.04, 5.4 - i * 0.55], i % 2 ? '#fbf3e2' : '#f3e7cf')),
        cyl([0, 8.1, 0], [4, 0.3, 4], '#8a5a3c'),
        cone([0, 9.3, 0], [4.3, 2.4, 4.3], 'A'),
        box([0, 1, 2.6], [1.2, 2, 0.3], '#8a5a3c'),
        ball([0, 4.6, 2.2], [0.9, 1.1, 0.3], '#7fc4e8'),
        cyl([0, 7, 2.2], [0.4, 1.6, 0.4], '#6b4630', { turn: [90, 0, 0] }),
      ],
    });
    game.model('sails', {
      size: [9, 0.3, 9],
      parts: [
        ball([0, 0.15, 0], [0.8, 0.5, 0.8], '#6b4630'),
        ...[0, 90, 180, 270].flatMap((turn) => {
          const at = (far, side) => V.add(V.scale(V.dir(turn), far), V.scale(V.dir(turn - 90), side));
          return [
            box(V.add(at(2.3, 0), [0, 0.15, 0]), [0.16, 0.16, 4.4], '#6b4630', { turn: [0, turn, 0] }),
            box(V.add(at(2.7, 0.55), [0, 0.12, 0]), [0.95, 0.06, 3.3], '#fff6e4', { turn: [0, turn, 0] }),
          ];
        }),
      ],
    });
    game.model('ruin', {
      size: [6, 8, 6],
      solid: 'cyl',
      parts: [
        cyl([0, 2.6, 0], [5.6, 5.2, 5.6], '#b9b0a4'),
        cyl([0, 0.3, 0], [6.2, 0.6, 6.2], '#a0968a'),
        cyl([0, 5.1, 0], [6, 0.4, 6], '#a0968a'),
        ...[0, 1, 2, 3, 4, 5, 6].map((i) =>
          box(
            V.circle(2.5, i, 9, 5.7 + [1.6, 1.1, 0.7, 0.3, 0, 0.4, 0.9][i] / 2),
            [1.5, 0.9 + [1.6, 1.1, 0.7, 0.3, 0, 0.4, 0.9][i], 0.9],
            i % 2 ? '#c4bbae' : '#b2a89b',
            { turn: [0, V.turn(V.circle(2.5, i, 9), [0, 0, 0]), 0] },
          ),
        ),
        ...[0, 1, 2, 3, 4].map((i) => ball(V.circle(2.75, i * 1.7, 9, 0.8 + i * 0.9), [1.3, 1.2, 0.9], '#6fa556')),
      ],
    });
    game.model('volcano', {
      size: [76, 46, 76],
      parts: [
        cone([0, 21, 0], [76, 42, 76], '#8d6f6a'),
        cone([-20, 9, 14], [40, 18, 40], '#7f8f63', { turn: [0, 20, 0] }),
        cone([22, 8, 12], [42, 16, 38], '#87986a', { turn: [0, 50, 0] }),
        cyl([0, 33, 0], [19, 5, 19], '#7c5f5c'),
        cyl([0, 36, 0], [16.4, 9, 16.4], '#765a58'),
        ...V.ring(9, 9).map(([x, , z], i) => rock([x, 31.5 + (i % 3), z], [7, 9, 7], i % 2 ? '#84666a' : '#7a5e5c', { turn: [0, i * 50, 0] })),
        ring([0, 40.4, 0], [17, 2.6, 17], '#6a4f50'),
        cyl([0, 40.4, 0], [13.6, 0.8, 13.6], '#ff8a3c', { mat: 'glow' }),
        ...[
          [-2.4, 35, 7.4, 9],
          [3.2, 33, 7.8, 13],
          [5.8, 36, 5, 7],
        ].map(([x, y, z, h]) => ball([x, y, z], [1.8, h, 1.4], '#ff8a3c', { turn: [-24, 0, 0], mat: 'glow' })),
      ],
    });
    game.spawn({ model: 'volcano', pos: [0, -1, -98], solid: false });
    game.every(1.4, () => game.fx('smoke', [rand(-3, 3), 42, -98 + rand(-3, 3)], { size: 9, color: '#c9bfc4' }));
    // The ledge where somebody sleeps.
    game.spawn({ model: 'rock', pos: [0, -1, -58], size: [20, 8.2, 15], color: '#948078', solid: false });
    // Hills all around, and blue ones behind them.
    for (let i = 0; i < 22; i++) {
      const at = V.circle(rand(68, 78), i, 22, -3);
      if (at[2] < -45 && Math.abs(at[0]) < 40) continue;
      game.spawn({
        shape: 'sphere',
        pos: V.at(at, -9),
        size: [rand(34, 44), rand(20, 32), rand(34, 44)],
        color: pick(['#7db25c', '#86bb64', '#73a857']),
        solid: false,
      });
    }
    for (let i = 0; i < 16; i++) {
      const at = V.circle(rand(125, 145), i, 16, -4);
      game.spawn({
        model: 'rock',
        pos: at,
        size: [rand(50, 70), rand(38, 60), 50],
        turn: rand(360),
        color: pick(['#9db7b8', '#a9c0bd', '#93aeb4']),
        solid: false,
      });
    }
    // Other greens in the meadow, each a little higher than the one before, so that none flickers.
    for (let i = 0; i < 9; i++) {
      const at = V.circle(rand(8, 44), i * 2.4, 9, -0.02);
      const w = rand(12, 22);
      game.spawn({ shape: 'cyl', pos: at, size: [w, 0.03 + i * 0.006, w * rand(0.7, 1)], color: i % 2 ? '#98ca6c' : '#82b75b', solid: false });
    }
    const [lx, lz, lr] = LAKE;
    game.spawn({ shape: 'cyl', pos: [lx, 0, lz], size: [lr * 2 + 1.4, 0.1, lr * 2 + 1.4], color: '#ead9a4' });
    game.spawn({ shape: 'cyl', pos: [lx, 0.02, lz], size: [lr * 2, 0.11, lr * 2], color: '#58b9dc', mat: 'metal' });
    for (let i = 0; i < 3; i++)
      game.spawn({ model: 'duck', pos: V.add([lx, 0.05, lz], V.circle(3 + i, i, 3.3)), size: [0.7, 0.7, 0.9], turn: rand(360), bob: 0.1, solid: false });
    // Its door and its sails look to the middle.
    const mill = [MILL[0], 0, MILL[1]];
    const door = V.turn(mill, [0, 0, 0]);
    game.spawn({ model: 'mill', pos: mill, turn: door + 180, color: '#d9604a' });
    game.spawn({ model: 'sails', pos: V.go(V.add(mill, [0, 7, 0]), door, 3.1), turn: door + 180, tilt: [90, 0, 0], spin: 0.12 });
    game.spawn({ model: 'ruin', pos: [TOWER[0], 0, TOWER[1]], turn: 200 });
    for (const [x, z, r] of ROCKS) game.spawn({ model: 'rock', pos: [x, -0.2, z], size: [r * 1.9, r * 1.1, r * 1.8], turn: rand(360), color: '#b3a798' });
    const free = [...BLOCKS.map(([x, z, r]) => ({ at: [x, 0, z], radius: r + 1.5 })), ...V.ring(RING, 8).map((at) => ({ at, radius: 6 }))];
    game.scatter(['tree', 'tree', 'pine'], 34, { radius: 49, inner: 40, gap: 3.4, color: '#5a9a55', solid: false, avoid: free });
    game.scatter(['bush', 'flower', 'flower', 'mushroom'], 40, { radius: 38, gap: 2, avoid: free, solid: false });
  },
  nest(game: Game, { name, color, who }, at) {
    game.spawn({ model: 'perch', pos: V.at(at), size: [6.4, HIGH, 6.4], turn: rand(360) });
    const t = game.spawn({ model: 'nest', pos: at });
    // At the side, so that it is in nobody's way at the start.
    const flag = game.spawn({
      model: 'flag',
      pos: V.go(at, V.turn(at, [0, 0, 0]) + 115, 2.6),
      size: [1.5, 3.4, 0.15],
      color,
      turn: V.turn(at, [0, 0, 0]),
      solid: false,
    });
    const nest = { t, flag, at, name, color, who, sheep: [], shut: 0 };
    game.state.nests.push(nest);
    this.sign(nest);
  },
  sign(nest) {
    nest.flag.label = nest.name + ' · ' + nest.sheep.length;
  },

  // --- Sheep ---
  /** A new one on the meadow. */
  sheep(game: Game, inner) {
    const at = game.freePlace({ radius: 26, inner, gap: 2, avoid: [...BLOCKS.map(([x, z, r]) => ({ at: [x, 0, z], radius: r + 1 }))] });
    if (!at) return;
    const black = chance(0.12);
    const t = game.spawn({ model: 'sheep', pos: at, turn: rand(360), ...(black && { color: '#5b5468', color2: '#2b2430' }) });
    game.state.sheep.push({ t, on: 'meadow', mood: rand(360), next: rand(3), v: [0, 0, 0], fear: 0, owner: null, seat: 0, from: null });
  },
  baa(game: Game, s, volume = 0.7) {
    if (s.said > game.time) return;
    s.said = game.time + 1.6;
    game.sound('baa', s.t, { volume });
    s.t.during(1.1, { label: pick(['Baa!', 'Baa?', 'Baa-aah!', 'Oh!']) });
  },
  graze(game: Game, s, dt: number) {
    const [x, , z] = s.t.pos;
    if ((s.next -= dt) < 0) {
      s.next = rand(2, 5);
      s.walk = chance(0.4);
      s.mood += rand(-100, 100);
    }
    let go = s.walk ? V.scale(V.dir(s.mood), 0.8) : [0, 0, 0];
    // It looks up when a shadow comes, and runs too late.
    const p = game.players.find((o) => !o.data.sheep && o.pos[1] < 5 && V.flat(o, s.t) < 8);
    if (p && s.fear <= 0) {
      s.fear = 1.6;
      if (chance(0.5)) this.baa(game, s);
    }
    s.fear -= dt;
    if (s.fear > 0 && s.fear < 1.3 && p) go = V.scale(V.norm([x - p.pos[0], 0, z - p.pos[2]]), 2.6);
    for (const [bx, bz, r] of BLOCKS) {
      const far = flat(x - bx, z - bz);
      if (far < r + 1) go = V.add(go, V.scale([(x - bx) / far, 0, (z - bz) / far], 3));
    }
    const far = flat(x, z);
    if (far > 27) go = V.add(go, V.scale([x / far, 0, z / far], -2));
    s.v = V.lerp(s.v, go, 1 - Math.exp(-dt * 4));
    if (V.len(s.v) < 0.15) return;
    const turn = V.turn(s.v);
    s.t.moveTo([x + s.v[0] * dt, 0, z + s.v[2] * dt], dt, s.t.turn + V.bend(s.t.turn, turn) * (1 - Math.exp(-dt * 6)));
  },
  /** Under a parachute, from where somebody let go of it. */
  float(game: Game, s, from, v = [0, 0, 0]) {
    s.on = 'air';
    s.owner = null;
    s.from = null;
    s.v = v;
    s.t.attach(null);
    s.t.pos = from;
    s.chute = game.spawn({ model: 'parachute', on: s.t, pos: V.sub(from, [0, 0.1, 0]), size: [2.6, 2.5, 1], color: '#ff7a59', color2: '#fff3e0' });
    this.baa(game, s);
  },
  sink(game: Game, s, dt: number) {
    let [x, y, z] = V.add(s.t.pos, V.scale(s.v, dt));
    s.v = V.scale(s.v, Math.exp(-dt * 1.1));
    // Not outside, and not onto what stands there.
    const far = flat(x, z);
    if (far > 28) [x, z] = [x - (x / far) * dt * 4, z - (z / far) * dt * 4];
    for (const [bx, bz, r] of [...BLOCKS, ...game.state.nests.map((n) => [n.at[0], n.at[2], 3.6])]) {
      const off = flat(x - bx, z - bz);
      if (off < r + 0.8) [x, z] = [x + ((x - bx) / off) * dt * 5, z + ((z - bz) / off) * dt * 5];
    }
    y = Math.max(0, y - 2.4 * dt);
    s.t.moveTo([x, y, z], dt);
    if (y > 0) return;
    s.on = 'meadow';
    s.v = [0, 0, 0];
    s.chute?.remove();
    s.chute = null;
  },

  // --- Claws and nests ---
  take(game: Game, p: Player, s) {
    s.from = s.on === 'nest' ? s.nest : null;
    if (s.from) this.leave(s);
    s.chute?.remove();
    s.chute = null;
    s.on = 'claws';
    s.t.label = null;
    s.t.attach(p, [0, -0.72, 0.12]);
    p.data.sheep = s;
    p.data.tug = 0;
    // A stolen one kicks.
    this.grow(p);
    game.sound('pop', p);
    this.baa(game, s);
  },
  /** Out of its nest: the one who had brought it has one less. */
  leave(s) {
    const nest = s.nest;
    nest.sheep = nest.sheep.filter((o) => o !== s);
    s.nest = null;
    this.sign(nest);
    if (!s.owner) return;
    s.owner.score--;
    this.grow(s.owner);
    s.owner = null;
  },
  bring(game: Game, p: Player) {
    const { sheep: s } = p.data;
    p.data.sheep = null;
    this.settle(game, p, s);
  },
  /** A sheep comes into the nest of p, and counts for them. */
  settle(game: Game, p: Player, s) {
    const { nest } = p.data;
    s.from = null;
    s.on = 'nest';
    s.nest = nest;
    s.owner = p;
    s.seat = 0;
    while (nest.sheep.some((o) => o.seat === s.seat)) s.seat++;
    nest.sheep.push(s);
    s.t.attach(null);
    const at = V.add(nest.at, seat(s.seat));
    s.t.moveTo(at, 0.35, V.turn(nest.at, at) + rand(-30, 30));
    this.sign(nest);
    p.score++;
    this.grow(p);
    game.fx('hearts', V.add(at, [0, 1, 0]), { sound: 'coin' });
    game.fx('dust', at, { color: '#e8c987' });
  },
  drop(game: Game, p: Player, v) {
    const s = p.data.sheep;
    p.data.sheep = null;
    this.grow(p);
    if (s) this.float(game, s, V.sub(p.pos, [0, 0.7, 0]), v);
  },
  grow(p: Player) {
    const d = p.data;
    const size = SIZES.findLastIndex((s) => p.score >= s.from);
    const { scale, speed, grip } = SIZES[size];
    p.speed = speed * (p.isBot ? 0.84 : 1) * (d.sheep?.from ? 0.86 : 1);
    p.grip = grip;
    if (size === d.size && d.grown) return;
    if (d.grown && size > d.size) p.banner(size === 2 ? 'A big dragon!' : 'Your dragon grows', { sub: 'More fire, but slower in the turn', secs: 1.6 });
    d.size = size;
    d.grown = true;
    d.dragon.size = V.scale(BODY, scale);
  },

  // --- Fire ---
  onAction(game, { player: p, action }) {
    const d = p.data;
    if (action !== 'primary' || !game.playing || p.stunned || d.fire > 0) return;
    if (d.breath < 0.5) return void (p.isBot || game.fx('smoke', V.go(V.add(p.pos, [0, 2.3, 0]), p.turn, 2.6), { size: 0.4, sound: 'cough' }));
    d.breath -= 0.5;
    d.fire = BREATH;
    d.dragon.color3 = '#ff9b2f';
    game.synth(
      [
        { from: 300, to: 1500, secs: 0.25, type: 'noise', volume: 0.5 },
        { from: 1400, to: 260, secs: 0.6, at: 0.2, type: 'noise', volume: 0.45 },
      ],
      p,
    );
  },
  /** Whether the fire of p gets there. */
  burns(p: Player, at, wide = 0) {
    const to = at.pos ?? at;
    const far = V.flat(p, to);
    return far < 6.6 * SIZES[p.data.size].scale + 2.4 + wide && Math.abs(to[1] - p.pos[1]) < 4 + wide && p.facing(to) > (far < 4 ? 0.4 : 0.86);
  },
  blaze(game: Game, p: Player, dt: number) {
    const d = p.data;
    if (d.fire <= 0) return void (d.breath = Math.min(1, d.breath + dt / 7));
    d.fire -= dt;
    if (d.fire <= 0 || p.stunned) {
      d.fire = 0;
      d.dragon.color3 = null;
      return;
    }
    for (const o of p.foes()) if (this.burns(p, o) && o.ready('singed', 5)) this.singe(game, o, p);
    for (const s of game.state.sheep)
      if (s.on === 'meadow' && !s.sooty && this.burns(p, s.t)) {
        s.sooty = true;
        Object.assign(s.t, { color: SOOT, color2: '#2b2430' });
        game.fx('smoke', s.t, { size: 0.5 });
        this.baa(game, s);
      }
    const { old } = game.state;
    if (old && old.angry > 0 && this.burns(p, old.t, 3) && p.ready('old', 1.5)) this.poke(game, old, p);
  },
  singe(game: Game, o, p: Player) {
    const s = o.data.sheep;
    o.stun(1.2);
    o.push(V.scale(V.norm(V.sub(o.pos, p.pos)), 5));
    o.data.dragon.during(2.4, { color: SOOT });
    game.fx('smoke', V.add(o.pos, [0, 1.4, 0]), { size: 1.2, color: '#5a5360', sound: 'cough' });
    o.data.tug = 0;
    if (s?.from && s.from === p.data.nest) {
      // Back to where it belongs.
      o.data.sheep = null;
      this.grow(o);
      this.settle(game, p, s);
      if (!p.isBot) p.banner('Got it back!', { color: p.data.nest.color, secs: 1.4 });
      return game.feed(p.name + ' got a sheep back from ' + o.name);
    }
    this.drop(game, o, V.scale(V.dir(rand(360)), 3));
    if (s) game.feed(p.name + ' made ' + o.name + ' drop a sheep');
  },

  // --- The old one ---
  wake(game: Game) {
    const t = game.state.old.t;
    t.label = null;
    game.state.old.angry = 1;
    game.shake(0.6);
    game.sound('roar', null, { volume: 0.9 });
    game.fx('explosion', [0, 42, -98], { size: 6 });
    game.banner('Old Grumble has woken up!', { sub: 'All that bleating! It goes to the fullest nest. Fire sends it away', color: '#ff9b2f', secs: 3.4 });
    game.music({ style: 'tense', energy: 0.8 });
    this.choose(game, null);
  },
  choose(game: Game, not) {
    const { old, nests } = game.state;
    const nest = best(shuffle(nests.filter((n) => n !== not && n.sheep.length)), (n) => n.sheep.length);
    Object.assign(old, { nest: nest ?? null, tossed: 0, next: 1.6, angry: Math.min(4, 1 + Math.ceil(game.players.length / 3)) });
    if (!nest || game.timeLeft < 9) Object.assign(old, { nest: null, angry: 0 });
    else if (not) game.feed('Old Grumble goes to the nest of ' + nest.name);
  },
  poke(game: Game, old, p: Player) {
    old.angry--;
    old.t.during(0.5, { shake: 1 });
    game.fx('smoke', V.add(old.t.pos, [0, 4, 0]), { size: 2, color: '#5a5360', sound: 'cough' });
    if (old.angry > 0) return;
    game.banner(p.name + ' has chased Old Grumble away', { color: p.data.nest.color, secs: 2 });
    game.sound('fanfare');
    Object.assign(old, { nest: null, home: true });
    old.t.during(2.5, { label: 'All right, all right!' });
  },
  grumble(game: Game, dt: number) {
    const { old } = game.state;
    if (!old) return;
    if (!old.angry && !old.home && old.nest === undefined) {
      if (game.timeLeft < 62 && game.state.nests.some((n) => n.sheep.length)) this.wake(game);
      return;
    }
    // Around over the nest and flapping, so that it treads on nobody.
    const to = old.nest ? V.add(old.nest.at, V.circle(1.3, game.time * 0.9, Math.PI * 2, 2.6)) : LEDGE;
    const { pos } = old.t;
    const far = V.flat(pos, to);
    const there = far < 0.8 && Math.abs(pos[1] - to[1]) < 0.3;
    if (!there || old.nest) {
      const step = Math.min(1, (Math.min(15, 3 + far * 1.4) * dt) / V.dist(pos, to));
      const at = V.lerp(pos, to, step || 0);
      // High on the way, over everything that stands there.
      if (far > 8) at[1] = lerp(pos[1], 14, 1 - Math.exp(-dt * 1.6));
      old.t.moveTo(at, dt, old.t.turn + V.bend(old.t.turn, far > 1 ? V.turn(pos, to) : V.turn(at, [0, 0, 0])) * (1 - Math.exp(-dt * 3)));
    }
    if (!there) return;
    if (!old.nest) {
      if (old.home) old.t.label = 'Zzz';
      return;
    }
    if ((old.next -= dt) > 0) return;
    old.next = 2.1;
    const s = pick(old.nest.sheep);
    if (!s || old.tossed >= 5) return this.choose(game, old.nest);
    old.tossed++;
    this.leave(s);
    // Over its shoulder.
    this.float(game, s, V.add(old.nest.at, [0, 5, 0]), V.add(V.scale(V.norm(V.scale(old.nest.at, -1)), rand(7, 12)), V.scale(V.dir(rand(360)), 4)));
    game.fx('dust', V.add(old.nest.at, [0, 1.5, 0]), { size: 2, color: '#e8c987', sound: 'whoosh' });
  },

  // --- The course of the match ---
  start(game) {
    // Nobody is singed right at the beginning.
    for (const p of game.players) p.ready('singed', 14);
    const t = game.spawn({ model: 'dragon', pos: LEDGE, turn: 180, size: V.scale(BODY, 2.3), color: '#7d7a94', color2: '#e8d9c0', label: 'Zzz' });
    game.state.old = { t, angry: 0 };
    game.every(0.25, () => this.watch(game));
    game.every(3, () => {
      if (game.state.more <= 0) return;
      game.state.more--;
      this.sheep(game, 20);
    });
    game.every(4, () => {
      const s = pick(game.state.sheep);
      if (s) this.baa(game, s, 0.4);
    });
  },
  tick(game, dt) {
    for (const s of game.state.sheep) {
      if (s.on === 'meadow') this.graze(game, s, dt);
      else if (s.on === 'air') this.sink(game, s, dt);
    }
    if (!game.playing) return;
    for (const p of game.players) {
      this.blaze(game, p, dt);
      if (!p.stunned) this.claws(game, p, dt);
    }
    this.grumble(game, dt);
    const { sheep, nests, more } = game.state;
    if (!more && nests.some((n) => n.sheep.length === sheep.length)) game.end({ reason: 'The whole flock is in one nest' });
  },
  claws(game: Game, p: Player, dt: number) {
    const d = p.data;
    const high = p.pos[1];
    d.home.hidden = !d.sheep;
    if (d.sheep) {
      d.mark.hidden = true;
      if (V.flat(p, d.nest.at) < 3.6 && high > HIGH && high < HIGH + 9) this.bring(game, p);
      return;
    }
    const free = game.state.sheep.filter((s) => s.on === 'meadow' || s.on === 'air');
    const below = free.find((s) => V.flat(p, s.t) < 2.5 && high - s.t.pos[1] < 3.2 && high - s.t.pos[1] > -2.4);
    if (below) return this.take(game, p, below);
    if (this.tug(game, p, dt)) return void (d.mark.hidden = true);
    if (p.isBot) return;
    const next = p.nearest(free.map((s) => s.t));
    d.mark.hidden = !next || V.flat(p, next) > 30;
    if (!d.mark.hidden) d.mark.pos = V.add(next.pos, [0, 0.12, 0]);
  },
  /** Over the nest of somebody else: it takes a moment, and they hear it. */
  tug(game: Game, p: Player, dt: number): boolean {
    const d = p.data;
    const n = game.state.nests.find((o) => o !== d.nest && o.sheep.length && V.flat(p, o.at) < 3.4 && p.pos[1] < HIGH + 5);
    if (!n || game.time < n.shut) {
      d.tug = 0;
      return false;
    }
    if (!d.tug) {
      for (const o of game.players)
        if (o.data.nest === n && !o.isBot && o.ready('alarm', 4)) o.banner('Thief!', { sub: p.name + ' is at your nest', color: '#ff5d5d', secs: 1.4 });
      n.thief = p;
      n.cry = game.time + 12;
      this.baa(game, n.sheep.at(-1), 1);
    }
    d.tug += dt / TUG(n.sheep.length);
    if (d.tug < 1) return true;
    d.tug = 0;
    n.shut = game.time + SHUT;
    this.take(game, p, n.sheep.at(-1));
    game.feed(p.name + ' tugs a sheep out of the nest of ' + n.name);
    return true;
  },
  /** Shows people who is at their nest, or flies away with what was theirs. */
  watch(game: Game) {
    for (const p of game.players) {
      if (p.isBot) continue;
      const { nest } = p.data;
      const gone = game.players.find((o) => o.data.sheep?.from === nest);
      const at = gone ?? (nest.cry > game.time && nest.thief?.data.tug ? nest.thief : null);
      p.point(at, { up: 3 });
    }
  },
  hud(game, p) {
    const d = p.data;
    const thief = game.players.find((o) => o.data.sheep?.from === d.nest);
    const free = game.state.sheep.some((s) => s.on === 'meadow' || s.on === 'air');
    return {
      objective: thief
        ? thief.name + ' has a sheep of yours. Fire brings it back!'
        : d.tug
          ? 'It lets go in a moment: stay over the nest'
          : d.sheep
            ? d.sheep.from
              ? 'It kicks, and they are after you. Home with it!'
              : 'Carry it home to your nest'
            : free
              ? 'Swoop low over a sheep'
              : 'The meadow is empty: look into the nests of the others',
      crosshair: false,
      bars: [
        ...(d.tug ? [{ label: 'Tug', value: Math.round(d.tug * 20) / 20, max: 1, color: '#7fd6ff' }] : []),
        { label: 'Fire', value: Math.round(d.breath * 20) / 20, max: 1, color: d.breath < 0.5 ? '#a08a80' : '#ff9b2f' },
      ],
    };
  },
  onBump(game, { player, other, force }) {
    if (force > 6 && player.ready('bump', 1)) game.fx('dust', V.add(V.lerp(player.pos, other.pos, 0.5), [0, 1.2, 0]), { sound: 'punch', volume: 0.5 });
  },

  // --- Bots ---
  bot(game, bot) {
    const d = bot.data;
    const { old, sheep } = game.state;
    if (bot.stunned) return;
    // Fire at who carries something, or comes for one's own.
    if (d.breath >= 0.5) {
      const worth = (o) => o.data.sheep || o.data.tug || V.flat(o, d.nest.at) < 9;
      if (bot.foes().some((o) => this.burns(bot, o) && worth(o) && !o.wait('singed')) && chance(0.2 + d.bold * 0.35)) bot.press('primary');
      if (old?.nest && this.burns(bot, old.t, 2) && chance(0.4)) bot.press('primary');
    }
    const over = (at, up) => {
      // High on the way, and down only over the place.
      const far = V.flat(bot, at);
      bot.goTo(V.at(at, far > 13 ? Math.max(at[1] + up, 8) : at[1] + up), { near: 0.5 });
    };
    // After who takes what is theirs, when that is not too far.
    const rob = bot.foes().find((o) => o.data.sheep?.from === d.nest || (o.data.tug && d.nest.thief === o && d.nest.cry > game.time));
    if (rob && !d.sheep && d.breath >= 0.5 && !rob.wait('singed') && V.flat(rob, bot) < 16 + d.bold * 26)
      return bot.goTo(V.add(rob.pos, [0, 0.4, 0]), { near: 1 });
    if (d.sheep) return over(d.nest.at, 2);
    if (old?.nest === d.nest && V.flat(old.t, d.nest.at) < 12 && d.breath >= 0.5) return over(V.go(old.t.pos, bot.pos, 5), 0.5);
    if (d.breath >= 0.5 && d.bold > 0.45) {
      const thief = bot.nearest(bot.foes().filter((o) => o.data.sheep && !o.wait('singed') && V.flat(o, bot) < 10 + d.bold * 12));
      if (thief) return bot.goTo(V.add(thief.pos, [0, 0.4, 0]), { near: 1 });
    }
    // The nearest sheep, on the meadow or in a nest that has many.
    const price = (s) => {
      const near = V.flat(bot, s.t) + V.flat(s.t, d.nest.at) * 0.5;
      return s.on === 'nest' ? near + 34 - d.sly * 20 - s.nest.sheep.length * 2 : near;
    };
    const list = sheep.filter((s) => (s.on === 'nest' ? s.nest !== d.nest && s === s.nest.sheep.at(-1) && s.nest.shut < game.time + 1 : s.on !== 'claws'));
    const s = bot.claim(list, (s) => -price(s));
    if (!s) return over([0, 0, 0], 9);
    over(s.t.pos, s.on === 'nest' ? 2.2 : 1.4);
  },

  onSwap(game, { player }) {
    this.grow(player);
  },
  onDress(game, { player: p }) {
    if (game.teams.length) return;
    const { nest } = p.data;
    Object.assign(nest, { name: p.name, color: p.look.shirt });
    nest.flag.color = p.look.shirt;
    this.sign(nest);
    p.data.dragon.color = p.look.shirt;
  },
  onTimeUp(game) {
    game.end({ reason: 'Everybody counts their sheep' });
  },
});
