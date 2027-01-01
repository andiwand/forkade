// One More Night: a fire by the fjord. By day all cut wood and build around it, by night the wood comes for it.
/** Seconds of a day and of a night. In the last ones of the day, the evening, one sees who comes from where. */
const DAY = 82;
const EVENING = 24;
const NIGHT = 58;
/** Nights to hold for a win. After that it goes on. */
const ENOUGH = 3;
/** So far from the fire one can build, and so far from oneself. */
const LIMIT = 11.2;
const REACH = 4.8;
/** Logs that one can carry. */
const LOAD = 8;
const TALL = 5;
const CUT = 0.5;
/** Seconds from the click until the axe hits. */
const SWING = 0.18;
const HEARTS = 4;
/** Arrows on the back. At the fire one makes new ones, so many out of one log. */
const QUIVER = 12;
const EACH = 4;
/** Metres a second, and how far they go when the bow is fully drawn. */
const ARROW = 26;
const FAR = 15;
/** Blows that a shield takes, and seconds until it can take one more. A heavy one counts twice. */
const GUARD = 3;
const MEND = 4;
/** Where the land ends: half its width, and to the south. */
const EDGE = [23, 20.5];
/** more: the second level of a wall. edge: it stands between two fields, and not on one. */
const PIECES = {
  wall: {
    name: 'Wall',
    says: 'A wall keeps them out. Build on it again to make it stronger',
    cost: 3,
    hp: 26,
    edge: true,
    solid: [2, 1.6, 0.34],
    more: { cost: 4, hp: 60 },
  },
  gate: { name: 'Gate', says: 'A gate opens for you, and not for them', cost: 4, hp: 26, edge: true },
  tower: { name: 'Tower', says: 'Climb onto a tower to throw from above, or to shoot farther and harder', cost: 7, hp: 40, solid: [1.5, 1.5, 1.5] },
  torch: { name: 'Torch', says: 'They walk slower in the light of a torch', cost: 2, hp: 8, solid: [0.3, 1.6, 0.3] },
};
const KINDS = Object.keys(PIECES);
/** price: how much of a night one is worth. wind: seconds in which one sees the blow coming. */
const SMALL = { reach: 1.5, wind: 0.5, rest: 1, wide: 0.45, big: 1 };
const FOES: Record<string, any> = {
  greyling: { ...SMALL, hp: 2, speed: 1.9, hurt: 1, price: 1, from: 1, says: 'Greylings: small, but many' },
  draugr: { ...SMALL, hp: 5, speed: 1.45, hurt: 2.2, price: 2.3, from: 2, says: 'Draugar: slow old vikings of straw and moss' },
  puff: { ...SMALL, hp: 2, speed: 2.5, hurt: 1, price: 1.6, from: 3, flies: true, says: 'Puffs fly over walls and blow out torches' },
  pelter: { ...SMALL, hp: 3, speed: 1.7, hurt: 2, price: 2, from: 4, reach: 8, rest: 2.6, throws: true, says: 'Pelters throw turnips from far away' },
  troll: { ...SMALL, hp: 16, speed: 1.15, hurt: 8, price: 7, from: 5, reach: 2.3, wind: 0.9, rest: 1.6, wide: 0.9, big: 1.5, says: 'Trolls break walls' },
  old: { ...SMALL, hp: 40, speed: 1, hurt: 14, price: 12, from: 99, reach: 3, wind: 1.1, rest: 1.8, wide: 1.3, big: 2.3 },
};
/** Where they come from: the turn seen from the fire. */
const SIDES = { west: 90, 'south-west': 135, south: 180, 'south-east': -135, east: -90 };
/** What is different in a night. Never the same twice in a row. */
const OMENS = [
  { text: '' },
  { text: 'All of them from one side', sides: 1 },
  { text: 'From everywhere, but not many', sides: 5, much: 0.85 },
  { text: 'Small feet, very many', only: ['greyling'], much: 1.1, from: 2, to: 6 },
  { text: 'Fog comes up from the fjord', fog: true, from: 3 },
  { text: 'A strong wind: the torches will not like it', only: ['puff', 'greyling', 'draugr'], from: 4 },
  { text: 'The ground trembles', only: ['troll', 'greyling'], from: 6 },
];
/** What the traders have. They are looked up in state.has. */
const GIFTS = {
  axes: { name: 'Sharp axes', says: 'the axe hits twice as hard, also trees', color: '#dfe8ee' },
  cloaks: { name: 'Warm cloaks', says: 'two more hearts for everybody', color: '#e0503c' },
  nails: { name: 'Iron nails', says: 'walls and all else that you build take 60% more hits', color: '#8fa3b5' },
  oil: { name: 'Whale oil', says: 'the fire needs only half as much wood', color: '#ffb14a' },
  rockets: { name: 'Fireworks', says: 'when the first one attacks the fire, they hit all of them near it. Only once', color: '#c86bff' },
};
const sky = (sun, intensity, dir, above, below, much, fog, near, far, water) => ({
  sun: { color: sun, intensity, dir },
  ambient: { sky: above, ground: below, intensity: much },
  fog: { color: fog, near, far },
  water: { color: water },
});
const SKY = {
  dawn: sky('#ffc9a8', 2.3, [0.85, 0.4, 0.35], '#ffe3ea', '#8a7a80', 1.4, '#f3cdbb', 34, 90, '#4f8fa8'),
  noon: sky('#fff2d8', 3, [0.25, 0.9, 0.4], '#e0f0ff', '#9a9a78', 1.45, '#cfe4ee', 40, 110, '#2f86a6'),
  evening: sky('#ff9348', 3.2, [-0.85, 0.33, 0.3], '#ffcfae', '#7a5a70', 1.15, '#eba478', 34, 90, '#a8705e'),
  night: sky('#86a6ff', 1.5, [0.4, 0.55, -0.6], '#5876d0', '#23284f', 0.55, '#1d2850', 24, 62, '#1b3566'),
};
const PALE = '#e6bf83';
const BARK = '#7a5238';
const WOODS = {
  fir: [
    ['#3f7a5c', '#4f8f68'],
    ['#36705f', '#478672'],
  ],
  birch: [
    ['#d9a92f', '#ecc551'],
    ['#b9b548', '#d2cc62'],
  ],
};
const FIRE = [0, 0, 0];
const GRASS = '#80a865';

/** Places in a pile of logs: four, on them three, and so on. */
const PILE = [4, 3, 2, 1].flatMap((n, y) => Array.from({ length: n }, (_, i) => [i - (n - 1) / 2, y]));
/** The four neighbours of a field, one metre in each direction. */
const AROUND = [1, 0, -1, 0].map((dx, i) => [dx, [0, 1, 0, -1][i]]);
const { box, ball, cyl, cone, rock } = PART;
const GLOW = { mat: 'glow' };
const BOTH = { both: true };
const EYE = { both: true, limb: 'eye' };
const LEG = { both: true, limb: 'leg' };
const ARM = { both: true, limb: 'arm' };
const LYING = { turn: [90, 0, 0] };
const flames = (r, h, y) => [
  cone([0, y + h / 2, 0], [r * 1.5, h, r * 1.5], '#ff6a1a', GLOW),
  ...V.ring(r * 0.5, 5, y + h * 0.3).map((p, i) => cone(p, [r * 0.8, h * 0.65, r * 0.8], i % 2 ? '#ff8a2a' : '#ffd23f', GLOW)),
];
/** Round eyes under grumpy brows, and feet. */
const face = (y, z, k, feet, eye = '#ffffff') => [
  ball([0.17 * k, y, z], [0.24 * k, 0.26 * k, 0.12 * k], eye, { ...EYE, ...(eye === '#ffffff' ? {} : GLOW) }),
  ball([0.15 * k, y - 0.02, z - 0.06 * k], [0.1 * k, 0.13 * k, 0.07 * k], '#2b2b33', EYE),
  box([0.18 * k, y + 0.15 * k, z - 0.05 * k], [0.28 * k, 0.07 * k, 0.09 * k], '#3a3a33', { turn: [0, 0, 22], both: true }),
  ball([feet, feet * 0.4, -feet * 0.3], [feet * 1.2, feet * 0.8, feet * 1.7], '#5d4a3a', LEG),
];
/** A mouth with teeth that stick out from below. */
const fangs = (y, z, k) => [
  ball([0, y, z], [0.34 * k, 0.13 * k, 0.1 * k], '#4a2530'),
  cone([0.09 * k, y + 0.02, z - 0.05 * k], [0.07 * k, 0.12 * k, 0.07 * k], '#fff8e6', BOTH),
];
const trunks = (list, high) =>
  list.flatMap((x, i) => {
    const h = high + (i % 2) * 0.12;
    return [cyl([x, h / 2, 0], [0.33, h, 0.33], i % 2 ? '#a5764c' : '#94683f'), cone([x, h + 0.13, 0], [0.33, 0.26, 0.33], '#d8b07a')];
  });
