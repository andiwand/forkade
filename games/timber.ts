// Timber!: a tree falls away from whoever made the last hit, and a little with the wind, and takes every neighbour
// with a notch along.
const { box, cone, rock } = PART;

/** How high a tree is, where the axe goes in, and what stays on the ground: how thick, how long, and how far from the stump. */
const TALL = 7;
const CUT = 0.42;
const THICK = 0.3;
const LONG = 3;
const GAP = 0.78;
/** A falling tree reaches so far, and so far to each side. */
const REACH = 6.3;
const WIDE = 1.3;
/** Hits for a tree, and for the old giant, which is so many times as big. A hit with a full breath counts for one more. */
const HITS = 5;
const OLD = 40;
const BIG = 1.9;
/** The hill goes down to +z. */
const TOP = -20;
const FOOT = 12;
const STEEP = 0.13;
const EDGE = 17;
const TREES = 36;
/** Seconds from the click until the axe is in the wood. */
const SWING = 0.2;
/** Better axes, which stick in a stump now and then. hit: counts for so many. tires: how much breath a hit takes. */
const PLAIN = { model: 'axe', hit: 1, tires: 0.34, worth: 1 };
const AXES = [
  { ...PLAIN, model: 'heavy-axe', name: 'Heavy axe', says: 'Every hit counts twice', color: '#e0503c', hit: 2 },
  { ...PLAIN, model: 'light-axe', name: 'Light axe', says: 'It hardly takes any breath', color: '#4aa8ff', tires: 0.12 },
  { ...PLAIN, model: 'golden-axe', name: 'Golden axe', says: 'Your trees are worth twice as much', color: '#ffd23f', worth: 2 },
];
const LASTS = 30;
const DEG = 180 / Math.PI;
const GRASS = '#a3a552';
const PALE = '#e6bf83';
const BARK = { oak: '#7a5238', birch: '#cdc4b2' };
const LEAVES = {
  oak: [
    ['#e07a35', '#f09a45'],
    ['#c44f39', '#dc704c'],
    ['#7f9f47', '#a0bd5c'],
  ],
  birch: [
    ['#e0a92c', '#f3c94f'],
    ['#d6be45', '#ecd972'],
  ],
};

