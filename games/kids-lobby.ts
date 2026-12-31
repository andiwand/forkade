// The lobby for children: a playground where everything can be seen from the hill at the start. Whoever can't read finds
// their way too: one walks onto things, and they begin by themselves.
const RAINBOW = ['#ef5f5f', '#ff9a4d', '#ffd23f', '#7fcf6a', '#4fc3c9', '#5a9bf0', '#8f7bea', '#f58ac6'];
const [RED, ORANGE, YELLOW, GREEN, , BLUE, PURPLE, PINK] = RAINBOW;
const [CREAM, WOOD, SAND, PATH, WATER, LEAF, LEAF2, SOFT] = ['#fff3e0', '#a9764b', '#f0d9a0', '#e6cfa2', '#6cc6ea', '#57a35c', '#66b468', '#5fa596'];
/** Places from a plain list of numbers, x and z of one after the other. */
const spots = (list) => list.flatMap((x, i) => (i % 2 ? [] : [[x, 0, list[i + 1]]]));
/** Everybody starts on a hill, and looks to -z from there. */
const START = [0, 0, 20];
const [XYLO, SANDPIT, SEESAWS, SWINGS, CASTLE, MAZE] = spots([0, 11.2, -12.5, 9.6, -22, 9.4, -9.2, -2.4, -14.4, -14, -27.7, -16.2]);
const [TRAMPOLINE, FIELD, PONIES, ZOO, POND, COURSE] = spots([8.6, -4, 27, -1.9, 10.6, 8, 20.6, 12, 23.4, 13.8, 14.4, -13]);
/** The middle of the way in to the sheep. */
const GATE = ZOO[0] - 2.4;
/** The bed of the slide, from the tower down, in a curve: x and z, and how high. */
const TOWER = [-23, 3, -3];
const HIGH = [3, 2.75, 2.3, 1.8, 1.28, 0.8, 0.42, 0.3];
const CHUTE = spots([-24, -3, -25.6, -3, -27.6, -2.6, -29.1, -1, -29.1, 0.9, -27.6, 2.2, -25.6, 2.5, -24, 2.5]).map((p, i) => V.add(p, [0, HIGH[i], 0]));
const BED = Array.from({ length: 57 }, (_, i) => V.curve(CHUTE, Math.min(i / 8, 6.999), false));
/** A place on it, also between two of its points. */
const bed = (u) => {
  const i = clamp(Math.floor(u), 0, BED.length - 2);
  return V.lerp(BED[i], BED[i + 1], clamp(u - i, 0, 1));
};
/** The walls of the maze in cells, from corner to corner. One comes in from below. */
const CELL = 2.6;
const WALLS = '0050 0004 5054 0424 3454 1121 3141 1113 4143 1323 3343 2232'.split(' ').map((w) => [...w].map(Number));
/** The course goes over the water from one of these to the next: how wide each is. On the square ones one goes on after a fall. */
const POOL = { at: [22.9, 0, -15.8], size: [14.6, 9.4] };
const WIDE = [2.4, 1.4, 1.4, 1.4, 1.4, 2, 1.9, 2, 1.9, 1.4, 2.4];
const SQUARE = [0, 5, 7, 8, 10];
const STONES = spots([0, 0, 2.5, 0.4, 4.3, -0.5, 6.1, 0.4, 7.9, -0.5, 10.1, 0, 13.9, 0, 13.9, -5.6, 5, -5.6, 2.5, -5.6, 0, -5.6]).map((p) => V.add(COURSE, p));
/** What stands over the door of a game, so that one sees what is behind it. The first four that are here get a door. */
const DOORS = 'neigh-more-grey unicorn, growl-up trex, dust-devils kart, counting-sheep sheep, giddy-up horse, snow-paws husky, hands-off-the-cake cake'
  .split(', ')
  .map((s) => s.split(' '));
/** Parts of a model. */
const { box, cyl, ball, cone } = PART;
const [LIES, BOTH] = [{ turn: [0, 0, 90] }, { both: true }];
/** Notes of the bars, and a tune that one can walk. */
const NOTES = [262, 294, 330, 349, 392, 440, 494, 523];
const TUNE = [0, 1, 2, 0, 2, 3, 4, 2, 3, 4, 5, 6, 7];
/** The way of the ducks, through the pond and around on the grass. */
const DUCKWAY = spots([-1.6, 0.9, 0.3, 1.2, 1.5, 0, 0.6, -1.3, -1.6, -2.4, -3.3, -2, -4, 0, -3.2, 1.4]).map((p) => V.add(POND, p));

const free = (p: Player) => !p.ride && !p.data.seat && !p.data.slides;
/** How far one leans who looks from a to b. */
const steep = (a, b) => Math.atan2(b[1] - a[1], V.flat(a, b)) * 57.3;
/** The turn nearest to another one that looks the same way. */
const near = (from, to) => from + V.bend(from, to);