const beam = (y, long = 1.66) => box([0, y, 0.19], [long, 0.14, 0.09], '#6e4a2f');
const shield = (x, color) => [
  cyl([x, 0.95, -0.21], [0.62, 0.08, 0.62], color, LYING),
  cyl([x, 0.95, -0.24], [0.44, 0.07, 0.44], '#f1e3c6', LYING),
  ball([x, 0.95, -0.28], [0.18, 0.18, 0.12], '#c9ccd2'),
];
const troll = (color, moss) => [
  ball([0, 0.86, 0], [1.3, 1.35, 1.1], color),
  ball([0, 0.76, -0.22], [0.95, 1, 0.8], '#d3d6b4'),
  ball([0, 1.66, -0.14], [0.86, 0.76, 0.78], color),
  ball([0, 1.56, -0.58], [0.28, 0.27, 0.34], '#d98c70'),
  ...V.ring(0.22, 6, 2).map(([x, y, z]) => ball([x, y, z - 0.08], [0.34, 0.26, 0.34], moss)),
  ball([0.7, 0.78, -0.2], [0.38, 1, 0.42], color, ARM),
  ball([0.72, 0.28, -0.3], [0.44, 0.38, 0.46], color, ARM),
  ...fangs(1.4, -0.5, 1.1),
  ...face(1.76, -0.46, 0.95, 0.33, '#ffb347'),
];
/** What one carries on the back. */
const load = (n) => [
  [1, 1, 0.6],
  ...PILE.slice(0, n).flatMap(([x, y]) => {
    const at = [0, 0.12 + y * 0.19, x * 0.21];
    return [cyl(at, [0.21, 0.9, 0.21], BARK, { turn: [0, 0, 90] }), cyl(at, [0.16, 0.94, 0.16], PALE, { turn: [0, 0, 90] })];
  }),
];
/** The size, and the parts. They look to -z: a wall stands with its shields to the outside. */
const MODELS = {
  fir: [
    [2.5, TALL - CUT, 2.5],
    cyl([0, 0.55, 0], [0.42, 1.1, 0.42], BARK),
    ...[0, 1, 2, 3].map((i) => cone([0, 1.2 + i * 0.87, 0], [2.5 - i * 0.52, 1.5, 2.5 - i * 0.52], i % 2 ? 'B' : 'A')),
  ],
  birch: [
    [2.5, TALL - CUT, 2.5],
    cyl([0, 1.25, 0], [0.38, 2.5, 0.38], '#e4dccb'),
    ...[0.5, 1.1, 1.6].map((y, i) => cyl([0, y, 0], [0.39, 0.07 + (i % 2) * 0.05, 0.39], '#4a4540')),
    rock([0, 3.05, 0], [2.3, 2, 2.3], 'A'),
    rock([0.6, 2.55, 0.4], [1.4, 1.2, 1.4], 'B'),
    rock([-0.6, 2.65, -0.3], [1.5, 1.2, 1.5], 'A'),
    rock([0.05, 3.95, 0], [1.4, 1.1, 1.4], 'B'),
  ],
  log: [[0.3, 0.3, 1], cyl([0, 0.15, 0], [0.28, 0.96, 0.28], BARK, LYING), cyl([0, 0.15, 0], [0.23, 1, 0.23], PALE, LYING)],
  ...Object.fromEntries([2, 5, 8].map((n) => ['load' + n, load(n)])),
  hearth: [
    [2, 0.6, 2],
    ...V.ring(0.86, 9, 0.16).map((p, i) => rock(p, [0.52, 0.42 + (i % 3) * 0.06, 0.52], i % 2 ? '#8d8f98' : '#a3a5ab')),
    ...[0, 60, 120].map((a) => cyl([0, 0.24, 0], [0.24, 1.35, 0.24], '#5d3f2b', { turn: [82, a, 0] })),
    cyl([0, 0.02, 0], [1.6, 0.04, 1.6], '#4a4048'),
  ],
  flames: [[1, 1, 1], ...flames(0.5, 1, 0)],
  post: [
    [0.4, 1.9, 0.4],
    cyl([0, 0.86, 0], [0.38, 1.72, 0.38], '#7d5535'),
    cone([0, 1.86, 0], [0.38, 0.28, 0.38], '#d8b07a'),
    cyl([0, 1.35, 0], [0.41, 0.14, 0.41], '#d9c39a'),
  ],
  wall: [[2, 1.6, 0.6], ...trunks([-0.66, -0.33, 0, 0.33, 0.66], 1.36), beam(0.45), beam(1.05)],
  'wall-worn': [
    [2, 1.6, 0.6],
    ...trunks([-0.66, 0, 0.66], 1.1),
    cyl([-0.33, 0.3, 0], [0.33, 0.6, 0.33], '#94683f'),
    cyl([0.36, 0.4, -0.06], [0.31, 0.8, 0.31], '#a5764c', { turn: [-14, 0, 0] }),
    beam(0.45),
  ],
  wall2: [
    [2, 1.6, 0.6],
    ...trunks([-0.66, -0.33, 0, 0.33, 0.66], 1.44),
    beam(0.45),
    beam(1.1),
    box([0, 0.32, -0.2], [1.66, 0.2, 0.08], '#5b6470'),
    ...shield(-0.42, 'A'),
    ...shield(0.42, 'B'),
  ],
  // Over the heads. The leaves of the gate are things of their own, and turn around their outer edge.
  gate: [
    [2, 2.4, 0.5],
    box([0, 2.02, 0], [2.3, 0.22, 0.26], '#6e4a2f'),
    cone([1.3, 2.2, 0], [0.16, 0.5, 0.16], '#f1e3c6', { turn: [0, 0, -50], both: true }),
    ball([0, 2.02, -0.16], [0.3, 0.3, 0.12], '#d9a441'),
  ],
  leaf: [
    [1.7, 1.4, 0.3],
    ...[0.14, 0.4, 0.66].map((x, i) => box([x, 0.72, 0], [0.24, 1.25 + (i % 2) * 0.1, 0.13], i % 2 ? '#b98a57' : '#a5764c')),
    box([0.42, 0.4, -0.08], [0.78, 0.12, 0.07], '#5b6470'),
    box([0.42, 1.05, -0.08], [0.78, 0.12, 0.07], '#5b6470'),
  ],
  tower: [
    [1.5, 1.5, 1.5],
    ...[-0.58, 0.58].map((z) => cyl([0.58, 0.68, z], [0.22, 1.36, 0.22], '#7d5535', BOTH)),
    box([0, 0.75, 0.6], [1.5, 0.12, 0.08], '#6e4a2f', { turn: [0, 0, 38] }),
    box([0, 0.75, -0.6], [1.5, 0.12, 0.08], '#6e4a2f', { turn: [0, 0, -38] }),
    ...[-0.5, -0.17, 0.17, 0.5].map((x, i) => box([x, 1.43, 0], [0.31, 0.12, 1.5], i % 2 ? '#c39460' : '#b38450')),
    ...[0.3, 0.65, 1, 1.32].map((y) => box([0.72, y, 0], [0.1, 0.08, 0.6], PALE)),
    cyl([-0.66, 2.1, -0.66], [0.09, 1.4, 0.09], '#6e4a2f'),
    box([-0.36, 2.55, -0.66], [0.55, 0.4, 0.04], 'A'),
  ],
  torch: [
    [0.5, 1.6, 0.5],
    cyl([0, 0.65, 0], [0.13, 1.3, 0.13], '#6e4a2f'),
    cone([0, 1.28, 0], [0.42, 0.34, 0.42], '#4a4452', { turn: [180, 0, 0] }),
    rock([0, 0.08, 0], [0.5, 0.24, 0.5], '#8d8f98'),
  ],
  greyling: [
    [0.9, 1.1, 0.9],
    ball([0, 0.46, 0], [0.76, 0.72, 0.66], 'A'),
    ...[-26, 0, 28].map((a) => cone([-a / 110, 0.98, 0], [0.13, 0.46, 0.13], '#6b5a3e', { turn: [0, 0, a] })),
    ball([0.3, 0.86, 0.02], [0.24, 0.13, 0.16], '#7fae5a', { turn: [0, 0, 30] }),
    cyl([0.42, 0.42, -0.1], [0.1, 0.42, 0.1], '#6b5a3e', { turn: [30, 0, 30], ...ARM }),
    ...[-0.07, 0, 0.07].map((x) => cone([0.52 + x, 0.2, -0.22], [0.06, 0.2, 0.06], '#4c3f2b', { turn: [200, 0, x * 200], ...ARM })),
    ...fangs(0.36, -0.32, 0.8),
    ...face(0.56, -0.3, 0.9, 0.17, '#ffe066'),
  ],
  draugr: [
    [1, 1.6, 0.9],
    cyl([0, 0.55, 0], [0.62, 0.8, 0.5], '#5f7f86'),
    cone([0, 0.36, 0], [0.86, 0.6, 0.72], '#53707a'),
    ball([0, 1.12, 0], [0.62, 0.58, 0.56], '#b9c7a2'),
    ball([0, 1.3, 0.02], [0.68, 0.42, 0.62], '#8a8f9a'),
    cone([0.36, 1.46, 0], [0.13, 0.36, 0.13], '#f1e3c6', { turn: [0, 0, -34], both: true }),
    cone([0, 0.86, -0.22], [0.42, 0.46, 0.2], '#d8cf9e', { turn: [180, 0, 0] }),
    cyl([0.42, 0.72, -0.12], [0.16, 0.5, 0.16], '#5f7f86', { turn: [50, 0, 0], ...ARM }),
    ball([0.42, 0.55, -0.34], [0.2, 0.19, 0.2], '#b9c7a2', ARM),
    ...face(1.1, -0.25, 0.85, 0.18, '#9ff0ff'),
  ],
  puff: [
    [1.1, 0.9, 1],
    ...[
      [0, 0.42, 0, 0.8],
      [0.34, 0.36, 0.06, 0.55],
      [-0.34, 0.36, 0.06, 0.55],
      [0.08, 0.66, 0.08, 0.5],
    ].map(([x, y, z, w]) => ball([x, y, z], [w, w * 0.82, w], '#dfe9fb')),
    ball([0, 0.3, -0.4], [0.2, 0.2, 0.14], '#54627e'),
    // Two wisps to flap with.
    ball([0.6, 0.5, 0.1], [0.5, 0.16, 0.3], '#f4f8ff', { turn: [0, 0, 24], both: true, limb: 'wing' }),
    ...face(0.52, -0.36, 0.8, 0).slice(0, 3),
  ],
  pelter: [
    [1, 1.2, 0.9],
    ball([0, 0.5, 0], [0.8, 0.84, 0.72], '#b98a5e'),
    ball([0, 0.42, -0.14], [0.56, 0.58, 0.5], '#ead2a6'),
    cone([0, 1.06, 0.03], [0.62, 0.52, 0.62], '#7a5a9a', { turn: [-8, 0, 0] }),
    ball([0.44, 0.7, -0.1], [0.2, 0.46, 0.2], '#b98a5e', { turn: [-30, 0, -24], ...ARM }),
    ball([0.52, 0.94, -0.24], [0.34, 0.3, 0.34], '#c55fb0', { limb: 'arm' }),
    ...fangs(0.46, -0.36, 0.7),
    ...face(0.66, -0.32, 0.85, 0.18, '#ffb0f0'),
  ],
  troll: [[1.9, 2.1, 1.5], ...troll('#8fae9a', '#4f8f55')],
  old: [
    [1.9, 2.1, 1.5],
    ...troll('#a79bb0', '#dfe6ee'),
    cone([0, 1.12, -0.6], [0.62, 0.9, 0.3], '#eef1f5', { turn: [176, 0, 0] }),
    ball([0.52, 1.7, -0.1], [0.24, 0.42, 0.16], '#a79bb0', BOTH),
  ],
  turnip: [[0.4, 0.5, 0.4], ball([0, 0.2, 0], [0.38, 0.36, 0.38], '#d774bd'), cone([0, 0.42, 0], [0.2, 0.24, 0.2], '#5bb450')],
  // Longer than a real one, so that one sees it from above.
  arrow: [
    [0.24, 0.16, 1.2],
    cyl([0, 0.08, 0], [0.06, 1.05, 0.06], '#f1e3c6', LYING),
    cone([0, 0.08, -0.54], [0.15, 0.2, 0.15], '#5b6470', { turn: [-90, 0, 0] }),
    box([0, 0.08, 0.44], [0.24, 0.03, 0.24], '#ff6a4a'),
  ],
  bundle: [
    [0.6, 0.4, 0.9],
    ...[-0.14, 0, 0.14].flatMap((x) => [
      cyl([x, 0.14, 0], [0.07, 0.8, 0.07], '#f1e3c6', LYING),
      box([x, 0.14, 0.36], [0.16, 0.12, 0.2], '#ff6a4a'),
      cone([x, 0.14, -0.42], [0.12, 0.16, 0.12], '#5b6470', { turn: [-90, 0, 0] }),
    ]),
    box([0, 0.14, 0.05], [0.46, 0.18, 0.12], '#8a5a3c'),
  ],
  buckler: [
    [1, 1, 0.2],
    cyl([0, 0.5, 0], [1, 0.1, 1], 'A', LYING),
    cyl([0, 0.5, -0.04], [0.7, 0.09, 0.7], '#f1e3c6', LYING),
    ball([0, 0.5, -0.1], [0.28, 0.28, 0.18], '#c9ccd2'),
  ],
  cone: [[0.4, 0.5, 0.4], cone([0, 0.25, 0], [0.38, 0.5, 0.38], '#8a5a3c'), cone([0, 0.36, 0], [0.26, 0.34, 0.26], '#b07a4e')],
  eyes: [[0.6, 0.2, 0.1], ball([0.17, 0.1, 0], [0.18, 0.2, 0.08], '#ffe066', { ...BOTH, ...GLOW })],
  prints: [[0.8, 0.03, 1.8], ...[-0.6, 0, 0.6].map((z, i) => ball([i % 2 ? 0.2 : -0.2, 0, z], [0.24, 0.04, 0.38], '#4f6a42'))],
  jetty: [
    [3, 0.4, 5],
    ...[-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2].map((z, i) => box([0, 0.2, z], [2.8, 0.1, 0.44], i % 2 ? '#a88560' : '#98764f')),
    ...[-2, 2].map((z) => cyl([1.35, -0.4, z], [0.2, 1.7, 0.2], '#6e4a2f', BOTH)),
  ],
  chest: [
    [1.1, 0.9, 0.8],
    box([0, 0.32, 0], [1.1, 0.56, 0.8], '#8a5a3c'),
    cyl([0, 0.6, 0], [0.8, 1.1, 0.62], 'A', { turn: [0, 0, 90] }),
    box([0, 0.55, -0.42], [0.22, 0.26, 0.06], '#ffd23f'),
  ],
};

const even = (v) => 2 * Math.round(v / 2);
const clock = (secs) => Math.floor(secs / 60) + ':' + String(Math.floor(secs % 60)).padStart(2, '0');
/** The ground is a grid of whole metres. Both numbers are even in the middle of a field of 2 x 2, one is odd on the side
 *  between two fields, and both are odd in a corner, where a post stands. So nothing can overlap. */
