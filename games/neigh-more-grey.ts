// Neigh More Grey: all colour has gone out of a magic land. Where the unicorns gallop, it comes back.
const [W, D] = [96, 72];
const [PINK, PEACH, YELLOW, MINT, BLUE, LILAC] = ['#ff9ec4', '#ffbd8a', '#ffe07a', '#9ee6a8', '#8fd0ff', '#c5a6ff'];
/** The bands of a rainbow, from outside to inside. They glow, so these are darker than they look. */
const BANDS = ['#b8546c', '#bd7d4c', '#b8a456', '#5a9e6e', '#5585b3', '#8069b3'];
/** For whoever has no horse of their own: the fur and the blanket. */
const COATS = [
  ['#fff4fa', PINK],
  ['#dff1ff', BLUE],
  ['#ffe9d2', PEACH],
  ['#e9dfff', LILAC],
  ['#dcf7e2', MINT],
  ['#fff6cf', YELLOW],
  ['#ffd3e2', '#ff7fae'],
  ['#cfe6f7', '#6f9fe8'],
];
const NOTES = [523, 587, 659, 784, 880, 1047, 1175];
/** How high a hedge is, and for how many seconds the next jump still belongs to the chain. */
const HEDGE = 0.8;
const CHAIN = 9;
/** So much of the land is enough: nobody has to look for the last corners. */
const FULL = 0.9;
/** What sleeps in the grey: where, how much room it needs, and what one reads when it wakes up. */
const WONDERS = {
  castle: { at: [0, 0, -27], room: 9.5, text: 'woke up the castle!' },
  tree: { at: [-36, 0, -16], room: 3, text: 'woke up the old tree!' },
  mill: { at: [36, 0, -16], room: 3.4, text: 'woke up the windmill!' },
  pond: { at: [-31, 0, 19], room: 7.5, text: 'woke up the ducks!' },
  fountain: { at: [31, 0, 18], room: 4, text: 'woke up the fountain!' },
};
const LOOP = V.ring(1, 6).map((p) => [p[0] * 25, 0, p[2] * 15 + 2]);
const BROOK = [
  [40, 0, -100],
  [26, 0, -64],
  [17, 0, -38],
  [14, 0, -22],
  [6, 0, -8],
  [-3, 0, 2],
  [-14, 0, 12],
  [-27, 0, 19],
];
const { box, cyl, ball, cone } = PART;
const BOTH = { both: true };

