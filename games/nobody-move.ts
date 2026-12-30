// Nobody Move: the pies fly only as fast as people walk. All hang in the air until somebody takes a step.
const LANES = 5;
const LANE = 2.5;
const W = 20; // how far the pies fly
const EDGE = (LANES * LANE) / 2; // here the floor with the pies ends, and the safe side begins
const COUNTER = EDGE + 2.5;
const FLY = 0.85;
const HIT = 0.7; // less than it looks, so near misses are misses
/** How fast time runs when everybody walks. */
const FASTEST = 3.5;
/** An order: so many crossings for each player. */
const EACH = 3;
/** What goes out, and how big it is in the hands. */
const MENU = [
  ['Spaghetti', 'spaghetti', [0.75, 0.5, 0.75]],
  ['Cheese', 'cheese', [0.7, 0.5, 0.7]],
  ['Tea', 'teapot', [0.75, 0.6, 0.6]],
  ['Pudding', 'pudding', [0.7, 0.6, 0.7]],
  ['The birthday cake', 'cake', [0.8, 0.75, 0.8]],
];
const PLATES = ['plates', [0.65, 0.4, 0.65]];
const OUCH = ['Mmh, cherry!', 'My face!', 'Needs sugar', 'Yummy!', 'Who threw that?', 'I ordered soup!'];
const laneZ = (i) => (i - (LANES - 1) / 2) * LANE;
const onFloor = (p: Player) => Math.abs(p.pos[2]) < EDGE;

