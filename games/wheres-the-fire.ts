// Where's the Fire?: a crew on one fire engine. Drive there, plug in, splash, catch who jumps, and on to the next one.
const TIME = 300;
const G = 12; // how fast water and buns fall
const REACH = 17; // metres of hose
const NEAR = 15; // so near to a house the engine can stop
const TOUGH = 100; // what a house can take

const { ball, cyl, cone, box, ring } = PART;
const BOTH = { both: true };
const GLOW = { mat: 'glow' };
const METAL = { mat: 'metal' };
const GLASS = { mat: 'glass' };
const FLAT = { turn: [0, 0, 90] };
const window = (x, y) => [
  box([x, y, -3], [1.5, 1.6, 0.16], '#fff3dc'),
  box([x, y, -3.05], [1.24, 1.34, 0.14], '#ffcf7d', GLOW),
  box([x, y, -3.13], [0.08, 1.34, 0.06], '#fff3dc'),
  box([x, y, -3.13], [1.24, 0.08, 0.06], '#fff3dc'),
];
/** The size, and the parts. Everything looks to -z. */
const MODELS = {
  engine: [
    [3.1, 2.5, 7.8],
    box([0, 0.42, 0], [1.9, 0.26, 7.2], '#2c2f3c'),
    box([0, 0.52, 0.1], [2.9, 0.1, 2.7], '#aab2c0', METAL),
    box([0, 0.52, 3.4], [2.7, 0.1, 0.9], '#aab2c0', METAL),
    // The bonnet, the mudguards and the lamps.
    box([0, 0.95, -3], [1.7, 0.8, 1.3], 'A'),
    cyl([0, 1.33, -3], [1.7, 1.3, 0.5], 'A', { turn: [90, 0, 0] }),
    box([0, 0.98, -3.68], [1.25, 0.72, 0.08], '#dfe4ec', METAL),
    ...[0.75, 0.95, 1.15].map((y) => box([0, y, -3.73], [1.1, 0.07, 0.05], '#4a4f60')),
    ball([0.98, 1.18, -3.55], [0.42, 0.42, 0.32], '#fff2b8', { ...GLOW, both: true }),
    box([0, 0.48, -3.85], [2.7, 0.22, 0.2], '#dfe4ec', METAL),
    box([1.24, 1.12, -2.5], [0.52, 0.12, 1.5], 'A', BOTH),
    box([1.24, 0.95, -3.22], [0.52, 0.34, 0.1], 'A', BOTH),
    box([1.24, 0.9, -1.72], [0.52, 0.5, 0.1], 'A', BOTH),
    // The open cab.
    box([0, 0.55, -1.75], [2.5, 0.08, 1.7], '#6b4a3a'),
    box([1.24, 0.84, -1.15], [0.1, 0.6, 0.6], 'A', BOTH),
    box([0, 1.15, -2.38], [2.4, 0.42, 0.14], 'A'),
    box([0, 1.72, -2.42], [2.2, 0.74, 0.05], '#bfe9ff', GLASS),
    box([1.13, 1.72, -2.42], [0.08, 0.8, 0.1], '#dfe4ec', { ...METAL, both: true }),
    box([0, 2.12, -2.42], [2.34, 0.08, 0.12], '#dfe4ec', METAL),
    ring([-0.6, 1.32, -2.18], [0.5, 0.06, 0.5], '#2c2f3c', { turn: [60, 0, 0] }),
    // The body, with shutters, a stripe and the reels.
    box([0, 1.14, 1], [1.84, 1.18, 4], 'A'),
    box([0, 1.1, 1], [1.88, 0.16, 4.02], 'B'),
    box([0, 1.77, 1], [1.94, 0.1, 4.1], 'B'),
    ...[-0.35, 0.75].map((z) => box([0.93, 1.42, z], [0.05, 0.46, 0.9], '#cfd6e0', { ...METAL, both: true })),
    box([1.24, 1.12, 2.3], [0.54, 0.12, 1.4], 'A', BOTH),
    box([1.24, 0.95, 1.62], [0.54, 0.34, 0.1], 'A', BOTH),
    box([1.24, 0.9, 2.98], [0.54, 0.4, 0.1], 'A', BOTH),
    cyl([0.45, 1.25, 3.06], [0.7, 0.2, 0.7], '#e9c46a', { turn: [90, 0, 0], both: true }),
    cyl([0.45, 1.25, 3.1], [0.28, 0.24, 0.28], '#2c2f3c', { turn: [90, 0, 0], both: true }),
    box([0.8, 0.72, 3.83], [0.3, 0.14, 0.06], '#ff5a4d', { ...GLOW, both: true }),
    // Something to hold on to.
    cyl([0.99, 1.98, 0.6], [0.06, 3.2, 0.06], '#dfe4ec', { turn: [90, 0, 0], mat: 'metal', both: true }),
    // The ladder on top.
    box([0.36, 2.16, 0.9], [0.09, 0.14, 5], '#e8c27a', BOTH),
    ...Array.from({ length: 9 }, (_, i) => cyl([0, 2.16, -1.35 + i * 0.56], [0.07, 0.72, 0.07], '#e8c27a', FLAT)),
    box([0, 1.95, 2.4], [0.9, 0.3, 0.3], '#8b93a3', METAL),
    box([0, 1.95, -0.6], [0.9, 0.3, 0.2], '#8b93a3', METAL),
  ],
  // Its axle lies along z, so that a tilt can roll it and steer it.
  wheel: [
    [1, 1, 0.36],
    cyl([0, 0, 0], [1, 0.34, 1], '#23252f', { turn: [90, 0, 0] }),
    cyl([0, 0, 0], [0.62, 0.38, 0.62], 'B', { turn: [90, 0, 0] }),
    ...[0, 60, 120].map((a) => box([0, 0, 0], [0.1, 0.58, 0.41], 'A', { turn: [0, 0, a] })),
    cyl([0, 0, 0], [0.2, 0.44, 0.2], '#dfe4ec', { turn: [90, 0, 0], mat: 'metal' }),
  ],
  bell: [
    [0.44, 0.6, 0.44],
    cyl([0, 0.08, 0], [0.12, 0.16, 0.12], '#8b93a3', METAL),
    cone([0, 0.36, 0], [0.44, 0.42, 0.44], '#ffcf4a', METAL),
    ball([0, 0.5, 0], [0.24, 0.24, 0.24], '#ffcf4a', METAL),
  ],
  beacons: [[2.4, 0.3, 0.3], cyl([0.85, 0.05, 0], [0.34, 0.1, 0.34], '#2c2f3c', BOTH), ball([0.85, 0.17, 0], [0.28, 0.32, 0.28], 'A', { ...GLOW, both: true })],
  nozzle: [
    [0.2, 0.2, 0.8],
    cone([0, 0.1, -0.22], [0.17, 0.5, 0.17], '#ffcf4a', { turn: [-90, 0, 0], mat: 'metal' }),
    cyl([0, 0.1, 0.1], [0.19, 0.26, 0.19], '#e4473a', { turn: [90, 0, 0] }),
    cyl([0, 0.1, 0.28], [0.24, 0.1, 0.24], '#dfe4ec', { turn: [90, 0, 0], mat: 'metal' }),
    cyl([0, -0.06, 0.08], [0.07, 0.24, 0.07], '#2c2f3c'),
  ],
  coupling: [
    [0.4, 0.4, 0.4],
    cyl([0, 0.1, 0], [0.36, 0.3, 0.36], '#ffcf4a', { turn: [90, 0, 0], mat: 'metal' }),
    ring([0, 0.1, -0.12], [0.42, 0.08, 0.42], '#dfe4ec', { turn: [90, 0, 0], mat: 'metal' }),
  ],
  hydrant: [
    [0.8, 1.15, 0.8],
    cyl([0, 0.08, 0], [0.7, 0.16, 0.7], '#c93a30'),
    cyl([0, 0.5, 0], [0.44, 0.8, 0.44], 'A'),
    ball([0, 0.92, 0], [0.5, 0.36, 0.5], 'A'),
    cyl([0, 1.1, 0], [0.14, 0.12, 0.14], '#ffcf4a', METAL),
    cyl([0, 0.62, -0.26], [0.26, 0.22, 0.26], '#ffcf4a', { turn: [90, 0, 0], mat: 'metal' }),
    cyl([0.27, 0.62, 0], [0.18, 0.18, 0.18], '#dfe4ec', { ...FLAT, mat: 'metal', both: true }),
  ],
  flame: [
    [1, 1.5, 0.8],
    ball([0, 0.34, 0], [0.84, 0.7, 0.6], 'A', GLOW),
    cone([0.04, 0.94, 0], [0.6, 1.12, 0.46], 'A', { turn: [0, 0, -4], mat: 'glow' }),
    cone([-0.3, 0.7, 0.02], [0.4, 0.84, 0.36], 'A', { turn: [0, 0, 16], mat: 'glow' }),
    cone([0.32, 0.6, 0.02], [0.38, 0.72, 0.34], 'A', { turn: [0, 0, -18], mat: 'glow' }),
    ball([0, 0.28, -0.16], [0.56, 0.48, 0.44], 'B', GLOW),
    cone([0.02, 0.64, -0.14], [0.4, 0.7, 0.36], 'B', GLOW),
    ball([0, 0.22, -0.26], [0.3, 0.28, 0.34], '#fff6cf', GLOW),
    // The same from behind, for those on the street.
    ball([0, 0.28, 0.16], [0.56, 0.48, 0.44], 'B', GLOW),
    cone([-0.02, 0.64, 0.14], [0.4, 0.7, 0.36], 'B', GLOW),
  ],
  sheet: [
    [2.7, 0.3, 2.7],
    cyl([0, 0.12, 0], [2.4, 0.08, 2.4], '#fff6e3'),
    cyl([0, 0.15, 0], [1.5, 0.07, 1.5], '#e4473a'),
    cyl([0, 0.17, 0], [0.75, 0.07, 0.75], '#fff6e3'),
    ring([0, 0.14, 0], [2.7, 0.16, 2.7], '#e4473a'),
  ],
  drop: [[0.5, 0.5, 0.5], ball([0, 0.25, 0], [0.5, 0.5, 0.5], '#7fd4ff', GLASS), ball([0.08, 0.3, 0], [0.24, 0.24, 0.24], '#e6f8ff')],
  bun: [
    [0.8, 0.6, 0.8],
    ball([0, 0.3, 0], [0.8, 0.56, 0.8], '#c9803f'),
    ball([0, 0.4, 0], [0.6, 0.44, 0.6], '#e0a058'),
    cone([0, 0.72, 0], [0.3, 0.5, 0.3], '#ff8a2c', GLOW),
    cone([0.2, 0.6, 0.1], [0.2, 0.34, 0.2], '#ffd65a', GLOW),
  ],
  arrow: [[0.9, 1, 0.3], box([0, 0.75, 0], [0.32, 0.5, 0.2], 'A', GLOW), cone([0, 0.28, 0], [0.86, 0.56, 0.4], 'A', { turn: [180, 0, 0], mat: 'glow' })],
  pointer: [
    [1.5, 0.5, 2],
    box([0, 0.25, 0.45], [0.5, 0.44, 1], 'A', GLOW),
    box([0.34, 0.25, -0.3], [0.5, 0.44, 1.1], 'A', { turn: [0, 45, 0], mat: 'glow', both: true }),
  ],
  townhouse: [
    [7.6, 8.4, 7],
    box([0, 2.6, 0], [7, 5.2, 6], 'A'),
    box([0, 0.22, 0], [7.2, 0.44, 6.2], '#a99a94'),
    box([0, 5.2, 0], [6.9, 4.24, 4.24], 'A', { turn: [45, 0, 0] }),
    ...[-1, 1].map((k) => box([0, 6.72, k * 1.68], [7.6, 0.24, 5.1], 'B', { turn: [k * 45, 0, 0] })),
    box([0, 8.42, 0], [7.7, 0.24, 0.4], 'B'),
    box([2.3, 7.9, 1.2], [0.8, 1.9, 0.8], '#a8604f'),
    box([2.3, 8.85, 1.2], [1, 0.16, 1], '#fff3dc'),
    box([3.42, 2.6, -2.96], [0.24, 5.2, 0.2], '#fff3dc', BOTH),
    ...window(-2.2, 1.75),
    ...window(2.2, 1.75),
    ...window(-2.2, 4),
    ...window(0, 4),
    ...window(2.2, 4),
    box([0, 1.2, -3.02], [1.5, 2.4, 0.16], '#fff3dc'),
    box([0, 1.15, -3.1], [1.2, 2.2, 0.12], 'B'),
    ball([0.4, 1.15, -3.2], [0.13, 0.13, 0.13], '#ffcf4a', METAL),
    box([0, 0.1, -3.45], [1.8, 0.2, 0.8], '#c9bcae'),
    // The balcony, where people wait.
    box([0, 2.62, -3.45], [6.6, 0.16, 1], '#fff3dc'),
    box([0, 3.32, -3.9], [6.6, 0.1, 0.1], '#fff3dc'),
    ...Array.from({ length: 6 }, (_, i) => box([0.55 + i * 0.54, 3, -3.9], [0.08, 0.66, 0.06], '#fff3dc', BOTH)),
  ],
  station: [
    [12, 8.2, 8],
    box([4.4, 2.5, 0], [3.2, 5, 8], 'A', BOTH),
    box([0, 2.5, 3.8], [6, 5, 0.4], 'A'),
    box([0, 4.75, 0], [6, 0.5, 8], 'A'),
    box([0, 5.15, 0], [12.4, 0.4, 8.4], 'B'),
    box([3.02, 2.3, -4], [0.3, 4.6, 0.2], '#fff3dc', BOTH),
    box([0, 4.62, -4.02], [6.3, 0.3, 0.2], '#fff3dc'),
    box([4.6, 2.2, -4.02], [1.7, 1.9, 0.1], '#fff3dc', BOTH),
    box([4.6, 2.2, -4.06], [1.4, 1.6, 0.1], '#ffcf7d', { ...GLOW, both: true }),
    box([0, 0.03, 0], [6, 0.05, 8], '#8a7f86'),
    box([0, 3, 3.55], [5.4, 2.4, 0.1], '#ffdca0', GLOW),
    // The tower with its bell.
    box([4.4, 6.4, 1.6], [2, 2.4, 2], 'A'),
    box([4.4, 7.3, 1.6], [2.2, 0.2, 2.2], '#fff3dc'),
    cone([4.4, 8.2, 1.6], [2.9, 1.7, 2.9], 'B'),
    ball([0, 5.95, -4], [1.1, 1.1, 0.3], '#ffcf4a', METAL),
    cone([0, 5.98, -4.16], [0.6, 0.86, 0.12], '#e4473a'),
  ],
};
// Where somebody stands on the engine. The first one holds the wheel.
const SEATS = [
  [-0.6, 0.6, -1.72],
  [0.6, 0.6, -1.72],
  [-1.24, 0.6, -0.5],
  [1.24, 0.6, -0.5],
  [-1.24, 0.6, 0.6],
  [1.24, 0.6, 0.6],
  [-0.55, 0.6, 3.42],
  [0.55, 0.6, 3.42],
];
const AXLE = 2.3; // the rear one is so far behind the middle
const LONG = 4.8; // and so far from the front one
// The streets: places, and which of them are joined.
const NODES = [
  [-34, -26], [0, -26], [34, -26], [34, 0], [34, 26], [0, 26], [-34, 26], [-34, 0], [-10, 0], [0, -10], [10, 0], [0, 10], [-41, 0],
]; // prettier-ignore
const EDGES = [
  [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 0], [7, 8], [8, 9], [9, 10], [10, 11], [11, 8], [10, 3], [9, 1], [11, 5], [12, 7],
]; // prettier-ignore
// The houses: x, z, turn. The first one is the bakery.
const HOUSES = [
  [0, -35.5, 180], [-24, -35.5, 180], [-12, -35.5, 180], [12, -35.5, 180], [24, -35.5, 180],
  [-24, 35.5, 0], [-12, 35.5, 0], [0, 35.5, 0], [12, 35.5, 0], [24, 35.5, 0],
  [43.5, -13, 90], [43.5, 0, 90], [43.5, 13, 90], [-43.5, -14, -90], [-43.5, 14, -90],
  [-23, -16.5, 0], [23, -16.5, 0], [-23, 16.5, 180], [23, 16.5, 180],
]; // prettier-ignore
const HYDRANTS = [[-18, -31.6], [6, -31.6], [18, -31.6], [-18, 31.6], [-6, 31.6], [18, 31.6], [39.6, -6.5], [39.6, 6.5], [-39.6, -8.6], [-39.6, 8.6]]; // prettier-ignore
const WALLS = ['#f4e3c1', '#a9c7c9', '#e8b9a4', '#b9cba0', '#f1d593', '#b7aed0', '#dfe0e6'];
const ROOFS = ['#a8483f', '#8a4a5c', '#6a4a6e', '#b4623c', '#4f6078'];
// Where a house can burn, seen from its middle, and where the fire goes from there.
const SPOTS = [[-2.2, 1.1, -3.35], [2.2, 1.1, -3.35], [-2.2, 3.3, -3.3], [0, 3.3, -3.3], [2.2, 3.3, -3.3], [-1.6, 6.1, -2.6], [1.2, 6.1, -2.6]]; // prettier-ignore
const NEXT = [[2], [4], [0, 3, 5], [2, 4, 5, 6], [1, 3, 6], [2, 3, 6], [4, 3, 5]];