const snap = (kind, [x, , z]) => {
  const [X, Z] = [even(x), even(z)];
  if (!PIECES[kind].edge) return [X, 0, Z];
  const [dx, dz] = [x - X, z - Z];
  return Math.abs(dx) > Math.abs(dz) ? [X + (dx < 0 ? -1 : 1), 0, Z] : [X, 0, Z + (dz < 0 ? -1 : 1)];
};
const key = ([x, , z]: Point) => x + ',' + z;
/** Along x it looks to the north or the south, else to the west or the east; always away from the fire. */
const facing = ([x, , z]) => (x % 2 ? (x < 0 ? 90 : -90) : z < 0 ? 0 : 180);
const across = (p: Point) => (p[0] % 2 ? [1, 0, 0] : [0, 0, 1]);

defineGame({
  name: 'One More Night',
  about:
    'Keep the fire by the fjord alive, all together. By day you cut trees, carry the wood home and build. By night the wood comes to put the fire out. Hold three nights to win, and then see how many more you can.',
  story: `
    You are vikings with a fire by the fjord, and at night the wood itself comes to put it out.
    Aim: keep the fire burning, all together. A few nights are a win, and after that it goes on for as long as you can.

    1. By day all cut trees and carry the logs home. The wood belongs to everybody: it feeds the fire, and all is built out of it.
    2. A tree falls away from who cuts it, takes others along, and knocks down who stands under it.
    3. Around the fire one builds walls, gates, towers and torches, not too close to it and not too far away.
    4. In the evening eyes and footprints show from which sides they will come. Most nights have something special.
       It is dark away from the fire, and there one sees their eyes first.
    5. By night they go for the fire, and for who stands near them. Axe, bow and shield hold them off, and a tower helps.
       Later nights bring new kinds: some fly over walls, some throw, some break walls. Now and then the biggest troll comes.
    6. At dawn what is left of them melts, and some trees grow again. On some days traders come: one of two gifts, for wood.

    Tense: wood for the fire, or for the walls? One more tree, or home before it gets dark?
    The end: only when the fire is out. It burns faster every day, and the nights get harder without an end, so that day comes.
    Who has no hearts left sits down until a friend helps, or gets up alone after a longer while. The score is mostly the time.
    Never: fighting each other. Somebody who is out for good. A night without a sign of where they come from. Blood: they are leaves.
  `,
  realm: 'arcade',
  costume: 'viking',
  camera: 'top',
  rating: 'everyone',
  music: 'cosy',
  endless: true,
  scores: 'time',
  players: { min: 1, max: 8, fill: 4 },
  duration: 0,
  use: [felling(), rescue({ secs: 2, alone: 13 }), bounds({ size: [2 * EDGE[0], 33.4], at: [0, 0, EDGE[1] - 16.7] })],
  settings: { hard: { type: 'choice', label: 'The nights are', default: 'Normal', options: ['Easy', 'Normal', 'Hard'] } },
  controls: [
    { key: 'Click', label: 'Axe. For the bow: hold, aim, let go' },
    { key: 'Right click', label: 'Hold up the shield. While you build: take down' },
    { key: 'Wheel', label: 'Axe or bow, and what to build' },
    { key: 'Q', label: 'Build, repair, make a wall stronger' },
    { key: 'E', label: 'Feed the fire, climb, trade' },
  ],
  tags: ['co-op', 'survival', 'building'],

  setup(game) {
    game.models(MODELS, { prefix: 'omn-' });
    // Higher than one sees, so that a tree has a body.
    for (let cut = 0; cut < 5; cut++)
      game.model('omn-stump' + cut, { size: [0.8, 1.6, 0.8], parts: game.stump(cut, { wide: 0.46, high: CUT, root: [0.8, 0.26], bark: 'A', wood: PALE }) });
    const s: any = { day: 0, night: false, t: 0, wood: 6, fuel: 80, trees: [], falls: [], loose: [], arrows: [], pieces: new Map(), posts: new Map() };
    game.state = Object.assign(s, { foes: [], queue: [], shots: [], sides: [], signs: [], has: {}, beat: 0, touched: -99, warned: 0 });
    s.hard = { Easy: 0.65, Normal: 1, Hard: 1.4 }[game.settings.hard];
    this.land(game);
    for (let i = 0; i < 46; i++) this.plant(game, 1, i < 5 ? 7 : 12.4);
    game.players.forEach((p, i) => {
      p.maxHp = p.hp = HEARTS;
      Object.assign(p.data, {
        load: 0,
        kind: 'wall',
        tool: 'axe',
        builds: false,
        arrows: QUIVER,
        guard: GUARD,
        up: false,
        extra: 0,
        did: { trees: 0, built: 0, foes: 0, helps: 0 },
      });
      this.arm(p);
      p.mark('#ffe9a8');
    });
    game.spawnPoints = V.ring(3.6, 8, 0.1);
    game.world({ ...SKY.dawn, height: 17.5, air: 'leaves', move: { speed: 5, sprint: 5, jump: 0 }, ground: { on: false }, sky: { stars: false } });
    game.world({ water: { on: true, level: -0.7, waves: 0.12, flow: 0.4 } });
  },
  /** What is in the hands: the axe, the bow, or nothing while one builds. */
  arm(p: Player) {
    const { tool, builds, arrows } = p.data;
    if (builds) p.give(null);
    else if (tool === 'bow') p.give({ kind: 'bow', model: 'bow', damage: 0, cooldown: 0.8, ammo: arrows });
    else p.give({ kind: 'melee', model: 'axe', damage: 0, range: 0.5, cooldown: 0.5, push: 0, stun: 0, auto: true });
  },
  take(p: Player, tool: string, builds = false) {
    const d = p.data;
    if (p.down || (d.tool === tool && d.builds === builds)) return;
    Object.assign(d, { tool, builds });
    this.arm(p);
    p.sound('click');
  },
  land(game: Game) {
    const s = game.state;
    // The land ends at the fjord.
    // One floor to walk on, and what one sees of it.
    game.spawn({ shape: 'none', solid: true, pos: [0, -2, 24], size: [170, 2, 77] });
    game.spawn({ pos: [0, -2, 25.9], size: [170, 2, 73], color: GRASS, solid: false });
    // Lighter and darker places, and a shore that is not a straight line.
    const disc = (x, y, z, w, color) =>
      game.spawn({ shape: 'cyl', pos: [x, y - 0.4, z], size: [w, 0.4, w * rand(0.5, 0.9)], turn: rand(-25, 25), color, solid: false });
    for (let i = 0; i < 24; i++)
      disc(-36 + (i % 6) * 14 + rand(5), 0.015 + i * 0.001, -5 + Math.floor(i / 6) * 9 + rand(4), rand(5, 9), i % 2 ? '#86b06a' : '#789f60');
    for (let x = -40; x < 41; x += 3.4) disc(x + rand(1), -0.004 - rand(0.01), -10.4, rand(3, 5.5), GRASS);
    game.spawn({ pos: [0, -0.52, -12.1], size: [170, 0.5, 4.4], color: '#dcc89a', solid: false });
    game.spawn({ pos: [0, -1.55, -15], size: [170, 1, 4], tilt: [-14, 0, 0], color: '#cdb98c', solid: false });
    game.spawn({ shape: 'cyl', pos: [0, -0.46, 0], size: [8.4, 0.5, 8.4], color: '#a58f66', solid: false });
    game.spawn({ model: 'omn-hearth', pos: FIRE, solid: true });
    s.fire = game.spawn({ model: 'omn-flames', pos: [0, 0.2, 0], reach: 2.4, light: { color: '#ff9a4a', power: 9, range: 14 } });
    s.pile = PILE.map(([x, y]) => game.spawn({ model: 'omn-log', pos: [2.35, y * 0.26, x * 0.31], turn: 90, size: [0.32, 0.32, 1.2], hidden: true }));
    game.spawn({ shape: 'none', solid: true, pos: [2.35, 0, 0], size: [1.2, 0.9, 1.3] });
    game.spawn({ model: 'omn-jetty', pos: [7, 0, -14.6] });
    // Where the land ends for people: a fence, and dark woods behind it.
    const [wide, south] = EDGE;
    for (const k of [-1, 1]) {
      game.fence([k * wide, 0, -11.5], [k * wide, 0, south], { color: '#7a5236' });
      game.spawn({ pos: [k * (wide + 31), -0.95, south / 2 - 5.5], size: [62, 1, south + 11], color: '#4d6e45', solid: false });
    }
    game.fence([-wide, 0, south], [wide, 0, south], { color: '#7a5236' });
    game.spawn({ pos: [0, -0.95, south + 19], size: [2 * wide + 124, 1, 38], color: '#4d6e45', solid: false });
    const deco = (model, x, z, more) => game.spawn({ model, pos: [x, 0, z], turn: rand(360), solid: false, ...more });
    for (let i = 0; i < 74; i++) {
      const p = [rand(-38, 38), 0, rand(-11, 34)];
      const wood = chance(0.75) ? 'fir' : 'birch';
      const [color, color2] = pick(WOODS[wood]);
      if (Math.abs(p[0]) > 24 || p[2] > 22) deco('omn-' + wood, p[0], p[2], { size: V.scale([2.5, TALL, 2.5], rand(0.9, 1.35)), color, color2 });
    }
    for (let i = 0; i < 40; i++)
      deco('flower', (i % 2 ? 1 : -1) * rand(12, 23), rand(-9.5, 19), { size: [0.35, 0.45, 0.35], color: pick(['#ffffff', '#f3d35c', '#c79ae0']) });
    for (let i = 0; i < 16; i++) deco('rock', rand(-36, 36), rand(-13.6, -11.4), { size: V.scale([1, 0.7, 1], rand(0.4, 0.9)), color: '#9a9ca6' });
    for (let i = 0; i < 7; i++)
      deco('rock', 0, 0, {
        pos: [-30 + i * 10 + rand(4), -1, rand(-33, -23)],
        size: V.scale([4, 2.4, 3.4], rand(0.7, 1.4)),
        color: '#7f8894',
      });
  },
  start(game) {
    this.dawn(game);
  },

  // --- Day and night ---
  /** What a night brings grows with the people; a bot counts for less than one. */
  crowd: (game: Game) => game.players.reduce((n, p) => n + (p.isBot ? 0.9 : 1), 0.35),
  dawn(game: Game) {
    const s = game.state;
    Object.assign(s, { day: s.day + 1, night: false, t: 0, queue: [], omen: null, warned: 0 });
    game.world({ ...SKY.noon, fade: 26, air: 'leaves' });
    game.music({ style: 'cosy' });
    if (s.day > 1) {
      game.sound('fanfare');
      const held = s.day - 1;
      const sub =
        held === ENOUGH
          ? 'You have won. How many more can you hold?'
          : held < ENOUGH
            ? ENOUGH - held + ' more to win'
            : 'What is left of them melts in the sun';
      game.banner(held + (held > 1 ? ' nights' : ' night') + ' held!', { sub, color: '#ffd23f', secs: 4 });
    } else game.banner('Cut trees, and build before the night', { sub: 'The wood goes to the fire, and is for all', color: '#ffd23f', secs: 4 });
    for (const e of s.foes) {
      game.fx('smoke', e.thing.pos, { color: '#eaf3ff', size: 0.9 });
      e.thing.moveTo(V.add(e.thing.pos, [0, -2.4 * e.big, 0]), 2.2).remove(2.2);
    }
    s.foes = [];
    for (const t of s.trees) if (t.state === 'gone') t.stump.remove();
    s.trees = s.trees.filter((t) => t.state !== 'gone');
    const back = 7 + Math.round(2.6 * game.players.length);
    for (let i = 0; i < back && s.trees.length < 50; i++) this.plant(game, 0.1, 12.4);
    if (s.day === 3 || (s.day > 4 && !s.ship && chance(0.6))) this.traders(game);
    else s.ship = null;
  },
  /** Who comes tonight, and from where. */
  evening(game: Game) {
    const s = game.state;
    s.warned = 1;
    const grumble = s.day % 5 === 0;
    const can = OMENS.filter((o) => o !== s.last && (o.from ?? 1) <= s.day && (o.to ?? 99) >= s.day);
    const omen = (s.omen = s.last = s.day === 1 ? OMENS[1] : pick(can));
    const many = omen.sides ?? (s.day < 3 ? 1 : randInt(2, 3));
    const names = Object.keys(SIDES);
    s.sides = shuffle(names).slice(0, many);
    const kinds = Object.keys(FOES).filter((k) => FOES[k].from <= s.day && (!omen.only || omen.only.includes(k)));
    const fresh = Object.values(FOES).find((f) => f.from === s.day)?.says;
    // More every night, without an end. What is too much for the clearing makes them stronger.
    const much = this.crowd(game) * Math.max(1, 1 + 0.07 * (game.players.length - 4)) * (2.6 + 2.2 * s.day) * 1.12 ** (s.day - 1) * (omen.much ?? 1) * s.hard;
    const list = grumble ? ['old'] : [];
    for (let left = much - (grumble ? FOES.old.price : 0); left > 0; left -= FOES[list.at(-1)].price) list.push(pick(kinds));
    const most = 22 + 3 * game.players.length;
    s.tough = Math.max(1, list.length / most) * (1 + 0.05 * (s.day - 1));
    s.queue = list.slice(0, most).map((kind, i, all) => ({ kind, side: s.sides[i % s.sides.length], at: kind === 'old' ? 6 : 1 + (i / all.length) * 34 }));
    const text = omen.sides === 5 ? 'every side' : s.sides.join(' and the ');
    game.banner(grumble ? 'Old Grumble is awake' : 'They come from ' + (omen.sides === 5 ? '' : 'the ') + text, {
      sub: grumble ? 'The biggest troll of the fjord, from the ' + s.sides[0] : fresh || omen.text || 'Eyes shine between the trees',
      color: '#ffb14a',
      secs: 5,
    });
    game.sound('horn');
    game.world({ ...SKY.evening, fade: 12 });
    for (const side of s.sides) {
      const at = (far, off) => this.outside(side, far, off);
      for (const off of omen.sides === 5 ? [0] : [-11, -4, 4, 11]) {
        const pos = at(14 + rand(2), off);
        const eyes = game.spawn({ model: 'omn-eyes', pos: V.add(pos, [0, 0.8 + rand(0.7), 0]), turn: V.turn(pos, FIRE), size: [0.9, 0.3, 0.12] });
        s.signs.push(eyes);
      }
      for (const far of [13.5, 15.5, 17.5])
        s.signs.push(
          game.spawn({ model: 'omn-prints', pos: V.add(at(far, rand(-4, 4)), [0, 0.02, 0]), turn: V.turn(at(far, 0), FIRE), size: [1.1, 0.05, 1.9] }),
        );
    }
  },
  outside(side, far, off = 0) {
    const [x, , z] = V.go(FIRE, SIDES[side] + off, far);
    return [clamp(x, -22, 22), 0, clamp(z, -9, 19.5)];
  },
  dusk(game: Game) {
    const s = game.state;
    Object.assign(s, { night: true, t: 0, warned: 0 });
    for (const t of s.signs) t.remove(6);
    s.signs = [];
    game.music({ style: 'tense', energy: 0.55 });
    game.sound('roar', null, { volume: 0.5 });
    game.world({ air: s.omen.fog ? 'snow' : 'fireflies' });
    if (s.ship) this.farewell(game);
  },
  /** The clock of the world. */
  turnOn(game: Game, dt: number) {
    const s = game.state;
    s.t += dt;
    if (!s.night) {
      if (!s.warned && s.t > DAY - EVENING) this.evening(game);
      if (s.warned === 1 && s.t > DAY - 9) {
        s.warned = 2;
        game.world({ ...SKY.night, ...(s.omen.fog ? { fog: { color: '#8f9fc4', near: 14, far: 34 } } : {}), fade: 13 });
      }
      if (s.t > DAY) this.dusk(game);
      return;
    }
    if (!s.warned && s.t > NIGHT - 9) {
      s.warned = 1;
      game.world({ ...SKY.dawn, fade: 10 });
    }
    if (s.t > NIGHT) this.dawn(game);
  },
  tick(game, dt) {
    const s = game.state;
    if (!game.playing) return;
    s.beat++;
    if (!s.over) {
      this.turnOn(game, dt);
      s.fuel = Math.min(100, s.fuel - dt * 0.5 * (s.has.oil ? 0.5 : 1) * (1 + 0.04 * (s.day - 1)));
      if (s.fuel <= 0) this.lose(game);
    }
    if (s.beat % 6 === 0 && !s.over) this.glow(game);
    const falls = s.falls;
    s.falls = [];
    for (const f of falls) game.topple(f, dt) ? s.falls.push(f) : this.lands(game, f);
    game.players.forEach((p, i) => {
      if (p.input.primary && p.data.tool === 'axe' && !p.data.builds) this.act(game, p);
      this.guards(game, p, dt);
      if ((s.beat + i) % 3 === 0) this.live(game, p, dt * 3);
    });
    if (s.over) return;
    if (s.queue.length && s.queue[0].at < s.t && s.night) this.enter(game, s.queue.shift());
    for (const e of s.foes) if ((s.beat + e.id) % 6 === 0 && e.hp > 0) this.walk(game, e, dt * 6);
    s.foes = s.foes.filter((e) => e.hp > 0);
    for (const o of s.shots) this.fly(game, o, dt);
    s.shots = s.shots.filter((o) => o.t < 1);
    for (const a of s.arrows) this.flight(game, a, dt);
    s.arrows = s.arrows.filter((a) => a.left > 0);
    if (s.beat % 10 === 0) for (const t of s.trees) if (t.state === 'young') this.swell(t, Math.min(1, t.size + 0.012));
  },
  /** What one sees of the fire and the wood that is there. The score is the time, and a little for what one does. */
  glow(game: Game) {
    const s = game.state;
    const k = 0.35 + 0.011 * Math.max(0, s.fuel) + 0.05 * Math.sin(s.beat * 0.5);
    s.fire.size = [k * 1.5, k * 1.7, k * 1.5];
    if (s.beat % 30 === 0) {
      // At night it is what one sees by, so a low fire is dark as well.
      s.fire.light = { color: '#ff9a4a', power: (2 + 0.09 * s.fuel) * (s.night ? 3.4 : 1), range: 6 + (s.night ? 0.2 : 0.1) * s.fuel };
      s.pile.forEach((t, i) => (t.hidden = s.wood < 1 + i * 5));
      for (const e of s.signs) if (e.model === 'omn-eyes') e.hidden = chance(0.12);
      s.fire.use = s.wood && s.fuel < 92 ? 'Put wood on the fire' : null;
      if (s.fuel < 25 && s.beat % 240 === 0) game.banner('The fire is going out!', { sub: 'It needs wood', color: '#ff7a5a', secs: 2 });
    }
    for (const p of game.players) p.score = Math.floor(game.time) + Math.floor(Math.min(p.data.extra / 4, 8 * s.day));
    for (const o of s.pieces.values()) if (o.kind === 'gate') this.swingGate(game, o);
  },
  lose(game: Game) {
    const s = game.state;
    const secs = Math.floor(game.time);
    Object.assign(s, { over: true, fuel: 0 });
    game.world({ sun: { intensity: 0.35 }, ambient: { intensity: 0.7 }, fade: 2 });
    s.fire.hidden = true;
    s.fire.use = null;
    s.fire.light = null;
    game.fx('smoke', FIRE, { size: 3 });
    game.sound('lose');
    // All look at where the fire was.
    game.slow(0.3, 1.5);
    for (const p of game.players) p.camera({ at: [0, 6, 9], to: [0, 0.6, 0] });
    const top = (what) => best(game.players, (p) => p.data.did[what]);
    const proud = { trees: 'cut the most trees', built: 'built the most', foes: 'sent the most of them home', helps: 'helped the most friends up' };
    for (const [what, text] of Object.entries(proud)) if (top(what).data.did[what]) game.feed(top(what).name + ' ' + text + ': ' + top(what).data.did[what]);
    game.banner('The fire is out', {
      sub: clock(secs) + ' by the fjord. ' + (s.day - 1) + (s.day === 2 ? ' night' : ' nights') + ' held',
      color: '#ffb14a',
      secs: 4,
    });
    const reason = 'The fire went out on day ' + s.day + ', after ' + clock(secs) + ' minutes';
    game.after(4.5, () => game.end({ winners: s.day > ENOUGH ? game.players : [], reason }));
  },

  // --- Trees and wood ---
  plant(game: Game, size, inner) {
    const { trees, pieces } = game.state;
    for (let i = 0; i < 30; i++) {
      const p = [rand(-21.5, 21.5), 0, rand(-9.5, 19)];
      const far = V.len(p);
      if (far < inner || (inner < 9 && far > 12) || trees.some((t) => V.flat(t.p, p) < 2.1)) continue;
      if ([...pieces.values()].some((o) => V.flat(o.p, p) < 2)) continue;
      const wood = chance(0.72) ? 'fir' : 'birch';
      const [color, color2] = pick(WOODS[wood]);
      const t: any = { p, k: rand(0.85, 1.12), dmg: 0, color, state: 'young' };
      t.stump = game.spawn({ model: 'omn-stump0', pos: p, color: wood === 'fir' ? BARK : '#cdc4b2', data: t });
      t.top = game.spawn({ model: 'omn-' + wood, turn: rand(360), color, color2 });
      this.swell(t, size);
      return trees.push(t);
    }
  },
  swell(t, size) {
    const k = t.k * size;
    Object.assign(t, { size, state: size < 1 ? 'young' : 'up' });
    t.stump.size = [0.8 * k, 1.6 * k, 0.8 * k];
    t.stump.solid = size === 1 && 'cyl';
    t.top.size = [2.5 * k, (TALL - CUT) * k, 2.5 * k];
    t.top.pos = V.at(t.p, CUT * k);
  },
  /** How deep the notch is, as game.stump counts it. */
  hew(t, cut) {
    const { size } = t.stump;
    t.stump.model = 'omn-stump' + cut;
    t.stump.size = size;
  },
  notch(game: Game, t, n, d) {
    t.dmg += n;
    if (t.dmg === n) t.stump.turn = V.turn(d);
    this.hew(t, Math.min(3, t.dmg));
    t.top.tilt = V.lean(V.turn(d), 0.5 * t.dmg, t.top.turn);
    t.top.during(0.2, { shake: 0.8 });
    game.woodSound('chop', t.p, { volume: 0.6 });
  },
  fell(game: Game, t, d, by, w = 0.35) {
    const { k } = t;
    t.state = 'falls';
    t.stump.solid = false;
    this.hew(t, 4);
    by.data.did.trees++;
    by.data.extra++;
    game.woodSound('creak', t.p);
    const meets = game.state.trees
      .filter((o) => o !== t && o.state === 'up')
      .map((o) => ({ o, far: V.flat(o.p, t.p), v: V.sub(o.p, t.p) }))
      .filter(({ far, v }) => far < TALL * k && V.dot(v, d) > 0.3 && Math.abs(v[0] * d[2] - v[2] * d[0]) < 1.1);
    const f: any = { t, d, by, thing: t.top, at: t.p, k, tall: TALL * k, foot: CUT * k, a: 0.07, w, meets };
    // It takes along who has a notch, and cuts one into who has none.
    f.onMeet = ({ o }) => {
      if (o.state !== 'up') return;
      if (o.dmg > 0) this.fell(game, o, f.d, by, f.w * 0.8);
      else this.notch(game, o, 1, f.d);
    };
    f.onHead = (p, side) => {
      if (p.wait('flat')) return;
      p.effect('flat', 3);
      p.hit({ dir: side, push: 5, up: 0, stun: 1.2, sound: 'squish' });
    };
    game.state.falls.push(f);
  },
  lands(game: Game, { t, d, by }) {
    const s = game.state;
    t.top.remove();
    t.state = 'gone';
    game.woodSound('crash', V.go(t.p, d, 2), { volume: 0.7 });
    game.impact(V.go(t.p, d, 2.6 * t.k), { size: 1.3, color: '#e9dcb8', sound: 'hammer', volume: 0.3 });
    for (const far of [2, 3, 4]) {
      const at = V.go(t.p, d, far * t.k);
      game.fx('paint', V.add(at, [0, 0.6, 0]), { color: t.color, size: 1.3 });
      for (const e of s.foes) if (V.flat(e.thing, at) < 1.2) this.hit(game, e, by, 3);
    }
    for (let i = 0; i < 4; i++) {
      const at = V.add(V.go(t.p, d, (0.9 + i) * t.k), [rand(-0.4, 0.4), 0, rand(-0.4, 0.4)]);
      // Never over the fence, where nobody comes to it.
      const pos = [clamp(at[0], -22, 22), at[1], clamp(at[2], -12, 19.5)];
      s.loose.push(this.log(game, pos));
    }
    while (s.loose.length > 60) s.loose.shift().remove();
  },
  log: (game: Game, pos: Point) => game.spawn({ model: 'omn-log', pos, turn: rand(360), size: [0.36, 0.36, 1.05], touch: 0.4, tag: 'wood' }),
  onTouch(game, { player: p, thing }) {
    const s = game.state;
    if (thing.tag === 'drop') return this.finds(p, thing);
    if (thing.tag !== 'wood') return;
    if (p.down || p.data.load >= LOAD) return false;
    thing.remove();
    s.loose = s.loose.filter((t) => t !== thing);
    this.carry(game, p, p.data.load + 1);
    p.sound('pop', { volume: 0.5 });
    if (p.data.load === LOAD) p.tip('That is all you can carry. Bring it to the fire');
  },
  /** Who needs nothing leaves it there for the others. */
  finds(p: Player, thing: Thing) {
    const d = p.data;
    const heart = thing.data === 'heart';
    if (p.down || (heart ? p.hp >= p.maxHp : d.arrows >= QUIVER)) return false;
    if (heart) p.hp = Math.min(p.maxHp, p.hp + 1);
    else {
      d.arrows = Math.min(QUIVER, d.arrows + EACH);
      if (d.tool === 'bow' && !d.builds) p.setAmmo(d.arrows);
    }
    p.sound('powerup', { volume: 0.5 });
    thing.remove();
  },
  carry(game: Game, p: Player, n) {
    const d = p.data;
    d.load = n;
    const model = n && 'omn-load' + (n < 3 ? 2 : n < 6 ? 5 : 8);
    if (d.pack?.model === model) return;
    d.pack?.remove();
    d.pack = model ? game.spawn({ model }).attach(p, [0, 0.55, 0.42], { turns: false }) : null;
  },

  // --- Building ---
  /** What would happen here: a repair, a stronger wall, or something new; bad says why not. */
  plan(game: Game, p: Player, at, kind = p.data.kind) {
    const s = game.state;
    const worn = p.nearest([...s.pieces.values()].filter((o) => (o.hp < o.max || o.out) && V.flat(o.p, at) < 1.3).map((o) => o.thing));
    if (worn) return this.pay(s, { o: worn.data, p: worn.data.p, kind: worn.data.kind, cost: 1, says: 'Repair' });
    const to = snap(kind, at);
    const o = s.pieces.get(key(to));
    const { cost, edge, more } = PIECES[kind];
    if (o?.kind === 'wall' && o.level === 1 && kind === 'wall') return this.pay(s, { o, p: to, kind, cost: more.cost, says: 'Stronger' });
    const plan: any = { p: to, kind, cost, says: PIECES[kind].name };
    const wide = Math.max(Math.abs(to[0]), Math.abs(to[2]));
    const [nx, , nz] = across(to);
    const inside = (q, gap) => (edge ? Math.abs(q[0] - to[0]) < (nx ? gap : 1.35) && Math.abs(q[2] - to[2]) < (nz ? gap : 1.35) : V.flat(q, to) < gap + 0.6);
    if (o) plan.bad = 'There is something already';
    else if (wide < (edge ? 3 : 4)) plan.bad = 'Leave some room around the fire';
    else if (V.len(to) > LIMIT || to[2] < -9) plan.bad = 'Too far away from the fire';
    else if (s.trees.some((t) => t.state !== 'gone' && inside(t.p, 0.75))) plan.bad = 'A tree is in the way';
    else if (game.players.some((q) => !q.isBot && q.pos[1] < 1 && inside(q.pos, 0.5))) plan.bad = 'Somebody stands there';
    return this.pay(s, plan);
  },
  pay: (s, plan) => (!plan.bad && s.wood < plan.cost ? { ...plan, bad: 'It takes ' + plan.cost + ' wood', poor: true } : plan),
  /** Where one points, but not farther than one can reach. */
  aim(p: Player) {
    const v = p.cursor ? V.sub(p.cursor, V.at(p)) : V.scale(V.dir(p.turn), 2);
    const far = Math.hypot(v[0], v[2]);
    return V.add(V.at(p), V.scale(far > 0.1 ? [v[0] / far, 0, v[2] / far] : V.dir(p.turn), clamp(far, 1.3, REACH)));
  },
  build(game: Game, p: Player, at, kind) {
    const s = game.state;
    if (p.down || s.over || !p.ready('build', 0.16)) return;
    const { bad, o, cost, p: to, kind: k } = this.plan(game, p, at, kind);
    if (bad) return p.isBot || p.tip(bad);
    s.wood -= cost;
    if (!p.isBot) s.touched = game.time;
    p.emote('hammer', 0.5);
    game.fx('dust', V.add(to, [0, 0.4, 0]), { size: 0.8, sound: 'hammer', volume: 0.7 });
    if (o && (o.hp < o.max || o.out)) {
      Object.assign(o, { hp: Math.min(o.max, o.hp + 13), out: false });
      return this.show(game, o);
    }
    p.data.did.built++;
    p.data.extra++;
    const { hp, more } = PIECES[k];
    const nails = s.has.nails ? 1.6 : 1;
    if (o) {
      Object.assign(o, { level: 2, hp: more.hp * nails, max: more.hp * nails, by: p });
      return this.show(game, o);
    }
    // Bots go out of the way.
    for (const b of game.bots) if (V.flat(b, to) < 1.2) b.teleport(V.go(V.at(b), V.norm(V.sub(FIRE, to)), 1.1));
    this.raise(game, { kind: k, p: to, level: 1, hp: hp * nails, max: hp * nails, by: p, out: false });
  },
  raise(game: Game, o) {
    const s = game.state;
    const { p, kind } = o;
    const { edge, solid } = PIECES[kind];
    const turn = edge ? facing(p) : V.turn(p, FIRE);
    s.pieces.set(key(p), o);
    s.flow = null;
    o.thing = game.spawn({ model: 'omn-' + kind, pos: p, turn: edge ? turn : 0, color: o.by.look.shirt, color2: '#c9a14a', data: o });
    if (solid)
      o.body = game.spawn({
        shape: 'none',
        solid: true,
        pos: p,
        size: solid,
        turn: edge ? turn : 0,
        ...(kind === 'tower' ? { use: 'Climb up', tag: 'tower', reach: 2.2, data: o } : {}),
      });
    if (kind === 'torch') o.flame = game.spawn({ model: 'omn-flames', pos: V.add(p, [0, 1.35, 0]), size: [0.5, 0.7, 0.5] });
    if (kind === 'gate') {
      o.leaves = [1, -1].map((k) => ({
        k,
        turn: turn + (k > 0 ? 180 : 0),
        thing: game.spawn({ model: 'omn-leaf', pos: V.go(p, turn - 90, 0.82 * k), turn: turn + (k > 0 ? 180 : 0) }),
      }));
    }
    o.nodes = !edge ? [] : [-1, 1].map((k) => (p[0] % 2 ? [p[0], 0, p[2] + k] : [p[0] + k, 0, p[2]]));
    for (const at of o.nodes) {
      const post = s.posts.get(key(at)) ?? { n: 0, thing: game.spawn({ model: 'omn-post', pos: at, solid: true }) };
      post.n++;
      s.posts.set(key(at), post);
    }
    this.show(game, o);
  },
  /** How it looks now: whole, worn, stronger, or without its flame. */
  show(game: Game, o) {
    const worn = o.hp < o.max * 0.5;
    if (o.kind === 'wall') {
      const model = 'omn-wall' + (worn ? '-worn' : o.level > 1 ? '2' : '');
      if (o.thing.model !== model) o.thing.model = model;
    } else o.thing.tilt = worn ? [4, 0, 4] : null;
    if (o.kind !== 'torch') return;
    o.flame.hidden = o.out;
    o.thing.light = o.out ? null : { color: '#ffa04a', power: 6, range: 9 };
  },
  swingGate(game: Game, o) {
    const open = game.players.some((p) => V.flat(p, o.p) < 1.9);
    if (open === !!o.open) return;
    o.open = open;
    game.sound('step', o.p, { volume: 0.4 });
    for (const { k, turn, thing } of o.leaves) thing.moveTo(thing.pos, 0.22, turn + (open ? 95 * k : 0));
  },
  /** It breaks, or somebody takes it down. */
  gone(game: Game, o) {
    const s = game.state;
    s.pieces.delete(key(o.p));
    s.flow = null;
    for (const t of [o.thing, o.body, o.flame, ...(o.leaves ?? []).map((l) => l.thing)]) t?.remove();
    for (const at of o.nodes) {
      const post = s.posts.get(key(at));
      if (--post.n) continue;
      post.thing.remove();
      s.posts.delete(key(at));
    }
    game.fx('paint', V.add(o.p, [0, 0.6, 0]), { color: PALE, size: 1.4, sound: 'break' });
  },
  damage(game: Game, o, n) {
    if (game.state.pieces.get(key(o.p)) !== o) return;
    o.hp -= n;
    if (o.hp <= 0) return this.gone(game, o);
    this.show(game, o);
    o.thing.during(0.2, { shake: 0.4 });
    game.sound('hammer', o.p, { volume: 0.35 });
  },

  // --- Vikings ---
  live(game: Game, p: Player, dt: number) {
    const s = game.state;
    const d = p.data;
    const home = V.flat(p, FIRE);
    if (p.down) return;
    if (home < 4.5 && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + dt * (s.night ? 0.25 : 0.8));
    if (home < 3.4 && d.load) {
      s.wood += d.load;
      game.fx('dust', [2.35, 0.6, 0], { size: 0.6, sound: 'hammer', volume: 0.4 });
      if (!p.isBot) p.tip('+' + d.load + ' wood for all');
      this.carry(game, p, 0);
    }
    if (home < 3.4 && d.tool === 'bow' && !d.builds && d.arrows <= QUIVER - EACH && s.wood && p.ready('fletch', 0.4)) {
      s.wood--;
      p.setAmmo((d.arrows += EACH));
      p.sound('click');
    }
    if (!p.isBot) this.ghost(game, p);
  },
  /** Who builds sees where the next piece would stand, and red light when it can't. */
  ghost(game: Game, p: Player) {
    const d = p.data;
    const s = game.state;
    const plan = d.builds && !p.down && !s.over && this.plan(game, p, this.aim(p));
    d.plan = plan || null;
    if (!plan) {
      if (d.ghost) d.ghost.hidden = true;
      return;
    }
    const model = 'omn-' + (plan.says === 'Stronger' ? 'wall2' : plan.kind);
    d.ghost ??= game.spawn({ model, mat: 'ghost', only: p });
    const g = d.ghost;
    if (g.model !== model) g.model = model;
    const to = V.add(plan.p, [0, plan.o ? 0.03 : 0.01, 0]);
    if (V.dist(g.pos, to) > 0.01) g.pos = to;
    const turn = PIECES[plan.kind].edge ? facing(plan.p) : 0;
    if (g.turn !== turn) g.turn = turn;
    if (g.hidden) g.hidden = false;
    const light = plan.bad ? { color: '#ff5a4a', power: 5, range: 3 } : null;
    if (!!g.light !== !!light) g.light = light;
  },
  /** The axe, for who comes and for trees; from a tower one throws. */
  act(game: Game, p: Player) {
    const s = game.state;
    if (p.down || s.over || p.stunned || !p.ready('axe', 0.5)) return;
    if (p.pos[1] > 1.2) return this.throwCone(game, p);
    game.after(SWING, () => {
      if (p.down || s.over) return;
      const near = s.foes.filter((e) => V.flat(p, e.thing) - e.wide < 1.7 && p.facing(e.thing) > 0.25 && !(e.kind === 'puff' && e.high));
      const n = s.has.axes ? 2 : 1;
      for (const e of near.slice(0, 3)) this.hit(game, e, p, n);
      if (near.length) return;
      const worth = (t) => p.facing(t.p) - V.flat(p, t.p);
      const [t] = s.trees.filter((t) => t.state === 'up' && V.flat(p, t.p) < 2.1 && p.facing(t.p) > 0.4).sort((a, b) => worth(b) - worth(a));
      if (!t) return;
      const d = V.norm(V.sub(t.p, V.at(p)));
      game.fx('paint', V.add(V.lerp(t.p, p.pos, 0.2), [0, 0.5, 0]), { color: PALE, size: 0.5 });
      this.notch(game, t, n, d);
      if (t.dmg >= 4) this.fell(game, t, d, p);
    });
  },
  /** An arrow flies over walls, but not through trees. */
  onLoose(game, { player: p, pull }) {
    const s = game.state;
    const d = p.data;
    if (p.down || s.over || d.tool !== 'bow') return;
    d.arrows = Math.max(0, d.arrows - 1);
    if (!d.arrows && !p.isBot) p.tip('No arrows left. At the fire you make new ones out of wood');
    const high = p.pos[1] > 1.2;
    const far = (0.35 + 0.65 * pull) * (high ? FAR + 4 : FAR);
    // Without a cursor, on a gamepad, it goes to the next one in front.
    const e = p.cursor ? null : this.target(game, p, far, 0.85);
    const to = p.cursor ?? e?.thing.pos ?? V.go(V.at(p), p.turn, far);
    const turn = V.flat(p, to) > 0.3 ? V.turn(p, to) : p.turn;
    const pos = V.add(V.go(p.pos, turn, 0.5), [0, 1.1, 0]);
    const thing = game.spawn({ model: 'omn-arrow', pos, turn, trail: pull > 0.9 ? '#ffd23f' : '#fff3d0' });
    s.arrows.push({ p, thing, turn, far, left: far, up: pos[1], n: (pull > 0.9 ? 2 : 1) + (high ? 1 : 0) });
    game.synth([{ from: 210, to: 90, secs: 0.16, volume: 0.35, type: 'triangle' }], p);
    game.sound('whoosh', p, { volume: 0.5 });
  },
  flight(game: Game, a, dt: number) {
    const s = game.state;
    const from = a.thing.pos;
    const step = Math.min(a.left, ARROW * dt);
    const to = V.go(from, a.turn, step);
    // The nearest place on this step to something.
    const off = (q) => V.flat(q, V.go(from, a.turn, clamp(V.dot(V.sub(V.at(q), V.at(from)), V.dir(a.turn)), 0, step)));
    const e = best(
      s.foes.filter((o) => o.hp > 0 && off(o.thing.pos) < o.wide + 0.3),
      (o) => -V.flat(from, o.thing),
    );
    const tree = s.trees.some((t) => t.state === 'up' && off(t.p) < 0.3 * t.k);
    if (e || tree) {
      a.left = 0;
      const goal = e ? e.thing.pos : to;
      a.thing.pos = V.go(from, a.turn, clamp(V.dot(V.sub(V.at(goal), V.at(from)), V.dir(a.turn)) - (e ? e.wide * 0.5 : 0), 0, step));
      a.thing.remove();
      if (e) return this.hit(game, e, a.p, a.n);
      return game.woodSound('chop', to, { volume: 0.4 });
    }
    a.left -= step;
    if (a.left <= 0) return a.thing.remove(1.5);
    // Straight at first, and down to the ground at the end.
    const y = 0.1 + (a.up - 0.1) * (1 - (1 - a.left / a.far) ** 3);
    a.thing.pos = V.at(to, y);
    a.thing.tilt = [V.pitch([0, y - from[1], -Math.max(step, 0.01)]), 0, 0];
  },
  /** As strong as the axe: up there one is safer already. */
  throwCone(game: Game, p: Player) {
    const aim = this.target(game, p, 13, 0.8);
    const to = aim ? V.go(aim.thing.pos, aim.thing.turn, aim.speed * 0.4) : V.go(V.at(p), p.turn, p.cursor ? clamp(V.flat(p, p.cursor), 2, 13) : 7);
    this.toss(game, 'cone', V.add(p.pos, [0, 1.2, 0]), V.add(to, [0, 0.4, 0]), (at) => {
      game.fx('dust', at, { size: 0.9, sound: 'punch', volume: 0.5 });
      for (const e of game.state.foes) if (V.flat(e.thing, at) - e.wide < 1.1) this.hit(game, e, p, game.state.has.axes ? 2 : 1);
    });
  },
  /** The nearest foe in front of somebody. */
  target: (game: Game, p: Player, far, wide) =>
    best(
      game.state.foes.filter((e) => V.flat(p, e.thing) < far && p.facing(e.thing) > wide),
      (e) => -V.flat(p, e.thing),
    ),
  toss(game: Game, model, from, to, done) {
    const secs = 0.25 + V.flat(from, to) / 16;
    game.state.shots.push({
      from,
      to,
      secs,
      t: 0,
      done,
      thing: game.spawn({ model: 'omn-' + model, pos: from, spin: 2, trail: model === 'turnip' ? '#d774bd' : '#c9a06a' }),
    });
    game.sound('whoosh', from, { volume: 0.4 });
  },
  fly(game: Game, o, dt: number) {
    o.t += dt / o.secs;
    if (o.t < 1) return o.thing.moveTo(V.add(V.lerp(o.from, o.to, o.t), [0, Math.sin(o.t * Math.PI) * (0.4 + V.flat(o.from, o.to) * 0.13), 0]), dt);
    o.thing.pos = o.to;
    o.thing.remove();
    o.done(o.to);
  },
  onRise(game, { player: p, friend }) {
    if (friend) {
      friend.data.did.helps++;
      friend.data.extra += 3;
    } else p.teleport(V.circle(2.6, p.id % 8, 8, 0.1));
    p.hp = friend ? 2 : 3;
    p.effect('fresh', 2.5);
  },
  /** The shield is up as long as one holds it. It covers only the front, and one is slow behind it and can't strike. */
  guards(game: Game, p: Player, dt: number) {
    const d = p.data;
    const up = p.input.secondary && !p.input.primary && d.tool === 'axe' && !d.builds && !p.down && !game.state.over && !p.wait('broken');
    if (!up) d.guard = Math.min(GUARD, d.guard + dt / MEND);
    if (up === d.up) return;
    d.up = up;
    p.speed = up ? 0.5 : 1;
    d.shield?.remove();
    d.shield = up ? game.spawn({ model: 'omn-buckler', color: p.look.shirt }).attach(p, [0.1, 0.35, -0.62]) : null;
    if (up) p.sound('click');
  },
  /** Whether the shield has taken a blow. */
  blocks(game: Game, p: Player, n, from) {
    const d = p.data;
    if (!d.up || p.facing(from) < 0.3) return false;
    d.guard -= n > 1.5 ? 2 : 1;
    game.fx('sparks', V.add(V.go(p.pos, p.turn, 0.7), [0, 0.9, 0]), { color: '#ffd23f', size: 0.7, sound: 'hammer', volume: 0.6 });
    p.push(V.scale(V.norm(V.sub(V.at(p), V.at(from))), 3));
    if (d.guard >= 1) return true;
    p.effect('broken', 8);
    p.tip('Your shield is broken. It takes a moment to mend');
    game.woodSound('crash', p, { volume: 0.5 });
    return true;
  },
  ouch(game: Game, p: Player, n, from) {
    const d = p.data;
    if (p.down || p.wait('fresh') || this.blocks(game, p, n, from)) return;
    p.hp = Math.max(0.1, p.hp - n);
    p.hit({ dir: V.sub(p.pos, from), push: 4, up: 0, stun: 0.15, sound: 'hurt' });
    p.shake(0.4);
    if (p.hp > 0.1) return;
    for (let i = 0; i < d.load; i += 2)
      game.state.loose.push(game.spawn({ model: 'omn-log', pos: V.add(V.at(p), V.circle(1, i, 8)), touch: 0.4, tag: 'wood' }));
    this.carry(game, p, 0);
    if (d.builds) {
      d.builds = false;
      this.arm(p);
    }
    game.fall(p);
    game.sound('squish', p);
  },
  onHit: () => false,
  onAction(game, { player: p, action }) {
    const d = p.data;
    const n = +action - 1;
    if (p.down) return;
    if (action === 'ability') return this.take(p, d.tool, !d.builds);
    if (!d.builds) {
      if (action === 'primary') return d.tool === 'axe' ? this.act(game, p) : undefined;
      if (n === 0 || n === 1) this.take(p, n ? 'bow' : 'axe');
      return;
    }
    if (action === 'primary') return this.build(game, p, this.aim(p));
    if (KINDS[n]) {
      d.kind = KINDS[n];
      return p.sound('click');
    }
    if (action === 'secondary') this.takeDown(game, p);
  },
  takeDown(game: Game, p: Player) {
    const at = this.aim(p);
    const o = p.nearest([...game.state.pieces.values()].filter((o) => V.flat(o.p, at) < 1.5).map((o) => o.thing))?.data;
    if (!o) return p.tip('Nothing to take down here');
    game.state.wood += Math.round((PIECES[o.kind].cost + (o.level > 1 ? PIECES.wall.more.cost : 0)) * (o.hp / o.max));
    this.gone(game, o);
  },
  onUse(game, { player: p, thing }) {
    const s = game.state;
    if (p.down || s.over) return;
    if (thing.tag === 'tower') return p.teleport(V.add(thing.pos, [0, 1.55, 0]));
    if (thing.tag === 'chest') return this.trade(game, p, thing.data);
    if (thing !== s.fire || !s.wood) return;
    const n = Math.min(3, s.wood);
    s.wood -= n;
    s.fuel = Math.min(100, s.fuel + n * 7);
    p.data.extra += 0.5;
    game.fx('sparks', [0, 1, 0], { color: '#ffb14a', size: 1.6, sound: 'whoosh', volume: 0.5 });
  },
  onSwap(game, { player: p }) {
    p.data.ghost?.remove();
    // Bots know only the axe.
    Object.assign(p.data, { ghost: null, plan: null, tool: 'axe', builds: false });
    this.arm(p);
  },

  // --- Who comes at night ---
  enter(game: Game, { kind, side }) {
    const s = game.state;
    const kindOf = FOES[kind];
    const { big, flies } = kindOf;
    const pos = this.outside(side, 21, rand(-13, 13));
    const size = V.scale(
      { greyling: [0.9, 1.1, 0.9], draugr: [1, 1.6, 0.9], puff: [1.1, 0.9, 1], pelter: [1, 1.2, 0.9] }[kind] ?? [1.9, 2.1, 1.5],
      big > 2 ? 1.7 : 1.1,
    );
    const hp = kindOf.hp * (kind === 'old' ? this.crowd(game) * (0.6 + s.day * 0.1) : 1) * s.tough;
    const thing = game.spawn({
      model: 'omn-' + kind,
      pos: V.add(pos, [0, flies ? 1.3 : 0, 0]),
      turn: V.turn(pos, FIRE),
      size,
      color: pick(['#8b9a7c', '#7f9488', '#a09a7a']),
    });
    s.foes.push({ ...kindOf, kind, hp, thing, id: thing.id, high: !!flies, next: 0, strike: 0, slip: rand(-1, 1) });
    game.fx('paint', V.add(pos, [0, 0.8, 0]), { color: '#4f8f68', size: 1.2 });
  },
  /** The first piece between two places, seen in steps of a third of a metre. */
  between(game: Game, a, b) {
    const { pieces } = game.state;
    if (!pieces.size) return null;
    const n = Math.ceil(V.flat(a, b) * 3);
    let [X, Z] = [even(a[0]), even(a[2])];
    for (let i = 1; i <= n; i++) {
      const [x, z] = [even(lerp(a[0], b[0], i / n)), even(lerp(a[2], b[2], i / n))];
      if (x === X && z === Z) continue;
      const o = (x !== X && pieces.get((x + X) / 2 + ',' + Z)) || (z !== Z && pieces.get(x + ',' + (z + Z) / 2)) || pieces.get(x + ',' + z);
      if (o && o.kind !== 'torch') return o;
      [X, Z] = [x, z];
    }
    return null;
  },
  /** How far it is from each field to the fire. What stands in between costs as much as it takes to break it. */
  flow(game: Game) {
    const { pieces } = game.state;
    const cost = new Map([['0,0', 0]]);
    const open = [[0, 0]];
    for (let i = 0; i < open.length && i < 1500; i++) {
      const [x, z] = open[i];
      const here = cost.get(x + ',' + z);
      for (const [dx, dz] of AROUND) {
        const [X, Z] = [x + 2 * dx, z + 2 * dz];
        if (Math.abs(X) > 14 || Math.abs(Z) > 14) continue;
        const wall = pieces.get(x + dx + ',' + (z + dz));
        const tower = pieces.get(X + ',' + Z);
        const c = here + 1 + (wall ? 3 + wall.hp / 6 : 0) + (tower && tower.kind === 'tower' ? 9 : 0);
        const k = X + ',' + Z;
        if (c >= (cost.get(k) ?? Infinity)) continue;
        cost.set(k, c);
        open.push([X, Z]);
      }
    }
    return cost;
  },
  /** Where one goes next: straight to its goal when nothing is in between, else from field to field to the weakest place. */
  way(game: Game, e, goal) {
    const s = game.state;
    const at = e.thing.pos;
    if (e.flies || e.big > 1 || !this.between(game, at, goal)) return goal;
    s.flow ??= this.flow(game);
    let [x, z] = [even(at[0]), even(at[2])];
    if (Math.abs(x) > 14 || Math.abs(z) > 14) return goal;
    let to = goal;
    for (let i = 0; i < 5; i++) {
      let best = null;
      for (const [dx, dz] of AROUND) {
        const c = s.flow.get(x + 2 * dx + ',' + (z + 2 * dz));
        if (c < (best?.c ?? s.flow.get(x + ',' + z) ?? 999)) best = { c, x: x + 2 * dx, z: z + 2 * dz };
      }
      if (!best) break;
      const next = [best.x + e.slip * 0.4, 0, best.z + e.slip * 0.4];
      if (i && this.between(game, at, next)) break;
      to = next;
      [x, z] = [best.x, best.z];
    }
    return to;
  },
  /** Five times a second for each of them. */
  walk(game: Game, e, dt: number) {
    const s = game.state;
    const now = game.time;
    const at: Pos = V.at(e.thing);
    if (e.strike) return e.strike < now && this.strike(game, e);
    if (e.flies) e.high = e.next < now;
    const lit = [...s.pieces.values()].filter((o) => o.kind === 'torch' && !o.out && V.flat(o.p, at) < (e.flies ? 30 : 4.5));
    let goal = FIRE;
    if (e.flies && lit.length) goal = best(lit, (o) => -V.flat(o.p, at)).p;
    const far = (p) => V.flat(p, at);
    // A turnip also gets to somebody up on a tower.
    const up = (o, p) => e.throws && V.flat(o.p, p) < 1;
    const open = (p) => {
      const o = this.between(game, at, p.pos);
      return !o || up(o, p);
    };
    const near = best(
      game.players.filter((p) => !p.down && far(p) < (e.throws ? e.reach : 5) && open(p)),
      (p) => -far(p),
    );
    // They go for the fire, and for who stands in their way.
    if (near && !e.flies && far(near) < far(goal) + 1) goal = near.pos;
    const to = this.way(game, e, goal);
    let wall = e.flies ? null : this.between(game, at, V.go(at, V.turn(at, to), Math.min(V.flat(at, to), e.throws ? e.reach : e.reach - 0.2)));
    if (wall && near && goal === near.pos && up(wall, near)) wall = null;
    const stop = goal === FIRE ? e.reach + 0.5 : e.reach;
    const aim = wall ?? (far(goal) < stop ? (goal === FIRE ? 'fire' : goal === near?.pos ? near : lit.find((o) => o.p === goal)) : null);
    if (aim) {
      e.thing.moveTo(e.thing.pos, dt, V.turn(at, aim.p ?? aim.pos ?? FIRE));
      if (e.next > now) return;
      Object.assign(e, { strike: now + e.wind, aim });
      return void e.thing.act('wind', e.wind);
    }
    const slow = !e.flies && lit.length ? 0.62 : 1;
    const step: Pos = V.go(at, V.turn(at, to), Math.min(V.flat(at, to), e.speed * slow * dt));
    let next: Pos = step;
    for (const o of s.foes)
      if (o !== e && Math.abs(o.thing.pos[0] - step[0]) < 2.2 && !o.flies === !e.flies) next = V.around(next, o.thing.pos, (e.wide + o.wide) * 0.95);
    if (!e.flies) {
      for (const t of s.trees) if (t.state === 'up' && Math.abs(t.p[0] - step[0]) < 1.6) next = V.around(next, t.p, 0.3 + e.wide);
      if (this.between(game, at, next)) next = this.between(game, at, step) ? at : step;
    }
    e.thing.moveTo(V.at(next, e.flies ? (e.high ? 1.3 : 0.5) : 0), dt, e.thing.turn + clamp(V.bend(e.thing.turn, V.turn(at, to)), -260 * dt, 260 * dt));
  },
  strike(game: Game, e) {
    const s = game.state;
    const { aim } = e;
    const hurt = e.hurt * s.tough;
    Object.assign(e, { strike: 0, next: game.time + e.rest * rand(0.85, 1.2) });
    const at = e.thing.pos;
    e.thing.act('strike');
    if (e.throws) {
      const to = aim === 'fire' ? FIRE : (aim.p ?? aim.pos);
      return this.toss(game, 'turnip', V.add(at, [0, 1.1, 0]), V.add(to, [0, 0.6, 0]), () => this.arrive(game, aim, to, hurt));
    }
    if (e.big > 1) {
      game.fx('ring', V.go(at, e.thing.turn, 1.5), { size: 2.6, color: '#ffe0a0' });
      game.fx('dust', V.go(at, e.thing.turn, 1.5), { size: 2, sound: 'explosion', volume: 0.4 });
    }
    this.arrive(game, aim, at, hurt);
    // The shields have spikes.
    if (aim.level > 1) this.hit(game, e, aim.by, 0.5);
  },
  /** A blow or a turnip has arrived. */
  arrive(game: Game, aim, from, hurt) {
    const s = game.state;
    if (aim === 'fire') return this.douse(game, hurt);
    if (aim.data) return V.flat(aim, from) < 3.6 && this.ouch(game, aim, Math.min(2, 0.6 + hurt * 0.3), from);
    if (aim.kind !== 'torch' || s.pieces.get(key(aim.p)) !== aim) return this.damage(game, aim, hurt);
    aim.out = true;
    this.show(game, aim);
    game.fx('smoke', V.add(aim.p, [0, 1.5, 0]), { size: 0.7, sound: 'whoosh' });
  },
  douse(game: Game, hurt) {
    const s = game.state;
    s.fuel -= 2.2 * hurt;
    game.fx('smoke', [0, 1, 0], { size: 1.2, sound: 'splash', volume: 0.5 });
    if (!s.has.rockets) return;
    s.has.rockets = false;
    game.banner('The fireworks!', { color: '#c86bff' });
    for (let i = 0; i < 9; i++)
      game.after(i * 0.12, () =>
        game.fx(i % 2 ? 'confetti' : 'explosion', V.circle(4, i * 2, 9, 1.5), { size: 1.6, color: pick(['#c86bff', '#ffd23f', '#4aa8ff']), sound: 'pop' }),
      );
    for (const e of s.foes) if (V.flat(e.thing, FIRE) < 11) this.hit(game, e, pick(game.players), 14);
  },
  /** A few of them leave something behind: wood, arrows or a heart. The big ones always do. */
  leaves(game: Game, e) {
    const big = e.big > 1;
    if (!big && !chance(0.07 + 0.03 * e.price)) return;
    const what = big ? ['wood', 'wood', 'heart'] : [pick(['wood', 'arrows', 'heart'])];
    what.forEach((kind, i) => {
      const at = V.add(V.at(e.thing), big ? V.circle(0.9, i, what.length) : [0, 0, 0]);
      const pos = [clamp(at[0], -22, 22), 0, clamp(at[2], -11, 19.5)];
      if (kind === 'wood') return void game.state.loose.push(this.log(game, pos));
      const model = kind === 'heart' ? 'heart' : 'omn-bundle';
      game.spawn({ model, pos: V.at(pos, 0.25), touch: true, tag: 'drop', data: kind, spin: 0.3, bob: 0.15 }).remove(30);
    });
  },
  hit(game: Game, e, p: Player, n) {
    if (e.hp <= 0) return;
    e.hp -= n;
    const at = V.add(e.thing.pos, [0, 0.7 * e.big, 0]);
    if (e.hp > 0) {
      if (n < 1) return;
      game.fx('sparks', at, { size: 1.1, color: '#ffe9a0', sound: 'punch', volume: 0.5 });
      e.thing.act('hurt');
      if (e.big > 1) return;
      const back = V.go(V.at(e.thing), V.turn(p, e.thing), 0.5);
      if (!this.between(game, e.thing.pos, back)) e.thing.moveTo(V.at(back, e.thing.pos[1]), 0.1);
      return;
    }
    // Nobody bleeds: it was only leaves.
    game.fx('paint', at, { color: pick(['#e0a92c', '#c4603a', '#8fae5a']), size: 1.1 * e.big, sound: 'pop' });
    game.fx('dust', at, { size: e.big });
    e.thing.act('fall').remove(0.7);
    this.leaves(game, e);
    p.data.did.foes++;
    p.data.extra += e.big > 1 ? 4 : 1;
    if (e.big > 1) game.impact(V.at(e.thing), { size: e.big * 1.5, color: '#e0a92c', slow: e.kind === 'old' ? 1.2 : false });
    if (e.kind !== 'old') return;
    game.banner('Old Grumble goes back to bed', { sub: 'He has left some wood', color: '#ffd23f' });
    game.sound('fanfare');
    game.state.wood += 15;
  },

  // --- The ship with the traders ---
  traders(game: Game) {
    const s = game.state;
    const free = shuffle(Object.keys(GIFTS).filter((k) => !s.has[k])).slice(0, 2);
    s.ship = null;
    if (free.length < 2) return;
    const ship = game.spawn({ model: 'ship', pos: [-46, -1.3, -19.4], turn: -90, color: '#8a5a3c', color2: '#3f7fb5', solid: false });
    game.spawn({ model: 'mast', on: ship, pos: [-46, 0.3, -19.4], turn: -90, color: '#f1e3c6', color2: '#3f7fb5', solid: false });
    ship.moveTo([7, -1.3, -19.4], 13);
    s.ship = { ship, chests: [] };
    const { ship: mine } = s;
    game.after(13, () => {
      if (s.ship !== mine || s.night) return;
      game.sound('bell');
      game.banner('Traders at the jetty', { sub: 'Go there and choose one of two gifts. It is for everybody', color: '#8fd0ff', secs: 4 });
      const cost = 8 + Math.round(4 * this.crowd(game));
      mine.chests = free.map((name, i) => {
        const g = GIFTS[name];
        const x = 7 + (i ? 2 : -2);
        return game.spawn({
          model: 'omn-chest',
          pos: [x, 0, -11.1],
          turn: 180,
          color: g.color,
          solid: true,
          use: 'Take ' + g.name.toLowerCase(),
          label: g.name + ', ' + cost + ' wood',
          tag: 'chest',
          reach: 1.9,
          data: { name, cost },
        });
      });
    });
  },
  trade(game: Game, p: Player, { name, cost }) {
    const s = game.state;
    if (s.wood < cost) return p.tip('They want ' + cost + ' wood for it');
    s.wood -= cost;
    s.has[name] = true;
    if (name === 'cloaks') for (const o of game.players) Object.assign(o, { maxHp: HEARTS + 2, hp: HEARTS + 2 });
    if (name === 'nails') for (const o of s.pieces.values()) Object.assign(o, { hp: o.hp * 1.6, max: o.max * 1.6 });
    game.banner(GIFTS[name].name + '!', { sub: 'From now on: ' + GIFTS[name].says, color: '#8fd0ff', secs: 4 });
    game.sound('powerup');
    this.farewell(game);
  },
  farewell(game: Game) {
    const { ship, chests } = game.state.ship;
    for (const c of chests) c.remove();
    ship.moveTo([62, -1.3, -19.4], 15).remove(15);
    game.state.ship = { ...game.state.ship, chests: [] };
    if (game.state.night) game.state.ship = null;
  },

  hud(game, p) {
    const s = game.state;
    const d = p.data;
    if (s.over) return { objective: 'The fire is out' };
    if (!s.day) return {};
    const texts = [
      [p.down, 'A friend can help you up'],
      [s.fuel < 30 && s.wood, 'Put wood on the fire!'],
      [s.fuel < 30, 'The fire needs wood!'],
      [d.load >= LOAD, 'Bring the wood to the fire'],
      [s.night && p.pos[1] > 1.2, 'Throw at them from up here'],
      [s.night, 'Keep them away from the fire until dawn'],
      [s.warned, 'They come from ' + (s.sides.length === 5 ? 'everywhere' : 'the ' + s.sides.join(' and the ')) + '. Close the gaps'],
      [s.wood < 3, 'Cut trees and bring the wood to the fire'],
      [true, 'Build around the fire: they come at night'],
    ];
    const whole = DAY + NIGHT;
    const x = (t) => (t / whole - 0.5) * 44;
    const now = x(s.night ? DAY + s.t : s.t);
    const strip = (from, to, color) => ({ kind: 'box', x: x((from + to) / 2), y: 3.4, w: (44 * (to - from)) / whole, h: 1.6, color });
    const news = s.night ? s.t < 8 : s.warned && s.t < DAY - EVENING + 12;
    const marks = (news ? s.sides : []).map((side) => {
      const v = V.dir(SIDES[side]);
      return { kind: 'text', x: Math.sign(Math.round(v[0] * 9)) * 66, y: 45 + v[2] * 17, size: 3, text: 'Eyes in the ' + side, color: '#ffd23f' };
    });
    return {
      objective: d.builds ? PIECES[d.kind].says : texts.find(([is]) => is)[1],
      lines: [
        ...(s.ship?.chests ?? []).map((c) => 'For ' + c.data.cost + ' wood, ' + GIFTS[c.data.name].name + ': ' + GIFTS[c.data.name].says),
        ...Object.keys(GIFTS)
          .filter((k) => s.has[k])
          .map((k) => '✓ ' + GIFTS[k].name + ': ' + GIFTS[k].says),
      ],
      bars: [
        { label: 'Fire', value: Math.round(s.fuel), max: 100, color: s.fuel < 30 ? '#ff5d4a' : '#ffb14a' },
        ...(d.up || p.wait('broken')
          ? [{ label: p.wait('broken') ? 'Shield is broken' : 'Shield', value: Math.max(0, Math.ceil(d.guard)), max: GUARD, color: '#8fd0ff' }]
          : []),
      ],
      slots: d.builds
        ? KINDS.map((k, i) => ({ key: String(i + 1), label: PIECES[k].name, count: PIECES[k].cost, color: '#d8b07a', active: k === d.kind }))
        : [
            { key: '1', label: 'Axe', active: d.tool === 'axe' },
            { key: '2', label: 'Bow', ...(d.tool === 'bow' ? {} : { count: d.arrows }), active: d.tool === 'bow' },
          ],
      keys: d.builds
        ? [
            { key: 'Click', label: d.plan ? (d.plan.bad ?? d.plan.says + ': ' + d.plan.cost + ' wood') : PIECES[d.kind].name },
            { key: 'Right click', label: 'Take down' },
            { key: 'Q', label: 'Close' },
          ]
        : [...(d.tool === 'axe' ? [{ key: 'Right click', label: 'Shield' }] : []), { key: 'Q', label: 'Build' }],
      draw: [
        strip(0, DAY - EVENING, '#ffd76a'),
        strip(DAY - EVENING, DAY, '#f08a4a'),
        strip(DAY, whole, '#34488c'),
        { kind: 'circle', x: Math.round(now * 2) / 2, y: 2.5, w: 3.4, h: 3.4, color: s.night ? '#e6eeff' : '#fff3c0' },
        // At the very top, where no clock is. On a phone all of it moves below the buttons.
        {
          kind: 'text',
          x: 0,
          y: 6.4,
          size: 3.6,
          text: [(s.night ? 'Night ' : 'Day ') + s.day, clock(game.time), 'Wood ' + s.wood + (d.load ? ' + ' + d.load : '')].join('  ·  '),
          color: '#fff6e0',
        },
        ...marks,
      ],
    };
  },

  // --- Bots ---
  /** A ring of walls with four gates, towers in two corners and torches in the others, first where they come from. */
  ring(game: Game) {
    const s = game.state;
    const sides = [-4, -2, 0, 2, 4].flatMap((a) =>
      [-5, 5].flatMap((k) => [
        [a, 0, k],
        [k, 0, a],
      ]),
    );
    const more = { tower: [4, -4].map((x) => [x, 0, 4]), torch: [-8, 0, 8].map((x) => [x, 0, x ? 0 : 8]) };
    const list = sides.map((p) => ({ kind: p[0] && p[2] ? 'wall' : 'gate', p }));
    for (const kind in more) list.push(...more[kind].map((p) => ({ kind, p })));
    // Not where people build: they know better.
    const theirs = [...s.pieces.values()].filter((o) => !o.by.isBot);
    const first = s.sides[0] ? V.dir(SIDES[s.sides[0]]) : [0, 0, 1];
    const worth = ({ p, kind }) => V.dot(V.norm(p), first) - (PIECES[kind].edge ? 0 : 0.6);
    return list.filter(({ p }) => !s.pieces.has(key(p)) && !theirs.some((o) => V.flat(o.p, p) < 2.3)).sort((a, b) => worth(b) - worth(a));
  },
  bot(game, b) {
    const s = game.state;
    if (b.down || s.over || !s.day) return b.stop();
    // The first bot builds, the next cuts trees, then come the fire and the defence.
    b.data.lean = [1, 0, 3, 2][game.bots.indexOf(b) % 4];
    if (b.data.tool === 'bow' && (b.pos[1] < 1.2 || !b.data.arrows)) this.take(b, 'axe');
    const hurt = b.claim(game.players.filter((p) => p !== b && p.down));
    if (hurt && V.flat(b, hurt) < 16) return b.goTo(hurt, { near: 1 });
    const { lean } = b.data;
    if (s.wood && s.fuel < (lean === 3 ? 72 : 40) && b.claim([s.fire]) === s.fire)
      return V.flat(b, FIRE) < 2.6 ? b.useThing(s.fire) : b.goTo(FIRE, { near: 2 });
    if (s.night || s.foes.length) return this.defend(game, b);
    // The traders are for people. Bots take a gift when they are among themselves.
    const chest = !lean && s.wood > 24 && !game.players.some((p) => !p.isBot) && game.find('chest').find((t) => s.wood >= t.data.cost);
    if (chest) return b.useThing(chest);
    if (this.mend(game, b)) return;
    this.gather(game, b);
  },
  /** Repairs, and builds when no person does. true when there was something to do. */
  mend(game: Game, b) {
    const s = game.state;
    const { lean } = b.data;
    if (b.data.load > 4 || (!lean && game.players.length > 1)) return false;
    const worn = b.claim([...s.pieces.values()].filter((o) => o.out || o.hp < o.max * 0.75).map((o) => o.thing));
    const people = game.players.some((p) => !p.isBot);
    const wait = people ? (game.time < 35 ? 99 : 22) : 0;
    let job = worn && s.wood > 2 ? worn.data : null;
    if (!job && lean !== 2 && game.time - s.touched > wait && !(people && game.time < 35)) {
      const next = (s.list ??= this.ring(game)).find((x) => {
        if (s.pieces.has(key(x.p))) return false;
        const { bad, poor } = this.plan(game, b, x.p, x.kind);
        return !bad || poor;
      });
      if (s.beat % 90 < 6) s.list = null;
      if (next && s.wood >= PIECES[next.kind].cost + (game.time > 25 ? 8 : 0)) job = next;
      else if (!next && s.wood > 22) job = [...s.pieces.values()].find((o) => o.kind === 'wall' && o.level === 1);
    }
    if (!job) return false;
    if (V.flat(b, job.p) > 3) b.goTo(V.go(job.p, V.norm(V.scale(job.p, -1)), 1.9), { near: 0.8 });
    else {
      b.stop();
      b.lookAt(job.p);
      if (b.ready('job', 0.9)) this.build(game, b, job.p, job.kind);
    }
    return true;
  },
  gather(game: Game, b) {
    const s = game.state;
    const { load } = b.data;
    const late = s.t > DAY - 9;
    const log = load < LOAD && !late && b.nearest(s.loose.filter((t) => V.flat(t, b) < (load ? 7 : 14)));
    if (log) return b.goTo(log, { near: 0.2 });
    if (load > 3 || (load && (late || s.fuel + 7 * s.wood < 45))) return b.goTo(FIRE, { near: 2.4 });
    if (late) return b.goTo(V.circle(4, b.id % 8, 8), { near: 1 });
    const t = b.claim(
      s.trees.filter((t) => t.state === 'up').map((t) => t.stump),
      (t) => t.data.dmg * 2 - V.flat(b, t) - V.flat(t, FIRE) * 0.6,
    );
    if (!t) return b.wander({ radius: 9 });
    this.swingAt(b, t.pos, 1.5);
  },
  swingAt(b, at, far) {
    if (V.flat(b, at) > far) return b.goTo(V.at(at), { near: far - 0.15 });
    b.stop();
    b.lookAt(V.add(V.at(at), [0, 0.8, 0]));
    if (b.facing(at) > 0.8 && b.ready('swing', 0.75)) b.press('primary');
  },
  defend(game: Game, b) {
    const s = game.state;
    const { lean, load } = b.data;
    if (load && V.flat(b, FIRE) > 3.2) return b.goTo(FIRE, { near: 2.4 });
    const up = b.pos[1] > 1.2;
    const seen = s.foes.filter((e) => V.flat(e.thing, FIRE) < 15);
    // One or two throw from a tower.
    if (lean % 2 && !up) {
      const tower = b.claim(game.find('tower').filter((t) => !game.players.some((p) => p.pos[1] > 1.2 && V.flat(p, t) < 1)));
      if (tower) return b.useThing(tower);
    }
    if (up) {
      const e = this.target(game, b, 12.5, -1);
      if (e) b.lookAt(e.thing);
      if (e && b.facing(e.thing) > 0.85 && b.ready('swing', 0.9)) {
        // One of them is the archer.
        if (lean === 3 && b.data.arrows) {
          if (b.data.tool !== 'bow') this.take(b, 'bow');
          this.onLoose(game, { player: b, pull: 0.95 });
        } else b.press('primary');
      }
      return;
    }
    if (b.hp < 1.3 && V.flat(b, FIRE) > 3.5) return b.goTo(FIRE, { near: 2.6 });
    if (lean === 1 && s.wood > 3 && seen.length < 4 && this.mend(game, b)) return;
    const worth = (e) => -V.flat(b, e.thing) - V.flat(e.thing, FIRE) * 0.7;
    const e = best(
      seen.filter((e) => !(e.flies && e.high)),
      worth,
    );
    if (!e) return V.flat(b, FIRE) > 5.5 ? b.goTo(V.circle(3.6, b.id % 8, 8), { near: 1 }) : b.stop();
    this.swingAt(b, e.thing.pos, 1.3 + e.wide);
  },
});
