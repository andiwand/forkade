// Wild Saddles: dress your horse in the stable, then race through worlds that each have a rule of their own.
const { ball, box, cone, cyl, ring, rock } = PART;

const MOVE = { speed: 12.5, sprint: 12.5, jump: 8.4, gravity: 22 };
/** Each world begins from this one. */
const DAY: World = {
  style: 'soft',
  ground: { on: true, color: '#86bd63', pattern: 'grass' },
  sky: { top: '#4aa3df', bottom: '#e6f6ff', clouds: true, stars: false },
  fog: { color: '#d3ecf2', near: 80, far: 240 },
  sun: { color: '#fff1cf', intensity: 3.1, dir: [0.5, 0.8, 0.35] },
  ambient: { sky: '#e4f4ff', ground: '#6f9a55', intensity: 1.3 },
  air: 'none',
  move: MOVE,
};
/** How high one has to be over the middle of a fence. A row is made of what the world has. */
const FENCES = { rails: 0.85, hedge: 1, wall: 1.05, brook: 0.6, row: 1 };
type Kind = keyof typeof FENCES;

interface Land {
  name: string;
  rule: 'show' | 'tumble' | 'ice' | 'moon' | 'pumpkin' | 'feast';
  text: string;
  way: number[];
  road: Color;
  brook: Color;
  hills: Color[];
  kinds: Kind[];
  /** So much higher than elsewhere are the fences, and so far they are from each other, in points of the road. */
  high?: number;
  gap?: number;
  row?: ThingOptions & { size: Pos };
  /** What grows there, high and low, and the colours of both. */
  tall: ThingOptions[];
  leaf: Color[];
  small: ThingOptions[];
  tint: Color[];
  house?: ThingOptions;
  lamps?: Color;
  music: MusicStyle;
  world: World;
}
const TRACKS: Land[] = [
  {
    name: 'Meadow Show',
    rule: 'show',
    text: 'Three perfect jumps in a row: +1 point',
    way: [-46, 26, -56, -6, -38, -34, -4, -38, 28, -30, 54, -14, 48, 18, 18, 26, -10, 38],
    road: '#d8b483',
    brook: '#3fa9d6',
    hills: ['#79b25a', '#6aa552', '#8cc26c'],
    kinds: ['hedge', 'rails', 'wall', 'brook'],
    tall: [{ model: 'tree' }, { model: 'pine' }],
    leaf: ['#5aa469', '#79b473', '#e9a94f'],
    small: [{ model: 'flower' }, { model: 'bush' }],
    tint: ['#ff8fab', '#ffd166', '#c77dff'],
    house: { color: '#fdf6e3' },
    music: 'sunny',
    world: {},
  },
  {
    name: 'Tumbleweed Canyon',
    rule: 'tumble',
    text: 'Tumbleweeds roll over the road: jump or dodge',
    way: [-58, 14, -52, -26, -24, -42, -6, -16, 18, -12, 26, -42, 54, -34, 56, 4, 30, 14, 34, 40, -4, 44, -24, 22],
    road: '#f0c08a',
    brook: '#ff7a2e',
    hills: ['#b8553a', '#c4633f', '#d9824f'],
    kinds: ['row', 'rails', 'brook'],
    row: { model: 'barrel', color: '#8a4b2f', size: [0.9, 1, 0.9] },
    tall: [
      { model: 'cactus', size: [1.5, 2.8, 0.9] },
      { model: 'rock', size: [3.4, 3, 3] },
    ],
    leaf: ['#4f9a5b', '#6aa552', '#b8653f'],
    small: [{ model: 'rock', size: [1.1, 0.7, 1] }, { model: 'stump' }],
    tint: ['#c97a4d', '#a45a40'],
    house: { color: '#e09a63' },
    music: 'quirky',
    world: {
      style: 'ink',
      ground: { color: '#d98b55', pattern: 'none' },
      sky: { top: '#e08a5a', bottom: '#ffe2ad' },
      fog: { color: '#f7cf9c', near: 70, far: 220 },
      sun: { color: '#ffc37a', intensity: 3, dir: [-0.8, 0.4, 0.2] },
      air: 'dust',
    },
  },
  {
    name: 'Slippery Summit',
    rule: 'ice',
    text: 'Everything is icy: steer early, and mind the blue ice',
    way: [-44, 28, -58, 0, -44, -32, -10, -42, 16, -24, 44, -36, 60, -6, 42, 24, 10, 20, -12, 40],
    road: '#a9c8e4',
    brook: '#2f86c9',
    hills: ['#ffffff', '#dfeaf5', '#b9cfe4'],
    kinds: ['row', 'brook', 'rails'],
    row: { shape: 'sphere', color: '#ffffff', size: [1.5, 1, 1.3] },
    tall: [{ model: 'pine' }, { model: 'pine' }, { model: 'iceberg', size: [4, 3.4, 4] }],
    leaf: ['#dfeaf2', '#4b8a66', '#c4e6f7'],
    small: [{ model: 'snowman' }, { model: 'rock', size: [1.4, 0.9, 1.4] }],
    tint: ['#d6455d', '#4b8fd6', '#b9c9da'],
    house: { color: '#a9673c', color2: '#ffffff' },
    music: 'cosy',
    world: {
      style: 'paint',
      ground: { color: '#e8f0f8', pattern: 'none' },
      sky: { top: '#5fa8dc', bottom: '#f2f9ff' },
      sun: { color: '#fff0d2', intensity: 2, dir: [0.5, 0.6, 0.35] },
      ambient: { sky: '#cfe2f6', ground: '#8fa6c6', intensity: 0.85 },
      air: 'snow',
    },
  },
  {
    name: 'Moon Derby',
    rule: 'moon',
    text: 'You weigh nothing: jump early, and catch the stars',
    way: [-58, 0, -42, -36, 0, -46, 42, -38, 58, 0, 42, 38, 0, 28, -40, 40],
    road: '#7d78a8',
    brook: '#b26bff',
    hills: ['#8f8ba8', '#77738f', '#a5a1bb'],
    kinds: ['wall', 'row', 'brook'],
    high: 2.2,
    gap: 8,
    row: { shape: 'cone', color: '#5fe0ff', mat: 'glow', size: [0.9, 1, 0.9] },
    tall: [
      { model: 'rock', size: [3.4, 3, 3] },
      { shape: 'cone', mat: 'glow', size: [1, 3.6, 1] },
    ],
    leaf: ['#9a96b5', '#b26bff', '#5fe0ff'],
    small: [{ model: 'rock', size: [1.2, 0.8, 1.2] }, { model: 'flag' }],
    tint: ['#8f8ba8', '#ff7ad9'],
    music: 'synthwave',
    world: {
      ground: { color: '#6a6685', pattern: 'none' },
      sky: { top: '#05061a', bottom: '#2c2560', stars: true, clouds: false },
      fog: { color: '#2c2560', near: 80, far: 240 },
      sun: { color: '#e8ecff', intensity: 2.8, dir: [0.4, 0.7, 0.3] },
      ambient: { sky: '#c0ccff', ground: '#5a4f8a', intensity: 1.4 },
      move: { ...MOVE, gravity: 9.5 },
    },
  },
  {
    name: 'Pumpkin Hollow',
    rule: 'pumpkin',
    text: 'The hot pumpkin makes you fast: pass it on before it pops!',
    way: [-60, -4, -44, -38, -12, -32, 6, -46, 40, -40, 60, -10, 36, 2, 40, 34, 10, 46, -8, 20, -34, 42, -56, 28],
    road: '#8a7a9c',
    brook: '#7be04a',
    hills: ['#3a3560', '#463f70', '#2f2b52'],
    kinds: ['row', 'wall', 'brook'],
    row: { model: 'pumpkin', color: '#ff8c2e', size: [1.1, 1, 1.1] },
    tall: [{ model: 'deadtree' }, { model: 'deadtree' }, { model: 'pine' }],
    leaf: ['#5a4a6a', '#4a3f5c', '#3f6a5a'],
    small: [{ model: 'pumpkin' }, { model: 'mushroom' }],
    tint: ['#ff8c2e', '#ffb03f', '#b26bff'],
    house: { color: '#5a4a7a', color2: '#2b2440' },
    lamps: '#ff9b42',
    music: 'dark',
    world: {
      style: 'paint',
      ground: { color: '#44506a' },
      sky: { top: '#1a1240', bottom: '#7a5a9c', stars: true, clouds: false },
      fog: { color: '#5a4a80', near: 50, far: 180 },
      sun: { color: '#d5defc', intensity: 2.2, dir: [0.4, 0.7, 0.3] },
      ambient: { sky: '#c0b8ff', ground: '#4a4a6a', intensity: 1.5 },
      air: 'fireflies',
    },
  },
  {
    name: 'Candy Carnival',
    rule: 'feast',
    text: 'Carrots everywhere: spur, and ram somebody to steal one',
    way: [-56, 10, -50, -30, -22, -44, -4, -20, 20, -42, 50, -36, 58, -6, 34, 8, 46, 36, 14, 46, -4, 24, -30, 42],
    road: '#fff0d8',
    brook: '#7a4a30',
    hills: ['#ffb3d1', '#c9a7ff', '#a8ecd6'],
    kinds: ['row', 'rails', 'brook'],
    row: { model: 'cake', color: '#ff8fc0', size: [1.1, 0.9, 1.1] },
    tall: [{ model: 'lollipop' }, { model: 'lollipop' }, { shape: 'cone', size: [2.2, 3.4, 2.2] }],
    leaf: ['#ff5d8f', '#5fc8ff', '#ffd23f', '#9b7bff'],
    small: [{ shape: 'sphere', size: [1, 0.8, 1] }, { model: 'flower' }],
    tint: ['#ff8fab', '#7be0c0', '#ffd166', '#c77dff'],
    house: { color: '#c98a4b', color2: '#ff8fc0' },
    music: 'bouncy',
    world: {
      ground: { color: '#ffc4dc', pattern: 'dots' },
      sky: { top: '#8fd0ff', bottom: '#ffe3f1' },
      fog: { color: '#ffdced', near: 80, far: 240 },
      ambient: { sky: '#fff0fa', ground: '#d99ac0', intensity: 1.2 },
    },
  },
];

