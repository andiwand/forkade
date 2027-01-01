// Bun Fight: two bakeries, one street. The buns march by themselves, the bakers clear the way for them.
const WALK = 5.2;
const LANE = 4.2; // half of its width
const OVEN = [0, 0, -10.5];
const RING = 3.3;
const READY = 11; // seconds to read, and then to choose what one is
const BELLS = [25, 70, 115, 160]; // when everybody gets a card
const RUSH = 0.5; // from this part of the time on, everything is bigger
/** Every third hit in a row is a big one: a slam, three blobs at once, one that heals a friend, a thrust. After so many seconds the row is over. */
const PAUSE = 0.9;
const BIG = 1.7;
/** far: how far a move reaches. wide: as in facing. most: how many it hits. */
const ROLES = {
  pin: {
    ...{ name: 'Rolling Pin', what: 'Tough. Rolls them over', hp: 175, speed: 0.98, scale: 1.12, hat: 'chef' },
    main: { label: 'Bonk', every: 0.65, far: 2.4, wide: 0.2, most: 4, hurt: 9.5 },
    one: { label: 'Roll', every: 7 },
    two: { label: 'Puff up', every: 12 },
  },
  bag: {
    ...{ name: 'Piping Bag', what: 'Shoots far, but is soft', hp: 95, speed: 1, scale: 1, hat: 'beanie' },
    main: { label: 'Squirt', every: 0.7, far: 8.5, wide: 0.84, most: 1, hurt: 9.5, shot: 'cream' },
    one: { label: 'Big blob', every: 7 },
    two: { label: 'Hop back', every: 9 },
  },
  shaker: {
    ...{ name: 'Sugar Shaker', what: 'Makes friends well and fast', hp: 120, speed: 1, scale: 1, hat: 'party' },
    main: { label: 'Sprinkle', every: 0.65, far: 6.5, wide: 0.82, most: 1, hurt: 8, shot: 'sugar' },
    one: { label: 'Heal', every: 8 },
    two: { label: 'Sugar rush', every: 13 },
  },
  whisk: {
    ...{ name: 'Whisk', what: 'Quick. In and out again', hp: 130, speed: 1.12, scale: 0.94, hat: 'propeller' },
    main: { label: 'Whip', every: 0.42, far: 2.2, wide: 0.3, most: 2, hurt: 7.5 },
    one: { label: 'Dash', every: 5.5 },
    two: { label: 'Whirl', every: 9 },
  },
};
const NAMES = Object.keys(ROLES);
/** One of two at each bell. d: the notes of the player. */
const CARDS = [
  ['Hit harder', (p, d) => (d.power *= 1.22)],
  ['Walk faster', (p, d) => (d.quick *= 1.12)],
  ['More health', (p) => ((p.maxHp += 35), (p.hp += 35))],
  ['Faster specials', (p, d) => (d.haste *= 0.72)],
  ['Reach farther', (p, d) => (d.reach *= 1.18)],
  ['Hits heal you', (p, d) => (d.sip = 0.22)],
  ['Thicker apron', (p, d) => (d.crust = 0.5)],
  ['One more bun', (p, d, s) => s.extra[d.side]++],
];
/** r: how wide it is, from the middle. see: how far it notices somebody. */
const MOBS = {
  bun: { hp: 32, speed: 2.7, hurt: 5, every: 1, r: 0.42, see: 4.5 },
  loaf: { hp: 95, speed: 2.3, hurt: 11, every: 1.3, r: 0.65, see: 4.5 },
  ginger: { hp: 260, speed: 2.2, hurt: 26, every: 1.5, r: 1, see: 3.5 },
};
const POSTS = {
  cupcake: { hp: 330, hurt: 15, every: 1, far: 6.8, r: 1.35 },
  bakery: { hp: 400, hurt: 11, every: 0.9, far: 7.5, r: 2.9 },
};
/** Where they stand, seen from the own side: the enemy is ahead at more than 0. */
const PLACES = [
  ['cupcake', -10.5],
  ['cupcake', -20.5],
  ['bakery', -32],
];

