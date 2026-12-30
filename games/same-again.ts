// Same Again: the same few seconds, over and over, and each time there is one more of everybody.
const W = 30;
const D = 24;
const SECS = 20;
const HZ = 30;
/** A picture reaches people late. So copies are shown this many steps ahead of where they count. */
const AHEAD = 5;
const POND = [0, 0, 8.4];
const DOOR = -4.4;
/** Where the ducks of the hall sit, on both sides. */
const SEATS = [5, 12.7, 2.5, 7.2, 4.8, 13].flatMap((x, i) => [-x, x].map((x) => [x, 0.12, [-2.2, -1, 0.4, 1.4, 3.6, 5.4][i]]));
/** The rooms with the royal ducks, and the plate that holds the door open while somebody stands on it. */
const ROOMS = [
  { x: -9.8, plate: [-9.8, 0, 4], color: '#ff7a59' },
  { x: 0, plate: [0, 0, 2.4], color: '#2fa8e0' },
  { x: 9.8, plate: [9.8, 0, 4], color: '#4fb86a' },
];
const COLORS = ['#ff4d4d', '#2f7bff', '#ffb000', '#1fae5b', '#b14dff', '#ff5fb0', '#00b8c4', '#8a5a3c'];
/** A colour, and how much white is in it. */
const pale = (c, k) => '#' + [1, 3, 5].map((i) => Math.round(lerp(parseInt(c.slice(i, i + 2), 16), 255, k)).toString(16)).join('');
const roomAt = (pos) => (pos[2] < DOOR ? ROOMS.findIndex((r) => Math.abs(pos[0] - r.x) < 4.9) : -1);
/** Where somebody was at a step of the loop: [x, y, z, turn]. */
const at = (tape, i) => tape[clamp(Math.round(i), 0, tape.length - 1)];

