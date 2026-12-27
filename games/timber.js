// Timber!: a tree falls away from whoever made the last hit, and takes every neighbour with a notch along.
/** How high a tree is, where the axe goes in, and what stays on the ground: how thick, how long, and how far from the stump. */
const TALL = 7;
const CUT = 0.42;
const THICK = 0.3;
const LONG = 3;
const GAP = 0.78;
/** A falling tree reaches so far, and so far to each side. */
const REACH = 6.3;
const WIDE = 1.3;
/** Hits for a tree, and for the old giant, which is so many times as big. A hit with a full breath counts twice. */
const HITS = 5;
const OLD = 40;
const BIG = 1.9;
/** The hill goes down to +z. */
const TOP = -20;
const FOOT = 12;
const STEEP = 0.13;
const EDGE = 17;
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
const on = (p, up = 0) => [p[0], high(p[2]) + up, p[2]];
const dot = (a, b) => a[0] * b[0] + a[2] * b[2];
const go = (p, d, far) => [p[0] + d[0] * far, 0, p[2] + d[2] * far];
const right = (d) => [-d[2], 0, d[0]];
const way = (a, b) => V.norm([b[0] - a[0], 0, b[2] - a[2]]);
const turn = (d) => V.turn([0, 0, 0], d);
const swing = (d, by) => V.dir(turn(d) + by);
/** From one direction to another, -180 to 180. */
const between = (a, b) => ((turn(b) - turn(a) + 540) % 360) - 180;
/** The tilt of something that leans by so many degrees towards d. */
const lean = (d, by, own = 0) => {
  const [x, , z] = swing(d, -own);
  const [s, c] = [Math.sin(by / DEG), Math.cos(by / DEG)];
  return [Math.atan2(z * s, c + x * x * (1 - c)), Math.asin(x * z * (c - 1)), Math.atan2(-x * s, c + z * z * (1 - c))].map((a) => a * DEG);
};
/** How far a place is from a log, and which point of the log is the nearest. */
const near = (log, p) => {
  const at = go(log.at, log.d, clamp(dot(V.sub(p, log.at), log.d), -log.long / 2, log.long / 2));
  return [Math.hypot(p[0] - at[0], p[2] - at[2]), at];
};
const ends = (o) => [-0.5, 0.5].map((k) => go(o.at, o.d, k * o.long));
/** How far two logs are from each other. */
const apart = (a, b) => {
  if (Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2]) > (a.long + b.long) / 2 + 1.5) return 9;
  return Math.min(...[-0.5, -0.17, 0.17, 0.5].flatMap((k) => [near(b, go(a.at, a.d, k * a.long))[0], near(a, go(b.at, b.d, k * b.long))[0]]));
};
const THUNK = [
  { from: 210, to: 95, secs: 0.09, at: 0, type: 'triangle', volume: 0.8 },
  { from: 1500, to: 500, secs: 0.05, at: 0, type: 'noise', volume: 0.5 },
];
const CREAK = [0, 0.14, 0.26, 0.36, 0.44, 0.5].map((at, i) => ({ from: 170 - i * 12, to: 90, secs: 0.12, at, type: 'sawtooth', volume: 0.2 }));
const CRASH = [
  { from: 700, to: 90, secs: 0.6, at: 0, type: 'noise', volume: 0.9 },
  { from: 95, to: 38, secs: 0.35, at: 0, type: 'sine', volume: 0.9 },
];