const { ball, cyl, cone, box, ring } = PART;
const [EYE, LEG, ARM] = ['eye', 'leg', 'arm'].map((limb) => ({ both: true, limb }) as const);
const GLOW = { mat: 'glow' };
const eyes = (x, y, z, k) => [
  ball([x, y, z], [0.24 * k, 0.28 * k, 0.12 * k], '#ffffff', EYE),
  ball([x * 0.92, y - 0.01, z - 0.05 * k], [0.12 * k, 0.15 * k, 0.08 * k], '#3a2a2a', EYE),
];
const feet = (x, k) => ball([x, 0.09 * k, -0.05], [0.24 * k, 0.18 * k, 0.34 * k], '#6b4028', LEG);
const SPRINKLES = ['#ffffff', '#ffe27a', '#b7f0c0'];
/** A is the colour of the team, and B a light one. */
const MODELS = {
  bun: [
    ...[ball([0, 0.42, 0], [0.92, 0.66, 0.9], '#dd9a4b'), ball([0, 0.57, 0.03], [0.84, 0.5, 0.8], 'A')],
    ...V.ring(0.2, 5, 0.79).map((p, i) => ball(p, [0.09, 0.07, 0.09], SPRINKLES[i % 3])),
    ...[...eyes(0.17, 0.46, -0.41, 0.8), feet(0.2, 1), ball([0, 0.27, -0.42], [0.2, 0.08, 0.08], '#5a3422')],
    box([0.18, 0.61, -0.43], [0.24, 0.06, 0.08], '#5a3422', { turn: [0, 0, 20], both: true }),
  ],
  loaf: [
    ...[ball([0, 0.72, 0], [1.2, 1.15, 1.45], '#c98442'), ball([0, 0.95, 0.04], [1.02, 0.86, 1.25], 'A')],
    ...[-0.35, 0, 0.35].map((z) => box([0, 1.36 - z * z * 0.4, z + 0.05], [0.6, 0.08, 0.11], '#fff3d8', { turn: [0, 25, 0] })),
    ...[...eyes(0.25, 0.75, -0.66, 1.15), box([0.25, 0.97, -0.68], [0.32, 0.07, 0.1], '#5a3422', { turn: [0, 0, 20], both: true }), feet(0.32, 1.5)],
  ],
  ginger: [
    ...[ball([0, 2.72, 0], [1.35, 1.3, 0.62], '#b9713a'), ball([0, 1.5, 0], [1.3, 1.7, 0.6], '#b9713a')],
    ball([0.88, 1.75, 0], [1.05, 0.52, 0.5], '#b9713a', { turn: [0, 0, 22], ...ARM }),
    ball([0.4, 0.5, 0], [0.56, 1.2, 0.56], '#b9713a', { turn: [0, 0, 10], ...LEG }),
    ...[2.05, 1.65, 1.25].map((y) => ball([0, y, -0.31], [0.22, 0.22, 0.14], 'A')),
    ...[cyl([0, 2.16, 0], [0.9, 0.2, 0.66], 'A'), cyl([1.14, 1.86, 0], [0.56, 0.12, 0.54], '#fff6e4', { turn: [0, 0, 112], ...ARM })],
    ...[cyl([0.42, 0.34, 0], [0.6, 0.1, 0.6], '#fff6e4', LEG), ball([0, 2.42, -0.3], [0.5, 0.1, 0.1], '#fff6e4'), ...eyes(0.27, 2.82, -0.28, 1.1)],
  ],
  cupcake: [
    ...[cyl([0, 0.1, 0], [2.7, 0.2, 2.7], '#fff6e8'), cyl([0, 0.75, 0], [2, 1.2, 2], 'A')],
    ...V.ring(1, 12, 0.75).map((p) => cyl(p, [0.16, 1.2, 0.16], 'B')),
    ...[ball([0, 1.55, 0], [2.6, 1.1, 2.6], 'B'), ball([0, 2.2, 0], [1.95, 0.95, 1.95], '#fffaf0'), ball([0, 2.8, 0], [1.25, 0.8, 1.25], 'B')],
    ...V.ring(1.08, 9, 1.8).map((p, i) => ball(p, [0.17, 0.13, 0.17], ['#ffd23f', '#ff7fa8', '#7fd6ff'][i % 3])),
    ...[ball([0, 3.38, 0], [0.75, 0.75, 0.75], '#e3263f'), cyl([0.08, 3.8, 0], [0.06, 0.35, 0.06], '#4c8b3a', { turn: [0, 0, -15] })],
  ],
  bakery: [
    ...[box([0, 1.6, 0], [5.4, 3.2, 4.4], '#fff0d6'), box([0, 0.15, 0], [5.8, 0.3, 4.8], '#b98a62'), box([0, 3.5, 0], [3.9, 0.7, 4.3], '#fff0d6')],
    ...[box([0, 4.1, 0], [2.2, 0.7, 4.3], '#fff0d6'), box([1.55, 3.95, 0], [3.8, 0.28, 5.2], 'A', { turn: [0, 0, -34], both: true })],
    ...[box([0, 1.1, -2.22], [1.2, 2.2, 0.12], '#7a4a30'), box([1.8, 1.7, -2.22], [1.2, 1.1, 0.12], '#ffe08a', { mat: 'glow', both: true })],
    ...[-2.4, -1.6, -0.8, 0, 0.8, 1.6, 2.4].map((x, i) => box([x, 2.65, -2.6], [0.8, 0.12, 1.1], i % 2 ? '#ffffff' : 'A', { turn: [-24, 0, 0] })),
    ...[box([1.7, 5, 1.2], [0.7, 1.8, 0.7], '#b5654a'), ball([0, 5.25, -1.4], [1.9, 1.1, 1.3], '#dd9a4b'), ball([0, 5.5, -1.4], [1.6, 0.8, 1.1], 'B')],
  ],
  oven: [
    ...[cyl([0, 0.4, 0], [3.2, 0.8, 3.2], '#e8d6bb'), ball([0, 0.9, 0], [2.9, 2.9, 2.9], '#cf7350'), cyl([0, 2.6, 0.5], [0.6, 1.3, 0.6], '#a9543a')],
    ...[ball([0, 1.05, 1.12], [1.5, 1.3, 0.8], '#5a2f26'), ball([0, 0.95, 1.3], [1.1, 0.8, 0.6], '#ff9a3a', GLOW)],
    ...V.ring(1.3, 9, 0.85).map((p) => ball(p, [0.5, 0.25, 0.5], '#f0b48c')),
  ],
  dome: [
    ball([0, 1.5, 0], [3.3, 5.4, 3.3], '#dff4ff', { mat: 'glass' }),
    ball([0, 4.35, 0], [0.4, 0.4, 0.4], '#ffd23f'),
    cyl([0, 0.12, 0], [3.4, 0.14, 3.4], '#ffd23f'),
  ],
  // A lolly and a gumdrop, for the lawn.
  lolly: [
    cyl([0, 0.9, 0], [0.12, 1.8, 0.12], '#ffffff'),
    cyl([0, 2.2, 0], [1.3, 0.3, 1.3], 'A', { turn: [90, 0, 0] }),
    cyl([0, 2.2, 0], [0.86, 0.34, 0.86], '#ffffff', { turn: [90, 0, 0] }),
    cyl([0, 2.2, 0], [0.44, 0.38, 0.44], 'A', { turn: [90, 0, 0] }),
  ],
  gumdrop: [cyl([0, 0.12, 0], [0.9, 0.24, 0.9], 'A'), ball([0, 0.3, 0], [0.84, 0.95, 0.84], 'A'), ball([-0.14, 0.6, 0.14], [0.2, 0.14, 0.2], '#ffffff')],
  cream: [
    ball([0, 0, 0.1], [0.5, 0.46, 0.46], '#fff3d6'),
    ball([0, 0.04, -0.12], [0.36, 0.34, 0.34], '#fffaf0'),
    cone([0, 0.04, -0.36], [0.24, 0.3, 0.24], '#ffffff', { turn: [-90, 0, 0] }),
  ],
  sugar: [
    [0, 0, -0.25],
    [0.18, 0.08, 0],
    [-0.17, -0.04, 0.04],
    [0.06, -0.12, 0.24],
    [-0.06, 0.14, 0.26],
  ].map((p, i) => cyl(p, [0.09, 0.26, 0.09], ['#ff7fbf', '#ffe27a', '#7fd6ff', '#b7f0c0', '#ffffff'][i], { turn: [90, i * 40, 0], mat: 'glow' })),
  pin: [cyl([0, 0.75, 0], [0.32, 0.95, 0.32], '#e2ae72'), cyl([0, 0.75, 0], [0.13, 1.5, 0.13], '#b5654a')],
  bag: [cone([0, 0.5, 0], [0.55, 0.9, 0.55], '#fff3e0'), ball([0, 0.1, 0], [0.55, 0.3, 0.55], '#ff9ed8'), cyl([0, 0.98, 0], [0.14, 0.2, 0.14], '#c9ced6')],
  shaker: [cyl([0, 0.5, 0], [0.42, 0.7, 0.42], '#ff9ed8'), ball([0, 0.9, 0], [0.46, 0.34, 0.46], '#d5dbe4'), cyl([0, 0.5, 0], [0.45, 0.16, 0.45], '#ffffff')],
  whisk: [cyl([0, 0.3, 0], [0.13, 0.6, 0.13], '#b5654a'), ...[0, 60, 120].map((a) => ring([0, 0.95, 0], [0.5, 0.12, 0.8], '#e8edf5', { turn: [90, 0, a] }))],
};
// So big that one sees from above who holds what.
for (const n of NAMES) MODELS[n] = MODELS[n].map((q) => ({ ...q, at: V.scale(q.at, 1.4), size: V.scale(q.size, 1.4) }));
const light = (c) => mix(c, '#ffffff', 0.55);
/** Which way a side goes, and a place seen from it: ahead, and across. */
const way = (side) => (side ? -1 : 1);
const at = (side, ahead, across = 0) => [ahead * way(side), 0, across];
const ahead = (side, x) => (x.pos ?? x)[0] * way(side);

