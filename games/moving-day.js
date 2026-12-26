// Moving Day: everything has to go into the truck, together. The big pieces need one at each end, and the vases in
// the hall don't like any of this.
const W = 26;
const D = 16;
const WALL = 0.3;
const TRUCK = [0, 0, 15.5];
const BED = [4.4, 6.6];
/** What is in the house: model, place, turn, what it is worth, and how long it is between its two ends. */
const BIG = [
  ['sofa', -9.5, -5, 0, 5, 2],
  ['piano', 9, -6, 0, 8, 1.7],
  ['bed', 9.5, 1.6, 90, 6, 2.1],
  ['wardrobe', -11.6, 1.8, 90, 6, 1.5],
  ['table', -2, -5, 0, 5, 2.2],
  ['bookshelf', 3.2, -7.2, 0, 5, 1.7],
  ['fridge', -7, 6.6, 180, 5, 1.1],
  ['sofa', 5.5, 5.6, 180, 5, 2],
];
const SMALL = [
  ['lamp', -12, -7],
  ['plant', -5.4, -7],
  ['chair', -3.4, -3.4],
  ['chair', -0.6, -3.4],
  ['stool', 11.8, -3.4],
  ['clock', 12, 4.6],
  ['crate', -9.4, 4.4],
  ['crate', 7.6, 6.8],
];
const VASES = [
  [-4.6, 1.4],
  [4.6, 1.2],
  [-1.7, 5.6],
  [1.8, 2.6],
  [-7.6, 0.4],
  [7.2, -1.6],
];
const COLORS = ['#c9705a', '#5a8fc9', '#d9a441', '#7a9e6a', '#a77bb5'];
const CALL = 25;