defineGame({
  name: 'Same Again',
  about:
    'Bring the rubber ducks home before time runs back. Then a copy of you does it all again, while you hold a door open for it or fetch the next duck: just never run into a copy.',
  story: `
    You are in a museum full of rubber ducks, and the same few seconds happen again and again.
    Aim: most points after a few loops, for ducks that you and your copies carry to the pond.

    1. In the first loop everybody just fetches ducks. One walks over a duck to take it, and is slower with it.
    2. Time runs back, everybody goes home the way they came, and all ducks are in their places again.
    3. Now there is a copy of everybody, which does what they did in the loop before, and scores for them. So one does something else.
    4. The royal ducks are worth more, and sit behind doors. A door is open only while somebody stands on its plate, a person or a copy.
       Who holds a door gets a share of each duck that somebody else takes behind it.
    5. With each loop there is one more copy of everybody, and it gets crowded. Whoever runs into one is dazed, drops the duck,
       and gives a point to the owner of the copy, unless it is their own.

    Tense: fetch a duck now, or stand on a plate for all the loops to come? Is there still a way through all the copies?
    The end: a loop ends when all ducks are in the pond, or the time is up. In the last one every duck counts double. Nobody is ever out.
    Never: a crash with a copy at the pond or right at the start, where one can't avoid it. A crash that takes a point from who has none.
    More copies than one can look at: with many players there are fewer loops.
  `,
  realm: 'gallery',
  costume: 'own',
  rating: 'everyone',
  camera: 'top',
  music: 'quirky',
  players: { min: 2, max: 8, fill: 5 },
  use: [bounds({ size: [W, D] }), rounds({ count: 5, seconds: SECS, ready: 4, pause: 2.2, banner: false, reason: 'All the ducks are home' })],
  controls: [{ key: 'Walk', label: 'Over a duck to take it, or onto a plate' }],
  devices: { phone: 'ok', gamepad: 'good' },
  tags: ['time loop', 'party'],

  setup(game) {
    const s = (game.state = { luck: randInt(0, 13), i: 0, copies: [], ducks: [], rooms: [], back: null });
    // Nobody jumps over the walls.
    game.world({ ground: { color: '#a9d18a', pattern: 'grass' }, move: { jump: 0.01 } });
    this.build(game);
    // More than two dozen copies are too many to look at.
    game.rounds = Math.min(game.rounds, 1 + Math.floor(24 / game.players.length));
    // A few ducks swim about in the hall, and the royal ones are behind the doors.
    const n = game.players.length;
    const near = 3 + n;
    for (let k = 0; k < near + 3 + n; k++) {
      const room = ROOMS[k % 3];
      const j = Math.floor((k - near) / 3);
      const pos = k < near ? SEATS[k] : [room.x + [-3, 0, 3, -1.5, 1.5][j % 5], 0.12, j % 5 > 2 ? -6.8 : -9.4];
      const royal = k >= near;
      game.spawn({ shape: 'cyl', pos: V.at(pos), size: [1.2, 0.1, 1.2], color: royal ? '#ffd76a' : '#ffffff' });
      const thing = game.spawn({
        model: 'duck',
        pos,
        color: royal ? '#b48cff' : '#ffd21f',
        color2: royal ? '#8a5cf0' : '#ffb300',
        turn: rand(150, 210),
        bob: royal ? 0 : 0.05,
      });
      if (royal) game.spawn({ model: 'crown', pos: V.add(V.go(pos, thing.turn, 0.18), [0, 0.86, 0]), turn: thing.turn, on: thing });
      s.ducks.push({ home: pos, worth: royal ? 3 : 1, thing, turn: thing.turn });
    }
    game.players.forEach((p, i) => {
      p.data.color = COLORS[i];
      p.glow = COLORS[i];
      // From above, and still: one has to see what all of them do.
      p.camera({ at: [0, 25.5, 16.5], to: [0, 0, -0.6], fov: 46 });
      // Only oneself sees the arrow.
      game.spawn({ shape: 'cone', size: [0.75, 1, 0.75], tilt: [180, 0, 0], color: COLORS[i], mat: 'glow', bob: 0.1, only: p }).attach(p, [0, 3.1, 0]);
    });
  },
  /** The museum. */
  build(game: Game) {
    const gold = { color: '#ffc400', mat: 'metal' };
    const spikes = V.ring(0.14, 5, 0.12).map((p) => ({ shape: 'cone', at: p, size: [0.09, 0.16, 0.09], ...gold }));
    game.model('crown', {
      size: [0.4, 0.3, 0.4],
      parts: [{ shape: 'ring', at: [0, 0.06, 0], size: [0.34, 0.34, 0.16], turn: [90, 0, 0], ...gold }, ...spikes],
    });
    const wall = (x, z, w, d) => {
      game.block([x, 0, z], [w, 1.15, d], '#6d5a9c');
      game.spawn({ pos: [x, 1.15, z], size: [w + 0.14, 0.12, d + 0.14], color: '#f6e7c9' });
    };
    for (const k of [-1, 1]) {
      wall(0, (k * D) / 2, W + 0.5, 0.5);
      wall((k * W) / 2, 0, 0.5, D - 0.5);
      wall(k * 4.9, (DOOR - D / 2) / 2 + 0.02, 0.5, D / 2 + DOOR - 0.5);
    }
    game.spawn({ size: [W, 0.03, D], color: '#dcc094', pattern: 'tiles' });
    // The wall with the three doors.
    [-W / 2, ...ROOMS.map((r) => r.x)].forEach((x, i) => {
      const from = x + (i ? 1.5 : 0.25);
      const to = i < 3 ? ROOMS[i].x - 1.5 : W / 2 - 0.25;
      wall((from + to) / 2, DOOR, to - from, 0.5);
    });
    for (const r of ROOMS) {
      game.spawn({ pos: [r.x * 1.015, 0, -8.2], size: [9.4, 0.06, 7.1], color: pale(r.color, 0.55), pattern: 'carpet' });
      const door = game.block([r.x, 0, DOOR], [3, 1.3, 0.34], r.color, { pattern: 'stripes' });
      game.spawn({ shape: 'cyl', pos: r.plate, size: [2.5, 0.05, 2.5], color: '#ffffff' });
      const plate = game.spawn({ shape: 'cyl', pos: r.plate, size: [2.1, 0.16, 2.1], color: r.color });
      // Dots lead from the plate to its door.
      for (let z = r.plate[2] - 1.9; z > DOOR + 0.6; z -= 0.9) game.spawn({ shape: 'cyl', pos: [r.x, 0, z], size: [0.34, 0.06, 0.34], color: r.color });
      game.state.rooms.push({ ...r, door, plate, open: false, holder: null });
      game.spawn({ model: 'painting', pos: [r.x, 0.1, -11.65], turn: 180, size: [2.4, 1, 0.1], color: r.color });
      for (const k of [-1, 1]) game.spawn({ model: 'plant', pos: [r.x + k * 3.9, 0, -11], solid: false });
    }
    game.spawn({ shape: 'cyl', pos: POND, size: [6.4, 0.08, 6.4], color: '#b9c3d6' });
    game.spawn({ shape: 'cyl', pos: POND, size: [5.7, 0.13, 5.7], color: '#58c4ee' });
    for (const k of [-1, 1]) {
      const prop = (model, x, z, turn = 0) => game.spawn({ model, pos: [k * x, 0, z], turn, solid: model === 'bench' });
      prop('bench', 8, 11.2);
      prop('bench', 14.4, 2, 90);
      prop('plant', 6.2, 11.1);
      prop('plant', 14, 11);
      prop('tree', 19, -9);
      prop('tree', 19.5, 5);
      prop('tree', 6, -15);
      prop('bush', 18, -1);
    }
    // Around the pond, wide enough for the names.
    game.spawnPoints = Array.from({ length: 14 }, (_, i) => V.go(POND, 100 - i * 15.4, i % 2 ? 5.9 : 4.4));
  },

  /** Each time from another place, so nobody starts inside a copy, and in every match somebody else has the best ones. */
  spawnPoint: (game, p) => [...game.spawnPoints[(game.players.indexOf(p) * 3 + game.round * 5 + game.state.luck) % 14], 0],

  /** Everything is as it was, and there is one more of everybody. */
  onRound(game, { round }) {
    const s = game.state;
    if (round > 1) for (const p of game.players) this.copy(game, p);
    s.i = 0;
    s.back = null;
    for (const d of s.ducks) {
      // When it was taken in the loop before: that will happen again.
      Object.assign(d, { last: d.first, lastBy: d.taker, first: null, taker: null, by: null, done: false });
      Object.assign(d.thing, { pos: d.home, turn: d.turn });
    }
    for (const p of game.players) {
      Object.assign(p.data, { tape: [], carry: null, plan: null, got: 0, pause: game.time + rand(4, 5.5) });
      p.speed = 1;
    }
    for (const c of s.copies) {
      c.carry = null;
      c.body.teleport(c.tape[0].slice(0, 3), c.tape[0][3]);
    }
    const [text, sub] =
      round === 1
        ? ['Bring the ducks home', 'Walk over one, and carry it to the pond']
        : round === 2
          ? ['Here you are again', 'Your copy does what you did. Do something else']
          : round === game.rounds
            ? ['The last time', 'Every duck counts double']
            : ['Same again', round === 3 ? 'Hold a door open: your copy will do it for ever' : 'Watch out for yourself'];
    game.banner(text, { sub, secs: 2.2 });
  },
  copy(game: Game, p: Player) {
    const { tape, color } = p.data;
    // Like the person, but as if washed too often.
    const [light, soft] = [pale(color, 0.85), pale(color, 0.62)];
    const body = game.npc({ pos: tape[0].slice(0, 3), look: { ...p.look, skin: light, hairColor: soft, shirt: soft, pants: light, accent: soft } });
    Object.assign(body, { ghost: true, nameHidden: true });
    game.state.copies.push({ body, owner: p, tape, carry: null });
    // One's own copies stand on a light that nobody else sees.
    game.spawn({ shape: 'cyl', size: [1.3, 0.03, 1.3], color, mat: 'glow', only: p }).attach(body, [0, 0.03, 0]);
  },

  onTimeUp(game) {
    const s = game.state;
    if (!game.live) return;
    for (const p of game.players) p.frozen = true;
    const most = Math.max(...game.players.map((p) => p.data.got));
    const best = most ? game.players.filter((p) => p.data.got === most) : [];
    const last = game.round === game.rounds;
    game.endRound({
      winners: best,
      text: last ? 'Quack!' : 'Time runs back',
      sub: most ? 'Most ducks this time: ' + best.map((p) => p.name).join(' and ') : '',
    });
    if (!last) s.back = s.i - 1;
  },
  /** Everybody goes back to the start, the way they came. */
  rewind(game: Game) {
    const s = game.state;
    s.back = Math.max(0, s.back - 11);
    for (const { body, tape } of this.all(game)) {
      const [x, y, z, turn] = at(tape, s.back);
      body.teleport([x, y, z], turn);
    }
  },
  /** People and copies alike: the body, whose it is, its way, and the box that knows what it carries. */
  all: (game: Game) => [
    ...game.players.map((p) => ({ body: p, owner: p, tape: p.data.tape, box: p.data, live: true })),
    ...game.state.copies.map((c) => ({ ...c, box: c })),
  ],

  tick(game) {
    const s = game.state;
    if (s.back !== null) return this.rewind(game);
    if (!game.live) return;
    const i = s.i++;
    for (const p of game.players) p.data.tape.push([...p.pos, p.turn]);
    const all = this.all(game);
    for (const a of all) {
      a.pos = at(a.tape, i);
      if (a.live) continue;
      const [x, y, z, turn] = at(a.tape, i + AHEAD);
      a.body.teleport([x, y, z], turn);
    }
    for (const r of s.rooms) {
      r.holder = all.find((a) => V.flat(a.pos, r.plate) < 1.15);
      if (!!r.holder === r.open) continue;
      r.open = !r.open;
      // It shuts at once: who stands in it is pushed aside, and not lifted onto the walls.
      if (r.open) r.door.moveTo([r.x, -1.32, DOOR], 0.15);
      else r.door.pos = [r.x, 0, DOOR];
      r.plate.mat = r.open ? 'glow' : 'matte';
      game.sound(r.open ? 'whoosh' : 'click', r.door);
    }
    for (const a of all)
      if (a.box.carry) this.home(game, a);
      else if (!a.body.stunned) this.take(game, a, i);
    for (const p of game.players) this.bump(game, p, i);
    if (s.ducks.every((d) => d.done)) this.onTimeUp(game);
  },
  take(game: Game, { body, owner, pos, box, live }, i) {
    const d = game.state.ducks.find((d) => !d.by && !d.done && V.flat(d.thing.pos, pos) < 0.95);
    if (!d) return;
    if (d.first === null) Object.assign(d, { first: i, taker: owner });
    d.by = owner;
    box.carry = d;
    d.thing.attach(body, [0, 1.65, 0]);
    // Who holds the door gets a share.
    const door = game.state.rooms[roomAt(pos)]?.holder;
    if (door && door.owner !== owner) {
      if (door.live) door.owner.gain(1, 'for the door');
      else door.owner.score++;
    }
    if (!live) return;
    body.speed = 0.62;
    game.sound('squish', body);
    if (d.last > i && d.lastBy !== owner) body.tip('You were faster than the copy of ' + d.lastBy.name);
  },
  home(game: Game, { owner, pos, box, live }) {
    const s = game.state;
    if (V.flat(pos, POND) > 3.6) return;
    const d = box.carry;
    const k = s.ducks.filter((d) => d.done).length;
    box.carry = null;
    Object.assign(d, { by: null, done: true });
    d.thing.pos = V.add(POND, k < 14 ? V.circle(2.4, k, 14, 0.1) : V.circle(1.3, k, 8, 0.1));
    game.fx('splash', d.thing, { size: 0.7 });
    const points = d.worth * (game.round === game.rounds ? 2 : 1);
    owner.data.got++;
    if (!live) return void (owner.score += points);
    owner.gain(points);
    owner.speed = 1;
    game.sound('splash', owner, { volume: 0.5 });
    owner.sound('coin');
  },
  bump(game: Game, p: Player, i) {
    // At the pond, and in the first moment, there is no other way than through each other.
    if (i < 1.5 * HZ || V.flat(p, POND) < 5.2) return;
    const c = game.state.copies.find((c) => V.flat(at(c.tape, i), p.pos) < 0.55);
    if (!c || !p.ready('bump', 2)) return;
    p.stun(0.8);
    p.shake(0.5);
    game.fx('ring', p, { color: c.owner.data.color, sound: 'punch' });
    const d = p.data.carry;
    if (d) {
      d.by = null;
      p.data.carry = null;
      p.speed = 1;
      d.thing.pos = V.at(p, 0.12);
    }
    if (c.owner === p) return p.tip('That was you!');
    // Nobody owes anything.
    if (p.score > 0) {
      p.score--;
      c.owner.score++;
    }
    p.tip('You ran into a copy of ' + c.owner.name);
  },

  hud: (game, p) => ({
    objective: p.data.carry ? 'Carry the duck to the pond' : game.round < 2 ? 'Get a duck' : 'Get a duck, or hold a door open',
    lines: ['Loop ' + game.round + ' of ' + game.rounds, ...(game.round > 1 ? ['Copies of you: ' + (game.round - 1)] : [])],
  }),

  bot(game, bot) {
    const s = game.state;
    const d = bot.data;
    if (!game.live) return;
    if (d.carry) {
      d.plan = null;
      d.pause = game.time + rand(0.4, 1.6);
      return bot.goTo(POND, { run: true, near: 1.8 });
    }
    if (d.plan?.by || d.plan?.done) d.plan = null;
    // It has to look around first.
    if (!d.plan && game.time < d.pause) return;
    d.plan ??= this.choose(game, bot);
    if (!d.plan) return bot.goTo([bot.pos[0] * 0.5, 0, 7], { near: 1 });
    bot.goTo(d.plan.plate ?? d.plan.thing, { run: true, near: 0.35 });
  },
  /** The duck, or the plate, that pays best for the time it takes. Now and then it guesses wrong. */
  choose(game: Game, bot: Player) {
    const s = game.state;
    const plans = game.bots.filter((p) => p !== bot).map((p) => p.data.plan);
    const held = (r, i) => plans.includes(r) || s.copies.some((c) => V.flat(at(c.tape, i), r.plate) < 1.15);
    let best = null;
    let top = 0;
    const offer = (what, worth) => {
      worth *= rand(0.7, 1.3);
      if (worth > top) [best, top] = [what, worth];
    };
    for (const d of s.ducks) {
      if (d.by || d.done || plans.includes(d)) continue;
      const room = s.rooms[roomAt(d.home)];
      const way = room ? 1.2 : 1.05;
      const out = ((V.flat(bot, d.home) * way) / 6.6) * HZ;
      const back = ((V.flat(d.home, POND) * way) / 4.2) * HZ;
      // There must be time, a copy must not have been there before, and the door has to be open.
      if (s.i + out + back > game.settings.seconds * HZ || (d.last && d.last < s.i + out + 6)) continue;
      if (room && !(held(room, s.i + out - 25) && held(room, s.i + out + 25))) continue;
      offer(d, ((d.lastBy === bot ? 0.2 : 1) * d.worth) / (out + back));
    }
    // A door that is held once stays open in every loop to come.
    if (s.i < 60 && game.round < game.rounds)
      for (const r of s.rooms) if (!held(r, 300)) offer(r, 0.004 * s.ducks.filter((d) => roomAt(d.home) === s.rooms.indexOf(r)).length);
    return best;
  },
});
