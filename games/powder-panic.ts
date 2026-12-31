// Powder Panic: a ski race from the peak down to the village, against the clock.
// There are no slopes to stand on, so the mountain is made of long level benches. From each one a steep piece leads down to
// the next, and who is fast flies over it. That is the jump, and nothing on the way shakes.
const { ball, box, cone, cyl } = PART;

/** Metres from one steep piece to the next. The piste swings once from side to side on two of them. */
const LEG = 72;
const LEGS = 10;
const LONG = LEG * LEGS;
/** Each steep piece: how far down, how long, and where on its leg it begins. */
const DROP = 7;
const STEEP = 20;
const LIP = -4;
const SLOPE = (Math.atan2(DROP, STEEP) * 180) / Math.PI;
/** The width of the mountain, and from the middle of the piste to its edge. */
const WIDE = 140;
const HALF = 8.5;
/** On this ride one stands so far behind `pos`. */
const BACK = 2.4;
const GRAVITY = 12;
/** So far from its middle one is still in a gate, on a ramp or on arrows. */
const OPEN = 4.2;
const PENALTY = 2;
const PLACES = [15, 12, 10, 8, 6, 4, 2, 1];
/** Points for so many spins in one jump. */
const SPINS = [0, 1, 2, 3, 5];
const LIFT = 46;
/** Behind the start one rides through one of two doors, and gets what stands over it. */
const DOORS = 14;

const GEAR = {
  skis: { label: 'Skis: faster', side: -1, speed: 1.06, grip: 1.6, spin: 0.5 },
  board: { label: 'Snowboard: spins quicker', side: 1, speed: 1, grip: 1.5, spin: 0.46 },
};
type Kind = keyof typeof GEAR;
const KINDS = Object.keys(GEAR) as Kind[];

const DAY: World = {
  sky: { top: '#3f8fd6', bottom: '#eaf5ff', clouds: true, stars: false, aurora: false },
  fog: { color: '#d3e5f4', near: 130, far: 640 },
  sun: { color: '#fff0d2', intensity: 2.1, dir: [0.7, 0.6, 0.3] },
  ambient: { sky: '#cfe2f6', ground: '#8fa6c6', intensity: 0.8 },
};
/** wide: how far the curves swing out. gates: how far a gate may stand beside the middle of the piste. */
const RUNS: { name: string; wide: number; gates: number; world: World }[] = [
  { name: 'Panorama Run', wide: 11, gates: 2.5, world: {} },
  {
    name: 'Sunset Run',
    wide: 13,
    gates: 3.5,
    world: {
      sky: { top: '#7a6fc0', bottom: '#ffc9a8', clouds: true },
      fog: { color: '#e9c3c4', near: 120, far: 620 },
      sun: { color: '#ffb890', intensity: 2.2, dir: [-0.8, 0.45, 0.3] },
    },
  },
  {
    name: 'Night Run',
    wide: 15,
    gates: 4.2,
    world: {
      sky: { top: '#071437', bottom: '#2f8f86', stars: true, clouds: false, aurora: true },
      fog: { color: '#2c5f74', near: 110, far: 600 },
      sun: { color: '#c9e6ff', intensity: 1.8, dir: [0.5, 0.7, 0.3] },
      ambient: { sky: '#a8f0e0', ground: '#4a5f8f', intensity: 1.15 },
    },
  },
];

/** A gate, or the edge of a steep piece with a ramp on one side and arrows on the other. */
interface Mark {
  at: number;
  side: number;
  edge?: boolean;
}
interface Skier {
  kind: Kind;
  gear: Thing;
  /** The way down in metres, and the place across, both of the skis. */
  s: number;
  x: number;
  /** The number of the next mark. */
  next: number;
  missed: number;
  time: number;
  /** The place, once one is down. */
  end: number;
  /** Seconds that one hasn't got on. */
  stuck: number;
  held: boolean;
  /** Has just come to an edge, so spins count. */
  edge: boolean;
  /** spins that are done, how many were asked for, and when the one that is going on ends. */
  air: { spins: number; want: number; until: number } | null;
  skill: number;
  /** For bots: the mark they go for, how many spins, and how far beside the middle they go. */
  sees: number;
  plan: number;
  off: number;
}
interface State {
  run: (typeof RUNS)[number];
  /** How far each curve swings out. */
  curves: number[];
  marks: Mark[];
  done: Player[];
  go: number;
}

