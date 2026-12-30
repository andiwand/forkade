// Snowed Under: a snowball brawl on the village square. Throw, build, dodge, and mind the snow on the roofs.
const SQUARE = 13.6; // metres from the tree to the fence
const HOUSE = 16.6; // and to the middle of a house
const G = 15; // how fast a snowball falls
const ARMS = 5; // so much snow fits into the arms
const WIND = 0.95; // seconds for the farthest throw
const LOFT = 11; // degrees that a throw goes higher than the crosshair
const LEVELS = [0.55, 1, 1.42]; // how high a wall of snow is
const WHITE = '#f6faff';

const { ball, cyl, cone, box } = PART;
const BOTH = { both: true };
const GLOW = { mat: 'glow' };
/** The size, and the parts. */
const MODELS = {
  // The tail is as clear as glass, so that one sees the way of a ball.
  snowball: [[0.36, 0.36, 0.36], ball([0, 0.18, 0], [0.36, 0.36, 0.36], WHITE), ball([0.07, 0.24, -0.05], [0.24, 0.24, 0.24], '#ffffff')],
  flyingball: [[0.4, 0.4, 1.7], ball([0, 0.2, 0], [0.4, 0.4, 0.4], '#ffffff'), cone([0, 0.2, 0.75], [0.3, 1.3, 0.3], 'A', { turn: [90, 0, 0], mat: 'glass' })],
  snowman: [
    [1.2, 1.9, 1.1],
    ball([0, 0.42, 0], [1.12, 0.95, 1.08], WHITE),
    ball([0, 1.0, 0], [0.84, 0.76, 0.8], '#ffffff'),
    ball([0, 1.5, 0], [0.62, 0.58, 0.6], WHITE),
    cone([0, 1.49, -0.42], [0.12, 0.36, 0.12], '#ff8a3c', { turn: [-90, 0, 0] }),
    ball([0.12, 1.59, -0.27], [0.08, 0.1, 0.06], '#22242e', BOTH),
    ball([0.09, 1.37, -0.27], [0.05, 0.05, 0.05], '#22242e', BOTH),
    ball([0, 1.1, -0.39], [0.08, 0.08, 0.06], '#22242e'),
    ball([0, 0.92, -0.39], [0.08, 0.08, 0.06], '#22242e'),
    cyl([0, 1.26, 0], [0.62, 0.15, 0.6], 'A'),
    box([0.17, 1.08, -0.35], [0.15, 0.36, 0.08], 'A', { turn: [12, 0, -8] }),
    cyl([0.6, 1.12, 0], [0.05, 0.6, 0.05], '#6b4a35', { turn: [0, 0, -55], both: true }),
    cyl([0, 1.76, 0], [0.62, 0.05, 0.6], 'B'),
    cyl([0, 1.9, 0], [0.4, 0.28, 0.4], 'B'),
  ],
  ...Object.fromEntries(
    LEVELS.map((high, level) => [
      'snowwall' + (level + 1),
      [
        [2.1, high, 0.8],
        ...[-0.7, 0, 0.7].flatMap((x, i) =>
          [
            ball([x, 0.27, 0], [0.86, 0.72, 0.8], i % 2 ? WHITE : '#e6eefb'),
            ball([x * 0.95, 0.72, i % 2 ? 0.03 : -0.03], [0.8, 0.68, 0.7], i % 2 ? '#ebf2fd' : WHITE),
            ball([x * 0.88, 1.13, 0], [0.7, 0.58, 0.6], i % 2 ? '#ffffff' : '#f0f5fe'),
          ].slice(0, level + 1),
        ),
        box([0, high * 0.4, 0], [1.7, high * 0.7, 0.45], '#e6eefb'),
      ],
    ]),
  ),
  cottage: [
    [7.8, 6.6, 6],
    box([0, 1.5, 0], [6.8, 3, 4.4], 'A'),
    box([0, 3, 0], [6.7, 3.11, 3.11], 'A', { turn: [45, 0, 0] }),
    box([0, 0.25, 0], [7, 0.5, 4.6], '#8b8f9f'),
    ...[-1, 1].map((k) => box([0, 3.98, k * 1.42], [7.6, 0.2, 3.95], 'B', { turn: [k * 45, 0, 0] })),
    ball([0, 5.3, 0], [7.5, 0.5, 0.8], WHITE),
    box([3.3, 1.5, -2.2], [0.22, 3, 0.2], '#5b3d33', BOTH),
    box([0, 2.88, -2.24], [6.8, 0.2, 0.16], '#5b3d33'),
    box([0, 1.05, -2.24], [1.15, 2.1, 0.16], '#5b3d33'),
    box([0, 1.02, -2.31], [0.92, 1.9, 0.1], '#a8553f'),
    ball([0.3, 1.05, -2.4], [0.1, 0.1, 0.1], '#ffd27a', { mat: 'metal' }),
    box([2.05, 1.65, -2.24], [1.3, 1.3, 0.14], '#fff3dc', BOTH),
    box([2.05, 1.65, -2.29], [1.08, 1.08, 0.12], '#ffc766', { ...GLOW, both: true }),
    box([2.05, 1.65, -2.35], [0.07, 1.1, 0.06], '#fff3dc', BOTH),
    box([2.05, 1.65, -2.35], [1.1, 0.07, 0.06], '#fff3dc', BOTH),
    ball([2.05, 1.0, -2.38], [1.45, 0.22, 0.34], '#ffffff', BOTH),
    box([2.2, 5.4, 1], [0.75, 2, 0.75], '#9a5a4a'),
    ball([2.2, 6.4, 1], [0.95, 0.34, 0.95], '#ffffff'),
  ],
  // What lies on the front half of the roof until somebody throws at it.
  roofsnow: [
    [7.6, 5.8, 3],
    box([0, 4.28, -1.42], [7.4, 0.5, 3.7], WHITE, { turn: [-45, 0, 0] }),
    ...[-3.1, -1.9, -0.6, 0.7, 2, 3.1].map((x, i) => ball([x, 3.0 + (i % 2) * 0.07, -2.72], [1.6, 0.66, 0.72], i % 2 ? '#ffffff' : '#edf3fd')),
    ...[-2.3, 0.2, 2.5].map((x, i) => ball([x, 4.1 + i * 0.12, -1.9], [2.9, 0.42, 1.9], '#fbfdff', { turn: [-45, 0, 0] })),
    ...[-2.6, -1.1, 0.3, 1.5, 2.7].map((x, i) =>
      cone([x, 2.56 - (i % 2) * 0.06, -2.8], [0.13, 0.5 + (i % 3) * 0.14, 0.13], '#bfe4ff', { turn: [180, 0, 0], mat: 'glass' }),
    ),
  ],
  heap: [
    [7.6, 1.3, 4],
    ...[-2.8, -1, 0.9, 2.7].map((x, i) => ball([x, 0.2, (i % 2) * 0.7 - 0.4], [2.9, 1.5 + (i % 3) * 0.3, 2.9], i % 2 ? '#ffffff' : '#e9f1fd')),
    ball([0, 0.1, 0.3], [7.2, 1, 3.6], WHITE),
  ],
  bigtree: [
    [6.4, 11, 6.4],
    cyl([0, 1.2, 0], [0.9, 2.4, 0.9], '#5b3d33'),
    ...[0, 1, 2, 3].flatMap((i) => {
      const [y, w] = [2.05 + i * 1.9, 5.4 - i * 1.15];
      return [
        cone([0, y + 1.5, 0], [w, 3, w], i % 2 ? '#2f6b57' : '#36775f', { turn: [0, i * 20, 0] }),
        cone([0, y + 2.32, 0], [w * 0.56, 1.52, w * 0.56], WHITE),
        ...V.ring(w * 0.41, 9 - i * 2, y + 0.36, i * 0.4).map((p, k) => ball(p, [0.26, 0.26, 0.26], ['#ffd23f', '#ff6b5a', '#6fd0ff'][k % 3], GLOW)),
      ];
    }),
    ball([0, 10.9, 0], [0.55, 0.55, 0.55], '#ffe27a', GLOW),
    ...[0, 72, 144, 216, 288].map((a) => {
      const [s, c] = [Math.sin(a / 57.3), Math.cos(a / 57.3)];
      return cone([s * 0.42, 10.9 + c * 0.42, 0], [0.3, 0.55, 0.16], '#ffe27a', { turn: [0, 0, -a], mat: 'glow' });
    }),
  ],
  snowpine: [
    [2.6, 5, 2.6],
    cyl([0, 0.4, 0], [0.35, 0.8, 0.35], '#5b3d33'),
    ...[0, 1, 2].flatMap((i) => [
      cone([0, 1.5 + i * 1.15, 0], [2.6 - i * 0.6, 1.9, 2.6 - i * 0.6], 'A'),
      cone([0, 1.93 + i * 1.15, 0], [1.5 - i * 0.35, 1.08, 1.5 - i * 0.35], WHITE),
    ]),
  ],
};
/** The light of the day, from the start to the last minute. */
const SKIES = [
  {
    sky: { top: '#5f9ad8', bottom: '#ffe3c4', stars: false, clouds: true },
    fog: { color: '#e6e3ee', near: 45, far: 130 },
    sun: { color: '#ffe2b8', intensity: 2.5, dir: [-0.6, 0.55, 0.4] },
    ambient: { sky: '#cfe0ff', ground: '#93a5cc', intensity: 1.35 },
  },
  {
    sky: { top: '#4a5bb0', bottom: '#ffab8a', stars: true, clouds: true },
    fog: { color: '#d9afbd', near: 40, far: 120 },
    sun: { color: '#ffbd94', intensity: 2.1, dir: [-0.7, 0.4, 0.45] },
    ambient: { sky: '#bcc6ff', ground: '#8a86b8', intensity: 1.3 },
  },
  {
    sky: { top: '#131d4a', bottom: '#4a5f9e', stars: true, clouds: false, aurora: true },
    fog: { color: '#4b5e98', near: 38, far: 115 },
    sun: { color: '#bcd0ff', intensity: 1.5, dir: [-0.5, 0.7, 0.4] },
    ambient: { sky: '#a9bcff', ground: '#6474b0', intensity: 1.35 },
  },
];
const around = (deg, r, y = 0) => V.add(V.scale(V.dir(deg), r), [0, y, 0]);
/** Everything from the hand to a place: a little longer and higher the farther it is. */
const speedTo = (from, to) => V.lob(from, to, 0.26 + V.dist(from, to) * 0.037, G);
const reachOf = (pull) => 6 + 20 * pull;