defineGame({
  name: 'Bun Fight',
  about: 'Two bakeries send their buns down the street. Clear the way for yours, knock over the cupcakes one after the other, and then the bakery behind them!',
  story: `
    You are bakers of two bakeries at the ends of one street, and your buns march to the other side by themselves.
    Aim: knock over the cupcakes of the others, one after the other, and then their bakery.

    1. First everybody chooses a tool: a tough rolling pin, a piping bag that shoots far, a sugar shaker that heals, or a quick whisk.
       What a bot has one can take, what another person has not.
    2. Buns come in waves and fight what they meet. The bakers go with them and clear the way. Every third blow in a row that hits is a big one.
    3. A cupcake throws cherries, at buns first, and also at who hits it from far away. So one goes in behind the buns, and not alone.
    4. A few times a bell rings, and everybody chooses one of two cards that make them better, or their waves larger.
    5. Now and then the old oven on the square is hot. The team that stands around it alone gets a gingerbread giant,
       which goes straight for the cupcakes.
    6. In the second half it is rush hour: more buns, more giants, and everything crumbles faster.

    Tense: fight for the oven, or push on in the street? One hit more, or home to get well?
    The end: a bakery falls in on itself, slowly, and everybody sees it. Or the time is up. Then it counts what still stands, how whole it is, and last the points.
    Who has no health left sits at home, white with flour, and is soon back. Later in the game it takes longer.
    Who has lost more cupcakes gets more buns and a stronger giant.
    Never: damage to a cupcake or a bakery while one in front of it stands. Being hit right after coming back.
  `,
  realm: 'candy',
  costume: 'own',
  rating: 'everyone',
  camera: 'top',
  music: 'bouncy',
  players: { min: 2, max: 8, fill: 8 },
  duration: 285,
  counts: 6,
  modes: ['teams'],
  teams: [
    { name: 'Upper Crust', color: '#ff5470' },
    { name: 'Flour Power', color: '#3f86ff' },
  ],
  use: [bounds({ size: [71, 23], at: [0, 0, -3.5] })],
  settings: { minutes: { type: 'number', label: 'Minutes at most', default: 4.5, min: 3, max: 6, step: 0.5 } },
  controls: [
    { key: 'Click', label: 'Hit: hold it down' },
    { key: 'Space', label: 'Special of your tool' },
    { key: 'Q', label: 'Other: the second special' },
    { key: 'Wheel', label: 'Look at the other card' },
    { key: 'E', label: 'Take the card' },
  ],
  tags: ['teams', 'moba'],

  setup(game) {
    game.models(MODELS, { prefix: 'bun-' });
    const s: any = (game.state = { mobs: [], foes: [[], []], extra: [0, 0], clock: 0, waves: 0, bells: 0, beat: 0, open: false });
    s.long = game.settings.minutes * 60;
    this.town(game);
    s.posts = [0, 1].map((side) => PLACES.map(([kind, u], i) => this.post(game, side, kind, u, i)));
    s.mats = [0, 1].flatMap((side) => NAMES.map((role, i) => this.mat(game, side, role, i)));
    [0, 1].forEach((side) => {
      const deck = shuffle(NAMES);
      game.team(side).forEach((p, i) => {
        const d = Object.assign(p.data, {
          side,
          r: 0.35,
          down: 0,
          chain: 0,
          struck: 0,
          power: 1,
          quick: 1,
          haste: 1,
          reach: 1,
          sip: 0,
          crust: 1,
          hits: new Map(),
          seat: i,
        });
        Object.assign(d, { cards: [], deck: shuffle(CARDS), brave: rand(0.2, 0.42), across: (i - 1.5) * 1.7 });
        this.dress(game, p, deck[i % 4]);
        p.mark();
      });
    });
  },
  spawnPoint: (game, p) => [...at(p.data.side, -27, (p.data.seat - 1.5) * 1.4), way(p.data.side) * -90],

  // --- The street ---
  town(game: Game) {
    game.world({
      ...{ height: 16.5, air: 'none', ground: { color: '#8fd0b0', pattern: 'none' }, move: { speed: WALK, sprint: WALK, jump: 0 } },
      sun: { dir: [-0.35, 0.8, 0.45], intensity: 2.8, color: '#ffedcc' },
      ambient: { sky: '#dff0ff', ground: '#b9a78c', intensity: 1.35 },
    });
    game.patches({ size: [84, 46], at: [0, 0, -4], colors: ['#9fdcbd', '#82c5a4', '#b4e6c4'], count: 34, wide: [5, 11] });
    const flat = (pos, size, color, more?) => game.spawn({ pos, size, color, ...more });
    flat([0, 0, 0], [72, 0.03, LANE * 2 + 0.9], '#b98f68');
    flat([0, 0.01, 0], [72, 0.04, LANE * 2], '#ecd3a8', { pattern: 'tiles' });
    flat([0, 0, -6], [9, 0.05, 6], '#ecd3a8', { pattern: 'tiles' });
    flat([0, 0.02, OVEN[2]], [12.6, 0.045, 12.6], '#b98f68', { shape: 'cyl' });
    flat([0, 0.03, OVEN[2]], [11.8, 0.05, 11.8], '#e3bf92', { shape: 'cyl', pattern: 'tiles' });
    for (const side of [0, 1]) {
      const { color } = game.teams[side];
      flat(V.add(at(side, -28), [0, 0.02, 0]), [11, 0.045, 11], light(color), { shape: 'cyl', pattern: 'tiles' });
      flat(at(side, -27.5, 5.3), [3.6, 0.07, 3.6], '#d9b88c', { shape: 'cyl', pattern: 'planks' });
      // Hedges part the street from the square. One gets through between them.
      for (const u of [-9.5, -20.5, -31.5]) {
        game.block(at(side, u, -5.7), [7.5, 0.5, 1.1], '#a86f4b');
        for (let k = 0.6; k < 7.5; k += 0.9)
          game.spawn({
            model: 'bush',
            pos: V.add(at(side, u - 3.75 + k, -5.7), [0, 0.35, 0]),
            size: [1.2, 0.8, 1.1],
            turn: rand(360),
            color: pick(['#ffb3d3', '#ffc9df', '#ff9fc4']),
          });
      }
      for (const u of [-15.2, -26]) game.spawn({ model: 'streetlamp', pos: at(side, u, -5.6), solid: true });
      [-11, -18.5, -26].forEach((u, i) =>
        game.spawn({ model: 'house', pos: at(side, u, -19 - (i % 2)), turn: 180, solid: false, color: ['#ffd9b8', '#cfe6d8', '#f7c9cf'][i] }),
      );
      game.spawn({ model: 'stall', pos: at(side, -13, -12.6), turn: 180, color });
      game.spawn({ model: 'cart', pos: at(side, -20, -12.8), turn: 200 });
      for (const u of [-8, -14.5, -22.5, -30, -33]) game.spawn({ model: 'tree', pos: at(side, u, -15.6 - rand(0.5)), turn: rand(360), solid: false });
      for (let u = -1; u > -36; u -= 1.4)
        game.spawn({ model: 'flower', pos: at(side, u, 7.2 + rand(0.5)), color: pick([color, '#ffd23f', '#ffffff']), size: [0.4, 0.6, 0.4] });
      // Sweets in the grass, small near the street so that they hide nobody.
      for (let u = -7.5; u > -36; u -= 3.7) {
        const sweet = pick(['#ff9ed8', '#ffd23f', '#a98bff', '#ff8a5c', '#7fd6ff']);
        game.spawn({
          model: 'bun-gumdrop',
          pos: at(side, u + rand(1), pick([-7.4, -8.3, 9.3])),
          size: V.scale([0.9, 0.78, 0.9], rand(0.7, 1.2)),
          color: sweet,
          solid: false,
        });
        game.spawn({ model: 'bun-lolly', pos: at(side, u, -14.2 - rand(0.8)), turn: rand(-25, 25), color: sweet, solid: false });
      }
      game.fence(at(side, 0, 8.1), at(side, -35.6, 8.1));
      for (let u = -9; u > -36; u -= 4.5) game.spawn({ model: 'bush', pos: at(side, u + rand(1), 9.8), turn: rand(360), color: '#5aa552' });
    }
    const s = game.state;
    game.spawn({ model: 'bun-oven', pos: OVEN, solid: true, light: { color: '#ffb060', power: 3, range: 7 } });
    s.ring = game.spawn({ shape: 'ring', pos: V.add(OVEN, [0, 0.07, 0]), size: [RING * 2, 0.08, RING * 2], color: '#fff3c4', mat: 'glow', hidden: true });
    s.fill = game.spawn({ shape: 'cyl', pos: V.add(OVEN, [0, 0.06, 0]), size: [1, 0.05, 1], hidden: true });
    s.oven = { on: false, k: 0, next: 38 };
  },
  /** A cupcake that throws cherries, or the bakery. The one ahead protects it: so long it has no bar, and a cupcake is under glass. */
  post(game: Game, side, kind, u, i) {
    const { color } = game.teams[side];
    const pos = at(side, u);
    const t = game.spawn({ model: 'bun-' + kind, pos, turn: way(side) * -90, color, color2: light(color), solid: true });
    const bar = (w, k, c) => game.spawn({ pos: V.add(pos, [0, t.size[1] + 0.5, 0]), size: [w, k, k], color: c, mat: 'glow' });
    t.data = { ...POSTS[kind], side, kind, max: POSTS[kind].hp, wait: 0, i, back: bar(2.8, 0.2, '#4a3b46'), bar: bar(2.7, 0.24, color) };
    t.data.back.hidden = t.data.bar.hidden = !!i;
    if (i) t.data.dome = game.spawn({ model: 'bun-dome', pos, hidden: kind === 'bakery' });
    return t;
  },
  /** Something to stand on, to become that. */
  mat(game: Game, side, role, i) {
    const pos = at(side, -23.4, (i - 1.5) * 2.4);
    const { color } = game.teams[side];
    const t = game.spawn({ shape: 'cyl', pos, size: [1.7, 0.12, 1.7], color, touch: true, data: { side, role } });
    // The name is behind the tool, not over it.
    game.spawn({ shape: 'none', pos: V.add(pos, [0, 0.9, -0.95]), size: [0.1, 0.1, 0.1], label: ROLES[role].name, on: t });
    game.spawn({ model: 'bun-' + role, pos: V.add(pos, [0, 0.5, 0]), spin: 0.3, bob: 0.1, on: t });
    return t;
  },
  dress(game: Game, p: Player, role) {
    const { hp, scale, main } = ROLES[role];
    p.role = p.data.role = role;
    p.nameHidden = !game.state.open;
    p.maxHp = p.hp = hp;
    p.scale = scale;
    this.onDress(game, { player: p });
    // Only for the picture: inside() finds what is hit.
    p.give({ kind: 'melee', model: 'bun-' + role, damage: 0, range: 0.5, cooldown: main.every, auto: true });
  },
  onDress(game, { player: p }) {
    const { color } = game.teams[p.team];
    p.look = { ...p.look, hat: ROLES[p.role].hat, shirt: color, accent: color, pants: '#fff6e8' };
  },

  // --- The beginning ---
  start(game) {
    const s = game.state;
    game.setTimer(null);
    for (const p of game.players)
      p.banner(ROLES[p.role].name, { sub: ROLES[p.role].what + '. Or stand on another tool', secs: 4, color: game.teams[p.team].color });
    game.countdown(READY, () => {
      s.open = true;
      for (const t of s.mats) t.remove();
      for (const p of game.players) p.nameHidden = false;
      game.setTimer(s.long);
      this.shout(game, 'The bakeries are open!', { sub: 'Go with your buns. Every third blow in a row is a big one', color: '#ffd23f', secs: 2.5 });
      game.sound('bell');
    });
  },
  choose(game: Game, p: Player, role) {
    if (p.role === role) return;
    const other = game.team(p.team).find((o) => o.role === role);
    if (other && !other.isBot) return p.tip('Somebody has that already');
    // Bots don't mind.
    if (other) this.dress(game, other, p.role);
    this.dress(game, p, role);
    p.banner(ROLES[role].name, { sub: ROLES[role].what, secs: 2, color: game.teams[p.team].color });
    game.sound('pop', p);
  },
  onTouch(game, { player: p, thing: { data } }) {
    if (!p.isBot && !game.state.open && data.side === p.data.side) this.choose(game, p, data.role);
  },

  // --- What goes on ---
  tick(game, dt) {
    const s = game.state;
    if (!s.open || s.over) return;
    s.clock += dt;
    s.beat++;
    const up = game.players.filter((p) => !p.data.down && !p.wait('safe'));
    s.foes = [0, 1].map((side) => {
      const other = (x) => x.data.side !== side;
      return [...s.mobs.filter(other), ...up.filter(other), s.posts[1 - side].find((t) => t.data.hp > 0)];
    });
    if (s.clock > 2 + s.waves * 14) this.wave(game);
    if (s.clock > BELLS[s.bells]) this.bell(game);
    if (!s.rush && s.clock > s.long * RUSH) {
      s.rush = true;
      this.shout(game, 'Rush hour!', { sub: 'More buns, more giants, and everything crumbles faster', color: '#ffd23f', secs: 3 });
      game.sound('horn');
      game.music({ energy: 1, tempo: 150 });
    }
    this.bake(game, dt);
    for (const p of game.players) this.live(game, p, dt);
    for (const list of s.posts) for (const t of list) if (t.data.hp > 0 && !t.data.dome) this.shoot(game, t, dt);
    for (const t of s.mobs) if ((s.beat + t.id) % 6 === 0) this.walk(game, t, dt * 6);
    s.mobs = s.mobs.filter((t) => t.data.hp > 0);
  },
  /** How many cupcakes a side has lost more than the other one. */
  behind(game: Game, side) {
    const lost = (n) => game.state.posts[n].filter((t) => t.data.hp <= 0).length;
    return Math.max(0, lost(side) - lost(1 - side));
  },
  /** Who is behind gets one more bun. */
  wave(game: Game) {
    const s = game.state;
    const n = s.waves++;
    for (const side of [0, 1]) {
      const many = 3 + Math.floor(n / 5) + s.extra[side] + this.behind(game, side) + (s.rush ? 1 : 0);
      for (let i = 0; i < many; i++) this.add(game, side, 'bun', at(side, -27.5 - (i >> 2) * 1.2, ((i % 4) - 1.5) * 1.5));
      if (n % 2 || s.rush) this.add(game, side, 'loaf', at(side, -26, 0));
    }
  },
  add(game: Game, side, kind, pos) {
    const { color } = game.teams[side];
    const m = MOBS[kind];
    // They get harder with the time, and where many bakers wait for them.
    const hp = m.hp * (1 + game.state.clock / 260) * (0.55 + game.players.length * (kind === 'ginger' ? 0.16 : 0.1));
    const t = game.spawn({ model: 'bun-' + kind, pos, turn: way(side) * -90, color, color2: light(color) });
    t.data = { ...m, side, kind, hp, max: hp, next: 0, slow: 0, across: Math.abs(pos[2]) > LANE ? 0 : pos[2] };
    game.state.mobs.push(t);
    return t;
  },
  walk(game: Game, t, dt: number) {
    const s = game.state;
    const d = t.data;
    const { side } = d;
    const list = s.foes[side];
    const gap = (x) => V.flat(t, x) - x.data.r - d.r;
    const near = list.filter((x) => gap(x) < d.see).sort((a, b) => gap(a) - gap(b));
    // A giant has no eyes for buns and bakers.
    const giant = d.kind === 'ginger';
    const foe = near.find((x) => x.data.role && x.wait('puff')) ?? near.find((x) => !giant || POSTS[x.data.kind]);
    // Out of the square first, and then along the street.
    const [x, , z] = t.pos;
    const goal = foe ? foe.pos : z < -5 ? [x, 0, 0] : at(side, ahead(side, t) + 4, d.across);
    const turn = V.turn(t, goal);
    if (foe && gap(foe) < 0.35) {
      if (d.next < s.clock) {
        d.next = s.clock + d.every;
        t.act('strike');
        if (giant) game.impact(V.go(t, turn, 1.4), { size: 1.8, color: '#ffb84a', sound: 'hammer' });
        this.hurt(game, foe, d.hurt * (!POSTS[foe.data.kind] ? 1 : giant ? 2 : 3), t);
      }
    }
    // Who fights stays there, but nobody stands inside of somebody else.
    let to = V.go(t, turn, foe && gap(foe) < 0.3 ? 0 : d.speed * dt * (d.slow > s.clock ? 0.45 : 1));
    for (const o of s.mobs) if (o !== t && !giant) to = V.around(to, o, (o.data.r + d.r) * 0.95);
    // One walks around bakers, but the giant pushes them out of his way.
    for (const p of game.players)
      if (!p.data.down)
        if (!giant) to = V.around(to, p, d.r + 0.35);
        else if (V.flat(t, p) < d.r + 0.6) p.push(V.scale(V.dir(V.turn(t, p)), 4));
    for (const o of s.posts[side]) if (o.data.hp > 0) to = V.around(to, o, o.data.r + d.r);
    to = V.around(to, OVEN, 1.7 + d.r);
    if (to[2] > -5) to[2] = clamp(to[2], -LANE - 0.4, LANE + 1);
    t.moveTo(V.at(to), dt, t.turn + clamp(V.bend(t.turn, turn), -240 * dt, 240 * dt));
  },
  /** Cherries: at buns first, so nobody has to go in alone. */
  shoot(game: Game, t, dt: number) {
    const d = t.data;
    if ((d.wait -= dt) > 0) return;
    const near = game.state.foes[d.side].filter(
      (x) => (V.flat(t, x) < d.far + x.data.r || (x === d.by && game.state.clock < d.angry)) && !x.data.max === !!x.data.role,
    );
    const e = near.sort((a, b) => +!!a.data.role - +!!b.data.role || V.flat(t, a) - V.flat(t, b))[0];
    d.wait = e ? d.every : 0.15;
    if (!e) return;
    this.fly(game, V.add(t.pos, [0, t.size[1] - 0.4, 0]), e, { shape: 'sphere', size: [0.42, 0.42, 0.42], color: '#e3263f', trail: '#ff5a70' }, () =>
      this.hurt(game, e, d.hurt * (1 + game.state.clock / 400), t),
    );
    game.sound('pop', t, { volume: 0.35 });
  },
  /** Something that flies to somebody and then does something. */
  fly(game: Game, from, to, thing, then) {
    const goal = V.add(V.at(to), [0, 0.7, 0]);
    const secs = Math.max(0.08, V.dist(from, goal) / 22);
    const t = game.spawn({ ...thing, pos: from, turn: V.turn(from, goal), mat: 'glow' });
    t.moveTo(goal, secs).remove(secs);
    game.after(secs, then);
  },
  /** Everything that hurts somebody goes through here. by: a player, a bun or a cupcake. */
  hurt(game: Game, x, n, by) {
    const s = game.state;
    const d = x.data;
    if (s.over || !s.open || (!d.role && d.hp <= 0)) return;
    const b = by.data;
    if (b.role) {
      n *= b.power;
      if (b.sip && !b.down) by.heal(n * b.sip);
    }
    if (d.role) {
      if (d.down || x.wait('safe')) return;
      n *= (x.wait('puff') ? 0.35 : 1) * (b.role ? 1 : d.crust);
      x.effect('sore', 5);
      if (b.role) d.hits.set(by, s.clock);
      x.shake(Math.min(0.4, n / 40));
      x.hp = Math.max(0.1, x.hp - n);
      if (x.hp < 1) this.flour(game, x, by);
      return;
    }
    if (POSTS[d.kind]) return this.chip(game, x, n, by);
    d.hp -= n;
    if (d.kind === 'ginger') x.label = '♥'.repeat(Math.max(1, Math.ceil((d.hp / d.max) * 5)));
    if (d.hp > 0) return b.role && x.act('hurt');
    game.fx('dust', V.add(x.pos, [0, 0.4, 0]), { color: '#dd9a4b', size: d.kind === 'ginger' ? 3 : 1.1, sound: 'pop', volume: 0.4 });
    x.act('fall', 0.6).remove(0.6);
  },
  /** A cupcake or the bakery loses something. */
  chip(game: Game, t, n, by) {
    const s = game.state;
    const d = t.data;
    d.hp -= n * (s.rush ? 2.6 : 1);
    if (by.data.role) game.fx('dust', V.add(V.go(t, V.turn(t, by), d.r), [0, 1, 0]), { color: '#fff6e8', size: 0.6 });
    const k = clamp(d.hp / d.max, 0.02, 1);
    d.bar.size = [2.7 * k, 0.24, 0.24];
    d.bar.pos = V.add(d.back.pos, [-1.35 * (1 - k), 0, 0]);
    if (by.data.role) Object.assign(d, { by, angry: s.clock + 2.5 });
    if (by.data.role && s.clock > (d.said ?? 0)) {
      d.said = s.clock + 12;
      for (const p of game.team(d.side)) p.tip('They are at your ' + d.kind + '!');
    }
    if (d.hp > 0) return;
    d.bar.remove();
    d.back.remove();
    const mine = game.team(1 - d.side);
    for (const p of mine) if (V.flat(p, t) < 12) p.gain(3, 'for the ' + d.kind);
    game.fx('confetti', V.add(t.pos, [0, 2, 0]), { size: 1.6 });
    game.impact(V.add(t.pos, [0, 1.2, 0]), { size: 3, color: '#fff6e8', slow: d.kind === 'bakery' ? 1.6 : 0.4 });
    if (d.kind === 'bakery') return this.win(game, 1 - d.side, 'The bakery of ' + game.teams[d.side].name + ' is full of flour');
    t.collapse({ after: 0.3, depth: 5, secs: 1, tumble: true, fx: 'smoke' });
    // A giant falls to crumbs after one of them.
    if (by.data.kind === 'ginger') this.hurt(game, by, 9999, t);
    const next = s.posts[d.side][d.i + 1];
    const { dome } = next.data;
    next.data.dome = null;
    next.data.back.hidden = next.data.bar.hidden = false;
    dome.moveTo(V.add(dome.pos, [0, 14, 0]), 1.6).remove(1.6);
    this.shout(game, game.teams[d.side].name + ' lost a cupcake', {
      sub: d.i ? 'Now the bakery is open to everybody!' : 'The glass over the next one is gone',
      color: game.teams[1 - d.side].color,
      secs: 2.8,
    });
    game.sound('fanfare', null, { volume: 0.6 });
  },
  /** Nobody is hurt: one sits at home, white with flour, and dusts it off. */
  flour(game: Game, p: Player, by) {
    const s = game.state;
    const d = p.data;
    game.fx('smoke', V.add(p.pos, [0, 0.6, 0]), { color: '#ffffff', size: 1.6, sound: 'cough' });
    for (const [o, when] of d.hits) if (o !== by && s.clock - when < 6) o.gain(1, 'for helping');
    if (by.data.role) {
      by.gain(2, 'for ' + p.name);
      game.feed(by.name + ' covered ' + p.name + ' in flour');
      if (by.isBot && chance(0.4)) by.say(pick(['Too much flour!', 'Bake that!', 'Next batch!', 'You look pale']), 1.6);
    }
    d.hits.clear();
    d.down = 4 + s.clock / 50;
    Object.assign(p, { frozen: true, pose: 'sit', ghost: true, paint: { head: '#ffffff', top: '#ffffff', legs: '#ffffff' } });
    p.teleport(V.add(at(d.side, -27.5, 5.3), V.circle(1, d.seat, 4, 0.1)), 180);
    p.shake(0.5);
  },
  live(game: Game, p: Player, dt: number) {
    const s = game.state;
    const d = p.data;
    if (d.down) {
      if ((d.down -= dt) > 0) return;
      d.down = 0;
      Object.assign(p, { frozen: false, pose: 'stand', ghost: false, paint: null, hp: p.maxHp });
      p.effect('safe', 1.5);
      return game.fx('dust', p, { color: '#ffffff', size: 1.5, sound: 'powerup' });
    }
    p.speed = ROLES[p.role].speed * d.quick * (p.wait('slow') ? 0.6 : 1) * (p.wait('rush') ? 1.35 : 1);
    p.glow = p.wait('puff') ? '#ffd23f' : p.wait('rush') ? '#ff9ed8' : null;
    if (s.beat % 10 === 0) p.heal(ahead(d.side, p) < -25 ? 5 : p.wait('sore') ? 0 : 1);
    this.slide(game, p);
    if (p.input.primary) this.act(game, p, 'main');
    if (p.input.jump) this.act(game, p, 'one');
    // Who thinks for too long gets the one that they look at.
    if (d.cards.length && (s.clock > d.late || (p.input.use && !p.isBot && s.clock > d.late - 19.5))) this.take(game, p, d.pick);
  },

  /** The cupcakes stand in the middle of the street. Who walks straight into one goes around it. */
  slide(game: Game, p: Player) {
    const { x, z } = p.input;
    if (p.isBot || Math.abs(x) < 0.5 || Math.abs(z) > 0.3) return;
    for (const t of game.state.posts.flat()) {
      const [far, , off] = V.sub(p.pos, t.pos);
      if (t.data.hp <= 0 || t.data.kind === 'bakery' || far * x > 0 || Math.abs(far) > 2.1 || Math.abs(off) > 1.75) continue;
      p.push([0, 0, (off < 0 ? -1 : 1) * 3]);
    }
  },

  // --- Cards ---
  bell(game: Game) {
    const s = game.state;
    s.bells++;
    game.sound('bell');
    for (const p of game.players) {
      const d = p.data;
      if (d.cards.length) this.take(game, p, d.pick);
      d.pick = 0;
      d.cards = d.deck.splice(0, 2);
      d.late = s.clock + 20;
      s.quiet = game.time + 3.5;
      p.banner('Ding! Choose a card', { sub: d.cards.map((c) => c[0]).join(', or: '), color: '#ffd23f', secs: 3 });
    }
  },
  take(game: Game, p: Player, i) {
    const d = p.data;
    const card = d.cards[i];
    d.cards = [];
    card[1](p, d, game.state);
    game.fx('hearts', V.add(p.pos, [0, 1.5, 0]), { color: '#ffd23f', size: 0.8 });
    p.sound('powerup');
  },

  // --- The old oven on the square ---
  bake(game: Game, dt: number) {
    const s = game.state;
    const o = s.oven;
    if (!o.on) {
      if (s.clock < o.next) return;
      Object.assign(o, { on: true, k: 0 });
      s.ring.hidden = false;
      this.shout(game, 'The old oven is hot', { sub: 'Stand around it, and a gingerbread giant comes out for you', color: '#ffb14a', secs: 3 });
      return game.sound('whistle');
    }
    const [a, b] = [0, 1].map((side) => this.around(game, side).length);
    // Below 0 it is for the first team, above 0 for the other one. While both are there, nothing happens.
    if (a && !b) o.k -= (dt / 6.5) * (0.75 + a * 0.25);
    else if (b && !a) o.k += (dt / 6.5) * (0.75 + b * 0.25);
    else if (!a) o.k -= Math.sign(o.k) * Math.min(Math.abs(o.k), dt / 25);
    if (s.beat % 5 === 0) {
      const w = RING * 2 * Math.sqrt(Math.min(1, Math.abs(o.k)));
      Object.assign(s.fill, { hidden: w < 0.5, size: [w, 0.05, w], color: game.teams[o.k < 0 ? 0 : 1].color });
      s.ring.color = a && b ? '#ffffff' : a + b ? game.teams[a ? 0 : 1].color : '#fff3c4';
    }
    if (Math.abs(o.k) < 1) return;
    const side = o.k < 0 ? 0 : 1;
    Object.assign(o, { on: false, next: s.clock + (s.rush ? 20 : 40) });
    s.ring.hidden = s.fill.hidden = true;
    for (const p of this.around(game, side)) p.gain(2, 'for baking');
    const t = this.add(game, side, 'ginger', V.add(OVEN, [0, 0, 2.8]));
    // Who is behind gets a bigger one.
    t.data.hp = t.data.max *= (s.rush ? 1.3 : 1) + 0.2 * this.behind(game, side);
    t.label = '♥♥♥♥♥';
    game.fx('smoke', t, { size: 2, sound: 'roar' });
    this.shout(game, 'A giant for ' + game.teams[side].name + '!', { sub: 'It goes straight for the cupcakes', color: game.teams[side].color, secs: 2.8 });
  },
  around: (game: Game, side) => game.team(side).filter((p) => !p.data.down && V.flat(p, OVEN) < RING),

  // --- Moves ---
  /** Those that a move reaches, the nearest first. */
  inside: (game: Game, p: Player, o) => p.within(game.state.foes[p.data.side], { ...o, size: (x) => x.data.r }),
  act(game: Game, p: Player, which) {
    const s = game.state;
    const d = p.data;
    const m = ROLES[p.role][which];
    if (d.down || !s.open || s.over || !p.ready(which, m.every * (which === 'main' ? 1 : d.haste) * (p.wait('rush') ? 0.75 : 1))) return;
    if (which !== 'main') return this[p.role + which](game, p);
    d.chain = game.time - d.struck < m.every + PAUSE ? d.chain + 1 : 0;
    d.struck = game.time;
    const big = d.chain % 3 === 2;
    const hurt = m.hurt * (big ? BIG : 1);
    const far = m.far * d.reach;
    if (m.shot) return this.squirt(game, p, m, far, hurt, big);
    const slam = big && p.role === 'pin';
    const list = this.inside(game, p, { far: far * (big ? 1.2 : 1), wide: slam ? -1 : m.wide, most: big ? 9 : m.most });
    if (!slam) this.swing(game, p, far * (big ? 1.2 : 1));
    if (slam) {
      p.act('slam');
      game.fx('ring', p, { color: '#ffb84a', size: far * 1.2, sound: 'hammer', volume: 0.5 });
      for (const at of V.ring(far * 0.7, 6)) game.fx('dust', V.add(p.pos, at), { size: 1.4 });
    }
    // The whisk goes along with its last hit.
    else if (big) {
      p.act('thrust');
      p.push(V.scale(V.dir(p.turn), 6));
    }
    game.sound('swing', p, { volume: big ? 0.7 : 0.4 });
    for (const x of list) {
      this.hurt(game, x, hurt, p);
      if (slam) this.shove(game, x, p, 1.5);
      game.fx('sparks', V.add(V.go(x, V.turn(x, p), x.data.r), [0, 0.9, 0]), { size: big ? 1 : 0.5, sound: 'punch', volume: big ? 0.6 : 0.35 });
    }
    if (big && list.length) p.shake(0.25);
    this.miss(p, list);
  },
  /** A blow into the air is none in a row, so it is worth going up to somebody first. */
  miss(p: Player, list) {
    if (!list.length) p.data.chain = -1;
  },
  /** An arc in the air, as far as it reaches. */
  swing(game: Game, p: Player, far: number, turn = p.turn) {
    game.fx('slash', V.add(p.pos, [0, 0.8, 0]), { to: V.go(p, turn, 1), size: far, color: p.role === 'pin' ? '#ff9d2e' : '#4aa8ff' });
  },
  /** Cream or sugar. */
  squirt(game: Game, p: Player, m, far, hurt, big) {
    const from = V.add(V.go(p, p.turn, 0.7), [0, 0.8, 0]);
    const list = this.inside(game, p, { far, wide: big && p.role === 'bag' ? 0.5 : m.wide, most: big && p.role === 'bag' ? 3 : 1 });
    const send = (x, to, more = 1) =>
      this.fly(
        game,
        from,
        to,
        {
          model: 'bun-' + m.shot,
          size: V.scale([0.5, 0.46, 0.8], big ? 1.5 : 1),
          spin: m.shot === 'sugar' ? 2 : 0,
          trail: m.shot === 'sugar' ? '#ff6fbf' : '#ffe08a',
        },
        () => {
          if (x) this.hurt(game, x, hurt * more, p);
          game.fx(m.shot === 'cream' ? 'splash' : 'confetti', V.add(V.at(to), [0, 0.7, 0]), {
            color: m.shot === 'cream' ? '#fff3c4' : '#ff9ed8',
            size: big ? 0.8 : 0.4,
          });
          if (x) game.fx('sparks', V.add(V.at(to), [0, 0.8, 0]), { color: m.shot === 'cream' ? '#ffb84a' : '#ff6fbf', size: big ? 1.3 : 0.7 });
        },
      );
    this.miss(p, list);
    for (const x of list) send(x, x);
    if (big && p.role === 'bag') for (const a of [-14, 0, 14].slice(list.length)) send(null, { pos: V.go(p, p.turn + a, far) });
    else if (!list.length) send(null, { pos: V.go(p, p.turn, far) });
    if (big && p.role === 'shaker') {
      const o = best(
        this.friends(game, p, 6).filter((q) => q.hp < q.maxHp),
        (q) => -q.hp / q.maxHp,
      );
      o?.heal(12);
      if (o) game.fx('hearts', V.add(o.pos, [0, 1.3, 0]), { size: 0.5 });
    }
    game.sound('squish', p, { volume: big ? 0.45 : 0.25 });
  },
  /** Throws somebody or a bun back. */
  shove(game: Game, x, from, far) {
    if (x.data.role) return x.data.down || x.push(V.add(V.scale(V.dir(V.turn(from, x)), far * 4), [0, 2.5, 0]));
    if (MOBS[x.data.kind] && x.data.kind !== 'ginger' && x.data.hp > 0) x.moveTo(V.go(x, V.turn(from, x), far), 0.2);
  },
  /** Runs into everything on the way, once each. */
  charge(game: Game, p: Player, speed, hurt, shove, dir = V.dir(p.turn)) {
    const hit = new Set();
    p.push(V.add(V.scale(dir, speed), [0, 1.5, 0]));
    game.fx('dust', p, { size: 1.2, sound: 'whoosh' });
    for (let k = 1; k <= 6; k++)
      game.after(k * 0.07, () => {
        if (p.data.down) return;
        game.fx('dust', p, { size: 0.9 });
        for (const x of this.inside(game, p, { far: 1.5 })) {
          if (hit.has(x)) continue;
          hit.add(x);
          this.hurt(game, x, hurt, p);
          this.shove(game, x, p, shove);
          game.fx('sparks', V.add(x.pos, [0, 0.9, 0]), { size: 1.4, sound: 'punch', volume: 0.5 });
        }
      });
  },
  pinone(game: Game, p: Player) {
    this.charge(game, p, 15, 16, 2);
    p.pose = 'curl';
    game.after(0.45, () => p.data.down || (p.pose = 'stand'));
  },
  /** Hard to hurt, and all the buns come to him. */
  pintwo(game: Game, p: Player) {
    p.effect('puff', 3.5);
    p.say('Come here!', 1.2);
    p.act('cast');
    game.fx('pillar', p, { color: '#ffb81f', size: 1.4 });
    game.fx('ring', p, { color: '#ffb81f', size: 5, sound: 'powerup' });
  },
  whiskone(game: Game, p: Player) {
    // Where they walk, so it also gets one out of trouble. Who stands goes where they aim.
    const { x, z } = p.input;
    this.charge(game, p, 18, 14, 0, Math.hypot(x, z) > 0.3 ? V.norm([x, 0, z]) : V.dir(p.turn));
    p.act('thrust', 0.5);
    this.swing(game, p, 2);
  },
  whisktwo(game: Game, p: Player) {
    p.act('spin', 0.8);
    for (const k of [0, 0.25, 0.5])
      game.after(k, () => {
        if (p.data.down) return;
        for (const turn of [0, 180]) this.swing(game, p, 2.9, p.turn + turn + k * 300);
        game.fx('ring', p, { color: '#4aa8ff', size: 2.9, sound: 'swing' });
        for (const x of this.inside(game, p, { far: 2.9 })) this.hurt(game, x, 9, p);
      });
  },
  /** On the one ahead, or a little way off. */
  bagone(game: Game, p: Player) {
    const color = light(game.teams[p.team].color);
    const to = V.go(this.inside(game, p, { far: 9.5 * p.data.reach, wide: 0.85, most: 1 })[0] ?? V.go(p, p.turn, 6), 0, 0);
    p.act('cast');
    this.fly(game, V.add(p.pos, [0, 1.2, 0]), { pos: to }, { shape: 'sphere', size: [0.8, 0.8, 0.8], color, trail: color }, () => {
      game.fx('splash', to, { color, size: 1.2, sound: 'squish' });
      game.fx('ring', to, { color: game.teams[p.team].color, size: 2.4 });
      game.spawn({ shape: 'cyl', pos: V.at(to, 0.06), size: [4.6, 0.04, 4.6], color }).remove(2.5);
      for (const x of game.state.foes[p.data.side].filter((x) => V.flat(x, to) < 2.3 + x.data.r)) {
        this.hurt(game, x, 22, p);
        if (x.data.role) x.effect('slow', 2.5);
        else x.data.slow = game.state.clock + 2.5;
      }
    });
  },
  bagtwo(game: Game, p: Player) {
    for (const x of this.inside(game, p, { far: 2.8 })) this.shove(game, x, p, 1.6);
    p.push(V.add(V.scale(V.dir(p.turn), -14), [0, 3, 0]));
    p.act('cast', 0.4);
    game.fx('ring', p, { color: '#ff6fbf', size: 2.8 });
    game.fx('splash', p, { color: '#ff9ed8', sound: 'jump' });
  },
  friends: (game: Game, p: Player, far) => game.team(p.team).filter((o) => !o.data.down && V.flat(o, p) < far),
  shakerone(game: Game, p: Player) {
    p.act('cast');
    game.fx('ring', p, { color: '#3fcf6a', size: 5, sound: 'chirp' });
    for (const o of this.friends(game, p, 5)) {
      o.heal(34);
      game.fx('pillar', o, { color: '#3fcf6a' });
      game.fx('hearts', V.add(o.pos, [0, 1.2, 0]), { size: 0.7 });
    }
    for (const t of game.state.mobs) if (t.data.side === p.data.side && V.flat(t, p) < 5) t.data.hp = Math.min(t.data.max, t.data.hp + 20);
  },
  shakertwo(game: Game, p: Player) {
    p.act('cast');
    game.fx('ring', p, { color: '#ff5fb8', size: 6, sound: 'powerup' });
    for (const o of this.friends(game, p, 6)) {
      o.effect('rush', 4);
      game.fx('pillar', o, { color: '#ff5fb8' });
    }
  },
  onAction(game, { player: p, action }) {
    const s = game.state;
    if (action === 'primary') this.act(game, p, 'main');
    if (action === 'secondary') this.act(game, p, 'one');
    if (action === 'ability') this.act(game, p, 'two');
    if (!s.open && NAMES[+action - 1]) this.choose(game, p, NAMES[+action - 1]);
    const i = +action - 1;
    if (!p.data.cards[i]) return;
    // Twice the same takes it: that is a second tap.
    if (p.data.pick === i) this.take(game, p, i);
    p.data.pick = i;
  },
  onHit: () => false,

  // --- The end ---
  win(game: Game, side, reason) {
    const s = game.state;
    if (s.over) return;
    s.over = true;
    game.setTimer(null);
    const none = side < 0;
    this.shout(game, none ? 'Nobody wins' : game.teams[side].name + ' wins the bun fight!', {
      sub: reason,
      secs: 4,
      color: none ? '#ffd23f' : game.teams[side].color,
    });
    game.sound(none ? 'lose' : 'fanfare');
    for (const t of s.mobs) t.data.side === side || t.remove();
    for (const p of game.team(side)) p.emote('dance', 4);
    const lost = (s.posts[1 - side] ?? s.posts[0])[2];
    const at = lost.pos;
    if (!none && lost.data.hp <= 0) {
      // Everybody sees it fall, wherever they are.
      for (const p of game.players) p.camera({ at: V.add(at, [way(side) * -9, 7, 9]), to: V.add(at, [0, 1.6, 0]) });
      lost.collapse({ after: 0.5, depth: 4.6, secs: 1.5, tumble: true, fx: 'smoke' });
    }
    if (!none)
      for (let k = 0; k < 5; k++)
        game.after(k * 0.6, () => game.fx(k % 2 ? 'confetti' : 'smoke', V.add(at, [rand(-3, 3), 3, rand(-3, 3)]), { size: 2.5, color: '#ffffff' }));
    game.after(3.5, () => game.end({ ...(none ? { winners: [] } : { team: side }), reason }));
  },
  /** What still stands counts, then how much is crumbled, and then the points. */
  onTimeUp(game) {
    const [a, b] = game.state.posts
      .map((list) => list.reduce((n, t) => n + (t.data.hp > 0 ? 10 + t.data.hp / t.data.max : 0), 0))
      .map((n, side) => n + game.teamScore(side) / 1e4);
    this.win(
      game,
      a === b ? -1 : a > b ? 0 : 1,
      'Closing time: ' +
        (a === b ? 'nobody is ahead' : Math.floor(a / 10) === Math.floor(b / 10) ? 'their cupcakes are in better shape' : 'they have more left'),
    );
  },
  hud(game, p) {
    const s = game.state;
    const d = p.data;
    const { one, two } = ROLES[p.role];
    const { color } = game.teams[p.team];
    if (s.over) return { objective: 'What a mess!' };
    if (!s.open)
      return {
        objective: 'Stand on a tool, or choose one',
        slots: NAMES.map((n, i) => ({ key: String(i + 1), label: ROLES[n].name, color, active: n === p.role })),
      };
    const next = s.posts[1 - d.side].find((t) => t.data.hp > 0);
    const slots = [
      { key: 'Space', label: one.label, color, active: !p.wait('one'), ...(p.wait('one') ? { count: Math.ceil(p.wait('one')) } : {}) },
      { key: 'Q', label: two.label, color, active: !p.wait('two'), ...(p.wait('two') ? { count: Math.ceil(p.wait('two')) } : {}) },
    ];
    d.cards.forEach((c, i) => slots.push({ key: String(i + 1), label: c[0], color: '#ffd23f', active: i === d.pick }));
    return {
      objective: d.down
        ? 'Dust off the flour: ' + Math.ceil(d.down)
        : s.oven.on
          ? 'Stand around the old oven, or go with your buns'
          : 'Go with your buns to the ' + next.data.kind,
      slots,
      keys: d.cards.length ? [{ key: 'E', label: 'Take ' + d.cards[d.pick][0] }] : [],
      draw: this.map(game, p),
    };
  },
  /** Big words, and so long no map under them. */
  shout(game: Game, text, o) {
    game.state.quiet = game.time + o.secs + 0.5;
    game.banner(text, o);
  },
  /** The whole street in small: what stands, who is where, and the oven. */
  map(game: Game, p: Player) {
    const s = game.state;
    if (game.time < s.quiet) return [];
    const spot = (x, w, h, color, kind = 'box') => ({ kind, x: (x.pos ?? x)[0] * 0.8, y: 22 - h / 2 + (x.pos ?? x)[2] * 0.12, w, h, color });
    const list = [{ kind: 'box', x: 0, y: 21.6, w: 56, h: 0.8, color: '#fff3dc' }];
    if (s.oven.on) list.push(spot(OVEN, 2.4, 2.4, '#ff9a3a', 'circle'));
    for (const t of s.posts.flat()) if (t.data.hp > 0) list.push(spot(t, t.data.i > 1 ? 3 : 1.8, t.data.i > 1 ? 3 : 2.6, game.teams[t.data.side].color));
    for (const t of s.mobs) if (t.data.kind === 'ginger') list.push(spot(t, 2, 2, '#b9713a', 'circle'));
    for (const o of game.players) if (!o.data.down) list.push(spot(o, 1.4, 1.4, o === p ? '#ffffff' : game.teams[o.team].color, 'circle'));
    return list;
  },

  // --- Bots ---
  /** Whoever aims looks there, also on the way to somewhere else. */
  bot(game, b) {
    b.data.aim = null;
    this.think(game, b);
    if (b.data.aim) b.lookAt(b.data.aim);
  },
  think(game: Game, b) {
    const s = game.state;
    const d = b.data;
    const { side } = d;
    if (d.down || s.over) return b.stop();
    if (!s.open) return b.goTo(at(side, -27.6 + (d.seat % 2), d.across), { near: 0.4 });
    if (d.cards.length && s.clock > d.late - 18.5 + d.seat * 0.3) this.take(game, b, randInt(0, 1));
    const role = ROLES[b.role];
    const shoots = !!role.main.shot;
    const u = (x) => ahead(side, x);
    const mine = game.team(side).filter((p) => !p.data.down);
    const theirs = s.foes[side].filter((x) => x.data.role);
    const near = (list, x, far) => list.filter((o) => V.flat(o, x) < far);
    const foe = b.nearest(theirs);
    const far = foe ? V.flat(b, foe) : 99;
    const post = s.posts[1 - side].find((t) => t.data.hp > 0);
    const home = s.posts[side].find((t) => t.data.hp > 0);
    const well = b.hp / b.maxHp;
    // Home, until it is well again.
    d.home = d.home ? well < 0.85 : well < d.brave * (near(theirs, b, 7).length > near(mine, b, 6).length ? 1.4 : 1);
    if (d.home) {
      this.trick(game, b, foe, far, true);
      return b.goTo(at(side, -27, d.across), { near: 1 });
    }
    const buns = s.mobs.filter((t) => t.data.side === side);
    const cover = near(buns, post, 7.5).length;
    // Under a cupcake only with buns that take the cherries.
    const risky = (x) => V.flat(x, post) < POSTS.cupcake.far + 0.8 && cover < 2 && !(post.data.hp < 60);
    // The oven is worth it, but not for everybody at once.
    if (s.oven.on && !risky(b)) {
      const closer = mine.filter((p) => p !== b && V.flat(p, OVEN) < V.flat(b, OVEN)).length;
      const rivals = near(theirs, OVEN, 6).length;
      if (closer < Math.max(1, Math.ceil(mine.length / 2), Math.min(rivals + 1, mine.length - 1)) && V.flat(b, OVEN) < 24) {
        this.trick(game, b, foe, far, false);
        if (far < role.main.far * d.reach && (V.flat(b, OVEN) < RING - 0.4 || far < 2)) this.strike(b, foe);
        return b.goTo(V.add(OVEN, V.circle(2.5, d.seat + (side ? 0.5 : 0) + 1, 8)), { near: 0.5 });
      }
    }
    // Somebody to fight: when enough friends are there, and not under their cupcake.
    const might = (l) => l.reduce((n, p) => n + 0.4 + p.hp / p.maxHp, 0);
    const brawl = foe && far < 9 && !risky(foe) && might(near(mine, b, 7)) >= might(near(theirs, foe, 6)) * (0.7 + d.brave);
    const list = this.inside(game, b, { far: role.main.far * d.reach });
    const giant = list.find((x) => x.data.kind === 'ginger');
    const small = best(
      list.filter((x) => !x.data.role),
      (x) => -x.data.hp,
    );
    const target = giant ?? (brawl && list.includes(foe) ? foe : (small ?? list[0]));
    this.trick(game, b, foe, far, false);
    if (target) this.strike(b, target);
    if (shoots && foe && far < 3.2) return b.flee(foe);
    if (brawl) {
      if (far > role.main.far * d.reach * 0.8) return b.goTo(foe, { near: role.main.far * 0.6 });
      if (!shoots) return b.goTo(V.go(foe, V.turn(foe, b) + 25, 1.5), { near: 0.3 });
    }
    // Along with the buns that are farthest ahead, each in the place of their role.
    const enemy = s.mobs.filter((t) => t.data.side !== side && u(t) < u(home) + 7);
    const front = enemy.length > 1 ? u(home) + 3 : Math.max(u(home) + 2, ...buns.map(u));
    const place = front + { pin: 1.2, whisk: 0.3, bag: -4, shaker: -2.5 }[b.role];
    const stop = u(post) - (cover > 1 || post.data.hp < 60 ? post.data.r + role.main.far * d.reach * 0.75 : POSTS.cupcake.far + 1.2);
    b.goTo(at(side, Math.min(place, stop), d.across), { near: 0.6 });
  },
  strike(b, x) {
    b.data.aim = x;
    if (b.facing(x) > 0.6) b.press('primary');
  },
  /** The two specials, each when it helps. */
  trick(game: Game, b, foe, far, away) {
    if (!chance(0.5)) return;
    const s = game.state;
    const all = this.inside(game, b, { far: 4.5 });
    const press = (which, at?) => {
      if (b.wait(which)) return;
      if (at) b.data.aim = at;
      if (!at || b.facing(at) > 0.85) b.press(which === 'one' ? 'secondary' : 'ability');
    };
    const hurt = this.friends(game, b, 5).filter((p) => p.hp < p.maxHp * 0.65).length;
    if (b.role === 'shaker') {
      if (hurt) press('one');
      if (away ? far < 6 : far < 8 && this.friends(game, b, 6).length > 1) press('two');
    } else if (b.role === 'pin') {
      if (far < 4 && (away || b.hp < b.maxHp * 0.7)) press('two');
      if (!away && (far < 4.5 || all.length > 2)) press('one', far < 4.5 ? foe : all[0]);
    } else if (b.role === 'bag') {
      if (far < 2.8) press('two', foe);
      if (far < 9) press('one', foe);
      else if (s.foes[b.data.side].filter((x) => V.flat(b, x) < 8).length > 2) press('one', b.nearest(all.length ? all : [foe ?? OVEN]));
    } else {
      if (away) press('one', at(b.data.side, -30));
      else if (far < 6 && far > 2) press('one', foe);
      if (far < 2.8 || all.length > 2) press('two');
    }
  },
});