/** What one can choose in the stable. Players keep the numbers of their choices, so nothing in these lists may change its
 *  place. */
const COATS = ['#a9673c', '#f1ece2', '#3b2f3a', '#e3b778', '#8d99ae', '#ff9ec4', '#7be0c0', '#6fb8ff', '#9b7bff'];
const MANES = ['#f3e2c0', '#1f1a22', '#e4572e', '#ffd23f', '#ff7ad9', '#3f8fff', '#4ec96a', '#ffffff'];
const EXTRAS = ['none', 'unicorn', 'wings', 'balloons', 'flag'] as const;
const TRAILS: { name: string; fx: FxName; color: Color }[] = [
  { name: 'dust', fx: 'dust', color: '#d8b483' },
  { name: 'stars', fx: 'sparks', color: '#ffd23f' },
  { name: 'hearts', fx: 'hearts', color: '#ff5d8f' },
  { name: 'confetti', fx: 'confetti', color: '#ffffff' },
  { name: 'blue sparks', fx: 'sparks', color: '#5fe0ff' },
];
const HATS = ['helmet', 'cowboy', 'crown', 'tophat', 'viking', 'propeller', 'party', 'flower'] as const;
/** stumble: the seconds that it costs. exact: how fast one may still go up or down in a perfect jump. */
const NATURES = [
  { name: 'Speedy: always a little faster', speed: 1.02, stumble: 1.3, exact: 3 },
  { name: 'Springy: perfect jumps are easier', speed: 1, stumble: 0.9, exact: 4.4 },
  { name: 'Sturdy: a stumble costs little', speed: 1, stumble: 0.4, exact: 3 },
];
const STABLE = { coat: COATS, mane: MANES, extra: EXTRAS, trail: TRAILS, hat: HATS, nature: NATURES };
type Choice = keyof typeof STABLE;
const CHOICES = Object.keys(STABLE) as Choice[];
/** What stands in the stable, from the left to the right. The way out is in the middle. */
const STANDS: { k: Choice; label: string; show: ThingOptions; to?: number }[] = [
  { k: 'coat', label: 'Coat', show: { model: 'paintbucket', size: [1, 1, 1], color: '#a9673c', color2: '#ffffff' } },
  { k: 'mane', label: 'Mane', show: { model: 'broom', size: [0.6, 1.8, 0.4], color: '#a9673c', color2: '#ffd23f' } },
  { k: 'extra', label: 'Wings, horn and more', show: { model: 'balloon', size: [0.8, 2.1, 0.8], color: '#ff5d8f' } },
  { k: 'trail', label: 'Trail behind you', show: { model: 'star', size: [1.2, 1.2, 0.4], color: '#ffd23f' } },
  { k: 'hat', label: 'Hat', show: { model: 'crown', size: [1.2, 0.8, 1.2], color: '#ffd23f' } },
  { k: 'nature', to: 0, label: NATURES[0].name, show: { model: 'flag', size: [1, 2, 0.3], color: '#e4572e' } },
  { k: 'nature', to: 1, label: NATURES[1].name, show: { model: 'hedge', size: [2, 1, 0.8] } },
  { k: 'nature', to: 2, label: NATURES[2].name, show: { model: 'stones', size: [2, 1, 0.8] } },
];
/** The middle of its floor, far away from the road. */
const YARD: Pos = [0, 40, -190];

