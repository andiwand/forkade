// Moving Day: everything has to go into the truck, together. The big pieces need one at each end, and the vases in
// the hall don't like any of this.
const W = 26;
const D = 16;
const WALL = 0.3;
/** The middle of the bed of the truck, how high it is, and the foot of the ramp: there a thing counts as loaded. */
const TRUCK = [0, 0, 16.1];
const HIGH = 0.8;
const RAMP = [0, 0, 10.7];
/** What is in the house: model, place, turn, what it is worth, and how long it is between its two ends. */
const BIG: any[][] = [
  ['sofa', -9.5, -7.2, 0, 5, 2],
  ['piano', 9, -7.3, 0, 8, 1.7],
  ['bed', 11.7, 1.6, -90, 6, 2.1],
  ['wardrobe', -12.4, 1.8, 90, 6, 1.5],
  ['table', -2, -5, 0, 5, 2.2],
  ['bookshelf', 3.2, -7.5, 0, 5, 1.7],
  ['fridge', -7, 7.3, 180, 5, 1.1],
  ['sofa', 3.9, 7.2, 180, 5, 2],
];
const SMALL: any[][] = [
  ['lamp', -12, -7],
  ['plant', -5.4, -7],
  ['chair', -3.4, -3.4],
  ['chair', -0.6, -3.4],
  ['stool', 11.8, -3.4],
  ['clock', 12.4, 4.6],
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
const wheel = (x, z) => [
  PART.cyl([x, 0.38, z], [0.76, 0.36, 0.76], '#2b2d36', { turn: [0, 0, 90], both: true }),
  PART.cyl([x + 0.03, 0.38, z], [0.38, 0.36, 0.38], '#c9ced8', { turn: [0, 0, 90], mat: 'metal', both: true }),
];
/** An old truck with wooden sides. It looks to +z, and its bed is in the middle. */
const TRUCK_MODEL = {
  size: [4.4, 2.8, 14],
  parts: [
    PART.box([0, 0.5, 1.9], [1.5, 0.24, 10.6], '#3a3d49'),
    PART.box([0, HIGH - 0.06, 0], [4.3, 0.12, 6.6], '#c08a55'),
    ...[0, 1, 2].map((i) => PART.box([2.15, 1.02 + i * 0.3, 0], [0.08, 0.22, 6.6], i === 1 ? 'B' : 'A', { both: true })),
    ...[-3.2, -1.1, 1.1, 3.2].map((z) => PART.box([2.08, 1.2, z], [0.12, 1, 0.14], '#8a5a34', { both: true })),
    PART.box([0, 1.4, 3.26], [4.2, 1.2, 0.1], 'A'),
    PART.box([1.9, 0.62, -3.32], [0.3, 0.16, 0.08], '#ff4d4d', { mat: 'glow', both: true }),
    ...wheel(1.85, -1.5),
    ...wheel(1.6, 6.7),
    // The cab, with a lighter roof.
    PART.box([0, 1.1, 4.9], [3.4, 1.1, 2.7], 'A'),
    PART.box([0, 2.1, 4.75], [3.1, 0.95, 2.2], 'A'),
    PART.box([0, 2.64, 4.75], [3.3, 0.16, 2.5], 'B'),
    PART.box([0, 2.1, 5.86], [2.7, 0.72, 0.06], '#a9dcf0', { mat: 'glass' }),
    PART.box([1.56, 2.1, 4.8], [0.05, 0.68, 1.4], '#a9dcf0', { mat: 'glass', both: true }),
    PART.box([1.72, 1.35, 4.2], [0.06, 0.07, 0.34], '#e4e8ef', { mat: 'metal', both: true }),
    PART.box([1.95, 1.95, 5.9], [0.34, 0.42, 0.08], '#3a3d49', { both: true }),
    // The bonnet, round above, and what is in front.
    PART.box([0, 0.95, 7], [2.3, 0.7, 1.7], 'A'),
    PART.cyl([0, 1.28, 7], [2.3, 1.7, 0.7], 'A', { turn: [90, 0, 0] }),
    PART.cyl([1.3, 0.56, 6.7], [1.16, 0.5, 1.16], 'B', { turn: [0, 0, 90], both: true }),
    PART.box([0, 1, 7.87], [1.3, 0.6, 0.06], '#c9ced8', { mat: 'metal' }),
    ...[0, 1, 2].map((i) => PART.box([0, 0.82 + i * 0.18, 7.9], [1.2, 0.07, 0.05], '#3a3d49')),
    PART.ball([0.95, 1.05, 7.85], [0.36, 0.36, 0.2], '#fff2b0', { mat: 'glow', both: true }),
    PART.box([0, 0.5, 8], [3.5, 0.2, 0.2], '#c9ced8', { mat: 'metal' }),
  ],
};
const COLORS = ['#c9705a', '#5a8fc9', '#d9a441', '#7a9e6a', '#a77bb5'];
const CALL = 25;

defineGame({
  name: 'Moving Day',
  about:
    'Carry everything out of the house and into the truck. A big piece goes twice as fast with two of you, one at each end. Mind the doors, and mind the vases!',
  story: `
    You are movers, and everything in the house has to go into the truck.
    Aim: empty the houses of all families before the time is up. All win together, or nobody does.

    1. Big pieces stand in the rooms. Two carry one, one at each end, and pull each other along.
       Alone one can only drag it, and that is much slower.
    2. The doors are the hard part: a big piece that gets stuck slips out of the hands.
    3. Small things are carried by one, and can be thrown into the truck.
    4. Vases stand in the way. One breaks when something big runs over it or when it lands hard, and that costs time.
    5. Now and then the family wants one piece first. It is worth double until they want another one.
    6. The house is empty: the truck drives off and comes back, and the next family has a little more to carry.

    Tense: take the short way past the vases, or the slow one? Help at the sofa, or quickly get the lamp?
    The end: the last house is empty, or the time is up. The points only show who has carried how much.
    Few people have less to carry and more time.
    Never: a house that can't be emptied: what is broken no longer counts, a small thing that gets lost comes back,
    and who falls asleep at one end lets go. A vase that breaks in the truck.
  `,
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
      parts: [
        PART.cyl([0, 0.05, 0], [0.28, 0.1, 0.28], 'B'),
        PART.ball([0, 0.38, 0], [0.5, 0.6, 0.5], 'A'),
        PART.cyl([0, 0.4, 0], [0.51, 0.08, 0.51], 'B'),
        PART.cyl([0, 0.74, 0], [0.18, 0.26, 0.18], 'A'),
        PART.cyl([0, 0.9, 0], [0.32, 0.08, 0.32], 'B'),
      ],
    });
    game.model('truck', TRUCK_MODEL);
    const wall = (x, z, w, d) => game.block([x, 0, z], [w, 1.5, d], '#f2dfc4');
    game.spawn({ pos: [0, 0, 0], size: [W, 0.04, D], color: '#c99a6b', pattern: 'planks' });
    game.spawn({ pos: [0, 0, D / 2 + 2], size: [5, 0.04, 4], color: '#d9cbb8', pattern: 'tiles' });
    game.spawn({ pos: [0, 0, D / 2 + 34], size: [7, 0.03, 60], color: '#8d8f9a' });
    for (const x of [-9, 9]) game.scatter(['tree', 'bush', 'flower'], 7, { at: [x * 1.4, 0, 17], radius: 7, gap: 2 });
    for (const [x, z, color] of [
      [-8.6, -4.4, '#7fb3c9'],
      [8.8, -4.4, '#d98f8f'],
      [9, 4, '#b79ad1'],
      [-8.8, 4, '#a9c98f'],
    ] as [number, number, Color][])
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
    game.state = { truck: this.truck(game), away: false, cargo: 0, boxes: 0, big: [], done: 0, all: 0, call: null, broken: 0 };
    this.family(game);
    game.spawnPoints = Array.from({ length: 8 }, (_, i) => [(i - 3.5) * 1.2, 0.1, 9.4, 0]);
  },
  /** The next house: other colours, sometimes the other way around, and a little more in it each time. */
  family(game: Game) {
    const s = game.state;
    // Few people have less to carry.
    const n = game.players.length + s.done;
    const k = pick([-1, 1]);
    const small = (o) => game.spawn({ ...o, carry: true, solid: true, stay: 30, reach: 1.6, tag: 'small' });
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
  left: (game: Game) => game.find('big').length + game.find('small').length,
  truck(game: Game) {
    const truck = game.spawn({ model: 'truck', pos: TRUCK, color: '#e8604c', color2: '#fff3e0' });
    const part = (o) => game.spawn({ shape: 'none', solid: true, on: truck, ...o, pos: V.add(TRUCK, o.pos) });
    part({ pos: [0, 0, 0], size: [4.3, HIGH, 6.6] });
    for (const k of [-1, 1]) part({ pos: [k * 2.15, 0, 0], size: [0.12, 1.7, 6.6] });
    part({ pos: [0, 0, 4.9], size: [3.5, 2.7, 3.2] });
    part({ pos: [0, 0, 7.1], size: [3.3, 1.5, 1.4] });
    for (let i = 0; i < 3; i++) part({ pos: [0, 0, i * 0.55 - 4.68], size: [3, (i + 1) * 0.2, 0.55] });
    part({ shape: 'box', solid: false, pos: [0, 0.4, -4.4], size: [3, 0.08, 2.4], tilt: [-20, 0, 0], color: '#ffd23f', pattern: 'stripes' });
    return truck;
  },
  start(game) {
    // Many hands are fast.
    game.setTimer(((300 / game.players.length ** 0.43) * game.settings.families) / 3);
    game.after(12, () => {
      this.call(game);
      game.every(CALL, () => this.call(game));
    });
  },
  /** The family wants one piece now. */
  call(game: Game) {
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

  inTruck: (game: Game, pos) => !game.state.away && Math.abs(pos[0]) < 1.9 && pos[2] > RAMP[2] && pos[2] < TRUCK[2] + 3.3,
  load(game: Game, t, worth, people) {
    const s = game.state;
    for (const p of people) p.gain(worth);
    game.fx('confetti', t, { sound: 'coin' });
    // Big pieces stand in rows of two, and small things go into boxes behind the cab.
    const big = t.tag === 'big';
    const n = big ? s.cargo++ : s.boxes++;
    const at = big ? [(n % 2) * 2.04 - 1.02, 0, Math.floor(n / 2) * -1.45 + 1.85] : [((n % 6) - 2.5) * 0.66, Math.floor(n / 6) * 0.62, 2.92];
    const box = big ? t : game.spawn({ model: 'crate', pos: t.pos, size: [0.62, 0.62, 0.62], color: '#d9a878' });
    if (!big) t.remove();
    Object.assign(box, { tag: 'cargo', use: null, label: null, solid: false });
    const turn = t.model === 'bed' ? 90 : 0;
    box.moveTo([TRUCK[0], HIGH + 0.3, TRUCK[2] - 2.5], 0.3, turn);
    game.after(0.3, () => box.exists && box.moveTo(V.add(TRUCK, V.add(at, [0, HIGH, 0])), 0.35, turn));
    game.after(0.7, () => box.exists && Object.assign(box, { solid: true, on: s.truck }));
    this.look(game);
  },
  /** Is the house empty? */
  look(game: Game) {
    const s = game.state;
    if (this.left(game) || !game.playing) return;
    s.done++;
    const more = game.settings.families - s.done;
    if (!more) return game.end({ winners: game.players, reason: 'Everybody has moved, with ' + Math.ceil(game.timeLeft) + ' seconds left' });
    game.sound('fanfare');
    game.banner(more > 1 ? 'The next family!' : 'The last family!', { sub: 'The house is full again', color: '#ffd23f', secs: 3 });
    this.family(game);
    this.drive(game);
  },
  /** Off with everything, and back with an empty bed. */
  drive(game: Game) {
    const s = game.state;
    const far = V.add(TRUCK, [0, 0, 26]);
    s.away = true;
    game.after(0.8, () => {
      for (const p of game.players) if (p.pos[2] > RAMP[2] - 1 && Math.abs(p.pos[0]) < 3) p.teleport([p.pos[0], 0.1, 9.6]);
      game.synth(
        [0, 0.25].map((at) => ({ from: 330, secs: 0.16, at, type: 'square', volume: 0.4 })),
        s.truck,
      );
      s.truck.moveTo(far, 2.6);
    });
    game.after(3.6, () => {
      game.clear('cargo');
      s.cargo = s.boxes = 0;
      s.truck.moveTo(TRUCK, 2.4);
    });
    game.after(6, () => (s.away = false));
  },
  onTimeUp(game) {
    const { done } = game.state;
    game.end({ winners: [], reason: done ? done + ' of ' + game.settings.families + ' families have moved' : 'Nobody has moved' });
  },

  // --- The big pieces ---
  piece: (game: Game, p: Player) => game.state.big.find((b) => b.hands.includes(p)),
  letGo(p: Player, b) {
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
    for (const who of b.hands) who?.effect('awake', 12);
    p.sound('click');
    game.sound('step', thing);
    if (!b.hands[0] || !b.hands[1]) p.tip('Somebody at the other end makes it easy');
  },
  onPickup(game, { player: p }) {
    // Both hands are full. The button that takes something is also the one that lets go.
    const b = this.piece(game, p);
    if (!b) return p.effect('awake', 12);
    p.drop();
    this.letGo(p, b);
  },
  /** Somebody who stands still with something for so long lets go, or the house would never be empty. */
  asleep(p: Player) {
    if (p.isBot || p.moving) p.effect('awake', 12);
    return !p.wait('awake');
  },
  carry(game: Game, b, dt: number) {
    const s = game.state;
    const [p, q] = b.hands;
    const one = p ?? q;
    if (!one) return;
    const reach = b.long + 1;
    const { t } = b;
    let [to, turn] = [null, 0];
    if (p && q) {
      const lazy = b.hands.find((who) => this.asleep(who));
      if (lazy) return this.letGo(lazy, b);
      const far = V.flat(p, q);
      const line = V.norm(V.sub(q.pos, p.pos));
      // They pull each other along, and what is between them keeps its length.
      const pull = clamp((far - reach) * 3.2, 0, 2.4) * dt * 12;
      if (pull) {
        p.push(V.scale(line, pull));
        q.push(V.scale(line, -pull));
      }
      p.speed = q.speed = 0.86;
      // Around a corner? Then it slips.
      b.bad = far > reach + 1.6 || b.stuck ? b.bad + dt : 0;
      if (b.bad > 0.7) return this.slip(game, b);
      to = V.lerp(p.pos, q.pos, 0.5);
      turn = V.turn(p, q) + 90;
    } else {
      // Alone one drags it behind.
      one.speed = 0.42;
      const line = V.sub(t.pos, one.pos);
      const far = Math.hypot(line[0], line[2]) || 1;
      const keep = b.long / 2 + 0.5;
      b.bad = b.stuck ? b.bad + dt : 0;
      if (b.bad > 0.7) return this.slip(game, b);
      to = far > keep ? V.go(one.pos, V.at(line), keep / far) : t.pos;
      turn = V.turn(one.pos, to) + 90;
    }
    t.solid = false;
    // The shorter way around.
    const by = ((((turn - t.turn) % 180) + 270) % 180) - 90;
    turn = t.turn + by * Math.min(1, dt * 14);
    // On its way it is on the floor, so that it doesn't float over a bed.
    const at = t.slide(V.at(to, 0.06), turn);
    if (p && q) at[1] = 0.35;
    b.stuck = V.flat(at, to) > 0.9;
    t.moveTo(at, dt * 2, turn);
    this.bump(game, b);
    if (!this.inTruck(game, t.pos)) return;
    const people = b.hands.filter(Boolean);
    for (const who of people) this.letGo(who, b);
    this.load(game, t, b.worth * (s.call === b ? 2 : 1), people);
    if (s.call === b) s.call = null;
    s.big = s.big.filter((o) => o !== b);
  },
  slip(game: Game, b) {
    for (const who of b.hands.filter(Boolean)) {
      this.letGo(who, b);
      who.tip('It has slipped');
    }
    b.stuck = false;
    game.fx('dust', b.t, { sound: 'punch' });
  },
  /** Who and what is in the way of something big. */
  bump(game: Game, { t, hands }) {
    for (const v of game.find('small')) {
      if (v.holder || !t.covers(v, 0.2)) continue;
      if (v.data.thin) this.smash(game, v);
      else v.push(V.scale(V.norm(V.sub(v.pos, t.pos)), 1.5));
    }
    for (const p of game.players) if (!hands.includes(p) && t.covers(p, 0.25)) p.push(V.scale(V.norm(V.sub(p.pos, t.pos)), 1.2));
  },
  smash(game: Game, v) {
    if (!v.exists) return;
    const s = game.state;
    s.broken++;
    s.gone++;
    // Nobody saves time with it.
    game.setTimer(Math.max(1, game.timeLeft - 6));
    game.fx('sparks', v, { color: v.color, size: 1.4, sound: 'break' });
    game.feed(pick(['That one was from grandma', 'They will want to talk about it', 'It was old', 'We tell them it was the wind']) + ' (6 seconds less)');
    v.remove();
    this.look(game);
  },
  onThingLand(game, { thing, speed }) {
    if (thing.data?.thin && speed > 4.5 && !this.inTruck(game, thing.pos)) this.smash(game, thing);
  },

  tick(game, dt) {
    for (const b of game.state.big) if (b.t.exists) this.carry(game, b, dt);
    for (const b of game.state.big) if (b.t.exists && !b.t.solid && !b.hands[0] && !b.hands[1]) this.settle(game, b);
    for (const t of game.find('small')) {
      if (t.holder) t.data.last = t.holder;
      if (t.holder && this.asleep(t.holder)) t.holder.drop();
      if (this.inTruck(game, t.pos)) this.load(game, t, t.data.worth, t.data.last ? [t.data.last] : []);
    }
  },
  /** On the floor again, and solid as soon as nobody stands in it. */
  settle(game: Game, b) {
    const { t } = b;
    if (t.pos[1] > 0.05) t.moveTo(V.at(t, 0.04), 0.15, t.turn);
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
      off: { Click: !p.holding && 'Take a small thing first, then you can throw it' },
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
      return slow ? bot.stop() : bot.goTo(this.road(game, bot.pos), { near: 0.5 });
    }
    if (bot.holding) return bot.goTo(this.up(game, bot.pos), { near: 0.5 });
    // Somebody waits at a piece: that comes first.
    const open = s.big.filter((b) => b.t.exists && !(b.hands[0] && b.hands[1]));
    const waits = open.filter((b) => (b.hands[0] ?? b.hands[1]) && !game.bots.some((o) => o !== bot && o.data.goal === b.t));
    const help = bot.nearest(waits.map((b) => b.t));
    if (help) d.goal = help;
    else if (!d.goal?.exists || d.goal.tag === 'cargo' || d.goal.holder || (d.goal.tag === 'big' && !open.some((b) => b.t === d.goal))) {
      const free = game.find('small').filter((t) => !t.holder && !game.bots.some((o) => o !== bot && o.data.goal === t));
      const alone = game.players.length < 2;
      const big = open.filter((b) => !b.hands[0] && !b.hands[1]).map((b) => b.t);
      d.goal = bot.nearest(chance(alone ? 0.3 : 0.6) && big.length ? big : free.length ? free : big);
    }
    if (d.goal) bot.useThing(d.goal);
    else bot.wander({ around: [0, 0, 4], radius: 5 });
  },
  /** The way out for something long: through the door of the room, down the hall, and straight into the truck. */
  road(game: Game, [x, , z]) {
    const k = Math.sign(x);
    if (Math.abs(x) > 6.6 && z < D / 2) return [k * 6, 0, Math.sign(z) * 1.6];
    if (Math.abs(x) > 3.2 && z < D / 2) return [k * 2.6, 0, Math.max(1.6, Math.min(z + 1, 3))];
    if (z < D / 2 + 2 && Math.abs(x) > 0.8) return [0, 0, clamp(z + 1.5, 1, 5.5)];
    return this.up(game, [x, 0, z]);
  },
  /** Onto the ramp, and not against the side of the truck. */
  up: (game: Game, [x, , z]) => (!game.state.away && Math.abs(x) < 1 && z > RAMP[2] - 1.5 ? TRUCK : V.add(RAMP, [0, 0, -0.9])),
});
