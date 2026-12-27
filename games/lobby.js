// The lobby is a game too, without an end. Its doors come from the server: game.games.
/** So many games have a door, others each day. The rest is behind the one in the middle. */
const DOORS = 6;
/** The arcade machines have a game on their own screen, without going anywhere. */
const MINIS = [
  ['tall-order', 'Tall Order'],
  ['hot-air', 'Hot Air'],
  ['space-mop', 'Space Mop'],
];
const R = 12;
/** How far the walk around the deck goes, and the colour of all paths. */
const WALK = 17;
const PATH = '#d8b98a';
const LIGHTS = ['#ffd23f', '#ff7a59', '#5fe0ff', '#ff8ad1', '#9be37a'];

// The sign over the doors, seven rows of five lamps for each letter.
const FONT = {
  F: '11111 10000 10000 11110 10000 10000 10000',
  O: '01110 10001 10001 10001 10001 10001 01110',
  R: '11110 10001 10001 11110 10100 10010 10001',
  K: '10001 10010 10100 11000 10100 10010 10001',
  A: '01110 10001 10001 11111 10001 10001 10001',
  D: '11110 10001 10001 10001 10001 10001 11110',
  E: '11111 10000 10000 11110 10000 10000 11111',
};
// What stands next to a door, so one sees what is behind it.
const DECOR = {
  manor: ['chair', 'plant'],
  plaza: ['bush', 'bin'],
  gallery: ['easel', 'paintbucket'],
  nightwood: ['stump', 'lantern'],
  neon: ['crate', 'bin'],
  toyfactory: ['pot', 'crate'],
  north: ['barrel', 'crate'],
  arcade: ['stool', 'plant'],
  canyon: ['cactus', 'rock'],
  lagoon: ['barrel', 'flag'],
};
/** The cable car, from here up the mountain, and the way to its doors on the left. */
const LIFT = [
  [27.5, 0.1, -16],
  [64, 34, -58],
];
/** How far the houses of the stations are from the middle of the car. */
const HOUSE = 3.4;
/** The middle of the mountain, behind the station. */
const PEAK = [71, 0, -78];
const AHEAD = V.norm([LIFT[1][0] - LIFT[0][0], 0, LIFT[1][2] - LIFT[0][2]]);
const LEFT = [AHEAD[2], 0, -AHEAD[0]];
/** What animals eat, and where one gets it: at the stable, on the square, and at the forest. */
const SNACKS = [
  ['carrot', '#f08a34', '#6fae4a'],
  ['biscuit', '#d9a562', '#d9a562'],
  ['nut', '#a8683a', '#6b4226'],
];
/** So long an animal has had enough of being stroked. */
const CONTENT = 10;
// In the north-west one flies, in the west are the horses, in the east one plays ball, and south-east is the fair.
const PAD = [-34, 0.1, -17];
/** The Ferris wheel: how high its middle is, how far out the cabins hang, and how deep below. One gets in from the west. */
const WHEEL = { pos: [25.6, 0, 25.5], hub: 9.5, r: 6.6, hang: 2.55 };
const CABINS = ['#e8604c', '#ffd23f', '#2fb8a6', '#ff8ad1', '#5fb8ff', '#9be37a'];
/** Between the stable and the archery range. */
const FOREST = [-32, 0, 28];
const FIELD = [24, 0, 0];
const JUMP = [18.4, 0, 15.2];
const SONGS = [
  ['entertainer', 'The Entertainer'],
  ['cancan', 'Can-can'],
  ['saints', 'When the Saints'],
  ['hall', 'In the Hall of the Mountain King'],
  ['sailor', 'Drunken Sailor'],
  ['danube', 'The Blue Danube'],
  ['bells', 'Jingle Bells'],
  ['ode', 'Ode to Joy'],
];
const DANCE = [5.4, 0.14, 7];
/** Where one plans a game night. */
const TABLE = [6.4, 0.14, 11];
/** The archery range: one stands here and shoots to +z. */
const RANGE = [-12, 0, 19];
const ARROWS = 10;
/** The carousel, with a horse for each of these colours. */
const ROUND = [11.5, 0, 22.5];
const HORSES = ['#f5efe6', '#ff8ad1', '#5fe0ff', '#ffd23f', '#9be37a', '#b79bff'];
/** Where the horses stand, and the dogs and cats that live here. */
const STABLE = [-30, 0, 6];
const HORSE = [
  ['#a9673c', '#f3e2c0'],
  ['#f1ece2', '#c9b48f'],
  ['#4a3a40', '#e8604c'],
];
const PETS = [
  { model: 'husky', color: '#5f6b7d', color2: '#f6f4ee' },
  { model: 'dog', color: '#c98a4b', color2: '#fff3e0' },
  { model: 'cat', color: '#e8893c', color2: '#fff3e0' },
  { model: 'cat', color: '#3a3340', color2: '#f1ece2', color3: '#ffd23f' },
];
/** Where the balloon waits, and its way around the place: angle, distance, height. */
const DOCK = [-19.5, 0.1, -9];
const RIDE = [
  [-115, 21, 5],
  [-150, 23, 11],
  [170, 24, 15],
  [125, 25, 17],
  [80, 24, 17],
  [35, 22, 16],
  [-10, 20, 15],
  [-45, 18, 13],
  [-75, 17, 11],
  [-100, 19, 8],
  [-114, 21.2, 4],
];
/** From the dock through all these points and back. */
const AIRWAY = [DOCK, V.add(DOCK, [0, 3, 0]), ...RIDE.map(([a, r, y]) => V.add(V.scale(V.dir(a + 180), r), [0, y, 0])), V.add(DOCK, [0, 2, 0]), DOCK];
/** Things in a circle, by the angle from the campfire, looking at the middle. */
const place = (angle, r, to = [0, 0, 0]) => {
  const d = V.dir(180 + angle);
  const pos = [d[0] * r, 0.14, d[2] * r];
  return { pos, turn: V.turn(pos, to) };
};