defineGame({
  name: 'Playground',
  about: 'A sunny playground for children. Slide, swing, ride a pony, or go through a door to play.',
  lobby: true,
  rating: 'everyone',
  story: `
    You are a child on a sunny playground, and from the hill at the start one sees what there is.
    Aim: none. One plays with what is there, or goes through a door into a game.

    1. Most things begin by themselves when one walks onto them, so that children who can't read yet find their way too.
    2. To move: swings, seesaws, a slide with a mat, a jumping castle, and a trampoline that throws one higher each time.
    3. To make: a sandpit where heaps grow into castles, and a xylophone where a star shows the next note of a tune.
    4. To play together: a small football field, and a maze with a bell that counts down for hide and seek.
    5. To be brave: a course over the water, with the best time of the day on a cup.
    6. Animals: ponies to ride, sheep, a dog and a cat to pet, and ducks that wait for whoever stands in their way.
    7. A few doors with a figure over each show what is behind them, and the one with the star leads to all games.
       At a mirror one dresses up, and at a small house one chooses a pet.

    Good when: a child of six finds something to do at once, alone or with others, and nobody has to explain it.
    Never: an end, or a winner. A seat that one can't leave: whoever wants to walk gets up.
    A fall on the course that costs more than a few steps: one goes on from the last big stone.
    A jump out of the castle over its walls.
  `,
  realm: 'plaza',
  music: { style: 'sunny', energy: 0.35 },
  players: { min: 1, max: 32, fill: 0 },
  duration: 0,
  use: [
    lobby(),
    bounds({ size: [70, 51], at: [-1, 0, 1.5] }),
    football({ at: FIELD, size: [8.4, 12.2], ball: { size: [1, 1, 1], color: '#fff3e0', color2: BLUE } }),
    horses({ speed: 1.5, back: 30, tip: null }),
    pets({ at: [0, 0, 3], radius: 9 }),
  ],
  controls: [
    { key: 'Space', label: 'Jump' },
    { key: 'E', label: 'Doors, ponies, pets' },
    { key: 'F G H J', label: 'Bow, wave, laugh, dance' },
  ],

  setup(game) {
    game.world({ ground: { color: '#8fcb72', pattern: 'grass' }, air: 'none', move: { speed: 4.6, sprint: 6.4 }, fog: { near: 90, far: 220 } });
    game.state = { sits: [], swings: [], seesaws: [], riders: [], best: null };
    const hill = [GREEN, YELLOW, ORANGE, RED];
    hill.forEach((color, i) => game.spawn({ shape: 'cyl', pos: START, size: [11 - i * 1.6, 0.3 * (i + 1), 11 - i * 1.6], color, solid: true }));
    game.spawnPoints = Array.from({ length: 10 }, (_, i) => [...V.add(START, V.circle(1.9, i, 10, 1.25)), 0]);
    this.paths(game);
    this.looks(game);
    this.xylophone(game);
    this.sandpit(game);
    this.swings(game);
    this.seesaws(game);
    this.slide(game);
    this.castle(game);
    this.maze(game);
    this.trampoline(game);
    this.zoo(game);
    this.course(game);
    this.around(game);
  },

  paths(game: Game) {
    const path = (...list) => game.path(spots(list), { color: PATH });
    const floor = (pos, size, color, shape: ThingOptions['shape'] = 'cyl') =>
      game.spawn({ shape, pos: V.add(pos, [0, 0.014, 0]), size: [size[0], 0.04, size[1]], color });
    path(0, 15, 0, -13);
    // To the left: the sandpit, the swings, the slide and the seesaws, and behind them the castle and the maze.
    path(0, 5, SEESAWS[0], 5, SEESAWS[0], 8);
    path(SANDPIT[0], 5, SANDPIT[0], 6.6);
    path(SWINGS[0], 5, SWINGS[0], -0.1);
    path(CASTLE[0], 5, CASTLE[0], -9.6);
    path(CASTLE[0], TOWER[2], -17, TOWER[2]);
    path(CASTLE[0], -7.2, MAZE[0], -7.2, MAZE[0], -11.2);
    // To the right: the ponies, the trampoline, the animals, the course and the field.
    path(0, 2.6, 22.6, 2.6);
    path(PONIES[0], 2.6, PONIES[0], 6.9);
    path(TRAMPOLINE[0], 2.6, TRAMPOLINE[0], -2);
    path(GATE, 2.6, GATE, 8);
    path(COURSE[0], 2.6, COURSE[0], -12);
    // From the hill to the mirror and to the kennel, past the xylophone.
    for (const k of [-1, 1]) path(START[0], START[2], k * 5.1, 13.6);
    floor([0, 0, 3.2], [9, 9], PATH);
    floor([0, 0, -15], [18.4, 8], PATH);
    // Soft ground where one swings.
    floor(V.add(SWINGS, [0, 0.02, 0]), [7.6, 4.6], SOFT, 'box');
    floor(V.add(SEESAWS, [0, 0.02, 1.2]), [7.6, 5.2], SOFT, 'box');
  },

  /** A mirror for the own look, and a small house where one gets a pet. */
  looks(game: Game) {
    const [turn, pos] = [135, [5.8, 0, 13]];
    game.spawn({
      model: 'mirror',
      pos: [-5.8, 0, 13],
      turn: 180 + 45,
      size: [2, 2.6, 0.35],
      color: YELLOW,
      use: 'Dress up',
      reach: 2.8,
      data: { open: 'wardrobe' },
    });
    game.model('kennel', {
      solid: 'box',
      size: [2, 2.2, 1.9],
      parts: [
        box([0, 0.65, 0], [1.7, 1.3, 1.7], 'A'),
        box([0, 1.2, 0], [1.13, 1.13, 1.6], 'A', { turn: [0, 0, 45] }),
        box([0.52, 1.6, 0], [1.4, 0.14, 1.9], 'B', { turn: [0, 0, -45], ...BOTH }),
        cyl([0, 0.75, -0.82], [0.9, 0.12, 0.9], '#5b4038', { turn: [90, 0, 0] }),
        box([0, 0.38, -0.82], [0.9, 0.75, 0.12], '#5b4038'),
      ],
    });
    game.spawn({ model: 'kennel', pos, turn, color: CREAM, color2: RED, use: 'Choose a pet', reach: 2.8, data: { open: 'pet' } });
    game.spawn({ model: 'heart', pos: V.add(pos, [0, 2.4, 0]), size: [0.9, 0.8, 0.35], turn, color: PINK, bob: 0.1 });
  },

  /** Somebody comes near or onto something that is not solid itself, or can't be reached because it is. */
  zone: (game: Game, pos, size, tag, data = {}) => game.spawn({ shape: 'none', pos, size, touch: true, tag, data }),

  // --- The xylophone: a star shows which bar comes next in the tune ---

  xylophone(game: Game) {
    for (const k of [-1, 1]) game.spawn({ pos: V.add(XYLO, [k * 1, 0, 2.6 - 7 * 0.375]), turn: k * 3.5, size: [0.22, 0.1, 6.6], color: WOOD });
    game.state.bars = NOTES.map((note, i) => {
      const pos = V.add(XYLO, [0, 0.1, 2.6 - i * 0.75]);
      this.zone(game, pos, [3.6 - i * 0.2, 0.4, 0.04], 'bar', { i });
      return game.spawn({ pos, size: [3.6 - i * 0.2, 0.07, 0.6], color: RAINBOW[i] });
    });
    game.state.star = game.spawn({ model: 'star', pos: V.add(game.state.bars[0].pos, [0, 1, 0]), color: YELLOW, mat: 'glow', bob: 0.12, spin: 0.3 });
    game.state.note = 0;
  },
  play(game: Game, i) {
    const s = game.state;
    const bar = s.bars[i];
    game.synth([{ from: NOTES[i] * 2, secs: 0.7, volume: 0.5 }], bar);
    bar.during(0.3, { mat: 'glow' });
    if (TUNE[s.note] !== i) return;
    game.fx('sparks', V.add(bar.pos, [0, 1, 0]), { color: YELLOW });
    s.note = (s.note + 1) % TUNE.length;
    if (!s.note) game.fx('confetti', bar, { sound: 'fanfare' });
    s.star.moveTo(V.add(s.bars[TUNE[s.note]].pos, [0, 1, 0]), 0.2);
  },

  // --- The sandpit: whoever comes to a heap builds on it ---

  sandpit(game: Game) {
    game.spawn({ shape: 'cyl', pos: SANDPIT, size: [6.2, 0.12, 6.2], color: SAND, solid: true });
    V.ring(3.15, 16).forEach((p, i) => {
      const pos = V.add(SANDPIT, p);
      game.block(pos, [1.3, 0.3, 0.34], RAINBOW[i % 8], { turn: V.turn(pos, SANDPIT) });
    });
    const [light, dark] = ['#ecd08c', '#dcb96e'];
    const tower = (x, z, w, h) => [cyl([x, 0.3 + h / 2, z], [w, h, w], light), cone([x, 0.3 + h + w * 0.45, z], [w * 1.15, w * 0.9, w * 1.15], dark)];
    const parts = [
      ball([0, 0.1, 0], [1.2, 0.6, 1.2], dark),
      cyl([0, 0.3, 0], [0.95, 0.36, 0.95], light),
      ...V.ring(0.5, 4, 0, 0.5).flatMap(([x, , z]) => tower(x, z, 0.28, 0.4)),
      ...tower(0, 0, 0.42, 0.75),
      cyl([0, 1.6, 0], [0.03, 0.5, 0.03], WOOD),
      box([0.16, 1.74, 0], [0.3, 0.2, 0.03], RED),
    ];
    // Another part of the same castle with each step.
    [1, 2, 10, 12, 14].forEach((n, i) => game.model('sand' + i, { parts: parts.slice(0, n), size: [1.1, 1.85, 1.1], solid: 'cyl' }));
    V.ring(1.75, 5, 0.12, 0.25).forEach((p, i) => {
      const pos = V.add(SANDPIT, p);
      const heap = game.spawn({ model: 'sand' + (i % 3), pos, turn: i * 40 });
      this.zone(game, pos, [1.7, 1, 1.7], 'heap', { heap, step: i % 3 });
    });
  },
  dig(game: Game, p: Player, { data }) {
    data.step = (data.step + 1) % 5;
    data.heap.model = 'sand' + data.step;
    p.emote('hammer', 0.7);
    game.fx('dust', data.heap, { color: SAND, sound: data.step ? 'pop' : 'squish' });
    if (data.step === 4) game.fx('confetti', data.heap, { sound: 'ding' });
  },

  // --- Seats: one walks up to them and sits, and walks on to get off ---

  /** thing moves and carries who sits on it. zone: where one has to go. out: where one stands afterwards. */
  seat(game: Game, thing, turn, zone, out) {
    const seat = { thing, turn, out, by: null };
    this.zone(game, zone, [1, 1.2, 0.9], 'seat', { seat });
    game.state.sits.push(seat);
    return seat;
  },
  sit(game: Game, p: Player, seat) {
    if (seat.by || !free(p) || p.wait('sat')) return false;
    Object.assign(seat, { by: p, since: game.time, still: false });
    p.data.seat = seat;
    p.frozen = true;
    p.teleport(V.add(seat.thing.pos, [0, seat.thing.size[1] + 0.02, 0]), seat.turn);
    p.emote('sit', 3600);
    game.sound('pop', p);
  },
  /** Up again as soon as they want to walk: but not with the push that has brought them here. */
  seats(game: Game) {
    for (const seat of game.state.sits) {
      const p = seat.by;
      if (!p) continue;
      const here = game.players.includes(p);
      const walks = here && (Math.hypot(p.input.x, p.input.z) > 0.3 || p.input.jump);
      if (!walks || game.time - seat.since > 2.5) seat.still = true;
      if (here && !(walks && seat.still)) continue;
      seat.by = null;
      if (here) this.getUp(p, seat.out, seat.turn);
    }
  },
  getUp(p: Player, pos, turn) {
    p.data.seat = p.data.slides = null;
    p.frozen = false;
    p.effect('sat', 0.8);
    p.teleport(pos, turn);
    p.emote('wave', 0.8);
  },

  swings(game: Game) {
    const [top, long] = [3.3, 2.7];
    const lean = Math.atan2(1.5, top) * 57.3;
    game.model('swings', {
      parts: [
        cyl([0, top, 0], [0.18, 6.6, 0.18], RED, LIES),
        ...[-1, 1].map((k) => cyl([3.2, top / 2, k * 0.75], [0.18, Math.hypot(top, 1.5), 0.18], BLUE, { turn: [-k * lean, 0, 0], ...BOTH })),
        box([3.2, 1.2, 0], [0.12, 0.12, 1.9], BLUE, BOTH),
      ],
    });
    game.model('ropes', { parts: [cyl([0.4, -long / 2, 0], [0.05, long, 0.05], '#7a6a5a', BOTH)], size: [1, long, 1] });
    game.spawn({ model: 'swings', pos: SWINGS, solid: false });
    for (const x of [-3.2, 3.2]) for (const z of [-1.4, 1.4]) game.spawn({ shape: 'none', pos: V.add(SWINGS, [x, 0, z]), size: [0.3, 2, 0.4], solid: true });
    [YELLOW, GREEN, PINK].forEach((color, i) => {
      const pivot = V.add(SWINGS, [(i - 1) * 2, top, 0]);
      const at = (deg) => V.add(pivot, [0, -Math.cos(deg / 57.3) * long, -Math.sin(deg / 57.3) * long]);
      const ropes = game.spawn({ model: 'ropes', pos: pivot, solid: false });
      const thing = game.spawn({ pos: at(0), size: [0.95, 0.1, 0.5], color, solid: true });
      const seat = this.seat(game, thing, 180, V.add(pivot, [0, -top, 0]), V.add(pivot, [0, 0.05 - top, 1.9]));
      game.state.swings.push({ seat, ropes, at, wide: 0, t: 0 });
    });
  },
  swing(o, dt: number) {
    if (!o.seat.by && !o.wide) return;
    // It goes on for a while, and stops in the middle.
    o.wide = clamp(o.wide + (o.seat.by ? 9 : -14) * dt, 0, 34);
    o.t = o.wide ? o.t + dt * 2 : 0;
    const deg = Math.sin(o.t) * o.wide;
    o.ropes.tilt = [deg, 0, 0];
    o.seat.thing.moveTo(o.at(deg), dt);
  },

  seesaws(game: Game) {
    const [high, long] = [0.8, 2.1];
    game.model('plank', { parts: [box([0, 0, 0], [5, 0.12, 0.5], 'A')], size: [5, 0.12, 0.5] });
    game.model('foot', { solid: 'box', size: [0.7, 0.75, 0.7], parts: [cone([0, 0.42, 0], [0.9, 0.84, 0.9], 'A')] });
    [0, 2.4].forEach((z, i) => {
      const [color, foot] = i ? [PINK, GREEN] : [YELLOW, BLUE];
      const mid = V.add(SEESAWS, [0, high, z]);
      game.spawn({ model: 'foot', pos: V.add(mid, [0, -high, 0]), color: foot });
      const plank = game.spawn({ model: 'plank', pos: mid, color, solid: false });
      const at = (k, deg) => V.add(mid, [Math.cos(deg / 57.3) * long * k, Math.sin(deg / 57.3) * long * k + 0.06, 0]);
      const seats = [-1, 1].map((k) => {
        const thing = game.spawn({ pos: at(k, 0), size: [0.6, 0.12, 0.6], color: foot, solid: true });
        game.spawn({ on: thing, shape: 'cyl', pos: V.add(at(k, 0), [-k * 0.42, 0, 0]), size: [0.07, 0.6, 0.07], color: CREAM });
        const end = V.add(mid, [k * long, -high, 0]);
        return this.seat(game, thing, k * 90, end, V.add(end, [k * 1.2, 0.05, 0]));
      });
      game.state.seesaws.push({ plank, at, seats, deg: 0, t: 0 });
    });
  },
  /** With one or with two, it goes up and down. Empty, one end comes to rest on the ground. */
  rock(o, dt: number) {
    const on = o.seats.some((s) => s.by);
    if (on) o.t += dt * 2.1;
    const to = on ? Math.sin(o.t) * 13 : 13;
    if (Math.abs(to - o.deg) < 0.02) return;
    o.deg += clamp(to - o.deg, -30 * dt, 30 * dt);
    o.plank.tilt = [0, 0, o.deg];
    o.seats.forEach((s, i) => {
      s.thing.moveTo(o.at(i ? 1 : -1, o.deg), dt);
      s.thing.tilt = [i ? -o.deg : o.deg, 0, 0];
    });
  },

  // --- The slide: whoever is on it gets a mat and goes down ---

  slide(game: Game) {
    const [x, high, z] = TOWER;
    game.block([x, high - 0.2, z], [2.6, 0.2, 2.6], YELLOW);
    for (const a of [-1.2, 1.2])
      for (const b of [-1.2, 1.2]) game.spawn({ shape: 'cyl', pos: [x + a, 0, z + b], size: [0.2, 6, 0.2], color: BLUE, solid: true });
    game.spawn({ shape: 'cone', pos: [x, 5.9, z], size: [4, 1.6, 4], color: RED });
    for (const b of [-1.2, 1.2]) game.fence([x - 1.2, high, z + b], [x + 1.2, high, z + b]);
    // The stairs come up from the path.
    const n = 8;
    for (let i = 0; i < n; i++) game.block([x + 1.3 + (n - i - 0.5) * 0.6, 0, z], [0.6, ((i + 1) * high) / (n + 1), 1.8], RAINBOW[i]);
    const low = [x + 1.3 + n * 0.6, 1.2, z];
    const up = [x + 1.2, high + 0.95, z];
    for (const b of [-0.95, 0.95]) {
      const [p, q] = [low, up].map((v) => V.add(v, [0, 0, b]));
      game.spawn({ pos: V.lerp(p, q, 0.5), turn: V.turn(p, q), size: [0.1, 0.1, V.dist(p, q)], tilt: [steep(p, q), 0, 0], color: CREAM });
      for (const k of [0.02, 0.5]) {
        const at = V.lerp(p, q, k);
        game.spawn({ shape: 'cyl', pos: V.at(at), size: [0.1, at[1], 0.1], color: CREAM });
      }
      game.spawn({ shape: 'none', pos: [(low[0] + up[0]) / 2, 0, z + b], size: [n * 0.6, high + 1, 0.1], solid: true });
    }
    game.model('chute', { size: [1.6, 0.5, 1], parts: [box([0, 0.06, 0], [1.4, 0.12, 1], 'A'), box([0.72, 0.24, 0], [0.16, 0.48, 1], 'A', BOTH)] });
    for (let i = 0; i < BED.length - 1; i++) {
      const [a, b, c] = [BED[i], BED[i + 1], BED[i + 2]];
      const mid = V.lerp(a, b, 0.5);
      const size = [1.6, 0.5, V.dist(a, b) * 1.7];
      game.spawn({ model: 'chute', pos: V.add(mid, [0, -0.12, 0]), turn: V.turn(a, b), tilt: [steep(a, b), 0, 0], size, color: ORANGE });
      if (i % 2) continue;
      // Its body is a little lower than the mats.
      const y = Math.max(0.05, b[1] - 0.1);
      const thick = Math.min(0.3, y);
      game.spawn({ shape: 'none', pos: V.at(b, y - thick), turn: V.turn(a, c), size: [1.5, thick, V.dist(a, c)], solid: true });
      if (i % 12 === 6) game.spawn({ shape: 'cyl', pos: V.at(mid), size: [0.18, mid[1] - 0.1, 0.18], color: BLUE, solid: mid[1] > 0.6 });
    }
    game.spawn({ shape: 'cyl', pos: [-22.9, 0, 2.5], size: [2.4, 0.06, 2.4], color: BLUE });
  },
  slides(game: Game, dt: number) {
    const s = game.state;
    for (const p of game.players) {
      if (!free(p) || p.pos[1] < 0.2 || V.flat(p, TOWER) > 9) continue;
      const i = BED.findIndex((b) => b[1] > 0.6 && V.flat(b, p) < 0.6 && Math.abs(p.pos[1] - b[1]) < 0.5);
      // Not into who has just begun.
      if (i < 0 || s.riders.some((r) => Math.abs(r.u - i) < 7)) continue;
      const mat = game.spawn({
        pos: V.add(BED[i], [0, 0.02, 0]),
        turn: V.turn(BED[i], BED[i + 1]),
        size: [1, 0.1, 1],
        color: pick([YELLOW, GREEN, BLUE, PURPLE]),
        solid: true,
      });
      p.data.slides = true;
      p.frozen = true;
      p.teleport(V.add(mat.pos, [0, 0.12, 0]), mat.turn);
      p.emote('sit', 60);
      game.sound('whoosh', p);
      s.riders.push({ p, mat, u: i, pace: 0, turn: mat.turn });
    }
    for (const r of s.riders) {
      r.pace = Math.min(5.5, r.pace + 2.6 * dt);
      const i = Math.min(BED.length - 2, Math.floor(r.u));
      r.u += (r.pace * dt) / V.dist(BED[i], BED[i + 1]);
      const end = r.u >= BED.length - 1.5;
      // It lies on the bed with both its ends, so it follows each bend smoothly.
      const [back, pos, front] = [-2, 0, 2].map((k) => bed(r.u + k));
      r.turn = near(r.turn, V.turn(back, front));
      r.mat.moveTo(V.at(pos, Math.max(pos[1], (back[1] + front[1]) / 2) + 0.02), dt, r.turn);
      r.mat.tilt = [steep(back, front), 0, 0];
      if (!end) continue;
      r.mat.remove();
      r.done = true;
      if (!game.players.includes(r.p)) continue;
      this.getUp(r.p, [-22.9, 0.1, 2.5], r.turn);
      game.fx('dust', r.p, { sound: 'pop' });
    }
    s.riders = s.riders.filter((r) => !r.done);
  },

  // --- The jumping castle and the trampoline: they throw everybody up again ---

  castle(game: Game) {
    const at = (x, y, z) => V.add(CASTLE, [x, y, z]);
    game.model('castle', {
      size: [9, 6, 9],
      parts: [
        ...Array.from({ length: 8 }, (_, i) => cyl([0, 0.18, i - 3.5], [1.04, 8, 0.5], i % 2 ? PINK : YELLOW, LIES)),
        box([0, 0.12, 0], [8.4, 0.24, 8.4], BLUE),
        // Fat tubes on three sides.
        ...[BLUE, PINK, YELLOW].flatMap((color, i) => {
          const [y, size] = [0.75 + i * 0.68, [0.8, 7.4, 0.8]];
          return [cyl([0, y, -4], size, color, LIES), cyl([0, y, 4], size, color, LIES), cyl([4, y, 0], size, color, { turn: [90, 0, 0] })];
        }),
        ...spots([-4, -4, -4, 4, 4, -4, 4, 4]).flatMap(([x, , z]) => [
          cyl([x, 1.8, z], [1.5, 3.6, 1.5], x === z ? BLUE : PINK),
          cyl([x, 3.5, z], [1.7, 0.4, 1.7], YELLOW),
          cone([x, 4.5, z], [1.7, 1.7, 1.7], RED),
          ball([x, 5.4, z], [0.34, 0.34, 0.34], YELLOW),
        ]),
        // An arch over the way in.
        ...Array.from({ length: 9 }, (_, i) => {
          const a = ((i - 4) * 20) / 57.3;
          return ball([-4, 2.6 + Math.cos(a) * 1.3, Math.sin(a) * 3.3], [0.9, 0.9, 1.25], i % 2 ? PINK : YELLOW);
        }),
      ],
    });
    const castle = game.spawn({ model: 'castle', pos: CASTLE, solid: false });
    const body = ([x, y, z]: Point, size: Point, solid: ThingOptions['solid'] = true) =>
      game.spawn({ on: castle, shape: 'none', pos: at(x, y, z), size, solid });
    body([0, 0, 0], [8.6, 0.42, 8.6]);
    // Nobody flies over the walls.
    for (const k of [-1, 1]) {
      body([0, 0, k * 4.1], [8.8, 7, 0.8]);
      body([-4, 0, k * 4], [1.4, 7, 1.4]);
    }
    body([4.1, 0, 0], [0.8, 7, 8.8]);
    body([-4.1, 0, 0], [0.4, 7, 7], 'things');
    // The way in looks to the path.
    castle.turn = 90;
    [RED, BLUE, GREEN].forEach((color, i) =>
      game.spawn({ model: 'ball', pos: at(i * 1.6 - 1.6, 1.5, i - 1), size: [0.9, 0.9, 0.9], loose: true, stay: 6, bounce: 0.9, color, color2: CREAM }),
    );
  },
  hop(game: Game) {
    for (const p of game.players) {
      const inside = Math.abs(p.pos[0] - CASTLE[0]) < 4 && Math.abs(p.pos[2] - CASTLE[2]) < 4 && p.pos[1] < 6;
      if (!inside || !p.onGround || !free(p) || !p.ready('hop', 0.2)) continue;
      p.push([0, p.input.jump ? 10.5 : 7, 0]);
      game.sound('jump', p, { volume: 0.4 });
    }
  },
  trampoline(game: Game) {
    game.spawn({ shape: 'cyl', pos: TRAMPOLINE, size: [5.4, 0.4, 5.4], color: PURPLE, solid: true });
    game.spawn({ shape: 'cyl', pos: V.add(TRAMPOLINE, [0, 0.4, 0]), size: [4.6, 0.05, 4.6], color: '#3f4560', touch: true, tag: 'trampoline' });
    game.spawn({ model: 'star', pos: V.add(TRAMPOLINE, [0, 0.44, 0.4]), size: [1.8, 1.8, 0.1], tilt: [-90, 0, 0], color: YELLOW });
  },
  /** Higher each time, and with a higher note. */
  bounce(game: Game, p: Player) {
    if (!free(p)) return false;
    const d = p.data;
    d.jumps = game.time - (d.jumped ?? -9) < 3 ? Math.min(7, d.jumps + 1) : 0;
    d.jumped = game.time;
    p.push([0, 7.5 + d.jumps * 0.45 - p.vel[1], 0]);
    game.synth([{ from: NOTES[d.jumps], to: NOTES[d.jumps] * 1.5, secs: 0.2, type: 'triangle', volume: 0.4 }], p);
    if (d.jumps === 7) game.fx('ring', p, { color: pick(RAINBOW), size: 2 });
  },

  // --- The maze, for hide and seek ---

  maze(game: Game) {
    const at = (x, z) => V.add(MAZE, [(x - 2.5) * CELL, 0, (z - 2) * CELL]);
    game.model('hedge', {
      size: [CELL, 1.9, 0.8],
      parts: [
        box([0, 0.75, 0], [CELL, 1.5, 0.6], 'A'),
        cyl([0, 1.5, 0], [0.6, CELL, 0.6], 'A', LIES),
        ...Array.from({ length: 12 }, (_, i) =>
          ball([((i % 6) - 2.5) * 0.45, 0.45 + ((i * 5) % 7) * 0.2, i < 6 ? 0.2 : -0.2], [0.75, 0.75, 0.5], i % 2 ? 'A' : 'B'),
        ),
        ...[0, 1, 2, 3].map((i) => ball([i * 0.6 - 0.9, 0.6 + (i % 3) * 0.4, i % 2 ? 0.46 : -0.46], [0.13, 0.13, 0.1], RAINBOW[i * 2 + 1])),
      ],
    });
    for (const [x, z, x2, z2] of WALLS) {
      const [n, along] = [Math.max(x2 - x, z2 - z), x2 > x];
      for (let i = 0; i < n; i++) {
        const pos = at(x + (along ? i + 0.5 : 0), z + (along ? 0 : i + 0.5));
        game.spawn({ model: 'hedge', pos, turn: along ? 0 : 90, color: LEAF, color2: LEAF2, solid: false });
      }
      const [a, b] = [at(x, z), at(x2, z2)];
      game.spawn({ shape: 'none', pos: V.lerp(a, b, 0.5), size: along ? [n * CELL + 0.7, 1.9, 0.7] : [0.7, 1.9, n * CELL + 0.7], solid: true });
      for (const pos of [a, b]) game.spawn({ shape: 'sphere', pos: V.add(pos, [0, -0.1, 0]), size: [1.1, 2.15, 1.1], color: LEAF });
    }
    // Whoever rings the bell seeks, and it counts for them.
    game.model('gong', {
      solid: 'box',
      size: [1.5, 2.2, 0.5],
      parts: [
        cyl([0.65, 1.1, 0], [0.16, 2.2, 0.16], RED, BOTH),
        box([0, 2.15, 0], [1.7, 0.16, 0.3], RED),
        cone([0, 1.6, 0], [0.8, 0.9, 0.8], YELLOW),
        cyl([0, 1.2, 0], [0.85, 0.12, 0.85], YELLOW),
        ball([0, 1.08, 0], [0.2, 0.2, 0.2], ORANGE),
      ],
    });
    game.state.bell = game.spawn({ model: 'gong', pos: V.add(MAZE, [-3, 0, 7]), turn: 180, use: 'Hide and seek', reach: 2.4, tag: 'bell' });
    const star = at(2.5, 1.5);
    game.spawn({ shape: 'cyl', pos: star, size: [0.9, 0.4, 0.9], color: YELLOW, solid: true });
    game.spawn({ model: 'star', pos: V.add(star, [0, 0.7, 0]), size: [0.9, 0.9, 0.22], color: YELLOW, mat: 'glow', spin: 0.2 });
    this.zone(game, star, [1.6, 1, 1.6], 'found');
  },
  count(game: Game, p: Player) {
    const s = game.state;
    if (s.counts) return;
    s.counts = true;
    game.sound('bell', s.bell);
    p.emote('cry', 10);
    for (let i = 0; i <= 10; i++)
      game.after(i, () => {
        s.counts = i < 10;
        for (const o of game.players) if (s.counts && V.flat(o, MAZE) < 14) o.banner(String(10 - i), { color: YELLOW, secs: 0.9 });
        game.sound(s.counts ? 'tick' : 'horn', s.bell);
        if (!s.counts) game.fx('confetti', s.bell);
      });
  },

  // --- Sheep, ducks and ponies ---

  zoo(game: Game) {
    const [x, , z] = ZOO;
    const [w, d] = [6.2, 5.2];
    const corner = (a, b) => [x + a * w, 0, z + b * d];
    game.fence([GATE - 1.2, 0, z - d], corner(-1, -1));
    game.fence(corner(-1, -1), corner(-1, 1));
    game.fence(corner(-1, 1), corner(1, 1));
    game.fence(corner(1, 1), corner(1, -1));
    game.fence(corner(1, -1), [GATE + 1.2, 0, z - d]);
    spots([-4.6, 2.4, -2.6, 2, -2.8, -1, -4.8, -0.8]).forEach((p, i) => {
      const look = { model: 'sheep', ...(i === 3 && { color: '#6b6270', color2: '#3a3340' }) };
      game.pets.add(V.add(ZOO, p), look, { at: [x - 3.6, 0, z + 0.6], radius: 2.2 });
    });
    game.spawn({ shape: 'cyl', pos: POND, size: [5, 0.035, 5], color: WATER });
    // No stones where the ducks go in and out.
    const way = Array.from({ length: 64 }, (_, i) => V.curve(DUCKWAY, i / 8));
    V.ring(2.55, 22, -0.08).forEach((p, i) => {
      if (way.some((w) => V.flat(w, V.add(POND, p)) < 0.6)) return;
      const size = V.scale([1.5, 1, 1.3], 0.38 + ((i * 7) % 5) * 0.05);
      game.spawn({ shape: 'sphere', pos: V.add(POND, p), size, turn: i * 50, color: ['#cfc8bd', '#bdb5a8', '#ddd6ca'][i % 3] });
    });
    game.model('mallard', {
      size: [0.5, 0.75, 0.9],
      parts: [
        ball([0, 0.3, 0.05], [0.44, 0.38, 0.74], 'A'),
        cone([0, 0.4, 0.42], [0.24, 0.32, 0.12], 'A', { turn: [60, 0, 0], limb: 'tail' }),
        ball([0.2, 0.34, 0.08], [0.12, 0.24, 0.5], 'B', BOTH),
        cyl([0, 0.48, -0.24], [0.15, 0.3, 0.15], 'A', { turn: [12, 0, 0] }),
        ball([0, 0.66, -0.27], [0.25, 0.24, 0.27], 'A'),
        ball([0, 0.63, -0.45], [0.14, 0.06, 0.2], ORANGE),
        ball([0.09, 0.7, -0.35], [0.045, 0.055, 0.045], '#2b2230', { both: true, limb: 'eye' }),
        cyl([0.1, 0.08, 0.05], [0.04, 0.16, 0.04], ORANGE, { both: true, limb: 'leg' }),
        box([0.1, 0.015, -0.01], [0.12, 0.03, 0.18], ORANGE, { both: true, limb: 'leg' }),
      ],
    });
    game.state.ducks = [0, 1, 2, 3, 4].map((i) => {
      const look = i ? { size: [0.3, 0.45, 0.54], color: '#ffe36b', color2: YELLOW } : { size: [0.55, 0.83, 1], color: '#ffffff', color2: '#e9e4da' };
      return game.spawn({ model: 'mallard', pos: V.curve(DUCKWAY, 8 - i * 0.5), ...look });
    });
    game.state.swim = 8;
    // Where the ponies wait, next to the path.
    const at = (a, b) => V.add(PONIES, [a, 0, b]);
    game.spawn({ pos: at(0, 0.6), size: [5.4, 0.05, 3.4], color: '#ecd58a' });
    game.fence(at(-2.7, 2.4), at(2.7, 2.4));
    game.horses.add(at(-1.3, 0.5), 0, { color: '#c98a4b', color2: CREAM, color3: RED });
    game.horses.add(at(1.3, 0.5), 0, { color: '#fbf6ff', color3: '#ffb3d1', style: { horn: 'gold', mane: 'rainbow' } });
    game.pets.add([3, 0.05, 6], { model: 'husky', color: '#5f6b7d', color2: '#f6f4ee' });
    game.pets.add([-3, 0.05, 6], { model: 'cat', color: '#e8893c', color2: '#fff3e0' });
  },
  /** One behind the other. They wait for whoever stands in their way. */
  ducks(game: Game, dt: number) {
    const s = game.state;
    const first = s.ducks[0];
    const ahead = V.go(first, first.turn, 0.6);
    if (game.players.some((p) => V.flat(p, ahead) < 0.9)) return;
    s.swim += dt * 0.3;
    s.ducks.forEach((t, i) => {
      const u = s.swim - (i ? 0.12 + i * 0.3 : 0);
      const [pos, to] = [V.curve(DUCKWAY, u), V.curve(DUCKWAY, u + 0.05)];
      const wet = V.flat(pos, POND) < 2.3;
      t.moveTo(V.at(pos, wet ? -0.1 * t.size[1] * 1.6 : 0), dt, near(t.turn, V.turn(pos, to)));
      t.tilt = [0, 0, wet ? 0 : Math.sin(game.time * 9 + i) * 6];
    });
    const quack: Tone = { from: 520, to: 380, secs: 0.13, type: 'sawtooth', volume: 0.12 };
    if (chance(dt * 0.12)) game.synth([quack, { ...quack, at: 0.22 }], first);
  },

  // --- The course over the water, with the best time of today ---

  course(game: Game) {
    const { at, size } = POOL;
    game.spawn({ pos: at, size: [size[0], 0.05, size[1]], color: WATER });
    for (const k of [-1, 1]) {
      game.block(V.add(at, [0, 0, (k * size[1]) / 2]), [size[0] + 0.4, 0.22, 0.4], CREAM);
      game.block(V.add(at, [(k * size[0]) / 2, 0, 0]), [0.4, 0.22, size[1]], CREAM);
    }
    STONES.forEach((pos, i) => {
      const [wide, square, last] = [WIDE[i], SQUARE.includes(i), i === STONES.length - 1];
      const color = last ? YELLOW : square ? GREEN : RAINBOW[(i * 3) % 8];
      game.spawn({ shape: square ? 'box' : 'cyl', pos, size: [wide, 0.42, wide], color, solid: true });
      if (!square) return;
      this.zone(game, V.add(pos, [0, 0.42, 0]), [wide - 0.5, 1, wide - 0.5], 'stone', { i, last });
      if (i && !last) game.spawn({ model: 'flag', pos: V.add(pos, [0.6, 0.42, -0.7]), size: [0.6, 1.5, 0.08], color: RED, solid: false });
    });
    // Two beams to walk on, and a raft that goes to and fro.
    game.block(V.add(COURSE, [12, 0.22, 0]), [2, 0.2, 0.7], ORANGE);
    game.block(V.add(COURSE, [13.9, 0.22, -2.8]), [0.7, 0.2, 3.8], ORANGE);
    game.state.raft = game.spawn({ pos: V.add(COURSE, [11.6, 0.2, -5.6]), size: [2, 0.22, 2], color: PINK, pattern: 'planks', solid: true });
    game.state.cup = game.spawn({ model: 'trophy', pos: V.add(COURSE, [0, 0.42, -6.3]), size: [0.8, 1.15, 0.6], turn: 180, color: YELLOW, solid: true });
  },
  /** On one of the big stones: the first starts the clock, the others are where one goes on. */
  stone(game: Game, p: Player, { i, last }) {
    const d = p.data;
    if (p.ride) return;
    if (!i) {
      d.run = { from: game.time, at: 0 };
      return p.sound('ding');
    }
    if (!d.run || i <= d.run.at) return;
    // Nobody leaves out one of them.
    if (SQUARE.some((k) => k > d.run.at && k < i)) return p.tip('One after the other!');
    d.run.at = i;
    p.sound('coin');
    if (!last) return;
    const secs = game.time - d.run.from;
    const day = Math.floor(Date.now() / 864e5);
    const s = game.state;
    d.run = null;
    p.emote('dance', 3);
    game.fx('confetti', p, { sound: 'fanfare' });
    const best = !s.best || s.best.day !== day || secs < s.best.secs;
    if (best) s.best = { secs, day };
    if (best) s.cup.label = secs.toFixed(1) + ' s  ' + p.name;
    p.banner(secs.toFixed(1) + ' s', { sub: best ? 'The best today!' : '', color: YELLOW, secs: 3 });
  },
  splash(game: Game) {
    for (const p of game.players) {
      const inside = Math.abs(p.pos[0] - POOL.at[0]) < POOL.size[0] / 2 - 0.2 && Math.abs(p.pos[2] - POOL.at[2]) < POOL.size[1] / 2 - 0.2;
      const { run } = p.data;
      // Nobody goes around on the grass.
      if (run && !inside && ((p.onGround && p.pos[1] < 0.1) || V.flat(p, POOL.at) > 13)) p.data.run = null;
      if (!inside || p.pos[1] > 0.1 || !p.ready('splash', 0.5)) continue;
      game.fx('splash', p, { sound: 'splash', volume: 0.6 });
      if (run) p.teleport(V.add(STONES[run.at], [0, 0.5, 0]));
    }
  },
  hud: (game, p) => (p.data.run ? { objective: Math.floor(game.time - p.data.run.from) + ' s' } : {}),

  // --- Doors, and what is around ---

  /** Only games that are made for children, each with what it is about over it. The one in the middle leads to all of them. */
  onGames(game, { games }) {
    const list: any[] = DOORS.flatMap(([id, model]) => {
      const g = games.find((o) => o.id === id);
      const look = model === 'unicorn' && { model: 'horse', color: '#fff6fb', color2: '#fffaf2', style: { horn: 'gold', mane: 'rainbow' } };
      return g ? [{ id, model, label: g.title, use: 'Play', look }] : [];
    }).slice(0, 4);
    list.splice(Math.ceil(list.length / 2), 0, { id: null, model: 'star', label: 'All games', use: 'All games', look: { color: YELLOW } });
    list.forEach(({ id, model, label, use, look }, i) => {
      const k = i - (list.length - 1) / 2;
      const door = { pos: [k * 3.8, 0.04, -17 + Math.abs(k) * 0.5], turn: 180 + k * 8, tag: 'door' };
      const data = id ? { open: 'game', id } : { open: 'games' };
      const color = id ? [RED, GREEN, ORANGE, BLUE, PINK][i] : PURPLE;
      game.spawn({ ...door, model: 'portal', size: [2.7, 3.4, 0.7], color, color2: YELLOW, solid: true, use, reach: 3, data });
      const sign = game.spawn({ ...door, model, ...look, pos: V.add(door.pos, [0, 3.5, 0]), turn: door.turn + (id ? 40 : 0), label, solid: false });
      sign.size = V.scale(sign.size, 1.7 / Math.max(...sign.size));
    });
  },

  around(game: Game) {
    const balls = Array.from({ length: 9 }, (_, i) => ball([(i - 4) * 0.58, 0.5 + (i % 2) * 0.08, 0], [0.85, 0.75, 0.85], i % 2 ? 'A' : 'B'));
    game.model('low', { size: [5, 0.9, 0.8], parts: [cyl([0, 0.45, 0], [0.85, 5, 0.75], 'A', LIES), ...balls] });
    // The hedge stands where the fence of the kit is.
    const low = { model: 'low', color: LEAF, color2: LEAF2 };
    for (let i = 0; i < 14; i++) for (const z of [-24.2, 27.2]) game.spawn({ ...low, pos: [i * 5 - 33.5, 0, z] });
    for (let i = 0; i < 10; i++) for (const x of [-36.2, 34.2]) game.spawn({ ...low, pos: [x, 0, i * 5.1 - 21.5], turn: 90 });
    const tree = (x, z, big) => {
      const model = chance(0.75) ? 'tree' : 'pine';
      const color = pick(['#6fbf6b', '#8ccf72', '#5aa978', '#f2b45f', '#f5a3b8'].slice(0, model === 'pine' ? 3 : 5));
      game.spawn({ model, pos: [x, 0, z], turn: rand(360), size: V.scale([2.6, 4.2, 2.6], big), color });
    };
    for (const [x, , z] of spots([-31, 20.5, -23, 22.5, -13, 22, 13, 22.5, 22, 21, 30, 18, 30.5, 10])) tree(x, z, 1.2);
    for (let i = 0; i < 40; i++) {
      const [x, , z] = V.circle(rand(1, 1.25), i + rand(-0.3, 0.3), 40);
      tree(x * 47 - 1, z * 38 + 1.5, rand(1.1, 1.7));
    }
    V.ring(110, 9, -9).forEach((pos, i) => {
      const w = rand(50, 75);
      game.spawn({ shape: 'sphere', pos, size: [w, rand(20, 30), w], color: ['#8fcf8a', '#a5d99a', '#9fcfc0'][i % 3] });
    });
    spots([-6, 8.5, 6, -9, -6, -9, -32, 8, -31, 14, 10, 18, -9, 18, -18, 18, 26.5, 21, 30, 6.2, 3.4, -5, -3.4, -5, 19, -5, -32.5, -5]).forEach((at, n) => {
      V.ring(0.7, 4).forEach((p, i) => game.spawn({ model: 'flower', pos: V.add(at, p), size: [0.5, 0.75, 0.5], color: RAINBOW[(i * 3 + n) % 8] }));
    });
  },

  onUse(game, { player, thing }) {
    if (thing.tag === 'bell') this.count(game, player);
  },
  onTouch(game, { player: p, thing: t }) {
    if (p.isNpc) return;
    if (t.tag === 'bar') this.play(game, t.data.i);
    if (t.tag === 'heap') this.dig(game, p, t);
    if (t.tag === 'seat') return this.sit(game, p, t.data.seat);
    if (t.tag === 'trampoline') return this.bounce(game, p);
    if (t.tag === 'stone') this.stone(game, p, t.data);
    if (t.tag === 'found') game.fx('confetti', t, { sound: 'fanfare' });
  },
  tick(game, dt) {
    const s = game.state;
    for (const o of s.swings) this.swing(o, dt);
    for (const o of s.seesaws) this.rock(o, dt);
    this.seats(game);
    this.slides(game, dt);
    this.hop(game);
    this.ducks(game, dt);
    this.splash(game);
    s.raft.moveTo(V.add(COURSE, [9.4 + Math.sin(game.time * 0.75) * 2.4, 0.2, -5.6]), dt);
  },
});
