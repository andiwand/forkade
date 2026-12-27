// Wrong Floor: one lift, and behind its doors is always another tiny rule. What stands there shows it, and the doors are the clock.
const S = 6; // half of the cabin
const DOOR = 2.7; // half of the way out
const HALL = -8.4; // where the sign of a floor stands
const COLORS = { red: ['#ff4d4d', 'dots'], blue: ['#3f8cff', 'stripes'], yellow: ['#ffd23f', 'checker'], green: ['#3fbf6a', 'none'] };
const RIGHT = '#5dff8f';
const WRONG = '#ff5d5d';
const inside = (p) => [clamp(p[0], -S + 0.8, S - 0.8), 0, clamp(p[2], -S + 0.8, S - 0.8)];
const others = (game, p) => game.players.filter((o) => o !== p);
const near = (game, p, r) => others(game, p).filter((o) => V.flat(o, p) < r);
/** Things of a floor. They go when the doors are shut. */
const put = (game, ...list) => list.map((o) => game.spawn({ tag: 'floor', ...o }));

/** What a floor may have. say: the rule. secs. name, wall, rug: its looks. sign: what stands in the door. props: beside it.
 *  open, step, tick (true: this one is out), ok (who is right at this moment), bot. quick: also in the basement.
 *  min: so many players. k is what it notes. */