const high = (z) => clamp(FOOT - z, 0, FOOT - TOP) * STEEP;
const on = (p: Place, up = 0) => V.at(p, high(p[2]) + up);
const right = (d) => [-d[2], 0, d[0]];
const way = (a, b) => V.norm([b[0] - a[0], 0, b[2] - a[2]]);
const swing = (d, by) => V.dir(V.turn(d) + by);
/** From one direction to another, -180 to 180. */
const between = (a, b) => V.bend(V.turn(a), V.turn(b));
/** How far a place is from a log, and which point of the log is the nearest. */
const near = (log, p: Point): [number, Pos] => {
  const at = V.go(log.at, log.d, clamp(V.dot(V.sub(p, log.at), log.d), -log.long / 2, log.long / 2));
  return [Math.hypot(p[0] - at[0], p[2] - at[2]), at];
};
const ends = (o) => [-0.5, 0.5].map((k) => V.go(o.at, o.d, k * o.long));
/** How far two logs are from each other. */
const apart = (a, b) => {
  if (Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2]) > (a.long + b.long) / 2 + 1.5) return 9;
  return Math.min(...[-0.5, -0.17, 0.17, 0.5].flatMap((k) => [near(b, V.go(a.at, a.d, k * a.long))[0], near(a, V.go(b.at, b.d, k * b.long))[0]]));
};
defineGame({
  name: 'Timber!',
  about:
    'A tree falls away from you, a little with the wind, and takes every neighbour with a notch along. Cut notches first, then bring down the whole row: the longer it is, the more it is worth. But anybody can make the last hit!',
  story: `
    You are lumberjacks on a hill in autumn, all in the same wood, and each tree can take others along.
    Aim: most points when the time is up. A long row brings far more than the same trees one by one.

    1. Chop, and a tree gets a notch. The last hit brings it down, away from who made it and a little with the wind, which turns.
    2. It takes neighbours with a notch along, and those take the next ones. Each tree in a row is worth more than the one before.
       One without a notch stands firm, gets a notch, and turns the falling tree aside.
    3. All points of a row go to who made the last hit, no matter who cut the notches.
    4. The trunks roll down the hill, over people and into trees. Chop them up, and collect the wood for a few points more.
    5. A hit with full breath is stronger, and who has none left has to wait. Now and then a better axe sticks in a stump, for a while.
    6. The old giant takes very many hits and is worth a lot. Near the end it cracks, and a few more are enough.

    Tense: one notch more for a longer row, or bring it down before somebody else does?
    The end: the time is up, and what falls then still counts. Nobody is ever out: who is under a tree lies flat for a moment,
    and that brings points to who felled it.
    In teams: the points count together, and a tree on the head of a friend brings nothing.
    Never: a healthy tree that goes down with its neighbour, except in the way of the old giant. A second old giant.
  `,
  realm: 'arcade',
  costume: 'ranger',
  rating: 'everyone',
  music: 'sunny',
  players: { min: 2, max: 8, fill: 5 },
  modes: ['alone', 'teams'],
  duration: 210,
  use: [felling(), bounds({ size: [2 * EDGE - 1, 32], at: [0, 0, 1] }), shove({ button: 'secondary', every: 3, push: 8, up: 2, stun: 0.3 })],
  controls: [
    { key: 'Click', label: 'Chop' },
    { key: 'Right click', label: 'Shove' },
  ],
  tags: ['party', 'physics'],

  setup(game) {
    this.models(game);
    this.hill(game);
    const s: any = (game.state = { trees: [], falls: [], logs: [], best: null, prize: null, nextPrize: 14, gust: 0 });
    s.old = { p: [0, 0, -9.5], k: BIG, old: true, state: 'gone', back: 0, near: [] };
    s.trees.push(s.old);
    // Where the wood is thick, and where it is open.
    s.wild = [rand(6), rand(6), rand(0.35, 0.5), rand(0.35, 0.5)];
    for (let i = 0; i < TREES; i++) {
      const p = this.place(game);
      if (p) s.trees.push({ p, k: rand(0.86, 1.14), state: 'gone', back: 0, near: [] });
    }
    for (const t of s.trees) this.grow(game, t, 1);
    this.link(game);
    this.blow(game);
    game.spawnPoints = Array.from({ length: 8 }, (_, i) => [(i - 3.5) * 1.9, 0.1, 14.4, 0]);
    for (const p of game.players) {
      Object.assign(p.data, { breath: 1, puff: 0, best: 0, plan: null, nerve: randInt(3, 6) });
      this.arm(game, p, PLAIN);
    }
  },
  models(game: Game) {
    const cyl = (at, wide, long, color, more?) => ({ shape: 'cyl', at, size: [wide, long, wide], color, ...more });
    const blob = (x, y, z, w, h, color = 'A') => rock([x, y, z], [w, h, w], color);
    const lying = { turn: [90, 0, 0] };
    for (const [name, bark] of Object.entries(BARK)) {
      const marks = name === 'birch' ? [0.7, 1.5, 2.1, 2.9].map((y, i) => cyl([0, y, 0], 0.61, 0.07 + (i % 2) * 0.05, '#4a4540')) : [];
      game.model(name, {
        size: [3, TALL - CUT, 3],
        parts: [
          cyl([0, 1.8, 0], 0.6, 3.6, bark),
          cyl([0, 4, 0], 0.4, 1.6, bark),
          ...marks,
          blob(0, 4.5, 0, 2.9, 2.2),
          blob(0.8, 3.8, 0.45, 1.7, 1.3, 'B'),
          blob(-0.75, 4, -0.4, 1.8, 1.4),
          blob(-0.2, 3.7, 0.85, 1.4, 1.1),
          blob(0.1, 5.7, 0, 1.9, 1.7, 'B'),
        ],
      });
      game.model(name + '-stump', {
        size: [1, CUT, 1],
        parts: [cyl([0, CUT / 2, 0], 0.62, CUT, bark), cone([0, 0.2, 0], [1.05, 0.4, 1.05], bark), cyl([0, CUT, 0], 0.54, 0.03, PALE)],
      });
      // Its middle is in the middle, so that it can roll.
      game.model(name + '-log', {
        size: [0.6, 0.6, LONG],
        parts: [
          cyl([0, 0, 0], 0.6, LONG, bark, lying),
          cyl([0, 0, 0], 0.5, LONG + 0.04, PALE, lying),
          cyl([0, 0, 0], 0.25, LONG + 0.06, '#b98549', lying),
          ...[-0.9, 0.2, 1].map((z, i) => cyl([[0.3, -0.3, 0][i], [0, 0, 0.3][i], z], 0.16, 0.16, '#5d4030', { turn: i < 2 ? [0, 0, 90] : [0, 0, 0] })),
        ],
      });
    }
    game.model('wood', { size: [0.24, 0.24, 0.7], parts: [cyl([0, 0.12, 0], 0.24, 0.7, PALE, lying), cyl([0, 0.12, 0], 0.17, 0.72, '#b98549', lying)] });
    game.model('notch', { size: [0.68, 0.2, 0.68], parts: [cyl([0, 0.1, 0], 0.68, 0.2, PALE), cyl([0, 0.1, 0], 0.7, 0.05, '#a86f38')] });
    game.model('leaves', { size: [1, 0.9, 1], parts: [blob(0, 0.45, 0, 1, 0.9)] });
    for (const { model, color } of AXES)
      game.model(model, {
        size: [0.5, 0.8, 0.12],
        parts: [
          cyl([0, 0.38, 0], 0.055, 0.76, '#7a4a2e'),
          box([0.1, 0.65, 0], [0.26, 0.28, 0.07], color, { mat: 'metal' }),
          box([0.25, 0.65, 0], [0.05, 0.4, 0.04], '#eef2f5', { mat: 'metal' }),
        ],
      });
  },
  /** One sees a smooth hill, and walks on small steps under it. */
  hill(game: Game) {
    game.world({
      ground: { color: GRASS },
      sky: { top: '#5f97d6', bottom: '#ffe0ae', stars: false },
      fog: { color: '#f3d3a4', near: 45, far: 130 },
      air: 'leaves',
    });
    const deep = 0.8;
    for (let z = FOOT - deep / 2; z > -17; z -= deep) game.spawn({ shape: 'none', solid: true, pos: [0, 0, z], size: [44, high(z), deep] });
    const a = Math.atan(STEEP);
    // It goes on under the ground.
    const mid = (FOOT + 4 + TOP) / 2;
    const look: ThingOptions = { color: GRASS, pattern: 'grass' };
    const size = [160, 4, (FOOT + 4 - TOP) / Math.cos(a)];
    game.spawn({ ...look, size, tilt: [a * DEG, 0, 0], pos: [0, (FOOT - mid) * STEEP - 4 * Math.cos(a), mid - 4 * Math.sin(a)] });
    game.spawn({ pos: [0, 0, TOP - 30], size: [160, high(TOP), 60], ...look });
    const fence = (x, z, turn) => game.spawn({ model: 'fence', pos: on([x, 0, z]), turn, tilt: turn ? V.lean(180, a * DEG, turn) : null, color: '#8a6242' });
    for (let x = -16; x <= 16; x += 2) for (const z of [-15.6, 17.6]) fence(x, z, 0);
    for (let z = -14.6; z < 17.6; z += 2) for (const x of [-EDGE, EDGE]) fence(x, z, 90);
    for (let i = 0; i < 70; i++) {
      const p = [rand(-60, 60), 0, rand(-55, 40)];
      const size = V.scale([2.4, 5.4, 2.4], rand(1, 1.8));
      if (Math.abs(p[0]) > 25 || p[2] < -24 || p[2] > 34)
        game.spawn({ model: 'pine', solid: false, pos: on(p, -0.1), size, turn: rand(360), color: pick(['#4d7d55', '#3f6f55', '#c08a3c']) });
    }
    game.spawn({ model: 'house', pos: [-9, 0, 26], turn: 0, color: '#b5734a', color2: '#7a4a3a' });
    game.spawn({ model: 'cart', pos: [-2.5, 0, 21.5], turn: 20 });
    game.spawn({ model: 'campfire', pos: [4, 0, 21], light: { color: '#ffb060', power: 8, range: 8 } });
    for (let i = 0; i < 6; i++) game.spawn({ model: 'oak-log', pos: [9 + [0, 0.62, 1.24, 0.31, 0.93, 0.62][i], THICK + [0, 0, 0, 0.53, 0.53, 1.06][i], 21.5] });
  },
  start(game) {
    game.banner('Bring down a whole row!', { sub: 'A tree with a notch goes down with its neighbour', color: '#ffd23f', secs: 4 });
  },

  // --- Trees ---
  /** Somewhere free, and more likely where the wood is thick. */
  place(game: Game) {
    const { trees, logs, wild } = game.state;
    for (let i = 0; i < 80; i++) {
      const p = [rand(-14.5, 14.5), 0, rand(-13.5, 10.5)];
      const thick = Math.sin(p[0] * wild[2] + wild[0]) + Math.sin(p[2] * wild[3] + wild[1]);
      if (chance(0.55 - thick * 0.45) || logs.some((o) => near(o, p)[0] < 1.3)) continue;
      if (trees.every((t) => V.flat(t.p, p) > (t.old ? 3.8 : 3))) return p;
    }
    return null;
  },
  /** Which trees each one can reach. */
  link(game: Game) {
    const { trees } = game.state;
    for (const t of trees) {
      t.near = trees.filter((o) => o !== t && V.flat(o.p, t.p) < REACH * t.k).map((o) => ({ o, d: way(t.p, o.p), far: V.flat(o.p, t.p) }));
      t.near.sort((a, b) => a.far - b.far);
    }
    // Bots: where a row can go on, nearly straight.
    for (const t of trees) for (const n of t.near) n.next = n.o.near.filter((o) => Math.abs(between(n.d, o.d)) < 33);
  },
  /** The wind turns. It is a direction, up to 0.65 long. */
  blow(game: Game) {
    const s = game.state;
    s.wind = V.scale(s.wind ? swing(V.norm(s.wind), rand(-130, 130)) : V.dir(rand(360)), rand(0.15, 0.65));
    s.gust = game.time + rand(11, 18);
    game.world({ wind: V.scale(s.wind, 11) });
    game.sound('whoosh', null, { volume: 0.4 });
  },
  /** Where a tree goes that is hit in this direction, and how to hit one that has to go there. */
  drift: (game: Game, d) => V.norm(V.add(d, game.state.wind)),
  against(game: Game, d) {
    const w = game.state.wind;
    const along = V.dot(d, w);
    return V.sub(V.scale(d, along + Math.sqrt(along ** 2 - V.dot(w, w) + 1)), w);
  },
  grow(game: Game, t, size = 0.1) {
    t.stump?.remove();
    t.wood = pick(['oak', 'oak', 'birch']);
    const [color, color2] = pick(LEAVES[t.wood]);
    Object.assign(t, { state: 'young', dmg: 0, need: t.old ? OLD : Math.round(HITS * t.k), by: null, size, color });
    t.stump = game.spawn({ model: t.wood + '-stump' });
    t.top = game.spawn({ model: t.wood, turn: rand(360), color, color2 });
    this.swell(game, t);
  },
  swell(game: Game, t) {
    const k = t.k * t.size;
    t.top.size = [3 * k, (TALL - CUT) * k, 3 * k];
    t.stump.size = [k, CUT * k, k];
    t.top.pos = on(t.p, CUT * k);
    t.stump.pos = on(t.p);
    if (t.size < 1) return;
    t.state = 'up';
    t.body = game.spawn({ shape: 'none', solid: true, pos: on(t.p), size: [0.6 * k, 4, 0.6 * k] });
  },
  /** Goes down when something falls on it. The old giant doesn't. */
  weak: (o, t) => !o.old && (o.dmg > 0 || !!t.old),
  /** Which trees a falling one meets. */
  meets: (t, d) => t.near.filter((n) => n.o.state === 'up' && V.dot(n.d, d) > 0.3 && Math.abs(V.dot(n.d, right(d))) * n.far < WIDE * t.k),
  /** It goes for a neighbour with a notch, when there is one nearly in this direction. */
  aim(t, d, most) {
    let best = d;
    for (const n of t.near) {
      if (n.o.state !== 'up' || !n.o.dmg || n.o.old) continue;
      const by = Math.abs(between(d, n.d));
      if (by < most) [most, best] = [by, n.d];
    }
    return best;
  },
  /** The direction next to d in which no trunk is in the way. */
  free(t, d) {
    const bad = (e) =>
      t.near.some((n) => n.o.state === 'up' && n.far < 4.8 * t.k && V.dot(n.d, e) > 0 && Math.abs(V.dot(n.d, right(e))) * n.far < 0.4 + 0.4 * n.o.k);
    for (let by = 0; by < 90; by += 5) for (const k of [1, -1]) if (!bad(swing(d, k * by))) return swing(d, k * by);
    return d;
  },
  notch(game: Game, t, power, d, by) {
    t.dmg += power;
    t.by ??= by;
    t.cut ??= game.spawn({ model: 'notch' });
    const tall = (0.12 + Math.min(0.2, t.dmg * 0.04)) * t.k;
    t.cut.size = [0.68 * t.k, tall, 0.68 * t.k];
    t.cut.pos = on(t.p, CUT * t.k - tall / 2);
    t.top.tilt = V.lean(V.turn(d), (4 * t.dmg) / t.need, t.top.turn);
    t.top.during(0.25, { shake: 1 });
    game.woodSound('chop', on(t.p), { volume: 0.5 + power / 3 });
    if (t.old) t.top.label = t.need > t.dmg ? 'The old giant: ' + (t.need - t.dmg) : null;
  },
  fell(game: Game, t, d, run, fast = 0.3) {
    t.state = 'falls';
    t.body.remove();
    t.cut?.remove();
    t.cut = null;
    t.top.label = null;
    run.n++;
    run.open++;
    if (t.by && t.by !== run.by) run.from.push(t.by);
    run.by.gain((run.n + (t.old ? 9 : 0)) * (run.worth ?? 1), run.n > 1 ? 'for tree ' + run.n + ' in a row' : '');
    game.woodSound('creak', on(t.p));
    const { k } = t;
    const foot = high(t.p[2]) + CUT * k;
    const f: any = { t, d, run, thing: t.top, at: t.p, k, tall: TALL * k, foot, a: 4 / DEG, w: fast, meets: this.meets(t, d) };
    f.end = (d) => Math.PI / 2 + Math.atan((foot - on(V.go(t.p, d, 3.8 * k), THICK * k)[1]) / 3.8 / k);
    f.onMeet = ({ o }) => this.meet(game, f, o);
    f.onHead = (p, d) => this.flat(game, p, run.by, d);
    game.state.falls.push(f);
  },
  /** What a falling tree does to one in its way. One that is too strong turns it aside. */
  meet(game: Game, f, o) {
    if (o.state !== 'up') return;
    const { t, run } = f;
    if (!this.weak(o, t)) {
      this.notch(game, o, 1, f.d, run.by);
      f.to = this.free(t, f.d);
    }
    if (this.weak(o, t) ? !f.to : o.dmg >= o.need) this.fell(game, o, this.aim(o, f.d, 35), run, f.w * 0.8);
  },
  land(game: Game, { t, d, run }) {
    const { k } = t;
    d = this.free(t, d);
    t.top.remove();
    Object.assign(t, { state: 'gone', back: t.old ? Infinity : game.time + rand(13, 20) });
    // The crown breaks up.
    for (const far of [3.9, 4.9, 5.9]) {
      const at = on(V.go(t.p, d, far * k), 0.8);
      game.fx('paint', at, { color: t.color, size: 1.5 * k });
      const bit = game.spawn({ model: 'leaves', pos: at, size: V.scale([1, 0.9, 1], rand(0.6, 1) * k), color: t.color, loose: true, bounce: 0.4 });
      bit.push([rand(-3, 3) + d[0] * 2, rand(2, 4), rand(-3, 3) + d[2] * 2]);
      game.after(rand(0.7, 1.3), () => {
        game.fx('paint', bit, { color: t.color, size: 0.8 });
        bit.remove();
      });
    }
    for (const far of [1, 2.5, 4]) game.fx('dust', on(V.go(t.p, d, far * k), 0.2), { size: 1.3 * k, color: '#b9a878' });
    game.woodSound('crash', on(V.go(t.p, d, 3)));
    for (const p of game.players) if (V.flat(p, t.p) < 13 * k) p.shake(0.3 * k);
    const log = { at: V.go(t.p, d, (GAP + LONG / 2) * k), d, long: LONG * k, r: THICK * k, wood: t.wood };
    for (const o of game.state.logs) if (apart(log, o) < log.r + o.r) this.split(game, o);
    this.log(game, log, run, { hop: 1.6 });
    if (!--run.open) this.done(game, run);
  },
  /** The last tree of a row lies. */
  done(game: Game, { by, n, from }) {
    const s = game.state;
    by.data.best = Math.max(by.data.best, n);
    if (n > (s.best?.n ?? 2)) s.best = { n, name: by.name };
    const [other] = from;
    if (n >= 3) game.feed(by.name + ': ' + n + ' trees with one hit' + (from.length > 1 ? '. ' + other.name + ' had cut the notches' : ''));
    if (n >= 4) {
      by.say('TIMBER!');
      game.fx('confetti', by);
      by.sound('fanfare');
    }
    if (from.length > 1) other.tip(by.name + ' has brought down your row');
  },
  flat(game: Game, p: Player, by, d) {
    if (p.wait('down')) return;
    p.effect('down', 3.2);
    p.hit({ dir: d, push: 6, up: 0, stun: 1.7, sound: 'squish' });
    p.shake(1);
    game.fx('dust', p);
    if (by === p) game.feed(p.name + pick([' was under their own tree', ' has made a flat friend: themselves', ' forgot to look up']));
    else if (!p.mate(by)) by.gain(2, 'on the head of ' + p.name);
  },

  // --- What lies on the ground ---
  log(game: Game, o, run, { v = 0, hop = 0, n }: { v?: number; hop?: number; n?: Pos } = {}) {
    n ??= V.scale(right(o.d), right(o.d)[2] < 0 ? -1 : 1);
    const log = { ...o, run, n, v, hop, up: 0, roll: rand(360), rest: false, parts: [], old: game.time + 28 };
    log.thing = game.spawn({ model: o.wood + '-log', size: [2 * o.r, 2 * o.r, o.long], turn: V.turn(o.d), pos: on(o.at) });
    log.thing.pos = this.lie(log);
    game.state.logs.push(log);
    this.press(game, log);
  },
  /** Where its middle is. It lies as steep as the hill. */
  lie(o) {
    const [a, b] = ends(o).map((e) => high(e[2]));
    o.thing.tilt = [Math.atan((b - a) / o.long) * DEG, 0, o.roll];
    return V.at(o.at, (a + b) / 2 + o.r + o.up);
  },
  /** Old stumps and small trees under it are gone, and wood goes aside. */
  press(game: Game, o) {
    for (const t of game.state.trees) {
      if (t.state === 'up' || t.state === 'falls' || !t.stump || near(o, t.p)[0] > o.r + 0.32) continue;
      if (t.state === 'young') t.top.remove();
      t.stump.remove();
      if (game.state.prize?.t === t) this.unprize(game);
      Object.assign(t, { stump: null, state: 'gone', back: Math.max(t.back, game.time + 8) });
      game.fx('dust', on(t.p));
    }
    for (const w of game.find('wood')) {
      const [far, at] = near(o, w.pos);
      if (far < o.r + 0.25) w.moveTo(on(V.go(at, far > 0.01 ? way(at, w.pos) : o.n, o.r + 0.4), 0.02), 0.1);
    }
  },
  rolling(game: Game, o, dt: number) {
    const s = game.state;
    if (o.hop) {
      o.hop -= 14 * dt;
      o.up = Math.max(0, o.up + o.hop * dt);
      if (!o.up) o.hop = o.hop < -1.5 ? o.hop * -0.3 : 0;
    }
    const pull = o.at[2] < FOOT ? 3.4 * o.n[2] : 0;
    o.v = Math.max(0, o.v + (pull - 1) * dt);
    if (!o.v && pull < -1) o.n = V.scale(o.n, -1);
    if (!o.v && Math.abs(pull) <= 1) return this.halt(o);
    const was = { ...o };
    o.at = V.go(o.at, o.n, o.v * dt);
    o.roll -= Math.sign(V.dot(o.n, V.dir(o.thing.turn - 90))) * ((o.v * dt) / o.r) * DEG;
    let stop = ends(o).some((e) => Math.abs(e[0]) > EDGE - 0.5 || e[2] > 17 || e[2] < -15);
    for (const t of s.trees) {
      if (t.state !== 'up' || near(o, t.p)[0] > o.r + 0.32 * t.k) continue;
      stop = true;
      if (this.weak(t, t)) this.fell(game, t, this.aim(t, o.n, 35), o.run);
      else if (o.v > 1) this.notch(game, t, 1, o.n, o.run.by);
    }
    stop ||= s.logs.some((l) => l !== o && apart(l, o) < l.r + o.r && apart(l, was) > apart(l, o));
    this.press(game, o);
    if (o.v > 1.3) for (const p of game.players) if (near(o, p.pos)[0] < o.r + 0.4 && p.pos[1] < high(o.at[2]) + o.r + 0.2) this.flat(game, p, o.run.by, o.n);
    if (stop) {
      Object.assign(o, { at: was.at, roll: was.roll, v: 0 });
      return this.halt(o);
    }
    o.thing.moveTo(this.lie(o), dt * 1.5);
  },
  halt(o) {
    o.rest = !o.hop;
    o.thing.moveTo(this.lie(o), 0.05);
  },
  /** Solid as soon as nobody stands in it: boxes one after the other, each as high as the hill is there. */
  firm(game: Game, o) {
    if (o.parts.length || game.players.some((p) => near(o, p.pos)[0] < o.r + 0.4)) return;
    const n = Math.ceil(o.long / 1.1);
    for (let i = 0; i < n; i++)
      o.parts.push(
        game.spawn({
          shape: 'none',
          solid: true,
          pos: on(V.go(o.at, o.d, ((i + 0.5) / n - 0.5) * o.long)),
          size: [1.9 * o.r, 1.95 * o.r, o.long / n],
          turn: o.thing.turn,
        }),
      );
  },
  /** A long one becomes two that roll away from who hits it, and a short one becomes wood. */
  split(game: Game, o, p?: Player) {
    const s = game.state;
    s.logs = s.logs.filter((l) => l !== o);
    for (const t of [o.thing, ...o.parts]) t.remove();
    game.sound('break', on(o.at));
    game.fx('paint', on(o.at, 0.5), { color: PALE, size: 0.8 });
    if (p && o.long > 1.8) {
      const n = V.scale(right(o.d), Math.sign(V.dot(right(o.d), V.sub(o.at, p.pos))) || 1);
      const long = o.long / 2 - 0.1;
      for (const k of [-1, 1])
        this.log(game, { ...o, at: V.go(o.at, o.d, k * (long / 2 + 0.1)), long }, { by: p, n: 0, open: 0, from: [] }, { v: 2.6, n, hop: 1.5 });
      return;
    }
    const n = Math.max(1, Math.round((o.long * o.r) / 0.45));
    for (let i = 0; i < n; i++) {
      const at = V.go(o.at, o.d, ((i + 0.5) / n - 0.5) * o.long);
      const w = game.spawn({ model: 'wood', pos: on(at, 0.4), turn: rand(360), touch: true, tag: 'wood' });
      w.moveTo(on(V.go(at, V.dir(rand(360)), 0.4), 0.02), 0.25);
      w.remove(30);
    }
  },
  onTouch(game, { player: p, thing }) {
    if (p.stunned) return false;
    if (thing.tag === 'axe') {
      const axe = thing.data;
      this.unprize(game);
      this.arm(game, p, axe);
      p.tip(axe.name + ': ' + axe.says);
      p.sound('powerup');
      game.fx('ring', p, { color: axe.color });
      return;
    }
    thing.remove();
    p.gain(1);
    p.sound('coin', { volume: 0.6 });
  },

  // --- The axe ---
  arm(game: Game, p: Player, axe) {
    Object.assign(p.data, { axe, until: axe === PLAIN ? Infinity : game.time + LASTS });
    p.give({ kind: 'melee', model: axe.model, damage: 0, range: 2.3, cooldown: 0.6, push: 0, stun: 0 });
  },
  /** A better axe sticks in a stump, one at a time. */
  prize(game: Game) {
    const s = game.state;
    if (s.prize && game.time > s.prize.until) this.unprize(game);
    if (s.prize || game.time < s.nextPrize) return;
    const t = pick(s.trees.filter((t) => t.state === 'gone' && t.stump && !t.old));
    if (!t) return;
    const axe = pick(AXES);
    const to = rand(360);
    const thing = game.spawn({
      model: axe.model,
      // Its edge is in the middle of the stump, and the handle sticks out.
      pos: on(V.go(t.p, to, 0.55), CUT * t.k + 0.8),
      turn: to + 90,
      tilt: [0, 0, 145],
      size: [0.7, 1.1, 0.17],
      touch: true,
      tag: 'axe',
      data: axe,
      label: axe.name,
      light: { color: axe.color, power: 5, range: 5 },
    });
    s.prize = { t, thing, until: game.time + 25 };
    game.fx('ring', thing, { color: axe.color });
    game.sound('ding', thing);
  },
  unprize(game: Game) {
    const s = game.state;
    s.prize.thing.remove();
    Object.assign(s, { prize: null, nextPrize: game.time + rand(9, 16) });
  },
  /** What one would hit now. */
  target(game: Game, p: Player) {
    const { trees, logs } = game.state;
    const list = trees.filter((t) => t.state === 'up').map((tree) => ({ tree, at: tree.p, far: V.flat(p, tree.p) - 0.3 * (tree.k - 1) }));
    for (const log of logs) {
      const [far, at] = near(log, p.pos);
      list.push({ log, at, far: far + 0.3 });
    }
    const worth = (o) => p.facing(o.at) - o.far;
    return best(
      list.filter((o) => o.far < 2.1 && p.facing(o.at) > 0.5),
      worth,
    );
  },
  onThrowHit: () => false,
  /** Every swing, also at a log that still rolls and is not solid yet. */
  onAction(game, { player: p, action }) {
    if (action !== 'primary' || p.stunned || game.state.over || !p.ready('axe', 0.58)) return;
    if (p.data.puff > game.time) return this.target(game, p) && p.tip('Out of breath');
    game.after(SWING, () => this.hit(game, p));
  },
  hit(game: Game, p: Player) {
    const d = p.data;
    const it = this.target(game, p);
    if (!it || p.stunned) return;
    const strong = d.breath > 0.97;
    const power = d.axe.hit + (strong ? 1 : 0);
    d.breath -= d.axe.tires;
    if (d.breath < 0) Object.assign(d, { breath: 0, puff: game.time + 1.6 });
    const at = on(V.lerp(it.at, p.pos, 0.25), 0.6);
    game.fx('paint', at, { color: PALE, size: 0.4 * power });
    if (strong) p.shake(0.12);
    if (it.log) return this.split(game, it.log, p);
    const { tree } = it;
    const to = this.drift(game, way(p.pos, tree.p));
    this.notch(game, tree, power, to, p);
    if (tree.dmg >= tree.need) this.fell(game, tree, this.aim(tree, to, 18), { by: p, n: 0, open: 0, from: [], worth: d.axe.worth });
  },

  tick(game, dt) {
    const s = game.state;
    for (const p of game.players) {
      const d = p.data;
      if (game.time > d.until) {
        this.arm(game, p, PLAIN);
        p.sound('pop');
      }
      if (d.puff > game.time || d.breath === 1) continue;
      d.breath = Math.min(1, d.breath + dt * 0.4);
      if (d.breath === 1) p.sound('tick', { volume: 0.5 });
    }
    if (game.time > s.gust) this.blow(game);
    this.prize(game);
    // Who falls may push others, and those come to the list.
    const falls = s.falls;
    s.falls = [];
    for (const f of falls) game.topple(f, dt) ? s.falls.push(f) : this.land(game, f);
    for (const o of s.logs) {
      if (!o.rest) this.rolling(game, o, dt);
      else this.firm(game, o);
      if (game.time > o.old) this.split(game, o);
    }
    for (const t of s.trees) {
      // A new one grows somewhere else.
      if (t.state === 'gone' && game.time > t.back && s.prize?.t !== t) {
        const p = this.place(game);
        t.back = game.time + 3;
        if (p) {
          t.p = p;
          t.k = rand(0.86, 1.14);
          this.link(game);
          this.grow(game, t);
        }
      }
      if (t.state !== 'young' || (t.size > 0.85 && game.players.some((p) => V.flat(p, t.p) < 0.8))) continue;
      t.size = Math.min(1, t.size + dt / 6);
      this.swell(game, t);
    }
    if (!s.late && game.timeLeft < 40 && s.old.state === 'up') {
      s.late = true;
      s.old.need = Math.min(OLD, s.old.dmg + 10);
      s.old.top.label = 'The old giant: ' + (s.old.need - s.old.dmg);
      game.woodSound('creak');
      game.banner('The old giant is cracking', { sub: 'It takes every tree in its way along. Who makes the last hit?', color: '#ff9b42', secs: 3.5 });
    }
    if (s.over && !s.falls.length) game.end({ reason: s.best ? 'The longest row: ' + s.best.n + ' trees, by ' + s.best.name : '' });
    for (const p of game.players) if (!p.isBot && p.ready('hud', 0.1)) p.hud(this.hud(game, p) as Hud);
  },
  /** What falls now still counts. */
  onTimeUp(game) {
    game.state.over = true;
  },
  hud(game, p) {
    const d = p.data;
    const puff = d.puff > game.time;
    const bar = (w, color) => ({ kind: 'box', x: (w - 18) / 2, y: 76, w, h: 1.2, color });
    return {
      crosshair: false,
      objective: 'Cut notches into a row of trees, then bring down the first one. Mind the wind',
      lines: d.best > 1 ? ['Your longest row: ' + d.best] : [],
      bars: d.axe === PLAIN ? [] : [{ label: d.axe.name, value: Math.ceil(d.until - game.time), max: LASTS, color: d.axe.color }],
      draw: [
        ...this.arrow(game, p),
        bar(18, '#2b2620'),
        bar(Math.max(0.1, 18 * d.breath), puff ? '#ff5d5d' : d.breath > 0.97 ? '#ffd23f' : '#f3ead8'),
        { kind: 'text', x: 0, y: 77.5, size: 1.9, text: puff ? 'Out of breath' : d.breath > 0.97 ? 'Strong hit' : '', color: '#fff6e0' },
      ],
    };
  },

  /** Where the wind blows, as seen from here: the longer the arrow, the stronger. */
  arrow(game: Game, p: Player) {
    const { wind } = game.state;
    const a = between(V.dir(p.turn), wind) / DEG;
    const [x, y] = [-Math.sin(a), -Math.cos(a)];
    const long = 2 + 6 * V.len(wind);
    const bead = (f, s) => ({ kind: 'circle', x: x * f - y * s, y: 88 + y * f + x * s, w: 0.6, h: 0.6, color: '#dff3ff' });
    const shaft = Array.from({ length: 13 }, (_, i) => bead((i / 6 - 1) * long, 0));
    const head = [1, 2, 3, 4].flatMap((i) => [-1, 1].map((k) => bead(long - i * 0.42, i * 0.42 * k)));
    return [...shaft, ...head, { kind: 'text', x: 0, y: 95.5, size: 1.7, text: 'Wind', color: '#dff3ff' }];
  },

  // --- Bots ---
  bot(game, bot) {
    const s = game.state;
    const d = bot.data;
    for (const f of s.falls) {
      const v = V.sub(bot.pos, f.t.p);
      const [far, off] = [V.dot(v, f.d), V.dot(v, right(f.d))];
      if (far > 0.2 && far < 7.5 * f.t.k && Math.abs(off) < 1.6 * f.t.k && chance(0.5))
        return bot.goTo(on(V.go(bot.pos, right(f.d), (Math.sign(off) || 1) * 2.5 * f.t.k)), { run: true, near: 0.3 });
    }
    let { plan } = d;
    if (!plan || game.time > plan.until || (plan.log ? !s.logs.includes(plan.log) : plan.row.some((t) => t.state !== 'up'))) {
      if (!bot.ready('think', rand(0.4, 0.8))) return;
      plan = d.plan = this.plan(game, bot);
    }
    const w = bot.nearest(game.find('wood'));
    if (w && bot.distance(w) < 3) return bot.goTo(w, { run: true, near: 0.2 });
    if (s.prize && bot.distance(s.prize.thing) < 9) return bot.goTo(on(s.prize.t.p), { run: true, near: 0.2 });
    if (!plan) return bot.wander({ radius: 9 });
    if (plan.log) return this.strike(game, bot, near(plan.log, bot.pos)[1], 1.2);
    const bare = bot.nearest(
      plan.row
        .slice(1)
        .filter((t) => !t.dmg)
        .map((t) => t.p),
    );
    if (bare) return this.strike(game, bot, bare, 1.4);
    const [t] = plan.row;
    const stand = V.go(t.p, this.against(game, plan.d), -1 - 0.35 * t.k);
    if (V.flat(bot, stand) > 0.55) return bot.goTo(on(stand), { run: V.flat(bot, stand) > 2, near: 0.35 });
    this.strike(game, bot, t.p, 2.4);
  },
  strike(game: Game, bot: Player, at, reach) {
    if (V.flat(bot, at) > reach) return bot.goTo(on(at), { run: V.flat(bot, at) > 3.5, near: reach - 0.15 });
    bot.stop();
    bot.lookAt(on(at, 0.8));
    const { breath } = bot.data;
    if (bot.facing(at) > 0.9 && (breath > 0.97 || (breath > 0.4 && chance(0.12)))) bot.press('primary');
  },
  /** What brings the most points in a second: a row near by with the notches that it has, or a log. */
  plan(game: Game, bot: Player) {
    const s = game.state;
    let best = null;
    const take = (points, secs, plan) => {
      let worth = (points / secs) * rand(0.75, 1.25);
      // Whose row is it? Stealing is fun, but not all the time.
      if (plan.row?.some((t) => t.by && t.by !== bot && t.by.distance(t.p) < 7)) worth *= 0.35;
      if (!best || worth > best.worth) best = { ...plan, worth, until: game.time + 16 };
    };
    for (const log of s.logs) if (V.flat(bot, log.at) < 8) take(log.long, V.flat(bot, log.at) / 5 + log.long * 1.1, { log });
    const trees = s.trees.filter((t) => t.state === 'up' && V.flat(bot, t.p) < 12).sort((a, b) => V.flat(bot, a.p) - V.flat(bot, b.p));
    for (const t of trees.slice(0, 9))
      for (const first of t.near) {
        const row = [t];
        let secs = V.flat(bot, t.p) / 5.5 + (t.need - t.dmg) * 0.5;
        if (t.old) {
          // Nobody wants to do the work for the last hit of somebody else.
          if (t.need - t.dmg < 12) take(25, secs, { row, d: first.d });
          break;
        }
        take(1, secs, { row, d: first.d });
        for (let n = first; n && row.length < bot.data.nerve;) {
          row.push(n.o);
          secs += n.o.dmg ? 0.1 : 2;
          if (n.o.state !== 'up' || n.o.old) break;
          take((row.length * (row.length + 1)) / 2, secs, { row: [...row], d: first.d });
          const open = n.next.filter((o) => o.o.state === 'up' && !row.includes(o.o));
          n = open.find((o) => o.o.dmg) ?? open[0];
        }
      }
    return best;
  },
});
