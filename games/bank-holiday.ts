// Bank Holiday: an ice cream truck, a safe that one opens by ear, and a ferry that doesn't wait.
const SECS = 225; // until the ferry goes
const QUIET = 32; // until the first police come
const PAUSE = 17; // after a whole team of them is beaten
const NUMBERS = 60; // on the dial
const PINS = 3;
const TOUGH = 100; // what the truck can take
const ENOUGH = 0.7; // so much of the money has to get away when all play together

const { ball, cyl, cone, box, ring } = PART;
const GLOW = { mat: 'glow' };
const METAL = { mat: 'metal' };
const BOTH = { both: true };
/** The size for shots, which hit the whole box around a model that is not solid. So these let them through. */
const THIN = [0.1, 0.1, 0.1];
// Lines of the letters on the front, on a grid 2 wide and 4 high, from the top.
const LINES: Record<string, number[][]> = {
  S: [[0, 0, 2, 0], [0, 0, 0, 2], [0, 2, 2, 2], [2, 2, 2, 4], [0, 4, 2, 4]],
  U: [[0, 0, 0, 4], [2, 0, 2, 4], [0, 4, 2, 4]],
  N: [[0, 0, 0, 4], [2, 0, 2, 4], [0, 0, 2, 4]],
  D: [[0, 0, 0, 4], [0, 0, 1.5, 0], [0, 4, 1.5, 4], [2, 0.5, 2, 3.5]],
  A: [[0, 0, 0, 4], [2, 0, 2, 4], [0, 0, 2, 0], [0, 2, 2, 2]],
  E: [[0, 0, 0, 4], [0, 0, 2, 0], [0, 2, 1.6, 2], [0, 4, 2, 4]],
  B: [[0, 0, 0, 4], [0, 0, 1.5, 0], [0, 2, 1.5, 2], [0, 4, 1.5, 4], [2, 0.5, 2, 1.5], [2, 2.5, 2, 3.5]],
  K: [[0, 0, 0, 4], [0, 2, 2, 0], [0, 2, 2, 4]],
}; // prettier-ignore
/** A word out of bars, to be read from +z. */
const write = (word: string, k: number, wide: number, color: Color) =>
  [...word].flatMap((c, n) =>
    (LINES[c] ?? []).map(([a, b, x, y]) =>
      box(
        [((a! + x!) / 2 - 1 + (n - (word.length - 1) / 2) * 3.4) * k, (4 - (b! + y!) / 2) * k + wide / 2, 0],
        [Math.hypot(x! - a!, y! - b!) * k + wide, wide, 0.12],
        color,
        {
          turn: [0, 0, (Math.atan2(b! - y!, x! - a!) * 180) / Math.PI],
        },
      ),
    ),
  );