defineGame({
  name: 'Timber!',
  about:
    'A tree falls away from you, and takes every neighbour with a notch along. Cut notches first, then bring down the whole row: the longer it is, the more it is worth. But anybody can make the last hit!',
  realm: 'arcade',
  costume: 'ranger',
  rating: 'everyone',
  music: 'sunny',
  players: { min: 2, max: 8, fill: 5 },
  duration: 210,
  use: [bounds({ size: [2 * EDGE - 1, 32], at: [0, 0, 1] }), shove({ button: 'secondary', every: 3, push: 8, up: 2, stun: 0.3 })],
  controls: [
    { key: 'Click', label: 'Chop' },
    { key: 'Right click', label: 'Shove' },
  ],
  tags: ['party', 'physics'],

  setup(game) {
    this.models(game);
    this.hill(game);
    const s = (game.state = { trees: [], falls: [], logs: [], best: null });
    const add = (p, k = 1) => s.trees.push({ p, k, state: 'gone', back: 0 });
    add([0, 0, -9.5], BIG);
    s.old = s.trees[0];
    for (let i = 0; i < 36; i++) {
      const row = Math.floor(i / 6);
      const p = [((i % 6) - 2.5) * 4.8 + (row % 2 ? 1.1 : -1.1) + rand(-0.45, 0.45), 0, row * 4.4 - 13 + rand(-0.35, 0.35)];
      if (V.flat(p, s.old.p) > 3.4 && chance(0.95)) add(p);
    }
    for (const t of s.trees) {
      t.near = s.trees.filter((o) => o !== t && V.flat(o.p, t.p) < REACH * t.k).map((o) => ({ o, d: way(t.p, o.p), far: V.flat(o.p, t.p) }));
      t.near.sort((a, b) => a.far - b.far);
      this.grow(game, t, 1);
    }
    // Bots: which trees a row can go on to, nearly straight.
    for (const t of s.trees) for (const n of t.near) n.next = n.o.near.filter((o) => Math.abs(between(n.d, o.d)) < 33);
    game.spawnPoints = Array.from({ length: 8 }, (_, i) => [(i - 3.5) * 1.9, 0.1, 14.4, 0]);
    for (const p of game.players) {
      p.give({ kind: 'melee', model: 'axe', damage: 0, range: 2.3, cooldown: 0.45, push: 0, stun: 0 });
      Object.assign(p.data, { breath: 1, puff: 0, best: 0, show: [], plan: null, nerve: randInt(3, 6) });
    }
  },
  models(game) {
    const cyl = (at, wide, long, color, more) => ({ shape: 'cyl', at, size: [wide, long, wide], color, ...more });
    const blob = (x, y, z, w, h, color = 'A') => ({ shape: 'rock', at: [x, y, z], size: [w, h, w], color });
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
        parts: [
          cyl([0, CUT / 2, 0], 0.62, CUT, bark),
          { shape: 'cone', at: [0, 0.2, 0], size: [1.05, 0.4, 1.05], color: bark },
          cyl([0, CUT, 0], 0.54, 0.03, PALE),
        ],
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
    // The shadow of a tree that is going to fall, from its stump to its top.
    game.model('shadow', {
      size: [2.6, 0.03, 6.6],
      parts: [
        { at: [0, 0, -2.05], size: [0.8, 0.03, 3.3], color: 'A' },
        { shape: 'cyl', at: [0, 0, -5], size: [2.6, 0.03, 2.6], color: 'A' },
      ],
    });
  },
  /** One sees a smooth hill, and walks on small steps under it. */
  hill(game) {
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
    const look = { color: GRASS, pattern: 'grass' };
    const size = [160, 4, (FOOT + 4 - TOP) / Math.cos(a)];
    game.spawn({ ...look, size, tilt: [a * DEG, 0, 0], pos: [0, (FOOT - mid) * STEEP - 4 * Math.cos(a), mid - 4 * Math.sin(a)] });
    game.spawn({ pos: [0, 0, TOP - 30], size: [160, high(TOP), 60], ...look });
    const fence = (x, z, turn) =>
      game.spawn({ model: 'fence', pos: on([x, 0, z]), turn, tilt: turn ? lean([0, 0, 1], a * DEG, turn) : null, color: '#8a6242' });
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
  grow(game, t, size = 0.1) {
    t.stump?.remove();
    t.wood = pick(['oak', 'oak', 'birch']);
    const [color, color2] = pick(LEAVES[t.wood]);
    Object.assign(t, { state: 'young', dmg: 0, need: t.k > 1 ? OLD : HITS, by: null, size, color });
    t.stump = game.spawn({ model: t.wood + '-stump' });
    t.top = game.spawn({ model: t.wood, turn: rand(360), color, color2 });
    this.swell(game, t);
  },
  swell(game, t) {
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
  weak: (o, t) => o.k === 1 && (o.dmg > 0 || t.k > 1),
  /** Which trees a falling one meets. */
  meets: (t, d) => t.near.filter((n) => n.o.state === 'up' && dot(n.d, d) > 0.3 && Math.abs(dot(n.d, right(d))) * n.far < WIDE * t.k).map((n) => n.o),
  /** It goes for a neighbour with a notch, when there is one nearly in this direction. */
  aim(t, d, most) {
    let best = d;
    for (const n of t.near) {
      if (n.o.state !== 'up' || !n.o.dmg || n.o.k > 1) continue;
      const by = Math.abs(between(d, n.d));
      if (by < most) [most, best] = [by, n.d];
    }
    return best;
  },
  /** Everything that would go down with it now. */
  row(t, d) {
    const list = [{ t, d }];
    for (const a of list)
      for (const o of this.meets(a.t, a.d)) {
        if (!this.weak(o, a.t)) break;
        if (!list.some((b) => b.t === o)) list.push({ t: o, d: this.aim(o, a.d, 35) });
      }
    return list;
  },
  /** The direction next to d in which no trunk is in the way. */
  free(t, d) {
    const bad = (e) =>
      t.near.some((n) => n.o.state === 'up' && n.far < 4.8 * t.k && dot(n.d, e) > 0 && Math.abs(dot(n.d, right(e))) * n.far < 0.4 + 0.4 * n.o.k);
    for (let by = 0; by < 90; by += 5) for (const k of [1, -1]) if (!bad(swing(d, k * by))) return swing(d, k * by);
    return d;
  },
  notch(game, t, power, d, by) {
    t.dmg += power;
    t.by ??= by;
    t.cut ??= game.spawn({ model: 'notch' });
    const tall = (0.12 + Math.min(0.2, t.dmg * 0.04)) * t.k;
    t.cut.size = [0.68 * t.k, tall, 0.68 * t.k];
    t.cut.pos = on(t.p, CUT * t.k - tall / 2);
    t.top.tilt = lean(d, (4 * t.dmg) / t.need, t.top.turn);
    t.top.during(0.25, { shake: 1 });
    game.synth(THUNK, on(t.p), { volume: 0.5 + power / 3 });
    if (t.k > 1) t.top.label = t.need > t.dmg ? 'The old giant: ' + (t.need - t.dmg) : null;
  },
  fell(game, t, d, run, fast = 0.3) {
    t.state = 'falls';
    t.body.remove();
    t.cut?.remove();
    t.cut = null;
    t.top.label = null;
    run.n++;
    run.open++;
    if (t.by && t.by !== run.by) run.from.push(t.by);
    run.by.gain(run.n + (t.k > 1 ? 9 : 0), run.n > 1 ? 'for tree ' + run.n + ' in a row' : '');
    game.synth(CREAK, on(t.p));
    const shade = game.spawn({ ...this.shade(t, d), color: '#4a1408' });
    game.state.falls.push({ t, d, run, shade, a: 4 / DEG, w: fast, meets: this.meets(t, d) });
  },
  shade: (t, d) => ({
    model: 'shadow',
    mat: 'ghost',
    pos: on(t.p, 0.06),
    size: [2.6 * t.k, 0.03, 6.6 * t.k],
    turn: turn(d),
    tilt: [Math.atan((high(go(t.p, d, 6.6 * t.k)[2]) - high(t.p[2])) / 6.6 / t.k) * DEG, 0, Math.atan(STEEP * d[0]) * DEG],
  }),
  /** true for as long as it falls. */
  falling(game, f, dt) {
    const { t, run } = f;
    const { k } = t;
    f.w += (3.2 / k) * Math.sin(f.a) * dt;
    f.a += f.w * dt;
    for (const o of f.meets) {
      const far = V.flat(o.p, t.p);
      if (TALL * k * Math.sin(f.a) < far - 0.9) continue;
      f.meets = f.meets.filter((m) => m !== o);
      if (o.state !== 'up') continue;
      if (!this.weak(o, t)) {
        this.notch(game, o, 1, f.d, run.by);
        f.to = this.free(t, f.d);
      }
      if (this.weak(o, t) ? !f.to : o.dmg >= o.need) this.fell(game, o, this.aim(o, f.d, 35), run, f.w * 0.8);
    }
    // One that is too strong turns it aside.
    if (f.to) f.d = swing(f.d, clamp(between(f.d, f.to), -140 * dt, 140 * dt));
    const foot = high(t.p[2]) + CUT * k;
    for (const p of game.players) {
      const v = V.sub(p.pos, t.p);
      const [s, off] = [dot(v, f.d), dot(v, right(f.d))];
      if (s < 0.3 || s > (TALL - 0.6) * k || Math.abs(off) > (s > 3.2 * k ? 1.3 : 0.65) * k) continue;
      if (foot + s / Math.tan(f.a) < p.pos[1] + 1.4) this.flat(game, p, run.by, V.scale(right(f.d), Math.sign(off) || 1));
    }
    const end = Math.PI / 2 + Math.atan((foot - on(go(t.p, f.d, 3.8 * k), THICK * k)[1]) / 3.8 / k);
    t.top.tilt = lean(f.d, Math.min(f.a, end) * DEG, t.top.turn);
    if (f.a < end) return true;
    this.land(game, f);
    return false;
  },
  land(game, { t, d, run, shade }) {
    const { k } = t;
    d = this.free(t, d);
    shade.remove();
    t.top.remove();
    Object.assign(t, { state: 'gone', back: k > 1 ? Infinity : game.time + rand(13, 20) });
    // The crown breaks up.
    for (const far of [3.9, 4.9, 5.9]) {
      const at = on(go(t.p, d, far * k), 0.8);
      game.fx('paint', at, { color: t.color, size: 1.5 * k });
      const bit = game.spawn({ model: 'leaves', pos: at, size: V.scale([1, 0.9, 1], rand(0.6, 1) * k), color: t.color, loose: true, bounce: 0.4 });
      bit.push([rand(-3, 3) + d[0] * 2, rand(2, 4), rand(-3, 3) + d[2] * 2]);
      game.after(rand(0.7, 1.3), () => {
        game.fx('paint', bit, { color: t.color, size: 0.8 });
        bit.remove();
      });
    }
    for (const far of [1, 2.5, 4]) game.fx('dust', on(go(t.p, d, far * k), 0.2), { size: 1.3 * k, color: '#b9a878' });
    game.synth(CRASH, on(go(t.p, d, 3)));
    for (const p of game.players) if (V.flat(p, t.p) < 13 * k) p.shake(0.3 * k);
    const log = { at: go(t.p, d, (GAP + LONG / 2) * k), d, long: LONG * k, r: THICK * k, wood: t.wood };
    for (const o of game.state.logs) if (apart(log, o) < log.r + o.r) this.split(game, o);
    this.log(game, log, run, { hop: 1.6 });
    if (!--run.open) this.done(game, run);
  },
  /** The last tree of a row lies. */
  done(game, { by, n, from }) {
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
  flat(game, p, by, d) {
    if (p.wait('down')) return;
    p.effect('down', 3.2);
    p.hit({ dir: d, push: 6, up: 0, stun: 1.7, sound: 'squish' });
    p.shake(1);
    game.fx('dust', p);
    if (by === p) game.feed(p.name + pick([' was under their own tree', ' has made a flat friend: themselves', ' forgot to look up']));
    else by.gain(2, 'on the head of ' + p.name);
  },

  // --- What lies on the ground ---
  log(game, o, run, { v = 0, hop = 0, n } = {}) {
    n ??= V.scale(right(o.d), right(o.d)[2] < 0 ? -1 : 1);
    const log = { ...o, run, n, v, hop, up: 0, roll: rand(360), rest: false, parts: [], old: game.time + 28 };
    log.thing = game.spawn({ model: o.wood + '-log', size: [2 * o.r, 2 * o.r, o.long], turn: turn(o.d), pos: on(o.at) });
    log.thing.pos = this.lie(log);
    game.state.logs.push(log);
    this.press(game, log);
  },
  /** Where its middle is. It lies as steep as the hill. */
  lie(o) {
    const [a, b] = ends(o).map((e) => high(e[2]));
    o.thing.tilt = [Math.atan((b - a) / o.long) * DEG, 0, o.roll];
    return [o.at[0], (a + b) / 2 + o.r + o.up, o.at[2]];
  },
  /** Old stumps and small trees under it are gone, and wood goes aside. */
  press(game, o) {
    for (const t of game.state.trees) {
      if (t.state === 'up' || t.state === 'falls' || !t.stump || near(o, t.p)[0] > o.r + 0.32) continue;
      if (t.state === 'young') t.top.remove();
      t.stump.remove();
      Object.assign(t, { stump: null, state: 'gone', back: Math.max(t.back, game.time + 8) });
      game.fx('dust', on(t.p));
    }
    for (const w of game.find('wood')) {
      const [far, at] = near(o, w.pos);
      if (far < o.r + 0.25) w.moveTo(on(go(at, far > 0.01 ? way(at, w.pos) : o.n, o.r + 0.4), 0.02), 0.1);
    }
  },
  rolling(game, o, dt) {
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
    o.at = go(o.at, o.n, o.v * dt);
    o.roll -= Math.sign(dot(o.n, V.dir(o.thing.turn - 90))) * ((o.v * dt) / o.r) * DEG;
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
  firm(game, o) {
    if (o.parts.length || game.players.some((p) => near(o, p.pos)[0] < o.r + 0.4)) return;
    const n = Math.ceil(o.long / 1.1);
    for (let i = 0; i < n; i++)
      o.parts.push(
        game.spawn({
          shape: 'none',
          solid: true,
          pos: on(go(o.at, o.d, ((i + 0.5) / n - 0.5) * o.long)),
          size: [1.9 * o.r, 1.95 * o.r, o.long / n],
          turn: o.thing.turn,
        }),
      );
  },
  /** A long one becomes two that roll away from who hits it, and a short one becomes wood. */
  split(game, o, p) {
    const s = game.state;
    s.logs = s.logs.filter((l) => l !== o);
    for (const t of [o.thing, ...o.parts]) t.remove();
    game.sound('break', on(o.at));
    game.fx('paint', on(o.at, 0.5), { color: PALE, size: 0.8 });
    if (p && o.long > 1.8) {
      const n = V.scale(right(o.d), Math.sign(dot(right(o.d), V.sub(o.at, p.pos))) || 1);
      const long = o.long / 2 - 0.1;
      for (const k of [-1, 1])
        this.log(game, { ...o, at: go(o.at, o.d, k * (long / 2 + 0.1)), long }, { by: p, n: 0, open: 0, from: [] }, { v: 2.6, n, hop: 1.5 });
      return;
    }
    const n = Math.max(1, Math.round((o.long * o.r) / 0.45));
    for (let i = 0; i < n; i++) {
      const at = go(o.at, o.d, ((i + 0.5) / n - 0.5) * o.long);
      const w = game.spawn({ model: 'wood', pos: on(at, 0.4), turn: rand(360), touch: true, tag: 'wood' });
      w.moveTo(on(go(at, V.dir(rand(360)), 0.4), 0.02), 0.25);
      w.remove(30);
    }
  },
  onTouch(game, { player: p, thing }) {
    if (p.stunned) return false;
    thing.remove();
    p.gain(1);
    p.sound('coin', { volume: 0.6 });
  },

  // --- The axe ---
  /** What one would hit now. */
  target(game, p) {
    const { trees, logs } = game.state;
    const list = trees.filter((t) => t.state === 'up').map((tree) => ({ tree, at: tree.p, far: V.flat(p, tree.p) - 0.3 * (tree.k - 1) }));
    for (const log of logs) {
      const [far, at] = near(log, p.pos);
      list.push({ log, at, far: far + 0.3 });
    }
    const worth = (o) => p.facing(o.at) - o.far;
    return list.filter((o) => o.far < 2.1 && p.facing(o.at) > 0.5).sort((a, b) => worth(b) - worth(a))[0];
  },
  onThrowHit: () => false,
  /** Every swing, also at a log that still rolls and is not solid yet. */
  onAction(game, { player: p, action }) {
    if (action !== 'primary' || p.stunned || game.state.over || !p.ready('axe', 0.43)) return;
    const d = p.data;
    const it = this.target(game, p);
    if (!it) return;
    if (d.puff > game.time) return p.tip('Out of breath');
    const power = d.breath > 0.97 ? 2 : 1;
    d.breath -= 0.34;
    if (d.breath < 0) Object.assign(d, { breath: 0, puff: game.time + 1.6 });
    game.fx('paint', on(V.lerp(it.at, p.pos, 0.25), 0.6), { color: PALE, size: 0.4 * power });
    if (it.log) return this.split(game, it.log, p);
    const { tree } = it;
    const d2 = way(p.pos, tree.p);
    this.notch(game, tree, power, d2, p);
    if (tree.dmg >= tree.need) this.fell(game, tree, this.aim(tree, d2, 18), { by: p, n: 0, open: 0, from: [] });
  },

  tick(game, dt) {
    const s = game.state;
    for (const p of game.players) {
      const d = p.data;
      if (d.puff > game.time || d.breath === 1) continue;
      d.breath = Math.min(1, d.breath + dt * 0.4);
      if (d.breath === 1) p.sound('tick', { volume: 0.5 });
    }
    // Who falls may push others, and those come to the list.
    const falls = s.falls;
    s.falls = [];
    for (const f of falls) if (this.falling(game, f, dt)) s.falls.push(f);
    for (const o of s.logs) {
      if (!o.rest) this.rolling(game, o, dt);
      else this.firm(game, o);
      if (game.time > o.old) this.split(game, o);
    }
    for (const t of s.trees) {
      if (t.state === 'gone' && game.time > t.back && !s.logs.some((o) => near(o, t.p)[0] < 1.2)) this.grow(game, t);
      if (t.state !== 'young' || (t.size > 0.85 && game.players.some((p) => V.flat(p, t.p) < 0.8))) continue;
      t.size = Math.min(1, t.size + dt / 6);
      this.swell(game, t);
    }
    if (!s.late && game.timeLeft < 40 && s.old.state === 'up') {
      s.late = true;
      s.old.need = Math.min(OLD, s.old.dmg + 10);
      s.old.top.label = 'The old giant: ' + (s.old.need - s.old.dmg);
      game.synth(CREAK);
      game.banner('The old giant is cracking', { sub: 'It takes every tree in its way along. Who makes the last hit?', color: '#ff9b42', secs: 3.5 });
    }
    if (s.over && !s.falls.length) game.end({ reason: s.best ? 'The longest row: ' + s.best.n + ' trees, by ' + s.best.name : '' });
    for (const p of game.players) if (p.ready('show', 0.1)) this.show(game, p);
  },
  /** What falls now still counts. */
  onTimeUp(game) {
    game.state.over = true;
  },
  /** Only for oneself: where the tree in front would fall, and what would go down with it. */
  show(game, p) {
    const { show } = p.data;
    const tree = !p.isBot && !p.stunned && this.target(game, p)?.tree;
    const row = tree ? this.row(tree, this.aim(tree, way(p.pos, tree.p), 18)).slice(0, 8) : [];
    row.forEach(({ t, d }, i) => {
      show[i] ??= game.spawn({ model: 'shadow', only: p, color: '#ffe14d', mat: 'ghost' });
      Object.assign(show[i], this.shade(t, d), { hidden: false });
    });
    for (const t of show.slice(row.length)) t.hidden = true;
    p.data.row = row.length;
    // Smoother than five times a second.
    if (!p.isBot) p.hud(this.hud(game, p));
  },
  hud(game, p) {
    const d = p.data;
    const puff = d.puff > game.time;
    const n = d.row ?? 0;
    const bar = (w, color) => ({ kind: 'box', x: (w - 18) / 2, y: 76, w, h: 1.2, color });
    return {
      crosshair: false,
      objective:
        n > 1
          ? n + ' trees will fall'
          : n
            ? 'It falls away from you. Cut notches into the trees behind it'
            : 'Cut notches into a row of trees, then bring down the first one',
      lines: d.best > 1 ? ['Your longest row: ' + d.best] : [],
      draw: [
        bar(18, '#2b2620'),
        bar(Math.max(0.1, 18 * d.breath), puff ? '#ff5d5d' : d.breath > 0.97 ? '#ffd23f' : '#f3ead8'),
        { kind: 'text', x: 0, y: 77.5, size: 1.9, text: puff ? 'Out of breath' : d.breath > 0.97 ? 'Strong hit' : '', color: '#fff6e0' },
      ],
    };
  },

  // --- Bots ---
  bot(game, bot) {
    const s = game.state;
    const d = bot.data;
    for (const f of s.falls) {
      const v = V.sub(bot.pos, f.t.p);
      const [far, off] = [dot(v, f.d), dot(v, right(f.d))];
      if (far > 0.2 && far < 7.5 * f.t.k && Math.abs(off) < 1.6 * f.t.k && chance(0.5))
        return bot.goTo(on(go(bot.pos, right(f.d), (Math.sign(off) || 1) * 2.5 * f.t.k)), { run: true, near: 0.3 });
    }
    let { plan } = d;
    if (!plan || game.time > plan.until || (plan.log ? !s.logs.includes(plan.log) : plan.row.some((t) => t.state !== 'up'))) {
      if (!bot.ready('think', rand(0.4, 0.8))) return;
      plan = d.plan = this.plan(game, bot);
    }
    const w = bot.nearest(game.find('wood'));
    if (w && bot.distance(w) < 3) return bot.goTo(w, { run: true, near: 0.2 });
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
    const stand = go(t.p, plan.d, -1 - 0.35 * t.k);
    if (V.flat(bot, stand) > 0.55) return bot.goTo(on(stand), { run: V.flat(bot, stand) > 2, near: 0.35 });
    this.strike(game, bot, t.p, 2.4);
  },
  strike(game, bot, at, reach) {
    if (V.flat(bot, at) > reach) return bot.goTo(on(at), { run: V.flat(bot, at) > 3.5, near: reach - 0.15 });
    bot.stop();
    bot.lookAt(on(at, 0.8));
    const { breath } = bot.data;
    if (bot.facing(at) > 0.9 && (breath > 0.97 || (breath > 0.4 && chance(0.12)))) bot.press('primary');
  },
  /** What brings the most points in a second: a row near by with the notches that it has, or a log. */
  plan(game, bot) {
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
        if (t.k > 1) {
          // Nobody wants to do the work for the last hit of somebody else.
          if (t.need - t.dmg < 12) take(25, secs, { row, d: first.d });
          break;
        }
        take(1, secs, { row, d: first.d });
        for (let n = first; n && row.length < bot.data.nerve;) {
          row.push(n.o);
          secs += n.o.dmg ? 0.1 : 2;
          if (n.o.state !== 'up' || n.o.k > 1) break;
          take((row.length * (row.length + 1)) / 2, secs, { row: [...row], d: first.d });
          const open = n.next.filter((o) => o.o.state === 'up' && !row.includes(o.o));
          n = open.find((o) => o.o.dmg) ?? open[0];
        }
      }
    return best;
  },
});