/** Seconds until the hot pumpkin pops. */
const FUSE = 9;
const POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
/** The kit lays the road in this colour, and each world gives it its own. */
const ROAD = '#d8b484';

interface Fence {
  i: number;
  kind: Kind;
  high: number;
  things: Thing[];
  /** Until then its rails lie on the ground. */
  down: number;
}
interface Rider {
  horse: Thing;
  mine: Record<Choice, number>;
  /** What the horse wears. */
  parts: Thing[];
  /** For bots in the stable: where they still want to go. */
  stand: Thing | null;
  carrots: number;
  /** Perfect jumps, one after the other. */
  row: number;
  /** The fence ahead, and how far it was a moment ago. */
  before: [Fence | null, number];
  /** For bots: so many seconds before a fence they jump. */
  leap: number | null;
}
interface State {
  fences: Fence[];
  hills: Thing[];
  /** When the stable closes. null: it is closed. */
  until: number | null;
  /** The hot pumpkin: who has it since when, and when it pops. */
  hot: { p: Player; thing: Thing; pass: number; bang: number } | null;
}
const data = (p: Player): Rider => p.data;
const nature = (p: Player) => NATURES[data(p).mine.nature];
const cup = race({
  tracks: TRACKS,
  world: DAY,
  laps: 2,
  wide: 8,
  road: ROAD,
  points: POINTS,
  line: { color: '#3f8f5a' },
  rounds: { count: 4, ready: 6, reason: 'All horses are back in the stable' },
});
/** The cup waits until everybody has left the stable. */
const afterStable: Kit = {
  ...cup,
  start(game) {
    const s: State = game.state;
    if (!game.settings.stable) return cup.start!(game);
    s.until = game.time + game.settings.stable;
    game.players.forEach((p, i) => {
      p.teleport(V.add(YARD, [(i - (game.players.length - 1) / 2) * 2.6, 0.1, 3.5]), 0);
      p.speed = 0.45;
      p.data.stand = pick(game.find('stand'));
    });
    game.banner('Dress up your horse', { sub: 'Then ride out through the gate', secs: 2.5 });
    const stop = game.every(0.25, () => {
      if (game.time < s.until! && game.players.some((p) => !p.isBot && !game.find('out')[0].covers(p))) return;
      stop();
      s.until = null;
      game.clear('stable', 'stand', 'out');
      cup.start!(game);
    });
  },
};

