// Loose Ends: small planes with long paper streamers over a bay. Cut off what the others pull behind them, and it is yours.
const { box, ball, cyl, cone, rock } = PART;

const START = 12;
const LEAST = 4;
const MOST = 60;
/** How near the propeller has to come to paper, and a plane to a balloon. */
const CUT = 2.1;
const POP = 2.9;
/** Between two places that are kept of the way of a plane. The streamer begins so far behind its middle. */
const STEP = 1.2;
const TAIL = 2.4;
const EDGE = 82;
const LID = 31;
const PAPER = ['#e4572e', '#2f7fd6', '#3f9f58', '#8a5cd6', '#e85d9c', '#f28a1f', '#17a2a6', '#7a4b32'];
const BALLOONS = ['#ff6b5e', '#ffd23f', '#5fc9e8', '#9be37a', '#ff9fd0'];
const GOLD = '#ffc82e';
// The rocks in the bay: x, z, width, height.
const ROCKS = [
  [-38, -14, 13, 19],
  [-31, -33, 9, 11],
  [-6, -44, 15, 24],
  [27, -35, 11, 15],
  [45, -10, 14, 21],
  [37, 20, 9, 12],
  [14, 43, 14, 17],
  [-20, 39, 10, 25],
  [-45, 20, 12, 13],
];
// Two arches to fly through: x, z and the turn.
const ARCHES = [
  [-20, 9, 35],
  [23, -8, -20],
];
// Each round has a light of its own.
const LIGHT = [
  {},
  {
    sky: { top: '#5b8fd0', bottom: '#ffe3c2', clouds: true },
    fog: { color: '#f7dcc4', near: 90, far: 250 },
    sun: { color: '#ffe0b0', intensity: 3, dir: [-0.6, 0.5, 0.4] },
    water: { color: '#2b9aa8' },
  },
  {
    sky: { top: '#4a3f8f', bottom: '#ffb27a', clouds: true },
    fog: { color: '#f2a07c', near: 90, far: 250 },
    sun: { color: '#ffd0a0', intensity: 2.8, dir: [-0.7, 0.4, -0.3] },
    ambient: { sky: '#ffe4dc', ground: '#7a78b0', intensity: 1.5 },
    water: { color: '#3a6f96' },
  },
];