/** The size, and the parts. Everything looks to -z. */
const MODELS = {
  truck: [
    [2.9, 0.95, 7.4],
    box([0, 0.42, 0], [1.9, 0.26, 7], '#2c2836'),
    box([0, 0.56, 0.6], [2.7, 0.08, 6], '#c99a6b'),
    // The bonnet, with a face.
    box([0, 0.95, -2.95], [1.9, 0.78, 1.3], 'B'),
    cyl([0, 1.32, -2.95], [1.9, 1.3, 0.5], 'B', { turn: [90, 0, 0] }),
    box([0, 0.92, -3.62], [1.3, 0.5, 0.08], '#e6e2ee', METAL),
    ...[-0.4, -0.2, 0, 0.2, 0.4].map((x) => box([x, 0.92, -3.67], [0.06, 0.44, 0.05], '#4d4660')),
    ball([0.98, 1.05, -3.45], [0.42, 0.42, 0.34], '#fff3c2', { ...GLOW, both: true }),
    box([0, 0.46, -3.72], [2.7, 0.2, 0.2], '#e6e2ee', METAL),
    box([1.24, 1.08, -2.2], [0.6, 0.12, 1.5], 'A', BOTH),
    // A cone on it, as on every good truck.
    cone([0, 1.86, -3.05], [0.36, 0.62, 0.36], '#e0a35c', { turn: [180, 0, 0] }),
    ball([0, 2.24, -3.05], [0.5, 0.44, 0.5], 'A'),
    ball([0, 2.52, -3.05], [0.36, 0.32, 0.36], '#fff6e6'),
    ball([0.02, 2.7, -3.05], [0.13, 0.13, 0.13], '#e63946'),
    // The windscreen.
    box([0, 1.2, -2.25], [2.5, 0.4, 0.12], 'B'),
    box([0, 1.72, -2.28], [2.3, 0.7, 0.05], '#bfe9ff', { mat: 'glass' }),
    box([1.18, 1.7, -2.28], [0.08, 0.8, 0.1], '#e6e2ee', { ...METAL, both: true }),
    ring([-0.6, 1.3, -2.04], [0.48, 0.06, 0.48], '#2c2836', { turn: [60, 0, 0] }),
    // Low walls with stripes, and a counter at the back.
    box([1.38, 0.86, 0.75], [0.12, 0.66, 5.7], 'B', BOTH),
    box([1.4, 0.8, 0.75], [0.12, 0.16, 5.72], 'A', BOTH),
    ...[-1.6, -0.4, 0.8, 2, 3.2].map((z) =>
      ball([1.45, 1.02, z], [0.08, 0.26, 0.26], ['#ffd23f', '#5fd6b4', '#ff7aa8', '#7ab8ff', '#ffd23f'][Math.round((z + 1.6) / 1.2)]!, BOTH),
    ),
    box([0, 0.86, 3.58], [2.8, 0.66, 0.12], 'B'),
    box([0, 0.8, 3.62], [2.8, 0.16, 0.1], 'A'),
    box([1, 0.9, 3.68], [0.34, 0.16, 0.06], '#ff5a4d', { ...GLOW, both: true }),
    // Over the wheels at the back, where nobody can stand.
    box([1.1, 0.84, 2.2], [0.46, 0.5, 1.2], '#fff6e6', BOTH),
  ],
  cruiser: [
    [2.2, 0.85, 5],
    box([0, 0.42, 0], [2.1, 0.36, 4.9], '#262a40'),
    box([0, 0.72, -1.75], [2, 0.4, 1.4], '#262a40'),
    cyl([0, 0.9, -1.75], [2, 1.4, 0.26], '#262a40', { turn: [90, 0, 0] }),
    box([1.04, 0.78, 0.35], [0.12, 0.5, 1.9], '#f4f1ea', BOTH),
    cone([1.12, 0.82, 0.35], [0.36, 0.05, 0.36], '#ffcf4a', { ...METAL, both: true, turn: [0, 0, 90] }),
    box([0, 0.76, 2.1], [2.1, 0.5, 0.6], '#262a40'),
    box([0, 1.3, -1.05], [1.9, 0.55, 0.05], '#bfe9ff', { mat: 'glass' }),
    box([0.97, 1.3, -1.05], [0.07, 0.6, 0.08], '#e6e2ee', { ...METAL, both: true }),
    box([0, 1.6, -1.05], [2, 0.07, 0.1], '#e6e2ee', METAL),
    box([0, 0.7, -2.47], [1.1, 0.26, 0.06], '#e6e2ee', METAL),
    ball([0.82, 0.76, -2.42], [0.32, 0.3, 0.2], '#fff3c2', { ...GLOW, both: true }),
    box([0.8, 0.78, 2.42], [0.3, 0.12, 0.06], '#ff5a4d', { ...GLOW, both: true }),
    box([0, 0.45, -2.5], [2.2, 0.18, 0.16], '#e6e2ee', METAL),
  ],
  // Its axle lies along z, so that a tilt can roll it and steer it.
  tyre: [
    [1, 1, 0.34],
    cyl([0, 0, 0], [1, 0.32, 1], '#23212d', { turn: [90, 0, 0] }),
    cyl([0, 0, 0], [0.6, 0.36, 0.6], 'A', { turn: [90, 0, 0] }),
    ...[0, 90].map((a) => box([0, 0, 0], [0.08, 0.5, 0.39], '#8b86a0', { turn: [0, 0, a] })),
  ],
  siren: [
    [1.4, 0.24, 0.24],
    box([0, 0.04, 0], [1.4, 0.08, 0.2], '#2c2836'),
    box([0.36, 0.16, 0], [0.56, 0.18, 0.18], '#ff3b4e', GLOW),
    box([-0.36, 0.16, 0], [0.56, 0.18, 0.18], '#3f8cff', GLOW),
  ],
  moneybag: [
    [0.62, 0.8, 0.62],
    ball([0, 0.29, 0], [0.62, 0.58, 0.6], '#d9bd8b'),
    cyl([0, 0.6, 0], [0.2, 0.14, 0.2], '#a8744a'),
    cone([0, 0.72, 0], [0.34, 0.2, 0.34], '#d9bd8b', { turn: [180, 0, 0] }),
    cyl([0, 0.32, 0.29], [0.3, 0.06, 0.3], '#5aa96a', { turn: [90, 0, 0] }),
    cyl([0, 0.32, -0.29], [0.3, 0.06, 0.3], '#5aa96a', { turn: [90, 0, 0] }),
  ],
  goldbars: [
    [0.8, 0.44, 0.6],
    ...[-0.21, 0.21].map((x) => box([x, 0.1, 0], [0.36, 0.2, 0.56], '#ffc93c', METAL)),
    box([0, 0.31, 0], [0.36, 0.2, 0.56], '#ffd95e', METAL),
  ],
  // It turns around its hinge, on the left.
  vaultdoor: [
    THIN,
    box([1.7, 1.7, -0.08], [3.38, 3.38, 0.24], '#6f768a', METAL),
    cyl([1.7, 1.7, 0], [3.3, 0.46, 3.3], '#8f98ad', { turn: [90, 0, 0], mat: 'metal' }),
    ring([1.7, 1.7, 0.2], [3.3, 0.2, 3.3], '#c4cad8', { turn: [90, 0, 0], mat: 'metal' }),
    ...Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * Math.PI * 2;
      return ball([1.7 + Math.cos(a) * 1.4, 1.7 + Math.sin(a) * 1.4, 0.25], [0.17, 0.17, 0.12], '#e2e6ef', METAL);
    }),
    box([0.1, 0.9, 0], [0.3, 0.6, 0.6], '#5f667a', METAL),
    box([0.1, 2.5, 0], [0.3, 0.6, 0.6], '#5f667a', METAL),
  ],
  dial: [
    [1.3, 1.3, 0.2],
    cyl([0, 0, 0], [1.3, 0.12, 1.3], '#23212d', { turn: [90, 0, 0] }),
    ...Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      return box([Math.sin(a) * 0.54, Math.cos(a) * 0.54, 0.07], [0.05, i % 3 ? 0.1 : 0.17, 0.03], '#f4f1ea', { turn: [0, 0, (-i * 360) / 12] });
    }),
    cyl([0, 0, 0.1], [0.62, 0.2, 0.62], '#c4cad8', { turn: [90, 0, 0], mat: 'metal' }),
    box([0, 0.16, 0.21], [0.09, 0.24, 0.04], '#e63946'),
  ],
  barrier: [
    [3, 1.1, 0.5],
    ...[-1, 0, 1].map((x) => box([x, 0.82, 0], [1, 0.32, 0.12], x ? '#f4f1ea' : '#e63946')),
    ...[-0.75, 0.75].map((x) => box([x, 0.82, 0], [0.5, 0.33, 0.13], '#e63946')),
    box([1.2, 0.5, 0], [0.12, 1, 0.12], '#4d4660', BOTH),
    box([1.2, 0.06, 0], [0.16, 0.12, 0.6], '#4d4660', BOTH),
  ],
  // A house in the middle of the town: windows in rows, a cornice, and awnings over the shops.
  block: [
    [14, 15, 14],
    box([0, 7.3, 0], [14, 14.6, 14], 'A'),
    box([0, 0.2, 0], [14.3, 0.4, 14.3], '#8d8496'),
    box([0, 14.8, 0], [14.8, 0.5, 14.8], 'B'),
    box([0, 3.7, 0], [14.3, 0.3, 14.3], 'B'),
    ...[0, 90, 180, 270].flatMap((turn) => {
      const at = (x: number, y: number, z: number) => V.from([0, 0, 0], turn, [x, y, z]);
      return [
        ...[5.6, 8.6, 11.6].flatMap((y) => [-4.6, 0, 4.6].map((x) => box(at(x, y, -7.02), [2, 1.9, 0.1], '#ffdf9e', { turn: [0, turn, 0], mat: 'glow' }))),
        ...[-3.4, 3.4].map((x) => box(at(x, 1.6, -7.02), [4.6, 2.3, 0.1], '#5a6f8f', { turn: [0, turn, 0] })),
        box(at(0, 3, -7.7), turn % 180 ? [1.5, 0.14, 12] : [12, 0.14, 1.5], 'B', {
          turn: [
            [-14, 0, 0],
            [0, 0, 14],
            [14, 0, 0],
            [0, 0, -14],
          ][turn / 90]!,
        }),
      ];
    }),
  ],
  // Nobody drives in, but people fit through between them.
  post: [
    [0.6, 1.05, 0.6],
    cyl([0, 0.45, 0], [0.5, 0.9, 0.5], '#d8c9ae'),
    cyl([0, 0.1, 0], [0.6, 0.2, 0.6], '#c2ab85'),
    ball([0, 0.95, 0], [0.44, 0.4, 0.44], '#ffcf4a', METAL),
  ],
  // The front of the bank: six columns, and a gable on top. It looks to +z, where the street is.
  front: [
    THIN,
    ...[4.5, 8.5, 12.5].flatMap((x) => [
      cyl([x, 3.1, 0], [1, 5.6, 1], '#fff8ea', BOTH),
      box([x, 0.2, 0], [1.5, 0.4, 1.5], '#d8c9ae', BOTH),
      cyl([x, 0.5, 0], [1.3, 0.24, 1.3], '#e8dcc6', BOTH),
      box([x, 6, 0], [1.5, 0.3, 1.5], '#e8dcc6', BOTH),
    ]),
    box([0, 6.9, 0], [28.8, 1.5, 3], '#efe2c8'),
    box([0, 6.2, 0], [29.2, 0.16, 3.3], '#d8c9ae'),
    box([0, 7.75, 0], [30, 0.24, 3.8], '#fff8ea'),
    // The gable, in layers.
    ...[0, 1, 2, 3, 4, 5].map((i) => box([0, 8.05 + i * 0.36, -0.1], [27 - i * 4.7, 0.37, 2.8], '#e8dcc6')),
    box([7.45, 9.05, 0], [15.3, 0.3, 3.8], '#fff8ea', { turn: [0, 0, -9.6], both: true }),
    cyl([0, 8.95, 1.35], [1.5, 0.2, 1.5], '#ffcf4a', { turn: [90, 0, 0], mat: 'metal' }),
    cyl([0, 8.95, 1.45], [1.15, 0.1, 1.15], '#d9a02c', { turn: [90, 0, 0], mat: 'metal' }),
    // Around the door.
    box([2.75, 1.95, -1.3], [0.5, 3.9, 0.9], '#d8c9ae', BOTH),
    box([0, 4.05, -1.3], [6.4, 0.5, 1.1], '#d8c9ae'),
    ball([3.5, 3, -0.9], [0.45, 0.6, 0.45], '#ffe6a8', { ...GLOW, both: true }),
  ],
  letters: [[16, 1.1, 0.2], ...write('SUNDAE BANK', 0.25, 0.2, '#8a5a1c')],
  // Around a hole in the wall. It stands open to the inside, which is -z.
  bankwindow: [
    THIN,
    box([1.06, 1.6, 0], [0.24, 3.4, 0.8], '#fff8ea', BOTH),
    box([0, 3.3, 0], [2.6, 0.26, 0.9], '#fff8ea'),
    box([0, 0.02, 0], [2.7, 0.16, 1], '#d8c9ae'),
    ...[0.2, 1.65, 3.1].map((y) => box([1, y, -0.86], [0.07, 0.1, 0.95], '#8a7a62', BOTH)),
    ...[-0.42, -1.3].map((z) => box([1, 1.65, z], [0.07, 3, 0.08], '#8a7a62', BOTH)),
    box([1, 1.65, -0.86], [0.03, 2.9, 0.85], '#bfe9ff', { mat: 'glass', both: true }),
  ],
  // What a cashier sits behind.
  teller: [
    THIN,
    ...[-4.1, -1.4, 1.4, 4.1].map((x) => cyl([x, 0.65, 0], [0.12, 1.3, 0.12], '#d9a02c', METAL)),
    box([0, 1.3, 0], [8.4, 0.14, 0.2], '#8a5a44'),
    ...[-3.4, -2.75, -2.1, 2.1, 2.75, 3.4].map((x) => cyl([x, 0.65, 0], [0.05, 1.3, 0.05], '#d9a02c', METAL)),
    box([0, 0.95, 0.05], [1.6, 0.36, 0.08], '#2f6b52'),
  ],
  lustre: [
    [2.6, 1.8, 2.6],
    cyl([0, 1.2, 0], [0.08, 1.4, 0.08], '#d9a02c', METAL),
    ring([0, 0.5, 0], [2.4, 0.12, 2.4], '#d9a02c', METAL),
    box([0, 0.5, 0], [2.3, 0.07, 0.07], '#d9a02c', METAL),
    box([0, 0.5, 0], [0.07, 0.07, 2.3], '#d9a02c', METAL),
    ...[0, 60, 120, 180, 240, 300].map((a) => ball([Math.cos(a / 57.3) * 1.15, 0.72, Math.sin(a / 57.3) * 1.15], [0.28, 0.36, 0.28], '#fff0c0', GLOW)),
  ],
  // Boxes for what people don't want to show.
  lockers: [
    [5.8, 3.4, 0.3],
    box([0, 1.7, 0], [5.8, 3.4, 0.2], '#5f667a', METAL),
    ...[0, 1, 2, 3].flatMap((j) =>
      [0, 1, 2, 3, 4, 5].flatMap((i) => [
        box([i * 0.94 - 2.35, 0.48 + j * 0.82, 0.12], [0.84, 0.72, 0.08], (i * 3 + j) % 5 ? '#aab2c5' : '#c4cad8', METAL),
        ball([i * 0.94 - 2.1, 0.48 + j * 0.82, 0.18], [0.09, 0.09, 0.06], '#ffcf4a', METAL),
      ]),
    ),
  ],
  stanchions: [
    THIN,
    ...[-2.4, 0, 2.4].flatMap((z) => [cyl([0, 0.5, z], [0.08, 1, 0.08], '#d9a02c', METAL), cyl([0, 0.04, z], [0.4, 0.08, 0.4], '#d9a02c', METAL)]),
    ...[-1.2, 1.2].map((z) => box([0, 0.8, z], [0.07, 0.1, 2.3], '#b0394a')),
  ],
  planter: [
    [2.6, 1.7, 0.9],
    box([0, 0.5, 0], [2.6, 1, 0.9], '#d8c9ae'),
    box([0, 1, 0], [2.8, 0.14, 1.06], '#fff8ea'),
    ball([0, 1.25, 0], [1.1, 0.8, 0.85], '#5f9a5c'),
    ball([0.8, 1.2, 0], [0.95, 0.7, 0.8], '#6fae68', BOTH),
  ],
  bankclock: [
    [1.5, 1.5, 0.2],
    cyl([0, 0, 0], [1.5, 0.14, 1.5], '#8a5a44', { turn: [90, 0, 0] }),
    cyl([0, 0, 0.06], [1.25, 0.1, 1.25], '#fff8ea', { turn: [90, 0, 0] }),
    box([0, 0.2, 0.13], [0.07, 0.42, 0.03], '#2c2836'),
    box([0.15, 0, 0.13], [0.32, 0.07, 0.03], '#2c2836'),
  ],
  diamond: [
    [0.7, 0.72, 0.7],
    cone([0, 0.24, 0], [0.66, 0.46, 0.66], '#6fd3ff', { turn: [180, 0, 0], mat: 'glow' }),
    cyl([0, 0.52, 0], [0.66, 0.1, 0.66], '#a8e8ff', GLOW),
    cyl([0, 0.61, 0], [0.44, 0.1, 0.44], '#e4f8ff', GLOW),
  ],
  ferry: [
    [9, 7, 22],
    box([0, 0.5, 0], [8, 1.6, 20], '#e63946'),
    box([0, 1.4, 0], [8.4, 0.3, 20.4], '#fff8ea'),
    box([0, 3, -5], [6, 3, 7], '#fff8ea'),
    box([0, 4.8, -6], [4.4, 1.4, 4], '#fff8ea'),
    box([0, 4.9, -3.95], [3.8, 0.7, 0.1], '#7fc4e8'),
    cyl([0, 6.4, -7], [1.3, 2.4, 1.3], '#e63946'),
    cyl([0, 7.2, -7], [1.36, 0.5, 1.36], '#23212d'),
    ...[-7, -5, -3].map((z) => ball([3, 3.1, z], [0.12, 0.8, 0.8], '#7fc4e8', BOTH)),
  ],
};
// Where somebody stands on the truck and on a police car. The first one steers.
const SEATS = [[-0.6, 0.6, -1.55], [0.6, 0.6, -1.55], [-0.95, 0.6, -0.1], [0.95, 0.6, -0.1], [-0.95, 0.6, 1.4], [0.95, 0.6, 1.4], [-0.95, 0.6, 2.9], [0.95, 0.6, 2.9]]; // prettier-ignore
const PATROL = [[-0.5, 0.5, -0.4], [0.5, 0.5, -0.4], [-0.5, 0.5, 1], [0.5, 0.5, 1]]; // prettier-ignore
// The town: four streets one way, three the other.
const XS = [-84, -28, 28, 84];
const ZS = [-56, 0, 56];
const NODES = ZS.flatMap((z) => XS.map((x) => [x, z]));
const EDGES = [
  ...ZS.flatMap((_, j) => [0, 1, 2].map((i) => [j * 4 + i, j * 4 + i + 1])),
  ...[0, 1].flatMap((j) => XS.map((_, i) => [j * 4 + i, j * 4 + i + 4])),
];
const WIDE = 12;
const BANK = [0, 0, -33];
const FRONT = [0, 0, 0]; // where the truck stops
const HALL = [27, 22];
const HIGH = 6;
/** The windows: a wall, where along it, and where that is. One shoots over the sill, and can climb out. */
const SILL = 1;
const WINDOWS = [
  ...[-10.5, -6.5, 6.5, 10.5].map((at) => ({ side: 's' as const, at, turn: 0 })),
  ...[-10, 10].map((at) => ({ side: 'n' as const, at, turn: 180 })),
  ...[-5, 7.5].map((at) => ({ side: 'e' as const, at, turn: 90 })),
  ...[-5, 1.5, 7.5].map((at) => ({ side: 'w' as const, at, turn: -90 })),
];
const VAULT = [0, 0, -40];
const LISTEN = [-1.05, 0.1, VAULT[2]! + 1.5];
const PARKS = [[-19, -13], [19, -13], [-11, 6.5]]; // prettier-ignore
const GARAGE = [-84, 0, 44];
const FERRIES = [
  [84, 0, -44],
  [84, 0, 44],
  [-84, 0, -44],
];
const WALLS = ['#e9c9a3', '#b8c7d9', '#e3a79a', '#a9c2ae', '#d9b8d4', '#f0dcae', '#9db3c9'];
const ROOFS = ['#a5484e', '#5a5f8a', '#3f7f7a', '#b8734a', '#7a5488'];
const GUNS = [
  { ...WEAPONS.pistol, name: 'Pistol', damage: 26, reload: 1.3 },
  { ...WEAPONS.shotgun, name: 'Shotgun', damage: 10, ammo: 5, reload: 2 },
  { ...WEAPONS.rifle, model: 'tommygun', name: 'Tommy gun', damage: 9, ammo: 28, reload: 2.2, spread: 2.6 },
] as (Weapon & { name: string })[];
const POLICE = { Sleepy: 0.7, Awake: 1, Furious: 1.35 };
/** How exact one has to be at the dial, pin after pin. */
const EXACT = [1.3, 1, 0.75];
const GEM = 50;
const CROOK = '#ff7aa8';
const COP = '#5b9bff';
const money = (n: number) => (n ? '$' + n + ',000' : 'nothing');

