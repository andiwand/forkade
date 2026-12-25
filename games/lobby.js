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
/** Things in a circle, by the angle from the campfire, looking at the middle. */
const place = (angle, r, to = [0, 0, 0]) => {
  const d = V.dir(180 + angle);
  const pos = [d[0] * r, 0.14, d[2] * r];
  return { pos, turn: V.turn(pos, to) };
};

defineGame({
  name: 'Forkade',
  about: 'Walk through a door to play. Ask the computer for a new game.',
  realm: 'arcade',
  players: { min: 1, max: 32, fill: 0 },
  duration: 0,
  controls: [
    { key: 'E', label: 'Doors, computer, wardrobe' },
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
    game.state = { goals: [0, 0], dance: [] };
    game.state.ball = game.spawn({ model: 'ball', pos: [FIELD[0], 1, FIELD[2]], loose: true, bounce: 0.82, color: '#f5efe6', color2: '#ff5d5d' });
    game.spawn({ pos: [FIELD[0], 0.01, FIELD[2]], size: [9, 0.03, 15], color: '#6fa866', pattern: 'stripes' });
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

    // Nothing grows on the field, on the trampoline or in front of the sign.
    const keep = [JUMP];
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
      game.spawn({ model: 'cabinet', ...place(-42 + i * 7, 12.4), color: ['#5d5ab4', '#e8604c', '#2fb8a6'][i + 1], color2: LIGHTS[i + 1], solid: true });
    });
    for (const x of [-4.2, 4.2]) game.spawn({ model: 'plant', pos: [x, 0.14, -2.6], solid: true });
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
    if (thing.tag === 'computer') player.open('computer');
    if (thing.tag === 'wardrobe') player.open('wardrobe');
    if (thing.tag === 'jukebox') {
      game.sound('fanfare', thing);
      for (const p of game.players) if (p.distance(thing) < 9) p.emote('dance', 6);
    }
    if (thing.tag === 'seat') {
      player.teleport([thing.pos[0], thing.pos[1] + 0.5, thing.pos[2]], thing.turn);
      player.emote('sit', 3600);
    }
  },

  onTouch(game, { player, thing }) {
    if (thing.tag !== 'trampoline') return;
    player.push([0, 15, 0]);
    game.sound('jump', player);
  },

  tick(game) {
    const b = game.state.ball;
    const x = b.pos[0] - FIELD[0];
    const z = b.pos[2] - FIELD[2];
    if (Math.abs(x) < 1.5 && Math.abs(z) > 7.7 && Math.abs(z) < 9 && b.pos[1] < 2) {
      const k = z > 0 ? 0 : 1;
      game.state.goals[k]++;
      game.fx('confetti', b);
      game.sound('fanfare', b);
      game.feed('Goal! Red ' + game.state.goals[0] + ' : ' + game.state.goals[1] + ' Blue');
      b.pos = V.add(FIELD, [0, 2, 0]);
    } else if (Math.hypot(b.pos[0], b.pos[2]) > 50) b.pos = V.add(FIELD, [0, 2, 0]);
  },

  onFall(game, { player }) {
    player.revive();
  },
});