const SCOOP = 'No snow: stand still to scoop some up';

defineGame({
  name: 'Snowed Under',
  about:
    'A snowball brawl on the village square. A few hits make a snowman out of somebody, and that is a point. Stand still to scoop up snow, and use it to throw or to build. And look up: the snow on the roofs is only waiting for a ball.',
  story: `
    You are in a snowball fight on the village square, between a big tree and houses with a lot of snow on the roofs.
    Aim: most points when the time is up. Making a snowman out of somebody is a point.

    1. Everybody has a little snow. Stand still to scoop up more, but the arms hold only so much.
    2. The same snow is for throwing and for building. The longer one holds, the harder the throw. Walls get higher, and each hit wears them down.
    3. Hits make one whiter and slower, and melt away after a while. After a few of them one is a snowman, and wiggles to get out sooner.
    4. The snow on a roof comes down after a second ball: a warning on the ground, and then whoever is below is a snowman, also who threw.
       It takes the walls along, and later the roof is full again.
    5. It gets evening. In the last minute it is night, and every snowman counts double.

    Tense: stand still for more snow, or keep moving? Fight in front of a house, or stay away from its roof?
    The end: the time is up. Nobody is out for long: a snowman is soon free again.
    In teams: a snowball from a friend frees a snowman. A whole team of snowmen gives extra points, and then all of them are free.
       A smaller team can take a hit more.
    Never: a hit right after one got out. Snow from a roof without a warning. Hurting a friend with a snowball.
  `,
  realm: 'plaza',
  costume: 'winter',
  rating: 'everyone',
  music: { style: 'bouncy', tune: 'bells', energy: 0.5 },
  players: { min: 2, max: 8, fill: 8 },
  modes: ['alone', 'teams'],
  duration: 240,
  use: [bounds({ radius: SQUARE, high: 1.7 })],
  settings: {
    minutes: { type: 'number', label: 'Minutes', default: 4, min: 2, max: 8, step: 1 },
    hits: { type: 'number', label: 'Hits until one is a snowman', default: 3, min: 1, max: 6, step: 1 },
    roofs: { type: 'boolean', label: 'Snow slides off the roofs', default: true },
  },
  controls: [
    { key: 'Hold Click', label: 'Throw a snowball: the longer you hold, the harder' },
    { key: 'Right click', label: 'Build a wall of snow, or make it higher' },
    { key: 'Walk, then stop', label: 'Scoop up snow' },
  ],
  devices: { phone: 'good', tablet: 'good', laptop: 'good', gamepad: 'good' },
  tags: ['snow', 'throwing', 'teams'],

  setup(game) {
    game.world({
      ...SKIES[0],
      ground: { color: '#dfe8f6', pattern: 'none' },
      air: 'snow',
      wind: [0.6, 0, 0.3],
      height: 4.4,
      exposure: 0.92,
      move: { speed: 4.4, sprint: 6 },
    });
    game.models(MODELS, { solid: (name) => (name.startsWith('snowwall') ? 'box' : null) });
    game.state = { balls: [], walls: [], houses: [], sky: 0 };
    this.village(game);
    for (let k = 0; k < 4; k++) {
      this.wall(game, around(k * 90, 5.6), k * 90, 3);
      this.wall(game, around(k * 90 + 45, 8.2), k * 90 + 45, 3);
    }
  },

  village(game: Game) {
    const s = game.state;
    game.spawn({ model: 'bigtree', pos: [0, 0, 0], light: { color: '#ffd9a0', power: 12, range: 14 } });
    // Nobody sees these. They keep people, balls and the camera out of the branches.
    for (const [y, w, h] of [
      [0, 1.4, 2.2],
      [2.2, 3.4, 2],
      [4.2, 2.2, 5],
    ])
      game.spawn({ shape: 'none', pos: [0, y, 0], size: [w, h, w], solid: true });
    game.spawn({ shape: 'sphere', pos: [0, -0.5, 0], size: [3.4, 1, 3.4], color: WHITE });
    const colors = [
      ['#c9674f', '#6b4552'],
      ['#e0a458', '#704a45'],
      ['#6f9fb5', '#4b4a6b'],
      ['#b98bb0', '#5b4668'],
    ];
    for (let k = 0; k < 4; k++) {
      const deg = 45 + k * 90;
      const pos = around(deg, HOUSE);
      const turn = V.turn(pos, [0, 0, 0]);
      game.spawn({ model: 'cottage', pos, turn, color: colors[k][0], color2: colors[k][1] });
      for (const [y, w, high, deep] of [
        [0, 6.8, 2.4, 4.4],
        [2.4, 7.6, 0.9, 5.9],
        [3.3, 7.4, 1, 4],
        [4.3, 7.4, 1, 1.8],
      ])
        game.spawn({ shape: 'none', pos: V.add(pos, [0, y, 0]), turn, size: [w, high, deep], solid: true, tag: y ? 'roof' : '', data: k });
      const snow = game.spawn({ model: 'roofsnow', pos, turn });
      s.houses.push({ pos, turn, to: V.dir(turn), side: V.dir(turn + 90), snow, ready: true, hits: 0 });
      game.spawn({ shape: 'none', pos: V.add(V.go(pos, turn, 4), [0, 1.2, 0]), light: { color: '#ffb866', power: 4, range: 9 } });
      // Between the houses: a stall, two lamps and a fence.
      const mid = around(k * 90, SQUARE + 0.6);
      game.spawn({ model: 'stall', pos: mid, turn: V.turn(mid, [0, 0, 0]), color: ['#e4572e', '#3f8f8a', '#d99a2b', '#7a5cb0'][k] });
      game.spawn({ shape: 'sphere', pos: V.add(mid, [0, 2.25, 0]), turn: V.turn(mid, [0, 0, 0]), size: [2.6, 0.4, 1.7], color: WHITE });
      for (const a of [-1, 1]) {
        game.fence(around(k * 90 + a * 7, SQUARE + 0.7), around(k * 90 + a * 29, SQUARE + 0.9), { color: '#a9744f' });
        game.spawn({ model: 'streetlamp', pos: around(k * 90 + a * 17, SQUARE + 5.2), solid: false, light: { color: '#ffd08a', power: 10, range: 12 } });
        game.spawn({ model: 'barrel', pos: around(k * 90 + a * 13, SQUARE - 1.6) });
      }
    }
    // The rest of the village, the woods and the hills.
    for (let k = 0; k < 8; k++) {
      const deg = k * 45 + 18;
      const pos = around(deg, 27 + (k % 3) * 2);
      game.spawn({ model: 'cottage', pos, turn: V.turn(pos, [0, 0, 0]) + rand(-25, 25), color: pick(colors)[0], color2: pick(colors)[1] });
      game.spawn({ model: 'roofsnow', pos, turn: V.turn(pos, [0, 0, 0]) });
      game.things.at(-1).turn = game.things.at(-2).turn;
      const hill = around(k * 45, 72);
      game.spawn({
        shape: 'sphere',
        pos: V.add(hill, [0, -14, 0]),
        size: [74, 25 + (k % 3) * 4, 46],
        turn: V.turn(hill, [0, 0, 0]),
        color: k % 2 ? '#dbe6f6' : '#cfdcf0',
      });
    }
    for (let i = 0; i < 44; i++) {
      const pos = around(i * 8.2 + rand(-2, 2), i % 2 ? rand(20.5, 23) : rand(32, 40));
      if (s.houses.some((h) => V.flat(h.pos, pos) < 6) || game.things.some((t) => t.model === 'cottage' && V.flat(t.pos, pos) < 6)) continue;
      game.spawn({ model: 'snowpine', pos, turn: rand(360), size: V.scale([2.6, 5, 2.6], rand(0.8, 1.4)), color: pick(['#3b7a68', '#2f6b5e', '#4a8a72']) });
    }
  },

  /** In teams, each has its own side. Alone, everybody has the same way to the houses. */
  spawnPoint(game, p) {
    const n = game.teams.length;
    const list = n ? game.team(p.team) : game.players;
    const i = list.indexOf(p);
    const at = n ? around((p.team * 360) / n + (i - (list.length - 1) / 2) * 13, 10.8, 0.1) : around(22.5 + (i * 360) / Math.max(4, list.length), 10, 0.1);
    return [...at, V.turn(at, [0, 0, 0])];
  },

  start(game) {
    game.setTimer(game.settings.minutes * 60);
    game.finale(
      60,
      { text: 'The last minute', sub: 'Every snowman counts double', music: { tune: 'bells', energy: 0.9, tempo: 150 } },
      () => (game.state.late = true),
    );
    const kinds = shuffle([0, 1, 2, 3, 4, 5, 6, 7]);
    game.players.forEach((p, i) => {
      p.data = { snow: 3, hits: 0, melt: 0, still: 0, wind: 0, frozen: 0, dots: null };
      // How they play when they are bots: how much snow they fetch, how often they build, how near they come.
      const k = kinds[i];
      Object.assign(p.data, { want: 2 + (k % 4), mason: [0.12, 0.5, 0.25, 0.7][k % 4], near: 6 + (k % 5) * 1.3, wild: 0.9 + (k % 3) * 0.35, brave: k % 3 > 0 });
      p.glow = game.teams[p.team]?.color ?? null;
      this.arm(p);
    });
  },

  colorOf: (game: Game, p: Player) => game.teams[p.team]?.color ?? p.look.shirt,
  /** One more hit than usual for a team that is one person short. */
  need: (game: Game, p: Player) =>
    game.settings.hits + (p.team >= 0 && game.settings.hits > 1 && game.teams.some((_, i) => game.team(i).length > game.team(p.team).length) ? 1 : 0),
  /** The snowball in the hand is there as long as there is snow. */
  arm(p: Player) {
    const has = p.data.snow > 0 && !p.data.frozen;
    if (has !== !!p.weapon) p.give(has ? { kind: 'bow', model: 'snowball', range: 26, cooldown: WIND } : null);
  },

  // --- Throwing ---

  hand: (p: Player) => V.add(V.go(p.pos, p.turn - 90, 0.32), [0, 1.55, 0]),

  /** Where the ball of a person begins, and how fast: to the crosshair and a little higher, and the longer they hold, the harder. */
  aimOf(game: Game, p: Player, pull) {
    const from = this.hand(p);
    let { pos, thing } = p.aim(45);
    // Over the own wall, right in front.
    if (thing?.tag === 'wall' && p.distance(thing) < 2.6) pos = V.add(V.add(p.pos, [0, 1.6, 0]), V.scale(V.dir(p.turn, p.pitch), 40));
    const way = V.sub(pos, from);
    const who = p.input.touch ? this.meant(game, p, from, way, reachOf(pull)) : null;
    if (who) {
      const at = V.add(who.pos, [0, 0.95, 0]);
      return { from, v: speedTo(from, V.add(at, V.scale(V.at(who.vel), (0.26 + V.dist(from, at) * 0.037) * 0.6))), who };
    }
    return { from, v: V.scale(V.dir(V.turn(way), clamp(V.pitch(way) + LOFT, -85, 85)), 9 + 16 * pull), who };
  },
  /** On a touch screen nobody can aim well: somebody right beside the crosshair is meant. */
  meant(game: Game, p: Player, from, way, reach) {
    let best = 6;
    let who = null;
    for (const o of game.players) {
      if (o === p || o.wait('fresh') || (p.mate(o) ? !o.data.frozen : o.data.frozen)) continue;
      const v = V.sub(V.add(o.pos, [0, 0.95, 0]), from);
      const off = Math.abs(V.bend(V.turn(way), V.turn(v)));
      if (V.len(v) > reach + 1 || off > best || Math.abs(V.pitch(way) - V.pitch(v)) > 9) continue;
      [best, who] = [off, o];
    }
    return who;
  },

  onLoose(game, { player: p, pull }) {
    const d = p.data;
    d.wind = 0;
    this.dots(game, p, null);
    if (d.frozen || d.snow < 1) return;
    const { from, v } = p.isBot && d.shot ? this.botAim(p, d.shot) : this.aimOf(game, p, pull);
    d.shot = null;
    d.snow--;
    this.arm(p);
    const thing = game.spawn({ model: 'flyingball', pos: from, color: this.colorOf(game, p), trail: '#ffffff' });
    game.state.balls.push({ by: p, thing, at: from, v, age: 0 });
    game.sound('whoosh', p, { volume: 0.6 });
  },

  /** The way of the throw, for the one who aims: dots, and a ring where it comes down. */
  dots(game: Game, p: Player, aim) {
    const d = p.data;
    if (!aim) {
      d.dots?.forEach((t) => t.remove());
      d.dots = null;
      return;
    }
    const at = (t) => V.flown(aim.from, aim.v, t, G);
    // As far as nothing is in the way.
    let secs = 0;
    for (let met = null; !met && secs < 2;) {
      const [a, b] = [at(secs), at(secs + 0.15)];
      met = b[1] < 0 ? { dist: (V.dist(a, b) * a[1]) / (a[1] - b[1]) } : game.raycast(a, V.sub(b, a), V.dist(a, b), { solid: true });
      secs += met ? (0.15 * met.dist) / V.dist(a, b) : 0.15;
    }
    const color = aim.who ? '#ff8a3c' : '#ffd23f';
    d.dots ??= Array.from({ length: 9 }, (_, i) =>
      game.spawn({ shape: i < 8 ? 'sphere' : 'ring', pos: at(secs), size: i < 8 ? [0.11, 0.11, 0.11] : [0.9, 0.12, 0.9], color, mat: 'glow', only: p }),
    );
    d.dots.forEach((t, i) => {
      if (t.color !== color) t.color = color;
      t.moveTo(at((secs * (i + 1.5)) / 9.5), 0.04);
    });
  },

  fly(game: Game, b, dt: number) {
    const from = b.at;
    b.v = V.add(b.v, [0, -G * dt, 0]);
    const to = (b.at = V.add(from, V.scale(b.v, dt)));
    b.thing.pos = V.sub(to, [0, 0.2, 0]);
    b.thing.turn = V.turn(b.v);
    b.thing.tilt = [V.pitch(b.v), 0, 0];
    const [dx, dz] = [to[0] - from[0], to[2] - from[2]];
    let first = null;
    for (const p of game.players) {
      // Friends are only in the way when they need help.
      if (p === b.by || (p.mate(b.by) && !p.data.frozen)) continue;
      const [x, , z] = p.pos;
      const u = clamp(((x - from[0]) * dx + (z - from[2]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      const y = lerp(from[1], to[1], u) - p.pos[1];
      const high = p.data.frozen ? 1.9 : p.pose === 'crouch' ? 1.2 : 1.6;
      if (Math.hypot(from[0] + dx * u - x, from[2] + dz * u - z) < 0.6 && y > -0.1 && y < high + 0.15 && (!first || u < first.u)) first = { p, u };
    }
    const wall = game.raycast(from, b.v, V.dist(from, to) + 0.12, { solid: true });
    if (first && (!wall || first.u * V.dist(from, to) <= wall.dist)) {
      b.at = V.lerp(from, to, first.u);
      return this.hit(game, first.p, b);
    }
    if (wall) b.at = wall.pos;
    if (wall?.thing?.tag === 'roof') this.roof(game, game.state.houses[wall.thing.data], b.by);
    else if (wall?.thing?.tag === 'wall') this.wear(game, wall.thing);
    else if (!wall && to[1] > 0.1 && (b.age += dt) < 4) return;
    this.splat(game, b);
  },
  splat(game: Game, b, size = 0.7) {
    b.done = true;
    b.thing.pos = V.sub(b.at, [0, 0.2, 0]);
    b.thing.remove();
    game.fx('dust', b.at, { color: '#ffffff', size, sound: 'squish', volume: 0.5 });
  },

  hit(game: Game, p: Player, b) {
    const d = p.data;
    this.splat(game, b, 1.1);
    if (p.wait('fresh')) return;
    if (d.frozen) return void (p.mate(b.by) && this.free(game, p, b.by));
    d.hits++;
    d.melt = game.time + 9;
    p.push(V.scale(V.norm(V.at(b.v)), 3));
    p.shake(0.3);
    game.sound('punch', p, { volume: 0.7 });
    b.by.sound('ding');
    if (d.hits >= this.need(game, p)) this.freeze(game, p, b.by);
    else this.dress(game, p);
  },
  /** Snowier from the legs up. */
  dress(game: Game, p: Player) {
    const k = p.data.hits / this.need(game, p);
    p.paint = k ? { legs: WHITE, ...(k > 0.5 ? { top: WHITE } : {}) } : null;
  },

  // --- Snowmen ---

  freeze(game: Game, p: Player, by) {
    const d = p.data;
    if (d.frozen || p.wait('fresh')) return;
    const teams = game.teams.length > 0;
    d.frozen = teams ? 10 : 5;
    Object.assign(d, { hits: 0, snow: 0, wind: 0, shot: null, hold: '' });
    this.dots(game, p, null);
    this.arm(p);
    Object.assign(p, { frozen: true, hidden: true, paint: null, pose: 'stand' });
    p.stop();
    d.man = game.spawn({ model: 'snowman', pos: p.pos, color: this.colorOf(game, p), color2: p.look.pants, label: p.name });
    d.man.attach(p);
    game.fx('dust', V.add(p.pos, [0, 0.8, 0]), { color: '#ffffff', size: 2 });
    game.synth([{ from: 500, to: 160, secs: 0.35, type: 'triangle', volume: 0.5 }], p);
    p.banner('Snowman!', { sub: teams ? 'Wiggle, or let a friend throw at you' : 'Wiggle to get out', color: '#bfe4ff', secs: 1.8 });
    if (by && by !== p && !by.mate(p)) {
      by.gain(game.state.late ? 2 : 1, 'for a snowman');
      by.sound('coin');
      game.feed(by.name + ' made a snowman out of ' + p.name);
    } else game.feed(p.name + ' is a snowman now');
    const team = teams ? game.team(p.team) : [];
    if (team.length < 2 || !team.every((o) => o.data.frozen)) return;
    // All of them at once.
    const who = by && !by.mate(p) ? by : null;
    if (who) who.gain(3, 'for the whole team!');
    game.banner(game.teams[p.team].name + ': all snowmen!', {
      sub: who ? 'Three more points for ' + game.teams[who.team].name : '',
      color: this.colorOf(game, who ?? p),
      secs: 2.2,
    });
    game.sound('fanfare');
    game.after(1.4, () => team.forEach((o) => this.free(game, o)));
  },
  free(game: Game, p: Player, by) {
    const d = p.data;
    if (!d.frozen) return;
    d.frozen = 0;
    d.man.remove();
    Object.assign(p, { frozen: false, hidden: false });
    d.snow = 2;
    d.next = 0;
    this.arm(p);
    game.fx('dust', V.add(p.pos, [0, 0.9, 0]), { color: '#ffffff', size: 2, sound: 'break' });
    // Nobody can hit them for a moment.
    p.effect('fresh', 2.5);
    const bubble = game.spawn({ shape: 'sphere', pos: p.pos, size: [1.6, 2, 1.6], color: '#dff4ff', mat: 'glass' });
    bubble.attach(p, [0, -0.1, 0]);
    bubble.remove(2.5);
    if (!by) return;
    p.tip(by.name + ' got you out!');
    by.tip(p.name + ' is free again');
    by.sound('powerup');
  },
  /** Time gets one out, and moving about faster. */
  thaw(game: Game, p: Player, dt: number) {
    const d = p.data;
    const { x, z, jump, primary } = p.input;
    const hold = [Math.round(x), Math.round(z), jump, primary].join();
    d.frozen -= dt;
    if (hold !== d.hold && game.time > (d.wiggle ?? 0)) {
      if (d.hold) {
        d.frozen -= 0.22;
        d.wiggle = game.time + 0.12;
        d.man.during(0.15, { shake: 0.5 });
      }
      d.hold = hold;
    }
    if (d.frozen <= 0) this.free(game, p);
  },

  // --- Walls ---

  wall(game: Game, pos, turn, level) {
    const t = game.spawn({ model: 'snowwall' + level, pos, turn, tag: 'wall', data: { level } });
    game.state.walls.push(t);
    return t;
  },
  resize(t, level) {
    t.data.level = level;
    t.model = 'snowwall' + level;
    t.size = [2.1, LEVELS[level - 1], 0.8];
  },
  drop(game: Game, t) {
    game.state.walls = game.state.walls.filter((o) => o !== t);
    t.remove();
  },
  wear(game: Game, t) {
    if (t.data.level < 2) return this.drop(game, t);
    this.resize(t, t.data.level - 1);
    t.during(0.2, { shake: 0.25 });
  },
  /** One handful makes a low wall, or one that is there a step higher. */
  build(game: Game, p: Player) {
    const d = p.data;
    if (d.frozen || !p.onGround || !p.ready('build', 0.3)) return;
    if (d.snow < 1) return void (p.isBot || p.tip(SCOOP));
    const at = V.go(V.at(p), p.turn, 1.35);
    const old = p.nearest(game.state.walls.filter((t) => V.flat(t, at) < 1.15));
    if (old) {
      if (old.data.level > 2) return void (p.isBot || p.tip('This wall is high enough'));
      this.resize(old, old.data.level + 1);
    } else {
      const side = V.dir(p.turn + 90);
      const free = [-0.9, 0, 0.9].every((k) => {
        const q = V.go(at, side, k);
        return V.len(q) < SQUARE - 0.3 && (game.floorAt(q[0], q[2]) ?? 0) < 0.2;
      });
      if (!free || game.players.some((o) => o !== p && V.flat(o, at) < 1.3)) return void (p.isBot || p.tip('No room for a wall here'));
      this.wall(game, at, p.turn, 1).data.by = p;
      // Four each: the oldest one falls apart.
      const own = game.state.walls.filter((t) => t.data.by === p);
      if (own.length > 4) this.drop(game, own[0]);
    }
    d.snow--;
    this.arm(p);
    game.fx('dust', at, { color: '#ffffff', size: 0.8, sound: 'step' });
  },
  onAction(game, { player, action }) {
    if (action === 'secondary' && game.playing) this.build(game, player);
    if (action === 'primary' && !player.data.frozen && !player.data.snow) player.tip(SCOOP);
  },

  // --- Roofs ---

  under(h, p: Player | Pos, gap = 0) {
    const v = V.sub('pos' in p ? p.pos : p, h.pos);
    const ahead = v[0] * h.to[0] + v[2] * h.to[2];
    return Math.abs(v[0] * h.side[0] + v[2] * h.side[2]) < 3.8 + gap && ahead > 1 && ahead < 6 + gap;
  },
  /** The first ball loosens the snow, the second one brings it down. */
  roof(game: Game, h, by) {
    if (!h.ready || !game.settings.roofs) return;
    if (++h.hits < 2) {
      h.snow.during(0.6, { shake: 0.25 });
      game.sound('crack', h.pos);
      return by.tip('The snow is loose. Once more!');
    }
    h.ready = false;
    h.snow.shake = 0.5;
    const down = V.go(h.pos, h.to, 4);
    const warn = game.spawn({ pos: down, turn: h.turn, size: [7.4, 0.04, 4], color: '#ff9a7a', mat: 'ghost' });
    game.sound('crack', h.pos);
    game.synth([{ from: 60, to: 130, secs: 1, type: 'noise', volume: 0.7 }], h.pos);
    game.after(1, () => {
      h.snow.shake = 0;
      h.snow.moveTo(V.add(V.go(h.pos, h.to, 1.5), [0, -1.5, 0]), 0.3);
    });
    game.after(1.3, () => h.snow.moveTo(V.add(V.go(h.pos, h.to, 2.6), [0, -4, 0]), 0.25));
    game.after(1.55, () => {
      warn.remove();
      h.snow.hidden = true;
      h.snow.pos = V.add(h.pos, [0, -0.75, 0]);
      const heap = game.spawn({ model: 'heap', pos: V.add(down, [0, -0.1, 0]), turn: h.turn });
      game.after(1.2, () => heap.moveTo(V.add(down, [0, -1.6, 0]), 2.6));
      heap.remove(4);
      for (const k of [-2.6, 0, 2.6]) game.fx('dust', V.go(V.add(down, [0, 0.6, 0]), h.side, k), { color: '#ffffff', size: 3.2 });
      game.sound('thunder', down, { volume: 0.7 });
      for (const p of game.players) if (p.distance(down) < 10) p.shake(0.6);
      for (const t of game.state.walls.filter((o) => this.under(h, o))) this.drop(game, t);
      for (const p of game.players) if (this.under(h, p)) this.freeze(game, p, by);
    });
    // It snows until the roof is full again.
    game.after(16, () => {
      h.snow.hidden = false;
      h.snow.moveTo(h.pos, 8);
    });
    game.after(24, () => Object.assign(h, { ready: true, hits: 0 }));
  },

  // --- Every step ---

  tick(game, dt) {
    const s = game.state;
    if (!game.playing || !game.players[0].data.want) return;
    for (const b of [...s.balls]) this.fly(game, b, dt);
    s.balls = s.balls.filter((b) => !b.done);
    for (const p of game.players) {
      const d = p.data;
      if (d.frozen) {
        this.thaw(game, p, dt);
        continue;
      }
      if (!p.isBot) d.shot = null;
      if (d.shot && !d.shot.off) p.press('primary');
      const winds = d.snow > 0 && (d.shot ? true : !p.isBot && p.input.primary);
      d.wind = winds ? Math.min(1, d.wind + dt / WIND) : 0;
      if (winds && !p.isBot) this.dots(game, p, this.aimOf(game, p, d.wind));
      else if (d.dots) this.dots(game, p, null);
      // Who stands still scoops up snow.
      const still = !winds && p.onGround && p.pace < 0.5 && !p.input.x && !p.input.z && d.snow < ARMS;
      d.still = still ? d.still + dt : 0;
      const pose = d.still > 0.3 ? 'crouch' : 'stand';
      if (p.pose !== pose) p.pose = pose;
      if (d.still > 0.8) {
        d.still = 0.3;
        d.snow++;
        this.arm(p);
        p.sound('pop', { volume: 0.5 });
      }
      if (d.hits && game.time > d.melt) {
        d.hits--;
        d.melt = game.time + 5;
        this.dress(game, p);
      }
      // Over the fence from the top of a wall.
      if (V.flat(p, [0, 0, 0]) > SQUARE + 0.3) p.teleport(V.scale(V.norm(V.at(p)), SQUARE - 1));
      p.speed = (winds ? 0.6 : 1) * (1 - 0.08 * d.hits);
    }
    const left = game.timeLeft ?? 999;
    const sky = left < 60 ? 2 : left < game.settings.minutes * 30 ? 1 : 0;
    if (sky > s.sky) game.world(SKIES[(s.sky = sky)]);
  },

  hud(game, p) {
    const d = p.data;
    if (!d.want) return { objective: game.settings.hits > 1 ? game.settings.hits + ' hits make a snowman' : 'One hit makes a snowman' };
    const worth = game.state.late ? 'Every snowman is two points' : 'Every snowman is a point';
    return {
      objective: d.frozen ? 'Wiggle to get out of the snow' : d.snow ? worth : 'Stand still to scoop up snow',
      off: { Click: !d.snow && SCOOP, 'Right click': d.snow < 1 && SCOOP },
      crosshair: !d.frozen,
      draw: d.frozen
        ? []
        : [
            { kind: 'box', x: 0, y: 90.1, w: 19.5, h: 4.6, color: '#2b3766' },
            ...Array.from({ length: ARMS }, (_, i) => ({
              kind: 'circle' as const,
              x: i * 3.6 - 7.2,
              y: 91,
              w: 2.8,
              h: 2.8,
              color: i < d.snow ? '#ffffff' : '#46548c',
            })),
          ],
    };
  },

  // --- Bots ---

  /** Where the target will be, more or less. */
  botAim(p: Player, shot) {
    const from = this.hand(p);
    const { who, at } = shot;
    const to = at ?? V.add(who.pos, [0, 0.95, 0]);
    const far = V.dist(from, to);
    const off = () => (rand(-1, 1) + rand(-1, 1)) * far * 0.035 * p.data.wild;
    const run = who ? V.scale(V.at(who.vel), (0.26 + far * 0.037) * rand(0.35, 1.05)) : [0, 0, 0];
    return { from, v: speedTo(from, V.add(V.add(to, run), at ? [0, 0, 0] : [off(), off() * 0.5, off()])) };
  },
  shoot(game: Game, p: Player, shot) {
    const d = p.data;
    const at = shot.at ?? shot.who.pos;
    d.shot = shot;
    d.next = game.time + rand(0.9, 2) * d.wild;
    p.lookAt(V.add(at, [0, 1, 0]));
    // It lets go when it is drawn far enough.
    game.after(clamp((V.dist(p, at) - 4) / 20, 0.1, 1) * WIND + rand(0.15, 0.4), () => {
      if (d.shot === shot) d.shot = { ...shot, off: true };
    });
  },

  bot(game, p) {
    const d = p.data;
    if (!d.want || d.frozen) return;
    const s = game.state;
    const t = game.time;
    const foes = p.foes().filter((o) => !o.wait('fresh'));
    const danger = s.houses.find((h) => !h.ready && h.snow.shake && this.under(h, p, 1));
    if (danger) return p.goTo([0, 0, 0], { run: true, near: 7 });
    if (d.shot) return p.lookAt(V.add(d.shot.at ?? d.shot.who.pos, [0, 1, 0]));
    // Out of the way of a ball, if one sees it in time.
    const comes = s.balls.find((b) => {
      if (b.by === p || b.by.mate(p)) return false;
      const v = V.sub(p.pos, b.at);
      return Math.hypot(v[0], v[2]) < 7 && V.dot(b.v, v) > 0.97;
    });
    if (comes && t > (d.dodge ?? 0)) {
      d.dodge = t + 1.4;
      if (chance(0.5 / d.wild)) {
        d.walk = t + 0.7;
        return p.goTo(V.go(p, V.turn(comes.v) + pick([90, -90]), 2.6), { run: true, near: 0.3 });
      }
    }
    if (t < (d.walk ?? 0) && !p.arrived) return;
    const foe = (d.foe = this.choose(game, p, foes));
    // More snow, behind a wall if there is one near by.
    if (!d.snow && !d.load) {
      const wall = foe && p.nearest(s.walls.filter((w) => w.data.level > 1 && p.distance(w) < 6 && V.dist(w, foe) > 4));
      const spot = wall && V.go(wall, V.sub(wall.pos, foe.pos), 1.1);
      d.load = { spot: spot && V.len(spot) < SQUARE - 0.5 ? spot : null, until: t + 2.5 };
    }
    if (d.load && (d.snow >= d.want || (foe && d.snow && p.distance(foe) < 4))) d.load = null;
    if (d.load) {
      const { spot, until } = d.load;
      if (spot && t < until && V.flat(p, spot) > 0.7) return p.goTo(spot, { run: true, near: 0.5 });
      d.load.spot = null;
      p.stop();
      return foe && p.lookAt(V.add(foe.pos, [0, 1, 0]));
    }
    if (t > (d.next ?? 0) && d.snow) {
      const stuck = game.players.filter((o) => p.mate(o) && o.data.frozen && p.distance(o) < 20);
      const friend = stuck.length ? p.claim(stuck) : null;
      if (friend) return this.shoot(game, p, { who: friend });
      const h =
        game.settings.roofs &&
        s.houses.find(
          (o) =>
            o.ready &&
            p.distance(o.pos) < 23 &&
            !this.under(o, p, 1) &&
            foes.some((f) => this.under(o, f)) &&
            !game.players.some((f) => p.mate(f) && this.under(o, f)),
        );
      if (h && chance(h.hits ? 0.8 : 0.3)) return this.shoot(game, p, { at: V.add(V.go(h.pos, h.to, 1.5), [0, 4.2, 0]) });
      if (foe && p.distance(foe) < 21 && this.clear(game, p, foe)) return this.shoot(game, p, { who: foe });
    }
    if (!foe) return p.wander({ around: [0, 0, 0], radius: 9 });
    if (d.snow > 1 && t > (d.build ?? 0) && p.distance(foe) > 5) {
      if (p.facing(foe) < 0.9) {
        p.stop();
        return p.lookAt(V.add(foe.pos, [0, 1, 0]));
      }
      d.build = chance(d.mason) ? t + 1 : t + rand(4, 9);
      if (d.build < t + 2) return p.press('secondary');
    }
    // Another place, at the distance it likes, and not under a roof.
    const deg = V.turn(foe, p) + rand(-50, 50);
    const to = V.go(foe, deg, d.near + rand(-1, 2));
    d.walk = t + rand(1, 2.2);
    const spot = V.len(to) > SQUARE - 1.5 ? V.scale(V.norm(to), SQUARE - 2) : to;
    if (V.len(spot) > 2 && (d.brave || !s.houses.some((h) => h.ready && this.under(h, spot)))) p.goTo(V.at(spot), { run: chance(0.4), near: 0.5 });
  },
  /** Near ones and snowy ones first, but not all for the same. */
  choose(game: Game, p: Player, foes) {
    if (p.data.foe && foes.includes(p.data.foe) && game.time < (p.data.keep ?? 0)) return p.data.foe;
    p.data.keep = game.time + rand(2.5, 5);
    const cost = (o) => p.distance(o) + 5 * game.bots.filter((b) => b !== p && b.data.foe === o).length - 2 * o.data.hits + rand(4);
    return best(foes, (o) => -cost(o));
  },
  /** Whether a throw gets there: over low walls, but not through the tree or a high wall right in front of them. */
  clear: (game: Game, p: Player, foe) =>
    !game.state.walls.some((w) => w.data.level > 2 && V.flat(w, p) < 1.6 && p.facing(w) > 0.8) && p.canSee(V.add(foe.pos, [0, 0.6, 0])),
});