defineGame({
  name: 'Nobody Move',
  about:
    'Pies fly through the canteen, but only while somebody walks. When all stand still, they hang in the air. Bring five orders across together, before the time is up!',
  story: `
    You are waiters in a canteen where pies fly across the floor, but time runs only while somebody walks.
    Aim: bring all the orders across together, before the time for each of them is up.

    1. Food goes from the kitchen to the guests, and dirty plates go back. Whoever has crossed carries the next thing the other way.
    2. Ovens throw pies along the lanes between the two sides. The more people walk there, the faster the pies fly.
    3. When all stand still, the pies hang in the air, and the music stops. One can look, and plan the next steps.
    4. Who gets a pie in the face can't move for a moment, goes back to the side they came from, and costs everybody some time.
    5. Each order has faster pies and less time than the one before, and the birthday cake comes last.

    Tense: the clock on the wall never stops. Do I walk now, while a friend stands in front of a pie?
    That is why one can call "Nobody move!", and why whoever makes time run shines.
    The end: all orders are out, and everybody has won, or one came too late, and nobody has. Nobody is ever out.
    Never: a winner among the players. Pies that move on while everybody stands still, or because somebody walks on the safe sides.
    One player who spoils it for all: more and more pies in one order cost no more time, and that player moves time less.
  `,
  realm: 'toyfactory',
  costume: 'own',
  rating: 'everyone',
  music: 'bouncy',
  camera: 'top',
  players: { min: 3, max: 8, fill: 5 },
  duration: 0,
  use: [bounds({ size: [W - 0.6, 40] })],
  settings: { clock: { type: 'number', label: 'Seconds for an order', default: 40, min: 15, max: 60, step: 1 } },
  controls: [{ key: 'Q', label: 'Call: nobody move!' }],
  devices: { phone: 'good', gamepad: 'good' },
  tags: ['together', 'party'],

  setup(game) {
    const s: any = (game.state = { clock: 0, flow: 0, level: -1, order: 0, done: 0, served: [0, 0], hush: 0 });
    this.models(game);
    this.canteen(game);
    // In every lane the pies come out of one oven, all as fast as each other, with gaps of different size.
    s.lanes = Array.from({ length: LANES }, (_, i) => {
      const lane: any = { z: laneZ(i), v: (i % 2 ? 1 : -1) * rand(2.4, 4.2), pies: [] };
      const color = ['#e4405f', '#ffb703', '#8ac926', '#b5179e', '#3a86ff'][i];
      const k = Math.sign(lane.v);
      game.spawn({ model: 'pieoven', pos: [-k * (W / 2 + 0.75), 0, lane.z], turn: -k * 90, color });
      lane.frog = game.spawn({ model: 'frog', pos: [k * (W / 2 + 0.7), 0, lane.z], turn: k * 90, color: '#7bc950' });
      for (let x = rand(4); x < W - 1; x += rand(4.4, 7.6)) {
        const at = [x - W / 2, FLY, lane.z];
        lane.pies.push({
          x: at[0],
          turn: rand(360),
          t: game.spawn({ model: 'pie', pos: at, color, tilt: [16, 0, 0] }),
          // Dots on the floor show where it goes: the faster, the longer.
          dots: game.spawn({
            model: 'piedots',
            pos: [at[0], 0.05, lane.z],
            turn: -k * 90,
            size: [0.9, 0.02, Math.abs(lane.v) * 0.85],
            mat: 'ghost',
            color: '#3d2b1f',
          }),
        });
      }
      return lane;
    });
    game.players.forEach((p, i) => {
      Object.assign(p.data, { side: i % 2 ? 1 : -1, rest: rand(2, 3.5), hits: 0, dish: game.spawn({ model: 'plates' }) });
      p.data.dish.attach(p, [0, 0.8, -0.55], { turns: false });
      // The camera stands still, so everybody has an arrow over their own head.
      game.spawn({ model: 'marker', only: p, bob: 0.12 }).attach(p, [0, 2.1, 0]);
      this.load(game, p);
      p.camera({ mode: 'top', at: [0, 18.4, 15.2], to: [0, 0, 1.6], fov: 46 });
    });
  },

  /** Everybody on the side that they set out from. */
  spawnPoint: (game, p) => [(Math.floor(game.players.indexOf(p) / 2) - 1.5) * 2.8, 0.1, p.data.side * (EDGE + 1)],

  models(game: Game) {
    const model = (name, w, h, d, parts) =>
      game.model(name, { size: [w, h, d], parts: parts.map(([shape, color, at, size, turn, mat, limb]) => ({ shape, color, at, size, turn, mat, limb })) });
    const ring = (n, r, y, part) => V.ring(r, n, y).map((at, i) => part(at, i));
    model('pie', 1.1, 0.62, 1.1, [
      ['cyl', '#c98242', [0, 0.1, 0], [0.86, 0.2, 0.86]],
      ['cyl', 'A', [0, 0.2, 0], [0.92, 0.08, 0.92]],
      ...ring(10, 0.47, 0.21, (at, i) => ['sphere', i % 2 ? '#e0a25e' : '#c98242', at, [0.26, 0.18, 0.26]]),
      ['sphere', '#fffaf0', [0, 0.27, 0], [0.76, 0.34, 0.76]],
      ...ring(5, 0.24, 0.36, (at) => ['sphere', '#fffaf0', at, [0.26, 0.2, 0.26]]),
      ['sphere', '#fffaf0', [0, 0.45, 0], [0.3, 0.2, 0.3]],
      ['sphere', '#d90429', [0, 0.56, 0], [0.17, 0.17, 0.17]],
    ]);
    model('piedots', 0.9, 0.02, 3, [...[0.4, 0.62, 0.84].map((k, i) => ['cyl', 'A', [0, 0.01, -3 * k], [0.34 - i * 0.07, 0.02, 0.4 - i * 0.08]])]);
    model('marker', 0.5, 0.6, 0.5, [['cone', '#ff006e', [0, 0.3, 0], [0.5, 0.6, 0.5], [180, 0, 0], 'glow']]);
    model('cream', 0.8, 0.5, 0.8, [
      ...ring(6, 0.22, 0.1, (at) => ['sphere', '#fffaf0', at, [0.34, 0.24, 0.34]]),
      ['sphere', '#fffaf0', [0, 0.2, 0], [0.5, 0.36, 0.5]],
      ['sphere', '#fffaf0', [0.05, 0.36, 0], [0.24, 0.24, 0.24]],
      ['sphere', '#d90429', [0.05, 0.5, 0], [0.16, 0.16, 0.16]],
    ]);
    model('pudding', 0.7, 0.6, 0.7, [
      ['cyl', '#ffffff', [0, 0.02, 0], [0.7, 0.04, 0.7]],
      ['sphere', '#ffd166', [0, 0.2, 0], [0.56, 0.5, 0.56]],
      ['sphere', '#7f3b14', [0, 0.38, 0], [0.42, 0.18, 0.42]],
      ['sphere', '#d90429', [0, 0.5, 0], [0.13, 0.13, 0.13]],
    ]);
    model('plates', 0.65, 0.4, 0.65, [
      ...[0, 1, 2, 3].map((i) => ['cyl', i % 2 ? '#cfe3f2' : '#ffffff', [(i % 2) * 0.05, 0.05 + i * 0.09, 0], [0.62 - i * 0.03, 0.06, 0.62 - i * 0.03]]),
      ['sphere', '#c8693f', [0.05, 0.36, 0.05], [0.26, 0.05, 0.2]],
    ]);
    // An oven that throws pies, with its round mouth to the front.
    model('pieoven', 2.1, 2, 1.5, [
      ['sphere', 'A', [0, 0.95, 0.1], [2.05, 1.9, 1.4]],
      ['cyl', '#5c4b51', [0, 1.05, -0.5], [1.5, 0.36, 1.5], [90, 0, 0]],
      ['cyl', '#ff9f1c', [0, 1.05, -0.66], [1.2, 0.1, 1.2], [90, 0, 0], 'glow'],
      ['cyl', '#5c4b51', [0, 1.95, 0.25], [0.36, 0.7, 0.36]],
      ['cyl', '#5c4b51', [0, 2.3, 0.25], [0.56, 0.12, 0.56]],
      ...[-0.65, 0.65].map((x) => ['cyl', '#5c4b51', [x, 0.12, 0.1], [0.36, 0.26, 0.36]]),
    ]);
    // And a guest who can't get enough of them.
    model('frog', 2, 1.9, 1.6, [
      ['sphere', 'A', [0, 0.8, 0.1], [2, 1.6, 1.4]],
      ['sphere', '#d8f3a6', [0, 0.45, -0.18], [1.5, 0.95, 1]],
      ['sphere', '#7a1f3d', [0, 0.98, -0.42], [1.35, 0.72, 0.62]],
      ['sphere', '#ff8fa3', [0, 0.78, -0.56], [0.8, 0.26, 0.5]],
      ...[-0.5, 0.5].flatMap((x) => [
        ['sphere', 'A', [x, 1.55, 0], [0.62, 0.62, 0.58]],
        ['sphere', '#ffffff', [x, 1.62, -0.17], [0.44, 0.44, 0.34], undefined, undefined, 'eye'],
        ['sphere', '#15161c', [x, 1.62, -0.31], [0.2, 0.24, 0.12], undefined, undefined, 'eye'],
        ['sphere', 'A', [x * 1.6, 0.16, -0.4], [0.62, 0.3, 0.7]],
      ]),
    ]);
    // The record turns as fast as time runs.
    model('record', 2.6, 2.6, 0.2, [
      ['cyl', '#22223b', [0, 0, 0], [2.6, 0.1, 2.6], [90, 0, 0]],
      ['cyl', '#4a4e69', [0, 0, 0.03], [1.9, 0.08, 1.9], [90, 0, 0]],
      ['cyl', '#22223b', [0, 0, 0.05], [1.7, 0.08, 1.7], [90, 0, 0]],
      ['cyl', '#ffb703', [0, 0, 0.08], [1, 0.08, 1], [90, 0, 0]],
      ['box', '#fffaf0', [0, 0.28, 0.13], [0.16, 0.34, 0.04]],
      ['box', '#e8e8f0', [0.95, 0.3, 0.06], [0.5, 0.1, 0.03]],
      ['box', '#e8e8f0', [-0.95, -0.3, 0.06], [0.5, 0.1, 0.03]],
      ['sphere', '#e4572e', [0, 0, 0.13], [0.2, 0.2, 0.1]],
    ]);
  },
  /** The kitchen at the far side, the guests at the near one, and the floor with the pies between them. */
  canteen(game: Game) {
    game.world({ style: 'soft', ground: { color: '#d9a066', pattern: 'planks' }, sky: { top: '#ffd6a5', bottom: '#fff1dc' }, sun: { dir: [0.12, 1, 0.08] } });
    for (let i = 0; i < LANES; i++) game.spawn({ pos: [0, 0, laneZ(i)], size: [W, 0.03, LANE - 0.08], color: i % 2 ? '#7cc4d8' : '#93d1e0', pattern: 'tiles' });
    for (const k of [-1, 1]) {
      game.spawn({ pos: [0, 0, k * (EDGE + 1.15)], size: [W, 0.04, 2.3], color: k < 0 ? '#5fb3a1' : '#e76f51', pattern: 'carpet' });
      for (let x = -9; x <= 9; x += 2) game.spawn({ model: 'counter', pos: [x, 0, k * COUNTER], turn: k < 0 ? 180 : 0, color: k < 0 ? '#2a9d8f' : '#bc4b32' });
    }
    const wall = -COUNTER - 2.2;
    game.block([0, 0, wall], [W + 4, 3.4, 0.4], '#ffe8c2', { pattern: 'tiles' });
    game.state.record = game.spawn({ model: 'record', pos: [7.7, 1.5, wall + 0.3] });
    for (const k of [-1, 1]) {
      game.spawn({ model: 'pot', pos: [k * 3.4, 0, wall + 1], size: [1.3, 1.2, 1.3], color: '#8d99ae' });
      game.spawn({ model: 'fridge', pos: [k * 5.4, 0, wall + 0.7], size: [1.1, 2.2, 0.8], turn: 180 });
      game.spawn({ model: 'plant', pos: [k * 9.4, 0, wall + 0.9] });
    }
  },

  start(game) {
    this.next(game);
    game.banner('Nobody move!', { sub: 'Pies fly only while somebody walks', color: '#ffd23f', secs: 3 });
  },
  need: (game: Game) => game.players.length * EACH,
  /** The next thing to carry: food to the guests, and dirty plates back to the kitchen. */
  load(game: Game, p: Player) {
    const [model, size] = p.data.side < 0 ? MENU[Math.max(0, game.state.order - 1)].slice(1) : PLATES;
    Object.assign(p.data.dish, { model, size, hidden: false });
  },
  next(game: Game) {
    const s = game.state;
    if (s.order === MENU.length) return this.finish(game, true);
    s.order++;
    Object.assign(s, { done: 0, served: [0, 0] });
    // Less time for each order.
    game.setTimer(Math.round(game.settings.clock * (1 - (s.order - 1) * 0.075)));
    game.clear('served');
    for (const p of game.players) {
      p.data.hits = 0;
      if (!p.wait('dizzy')) this.load(game, p);
    }
    if (s.order === 1) return;
    game.sound('bell');
    game.banner(MENU[s.order - 1][0] + '!', { sub: 'Order ' + s.order + ' of ' + MENU.length + ': faster pies, and less time', color: '#ffd23f', secs: 2 });
  },

  /** One who walks alone does it in slow motion. When all walk at once it gets wild. */
  flow: (sum, n) => FASTEST * (sum / n) ** 1.3,
  /** How much somebody moves time: nothing behind the counters or with a pie in the face, and less for who runs into
   *  one pie after the other, so that a small child doesn't spoil it for the others. */
  drive: (p: Player) => (onFloor(p) && !p.wait('dizzy') ? clamp(p.pace / 8, 0, 1) / Math.max(1, p.data.hits - 1) : 0),
  speed: (game: Game) => 1 + (game.state.order - 1) * 0.13,

  tick(game, dt) {
    const s = game.state;
    if (!game.playing || s.over) return;
    s.sum = 0;
    for (const p of game.players) {
      const d = this.drive(p);
      s.sum += d;
      // Who makes time run shines.
      const glow = d > 0.15 ? '#ffd23f' : null;
      p.glow = glow;
    }
    s.flow += (this.flow(s.sum, game.players.length) - s.flow) * Math.min(1, dt * 9);
    if (s.flow < 0.02) s.flow = 0;
    const step = dt * s.flow;
    this.fly(game, dt, step * this.speed(game));
    this.sing(game, dt, step);
    for (const p of game.players) if (p.pos[2] * -p.data.side > EDGE + 0.2) this.serve(game, p);
    if (s.done >= this.need(game)) this.next(game);
  },
  onTimeUp(game) {
    this.finish(game, false);
  },
  fly(game: Game, dt: number, step) {
    for (const lane of game.state.lanes) {
      const near = game.players.filter((p) => Math.abs(p.pos[2] - lane.z) < HIT && !p.wait('dizzy'));
      const k = Math.sign(lane.v);
      for (const b of lane.pies) {
        b.x += lane.v * step;
        b.turn += step * 150;
        const at = [b.x, FLY, lane.z];
        if (Math.abs(b.x) > W / 2 + 0.3) {
          // Down it goes, and the oven has the next one.
          at[0] = b.x -= k * (W + 0.6);
          b.t.pos = at;
          b.dots.pos = [b.x, 0.05, lane.z];
          b.dots.hidden = false;
          lane.frog.act('strike');
        } else if (step > 0) {
          b.t.moveTo(at, dt, b.turn);
          b.dots.moveTo([b.x, 0.05, lane.z], dt);
          // Not through the frog.
          if (b.x * k > W / 2 - 2.6 && !b.dots.hidden) b.dots.hidden = true;
        }
        for (const p of near) if (V.flat(p, at) < HIT && !p.wait('dizzy')) this.splat(game, p);
      }
    }
  },
  /** One hears how fast time runs: the music and the ticking slow down with it, get deeper, and stop. */
  sing(game: Game, dt: number, step) {
    const s = game.state;
    s.clock += step * 2;
    if (Math.floor(s.clock) !== s.tock) {
      s.tock = Math.floor(s.clock);
      game.synth([{ from: (s.tock % 2 ? 620 : 830) * (0.5 + s.flow / 2), secs: 0.05, type: 'triangle', volume: 0.35 }]);
    }
    s.record.tilt = [0, 0, -Math.round(s.clock * 60) % 360];
    const hush = s.flow < 0.05;
    s.hush = hush ? s.hush + dt : 0;
    const level = !hush ? 1 + Math.round((s.flow / FASTEST) * 4) : s.hush > 0.35 ? 0 : s.level;
    if (level === s.level || (level && game.time < (s.sung ?? 0))) return;
    const [was, now] = [s.level, level];
    Object.assign(s, { level, sung: game.time + 0.25 });
    game.music(now ? { style: 'bouncy', tempo: 30 + now * 26, key: now * 2 - 10, energy: 0.15 + now * 0.12 } : null);
    if (was > 0 && now > 0) return;
    // All stand still, or the first one takes a step: the light says it too.
    this.light(game, now);
    game.synth([now ? { from: 160, to: 520, secs: 0.25, type: 'triangle', volume: 0.4 } : { from: 420, to: 90, secs: 0.6, type: 'triangle', volume: 0.5 }]);
  },
  light: (game: Game, on) => game.world({ sun: { intensity: on ? 2.8 : 0.8 }, ambient: { sky: on ? '#fff6e6' : '#7aa5ff', intensity: on ? 1.3 : 1.7 } }),
  serve(game: Game, p: Player) {
    const s = game.state;
    const d = p.data;
    d.side *= -1;
    d.rest = game.time + rand(0.4, 1.6);
    s.done++;
    p.gain(1);
    game.fx('sparks', p, { color: '#ffd23f', sound: 'ding' });
    // It stands on the counter until the order is complete: from the middle to both sides.
    const i = s.served[d.side < 0 ? 0 : 1]++;
    const { model, size } = d.dish;
    game.spawn({ model, size, pos: [Math.ceil(i / 2) * (i % 2 ? 1 : -1) * 1.1, 1, d.side * COUNTER], tag: 'served' });
    this.load(game, p);
  },
  splat(game: Game, p: Player) {
    p.data.dish.hidden = true;
    p.effect('dizzy', 2.4);
    p.stun(2);
    this.cream(game, p);
    // It costs all of them a second, but nobody can cost them more than two in an order.
    if (p.data.hits++ < 2) {
      game.setTimer(Math.max(0.1, game.timeLeft - 1));
      p.tip('That costs one second');
    }
    game.after(2, () => {
      if (game.state.over) return;
      p.teleport([p.pos[0], 0.1, p.data.side * (EDGE + 1)]);
      game.fx('smoke', p, { size: 0.6 });
      this.load(game, p);
    });
  },
  cream(game: Game, p: Player) {
    game.fx('splash', V.add(p.pos, [0, 1.2, 0]), { color: '#fffaf0', size: 1.6, sound: 'squish' });
    p.shake(0.4);
    p.say(pick(OUCH), 1.6);
    p.paint = { head: '#fffaf0' };
    const hat = game.spawn({ model: 'cream' });
    hat.attach(p, [0, 1.45, 0]);
    hat.remove(3.6);
    game.after(3.6, () => (p.paint = null));
  },
  finish(game: Game, won) {
    const s = game.state;
    Object.assign(s, { over: true, flow: 0 });
    game.setTimer(null);
    this.light(game, true);
    game.music(won ? { style: 'sunny', tempo: 130, energy: 1 } : null);
    for (const p of game.players) p.glow = null;
    if (won) {
      game.banner('Dinner is served!', { color: '#ffd23f', secs: 3 });
      game.sound('fanfare');
      for (const p of game.players) p.emote('dance', 4);
    } else {
      game.banner('Too late!', { sub: 'Now the pies are for you', color: '#ff8fa3', secs: 3 });
      game.players.forEach((p, i) => game.after(0.6 + i * 0.12, () => this.cream(game, p)));
    }
    // What still hangs in the air goes pop.
    shuffle(s.lanes.flatMap((l) => l.pies)).forEach((b, i) =>
      game.after(0.3 + i * 0.09, () => {
        game.fx(won ? 'confetti' : 'splash', b.t, { color: '#fffaf0', size: 0.8, sound: 'pop', volume: 0.5 });
        b.t.remove();
        b.dots.remove();
      }),
    );
    game.after(3, () => game.end({ winners: won ? game.players : [], reason: won ? 'All five orders are out' : MENU[s.order - 1][0] + ' came too late' }));
  },

  onAction(game, { player: p, action }) {
    if (action !== 'ability' || !game.playing || game.state.over || !p.ready('call', 4)) return;
    p.say('Nobody move!', 1.5);
    game.sound('whistle', p);
    game.state.called = game.time + 1.4;
  },

  hud(game, p) {
    const s = game.state;
    const [label, color] = s.flow < 0.05 ? ['Time stands still', '#8fb8ff'] : s.flow < 0.9 ? ['Slow motion', '#ffd23f'] : ['Time runs', '#e4572e'];
    return {
      objective: onFloor(p)
        ? 'Stand still, and the pies hang in the air'
        : p.data.side < 0
          ? 'Bring the food to the guests'
          : 'Bring the plates back to the kitchen',
      crosshair: false,
      bars: [
        { label, value: Math.round((s.flow / FASTEST) * 20) * 5, max: 100, color },
        { label: 'Order ' + Math.max(1, s.order) + ' of ' + MENU.length, value: s.done, max: this.need(game), color: '#76b041' },
      ],
    };
  },

  /** A pie will be there in less than half a second. */
  danger: (game: Game, p: Player) =>
    game.state.lanes.some(
      (l) => Math.abs(p.pos[2] - l.z) < 1 && l.pies.some((b) => (p.pos[0] - b.x) * Math.sign(l.v) > 0 && Math.abs(p.pos[0] - b.x) < Math.abs(l.v) * 0.7),
    ),
  /** Tries out a few ways in its head, for as fast as time runs with the others. */
  bot(game, bot) {
    const s = game.state;
    if (s.over || game.time < Math.max(s.called ?? 0, bot.data.rest)) return bot.stop();
    const others = (s.sum || 0) - this.drive(bot);
    const [x, , z] = bot.pos;
    const go = -bot.data.side;
    if (!onFloor(bot)) {
      // Half of them at once is a good pace. Who has crossed least goes first, and nobody starts while a friend stands
      // in front of a pie.
      const waiting = game.bots.filter((p) => !onFloor(p)).sort((p, q) => p.score - q.score || p.id - q.id);
      const room = Math.ceil(game.players.length / 2) - game.players.filter(onFloor).length;
      if (waiting.indexOf(bot) >= room || (others > 0.05 && game.players.some((p) => p !== bot && onFloor(p) && this.danger(game, p)))) return bot.stop();
    }
    let best = [-99, null];
    for (const way of [0, 45, -45, 90, -90, 180, null]) {
      const [a, b] = way === null ? [0, 0] : [-V.dir(way)[2], V.dir(way)[0]];
      const f = this.flow(others * 0.85 + (way === null ? 0 : 1), game.players.length) * this.speed(game);
      let worth = a * 4 - (way === null ? 1 : 0) + rand(0.6);
      for (let t = 0.1; t < 0.5; t += 0.1) {
        const [px, pz] = [x + b * 8 * t, z + go * a * 8 * t];
        if (Math.abs(px) > W / 2 - 0.8) worth -= 1;
        const lane = Math.abs(pz) < EDGE && s.lanes[Math.round(pz / LANE + (LANES - 1) / 2)];
        if (!lane || Math.abs(lane.z - pz) > HIT + 0.2) continue;
        // Nobody knows how many will walk in a moment, so it has to go well with a slower and a faster time.
        const hit = lane.pies.some((q) => [0.6, 1, 1.3].some((k) => Math.hypot(q.x + lane.v * f * k * t - px, lane.z - pz) < HIT + 0.15));
        if (!hit) continue;
        worth -= 12 - t * 5;
        break;
      }
      if (worth > best[0]) best = [worth, way, a, b];
    }
    const [, way, a, b] = best;
    if (way === null) return bot.stop();
    bot.goTo([clamp(x + b * 3, -W / 2 + 0.8, W / 2 - 0.8), 0, z + go * a * 3], { run: true, near: 0.1 });
  },
});
