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
  moon: ['rock', 'crate'],
  candy: ['bush', 'pot'],
  castle: ['barrel', 'flag'],
  reef: ['rock', 'barrel'],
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
/** What animals eat, and who eats it. One gets it at the stable, on the square (two of them), and at the forest. */
const SNACKS: [string, string, string, string[]][] = [
  ['carrot', '#f08a34', '#6fae4a', ['horse']],
  ['biscuit', '#d9a562', '#d9a562', ['dog', 'husky']],
  ['fish', '#7fa8c9', '#5b84a8', ['cat']],
  ['nut', '#a8683a', '#6b4226', ['squirrel', 'bird']],
];
/** Whether this animal eats this snack. */
const likes = (it, snack) => SNACKS.some(([model, , , who]) => model === snack.model && who.includes(it.model));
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
const SONGS: [TuneName, string][] = [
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
/** The bucket with the balls for the dogs. */
const BALLS = [2.2, 0.1, 13.2];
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
  story: `
    You are at the place where everybody meets between the games: a round deck with a fair, a stable and a forest around it.
    Aim: none. One finds a game and people to play it with, and has something to do until it starts.

    1. A few games have a door here, each day others, with things of their world beside it. The door in the middle shows all games.
    2. At the computer one makes a new game, at the mirror one changes one's look, and at a table one plans a game night.
    3. To play around: football, a bow and targets, a trampoline, a dance floor, a jukebox, and arcade machines with small games.
    4. To ride: a carousel, a Ferris wheel, a balloon, a cable car up to a lookout, a helicopter for one, and horses.
    5. Dogs and cats walk around, come along and like snacks. A dog brings back a ball from the bucket. In the forest they chase squirrels and birds, which get away.
    6. Whoever likes it quiet sits down at the campfire, in the forest or up on the mountain.

    Good when: two people who wait find something to do together without a word about rules.
    What counts: only the best with the bow and the highest jump, with a name on it. The goals are counted for red and blue.
    The rides start by themselves when somebody is in, and the helicopter and the horses find their way back alone.
    Never: an end, or a winner. A fall that hurts: from high above a parachute opens, and who falls out of the world comes back.
    A bow that somebody takes along: whoever leaves the archery range has it no more.
  `,
  realm: 'arcade',
  players: { min: 1, max: 32, fill: 0 },
  duration: 0,
  // A parachute for everybody who falls from high above, but not on the trampoline.
  use: [
    lobby(),
    parachutes({ from: 3, when: (p, game) => p.pos[1] > 3.6 && game.time - (p.data.jumped ?? -9) >= 4 }),
    archery({ hits: ['target', 'toy'] }),
    football({ at: FIELD }),
    horses(),
    pets(),
  ],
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
    const rings: [number, Color][] = [
      [11, '#f5ead8'],
      [10.4, '#e8604c'],
      [9.5, '#f5ead8'],
      [9.1, '#4d4a9c'],
      [5, '#ffd23f'],
      [4.6, '#5d5ab4'],
    ];
    rings.forEach(([w, color], i) => game.spawn({ shape: 'cyl', pos: [0, 0.1, 0], size: [w, 0.05 + i * 0.008, w], color, pattern: 'carpet', solid: i === 0 }));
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
      data: { open: 'computer' },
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
      data: { open: 'wardrobe' },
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
    game.spawn({ model: 'roundtable', pos: TABLE, solid: true, use: 'Plan a game night', reach: 2.4, data: { open: 'night' } });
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
    // A trampoline.
    game.state = { dance: [], best: 0, high: 0, fly: null };
    game.spawn({ shape: 'cyl', pos: JUMP, size: [3.4, 0.4, 3.4], color: '#7a5cff', solid: true });
    game.spawn({ shape: 'cyl', pos: V.at(JUMP, 0.4), size: [2.9, 0.06, 2.9], color: '#30343f', touch: true, tag: 'trampoline' });
    for (let x = 0; x < 4; x++)
      for (let z = 0; z < 4; z++)
        game.state.dance.push(
          game.spawn({ pos: [DANCE[0] + (x - 1.5) * 1.1, 0.14, DANCE[2] + (z - 1.5) * 1.1], size: [1.05, 0.05, 1.05], color: '#30343f', mat: 'glow' }),
        );

    game.state.mark = game.spawn({ shape: 'none', pos: V.add(JUMP, [0, 2.2, 0]), size: [0.1, 0.1, 0.1], label: 'Jump when you land' });
    this.range(game);
    this.balloon(game);
    this.carousel(game);
    this.cable(game);
    this.bigWheel(game);
    this.helicopter(game);
    this.animals(game);
    // For the dogs: a bucket full of balls, next to the biscuits. A ball that nobody plays with is back in it after a while.
    game.spawn({ model: 'bucket', pos: BALLS, size: [0.8, 0.5, 0.8], color: '#4db8ff', color2: '#fff3e0' });
    game.spawn({ shape: 'none', pos: BALLS, size: [0.76, 0.36, 0.76], solid: true });
    ['#c6f04d', '#ff8a5c', '#ff8ad1'].forEach((color, i) =>
      game.spawn({
        ...{ model: 'ball', pos: this.inBucket(i), size: [0.28, 0.28, 0.28], color, color2: '#fff3e0' },
        ...{ carry: true, bounce: 0.6, stay: 45, tag: 'throw', data: { i, last: null, lies: 0 } },
      }),
    );

    // Nothing grows where one plays.
    const keep: any[] = [JUMP, DOCK];
    this.paths(game, keep);
    this.forest(game, keep);
    for (let k = -0.2; k <= 1.2; k += 0.08) keep.push(V.lerp(LIFT[0], LIFT[1], k));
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
    this.machines(game);
  },

  /** A walk around the deck, and from there a path to the front of each place. Most end under its floor. */
  paths(game: Game, keep) {
    game.spawn({ shape: 'cyl', pos: [0, 0.015, 0], size: [WALK * 2, 0.04, WALK * 2], color: PATH });
    const from = (to) => V.scale(V.norm(V.at(to)), WALK - 1);
    for (const to of [DOCK, ROUND, JUMP, V.add(FIELD, [-4.6, 0, 0])]) keep.push(...game.path([from(to), to], { color: PATH }));
    keep.push(...game.path([DOCK, PAD], { color: PATH }));
    // Up to the steps of the wheel.
    keep.push(...game.path([ROUND, V.add(WHEEL.pos, [-5, 0, 0])], { color: PATH }));
    keep.push(...game.path([[RANGE[0], 0, 11], V.add(RANGE, [0, 0, -1.4])], { color: PATH }));
    // Along the front of the stable.
    keep.push(...game.path([[-14, 0, 7.4], [-20.5, 0, STABLE[2] + 3.4], V.add(STABLE, [-3.7, 0, 3.4])], { color: PATH }));
    keep.push(...game.path([[-20.5, 0, STABLE[2] + 3.4], [-22.5, 0, 17], FOREST], { color: PATH }));
    // Straight at the open side of the platform.
    const car = V.go(LIFT[0], LEFT, 4.43);
    keep.push(...game.path([V.go(car, AHEAD, -14.5), V.go(car, AHEAD, -3)], { color: PATH }));
  },
  /** The name of the place, in lamps on a frame behind the doors. */
  sign(game: Game) {
    const [k, z, y] = [0.34, -17.5, 4.6];
    [...'FORKADE'].forEach((c, i) => {
      const parts = [];
      FONT[c]
        .split(' ')
        .forEach((row, r) =>
          [...row].forEach((on, x) => on === '1' && parts.push(PART.box([(x - 2) * k, (6.5 - r) * k, 0], [k * 0.86, k * 0.86, 0.3], 'A', { mat: 'glow' }))),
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
  lamps(game: Game) {
    const n = 10;
    const r = 15.6;
    const long = 2 * r * Math.sin(Math.PI / n);
    const parts = [];
    const drop = (u) => 3.5 - 0.95 * (1 - u * u);
    for (let i = 0; i <= 12; i++) {
      const u = i / 6 - 1;
      parts.push(PART.ball([(u * long) / 2, drop(u) - 0.12, 0], [0.17, 0.21, 0.17], LIGHTS[i % 5], { mat: 'glow' }));
      if (i === 12) break;
      const v = u + 1 / 6;
      const tilt = Math.atan2(drop(v) - drop(u), long / 12);
      parts.push(
        PART.box([((u + v) * long) / 4, (drop(u) + drop(v)) / 2, 0], [long / 12 / Math.cos(tilt), 0.03, 0.03], '#3a3350', {
          turn: [0, 0, (tilt * 180) / Math.PI],
        }),
      );
    }
    game.model('bulbs', { parts });
    for (let i = 0; i < n; i++) {
      // No post stands where a path begins.
      const p = V.circle(r, i + 0.5, n);
      game.spawn({ shape: 'cyl', pos: p, size: [0.16, 3.6, 0.16], color: '#4a3b5c', solid: true });
      game.spawn({
        shape: 'sphere',
        pos: V.at(p, 3.55),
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
  around(game: Game) {
    for (let i = 0; i < 13; i++) {
      const [w, h] = [rand(34, 58), rand(9, 20)];
      // Far enough that nobody can walk or fall into one.
      const p = V.circle(w / 2 + rand(66, 78), i, 13);
      if (V.flat(p, PEAK) < w / 2 + 26) continue;
      game.spawn({ shape: 'sphere', pos: V.at(p, -h * 0.45), size: [w, h, w], color: ['#6aa583', '#7db58a', '#8f9fc0', '#a795bf'][i % 4] });
    }
    game.model('balloon', {
      size: [2.6, 4.6, 2.6],
      parts: [
        PART.ball([0, 3.2, 0], [2.6, 2.8, 2.6], 'A'),
        PART.ball([0, 3.2, 0], [2.66, 1, 2.66], 'B'),
        PART.cone([0, 1.75, 0], [1.1, 0.9, 1.1], 'A', { turn: [180, 0, 0] }),
        PART.box([0, 0.35, 0], [0.8, 0.6, 0.8], '#8a5a3c'),
        PART.box([0.35, 1.1, 0], [0.04, 1, 0.04], '#5a3825', { both: true }),
      ],
    });
    for (const [x, y, z, color, color2] of [
      [-30, 13, -34, '#ff7a59', '#ffd23f'],
      [27, 17, -44, '#5d5ab4', '#ff8ad1'],
      [44, 12, -8, '#2fb8a6', '#f5ead8'],
      [-46, 18, 4, '#ffd23f', '#e8604c'],
    ] as [number, number, number, Color, Color][])
      game.spawn({ model: 'balloon', pos: [x, y, z], color, color2, bob: 0.9, spin: 0.02 });
    for (const x of [-4.2, 4.2]) game.spawn({ model: 'plant', pos: [x, 0.14, -2.6], solid: true });
  },

  // --- Archery ---

  range(game: Game) {
    game.spawn({ pos: RANGE, size: [12, 0.12, 3.4], color: '#a9764b', pattern: 'planks', solid: true });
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
  toy(game: Game) {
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
  takeBow(game: Game, p: Player) {
    if (p.data.bow) return this.leaveBow(p);
    p.data.bow = { left: ARROWS, sum: 0, row: 0 };
    p.give({ ...WEAPONS.bow, ammo: ARROWS });
    p.camera({ mode: 'first' });
    p.tip('Hold the button to draw the bow, let go to shoot');
    game.sound('reload', p);
  },
  leaveBow(p: Player) {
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
  archers(game: Game) {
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
  fly(game: Game, dt: number) {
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

  carousel(game: Game) {
    const poles = HORSES.map((_, i) => V.circle(2.7, i, HORSES.length));
    game.model('carousel', {
      size: [8, 5.6, 8],
      parts: [
        PART.cyl([0, 0.13, 0], [8, 0.14, 8], '#e8604c'),
        PART.cyl([0, 1.9, 0], [1.4, 0.5, 1.4], '#ffd23f'),
        PART.cyl([0, 3.65, 0], [8, 0.35, 8], '#ffd23f'),
        PART.cone([0, 4.6, 0], [8, 1.6, 8], '#e8604c'),
        PART.ball([0, 5.45, 0], [0.4, 0.4, 0.4], '#ffd23f', { mat: 'glow' }),
        ...poles.map((p) => PART.cyl(V.at(p, 1.9), [0.07, 3.4, 0.07], '#ffd23f')),
        ...Array.from({ length: 16 }, (_, i) => V.circle(4, i, 16)).map((p, i) => PART.ball(V.at(p, 3.65), [0.2, 0.2, 0.2], LIGHTS[i % 5], { mat: 'glow' })),
      ],
    });
    game.model('pony', {
      size: [0.5, 1, 1.3],
      parts: [
        PART.ball([0, 0.78, 0.05], [0.42, 0.44, 0.95], 'A'),
        PART.box([0, 1.08, -0.42], [0.2, 0.55, 0.24], 'A', { turn: [25, 0, 0] }),
        PART.box([0, 1.3, -0.6], [0.2, 0.2, 0.4], 'A'),
        PART.box([0, 1.16, -0.3], [0.07, 0.5, 0.18], '#8a5a3c', { turn: [25, 0, 0] }),
        PART.box([0, 0.98, 0.08], [0.44, 0.08, 0.4], '#e8604c'),
        PART.box([0, 0.75, 0.55], [0.09, 0.4, 0.09], '#8a5a3c', { turn: [-25, 0, 0] }),
        PART.box([0.12, 0.42, -0.28], [0.1, 0.5, 0.1], 'A', { turn: [35, 0, 0], both: true }),
        PART.box([0.12, 0.42, 0.36], [0.1, 0.5, 0.1], 'A', { turn: [-35, 0, 0], both: true }),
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
        pos: V.add(ROUND, V.at(p, 0.24)),
        turn: V.turn([p[2], 0, -p[0]]),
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
  turnRound(game: Game, dt: number) {
    const s = game.state;
    const on = game.players.some((p) => V.flat(p, ROUND) < 3.9 && p.pos[1] < 3);
    if (on && s.pace === 0) game.sound('bell', s.round);
    s.pace += clamp((on ? 42 : 0) - s.pace, -14 * dt, 10 * dt);
    if (!s.pace) return;
    s.angle += s.pace * dt;
    s.round.moveTo(ROUND, dt, s.angle);
  },

  // --- The balloon ---

  balloon(game: Game) {
    // From a corner of the basket up to the ring under the balloon.
    const rope = (z) => PART.box([1.04, 2.1, z * 1.04], [0.06, 2.4, 0.06], '#5a3825', { turn: [-13 * z, 0, 13], both: true });
    game.model('bigballoon', {
      size: [7, 11, 7],
      parts: [
        PART.ball([0, 7.2, 0], [7, 7.4, 7], 'A'),
        PART.ball([0, 7.2, 0], [7.1, 2.4, 7.1], 'B'),
        PART.ball([0, 9.9, 0], [3.9, 1.9, 3.9], 'B'),
        PART.cyl([0, 3.6, 0], [2.2, 0.8, 2.2], 'A'),
        PART.cyl([0, 3.22, 0], [2.4, 0.14, 2.4], '#6b4630'),
        PART.box([0, 0.08, 0], [2.8, 0.16, 2.8], '#8a5a3c'),
        PART.box([1.35, 0.55, 0], [0.12, 0.9, 2.8], '#b98352', { both: true }),
        PART.box([1.35, 1, 0], [0.2, 0.12, 2.9], '#6b4630', { both: true }),
        PART.box([0, 0.55, -1.35], [2.8, 0.9, 0.12], '#b98352'),
        PART.box([0, 1, -1.35], [2.9, 0.12, 0.2], '#6b4630'),
        rope(-1),
        rope(1),
        // The burner hangs between the ropes.
        ...[-45, 45].map((t) => PART.box([0, 2.45, 0], [2.7, 0.07, 0.07], '#4b5160', { turn: [0, t, 0], mat: 'metal' })),
        PART.cyl([0, 2.55, 0], [0.5, 0.3, 0.5], '#4b5160', { mat: 'metal' }),
        PART.cone([0, 2.93, 0], [0.34, 0.5, 0.34], '#ffb347', { mat: 'glow' }),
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
    const wall = ([x, y, z]: Point, size: Point) => game.spawn({ shape: 'none', on: balloon, pos: at(x, y, z), size, solid: true });
    wall([0, 0, 0], [2.8, 0.16, 2.8]);
    wall([-1.35, 0.16, 0], [0.14, 0.9, 2.8]);
    wall([1.35, 0.16, 0], [0.14, 0.9, 2.8]);
    wall([0, 0.16, -1.35], [2.8, 0.9, 0.14]);
    // The gate closes in the air. What one sees of it lies there as a ramp, and flaps up.
    game.state.gate = wall([0, -3, 1.35], [2.8, 0.9, 0.14]);
    game.model('flap', {
      size: [2.8, 1, 0.2],
      parts: [PART.box([0, 0.45, 0], [2.6, 0.9, 0.12], '#b98352'), PART.box([0, 0.92, 0], [2.6, 0.12, 0.2], '#6b4630')],
    });
    game.state.flap = game.spawn({ model: 'flap', on: balloon, pos: at(0, 0.1, 1.35), tilt: [90, 0, 0], solid: false });
    game.state.open = 1;
    game.state.balloon = balloon;
  },
  aboard(game: Game) {
    const b = game.state.balloon.pos;
    return game.players.filter((p) => Math.abs(p.pos[0] - b[0]) < 1.4 && Math.abs(p.pos[2] - b[2]) < 1.4 && p.pos[1] - b[1] > -0.2 && p.pos[1] - b[1] < 2);
  },
  sail(game: Game, dt: number) {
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

  cable(game: Game) {
    const [a, b] = LIFT;
    const turn = V.turn(a, b);
    // The rope hangs above the way of the car, from house to house.
    const rise = (b[1] - a[1]) / V.flat(a, b);
    const [low, high] = [this.station(game, a, 1, 4.1 - HOUSE * rise), this.station(game, b, -1, 4.1 + HOUSE * rise)];
    game.spawn({ pos: V.lerp(low, high, 0.5), turn, size: [0.09, 0.09, V.dist(low, high)], tilt: [Math.atan(rise) * 57.3, 0, 0], color: '#30343f' });
    game.model('cabin', {
      size: [2.7, 4.3, 2.7],
      parts: [
        PART.box([0, 0.08, 0], [2.7, 0.16, 2.7], '#8a5a3c'),
        ...[-1.27, 1.27].map((z) => PART.box([1.27, 1.25, z], [0.12, 2.3, 0.12], 'B', { both: true })),
        ...[-1, 1].flatMap((z) => [PART.box([0, 0.6, z * 1.28], [2.6, 0.9, 0.12], 'A'), PART.box([0, 1.08, z * 1.28], [2.7, 0.1, 0.18], 'B')]),
        PART.box([1.28, 0.6, 0], [0.12, 0.9, 2.6], 'A'),
        PART.box([1.28, 1.08, 0], [0.18, 0.1, 2.7], 'B'),
        PART.box([0, 2.45, 0], [2.9, 0.16, 2.9], 'A'),
        PART.box([0, 2.6, 0], [2.2, 0.16, 2.2], 'B'),
        PART.box([0, 3.35, 0], [0.14, 1.5, 0.14], '#30343f'),
        PART.box([0, 4.1, 0], [0.24, 0.24, 1], '#30343f'),
      ],
    });
    const car = game.spawn({ model: 'cabin', pos: a, turn, color: '#e8604c', color2: '#fff3e0', solid: false, label: 'Cable car' });
    const right = V.scale(LEFT, -1);
    const wall = (x: number, y: number, z: number, size: Point, o?: ThingOptions) =>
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
    const planks: ThingOptions = { turn, color: '#cf9d6c', pattern: 'planks', solid: true };
    game.spawn({ ...planks, pos: here(4.43, -0.1, 0), size: [6, 0.16, 6.4] });
    game.model('shelter', {
      parts: [
        ...[-2.8, 2.8].map((z) => PART.box([2.7, 1.6, z], [0.2, 3.2, 0.2], '#6b4630', { both: true })),
        PART.box([1.5, 3.55, 0], [3.3, 0.16, 6.8], 'A', { turn: [0, 0, -16], both: true }),
        ...[-2.8, 2.8].map((z) => PART.box([0, 3.15, z], [5.6, 0.18, 0.18], '#6b4630')),
      ],
    });
    game.spawn({ model: 'shelter', pos: here(4.5, 0.06, 0), turn, color: '#e8604c' });
    game.fence(here(1.7, 0.06, 3), here(7.3, 0.06, 3));
    const seat = { model: 'bench', turn: turn + 180, use: 'Sit', reach: 1.6, tag: 'seat' };
    game.spawn({ ...seat, pos: here(4.5, 0.06, 2.4) });
    const lamp = { model: 'lantern', light: { color: '#ffb454', power: 4, range: 6 } };
    game.spawn({ ...lamp, pos: here(6.9, 0.06, 2.5) });

    // Up there the deck is as wide as the house, on a shoulder of the mountain.
    this.mountain(game, V.add(there(4.75, 0, 0), [0, -b[1], 0]), b[1]);
    game.spawn({ ...planks, pos: there(4.43, -0.3, 0), size: [6, 0.42, 6.6] });
    game.fence(there(7.3, 0.12, 3.2), there(7.3, 0.12, -3.15));
    game.fence(there(7.3, 0.12, -3.15), there(5.5, 0.12, -3.15));
    game.fence(there(4, 0.12, -3.15), there(1.6, 0.12, -3.15));
    game.spawn({ ...seat, pos: there(5.7, 0.12, 2.75) });
    game.spawn({ ...lamp, pos: there(2.1, 0.12, 2.9) });
    game.spawn({ model: 'flag', pos: there(6.9, 0.12, -2.7), color: '#ffd23f', solid: false });
    // One jumps back towards the lobby.
    game.spawn({ pos: there(4.75, 0, -4.7), turn, size: [1.2, 0.13, 3.2], color: '#e8604c', solid: true });
    game.spawn({ shape: 'none', pos: there(4.75, 2, -4.4), size: [0.1, 0.1, 0.1], label: 'Jump! You have a parachute' });
  },
  /** The house at an end of the rope, with its wheel in a tower. k: 1 behind the car, -1 ahead of it. rope: how high it
   *  comes in. Returns the place of the wheel. */
  station(game: Game, at, k, rope) {
    const turn = V.turn(LIFT[0], LIFT[1]);
    const [cream, red, wood] = ['#f6e7c8', '#e8604c', '#6b4630'];
    const tall = rope + 1.4;
    const z = k * (HOUSE + 1.5);
    const front = k * (HOUSE - 0.03);
    // Up there the ground falls away behind the deck.
    const deep = k > 0 ? 0.4 : 7;
    const roof = (x, y, wide) => [
      ...[-1, 1].map((s) => PART.box([x, y + 0.37, z + s * 0.9], [wide + 0.7, 0.18, 2.2], red, { turn: [s * 32, 0, 0] })),
      ...[2.3, 1.5, 0.7].map((deep, i) => PART.box([x, y + 0.13 + i * 0.26, z], [wide, 0.27, deep], cream)),
    ];
    const window = (x, y) => [
      PART.box([x, y, front], [1, 0.95, 0.08], wood),
      PART.box([x, y, front - k * 0.03], [0.8, 0.75, 0.08], '#ffe08a', { mat: 'glow' }),
    ];
    const door = (x, z, out) => [
      // Further out than the stone base.
      PART.box([x, 1.15, z + out * 0.04], [1.1, 2.1, 0.24], wood),
      PART.box([x, 1.1, z + out * 0.04], [0.9, 1.95, 0.32], '#5d5ab4'),
      PART.ball([x + 0.32, 1.1, z + out * 0.21], [0.09, 0.09, 0.09], '#ffd23f'),
    ];
    const name = k > 0 ? 'valley' : 'peak';
    // Down here only the tower, so that the platform is open to the square.
    // Up there it is one house with the deck: the same stone below both, and a porch.
    const wing = [
      PART.box([-4.5, 0.3 - deep / 2, z], [6, deep + 0.6, 3.2], '#8d86a3'),
      PART.box([-4.43, -0.25 - deep / 2, 0], [5.8, deep, 6.5], '#8d86a3'),
      PART.box([-4.43, 1.7, z], [6, 3.4, 3], cream),
      ...roof(-4.43, 3.4, 6),
      ...window(-4.9, 1.8),
      ...window(-6.4, 1.8),
      ...door(-3, k * HOUSE, -k),
      PART.box([-4.6, 3.02, -2.1], [6, 0.14, 2.1], red, { turn: [10, 0, 0] }),
      PART.box([-4.6, 2.74, -1.4], [5.6, 0.18, 0.18], wood),
      ...[-7.2, -2].map((x) => PART.box([x, 1.4, -1.4], [0.18, 2.7, 0.18], wood)),
    ];
    game.model(name, {
      parts: [
        PART.box([0, 0.3 - deep / 2, z], [3, deep + 0.6, 3.2], '#8d86a3'),
        PART.box([0, tall / 2, z], [2.8, tall, 3], cream),
        ...roof(0, tall, 2.8),
        ...(k > 0 ? [...door(0, HOUSE + 3, 1), PART.box([0, 0, HOUSE + 3.4], [1.4, 0.2, 0.5], '#a9a2bd')] : wing),
        // Where the rope goes in, around the wheel.
        PART.box([0, rope, front], [1.5, 1.9, 0.08], '#30343f'),
        PART.box([0.8, rope, front - k * 0.1], [0.16, 2.1, 0.3], wood, { both: true }),
        PART.cyl([0, rope, front], [1.5, 0.2, 1.5], '#ffd23f', { turn: [0, 0, 90] }),
        PART.cyl([0, rope, front], [0.5, 0.5, 0.5], '#30343f', { turn: [0, 0, 90] }),
      ],
    });
    game.spawn({ model: name, pos: at, turn });
    const to = (x, y, z) => V.add(V.go(at, LEFT, -x), V.go([0, y, 0], AHEAD, -z));
    game.spawn({ shape: 'none', pos: to(k > 0 ? 0 : -3, 0, z), turn, size: [k > 0 ? 3 : 9, 3.2, 3.2], solid: true });
    return to(0, rope, front);
  },

  /** Rock below, snow above, and smaller tops around the big one. */
  mountain(game: Game, deck, top) {
    game.spawn({ shape: 'sphere', pos: V.add(deck, [0, -top, 0]), size: [28, top * 2 - 0.5, 28], color: '#8d86a3' });
    game.spawn({ shape: 'none', pos: deck, size: [8, top - 0.3, 8], solid: true });
    for (const [x, z, w, h, color] of [
      [0, 0, 60, 56, '#7f7898'],
      [-22, -8, 38, 33, '#8d86a3'],
      [20, 12, 44, 38, '#746d8c'],
      [16, -20, 46, 43, '#8780a0'],
    ] as [number, number, number, number, Color][]) {
      const at = V.add(PEAK, [x, -1, z]);
      game.spawn({ shape: 'cone', pos: at, size: [w, h, w], color });
      game.spawn({ shape: 'cone', pos: V.add(at, [0, h * 0.6 + 0.3, 0]), size: [w * 0.43, h * 0.42, w * 0.43], color: '#cfd6ea' });
      game.spawn({ shape: 'none', pos: at, size: [w * 0.45, h * 0.62, w * 0.45], solid: true });
    }
  },
  /** It goes when somebody is in, and comes when somebody waits on the other side. */
  ropeway(game: Game, dt: number) {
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
    car.moveTo(V.lerp(LIFT[0], LIFT[1], k), dt);
    if (lift.k > 0 && lift.k < 1) return;
    Object.assign(lift, { at: lift.k, going: 0, wait: -4 });
    bar.hidden = true;
    bar.solid = false;
    game.sound('ding', car);
  },

  // --- The Ferris wheel ---

  /** Its middle is so high that the lowest cabin stands at the platform. */
  bigWheel(game: Game) {
    const at = (x, y, z) => V.add(WHEEL.pos, [x, y, z]);
    const { hub, r } = WHEEL;
    const [cream, red, wood] = ['#e6d3b4', '#e8604c', '#6b4630'];
    game.model('wheel', {
      parts: [
        ...[-1.2, 1.2].flatMap((x) => [
          PART.ring([x, 0, 0], [2 * r + 0.3, 0.2, 2 * r + 0.3], cream, { turn: [0, 0, 90] }),
          PART.ring([x, 0, 0], [r, 0.14, r], red, { turn: [0, 0, 90] }),
          ...CABINS.slice(0, 3).map((_, i) => PART.box([x, 0, 0], [0.12, 2 * r, 0.16], cream, { turn: [i * 60, 0, 0] })),
        ]),
        ...CABINS.map((_, i) => PART.cyl([0, ...this.onRim(i * 60)], [0.14, 2.5, 0.14], '#4b5160', { turn: [0, 0, 90] })),
        ...Array.from({ length: 24 }, (_, i) => PART.ball([-1.33, ...this.onRim(i * 15)], [0.2, 0.2, 0.2], LIGHTS[i % 5], { mat: 'glow' })),
        PART.cyl([0, 0, 0], [1.3, 2.9, 1.3], '#ffd23f', { turn: [0, 0, 90] }),
      ],
    });
    // Two legs on each side, and the axle on top of them.
    const lean = Math.atan2(4.2, hub);
    game.model('stand', {
      parts: [
        ...[-1.8, 1.8].flatMap((x) => [
          ...[-1, 1].map((k) => PART.box([x, hub / 2, k * 2.1], [0.3, hub / Math.cos(lean), 0.34], red, { turn: [-k * lean * 57.3, 0, 0] })),
          PART.box([x, 0.1, 0], [0.6, 0.2, 9.2], wood),
          PART.box([x, hub * 0.62, 0], [0.2, 0.2, 3.2], red),
        ]),
        PART.cyl([0, hub, 0], [0.5, 4.1, 0.5], '#4b5160', { turn: [0, 0, 90] }),
      ],
    });
    game.model('gondola', {
      size: [2, 2.7, 2],
      parts: [
        PART.box([0, 0.08, 0], [2, 0.16, 2], wood),
        ...[-0.95, 0.95].map((z) => PART.box([0, 0.55, z], [1.96, 0.85, 0.1], 'A')),
        PART.box([0.95, 0.55, 0], [0.1, 0.85, 1.96], 'A'),
        ...[-0.95, 0.95].map((z) => PART.box([0, 1, z], [2.04, 0.1, 0.18], cream)),
        PART.box([0.95, 1, 0], [0.18, 0.1, 2.04], cream),
        ...[-1, 1].flatMap((x) => [-1, 1].map((z) => PART.box([x * 0.92, 1.2, z * 0.92], [0.08, 2.2, 0.08], cream))),
        PART.cone([0, 2.48, 0], [2.7, 0.5, 2.7], 'A'),
        PART.cyl([0, 2.22, 0], [2.7, 0.08, 2.7], cream),
      ],
    });
    game.spawn({ model: 'stand', pos: WHEEL.pos, solid: false });
    for (const x of [-1.8, 1.8]) for (const z of [-4.1, 4.1]) game.spawn({ shape: 'none', pos: at(x, 0, z), size: [0.4, 2.2, 0.7], solid: true });
    // Up two steps to the cabins. A fence keeps everybody else away from below.
    game.block(at(-3, 0, 0), [3.6, 0.34, 4], '#cf9d6c', { pattern: 'planks' });
    game.block(at(-5.1, 0, 0), [0.7, 0.17, 2.6], '#b98352');
    for (const k of [-1, 1]) {
      game.fence(at(-2.4, 0, k * 2.1), at(-2.4, 0, k * 8));
      game.fence(at(-2.4, 0, k * 8), at(2.4, 0, k * 8));
      game.fence(at(-1.3, 0.34, k * 1.9), at(-4.7, 0.34, k * 1.9));
    }
    game.fence(at(2.4, 0, -8), at(2.4, 0, 8));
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
  turnWheel(game: Game, dt: number) {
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

  forest(game: Game, keep) {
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
  spot(game: Game, from = null, far = 9) {
    for (let i = 0; i < 12; i++) {
      const a = V.go(from ?? FOREST, rand(360), rand(from ? 0.8 : 0, far));
      const to = V.at(a);
      if (V.flat(to, FOREST) < 10 && this.free(game, from ?? to, to)) return to;
    }
    return null;
  },
  /** Whether no trunk is on the straight way, but for the one of its own tree. */
  free(game: Game, a, b, own = null) {
    const long = V.flat(a, b) || 1;
    return !game.state.trees.some((t) => {
      if (t === own) return false;
      const k = clamp(((t.pos[0] - a[0]) * (b[0] - a[0]) + (t.pos[2] - a[2]) * (b[2] - a[2])) / (long * long), 0, 1);
      return V.flat(t, V.lerp(a, b, k)) < 0.55;
    });
  },
  /** The nearest that frightens it. A cat that creeps gets close. */
  scare(game: Game, at, far) {
    const all = [
      ...game.pets.all.map(({ npc, pet }) => [V.flat(npc, at), pet.data.creeps ? 1.4 : far, npc]),
      ...game.players.map((p) => [V.flat(p, at) + (p.pos[1] > 3 ? 99 : 0), far * 0.5, p]),
    ].filter(([d, reach]) => d < reach);
    return all.sort((a, b) => a[0] - b[0])[0]?.[2] ?? null;
  },
  /** The same for one on the ground, which looks around a few times a second. */
  startled(game: Game, o, far) {
    if (o.up || game.time < (o.look ?? 0)) return null;
    o.look = game.time + 0.2;
    return this.scare(game, o.t, far);
  },
  /** Along its way, one piece after the other: [place, seconds, tilt]. */
  along(game: Game, o) {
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
  wildlife(game: Game) {
    if (!game.players.length) return;
    for (const o of game.state.squirrels) this.squirrel(game, o);
    for (const o of game.state.birds) this.bird(game, o);
  },
  squirrel(game: Game, o) {
    const { t } = o;
    const from = this.startled(game, o, 5);
    if (from) {
      // Up the nearest tree that is not behind who comes. On a trunk already, it turns around.
      const here = V.at(t);
      const climbs = t.pos[1] > 0.05;
      const trees = climbs ? [o.tree] : game.state.trees.filter((x) => this.free(game, here, x.pos, x));
      const tree = best(trees, (o) => V.flat(o, from) * 0.6 - V.flat(o, t));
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
      const foot = V.at(t);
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
  bird(game: Game, o) {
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
  flyOff(game: Game, o) {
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
  hunt(game: Game, n, dog) {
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
  prey: (game: Game, n, dog, far) =>
    n.nearest(game.state[dog.model === 'cat' ? 'birds' : 'squirrels'].filter((o) => !o.up && V.flat(o.t, n) < far).map((o) => o.t)),
  chase(game: Game, n, dog, far) {
    const t = this.prey(game, n, dog, far);
    if (t) dog.data.hunt = { o: [...game.state.squirrels, ...game.state.birds].find((o) => o.t === t), until: game.time + 15 };
    return !!t;
  },

  // --- The helicopter ---

  helicopter(game: Game) {
    game.spawn({ shape: 'cyl', pos: V.at(PAD, -0.05), size: [8, 0.15, 8], color: '#4d4a6b', solid: true });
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
  takeOff(game: Game, p: Player) {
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
  getOut(game: Game) {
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
    const at = V.at(pos, floor + 0.02);
    h.heli.moveTo(at, 0.3, turn);
    game.fx('dust', at, { size: 1.6 });
    this.park(game, V.flat(at, PAD) > 5);
  },
  /** away: somewhere else than at home, where it goes by itself after a while. */
  park(game: Game, away) {
    const { heli, rotor } = game.state.heli;
    rotor.spin = 0;
    Object.assign(heli, { use: 'Fly', reach: 2.2, label: 'Helicopter' });
    game.state.heli.leave = away ? game.time + 90 : null;
  },
  flyHome(game: Game, pos) {
    const h = game.state.heli;
    const { heli, rotor } = h;
    Object.assign(heli, { use: null, label: null });
    rotor.spin = 3;
    Object.assign(h, { home: true, leave: null });
    // Over the mountain, if it has to be.
    const y = Math.max(pos[1], 13);
    const way = [
      [pos, 0.1],
      [V.at(pos, y), (y - pos[1]) / 6 + 0.1],
      [V.at(PAD, y), V.flat(pos, PAD) / 11 + 0.1],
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
  flight(game: Game, dt: number) {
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

  inBucket: (i) => V.add(BALLS, V.circle(0.17, i, 3, 0.37)),
  /** Every five seconds: a ball that has not moved for half a minute goes back into the bucket. */
  tidy(game: Game) {
    for (const ball of game.find('throw')) {
      const d = ball.data;
      const home = this.inBucket(d.i);
      // In the mouth of a dog it can't be picked up.
      const still = !ball.holder && ball.carry && V.flat(ball, home) > 0.5 && d.last && V.dist(ball.pos, d.last) < 0.05;
      d.last = ball.pos;
      d.lies = still ? d.lies + 5 : 0;
      if (d.lies < 30) continue;
      game.fx('smoke', ball, { size: 0.4 });
      ball.pos = home;
      d.lies = 0;
    }
  },

  // --- Horses to ride, and dogs and cats that run around ---

  animals(game: Game) {
    const at = (x, y, z) => V.add(STABLE, [x, y, z]);
    // A roof on four posts, straw, and a trough.
    for (const x of [-4.4, 4.4]) for (const z of [-2, 2]) game.spawn({ shape: 'cyl', pos: at(x, 0, z), size: [0.3, 3.4, 0.3], color: '#6b4630', solid: true });
    for (const k of [-1, 1]) game.spawn({ pos: at(0, 3.6, k * 1.35), size: [10, 0.16, 3.2], tilt: [k * 20, 0, 0], color: '#e8604c' });
    game.spawn({ pos: at(0, 0, 0), size: [9.6, 0.06, 4.6], color: '#e3c878' });
    game.block(at(0, 0, -2.1), [8.6, 1.1, 0.16], '#8a5a3c', { pattern: 'planks' });
    game.block(at(3, 0, -1.5), [2, 0.6, 0.7], '#8a5a3c');
    game.spawn({ pos: at(3, 0.55, -1.5), size: [1.8, 0.08, 0.5], color: '#4db8ff', mat: 'glow' });
    HORSE.forEach(([color, color2], i) => game.horses.add(at((i - 1) * 2.7 - 0.2, 0.06, 0.3), 180, { color, color2, color3: color2 }));
    // Whoever comes to its head can stroke it.
    for (const horse of game.find('steed')) {
      horse.data.head = game.spawn({ shape: 'none', size: [0.5, 0.5, 0.5], reach: 1.5, tag: 'head', data: { horse }, use: 'Pet' });
    }
    this.baskets(game, [at(-6, 0, 1.9), [3.4, 0.1, 12.4], [-3.4, 0.1, 12.4], V.add(FOREST, [8, 0, -13.4])]);
    game.spawn({ shape: 'none', pos: at(0, 4.4, 0), size: [0.1, 0.1, 0.1], label: 'Horses' });
    game.spawn({ model: 'sign', pos: at(5.9, 0, 1.5), turn: 180, use: 'Your own horse', data: { open: 'horse' } });
    PETS.forEach((look, i) => game.pets.add(V.circle(9 + i * 3, i + 0.4, PETS.length, 0.2), look));
  },
  /** What the dogs and cats do besides: they hunt, and like to be in the forest, where there is something to run after. */
  onPet(game, { npc, pet, when, player }) {
    if (when === 'use') return this.feed(game, player, pet);
    if (when === 'first') return this.nibble(game, npc, pet);
    if (when === 'busy') return this.hunt(game, npc, pet);
    if (this.chase(game, npc, pet, when === 'follows' ? 8 : 14)) return true;
    if (when === 'follows' || !chance(0.35)) return false;
    npc.goTo(this.spot(game) ?? FOREST, { near: 1 });
    return true;
  },
  /** A horse eats what one has in the hand, instead of being ridden. */
  onMount(game, { player, horse }) {
    return !this.feed(game, player, horse);
  },

  /** The place to stroke a horse is where its head is. */
  heads(game: Game) {
    for (const horse of game.find('steed')) {
      const { head, by } = horse.data;
      head.hidden = !!by;
      if (!by) head.pos = V.go(V.add(horse.pos, [0, 1.1, 0]), horse.turn, 1.15);
    }
  },
  /** A horse that has just been stroked is content, and nobody is asked to do it again at once. */
  stroke(game: Game, player: Player, head) {
    player.emote('wave', 1);
    head.use = null;
    game.after(CONTENT, () => (head.use = 'Pet'));
    this.happy(game, head.data.horse);
  },
  happy(game: Game, it) {
    if (it.tag === 'pet') return game.pets.happy(it);
    const horse = it.model === 'horse';
    game.fx('hearts', V.add(it.pos, [0, horse ? 1.6 : 0.3, 0]), { sound: horse ? 'neigh' : 'chirp', volume: 0.6 });
  },

  // --- Snacks: one gives them to an animal, or throws them and looks who comes ---

  baskets(game: Game, places) {
    const cyl = (at, wide, high, color, more?) => ({ shape: 'cyl', at, size: [wide, high, wide], color, ...more });
    const ball = (x, w, color) => PART.ball([x, 0.08, 0], [w, 0.13, 0.13], color);
    const lying = { turn: [0, 0, 90] };
    game.model('carrot', {
      size: [0.4, 0.14, 0.14],
      parts: [cyl([-0.02, 0.07, 0], 0.12, 0.26, 'A', lying), ball(-0.14, 0.14, 'A'), cyl([0.15, 0.07, 0], 0.07, 0.12, 'B', lying)],
    });
    game.model('biscuit', { size: [0.36, 0.14, 0.14], parts: [cyl([0, 0.08, 0], 0.08, 0.22, 'A', lying), ball(-0.12, 0.13, 'A'), ball(0.12, 0.13, 'A')] });
    game.model('fish', { size: [0.4, 0.14, 0.14], parts: [ball(-0.04, 0.28, 'A'), PART.cone([0.14, 0.08, 0], [0.14, 0.12, 0.05], 'B', { turn: [0, 0, 90] })] });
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
  takeSnack(game: Game, p: Player, look) {
    if (p.holding || p.data.bow) return;
    p.data.snack?.remove();
    const snack = game.spawn({ ...look, pos: p.pos, carry: true, reach: 1.4, tag: 'snack', data: { by: p } });
    p.data.snack = snack;
    snack.remove(90);
    p.pickUp(snack);
    const [, , , [who]] = SNACKS.find(([model]) => model === look.model);
    p.tip('Give it to a ' + who + ', or throw it and see who comes');
    game.sound('pop', p);
  },
  /** true when somebody held a snack out to this animal, also when it would rather have another one. */
  feed(game: Game, p: Player, it) {
    if (p.holding?.tag !== 'snack') return false;
    if (likes(it, p.holding)) this.eat(game, p.holding, it);
    else p.tip('It would rather have a ' + SNACKS.find(([, , , who]) => who.includes(it.model))[0]);
    return true;
  },
  eat(game: Game, snack, it) {
    const { by } = snack.data;
    game.fx('paint', V.add(it.pos, [0, 0.3, 0]), { color: snack.color, size: 0.4 });
    snack.remove();
    if (it.tag === 'pet' && !it.data.owner) Object.assign(it.data, { friend: by, until: game.time + 120 });
    this.happy(game, it);
  },
  /** What lies there and this animal eats. */
  crumbs: (game: Game, it) => game.find('snack').filter((t) => !t.holder && likes(it, t)),
  /** true while a dog or a cat runs for a snack. */
  nibble(game: Game, n, pet) {
    const d = pet.data;
    if (d.fetch?.has) return false;
    const all = this.crumbs(game, pet).filter((t) => !game.pets.all.some((o) => o.pet !== pet && o.pet.data.snack === t));
    const t = (d.snack = all.includes(d.snack) ? d.snack : n.nearest(all.filter((t) => V.flat(t, n) < 14)));
    if (!t) return false;
    if (V.flat(t, n) < 1.1) {
      n.stop();
      n.lookAt(t);
      this.eat(game, t, pet);
    } else n.goTo(t, { run: true, near: 0.6 });
    return true;
  },
  /** Small ones come too, when nobody is near, and a horse takes what lies in front of it. */
  peck(game: Game, o) {
    const t = this.crumbs(game, o.t).find((t) => V.flat(t, o.t) < 7 && this.free(game, o.t.pos, t.pos));
    if (!t) return false;
    if (V.flat(t, o.t) < 0.35) this.eat(game, t, o.t);
    else o.way = [[V.at(t), V.flat(t, o.t) / 2.6]];
    return true;
  },
  graze(game: Game) {
    if (!game.players.length || game.time < game.state.graze) return;
    game.state.graze = game.time + 0.5;
    for (const horse of game.find('steed')) {
      const t = !horse.data.by && this.crumbs(game, horse).find((t) => V.flat(t, horse.data.head) < 1.4);
      if (t) this.eat(game, t, horse);
    }
  },

  onPart(game, { player }) {
    if (game.state.heli.pilot === player) this.getOut(game);
  },

  machines(game: Game) {
    MINIS.forEach(([mini, title], i) => {
      const light = LIGHTS[(i * 2) % 5];
      game.spawn({
        model: 'cabinet',
        ...place(-43 + (i - 1) * 9, 12.4),
        use: 'Play ' + title,
        label: title,
        reach: 2,
        tag: 'machine',
        data: { open: 'mini', id: mini },
        color: ['#5d5ab4', '#e8604c', '#2fb8a6'][i],
        color2: light,
        solid: true,
        light: { color: light, power: 3, range: 3.5 },
      });
    });
  },

  /** The games of the day, each behind a door, and one door for all of them. */
  onGames(game, { games: all }) {
    game.clear('decor');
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
        data: g ? { open: 'game', id: g.id } : { open: 'games' },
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
  start(game) {
    game.every(5, () => this.tidy(game));
    game.every(0.5, () => {
      for (const t of game.state.dance) t.color = chance(0.5) ? pick(['#ff2e88', '#00e5ff', '#ffe14d', '#7a5cff']) : '#30343f';
    });
  },

  onUse(game, { player, thing }) {
    if (game.state.heli.pilot === player) return thing.tag === 'helicopter' && this.getOut(game);
    if (thing.tag === 'basket') return this.takeSnack(game, player, thing.data);
    if (thing.tag === 'head') return this.feed(game, player, thing.data.horse) || this.stroke(game, player, thing);
    if (thing.tag === 'helicopter') return this.takeOff(game, player);
    if (thing.tag === 'bow') this.takeBow(game, player);
    if (thing.tag === 'machine') game.sound('coin', thing);
    if (thing.tag === 'jukebox') {
      this.playTune(game, thing);
      for (const p of game.players) if (p.distance(thing) < 9) p.emote('dance', 6);
    }
    if (thing.tag === 'horse' || thing.tag === 'seat') {
      const at = V.at(thing, thing.pos[1] + (thing.tag === 'horse' ? thing.size[1] + 0.05 : 0.5));
      if (game.players.some((o) => o !== player && V.dist(o, at) < 0.5)) return player.tip('Somebody sits there');
      player.teleport(at, thing.turn);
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
  higher(game: Game, player: Player) {
    const d = player.data;
    const steps = Math.min(8, d.jumps + 2) - d.jumps;
    d.jumps += steps;
    d.hit = true;
    player.push([0, steps * 1.8, 0]);
    game.fx('ring', JUMP, { color: LIGHTS[d.jumps % 5], size: 1 + d.jumps * 0.25, sound: 'coin' });
    if (d.jumps === 8) game.fx('confetti', player);
  },

  /** The next tune. After a while the lobby has its own music again. */
  playTune(game: Game, box) {
    const s = game.state;
    const i = s.tune ?? -1;
    s.tune = i + 1 < SONGS.length ? i + 1 : null;
    s.stopTune?.();
    const [tune, title] = s.tune === null ? (['none', null] as const) : SONGS[s.tune];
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
  timing(game: Game) {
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

  /** Who jumps the highest today? */
  jumpers(game: Game) {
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
    this.heads(game);
    this.graze(game);
    for (const p of game.players) {
      if (!p.moving || V.flat(p, DANCE) > 3.2) continue;
      const t = p.nearest<Thing>(game.state.dance);
      if (V.flat(p, t) < 0.6) t.color = p.look.shirt;
    }
  },
});