defineGame({
  name: 'Wild Saddles',
  author: 'Samira',
  about:
    'Dress up your horse, then race it through wild worlds: ice, the moon, a candy land and more. Each world has a rule of its own, and a jump that is highest right over the fence always makes you faster.',
  story: `
    You ride a horse that you have dressed up yourself, in a cup through wild worlds.
    Aim: most points after a few races. Each place gives points, and the last race counts double.

    1. In the stable one chooses coat, mane, hat, trail and more, and what the horse is good at. The game remembers it.
       When all people have ridden out through the gate, or the time is up, the cup begins.
    2. Fences stand where the road is straight. Who is highest right over one gets faster, and more so with several in a row.
       Who rides into one stumbles and is slow for a moment.
    3. Carrots lie along the road. One of them spurs the horse, and also ends a stumble.
    4. Each world has a rule of its own: points for perfect jumps in a row, tumbleweeds that roll over the road, ice,
       little weight and stars to catch, a hot pumpkin, or carrots everywhere that one can steal.
    5. The hot pumpkin makes its rider faster, until it pops. Ride close to somebody to pass it on.

    Tense: jump now, or a moment later? Keep the pumpkin a little longer?
    The end: when the first one is through, the others have some time left, and then the places count as they are.
    Who is behind rides a little faster, and who has the fewest points starts in front.
    Teams: the points count together, and nobody steals from their own team.
    Never: a rider who is out of the race. Who gets lost far from the road is put back on it. A short cut that counts.
  `,
  realm: 'plaza',
  rating: 'everyone',
  costume: 'racer',
  players: { min: 1, max: 8, fill: 6 },
  modes: ['alone', 'teams'],
  use: [afterStable],
  settings: {
    stable: { type: 'number', label: 'Seconds in the stable', default: 30, min: 0, max: 90, step: 5 },
    mixed: { type: 'boolean', label: 'Worlds in a surprise order', default: true },
  },
  controls: [
    { key: 'W A S D', label: 'Ride and steer' },
    { key: 'Space', label: 'Jump: be highest right over the fence' },
    { key: 'Click', label: 'Spur: costs a carrot' },
    { key: 'E', label: 'Dress up in the stable' },
  ],
  devices: { phone: 'good', tablet: 'good', laptop: 'good', gamepad: 'good' },
  tags: ['prototype', 'racing', 'horses', 'jumping'],

  setup(game) {
    if (game.settings.mixed) TRACKS.splice(0, TRACKS.length, ...shuffle(TRACKS));
    const hills = Array.from({ length: 20 }, (_, i) => {
      const w = rand(34, 60);
      return game.spawn({ shape: 'sphere', pos: V.circle(rand(112, 135), i, 20, -w * 0.22), size: [w, w * 0.6, w] });
    });
    game.state = { fences: [], hills, until: null, hot: null } satisfies State;
    this.models(game);
    if (game.settings.stable) this.stalls(game);
    for (const p of game.players) {
      p.data = { horse: p.mount('gallop', { model: 'horse' }), mine: {}, parts: [], stand: null, carrots: 1, row: 0, before: [null, 0], leap: null };
      this.bring(game, p);
    }
  },
  /** A yard with a stand for each choice. Everybody rides out through the gate between them. */
  stalls(game: Game) {
    const at = (x: number, y: number, z: number) => V.add(YARD, [x, y, z]);
    const add = (o: ThingOptions) => game.spawn({ tag: 'stable', solid: false, ...o });
    game.block(at(0, -0.5, 0), [36, 0.5, 26], '#c99a62', { pattern: 'planks', tag: 'stable' });
    add({ pos: at(0, 0, -12.8), size: [36, 4, 0.3], color: '#a8543c', pattern: 'planks' });
    // Nobody jumps out of it.
    for (const k of [-1, 1]) {
      add({ shape: 'none', solid: true, pos: at(k * 17.8, 0, 0), size: [0.3, 9, 26] });
      add({ shape: 'none', solid: true, pos: at(0, 0, k * 12.6), size: [36, 9, 0.3] });
    }
    STANDS.forEach(({ k, to, label, show }, i) => {
      const pos = V.from(YARD, 0, V.scale(V.dir((3.5 - i) * 19 + (i < 4 ? 10 : -10)), 11.5));
      const o = { use: to === undefined ? 'Another ' + k : label, reach: 3.6, tag: 'stand', data: { k, to } };
      const stand = add({ shape: 'cyl', pos, size: [2, 0.9, 2], color: to === undefined ? '#fff3e0' : '#ffd23f', ...o });
      add({ ...show, label, on: stand, pos: V.add(pos, [0, 0.9, 0]), turn: V.turn(pos, YARD) });
      if (i % 2) add({ model: 'lantern', pos: V.go(pos, YARD, -1.6), light: { color: '#ffcf8a', power: 7, range: 9 } });
    });
    add({ model: 'arch', pos: at(0, 0, -11.5), color: '#4ec96a', label: 'To the race' });
    add({ pos: at(0, 0, -10), size: [6, 0.08, 4], color: '#4ec96a', mat: 'glow', tag: 'out' });
  },
  models(game: Game) {
    const glow = { mat: 'glow' } as const;
    game.models(
      {
        hedge: [
          [8, 0.95, 1],
          box([0, 0.14, 0], [8, 0.28, 0.8], '#7a5236'),
          ...Array.from({ length: 11 }, (_, i) => ball([i * 0.72 - 3.6, 0.55, (i % 3) * 0.08 - 0.08], [1, 0.85, 0.95], i % 2 ? '#3f8f4f' : '#4ea35c')),
        ],
        stones: [
          [8, 1.05, 0.8],
          ...Array.from({ length: 21 }, (_, i) => {
            const y = Math.floor(i / 7);
            const at = [((i % 7) - 3) * 1.13 + (y % 2 ? 0.2 : -0.1), 0.18 + y * 0.33, 0];
            return rock(at, [1.1, 0.32, 0.75 - y * 0.08], ['#a7a3b3', '#8f8b9e', '#bcb8c6'][(i + y) % 3]);
          }),
        ],
        pumpkin: [
          [1.1, 1, 1.1],
          ball([0, 0.42, 0], [0.6, 0.84, 1], 'A'),
          ball([0.25, 0.42, 0], [0.6, 0.84, 1], 'A', { both: true }),
          cyl([0, 0.9, 0], [0.13, 0.2, 0.13], '#4e8a4a'),
          cone([0.2, 0.52, -0.48], [0.18, 0.18, 0.1], '#ffe27a', { ...glow, both: true }),
          box([0, 0.27, -0.48], [0.46, 0.09, 0.1], '#ffe27a', glow),
        ],
        lollipop: [
          [2, 4, 0.5],
          cyl([0, 1.2, 0], [0.18, 2.4, 0.18], '#ffffff'),
          ball([0, 3, 0], [2, 2, 0.45], 'A'),
          ball([0, 3, 0], [1.2, 1.2, 0.5], '#ffffff'),
          ball([0, 3, 0], [0.6, 0.6, 0.56], 'A'),
        ],
        snowman: [
          [1.2, 2.1, 1.2],
          ball([0, 0.5, 0], [1.2, 1.1, 1.2], '#ffffff'),
          ball([0, 1.2, 0], [0.85, 0.8, 0.85], '#ffffff'),
          ball([0, 1.75, 0], [0.6, 0.58, 0.6], '#ffffff'),
          cone([0, 1.74, -0.4], [0.12, 0.4, 0.12], '#ff8c2e', { turn: [-90, 0, 0] }),
          cyl([0, 1.44, 0], [0.62, 0.14, 0.62], 'A'),
        ],
        tumbleweed: [
          [1.3, 1.3, 1.3],
          ...[0, 1, 2, 3, 4, 5].map((i) => ring([0, 0.65, 0], [1.25, 0.25, 1.25], i % 2 ? '#9a6b3a' : '#7d5228', { turn: [i * 31, i * 57, i * 43] })),
        ],
        wing: [[1.3, 0.12, 0.9], ...[0, 1, 2, 3].map((i) => ball([0.15 * i - 0.2, 0.06, i * 0.2 - 0.3], [0.9, 0.1, 0.32], i % 2 ? '#dff1ff' : '#ffffff'))],
        crown: [[1, 0.6, 1], cyl([0, 0.15, 0], [1, 0.3, 1], 'A'), ...V.ring(0.4, 6, 0.4).map((at) => cone(at, [0.25, 0.4, 0.25], 'A'))],
        arch: [[7, 4.6, 0.4], cyl([3.2, 2, 0], [0.4, 4, 0.4], 'A', { both: true }), box([0, 4.2, 0], [7, 0.8, 0.4], 'A')],
        balloon: [[0.5, 2.1, 0.5], ball([0, 1.8, 0], [0.5, 0.6, 0.5], 'A'), cyl([0, 0.75, 0], [0.03, 1.5, 0.03], '#ffffff')],
      },
      { solid: null },
    );
  },

  // --- The stable ---
  /** The horse that somebody had last time. What makes no sense any more is chosen by chance. */
  bring(game: Game, p: Player) {
    const number = (k: Choice) => (STABLE[k][p.saved?.[k]] !== undefined ? Number(p.saved[k]) : randInt(0, STABLE[k].length - 1));
    p.data.mine = Object.fromEntries(CHOICES.map((k) => [k, number(k)]));
    this.dress(game, p);
  },
  onSwap(game, { player }) {
    if (!player.isBot) this.bring(game, player);
  },
  onDress(game, { player }) {
    this.dress(game, player);
  },
  dress(game: Game, p: Player) {
    const { horse, mine, parts } = data(p);
    const extra = EXTRAS[mine.extra];
    horse.color = COATS[mine.coat];
    horse.color2 = MANES[mine.mane];
    horse.style = { horn: extra === 'unicorn' ? 'gold' : 'none' };
    p.look = { ...p.look, hat: HATS[mine.hat] };
    for (const t of parts.splice(0)) t.remove();
    const wear = (at: Point, o: ThingOptions) => parts.push(game.spawn({ solid: false, pos: p.pos, ...o }).attach(p, at));
    if (extra === 'wings') for (const k of [-1, 1]) wear([k * 0.85, 1.3, 0.3], { model: 'wing', tilt: [0, 0, k * 24] });
    if (extra === 'flag') wear([0.55, 0.9, 0.9], { model: 'flag', size: [0.6, 1.5, 0.15], color: MANES[mine.mane] });
    if (extra === 'balloons')
      ['#ff5d8f', '#ffd23f', '#5fc8ff'].forEach((color, i) =>
        wear([(i - 1) * 0.5, 0.9 + (i % 2) * 0.2, 1], { model: 'balloon', size: [0.32, 1.2, 0.32], color }),
      );
  },
  onUse(game, { player: p, thing }) {
    const { k, to }: { k: Choice; to?: number } = thing.data;
    const { mine } = data(p);
    mine[k] = to ?? (mine[k] + 1) % STABLE[k].length;
    p.data.stand = null;
    this.dress(game, p);
    p.save({ ...mine });
    p.sound('pop');
    const { fx, color } = TRAILS[mine.trail];
    if (k === 'trail') game.fx(fx, V.add(p.pos, [0, 1, 1]), { color });
  },

  // --- The worlds ---
  onTrack(game, { track, road, round }) {
    const { race } = game;
    const s: State = game.state;
    const { rule }: Land = track;
    const n = road.length;
    const add = (o: ThingOptions) => game.spawn(o);
    game.music(track.music);
    for (const t of game.find('road')) if (t.color === ROAD) t.color = track.road;
    for (const h of s.hills) h.color = pick(track.hills);

    // Fences where the road goes straight on, never two in one jump.
    const kinds: Kind[] = shuffle(track.kinds);
    s.fences = [];
    for (let i = 5; i < n - 3; i++) {
      const bends = [-1, 0, 1].some((k) => Math.abs(race.bend(i + k)) > 18);
      if (bends || i - (s.fences.at(-1)?.i ?? -9) < (track.gap ?? 5)) continue;
      const kind = kinds[s.fences.length % kinds.length];
      const tall = kind === 'brook' ? 1 : (track.high ?? 1);
      s.fences.push({ i, kind, high: FENCES[kind] * tall, things: this.fence(game, kind, i, tall), down: 0 });
      if (rule === 'moon')
        add({
          model: 'star',
          pos: race.beside(i, pick([-1.5, 0, 1.5]), 3.7),
          size: [1.1, 1.1, 0.4],
          color: '#ffd23f',
          mat: 'glow',
          spin: 0.4,
          touch: true,
          tag: 'star',
        });
    }
    const free = (i: number) => s.fences.every((f) => Math.abs(f.i - i) >= 2);
    // Carrots in the curves, on the way that is a little longer.
    for (let i = 3; i < n; i += rule === 'feast' ? 2 : 7) {
      if (!free(i)) continue;
      for (const k of rule === 'feast' ? [-2.6, 2.6] : [race.bend(i) > 0 ? 2.6 : -2.6])
        add({
          shape: 'cone',
          pos: race.beside(i, k, 0.7),
          size: [0.34, 0.8, 0.34],
          tilt: [180, 0, 0],
          color: '#ff8c2e',
          bob: 0.12,
          spin: 0.4,
          touch: true,
          tag: 'carrot',
        });
    }
    if (rule === 'tumble')
      for (let i = 7; i < n - 2; i += 6) {
        const at = [i, i + 1, i + 2].find(free);
        if (at === undefined) continue;
        const ends = shuffle([race.beside(at, -5.5), race.beside(at, 5.5)]);
        add({ model: 'tumbleweed', pos: ends[0], spin: 0.9, bob: 0.15, touch: 0.05, tag: 'tumble', data: { ends } });
      }
    if (rule === 'ice')
      for (const f of [0.15, 0.35, 0.55, 0.8])
        add({
          shape: 'cyl',
          pos: race.beside(Math.round(f * n), rand(-1.5, 1.5), 0.04),
          size: [7, 0.05, 7],
          color: '#5fd0ff',
          mat: 'glow',
          touch: true,
          tag: 'ice',
        });
    if (rule === 'moon') {
      add({ shape: 'sphere', pos: [-70, 62, -150], size: [40, 40, 40], color: '#4b9be0', mat: 'glow' });
      add({ shape: 'ring', pos: [110, 60, -90], size: [40, 3, 40], tilt: [25, 0, 20], color: '#ffb3d1', mat: 'glow' });
      add({ shape: 'sphere', pos: [110, 52, -90], size: [22, 22, 22], color: '#ff8c5a', mat: 'glow' });
    }
    if (track.lamps)
      for (let i = 2; i < n; i += 7)
        add({
          model: 'lantern',
          pos: race.beside(i, i % 2 ? 5.4 : -5.4),
          size: [0.6, 0.9, 0.6],
          solid: false,
          light: { color: track.lamps, power: 12, range: 11 },
        });
    race.land(75, 7.5, (pos, off) => {
      const turn = rand(360);
      if (track.house && off > 16 && chance(0.1)) add({ model: 'house', pos, turn, size: [6, 5.5, 5], solid: true, ...track.house });
      else if (chance(0.55)) add({ turn, ...pick(track.tall), pos, solid: off > 9, color: pick(track.leaf) });
      else add({ turn, ...pick(track.small), pos, solid: false, color: pick(track.tint) });
    });
  },
  /** Builds one across the road, with a flag on each side. Returns what a horse can knock over. */
  fence(game: Game, kind: Kind, i: number, tall: number): Thing[] {
    const { race } = game;
    const track: Land = race.track;
    const turn = race.heading(i);
    const at = race.at(i);
    const add = (o: ThingOptions) => game.spawn({ turn, solid: false, ...o });
    for (const k of [-1, 1]) add({ model: 'flag', pos: race.beside(i, k * 5), color: k > 0 ? '#e4572e' : '#ffffff' });
    if (kind === 'hedge') add({ model: 'hedge', pos: at });
    if (kind === 'wall') add({ model: 'stones', pos: at, size: [8, 1.05 * tall, 0.8] });
    if (kind === 'row' && track.row) {
      const [w, h, d] = track.row.size;
      for (let k = -3; k <= 3; k++) add({ ...track.row, pos: race.beside(i, k * 1.18), size: [w, h * tall, d] });
    }
    if (kind === 'brook') {
      add({ pos: V.add(at, [0, 0.03, 0]), size: [9.4, 0.09, 3.2], color: track.brook, mat: 'glow' });
      for (const k of [-1, 1]) add({ pos: V.go(at, turn, k * 1.7), size: [9.4, 0.18, 0.3], color: '#a7a3b3' });
    }
    if (kind !== 'rails') return [];
    for (const k of [-1, 1]) add({ pos: race.beside(i, k * 4.1), size: [0.24, 1.3, 0.4], color: '#ffffff' });
    return [0.35, 0.75].map((y, k) => add({ pos: V.add(at, [0, y, 0]), size: [8.1, 0.2, 0.2], color: k ? '#e4572e' : '#ffffff' }));
  },

  onRound(game, { round }) {
    const { name, text, rule }: Land = game.race.track;
    for (const p of game.players) Object.assign(p.data, { carrots: rule === 'feast' ? 4 : 1, row: 0, before: [null, 0], leap: null });
    const last = round > 1 && round === game.rounds;
    game.inRound.after(2.2, () => game.banner(last ? 'Last world: double points' : name, { sub: text, color: '#ffd23f', secs: 1.6 }));
  },
  onRoundEnd(game, { round }) {
    game.state.hot?.thing.remove();
    game.state.hot = null;
    if (round > 1 && round === game.rounds) game.race.order(game).forEach((p, i) => (p.score += POINTS[i]));
  },
  onGo(game) {
    const { rule }: Land = game.race.track;
    if (rule === 'pumpkin') game.inRound.every(0.1, () => this.pumpkin(game));
    if (rule !== 'tumble') return;
    const roll = () => {
      for (const t of game.find('tumble')) t.moveTo(t.data.ends.reverse()[0], 2.8);
    };
    roll();
    game.inRound.every(3.2, roll);
  },

  // --- The hot pumpkin: fast for who has it, until it pops ---
  pumpkin(game: Game) {
    const s: State = game.state;
    const racing = game.race.order(game).filter((p) => !p.race.end);
    if (!s.hot) {
      if (racing.length < 2) return;
      const thing = game.spawn({ model: 'pumpkin', size: [0.9, 0.8, 0.9], color: '#ff8c2e', solid: false, light: { color: '#ff8c2e', power: 8, range: 7 } });
      s.hot = { p: racing[0], thing, pass: 0, bang: game.time + FUSE };
      return this.hand(game, racing[0]);
    }
    const { p, thing, pass, bang } = s.hot;
    const left = bang - game.time;
    thing.shake = left < 3 ? 0.8 : 0;
    if (left < 3 && p.ready('fuse', 0.5)) game.sound('tick', p);
    if (left > 0 && !p.race.end && racing.length > 1) {
      const next = game.time > pass && racing.find((o) => o !== p && o.distance(p) < 3.2);
      if (!next) return;
      game.feed(p.name + ' gave ' + next.name + ' the pumpkin');
      return this.hand(game, next);
    }
    thing.remove();
    s.hot = null;
    if (left > 0) return;
    game.fx('explosion', V.add(p.pos, [0, 2.5, 0]), { color: '#ff8c2e', sound: 'explosion', volume: 0.6 });
    game.feed('The pumpkin popped on ' + p.name);
    this.stumble(p, 'Splat! Pass it on sooner', 0.8);
  },
  hand(game: Game, p: Player) {
    const { hot }: State = game.state;
    if (!hot) return;
    hot.p = p;
    hot.pass = game.time + 1.3;
    hot.thing.attach(p, [0, 3.2, 0]);
    game.sound('whoosh', p);
    p.tip('You have the hot pumpkin! Ride close to somebody');
  },

  // --- Riding ---
  onDrive(game, { player: p }) {
    const d = data(p);
    const { rule }: Land = game.race.track;
    // The next fence, and how far it is along the road. Behind it, one is over it or through it.
    const [f, far] = this.next(game, p);
    const [old, was] = d.before;
    if (f && old === f && was > 0 && far <= 0) this.over(game, p, f);
    d.before = [f, far];
    if (p.isBot && f && p.onGround) {
      // Seconds from the ground to the top of a jump.
      const rise = MOVE.jump / (rule === 'moon' ? 9.5 : MOVE.gravity);
      d.leap ??= rise * (chance(p.race.skill - 0.08) ? rand(0.5, 1.5) : rand(0.05, 0.25));
      if (far > 0 && far < p.pace * d.leap) {
        p.press('jump');
        d.leap = null;
      }
    }
    if (rule === 'ice') p.grip = p.wait('ice') ? 0.2 : 0.5;
    const boost = p.wait('slow') ? 0.45 : p.wait('fast') ? 1.36 : 1 + d.row * 0.03 + (game.state.hot?.p === p ? 0.16 : 0);
    p.speed = p.race.help * nature(p).speed * boost * (p.race.out ? 0.6 : 1);
    if (!p.wait('fast') || !p.ready('trail', 0.2)) return;
    const { fx, color } = TRAILS[d.mine.trail];
    game.fx(fx, V.go(p, p.turn, -1.2), { color, size: 0.8 });
  },
  /** The nearest fence, and the metres to it: less than 0 behind it. */
  next(game: Game, p: Player): Rider['before'] {
    const { race } = game;
    const n = race.road.length;
    const here = ((p.race.at % n) + n) % n;
    const f: Fence | undefined = game.state.fences.find((x: Fence) => Math.abs(x.i - here - 2) <= 3);
    return f ? [f, V.dot(V.sub(race.at(f.i), p.pos), V.dir(race.heading(f.i)))] : [null, 0];
  },
  over(game: Game, p: Player, f: Fence) {
    const d = data(p);
    if (f.down > game.time) return;
    // Around it is no jump, and no fall.
    if (p.race.out) return void (d.row = 0);
    if (p.pos[1] < f.high * 0.72) return this.crash(game, p, f);
    // Near the top it goes neither up nor down.
    if (Math.abs(p.vel[1]) > nature(p).exact) return p.sound('ding', { volume: 0.5 });
    d.row++;
    p.effect('fast', 0.7 + Math.min(6, d.row) * 0.1);
    game.fx('sparks', p, { color: '#ffd23f' });
    p.sound('powerup');
    if (game.race.track.rule === 'show' && d.row % 3 === 0) {
      p.gain(1, 'for three perfect jumps');
      game.fx('confetti', p);
    } else p.tip(d.row > 1 ? 'Perfect, ' + d.row + ' in a row!' : 'Perfect!');
    if (d.row === 6) d.row = 3;
  },
  stumble(p: Player, text: string, more = 0) {
    data(p).row = 0;
    p.effect('slow', nature(p).stumble + more);
    p.effect('fast', 0);
    p.tip(text);
  },
  crash(game: Game, p: Player, f: Fence) {
    const wet = f.kind === 'brook';
    this.stumble(p, wet ? 'Splash! Jump right before it' : 'Ouch! Jump right before it');
    game.fx(wet ? 'splash' : 'dust', p, { color: wet ? game.race.track.brook : '#ffffff', size: 1.4, sound: wet ? 'splash' : 'neigh', volume: 0.7 });
    if (!f.things.length) return;
    // The rails lie on the ground for a while.
    f.down = game.time + 3;
    f.things.forEach((t, k) => {
      const up = t.pos;
      t.moveTo(V.at(V.go(up, game.race.heading(f.i), 0.5 + k * 0.6), 0.06), 0.25);
      game.inRound.after(2.6, () => t.moveTo(up, 0.3));
    });
  },

  onTouch(game, { player: p, thing: t }) {
    if (!game.live || t.hidden) return false;
    const d = data(p);
    if (t.tag === 'ice') p.effect('ice', 0.8);
    if (t.tag === 'tumble' && p.ready('tumble', 2)) {
      this.stumble(p, 'A tumbleweed! Jump over it');
      game.fx('dust', p, { color: '#9a6b3a', size: 1.5, sound: 'crack' });
    }
    if (t.tag === 'star') {
      p.effect('fast', 1.3);
      p.sound('powerup');
      game.fx('sparks', t, { color: '#ffd23f' });
      t.during(2, { hidden: true });
    }
    if (t.tag !== 'carrot') return;
    if (d.carrots >= (game.race.track.rule === 'feast' ? 8 : 3)) return false;
    d.carrots++;
    p.sound('coin');
    t.during(6, { hidden: true });
  },
  onBump(game, { player: p, other, force }) {
    if (!game.live) return;
    if (force > 5 && p.ready('bump', 1)) game.sound('neigh', other, { volume: 0.4 });
    if (game.race.track.rule !== 'feast' || !p.wait('fast') || p.mate(other) || !other.data.carrots || !p.ready('steal', 1.5)) return;
    other.data.carrots--;
    p.data.carrots++;
    p.sound('coin');
    game.feed(p.name + ' stole a carrot from ' + other.name);
  },
  onAction(game, { player: p, action }) {
    const d = data(p);
    if (action !== 'primary' || !game.live || p.race.end || !d.carrots || !p.ready('spur', 1)) return;
    d.carrots--;
    p.effect('slow', 0);
    p.effect('fast', 1.6);
    game.sound('neigh', p, { volume: 0.5 });
  },

  hud(game, p) {
    const d = data(p);
    const { until, hot }: State = game.state;
    if (until !== null)
      return {
        objective: 'Dress up your horse, then ride through the green gate',
        lines: [Math.max(0, Math.ceil(until - game.time)) + ' s left', nature(p).name],
        draw: [],
      };
    return {
      slots: [{ key: 'Click', label: 'Carrots', color: '#ff8c2e', count: d.carrots, active: d.carrots > 0 }],
      lines: [game.race.track.text, ...(d.row > 1 ? [d.row + ' perfect jumps in a row'] : [])],
      bars: hot?.p === p ? [{ label: 'Hot pumpkin', value: Math.max(0, hot.bang - game.time), max: FUSE, color: '#ff8c2e' }] : [],
    };
  },

  bot(game, bot) {
    const { race } = game;
    const { stand } = data(bot);
    if (game.state.until !== null) return stand ? bot.useThing(stand) : bot.goTo(game.find('out')[0], { near: 4 });
    if (!game.live) return;
    if (game.find('tumble').some((t) => bot.distance(t) < 5.5) && bot.ready('dodge', 1.2) && chance(0.7)) bot.press('jump');
    // Who has the pumpkin rides at somebody who is near and not behind.
    const prey = game.state.hot?.p === bot && bot.foes().find((o) => !o.race.end && bot.distance(o) < 14 && o.race.at >= bot.race.at);
    if (!race.follow(bot, prey ? prey.pos : undefined)) return;
    const spurs = chance(race.track.rule === 'feast' ? 0.12 : 0.05) && Math.abs(race.bend(bot.race.at + 3)) < 8;
    if (bot.data.carrots && spurs) bot.press('primary');
  },
});