defineGame({
  name: 'Neigh More Grey',
  about:
    'All colour has run away! Gallop through the grey land on your unicorn, and it comes back behind you. Jump through the rainbows, and tickle the grumpy cloud.',
  story: `
    You ride unicorns through a magic land that has lost all its colour.
    Aim: bring the colours back, all together, before the sun goes down.

    1. Where somebody gallops, the grey turns into grass and flowers. The gallop gets faster as long as nothing is in the way.
    2. Rainbows stand over hedges along a path. A jump there colours a lot, and a chain of them, never the same twice, counts more.
    3. Lights stand where much is still grey. Who rides into one colours a big piece, and a new one shows up somewhere else.
    4. The castle, the old tree, the windmill, the pond and the fountain wake up when there is colour around them. Of those who
       are near, the one who has had the fewest big moments so far gets the credit.
    5. A grumpy cloud comes and washes colour away. Who jumps under it tickles it: it laughs, stops raining for a while, and
       drops sweets that make one faster.

    Tense: keep the chain of jumps going, look for the last grey places, or go and stop the cloud?
    The end: nearly everything has its colour, or the sun goes down. Then all stand in front of the castle under a big rainbow and
    hop. All of them win, everybody gets a title, and the stars tell how fast they were.
    Never: a loser. A last corner that one has to look for. A hedge that stops who forgot to jump. A wonder that falls asleep again.
  `,
  realm: 'plaza',
  rating: 'everyone',
  music: { style: 'waltz', energy: 0.2, tempo: 112 },
  players: { min: 1, max: 8, fill: 5 },
  duration: 160,
  use: [bounds({ size: [W - 1, D - 1] })],
  settings: { clouds: { type: 'choice', label: 'Rainclouds', default: 'As many as fit', options: ['None', 'As many as fit', 'One more'] } },
  controls: [
    { key: 'W A S D', label: 'Gallop' },
    { key: 'Space', label: 'Jump' },
  ],
  tags: ['unicorns', 'horses', 'together'],

  setup(game) {
    game.world({
      ground: { color: '#94d17c', pattern: 'grass' },
      sky: { top: '#6fb7f2', bottom: '#ffe6f1', clouds: true },
      fog: { color: '#f6e3f0', near: 75, far: 230 },
      sun: { color: '#fff0d6', intensity: 2.5, dir: [0.5, 0.75, 0.45] },
      ambient: { sky: '#f3ecff', ground: '#a9cf9a', intensity: 1.1 },
      air: 'none',
      move: { speed: 9, sprint: 9, jump: 8.6, gravity: 18 },
    });
    // The fewer there are, the more each of them colours.
    const wide = clamp((5 / game.players.length) ** 0.45, 0.88, 1.75);
    game.state = { wide, gates: [], lights: [], clouds: [], sweets: [], awake: {}, moves: [], turn: 0, evening: 0, over: false };
    this.models(game);
    const bare = [...this.ways(game), ...this.wonders(game)];
    LOOP.forEach((at, i) => this.gate(game, at, V.turn(LOOP[(i + 5) % 6], LOOP[(i + 1) % 6])));
    this.around(game, bare);
    game.state.grey = game.grey({ size: [W, D], flowers: ['#ff8fbd', '#ffffff', '#ffd45e', '#b794ff', '#7cc0ff', '#ff9d7a'], bare });
    // Who stands where is up to chance: the pond is close to the left end.
    game.spawnPoints = shuffle(game.players.map((_, i, { length }) => [(i - (length - 1) / 2) * 3.6, 0.1, 29 - Math.abs(i - (length - 1) / 2) * 0.7, 0]));
    game.players.forEach((p, i) => {
      const [color, blanket] = COATS[i % COATS.length];
      p.data = { run: 0, row: 0, jumped: -99, area: 0, last: p.pos, stars: 0, jumps: 0, laughs: 0, best: 0, blanket, coat: { color, color3: blanket } };
      p.data.horse = p.mount('gallop', { model: 'horse' });
      p.data.paper = game.spawn({ shape: 'none', size: [0.1, 0.1, 0.1], color: blanket, color2: '#fffaf2', ribbon: { long: 2, wide: 0.36 } });
      p.data.paper.attach(p, [0, 1.15, 1.05]);
      this.onDress(game, { player: p });
    });
  },
  /** One's own horse, dressed up when it is no unicorn yet. */
  onDress(game, { player: p }) {
    const own = p.horse?.look ?? p.data.coat;
    const style = own.style?.horn && own.style.horn !== 'none' ? own.style : { ...own.style, horn: 'gold', mane: 'rainbow' };
    Object.assign(p.data.horse, { color2: '#fffaf2', ...own, style });
  },

  // --- The land ---

  models(game: Game) {
    // Half a circle out of short pieces, for the gates and for the feast.
    const steps = 34;
    game.model('rainbow', {
      size: [2, 1, 0.07],
      parts: Array.from({ length: steps }, (_, i) => {
        const a = ((i + 0.5) / steps) * 180;
        return cyl([Math.cos(a / 57.3) * 0.965, Math.sin(a / 57.3) * 0.965, 0], [0.07, 0.094, 0.07], 'A', { turn: [0, 0, a], mat: 'glow' });
      }),
    });
    game.model('hedge', {
      size: [7.4, 0.9, 1],
      parts: [
        box([0, 0.3, 0], [7.2, 0.6, 0.6], '#6fbf73'),
        ...Array.from({ length: 11 }, (_, i) =>
          ball([i * 0.66 - 3.3, 0.45 + (i % 2) * 0.06, (i % 3) * 0.08 - 0.08], [0.95, 0.8, 0.95], i % 2 ? '#6fbf73' : '#86cf83'),
        ),
        ...Array.from({ length: 12 }, (_, i) =>
          ball([i * 0.6 - 3.3, 0.5 + (i % 3) * 0.13, i % 2 ? 0.44 : -0.44], [0.17, 0.17, 0.14], [PINK, '#ffffff', YELLOW][i % 3]),
        ),
      ],
    });
    const cloud = (face) => ({
      size: [6, 3, 3.6],
      parts: [
        ball([0, 1.3, 0], [3.8, 2.4, 2.8], 'A'),
        ball([1.8, 1.05, 0.1], [2.4, 1.8, 2.2], 'A', BOTH),
        ball([0.9, 2, 0.2], [2, 1.7, 2], 'A', BOTH),
        ball([0.7, 0.75, -0.5], [2, 1.4, 1.9], 'A', BOTH),
        ball([0.92, 1.12, -1.42], [0.45, 0.22, 0.12], PINK, { turn: [0, -18, 0], both: true }),
        ...face,
      ],
    });
    const INK = '#4a4560';
    game.model(
      'grumpy',
      cloud([
        ball([0.5, 1.5, -1.36], [0.26, 0.36, 0.16], INK, BOTH),
        box([0.52, 1.84, -1.36], [0.5, 0.11, 0.16], INK, { turn: [0, 0, 20], both: true }),
        box([0, 0.98, -1.47], [0.34, 0.1, 0.14], INK),
        box([0.24, 0.92, -1.46], [0.24, 0.1, 0.14], INK, { turn: [0, 0, -35], both: true }),
      ]),
    );
    game.model(
      'giggly',
      cloud([
        box([0.4, 1.53, -1.38], [0.26, 0.1, 0.14], INK, { turn: [0, 0, 35], both: true }),
        box([0.58, 1.53, -1.37], [0.26, 0.1, 0.14], INK, { turn: [0, 0, -35], both: true }),
        ball([0, 1.04, -1.42], [0.62, 0.5, 0.2], INK),
        ball([0, 0.94, -1.49], [0.36, 0.22, 0.12], '#ff7f9f'),
      ]),
    );
    game.model('sweet', {
      size: [1, 0.5, 0.5],
      parts: [
        ball([0, 0.25, 0], [0.5, 0.5, 0.5], 'A'),
        cyl([0, 0.25, 0], [0.52, 0.12, 0.52], '#ffffff', { turn: [0, 0, 90] }),
        cone([0.37, 0.25, 0], [0.4, 0.3, 0.4], 'A', { turn: [0, 0, 90], both: true }),
      ],
    });
    const tower = (x, z, r, h, roof) => [
      cyl([x, h / 2, z], [r, h, r], '#fff0f6', BOTH),
      cyl([x, h, z], [r * 1.18, 0.5, r * 1.18], '#ffd9e8', BOTH),
      cone([x, h + 0.25 + r * 0.75, z], [r * 1.3, r * 1.5, r * 1.3], roof, BOTH),
      box([x, h * 0.68, z - r / 2], [0.5, 1, 0.2], '#8fb6e8', BOTH),
      box([x, h * 0.68, z + r / 2], [0.5, 1, 0.2], '#8fb6e8', BOTH),
    ];
    game.model('palace', {
      size: [16, 14, 7],
      parts: [
        box([0, 2.4, 0], [11, 4.8, 4.6], '#fff5ea'),
        ...Array.from({ length: 6 }, (_, i) => box([i * 2 - 5, 5.05, 2.1], [1, 0.6, 0.5], '#ffe3ef')),
        box([0, 5.4, -0.4], [5, 5, 3.4], '#fff0f6'),
        box([0, 8, -0.4], [5.4, 0.4, 3.8], '#ffd9e8'),
        cone([0, 9.9, -0.4], [4.6, 3.6, 4.6], LILAC),
        ...tower(6, 0.4, 3, 6.6, PINK),
        ...tower(3, -1, 1.9, 8.6, BLUE),
        // The door, with a round top.
        box([0, 1.1, 2.33], [2.2, 2.2, 0.16], '#b98560'),
        cyl([0, 2.2, 2.33], [2.2, 0.16, 2.2], '#b98560', { turn: [90, 0, 0] }),
        box([0, 1.6, 2.42], [0.08, 3.2, 0.06], '#8f6244'),
        ball([0.24, 1.2, 2.46], [0.16, 0.16, 0.12], YELLOW, BOTH),
        box([3.3, 2.6, 2.32], [0.8, 1.3, 0.12], '#8fb6e8', BOTH),
        cyl([0, 6.2, 1.32], [1.5, 0.12, 1.5], '#8fb6e8', { turn: [90, 0, 0] }),
      ],
    });
    game.model('oldtree', {
      size: [11, 10.5, 11],
      parts: [
        cyl([0, 2.2, 0], [1.7, 4.4, 1.7], '#a8795a'),
        cone([0, 0.7, 0], [3.4, 1.8, 3.4], '#a8795a'),
        cyl([1.2, 4.4, 0], [0.7, 3, 0.7], '#a8795a', { turn: [0, 0, -45], both: true }),
        ball([0, 7.4, 0], [6.6, 5.4, 6.6], '#7cc98a'),
        ...V.ring(2.9, 6).map(([x, , z], i) => ball([x, 5.9 + (i % 2) * 0.7, z], [4.4, 3.8, 4.4], i % 2 ? '#8fd694' : '#74c284')),
      ],
    });
    game.model('blossom', {
      size: [11, 10.5, 11],
      parts: Array.from({ length: 40 }, (_, i) => {
        // Spread evenly over the crown.
        const up = 1 - (i + 0.5) / 34;
        const r = Math.sqrt(Math.max(0, 1 - up * up));
        const [s, k] = [Math.sin(i * 2.4) * r, Math.cos(i * 2.4) * r];
        return ball([s * 4.7, 6.7 + up * 3.3, k * 4.7], [0.62, 0.62, 0.62], i % 3 ? '#ffa9cd' : '#ffffff');
      }),
    });
    game.model('mill', {
      size: [5, 9.4, 5],
      parts: [
        cyl([0, 0.4, 0], [5, 0.8, 5], '#d8cfe0'),
        cyl([0, 2.2, 0], [4.2, 2.8, 4.2], '#fff3e4'),
        cyl([0, 4.6, 0], [3.7, 2.2, 3.7], '#fff3e4'),
        cyl([0, 6.4, 0], [3.2, 1.6, 3.2], '#fff3e4'),
        cone([0, 8.3, 0], [4, 2.2, 4], '#ff9d8a'),
        box([0, 1.6, 2.06], [1.1, 1.9, 0.2], '#b98560'),
        box([0, 4.4, 1.86], [0.8, 0.9, 0.14], '#8fb6e8'),
        cyl([0, 6.5, 1.9], [0.4, 1, 0.4], '#a8795a', { turn: [90, 0, 0] }),
      ],
    });
    game.model('sails', {
      size: [8.4, 0.3, 8.4],
      parts: [
        cyl([0, 0.15, 0], [0.8, 0.3, 0.8], '#a8795a'),
        ...[0, 90, 180, 270].flatMap((a) => {
          const [x, , z] = V.dir(a);
          return [
            box([x * 2.1, 0.1, z * 2.1], [0.16, 0.12, 4.2], '#a8795a', { turn: [0, a, 0] }),
            box([x * 2.7 - z * 0.5, 0.14, z * 2.7 + x * 0.5], [0.9, 0.06, 2.8], a % 180 ? PINK : YELLOW, { turn: [0, a, 0] }),
          ];
        }),
      ],
    });
    game.model('bowl', {
      size: [6, 3.6, 6],
      parts: [
        cyl([0, 0.3, 0], [6, 0.6, 6], '#f1e6f7'),
        cyl([0, 0.57, 0], [5.3, 0.12, 5.3], '#7ecbf0'),
        cyl([0, 1.2, 0], [0.8, 1.6, 0.8], '#f1e6f7'),
        cyl([0, 2.1, 0], [3, 0.3, 3], '#f1e6f7'),
        cyl([0, 2.24, 0], [2.6, 0.1, 2.6], '#7ecbf0'),
        cyl([0, 2.7, 0], [0.45, 1, 0.45], '#f1e6f7'),
        ball([0, 3.3, 0], [0.7, 0.7, 0.7], YELLOW),
      ],
    });
  },

  /** The path through all gates and the brook to the pond. Returns where no flower grows. */
  ways(game: Game) {
    const lay = (points, wide, color, y) => {
      const at = points.map((p) => V.add(p, [0, y, 0]));
      at.forEach((p, i) => {
        game.spawn({ shape: 'cyl', pos: p, size: [wide, 0.04, wide], color });
        if (i) game.spawn({ pos: V.lerp(at[i - 1], p, 0.5), turn: V.turn(at[i - 1], p), size: [wide, 0.04, V.flat(at[i - 1], p)], color });
      });
      return at.flatMap((p, i) => [p, ...(i ? [V.lerp(at[i - 1], p, 0.5)] : [])]).map((p) => ({ at: p, radius: wide / 2 + 0.15 }));
    };
    const loop = Array.from({ length: 31 }, (_, i) => V.curve(LOOP, i / 5));
    const brook = Array.from({ length: 22 }, (_, i) => V.curve(BROOK, i / 3, false));
    return [...lay(loop, 3.4, '#f3dcb0', 0.005), ...lay(brook, 3.6, '#e9dcc4', 0.012), ...lay(brook, 2.8, '#7ecbf0', 0.02)];
  },

  wonders(game: Game) {
    const { state } = game;
    const { castle, tree, mill, pond, fountain } = WONDERS;
    const body = (at, size, shape: ThingOptions['shape'] = 'none') => game.spawn({ shape, pos: at, size, solid: true });
    // One hides in the other: an invisible body as round as the model.
    const post = (at, wide, high) => game.spawn({ model: 'post', pos: at, size: [wide, high, wide] });
    game.model('post', { solid: 'cyl', size: [1, 1, 1], parts: [cyl([0, 0.5, 0], [0.5, 0.5, 0.5], '#fff0f6')] });
    game.spawn({ model: 'palace', pos: castle.at });
    body(castle.at, [11, 9, 4.6]);
    for (const k of [-1, 1]) post(V.add(castle.at, [k * 6, 0, 0.4]), 3, 6.6);
    state.flags = [-6, -3, 0, 3, 6].map((x, i) => {
      const top = [9.1, 10.3, 11.6, 10.3, 9.1][i];
      return game.spawn({
        model: 'flag',
        pos: V.add(castle.at, [x, top, x % 6 ? -1 : x ? 0.4 : -0.4]),
        size: [1.5, 2.2, 0.15],
        color: [PINK, YELLOW, LILAC, MINT, BLUE][i],
        hidden: true,
        solid: false,
      });
    });
    game.spawn({ model: 'oldtree', pos: tree.at });
    post(tree.at, 2, 4);
    state.blossom = game.spawn({ model: 'blossom', pos: tree.at, hidden: true });
    game.spawn({ model: 'mill', pos: mill.at, turn: -35 });
    post(mill.at, 4.8, 7);
    state.sails = game.spawn({ model: 'sails', pos: V.add(V.go(mill.at, 145, 2.3), [0, 6.5, 0]), turn: -35, tilt: [90, 0, 0] });
    game.spawn({ shape: 'cyl', pos: pond.at, size: [14.6, 0.05, 14.6], color: '#e9dcc4' });
    game.spawn({ shape: 'cyl', pos: V.add(pond.at, [0, 0.03, 0]), size: [13.6, 0.05, 13.6], color: '#7ecbf0' });
    state.ducks = [0, 1, 2, 3].map((i) =>
      game.spawn({
        model: 'duck',
        pos: V.add(pond.at, V.circle(4.4, i * 0.55, 8, 0.02)),
        size: V.scale([1.5, 1.5, 1.5], i ? 0.6 : 1),
        color: i ? YELLOW : '#ffffff',
        turn: 180,
        solid: false,
      }),
    );
    game.spawn({ model: 'bowl', pos: fountain.at });
    post(fountain.at, 6, 0.62);
    post(V.add(fountain.at, [0, 0.6, 0]), 3, 2.6);
    return Object.values(WONDERS).flatMap(({ at, room }) =>
      at === castle.at ? [-6, -2, 2, 6].map((x) => ({ at: V.add(at, [x, 0, 0]), radius: 3.4 })) : { at, radius: room },
    );
  },

  /** A rainbow over a hedge. */
  gate(game: Game, at, turn) {
    const things = BANDS.map((color, i) => {
      const r = 5.4 * 0.936 ** i;
      return game.spawn({ model: 'rainbow', pos: at, turn, size: [r * 2, r * 1.6, 0.36], color });
    });
    const side = V.dir(turn - 90);
    for (const k of [-1, 1]) things.push(game.spawn({ shape: 'none', pos: V.go(at, side, k * 4.55), turn, size: [1.7, 3.6, 0.4], solid: true }));
    things.push(game.spawn({ model: 'hedge', pos: at, turn }));
    game.state.gates.push({ at, dir: V.dir(turn), side, turn, things });
  },

  around(game: Game, bare) {
    const corner = (x, z) => [(x * W) / 2, 0, (z * D) / 2];
    for (const [a, b] of [
      [corner(-1, -1), corner(1, -1)],
      [corner(1, -1), corner(1, 1)],
      [corner(1, 1), corner(-1, 1)],
      [corner(-1, 1), corner(-1, -1)],
    ])
      game.fence(a, b);
    const inside = (p) => Math.abs(p[0]) < W / 2 - 4 && Math.abs(p[2]) < D / 2 - 4;
    const start = { at: [0, 0, 28], radius: 15 };
    const gates = LOOP.map((at) => ({ at, radius: 8 }));
    // A few trees to ride around, and more behind the fence.
    game.state.trees = [];
    for (let i = 0; i < 11; i++) {
      const at = game.freePlace({
        size: [W - 10, D - 10],
        gap: 2.5,
        avoid: [...bare, ...gates, start, ...game.state.trees.map((t) => ({ at: t.pos, radius: 8 }))],
        tries: 60,
      });
      if (at)
        game.state.trees.push(game.spawn({ model: 'tree', pos: at, turn: rand(360), color: pick(['#8fd694', '#ffb7d2', '#a5dba0', '#ffd58c']), solid: true }));
    }
    for (const t of game.state.trees) bare.push({ at: t.pos, radius: 0.8 });
    for (let i = 0; i < 70; i++) {
      const p = [rand(-68, 68), 0, rand(-58, 56)];
      if (inside(p) || (Math.abs(p[0]) < W / 2 + 3 && Math.abs(p[2]) < D / 2 + 3) || (p[2] < -34 && Math.abs(p[0]) < 20)) continue;
      game.spawn({
        model: pick(['tree', 'pine', 'tree', 'bush']),
        pos: p,
        turn: rand(360),
        color: pick(['#8fd694', '#7cc98a', '#ffb7d2', '#c9b3f2']),
        solid: false,
      });
    }
    // Hills all around, and mountains with snow far behind the castle.
    for (let i = 0; i < 22; i++) {
      const w = rand(40, 64);
      game.spawn({
        shape: 'sphere',
        pos: V.circle(rand(112, 128), i, 22, -w * 0.2),
        size: [w, w * 0.55, w],
        color: ['#a9dd92', '#bfe6a3', '#cdb9f0', '#ffc9dc'][i % 4],
      });
    }
    [-62, -24, 20, 58].forEach((x, i) => {
      const h = [38, 50, 44, 36][i];
      game.spawn({ shape: 'cone', pos: [x, -4, -138], size: [h * 1.3, h, h * 1.3], color: '#b9b4e6' });
      game.spawn({ shape: 'cone', pos: [x, h * 0.66 - 4, -138], size: [h * 0.46, h * 0.36, h * 0.46], color: '#ffffff' });
    });
  },

  // --- The ride ---

  start(game) {
    game.banner('Bring the colours back!', { sub: 'Just gallop', color: PINK, secs: 3 });
    const n = { None: 0, 'As many as fit': 1, 'One more': 2 }[game.settings.clouds];
    for (let i = 0; n && i < n + Math.floor((game.players.length - 1) / 3); i++) game.after(20 + i * 10, () => this.cloud(game));
    for (let i = 0; i < 2 + Math.ceil(game.players.length / 3); i++) game.after(i * 0.4, () => this.light(game, i ? null : [0, 0, 7]));
  },

  tick(game, dt) {
    const s = game.state;
    if (s.over) return this.dance(game);
    for (const p of game.players) this.ride(game, p, dt);
    for (const c of s.clouds) this.drift(game, c, dt);
    for (const l of s.lights) {
      const p = game.players.find((p) => V.flat(p, l.at) < 2.8);
      if (p) this.shine(game, p, l);
    }
    s.lights = s.lights.filter((l) => !l.done);
    for (const m of s.moves) m(dt);
    if (s.next > game.time) return;
    s.next = game.time + 0.12;
    // One of them at a time.
    const names = Object.keys(WONDERS);
    const name = names[(s.turn = (s.turn + 1) % names.length)];
    const w = WONDERS[name];
    if (!s.awake[name] && s.grey.share(w.at, w.room + 4.5) > 0.78) this.wake(game, name, w);
    const share = s.grey.share();
    // The music grows with the colours.
    const energy = 0.2 + Math.round(share * 8) / 10;
    if (energy !== s.energy) game.music({ style: 'waltz', tempo: 112 + share * 24, energy: (s.energy = energy) });
    // In the end the sun goes down.
    const late = Math.ceil((48 - game.timeLeft) / 12);
    if (late > s.evening) {
      s.evening = late;
      const top = ['#7fb0ee', '#8f9fe6', '#9a8cd8', '#8f7cc8'][late - 1];
      const bottom = ['#ffdcd6', '#ffcdb4', '#ffbe9c', '#ffae90'][late - 1];
      if (top)
        game.world({
          sky: { top, bottom },
          fog: { color: bottom },
          sun: { color: ['#ffe3bd', '#ffd3a0', '#ffc48a', '#ffb478'][late - 1], dir: [0.5 + late * 0.12, 0.75 - late * 0.12, 0.45] },
        });
    }
    if (share > FULL) this.feast(game, true);
  },
  onTimeUp(game) {
    this.feast(game, false);
  },

  ride(game: Game, p: Player, dt: number) {
    const d = p.data;
    const s = game.state;
    // The gallop grows as long as nothing is in the way.
    const top = 9 * p.speed;
    if (d.pace > top * 0.6 && p.pace < d.pace * 0.45) this.bump(game, p);
    d.pace = p.pace;
    d.run = clamp(d.run + (p.pace > top * 0.7 ? dt / 11 : p.pace < 2 ? -dt / 6 : 0), 0, 1);
    p.speed = (p.isBot ? 0.88 : 1) * (1 + d.run * 0.38) * (p.wait('sweet') ? 1.2 : 1);
    const long = 2 + Math.round(d.run * 9);
    if (long !== d.long) d.paper.ribbon = { long: (d.long = long), wide: 0.36 };
    if (d.run === 1 && !d.full) {
      p.tip('Full gallop!');
      p.sound('powerup');
    }
    d.full = d.run > 0.95;
    if (d.full && p.onGround && p.ready('spark', 0.25)) game.fx('sparks', V.go(p, p.turn, -1), { color: d.blanket, size: 0.8 });
    if (V.flat(p, d.last) > 0.9 && p.onGround) {
      const [x, , z] = p.pos;
      if (this.wet(p.pos) && p.ready('wet', 0.3)) game.fx('splash', [x, 0.1, z], { color: '#9fdcf5', size: 0.6, sound: 'splash', volume: 0.15 });
      d.last = p.pos;
      this.paint(game, p, p.pos, 1.5 + d.run);
    }
    for (const g of s.gates) this.hurdle(game, p, g);
    for (const w of s.sweets) if (!w.eaten && w.down < game.time && V.flat(p, w.thing) < 1.7 && p.pos[1] < 1.6) this.eat(game, p, w);
  },
  /** Colours a place, and it counts for whoever did it. */
  paint(game: Game, p: Player, at, r) {
    const d = p.data;
    d.area += game.state.grey.paint(at, r * game.state.wide) / 10;
    const n = Math.floor(d.area);
    d.area -= n;
    if (n) p.score += n;
  },
  splash(game: Game, p: Player, at, r, color = p.data.blanket) {
    this.paint(game, p, at, r);
    const at2 = V.at(at, 0.1);
    game.fx('ring', at2, { color, size: r * game.state.wide });
    game.fx('paint', at2, { color, size: 1 + r / 8 });
  },
  wet: (at) =>
    V.flat(at, WONDERS.pond.at) < 6.6 || BROOK.some((_, i) => i && [0, 0.25, 0.5, 0.75].some((k) => V.flat(at, V.lerp(BROOK[i - 1], BROOK[i], k)) < 1.9)),
  bump(game: Game, p: Player) {
    const d = p.data;
    d.run *= 0.5;
    if (!p.ready('bump', 1)) return;
    game.sound('neigh', p, { volume: 0.4 });
    game.fx('dust', p, { color: '#fff3e0' });
  },

  /** A hedge under a rainbow. Whoever forgets to jump is helped over it, but only a jump of one's own counts for the chain. */
  hurdle(game: Game, p: Player, g) {
    if (Math.abs(p.pos[0] - g.at[0]) > 10 || Math.abs(p.pos[2] - g.at[2]) > 10) return void (g[p.id] = undefined);
    const d = p.data;
    const off = V.sub(p.pos, g.at);
    const far = V.dot(off, g.dir);
    const was = g[p.id] ?? far;
    g[p.id] = far;
    if (Math.abs(V.dot(off, g.side)) > 3.7 || Math.abs(far) > 9) return;
    const pace = V.dot(p.vel, g.dir) * -Math.sign(far);
    if (p.onGround && pace > 0.5) {
      if (d.eager === undefined) d.eager = chance(0.4) ? rand(0.3, 0.5) : 0;
      if (p.isBot && d.eager && Math.abs(far) < pace * d.eager + 0.6) p.press('jump');
      else if (Math.abs(far) < pace * 0.17 + 0.9) {
        d.helped = game.time;
        d.helps = (d.helps ?? 0) + 1;
        if (d.helps === 2 && !d.jumps) p.tip('Jump yourself for more colour!');
        p.push(V.add([0, 7, 0], V.scale(g.dir, -Math.sign(far) * Math.max(0, 6 - pace))));
      }
    }
    if (Math.sign(far) === Math.sign(was) || Math.abs(was) > 4) return;
    d.eager = undefined;
    // Twice over the same one is no trick.
    const own = game.time - (d.helped ?? -9) > 1 && p.pos[1] > HEDGE * 0.6;
    if (own) {
      d.row = game.time - d.jumped < CHAIN && d.gate !== g ? Math.min(7, d.row + 1) : 1;
      d.jumped = game.time;
      d.gate = g;
      d.jumps++;
      d.best = Math.max(d.best, d.row);
      p.score += d.row;
      d.run = Math.min(1, d.run + 0.12);
    }
    const k = own ? d.row : 0;
    this.splash(game, p, g.at, 4 + k * 0.6);
    game.fx('confetti', V.add(g.at, [0, 7.4, 0]), { size: 0.6 + k * 0.1 });
    const note = NOTES[Math.max(0, k - 1)];
    const tones: Tone[] = [{ from: note, secs: 0.12, type: 'triangle', volume: 0.4 }];
    if (own) tones.push({ from: note * 1.5, secs: 0.22, type: 'triangle', volume: 0.35 });
    game.synth(tones, p);
    if (k > 1 && k !== 4 && k !== 7) p.tip(k + ' in a row!');
    if (k !== 4 && k !== 7) return;
    this.star(game, p, k === 7 ? 'is flying!' : 'jumps like a rainbow!');
    this.splash(game, p, g.at, 11);
  },
  /** Everybody reads the name of who did it. */
  star(game: Game, p: Player, text) {
    p.data.stars++;
    game.banner(p.name + ' ' + text, { color: p.data.blanket, secs: 2.6 });
    game.sound('fanfare', null, { volume: 0.6 });
  },

  // --- Lights in the grey: they show the way to where colour is missing ---

  light(game: Game, at) {
    const s = game.state;
    if (s.over || s.lights.length > 5) return;
    let least = 0.6;
    for (let i = 0; !at && i < 14; i++) {
      const to = [rand(-0.45, 0.45) * W, 0, rand(-0.45, 0.45) * D];
      if (!this.free(game, to, 2) || s.lights.some((l) => V.flat(l.at, to) < 12)) continue;
      const share = s.grey.share(to, 6);
      if (share < least) [least, s.spot] = [share, to];
    }
    at ??= least < 0.6 ? s.spot : null;
    if (!at) return void game.after(4, () => this.light(game));
    s.lights.push({
      at,
      things: [
        game.spawn({
          model: 'star',
          pos: V.add(at, [0, 1, 0]),
          size: [1.5, 1.5, 0.4],
          color: '#d9a52e',
          mat: 'glow',
          spin: 0.3,
          bob: 0.3,
          light: { color: '#ffe9a8', power: 5, range: 9 },
        }),
        game.spawn({ shape: 'cyl', pos: at, size: [1.5, 22, 1.5], color: '#fff0b0', mat: 'ghost' }),
        game.spawn({ shape: 'cyl', pos: V.add(at, [0, 0.03, 0]), size: [4.6, 0.04, 4.6], color: '#fff0b0', mat: 'ghost' }),
      ],
    });
  },
  shine(game: Game, p: Player, l) {
    l.done = true;
    for (const t of l.things) t.remove();
    p.score += 3;
    p.sound('coin');
    this.splash(game, p, l.at, 6.5, '#ffe07a');
    game.fx('sparks', V.add(l.at, [0, 1.4, 0]), { color: '#ffe07a', size: 1.6 });
    game.after(3, () => this.light(game));
  },
  /** Nothing stands there. */
  free: (game: Game, at, gap) =>
    Math.abs(at[0]) < W / 2 - 3 &&
    Math.abs(at[2]) < D / 2 - 3 &&
    Object.values(WONDERS).every((w) => V.flat(at, w.at) > (w === WONDERS.pond ? 0 : w.room + gap)) &&
    game.state.trees.every((t) => V.flat(at, t) > gap + 0.6) &&
    game.state.gates.every((g) => V.flat(at, g.at) > gap + 4),

  // --- What wakes up when there is colour around it ---

  wake(game: Game, name, { at, text }) {
    const s = game.state;
    s.awake[name] = true;
    // Of all who are near, whoever had the least to be proud of so far.
    const near = game.players.filter((p) => V.flat(p, at) < 26);
    const p = (near.length ? near : [...game.players]).sort((a, b) => a.data.stars - b.data.stars || +a.isBot - +b.isBot || V.flat(a, at) - V.flat(b, at))[0];
    p.score += 10;
    this.star(game, p, text);
    this.splash(game, p, at, 12);
    for (let i = 0; i < 4; i++) game.after(i * 0.35, () => game.fx('confetti', V.add(at, [rand(-4, 4), 5 + i * 1.5, rand(-2, 3)]), { size: 1.4 }));
    if (name === 'castle') for (const f of s.flags) f.hidden = false;
    if (name === 'mill') s.sails.spin = 0.12;
    if (name === 'fountain')
      game.every(0.5, () => {
        game.fx('splash', V.add(at, [0, 3.4, 0]), { color: pick([PINK, BLUE, YELLOW, MINT]), size: 0.8 });
      });
    if (name === 'tree') {
      s.blossom.hidden = false;
      this.flock(game, 'bird', 5, (i, t) => V.add(at, [Math.cos(t * 0.8 + i * 1.26) * 7.5, 8 + Math.sin(t + i * 2) * 1.2, Math.sin(t * 0.8 + i * 1.26) * 7.5]));
    }
    if (name === 'pond') {
      const all = s.ducks;
      let t = 0;
      s.moves.push((dt) => {
        t += dt;
        all.forEach((duck, i) => {
          const a = -t * 0.35 + (i ? 0.25 + i * 0.22 : 0);
          duck.moveTo(V.add(at, [Math.cos(a) * 4.4, 0.02 + Math.sin(t * 3 + i) * 0.03, Math.sin(a) * 4.4]), dt, -a * 57.3);
        });
      });
    }
  },
  flock(game: Game, model, n, way) {
    const birds = Array.from({ length: n }, (_, i) =>
      game.spawn({ model, pos: way(i, 0), size: [0.7, 0.7, 0.95], color: [PINK, BLUE, YELLOW, LILAC, MINT][i % 5] }),
    );
    let t = 0;
    game.state.moves.push((dt) => {
      t += dt;
      birds.forEach((b, i) => {
        const to = way(i, t);
        b.moveTo(to, dt, V.turn(way(i, t - 0.05), to));
      });
    });
  },

  // --- The grumpy cloud ---

  cloud(game: Game) {
    if (game.state.over) return;
    const thing = game.spawn({ model: 'grumpy', pos: [rand(-20, 20), 16, -46], turn: 180, color: '#9a9fb3' });
    game.state.clouds.push({ thing, at: thing.pos, to: null, until: 0, happy: false, turn: 180 });
    game.sound('thunder', null, { volume: 0.25 });
  },
  drift(game: Game, c, dt: number) {
    const s = game.state;
    const { grey } = s;
    if (c.happy && c.until < game.time && grey.share() < 0.9) {
      c.happy = false;
      c.to = null;
      Object.assign(c.thing, { model: 'grumpy', color: '#9a9fb3' });
    }
    if (!c.happy && (!c.to || V.flat(c.at, c.to) < 1 || c.until < game.time)) {
      // To where there is colour, near somebody who can jump at it, and never over what has woken up.
      const people = game.players.filter((p) => !p.isBot);
      let best = -9;
      for (let i = 0; i < 10; i++) {
        const to = [rand(-0.42, 0.42) * W, 0, rand(-0.42, 0.42) * D];
        if (Object.values(WONDERS).some((w) => V.flat(w.at, to) < w.room + 7)) continue;
        if (s.gates.some((g) => V.flat(g.at, to) < 8.5)) continue;
        const worth = grey.share(to, 5) * 2 - V.flat(to, c.at) / 40 - (people.length ? Math.min(...people.map((p) => V.flat(p, to))) / 30 : 0);
        if (worth > best) [best, c.to] = [worth, to];
      }
      c.until = game.time + 14;
    }
    let to = c.to ?? c.at;
    for (const w of Object.values(WONDERS)) to = V.flat(c.at, w.at) < w.room + 6 ? V.go(c.at, V.sub(c.at, w.at), 1) : to;
    const gap = V.flat(c.at, to);
    const up = c.happy ? 10 : 3.7;
    const step = c.happy ? 0 : Math.min(gap, (1.7 + game.players.length * 0.12) * dt);
    if (gap > 0.1) c.turn += clamp(V.bend(c.turn, V.turn(c.at, to)), -50 * dt, 50 * dt);
    let next = gap > 0.1 ? V.lerp(c.at, to, step / gap) : c.at;
    // Around the rainbows, not through them.
    for (const g of s.gates) if (V.flat(next, g.at) < 7.5) next = V.go(next, V.sub(next, g.at), Math.min(7.5 - V.flat(next, g.at), 4 * dt));
    c.at = V.at(next, c.at[1] + clamp(up - c.at[1], -4 * dt, 2.4 * dt));
    c.thing.moveTo(c.at, dt, c.happy ? c.turn + Math.sin(game.time * 14) * 7 : c.turn);
    if (c.happy || c.at[1] > 4.6) return;
    const under = V.at(c.at);
    c.drops = (c.drops ?? 0) + 1;
    for (let i = c.drops % 2; i < 2; i++) {
      const a = V.add(under, [rand(-2.3, 2.3), c.at[1] + 0.4, rand(-1.4, 1.4)]);
      game.fx('tracer', a, { to: [a[0] - 0.2, 0, a[2]], color: '#7fa6d6' });
    }
    if (c.drops % 8 === 0) grey.wash(under, 3.4);
    const near = game.players.filter((p) => V.flat(p, c.at) < 4);
    const p = near.find((p) => !p.onGround && p.pos[1] > 0.5 && !(p.isBot && c.met === undefined));
    if (p) return this.tickle(game, p, c);
    for (const p of near) if (!p.data.laughs && p.ready('hint', 8)) p.tip('Jump, and tickle it!');
  },
  tickle(game: Game, p: Player, c) {
    const s = game.state;
    Object.assign(c, { happy: true, until: game.time + 13, met: undefined });
    Object.assign(c.thing, { model: 'giggly', color: '#fff3fa' });
    p.data.laughs++;
    p.score += 8;
    this.star(game, p, 'made the cloud laugh!');
    const under = V.at(c.at);
    this.splash(game, p, under, 8.5);
    game.synth(
      [0, 0.13, 0.26, 0.45, 0.58, 0.71].map((at, i) => ({ at, from: 620 + (i % 3) * 90, to: 860 + (i % 3) * 90, secs: 0.1, type: 'triangle', volume: 0.35 })),
      c.at,
    );
    // It rains sweets.
    for (let i = 0; i < 9; i++) {
      const to = V.add(under, V.circle(rand(1.5, 6), i, 9, 0.05));
      if (!this.free(game, to, 0.5)) continue;
      const thing = game.spawn({
        model: 'sweet',
        pos: V.add(c.at, [rand(-1.5, 1.5), 0, rand(-1, 1)]),
        turn: rand(360),
        color: pick([PINK, BLUE, YELLOW, MINT, LILAC]),
      });
      thing.moveTo(to, 0.7 + i * 0.07);
      s.sweets.push({ thing, down: game.time + 0.7 + i * 0.07 });
      game.after(14, () => thing.remove());
    }
    s.sweets = s.sweets.filter((w) => w.thing.exists && !w.eaten);
  },
  eat(game: Game, p: Player, w) {
    w.eaten = true;
    p.score += 1;
    p.effect('sweet', 2.5);
    p.data.run = Math.min(1, p.data.run + 0.15);
    p.sound('pop');
    game.fx('hearts', w.thing, { size: 0.7 });
    w.thing.remove();
  },

  // --- The feast: everybody in front of the castle, and a rainbow over the land ---

  feast(game: Game, all) {
    const s = game.state;
    if (s.over) return;
    s.over = true;
    const left = game.timeLeft ?? 0;
    const share = s.grey.share();
    game.setTimer(null);
    for (const c of s.clouds) Object.assign(c.thing, { model: 'giggly', color: '#fff3fa' }).moveTo([c === s.clouds[0] ? -17 : 17, 9, -30], 1.5, 180);
    for (const l of s.lights) for (const t of l.things) t.remove();
    for (const w of s.sweets) w.thing.remove();
    for (const g of s.gates) if (Math.abs(g.at[0]) < 14) for (const t of g.things) t.remove();
    for (const t of s.trees) if (Math.abs(t.pos[0]) < 18 && t.pos[2] < 6 && t.pos[2] > -26) t.remove();
    for (const f of s.flags) f.hidden = false;
    s.blossom.hidden = false;
    s.grey.paint([0, 0, 0], 90);
    BANDS.forEach((color, i) => {
      const r = 34 * 0.936 ** i;
      game.spawn({ model: 'rainbow', pos: [0, -r - 1, -46], size: [r * 2, r, 0.6], color }).moveTo([0, -3, -46], 3 + i * 0.12);
    });
    const n = game.players.length;
    // The best of them in the middle would be a race. They stand as they started.
    game.players.forEach((p, i) => {
      const x = (i - (n - 1) / 2) * Math.min(3.3, 17 / n);
      p.teleport([x, 0.05, -18 + Math.abs(x) * 0.16], 180);
      p.frozen = true;
      p.camera({ at: [0, 4.4, 1.5], to: [0, 5.4, -24], fov: 54 });
      p.data.paper.ribbon = null;
    });
    const stars = !all ? 1 : left > 45 ? 3 : 2;
    game.banner(all ? 'All the colours are back!' : 'What a colourful evening!', { sub: '★'.repeat(stars) + '☆'.repeat(3 - stars), color: PINK, secs: 4 });
    game.sound('fanfare');
    game.music({ style: 'waltz', tempo: 138, energy: 1 });
    game.every(0.45, () => game.fx('confetti', [rand(-14, 14), rand(6, 12), rand(-24, -17)], { size: 1.5 }));
    const best = (key) => Math.max(1, ...game.players.map((p) => p.data[key]));
    const most = { laughs: best('laughs'), best: best('best'), stars: best('stars') };
    game.after(4.2, () => {
      for (const p of game.players) {
        const d = p.data;
        const [title, sub] =
          d.laughs === most.laughs
            ? ['Cloud tickler!', d.laughs + (d.laughs > 1 ? ' clouds' : ' cloud') + ' laughed']
            : d.best === most.best && d.best > 1
              ? ['Rainbow jumper!', d.best + ' jumps in a row']
              : d.stars === most.stars
                ? ['Star of the land!', 'Something woke up for you']
                : ['Painter of the meadows!', 'Look at all these flowers'];
        p.banner(title, { sub, color: d.blanket, secs: 4 });
      }
    });
    game.after(7.6, () =>
      game.end({ winners: game.players, reason: all ? 'Every colour is back ' + '★'.repeat(stars) : Math.round(share * 100) + ' % of the colours are back ★' }),
    );
  },
  /** One after the other hops, over and over. */
  dance(game: Game) {
    const i = Math.floor(game.time / 0.22) % (game.players.length + 2);
    const p = game.players[i];
    if (p && p.onGround && game.state.hops !== i) p.push([0, 5.5, 0]);
    game.state.hops = i;
    for (const m of game.state.moves) m(1 / 30);
  },

  hud(game, p) {
    const s = game.state;
    if (s.over || !s.grey) return { crosshair: false };
    return {
      objective: 'Gallop over what is grey, together, before the sun goes down',
      crosshair: false,
      bars: [{ label: 'Colours', value: Math.round(Math.min(1, s.grey.share() / FULL) * 100), max: 100, color: '#ff8fbd' }],
    };
  },

  // --- Bots ---

  bot(game, bot) {
    const d = bot.data;
    const s = game.state;
    if (s.over) return bot.stop();
    if (d.way?.length && (V.flat(bot, d.way[0]) < 2.4 || d.late < game.time)) {
      d.way.shift();
      d.late = game.time + 7;
    }
    if (!d.way?.length) {
      d.way = this.plan(game, bot);
      d.late = game.time + 7;
    }
    if (d.way.length) bot.goTo(d.way[0], { near: 1 });
  },
  plan(game: Game, bot: Player) {
    const s = game.state;
    // A cloud that nobody has laughed at for long: after a while they do it themselves.
    const c = s.clouds.find((c) => !c.happy && c.at[1] < 5 && c.until && game.time - (c.met ??= game.time) > 9);
    if (c && V.flat(bot, c.at) < 24) {
      game.after(V.flat(bot, c.at) / 9, () => V.flat(bot, c.at) < 6 && bot.press('jump'));
      return [V.at(c.at)];
    }
    if (chance(0.3)) {
      const l = bot.nearest(s.lights.map((l) => l.things[2]));
      if (l && this.clear(game, bot.pos, l.pos)) return [l.pos];
    }
    if (chance(0.35)) {
      const g = pick(s.gates);
      const k = Math.sign(V.dot(V.sub(bot.pos, g.at), g.dir)) || 1;
      const from = V.go(g.at, g.dir, k * 8);
      if (V.flat(bot, g.at) < 30 && this.clear(game, bot.pos, from)) return [from, V.go(g.at, g.dir, -k * 7)];
    }
    let [best, least] = [null, 9];
    for (let i = 0; i < 8; i++) {
      const to = V.add(bot.pos, V.circle(rand(8, 26), rand(1), 1));
      if (!this.clear(game, bot.pos, to)) continue;
      const worth = s.grey.share(to, 4) + rand(0.35);
      if (worth < least) [least, best] = [worth, to];
    }
    return [best ?? [rand(-10, 10), 0, rand(0, 8)]];
  },
  /** Nothing stands between two places, and the second one is free. */
  clear(game: Game, from, to) {
    if (!this.free(game, to, 1.6)) return false;
    const n = Math.ceil(V.flat(from, to) / 3);
    for (let i = 1; i < n; i++) {
      const at = V.lerp(from, to, i / n);
      if (Object.values(WONDERS).some((w) => w !== WONDERS.pond && V.flat(at, w.at) < w.room)) return false;
      if (
        game.state.trees.some((t) => V.flat(at, t) < 2) ||
        game.state.gates.some((g) => Math.abs(V.dot(V.sub(at, g.at), g.dir)) < 1.6 && Math.abs(Math.abs(V.dot(V.sub(at, g.at), g.side)) - 4.4) < 1.6)
      )
        return false;
    }
    return true;
  },
});