const FLOORS = {
  color: {
    ...{ name: 'Disco', secs: 7, quick: true, wall: '#4b3a8f', props: ['jukebox', 'lamp'] },
    say: (k) => (k.not ? 'NOT on ' : 'Stand on ') + k.want,
    open(game, k) {
      const all = Object.keys(COLORS);
      k.want = pick(all);
      k.not = chance(0.3);
      const rest = all.filter((n) => n !== k.want);
      // Up to four people for each good tile.
      const good = Math.ceil(game.players.length / 4);
      const list = shuffle(Array.from({ length: 16 }, (_, i) => (i < good === k.not ? pick(rest) : k.want)));
      k.tiles = list.map((data, i) => {
        const [color, pattern] = COLORS[data];
        return put(game, { pos: [((i % 4) - 1.5) * 2.95, 0.03, (Math.floor(i / 4) - 1.5) * 2.95], size: [2.8, 0.05, 2.8], color, pattern, data })[0];
      });
      put(game, { pos: [0, 0.1, HALL], size: [2.7, 2.7, 0.3], color: COLORS[k.want][0], mat: 'glow' });
      if (k.not) put(game, { model: 'cross', pos: [0, 0, HALL + 0.3], size: [2.9, 2.9, 0.2] });
    },
    good: (k, t) => (t.data === k.want) !== k.not,
    ok: (game, k, p) => k.tiles.some((t) => FLOORS.color.good(k, t) && Math.abs(p.pos[0] - t.pos[0]) < 1.5 && Math.abs(p.pos[2] - t.pos[2]) < 1.5),
    bot(game, k, b) {
      const t = b.nearest(k.tiles.filter((t) => this.good(k, t)));
      b.goTo(V.add(t.pos, [((b.id % 3) - 1) * 0.6, 0, ((b.id % 2) - 0.5) * 0.8]), { run: true, near: 0.3 });
      if (this.ok(game, k, b)) push(game, b);
    },
  },
  still: {
    ...{ name: 'Museum', secs: 6, quick: true, wall: '#7a3b52', rug: ['#8f2f4a', 'carpet'], props: ['painting', 'plant'] },
    say: () => "Don't move",
    sign: [{ model: 'stop', pos: [0, 0, HALL], size: [2.7, 2.7, 0.4] }],
    tick: (game, k, p) => game.time > k.at + k.grace && p.pace > 0.9,
    bot(game, k, b) {
      b.stop();
      if (game.time > k.at + k.grace) push(game, b);
    },
  },
  high: {
    ...{ name: 'Hall of Fame', secs: 9, wall: '#a8741f', rug: ['#c9962f', 'tiles'], props: ['trophy', 'flag'] },
    say: () => 'Be the highest',
    sign: [
      { model: 'arrow', pos: [0, 0.2, HALL], size: [1.7, 2.6, 0.4], color: '#ffd23f' },
      { model: 'person', pos: [-1.7, 1, HALL], size: [0.9, 1.6, 0.6] },
      { shape: 'cyl', pos: [-1.7, 0, HALL], size: [1.3, 1, 1.3], color: '#fff3e0' },
    ],
    open(game, k) {
      // It comes up through the floor and lifts who stands there.
      for (let i = 1; i <= 6; i++) {
        const w = 7.6 - i;
        const [t] = put(game, { shape: 'cyl', pos: [0, -0.4 * i, 0], size: [w, 0.4 * i, w], color: i % 2 ? '#d94f6a' : '#fff3e0', solid: true });
        t.moveTo([0, 0, 0], 0.8);
      }
      k.high = {};
    },
    tick(game, k, p) {
      // A jump doesn't count.
      if (p.onGround) k.high[p.id] = p.pos[1];
    },
    ok: (game, k, p) => k.high[p.id] > 0.3 && k.high[p.id] > Math.max(...Object.values(k.high)) - 0.2,
    bot(game, k, b) {
      b.goTo([0, 2.4, 0], { run: true, near: 0.5 });
      if (b.pos[1] > 0.7) push(game, b);
    },
  },
  duck: {
    ...{ name: 'Toy Shop', secs: 8, wall: '#2f8fa8', rug: ['#7fd0de', 'dots'], props: ['ball', 'crate'] },
    say: () => 'Touch the duck',
    sign: [{ model: 'duck', pos: [0, 0, HALL], size: [2.6, 2.8, 2.6], turn: 150 }],
    open(game, k) {
      [k.duck] = put(game, { model: 'duck', pos: [rand(-3, 3), 0, rand(-4, 0)], size: [0.95, 1, 1.05] });
      Object.assign(k, { way: rand(360), done: new Set() });
    },
    step(game, k, dt) {
      // It runs from the nearest one, and from the wall.
      const at = k.duck.pos;
      const foe = game.players.filter((p) => !k.done.has(p)).sort((a, b) => V.flat(a, at) - V.flat(b, at))[0];
      const away = foe ? V.norm(V.sub(at, foe.pos)) : [0, 0, 0];
      const [x, , z] = V.norm(V.add(V.add(away, V.scale(at, -0.16)), V.scale(V.dir((k.way += rand(-20, 20))), 0.7)));
      k.duck.moveTo(inside(V.add(at, [x * 4.4 * dt, 0, z * 4.4 * dt])), dt, V.turn([0, 0, 0], [x, 0, z]));
    },
    tick(game, k, p) {
      if (k.done.has(p) || V.flat(p, k.duck) > 1.15) return;
      k.done.add(p);
      game.sound('squish', k.duck);
      game.fx('sparks', k.duck, { color: '#ffd23f' });
      if (k.done.size === 1) p.gain(1, 'You were the first');
      k.duck.pos = inside([-p.pos[0], 0, -p.pos[2]]);
    },
    ok: (game, k, p) => k.done.has(p),
    bot(game, k, b) {
      if (k.done.has(b)) push(game, b);
      else b.goTo(k.duck, { run: true, near: 0 });
    },
  },
  pairs: {
    ...{ name: 'Ballroom', secs: 7, quick: true, min: 3, wall: '#a34d7c', rug: ['#e9b7cf', 'checker'], props: ['piano', 'candelabra'] },
    say: () => 'Two by two',
    sign: [
      { model: 'person', pos: [-0.95, 0, HALL], size: [1.3, 2.4, 0.8] },
      { model: 'person', pos: [0.95, 0, HALL], size: [1.3, 2.4, 0.8] },
      { model: 'heart', pos: [0, 1.9, HALL + 0.4], size: [0.8, 0.8, 0.3], color: '#ff4d7d', mat: 'glow' },
    ],
    ok(game, k, p) {
      const l = near(game, p, 1.7);
      return l.length === 1 && near(game, l[0], 1.7).length === 1;
    },
    bot(game, k, b) {
      if (this.ok(game, k, b)) return b.stop();
      // To somebody who has nobody; out of a crowd first.
      const to = b.nearest(others(game, b).filter((o) => !near(game, o, 1.7).some((q) => q !== b)));
      if (near(game, b, 1.7).length > 1) {
        push(game, b);
        const rest = others(game, b).filter((o) => o !== to);
        seek(b, (q) => Math.min(3, ...rest.map((o) => V.flat(o, q))));
      } else if (to) b.goTo(to, { run: true, near: 1 });
    },
  },
  bar: {
    ...{ name: 'Gym', secs: 9, wall: '#3f7d5a', rug: ['#5fae7d', 'grid'], props: ['barrel', 'bench'] },
    say: () => 'Jump over it',
    sign: [
      { model: 'person', pos: [0, 0.85, HALL], size: [1.1, 1.75, 0.7] },
      { model: 'roller', pos: [0, 0.1, HALL], size: [0.5, 0.5, 4.4], turn: 90, color: '#ff4d4d' },
    ],
    open(game, k) {
      k.turn = rand(360);
      [k.bar] = put(game, { model: 'roller', pos: [0, 0.04, 0], size: [0.34, 0.34, S * 2 - 0.4], turn: k.turn, color: '#ff4d4d' });
      put(game, { shape: 'cyl', pos: [0, 0.03, 0], size: [0.9, 0.6, 0.9], color: '#ffd23f', mat: 'metal' });
      Object.assign(k, { low: {}, up: {} });
    },
    step(game, k, dt) {
      const age = game.time - k.at;
      k.pace = age < 1.4 ? 0 : (50 + age * 11) * (0.85 + k.late * 0.4);
      k.bar.moveTo(k.bar.pos, dt, (k.turn += k.pace * dt));
    },
    tick(game, k, p) {
      const d = V.dir(k.turn);
      const at = k.low[p.id];
      // Pictures and jumps take a moment through the net: a jump just before or after it counts as well.
      if (p.pos[1] > 0.25) {
        k.low[p.id] = null;
        k.up[p.id] = game.time + 0.2;
      } else if (at) return game.time - at > 0.2;
      else if (k.pace && game.time > (k.up[p.id] ?? 0) && Math.abs(d[0] * p.pos[2] - d[2] * p.pos[0]) < 0.3) k.low[p.id] = game.time;
    },
    bot(game, k, b) {
      const far = Math.hypot(b.pos[0], b.pos[2]);
      if (far < 2.5 || far > 5) return b.goTo(V.scale(V.norm([b.pos[0] || 1, 0, b.pos[2]]), 3.8), { near: 0.4 });
      b.stop();
      const wait = ((((V.turn([0, 0, 0], b) - k.turn) % 180) + 180) % 180) / (k.pace || 1);
      if (k.pace && wait < 0.36) b.press('jump');
      else if (wait > 1) push(game, b);
    },
  },
  bomb: {
    ...{ name: 'Fireworks', secs: 8, quick: true, wall: '#3d4a7a', rug: ['#59659c', 'planks'], props: ['barrel', 'crate'] },
    say: (k, p) => (FLOORS.bomb.has(k, p) ? 'Get rid of it!' : 'Run from the bomb'),
    sign: [{ model: 'bomb', pos: [0, 0, HALL], size: [2.4, 2.7, 2.4], shake: 0.15 }],
    open(game, k) {
      const first = shuffle([...game.players]).slice(0, Math.ceil(game.players.length / 3));
      k.bombs = put(game, ...first.map((data) => ({ model: 'bomb', size: [0.7, 0.8, 0.7], shake: 0.3, data })));
      for (const t of k.bombs) t.attach(t.data, [0, 1.95, 0]);
    },
    has: (k, p) => k.bombs.some((t) => t.data === p),
    step(game, k) {
      for (const t of k.bombs) {
        const to = !t.data.wait('pass') && near(game, t.data, 1.1).find((o) => !this.has(k, o));
        if (!to) continue;
        t.data = to;
        // One can't get it back at once.
        to.effect('pass', 0.8);
        t.attach(to, [0, 1.95, 0]);
        game.sound('pop', to);
      }
    },
    ok: (game, k, p) => !FLOORS.bomb.has(k, p),
    bot(game, k, b) {
      if (this.has(k, b)) return b.goTo(b.nearest(others(game, b).filter((o) => !this.has(k, o))), { run: true, near: 0 });
      seek(b, (q) => Math.min(5, ...k.bombs.map((t) => V.flat(t.data, q))));
      push(game, b);
    },
  },
};