/** A place that is given as seen from something with a turn. */
const from = (at: Point, turn: number, [x, y, z]: Point) => {
  const [a, b] = [V.dir(turn), V.dir(turn - 90)];
  return [at[0] + b[0] * x - a[0] * z, (at[1] ?? 0) + y, at[2] + b[2] * x - a[2] * z];
};
/** The speed that brings something from one place to another in a curve, and how long it takes. */
const lob = (a, b, slow = 0.045) => {
  const secs = 0.22 + V.dist(a, b) * slow;
  return { secs, v: V.add(V.scale(V.sub(b, a), 1 / secs), [0, (G * secs) / 2, 0]) };
};
const flown = (a, v, t) => [a[0] + v[0] * t, a[1] + v[1] * t - (G * t * t) / 2, a[2] + v[2] * t];
/** The nearest place to p on the street from a to b, and how far along it is. */
const onto = (p: Player, a, b) => {
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  const k = clamp(((p[0] - a[0]) * dx + (p[2] - a[1]) * dz) / (dx * dx + dz * dz), 0, 1);
  return [a[0] + dx * k, 0, a[1] + dz * k];
};

defineGame({
  name: "Where's the Fire?",
  about:
    'One fire engine, one crew, and a town that keeps catching fire. Drive there, plug the hose into a hydrant, splash, and hold the sheet for whoever has to jump. Save as many houses as you can, together.',
  realm: 'plaza',
  costume: 'worker',
  rating: 'everyone',
  music: { style: 'bouncy', energy: 0.5 },
  players: { min: 1, max: 8, fill: 5 },
  duration: TIME,
  use: [bounds({ size: [104, 84] })],
  settings: { minutes: { type: 'number', label: 'Minutes', default: 5, min: 3, max: 8, step: 1 } },
  controls: [
    { key: 'W A S D', label: 'Walk, or drive the engine' },
    { key: 'E', label: 'Take, plug in, turn on' },
    { key: 'Click', label: 'Splash, or ring the bell' },
    { key: 'Q', label: 'Drop it' },
  ],
  devices: { phone: 'good', tablet: 'good', laptop: 'good', gamepad: 'good' },
  tags: ['co-op', 'driving', 'rescue'],

  // --- The town ---

  setup(game) {
    game.world({
      sky: { top: '#4a4f96', bottom: '#ffb184', clouds: true, stars: true },
      fog: { color: '#d99a90', near: 55, far: 170 },
      sun: { color: '#ffc08a', intensity: 2.1, dir: [-0.65, 0.5, 0.4] },
      ambient: { sky: '#c3bdf0', ground: '#a07a78', intensity: 1.15 },
      ground: { color: '#7fa86b', pattern: 'grass' },
      air: 'none',
      exposure: 0.95,
      height: 5.4,
      move: { speed: 4.6, sprint: 6.6 },
    });
    game.models(MODELS, { solid: (name) => (name === 'hydrant' ? 'cyl' : null) });
    game.state = {
      phase: 'wait', saved: 0, lost: 0, folk: 0, alarms: 0, fires: [], balls: [], people: [], ducks: null, high: 5.4,
      seats: SEATS.map(() => null),
    }; // prettier-ignore
    this.town(game);
    this.engine(game);
    game.spawnPoints = game.players.map((_, i) => [-31.2 + (i % 2) * 1.4, 0.1, (i - (game.players.length - 1) / 2) * 1.5 + 0.1, 90]);
  },

  town(game: Game) {
    const s = game.state;
    const flat = (x, z, w, d, y, color, more?) => game.spawn({ pos: [x, y - 0.04, z], size: [w, 0.05, d], color, ...more });
    const street = (wide, y, color) => {
      for (const z of [-26, 26]) flat(0, z, 68 + wide, wide, y, color);
      for (const x of [-34, 34]) flat(x, 0, wide, 52 - wide, y, color);
      for (const k of [-1, 1]) flat(k * 21.9, 0, 24.2 - wide + 9, wide, y, color);
    };
    street(13, 0.05, '#cdb9a8');
    street(9, 0.07, '#5d5f78');
    flat(-41.6, 0, 7.6, 9, 0.08, '#777892');
    flat(0, 0, 25, 43, 0.06, '#e2c9a6', { pattern: 'tiles' });
    for (let i = 0; i < 11; i++) for (const z of [-26, 26]) flat(-29 + i * 5.8, z, 2.2, 0.22, 0.085, '#f7e3bd');
    for (let i = 0; i < 7; i++) for (const x of [-34, 34]) if (i !== 3) flat(x, -18 + i * 6, 0.22, 2.2, 0.085, '#f7e3bd');

    s.houses = HOUSES.map(([x, z, turn], i) => {
      const pos = [x, 0, z];
      const color = i ? WALLS[i % WALLS.length] : '#f7d9a0';
      const color2 = i ? ROOFS[(i * 3) % ROOFS.length] : '#b4623c';
      const thing = game.spawn({ model: 'townhouse', pos, turn, color, color2 });
      const solid = (at, size) => game.spawn({ shape: 'none', pos: from(pos, turn, at), turn, size, solid: true });
      solid([0, 0, 0], [7, 5.2, 6]);
      solid([0, 5.2, 0], [7, 1.6, 3.8]);
      solid([0, 2.6, -3.45], [6.6, 0.12, 1]);
      const front = from(pos, turn, [0, 0, -9.4]);
      return { i, pos, turn, thing, color, color2, front, hp: TOUGH, oven: 0, spoilt: 0 };
    });
    // A pretzel over the bakery.
    for (const x of [-0.42, 0.42]) game.spawn({ shape: 'ring', pos: [x, 5.2, -31.9], size: [1.1, 0.3, 1.1], tilt: [90, 0, 0], color: '#b06a30' });

    game.spawn({ model: 'station', pos: [-49.3, 0, 0], turn: -90, color: '#c9564a', color2: '#5a4468' });
    for (const z of [-4.4, 4.4]) game.spawn({ shape: 'none', pos: [-49.3, 0, z], size: [8, 5.2, 3.2], solid: true });
    game.spawn({ shape: 'none', pos: [-53, 0, 0], size: [0.4, 5, 6], solid: true, light: { color: '#ffd9a0', power: 14, range: 12 } });

    s.hydrants = HYDRANTS.map(([x, z]) => {
      // Its mouth is on the side of the street.
      const turn = Math.abs(x) > 39 ? (x > 0 ? 90 : -90) : z > 0 ? 0 : 180;
      return {
        thing: game.spawn({ model: 'hydrant', pos: [x, 0, z], turn, color: '#e4473a', hold: 0.5, reach: 2.4, emote: 'hammer' }),
        turn,
        line: null,
        open: false,
      };
    });

    game.spawn({ model: 'fountain', pos: [0, 0, 0], size: [4.6, 2.5, 4.6], color: '#e8d6c0' });
    [[-9.6, -15], [9.6, 15], [9.6, -15], [-9.6, 15]].forEach(([x, z], i) => {
      game.spawn({ model: 'stall', pos: [x, 0, z], turn: x > 0 ? 90 : -90, color: ['#e4473a', '#3f8f8a', '#e9a23b', '#8a5cb0'][i] });
      game.spawn({ model: 'bench', pos: [x * 0.98, 0, z * 0.6], turn: x > 0 ? 90 : -90 });
    }); // prettier-ignore
    const lamp = (x, z) => game.spawn({ model: 'streetlamp', pos: [x, 0, z], light: { color: '#ffcf8a', power: 7, range: 10 } });
    for (const x of [-30, -6, 18]) for (const k of [-1, 1]) lamp(x * k, k * 31.7);
    for (const k of [-1, 1]) for (const z of [-19, 19]) lamp(k * 39.7, z);
    for (const x of [-11.8, 11.8]) for (const z of [-6.3, 6.3]) lamp(x, z);
    // Hedges between the houses, so that nobody drives into the gardens.
    const hedge = (x, z, w, d) => game.block([x, 0, z], [w, 1.1, d], '#5d8f5a', { pattern: 'grass' });
    for (const k of [-1, 1]) {
      for (const x of [-18, -6, 6, 18]) hedge(x, k * 34, 5, 1);
      for (const j of [-1, 1]) {
        hedge(j * 34.8, k * 33.6, 14.6, 1);
        hedge(j * 41.6, k * 25.2, 1, 17);
        hedge(k * 29 - k * 0.4, j * 16.5, 0.9, 6);
        hedge(k * 16.4, j * 16.5, 0.9, 6);
      }
      hedge(42, k * 6.5, 1, 6);
      hedge(-42.2, k * 8.2, 1, 4.6);
      // The parks behind the inner houses.
      for (const j of [-1, 1])
        for (const [x, z] of [[17.5, 9], [21, 10.8], [25, 9.6], [27.4, 11.4]])
          game.spawn({ model: 'tree', pos: [k * x, 0, j * z], turn: x * 40, size: V.scale([2.6, 4.2, 2.6], 0.85 + ((x * 7) % 3) * 0.12), color: pick(['#6fa05c', '#86b065', '#c98f4e', '#5f9468']) });
    } // prettier-ignore
    // The town goes on, and ends in hills.
    for (let i = 0; i < 26; i++) {
      const at = V.circle(1, i, 26);
      const pos = [at[0] * 66, 0, at[2] * 55];
      if (i % 2) game.spawn({ model: 'townhouse', pos, turn: V.turn(pos, [0, 0, 0]) + rand(-20, 20), color: pick(WALLS), color2: pick(ROOFS) });
      else game.spawn({ model: 'tree', pos, size: [4.4, 6.4, 4.4], color: '#6f9a62', solid: false });
      if (i % 3 === 0) game.spawn({ shape: 'sphere', pos: [at[0] * 118, -16, at[2] * 108], size: [70, 36, 70], color: i % 2 ? '#8f7fa8' : '#a586a4' });
    }
  },

  // --- The engine ---

  engine(game: Game) {
    const s = game.state;
    const [at, turn] = [[-36.4, 0, 0], -90];
    const base = game.spawn({ shape: 'none', pos: at, turn, size: [3.1, 0.57, 7.8], solid: true });
    const add = (o) => game.spawn({ ...o, on: base, pos: from(at, turn, o.pos), turn: turn + (o.turn ?? 0) });
    add({ model: 'engine', pos: [0, 0, 0], color: '#d93a2f', color2: '#fff0d6' });
    // Thin walls inside, for whoever stands beside it. The camera looks through them.
    for (const x of [-0.72, 0.72]) add({ shape: 'none', pos: [x, 0.5, 1], size: [0.3, 1.5, 3.9], solid: true });
    for (const z of [-0.95, 2.85]) add({ shape: 'none', pos: [0, 0.5, z], size: [1.7, 1.5, 0.3], solid: true });
    add({ shape: 'none', pos: [0, 0.5, -2.75], size: [2.2, 1, 0.4], solid: true });
    const wheels = [-1, 1].flatMap((k) =>
      [AXLE - LONG, AXLE].map((z) => add({ model: 'wheel', pos: [k * 1.24, 0.5, z], turn: 90, color: '#c9564a', color2: '#fff0d6' })),
    );
    s.e = {
      base, wheels, at, turn, v: 0, steer: 0, roll: 0, stuck: 0, back: 0, still: 0,
      bell: add({ model: 'bell', pos: [0, 1.56, -3.1] }),
      beacons: add({ model: 'beacons', pos: [0, 2.16, -2.42], color: '#5ab4ff', light: { color: '#4a9cff', power: 0, range: 14 } }),
      pointer: add({ model: 'pointer', pos: [0, 3.1, -2.6], color: '#ffd23f', tilt: [38, 0, 0], bob: 0.2, hidden: true }),
      wheel: add({ shape: 'none', pos: [-0.6, 0.6, -1.9], size: [1.2, 0.2, 1], reach: 3 }),
    }; // prettier-ignore
    const tool = (kind, use, pos, more?) => add({ shape: 'none', pos, size: [0.5, 0.3, 0.5], reach: 2.3, tag: 'tool', data: { kind, use }, ...more });
    s.tools = {
      feed: tool('feed', 'Pull out the big hose', [-0.6, 0.7, 3.7]),
      jet: tool('jet', 'Take a hose to splash', [0.6, 0.7, 3.7]),
      sheet: tool('sheet', 'Take the sheet', [1.3, 1, 0.2], { model: 'sheet', size: [1.3, 0.2, 1.3], tilt: [0, 0, 90] }),
      bucket: tool('bucket', 'Take a bucket', [-1.25, 0.62, 0.2], { model: 'bucket', size: [0.5, 0.5, 0.5], color: '#e4473a' }),
    };
    s.lines = [];
    const line = (kind, x, color) => {
      const start = game.spawn({ shape: 'none', pos: at, size: [0.1, 0.1, 0.1], color, color2: '#fff0d6', hidden: true });
      const head = game.spawn({ model: kind === 'feed' ? 'coupling' : 'nozzle', pos: at, hidden: true });
      const water = game.spawn({ shape: 'none', size: [0.1, 0.1, 0.1], color: '#9fe0ff', color2: '#e8f9ff', mat: 'glass', hidden: true });
      s.lines.push({ kind, x, start, head, water, by: null, plug: null, pts: null, wild: 0, on: false });
    };
    line('feed', -0.55, '#e9a23b');
    line('feed', -0.35, '#e9a23b');
    for (let i = 0; i < (game.players.length > 5 ? 3 : 2); i++) line('jet', 0.3 + i * 0.15, ['#d9574a', '#3f8fb5', '#7a5cb0'][i]);
  },

  /** Where something on the engine is, given as seen from its middle. */
  spot: (s, p: Point) => from(s.e.at, s.e.turn, p),

  board(game: Game, p: Player, i) {
    const s = game.state;
    this.drop(game, p);
    this.leave(game, p, true);
    s.seats[i] = p;
    p.data.seat = i;
    p.speed = p.jump = 0;
    p.teleport(this.spot(s, SEATS[i]), s.e.turn);
    p.sound('step');
    if (!i && !p.isBot) p.tip('You drive! The arrow shows the way');
  },
  leave(game: Game, p: Player, stay) {
    const s = game.state;
    const i = p.data.seat;
    if (i === null || i === undefined) return;
    s.seats[i] = null;
    p.data.seat = null;
    p.speed = p.jump = 1;
    if (stay) return;
    const [x, , z] = SEATS[i];
    const free = (q) => (game.floorAt(q[0], q[2]) ?? 0) < 0.3;
    const list = [z > 3 ? [x, 0.1, 5] : [Math.sign(x) * 2.5, 0.1, z], [-Math.sign(x) * 2.5, 0.1, z], [x, 0.1, 5.2]].map((q) => this.spot(s, q));
    p.teleport(list.find(free) ?? list[2], s.e.turn);
  },
  /** A person gets the wheel before a bot does, and whoever comes gets the best free place. */
  seatFor(s, p: Player) {
    const free = s.seats.findIndex((o, i) => !o && (i || !p.isBot));
    if (!p.isBot && s.seats[0]?.isBot) {
      const other = s.seats[0];
      const to = s.seats.indexOf(null);
      return { i: 0, move: to > 0 ? other : null, to };
    }
    return { i: free < 0 ? 0 : free };
  },
  hopOn(game: Game, p: Player) {
    const s = game.state;
    this.leave(game, p, true);
    const { i, move, to } = this.seatFor(s, p);
    if (move) this.board(game, move, to);
    this.board(game, p, i);
  },

  // --- Alarm ---

  start(game) {
    const s = game.state;
    game.setTimer(game.settings.minutes * 60);
    const kinds = shuffle([0, 1, 2, 3, 4, 5, 6, 7]);
    game.players.forEach((p, i) => {
      p.data = { seat: null, tool: null, line: null, thing: null, skill: 0.75 + (kinds[i] % 4) * 0.12, arrow: null };
      p.data.arrow = game.spawn({ model: 'arrow', size: [0.6, 0.7, 0.2], color: '#ffd23f', bob: 0.35, spin: 0.4, hidden: true, only: p });
    });
    this.alarm(game);
    game.every(0.2, () => this.guide(game));
  },
  alarm(game: Game) {
    const s = game.state;
    if (!game.playing) return;
    s.alarms++;
    const n = game.players.length;
    s.hard = (0.72 + s.alarms * 0.11) * (0.5 + n * 0.1);
    // Not next door, and not at the other end of the town.
    const ways = this.ways(s.e.at, s.e.turn);
    const all = s.houses.filter((h) => !h.spoilt && h !== s.house && (h.i || s.alarms > 3)).map((h) => ({ h, long: this.wayTo(ways, h.front).long }));
    const fit = all.filter((o) => o.long > 55 && o.long < 125);
    let { h } = pick(fit.length ? fit : all);
    if (s.alarms === 3) h = s.houses[0].spoilt ? h : s.houses[0];
    s.house = h;
    for (const o of s.houses) if (!o.spoilt) o.hp = TOUGH;
    for (const i of shuffle([0, 1, 2, 3, 4]).slice(0, clamp(1 + Math.ceil(s.alarms / 2), 2, 4))) this.light(game, h, i, 45);
    s.phase = 'board';
    s.until = game.time + (s.alarms > 1 ? 9 : 5);
    game.banner(pick(['Fire! Fire!', 'All aboard!', 'The bell rings!']), {
      sub: h.i ? 'Everybody onto the engine' : 'The bakery is on fire, and the oven throws buns',
      color: '#ffb03a',
      secs: 2.6,
    });
    this.ring(game, s.e.bell);
    game.after(0.5, () => this.ring(game, s.e.bell));
  },
  ring(game: Game, at) {
    game.synth([0, 0.16, 0.32].flatMap((t) => [{ from: 1250, secs: 0.3, at: t, volume: 0.3, type: 'triangle' }, { from: 1870, secs: 0.2, at: t, volume: 0.14 }]), at); // prettier-ignore
    game.state.e.bell.during(0.5, { shake: 1 });
    game.state.rung = game.time;
  },
  depart(game: Game) {
    const s = game.state;
    for (const p of game.players) {
      if (p.data.seat !== null) continue;
      game.fx('dust', p, { size: 1.2 });
      this.hopOn(game, p);
    }
    s.phase = 'drive';
    s.since = game.time;
    // Whoever has looked around while waiting looks ahead again.
    s.seats.forEach((p, i) => p?.teleport(this.spot(s, SEATS[i]), s.e.turn));
    game.music({ style: 'bouncy', energy: 0.85, tempo: 150 });
    // Something to do on the way: small fires beside the street, and ducks that cross it.
    const { way, long } = this.wayTo(this.ways(s.e.at, s.e.turn), s.house.front);
    const along = (far) => {
      let a = s.e.at;
      for (const b of way) {
        const d = V.flat(a, b);
        if (far <= d) return { at: V.lerp(a, b, far / d), turn: V.turn(a, b), rest: Math.min(far, d - far) };
        far -= d;
        a = b;
      }
      return null;
    };
    for (let k = 0; k < 3; k++) {
      const q = along(long * (0.25 + k * 0.22));
      if (q) this.blaze(game, V.go(q.at, q.turn + pick([-90, 90]), 5.4), 60);
    }
    const q = [0.5, 0.42, 0.6, 0.35].map((k) => along(long * k)).find((o) => o && o.rest > 6);
    if (!q) return;
    const side = V.dir(q.turn + 90);
    const things = Array.from({ length: 5 }, (_, i) =>
      game.spawn({
        model: 'duck',
        pos: V.go(q.at, side, -7 - i),
        turn: q.turn + 90,
        size: i ? [0.42, 0.45, 0.52] : [0.85, 0.9, 1.05],
        color: i ? '#ffd84a' : '#fff6e6',
        bob: 0.12,
      }),
    );
    s.ducks?.things.forEach((t) => t.remove());
    s.ducks = { at: q.at, side, turn: q.turn, things, far: -7, go: false };
  },

  // --- The way ---

  /** The ways through the streets from a place to all corners. To turn around costs extra. */
  ways(at, turn) {
    const p = NODES.map(([x, z]) => [x, 0, z]);
    const A = this.street(at);
    const back = (q) => (V.flat(at, q) > 3 && Math.abs(V.bend(turn, V.turn(at, q))) > 100 ? 45 : 0);
    const cost = p.map(() => Infinity);
    const prev = [];
    for (const i of [A.a, A.b]) cost[i] = V.flat(A.on, p[i]) + back(p[i]);
    const open = new Set(p.keys());
    while (open.size) {
      let i = -1;
      for (const k of open) if (i < 0 || cost[k] < cost[i]) i = k;
      open.delete(i);
      for (const [a, b] of EDGES) {
        const j = a === i ? b : b === i ? a : -1;
        const far = j < 0 ? 0 : cost[i] + V.flat(p[i], p[j]);
        if (j >= 0 && far < cost[j]) [cost[j], prev[j]] = [far, i];
      }
    }
    return { at, p, A, back, cost, prev };
  },
  /** The street that is nearest to a place, by its two ends, and the place on it. */
  street(q) {
    let best = null;
    for (const [a, b] of EDGES) {
      const on = onto(q, NODES[a], NODES[b]);
      const far = V.flat(on, q);
      if (!best || far < best.far) best = { a, b, on, far };
    }
    return best;
  },
  /** One of them: its corners, and how long it is. */
  wayTo({ at, p, A, back, cost, prev }, to) {
    const B = this.street(to);
    if (A.a === B.a && A.b === B.b && !back(B.on)) return { way: [B.on], long: V.flat(at, B.on) };
    const [x, y] = [B.a, B.b].map((i) => cost[i] + V.flat(p[i], B.on));
    const way = [B.on];
    for (let i = x < y ? B.a : B.b; i !== undefined; i = prev[i]) way.unshift(p[i]);
    return { way, long: Math.min(x, y) };
  },
  /** How a bot turns the wheel. */
  pilot(game: Game, dt: number) {
    const s = game.state;
    const { e } = s;
    if (e.back > 0) {
      e.back -= dt;
      return { go: -1, side: e.side };
    }
    const to = s.next ?? s.house.front;
    const far = V.flat(e.at, s.stop ?? s.house.front);
    const bend = V.bend(e.turn, V.turn(this.spot(s, [0, 0, AXLE]), to));
    if (far < 3.4) return { go: 0, side: 0 };
    const side = clamp(-bend / 24, -1, 1);
    e.stuck = Math.abs(e.v) < 0.7 && !this.blocked(s) ? e.stuck + dt : 0;
    if (e.stuck > 0.9) Object.assign(e, { stuck: 0, back: 1.3, side: -side });
    return { go: Math.abs(bend) > 50 ? 0.45 : far < 11 ? 0.5 : 0.92, side };
  },
  /** Ducks right in front: the engine waits, whoever drives. */
  blocked(s) {
    return !!s.ducks?.things.some((d, i) => {
      // Those that are over already are not in the way.
      if (s.ducks.far - i * 0.95 > 5.2) return false;
      const v = V.sub(d.pos, s.e.at);
      const [ahead, side] = [V.dir(s.e.turn), V.dir(s.e.turn - 90)].map((a) => a[0] * v[0] + a[2] * v[2]);
      return ahead > 2 && ahead < 9.5 && Math.abs(side) < 2.3;
    });
  },
  drive(game: Game, dt: number) {
    const s = game.state;
    const { e } = s;
    const who = s.seats[0];
    let [go, side] = [0, 0];
    if (s.phase === 'drive' && who) {
      e.idle = who.isBot || who.input.x || who.input.z ? 0 : (e.idle ?? 0) + dt;
      // Who has put the tablet down keeps the wheel, but the others need not wait.
      if (who.isBot || e.idle > 6) ({ go, side } = this.pilot(game, dt));
      else {
        const [d, r] = [V.dir(who.turn), V.dir(who.turn - 90)];
        go = who.input.x * d[0] + who.input.z * d[2];
        side = who.input.x * r[0] + who.input.z * r[2];
      }
    }
    const duck = go > 0 && this.blocked(s);
    if (duck && game.time > (s.quack ?? 0)) {
      s.quack = game.time + 1.2;
      game.synth(
        [0, 0.2].map((at) => ({ from: 420, to: 300, secs: 0.13, at, type: 'sawtooth', volume: 0.25 })),
        s.ducks.things[0],
      );
      if (!who.isBot) who.tip('Ring the bell, and the ducks hurry');
    }
    const want = duck ? 0 : go > 0.1 ? go * 10.5 : go < -0.1 ? go * 4 : 0;
    e.v += clamp(want - e.v, -(duck ? 16 : 11) * dt, 8 * dt);
    if (Math.abs(e.v) < 0.05 && !want) e.v = 0;
    e.steer += clamp(side * 36 - e.steer, -190 * dt, 190 * dt);
    const rate = clamp((e.v / LONG) * Math.tan(e.steer / 57.3) * 57.3, -62, 62);
    if (e.v) {
      const turn = e.turn - rate * dt;
      // It turns around the rear axle.
      const rear = V.go(this.spot(s, [0, 0, AXLE]), V.dir(turn), e.v * dt);
      const to = V.go(rear, V.dir(turn), AXLE);
      const at = e.base.slide([to[0], 0, to[2]], turn);
      const off = V.flat(at, to);
      if (off > 0.02) {
        if (off > 0.09 && Math.abs(e.v) > 4 && who?.ready('crash', 1)) {
          game.fx('dust', this.spot(s, [0, 0.6, -3.9 * Math.sign(e.v)]), { size: 1.6, sound: 'punch' });
          for (const p of s.seats) p?.shake(0.4);
        }
        e.v *= 1 - Math.min(0.6, off * 5);
      }
      Object.assign(e, { at: [at[0], 0, at[2]], turn });
      e.roll = (e.roll - ((e.v * dt) / 0.5) * 57.3 * 0.55) % 360;
      e.base.moveTo(e.at, dt, turn);
    }
    if (e.v || Math.abs(e.steer - (e.shown ?? 0)) > 1) {
      e.shown = e.steer;
      e.wheels.forEach((w, i) => (w.tilt = [0, i % 2 ? 0 : -e.steer, e.roll]));
    }
    // The engine hums, higher the faster it is.
    if (s.phase === 'drive' && game.time > (e.hum ?? 0)) {
      e.hum = game.time + 0.24;
      const f = 62 + Math.abs(e.v) * 7;
      game.synth([{ from: f, to: f * 1.04, secs: 0.3, type: 'sawtooth', volume: 0.1 }], e.base);
    }
    const lit = s.phase === 'drive' || s.phase === 'board';
    const flash = lit && Math.floor(game.time * 3) % 2 ? 26 : 5;
    if (e.flash !== flash) e.beacons.light = { color: '#4a9cff', power: (e.flash = flash), range: 15 };
    this.riders(game, dt);
  },
  riders(game: Game, dt: number) {
    const s = game.state;
    s.seats.forEach((p, i) => {
      if (p && V.flat(p, this.spot(s, SEATS[i])) > 0.7) p.teleport(this.spot(s, SEATS[i]));
    });
    if (s.phase === 'board') {
      for (const p of game.players) if (p.data.seat === null && V.flat(p, s.e.at) < 5.4 && s.e.base.covers(p, 1.5)) this.hopOn(game, p);
      if (game.time > s.until || game.players.every((p) => p.data.seat !== null)) this.depart(game);
    }
    const { e } = s;
    // Too late: it is only soot now, and the bell rings for the next one.
    if (s.phase === 'drive' && !this.burning(s).length) {
      s.phase = 'done';
      game.after(2.4, () => this.alarm(game));
    }
    // They have stopped at a fire: everybody gets off.
    const here = s.phase === 'drive' && this.burning(s).some((h) => V.flat(e.at, h.front) < NEAR);
    e.still = here && Math.abs(e.v) < 0.4 ? e.still + dt : 0;
    if (e.still > 0.5) this.arrive(game);
    // From far away while walking, closer to the ground than from the engine.
    const high = s.phase === 'drive' ? 8.4 : 5.4;
    if (s.high !== high) {
      s.high = s.high < high ? Math.min(high, s.high + 0.5) : Math.max(high, s.high - 0.25);
      game.world({ height: s.high });
    }
  },
  walk(game: Game, dt: number) {
    const s = game.state;
    const d = s.ducks;
    if (!d) return;
    if (V.flat(s.e.at, d.at) < 27) d.go = true;
    if (d.go) d.far += dt * (game.time - (s.rung ?? -9) < 2.5 ? 6 : 1.5);
    d.things.forEach((t, i) => {
      const far = d.far - i * 0.95;
      t.moveTo(V.go(d.at, d.side, Math.min(far, 7.4 + i * 0.6)), dt * 2);
    });
    if (d.far > 13 && V.flat(s.e.at, d.at) > 16) {
      d.things.forEach((t) => t.remove());
      s.ducks = null;
    }
  },
  arrive(game: Game) {
    const s = game.state;
    s.phase = 'fight';
    s.since = game.time;
    s.e.v = s.e.still = 0;
    for (const p of game.players) this.leave(game, p);
    this.tools(game);
    // Who drives on and comes back finds the same people.
    if (s.met !== s.alarms) this.jumpers(game);
    s.met = s.alarms;
    game.music({ style: 'bouncy', energy: 0.7, tempo: 132 });
    if (s.alarms === 1) game.banner('Water!', { sub: 'Bring the big hose to a hydrant', color: '#7fd4ff', secs: 2.6 });
  },

  // --- Fire ---

  burning: (s) => s.houses.filter((h) => !h.spoilt && s.fires.some((f) => f.house === h)),
  light(game: Game, house, i, heat = 4) {
    const s = game.state;
    if (house.spoilt || s.fires.some((f) => f.house === house && f.i === i)) return;
    this.flame(game, { house, i, at: from(house.pos, house.turn, SPOTS[i]), turn: house.turn, heat });
  },
  /** A small fire on the ground. */
  blaze(game: Game, at, heat = 40) {
    if (game.state.fires.filter((f) => !f.house).length < 8)
      this.flame(game, { house: null, at: [at[0], 0.05, at[2]], turn: rand(360), heat, until: game.time + 40 });
  },
  flame(game: Game, f) {
    const color = pick(['#ff5a1f', '#ff6a24', '#f9481c']);
    f.thing = game.spawn({ model: 'flame', pos: f.at, turn: f.turn, size: [0.2, 0.3, 0.2], color, color2: '#ffc23a', shake: 0.6 });
    f.jump = rand(5, 8);
    f.puff = 0;
    game.state.fires.push(f);
  },
  out(game: Game, f, by) {
    f.dead = true;
    f.thing.remove();
    game.fx('smoke', f.at, { color: '#ffffff', size: 1.3, sound: 'splash', volume: 0.5 });
    if (by) by.score++;
  },
  burn(game: Game, dt: number) {
    const s = game.state;
    for (const f of [...s.fires]) {
      if (f.dead) continue;
      if (f.wet) f.wet = false;
      else f.heat = Math.min(100, f.heat + dt * (f.house ? 4.6 * s.hard : 1.5));
      if (f.heat <= 0) {
        this.out(game, f, f.last);
        continue;
      }
      const k = Math.round(6 + f.heat * 0.17) / 10;
      if (k !== f.k) f.thing.size = [k * (f.house ? 1.05 : 0.9), (f.k = k) * 1.3, k * 0.7];
      if ((f.puff -= dt) < 0) {
        f.puff = rand(1.4, 2.4);
        game.fx('smoke', V.add(f.at, [0, k * 1.2, 0]), { color: f.heat < 30 ? '#d8d0d8' : '#7a6a78', size: 0.5 + f.heat * 0.006 });
      }
      if (!f.house) {
        if (game.time > f.until) this.out(game, f);
        continue;
      }
      if (f.heat < 65 || (f.jump -= dt) > 0) continue;
      f.jump = rand(4.5, 7) / s.hard;
      const free = NEXT[f.i].filter((i) => !s.fires.some((o) => o.house === f.house && o.i === i));
      if (free.length) {
        const i = pick(free);
        game.fx('tracer', f.at, { to: from(f.house.pos, f.house.turn, SPOTS[i]), color: '#ffb03a' });
        this.light(game, f.house, i);
        game.sound('crack', f.at, { volume: 0.5 });
      } else if (f.i > 4 && s.phase === 'fight') this.ember(game, f);
    }
    s.fires = s.fires.filter((f) => !f.dead);
    for (const h of this.burning(s)) this.wear(game, h, dt);
  },
  /** From a burning roof to the house next door, slowly and in a high curve. A splash stops it. */
  ember(game: Game, f) {
    const s = game.state;
    if (!chance(0.4) || s.balls.some((b) => b.kind === 'ember') || this.burning(s).length > 1) return;
    const next = s.houses.filter((h) => h !== f.house && !h.spoilt && V.flat(h, f.house) < 15);
    if (next.length) this.throwIt(game, 'ember', V.add(f.at, [0, 1, 0]), from(pick(next).pos, pick(next).turn, SPOTS[3]), 0.2);
  },
  wear(game: Game, h, dt: number) {
    const s = game.state;
    const heat = s.fires.reduce((sum, f) => sum + (f.house === h ? f.heat : 0), 0);
    h.hp -= dt * 4.2 * (heat / 700) ** 1.2;
    if (!h.i && s.phase !== 'board' && (h.oven -= dt) < 0) {
      h.oven = rand(3.2, 5) / Math.sqrt(s.hard);
      const near = game.players.filter((p) => p.data.seat === null && V.flat(p, h.front) < 13);
      const to = near.length && chance(0.6) ? V.add(pick(near).pos, [rand(-1, 1), 0, rand(-1, 1)]) : from(h.front, h.turn, [rand(-9, 9), 0, rand(-2, 3)]);
      this.throwIt(game, 'bun', from(h.pos, h.turn, [0, 1.6, -3.6]), [to[0], 0.1, to[2]], 0.14);
      game.sound('pop', h.pos);
    }
    if (h.hp > 0) return;
    // Nobody is hurt, but it needs a painter.
    h.spoilt = game.time;
    s.lost++;
    h.thing.color = '#5a5058';
    h.thing.color2 = '#3f3a44';
    for (const f of s.fires) if (f.house === h) this.out(game, f);
    for (const n of s.people) if (n.data.house === h && !n.data.fly) this.jump(game, n, null);
    game.banner('This one is all soot', {
      sub: 3 - s.lost > 0 ? 'The town can bear ' + (3 - s.lost) + ' more' : 'That was one too many',
      color: '#ff8a7a',
      secs: 2.6,
    });
    game.sound('lose');
    if (s.lost >= 3) game.end({ winners: [], reason: 'Three sooty houses, and ' + this.tally(s) });
  },
  tally: (s) => s.saved + (s.saved === 1 ? ' house' : ' houses') + ' and ' + s.folk + (s.folk === 1 ? ' person' : ' people') + ' saved',
  /** Is it all out? */
  check(game: Game) {
    const s = game.state;
    if (s.phase !== 'fight' || !game.playing || this.burning(s).length || s.balls.some((b) => b.kind === 'ember')) return;
    if (s.people.some((n) => !n.data.fly && !n.data.free)) return;
    s.phase = 'done';
    const good = s.hurt.filter((h) => !h.spoilt);
    s.saved += good.length;
    for (const p of game.players) this.drop(game, p);
    for (const l of s.lines) this.reel(game, l);
    for (const h of s.hydrants) Object.assign(h, { open: false, line: null });
    this.tools(game);
    if (good.length) {
      const clean = Math.round(good.reduce((n, h) => n + h.hp, 0) / good.length);
      for (const p of game.players) {
        p.score += 3 * good.length;
        p.emote('dance', 2.5);
      }
      for (const x of [-3, 0, 3]) game.fx('confetti', from(good[0].pos, good[0].turn, [x, 5, -5]));
      game.sound('fanfare');
      game.banner('The fire is out!', {
        sub: clean > 80 ? 'Hardly a black spot on it' : clean > 45 ? 'A bit of paint, and it is like new' : 'That was close!',
        color: '#9be37a',
        secs: 2.8,
      });
    }
    game.after(3.4, () => this.alarm(game));
  },

  // --- People who wait on the balcony ---

  jumpers(game: Game) {
    const s = game.state;
    s.hurt = [s.house];
    const n = s.alarms < 2 ? 1 : game.players.length > 4 && s.alarms > 2 ? 3 : 2;
    const h = s.house;
    for (const x of shuffle([-1.1, 1.1, 3.3]).slice(0, n)) {
      const npc = game.npc({ pos: from(h.pos, h.turn, [x, 2.8, -3.45]), turn: h.turn, name: ' ' });
      Object.assign(npc, { nameHidden: true, speed: 0, jump: 0 });
      npc.data = { house: h, spot: from(h.pos, h.turn, [x, 0.06, -5.9]), wave: rand(0, 2) };
      npc.data.mark = game.spawn({ shape: 'ring', pos: npc.data.spot, size: [2, 0.12, 2], color: '#7dff9a', mat: 'glow' });
      s.people.push(npc);
    }
  },
  /** Down onto the sheet, up again, and onto the feet. Without a sheet they climb down, and are black in the face. */
  jump(game: Game, n, by) {
    const d = n.data;
    d.mark.remove();
    n.ghost = true;
    d.fly = { t: 0, a: n.pos, b: d.spot, by, hop: 0 };
    if (!by) n.paint = { head: '#4a444c' };
    game.synth([{ from: 700, to: 260, secs: 0.8, volume: 0.25 }], n);
  },
  folk(game: Game, dt: number) {
    const s = game.state;
    for (const n of [...s.people]) {
      const d = n.data;
      if (d.free) {
        if (game.time < d.free) continue;
        n.removeNpc();
        s.people = s.people.filter((o) => o !== n);
      } else if (d.fly) {
        const f = d.fly;
        const secs = f.hop ? 1 : 0.95;
        f.t = Math.min(1, f.t + dt / secs);
        const high = f.hop ? 2.3 : 0.9;
        const at = V.lerp(f.a, f.b, f.t);
        n.teleport([at[0], at[1] + high * 4 * f.t * (1 - f.t), at[2]]);
        if (f.t < 1) continue;
        if (f.by && !f.hop) {
          Object.assign(f, { t: 0, a: f.b, b: from(d.spot, d.house.turn, [pick([-2.4, 2.4]), 0, -0.6]), hop: 1 });
          game.synth([{ from: 160, to: 520, secs: 0.22, volume: 0.5 }], n);
          f.by.data.thing?.during(0.25, { tilt: [0, 0, 6] });
          continue;
        }
        if (f.by) {
          s.folk++;
          f.by.gain(3, 'for a safe landing');
          game.fx('hearts', V.add(n.pos, [0, 1.6, 0]), { sound: 'coin' });
          n.say(pick(['Thank you!', 'Once more!', 'Wheee!', 'My hero!']));
        } else n.say(pick(['I took the pipe.', 'Achoo!', 'All black!']));
        n.ghost = false;
        n.speed = 1;
        d.free = game.time + 5;
        n.goTo(from(d.house.pos, d.house.turn, [pick([-6, 6]), 0, -6.2]), { near: 0.6 });
      } else {
        if ((d.wave -= dt) < 0) {
          d.wave = rand(2.4, 4);
          n.emote('wave', 2);
          if (chance(0.4)) n.say(pick(['Help!', 'Over here!', 'It is warm up here!', 'Yoo-hoo!']), 1.8);
        }
        const by = game.players.find((p) => p.data.tool === 'sheet' && V.flat(V.go(p, p.turn, 1.35), d.spot) < 1.35);
        const lost = d.house.spoilt || (d.since ??= game.time) + 65 < game.time;
        if (by) this.jump(game, n, by);
        else if (lost) this.jump(game, n, null);
      }
    }
  },

  // --- Hoses and other tools ---

  /** What lies on the engine and can be taken now. */
  tools(game: Game) {
    const s = game.state;
    const on = s.phase === 'fight';
    for (const [kind, t] of Object.entries<Thing>(s.tools)) {
      const left =
        kind === 'bucket' || (kind === 'sheet' ? !game.players.some((p) => p.data.tool === 'sheet') : s.lines.some((l) => l.kind === kind && !l.pts));
      const use = on && left ? t.data.use : null;
      if (t.use !== use) t.use = use;
      if (kind === 'sheet' && t.hidden === left) t.hidden = !left;
    }
    // Not at once, or the driver sends all of them back by mistake.
    const wheel = on && game.time - s.since > 10 && !s.lines.some((l) => l.pts) ? 'Everybody back on' : null;
    if (s.e.wheel.use !== wheel) s.e.wheel.use = wheel;
    for (const h of s.hydrants) {
      const use = on && !h.open && V.flat(h.thing, s.e.at) < REACH + 5 ? (h.line ? 'Turn on the water' : 'Plug in the big hose') : null;
      if (h.thing.use !== use) h.thing.use = use;
    }
  },
  take(game: Game, p: Player, kind) {
    const s = game.state;
    this.drop(game, p);
    const d = p.data;
    if (kind === 'feed' || kind === 'jet') {
      const l = s.lines.find((o) => o.kind === kind && !o.pts);
      if (!l) return;
      const at = this.spot(s, [l.x, 1.25, 3.2]);
      Object.assign(l, { by: p, pts: [at, V.lerp(at, p.pos, 0.5), p.pos], wild: 0 });
      Object.assign(l.start, { pos: at, hidden: false });
      l.head.hidden = false;
      l.head.attach(p, kind === 'jet' ? [0.3, 0.95, -0.55] : [0.3, 0.75, -0.5]);
      l.water.attach(p, [0.3, 1.05, -1]);
      d.line = l;
    } else if (kind === 'sheet') {
      d.thing = game.spawn({ model: 'sheet' }).attach(p, [0, 0.55, -1.55]);
      p.speed = 0.85;
    } else d.thing = game.spawn({ model: 'bucket', size: [0.46, 0.46, 0.46], color: '#e4473a' }).attach(p, [0.34, 0.75, -0.5]);
    d.tool = kind;
    game.sound('click', p);
    this.tools(game);
  },
  /** Puts down what somebody has. A nozzle with water in it goes wild for a moment. */
  drop(game: Game, p: Player) {
    const s = game.state;
    const d = p.data;
    if (!d.tool) return;
    const l = d.line;
    if (l) {
      l.by = null;
      l.head.attach(null);
      l.head.pos = V.go(p.pos, p.turn, 0.6);
      if (l.kind === 'jet' && this.power(s) && s.phase === 'fight') l.wild = 3.6;
      else this.reel(game, l);
    }
    d.thing?.remove();
    Object.assign(d, { tool: null, line: null, thing: null });
    p.speed = 1;
    this.tools(game);
  },
  reel(game: Game, l) {
    if (l.by) this.drop(game, l.by);
    Object.assign(l, { pts: null, plug: null, wild: 0, on: false });
    for (const t of [l.start, l.head, l.water]) t.hidden = true;
  },
  /** How much water there is for each nozzle, 0 to 1: a hydrant is enough for two. */
  power(s) {
    const n = s.lines.filter((l) => l.kind === 'jet' && l.on).length;
    return Math.min(1, (s.hydrants.filter((h) => h.open && h.line).length * 2) / Math.max(1, n));
  },
  onUse(game, { player: p, thing }) {
    const s = game.state;
    if (s.phase !== 'fight' || p.data.seat !== null) return;
    if (thing.tag === 'tool') return this.take(game, p, thing.data.kind);
    if (thing === s.e.wheel) {
      s.phase = 'board';
      s.until = game.time + 6;
      for (const o of game.players) this.drop(game, o);
      this.tools(game);
      return this.ring(game, s.e.bell);
    }
    const h = s.hydrants.find((o) => o.thing === thing);
    if (!h) return;
    const l = p.data.line;
    if (h.line) {
      h.open = true;
      game.sound('powerup', thing);
      game.synth([{ from: 200, to: 900, secs: 1.1, type: 'noise', volume: 0.4 }], thing);
      p.gain(1, 'for the water');
    } else if (l?.kind === 'feed') {
      const at = from(h.thing.pos, h.turn, [0, 0.52, -0.42]);
      l.head.attach(null);
      Object.assign(l.head, { pos: at, turn: h.turn });
      Object.assign(l, { by: null, plug: at });
      h.line = l;
      Object.assign(p.data, { tool: null, line: null });
      game.sound('click', thing, { volume: 1.6 });
      game.fx('sparks', at, { color: '#ffd23f', size: 0.7, sound: 'hammer' });
      p.gain(1, 'and click!');
    } else {
      p.tip('First bring the big hose from the engine');
      if (!p.isBot && p.ready('leak', 3)) {
        // One turns it a little, and gets wet.
        game.fx('splash', V.add(thing.pos, [0, 0.8, 0]), { size: 1.4, sound: 'splash' });
        p.push(V.scale(V.norm(V.sub(p.pos, thing.pos)), 7));
      }
    }
    this.tools(game);
  },
  onAction(game, { player: p, action }) {
    const s = game.state;
    const d = p.data;
    if (action === 'ability') return this.drop(game, p);
    if (action !== 'primary' || !game.playing) return;
    if (d.seat === 0) return void (p.ready('bell', 0.7) && this.ring(game, s.e.bell));
    if (d.tool === 'bucket' || d.seat > 0) return this.toss(game, p);
    if (d.tool === 'jet' && !this.power(s) && !p.isBot) p.tip('No water yet: plug the big hose into a hydrant');
  },

  /** The hose lies where it was pulled to: each piece follows the next one, and slides along houses. */
  lay(game: Game, l, dt: number) {
    const s = game.state;
    const { pts, by } = l;
    const end = by ? V.go([by.pos[0], by.pos[1] + 0.8, by.pos[2]], by.turn, 0.3) : (l.plug ?? l.head.pos);
    const n = () => pts.length - 1;
    const pull = (i, k) => {
      const far = V.dist(pts[i], pts[k]);
      if (far > 1) pts[i] = V.lerp(pts[k], pts[i], 1 / far);
    };
    pts[n()] = end;
    for (let i = n() - 1; i > 0; i--) pull(i, i + 1);
    while (pts.length < REACH && V.dist(pts[0], pts[1]) > 1) pts.splice(1, 0, V.lerp(pts[0], pts[1], 0.5));
    if (pts.length > 4 && V.dist(pts[0], pts[2]) < 0.9) pts.splice(1, 1);
    for (let i = 1; i < n(); i++) {
      pull(i, i - 1);
      const p = (pts[i] = [pts[i][0], Math.max(0.12, pts[i][1] - dt * 3), pts[i][2]]);
      for (const [at, turn, w, d] of [...s.near, [s.e.at, s.e.turn, 1.75, 4.15]]) {
        const [f, r] = [V.dir(turn), V.dir(turn - 90)];
        const [dx, dz] = [p[0] - at[0], p[2] - at[2]];
        const [x, z] = [dx * r[0] + dz * r[2], -dx * f[0] - dz * f[2]];
        const [ox, oz] = [w - Math.abs(x), d - Math.abs(z)];
        if (ox <= 0 || oz <= 0) continue;
        pts[i] = V.go(p, V.scale(ox < oz ? r : f, ox < oz ? Math.sign(x) || 1 : -(Math.sign(z) || 1)), Math.min(ox, oz));
      }
    }
    const over = V.dist(pts[n() - 1], end) - 1;
    if (by && over > 0.15) {
      // It is as long as it is.
      by.push(V.scale(V.norm([pts[n() - 1][0] - end[0], 0, pts[n() - 1][2] - end[2]]), clamp(over * 4, 0, 3) * dt * 14));
      if (!by.isBot && by.ready('long', 5)) by.tip(l.kind === 'feed' ? 'The hose ends here. Is there a nearer hydrant?' : 'The hose ends here');
      if (over > 3) this.drop(game, by);
    }
    l.age = (l.age ?? 0) + dt;
    if (l.age < 0.14 || !l.pts) return;
    l.age = 0;
    const wet = this.power(s) > 0 && (l.kind === 'jet' || s.hydrants.some((h) => h.line === l && h.open));
    const wide = wet ? 0.2 : 0.1;
    const sum = Math.round(pts.reduce((a, p) => a + p[0] * 31 + p[2] * 17, 0) * 5) + wide + (by?.id ?? 0);
    if (sum === l.sum) return;
    l.sum = sum;
    // Places that are close together would make a knot in the picture.
    const points = [];
    for (const q of pts.slice(1, -1)) if (V.dist(q, points.at(-1) ?? pts[0]) > 0.5 && V.dist(q, end) > 0.4) points.push(q);
    l.start.rope = { points, wide, flow: wet ? 5 : 0, to: l.head };
  },

  /** Where somebody aims, with a little help when a fire is right beside the crosshair. */
  aimOf(game: Game, p: Player, hand, reach) {
    const s = game.state;
    const d = p.data;
    let to = null;
    if (p.isBot) to = d.aim && V.add(d.aim.at, d.off ?? [0, 0, 0]);
    else {
      const look = V.add(V.scale(V.dir(p.turn), Math.cos(p.pitch / 57.3)), [0, Math.sin(p.pitch / 57.3), 0]);
      const eye = V.add(p.pos, [0, 1.6, 0]);
      to = d.seat === null ? p.aim(30).pos : V.add(eye, V.scale(look, look[1] < -0.05 ? Math.min(24, eye[1] / -look[1]) : 24));
      let best = d.seat === null ? 9 : 25;
      const high = (v) => Math.atan2(v[1], Math.hypot(v[0], v[2])) * 57.3;
      const way = V.sub(to, eye);
      for (const at of [...s.fires.map((f) => V.add(f.at, [0, 0.4, 0])), ...s.balls.filter((b) => b.kind !== 'drop').map((b) => b.at)]) {
        const v = V.sub(at, eye);
        const off = Math.hypot(V.bend(V.turn([0, 0, 0], way), V.turn([0, 0, 0], v)), (high(way) - high(v)) * 0.8);
        if (V.dist(at, hand) < reach + 1 && off < best) [best, to] = [off, at];
      }
    }
    if (!to) return null;
    const far = V.dist(hand, to);
    return far > reach ? [hand[0] + ((to[0] - hand[0]) * reach) / far, Math.max(0.1, to[1] - (far - reach)), hand[2] + ((to[2] - hand[2]) * reach) / far] : to;
  },
  spray(game: Game, l, dt: number) {
    const s = game.state;
    const p = l.by;
    const power = this.power(s);
    let [hand, to] = [null, null];
    if (l.wild > 0) {
      // Nobody holds it: it dances around and wets everybody.
      l.wild -= dt;
      const a = game.time * 500 + Math.sin(game.time * 9) * 160;
      hand = l.head.pos;
      to = V.go(hand, a, 5);
      const at = V.go(l.pts.at(-2), a * 0.7, 0.9);
      l.head.moveTo([at[0], 0.4 + Math.abs(Math.sin(game.time * 11)) * 0.8, at[2]], dt * 2, a);
      l.water.pos = hand;
      if (l.wild <= 0 || !power) return this.reel(game, l);
    } else if (p && (p.isBot ? p.data.aim : p.input.primary) && s.hydrants.some((h) => h.open)) {
      hand = from(p.pos, p.turn, [0.3, 1.05, -1]);
      l.on = true;
      to = this.aimOf(game, p, hand, 8 + 6 * power);
    }
    l.on = !!to;
    if (l.water.hidden === l.on) l.water.hidden = !l.on;
    if (!l.on) return;
    const { v, secs } = lob(hand, to);
    if ((l.beat = !l.beat)) l.water.rope = { points: [1, 2, 3, 4, 5, 6].map((i) => flown(hand, v, (secs * i) / 6)), wide: 0.14 + 0.12 * power, flow: 16 };
    this.wet(game, to, 1.5, 24 * power * dt, p);
    for (const o of game.players) {
      if (o === p || o.data.seat !== null) continue;
      const near = [0.5, 0.75, 1].some((k) => V.dist(flown(hand, v, secs * k), V.add(o.pos, [0, 0.8, 0])) < 1.1);
      if (near) o.push(V.scale(V.norm([v[0], 0, v[2]]), 42 * dt));
      if (near && !o.isBot && o.ready('soaked', 6)) o.tip('Splish, splash!');
    }
    for (const b of s.balls)
      if (b.kind !== 'drop' && !b.done && [0.4, 0.6, 0.8, 1].some((k) => V.dist(flown(hand, v, secs * k), b.at) < 1.3)) this.fizzle(game, b, p);
    if (game.time < (l.fx ?? 0)) return;
    l.fx = game.time + 0.16;
    game.fx('splash', to, { size: 0.45 });
    if (s.fires.some((f) => f.wet && V.dist(f.at, to) < 2)) game.fx('smoke', to, { color: '#ffffff', size: 0.55 });
    if (chance(0.4)) game.synth([{ from: 2400, to: 1500, secs: 0.35, type: 'noise', volume: 0.14 }], hand);
  },
  /** Water at a place. */
  wet(game: Game, at, r, cold, by) {
    for (const f of game.state.fires) {
      const far = V.dist(V.add(f.at, [0, 0.4, 0]), at);
      if (far > r) continue;
      f.heat -= cold * (far > r * 0.6 ? 0.5 : 1);
      f.wet = true;
      f.last = by;
    }
  },

  // --- What flies: buckets of water, buns and embers ---

  toss(game: Game, p: Player) {
    if (!p.ready('toss', p.data.seat > 0 ? 1 : 1.3)) return;
    const hand = V.add(p.pos, [0, 1.5, 0]);
    const to = this.aimOf(game, p, hand, p.data.seat > 0 ? 18 : 10);
    if (!to) return;
    this.throwIt(game, 'drop', hand, to, 0.05, p);
    game.sound('whoosh', p, { volume: 0.6 });
  },
  throwIt(game: Game, kind, a, b, slow, by = null) {
    const { v, secs } = lob(a, b, slow);
    const thing = game.spawn(
      kind === 'ember'
        ? { model: 'flame', pos: a, size: [0.6, 0.8, 0.5], color: '#ff7a2c', color2: '#ffe27a' }
        : { model: kind, pos: a, spin: kind === 'bun' ? 1 : 0 },
    );
    // One sees where it comes down.
    const mark =
      kind === 'drop' ? null : game.spawn({ shape: 'ring', pos: b[1] < 1 ? [b[0], 0.1, b[2]] : b, size: [1.7, 0.1, 1.7], color: '#ff8a3c', mat: 'glow' });
    game.state.balls.push({ kind, thing, mark, a, b, v, secs, t: 0, at: a, by });
  },
  fizzle(game: Game, b, by) {
    b.done = true;
    b.thing.remove();
    b.mark?.remove();
    game.fx('smoke', b.at, { color: '#ffffff', sound: 'pop' });
    if (by) by.gain(1, b.kind === 'bun' ? 'for a wet bun' : 'for a wet spark');
  },
  fly(game: Game, dt: number) {
    const s = game.state;
    for (const b of s.balls) {
      if (b.done) continue;
      b.t += dt;
      b.at = flown(b.a, b.v, Math.min(b.t, b.secs));
      b.thing.pos = b.at;
      if (b.kind === 'drop') for (const o of s.balls) if (o.kind !== 'drop' && !o.done && V.dist(o.at, b.at) < 1.4) this.fizzle(game, o, b.by);
      const sheet =
        b.kind === 'bun' && b.at[1] < 1.2 && b.t > 0.6 && game.players.find((p) => p.data.tool === 'sheet' && V.flat(V.go(p, p.turn, 1.5), b.at) < 1.4);
      if (sheet) {
        this.fizzle(game, b, null);
        sheet.gain(2, 'for a fresh bun');
        continue;
      }
      if (b.t < b.secs) continue;
      b.done = true;
      b.thing.remove();
      b.mark?.remove();
      if (b.kind === 'drop') {
        this.wet(game, b.b, 1.9, 22, b.by);
        game.fx('splash', b.b, { size: 0.9, sound: 'splash', volume: 0.6 });
        for (const o of game.players) if (o !== b.by && o.data.seat === null && V.flat(o, b.b) < 1.4) o.push(V.scale(V.norm([b.v[0], 0, b.v[2]]), 6));
        continue;
      }
      game.fx('sparks', b.b, { color: '#ff8a3c', sound: 'crack' });
      if (b.kind === 'ember') {
        const h = s.houses.find((o) => !o.spoilt && V.flat(o, b.b) < 5);
        if (!h) continue;
        this.light(game, h, 3, 25);
        if (!s.hurt.includes(h)) s.hurt.push(h);
        game.banner('It has jumped next door!', { color: '#ff8a3c', secs: 2 });
        continue;
      }
      const hit = game.players.filter((p) => p.data.seat === null && V.flat(p, b.b) < 1.2);
      for (const p of hit) {
        p.hit({ dir: V.norm([b.v[0], 0, b.v[2]]), push: 6, up: 3, stun: 0.7, sound: 'squish' });
        p.paint = { head: '#4a444c', top: '#5a5058' };
        p.say(pick(['Hot!', 'Fresh from the oven!', 'Ow, bread!']));
        game.after(7, () => (p.paint = null));
      }
      if (!hit.length) this.blaze(game, b.b);
    }
    s.balls = s.balls.filter((b) => !b.done);
  },

  tick(game, dt) {
    const s = game.state;
    if (!game.playing || s.phase === 'wait') return;
    // The houses that a hose has to go around.
    if (s.nearAt !== s.phase + s.alarms) {
      s.nearAt = s.phase + s.alarms;
      s.near = s.houses.filter((h) => V.flat(h, s.e.at) < 30).map((h) => [h.pos, h.turn, 3.75, 3.4]);
    }
    this.drive(game, dt);
    this.walk(game, dt);
    this.burn(game, dt);
    this.fly(game, dt);
    this.folk(game, dt);
    for (const l of s.lines) {
      if (l.pts) this.lay(game, l, dt);
      if (l.pts && l.kind === 'jet') this.spray(game, l, dt);
    }
    // A bright fire lights up the street.
    const h = s.house;
    const heat = s.fires.reduce((n, f) => n + (f.house === h ? f.heat : 0), 0);
    const power = Math.round(heat / 40) * 2;
    if (power !== s.glow) {
      s.lamp ??= game.spawn({ shape: 'none', size: [0.1, 0.1, 0.1] });
      s.lamp.pos = from(h.pos, h.turn, [0, 3, -5.4]);
      s.lamp.light = { color: '#ff8a3c', power: (s.glow = power), range: 20 };
    }
    this.check(game);
  },

  // --- What to do now: for the arrow, the line of text and the bots ---

  /** What a person with this in their hands should do: a text, a place and, with empty hands, what to take. */
  job(game: Game, p: Player) {
    const s = game.state;
    const { tool } = p.data;
    const others = game.players.filter((o) => o !== p);
    const has = (kind) => others.some((o) => o.data.tool === kind);
    const water = s.hydrants.some((h) => h.open);
    const plugged = s.hydrants.find((h) => h.line && !h.open);
    const waits = s.people.filter((n) => !n.data.fly && !n.data.free);
    const hydrants = s.hydrants.filter((h) => !h.line && V.flat(h.thing, this.spot(s, [0, 0, 3.8])) < REACH - 0.5);
    const hot = [...s.fires].filter((f) => V.flat(f.at, s.e.at) < 24).sort((a, b) => this.worth(s, b) - this.worth(s, a));
    if (tool === 'feed') {
      const h = p.nearest(hydrants.map((o) => o.thing));
      return h ? { text: 'Plug the hose into the hydrant', at: h.pos, up: 1.7, use: h } : { text: 'No hydrant is near enough', at: s.e.at, up: 3 };
    }
    if (tool === 'sheet' && waits.length) return { text: 'Hold the sheet over the green ring', at: p.nearest(waits.map((n) => n.data.spot)), up: 1 };
    if ((tool === 'jet' && water) || tool === 'bucket')
      return hot.length ? { text: 'Splash the fire!', at: hot[0].at, up: 0.7 + (hot[0].k ?? 0) * 1.3, fire: hot[0], hot } : { text: 'Well done!' };
    if (plugged) return { text: 'Turn on the water at the hydrant', at: plugged.thing.pos, up: 1.7, use: plugged.thing };
    if (!water && !has('feed')) return { text: 'Pull the big hose out of the engine', at: s.tools.feed.pos, up: 1.5, use: s.tools.feed };
    if (tool === 'jet') return { text: 'The water comes in a moment', at: hot[0]?.at, up: 1.6, fire: hot[0], hot };
    if (waits.length && !has('sheet')) return { text: 'Take the sheet: somebody has to jump', at: s.tools.sheet.pos, up: 1.5, use: s.tools.sheet };
    if (s.tools.jet.use) return { text: 'Take a hose and splash', at: s.tools.jet.pos, up: 1.5, use: s.tools.jet };
    return { text: 'Take a bucket and help', at: s.tools.bucket.pos, up: 1.5, use: s.tools.bucket };
  },
  /** What is hot, what is next to somebody, and what is about to jump. */
  worth: (s, f) => f.heat + (f.house ? 90 : 0) + (f.i > 4 ? 15 : 0) + (s.people.some((n) => !n.data.fly && !n.data.free && V.dist(n, f.at) < 1.8) ? 50 : 0),
  guide(game: Game) {
    const s = game.state;
    if (!game.playing) return;
    const { e } = s;
    this.tools(game);
    e.pointer.hidden = s.phase !== 'drive';
    if (s.phase === 'drive') {
      const { way } = this.wayTo(this.ways(e.at, e.turn), s.house.front);
      s.stop = way.at(-1);
      s.next = way.find((q, i) => i === way.length - 1 || V.flat(q, this.spot(s, [0, 0, AXLE])) > 9);
      e.pointer.turn = V.turn(e.at, s.next);
    }
    for (const p of game.players) {
      const a = p.data.arrow;
      const job = (p.data.job = s.phase === 'fight' && !p.isBot ? this.job(game, p) : null);
      const at = job?.at
        ? V.add(job.at, [0, job.up, 0])
        : s.phase === 'board' && p.data.seat === null
          ? V.add(e.at, [0, 3.2, 0])
          : s.phase === 'drive'
            ? V.add(s.house.pos, [0, 9.4, 0])
            : null;
      if (a.hidden === !!at) a.hidden = !at;
      if (at && V.dist(a, at) > 0.05) a.pos = at;
    }
  },
  hud(game, p) {
    const s = game.state;
    if (!s.house) return { objective: 'Save the town from the fire, together' };
    const d = p.data;
    const h = this.burning(s).sort((a, b) => a.hp - b.hp)[0] ?? s.house;
    return {
      objective:
        s.phase === 'board' ? (d.seat === null ? 'Run to the engine!' : 'Wait for the others')
        : s.phase === 'drive' ? (d.seat === 0 ? 'Follow the arrow, and stop at the fire' : 'Splash the small fires on the way')
        : s.phase === 'done' ? (s.house.spoilt ? 'Too late, it is only soot now' : 'The fire is out!')
        : (d.job?.text ?? 'Put out the fire'), // prettier-ignore
      keys: d.seat === 0 ? [{ key: 'Click', label: 'Ring' }] : [],
      crosshair: d.tool === 'jet' || d.tool === 'bucket' || d.seat > 0,
      bars: [{ label: 'The house', value: Math.max(0, Math.round(h.hp)), max: TOUGH, color: h.hp > 50 ? '#9be37a' : h.hp > 25 ? '#ffb03a' : '#ff5d5d' }],
      lines: ['Houses saved: ' + s.saved, 'People caught: ' + s.folk, 'Sooty houses: ' + s.lost + ' of 3'],
    };
  },

  // --- Bots ---

  bot(game, p) {
    const s = game.state;
    const d = p.data;
    if (d.seat !== null) return this.ride(game, p);
    if (s.phase === 'board') return p.goTo(this.spot(s, [p.id % 2 ? 2.3 : -2.3, 0, 1.5]), { run: true, near: 1 });
    if (s.phase !== 'fight') return p.wander({ around: s.e.at, radius: 6 });
    // Nothing that burns is near enough: somebody rings for the engine.
    const far = this.burning(s).length && !this.burning(s).some((h) => V.flat(h.front, s.e.at) < NEAR + 5);
    if (far && !s.lines.some((l) => l.by && !l.by.isBot)) {
      for (const l of s.lines) this.reel(game, l);
      for (const h of s.hydrants) Object.assign(h, { open: false, line: null });
      s.house = this.burning(s)[0];
      this.tools(game);
      return this.onUse(game, { player: p, thing: s.e.wheel });
    }
    const job = this.job(game, p);
    d.aim = null;
    if (job.use) {
      // People go first, when there are any with empty hands.
      const person = game.players.some((o) => !o.isBot && !o.data.tool);
      if (person && game.time - s.since < 6) return p.goTo(this.spot(s, [2.6, 0, 5]), { near: 1.5 });
      // One job for one bot.
      const doing = game.bots.find((o) => o !== p && o.data.goal === job.use && o.data.tool === d.tool && game.time - o.data.asked < 0.5);
      const spare = !doing || job.use === s.tools.jet || job.use === s.tools.bucket;
      const use = spare ? job.use : s.tools.jet.use ? s.tools.jet : s.tools.bucket;
      Object.assign(d, { goal: use, asked: game.time });
      return p.useThing(use, { run: true });
    }
    d.goal = null;
    if (d.tool === 'sheet') {
      const wait = s.people.filter((n) => !n.data.fly && !n.data.free);
      const n = p.nearest(wait);
      if (!n) return this.drop(game, p);
      const to = from(n.data.spot, n.data.house.turn, [0, 0, -1.4]);
      p.goTo(to, { run: true, near: 0.35 });
      if (V.flat(p, to) < 0.7) p.lookAt(V.add(n.data.spot, [0, 1, 0]));
      return;
    }
    if (!job.fire) return p.wander({ around: s.e.at, radius: 5 });
    // Not all at the same flame.
    const mine =
      d.fire && !d.fire.dead && game.time < d.keep
        ? d.fire
        : (p.claim(
            job.hot.map((f) => f.thing),
            (t) =>
              this.worth(
                s,
                job.hot.find((f) => f.thing === t),
              ) -
              p.distance(t) * 2,
          ) &&
            job.hot.find((f) => f.thing === (p as any)._claim)) ||
          job.fire;
    if (mine !== d.fire) Object.assign(d, { fire: mine, keep: game.time + 4 });
    const range = d.tool === 'jet' ? 9 : 6;
    const stand = mine.house ? from(mine.house.pos, mine.house.turn, [SPOTS[mine.i][0] * 1.5, 0, -3 - range * 0.75]) : V.go(mine.at, V.sub(p.pos, mine.at), 4);
    if (V.flat(p, stand) > 2) p.goTo(stand, { run: true, near: 1 });
    if (V.dist(p, mine.at) > range + 3.5) return;
    p.lookAt(V.add(mine.at, [0, 0.5, 0]));
    if (p.facing(mine.at) < 0.85) return;
    // They miss a little, one more than the other.
    if (p.ready('off', 0.8)) d.off = [rand(-1, 1), rand(-0.4, 1), rand(-1, 1)].map((v) => v * (1.9 - d.skill * 1.3));
    d.aim = mine;
    if (d.tool === 'bucket' && p.ready('lift', 1.8 / d.skill)) this.toss(game, p);
  },
  ride(game: Game, p: Player) {
    const s = game.state;
    const d = p.data;
    if (s.phase !== 'drive') return;
    if (!d.seat) return void (this.blocked(s) && p.ready('bell', 1.6) && chance(0.6) && this.ring(game, s.e.bell));
    // The wheel is free: somebody takes it.
    if (!s.seats[0] && game.time - s.since > 3) return this.board(game, p, 0);
    const f = p.nearest(s.fires.filter((o) => !o.house).map((o) => o.thing));
    if (!f || p.distance(f) > 13 || !chance(0.3 * d.skill)) return;
    d.aim = { at: V.add(f.pos, V.scale(V.dir(s.e.turn), 0.5)) };
    d.off = [rand(-1, 1), 0, rand(-1, 1)];
    p.lookAt(f);
    this.toss(game, p);
  },
  /** Somebody takes over from a bot, or the other way around: a person has the wheel. */
  onSwap(game, { player: p }) {
    const s = game.state;
    if (!p.isBot && p.data.seat > 0 && s.seats[0]?.isBot) this.hopOn(game, p);
  },

  onTimeUp(game) {
    const s = game.state;
    game.end({ winners: s.saved ? game.players : [], reason: 'Time for bed: ' + this.tally(s) });
  },
});