/** How high the snow is, so many metres down the way. */
const height = (s: number) => {
  const leg = clamp(Math.floor((s - LIP) / LEG), 0, LEGS - 1);
  return DROP * (LEGS - 1 - leg + (leg ? 1 - Math.min(1, (s - LIP - leg * LEG) / STEEP) : 0));
};
const steep = (s: number) => s > LEG + LIP && s < LONG && (s - LIP) % LEG < STEEP;
const clock = (secs: number) => secs.toFixed(1) + ' s';
const data = (p: Player): Skier => p.data;

defineGame({
  name: 'Powder Panic',
  author: 'Samira',
  about:
    'Race from the peak down to the village on skis or a snowboard. Each gate you miss costs 2 seconds. Fly over the edges, and spin for points, unless you land in the middle of one!',
  story: `
    You are at the top of a mountain, on skis or on a snowboard, and everybody races down to the village.
    Aim: most points after a few runs. They come from the place in each run, and from spins in the air.

    1. Behind the start stand two doors: skis are faster, a snowboard spins quicker. Who does not care keeps what they had last.
    2. The piste swings from side to side, with gates on it. A missed gate costs time at the finish, but nobody has to go back.
    3. Again and again it goes over an edge. On one side of it is a ramp, for a long jump with spins, on the other are arrows, for speed.
    4. Spins count when one has landed. Who lands in the middle of one falls, and is slow for a moment.
    5. The last jump counts double. Who is far behind gets a little faster.

    Tense: ramp or arrows? One more spin, or is the snow already too close?
    The end: the first one at the finish starts a short clock for the others. The time with the missed gates decides, so who is down first
    need not win. Who is still on the way gets the points of their place, too. Each run has other curves and another light.
    In teams everybody rides for themselves, and the points are added up.
    Never: points for spins in a jump that goes over no edge. Somebody stuck between the trees: they are soon back on the piste.
  `,
  realm: 'plaza',
  rating: 'everyone',
  music: { style: 'sunny' },
  costume: 'winter',
  players: { min: 1, max: 8, fill: 6 },
  modes: ['alone', 'teams'],
  use: [rounds({ count: 3, ready: 6, seconds: 150, banner: false, reason: 'Hot chocolate for everybody' })],
  settings: {
    speed: { type: 'choice', label: 'Speed', default: 'normal', options: ['relaxed', 'normal', 'fast'] },
  },
  controls: [
    { key: 'W A S D', label: 'Steer, faster and brake' },
    { key: 'Space', label: 'Jump: right at an edge you fly longest' },
    { key: 'Click', label: 'Spin in the air' },
  ],
  devices: { phone: 'good', tablet: 'good', laptop: 'good', gamepad: 'good' },
  tags: ['prototype', 'racing', 'snow', 'jumping'],

  setup(game) {
    const speed = { relaxed: 11.5, normal: 14.5, fast: 17 }[game.settings.speed as 'normal'] ?? 14.5;
    game.world({ ground: { on: true, color: '#f4f8fc', pattern: 'none' }, air: 'snow', height: 11.5, move: { speed, sprint: speed, gravity: GRAVITY } });
    game.state = { run: RUNS[0], curves: [], marks: [], done: [], go: 0 } satisfies State;
    this.models(game);
    this.mountain(game);
    this.village(game);
    this.lift(game);
    for (const p of game.players) this.equip(game, p, KINDS.includes(p.saved?.kind) ? p.saved.kind : pick(KINDS));
  },

  /** In front of the door to what one had last, four in a row. */
  spawnPoint(game, p) {
    const { kind } = data(p);
    const i = game.players.filter((o) => o.data.kind === kind).indexOf(p);
    return [GEAR[kind].side * (1.4 + (i % 4) * 2), height(0) + 0.05, 1 + Math.floor(i / 4) * 2.5, 0];
  },

  models(game: Game) {
    const legs = (x: number, high: number, color: Color) => cyl([x, high / 2, 0], [0.12, high, 0.12], color, { both: true });
    const piste = [
      box([0, 0, 0], [HALF * 2, 0.1, 6.9], '#d3e3f1'),
      ...[1.5, 4, 6.5].map((x) => box([x, 0.01, 0], [0.12, 0.1, 6.9], '#bfd5ea', { both: true })),
    ];
    game.models(
      {
        skis: [
          [0.9, 1, 2],
          box([0.2, 0.05, 0], [0.17, 0.06, 1.8], 'A', { both: true }),
          box([0.2, 0.13, -1.02], [0.17, 0.05, 0.34], 'B', { turn: [28, 0, 0], both: true }),
          cyl([0.52, 0.6, 0.25], [0.05, 1.1, 0.05], '#3a3f55', { turn: [55, 0, 0], both: true }),
        ],
        board: [
          [0.6, 0.2, 2],
          box([0, 0.05, 0], [0.52, 0.07, 1.6], 'A'),
          box([0, 0.09, 0], [0.54, 0.02, 0.4], 'B'),
          box([0, 0.13, -0.9], [0.52, 0.05, 0.34], 'B', { turn: [28, 0, 0] }),
          box([0, 0.13, 0.9], [0.52, 0.05, 0.34], 'B', { turn: [-28, 0, 0] }),
        ],
        piste: [[HALF * 2, 0.1, 6.9], ...piste],
        // Every second piece has the blue poles that show where the piste ends.
        edges: [[HALF * 2, 1.7, 6.9], ...piste, legs(HALF, 1.4, '#2f7fe0'), ball([HALF, 1.45, 0], [0.5, 0.5, 0.16], '#2f7fe0', { both: true })],
        gate: [
          [11, 2.4, 0.2],
          legs(OPEN, 2.4, 'A'),
          legs(OPEN + 1.4, 2.4, 'A'),
          box([OPEN + 0.7, 1.55, 0], [1.4, 1.1, 0.06], 'A', { both: true }),
          box([OPEN + 0.7, 1.55, 0], [1.42, 0.2, 0.08], '#ffffff', { both: true }),
        ],
        ramp: [[6, 1, 5], box([0, 0.3, 0], [6, 0.4, 5], '#ffffff', { turn: [9, 0, 0] }), box([0, 0.8, -2.1], [6, 0.12, 0.5], 'A', { turn: [9, 0, 0] })],
        arrows: [[4.4, 0.1, 4], ...[-1.3, 0, 1.3].map((z) => box([0.85, 0.05, z], [2.2, 0.04, 0.5], 'A', { turn: [0, -38, 0], mat: 'glow', both: true }))],
        snowman: [
          [1.2, 2.1, 1.2],
          ball([0, 0.5, 0], [1.2, 1.1, 1.2], '#ffffff'),
          ball([0, 1.2, 0], [0.85, 0.8, 0.85], '#ffffff'),
          ball([0, 1.75, 0], [0.6, 0.58, 0.6], '#ffffff'),
          cone([0, 1.74, -0.4], [0.12, 0.4, 0.12], '#ff8c2e', { turn: [-90, 0, 0] }),
          cyl([0, 1.44, 0], [0.62, 0.14, 0.62], 'A'),
        ],
        // High enough for the camera to pass below it.
        arch: [[21, 9.6, 0.6], cyl([10, 4.5, 0], [0.7, 9, 0.7], 'A', { both: true }), box([0, 8.8, 0], [21, 1.4, 0.4], 'A')],
        gateway: [[8, 9, 0.6], cyl([4, 4.5, 0], [0.5, 9, 0.5], 'A', { both: true }), box([0, 8.4, 0], [8.4, 1, 0.4], 'A')],
        pylon: [[6, 10, 0.6], cyl([0, 5, 0], [0.6, 10, 0.6], '#7b8798'), box([0, 9.8, 0], [6, 0.4, 0.5], '#7b8798')],
        liftseat: [[2, 3, 0.8], cyl([0, 2, 0], [0.1, 2, 0.1], '#3a3f55'), box([0, 0.5, 0], [2, 0.14, 0.7], 'A'), box([0, 0.95, 0.35], [2, 0.8, 0.12], 'A')],
        peak: [[10, 10, 10], cone([0, 5, 0], [10, 10, 10], '#8ea3bd'), cone([0, 7.6, 0], [5, 4.9, 5], '#ffffff')],
      },
      { solid: null },
    );
  },

  // --- The mountain, which stays for all runs ---
  mountain(game: Game) {
    const peak = (x: number, z: number, high: number) => game.spawn({ model: 'peak', pos: [x, 0, z], size: [high * 1.15, high, high * 1.15] });
    for (let leg = 0; leg < LEGS - 1; leg++) {
      const y = height(leg * LEG + LEG / 2);
      const from = leg ? leg * LEG + LIP + STEEP : -60;
      const lip = (leg + 1) * LEG + LIP;
      game.block([0, 0, -(from + lip) / 2], [WIDE, y, lip - from], '#f4f8fc');
      // Its middle is where the snow is, and it turns around its bottom, which lies 4 m deeper.
      const pos = V.go([0, y - DROP / 2, -lip - STEEP / 2], V.dir(0, 90 - SLOPE), -4);
      game.spawn({ pos, size: [WIDE, 4, Math.hypot(DROP, STEEP)], tilt: V.lean(0, SLOPE), color: '#d9e6f3' });
      // What one stands on there: `pos` is ahead of the skis, so all of it lies a little farther down the way. The first step is
      // high enough to fly off, and the others are so low that the feet stay on them.
      const tread = (s: number, long: number, top: number) =>
        game.spawn({ shape: 'none', solid: 'top', pos: [0, top - 0.2, -s - long / 2], size: [WIDE, 0.2, long] });
      const long = STEEP / DROP / 4;
      tread(lip, BACK, y);
      tread(lip + BACK, long * 3, y - 0.75);
      for (let k = 3; k < DROP * 4; k++) tread(lip + BACK + k * long, long, y - (k + 1) / 4);
      // Peaks on both sides, which hide where the bench ends.
      for (const k of [-1, 1])
        for (const at of [0.2, 0.7]) {
          const over = rand(40, 75);
          peak(k * (52 + over * 0.57), -(leg + at) * LEG, y + over);
        }
    }
    // The ground of the engine ends long before the village.
    for (const x of [-200, 200]) game.spawn({ pos: [x, -1, -LONG - 80], size: [400, 1, 400], color: '#f4f8fc' });
    peak(-50, 130, 150);
    peak(60, 140, 130);
    for (let i = 0; i < 9; i++) peak((i - 4) * 75, -LONG - rand(230, 270) + Math.abs(i - 4) * 25, rand(70, 130));
  },
  village(game: Game) {
    const house = (pos: Point, turn: number) => {
      const light = pos[2] < -LONG - 60 ? null : { color: '#ffb454', power: 8, range: 12 };
      game.spawn({ model: 'house', pos, turn, size: [8, 7.5, 7], color: pick(['#a9673c', '#8a5a3c', '#c98a4b']), color2: '#ffffff', solid: true, light });
    };
    for (const k of [-1, 1]) house([k * 20, height(0), 12], k * 60);
    for (let i = 0; i < 14; i++) {
      const k = i % 2 ? 1 : -1;
      house([k * rand(20, 65), 0, -LONG - 12 - i * 8], k * rand(60, 120));
      game.spawn({ model: 'snowman', pos: [k * rand(11, 15), 0, -LONG - 3 - i * 2], turn: k * 90, color: pick(['#d6455d', '#4b8fd6', '#ffd23f']) });
    }
    for (const k of KINDS) {
      const { label, side } = GEAR[k];
      const color = side < 0 ? '#2f7fd0' : '#ff8c2e';
      const door = game.spawn({ model: 'gateway', pos: [side * 4.4, height(0), -DOORS], color });
      game.spawn({ model: k, on: door, pos: V.add(door.pos, [0, 10.4, 0]), size: [2, 1, 4], tilt: [90, 0, 0], color, color2: '#ffd23f', label });
    }
    game.spawn({ model: 'arch', pos: [0, 0, -LONG], color: '#d6455d', label: 'FINISH' });
    game.spawn({ pos: [0, 0.03, -LONG], size: [19, 0.1, 1.6], color: '#d6455d' });
  },
  /** Each chair goes up its own piece again and again, which looks like one long line. */
  lift(game: Game) {
    const at = (leg: number, side: number, up: number): Pos => [LIFT + side, DROP * (LEGS - 1 - leg) + up, -(leg + 0.5) * LEG];
    for (let i = 0; i < LEGS; i++) game.spawn({ model: 'pylon', pos: at(i, 0, 0) });
    for (const side of [-2.6, 2.6])
      game.spawn({ shape: 'none', pos: at(0, side, 9.7), color: '#3a3f55', rope: { points: [at(0, side, 9.9), at(LEGS - 1, side, 9.9)], wide: 0.12 } });
    for (let i = 1; i < LEGS; i++) {
      const chair = game.spawn({ model: 'liftseat', pos: at(i, -2.6, 7), color: pick(['#d6455d', '#ffd23f', '#2f7fd0']) });
      const go = () => {
        chair.pos = at(i, -2.6, 7);
        chair.moveTo(at(i - 1, -2.6, 7), 18);
      };
      go();
      game.every(18, go);
    }
  },

  // --- The piste, which is another one in each run ---
  /** Its middle, in long waves that are straight where it goes down. */
  mid(game: Game, s: number) {
    const { curves } = game.state as State;
    const at = clamp(s / LEG - 0.5, 0, LEGS - 1);
    const i = Math.floor(at);
    const k = at - i;
    return lerp(curves[i], curves[i + 1] ?? 0, k * k * (3 - 2 * k)) * Math.sin((s / LEG) * Math.PI);
  },
  heading(game: Game, s: number) {
    return V.turn([this.mid(game, s - 1), 0, 0], [this.mid(game, s + 1), 0, -2]);
  },
  /** A place so far to the right of its middle. */
  on(game: Game, s: number, side = 0, up = 0) {
    const turn = this.heading(game, s);
    const [x, , z] = V.go([this.mid(game, s), 0, -s], turn - 90, side);
    return { pos: [x, height(-z) + up, z] as Pos, turn };
  },
  build(game: Game, round: number) {
    const s: State = game.state;
    s.run = RUNS[(round - 1) % RUNS.length];
    const { wide, gates } = s.run;
    const way = pick([-1, 1]);
    s.curves = Array.from({ length: LEGS }, (_, i) => (i && i < LEGS - 1 ? way * wide * rand(0.85, 1.1) : 0));
    s.marks = [];
    s.done = [];
    game.clear('run');
    game.world({ ...DAY, ...s.run.world });
    const add = (o: ThingOptions) => game.spawn({ tag: 'run', solid: false, ...o });

    // Pieces that end where it gets steep, so that none of them sticks out.
    for (let i = 0; i < LEGS * 12; i++) {
      const step = i % 12;
      const at = LIP + Math.floor(i / 12) * LEG + (step < 4 ? (step + 0.5) * (STEEP / 4) : STEEP + (step - 3.5) * ((LEG - STEEP) / 8));
      const { pos, turn } = this.on(game, at, 0, i % 2 ? 0.02 : 0);
      add({ model: i % 2 ? 'edges' : 'piste', pos, turn, tilt: steep(at) ? V.lean(0, SLOPE, turn) : null });
    }
    for (let leg = 0; leg < LEGS; leg++) {
      for (const at of [leg * LEG + 30, leg * LEG + 52]) {
        const side = rand(-gates, gates);
        s.marks.push({ at, side });
        add({ model: 'gate', ...this.on(game, at, side), color: s.marks.length % 2 ? '#e0243c' : '#2468d8' });
      }
      if (leg === LEGS - 1) break;
      const lip = (leg + 1) * LEG + LIP;
      const side = pick([-1, 1]) * OPEN;
      s.marks.push({ at: lip - 0.5, side, edge: true });
      add({ model: 'ramp', ...this.on(game, lip - 2.6, side), color: '#ff6fae' });
      add({ model: 'arrows', ...this.on(game, lip - 6, -side, 0.08), color: '#19c7ff' });
    }
    add({ model: 'arch', ...this.on(game, LONG - LEG + LIP - 12), color: '#ffb03f', label: 'Last jump: double points' });
    // Bit by bit, during the countdown: all at once would be a hiccup.
    for (let i = 1; i <= 5; i++) game.after(i * 0.15, () => this.forest(game, 27));
  },
  forest(game: Game, count: number) {
    for (let i = 0; i < count; i++) {
      const s = rand(0, LONG + 20);
      const x = this.mid(game, s) + rand(HALF + 4, 48) * pick([-1, 1]);
      if (Math.abs(x - LIFT) < 5) continue;
      const h = rand(4, 8.5);
      const pine = chance(0.88);
      game.spawn({
        tag: 'run',
        solid: true,
        pos: [x, height(s) - 0.4, -s],
        ...(pine
          ? { model: 'pine', size: [h * 0.5, h, h * 0.5], color: pick(['#2f6a50', '#3f7a5a', '#3f7a5a', '#dfeaf2']) }
          : { model: 'rock', size: [h * 0.5, h * 0.35, 3], color: '#8c9bb0' }),
      });
    }
  },

  equip(game: Game, p: Player, kind: Kind) {
    p.data.gear?.remove();
    p.data.kind = kind;
    // It leans into the curve.
    p.data.gear = p.mount('sled', { model: kind, color: p.look.shirt, color2: '#ffd23f', solid: false }, [0, 0, BACK], { lean: [0, 5] });
    p.grip = GEAR[kind].grip;
    p.pose = 'crouch';
  },
  onDress(game, { player: p }) {
    p.data.gear.color = p.look.shirt;
  },

  onRound(game, { round }) {
    this.build(game, round);
    for (const p of game.players) {
      p.effect(null);
      const { gear, kind } = data(p);
      const still = { s: 0, x: 0, next: 0, missed: 0, time: 0, end: 0, stuck: 0, held: false, edge: false, air: null, sees: -1, plan: -1, off: 0 };
      p.data = { gear, kind, skill: rand(0.92, 1), ...still } satisfies Skier;
      gear.spin = 0;
      p.pose = 'crouch';
      p.speed = 1;
    }
    game.banner(game.state.run.name, { sub: 'Run ' + round + ' of ' + game.rounds, color: '#5fb8ff', secs: 3 });
  },
  onGo(game) {
    game.state.go = game.time;
    game.sound('horn');
  },

  tick(game, dt) {
    if (!game.live) return;
    const first = Math.max(...game.players.map((p) => p.data.s));
    for (const p of game.players) if (game.live) this.ride(game, p, dt, first);
  },
  ride(game: Game, p: Player, dt: number, first: number) {
    const d = data(p);
    const feet = V.go(p, p.turn, -BACK);
    d.s = -feet[2];
    d.x = feet[0];
    if (d.end) return;
    const [skis, board] = KINDS;
    const kind = d.x < 0 ? skis : board;
    if (d.s < DOORS && Math.abs(d.x) > 0.8 && kind !== d.kind) {
      this.equip(game, p, kind);
      p.save({ kind });
      p.sound('click');
    }
    this.marks(game, p);
    if (d.s >= LONG) return this.finish(game, p);

    if (p.input.jump && !d.held && p.onGround && !p.wait('fell')) {
      p.push([0, 4.6, 0]);
      game.sound('jump', p, { volume: 0.6 });
      game.fx('dust', feet, { color: '#ffffff', size: 0.9 });
    }
    d.held = p.input.jump;
    if (!p.onGround || d.air) this.fly(game, p);

    const beside = Math.abs(d.x - this.mid(game, d.s));
    const deep = !d.air && beside > HALF + 1.5;
    // Who is behind gets a little help. In steps, so that the speed doesn't change all the time.
    const help = 1 + Math.round(clamp((first - d.s) / 60, 0, 5)) * 0.02;
    p.speed = GEAR[d.kind].speed * help * (p.isBot ? d.skill : 1) * (p.wait('fell') ? 0.2 : p.wait('fast') ? 1.3 : 1) * (deep ? 0.55 : 1);

    // Edges that cut through the snow. The ride itself has the soft hiss of going straight on.
    const carves = Math.abs(p.slip) > 1.6;
    if (!d.air && p.pace > 4 && (carves || deep)) {
      if (p.ready('spray', 0.16)) game.fx('dust', feet, { color: '#ffffff', size: deep ? 1.5 : 1 });
      if (p.ready('swish', 0.55)) game.synth([{ from: deep ? 700 : 2400, to: deep ? 300 : 1000, secs: 0.6, type: 'noise', volume: p.isBot ? 0.15 : 0.3 }], p);
    }
    // Behind a tree, or far away. Who only stands on the piste may do that.
    d.stuck = p.pace < 1.5 && !p.wait('fell') && (p.isBot || beside > HALF) ? d.stuck + dt : 0;
    if (d.stuck > 2.5 || beside > HALF + 30 || d.s < -20) this.back(game, p);
  },
  back(game: Game, p: Player) {
    const d = data(p);
    const s = clamp(d.s, 0, LONG - 5);
    this.land(p);
    d.stuck = 0;
    // On the level, so that nobody comes down in the middle of a steep piece.
    const { pos, turn } = this.on(game, steep(s) ? s + STEEP : s, 0, 0.1);
    p.teleport(V.go(pos, turn, BACK), turn);
    p.tip('Back to the piste!');
    p.sound('whoosh');
  },

  /** Gates and edges that the skis have just come to. */
  marks(game: Game, p: Player) {
    const d = data(p);
    const m: Mark | undefined = game.state.marks[d.next];
    if (!m || d.s < m.at) return;
    d.next++;
    d.edge = !!m.edge;
    const hit = Math.abs(d.x - this.on(game, m.at, m.side).pos[0]) < OPEN;
    if (m.edge) {
      // The ramp is on one side, and the arrows are on the other.
      const arrows = Math.abs(d.x - this.on(game, m.at, -m.side).pos[0]) < OPEN;
      if (p.wait('fell') || p.pace < 5 || !(hit || arrows)) return;
      if (hit) p.push([0, 4.4, 0]);
      else p.effect('fast', 1.8);
      return game.fx(hit ? 'dust' : 'sparks', p, { color: hit ? '#ffffff' : '#19c7ff', sound: 'whoosh', volume: 0.6 });
    }
    if (hit) return p.sound('ding', { volume: 0.35 });
    d.missed++;
    p.sound('error');
    p.tip('Missed a gate: +' + PENALTY + ' seconds');
  },

  // --- In the air ---
  fly(game: Game, p: Player) {
    const d = data(p);
    const air = (d.air ??= { spins: 0, want: 0, until: 0 });
    const spinning = air.until > game.time;
    if (p.onGround) {
      const last = d.next >= game.state.marks.length - 2;
      const points = d.edge ? SPINS[Math.min(air.spins, SPINS.length - 1)] * (last ? 2 : 1) : 0;
      this.land(p);
      game.fx('dust', p, { color: '#ffffff', size: 1.2 });
      if (spinning) return this.tumble(game, p);
      if (!points) return;
      p.gain(points, air.spins > 1 ? 'for ' + air.spins + ' spins!' : 'for a spin');
      game.fx(air.spins > 1 ? 'confetti' : 'sparks', p, { color: '#ffd23f', sound: 'powerup' });
      if (air.spins > 2) game.feed(p.name + ' lands ' + air.spins + ' spins');
      return;
    }
    if (spinning) return;
    if (air.until) {
      air.until = 0;
      air.spins++;
      p.sound('ding');
    }
    const more = air.want > air.spins;
    if (more) {
      const { spin } = GEAR[d.kind];
      air.until = game.time + spin;
      d.gear.spin = 1 / spin;
      game.sound('swing', p);
    } else d.gear.spin = 0;
    p.pose = more ? 'star' : 'crouch';
  },
  land(p: Player) {
    const d = data(p);
    d.air = null;
    d.edge = false;
    d.gear.spin = 0;
    p.pose = 'crouch';
  },
  tumble(game: Game, p: Player) {
    p.effect('fell', 1.2);
    p.effect('fast', 0);
    p.pose = 'flat';
    p.push(V.scale(V.at(p.vel), -0.6));
    p.tip('You landed in the middle of a spin!');
    p.say(pick(['Oof!', 'Mmpf! Snow!', 'I meant to do that!', 'Brrr!']), 1.5);
    game.fx('dust', p, { color: '#ffffff', size: 2.4, sound: 'squish' });
    game.inRound.after(1.2, () => (p.pose = 'crouch'));
  },

  onAction(game, { player: p, action }) {
    const { air } = data(p);
    // One can ask for the next spin while one is still going on.
    if (action === 'primary' && game.live && air) air.want = Math.min(air.want + 1, air.spins + 2);
  },

  // --- The finish: the clock counts, with the gates that were missed ---
  finish(game: Game, p: Player) {
    const { done, go }: State = game.state;
    const d = data(p);
    this.land(p);
    d.time = game.time - go + d.missed * PENALTY;
    done.push(p);
    d.end = done.length;
    p.pose = 'stand';
    p.speed = 0.25;
    p.banner(clock(d.time), { sub: d.missed ? 'with ' + d.missed * PENALTY + ' seconds for missed gates' : 'No gate missed!', color: '#ffd23f', secs: 2.5 });
    game.fx('confetti', p, { sound: d.end === 1 ? 'fanfare' : 'bell' });
    game.feed(p.name + ' is down: ' + clock(d.time));
    // Nobody waits for long, and not at all for bots alone.
    const secs = done.length === game.players.length ? 2 : game.players.every((o) => o.isBot || o.data.end) ? 5 : 25;
    if (d.end === 1 || secs < (game.timeLeft ?? 99)) game.setTimer(secs);
  },
  onTimeUp(game) {
    if (!game.live) return;
    const { done, run }: State = game.state;
    done.sort((a, b) => a.data.time - b.data.time);
    // Who is still on the way gets the points of the place, too.
    const list = [...done, ...game.players.filter((p) => !p.data.end).sort((a, b) => b.data.s - a.data.s)];
    list.forEach((p, i) => p.gain(PLACES[i], 'for place ' + (i + 1)));
    game.endRound({
      winners: list.slice(0, 1),
      points: 0,
      text: list[0].name + ' wins the ' + run.name,
      sub: list[0].data.end ? 'in ' + clock(list[0].data.time) : '',
    });
  },

  hud(game, p) {
    const d = data(p);
    if (!game.live) return { crosshair: false, objective: 'Skis or snowboard? Take the door you like' };
    return {
      crosshair: false,
      objective: d.end ? 'You are down!' : 'Through the gates, down to the village',
      lines: [clock(d.end ? d.time : game.time - game.state.go + d.missed * PENALTY) + (d.missed ? ', gates missed: ' + d.missed : '')],
      // Where everybody is on the way down.
      draw: [
        { kind: 'box', x: -76, y: 28, w: 0.6, h: 40, color: '#e4e2ee' },
        ...game.players.map((o) => {
          const [size, color] = o === p ? [2.6, '#ffd23f'] : [1.8, o.look.shirt];
          return { kind: 'circle' as const, x: -76, y: 28 + clamp(o.data.s / LONG, 0, 1) * 40, w: size, h: size, color };
        }),
      ],
      off: { Click: !d.air && 'That works only in the air' },
      slots: [{ key: 'Click', label: 'Spin', color: '#5fb8ff', active: !!d.air }],
    };
  },

  bot(game, bot) {
    if (!game.live) return;
    const d = data(bot);
    if (d.end) return bot.goTo([(d.end - 4) * 2.2, 0, -LONG - 20], { near: 2 });
    const m: Mark | undefined = game.state.marks[d.next];
    // Seconds until one is down again, on the level below.
    const up = bot.vel[1];
    if (!d.air) d.plan = -1;
    else if (d.edge && d.plan < 0) {
      const left = (up + Math.sqrt(Math.max(0, up * up + 2 * GRAVITY * (bot.pos[1] - height(d.s + 12))))) / GRAVITY;
      const fits = Math.floor((left - 0.1) / GEAR[d.kind].spin);
      d.plan = chance(0.12) ? fits + 1 : fits;
    }
    if (d.air && d.air.want < d.plan) bot.press('primary');
    if (m?.edge && m.at - d.s < 3.5 && bot.ready('hop', 2) && chance(0.6)) bot.press('jump');
    if (m && d.sees !== d.next) {
      d.sees = d.next;
      // Tricks for who has a snowboard, speed for who has skis, and now and then one of them doesn't get the turn.
      const ramp = chance(d.kind === 'board' ? 0.7 : 0.4);
      d.off = m.edge && !ramp ? -m.side : m.side + (chance(0.05) ? pick([-7, 7]) : rand(-2, 2));
    }
    const off = d.s < DOORS ? GEAR[d.kind].side * 4.4 : d.off;
    bot.goTo(this.on(game, d.s + BACK + 9, off).pos, { near: 0.5 });
  },
});