defineGame({
  name: 'Moving Day',
  about:
    'Three families move today, and every house has to be empty. Take a big piece at one end and wait for somebody at the other: together you are fast, alone you only drag it. Mind the doors, and mind the vases. When the family calls for a piece, it is worth double.',
  realm: 'toyfactory',
  rating: 'everyone',
  music: 'quirky',
  players: { min: 1, max: 8, fill: 4 },
  duration: 210,
  use: [bounds({ size: [40, 42], at: [0, 0, 5] })],
  settings: { families: { type: 'number', label: 'Families', default: 3, min: 1, max: 6, step: 1 } },
  controls: [
    { key: 'E', label: 'Take hold, or let go' },
    { key: 'Click', label: 'Throw a small thing' },
  ],
  tags: ['co-op', 'physics'],

  setup(game) {
    game.world({ ground: { on: true, color: '#8cc474', pattern: 'grass' }, height: 15 });
    game.model('vase', {
      size: [0.5, 0.95, 0.5],
      solid: null,
      parts: [
        { shape: 'cyl', at: [0, 0.05, 0], size: [0.28, 0.1, 0.28], color: 'B' },
        { shape: 'sphere', at: [0, 0.38, 0], size: [0.5, 0.6, 0.5], color: 'A' },
        { shape: 'cyl', at: [0, 0.4, 0], size: [0.51, 0.08, 0.51], color: 'B' },
        { shape: 'cyl', at: [0, 0.74, 0], size: [0.18, 0.26, 0.18], color: 'A' },
        { shape: 'cyl', at: [0, 0.9, 0], size: [0.32, 0.08, 0.32], color: 'B' },
      ],
    });
    const wall = (x, z, w, d) => game.block([x, 0, z], [w, 1.5, d], '#f2dfc4');
    game.spawn({ pos: [0, 0, 0], size: [W, 0.04, D], color: '#c99a6b', pattern: 'planks' });
    game.spawn({ pos: [0, 0, D / 2 + 4], size: [5, 0.04, 8], color: '#d9cbb8', pattern: 'tiles' });
    for (const [x, z, color] of [
      [-8.6, -4.4, '#7fb3c9'],
      [8.8, -4.4, '#d98f8f'],
      [9, 4, '#b79ad1'],
      [-8.8, 4, '#a9c98f'],
    ])
      game.spawn({ pos: [x, 0.03, z], size: [6.4, 0.03, 4.4], color, pattern: 'carpet' });
    wall(0, -D / 2, W + WALL, WALL);
    for (const k of [-1, 1]) {
      wall((k * W) / 2, 0, WALL, D);
      // The front door is wide, and the four rooms have one door each to the hall.
      wall(k * (W / 4 + 1.1), D / 2, W / 2 - 2.2, WALL);
      wall(k * 5.6, -D / 4 - 1.7, WALL, D / 2 - 3.4);
      wall(k * 5.6, D / 4 + 1.7, WALL, D / 2 - 3.4);
      wall(k * (W / 4 + 2.8), 0, W / 2 - 5.6, WALL);
    }
    this.truck(game);
    game.state = { big: [], done: 0, all: 0, call: null, broken: 0 };
    this.family(game);
    game.spawnPoints = Array.from({ length: 8 }, (_, i) => [((i % 4) - 1.5) * 1.5, 0.1, 9.4 + Math.floor(i / 4) * 1.5, 0]);
  },
  /** The next house: other colours, sometimes the other way around, and a little more in it each time. */
  family(game) {
    const s = game.state;
    // Few people have less to carry.
    const n = game.players.length + s.done;
    const k = pick([-1, 1]);
    const small = (o) => game.spawn({ ...o, carry: true, stay: 30, reach: 1.6, tag: 'small' });
    s.big = shuffle(BIG)
      .slice(0, clamp(n + 2, 3, BIG.length))
      .map(([model, x, z, turn, worth, long]) => ({
        // It becomes solid as soon as nobody stands in its place.
        t: game.spawn({ model, pos: [x * k, 0.04, z], turn: turn * k, color: pick(COLORS), solid: false, use: 'Take hold', reach: 1.7, tag: 'big' }),
        worth,
        long,
        hands: [null, null],
        bad: 0,
      }));
    for (const [model, x, z] of shuffle(SMALL).slice(0, clamp(n * 2, 3, SMALL.length))) small({ model, pos: [x * k, 0.1, z], data: { worth: 1 } });
    for (const [x, z] of shuffle(VASES).slice(0, clamp(n + 2, 3, VASES.length)))
      small({ model: 'vase', pos: [x * k, 0.05, z], color: pick(['#3f7fbf', '#e4f0f5', '#d9705a']), color2: '#f5d782', data: { worth: 2, thin: true } });
    s.gone = 0;
    s.all = s.big.length + game.find('small').length;
  },
  left: (game) => game.find('big').length + game.find('small').length,
  truck(game) {
    const [x, , z] = TRUCK;
    const [w, d] = BED;
    game.spawn({ pos: [x, 0, z], size: [w, 0.1, d], color: '#ffd23f', pattern: 'stripes' });
    for (const k of [-1, 1]) game.block([x + k * (w / 2 + 0.1), 0, z + 0.6], [0.2, 0.9, d - 1.2], '#e8604c');
    game.block([x, 0, z + d / 2 + 0.1], [w + 0.4, 1.1, 0.2], '#e8604c');
    game.block([x, 0, z + d / 2 + 1.5], [w, 2, 2.2], '#fff3e0');
    game.spawn({ pos: [x, 1.2, z + d / 2 + 2.62], size: [w - 0.6, 0.7, 0.06], color: '#5db7de', mat: 'glass' });
    for (const k of [-1, 1])
      for (const at of [-1.6, 2.2, 5])
        game.spawn({ shape: 'cyl', pos: [x + k * (w / 2 + 0.35), 0.45, z + at], size: [0.9, 0.35, 0.9], tilt: [0, 0, 90], color: '#30343f' });
  },
  start(game) {
    // Many hands are fast.
    game.setTimer((clamp(250 - game.players.length * 15, 130, 235) * game.settings.families) / 3);
    game.after(12, () => {
      this.call(game);
      game.every(CALL, () => this.call(game));
    });
  },
  /** The family wants one piece now. */
  call(game) {
    const s = game.state;
    // Who carries it already keeps the double points.
    if (s.call?.t.exists && s.call.hands.some(Boolean)) return;
    const left = s.big.filter((b) => b.t.exists);
    s.call = pick(left) ?? null;
    if (!s.call) return;
    for (const b of left) b.t.label = b === s.call ? 'This one, please!' : null;
    game.sound('bell');
    game.banner('The ' + s.call.t.model + ' first, please!', { sub: 'It is worth double now', color: '#ffd23f', secs: 2.5 });
  },

  inTruck: (pos) => Math.abs(pos[0] - TRUCK[0]) < BED[0] / 2 && Math.abs(pos[2] - TRUCK[2]) < BED[1] / 2,
  load(game, t, worth, people) {
    for (const p of people) p.gain(worth);
    game.fx('confetti', t);
    game.sound('coin', t);
    t.remove();
    // One sees how the truck fills up.
    const n = game.find('box').length;
    const row = Math.floor(n / 4);
    if (row < 5)
      game.spawn({ model: 'crate', pos: [TRUCK[0] + ((n % 4) - 1.5) * 1.02, 0.1, TRUCK[2] + 2.7 - row], size: [0.95, 0.8, 0.95], solid: false, tag: 'box' });
    this.look(game);
  },
  /** Is the house empty? */
  look(game) {
    const s = game.state;
    if (this.left(game) || !game.playing) return;
    s.done++;
    const more = game.settings.families - s.done;
    if (!more) {
      return game.end({ winners: game.players, reason: 'Everybody has moved, with ' + Math.ceil(game.timeLeft) + ' seconds left' });
    }
    game.sound('fanfare');
    game.banner(more > 1 ? 'The next family!' : 'The last family!', { sub: 'The house is full again', color: '#ffd23f', secs: 3 });
    game.clear('box');
    this.family(game);
  },
  onTimeUp(game) {
    const { done } = game.state;
    game.end({ winners: [], reason: done ? done + ' of ' + game.settings.families + ' families have moved' : 'Nobody has moved' });
  },

  // --- The big pieces ---
  piece: (game, p) => game.state.big.find((b) => b.hands.includes(p)),
  letGo(p, b) {
    b.hands[b.hands.indexOf(p)] = null;
    p.speed = 1;
    b.bad = 0;
  },
  onUse(game, { player: p, thing }) {
    const mine = this.piece(game, p);
    if (mine) return this.letGo(p, mine);
    const b = game.state.big.find((o) => o.t === thing);
    if (!b) return;
    if (b.hands[0] && b.hands[1]) return p.tip('There is already somebody at each end');
    if (p.holding) p.drop();
    b.hands[b.hands[0] ? 1 : 0] = p;
    p.sound('click');
    game.sound('step', thing);
    if (!b.hands[0] || !b.hands[1]) p.tip('Somebody at the other end makes it easy');
  },
  onPickup(game, { player: p }) {
    // Both hands are full. The button that takes something is also the one that lets go.
    const b = this.piece(game, p);
    if (!b) return;
    p.drop();
    this.letGo(p, b);
  },
  carry(game, b, dt) {
    const [p, q] = b.hands;
    const one = p ?? q;
    if (!one) return;
    const reach = b.long + 1;
    const { t } = b;
    let [to, turn] = [null, 0];
    if (p && q) {
      const far = V.flat(p, q);
      const line = V.norm(V.sub(q.pos, p.pos));
      // They pull each other along, and what is between them keeps its length.
      if (far > reach)
        for (const [who, k] of [
          [p, 1],
          [q, -1],
        ])
          who.push(V.scale(line, k * Math.min(2.4, (far - reach) * 3.2) * dt * 12));
      p.speed = q.speed = 0.86;
      // Around a corner, or through a wall? Then it slips.
      const wall = game.raycast(V.add(p.pos, [0, 0.7, 0]), line, far, { solid: true });
      b.bad = far > reach + 1.6 || (wall && wall.dist < far - 0.5) ? b.bad + dt : 0;
      if (b.bad > 0.7) {
        for (const who of [p, q]) {
          this.letGo(who, b);
          who.tip('It has slipped');
        }
        game.sound('punch', t);
        return game.fx('dust', t);
      }
      to = V.lerp(p.pos, q.pos, 0.5);
      turn = V.turn(p, q) + 90;
    } else {
      // Alone one drags it behind.
      one.speed = 0.42;
      const line = V.sub(t.pos, one.pos);
      const far = Math.hypot(line[0], line[2]) || 1;
      const keep = b.long / 2 + 0.5;
      to = far > keep ? V.add(one.pos, V.scale([line[0], 0, line[2]], keep / far)) : t.pos;
      turn = V.turn(one.pos, to) + 90;
    }
    if (t.solid) t.solid = false;
    // The shorter way around.
    const by = ((((turn - t.turn) % 180) + 270) % 180) - 90;
    t.moveTo([to[0], p && q ? 0.35 : 0.06, to[2]], dt * 2, t.turn + by * Math.min(1, dt * 14));
    this.bump(game, b);
    if (!this.inTruck(t.pos)) return;
    const people = b.hands.filter(Boolean);
    for (const who of people) this.letGo(who, b);
    this.load(game, t, b.worth * (game.state.call === b ? 2 : 1), people);
    if (game.state.call === b) game.state.call = null;
  },
  /** A vase in the way of something big. */
  bump(game, b) {
    const { t } = b;
    const side = V.dir(t.turn - 90);
    const ahead = V.dir(t.turn);
    for (const v of game.find('small')) {
      if (!v.data.thin || v.holder) continue;
      const d = V.sub(v.pos, t.pos);
      if (Math.abs(d[0] * side[0] + d[2] * side[2]) < t.size[0] / 2 + 0.2 && Math.abs(d[0] * ahead[0] + d[2] * ahead[2]) < t.size[2] / 2 + 0.2)
        this.smash(game, v);
    }
  },
  smash(game, v) {
    if (!v.exists) return;
    const s = game.state;
    s.broken++;
    s.gone++;
    // Nobody saves time with it.
    game.setTimer(Math.max(1, game.timeLeft - 6));
    game.sound('break', v);
    game.fx('sparks', v, { color: v.color, size: 1.4 });
    game.feed(pick(['That one was from grandma', 'They will want to talk about it', 'It was old', 'We tell them it was the wind']) + ' (6 seconds less)');
    v.remove();
    this.look(game);
  },
  onThingLand(game, { thing, speed }) {
    if (thing.data?.thin && speed > 4.5 && !this.inTruck(thing.pos)) this.smash(game, thing);
  },

  tick(game, dt) {
    for (const b of game.state.big) if (b.t.exists) this.carry(game, b, dt);
    for (const b of game.state.big) if (b.t.exists && !b.t.solid && !b.hands[0] && !b.hands[1]) this.settle(game, b);
    for (const t of game.find('small')) {
      if (t.holder) t.data.last = t.holder;
      if (this.inTruck(t.pos)) this.load(game, t, t.data.worth, t.data.last ? [t.data.last] : []);
    }
  },
  /** On the floor again, and solid as soon as nobody stands in it. */
  settle(game, b) {
    const { t } = b;
    if (t.pos[1] > 0.05) t.moveTo([t.pos[0], 0.04, t.pos[2]], 0.15, t.turn);
    if (game.players.every((p) => V.flat(p, t) > Math.max(t.size[0], t.size[2]) / 2 + 0.45)) t.solid = true;
  },
  hud(game, p) {
    const s = game.state;
    const b = this.piece(game, p);
    const left = this.left(game);
    return {
      objective: !b
        ? 'Carry everything out of the house and into the truck'
        : b.hands[0] && b.hands[1]
          ? 'To the truck, and mind the doors'
          : 'You drag it alone. Together it goes twice as fast',
      crosshair: false,
      bars: [{ label: 'In the truck', value: s.all - left - s.gone, max: s.all - s.gone, color: '#ffd23f' }],
      lines: ['Family ' + (s.done + 1) + ' of ' + game.settings.families, ...(s.broken ? ['Broken vases: ' + s.broken] : [])],
    };
  },

  bot(game, bot) {
    const s = game.state;
    const d = bot.data;
    const mine = this.piece(game, bot);
    if (mine) {
      const other = mine.hands.find((p) => p && p !== bot);
      // A person leads. Of two bots the first one does.
      if (other && (!other.isBot || other.id < bot.id)) return bot.goTo(other, { near: mine.long + 0.9 });
      const slow = other && V.flat(bot, other) > mine.long + 1.5;
      return slow ? bot.stop() : bot.goTo(this.road(bot.pos), { near: 0.5 });
    }
    if (bot.holding) return bot.goTo(TRUCK, { near: 0.5 });
    // Somebody waits at a piece: that comes first.
    const open = s.big.filter((b) => b.t.exists && !(b.hands[0] && b.hands[1]));
    const waits = open.filter((b) => (b.hands[0] ?? b.hands[1]) && !game.bots.some((o) => o !== bot && o.data.goal === b.t));
    const help = bot.nearest(waits.map((b) => b.t));
    if (help) d.goal = help;
    else if (!d.goal?.exists || d.goal.holder || (d.goal.tag === 'big' && !open.some((b) => b.t === d.goal))) {
      const free = game.find('small').filter((t) => !t.holder && !game.bots.some((o) => o !== bot && o.data.goal === t));
      const alone = game.players.length < 2;
      const big = open.filter((b) => !b.hands[0] && !b.hands[1]).map((b) => b.t);
      d.goal = bot.nearest(chance(alone ? 0.3 : 0.6) && big.length ? big : free.length ? free : big);
    }
    if (d.goal) bot.useThing(d.goal);
    else bot.wander({ around: TRUCK, radius: 6 });
  },
  /** The way out for something long: through the door of the room, down the hall, and straight into the truck. */
  road([x, , z]) {
    const k = Math.sign(x);
    if (Math.abs(x) > 6.6 && z < D / 2) return [k * 6, 0, Math.sign(z) * 1.6];
    if (Math.abs(x) > 3.2 && z < D / 2) return [k * 2.6, 0, Math.max(1.6, Math.min(z + 1, 3))];
    if (z < D / 2 + 2 && Math.abs(x) > 0.8) return [0, 0, clamp(z + 1.5, 1, 5.5)];
    return TRUCK;
  },
});