/** A bot runs to the best of some places around it. */
function seek(b, worth) {
  let [top, to] = [-Infinity, b.pos];
  for (const q of [b.pos, ...[...V.ring(2, 8), ...V.ring(4, 8)].map((q) => inside(V.add(b.pos, q)))]) {
    const v = worth(q) - V.flat(q, b) * 0.12;
    if (v > top) [top, to] = [v, q];
  }
  b.goTo(to, { run: true, near: 0.2 });
}
/** A bot shoves who is right beside it, now and then. */
function push(game, b) {
  const o = b.nearest(others(game, b));
  if (V.flat(o, b) > 1.7 || b.wait('shove') || !chance(0.35)) return;
  b.lookAt(o);
  if (b.facing(o) > 0.6) b.press('primary');
}

defineGame({
  name: 'Wrong Floor',
  about:
    'The lift stops at one wrong floor after the other. Each has a tiny rule: stand on red, touch the duck, do not move! Follow it until the doors are shut, and you get a point. A little shove is allowed. Down in the basement everything is faster and counts double.',
  realm: 'manor',
  camera: 'top',
  costume: 'own',
  rating: 'everyone',
  music: 'quirky',
  players: { min: 2, max: 8, fill: 6 },
  duration: 0,
  use: [shove({ button: 'primary', push: 7, up: 2, stun: 0, every: 1.6 }), bounds({ size: [S * 2, S * 2] })],
  settings: { floors: { type: 'number', label: 'Floors before the basement', default: 9, min: 3, max: 16, step: 1 } },
  controls: [
    { key: 'Click', label: 'Shove' },
    { key: 'Space', label: 'Jump' },
  ],
  tags: ['reaction', 'party'],

  setup(game) {
    game.world({
      sky: { top: '#241a45', bottom: '#4a3570', stars: false, clouds: false },
      fog: { color: '#33254f', near: 40, far: 90 },
      ambient: { sky: '#fff0e0', ground: '#b08a9a', intensity: 1.7 },
      exposure: 1.2,
    });
    this.models(game);
    const s = (game.state = { i: 0, k: null, note: '', bag: [], doors: [], moving: [] });
    const add = (pos, size, more) => game.spawn({ pos, size, ...more });
    const wood = { color: '#8a4b38', pattern: 'planks' };
    const gold = { color: '#ffc94d', mat: 'metal' };
    const glow = { color: '#fff0c4', mat: 'glow' };
    const W = S + 0.2;
    // The cabin: a high wall with the doors, and low ones, so that everybody sees everything.
    game.block([0, -0.8, 0], [S * 2 + 0.6, 0.8, S * 2 + 0.6], '#caa27a', { pattern: 'tiles' });
    add([0, -0.9, S + 0.38], [S * 2 + 0.9, 0.85, 0.14], gold);
    add([0, 3.6, -W], [DOOR * 2, 2.1, 0.3], wood);
    add([0, 5.7, -W], [S * 2 + 0.7, 0.2, 0.5], gold);
    add([0, 3.5, -S], [DOOR * 2 + 0.48, 0.2, 0.22], gold);
    for (const k of [-1, 1]) {
      const w = S - DOOR;
      add([k * (DOOR + w / 2), 0, -W], [w, 5.7, 0.3], wood);
      add([k * W, 0, 0], [0.24, 0.8, S * 2 + 0.6], wood);
      add([k * W, 0.8, 0], [0.34, 0.12, S * 2 + 0.7], gold);
      add([k * (DOOR + 0.12), 0, -S], [0.24, 3.5, 0.2], gold);
      add([k * W, 0, -W], [0.5, 6, 0.5], { shape: 'cyl', ...gold });
      add([k * W, 0, W], [0.5, 1.2, 0.5], { shape: 'cyl', ...gold });
      add([k * W, 1.15, W], [0.55, 0.55, 0.55], { shape: 'sphere', ...glow, light: { color: '#ffdf9e', power: 6, range: 9 } });
      // A window on each side of the doors. Lights go by there, and beams of the shaft beside the lift.
      add([k * 4.4, 0.9, -S - 0.02], [1.3, 2.7, 0.06], { color: '#171029' });
      for (const x of [-0.7, 0.7]) add([k * 4.4 + x, 0.8, -S], [0.12, 2.9, 0.16], gold);
      for (const y of [0.8, 3.6]) add([k * 4.4, y, -S + 0.01], [1.52, 0.12, 0.18], gold);
      s.moving.push([add([k * 4.4, 1, -S + 0.03], [1.2, 0.35, 0.05], glow), 0.95, 3.2]);
      const beam = add([k * 9.5, -9, -3], [0.7, 0.7, 11], { color: '#5b4a86', pattern: 'bricks' });
      for (const z of [-7, -3, 1]) add([k * 9.12, -8.8, z], [0.1, 0.3, 0.8], { ...glow, on: beam });
      s.moving.push([beam, -9, 7]);
      s.doors.push(add([(k * DOOR) / 2, 0, -S - 0.42], [DOOR, 3.6, 0.12], { color: '#e8cf9a', pattern: 'stripes' }));
    }
    // A lamp for each floor. The last one is the basement.
    const n = game.settings.floors + 1;
    s.lamps = Array.from({ length: n }, (_, i) =>
      add([(i - (n - 1) / 2) * Math.min(0.5, 5 / n), 5.2, -S], [0.26, 0.26, 0.26], { shape: 'sphere', color: '#4a2f3a', mat: 'glow' }),
    );
    // The hall behind the doors, which looks different on every floor.
    s.hall = [add([0, 0, -11.2], [11, 4.6, 0.3]), ...[-1, 1].map((k) => add([k * 5.4, 0, -8.9], [0.3, 4.6, 4.6]))];
    add([0, -0.3, -8.9], [11, 0.3, 4.6], { color: '#a98568', pattern: 'planks' });
    add([0, 3.4, -6.9], [0.2, 0.2, 0.2], { shape: 'none', light: { color: '#fff0d0', power: 8, range: 9 } });
    game.spawnPoints = V.ring(3.5, 8, 0.1);
    for (const p of game.players) {
      p.camera({ at: [0, 10.9, 14], to: [0, 1.6, -1.3], fov: 46 });
      // Only one's own.
      add([0, 0, 0], [0.6, 0.6, 0.6], { model: 'mark', only: p, bob: 0.1 }).attach(p, [0, 2.05, 0]);
    }
  },
  /** First the size of all of it, then its parts: [shape, at, size, colour, turn]. */
  models(game) {
    const model = (name, [size, ...parts]) =>
      game.model(name, { size, solid: null, parts: parts.map(([shape, at, size, color, turn = [0, 0, 0]]) => ({ shape, at, size, color, turn })) });
    const both = (f) => [-1, 1].map(f);
    const [yellow, white, flat] = ['#ffd23f', '#fffbe8', [90, 0, 0]];
    model('duck', [
      [0.8, 0.85, 0.9],
      ['sphere', [0, 0.27, 0.05], [0.68, 0.54, 0.8], yellow],
      ['cone', [0, 0.42, 0.42], [0.3, 0.34, 0.2], yellow, [35, 0, 0]],
      ['sphere', [0, 0.63, -0.2], [0.44, 0.44, 0.44], yellow],
      ['sphere', [0, 0.58, -0.42], [0.24, 0.1, 0.24], '#ff7a2d'],
      ...both((x) => ['sphere', [x * 0.13, 0.7, -0.37], [0.09, 0.11, 0.07], '#241c3d']),
      ...both((x) => ['sphere', [x * 0.32, 0.3, 0.08], [0.14, 0.32, 0.5], '#f5b92e']),
    ]);
    model('person', [
      [0.9, 1.6, 0.5],
      ['sphere', [0, 1.3, 0], [0.58, 0.58, 0.5], white],
      ['cyl', [0, 0.68, 0], [0.62, 0.62, 0.44], white],
      ...both((x) => ['cyl', [x * 0.38, 0.72, 0], [0.16, 0.56, 0.18], white, [0, 0, x * 14]]),
      ...both((x) => ['cyl', [x * 0.16, 0.2, 0], [0.22, 0.42, 0.26], white]),
    ]);
    model('arrow', [
      [1.7, 2.6, 0.4],
      ['box', [0, 0.75, 0], [0.7, 1.5, 0.3], yellow],
      ['cone', [0, 2, 0], [1.7, 1.2, 0.4], yellow],
    ]);
    model('mark', [
      [0.4, 0.4, 0.4],
      ['cone', [0, 0.2, 0], [0.4, 0.4, 0.4], yellow, [180, 0, 0]],
    ]);
    model('cross', [[2.9, 2.9, 0.2], ...both((x) => ['box', [0, 1.45, x * 0.02], [0.42, 3.5, 0.14], white, [0, 0, x * 45]])]);
    model('stop', [
      [2.7, 2.7, 0.4],
      ['cyl', [0, 1.35, 0], [2.7, 0.24, 2.7], white, flat],
      ['cyl', [0, 1.35, 0.04], [2.4, 0.26, 2.4], '#ff3b3b', flat],
      ['box', [0, 1.35, 0.12], [1.7, 0.5, 0.2], white],
    ]);
    model('roller', [
      [0.34, 0.34, 11.6],
      ['cyl', [0, 0.17, 0], [0.34, 11.6, 0.34], 'A', flat],
      ...[-5, -3.6, -2.2, 2.2, 3.6, 5].map((z) => ['cyl', [0, 0.17, z], [0.37, 0.6, 0.37], white, flat]),
    ]);
  },
  start(game) {
    this.ride(game);
  },

  doors(game, open, secs) {
    game.state.doors.forEach((t, i) => t.moveTo([(i ? 1 : -1) * DOOR * (open ? 1.47 : 0.5), 0, t.pos[2]], secs));
  },
  /** Which floors fit for so many people. */
  list: (game, deep) => Object.keys(FLOORS).filter((n) => (!deep || FLOORS[n].quick) && game.players.length >= (FLOORS[n].min ?? 1)),
  ride(game) {
    const s = game.state;
    if (s.i >= game.settings.floors) return this.basement(game);
    s.lamps[s.i++].color = '#ffd23f';
    if (!s.bag.length) s.bag = shuffle(this.list(game)).filter((n) => n !== s.last);
    const id = (s.last = s.bag.pop());
    const late = (s.i - 1) / game.settings.floors;
    const secs = 2 - late * 0.7;
    this.move(game, secs);
    this.dress(game, FLOORS[id]);
    game.after(secs, () => this.open(game, id, FLOORS[id].secs * (1 - late * 0.35), () => this.ride(game)));
  },
  /** Lights and beams go by, and it hums. */
  move(game, secs) {
    game.sound('whoosh', null, { volume: 0.4 });
    for (const [t, low, high] of game.state.moving) {
      const [x, , z] = t.pos;
      for (let i = 0; i < 3; i++)
        game.after((i * secs) / 3, () => {
          t.pos = [x, low, z];
          t.moveTo([x, high, z], secs / 3 - 0.05);
        });
      game.after(secs, () => (t.pos = [x, -9, z]));
    }
  },
  /** What one sees behind the doors, and the carpet. The doors are shut meanwhile. */
  dress(game, look) {
    game.clear('look');
    for (const t of game.state.hall) t.color = look.wall;
    for (const k of [-1, 1]) look.props.forEach((model, i) => game.spawn({ model, pos: [k * 2.6, 0, i ? -7.5 : -9.9], turn: 180, tag: 'look' }));
    if (look.rug) game.spawn({ size: [S * 2 - 0.2, 0.03, S * 2 - 0.2], color: look.rug[0], pattern: look.rug[1], tag: 'look' });
  },
  /** Seven quick rules without a ride. They count twice, and the last one four times. */
  basement(game) {
    const s = game.state;
    s.deep = true;
    s.lamps[s.i].color = '#ff4d4d';
    this.move(game, 2.5);
    this.dress(game, { wall: '#7a2f2a', rug: ['#8a5a50', 'bricks'], props: ['machine', 'gear'] });
    game.music('boss');
    s.note = 'Basement: double points';
    const next = (n, last) => {
      if (n > 7) return game.end({ reason: 'Everybody out' });
      const id = pick(this.list(game, true).filter((x) => x !== last));
      const then = () => {
        s.note = n === 6 ? 'The last one: 4 points' : '';
        game.after(n === 6 ? 1.6 : 0.7, () => next(n + 1, id));
      };
      this.open(game, id, n === 7 ? 5 : 3.8 - n * 0.1, then, n === 7 ? 4 : 2);
    };
    game.after(2.6, () => next(1));
  },

  open(game, id, secs, then, worth = 1) {
    const f = FLOORS[id];
    const late = Math.min(1, game.state.i / game.settings.floors);
    const k = { f, then, worth, late, at: game.time, end: game.time + secs, grace: Math.min(1.4, secs * 0.38), out: new Set(), tick: 3 };
    for (const p of game.players) Object.assign(p.data, { think: game.time + rand(0.35, 1.1), fool: chance(0.1) });
    f.open?.(game, k);
    if (f.sign) put(game, ...f.sign);
    game.state.k = k;
    game.sound('bell');
    // Open at once, and then slowly shut: that is the clock.
    this.doors(game, true, 0.35);
    game.after(0.4, () => this.doors(game, false, secs - 0.4));
  },
  tick(game, dt) {
    const { k } = game.state;
    if (!k) return;
    k.f.step?.(game, k, dt);
    for (const p of game.players) {
      p.nameHidden = !!k.f.has?.(k, p); // A bomb is in its place.
      if (k.out.has(p)) continue;
      if (k.f.tick?.(game, k, p)) {
        k.out.add(p);
        p.glow = WRONG;
        p.push([0, 6, 0]);
        game.sound('error', p);
        game.fx('smoke', p);
      } else p.glow = !k.f.ok || k.f.ok(game, k, p) ? RIGHT : null; // Nobody has to guess.
    }
    const left = k.end - game.time;
    if (left < k.tick * 0.5 && left > 0) {
      k.tick--;
      game.sound('tick');
    }
    if (left <= 0) this.shut(game, k);
  },
  shut(game, k) {
    game.state.k = null;
    for (const p of game.players) {
      const ok = !k.out.has(p) && (k.f.ok?.(game, k, p) ?? true);
      p.nameHidden = false;
      p.glow = ok ? RIGHT : WRONG;
      if (ok) p.gain(k.worth);
      p.sound(ok ? 'ding' : 'lose');
    }
    game.after(0.6, () => {
      if (!game.state.k) for (const p of game.players) p.glow = null;
    });
    game.clear('floor');
    k.then();
  },
  hud(game, p) {
    const { k, i, last, deep, note } = game.state;
    const out = k?.out.has(p);
    const text = !k ? note : out ? 'Out! You can still shove' : k.f.say(k, p);
    return {
      lines: [deep ? 'The basement' : i ? 'Floor ' + i + ' of ' + game.settings.floors + ': ' + FLOORS[last].name : 'Going down'],
      crosshair: false,
      // On the wall over the doors.
      draw: [{ kind: 'text', x: 0, y: 17, size: out || !k ? 5 : 7, text, color: out || !k ? '#ffb3a8' : '#ffe07a' }],
    };
  },

  bot(game, bot) {
    const { k } = game.state;
    if (!k) return bot.wander({ around: [0, 0, 0], radius: 4 });
    if (game.time < bot.data.think) return;
    // Now and then somebody has not understood.
    if (bot.data.fool) return bot.wander({ around: [0, 0, 0], radius: 5, run: true });
    k.f.bot(game, k, bot);
  },
});
