// The lobby is a game too, without an end. Its doors come from the server: game.games.
const DOORS = 14;
const R = 12;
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
};
const FIELD = [23, 0, 6];
const JUMP = [-21, 0, 6];
const DANCE = [5.4, 0.14, 7];
/** The archery range: one stands here and shoots to +z. */
const RANGE = [-12, 0, 19];
const ARROWS = 10;
/** The carousel, with a horse for each of these colours. */
const ROUND = [11.5, 0, 22.5];
const HORSES = ['#f5efe6', '#ff8ad1', '#5fe0ff', '#ffd23f', '#9be37a', '#b79bff'];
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
  controls: [
    { key: 'E', label: 'Doors, computer, wardrobe' },
    { key: 'Click', label: 'Kick the ball, draw the bow' },
    { key: 'F G H J', label: 'Bow, wave, laugh, dance' },
  ],

  setup(game) {
    game.spawnPoints = Array.from({ length: 10 }, (_, i) => V.circle(3, i, 10, 0.2).map((v, k) => (k === 2 ? v * 0.6 + 5.4 : v)));
    // A round deck with a rug in the middle.
    game.spawn({ shape: 'cyl', pos: [0, -0.06, 0], size: [28.6, 0.12, 28.6], color: '#f0dcc0', pattern: 'tiles', solid: true });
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
      ...place(-66, 12),
      size: [1.4, 2.4, 0.35],
      use: 'Change your look',
      reach: 2.4,
      tag: 'wardrobe',
      label: 'Wardrobe',
      color: '#c9a227',
    });
    game.spawn({
      model: 'jukebox',
      ...place(62, 12, DANCE),
      use: 'Dance!',
      tag: 'jukebox',
      color: '#ff7a59',
      color2: '#ffd23f',
      light: { color: '#ff7a59', power: 4, range: 6 },
    });

    // A fire to sit at.
    game.spawn({ model: 'campfire', pos: [0, 0.14, 10], light: { color: '#ff9b42', power: 8, range: 9 } });
    for (const t of [-55, 0, 55]) {
      const d = V.dir(180 + t);
      game.spawn({ model: 'log', pos: [d[0] * 2.3, 0.14, 10 + d[2] * 2.3], turn: t, use: 'Sit', reach: 1.6, tag: 'seat' });
    }
    // A ball, two goals and a trampoline.
    game.state = { goals: [0, 0], dance: [], arrows: [], targets: [], best: 0, high: 0, fly: null };
    game.state.ball = game.spawn({ model: 'ball', pos: [FIELD[0], 1, FIELD[2]], loose: true, stay: 10, bounce: 0.82, color: '#f5efe6', color2: '#ff5d5d' });
    game.spawn({ pos: [FIELD[0], 0.01, FIELD[2]], size: [9, 0.03, 15], color: '#6fa866', pattern: 'stripes' });
    this.boards(game);
    for (const k of [-1, 1]) {
      const c = k < 0 ? '#ff5d5d' : '#3f8cff';
      for (const x of [-1.6, 1.6]) game.block([FIELD[0] + x, 0, FIELD[2] + k * 7.6], [0.18, 2, 0.18], c);
      game.block([FIELD[0], 2, FIELD[2] + k * 7.6], [3.4, 0.18, 0.18], c);
      game.spawn({ pos: [FIELD[0], 0, FIELD[2] + k * 8.1], size: [3.2, 2, 0.5], color: c, mat: 'ghost', tag: 'goal', data: { k } });
    }
    game.spawn({ shape: 'cyl', pos: JUMP, size: [3.4, 0.4, 3.4], color: '#7a5cff', solid: true });
    game.spawn({ shape: 'cyl', pos: [JUMP[0], 0.4, JUMP[2]], size: [2.9, 0.06, 2.9], color: '#30343f', touch: true, tag: 'trampoline' });
    for (let x = 0; x < 4; x++)
      for (let z = 0; z < 4; z++)
        game.state.dance.push(
          game.spawn({ pos: [DANCE[0] + (x - 1.5) * 1.1, 0.14, DANCE[2] + (z - 1.5) * 1.1], size: [1.05, 0.05, 1.05], color: '#30343f', mat: 'glow' }),
        );

    game.state.board = game.spawn({ model: 'sign', pos: V.add(FIELD, [-5.6, 0, 0]), turn: 90, label: 'Red 0 : 0 Blue', solid: false });
    game.state.mark = game.spawn({ shape: 'none', pos: V.add(JUMP, [0, 2.2, 0]), size: [0.1, 0.1, 0.1], label: 'Jump, and jump again' });
    this.range(game);
    this.balloon(game);
    this.carousel(game);

    // Nothing grows where one plays.
    const keep = [JUMP, DOCK];
    for (let x = -5; x <= 5; x += 2) for (let z = -5; z <= 5; z += 2) keep.push(V.add(ROUND, [x, 0, z]));
    for (let x = -7; x <= 7; x += 2) for (let z = -3; z <= 27; z += 2) keep.push(V.add(RANGE, [x, 0, z]));
    for (let x = -4; x <= 4; x += 2) for (let z = -4; z <= 4; z += 2) keep.push(V.add(DOCK, [x, 0, z]));
    for (let x = -4; x <= 4; x += 2) for (let z = -8; z <= 8; z += 2) keep.push(V.add(FIELD, [x, 0, z]));
    for (let x = -8; x <= 8; x += 2) keep.push([x, 0, -17.5]);
    for (const color of ['#6fae6b', '#8cc27a', '#5a9d78', '#e79a6b', '#f0b45f'])
      game.scatter(color > '#e' ? ['tree'] : ['tree', 'tree', 'pine'], color > '#e' ? 5 : 14, { radius: 46, inner: 27, gap: 4, avoid: keep, color });
    game.scatter(['bush', 'rock', 'mushroom', 'flower', 'flower', 'flower'], 90, {
      radius: 38,
      inner: 15.8,
      gap: 1.4,
      avoid: keep,
    });
    this.doors(game);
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
      const p = V.circle(r, i, n);
      game.spawn({ shape: 'cyl', pos: p, size: [0.16, 3.6, 0.16], color: '#4a3b5c', solid: true });
      game.spawn({
        shape: 'sphere',
        pos: [p[0], 3.55, p[2]],
        size: [0.36, 0.36, 0.36],
        color: '#fff0c4',
        mat: 'glow',
        light: i % 2 ? null : { color: '#ffd9a0', power: 9, range: 10 },
      });
      const mid = V.circle(r * Math.cos(Math.PI / n), i + 0.5, n);
      game.spawn({ model: 'bulbs', pos: mid, turn: V.turn(mid, [0, 0, 0]) });
    }
  },

  /** Hills far away, balloons, arcade machines and places to sit. */
  around(game) {
    for (let i = 0; i < 13; i++) {
      const [w, h] = [rand(34, 58), rand(9, 20)];
      const p = V.circle(rand(74, 100), i, 13);
      game.spawn({ shape: 'sphere', pos: [p[0], -h * 0.45, p[2]], size: [w, h, w], color: ['#6aa583', '#7db58a', '#8f9fc0', '#a795bf'][i % 4] });
    }
    game.model('balloon', {
      size: [2.6, 4.6, 2.6],
      parts: [
        { shape: 'sphere', at: [0, 3.2, 0], size: [2.6, 2.8, 2.6], color: 'A' },
        { shape: 'sphere', at: [0, 3.2, 0], size: [2.66, 1, 2.66], color: 'B' },
        { shape: 'cone', at: [0, 1.75, 0], size: [1.1, 0.9, 1.1], color: 'A', turn: [180, 0, 0] },
        { at: [0, 0.35, 0], size: [0.8, 0.6, 0.8], color: '#8a5a3c' },
        ...[-0.35, 0.35].map((x) => ({ at: [x, 1.1, 0], size: [0.04, 1, 0.04], color: '#5a3825' })),
      ],
    });
    for (const [x, y, z, color, color2] of [
      [-30, 13, -34, '#ff7a59', '#ffd23f'],
      [27, 17, -44, '#5d5ab4', '#ff8ad1'],
      [44, 12, -8, '#2fb8a6', '#f5ead8'],
      [-46, 18, 4, '#ffd23f', '#e8604c'],
    ])
      game.spawn({ model: 'balloon', pos: [x, y, z], color, color2, bob: 0.9, spin: 0.02 });
    [-1, 0, 1].forEach((i) => {
      game.spawn({
        model: 'cabinet',
        ...place(-42 + i * 7, 12.4),
        use: 'Surprise me',
        reach: 2,
        tag: 'surprise',
        color: ['#5d5ab4', '#e8604c', '#2fb8a6'][i + 1],
        color2: LIGHTS[i + 1],
        solid: true,
      });
    });
    for (const x of [-4.2, 4.2]) game.spawn({ model: 'plant', pos: [x, 0.14, -2.6], solid: true });
  },

  // --- Archery ---

  range(game) {
    // The bow in five steps from loose to drawn, with an arrow on the string.
    for (let i = 0; i < 5; i++) {
      const bend = 28 + i * 5;
      const [c, s] = [Math.cos(bend / 57.3) * 0.17, Math.sin(bend / 57.3) * 0.17];
      const nock = 0.04 + i * 0.085;
      const lean = Math.atan2(s - 0.06 - nock, 0.25 + c);
      const half = Math.hypot(s - 0.06 - nock, 0.25 + c);
      game.model('bow' + i, {
        size: [0.1, 1.1, 0.4],
        parts: [
          { at: [0, 0.55, -0.12], size: [0.05, 0.3, 0.06], color: '#e8604c' },
          ...[1, -1].flatMap((k) => [
            { at: [0, 0.55 + k * 0.25, -0.06], size: [0.045, 0.34, 0.05], turn: [k * bend, 0, 0], color: '#8a5a3c' },
            {
              at: [0, 0.55 + (k * (0.25 + c)) / 2, (s - 0.06 + nock) / 2],
              size: [0.01, half, 0.01],
              turn: [(k * lean * 180) / Math.PI, 0, 0],
              color: '#f5efe6',
            },
          ]),
          { at: [0.03, 0.55, nock - 0.36], size: [0.022, 0.022, 0.72], color: '#d9b27c' },
          { shape: 'cone', at: [0.03, 0.55, nock - 0.74], size: [0.05, 0.09, 0.05], turn: [-90, 0, 0], color: '#4b5160' },
          { at: [0.03, 0.55, nock - 0.07], size: [0.09, 0.01, 0.12], color: '#ffd23f' },
        ],
      });
    }
    // It lies along -z, like everything that looks somewhere.
    game.model('arrow', {
      size: [0.14, 0.14, 0.9],
      parts: [
        { at: [0, 0.07, 0], size: [0.03, 0.03, 0.8], color: '#d9b27c' },
        { shape: 'cone', at: [0, 0.07, -0.44], size: [0.07, 0.12, 0.07], turn: [-90, 0, 0], color: '#4b5160' },
        { at: [0, 0.07, 0.34], size: [0.14, 0.012, 0.16], color: 'A' },
        { at: [0, 0.07, 0.34], size: [0.012, 0.14, 0.16], color: 'A' },
      ],
    });
    const rings = ['#f5efe6', '#30343f', '#3f8cff', '#ff5d5d', '#ffd23f'];
    game.model('target', {
      size: [1.7, 1.7, 0.24],
      parts: rings.map((color, i) => ({ shape: 'cyl', at: [0, 0.85, -i * 0.012], size: [1.7 - i * 0.34, 0.2, 1.7 - i * 0.34], turn: [90, 0, 0], color })),
    });
    game.spawn({ pos: V.add(RANGE, [0, 0, 0]), size: [12, 0.12, 3.4], color: '#a9764b', pattern: 'planks', solid: true });
    for (const x of [-5.9, 5.9]) {
      game.spawn({ shape: 'cyl', pos: V.add(RANGE, [x, 0, 1.5]), size: [0.2, 3.2, 0.2], color: '#6b4630', solid: true });
      game.spawn({ shape: 'cyl', pos: V.add(RANGE, [x, 0, -1.5]), size: [0.2, 2.7, 0.2], color: '#6b4630', solid: true });
    }
    for (let i = 0; i < 6; i++)
      game.spawn({ pos: V.add(RANGE, [-5 + i * 2, 2.9, 0]), size: [2, 0.1, 3.8], tilt: [-8, 0, 0], color: i % 2 ? '#f5ead8' : '#e8604c' });
    game.block(V.add(RANGE, [0, 0.12, 1.55]), [11.6, 0.75, 0.14], '#8a5a3c');
    game.state.stand = game.spawn({
      model: 'barrel',
      pos: V.add(RANGE, [-4.6, 0.12, -0.7]),
      size: [0.8, 0.9, 0.8],
      use: 'Take the bow',
      reach: 2.4,
      tag: 'bow',
      label: 'Archery',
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
      const t = game.spawn({ model: 'target', pos, turn: 0 });
      const legs = [-0.5, 0.5].map((k) => game.spawn({ pos: [pos[0] + k, 0, pos[2] + 0.2], size: [0.1, y + 0.9, 0.1], color: '#6b4630' }));
      game.state.targets.push({ t, legs, x: pos[0], points, slide, stuck: [] });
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
    if (p.data?.bow) return this.leaveBow(game, p);
    p.data = { ...p.data, bow: { left: ARROWS, sum: 0, pull: 0, row: 0, step: -1 } };
    p.tip('Hold the button to draw, let go to shoot');
    game.sound('reload', p);
    this.holdBow(p);
  },
  leaveBow(game, p) {
    p.data.bow = null;
    p.give(null);
    p.camera(null);
    p.hud({});
  },
  /** One looks along the arrow, and closer the further the bow is drawn. */
  holdBow(p) {
    const b = p.data.bow;
    const step = Math.round(b.pull * 4);
    if (step !== b.step) {
      b.step = step;
      p.give({ kind: 'gun', model: 'bow' + step, ammo: 0, damage: 0, push: 0, range: 1, cooldown: 0.4 });
      p.camera({ mode: 'first', fov: 68 - step * 6 });
    }
    this.bowHud(p);
  },
  bowHud(p) {
    const b = p.data.bow;
    p.hud({
      crosshair: true,
      objective: b.sum + ' points',
      lines: [b.left + ' arrows left', b.row > 1 ? b.row + ' hits in a row: points ×' + Math.min(5, b.row) : 'Hit after hit counts more and more'],
      bars: [{ label: 'Draw', value: Math.round(b.pull * 20) / 20, max: 1, color: b.pull >= 1 ? '#ffd23f' : '#5fe0ff' }],
    });
  },
  archers(game, dt) {
    for (const p of game.players) {
      const b = p.data?.bow;
      if (!b) continue;
      if (Math.abs(p.pos[0] - RANGE[0]) > 8 || Math.abs(p.pos[2] - RANGE[2]) > 4) {
        this.leaveBow(game, p);
        continue;
      }
      if (p.input.primary && b.left > 0) {
        if (!b.pull) game.synth([{ from: 90, to: 190, secs: 0.35, volume: 0.25, type: 'triangle' }], p);
        b.pull = Math.min(1, b.pull + dt * 1.5);
        this.holdBow(p);
      } else if (b.pull) {
        if (b.pull > 0.2) this.shoot(game, p, b);
        b.pull = 0;
        this.holdBow(p);
      }
    }
  },
  shoot(game, p, b) {
    b.left--;
    const from = V.add(p.pos, [0, 1.38, 0]);
    const d = V.norm(V.sub(p.aim(60).pos, from));
    const thing = game.spawn({ model: 'arrow', pos: from, color: pick(LIGHTS) });
    game.state.arrows.push({ p, b, thing, v: V.scale(d, 16 + b.pull * 34), age: 0 });
    game.sound('whoosh', p);
    if (b.left === 0)
      game.after(2.5, () => {
        const s = game.state;
        const best = b.sum > s.best;
        if (best) {
          s.best = b.sum;
          s.stand.label = 'Archery. Best: ' + b.sum + ', ' + p.name;
          game.fx('confetti', p);
          game.sound('fanfare', p);
        }
        p.banner(b.sum + ' points', { sub: best ? 'The best so far!' : 'The best so far: ' + s.best, secs: 3 });
        if (p.data.bow === b) {
          Object.assign(b, { left: ARROWS, sum: 0, pull: 0, row: 0 });
          this.holdBow(p);
        }
      });
  },
  points(game, a, n, what) {
    a.b.row++;
    n *= Math.min(5, a.b.row);
    a.b.sum += n;
    a.p.tip(what + ' +' + n);
    a.p.sound(a.b.row > 2 ? 'coin' : 'ding');
    if (a.p.data?.bow === a.b) this.bowHud(a.p);
  },
  fly(game, dt) {
    const s = game.state;
    for (const g of s.targets) {
      if (!g.slide) continue;
      const x = g.x + Math.sin(game.time * 0.7) * g.slide;
      const by = x - g.t.pos[0];
      for (const t of [g.t, ...g.legs, ...g.stuck]) if (t.exists) t.moveTo([t.pos[0] + by, t.pos[1], t.pos[2]], dt);
    }
    for (const t of game.find('toy')) {
      const y = t.pos[1] + t.data.up * dt;
      if (y > 9) {
        t.remove();
        this.toy(game);
      } else t.pos = [t.pos[0] + Math.sin(game.time + t.data.sway) * 0.008, y, t.pos[2]];
    }
    for (const a of s.arrows) {
      const from = a.thing.pos;
      a.age += dt;
      a.v = V.add(a.v, [0, -6 * dt, 0]);
      const to = V.add(from, V.scale(a.v, dt));
      const flat = Math.hypot(a.v[0], a.v[2]);
      a.thing.pos = to;
      a.thing.turn = V.turn([0, 0, 0], [a.v[0], 0, a.v[2]]);
      a.thing.tilt = [Math.atan2(a.v[1], flat) * 57.3, 0, 0];
      const near = (t) => {
        const c = V.add(t.pos, [0, t.size[1] / 2, 0]);
        const u = clamp(V.sub(c, from).reduce((n, v, i) => n + v * (to[i] - from[i]), 0) / (V.len(V.sub(to, from)) ** 2 || 1), 0, 1);
        return V.dist(V.lerp(from, to, u), c);
      };
      for (const t of game.find('toy'))
        if (near(t) < 0.5) {
          game.fx('paint', t, { color: t.color });
          game.sound('pop', t);
          t.remove();
          game.after(1, () => this.toy(game));
          this.points(game, a, t.data.gold ? 10 : 4, t.data.gold ? 'Gold!' : 'Pop!');
          a.hit = true;
        }
      // Where the arrow goes through the face of a target, not where it is at the end of the step.
      const through = (t) => V.lerp(from, to, clamp((t.pos[2] - from[2]) / (to[2] - from[2] || 1), 0, 1));
      const away = (t) => Math.hypot(through(t)[0] - t.pos[0], through(t)[1] - t.pos[1] - 0.85);
      const g = s.targets.find(({ t }) => from[2] < t.pos[2] && to[2] >= t.pos[2] && away(t) < 0.87);
      if (g) {
        const off = away(g.t);
        const at = through(g.t);
        const ring = Math.max(1, 5 - Math.floor(off / 0.17));
        this.points(game, a, ring * g.points, ring === 5 ? 'Bullseye!' : 'Hit!');
        game.sound('punch', a.thing);
        if (ring === 5) game.fx('sparks', a.thing, { color: '#ffd23f' });
        a.thing.pos = [at[0], at[1], g.t.pos[2] - 0.3];
        g.stuck.push(a.thing);
        if (g.stuck.length > 7) g.stuck.shift().remove();
        a.done = true;
      } else if (to[1] < 0.05 || a.age > 5) {
        a.done = true;
        if (!a.hit && a.b.row) {
          a.b.row = 0;
          if (a.p.data?.bow === a.b) this.bowHud(a.p);
        }
        game.after(4, () => a.thing.remove());
      }
    }
    s.arrows = s.arrows.filter((a) => !a.done);
  },

  // --- The carousel ---

  carousel(game) {
    const poles = HORSES.map((_, i) => V.circle(2.7, i, HORSES.length));
    game.model('carousel', {
      size: [8, 5.6, 8],
      parts: [
        { shape: 'cyl', at: [0, 0.12, 0], size: [7.8, 0.24, 7.8], color: '#cf9d6c' },
        { shape: 'cyl', at: [0, 0.13, 0], size: [8, 0.14, 8], color: '#e8604c' },
        { shape: 'cyl', at: [0, 1.9, 0], size: [1.3, 3.4, 1.3], color: '#f5ead8' },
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
    game.model('horse', {
      size: [0.5, 1, 1.3],
      parts: [
        { shape: 'sphere', at: [0, 0.78, 0.05], size: [0.42, 0.44, 0.95], color: 'A' },
        { at: [0, 1.08, -0.42], size: [0.2, 0.55, 0.24], turn: [25, 0, 0], color: 'A' },
        { at: [0, 1.3, -0.6], size: [0.2, 0.2, 0.4], color: 'A' },
        { at: [0, 1.16, -0.3], size: [0.07, 0.5, 0.18], turn: [25, 0, 0], color: '#8a5a3c' },
        { at: [0, 0.98, 0.08], size: [0.44, 0.08, 0.4], color: '#e8604c' },
        { at: [0, 0.75, 0.55], size: [0.09, 0.4, 0.09], turn: [-25, 0, 0], color: '#8a5a3c' },
        ...[-0.12, 0.12].flatMap((x) => [
          { at: [x, 0.42, -0.28], size: [0.1, 0.5, 0.1], turn: [35, 0, 0], color: 'A' },
          { at: [x, 0.42, 0.36], size: [0.1, 0.5, 0.1], turn: [-35, 0, 0], color: 'A' },
        ]),
      ],
    });
    const s = game.state;
    s.round = game.spawn({ model: 'carousel', pos: ROUND, label: 'Carousel', light: { color: '#ffd98a', power: 10, range: 12 } });
    // One stands on this and holds on to the middle: the roof is only to look at.
    game.spawn({ on: s.round, shape: 'none', pos: ROUND, size: [7, 0.24, 7], solid: true });
    game.spawn({ on: s.round, shape: 'none', pos: ROUND, size: [1, 3.4, 1], solid: true });
    HORSES.forEach((color, i) => {
      const p = poles[i];
      game.spawn({
        on: s.round,
        model: 'horse',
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
    const post = (x, z) => ({ at: [x, 1.9, z], size: [0.06, 2.6, 0.06], color: '#5a3825' });
    game.model('bigballoon', {
      size: [7, 11, 7],
      parts: [
        { shape: 'sphere', at: [0, 7.2, 0], size: [7, 7.4, 7], color: 'A' },
        { shape: 'sphere', at: [0, 7.2, 0], size: [7.1, 2.4, 7.1], color: 'B' },
        { shape: 'sphere', at: [0, 9.9, 0], size: [3.9, 1.9, 3.9], color: 'B' },
        { shape: 'cone', at: [0, 3.5, 0], size: [3, 2, 3], color: 'A', turn: [180, 0, 0] },
        { at: [0, 0.08, 0], size: [2.8, 0.16, 2.8], color: '#8a5a3c' },
        ...[-1.35, 1.35].flatMap((k) => [
          { at: [k, 0.55, 0], size: [0.12, 0.9, 2.8], color: '#b98352' },
          { at: [k, 1, 0], size: [0.2, 0.12, 2.9], color: '#6b4630' },
        ]),
        { at: [0, 0.55, -1.35], size: [2.8, 0.9, 0.12], color: '#b98352' },
        { at: [0, 1, -1.35], size: [2.9, 0.12, 0.2], color: '#6b4630' },
        ...[-1.25, 1.25].flatMap((x) => [post(x, -1.25), post(x, 1.25)]),
        { shape: 'cyl', at: [0, 2.7, 0], size: [0.5, 0.35, 0.5], color: '#4b5160', mat: 'metal' },
        { shape: 'cone', at: [0, 3.2, 0], size: [0.34, 0.8, 0.34], color: '#ffb347', mat: 'glow' },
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
    // The gate closes in the air.
    game.state.gate = wall([0, -3, 1.35], [2.8, 0.9, 0.14]);
    game.state.balloon = balloon;
  },
  aboard(game) {
    const b = game.state.balloon.pos;
    return game.players.filter((p) => Math.abs(p.pos[0] - b[0]) < 1.4 && Math.abs(p.pos[2] - b[2]) < 1.4 && p.pos[1] - b[1] > -0.2 && p.pos[1] - b[1] < 2);
  },
  sail(game, dt) {
    const s = game.state;
    const { balloon, gate } = s;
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
    // A smooth way through all the points, there and back to the dock.
    const way = [DOCK, V.add(DOCK, [0, 3, 0]), ...RIDE.map(([a, r, y]) => V.add(V.scale(V.dir(a + 180), r), [0, y, 0])), V.add(DOCK, [0, 2, 0]), DOCK];
    s.fly.u += dt / 4.2;
    const i = Math.min(way.length - 2, Math.floor(s.fly.u));
    const k = Math.min(1, s.fly.u - i);
    const [a, b, c, d] = [way[Math.max(0, i - 1)], way[i], way[i + 1], way[Math.min(way.length - 1, i + 2)]];
    const pos = [0, 1, 2].map(
      (n) => 0.5 * (2 * b[n] + (c[n] - a[n]) * k + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * k * k + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * k * k * k),
    );
    pos[1] = Math.max(DOCK[1], pos[1]);
    if (chance(dt * 0.5)) game.synth([{ from: 160, to: 90, secs: 0.7, type: 'noise', volume: 0.25 }], balloon);
    balloon.moveTo(pos, dt);
    if (s.fly.u < way.length - 1) return;
    s.fly = null;
    balloon.pos = DOCK;
    gate.pos = V.add(DOCK, [0, -3, 1.35]);
    // Who stays in wants another round, after a moment.
    s.wait = -6;
  },

  /** The doors stand in a half circle at the far side. */
  doors(game) {
    for (const t of [...game.find('door'), ...game.find('decor')]) t.remove();
    const list = game.games.slice(0, DOORS);
    const step = Math.min(23, 200 / list.length);
    list.forEach((g, i) => {
      const turn = (i - (list.length - 1) / 2) * step;
      const d = V.dir(turn);
      game.spawn({
        model: 'portal',
        pos: [d[0] * R, 0.14, d[2] * R],
        turn: turn + 180,
        use: 'Play ' + g.title,
        reach: 2.6,
        tag: 'door',
        label: g.title + (g.status === 'published' ? '' : ' (' + g.status + ')'),
        color: g.color,
        color2: g.color2,
        data: { id: g.id },
        solid: true,
        light: { color: g.color2, power: 5, range: 5 },
      });
      if (step < 16) return;
      (DECOR[g.realm] ?? DECOR.arcade).forEach((model, k) => {
        const e = V.dir(turn + (k ? 7.4 : -7.4));
        const t = game.spawn({ model, pos: [e[0] * (R + 0.2), 0.14, e[2] * (R + 0.2)], turn: turn + 180, tag: 'decor' });
        const big = Math.max(t.size[0], t.size[1] / 1.9, t.size[2]);
        if (big > 0.85) t.size = V.scale(t.size, 0.85 / big);
      });
    });
  },

  onData(game, { what }) {
    if (what === 'games') this.doors(game);
  },

  start(game) {
    game.every(0.5, () => {
      for (const t of game.state.dance) t.color = chance(0.5) ? pick(['#ff2e88', '#00e5ff', '#ffe14d', '#7a5cff']) : '#30343f';
    });
  },

  onUse(game, { player, thing }) {
    if (thing.tag === 'door') player.open('game', thing.data.id);
    if (thing.tag === 'bow') this.takeBow(game, player);
    if (thing.tag === 'surprise' && game.games.length) {
      game.sound('coin', thing);
      player.open('game', pick(game.games).id);
    }
    if (thing.tag === 'computer') player.open('computer');
    if (thing.tag === 'wardrobe') player.open('wardrobe');
    if (thing.tag === 'jukebox') {
      game.sound('fanfare', thing);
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
    // Every jump right after the last one goes higher.
    const d = (player.data ??= {});
    d.jumps = game.time - (d.jumped ?? -9) < 3.4 ? Math.min(6, d.jumps + 1) : 0;
    d.jumped = game.time;
    d.top = 0;
    player.push([0, 13 + d.jumps * 1.9, 0]);
    game.sound('jump', player);
    if (d.jumps > 2) game.fx('ring', thing, { color: LIGHTS[d.jumps % 5], size: 1 + d.jumps * 0.2 });
  },

  onAction(game, { player, action }) {
    const b = game.state.ball;
    if (action !== 'primary' || player.data?.bow || V.flat(player, b) > 1.9 || Math.abs(player.pos[1] - b.pos[1]) > 1.6) return;
    b.push(V.add(V.scale(V.dir(player.turn), 11), [0, 4.5, 0]));
    game.sound('punch', b);
    game.fx('dust', b);
  },

  /** Who jumps the highest today? */
  jumpers(game) {
    for (const p of game.players) {
      const d = p.data;
      if (!d?.jumped || game.time - d.jumped > 3.4) continue;
      if (p.pos[1] > d.top) d.top = p.pos[1];
      else if (d.top > game.state.high + 0.05 && p.vel[1] < -1) {
        game.state.high = d.top;
        game.state.mark.label = 'Highest: ' + d.top.toFixed(1) + ' m, ' + p.name;
      }
    }
  },

  tick(game, dt) {
    this.archers(game, dt);
    this.fly(game, dt);
    this.sail(game, dt);
    this.turnRound(game, dt);
    this.jumpers(game);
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
    game.fx('confetti', b);
    game.sound('fanfare', b);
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