defineGame({
  name: 'Loose Ends',
  about: 'Every plane pulls a long paper streamer. Cut the others off with your propeller, and what you cut is yours. The longest streamers win.',
  story: `
    You fly a small plane over a bay, and pull a long paper streamer behind you.
    Aim: have the longest streamer at the end of each round. All metres of all rounds count together.

    1. Everybody starts from a deck of their own at the edge of the bay, with a streamer of the same length.
    2. Whoever crosses behind another plane cuts its streamer with the propeller, and what is cut off is theirs.
    3. Balloons hang in rows, also below the arches. Each makes the streamer longer, and a whole row by one plane gives more.
    4. In the middle of a round an airship brings the mail: a golden streamer for everybody to cut pieces from.
    5. Boost helps to catch somebody, a loop to shake somebody off. Both use up the same tank, which fills again.
    6. Who hits a rock loses control for a moment and some paper. Two planes that bump only lose control.

    Tense: a long streamer is worth the most, and is the easiest to cut. Hunt for more, or get away with what I have?
    The end: the time of the last round is up, and the most metres win. Nobody is ever out.
    In teams nobody cuts their own team, and the metres of all count together. A smaller team has no disadvantage.
    Never: a streamer that is gone completely. A cut in the first moments of a round, or twice in the same moment.
    Weapons: the only thing that breaks is paper.
  `,
  realm: 'lagoon',
  rating: 'everyone',
  players: { min: 1, max: 8, fill: 6 },
  modes: ['alone', 'teams'],
  use: [
    rounds({
      count: 3,
      seconds: 65,
      ready: 3,
      sub: ['Cross right behind the others', 'Balloons make it longer', 'A loop shakes them off'],
      reason: 'All streamers are measured',
    }),
  ],
  controls: [
    { key: 'W A S D', label: 'Steer, up and down' },
    { key: 'Space', label: 'Boost' },
    { key: 'C', label: 'Loop' },
  ],
  devices: { phone: 'good', tablet: 'good', laptop: 'good', gamepad: 'good' },
  tags: ['flying', 'planes', 'chasing'],

  setup(game) {
    game.world({ move: { speed: 16, sprint: 16 }, fog: { near: 90, far: 260 } });
    game.state = { balloons: [], ship: null, turn: 0 };
    this.models(game);
    this.bay(game);
    const n = game.players.length;
    // Who starts where changes from match to match.
    const first = Math.floor(rand(n));
    for (const [i, p] of game.players.entries()) {
      const color = game.teams[p.team]?.color ?? PAPER[i % PAPER.length];
      const d: any = (p.data = {
        color,
        bank: 0,
        long: START,
        way: [],
        brave: rand(0.35, 1),
        goal: null,
        think: 0,
        start: this.deck(game, (i + first) % n, n, color),
      });
      // Bots are a little slower, so that one can catch them.
      p.speed = p.isBot ? 0.93 : 1;
      d.plane = p.mount('plane', { model: 'plane', color, color2: '#fff3e0' });
      game.spawn({ model: 'propeller', tilt: [90, 0, 0], spin: 4 }).attach(p, [0, 1.05, -1.98]);
      d.paper = game.spawn({ shape: 'none', size: [0.1, 0.1, 0.1], color, color2: '#fff8ec', ribbon: { long: START, wide: 0.7 } });
      d.paper.attach(p, [0, 1.2, TAIL]);
    }
  },
  spawnPoint: (game, p) => p.data.start,

  models(game: Game) {
    game.model('stack', {
      size: [10, 20, 10],
      solid: 'cyl',
      parts: [
        cyl([0, 1, 0], [10.4, 2, 10.4], '#8f8069'),
        cyl([0, 9, 0], [9.2, 16, 9.2], 'A'),
        rock([0, 4.6, 0], [10.8, 9, 10.8], '#bda588', { turn: [0, 20, 0] }),
        rock([0.2, 9.6, -0.1], [10.4, 9, 10.4], 'A', { turn: [0, 75, 0] }),
        rock([-0.1, 14, 0.1], [10.6, 8, 10.6], '#dbc7a6', { turn: [0, 140, 0] }),
        rock([0, 17.6, 0], [10.8, 4.6, 10.8], 'B'),
        rock([2.6, 18.6, -1.6], [4.6, 3, 4.6], '#79b86a'),
        rock([-2.4, 18.4, 2], [5, 2.8, 5], '#4f9455'),
      ],
    });
    game.model('span', {
      size: [26, 5, 7],
      solid: 'box',
      parts: [
        box([0, 1.7, 0], [25, 3, 5.6], 'A'),
        rock([-6.4, 1.6, 0], [13.4, 3.8, 7], '#bda588'),
        rock([6, 1.7, 0], [14, 3.8, 6.8], '#dbc7a6', { turn: [0, 180, 0] }),
        rock([0, 3.5, 0], [15, 3, 7.4], 'B'),
        rock([9, 3.4, 0], [9, 2.8, 7.2], '#79b86a', { both: true }),
      ],
    });
    game.model('balloon', {
      size: [1.5, 2.6, 1.5],
      parts: [
        ball([0, 1.8, 0], [1.5, 1.7, 1.5], 'A'),
        ball([-0.3, 2.2, -0.45], [0.34, 0.4, 0.3], '#ffffff'),
        cone([0, 0.94, 0], [0.3, 0.26, 0.3], 'A'),
        cyl([0, 0.42, 0], [0.05, 0.84, 0.05], '#fff3e0'),
      ],
    });
    game.model('airship', {
      size: [9, 10, 26],
      parts: [
        ball([0, 6, 0], [8.4, 8.4, 26], 'A'),
        ball([0, 6, 0], [8.6, 3, 24], 'B'),
        box([0, 1.4, -1], [2.6, 1.8, 7], '#8a5a3c'),
        box([0, 1.7, -1], [2.7, 0.7, 6], '#ffe9a8', { mat: 'glow' }),
        box([0, 9.4, 10], [0.4, 5, 4.4], 'B'),
        box([3.4, 6, 10], [5, 0.4, 4.4], 'B', { both: true }),
      ],
    });
  },

  /** Rocks, arches and a village in the bay, and fences that nobody sees: the planes turn away from them by themselves. */
  bay(game: Game) {
    game.spawn({ shape: 'none', pos: [0, -2.9, 0], size: [200, 3, 200], solid: true });
    game.spawn({ shape: 'none', pos: [0, LID + 2, 0], size: [200, 0.5, 200], solid: true });
    for (const p of V.ring(EDGE, 24, -3)) game.spawn({ shape: 'none', pos: p, turn: V.turn(p, [0, 0, 0]), size: [EDGE * 0.275, 44, 0.5], solid: true });
    const stone = { color: '#cfb996', color2: '#64a860' };
    for (const [x, z, w, h] of ROCKS) {
      game.spawn({ model: 'stack', pos: [x, -2, z], turn: rand(360), size: [w, h + 2, w], ...stone });
    }
    for (const [x, z, turn] of ARCHES) {
      for (const k of [-10.4, 10.4]) game.spawn({ model: 'stack', pos: V.go([x, -2, z], turn - 90, k), size: [7, 17, 7], ...stone });
      game.spawn({ model: 'span', pos: [x, 13, z], turn, ...stone });
    }
    // The village in the middle.
    game.spawn({ shape: 'cyl', pos: [0, -2, 4], size: [27, 2.7, 27], color: '#f0dfb0', solid: true });
    game.spawn({ shape: 'cyl', pos: [0, 0, 4], size: [22, 1.4, 22], color: '#8cc474', pattern: 'grass', solid: true });
    game.spawn({ model: 'lighthouse', pos: [0, 1.4, 4], size: [4, 14, 4], solid: true });
    for (const [i, color] of ['#e8b04a', '#d9694a', '#6fa8c9', '#e9d9c0'].entries()) {
      const at = V.add(V.circle(7.4, i, 4, 1.4), [0, 0, 4]);
      game.spawn({ model: 'house', pos: at, turn: V.turn(at, [0, 0, 4]) + 180, size: [4, 4, 3.4], color });
    }
    for (const p of V.ring(8.4, 4, 1.4, 0.5)) game.spawn({ model: 'tree', pos: V.add(p, [0, 0, 4]), size: [2.4, 3.8, 2.4], color: '#5aa469' });
    for (let i = 0; i < 14; i++)
      game.spawn({ model: 'island', pos: V.circle(rand(118, 150), i, 14, -4), size: [rand(24, 44), rand(12, 30), 26], solid: false });
    for (const p of V.ring(EDGE - 1, 28, -0.9)) game.spawn({ shape: 'sphere', pos: p, size: [1.1, 1.1, 1.1], color: '#ff7a4a', bob: 0.4 });
  },

  /** A wooden deck on posts for each plane, all around the bay. Returns the place to start at. */
  deck(game: Game, i, n, color) {
    const at = V.circle(62, i, n, 3);
    // Along the bay, to where the way is free.
    const round = [...ROCKS, ...ARCHES.map(([x, z]) => [x, z, 30]), [0, 4, 28]];
    const room = (turn) => Math.min(9, ...[10, 18, 26, 34, 42].flatMap((k) => round.map(([x, z, w]) => V.flat(V.go(at, turn, k), [x, 0, z]) - w / 2)));
    const turns = [55, -55, 40, -40, 70, -70, 25, -25].map((k) => V.turn(at, [0, 0, 0]) + k);
    const turn = turns.reduce((a, b) => (room(b) > room(a) + 0.5 ? b : a));
    const place = (x, y, z) => V.add(V.go(V.go(at, turn, -z), turn - 90, x), [0, y - 3, 0]);
    game.spawn({ pos: place(0, 2.6, 0), turn, size: [6, 0.4, 11], color: '#c08a58', pattern: 'planks', solid: true });
    for (const x of [-2.7, 2.7]) {
      game.spawn({ pos: place(x, 3, 0), turn, size: [0.4, 0.12, 11], color });
      for (const z of [-4.6, 0, 4.6]) game.spawn({ shape: 'cyl', pos: place(x, -2, z), size: [0.5, 4.6, 0.5], color: '#8a5a3c' });
    }
    const p = place(0, 3, 3);
    return [p[0], 3, p[2], turn];
  },

  onRound(game, { round }) {
    const s = game.state;
    game.world(LIGHT[(round - 1) % LIGHT.length]);
    game.clear('balloon', 'ship');
    s.balloons = [];
    s.ship = null;
    for (const p of game.players) {
      Object.assign(p.data, { way: [], goal: null, think: 0 });
      this.measure(p, START);
    }
    for (const [x, z, turn] of ARCHES)
      this.string(
        game,
        [-2, -1, 0, 1, 2].map((k) => V.go([x, 5.4, z], turn, k * 5)),
      );
    for (let i = 0; i < 4 + game.players.length / 2; i++) this.string(game);
  },
  onGo(game) {
    // Nobody is cut in the first moments.
    for (const p of game.players) p.effect('safe', 3);
    game.inRound.every(2.4, () => this.string(game));
    game.inRound.after(game.settings.seconds * 0.4, () => this.mail(game));
  },

  /** How long a streamer is now. It counts at once, on top of the rounds before. */
  measure(p: Player, long) {
    const d = p.data;
    d.long = long;
    d.paper.ribbon = { long, wide: 0.7 };
    p.score = d.bank + long;
  },

  /** Five balloons in a row to fly through, on a curve through free air. */
  string(game: Game, places?: Pos[]) {
    const all = game.state.balloons;
    if (!places && all.length > 22 + game.players.length * 3) return;
    for (let t = 0; !places && t < 8; t++) {
      const at: Pos = [rand(-58, 58), rand(6, 24), rand(-58, 58)];
      const [turn, bend, up] = [rand(360), rand(-16, 16), rand(-1.6, 1.6)];
      const row = [at];
      for (let i = 1; i < 5; i++) row.push(V.add(V.go(row[i - 1], turn + bend * i, 6), [0, up, 0]));
      if (row.every((p) => this.free(p) && all.every((b) => V.flat(b.pos, p) > 6))) places = row;
    }
    if (!places) return;
    const row = { left: places.length, by: null, many: 0 };
    const color = pick(BALLOONS);
    for (const p of places) all.push({ pos: p, row, thing: game.spawn({ model: 'balloon', pos: V.sub(p, [0, 1.8, 0]), color, bob: 0.4, tag: 'balloon' }) });
  },
  free: (p: Point) =>
    p[1] > 4 &&
    p[1] < LID - 3 &&
    V.flat(p, [0, 0, 0]) < EDGE - 16 &&
    (V.flat(p, [0, 0, 4]) > 16 || p[1] > 19) &&
    ROCKS.every(([x, z, w, h]) => V.flat(p, [x, 0, z]) > w / 2 + 4 || p[1] > h + 6) &&
    ARCHES.every(([x, z]) => V.flat(p, [x, 0, z]) > 17 || p[1] > 23),

  /** The mail comes by: an airship high above, with a golden streamer on a rope that belongs to whoever cuts it. */
  mail(game: Game) {
    const from = rand(360);
    const go = V.dir(from);
    const at = V.scale(go, -95);
    const thing = game.spawn({ model: 'airship', pos: V.add(at, [0, LID + 5, 0]), turn: from, color: '#fff3e0', color2: '#e4572e', solid: false, tag: 'ship' });
    const rope = V.add(at, [0, 21, 0]);
    game.spawn({ shape: 'cyl', on: thing, pos: rope, size: [0.12, LID - 15, 0.12], color: '#8a5a3c', tag: 'ship' });
    const paper = game.spawn({
      shape: 'sphere',
      on: thing,
      pos: rope,
      size: [0.7, 0.7, 0.7],
      color: GOLD,
      color2: '#fff3c0',
      ribbon: { long: 42, wide: 1 },
      tag: 'ship',
    });
    thing.moveTo(V.add(V.scale(go, 95), [0, LID + 5, 0]), 21);
    const ship = (game.state.ship = { paper, long: 42, way: [], safe: 0 });
    // Then it is far away, and waits there for the next time.
    game.after(21, () => game.state.ship === ship && (game.state.ship = null));
    game.banner('The mail is coming!', { sub: 'Cut the golden streamer', color: GOLD, secs: 2.2 });
    game.sound('horn');
  },

  onSwap(game, { player: p }) {
    p.speed = p.isBot ? 0.93 : 1;
  },
  tick(game) {
    if (!game.live) return;
    const s = game.state;
    for (const p of game.players) this.follow(p.data, V.add(p.pos, [0, 1.05, 0]));
    if (s.ship) this.follow(s.ship, s.ship.paper.pos);
    // Half of the planes in each tick are enough.
    s.turn = 1 - s.turn;
    for (let i = s.turn; i < game.players.length; i += 2) {
      const p = game.players[i];
      const at = V.go(V.add(p.pos, [0, 1.05, 0]), p.turn, 0.8);
      this.pop(game, p, at);
      if (p.input.jump && p.tank > 0 && p.ready('puff', 0.14)) game.fx('smoke', V.go(at, p.turn, -3), { color: '#ffffff', size: 0.5 });
      if (p.pos[1] < 1.6 && p.ready('spray', 0.2) && Math.abs(p.pos[0]) + Math.abs(p.pos[2]) > 26) game.fx('splash', V.at(at), { size: 0.6 });
      if (p.stunned) continue;
      for (const o of game.players) if (o !== p && !p.mate(o) && !o.wait('safe')) this.cut(game, p, at, o);
      if (s.ship && game.time > s.ship.safe) this.cutGold(game, p, at, s.ship);
    }
  },
  /** Keeps the places where the streamer lies: the last one is the newest. */
  follow(d, at) {
    const last = d.way[d.way.length - 1];
    if (last && V.dist(last, at) < STEP) return;
    d.way.push(at);
    if (d.way.length > 160) d.way.splice(0, 90);
  },
  /** How far from its front a streamer is touched, or -1. */
  touched(d, at) {
    const n = d.way.length;
    const far = Math.min(n - 1, Math.floor((d.long + TAIL) / STEP));
    for (let i = 2; i <= far;) {
      const gap = V.dist(d.way[n - 1 - i], at);
      if (gap < CUT) return Math.max(0, i * STEP - TAIL);
      // No place is farther from the next one than a step, or a little more.
      i += Math.max(1, Math.floor((gap - CUT) / (STEP * 1.5)));
    }
    return -1;
  },

  cut(game: Game, p: Player, at, o) {
    const from = this.touched(o.data, at);
    if (from < 0) return;
    const rest = Math.max(LEAST, Math.floor(from));
    const piece = o.data.long - rest;
    if (piece < 1) return;
    o.effect('safe', 1.3);
    this.measure(o, rest);
    this.take(game, p, piece, at, o.data.color, 'from ' + o.name);
    o.banner('-' + piece + ' m', { sub: p.name + ' has cut your streamer', color: '#ff8a7a', secs: 1.5 });
    if (piece > 19) game.feed(p.name + ' took ' + piece + ' m from ' + o.name);
    o.sound('error', { volume: 0.5 });
  },
  cutGold(game: Game, p: Player, at, ship) {
    const from = this.touched(ship, at);
    if (from < 0) return;
    const piece = Math.min(ship.long, 9, Math.max(3, Math.ceil(ship.long - from)));
    ship.long -= piece;
    ship.safe = game.time + 0.8;
    ship.paper.ribbon = ship.long > 0 ? { long: ship.long, wide: 1 } : null;
    this.take(game, p, piece, at, GOLD, 'of gold');
    if (ship.long <= 0) game.state.ship = null;
  },
  take(game: Game, p: Player, piece, at, color, text) {
    const more = Math.min(MOST, p.data.long + piece) - p.data.long;
    if (more) p.banner('+' + more + ' m', { sub: text, color, secs: 1.3 });
    this.measure(p, p.data.long + more);
    game.fx('confetti', at, { color, size: 0.7 });
    // Scissors, and paper that tears.
    game.synth(
      [
        { from: 2600, to: 3400, secs: 0.05, type: 'square', volume: 0.16 },
        { from: 1500, to: 5200, secs: 0.22, at: 0.05, type: 'noise', volume: 0.5 },
      ],
      at,
    );
  },

  pop(game: Game, p: Player, at) {
    const s = game.state;
    for (const b of s.balloons) {
      if (Math.abs(b.pos[0] - at[0]) > POP || V.dist(b.pos, at) > POP) continue;
      b.gone = true;
      b.thing.remove();
      const { row } = b;
      row.many = row.by === p ? row.many + 1 : 1;
      row.by = p;
      game.fx('sparks', b.pos, { color: b.thing.color, size: 0.8 });
      const from = 520 * 2 ** ((row.many - 1) / 6);
      game.synth([{ from, to: from * 1.5, secs: 0.12, type: 'triangle', volume: 0.5 }], b.pos);
      // The whole row gives more.
      const all = row.many === 5;
      const more = Math.min(MOST - p.data.long, all ? 4 : 1);
      if (all) {
        p.banner('+' + more + ' m', { sub: 'the whole row', color: '#ffd23f', secs: 1.2 });
        p.sound('powerup', { volume: 0.6 });
      }
      this.measure(p, p.data.long + more);
    }
    s.balloons = s.balloons.filter((b) => !b.gone);
  },

  /** Out of control for a moment, with less paper. */
  crash(game: Game, p: Player, secs, lost) {
    if (!game.live || !p.ready('crash', 2)) return;
    p.stun(secs);
    p.effect('safe', secs + 1);
    if (lost) this.measure(p, Math.max(LEAST, p.data.long - lost));
    game.fx('dust', p, { color: '#ffffff', size: 1.6, sound: 'squish' });
    game.synth([{ from: 900, to: 180, secs: 0.8, type: 'triangle', volume: 0.35 }], p);
    p.shake(0.4);
  },
  onLand(game, { player }) {
    this.crash(game, player, 1.1, 3);
  },
  onBump(game, { player, other, force }) {
    if (force < 5) return;
    game.sound('punch', player);
    for (const p of [player, other]) this.crash(game, p, 0.7, 0);
  },

  onRoundEnd(game) {
    for (const p of game.players) {
      p.data.bank += p.data.long;
      p.score = p.data.bank;
    }
  },
  onTimeUp(game) {
    const sum = (l) => l.reduce((n, p) => n + p.data.long, 0);
    if (game.teams.length) {
      // A smaller team gets as much more as it has fewer players.
      const most = Math.max(...game.teams.map((_, i) => game.team(i).length));
      const all = game.teams.map((_, i) => Math.round((sum(game.team(i)) * most) / Math.max(1, game.team(i).length)));
      const team = all.indexOf(Math.max(...all));
      if (all.lastIndexOf(all[team]) !== team) return game.endRound({ winners: [], text: 'Nobody is ahead', sub: all[team] + ' m of paper each' });
      return game.endRound({
        team,
        text: game.teams[team].name + ': ' + all[team] + ' m of paper',
        sub: 'against ' + all.filter((_, i) => i !== team).join(' and ') + ' m',
      });
    }
    const best = Math.max(...game.players.map((p) => p.data.long));
    const winners = game.players.filter((p) => p.data.long === best);
    game.endRound({ winners, text: winners.map((p) => p.name).join(' and ') + ': ' + best + ' m', sub: 'The longest streamer. All metres count' });
  },

  hud: (game, p) => ({
    objective: p.data.long <= LEAST ? 'Pop balloons, your streamer is short' : 'Cross behind the others and cut their streamers',
    crosshair: false,
    bars: [
      { label: 'Streamer ' + p.data.long + ' m', value: p.data.long, max: MOST, color: p.data.color },
      { label: 'Boost and loops', value: Math.round(p.tank * 50), max: 50, color: '#5fd0ff' },
    ],
  }),

  bot(game, bot) {
    const d = bot.data;
    if (!game.live) return;
    // Somebody close behind: a loop, and they are in front.
    const behind = bot.foes().some((o) => bot.distance(o) < 13 && bot.facing(o) < -0.7 && o.facing(bot) > 0.8);
    if (behind && d.long > 9 && bot.tank > 0.5 && chance(0.2 * d.brave) && bot.ready('loop', 7)) return bot.press('crouch');
    const gone = d.goal?.o ? d.goal.o.data.long <= LEAST + 1 : !d.goal || d.goal.gone;
    if (gone || game.time > d.think) this.choose(game, bot);
    const { goal } = d;
    if (!goal) return bot.goTo([0, 20, 0], { near: 8 });
    const to = V.sub(goal.way ? this.crossing(bot, goal) : goal.pos, [0, 1, 0]);
    to[1] = clamp(to[1], 2, LID - 4);
    if (!goal.way) return bot.goTo(to, { near: 1 });
    const far = V.dist(bot, to);
    bot.goTo(to, { near: 1, run: far < 34 && far > 8 && bot.tank > (bot.wait('go') ? 0 : 0.55) && bot.facing(to) > 0.7 });
    if (bot.tank > 0.55) bot.effect('go', 1.6);
  },
  /** Paper that is worth the way, or the next balloon. */
  choose(game: Game, bot: Player) {
    const d = bot.data;
    d.think = game.time + rand(2.5, 5);
    const old = d.goal;
    d.goal = null;
    let best = 0;
    // What it has tried for so long already is not worth much.
    const see = (goal, worth) => {
      if (old && (goal === old || (goal.o && goal.o === old.o))) worth *= 0.4;
      if (worth > best) [d.goal, best] = [goal, worth];
    };
    const near = (at) => V.dist(bot, at) + (bot.facing(at) < 0 ? 16 : 0) + 12;
    for (const b of game.state.balloons) see(b, ((b.row.by === bot ? 3.5 : 2.2) * rand(0.8, 1.2)) / near(b.pos));
    for (const o of bot.foes())
      if (o.data.long > LEAST + 2) see({ o, way: o.data }, (Math.min(16, o.data.long * 0.45) * d.brave * rand(0.6, 1.3)) / near(o.pos));
    const { ship } = game.state;
    if (ship && ship.way.length > 3) see({ way: ship }, (13 * d.brave) / near(ship.paper.pos));
  },
  /** Where to cross a streamer: as far in front as one gets there before its end has gone by. */
  crossing(bot: Player, { o, way: { way, long } }) {
    const speed = Math.max(8, V.len(bot.vel));
    const goes = o ? V.len(o.vel) : 9;
    const n = way.length;
    for (let far = 3; far < long; far += 3) {
      const p = way[n - 1 - Math.round((far + TAIL) / STEP)];
      if (!p) break;
      if (far + (V.dist(bot, p) / speed) * goes < long - 1) return p;
    }
    // Too late for all of it: to where it will be.
    const last = way[n - 1] ?? bot.pos;
    return o ? V.add(last, V.scale(o.vel, clamp(V.dist(bot, last) / speed - 0.5, 0, 1.6))) : last;
  },
});