defineGame({
  name: 'Bank Holiday',
  about:
    'Drive the ice cream truck to the bank, crack the safe by ear, throw the money aboard and catch the ferry. All together against the whole police, or one team as the robbers and one as the police, and then the other way around.',
  story: `
    You are bank robbers with an ice cream truck, and the ferry out of town does not wait.
    Aim: bring as much of the bank's money as possible onto the ferry. All together you need most of it to win.

    1. The way there. Everybody gets onto the truck, one drives to the bank. The police know nothing yet.
    2. The bank. Two guards stand inside, and else it is quiet at first. One listens at the safe and turns the dial, the others keep watch.
       Then the police come in teams, and the screen says when. Who beats a whole team gets a pause before the next, larger one.
       When the safe is open, everybody carries bags to the truck. Later teams bring officers who want the money back:
       they take bags from the street and from the truck. Who is stopped drops the bag, else it lies in the vault again.
       The diamond is worth the most, and wakes up everybody.
    3. The way out. Who drives says when it goes, or the clock does. A few police cars follow, and road blocks stand in the way: shoot them free,
       ram them, which hurts the truck, or go around. A battered truck loses bags. The more they are wanted, the more stands in the way.

    Tense: one bag more, or go now? Whoever listens at the safe can't defend themselves.
    The end: on the ferry the money counts. Without the truck, or too late, all of this heist is lost. Then comes the next bank.
    In teams: one team robs, the other is the police, then they change. The police wait at the bank, come back when they fall, and send back
    each bag that they touch. There are no teams of the computer then, only closed streets. The team with more money wins.
    Never: a car inside the bank. Against the computer: police without a pause or without an end, or coming back right in front of them.
  `,
  realm: 'plaza',
  costume: 'own',
  rating: '12',
  music: { tune: 'entertainer', energy: 0.5 },
  players: { min: 1, max: 8, fill: 5 },
  modes: ['together', 'teams'],
  teams: [
    { name: 'Vanilla', color: '#ffc94d' },
    { name: 'Mint', color: '#45c9a5' },
  ],
  duration: 2 * SECS,
  respawn: 5,
  use: [bounds({ size: [190, 134] }), cars()],
  settings: {
    heists: { type: 'number', label: 'Banks to rob', default: 2, min: 1, max: 4, step: 1 },
    police: { type: 'choice', label: 'The police are', default: 'Awake', options: Object.keys(POLICE) },
  },
  controls: [
    { key: 'Click', label: 'Fire, or throw the bag' },
    { key: 'E', label: 'Take, crack the safe, get in and out' },
    { key: 'Q', label: 'Change who drives' },
    { key: 'Wheel', label: 'Pistol, shotgun or tommy gun' },
  ],
  tags: ['co-op', 'teams', 'shooter', 'driving'],

  // --- The town ---

  setup(game) {
    game.world({
      sky: { top: '#5fa8d8', bottom: '#ffe3b8', clouds: true },
      fog: { color: '#f3d9b8', near: 70, far: 210 },
      sun: { color: '#ffe0ae', intensity: 2.7, dir: [-0.55, 0.7, 0.45] },
      ground: { color: '#d8cbb8', pattern: 'tiles' },
      style: 'ink',
      air: 'none',
      height: 5,
    });
    game.models(MODELS);
    game.state = { heist: 0, crook: 0, phase: 'wait', haul: [0, 0], all: 0, streets: game.streets(NODES, EDGES), patrols: [], bags: [] };
    this.town(game);
    this.bank(game);
    for (const p of game.players) {
      p.data = { own: { ...p.look }, gun: p.isBot ? p.id % 3 : 0, skill: rand(0.7, 1.2) };
    }
    this.heist(game);
  },
  town(game: Game) {
    const flat = (x: number, z: number, w: number, d: number, y: number, color: Color, more?: ThingOptions) =>
      game.spawn({ pos: [x, y - 0.04, z], size: [w, 0.05, d], color, ...more });
    for (const z of ZS) flat(0, z, 168 + WIDE, WIDE, 0.06, '#6a6478');
    for (const x of XS) flat(x, 0, WIDE, 112 + WIDE, 0.065, '#6a6478');
    for (const z of ZS) for (let x = -76; x <= 76; x += 8) if (XS.every((q) => Math.abs(q - x) > 8)) flat(x, z, 3, 0.25, 0.08, '#f3e3b0');
    for (const x of XS) for (let z = -48; z <= 48; z += 8) if (Math.abs(z) > 8) flat(x, z, 0.25, 3, 0.08, '#f3e3b0');
    const house = (x: number, z: number, high: number, i: number) => {
      game.spawn({ model: 'block', pos: [x, 0, z], size: [14, high, 14], color: WALLS[i % 7], color2: ROOFS[i % 5] });
      game.spawn({ shape: 'none', pos: [x, 0, z], size: [14, high, 14], solid: true });
    };
    // Four houses in each part of the town, with a way between them. The bank has its own.
    let n = 0;
    for (const cx of [-56, 0, 56])
      for (const cz of [-28, 28]) {
        if (!cx && cz < 0) continue;
        for (const x of [-11.5, 11.5]) for (const z of [-11.5, 11.5]) house(cx + x, cz + z, [13, 17, 11, 15][n % 4]!, (n = n + 1) * 3);
        game.spawn({ model: 'tree', pos: [cx, 0, cz], size: [3, 4.6, 3], color: '#7fae6a' });
        for (const [x, z] of [[3, 5], [-3, -6]]) game.spawn({ model: pick(['bin', 'crate', 'barrel']), pos: [cx + x!, 0, cz + z!] });
      } // prettier-ignore
    // The other side of the outer streets, and a wall that nobody sees.
    for (const k of [-1, 1]) {
      for (let x = -75; x <= 75; x += 16.6) house(x, k * 70.5, 10 + ((x * x) % 9), Math.abs(Math.round(x)) + k + 1);
      game.spawn({ shape: 'none', pos: [0, 0, k * 63.5], size: [184, 6, 1], solid: true });
      game.spawn({ shape: 'none', pos: [k * 91.5, 0, 0], size: [1, 6, 128], solid: true });
    }
    // Water in the east and in the west, with the harbours.
    for (const k of [-1, 1]) flat(k * 122, 0, 60, 200, 0.05, '#4a94b8', { pattern: 'stripes' });
    for (const x of [-22, 22]) for (const z of [8.2, 49, -49]) game.spawn({ model: 'streetlamp', pos: [x, 0, z] });
    for (const x of [-62, -34, 34, 62]) for (const z of [-7.4, 7.4]) game.spawn({ model: 'streetlamp', pos: [x, 0, z] });
    // It is a holiday.
    for (const x of [-56, -14, 14, 56])
      for (const z of ZS) {
        const [a, b] = [game.spawn({ shape: 'none', size: [0.1, 0.1, 0.1], pos: [x, 7.4, z - 7], color: '#fff8ea' }), [x, 7.4, z + 7]];
        a.rope = { points: [[x, 6.6, z - 3.5], [x, 6.2, z], [x, 6.6, z + 3.5], b], wide: 0.06 };
        [-4.5, -1.5, 1.5, 4.5].forEach((o, i) => game.spawn({ shape: 'cone', pos: [x, 5.75 + Math.abs(o) * 0.09, z + o], size: [0.08, 0.7, 0.6], tilt: [180, 0, 0], color: ['#e63946', '#ffd23f', '#3f8cff', '#5aa96a'][i] }));
      } // prettier-ignore
  },
  bank(game: Game) {
    const s = game.state;
    const [w, d] = HALL;
    const back = BANK[2]! - d! / 2;
    game.room({
      at: BANK,
      size: [w!, d!],
      height: HIGH,
      thick: 0.6,
      color: '#f1e3c8',
      floor: '#e9dccb',
      floorPattern: 'checker',
      openings: [
        { side: 's', width: 5, height: 3.8 },
        { side: 'e', at: 1, width: 3, height: 3 },
        ...WINDOWS.map(({ side, at }) => ({ side, at, width: 2, height: SILL + 3.2 })),
      ],
    });
    const front = BANK[2]! + d! / 2;
    game.spawn({ model: 'front', pos: [0, 0, front + 1.6] });
    game.spawn({ model: 'letters', pos: [0, 6.35, front + 3.18] });
    for (const x of [-12.5, -8.5, -4.5, 4.5, 8.5, 12.5]) game.spawn({ shape: 'none', pos: [x, 0, front + 1.6], size: [1, 6, 1], solid: true });
    game.spawn({ pos: [0, 0, front + 1.9], size: [29.4, 0.05, 3.6], color: '#efe2c8' });
    for (const [x, z] of [[-2, front + 1.6], [0, front + 1.6], [2, front + 1.6], [w! / 2 + 1.1, BANK[2]! + 1]]) game.spawn({ model: 'post', pos: [x!, 0, z!], solid: true }); // prettier-ignore
    // The roof, with a skylight. Under it are beams.
    game.block([0, HIGH, BANK[2]!], [w! + 1.4, 0.5, d! + 1.2], '#c9b48e');
    game.spawn({ pos: [0, HIGH + 0.5, BANK[2]!], size: [w! + 2, 0.24, d! + 1.8], color: '#fff8ea' });
    game.spawn({ pos: [0, HIGH + 0.7, BANK[2]!], size: [12, 1.1, 9], color: '#ffe9b8', mat: 'glow' });
    game.spawn({ pos: [0, HIGH + 1.8, BANK[2]!], size: [12.8, 0.3, 9.8], color: '#a5484e' });
    for (const z of [-25.5, -31, -36.5]) game.spawn({ pos: [0, HIGH - 0.4, z], size: [w! - 0.6, 0.4, 0.5], color: '#d8c9ae' });
    // Windows, and the foot of the walls.
    for (const { side, at, turn } of WINDOWS) {
      const flat = side === 's' || side === 'n';
      const pos = flat ? [at, 0, side === 's' ? front : back] : [(side === 'e' ? w! : -w!) / 2, 0, BANK[2]! + at];
      game.block(pos, flat ? [2, SILL, 0.6] : [0.6, SILL, 2], '#f1e3c8');
      game.spawn({ model: 'bankwindow', pos: V.add(pos, [0, SILL, 0]), turn });
    }
    for (const k of [-1, 1]) {
      game.spawn({ pos: [k * 8.1, 0, front], size: [11.2, 0.9, 0.76], color: '#c2ab85' });
      game.spawn({ pos: [(k * w!) / 2, 0, k > 0 ? -38.75 : BANK[2]!], size: [0.76, 0.9, k > 0 ? 10.5 : d!], color: '#c2ab85' });
      const at: Point = [k * 18.3, 0, -47];
      game.spawn({ model: 'block', pos: at, size: [7.2, 13 + k, 5.6], color: WALLS[k + 2], color2: ROOFS[k + 2] });
      game.spawn({ shape: 'none', pos: at, size: [7.2, 13 + k, 5.6], solid: true });
    }
    game.spawn({ pos: [w! / 2, 0, -26.25], size: [0.76, 0.9, 8.5], color: '#c2ab85' });
    game.spawn({ pos: [0, 0, back], size: [w!, 0.9, 0.76], color: '#c2ab85' });
    // The counters, and what else one can hide behind.
    for (const k of [-1, 1]) {
      game.block([k * 8.2, 0, -33.5], [8.4, 1.15, 0.9], '#8a5a44');
      game.spawn({ pos: [k * 8.2, 1.15, -33.5], size: [8.6, 0.1, 1.1], color: '#f4e7d0' });
      game.spawn({ model: 'teller', pos: [k * 8.2, 1.25, -33.5] });
      game.spawn({ model: 'stanchions', pos: [k * 2.7, 0, -30.5] });
      game.spawn({ model: 'bench', pos: [k * 7, 0, -26], turn: 180 });
      game.spawn({ model: 'plant', pos: [k * 12.2, 0, -23.5] });
      game.spawn({ model: 'table', pos: [k * 9.5, 0, -37.5], color: '#a8744a' });
      game.block([k * 3.6, 0, -27.5], [0.9, HIGH, 0.9], '#fff8ea', { shape: 'cyl' });
      for (const at of [[k * 9.5, 0, -17], [k * 5.5, 0, -11.5]]) {
        game.spawn({ model: 'planter', pos: at });
        game.spawn({ shape: 'none', pos: at, size: [2.6, 1.05, 0.9], solid: true });
      } // prettier-ignore
      // The vault is a room of its own.
      game.block([k * 5.25, 0, VAULT[2]!], [7.1, HIGH, 0.6], '#a9adbd');
      game.block([k * 6.4, 0, (VAULT[2]! + back) / 2], [0.5, HIGH, VAULT[2]! - back], '#a9adbd');
      game.spawn({ shape: 'none', pos: [k * 9, 4, -27], size: [0.1, 0.1, 0.1], light: { color: '#ffe2b0', power: 9, range: 13 } });
    }
    game.block([0, 3.4, VAULT[2]!], [3.4, HIGH - 3.4, 0.6], '#a9adbd');
    for (const y of [0, 2, 4, HIGH - 0.3])
      for (const k of [-1, 1]) game.spawn({ pos: [k * 5.25, y, VAULT[2]!], size: [7.1, 0.3, 0.72], color: '#7d8498', mat: 'metal' });
    game.spawn({ model: 'bankclock', pos: [0, 4.7, VAULT[2]! + 0.4] });
    for (const x of [-3, 3]) game.spawn({ model: 'lockers', pos: [x, 0, back + 0.42] });
    game.spawn({ model: 'lustre', pos: [0, 4.2, -30], light: { color: '#ffe2b0', power: 16, range: 20 } });
    game.spawn({ shape: 'none', pos: [0, 3.6, -42], size: [0.1, 0.1, 0.1], light: { color: '#fff2c8', power: 9, range: 9 } });
    game.spawn({ pos: [0, 0, -27.5], size: [4.4, 0.03, 12], color: '#b0394a', pattern: 'carpet' });
    s.door = game.spawn({ model: 'vaultdoor', pos: [-1.7, 0, VAULT[2]! + 0.35], turn: 0 });
    s.shut = game.spawn({ shape: 'none', pos: VAULT, size: [3.4, 3.4, 0.6], solid: true });
    s.dial = game.spawn({ model: 'dial', pos: [0, 1.55, VAULT[2]! + 0.72], on: s.door });
    s.safe = game.spawn({ shape: 'none', pos: [0, 0.9, VAULT[2]! + 0.9], size: [1.4, 1.4, 0.4], reach: 2.4 });
  },

  // --- Who is who ---

  crook: (game: Game, p: Player | null): boolean => !!p && !p.isNpc && (!game.teams.length || p.team === game.state.crook),
  crooks(game: Game): Player[] {
    return game.players.filter((p) => this.crook(game, p));
  },
  police(game: Game): Player[] {
    return game.teams.length ? game.team(1 - game.state.crook) : game.npcs.filter((n) => n.data.cop);
  },
  dress(game: Game, p: Player) {
    const own = p.data.own;
    const crook = this.crook(game, p);
    p.look = crook
      ? { ...own, outfit: 'stripes', shirt: '#33304a', accent: '#f4f1ea', pants: '#33304a', hat: 'beanie', face: 'cool' }
      : { ...own, outfit: 'badge', shirt: '#4472d6', accent: '#1f2a52', pants: '#1f2a52', hat: 'cap' };
    p.glow = null;
    this.arm(p, p.data.gun);
  },
  arm(p: Player, i: number) {
    p.data.gun = i;
    p.give(GUNS[i]!);
  },

  // --- A heist from the beginning ---

  heist(game: Game) {
    const s = game.state;
    s.heist++;
    s.crook = game.teams.length ? (s.heist - 1) % 2 : 0;
    for (const c of [...game.cars.all]) c.remove();
    for (const n of [...game.npcs]) n.removeNpc();
    game.clear('bag', 'barrier', 'goal');
    s.streets.shut.clear();
    const crew = this.crooks(game);
    const hard = (0.35 + crew.length * 0.2) * (0.9 + s.heist * 0.15) * POLICE[game.settings.police];
    Object.assign(s, {
      phase: 'drive',
      since: game.time,
      hard,
      hp: TOUGH,
      stash: [],
      bags: [],
      patrols: [],
      crack: null,
      open: false,
      last: 0,
      empty: null,
      wave: 0,
      team: 0,
      down: true,
      tail: 0,
      roads: [],
      road: null,
      goal: null,
      heat: 0,
      gem: false,
    });
    // The vault is closed again, and full.
    s.door.pos = [-1.7, 0, VAULT[2]! + 0.35];
    s.door.turn = 0;
    s.shut.solid = true;
    s.safe.use = null;
    s.worth = 0;
    const count = 3 + Math.ceil(crew.length * 1.5);
    for (let i = 0; i < count; i++) {
      const gold = i % 4 === 3;
      this.bag(game, [((i % 8) - 3.5) * 1.1, 0.05, -41.4 - Math.floor(i / 8) * 1.2], gold ? 'goldbars' : 'moneybag');
      s.worth += gold ? 25 : 10;
    }
    // More than the bank admits to. Whoever takes it wakes up everybody.
    this.bag(game, [0, 0.05, -43], 'diamond');
    s.worth += GEM;
    s.all += s.worth;
    s.van = this.truck(game, GARAGE, 0);
    s.van.on = true;
    for (const p of game.players) {
      p.camera(null);
      p.drop();
      if (!p.alive) p.revive();
      p.maxHp = this.crook(game, p) || !game.teams.length ? 100 : 75;
      p.hp = p.maxHp;
      p.speed = p.jump = 1;
      this.dress(game, p);
    }
    crew.forEach((p) => (p.isBot ? this.board(game, p) : p.teleport(this.beside(game, p), s.van.turn)));
    const others = game.teams.length ? this.police(game) : [];
    others.forEach((p, i) => p.teleport([(i - (others.length - 1) / 2) * 2, 0.1, -9], 180));
    if (others.length) for (let i = 0; i < Math.ceil(others.length / 3); i++) this.patrol(game, PARKS[i]!, i ? 90 : -90).mode = 'parked';
    // People with money of their own.
    for (let i = 0; i < 4; i++) {
      const n = game.npc({
        pos: [[-6, 6, -9, 9][i]!, 0.1, [-29, -30, -35.5, -35.5][i]!],
        turn: i > 1 ? 180 : 0,
        name: ' ',
        look: game.randomLook(),
        data: { guest: true },
      });
      n.nameHidden = true;
    }
    if (!game.teams.length) for (const x of [-4, 4]) this.officer(game, [x, 0.1, -31], 180);
    for (const p of crew) p.banner(s.heist > 1 ? 'The next bank' : 'To the bank!', { sub: 'Get into the truck. Who is first drives', color: CROOK, secs: 3 });
    for (const p of others) p.banner('You are the police', { sub: 'Somebody wants to rob this bank. Wait for them', color: COP, secs: 3.5 });
    game.setTimer(SECS);
    game.music({ tune: 'entertainer', energy: 0.5 });
  },
  truck(game: Game, pos: Point, turn: number): Car {
    const van = game.cars.add({
      pos,
      turn,
      size: [2.9, 0.6, 7.4],
      seats: SEATS,
      axle: 2.2,
      long: 4.7,
      speed: 12,
      tag: 'truck',
      wheels: { at: [1.36, 0.5], model: 'tyre', color: '#ff7aa8' },
    });
    van.add({ model: 'truck', pos: [0, 0, 0], color: CROOK, color2: '#fff6e6', tag: 'hull' });
    van.in = van.add({ shape: 'none', pos: [0, 0.5, 0.4], size: [2.4, 0.6, 5], reach: 3.6, tag: 'getin' });
    van.out = van.add({ shape: 'none', pos: [0, 0.5, 0.4], size: [2.4, 0.6, 5], reach: 5, tag: 'getin' });
    return van;
  },
  patrol(game: Game, [x, z]: Point, turn: number): Car {
    const car = game.cars.add({
      pos: [x!, 0, z!],
      turn,
      size: [2.2, 0.5, 5],
      seats: PATROL,
      speed: 14,
      tag: 'patrol',
      wheels: { at: [0.95, 0.42], model: 'tyre', color: '#e6e2ee' },
    });
    car.add({ model: 'cruiser', pos: [0, 0, 0], tag: 'hull' });
    car.siren = car.add({ model: 'siren', pos: [0, 1.62, -1.05], light: { color: '#4a7cff', power: 0, range: 12 } });
    Object.assign(car, { hp: game.teams.length ? 170 : 75 + 12 * game.state.heat, mode: 'come', on: true });
    game.state.patrols.push(car);
    return car;
  },
  officer(game: Game, pos: Point, turn = 0): Player {
    const { hard, heat } = game.state;
    const heavy = heat > 3 && chance(0.6);
    const n = game.npc({ pos, turn, name: 'Police', data: { cop: true, skill: rand(0.8, 1.2) } });
    n.look = {
      ...n.look,
      outfit: 'badge',
      shirt: '#3a5aa8',
      accent: '#ffcf4a',
      pants: '#26335c',
      hat: 'cap',
      back: 'none',
      shape: pick(['normal', 'round', 'tall']),
    };
    if (heavy) Object.assign(n.look, { shirt: '#23273a', pants: '#23273a', hat: 'helmet' });
    n.nameHidden = true;
    n.maxHp = n.hp = heavy ? 120 : 60;
    const gun = chance((heavy ? 0.5 : 0.25) * hard) ? GUNS[1]! : GUNS[0]!;
    n.give({ ...gun, damage: gun.pellets ? 4 : 9, cooldown: 1.1, spread: gun.pellets ? 6 : 2.5, ammo: -1 });
    return n;
  },
  bag(game: Game, pos: Point, kind: string, loose = false): Thing {
    const gold = kind !== 'moneybag';
    const t = game.spawn({
      model: kind,
      pos,
      carry: true,
      solid: false,
      stay: 160,
      reach: 1.9,
      tag: 'bag',
      data: { kind, gold, worth: kind === 'diamond' ? GEM : gold ? 25 : 10, out: loose },
    });
    game.state.bags.push(t);
    return t;
  },

  board(game: Game, p: Player) {
    const s = game.state;
    if (s.van.enter(p) === 0) this.drives(game, p);
  },
  drives(game: Game, p: Player) {
    if (!p.isBot) p.tip(game.state.phase === 'bank' ? 'You drive. Go, and the others have to hurry' : 'You drive! Follow the arrows on the street');
  },
  /** A place next to the truck, for everybody their own. */
  beside: (game: Game, p: Player): Pos => game.state.van.spot([p.id % 2 ? 2.8 : -2.8, 0.1, ((p.id >> 1) % 4) * 1.7 - 2.6]),
  /** The people who are not on the truck. */
  missing(game: Game): Player[] {
    return this.crooks(game).filter((p) => !p.isBot && p.alive && game.cars.of(p) !== game.state.van);
  },
  /** Somebody wants the wheel, or gives it away. A person is asked, a bot is not. */
  wheel(game: Game, p: Player) {
    const s = game.state;
    const { seats } = s.van;
    const i = seats.indexOf(p);
    const [driver] = seats;
    if (i < 0) return;
    let to = p;
    if (!i) {
      const others = seats.filter((o) => o && o !== p);
      to = others.includes(s.asks) ? s.asks : (others.find((o) => !o.isBot) ?? others[0]);
      if (!to) return p.tip('Nobody else is on the truck');
    } else if (driver && !driver.isBot && s.van.idle < 6) {
      s.asks = p;
      p.tip('You asked ' + driver.name + ' for the wheel');
      return driver.tip(p.name + ' wants to drive. Special gives the wheel away');
    }
    s.asks = null;
    s.van.wheel(to);
    this.drives(game, to);
  },
  /** Who can get in and out right now, and a lift for who was left behind. */
  doors(game: Game) {
    const s = game.state;
    const { van } = s;
    const crew = this.crooks(game).filter((p) => !p.isBot);
    const sign = (t: Thing, use: string | null, who: Player[]) => {
      const ids = who.map((p) => p.id).join();
      if (t.data.ids !== ids) t.only = who;
      t.data.ids = ids;
      if (t.use !== use) t.use = use;
    };
    const on = s.phase !== 'over';
    sign(
      van.in,
      on ? 'Get in' : null,
      crew.filter((p) => game.cars.of(p) !== van),
    );
    sign(
      van.out,
      on && Math.abs(van.v) < 3 ? 'Get out' : null,
      crew.filter((p) => game.cars.of(p) === van),
    );
    const away = s.phase === 'drive' || s.phase === 'run' ? this.missing(game) : [];
    for (const p of crew) {
      p.data.lost = away.includes(p) && V.flat(p, van.at) > 40 ? (p.data.lost ?? 0) + 0.2 : 0;
      if (p.data.lost < 4) continue;
      // To the back, so nobody loses the wheel in the middle of a corner.
      const free = van.seats.findIndex((o, i) => i && !o);
      if (free > 0) van.put(p, free);
      else this.board(game, p);
      p.tip('A friend gave you a lift to the truck');
    }
  },

  // --- At the bank ---

  arrive(game: Game) {
    const s = game.state;
    Object.assign(s, { phase: 'bank', since: game.time, wave: game.time + QUIET });
    if (!game.teams.length) this.wanted(game, 1);
    s.van.v = 0;
    s.van.on = false;
    s.safe.use = 'Crack the safe';
    s.safe.only = this.crooks(game);
    for (const p of this.crooks(game)) {
      if (p.isBot) s.van.leave(p);
      p.banner('This is a robbery!', {
        sub: game.teams.length ? 'Get out! One listens at the safe, the others keep the police away' : 'It is quiet now. Crack the safe before the police come',
        color: CROOK,
        secs: 3,
      });
    }
    for (const p of game.teams.length ? this.police(game) : []) p.banner('There they are!', { sub: 'In an ice cream truck!', color: COP, secs: 2.4 });
    game.music({ style: 'tense', energy: 0.7 });
    game.synth(
      [0, 0.3, 0.6, 0.9].map((at) => ({ from: 880, to: 660, secs: 0.25, at, type: 'square', volume: 0.22 })),
      BANK,
    );
    for (const n of game.npcs.filter((o) => o.data.guest)) {
      n.say(pick(['Eek!', 'My savings!', 'I only wanted change!', 'Not again!', 'Is that the ice cream man?']), 2.5);
      n.goTo([pick([-25, 25]), 0, rand(-8, -6)], { run: true, near: 1 });
      game.after(13, () => n.data.guest && n.removeNpc());
    }
  },
  /** Somebody listens at the safe, or stops. */
  listen(game: Game, p: Player | null) {
    const s = game.state;
    const was = s.crack?.by;
    if (was) {
      was.speed = was.jump = 1;
      was.camera(null);
    }
    if (!s.crack) s.crack = { by: null, pins: 0, at: 0, number: 0, fast: 0, still: 0, secret: randInt(15, 45) };
    s.crack.by = p;
    s.safe.only = this.crooks(game).filter((o) => o !== p);
    if (!p) return;
    p.speed = p.jump = 0;
    p.teleport(LISTEN, -35);
    p.camera({ at: [1.2, 2, VAULT[2]! + 3.7], to: [0.05, 1.5, VAULT[2]!], fov: 48 });
  },
  turnDial(game: Game, dt: number) {
    const s = game.state;
    const c = s.crack;
    const p = c?.by;
    if (!p || s.open) return;
    if (!p.alive || p.stunned || p.input.jump || (!p.isBot && V.dot([p.input.x, 0, p.input.z], V.dir(p.turn)) < -0.6) || V.flat(p, LISTEN) > 1.4)
      return this.listen(game, null);
    const off = this.off(c);
    let side = V.dot([p.input.x, 0, p.input.z], V.dir(p.turn - 90));
    if (p.isBot) side = Math.abs(off) < 0.5 ? 0 : Math.sign(off);
    if (Math.abs(side) < 0.3) side = 0;
    // The longer one turns, the faster it goes. Bots take their time.
    c.fast = side ? Math.min(p.isBot ? 2.6 * p.data.skill : 17, c.fast + dt * 14) : 0;
    c.at = (c.at + Math.sign(side) * (side ? c.fast + (p.isBot ? 0 : 2.5) : 0) * dt + NUMBERS) % NUMBERS;
    s.dial.tilt = [0, 0, (-c.at * 360) / NUMBERS];
    const near = clamp(1 - Math.abs(off) / 14, 0, 1);
    c.near = near;
    if (Math.floor(c.at) !== c.number) {
      c.number = Math.floor(c.at);
      game.synth([{ from: 260 + 900 * near ** 2, secs: 0.035, type: 'square', volume: 0.06 + 0.32 * near ** 2 }], s.safe);
    }
    c.still = !side && Math.abs(off) < EXACT[c.pins]! ? c.still + dt : 0;
    if (c.still < 0.55) return;
    c.pins++;
    c.still = 0;
    c.secret = (c.secret + randInt(16, 44)) % NUMBERS;
    game.sound('click', s.safe, { volume: 1.8 });
    game.fx('sparks', [0, 1.6, VAULT[2]! + 0.9], { color: '#ffd23f', size: 0.7 });
    p.gain(2, 'for a pin');
    if (c.pins >= PINS) this.openSafe(game, p);
  },
  off: (c): number => ((c.secret - c.at + NUMBERS * 1.5) % NUMBERS) - NUMBERS / 2,
  openSafe(game: Game, p: Player) {
    const s = game.state;
    this.listen(game, null);
    s.open = game.time;
    s.safe.use = null;
    s.shut.solid = false;
    s.door.moveTo(s.door.pos, 1.6, 105);
    game.sound('fanfare');
    game.sound('bell', s.safe);
    p.emote('dance', 2);
    game.banner('The safe is open!', { sub: money(s.worth) + ' and nobody at the counter', color: '#ffd23f', secs: 2.8 });
  },
  /** A bag is on the truck. */
  stow(game: Game, t: Thing, by: Player | null) {
    const s = game.state;
    if (!t.exists) return;
    by?.drop();
    if (by && !game.cars.of(by)) by.speed = 1;
    const { kind, gold, worth } = t.data;
    s.bags = s.bags.filter((o) => o !== t);
    t.remove();
    const i = s.stash.length;
    const pos = [((i % 2) - 0.5) * 0.66, 0.6 + Math.floor(i / 8) * 0.5, 0.2 + (Math.floor(i / 2) % 4) * 0.8];
    s.stash.push({ kind, worth, thing: s.van.add({ model: kind, pos }) });
    game.fx('confetti', s.van.spot([0, 1.2, 1]), { size: 0.5, sound: 'coin' });
    by?.gain(gold ? 3 : 2, gold ? 'for gold' : 'for a bag');
  },
  load: (s): number => s.stash.reduce((n, b) => n + b.worth, 0),

  // --- Away ---

  /** Who drives wants to go, or there is nothing left to wait for. */
  call(game: Game) {
    const s = game.state;
    if (s.last || s.phase !== 'bank') return;
    s.last = game.time + 4.5;
    for (const p of this.crooks(game)) p.banner('Last call!', { sub: 'Everybody onto the truck', color: '#ffd23f', secs: 2.6 });
    game.sound('horn', s.van.base);
  },
  depart(game: Game) {
    const s = game.state;
    this.listen(game, null);
    Object.assign(s, { phase: 'run', since: game.time });
    s.van.idle = 0;
    s.safe.use = null;
    s.van.on = true;
    for (const p of this.crooks(game)) {
      if (!p.isBot) continue;
      if (p.holding?.tag === 'bag') p.drop();
      if (p.alive) this.board(game, p);
    }
    s.van.place(s.van.at);
    // To the ferry that is farthest away, and not by the shortest way.
    const far = (q) => s.streets.from(s.van.at).to(q).long;
    s.goal = best(
      FERRIES.filter((q) => s.heist % 2 === (q[0]! > 0 ? 1 : 0) || far(q) > 100),
      (q) => far(q) + rand(40),
    );
    const out = Math.sign(s.goal[0]);
    game.spawn({ model: 'ferry', pos: [s.goal[0] + out * 14, 0, s.goal[2]], turn: 0, tag: 'goal' });
    game.spawn({ shape: 'cyl', pos: V.at(s.goal, 0.05), size: [9, 0.06, 9], color: '#ffd23f', mat: 'glow', tag: 'goal' });
    game.spawn({
      shape: 'none',
      pos: V.at(s.goal, 6),
      size: [0.1, 0.1, 0.1],
      label: 'Ferry',
      light: { color: '#ffd23f', power: 12, range: 16 },
      tag: 'goal',
    });
    if (game.teams.length) for (let i = 0; i < 3; i++) this.block(game);
    else {
      // One street is closed for good, so that the way gets longer.
      if (s.heat > 2) this.block(game);
      this.roads(game);
    }
    s.tail = Math.min(1 + s.heat, 1 + this.crooks(game).length);
    if (game.teams.length) for (const p of this.police(game)) this.chase(game, p);
    for (const c of s.patrols) if (c.seats.some((p) => p) || game.teams.length) c.mode = 'chase';
    s.wave = game.time + 1;
    game.banner('Go, go, go!', { sub: 'To the ferry, with ' + money(this.load(s)), color: '#ffd23f', secs: 2.6 });
    game.music({ tune: 'cancan', energy: 0.95, tempo: 168 });
  },
  /** The police close a street on the way, so there is another one to take. */
  block(game: Game) {
    const s = game.state;
    const { way } = s.streets.from(s.van.at, s.van.turn).to(s.goal);
    const places = [0.45, 0.6, 0.3, 0.75].map((k) => s.streets.along(s.van.at, way, V.flat(s.van.at, s.goal) * k)).filter(Boolean);
    for (const { at } of places) {
      const e = s.streets.street(at);
      const mid = V.lerp(s.streets.nodes[e.a], s.streets.nodes[e.b], 0.5);
      if (s.streets.shut.has(e.i) || V.flat(mid, s.van.at) < 24 || V.flat(mid, s.goal) < 24) continue;
      s.streets.shut.add(e.i);
      if (s.streets.from(s.van.at).to(s.goal).long > 480) {
        s.streets.shut.delete(e.i);
        continue;
      }
      const turn = V.turn(s.streets.nodes[e.a], s.streets.nodes[e.b]);
      for (const k of [-4.4, -1.5, 1.5, 4.4]) game.spawn({ model: 'barrier', pos: V.go(mid, turn + 90, k), turn, solid: true, tag: 'barrier' });
      for (const k of [-3, 3])
        game.spawn({
          model: 'cruiser',
          pos: V.go(V.go(mid, turn + 90, k), turn, 3.4),
          turn: turn + 90 + k * 6,
          tag: 'barrier',
          solid: true,
          light: { color: k > 0 ? '#ff3b4e' : '#4a7cff', power: 10, range: 13 },
        });
      return;
    }
  },
  /** Road blocks on the way to the ferry, more of them for who is wanted more. The police there can be beaten, one can break
   *  through, which hurts the truck, or find another way. */
  roads(game: Game) {
    const s = game.state;
    const { start, way } = s.streets.from(s.van.at, s.van.turn).to(s.goal);
    const mids: { mid: Pos; turn: number }[] = [];
    let a = start;
    for (const b of way) {
      const mid = V.lerp(a, b, 0.5);
      if (V.flat(a, b) > 34 && V.flat(mid, s.van.at) > 28) mids.push({ mid, turn: V.turn(a, b) });
      a = b;
    }
    // Spread over the way, and never two behind each other when there is room.
    const n = Math.min(mids.length, s.heat < 4 ? 2 : 3);
    for (let i = 0; i < n; i++) {
      const { mid, turn } = mids[Math.floor(((i + 0.5) * mids.length) / n)]!;
      const at = (side: number, on: number) => V.go(V.go(mid, turn - 90, side), turn, on);
      const bars = [-1.5, 1.5].map((k) => game.spawn({ model: 'barrier', pos: at(k, 0), turn, solid: true, tag: 'barrier' }));
      for (const k of [-7.6, 7.6]) game.spawn({ model: 'barrier', pos: at(k, 0), turn, solid: true, tag: 'barrier' });
      const cars = [-1, 1].map((k) =>
        game.spawn({
          model: 'cruiser',
          pos: at(k * 5.2, 1.2),
          turn: turn + 90 + k * 8,
          tag: 'barrier',
          solid: true,
          light: { color: k > 0 ? '#ff3b4e' : '#4a7cff', power: 10, range: 13 },
          data: { aside: at(k * 7.4, 3) },
        }),
      );
      const cops = Array.from({ length: Math.min(4, 1 + Math.ceil(this.crooks(game).length / 3) + (s.heat > 3 ? 1 : 0)) }, (_, j) => {
        const o = this.officer(game, V.add(at([-1.6, 1.6, -4.6, 4.6][j]!, j > 1 ? -1.4 : -2.2), [0, 0.1, 0]), turn + 180);
        o.data.post = true;
        return o;
      });
      s.roads.push({ mid, turn, bars, cars, cops, wait: 0 });
    }
  },
  /** A road block is out of the way: everybody there is beaten, or the truck went through. */
  pass(game: Game, road, rammed: boolean) {
    const s = game.state;
    s.roads = s.roads.filter((r) => r !== road);
    for (const t of road.bars) {
      game.fx('smoke', V.add(t.pos, [0, 0.6, 0]), { color: '#d8cbb8', size: 1.1 });
      t.remove();
    }
    for (const t of road.cars) t.moveTo(t.data.aside, 0.5);
    game.sound(rammed ? 'crack' : 'bell', road.mid);
    if (rammed) {
      this.hurt(game, 18, V.add(road.mid, [0, 1, 0]));
      // They jump out of the way.
      for (const n of road.cops) {
        if (!n.alive) continue;
        const side = Math.sign(V.dot(V.sub(n.pos, road.mid), V.dir(road.turn - 90))) || 1;
        n.push(V.go([0, 4, 0], road.turn - 90, side * 8));
        n.say(pick(['Whoa!', 'My barrier!', 'Not again!']), 2);
      }
    }
    for (const p of this.crooks(game)) {
      if (!rammed) p.gain(2, 'for a road block');
      if (!p.isBot) p.tip(rammed ? 'Straight through! The truck did not like that' : 'The way is free. Go!');
    }
  },
  /** Somebody from the police gets into a car, or a new one comes. */
  chase(game: Game, p: Player) {
    const s = game.state;
    if (!p.alive || game.cars.of(p)) return;
    let car = s.patrols.find((c) => c.mode !== 'dead' && c.seats.some((o) => !o) && V.flat(c.at, s.van.at) < 90);
    car ??= s.patrols.filter((c) => c.mode !== 'dead').length < 3 ? this.patrol(game, ...this.behind(s)) : null;
    if (!car) return;
    car.mode = 'chase';
    if (!car.enter(p) && !p.isBot) p.tip('You drive! Push them off the road');
  },
  /** A place on a street behind the truck, and the turn from there. */
  behind(s): [Point, number] {
    const list = s.streets.nodes.filter((q) => V.flat(q, s.van.at) > 34);
    const ahead = V.dir(s.van.turn);
    const at = list.sort(
      (a, b) => V.flat(a, s.van.at) + V.dot(V.sub(a, s.van.at), ahead) * 0.7 - V.flat(b, s.van.at) - V.dot(V.sub(b, s.van.at), ahead) * 0.7,
    )[0];
    return [[at[0], at[2]], V.turn(at, s.van.at)];
  },
  hurt(game: Game, much: number, at: Point | null) {
    const s = game.state;
    if (s.phase !== 'run') return;
    // Against people it takes less than against the computer, and who is alone has nobody to keep them away.
    if (!game.teams.length) much *= this.crooks(game).length > 1 ? 0.75 : 0.45;
    const was = Math.ceil(s.hp / 20);
    s.hp = Math.max(0, s.hp - much);
    if (at) game.fx('sparks', at, { color: '#ffd23f', size: 0.7 });
    if (Math.ceil(s.hp / 20) < was) this.spill(game);
    if (s.hp <= 0) this.over(game, false, 'The truck is done for');
  },
  /** The truck gets a bad hit, and a bag falls off. */
  spill(game: Game) {
    const s = game.state;
    const b = s.stash.pop();
    if (!b) return;
    b.thing.remove();
    const t = this.bag(game, s.van.spot([rand(-0.6, 0.6), 1, 4.4]), b.kind, true);
    t.push(V.go([0, 4, 0], s.van.turn, -3));
    game.fx('smoke', s.van.spot([0, 1, -3]), { color: '#8d8496', size: 1.3, sound: 'crack' });
    game.feed(money(b.worth) + ' fell off the truck');
    for (const p of s.van.seats) p?.tip('A bag fell off!');
  },
  /** A police car can't go on. */
  wreck(game: Game, car: Car, by: Player | null) {
    const s = game.state;
    if (car.mode === 'dead') return;
    car.mode = 'dead';
    car.on = false;
    s.patrols = s.patrols.filter((c) => c !== car);
    game.fx('explosion', car.spot([0, 0.6, -1.6]), { size: 1.2, color: '#ffb03a' });
    car.siren.light = null;
    for (const p of [...car.seats]) {
      if (!p) continue;
      car.leave(p);
      p.say(pick(['My car!', 'I just washed it!', 'Come back!', 'That was new!']), 2.5);
      if (p.isNpc) game.after(3, () => p.data.cop && p.removeNpc());
      else game.after(3.5, () => s.phase === 'run' && this.chase(game, p));
    }
    by?.gain(3, 'for a police car');
    s.wave = Math.max(s.wave, game.time + 5);
    game.after(6, () => car.remove());
  },
  /** The heist is over: with the money, or without. */
  over(game: Game, good: boolean, why: string) {
    const s = game.state;
    if (s.phase === 'over') return;
    this.listen(game, null);
    s.phase = 'over';
    s.van.on = false;
    s.van.in.use = s.van.out.use = null;
    game.setTimer(null);
    const got = good ? this.load(s) : 0;
    s.haul[s.crook] += got;
    const crew = this.crooks(game);
    for (const p of crew) {
      p.score += Math.round(got / 5);
      if (good && p.alive) p.emote('dance', 3);
    }
    if (!good && game.teams.length) for (const p of this.police(game)) p.score += 5;
    if (good) for (const x of [-3, 0, 3]) game.fx('confetti', s.van.spot([x, 2, 0]));
    game.sound(good ? 'fanfare' : 'lose');
    game.banner(good ? 'Got away with ' + money(got) : why, {
      sub: good ? 'The bank had ' + money(s.worth) : 'The money goes back to the bank',
      color: good ? '#ffd23f' : COP,
      secs: 4,
    });
    game.music({ style: good ? 'bouncy' : 'quirky', energy: 0.6 });
    game.after(5.5, () => (s.heist < this.rounds(game) ? this.heist(game) : this.finish(game)));
  },
  /** With teams both of them are the robbers as often. */
  rounds: (game: Game): number => (game.teams.length ? Math.ceil(game.settings.heists / 2) * 2 : game.settings.heists),
  finish(game: Game) {
    const { haul, all } = game.state;
    const part = haul[0] / all;
    const title = part > 0.97 ? 'Legends' : part > 0.85 ? 'Masters of the trade' : part >= ENOUGH ? 'Professionals' : part > 0.3 ? 'Beginners' : 'Pickpockets';
    if (!game.teams.length)
      return game.end({
        winners: haul[0] >= all * ENOUGH ? game.players : [],
        reason:
          title +
          ': ' +
          money(haul[0]) +
          ' of ' +
          money(all) +
          (haul[0] >= all * ENOUGH ? ', and ice cream for everybody' : ', which is not worth the trouble'),
      });
    const best = Math.max(...haul);
    const even = haul.every((n) => n === best);
    game.end({
      winners: even ? [] : game.players.filter((p) => haul[p.team] === best),
      reason: game.teams.map((t, i) => t.name + ' ' + money(haul[i])).join(', '),
    });
  },

  // --- Every step ---

  tick(game, dt) {
    const s = game.state;
    if (!game.playing || s.phase === 'wait') return;
    this.drive(game, dt);
    this.patrols(game, dt);
    if (s.phase === 'bank' || s.phase === 'run') {
      for (const t of [...s.bags])
        if ((t.holder ? this.crook(game, t.holder) : t.data.thrown) && s.van.base.covers(t.holder ?? t, t.holder ? 1.5 : 0.7))
          this.stow(game, t, t.holder ?? t.data.thrown);
    }
    if (s.phase === 'bank') {
      this.turnDial(game, dt);
      // It waits a little for people, unless who drives doesn't.
      const who = s.van.seats[0];
      const go = who && !who.isBot && s.van.wants(who).go > 0.5;
      if (s.last && game.time > s.last && (go || game.time > s.last + 9 || !this.missing(game).length)) this.depart(game);
    }
  },
  start(game) {
    game.every(0.2, () => this.guide(game));
    game.every(0.2, () => this.think(game));
  },
  drive(game: Game, dt: number) {
    const s = game.state;
    const { van } = s;
    const who = van.seats[0];
    let want = { go: 0, side: 0 };
    // On the way to the bank a bot waits for whoever is not on the truck, but not forever.
    s.waited = s.phase === 'drive' && this.missing(game).length ? (s.waited ?? 0) + dt : 0;
    const waits = s.waited > 0 && s.waited < 14 && !(who && !who.isBot);
    if (s.phase === 'drive' || s.phase === 'run') {
      if (who && !who.isBot) want = van.wants(who, dt);
      const to = s.phase === 'run' ? s.goal : FRONT;
      s.road = s.roads.find((r) => V.flat(r.mid, van.at) < 34 && V.dot(V.sub(r.mid, van.at), V.dir(van.turn)) > 0) ?? null;
      if (who?.isBot && s.next && !waits) {
        want = van.pilot(s.next, V.flat(van.at, to), dt);
        // A bot gives the others some time to shoot, and then it goes through.
        if (s.road && V.flat(s.road.mid, van.at) < 19 && (s.road.wait += dt) < 14) want = { ...van.pilot(s.next, 20, dt, true), go: 0 };
      }
      const there = V.flat(van.at, to) < (s.phase === 'run' ? 8 : 13);
      s.still = there && (Math.abs(van.v) < 3 || s.phase === 'run') ? (s.still ?? 0) + dt : 0;
      if (s.phase === 'run' && there) return this.over(game, s.stash.length > 0, 'Got away, but with nothing at all');
      if (s.phase === 'drive' && s.still > 0.4) this.arrive(game);
      // Whoever sits nearest takes the wheel when nobody is there.
      s.free = who || waits ? 0 : (s.free ?? 0) + dt;
      if (s.free > 1.2 && van.seats.some((p) => p)) {
        const next = van.seats.find((p) => p && !p.isBot) ?? van.seats.find((p) => p);
        van.put(next, 0);
        this.drives(game, next);
      }
    } else if (s.phase === 'bank' && who && !who.isBot && van.wants(who).go > 0.5 && !s.last) {
      if (s.stash.length) this.call(game);
      else if (who.ready('empty', 4)) who.tip('Not without the money!');
    }
    van.drive(want, dt, s.phase === 'bank' || s.phase === 'over');
  },
  patrols(game: Game, dt: number) {
    const s = game.state;
    const flash = Math.floor(game.time * 5) % 2;
    for (const c of s.patrols) {
      const who = c.seats[0];
      let want = { go: 0, side: 0 };
      if (c.mode === 'come') {
        const far = V.flat(c.at, c.park);
        want = c.pilot(far < 26 ? c.park : (c.next ?? c.park), far, dt);
        if (far < 3.6 || (far < 12 && Math.abs(c.v) < 0.4 && game.time > c.since + 6)) {
          c.mode = 'parked';
          c.on = false;
          for (const p of [...c.seats]) if (p) c.leave(p);
        }
      } else if (c.mode === 'chase' && s.phase === 'run' && who) {
        const far = V.flat(c.at, s.van.at);
        if (!who.isBot && !who.isNpc) want = c.wants(who, dt);
        else want = c.pilot(far < 20 ? V.go(s.van.at, s.van.turn, s.van.v * 0.35) : (c.next ?? s.van.at), Math.max(far, 12), dt);
        // Metal on metal.
        if (far < 7 && s.van.base.covers(c.spot([0, 0, -2.5]), 1.1) && game.time > (c.ram ?? 0)) {
          c.ram = game.time + 1.6;
          this.hurt(game, (7 + Math.abs(c.v) * 0.35) * (0.9 + s.heat * 0.1), c.spot([0, 0.8, -2.5]));
          game.sound('punch', s.van.base);
          for (const p of [...s.van.seats, ...c.seats]) p?.shake(0.5);
          c.v *= 0.35;
          if (!who.isNpc) who.score++;
        }
      }
      c.drive(want, dt, c.mode === 'parked');
      const lit = c.mode === 'come' || c.mode === 'chase' ? flash : 2;
      if (c.lit !== lit) c.siren.light = lit < 2 ? { color: lit ? '#ff3b4e' : '#4a7cff', power: 14, range: 13 } : { color: '#4a7cff', power: 3, range: 8 };
      c.lit = lit;
    }
    if (s.patrols.some((c) => c.mode === 'come' || c.mode === 'chase') && game.time > (s.wail ?? 0)) {
      s.wail = game.time + 0.9;
      const near = best(s.patrols, (c) => -V.flat(c.at, s.van.at));
      game.synth([{ from: 620, to: 900, secs: 0.45, type: 'triangle', volume: 0.1, hold: true }, { from: 900, to: 620, secs: 0.45, at: 0.45, type: 'triangle', volume: 0.1, hold: true }], near.base); // prettier-ignore
    }
  },
  onCrash(game, { car, speed }) {
    const s = game.state;
    if (car !== s.van) return;
    const road = speed > 5 && s.roads.find((r) => r.bars.some((t) => V.flat(t.pos, car.at) < 6.2));
    if (!road) return this.hurt(game, speed * 0.4, null);
    this.pass(game, road, true);
    car.v = speed * 0.6;
  },

  // --- The police that nobody plays ---

  think(game: Game) {
    const s = game.state;
    if (!game.playing) return;
    const crew = this.crooks(game).filter((p) => p.alive);
    if (!game.teams.length) this.waves(game);
    for (const r of s.roads) if (!r.cops.some((n) => n.alive)) this.pass(game, r, false);
    for (const n of game.npcs) {
      if (!n.data.cop || !n.alive) continue;
      const foe = n.nearest(crew);
      if (!foe || s.phase === 'over' || s.phase === 'drive') {
        n.attack(null);
        if (s.phase === 'drive' && !game.cars.of(n)) n.wander({ around: [0, 0, -29], radius: 5 });
        continue;
      }
      const aim = { error: Math.max(3, 11 - 2.5 * s.hard * n.data.skill - s.heat * 0.7), delay: 0.7 };
      if (game.cars.of(n) || n.data.post) n.attack(n.distance(foe) < 26 ? foe : null, aim);
      else if (n.data.grabs && s.phase === 'bank' && this.grab(game, n)) continue;
      else n.fight(n.nearest(crew.filter((p) => n.canSee(p, 24))) ?? foe, aim);
    }
  },
  /** How much the police want them, up to five stars. It stays for the way to the ferry, so it pays to be quick. */
  wanted(game: Game, stars: number) {
    const s = game.state;
    if (stars > 5 || stars <= s.heat) return;
    s.heat = stars;
    if (stars < 2) return;
    game.sound('bell', BANK);
    const sub =
      stars === 4 ? 'Now they send the ones with armour' : stars === 5 ? 'Everybody is coming. Get out!' : 'More of them, and more road blocks on the way out';
    for (const p of this.crooks(game)) if (!p.isBot) p.banner('Wanted: ' + '★'.repeat(stars), { sub, color: '#ff5d5d', secs: 2 });
  },
  /** Somebody from the police takes a bag back, from the street or from the truck. Whether there is one to take. */
  grab(game: Game, n: Player): boolean {
    const s = game.state;
    const own = n.holding;
    if (own?.tag === 'bag') {
      const car = n.nearest<Thing>(s.patrols.map((c) => c.base));
      const to = car ? V.at(car.pos) : [n.pos[0] < 0 ? -26 : 26, 0, -3];
      n.attack(null);
      n.goTo(to, { run: true, near: 2 });
      if (V.flat(n, to) > 4) return true;
      n.drop();
      this.home(game, own);
      game.feed('The police have ' + money(own.data.worth) + ' back');
      for (const p of this.crooks(game)) if (!p.isBot) p.tip('The police have a bag back. It is in the vault again');
      return false;
    }
    const t = n.nearest<Thing>(s.bags.filter((o) => !o.holder && o.data.out && n.distance(o) < 30));
    if (t) {
      n.attack(null);
      n.useThing(t, { run: true });
      return true;
    }
    if (!s.stash.length) return false;
    const guard = n.nearest(this.crooks(game).filter((p) => p.alive && n.canSee(p, 7)));
    n.data.take = V.flat(n, s.van.at) < 4 && !guard ? (n.data.take ?? 0) + 0.2 : 0;
    if (guard) return false;
    n.attack(null);
    n.goTo(s.van.spot([n.id % 2 ? 2.4 : -2.4, 0, 1.5]), { run: true, near: 0.8 });
    if (n.data.take === 0.2) {
      game.sound('horn', s.van.base);
      for (const p of this.crooks(game)) if (!p.isBot) p.tip('The police are at the truck!');
    }
    if (n.data.take < 3.4) return true;
    n.data.take = 0;
    const b = s.stash.pop();
    b.thing.remove();
    n.useThing(this.bag(game, V.at(n.pos, 0.2), b.kind, true), { run: true });
    return true;
  },
  /** A bag lies in the vault again. */
  home(game: Game, t: Thing) {
    game.fx('hearts', t, { sound: 'coin' });
    t.data.out = false;
    t.data.thrown = null;
    t.pos = [rand(-3, 3), 0.05, rand(-43, -41.6)];
  },
  /** The one of them who has a bag, or is about to take one. */
  thief(game: Game): Player | undefined {
    return game.teams.length ? undefined : game.npcs.find((n) => n.alive && n.data.grabs && (n.holding || n.data.take > 0));
  },
  /** How many police are at the bank. */
  here: (game: Game): number => game.npcs.filter((o) => o.data.cop && !o.data.post && o.alive).length,
  /** At the bank they come in teams, and there is a pause after each that is beaten. On the way out there are only so many cars. */
  waves(game: Game) {
    const s = game.state;
    if (s.phase !== 'bank' && s.phase !== 'run') return;
    const n = this.crooks(game).length;
    if (s.phase === 'run') {
      if (game.time < s.wave || !s.tail || s.road) return;
      s.wave = game.time + 6 / s.hard;
      if (s.patrols.filter((c) => c.mode === 'chase').length >= (n > 2 ? 2 : 1) + (s.heat > 3 ? 1 : 0)) return;
      s.tail--;
      // Those that stand at the bank come first.
      const car = s.patrols.find((c) => c.mode === 'parked' && V.flat(c.at, s.van.at) < 60) ?? this.patrol(game, ...this.behind(s));
      car.mode = 'chase';
      car.on = true;
      while (car.seats.filter((p) => p).length < 2) car.enter(this.officer(game, car.spot([0, 0.6, 0])));
      return;
    }
    if (!s.down && !this.here(game)) {
      s.down = true;
      s.wave = game.time + PAUSE;
      for (const p of this.crooks(game)) p.banner('All of them are down!', { sub: 'Quick, before the next ones come', color: '#5fd66a', secs: 2.4 });
    }
    if (game.time < s.wave) return;
    // Who leaves one of them alone does not get rid of the others.
    Object.assign(s, { down: false, wave: game.time + 50, team: s.team + 1 });
    if (s.team > 1) this.wanted(game, s.heat + 1);
    const many = Math.max(2, Math.round((1 + n * 0.6) * POLICE[game.settings.police] * (0.9 + s.heist * 0.1))) + s.team - 1;
    const free = PARKS.filter(([x, z]) => !s.patrols.some((c) => V.flat(c.park ?? c.at, [x!, 0, z!]) < 4)).slice(0, Math.ceil(many / 3));
    for (let i = 0; i < many; i++) {
      const park = free[i % (free.length || 1)];
      // When the street is full of police cars they come on foot.
      if (!park) {
        this.officer(game, [(i % 2 ? 1 : -1) * (24 + i), 0.1, -4]).data.grabs = s.team > (n > 2 ? 1 : 2) && i % 4 === 1;
        continue;
      }
      const side = park[0]! < 0 ? -1 : 1;
      let car = s.patrols.find((c) => c.park?.[0] === park[0]);
      if (!car) {
        car = this.patrol(game, [side * 80, park[1]! > 0 ? 3 : -3], side * 90);
        Object.assign(car, { park: [park[0], 0, park[1]], since: game.time });
      }
      const o = this.officer(game, car.spot([0, 0.6, 0]));
      // Some of them come for the money.
      o.data.grabs = s.team > (n > 2 ? 1 : 2) && i % 4 === 1;
      car.enter(o);
    }
    for (const p of this.crooks(game)) if (!p.isBot) p.tip(many + ' police are coming. Take cover in the bank');
  },

  // --- What people do ---

  onUse(game, { player: p, thing }) {
    const s = game.state;
    if (!this.crook(game, p) || s.phase === 'over') return;
    if (thing === s.van.in) return this.board(game, p);
    if (thing === s.van.out) return void (Math.abs(s.van.v) < 3 && s.van.leave(p));
    if (thing !== s.safe || s.phase !== 'bank') return;
    // A person may take over from a bot.
    if (s.crack?.by && !s.crack.by.isBot) return p.tip(s.crack.by.name + ' is listening. Keep the police away');
    this.listen(game, p);
  },
  onPickup(game, { player: p, thing }) {
    const s = game.state;
    if (thing.tag !== 'bag') return;
    const thief = thing.data.thrown;
    thing.data.thrown = null;
    if (this.crook(game, p)) {
      if (thing.data.kind === 'diamond' && !s.gem && !game.teams.length) {
        s.gem = true;
        this.wanted(game, s.heat + 1);
        s.wave = Math.min(s.wave, game.time + 5);
      }
      p.speed = thing.data.gold ? 0.72 : 0.88;
      if (!p.isBot) p.tip('To the truck! You can throw it');
      return;
    }
    if (p.isNpc) {
      p.speed = 0.72;
      p.glow = '#ffd23f';
      return;
    }
    // The police send it back to where it belongs, which counts when somebody had it.
    const back = thing.data.out || thief;
    p.drop();
    this.home(game, thing);
    if (back) p.gain(3, 'for the bank');
  },
  onDrop(game, { player: p, thing }) {
    if (thing.tag !== 'bag') return;
    if (!game.cars.of(p)) p.speed = 1;
    thing.data.thrown = p.isNpc ? null : p;
    // It lies where the police can take it.
    if (V.flat(thing, BANK) > 14 || p.isNpc) thing.data.out = true;
    if (p.isNpc) p.glow = null;
  },
  onAction(game, { player: p, action }) {
    if (action === 'ability' && this.crook(game, p) && game.state.phase !== 'over') return this.wheel(game, p);
    const i = Number(action) - 1;
    if (!GUNS[i] || i === p.data.gun || !p.alive) return;
    // The hands are empty for a moment, or a change would be faster than reloading.
    const at = (p.data.swap = game.time);
    p.data.gun = i;
    p.give(null);
    p.sound('reload');
    game.after(0.9, () => p.data.swap === at && p.alive && this.arm(p, i));
  },
  onHit(game, { player, by }) {
    if (player.data.guest || !game.playing) return false;
    return this.crook(game, player) !== this.crook(game, by);
  },
  onHitThing(game, { player, thing, pos }) {
    const s = game.state;
    const car = game.cars.all.find((c) => c.base === thing || c.base === thing.on);
    if (!car) return;
    if (car === s.van) {
      if (!this.crook(game, player)) this.hurt(game, player.data.post ? 0.6 : player.isNpc ? 1.15 : (player.weapon?.damage ?? 9) * 0.1, pos);
    } else if (this.crook(game, player) && (car.mode === 'chase' || car.mode === 'come')) {
      car.hp -= player.weapon?.damage ?? 9;
      game.fx('sparks', pos, { size: 0.6 });
      if (car.hp <= 0) this.wreck(game, car, player);
    }
  },
  onDeath(game, { player: p, by }) {
    const s = game.state;
    if (s.crack?.by === p) this.listen(game, null);
    game.cars.of(p)?.leave(p, true);
    game.fx('smoke', V.add(p.pos, [0, 1, 0]), { color: '#ffffff', size: 0.9, sound: 'pop' });
    if (by && !by.isNpc && by !== p) by.gain(1, 'for ' + (this.crook(game, p) ? 'a robber' : 'the police'));
    if (p.isNpc) game.after(1.6, () => p.data.cop && p.removeNpc());
    else if (!p.isBot) p.tip('You see stars. Back in a moment');
  },
  spawnPoint(game, p) {
    const s = game.state;
    if (!s.van) return [GARAGE[0]!, 0.1, GARAGE[2]! + 8];
    // Behind the counters, and not in the street where the police stand.
    if (this.crook(game, p) && s.phase === 'bank' && !game.teams.length) return [(p.id % 2 ? 1 : -1) * (5.5 + ((p.id >> 1) % 3)), 0.1, -35.6, 180];
    if (this.crook(game, p)) return [...(s.phase === 'run' ? s.van.spot([0, 0.7, 1]) : this.beside(game, p)), s.van.turn] as Point;
    if (s.phase === 'run') return V.add(s.van.at, V.go([0, 0.1, 0], s.van.turn, -12));
    // The first ones are at the bank already.
    if (s.phase === 'drive' && game.time < 1) return [((p.id % 8) - 3.5) * 2, 0.1, -9, 180];
    // A little run, so that who holds the bank has a moment.
    const side = pick([-1, 1]);
    return [side * 54, 0.1, rand(-3, 3), side * 90];
  },
  onRevive(game, { player: p }) {
    const s = game.state;
    if (!s.van || s.phase === 'over' || s.phase === 'wait') return;
    p.speed = p.jump = 1;
    this.arm(p, p.data.gun);
    if (this.crook(game, p)) {
      if (s.phase !== 'bank') this.board(game, p);
    } else if (s.phase === 'run') this.chase(game, p);
  },
  onDress(game, { player: p }) {
    p.data.own = { ...p.look };
    this.dress(game, p);
  },
  onTimeUp(game) {
    this.over(game, false, 'The ferry is gone');
  },

  // --- Where to ---

  /** What a robber should do at the bank: a text and a place. */
  job(game: Game, p: Player): { text: string; at: Point | null; up?: number } {
    const s = game.state;
    if (p.holding?.tag === 'bag') return { text: 'Bring it to the truck', at: s.van.at, up: 3 };
    const thief = this.thief(game);
    if (thief) return { text: thief.holding ? 'They have a bag! Stop the one that glows' : 'The police are at the truck!', at: thief.pos, up: 2.6 };
    if (game.cars.of(p)) return { text: s.stash.length ? 'Drive off when you have enough' : 'Get out, and into the bank', at: null };
    if (!s.open) {
      if (s.crack?.by && !s.crack.by.isBot) return { text: 'Keep the police away from the safe', at: null };
      return { text: s.crack?.by ? 'Keep watch, or crack the safe yourself' : 'Crack the safe', at: [0, 2.6, VAULT[2]! + 1] };
    }
    const t = p.nearest<Thing>(s.bags.filter((o) => !o.holder));
    if (t)
      return {
        text: t.data.kind === 'diamond' ? 'The diamond! But all the police will know' : s.heat > 3 ? 'Take the last of it, or run' : 'Take the money',
        at: t.pos,
        up: 1.1,
      };
    return { text: 'Everything is out. To the truck!', at: s.van.at, up: 3 };
  },
  guide(game: Game) {
    const s = game.state;
    if (!game.playing || !s.van) return;
    const { van } = s;
    this.doors(game);
    const on = s.phase === 'drive' || s.phase === 'run';
    if (on) {
      const route = s.streets.from(van.at, van.turn).to(s.phase === 'run' ? s.goal : FRONT);
      s.next = s.phase === 'run' && route.way.length === 1 ? s.goal : route.next(van.spot([0, 0, 2]), 9.5);
      van.show(route, { look: s.phase === 'run' ? s.goal : BANK, only: game.teams.length ? this.crooks(game) : null });
    } else van.show(null);
    for (const c of s.patrols) {
      if (c.mode !== 'chase' && c.mode !== 'come') continue;
      c.next = s.streets
        .from(c.at, c.turn)
        .to(c.mode === 'come' ? c.park : van.at)
        .next(c.at, 8);
    }
    for (const p of game.players) {
      const job = !p.isBot && s.phase === 'bank' && this.crook(game, p) && p.alive && s.crack?.by !== p ? this.job(game, p) : null;
      p.data.job = job;
      if (!job && s.phase !== 'bank' && s.phase !== 'over' && (this.crook(game, p) ? game.cars.of(p) !== van && V.flat(p, van.at) > 6 : s.phase === 'run'))
        p.point(van.at, { up: 4 });
      else p.point(job?.at ?? null, { up: job?.up });
    }
    // Nothing is left to wait for.
    if (s.phase !== 'bank' || s.last || !s.stash.length) return;
    const crew = this.crooks(game).filter((p) => p.alive);
    const people = crew.filter((p) => !p.isBot);
    const empty = !s.bags.some((t) => !t.data.out || t.holder);
    const ready = people.length ? empty && people.every((p) => game.cars.of(p)) : empty || game.time > s.open + (crew.length < 4 ? 80 : 55);
    if (ready || (empty && game.time > (s.empty ??= game.time) + 14) || (game.timeLeft ?? 99) < (game.teams.length ? 62 : 75)) this.call(game);
  },
  hud(game, p) {
    const s = game.state;
    if (!s.van) return {};
    const crook = this.crook(game, p);
    const c = s.crack;
    const listens = c?.by === p;
    const loaded = this.load(s);
    const lines = [crook ? 'On the truck: ' + money(loaded) : 'They have: ' + money(loaded)];
    if (s.heat && s.phase !== 'over') lines.unshift('Wanted: ' + '★'.repeat(s.heat) + '☆'.repeat(5 - s.heat));
    if (game.teams.length) lines.push(...game.teams.map((t, i) => t.name + ': ' + money(s.haul[i])));
    else if (s.heist > 1) lines.push('In the pocket: ' + money(s.haul[0]));
    if (s.phase === 'bank' && !game.teams.length)
      lines.push(s.down ? 'Police in ' + Math.max(0, Math.ceil(s.wave - game.time)) + ' s' : 'Police here: ' + this.here(game));
    if (s.phase === 'bank' && !s.open) lines.push('The safe: ' + (c?.pins ?? 0) + ' of ' + PINS);
    const seat = s.van.seats.indexOf(p);
    const job: Record<string, string> = crook
      ? {
          drive: seat < 0 ? 'Get into the truck' : seat === 0 ? 'Follow the arrows, and stop at the green ring' : 'Choose a gun: the bank is not far',
          bank: p.data.job?.text ?? '',
          run:
            seat < 0
              ? 'Quick, onto the truck!'
              : s.road
                ? seat
                  ? 'A road block! Shoot the police there'
                  : 'A road block! Stop, so that the others can shoot it free, or ram it'
                : seat === 0
                  ? 'Follow the arrows to the ferry'
                  : 'Shoot at the police cars',
          over: '',
        }
      : {
          drive: 'They come any moment. Find a good place',
          bank: s.open ? 'Take their bags, and stop them' : 'Don’t let them open the safe',
          run: 'Stop the truck before the ferry',
          over: '',
        };
    return {
      objective: listens ? 'Turn left and right. Let go where it ticks loudest. Step back to leave' : job[s.phase],
      crosshair: !listens,
      lines,
      off: { Q: !(crook && seat >= 0) && 'That is for robbers on the truck' },
      keys: crook && seat >= 0 && s.phase !== 'over' ? [{ key: 'Q', label: seat ? 'Take the wheel' : 'Let somebody else drive' }] : [],
      bars: [
        ...(listens ? [{ label: 'How loud it ticks', value: Math.round((c.near ?? 0) * 20) / 20, max: 1, color: c.near > 0.9 ? '#5fd66a' : '#ffd23f' }] : []),
        ...(s.phase === 'run'
          ? [{ label: 'The truck', value: Math.ceil(s.hp), max: TOUGH, color: s.hp > 50 ? '#5fd66a' : s.hp > 25 ? '#ffb03a' : '#ff5d5d' }]
          : []),
      ],
      slots: listens ? [] : GUNS.map((g, i) => ({ key: '' + (i + 1), label: g.name, active: p.data.gun === i })),
    };
  },

  // --- Bots ---

  bot(game, p) {
    const s = game.state;
    const aim = { error: 7 / p.data.skill, delay: 0.5 };
    if (s.phase === 'over') return p.attack(null);
    if (!this.crook(game, p)) return this.cop(game, p, aim);
    const foes = this.police(game).filter((o) => o.alive);
    const near = p.nearest<Player>((s.road ? s.road.cops : foes).filter((o) => o.alive && p.distance(o) < (s.road ? 34 : 24) && p.canSee(o)));
    const car = s.phase === 'run' && p.nearest<Thing>(s.patrols.filter((c) => c.mode === 'chase' && V.flat(c.at, p) < 24).map((c) => c.base));
    if (game.cars.of(p)) {
      p.attack(near, aim);
      // Not only who sits in it: also the car itself.
      if (car && (!near || chance(0.35))) p.press('primary', V.add(car.pos, [0, 0.6, 0]));
      return;
    }
    if (s.phase !== 'bank') return this.board(game, p);
    if (s.crack?.by === p) return p.attack(null);
    if (p.holding?.tag === 'bag') return p.goTo(s.van.spot([p.id % 2 ? 1.9 : -1.9, 0, 1]), { run: true, near: 0.6 });
    if (s.last) return p.goTo(s.van.spot([2.2, 0, 1]), { run: true, near: 0.8 });
    const thief = p.id % 3 ? this.thief(game) : undefined;
    if (thief && p.distance(thief) < 60) return p.fight(thief, aim);
    if (!s.open) {
      // People may do it. When nobody does, the best listener goes.
      const person = this.crooks(game).some((o) => !o.isBot && o.alive);
      const best = this.crooks(game)
        .filter((o) => o.isBot && o.alive)
        .sort((a, b) => b.data.skill - a.data.skill)[0];
      if (!s.crack?.by && p === best && game.time > s.since + (person ? 14 : 1))
        return near && p.distance(near) < 7 ? p.fight(near, aim) : p.useThing(s.safe, { run: true });
      if (near) return p.fight(near, aim);
      const [x, z] = [
        [-3.5, -24.5],
        [3.5, -24.5],
        [8, -30],
        [-8, -31.5],
        [0, -30],
      ][p.id % 5]!;
      p.attack(null);
      p.goTo([x!, 0, z!], { run: true, near: 0.8 });
      if (p.arrived) p.lookAt([p.id % 5 === 2 ? 14 : 0, 1, p.id % 5 === 2 ? -32 : -15]);
      return;
    }
    const t = p.claim<Thing>(
      s.bags.filter((o) => !o.holder && V.flat(o, BANK) < 45),
      (o) => o.data.worth / 5 - p.distance(o),
    );
    if (near && (p.distance(near) < 9 || !t || p.id % 3 === 0)) return p.fight(near, aim);
    p.attack(null);
    if (t) return p.useThing(t, { run: true });
    if (V.flat(p, s.van.at) > 5) return p.goTo(s.van.spot([2.2, 0, 1]), { run: true, near: 0.8 });
    this.board(game, p);
  },
  cop(game: Game, p: Player, aim: { error: number; delay: number }) {
    const s = game.state;
    const crew = this.crooks(game).filter((o) => o.alive);
    const near = p.nearest<Player>(crew.filter((o) => p.distance(o) < 26 && p.canSee(o)));
    if (s.phase === 'drive') return p.goTo([[-6, -14], [6, -14], [0, -24], [10, -30]][p.id % 4]!.toSpliced(1, 0, 0), { near: 1 }); // prettier-ignore
    if (game.cars.of(p)) {
      p.attack(near, aim);
      if (!near && V.flat(p, s.van.at) < 24) p.press('primary', V.add(s.van.at, [0, 0.7, 0]));
      return;
    }
    if (s.phase === 'run') return this.chase(game, p);
    const t = p.nearest<Thing>(s.bags.filter((o) => !o.holder && (o.data.thrown || o.data.out)));
    if (t && p.distance(t) < 8) return p.useThing(t, { run: true });
    p.fight(near ?? s.crack?.by ?? p.nearest(crew), aim);
  },
});