defineGame({
  name: 'Forkade',
  about: 'Walk through a door to play. Ask the computer for a new game.',
  lobby: true,
  rating: 'everyone',
  realm: 'arcade',
  players: { min: 1, max: 32, fill: 0 },
  duration: 0,
  // A parachute for everybody who falls from high above, but not on the trampoline.
  use: [parachutes({ from: 3, when: (p, game) => p.pos[1] > 3.6 && game.time - (p.data.jumped ?? -9) >= 4 }), archery({ hits: ['target', 'toy'] })],
  controls: [
    { key: 'E', label: 'Doors, computer, wardrobe' },
    { key: 'Click', label: 'Kick, throw, shoot the bow' },
    { key: 'Space', label: 'Jump' },
    { key: 'C', label: 'Down' },
    { key: 'F G H J', label: 'Bow, wave, laugh, dance' },
  ],

  setup(game) {
    game.spawnPoints = Array.from({ length: 10 }, (_, i) => V.circle(3, i, 10, 0.2).map((v, k) => (k === 2 ? v * 0.6 + 5.4 : v)));
    // A round deck with a rug in the middle.
    game.spawn({ shape: 'cyl', pos: [0, -0.06, 0], size: [28.6, 0.17, 28.6], color: '#f0dcc0', pattern: 'tiles', solid: true });
    game.spawn({ shape: 'cyl', pos: [0, -0.02, 0], size: [27, 0.16, 27], color: '#cf9d6c', pattern: 'planks', solid: true });
    [
      [11, '#f5ead8'],
      [10.4, '#e8604c'],
      [9.5, '#f5ead8'],
      [9.1, '#4d4a9c'],
      [5, '#ffd23f'],
      [4.6, '#5d5ab4'],
    ].forEach(([w, color], i) => game.spawn({ shape: 'cyl', pos: [0, 0.1, 0], size: [w, 0.05 + i * 0.008, w], color, pattern: 'carpet', solid: i === 0 }));
    this.sign(game);
    this.lamps(game);
    this.around(game);

    // The computer in the middle.
    game.spawn({
      model: 'computer',
      turn: 180,
      pos: [0, 0.18, -2.4],
      size: [2.2, 2.1, 1.1],
      use: 'Make a game',
      reach: 2.6,
      tag: 'computer',
      label: 'The Computer',
      color: '#4a3b5c',
      color2: '#5fe0ff',
      light: { color: '#5fe0ff', power: 5, range: 6 },
    });
    game.spawn({
      model: 'mirror',
      ...place(-74, 12),
      size: [2, 2.6, 0.35],
      use: 'Change your look',
      reach: 2.4,
      tag: 'wardrobe',
      label: 'Wardrobe',
      color: '#c9a227',
    });
    game.spawn({
      model: 'jukebox',
      ...place(62, 12, DANCE),
      use: 'Play a tune',
      tag: 'jukebox',
      light: { color: '#ff7a59', power: 2, range: 6 },
    });

    // Here one plans a game night. On the table are the cards of the games, and what one can win.
    const [tx, ty, tz] = TABLE;
    game.spawn({ model: 'roundtable', pos: TABLE, solid: true, use: 'Plan a game night', reach: 2.4, tag: 'table' });
    game.spawn({ model: 'trophy', pos: [tx, ty + 0.85, tz], size: [0.4, 0.56, 0.3], turn: 30, color: '#ffd23f', label: 'Game night' });
    for (let i = 0; i < 5; i++) {
      const [x, , z] = V.circle(0.56, i, 5);
      game.spawn({ pos: [tx + x, ty + 0.85, tz + z], size: [0.24, 0.02, 0.34], turn: i * 72 + 20, color: LIGHTS[i] });
    }
    for (let i = 0; i < 4; i++) game.spawn({ model: 'stool', pos: V.add(TABLE, V.circle(1.3, i, 4)), color: '#e8604c' });

    // A fire to sit at.
    game.spawn({ model: 'campfire', pos: [0, 0.14, 10], light: { color: '#ff9b42', power: 8, range: 9 } });
    for (const t of [-55, 0, 55]) {
      const d = V.dir(180 + t);
      game.spawn({ model: 'log', pos: [d[0] * 2.3, 0.14, 10 + d[2] * 2.3], turn: t, use: 'Sit', reach: 1.6, tag: 'seat' });
    }
    // A ball, two goals and a trampoline.
    game.state = { goals: [0, 0], dance: [], best: 0, high: 0, fly: null, dogs: [] };
    game.state.ball = game.spawn({ model: 'ball', pos: [FIELD[0], 1, FIELD[2]], loose: true, stay: 10, bounce: 0.82, color: '#f5efe6', color2: '#ff5d5d' });
    game.spawn({ pos: [FIELD[0], 0.01, FIELD[2]], size: [9, 0.03, 15], color: '#6fa866', pattern: 'stripes' });
    this.boards(game);
    for (const k of [-1, 1]) {
      const c = k < 0 ? '#ff5d5d' : '#3f8cff';
      for (const x of [-1.6, 1.6]) game.block([FIELD[0] + x, 0, FIELD[2] + k * 7.6], [0.18, 2, 0.18], c);
      game.block([FIELD[0], 2, FIELD[2] + k * 7.6], [3.4, 0.18, 0.18], c);
      game.spawn({ pos: [FIELD[0], 0, FIELD[2] + k * 8.1], size: [3.2, 2, 0.5], color: c, mat: 'ghost' });
    }
    game.spawn({ shape: 'cyl', pos: JUMP, size: [3.4, 0.4, 3.4], color: '#7a5cff', solid: true });
    game.spawn({ shape: 'cyl', pos: [JUMP[0], 0.4, JUMP[2]], size: [2.9, 0.06, 2.9], color: '#30343f', touch: true, tag: 'trampoline' });
    for (let x = 0; x < 4; x++)
      for (let z = 0; z < 4; z++)
        game.state.dance.push(
          game.spawn({ pos: [DANCE[0] + (x - 1.5) * 1.1, 0.14, DANCE[2] + (z - 1.5) * 1.1], size: [1.05, 0.05, 1.05], color: '#30343f', mat: 'glow' }),
        );

    game.state.board = game.spawn({ model: 'sign', pos: V.add(FIELD, [-5.6, 0, 2.4]), turn: 90, label: 'Red 0 : 0 Blue', solid: false });
    game.state.mark = game.spawn({ shape: 'none', pos: V.add(JUMP, [0, 2.2, 0]), size: [0.1, 0.1, 0.1], label: 'Jump when you land' });
    this.range(game);
    this.balloon(game);
    this.carousel(game);
    this.cable(game);
    this.bigWheel(game);
    this.helicopter(game);
    this.animals(game);
    // For the pets.
    game.spawn({
      ...{ model: 'ball', pos: [6.5, 0.4, 7], size: [0.34, 0.34, 0.34], color: '#c6f04d', color2: '#fff3e0' },
      ...{ carry: true, bounce: 0.6, stay: 45, tag: 'throw' },
    });

    // Nothing grows where one plays.
    const keep = [JUMP, DOCK];
    this.paths(game, keep);
    this.forest(game, keep);
    for (let k = -0.2; k <= 1.2; k += 0.08) keep.push(V.lerp(...LIFT, k));
    for (const [at, radius] of [
      [V.go(LIFT[0], LEFT, 4.7), 4.5],
      [V.go(LIFT[0], AHEAD, -5), 3.5],
      [PAD, 5.5],
      [STABLE, 7],
      [WHEEL.pos, 9.5],
      [FOREST, 12],
      [ROUND, 6],
      [DOCK, 5],
      ...[1, 9, 17, 25].map((z) => [V.add(RANGE, [0, 0, z]), 7.5]),
      ...[-6, 0, 6].map((z) => [V.add(FIELD, [0, 0, z]), 5]),
      ...[-6, 0, 6].map((x) => [[x, 0, -17.5], 3]),
    ])
      keep.push({ at, radius });
    for (const color of ['#6fae6b', '#8cc27a', '#5a9d78', '#e79a6b', '#f0b45f'])
      game.scatter(color > '#e' ? ['tree'] : ['tree', 'tree', 'pine'], color > '#e' ? 5 : 13, { radius: 50, inner: 31, gap: 4, avoid: keep, color });
    game.scatter(['bush', 'rock', 'mushroom', 'flower', 'flower', 'flower'], 55, {
      radius: 38,
      inner: WALK + 1,
      gap: 1.4,
      avoid: keep,
    });
    this.doors(game);
    this.machines(game);
  },

  /** A walk around the deck, and from there a path to the front of each place. Most end under its floor. */
  paths(game, keep) {
    game.spawn({ shape: 'cyl', pos: [0, 0.015, 0], size: [WALK * 2, 0.04, WALK * 2], color: PATH });
    const from = (to) => V.scale(V.norm([to[0], 0, to[2]]), WALK - 1);
    for (const to of [DOCK, ROUND, JUMP, V.add(FIELD, [-4.6, 0, 0])]) this.path(game, keep, from(to), to);
    this.path(game, keep, DOCK, PAD);
    // Up to the steps of the wheel.
    this.path(game, keep, ROUND, V.add(WHEEL.pos, [-5, 0, 0]));
    this.path(game, keep, [RANGE[0], 0, 11], V.add(RANGE, [0, 0, -1.4]));
    // Along the front of the stable.
    this.path(game, keep, [-14, 0, 7.4], [-20.5, 0, STABLE[2] + 3.4], V.add(STABLE, [-3.7, 0, 3.4]));
    this.path(game, keep, [-20.5, 0, STABLE[2] + 3.4], [-22.5, 0, 17], FOREST);
    // Straight at the open side of the platform.
    const car = V.go(LIFT[0], LEFT, 4.43);
    this.path(game, keep, V.go(car, AHEAD, -14.5), V.go(car, AHEAD, -3));
  },
  /** Through all the points, with round corners. */
  path(game, keep, ...points) {
    const flat = points.map(([x, , z]) => [x, 0.01, z]);
    for (const [i, to] of flat.entries()) {
      if (flat.length > 2) game.spawn({ shape: 'cyl', pos: to, size: [2.2, 0.04, 2.2], color: PATH });
      if (!i) continue;
      const a = flat[i - 1];
      const long = V.flat(a, to);
      game.spawn({ pos: V.lerp(a, to, 0.5), turn: V.turn(a, to), size: [2.2, 0.04, long], color: PATH });
      for (let k = 0; k <= long; k += 1.5) keep.push(V.lerp(a, to, k / long));
    }
  },

  /** Low boards around the field to step over. Above them, only the ball is stopped. */
  boards(game) {
    const [w, l] = [4.6, 7.6];
    const side = (x, z, dx, dz) => {
      game.block(V.add(FIELD, [x, 0, z]), [dx, 0.3, dz], '#f5ead8');
      fence(x, z, dx, dz);
    };
    const fence = (x, z, dx, dz, y = 0) => game.spawn({ shape: 'none', pos: V.add(FIELD, [x, y, z]), size: [dx, 14 - y, dz], solid: 'things' });
    for (const k of [-1, 1]) {
      side(k * w, 0, 0.2, 2 * l + 0.2);
      for (const x of [-1, 1]) {
        side(x * 3.1, k * l, 2.8, 0.2);
        fence(x * 1.75, k * 8.2, 0.2, 1.4);
      }
      fence(0, k * 8.9, 3.6, 0.2);
      fence(0, k * l, 3.4, 0.2, 2.1);
    }
  },

  /** The name of the place, in lamps on a frame behind the doors. */
  sign(game) {
    const [k, z, y] = [0.34, -17.5, 4.6];
    [...'FORKADE'].forEach((c, i) => {
      const parts = [];
      FONT[c]
        .split(' ')
        .forEach((row, r) =>
          [...row].forEach(
            (on, x) => on === '1' && parts.push({ at: [(x - 2) * k, (6.5 - r) * k, 0], size: [k * 0.86, k * 0.86, 0.3], color: 'A', mat: 'glow' }),
          ),
        );
      game.model('letter' + i, { parts, size: [5 * k, 7 * k, 0.3] });
      const x = (i - 3) * k * 6.4;
      game.spawn({
        model: 'letter' + i,
        pos: [x, y, z],
        color: LIGHTS[i % 5],
        bob: 0.05,
      });
    });
    game.spawn({ pos: [0, y - 0.6, z - 0.27], size: [16.6, 3.58, 0.2], color: '#2c2658' });
    game.spawn({ pos: [0, y - 0.8, z - 0.2], size: [17, 0.22, 0.4], color: '#ffd23f' });
    game.spawn({ pos: [0, y + 2.96, z - 0.2], size: [17, 0.22, 0.4], color: '#ffd23f' });
    for (const x of [-7.6, 7.6]) game.spawn({ shape: 'cyl', pos: [x, 0, z - 0.6], size: [0.4, y + 2.9, 0.4], color: '#8a5a3c' });
  },

  /** Lamp posts around the deck, with strings of coloured bulbs from one to the next. */
  lamps(game) {
    const n = 10;
    const r = 15.6;
    const long = 2 * r * Math.sin(Math.PI / n);
    const parts = [];
    const drop = (u) => 3.5 - 0.95 * (1 - u * u);
    for (let i = 0; i <= 12; i++) {
      const u = i / 6 - 1;
      parts.push({ shape: 'sphere', at: [(u * long) / 2, drop(u) - 0.12, 0], size: [0.17, 0.21, 0.17], color: LIGHTS[i % 5], mat: 'glow' });
      if (i === 12) break;
      const v = u + 1 / 6;
      const tilt = Math.atan2(drop(v) - drop(u), long / 12);
      parts.push({
        at: [((u + v) * long) / 4, (drop(u) + drop(v)) / 2, 0],
        size: [long / 12 / Math.cos(tilt), 0.03, 0.03],
        turn: [0, 0, (tilt * 180) / Math.PI],
        color: '#3a3350',
      });
    }
    game.model('bulbs', { parts });
    for (let i = 0; i < n; i++) {
      // No post stands where a path begins.
      const p = V.circle(r, i + 0.5, n);
      game.spawn({ shape: 'cyl', pos: p, size: [0.16, 3.6, 0.16], color: '#4a3b5c', solid: true });
      game.spawn({
        shape: 'sphere',
        pos: [p[0], 3.55, p[2]],
        size: [0.36, 0.36, 0.36],
        color: '#fff0c4',
        mat: 'glow',
        light: i % 2 ? null : { color: '#ffd9a0', power: 9, range: 10 },
      });
      const mid = V.circle(r * Math.cos(Math.PI / n), i, n);
      game.spawn({ model: 'bulbs', pos: mid, turn: V.turn(mid, [0, 0, 0]) });
    }
  },

  /** Hills far away, balloons, arcade machines and places to sit. */
  around(game) {
    for (let i = 0; i < 13; i++) {
      const [w, h] = [rand(34, 58), rand(9, 20)];
      // Far enough that nobody can walk or fall into one.
      const p = V.circle(w / 2 + rand(66, 78), i, 13);
      if (V.flat(p, PEAK) < w / 2 + 26) continue;
      game.spawn({ shape: 'sphere', pos: [p[0], -h * 0.45, p[2]], size: [w, h, w], color: ['#6aa583', '#7db58a', '#8f9fc0', '#a795bf'][i % 4] });
    }
    game.model('balloon', {
      size: [2.6, 4.6, 2.6],
      parts: [
        { shape: 'sphere', at: [0, 3.2, 0], size: [2.6, 2.8, 2.6], color: 'A' },
        { shape: 'sphere', at: [0, 3.2, 0], size: [2.66, 1, 2.66], color: 'B' },
        { shape: 'cone', at: [0, 1.75, 0], size: [1.1, 0.9, 1.1], color: 'A', turn: [180, 0, 0] },
        { at: [0, 0.35, 0], size: [0.8, 0.6, 0.8], color: '#8a5a3c' },
        { at: [0.35, 1.1, 0], size: [0.04, 1, 0.04], color: '#5a3825', both: true },
      ],
    });
    for (const [x, y, z, color, color2] of [
      [-30, 13, -34, '#ff7a59', '#ffd23f'],
      [27, 17, -44, '#5d5ab4', '#ff8ad1'],
      [44, 12, -8, '#2fb8a6', '#f5ead8'],
      [-46, 18, 4, '#ffd23f', '#e8604c'],
    ])
      game.spawn({ model: 'balloon', pos: [x, y, z], color, color2, bob: 0.9, spin: 0.02 });
    for (const x of [-4.2, 4.2]) game.spawn({ model: 'plant', pos: [x, 0.14, -2.6], solid: true });
  },

  // --- Archery ---

  range(game) {
    game.spawn({ pos: V.add(RANGE, [0, 0, 0]), size: [12, 0.12, 3.4], color: '#a9764b', pattern: 'planks', solid: true });
    for (const x of [-5.9, 5.9]) {
      game.spawn({ shape: 'cyl', pos: V.add(RANGE, [x, 0, 1.5]), size: [0.2, 3.2, 0.2], color: '#6b4630', solid: true });
      game.spawn({ shape: 'cyl', pos: V.add(RANGE, [x, 0, -1.5]), size: [0.2, 2.7, 0.2], color: '#6b4630', solid: true });
    }
    for (let i = 0; i < 6; i++)
      game.spawn({ pos: V.add(RANGE, [-5 + i * 2, 2.9, 0]), size: [2, 0.1, 3.8], tilt: [-8, 0, 0], color: i % 2 ? '#f5ead8' : '#e8604c' });
    game.block(V.add(RANGE, [0, 0.12, 1.55]), [11.6, 0.75, 0.14], '#8a5a3c');
    // Above the arrows.
    game.state.stand = game.spawn({ shape: 'none', pos: V.add(RANGE, [-4.6, 1.95, -0.7]), size: [0.1, 0.1, 0.1], label: 'Archery' });
    game.spawn({
      model: 'barrel',
      pos: V.add(RANGE, [-4.6, 0.12, -0.7]),
      size: [0.8, 0.9, 0.8],
      use: 'Take the bow',
      reach: 2.4,
      tag: 'bow',
      color: '#8a5a3c',
    });
    for (let i = 0; i < 5; i++)
      game.spawn({ model: 'arrow', pos: V.add(RANGE, [-4.75 + i * 0.08, 0.9, -0.8 + (i % 2) * 0.2]), tilt: [80, 0, i * 5 - 10], color: LIGHTS[i] });
    for (const [x, y, z, points, slide] of [
      [-3.6, 0.5, 10, 1, 0],
      [2.4, 0.8, 16, 2, 2.6],
      [-1, 1.5, 24, 3, 0.9],
    ]) {
      const pos = V.add(RANGE, [x, y, z]);
      const t = game.spawn({ model: 'target', pos, turn: 0, tag: 'target', data: { x: pos[0], points, slide } });
      for (const k of [-0.5, 0.5]) game.spawn({ on: t, pos: [pos[0] + k, 0, pos[2] + 0.2], size: [0.1, y + 0.9, 0.1], color: '#6b4630' });
    }
    for (let i = 0; i < 4; i++) this.toy(game);
  },
  /** A small balloon that floats up behind the targets. */
  toy(game) {
    const gold = chance(0.2);
    game.spawn({
      shape: 'sphere',
      pos: V.add(RANGE, [rand(-5.5, 5.5), rand(-1, 3), rand(9, 22)]),
      size: gold ? [0.45, 0.54, 0.45] : [0.6, 0.72, 0.6],
      color: gold ? '#ffd23f' : pick(LIGHTS.slice(1)),
      mat: gold ? 'glow' : 'matte',
      tag: 'toy',
      data: { up: gold ? 1.7 : rand(0.5, 1.1), sway: rand(6), gold },
    });
  },
  takeBow(game, p) {
    if (p.data.bow) return this.leaveBow(p);
    p.data.bow = { left: ARROWS, sum: 0, row: 0 };
    p.give({ ...WEAPONS.bow, ammo: ARROWS });
    p.camera({ mode: 'first' });
    p.tip('Hold the button to draw the bow, let go to shoot');
    game.sound('reload', p);
  },
  leaveBow(p) {
    p.data.bow = null;
    p.give(null);
    p.camera(null);
  },
  hud(game, p) {
    const b = p.data.bow;
    if (!b) return {};
    return {
      crosshair: true,
      objective: b.sum + ' points',
      lines: [
        b.left + (b.left === 1 ? ' arrow' : ' arrows') + ' left',
        b.row > 1 ? b.row + ' hits in a row: points ×' + Math.min(5, b.row) : 'Hit after hit counts more and more',
      ],
    };
  },
  archers(game) {
    for (const p of game.players) if (p.data.bow && (Math.abs(p.pos[0] - RANGE[0]) > 8 || Math.abs(p.pos[2] - RANGE[2]) > 4)) this.leaveBow(p);
  },
  /** The kit lets the arrow fly; here they are counted. */
  onLoose(game, { player: p }) {
    const b = p.data.bow;
    if (!b?.left) return;
    b.left--;
    if (b.left) return;
    game.after(2.5, () => {
      const s = game.state;
      const best = b.sum > s.best;
      if (best) {
        s.best = b.sum;
        s.stand.label = 'Archery. Best: ' + b.sum + ', ' + p.name;
        game.fx('confetti', p, { sound: 'fanfare' });
      }
      p.banner(b.sum + ' points', { sub: best ? 'The best so far!' : 'The best so far: ' + s.best, secs: 3 });
      if (p.data.bow !== b) return;
      Object.assign(b, { left: ARROWS, sum: 0, row: 0 });
      p.setAmmo(ARROWS);
    });
  },
  onArrow(game, { player: p, thing: t, ring }) {
    const b = p.data.bow;
    if (!b) return;
    const toy = t.tag === 'toy';
    b.row++;
    const n = (toy ? (t.data.gold ? 10 : 4) : ring * t.data.points) * Math.min(5, b.row);
    b.sum += n;
    p.tip((toy ? (t.data.gold ? 'Gold!' : 'Pop!') : ring === 5 ? 'Bullseye!' : 'Hit!') + ' +' + n);
    p.sound(b.row > 2 ? 'coin' : 'ding');
    game.sound(toy ? 'pop' : 'punch', t);
    if (ring === 5) game.fx('sparks', t, { color: '#ffd23f' });
    if (!toy) return;
    game.fx('paint', t, { color: t.color });
    t.remove();
    game.after(1, () => this.toy(game));
  },
  onMiss(game, { player }) {
    if (player.data.bow) player.data.bow.row = 0;
  },
  fly(game, dt) {
    for (const t of game.find('target')) if (t.data.slide) t.moveTo([t.data.x + Math.sin(game.time * 0.7) * t.data.slide, t.pos[1], t.pos[2]], dt);
    for (const t of game.find('toy')) {
      const y = t.pos[1] + t.data.up * dt;
      if (y > 9) {
        t.remove();
        this.toy(game);
      } else t.pos = [t.pos[0] + Math.sin(game.time + t.data.sway) * 0.008, y, t.pos[2]];
    }
  },

  // --- The carousel ---

  carousel(game) {
    const poles = HORSES.map((_, i) => V.circle(2.7, i, HORSES.length));
    game.model('carousel', {
      size: [8, 5.6, 8],
      parts: [
        { shape: 'cyl', at: [0, 0.13, 0], size: [8, 0.14, 8], color: '#e8604c' },
        { shape: 'cyl', at: [0, 1.9, 0], size: [1.4, 0.5, 1.4], color: '#ffd23f' },
        { shape: 'cyl', at: [0, 3.65, 0], size: [8, 0.35, 8], color: '#ffd23f' },
        { shape: 'cone', at: [0, 4.6, 0], size: [8, 1.6, 8], color: '#e8604c' },
        { shape: 'sphere', at: [0, 5.45, 0], size: [0.4, 0.4, 0.4], color: '#ffd23f', mat: 'glow' },
        ...poles.map((p) => ({ shape: 'cyl', at: [p[0], 1.9, p[2]], size: [0.07, 3.4, 0.07], color: '#ffd23f' })),
        ...Array.from({ length: 16 }, (_, i) => V.circle(4, i, 16)).map((p, i) => ({
          shape: 'sphere',
          at: [p[0], 3.65, p[2]],
          size: [0.2, 0.2, 0.2],
          color: LIGHTS[i % 5],
          mat: 'glow',
        })),
      ],
    });
    game.model('pony', {
      size: [0.5, 1, 1.3],
      parts: [
        { shape: 'sphere', at: [0, 0.78, 0.05], size: [0.42, 0.44, 0.95], color: 'A' },
        { at: [0, 1.08, -0.42], size: [0.2, 0.55, 0.24], turn: [25, 0, 0], color: 'A' },
        { at: [0, 1.3, -0.6], size: [0.2, 0.2, 0.4], color: 'A' },
        { at: [0, 1.16, -0.3], size: [0.07, 0.5, 0.18], turn: [25, 0, 0], color: '#8a5a3c' },
        { at: [0, 0.98, 0.08], size: [0.44, 0.08, 0.4], color: '#e8604c' },
        { at: [0, 0.75, 0.55], size: [0.09, 0.4, 0.09], turn: [-25, 0, 0], color: '#8a5a3c' },
        { at: [0.12, 0.42, -0.28], size: [0.1, 0.5, 0.1], turn: [35, 0, 0], color: 'A', both: true },
        { at: [0.12, 0.42, 0.36], size: [0.1, 0.5, 0.1], turn: [-35, 0, 0], color: 'A', both: true },
      ],
    });
    const s = game.state;
    s.round = game.spawn({ model: 'carousel', pos: ROUND, label: 'Carousel', light: { color: '#ffd98a', power: 10, range: 12 } });
    // One stands on this, and can't walk through the middle: the rest is only to look at.
    game.spawn({ on: s.round, shape: 'cyl', pos: ROUND, size: [7.8, 0.24, 7.8], color: '#cf9d6c', solid: true });
    game.spawn({ on: s.round, shape: 'cyl', pos: V.add(ROUND, [0, 0.2, 0]), size: [1.3, 3.4, 1.3], color: '#f5ead8', solid: true });
    HORSES.forEach((color, i) => {
      const p = poles[i];
      game.spawn({
        on: s.round,
        model: 'pony',
        pos: V.add(ROUND, [p[0], 0.24, p[2]]),
        turn: V.turn([0, 0, 0], [p[2], 0, -p[0]]),
        color,
        solid: true,
        use: 'Ride',
        reach: 1.9,
        tag: 'horse',
      });
    });
    Object.assign(s, { angle: 0, pace: 0 });
  },
  /** It turns while somebody is on it, and comes to rest softly. */
  turnRound(game, dt) {
    const s = game.state;
    const on = game.players.some((p) => V.flat(p, ROUND) < 3.9 && p.pos[1] < 3);
    if (on && s.pace === 0) game.sound('bell', s.round);
    s.pace += clamp((on ? 42 : 0) - s.pace, -14 * dt, 10 * dt);
    if (!s.pace) return;
    s.angle += s.pace * dt;
    s.round.moveTo(ROUND, dt, s.angle);
  },

  // --- The balloon ---

  balloon(game) {
    // From a corner of the basket up to the ring under the balloon.
    const rope = (z) => ({ at: [1.04, 2.1, z * 1.04], size: [0.06, 2.4, 0.06], turn: [-13 * z, 0, 13], color: '#5a3825', both: true });
    game.model('bigballoon', {
      size: [7, 11, 7],
      parts: [
        { shape: 'sphere', at: [0, 7.2, 0], size: [7, 7.4, 7], color: 'A' },
        { shape: 'sphere', at: [0, 7.2, 0], size: [7.1, 2.4, 7.1], color: 'B' },
        { shape: 'sphere', at: [0, 9.9, 0], size: [3.9, 1.9, 3.9], color: 'B' },
        { shape: 'cyl', at: [0, 3.6, 0], size: [2.2, 0.8, 2.2], color: 'A' },
        { shape: 'cyl', at: [0, 3.22, 0], size: [2.4, 0.14, 2.4], color: '#6b4630' },
        { at: [0, 0.08, 0], size: [2.8, 0.16, 2.8], color: '#8a5a3c' },
        { at: [1.35, 0.55, 0], size: [0.12, 0.9, 2.8], color: '#b98352', both: true },
        { at: [1.35, 1, 0], size: [0.2, 0.12, 2.9], color: '#6b4630', both: true },
        { at: [0, 0.55, -1.35], size: [2.8, 0.9, 0.12], color: '#b98352' },
        { at: [0, 1, -1.35], size: [2.9, 0.12, 0.2], color: '#6b4630' },
        rope(-1),
        rope(1),
        // The burner hangs between the ropes.
        ...[-45, 45].map((t) => ({ at: [0, 2.45, 0], size: [2.7, 0.07, 0.07], turn: [0, t, 0], color: '#4b5160', mat: 'metal' })),
        { shape: 'cyl', at: [0, 2.55, 0], size: [0.5, 0.3, 0.5], color: '#4b5160', mat: 'metal' },
        { shape: 'cone', at: [0, 2.93, 0], size: [0.34, 0.5, 0.34], color: '#ffb347', mat: 'glow' },
      ],
    });
    const at = (x, y, z) => V.add(DOCK, [x, y, z]);
    game.spawn({ shape: 'cyl', pos: at(0, -0.1, 0), size: [6, 0.1, 6], color: '#cf9d6c', pattern: 'planks' });
    const balloon = game.spawn({
      model: 'bigballoon',
      pos: at(0, 0, 0),
      color: '#e8604c',
      color2: '#ffd23f',
      solid: false,
      label: 'Balloon ride',
      light: { color: '#ffb347', power: 8, range: 9 },
    });
    const wall = (pos, size) => game.spawn({ shape: 'none', on: balloon, pos: at(...pos), size, solid: true });
    wall([0, 0, 0], [2.8, 0.16, 2.8]);
    wall([-1.35, 0.16, 0], [0.14, 0.9, 2.8]);
    wall([1.35, 0.16, 0], [0.14, 0.9, 2.8]);
    wall([0, 0.16, -1.35], [2.8, 0.9, 0.14]);
    // The gate closes in the air. What one sees of it lies there as a ramp, and flaps up.
    game.state.gate = wall([0, -3, 1.35], [2.8, 0.9, 0.14]);
    game.model('flap', {
      size: [2.8, 1, 0.2],
      parts: [
        { at: [0, 0.45, 0], size: [2.6, 0.9, 0.12], color: '#b98352' },
        { at: [0, 0.92, 0], size: [2.6, 0.12, 0.2], color: '#6b4630' },
      ],
    });
    game.state.flap = game.spawn({ model: 'flap', on: balloon, pos: at(0, 0.1, 1.35), tilt: [90, 0, 0], solid: false });
    game.state.open = 1;
    game.state.balloon = balloon;
  },
  aboard(game) {
    const b = game.state.balloon.pos;
    return game.players.filter((p) => Math.abs(p.pos[0] - b[0]) < 1.4 && Math.abs(p.pos[2] - b[2]) < 1.4 && p.pos[1] - b[1] > -0.2 && p.pos[1] - b[1] < 2);
  },
  sail(game, dt) {
    const s = game.state;
    const { balloon, gate, flap } = s;
    const open = clamp(s.open + (s.fly ? -dt : dt) / 0.7, 0, 1);
    if (open !== s.open) {
      s.open = open;
      flap.tilt = [90 * open * open, 0, 0];
      if (open === 0 || open === 1) game.sound('step', flap);
    }
    if (!s.fly) {
      const on = this.aboard(game).length;
      s.wait = on ? (s.wait ?? 0) + dt : 0;
      const label = on ? 'Off in ' + Math.max(1, Math.ceil(5 - s.wait)) : 'Balloon ride';
      balloon.label = label;
      if (s.wait < 5) return;
      s.wait = 0;
      s.fly = { u: 0 };
      gate.pos = V.add(DOCK, [0, 0.16, 1.35]);
      balloon.label = null;
      game.synth([{ from: 200, to: 90, secs: 1.4, type: 'noise', volume: 0.4 }], balloon);
      for (const p of this.aboard(game)) p.tip('Enjoy the view. Jump out if you dare!');
      return;
    }
    s.fly.u += dt / 4.2;
    const pos = V.curve(AIRWAY, Math.min(s.fly.u, AIRWAY.length - 1), false);
    pos[1] = Math.max(DOCK[1], pos[1]);
    if (chance(dt * 0.5)) game.synth([{ from: 160, to: 90, secs: 0.7, type: 'noise', volume: 0.25 }], balloon);
    balloon.moveTo(pos, dt);
    if (s.fly.u < AIRWAY.length - 1) return;
    s.fly = null;
    balloon.pos = DOCK;
    gate.pos = V.add(DOCK, [0, -3, 1.35]);
    // Who stays in wants another round, after a moment.
    s.wait = -6;
  },

  // --- The cable car, up to the lookout ---

  cable(game) {
    const [a, b] = LIFT;
    const turn = V.turn(a, b);
    // The rope hangs above the way of the car, from house to house.
    const rise = (b[1] - a[1]) / V.flat(a, b);
    const [low, high] = [this.station(game, a, 1, 4.1 - HOUSE * rise), this.station(game, b, -1, 4.1 + HOUSE * rise)];
    game.spawn({ pos: V.lerp(low, high, 0.5), turn, size: [0.09, 0.09, V.dist(low, high)], tilt: [Math.atan(rise) * 57.3, 0, 0], color: '#30343f' });
    game.model('cabin', {
      size: [2.7, 4.3, 2.7],
      parts: [
        { at: [0, 0.08, 0], size: [2.7, 0.16, 2.7], color: '#8a5a3c' },
        ...[-1.27, 1.27].map((z) => ({ at: [1.27, 1.25, z], size: [0.12, 2.3, 0.12], color: 'B', both: true })),
        ...[-1, 1].flatMap((z) => [
          { at: [0, 0.6, z * 1.28], size: [2.6, 0.9, 0.12], color: 'A' },
          { at: [0, 1.08, z * 1.28], size: [2.7, 0.1, 0.18], color: 'B' },
        ]),
        { at: [1.28, 0.6, 0], size: [0.12, 0.9, 2.6], color: 'A' },
        { at: [1.28, 1.08, 0], size: [0.18, 0.1, 2.7], color: 'B' },
        { at: [0, 2.45, 0], size: [2.9, 0.16, 2.9], color: 'A' },
        { at: [0, 2.6, 0], size: [2.2, 0.16, 2.2], color: 'B' },
        { at: [0, 3.35, 0], size: [0.14, 1.5, 0.14], color: '#30343f' },
        { at: [0, 4.1, 0], size: [0.24, 0.24, 1], color: '#30343f' },
      ],
    });
    const car = game.spawn({ model: 'cabin', pos: a, turn, color: '#e8604c', color2: '#fff3e0', solid: false, label: 'Cable car' });
    const right = V.scale(LEFT, -1);
    const wall = (x, y, z, size, o) =>
      game.spawn({ shape: 'none', on: car, pos: V.add(V.go(a, right, x), V.go([0, y, 0], AHEAD, z)), turn, size, solid: true, ...o });
    wall(0, 0, 0, [2.7, 0.16, 2.7]);
    wall(0, 0.16, 1.3, [2.7, 0.95, 0.14]);
    wall(0, 0.16, -1.3, [2.7, 0.95, 0.14]);
    wall(1.3, 0.16, 0, [0.14, 0.95, 2.7]);
    wall(0, 2.4, 0, [2.8, 0.2, 2.8]);
    // A bar across the door while it goes. It waits under the floor.
    const bar = wall(-1.3, 0.75, 0, [0.12, 0.12, 2.5], { shape: 'box', color: '#ffd23f', solid: false, hidden: true });
    Object.assign(game.state, { car, bar, lift: { at: 0, k: 0, wait: 0, going: 0 } });

    // Planks to step in from, seen from the floor of the car: to the left, up, and ahead.
    const by = (p) => (left, y, ahead) => V.add(V.go(p, LEFT, left), V.go([0, y, 0], AHEAD, ahead));
    const [here, there] = [by(a), by(b)];
    const planks = { turn, color: '#cf9d6c', pattern: 'planks', solid: true };
    game.spawn({ ...planks, pos: here(4.43, -0.1, 0), size: [6, 0.16, 6.4] });
    game.model('shelter', {
      parts: [
        ...[-2.8, 2.8].map((z) => ({ at: [2.7, 1.6, z], size: [0.2, 3.2, 0.2], color: '#6b4630', both: true })),
        { at: [1.5, 3.55, 0], size: [3.3, 0.16, 6.8], turn: [0, 0, -16], color: 'A', both: true },
        ...[-2.8, 2.8].map((z) => ({ at: [0, 3.15, z], size: [5.6, 0.18, 0.18], color: '#6b4630' })),
      ],
    });
    game.spawn({ model: 'shelter', pos: here(4.5, 0.06, 0), turn, color: '#e8604c' });
    this.fence(game, here(1.7, 0.06, 3), here(7.3, 0.06, 3));
    const seat = { model: 'bench', turn: turn + 180, use: 'Sit', reach: 1.6, tag: 'seat' };
    game.spawn({ ...seat, pos: here(4.5, 0.06, 2.4) });
    const lamp = { model: 'lantern', light: { color: '#ffb454', power: 4, range: 6 } };
    game.spawn({ ...lamp, pos: here(6.9, 0.06, 2.5) });

    // Up there the deck is as wide as the house, on a shoulder of the mountain.
    this.mountain(game, V.add(there(4.75, 0, 0), [0, -b[1], 0]), b[1]);
    game.spawn({ ...planks, pos: there(4.43, -0.3, 0), size: [6, 0.42, 6.6] });
    this.fence(game, there(7.3, 0.12, 3.2), there(7.3, 0.12, -3.15));
    this.fence(game, there(7.3, 0.12, -3.15), there(5.5, 0.12, -3.15));
    this.fence(game, there(4, 0.12, -3.15), there(1.6, 0.12, -3.15));
    game.spawn({ ...seat, pos: there(5.7, 0.12, 2.75) });
    game.spawn({ ...lamp, pos: there(2.1, 0.12, 2.9) });
    game.spawn({ model: 'flag', pos: there(6.9, 0.12, -2.7), color: '#ffd23f', solid: false });
    // One jumps back towards the lobby.
    game.spawn({ pos: there(4.75, 0, -4.7), turn, size: [1.2, 0.13, 3.2], color: '#e8604c', solid: true });
    game.spawn({ shape: 'none', pos: there(4.75, 2, -4.4), size: [0.1, 0.1, 0.1], label: 'Jump! You have a parachute' });
  },
  /** A white fence from one place to another. */
  fence(game, from, to) {
    const long = V.dist(from, to);
    const turn = V.turn(from, to);
    const mid = V.lerp(from, to, 0.5);
    for (const y of [0.45, 0.9]) game.spawn({ pos: V.add(mid, [0, y, 0]), turn, size: [0.09, 0.09, long], color: '#fff3e0' });
    const n = Math.round(long / 1.4);
    for (let i = 0; i <= n; i++) game.spawn({ pos: V.lerp(from, to, i / n), turn, size: [0.13, 1.05, 0.13], color: '#fff3e0' });
    game.spawn({ shape: 'none', pos: mid, turn, size: [0.14, 1.05, long], solid: true });
  },

  /** The house at an end of the rope, with its wheel in a tower. k: 1 behind the car, -1 ahead of it. rope: how high it
   *  comes in. Returns the place of the wheel. */
  station(game, at, k, rope) {
    const turn = V.turn(...LIFT);
    const [cream, red, wood] = ['#f6e7c8', '#e8604c', '#6b4630'];
    const tall = rope + 1.4;
    const z = k * (HOUSE + 1.5);
    const front = k * (HOUSE - 0.03);
    // Up there the ground falls away behind the deck.
    const deep = k > 0 ? 0.4 : 7;
    const roof = (x, y, wide) => [
      ...[-1, 1].map((s) => ({ at: [x, y + 0.37, z + s * 0.9], size: [wide + 0.7, 0.18, 2.2], turn: [s * 32, 0, 0], color: red })),
      ...[2.3, 1.5, 0.7].map((deep, i) => ({ at: [x, y + 0.13 + i * 0.26, z], size: [wide, 0.27, deep], color: cream })),
    ];
    const window = (x, y) => [
      { at: [x, y, front], size: [1, 0.95, 0.08], color: wood },
      { at: [x, y, front - k * 0.03], size: [0.8, 0.75, 0.08], color: '#ffe08a', mat: 'glow' },
    ];
    const door = (x, z, out) => [
      // Further out than the stone base.
      { at: [x, 1.15, z + out * 0.04], size: [1.1, 2.1, 0.24], color: wood },
      { at: [x, 1.1, z + out * 0.04], size: [0.9, 1.95, 0.32], color: '#5d5ab4' },
      { shape: 'sphere', at: [x + 0.32, 1.1, z + out * 0.21], size: [0.09, 0.09, 0.09], color: '#ffd23f' },
    ];
    const name = k > 0 ? 'valley' : 'peak';
    // Down here only the tower, so that the platform is open to the square.
    // Up there it is one house with the deck: the same stone below both, and a porch.
    const wing = [
      { at: [-4.5, 0.3 - deep / 2, z], size: [6, deep + 0.6, 3.2], color: '#8d86a3' },
      { at: [-4.43, -0.25 - deep / 2, 0], size: [5.8, deep, 6.5], color: '#8d86a3' },
      { at: [-4.43, 1.7, z], size: [6, 3.4, 3], color: cream },
      ...roof(-4.43, 3.4, 6),
      ...window(-4.9, 1.8),
      ...window(-6.4, 1.8),
      ...door(-3, k * HOUSE, -k),
      { at: [-4.6, 3.02, -2.1], size: [6, 0.14, 2.1], turn: [10, 0, 0], color: red },
      { at: [-4.6, 2.74, -1.4], size: [5.6, 0.18, 0.18], color: wood },
      ...[-7.2, -2].map((x) => ({ at: [x, 1.4, -1.4], size: [0.18, 2.7, 0.18], color: wood })),
    ];
    game.model(name, {
      parts: [
        { at: [0, 0.3 - deep / 2, z], size: [3, deep + 0.6, 3.2], color: '#8d86a3' },
        { at: [0, tall / 2, z], size: [2.8, tall, 3], color: cream },
        ...roof(0, tall, 2.8),
        ...(k > 0 ? [...door(0, HOUSE + 3, 1), { at: [0, 0, HOUSE + 3.4], size: [1.4, 0.2, 0.5], color: '#a9a2bd' }] : wing),
        // Where the rope goes in, around the wheel.
        { at: [0, rope, front], size: [1.5, 1.9, 0.08], color: '#30343f' },
        { at: [0.8, rope, front - k * 0.1], size: [0.16, 2.1, 0.3], color: wood, both: true },
        { shape: 'cyl', at: [0, rope, front], size: [1.5, 0.2, 1.5], turn: [0, 0, 90], color: '#ffd23f' },
        { shape: 'cyl', at: [0, rope, front], size: [0.5, 0.5, 0.5], turn: [0, 0, 90], color: '#30343f' },
      ],
    });
    game.spawn({ model: name, pos: at, turn });
    const to = (x, y, z) => V.add(V.go(at, LEFT, -x), V.go([0, y, 0], AHEAD, -z));
    game.spawn({ shape: 'none', pos: to(k > 0 ? 0 : -3, 0, z), turn, size: [k > 0 ? 3 : 9, 3.2, 3.2], solid: true });
    return to(0, rope, front);
  },

  /** Rock below, snow above, and smaller tops around the big one. */
  mountain(game, deck, top) {
    game.spawn({ shape: 'sphere', pos: V.add(deck, [0, -top, 0]), size: [28, top * 2 - 0.5, 28], color: '#8d86a3' });
    game.spawn({ shape: 'none', pos: deck, size: [8, top - 0.3, 8], solid: true });
    for (const [x, z, w, h, color] of [
      [0, 0, 60, 56, '#7f7898'],
      [-22, -8, 38, 33, '#8d86a3'],
      [20, 12, 44, 38, '#746d8c'],
      [16, -20, 46, 43, '#8780a0'],
    ]) {
      const at = V.add(PEAK, [x, -1, z]);
      game.spawn({ shape: 'cone', pos: at, size: [w, h, w], color });
      game.spawn({ shape: 'cone', pos: V.add(at, [0, h * 0.6 + 0.3, 0]), size: [w * 0.43, h * 0.42, w * 0.43], color: '#cfd6ea' });
      game.spawn({ shape: 'none', pos: at, size: [w * 0.45, h * 0.62, w * 0.45], solid: true });
    }
  },
  /** It goes when somebody is in, and comes when somebody waits on the other side. */
  ropeway(game, dt) {
    const { car, bar, lift } = game.state;
    if (!lift.going) {
      const here = LIFT[lift.at];
      const there = V.go(LIFT[1 - lift.at], LEFT, 3);
      const inside = game.players.some((p) => V.flat(p, here) < 1.5 && Math.abs(p.pos[1] - here[1]) < 1);
      const called = !inside && game.players.some((p) => V.flat(p, there) < 4 && Math.abs(p.pos[1] - there[1]) < 1);
      lift.wait = inside || called ? lift.wait + dt : 0;
      const label = inside ? 'Off in ' + Math.max(1, Math.ceil(4 - lift.wait)) : 'Cable car';
      if (car.label !== label) car.label = label;
      if (lift.wait < (inside ? 4 : 1.5)) return;
      lift.going = lift.at ? -1 : 1;
      lift.wait = 0;
      bar.hidden = false;
      bar.solid = true;
      car.label = null;
      game.sound('bell', car);
    }
    lift.k = clamp(lift.k + (lift.going * dt) / 18, 0, 1);
    const k = lift.k * lift.k * (3 - 2 * lift.k);
    car.moveTo(V.lerp(...LIFT, k), dt);
    if (lift.k > 0 && lift.k < 1) return;
    Object.assign(lift, { at: lift.k, going: 0, wait: -4 });
    bar.hidden = true;
    bar.solid = false;
    game.sound('ding', car);
  },

  // --- The Ferris wheel ---

  /** Its middle is so high that the lowest cabin stands at the platform. */
  bigWheel(game) {
    const at = (x, y, z) => V.add(WHEEL.pos, [x, y, z]);
    const { hub, r } = WHEEL;
    const [cream, red, wood] = ['#e6d3b4', '#e8604c', '#6b4630'];
    game.model('wheel', {
      parts: [
        ...[-1.2, 1.2].flatMap((x) => [
          { shape: 'ring', at: [x, 0, 0], size: [2 * r + 0.3, 0.2, 2 * r + 0.3], turn: [0, 0, 90], color: cream },
          { shape: 'ring', at: [x, 0, 0], size: [r, 0.14, r], turn: [0, 0, 90], color: red },
          ...CABINS.slice(0, 3).map((_, i) => ({ at: [x, 0, 0], size: [0.12, 2 * r, 0.16], turn: [i * 60, 0, 0], color: cream })),
        ]),
        ...CABINS.map((_, i) => ({ shape: 'cyl', at: [0, ...this.onRim(i * 60)], size: [0.14, 2.5, 0.14], turn: [0, 0, 90], color: '#4b5160' })),
        ...Array.from({ length: 24 }, (_, i) => ({
          shape: 'sphere',
          at: [-1.33, ...this.onRim(i * 15)],
          size: [0.2, 0.2, 0.2],
          color: LIGHTS[i % 5],
          mat: 'glow',
        })),
        { shape: 'cyl', at: [0, 0, 0], size: [1.3, 2.9, 1.3], turn: [0, 0, 90], color: '#ffd23f' },
      ],
    });
    // Two legs on each side, and the axle on top of them.
    const lean = Math.atan2(4.2, hub);
    game.model('stand', {
      parts: [
        ...[-1.8, 1.8].flatMap((x) => [
          ...[-1, 1].map((k) => ({ at: [x, hub / 2, k * 2.1], size: [0.3, hub / Math.cos(lean), 0.34], turn: [-k * lean * 57.3, 0, 0], color: red })),
          { at: [x, 0.1, 0], size: [0.6, 0.2, 9.2], color: wood },
          { at: [x, hub * 0.62, 0], size: [0.2, 0.2, 3.2], color: red },
        ]),
        { shape: 'cyl', at: [0, hub, 0], size: [0.5, 4.1, 0.5], turn: [0, 0, 90], color: '#4b5160' },
      ],
    });
    game.model('gondola', {
      size: [2, 2.7, 2],
      parts: [
        { at: [0, 0.08, 0], size: [2, 0.16, 2], color: wood },
        ...[-0.95, 0.95].map((z) => ({ at: [0, 0.55, z], size: [1.96, 0.85, 0.1], color: 'A' })),
        { at: [0.95, 0.55, 0], size: [0.1, 0.85, 1.96], color: 'A' },
        ...[-0.95, 0.95].map((z) => ({ at: [0, 1, z], size: [2.04, 0.1, 0.18], color: cream })),
        { at: [0.95, 1, 0], size: [0.18, 0.1, 2.04], color: cream },
        ...[-1, 1].flatMap((x) => [-1, 1].map((z) => ({ at: [x * 0.92, 1.2, z * 0.92], size: [0.08, 2.2, 0.08], color: cream }))),
        { shape: 'cone', at: [0, 2.48, 0], size: [2.7, 0.5, 2.7], color: 'A' },
        { shape: 'cyl', at: [0, 2.22, 0], size: [2.7, 0.08, 2.7], color: cream },
      ],
    });
    game.spawn({ model: 'stand', pos: WHEEL.pos, solid: false });
    for (const x of [-1.8, 1.8]) for (const z of [-4.1, 4.1]) game.spawn({ shape: 'none', pos: at(x, 0, z), size: [0.4, 2.2, 0.7], solid: true });
    // Up two steps to the cabins. A fence keeps everybody else away from below.
    game.block(at(-3, 0, 0), [3.6, 0.34, 4], '#cf9d6c', { pattern: 'planks' });
    game.block(at(-5.1, 0, 0), [0.7, 0.17, 2.6], '#b98352');
    for (const k of [-1, 1]) {
      this.fence(game, at(-2.4, 0, k * 2.1), at(-2.4, 0, k * 8));
      this.fence(game, at(-2.4, 0, k * 8), at(2.4, 0, k * 8));
      this.fence(game, at(-1.3, 0.34, k * 1.9), at(-4.7, 0.34, k * 1.9));
    }
    this.fence(game, at(2.4, 0, -8), at(2.4, 0, 8));
    const wheel = game.spawn({ model: 'wheel', pos: at(0, hub, 0), solid: false, light: { color: '#ffd98a', power: 4, range: 9 } });
    game.spawn({ shape: 'none', pos: at(-2.2, 3.2, 0), size: [0.1, 0.1, 0.1], label: 'Ferris wheel' });
    const cabins = CABINS.map((color, i) => {
      const pos = this.hangs(i * 60);
      const cabin = game.spawn({ model: 'gondola', pos, color, solid: false });
      const wall = (p, size) => game.spawn({ shape: 'none', on: cabin, pos: V.add(pos, p), size, solid: true });
      wall([0, 0, 0], [2, 0.16, 2]);
      for (const k of [-1, 1]) wall([0, 0.16, k * 0.95], [2, 0.9, 0.12]);
      wall([0.95, 0.16, 0], [0.12, 0.9, 2]);
      const door = game.spawn({ on: cabin, pos: V.add(pos, [-0.95, 0.6, 0]), size: [0.08, 0.4, 1.8], color: cream, solid: i > 0, hidden: !i });
      return { cabin, door, since: 0 };
    });
    game.state.wheel = { wheel, cabins, angle: 0, goal: 0, pace: 0, wait: 0 };
  },
  /** A place on the wheel, from its middle: up and along. 0 is at the bottom. */
  onRim: (deg) => [-Math.cos(deg / 57.2958) * WHEEL.r, -Math.sin(deg / 57.2958) * WHEEL.r],
  /** The floor of the cabin that hangs there. */
  hangs(deg) {
    const [y, z] = this.onRim(deg);
    return V.add(WHEEL.pos, [0, WHEEL.hub + y - WHEEL.hang, z]);
  },
  /** It turns while somebody is in, once around for each. It stops for those who wait. */
  turnWheel(game, dt) {
    const w = game.state.wheel;
    const people = game.players.filter((p) => Math.abs(p.pos[0] - WHEEL.pos[0]) < 5 && Math.abs(p.pos[2] - WHEEL.pos[2]) < 9);
    const inside = ({ cabin: { pos } }) =>
      people.filter((p) => V.flat(p, pos) < 1.4 && Math.abs(p.pos[0] - pos[0]) < 1 && Math.abs(p.pos[1] - pos[1] - 0.2) < 1.2);
    const riders = w.cabins.some((c) => inside(c).length);
    const low = w.cabins[((-Math.round(w.goal / 60) % 6) + 6) % 6];
    if (!w.pace) {
      w.wait = riders ? w.wait + dt : 0;
      if (w.wait < 4) return;
      Object.assign(w, { wait: 0, pace: 0.5, goal: w.goal + 60 });
      Object.assign(low.door, { solid: true, hidden: false });
      low.since = w.angle;
      game.sound('bell', low.cabin);
      for (const p of inside(low)) p.tip('Enjoy the view');
      return;
    }
    // Shortly before a cabin is at the bottom: does it have to stop there?
    const left = w.goal - w.angle;
    const waits = people.some((p) => p.pos[0] < WHEEL.pos[0] - 1.1 && p.pos[1] > 0.2 && p.pos[1] < 1.6 && Math.abs(p.pos[2] - WHEEL.pos[2]) < 2);
    const full = inside(low).length;
    const stop = !riders || (full ? w.goal - low.since >= 359 : waits);
    if (!stop && left < 7) w.goal += 60;
    w.pace = Math.min(10, w.pace + 5 * dt, stop ? 0.6 + left * 1.2 : 10);
    w.angle = Math.min(w.goal, w.angle + w.pace * dt);
    w.wheel.tilt = [w.angle % 360, 0, 0];
    w.cabins.forEach(({ cabin }, i) => cabin.moveTo(this.hangs(w.angle + i * 60), dt));
    if (w.angle < w.goal) return;
    w.pace = 0;
    Object.assign(low.door, { solid: false, hidden: true });
    game.sound('ding', low.cabin);
  },

  // --- The forest, with squirrels and birds ---

  forest(game, keep) {
    const at = (x, z) => V.add(FOREST, [x, 0, z]);
    game.spawn({ shape: 'cyl', pos: FOREST, size: [23, 0.012, 23], color: '#5b9159' });
    const avoid = [...keep, { at: FOREST, radius: 3.4 }];
    const grow = (model, count, size, color) => game.scatter(model, count, { at: FOREST, radius: 11, gap: 2.3, avoid, size, color });
    game.state.trees = [
      ...grow('tree', 6, [3.2, 5.4, 3.2], '#5a9d62'),
      ...grow('tree', 8, [2.6, 4.3, 2.6], '#79ad5c'),
      ...grow('tree', 3, [2.4, 3.9, 2.4], '#e0a050'),
    ];
    grow('pine', 8, [2.4, 5.6, 2.4], '#3f7a5a');
    game.scatter(['mushroom', 'flower', 'bush', 'stump', 'mushroom'], 22, {
      at: FOREST,
      radius: 11,
      inner: 3,
      gap: 1.2,
      avoid: [...keep, ...game.state.trees],
    });
    game.spawn({ model: 'log', pos: at(1.2, 2.2), turn: 160, use: 'Sit', reach: 1.6, tag: 'seat' });
    game.spawn({ model: 'log', pos: at(-2.3, 0.6), turn: 75, use: 'Sit', reach: 1.6, tag: 'seat' });
    game.spawn({ model: 'sign', pos: V.add(FOREST, [12.2, 0, -10.6]), turn: 10, label: 'Forest' });
    const coats = ['#b5602f', '#8a4a2b', '#6d6470', '#c4743a'];
    const feathers = [
      ['#6b5848', '#e8763a'],
      ['#4f86c6', '#ffe08a'],
      ['#6b5848', '#e8763a'],
      ['#4f86c6', '#ffe08a'],
      ['#3f3a4a', '#6a6478'],
      ['#7a9a5a', '#f4e6a0'],
    ];
    const wild = (o) => ({ t: game.spawn({ ...o, pos: this.spot(game) ?? FOREST, turn: rand(360), solid: false }), way: [], until: rand(4), up: false });
    game.state.squirrels = coats.map((color) => wild({ model: 'squirrel', color }));
    game.state.birds = feathers.map(([color, color2]) => wild({ model: 'bird', color, color2 }));
  },
  /** Somewhere on the ground of the forest, in reach of a place, with no tree on the way there. */
  spot(game, from = null, far = 9) {
    for (let i = 0; i < 12; i++) {
      const a = V.go(from ?? FOREST, rand(360), rand(from ? 0.8 : 0, far));
      const to = [a[0], 0, a[2]];
      if (V.flat(to, FOREST) < 10 && this.free(game, from ?? to, to)) return to;
    }
    return null;
  },
  /** Whether no trunk is on the straight way, but for the one of its own tree. */
  free(game, a, b, own = null) {
    const long = V.flat(a, b) || 1;
    return !game.state.trees.some((t) => {
      if (t === own) return false;
      const k = clamp(((t.pos[0] - a[0]) * (b[0] - a[0]) + (t.pos[2] - a[2]) * (b[2] - a[2])) / (long * long), 0, 1);
      return V.flat(t, V.lerp(a, b, k)) < 0.55;
    });
  },
  /** The nearest that frightens it. A cat that creeps gets close. */
  scare(game, at, far) {
    const all = [
      ...game.state.dogs.map(({ n, dog }) => [V.flat(n, at), dog.data.creeps ? 1.4 : far, n]),
      ...game.players.map((p) => [V.flat(p, at) + (p.pos[1] > 3 ? 99 : 0), far * 0.5, p]),
    ].filter(([d, reach]) => d < reach);
    return all.sort((a, b) => a[0] - b[0])[0]?.[2] ?? null;
  },
  /** The same for one on the ground, which looks around a few times a second. */
  startled(game, o, far) {
    if (o.up || game.time < (o.look ?? 0)) return null;
    o.look = game.time + 0.2;
    return this.scare(game, o.t, far);
  },
  /** Along its way, one piece after the other: [place, seconds, tilt]. */
  along(game, o) {
    if (game.time < o.until) return true;
    const next = o.way.shift();
    if (!next) return false;
    const [to, secs, tilt = 0] = next;
    if (V.flat(o.t, to) > 0.05) o.t.turn = V.turn(o.t.pos, to);
    o.t.tilt = [tilt, 0, 0];
    o.t.moveTo(to, secs);
    o.until = game.time + secs;
    return true;
  },
  wildlife(game) {
    if (!game.players.length) return;
    for (const o of game.state.squirrels) this.squirrel(game, o);
    for (const o of game.state.birds) this.bird(game, o);
  },
  squirrel(game, o) {
    const { t } = o;
    const from = this.startled(game, o, 5);
    if (from) {
      // Up the nearest tree that is not behind who comes. On a trunk already, it turns around.
      const here = [t.pos[0], 0, t.pos[2]];
      const climbs = t.pos[1] > 0.05;
      const trees = climbs ? [o.tree] : game.state.trees.filter((x) => this.free(game, here, x.pos, x));
      const tree = trees.sort((a, b) => V.flat(a, t) - V.flat(a, from) * 0.6 - V.flat(b, t) + V.flat(b, from) * 0.6)[0];
      if (tree) {
        const foot = climbs ? here : V.go(tree.pos, V.norm(V.sub(here, tree.pos)), 0.2 * (tree.size[0] / 2.6));
        const top = tree.size[1] * 0.36;
        const up = [V.add(foot, [0, top, 0]), Math.max(0.1, (top - t.pos[1]) / 3.2), 90];
        Object.assign(o, { up: true, tree, until: 0, way: climbs ? [up] : [[foot, V.flat(here, foot) / 7.5 + 0.05], up] });
      }
    }
    if (this.along(game, o)) return;
    if (o.up) {
      // It looks down until they have gone.
      if (this.scare(game, t, 6)) return void (o.until = game.time + rand(1.5, 3));
      o.up = false;
      const foot = [t.pos[0], 0, t.pos[2]];
      const out = V.go(foot, V.norm(V.sub(foot, o.tree.pos)), 0.7);
      o.way = [
        [foot, 0.8, 90],
        [out, 0.3],
      ];
      return;
    }
    if (this.peck(game, o)) return;
    const to = chance(0.6) && this.spot(game, t.pos, 3.5);
    if (to) o.way = [[to, V.flat(t, to) / 2.6]];
    else o.until = game.time + rand(1, 4);
  },
  bird(game, o) {
    const { t, up } = o;
    const from = this.startled(game, o, 3.6);
    if (from) {
      // When one flies off, those next to it go too.
      for (const b of game.state.birds) if (!b.up && V.flat(b.t, t) < 4) this.flyOff(game, b);
      game.sound('chirp', t);
    }
    if (this.along(game, o)) return;
    if (chance(0.15)) game.sound('chirp', t, { volume: 0.4 });
    if (up) {
      const to = this.spot(game, null, 7);
      if (!to || this.scare(game, to, 6)) return void (o.until = game.time + rand(2, 5));
      o.way = this.arc(t.pos, to);
      o.up = false;
      return;
    }
    if (this.peck(game, o)) return;
    const to = chance(0.5) && this.spot(game, t.pos, 1.2);
    if (to) o.way = [[to, V.flat(t, to) / 1.1]];
    else o.until = game.time + rand(1, 3.5);
  },
  /** To the top of a tree, where no other sits. */
  flyOff(game, o) {
    const taken = game.state.birds.map((b) => b.up && b.tree);
    const tree = pick(game.state.trees.filter((x) => !taken.includes(x)));
    const top = V.add(tree.pos, [0, tree.size[1] * 0.965, 0]);
    Object.assign(o, { up: true, tree, until: 0, way: [...this.arc(o.t.pos, top), [top, rand(6, 16)]] });
  },
  /** An arc through the air, in short pieces. */
  arc(from, to) {
    const n = 6;
    const high = Math.max(from[1], to[1]) + 1.4;
    const point = (k) => {
      const p = V.lerp(from, to, k);
      return [p[0], p[1] + (high - Math.max(from[1], to[1])) * 4 * k * (1 - k), p[2]];
    };
    return Array.from({ length: n }, (_, i) => [point((i + 1) / n), Math.max(0.12, V.dist(point(i / n), point((i + 1) / n)) / 5.5)]);
  },
  /** true while a dog is after a squirrel, or a cat after a bird. */
  hunt(game, n, dog) {
    const d = dog.data;
    const h = d.hunt;
    if (!h) return false;
    const cat = dog.model === 'cat';
    const gone = h.o.up;
    d.creeps = false;
    if (gone && !h.lost) Object.assign(h, { lost: true, until: game.time + (cat ? 3 : 5) });
    if (game.time > h.until) {
      d.hunt = null;
      return false;
    }
    if (!gone) {
      const far = V.flat(n, h.o.t);
      d.creeps = cat && far > 1.8;
      n.goTo(h.o.t, { run: !d.creeps, near: 0.3 });
    } else if (cat || V.flat(n, h.o.tree) < 1.9) {
      n.stop();
      n.lookAt(h.o.t);
      if (n.ready('call', cat ? 3 : 1.1)) game.sound(cat ? 'meow' : 'bark', dog, { volume: 0.6 });
      if (!cat && chance(0.3)) n.press('jump');
    } else n.goTo(h.o.tree, { run: true, near: 1.4 });
    return true;
  },
  /** What a dog or a cat could go after. */
  prey: (game, n, dog, far) => n.nearest(game.state[dog.model === 'cat' ? 'birds' : 'squirrels'].filter((o) => !o.up && V.flat(o.t, n) < far).map((o) => o.t)),
  chase(game, n, dog, far) {
    const t = this.prey(game, n, dog, far);
    if (t) dog.data.hunt = { o: [...game.state.squirrels, ...game.state.birds].find((o) => o.t === t), until: game.time + 15 };
    return !!t;
  },

  // --- The helicopter ---

  helicopter(game) {
    game.spawn({ shape: 'cyl', pos: [PAD[0], -0.05, PAD[2]], size: [8, 0.15, 8], color: '#4d4a6b', solid: true });
    game.spawn({ shape: 'ring', pos: PAD, size: [7, 0.06, 7], color: '#ffd23f' });
    for (const [x, w, d] of [
      [-1, 0.5, 3],
      [1, 0.5, 3],
      [0, 2, 0.5],
    ])
      game.spawn({ pos: V.add(PAD, [x, 0, 0]), size: [w, 0.05, d], color: '#fff3e0' });
    const heli = game.spawn({
      model: 'helicopter',
      pos: PAD,
      turn: -60,
      color: '#e8604c',
      solid: false,
      use: 'Fly',
      reach: 2.2,
      tag: 'helicopter',
      label: 'Helicopter',
    });
    const rotor = game.spawn({ model: 'rotor', pos: V.add(PAD, [0, 2.3, 0]), turn: -60, on: heli });
    game.state.heli = { heli, rotor, pilot: null, until: 0 };
  },
  takeOff(game, p) {
    const h = game.state.heli;
    if (h.pilot || h.home) return void p.tip('Wait until it is back');
    Object.assign(h, { pilot: p, until: game.time + 120 });
    p.teleport(h.heli.pos, h.heli.turn);
    p.ride = 'fly';
    p.speed = 2.5;
    h.heli.turn = 0;
    h.heli.attach(p, [0, 0, 0], { lean: [1, 1] });
    h.rotor.spin = 3;
    Object.assign(h.heli, { use: 'Get out', reach: 0.8, label: null });
    p.tip('Jump goes up, crouch goes down. Land where you like and get out');
    game.sound('whoosh', p);
  },
  /** On the ground it waits where it is. Left in the air, it finds its way back alone. */
  getOut(game) {
    const h = game.state.heli;
    const p = h.pilot;
    if (!p) return;
    const pos = [...p.pos];
    // It may stand on an edge, with nothing right below its middle.
    const floor = p.onGround ? pos[1] : Math.min(pos[1], game.floorAt(pos[0], pos[2]) ?? 0);
    const landed = pos[1] - floor < 1.2;
    const turn = p.turn;
    h.pilot = null;
    p.ride = null;
    p.speed = 1;
    p.teleport(V.go(pos, turn + 90, 2));
    if (!landed) return this.flyHome(game, pos);
    const at = [pos[0], floor + 0.02, pos[2]];
    h.heli.moveTo(at, 0.3, turn);
    game.fx('dust', at, { size: 1.6 });
    this.park(game, V.flat(at, PAD) > 5);
  },
  /** away: somewhere else than at home, where it goes by itself after a while. */
  park(game, away) {
    const { heli, rotor } = game.state.heli;
    rotor.spin = 0;
    Object.assign(heli, { use: 'Fly', reach: 2.2, label: 'Helicopter' });
    game.state.heli.leave = away ? game.time + 90 : null;
  },
  flyHome(game, pos) {
    const h = game.state.heli;
    const { heli, rotor } = h;
    Object.assign(heli, { use: null, label: null });
    rotor.spin = 3;
    Object.assign(h, { home: true, leave: null });
    // Over the mountain, if it has to be.
    const y = Math.max(pos[1], 13);
    const way = [
      [pos, 0.1],
      [[pos[0], y, pos[2]], (y - pos[1]) / 6 + 0.1],
      [[PAD[0], y, PAD[2]], V.flat(pos, PAD) / 11 + 0.1],
      [PAD, y / 6],
    ];
    let at = 0;
    for (const [to, secs] of way) {
      game.after(at, () => heli.moveTo(to, secs, -60));
      at += secs;
    }
    game.after(at + 0.3, () => {
      h.home = false;
      this.park(game, false);
    });
  },
  flight(game, dt) {
    const h = game.state.heli;
    const p = h.pilot;
    if (!p) return void (h.leave && game.time > h.leave && this.flyHome(game, h.heli.pos));
    if (game.time > h.until) {
      p.tip('The tank is empty');
      return this.getOut(game);
    }
    // As far as the mountain, and a little higher.
    const far = V.flat(p, [0, 0, 0]);
    const back = far > 100 ? (-24 * dt) / far : 0;
    p.push([p.pos[0] * back, p.pos[1] > 62 ? -30 * dt : 0, p.pos[2] * back]);
  },

  // --- Horses to ride, and dogs and cats that run around ---

  animals(game) {
    const at = (x, y, z) => V.add(STABLE, [x, y, z]);
    // A roof on four posts, straw, and a trough.
    for (const x of [-4.4, 4.4]) for (const z of [-2, 2]) game.spawn({ shape: 'cyl', pos: at(x, 0, z), size: [0.3, 3.4, 0.3], color: '#6b4630', solid: true });
    for (const k of [-1, 1]) game.spawn({ pos: at(0, 3.6, k * 1.35), size: [10, 0.16, 3.2], tilt: [k * 20, 0, 0], color: '#e8604c' });
    game.spawn({ pos: at(0, 0, 0), size: [9.6, 0.06, 4.6], color: '#e3c878' });
    game.block(at(0, 0, -2.1), [8.6, 1.1, 0.16], '#8a5a3c', { pattern: 'planks' });
    game.block(at(3, 0, -1.5), [2, 0.6, 0.7], '#8a5a3c');
    game.spawn({ pos: at(3, 0.55, -1.5), size: [1.8, 0.08, 0.5], color: '#4db8ff', mat: 'glow' });
    HORSE.forEach(([color, color2], i) => {
      const coat = { color, color2, color3: color2 };
      const home = at((i - 1) * 2.7 - 0.2, 0.06, 0.3);
      game.spawn({ model: 'horse', pos: home, turn: 180, ...coat, use: 'Ride', reach: 2, tag: 'steed', data: { home, coat, by: null, leave: null } });
    });
    // Whoever comes to its head can stroke it.
    for (const horse of game.find('steed')) {
      horse.data.head = game.spawn({ shape: 'none', size: [0.5, 0.5, 0.5], reach: 1.5, tag: 'head', data: { horse, says: 'Pet' }, use: 'Pet' });
      this.head(horse);
    }
    this.baskets(game, [at(-6, 0, 1.9), [3.4, 0.1, 12.4], V.add(FOREST, [8, 0, -13.4])]);
    game.spawn({ shape: 'none', pos: at(0, 4.4, 0), size: [0.1, 0.1, 0.1], label: 'Horses' });
    game.spawn({ model: 'sign', pos: at(5.9, 0, 1.5), turn: 180, use: 'Your own horse', tag: 'groom' });
    PETS.forEach((look, i) => this.dog(game, V.circle(9 + i * 3, i + 0.4, PETS.length, 0.2), look));
  },
  /** An animal is somebody who can't be seen, with a dog on them: so it finds its way like everybody. */
  dog(game, pos, look, owner = null) {
    const n = game.npc({ pos, name: ' ' });
    n.hidden = n.ghost = n.nameHidden = true;
    const use = owner ? 'Pet ' + owner.pet.name : 'Pet';
    const dog = game.spawn({
      ...look,
      use,
      reach: 1.6,
      tag: 'dog',
      data: { owner, friend: owner, until: owner ? Infinity : 0, says: use },
    });
    dog.attach(n);
    game.state.dogs.push({ n, dog });
  },
  /** Somebody has thrown the small ball: the animal that is with them brings it back. */
  onDrop(game, { player, thing, thrown }) {
    if (thing.tag !== 'throw' || !thrown) return;
    const { dogs } = game.state;
    const near = player.nearest(dogs.filter(({ dog }) => dog.data.friend === player || !dog.data.friend).map((o) => o.n));
    const o = dogs.find(({ dog }) => dog.data.owner === player) ?? dogs.find(({ n }) => n === near);
    if (!o || player.distance(o.n) > 25) return;
    // Only one goes for it: another would take it out of the mouth of this one, or out of a hand.
    for (const { dog } of dogs) if (dog.data.fetch?.ball === thing) dog.data.fetch = null;
    o.dog.data.fetch = { ball: thing, to: player, end: game.time + 25 };
    game.sound(o.dog.model === 'cat' ? 'meow' : 'bark', o.dog);
  },
  /** true while an animal runs for the ball, or comes back with it. */
  fetch(game, n, dog) {
    const f = dog.data.fetch;
    if (!f) return false;
    const { ball, to, has } = f;
    const over = game.time > f.end || !game.players.includes(to);
    if (over || ball.holder || (has && V.flat(n, to) < 2.3)) {
      if (has) this.letGo(ball, n);
      if (has && !over) game.fx('hearts', n);
      dog.data.fetch = null;
      return false;
    }
    n.goTo(has ? to : ball, { run: true, near: has ? 1.6 : 0.3 });
    if (has || V.flat(n, ball) > 1.2 || Math.abs(ball.pos[1] - n.pos[1]) > 1) return true;
    f.has = true;
    ball.carry = false;
    ball.attach(n, [0, dog.model === 'cat' ? 0.55 : 0.72, -0.62]);
    return true;
  },
  letGo(ball, n) {
    ball.pos = V.add(n.pos, V.add(V.scale(V.dir(n.turn), 0.8), [0, 0.4, 0]));
    ball.carry = true;
  },
  /** It can do something when one strokes it. */
  trick(game, n, dog) {
    if (dog.data.fetch || !n.ready('trick', 1.2)) return;
    if (chance(0.5)) n.press('jump');
    else dog.during(0.8, { spin: 1.25 });
  },

  /** The place to stroke a horse. */
  head(horse) {
    horse.data.head.hidden = !!horse.data.by;
    horse.data.head.pos = V.go(V.add(horse.pos, [0, 1.1, 0]), horse.turn, 1.15);
  },
  /** An animal that has just been stroked is content, and nobody is asked to do it again at once. */
  stroke(game, player, thing) {
    const it = thing.data.horse ?? thing;
    if (!thing.data.owner && !thing.data.horse) Object.assign(thing.data, { friend: player, until: game.time + 60 });
    player.emote('wave', 1);
    thing.use = null;
    game.after(CONTENT, () => (thing.use = thing.data.says));
    this.happy(game, it);
  },
  happy(game, it) {
    const o = game.state.dogs.find(({ dog }) => dog === it);
    if (o) this.trick(game, o.n, it);
    const voice = { horse: 'neigh', cat: 'meow', dog: 'bark' }[it.model] ?? 'chirp';
    game.fx('hearts', V.add(it.pos, [0, it.model === 'horse' ? 1.6 : 0.3, 0]), { sound: voice, volume: 0.6 });
  },

  // --- Snacks: one gives them to an animal, or throws them and looks who comes ---

  baskets(game, places) {
    const cyl = (at, wide, high, color, more) => ({ shape: 'cyl', at, size: [wide, high, wide], color, ...more });
    const ball = (x, w, color) => ({ shape: 'sphere', at: [x, 0.08, 0], size: [w, 0.13, 0.13], color });
    const lying = { turn: [0, 0, 90] };
    game.model('carrot', {
      size: [0.4, 0.14, 0.14],
      parts: [cyl([-0.02, 0.07, 0], 0.12, 0.26, 'A', lying), ball(-0.14, 0.14, 'A'), cyl([0.15, 0.07, 0], 0.07, 0.12, 'B', lying)],
    });
    game.model('biscuit', { size: [0.36, 0.14, 0.14], parts: [cyl([0, 0.08, 0], 0.08, 0.22, 'A', lying), ball(-0.12, 0.13, 'A'), ball(0.12, 0.13, 'A')] });
    game.model('nut', { size: [0.2, 0.16, 0.14], parts: [ball(0, 0.18, 'A'), cyl([0.06, 0.08, 0], 0.14, 0.05, 'B', lying)] });
    game.model('basket', {
      size: [0.8, 0.5, 0.8],
      parts: [
        cyl([0, 0.2, 0], 0.7, 0.4, '#b98549'),
        cyl([0, 0.4, 0], 0.78, 0.07, '#8a5a3c'),
        cyl([0, 0.12, 0], 0.73, 0.05, '#8a5a3c'),
        cyl([0, 0.435, 0], 0.64, 0.01, '#5d4030'),
      ],
    });
    SNACKS.forEach(([model, color, color2], i) => {
      const pos = places[i];
      game.spawn({ model: 'basket', pos, solid: true, use: 'Take a ' + model, reach: 1.8, tag: 'basket', data: { model, color, color2 } });
      for (let k = 0; k < 6; k++)
        game.spawn({ model, color, color2, pos: V.add(pos, V.circle(k ? 0.19 : 0, k, 5, 0.43)), turn: k * 67, tilt: [0, 0, k * 9 - 20] });
    });
  },
  takeSnack(game, p, look) {
    if (p.holding || p.data.bow) return;
    p.data.snack?.remove();
    const snack = game.spawn({ ...look, pos: p.pos, carry: true, reach: 1.4, tag: 'snack', data: { by: p } });
    p.data.snack = snack;
    snack.remove(90);
    p.pickUp(snack);
    p.tip('Give it to an animal, or throw it and see who comes');
    game.sound('pop', p);
  },
  eat(game, snack, it) {
    const { by } = snack.data;
    game.fx('paint', V.add(it.pos, [0, 0.3, 0]), { color: snack.color, size: 0.4 });
    snack.remove();
    if (it.tag === 'dog' && !it.data.owner) Object.assign(it.data, { friend: by, until: game.time + 120 });
    this.happy(game, it);
  },
  /** What lies there and can be eaten. */
  crumbs: (game) => game.find('snack').filter((t) => !t.holder),
  /** true while a dog or a cat runs for a snack. */
  nibble(game, n, dog) {
    const d = dog.data;
    if (d.fetch?.has) return false;
    const all = this.crumbs(game).filter((t) => !game.state.dogs.some((o) => o.dog !== dog && o.dog.data.snack === t));
    const t = (d.snack = all.includes(d.snack) ? d.snack : n.nearest(all.filter((t) => V.flat(t, n) < 14)));
    if (!t) return false;
    if (V.flat(t, n) < 1.1) {
      n.stop();
      n.lookAt(t);
      this.eat(game, t, dog);
    } else n.goTo(t, { run: true, near: 0.6 });
    return true;
  },
  /** Small ones come too, when nobody is near, and a horse takes what lies in front of it. */
  peck(game, o) {
    const t = this.crumbs(game).find((t) => V.flat(t, o.t) < 7 && this.free(game, o.t.pos, t.pos));
    if (!t) return false;
    if (V.flat(t, o.t) < 0.35) this.eat(game, t, o.t);
    else o.way = [[[t.pos[0], 0, t.pos[2]], V.flat(t, o.t) / 2.6]];
    return true;
  },
  graze(game) {
    if (!game.players.length || game.time < game.state.graze) return;
    game.state.graze = game.time + 0.5;
    const free = this.crumbs(game);
    for (const horse of free.length ? game.find('steed') : []) {
      const t = !horse.data.by && free.find((t) => V.flat(t, horse.data.head) < 1.4);
      if (t) this.eat(game, t, horse);
    }
  },

  /** The pet that somebody has chosen comes along with them, if they want that. */
  ownPet(game, p, pet = p.pet?.follows ? p.pet : null) {
    const s = game.state;
    const old = s.dogs.find(({ dog }) => dog.data.owner === p);
    if (old && pet) return void Object.assign(old.dog, { ...pet.look, use: (old.dog.data.says = 'Pet ' + pet.name) });
    if (pet) return this.dog(game, V.go(p.pos, p.turn + 90, 1.6), pet.look, p);
    if (!old) return;
    s.dogs = s.dogs.filter((d) => d !== old);
    if (old.dog.data.fetch?.has) this.letGo(old.dog.data.fetch.ball, old.n);
    old.dog.remove();
    old.n.removeNpc();
  },
  dogs(game) {
    for (const { n, dog } of game.state.dogs) {
      if (!n.ready('think', 0.5)) continue;
      const d = dog.data;
      if (d.friend && (game.time > d.until || !game.players.includes(d.friend))) d.friend = null;
      if (this.nibble(game, n, dog) || this.fetch(game, n, dog) || this.hunt(game, n, dog)) continue;
      const close = n.nearest(game.players);
      const far = d.friend ? V.flat(n, d.friend) : 0;
      // Nobody's pet is left behind.
      if (d.owner && far > 22 && d.owner.onGround && !d.owner.ride && d.owner.pos[1] < 1.5) {
        n.teleport(V.go(d.owner.pos, d.owner.turn + 150, 1.8), d.owner.turn);
        continue;
      }
      if (close && V.flat(n, close) < 1.1) {
        // Never in the way of somebody.
        const away = V.flat(n, close) > 0.1 ? V.norm(V.sub(n.pos, close.pos)) : V.dir(rand(360));
        n.goTo(V.go(close.pos, [away[0], 0, away[2]], 1.8), { near: 0.3 });
      } else if (d.friend) {
        if (far < 7 && n.ready('chase', 6) && this.chase(game, n, dog, 8)) continue;
        if (far > 2.6) n.goTo(d.friend, { near: 1.7, run: far > 4 });
        else if (!n.moving) n.lookAt(d.friend);
      } else if (n.ready('walk', 11)) {
        // Now and then into the forest, where there is something to run after.
        if (this.chase(game, n, dog, 14)) continue;
        if (chance(0.35)) n.goTo(this.spot(game) ?? FOREST, { near: 1 });
        else n.wander({ around: [0, 0, 0], radius: 24, run: chance(0.4) });
      }
      if (chance(0.008)) game.sound(dog.model === 'cat' ? 'meow' : 'bark', dog, { volume: 0.5 });
    }
  },
  mount(game, p, horse) {
    if (horse.data.by || p.data.bow) return;
    Object.assign(horse.data, { by: p, leave: null });
    p.data.steed = horse;
    p.teleport(horse.pos, horse.turn);
    p.ride = 'gallop';
    p.speed = 2.3;
    horse.turn = 0;
    horse.attach(p);
    this.head(horse);
    // Whoever has a horse of their own rides that one.
    Object.assign(horse, { use: 'Get off', reach: 0.8, ...horse.data.coat, ...p.horse?.look });
    p.tip('Jump over whatever is in the way');
    game.sound('neigh', p);
  },
  /** The horse waits where one leaves it, and after a while it is back in the stable. */
  getOff(game, p) {
    const horse = p.data.steed;
    const { pos, turn } = p;
    p.data.steed = null;
    p.ride = null;
    p.speed = 1;
    p.teleport(V.go(pos, turn + 90, 1.2), turn);
    horse.pos = [pos[0], p.onGround ? pos[1] : Math.min(pos[1], game.floorAt(pos[0], pos[2]) ?? 0), pos[2]];
    horse.turn = turn;
    Object.assign(horse, { use: 'Ride', reach: 2 });
    const leave = (horse.data.leave = game.time + 60);
    horse.data.by = null;
    this.head(horse);
    game.after(60, () => {
      if (horse.data.leave !== leave) return;
      Object.assign(horse, horse.data.coat);
      if (V.flat(horse, horse.data.home) < 2) return;
      game.fx('dust', horse, { size: 1.6 });
      horse.pos = horse.data.home;
      horse.turn = 180;
      this.head(horse);
      game.fx('dust', horse, { size: 1.6 });
    });
  },

  /** One's own pet is there, or a dog comes to say hello. */
  onJoin(game, { player }) {
    if (player.pet) return this.ownPet(game, player);
    const free = game.state.dogs.filter(({ dog }) => !dog.data.friend);
    if (free.length) Object.assign(pick(free).dog.data, { friend: player, until: game.time + 25 });
  },
  onDress(game, { player }) {
    this.ownPet(game, player);
    const horse = player.data.steed;
    if (horse) Object.assign(horse, horse.data.coat, player.horse?.look);
  },
  onPart(game, { player }) {
    this.ownPet(game, player, null);
    if (player.data.steed) this.getOff(game, player);
    if (game.state.heli.pilot === player) this.getOut(game);
  },

  machines(game) {
    MINIS.forEach(([mini, title], i) => {
      const light = LIGHTS[(i * 2) % 5];
      game.spawn({
        model: 'cabinet',
        ...place(-43 + (i - 1) * 9, 12.4),
        use: 'Play ' + title,
        label: title,
        reach: 2,
        tag: 'machine',
        data: { mini },
        color: ['#5d5ab4', '#e8604c', '#2fb8a6'][i],
        color2: light,
        solid: true,
        light: { color: light, power: 3, range: 3.5 },
      });
    });
  },

  /** The games of the day, each behind a door, and one door for all of them. */
  doors(game) {
    game.clear('door', 'decor');
    const all = game.games.filter((g) => !g.arcade && g.status === 'published');
    game.state.shown = this.today(game);
    const n = Math.min(DOORS, all.length);
    // Every game has its turn, whatever the number of games is.
    const list = Array.from({ length: n }, (_, i) => all[(Math.floor(Date.now() / 864e5) * n + i) % all.length]);
    list.splice(Math.floor(n / 2), 0, null);
    const step = 25;
    list.forEach((g, i) => {
      const turn = (i - (list.length - 1) / 2) * step;
      const d = V.dir(turn);
      const t = game.spawn({
        model: 'portal',
        pos: [d[0] * R, 0.14, d[2] * R],
        turn: turn + 180,
        use: g ? 'Play ' + g.title : 'See all games',
        reach: 2.6,
        tag: 'door',
        label: g ? g.title : 'All games',
        color: g?.color ?? '#5d5ab4',
        color2: g?.color2 ?? '#ffd23f',
        data: { id: g?.id ?? null },
        solid: true,
        light: { color: g?.color2 ?? '#ffd23f', power: 5, range: 5 },
      });
      if (!g) return void (t.size = V.scale(t.size, 1.25));
      (DECOR[g.realm] ?? DECOR.arcade).forEach((model, k) => {
        const e = V.dir(turn + (k ? 7.4 : -7.4));
        const o = game.spawn({ model, pos: [e[0] * (R + 0.2), 0.14, e[2] * (R + 0.2)], turn: turn + 180, tag: 'decor' });
        const big = Math.max(o.size[0], o.size[1] / 1.9, o.size[2]);
        if (big > 0.85) o.size = V.scale(o.size, 0.85 / big);
      });
    });
  },
  /** What the doors depend on. A new best score is no reason to build them again. */
  today: (game) => Math.floor(Date.now() / 864e5) + JSON.stringify(game.games.map((g) => !g.arcade && [g.id, g.title, g.status, g.color, g.color2])),

  onData(game, { what }) {
    if (what !== 'games') return;
    if (this.today(game) !== game.state.shown) this.doors(game);
  },

  start(game) {
    game.every(300, () => this.today(game) !== game.state.shown && this.doors(game));
    game.every(0.5, () => {
      for (const t of game.state.dance) t.color = chance(0.5) ? pick(['#ff2e88', '#00e5ff', '#ffe14d', '#7a5cff']) : '#30343f';
    });
  },

  onUse(game, { player, thing }) {
    if (game.state.heli.pilot === player) return thing.tag === 'helicopter' && this.getOut(game);
    if (player.data.steed) return thing === player.data.steed && this.getOff(game, player);
    const snack = player.holding?.tag === 'snack' && player.holding;
    if (snack && ['dog', 'steed', 'head'].includes(thing.tag)) return this.eat(game, snack, thing.data.horse ?? thing);
    if (thing.tag === 'basket') return this.takeSnack(game, player, thing.data);
    if (thing.tag === 'helicopter') return this.takeOff(game, player);
    if (thing.tag === 'steed') this.mount(game, player, thing);
    if (thing.tag === 'dog' || thing.tag === 'head') this.stroke(game, player, thing);
    if (thing.tag === 'door') player.open(thing.data.id ? 'game' : 'games', thing.data.id);
    if (thing.tag === 'bow') this.takeBow(game, player);
    if (thing.tag === 'machine') {
      game.sound('coin', thing);
      player.open('mini', thing.data.mini);
    }
    if (thing.tag === 'computer') player.open('computer');
    if (thing.tag === 'wardrobe') player.open('wardrobe');
    if (thing.tag === 'groom') player.open('horse');
    if (thing.tag === 'table') player.open('night');
    if (thing.tag === 'jukebox') {
      this.playTune(game, thing);
      for (const p of game.players) if (p.distance(thing) < 9) p.emote('dance', 6);
    }
    if (thing.tag === 'horse') {
      player.teleport(V.add(thing.pos, [0, thing.size[1] + 0.05, 0]), thing.turn);
      player.emote('sit', 3600);
    }
    if (thing.tag === 'seat') {
      player.teleport([thing.pos[0], thing.pos[1] + 0.5, thing.pos[2]], thing.turn);
      player.emote('sit', 3600);
    }
  },

  onTouch(game, { player, thing }) {
    if (thing.tag !== 'trampoline') return;
    const d = player.data;
    const again = game.time - (d.jumped ?? -9) < 4;
    // Pressing jump all the time is no timing: only one press on the way counts.
    const hit = again && d.presses === 1 && game.time - d.pressed < 0.22;
    // It carries on, one step lower each time, and only a good moment brings one higher.
    d.jumps = again ? Math.max(0, d.jumps - 1) : 0;
    Object.assign(d, { jumped: game.time, top: 0, presses: 0, hit: false });
    player.push([0, 12 + d.jumps * 1.8 - Math.max(0, player.vel[1]), 0]);
    game.sound('jump', player);
    if (hit) this.higher(game, player);
    else if (!again) player.tip('Press jump at the moment you land: then you go higher');
  },

  /** Jump was pressed at the right moment. */
  higher(game, player) {
    const d = player.data;
    const steps = Math.min(8, d.jumps + 2) - d.jumps;
    d.jumps += steps;
    d.hit = true;
    player.push([0, steps * 1.8, 0]);
    game.fx('ring', JUMP, { color: LIGHTS[d.jumps % 5], size: 1 + d.jumps * 0.25, sound: 'coin' });
    if (d.jumps === 8) game.fx('confetti', player);
  },

  /** The next tune. After a while the lobby has its own music again. */
  playTune(game, box) {
    const s = game.state;
    const i = s.tune ?? -1;
    s.tune = i + 1 < SONGS.length ? i + 1 : null;
    s.stopTune?.();
    const [tune, title] = s.tune === null ? ['none', null] : SONGS[s.tune];
    game.sound('click', box);
    game.music({ tune });
    box.label = title;
    box.use = s.tune === null ? 'Play a tune' : 'The next tune';
    s.stopTune =
      title &&
      game.after(100, () => {
        s.tune = null;
        game.music({ tune: 'none' });
        Object.assign(box, { label: null, use: 'Play a tune' });
      });
  },

  /** When jump goes down. A moment too late is still good. */
  timing(game) {
    for (const p of game.players) {
      const d = p.data;
      const now = p.input.jump;
      if (!d?.jumped || game.time - d.jumped > 4) continue;
      if (now && !d.held) {
        if (!d.hit && d.presses === 0 && game.time - d.jumped < 0.16) this.higher(game, p);
        else if (game.time - d.jumped > 0.3) {
          d.presses++;
          d.pressed = game.time;
        }
      }
      d.held = now;
    }
  },

  onAction(game, { player, action }) {
    const b = game.state.ball;
    if (action !== 'primary' || player.data.bow || V.flat(player, b) > 1.9 || Math.abs(player.pos[1] - b.pos[1]) > 1.6) return;
    b.push(V.add(V.scale(V.dir(player.turn), 11), [0, 4.5, 0]));
    game.fx('dust', b, { sound: 'punch' });
  },

  /** Who jumps the highest today? */
  jumpers(game) {
    for (const p of game.players) {
      const d = p.data;
      if (!d?.jumped || game.time - d.jumped > 4) continue;
      if (p.pos[1] > d.top) d.top = p.pos[1];
      else if (d.top > game.state.high + 0.05 && p.vel[1] < -1) {
        game.state.high = d.top;
        game.state.mark.label = 'Highest: ' + d.top.toFixed(1) + ' m, ' + p.name;
      }
    }
  },

  tick(game, dt) {
    this.archers(game);
    this.fly(game, dt);
    this.sail(game, dt);
    this.turnRound(game, dt);
    this.timing(game);
    this.jumpers(game);
    this.ropeway(game, dt);
    this.turnWheel(game, dt);
    this.wildlife(game);
    this.flight(game, dt);
    this.dogs(game);
    this.graze(game);
    for (const p of game.players) {
      if (!p.moving || V.flat(p, DANCE) > 3.2) continue;
      const t = p.nearest(game.state.dance);
      if (V.flat(p, t) < 0.6) t.color = p.look.shirt;
    }
    this.football(game);
  },

  football(game) {
    const s = game.state;
    const b = s.ball;
    const z = b.pos[2] - FIELD[2];
    if (s.scored || Math.abs(z) < 7.9 || Math.abs(z) > 10) return;
    s.scored = true;
    s.goals[z > 0 ? 0 : 1]++;
    const text = 'Red ' + s.goals[0] + ' : ' + s.goals[1] + ' Blue';
    s.board.label = text;
    game.feed('Goal! ' + text);
    game.fx('confetti', b, { sound: 'fanfare' });
    // The ball stays in the net for a moment, then the next kick-off.
    game.after(1.5, () => {
      b.pos = V.add(FIELD, [0, 1.5, 0]);
      s.scored = false;
    });
  },

  onFall(game, { player }) {
    player.revive();
  },
});
