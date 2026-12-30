// Big Feet: two tin robots stomp through a toy town, and each of them is steered by up to four people. One has the left
// foot, one the right foot, one the fist and one the eyes. Every few seconds the parts change hands.
const PARTS = [
  ['left foot', 'Step when the ring is under your foot'],
  ['right foot', 'Step when the ring is under your foot'],
  ['fist', 'Punch when the eyes honk'],
  ['eyes', 'Look at the star, and honk when you are close'],
];
const ALONE = 'Look at the star, walk with the rings, and punch when you are close';
/** Seconds between two steps, and with the same part. */
const BEAT = 0.55;
const SWAP = 25;
const REACH = 3.9;
const FIELD = [15.2, 9.2];
/** The feet play this while they are in step, one note for each step. */
const TUNE = [262, 330, 392, 330, 349, 440, 392, 392, 330, 392, 523, 392, 349, 294, 262, 262];
/** What stands in the town, and how big. Each is there once, so one can shout its name. */
const TOYS = [
  ['duck', '#ffd23f', [2.2, 2.3, 2.4]],
  ['teapot', '#5fb3e8', [2.6, 2, 1.8]],
  ['cake', '#ff8fb1', [2.4, 2, 2.4]],
  ['house', '#ffb35c', [2.3, 2.4, 2]],
  ['tree', '#57b86a', [2.2, 3.4, 2.2]],
  ['clock', '#c98a5a', [1.5, 3.2, 1.1]],
  ['piano', '#7a5cff', [2.3, 1.9, 1.3]],
  ['lighthouse', '#fff3a0', [1.7, 4, 1.7]],
  ['mushroom', '#e8483b', [2.4, 2.5, 2.4]],
  ['trophy', '#ffc53d', [2.2, 2.8, 1.6]],
  ['cactus', '#3fa66a', [2, 3, 1.6]],
  ['fountain', '#9fc4e8', [2.4, 1.8, 2.4]],
];
const COLUMNS = [-10.5, -3.5, 3.5, 10.5];
const SPOTS = COLUMNS.flatMap((x) => [-6.3, 0, 6.3].map((z) => [x, 0, z]));
const [CREAM, GOLD, RED, STEEL, INK] = ['#fff3d6', '#ffd23f', '#ff5d6c', '#8794a8', '#26304a'];
/** The pieces of a robot: a size, and then shape, colour, place, size, turn. What is not in the middle is there on both sides. */
const ROBOT: Record<string, any[]> = {
  shoe: [
    [1.1, 0.9, 1.6],
    ['cyl', 'B', [0, 0.08, -0.1], [1.1, 0.16, 1.65]],
    ['sphere', 'A', [0, 0.3, -0.35], [1.08, 0.72, 1.2]],
    ['sphere', 'A', [0, 0.35, 0.25], [0.95, 0.8, 0.9]],
    ['cyl', 'B', [0, 0.72, 0.15], [0.62, 0.22, 0.62]],
  ],
  hips: [
    [1.7, 0.9, 1.5],
    ['sphere', 'B', [0, 0.42, 0], [1.75, 0.95, 1.5]],
  ],
  // With a heart in front, and the key to wind it up behind.
  belly: [
    [2.3, 2, 1.9],
    ['sphere', 'A', [0, 0.95, 0], [2.2, 2, 1.85]],
    ['sphere', 'B', [1.05, 1.4, 0], [0.75, 0.75, 0.75]],
    ['cyl', 'B', [0, 0.95, -0.84], [1.05, 0.2, 1.05], [90, 0, 0]],
    ['sphere', RED, [0, 1.02, -0.95], [0.5, 0.46, 0.14]],
    ['cyl', GOLD, [0, 1.05, 1], [0.16, 0.6, 0.16], [90, 0, 0]],
    ['ring', GOLD, [0.27, 1.05, 1.35], [0.6, 0.12, 0.6], [90, 0, 0]],
  ],
  head: [
    [1.7, 1.7, 1.5],
    ['cyl', STEEL, [0, 0.04, 0], [0.7, 0.3, 0.7]],
    ['sphere', 'A', [0, 0.75, 0], [1.75, 1.35, 1.45]],
    ['sphere', 'B', [0, 0.68, -0.3], [1.4, 0.95, 0.95]],
    ['sphere', INK, [0.32, 0.82, -0.72], [0.34, 0.42, 0.18]],
    ['sphere', '#ffffff', [0.3, 0.92, -0.81], [0.12, 0.13, 0.06]],
    ['sphere', '#ff9f9f', [0.54, 0.55, -0.64], [0.24, 0.15, 0.12]],
    ['sphere', INK, [0, 0.5, -0.76], [0.36, 0.12, 0.1]],
    ['cyl', 'B', [0.9, 0.75, 0], [0.45, 0.2, 0.45], [0, 0, 90]],
    ['cyl', STEEL, [0, 1.5, 0], [0.09, 0.4, 0.09]],
    ['sphere', RED, [0, 1.75, 0], [0.28, 0.28, 0.28]],
  ],
  glove: [
    [1.2, 1.1, 1.3],
    ['sphere', 'A', [0, 0.55, -0.15], [1.2, 1.1, 1.2]],
    ['sphere', 'A', [0, 1, 0], [0.45, 0.45, 0.8]],
    ['cyl', 'B', [0, 0.55, 0.5], [0.8, 0.3, 0.8], [90, 0, 0]],
  ],
  // It goes round over a robot that has fallen.
  dizzy: [
    [2, 0.3, 2],
    ['sphere', GOLD, [0, 0.15, 0.9], [0.3, 0.3, 0.3]],
    ['sphere', GOLD, [0.85, 0.15, 0.3], [0.3, 0.3, 0.3]],
    ['sphere', GOLD, [0.5, 0.15, -0.7], [0.3, 0.3, 0.3]],
  ],
};
/** A place on a robot: to its right, up, and ahead of it. */
const on = (g, [side, up, ahead], turn = g.look) => V.add(V.at(g, up), V.go(V.scale(V.dir(turn - 90), side), turn, ahead));
/** Up and down again, from 0 to 1. */
const hop = (k) => Math.sin(k * Math.PI);

defineGame({
  name: 'Big Feet',
  about:
    'A whole team is one giant robot: left foot, right foot, fist and eyes. Only the eyes see which toy has to fall next. Walk in step, or you land on your bottom!',
  story: `
    You are one part of a giant tin robot in a toy town: left foot, right foot, fist or eyes. The other team is the other robot.
    Aim: knock over the toy that has the star, and get more points that way than the other robot. The points of a team count together.

    1. Only the eyes see the star over the next toy. They turn the robot to it, and tell the others where it goes.
    2. A ring lights up under one foot after the other, on the beat. Whoever has that foot steps. In step the steps get longer,
       and make a tune.
    3. When the toy is close, the eyes honk. The feet rest for a moment, and the fist punches.
    4. The right toy gives a point, and the next one gets the star. A wrong toy only falls, and each stands up again after a while.
    5. Now and then the parts change hands, so everybody has to learn all of them. At the end the points count double.

    Tense: step fast, or wait for the other foot? Two feet in the air, or a punch on one leg, and the robot sits on its bottom.
    The end: the clock. The robot with more points jumps for joy, the other one sits down. Nobody is ever out.
    With fewer people one has several parts. Who does nothing for a while is helped: their parts go on by themselves.
    The next toy is about as far for both robots, but nearer to the one that is behind.
    Never: points for hitting the other robot, that only costs it time. Being hit again right after getting up.
    Both feet for one person, unless they are alone in the robot.
  `,
  realm: 'toyfactory',
  costume: 'own',
  camera: 'top',
  rating: 'everyone',
  players: { min: 2, max: 8, fill: 8 },
  duration: 150,
  teams: [
    { name: 'Orange', color: '#ff7a2f' },
    { name: 'Blue', color: '#2f9bf0' },
  ],
  controls: [
    { key: 'Space', label: 'Step (feet)' },
    { key: 'Click', label: 'Punch (fist) or honk (eyes)' },
    { key: 'WASD', label: 'Look around (eyes)' },
  ],
  devices: { phone: 'good', gamepad: 'good' },
  tags: ['teams', 'talking'],

  setup(game) {
    for (const [name, [size, ...parts]] of Object.entries(ROBOT)) {
      game.model(name, { size, parts: parts.map(([shape, color, at, size, turn]) => ({ shape, color, at, size, turn, both: at[0] !== 0 })) });
    }
    this.town(game);
    const spots = shuffle(SPOTS);
    const toy = ([model, color, size]: any[], i) =>
      game.spawn({ model, color, size, pos: spots[i], turn: 180, solid: false, data: { home: spots[i], down: 0 } });
    // Twenty-five seconds are enough for one or two toys, and in one match everybody has every part.
    game.state = { toys: TOYS.map(toy), giants: [0, 1].map((team) => this.giant(game, team)), swap: 0, shift: 0, beat: 0, lit: 0 };
    for (const p of game.players) {
      Object.assign(p, { hidden: true, ghost: true, nameHidden: true, speed: 0, jump: 0 });
      p.data = { parts: [], slow: rand(0.08, 0.28), awake: 0 };
      p.camera({ mode: 'top', at: [1.6, 23, 17.5], to: [1.6, 0, 0.8], fov: 47 });
    }
    game.spawnPoints = V.ring(1, 8, 0);
  },
  /** A mat with roads on a wooden floor. The small houses and trees are around it, where nobody walks. */
  town(game: Game) {
    game.world({ ground: { color: '#d9a878', pattern: 'planks' }, style: 'soft' });
    const flat = (pos, size, color, more?) => game.spawn({ pos, size, color, ...more });
    flat([0, 0, 0], [39, 0.06, 26], CREAM);
    flat([0, 0, 0], [38.4, 0.09, 25.4], '#8fd07c', { pattern: 'grass' });
    for (const x of [-14, -7, 0, 7, 14]) flat([x, 0, 0], [2.2, 0.12, 21.1], '#8a93a8');
    for (const z of [-9.45, -3.15, 3.15, 9.45]) {
      flat([0, 0, z], [30.2, 0.13, 2.2], '#8a93a8');
      for (const x of COLUMNS) for (const k of [-1.6, 0, 1.6]) flat([x + k, 0, z], [0.9, 0.15, 0.16], CREAM);
    }
    for (const pos of SPOTS) flat(pos, [3.5, 0.16, 3.5], '#f7dc8b', { shape: 'cyl' });
    const paint = ['#ff9d8a', '#ffd76a', '#8fc9f2', '#c5a3f0', '#fff3e0'];
    for (let i = 0; i < 11; i++) {
      const what = i % 3 < 2 ? { model: 'house', color: paint[i % 5], color2: paint[(i + 3) % 5] } : { model: 'tree' };
      game.spawn({ ...what, pos: [i * 3.5 - 17.5, 0, -11.8], turn: 180, size: [2, 1.9, 1.6], solid: false });
    }
    for (const x of [-18, 18])
      for (const z of [-7, -2.4, 2.4, 7]) game.spawn({ model: z % 7 ? 'tree' : 'pine', pos: [x, 0, z], size: [1.5, 2, 1.5], solid: false });
  },
  giant(game: Game, team) {
    const side = team ? 1 : -1;
    const made = (model, more?) => game.spawn({ model, color: game.teams[team].color, color2: CREAM, solid: false, ...more });
    const beads = (n) => Array.from({ length: n }, (_, i) => game.spawn({ shape: 'sphere', size: [0.56, 0.5, 0.56], color: i % 2 ? '#dfe6ef' : '#aab6c8' }));
    const g: any = { team, pos: [side * 14, 0, 0], turn: side * 90, look: side * 90, high: 1.15, last: 1, row: 0, honk: -9, lit: -1, you: [] };
    Object.assign(g, { sit: 0, safe: 0, swing: 0, cool: 0, hips: made('hips'), belly: made('belly'), head: made('head') });
    g.feet = [-1, 1].map((side) => ({ side, pos: on(g, [side * 0.68, 0, 0]), turn: g.turn, k: 1, shoe: made('shoe'), leg: beads(3) }));
    g.hands = [made('glove', { size: [0.85, 0.8, 0.9] }), made('glove', { color: '#e8483b' })];
    g.arms = [beads(3), beads(5)];
    for (const f of g.feet) f.ring = game.spawn({ shape: 'ring', size: [2.5, 0.25, 2.5], color: '#ffffff', mat: 'glow', hidden: true });
    g.stars = made('dizzy', { spin: 0.7, hidden: true });
    g.beam = game.spawn({ model: 'beam', color: game.teams[team].color, size: [4.4, 1.5, 6.5] });
    this.show(game, g, 0);
    return g;
  },

  start(game) {
    // The feet make the music.
    game.music(null);
    game.after(120, () => game.banner('Now it counts double!', { color: GOLD, secs: 2 }));
    this.want(game);
  },
  /** Gives out the parts. Of two people nobody has both feet, and one alone has everything. */
  hand(game: Game) {
    const s = game.state;
    Object.assign(s, { swap: s.shift < 5 ? game.time + SWAP : Infinity, hold: game.time + 1.8 });
    for (const g of s.giants) {
      const team = game.team(g.team);
      const order = team.length === 2 && s.shift % 4 > 1 ? [0, 1, 3, 2] : [0, 1, 2, 3];
      g.who = order.map((i) => team[(i + s.shift) % team.length]);
      for (const t of g.you) t.remove();
      g.you = [];
      for (const p of team) {
        p.data.parts = order.filter((i) => g.who[i] === p).sort();
        p.banner('You: ' + this.title(p), { sub: this.todo(p)[0], color: GOLD, secs: 2.2 });
        // For its owner a part is of gold.
        for (const i of p.data.parts) {
          const { model, size, pos, turn } = this.piece(g, i);
          g.you.push(game.spawn({ model, pos, turn, size: V.scale(size, 1.07), color: GOLD, color2: CREAM, solid: false, only: p, label: 'You', data: i }));
        }
      }
    }
    s.shift++;
    s.star.only = this.eyes(game);
    game.sound('powerup');
  },
  /** The piece of the robot that belongs to a part. */
  piece: (g, i) => [g.feet[0].shoe, g.feet[1].shoe, g.hands[1], g.head][i],
  title: (p: Player) => (p.data.parts.length > 3 ? 'the whole robot' : p.data.parts.map((i) => PARTS[i][0]).join(' and ')),
  todo: ({ data: { parts } }) => (parts.length > 3 ? [ALONE] : parts.map((i) => PARTS[i][1])),
  eyes: (game: Game) => game.state.giants.map((g) => g.who?.[3]).filter(Boolean),
  /** The next toy to knock over: as far for both, but nearer to who is behind. Only the eyes see its star. */
  want(game: Game) {
    const s = game.state;
    const lead = clamp((game.teamScore(0) - game.teamScore(1)) * 3, -7, 7);
    const far = (t) => Math.abs(V.flat(t, s.giants[0].pos) - V.flat(t, s.giants[1].pos) - lead);
    const open = shuffle(s.toys.filter((t) => t !== s.want && !t.data.down)).slice(0, 6);
    s.want = best(open, (o) => -far(o));
    s.star?.remove();
    const pos = V.add(s.want.data.home, [0, s.want.size[1] + 0.5, 0]);
    s.star = game.spawn({ model: 'star', pos, size: [1.9, 1.9, 0.6], color: GOLD, mat: 'glow', bob: 0.5, only: this.eyes(game) });
  },

  /** On each beat one foot of a robot gets the ring: the other one, or the one that turns it to where the eyes look. */
  beat(game: Game) {
    const s = game.state;
    s.lit = game.time;
    s.beat++;
    game.synth([{ from: s.beat % 2 ? 110 : 165, to: 55, secs: 0.12, volume: 0.5 }]);
    for (const g of s.giants) {
      const err = V.bend(g.turn, g.look);
      const rests = g.sit > 0 || g.swing > 0 || game.time < s.hold || game.time - g.honk < 1;
      g.lit = rests ? -1 : Math.abs(err) > 24 ? +(err > 0) : 1 - g.last;
      g.who[g.lit]?.sound('click');
    }
  },
  /** Somebody uses a part. */
  act(game: Game, g, part) {
    const s = game.state;
    if (s.over || g.sit > 0 || game.time < s.hold) return;
    if (part === 2) {
      if (g.cool > 0) return;
      if (g.feet.some((f) => f.k < 0.65)) return this.fall(game, g, 'No punch on one leg!');
      Object.assign(g, { swing: 0.5, cool: 1.2, hit: false, lit: -1 });
      return game.sound('swing', g.pos);
    }
    if (part === 3) {
      if (game.time - g.honk < 1) return;
      Object.assign(g, { honk: game.time, lit: -1 });
      g.head.during(0.9, { label: 'Honk!' });
      return game.sound('horn', g.pos, { volume: 0.6 });
    }
    const foot = g.feet[part];
    const other = g.feet[1 - part];
    if (foot.k < 1) return;
    // The other foot has to be nearly down, or there is nothing left to stand on.
    if (other.k < 0.65 || g.swing > 0) return this.fall(game, g, 'Two feet in the air!');
    // In step the steps get longer, and make a tune.
    g.row = part === g.lit && game.time - s.lit < 0.32 ? Math.min(5, g.row + 1) : 0;
    const long = 0.9 + g.row * 0.11;
    const same = g.last === part;
    const by = same ? foot.side * 26 : clamp(V.bend(g.turn, g.look), -10, 10);
    // The same foot again: the robot turns around the one that stands.
    const pivot = V.go(other.pos, V.turn(other.pos, g.pos) + by, V.flat(other.pos, g.pos));
    const to = this.around(game, g, same ? pivot : V.go(g.pos, g.turn + by, long), 2.75);
    const goal = this.around(game, g, on({ pos: to }, [foot.side * 0.68, 0, same ? 0 : long / 2], g.turn + by), 2.1);
    Object.assign(foot, { k: 0, from: g.pos, to, start: foot.pos, goal, turns: [g.turn, g.turn + by], same });
    Object.assign(g, { last: part, lit: -1 });
  },
  /** Nobody walks through a toy or the other robot: one slides along it. */
  around(game: Game, g, to, gap) {
    const s = game.state;
    for (const [at, r] of [[s.giants[1 - g.team].pos, gap + 0.6], ...s.toys.filter((t) => !t.hidden).map((t) => [t.data.home, gap])])
      if (V.flat(to, at) < r) to = V.go(at, V.norm(V.sub(to, at)), r);
    return [clamp(to[0], -FIELD[0], FIELD[0]), 0, clamp(to[2], -FIELD[1], FIELD[1])];
  },
  fall(game: Game, g, text) {
    Object.assign(g, { sit: 2.2, swing: 0, row: 0, lit: -1 });
    for (const f of g.feet) f.k = 1;
    game.synth([{ from: 500, to: 120, secs: 0.5, type: 'triangle' }], g.pos);
    game.fx('dust', g.pos, { size: 3, sound: 'punch' });
    game.shake(0.3);
    for (const p of game.team(g.team)) p.tip(text);
  },
  /** The fist is out: what is in front of the eyes? */
  strike(game: Game, g) {
    const s = game.state;
    g.hit = true;
    const ahead = (at) => V.flat(g.pos, at) < REACH && Math.abs(V.bend(g.look, V.turn(g.pos, at))) < 32;
    const foe = s.giants[1 - g.team];
    if (!foe.sit && ahead(foe.pos)) {
      // No points for that, only time. And who has just stood up can't be hit again at once.
      if (foe.safe > game.time) return game.fx('sparks', V.add(foe.pos, [0, 2, 0]));
      foe.safe = game.time + 10;
      return this.fall(game, foe, 'Ouch!');
    }
    const toy = best(
      s.toys.filter((t) => !t.data.down && ahead(t.pos)),
      (t) => -V.flat(g.pos, t),
    );
    if (!toy) return;
    const right = toy === s.want;
    game.banner((right ? 'The ' : 'Not the ') + toy.model + '!', { color: game.teams[g.team].color, secs: 1.2 });
    game.sound(right ? 'fanfare' : 'break', toy);
    if (right) game.fx('confetti', V.add(toy.pos, [0, 2, 0]), { size: 2 });
    this.topple(game, toy, V.norm(V.sub(toy.data.home, g.pos)));
    if (!right) return;
    g.who[2].gain(game.timeLeft < 30 ? 2 : 1, 'for the ' + toy.model);
    this.want(game);
  },
  /** A toy tips over away from the fist, is gone in a puff, and pops up again later. */
  topple(game: Game, t, way) {
    const { home } = t.data;
    Object.assign(t.data, { down: game.time, way });
    game.shake(0.2);
    game.after(0.45, () => game.fx('dust', V.add(home, way), { size: 2.5, sound: 'hammer' }));
    game.after(1.5, () => {
      game.fx('smoke', V.add(home, way), { size: 2 });
      Object.assign(t, { hidden: true, tilt: null, pos: V.add(home, [0, -t.size[1], 0]) });
    });
    const back = () => {
      if (game.state.giants.some((g) => V.flat(g.pos, home) < 2.8)) return game.after(1, back);
      t.hidden = false;
      t.data.down = 0;
      t.moveTo(home, 0.4);
      game.sound('pop', t);
    };
    game.after(7, back);
  },
  /** How far it has tipped. It turns about its edge, not into the ground. */
  tip(game: Game, t) {
    const k = (game.time - t.data.down) / 0.45;
    if (!t.data.down || k > 1.1) return;
    const by = Math.min(1, k * k) * 1.5;
    const [x, , z] = V.scale(t.data.way, Math.sin(by));
    // It looks to the camera, so its x and z are the other way round.
    t.tilt = [Math.atan2(-z, Math.cos(by)) * 57.3, 0, Math.asin(x) * 57.3];
    t.pos = V.add(t.data.home, [0, (Math.sin(by) * Math.min(t.size[0], t.size[2])) / 2, 0]);
  },

  /** The last moment: one robot jumps for joy, and the other one sits down. */
  onTimeUp(game) {
    const [a, b] = [0, 1].map((n) => game.teamScore(n));
    for (const g of game.state.giants) {
      g.joy = game.teamScore(g.team) === Math.max(a, b);
      Object.assign(g, { sit: g.joy ? 0 : 9, swing: 0, lit: -1 });
      if (!g.joy) continue;
      g.turn = g.look = 180;
      for (const p of game.players) p.camera({ mode: 'top', at: V.add(g.pos, [0, 9, 13]), to: V.add(g.pos, [0, 3, 0]), fov: 47 });
      game.every(0.6, () => game.fx('confetti', V.add(g.pos, [0, 4, 0]), { size: 2 }));
    }
    game.state.over = true;
    game.state.star.remove();
    game.sound('fanfare');
    game.after(3.5, () => game.end({ reason: a === b ? 'A draw' : 'The town is flat' }));
  },

  onAction(game, { player: p, action }) {
    const { parts } = p.data;
    // With one part any button is the right one.
    if (action === 'primary' && parts.length) this.act(game, game.state.giants[p.team], parts.find((i) => i > 1) ?? parts[0]);
  },
  /** What people hold down. The stick is for the eyes, and one button for the feet, also for both. */
  steer(game: Game, g, p: Player, dt: number) {
    const { parts, was } = p.data;
    const { x, z, jump, primary } = p.input;
    if (x || z || jump || primary) p.data.awake = game.time;
    // With somebody who does nothing the whole robot would stand still, so their parts go on by themselves.
    if (game.time > p.data.awake + 10) return this.move(game, g, p, dt);
    if (parts.includes(3) && Math.hypot(x, z) > 0.3) this.turnEyes(g, V.turn([x, 0, z]), 170 * dt);
    p.data.was = jump;
    if (jump && !was) this.act(game, g, !parts.includes(1) || !parts.includes(0) ? parts[0] : g.lit < 0 ? 1 - g.last : g.lit);
  },
  /** Towards a turn, but nobody can look at the own back. */
  turnEyes: (g, to, by) => (g.look = g.turn + clamp(V.bend(g.turn, g.look + clamp(V.bend(g.look, to), -by, by)), -100, 100)),

  tick(game, dt) {
    const s = game.state;
    if (!s.over) {
      if (game.time > s.swap) this.hand(game);
      if (game.time > s.lit + BEAT) this.beat(game);
      for (const g of s.giants) {
        for (const p of game.team(g.team)) p.isBot ? this.move(game, g, p, dt) : this.steer(game, g, p, dt);
        this.walk(game, g, dt);
      }
    }
    for (const t of s.toys) this.tip(game, t);
    // Every second step is enough: the browser draws what is between.
    if ((s.odd = !s.odd)) for (const g of s.giants) this.show(game, g, 2 * dt);
  },
  walk(game: Game, g, dt: number) {
    g.sit = Math.max(0, g.sit - dt);
    g.cool -= dt;
    if (g.swing > 0 && (g.swing -= dt) < 0.18 && !g.hit) this.strike(game, g);
    g.feet.forEach((f, i) => {
      if (f.k >= 1) return;
      f.k = Math.min(1, f.k + dt / 0.42);
      g.pos = V.lerp(f.from, f.to, f.k);
      const turn = lerp(f.turns[0], f.turns[1], f.k);
      g.look += turn - g.turn;
      g.turn = f.turn = turn;
      if (f.same) g.feet[1 - i].turn = turn;
      f.pos = V.add(V.lerp(f.start, f.goal, f.k), [0, hop(f.k) * 0.7, 0]);
      if (f.k < 1) return;
      game.fx('dust', f.pos, { size: 0.8, sound: 'step' });
      if (g.row) game.synth([{ from: TUNE[game.state.beat % 16] * (g.team + 1), secs: 0.25, volume: 0.5, type: 'triangle' }], f.pos);
    });
  },

  /** Puts all pieces of a robot in their places. The beads of an arm or a leg reach from joint to joint. */
  show(game: Game, g, dt: number) {
    const sits = g.sit > 0.35;
    const joy = g.joy ? Math.abs(Math.sin(game.time * 7)) : 0;
    g.high = lerp(g.high, sits ? 0.1 : 1.15, 0.5);
    const up = g.high + joy * 0.7 + Math.max(...g.feet.map((f) => hop(f.k))) * 0.12;
    const put = (t, [side, high, ahead], turn = g.look) => t.moveTo(on(g, [side, up + high, ahead], turn), dt, turn);
    put(g.hips, [0, 0, 0], g.turn);
    put(g.belly, [0, 0.75, 0]);
    put(g.head, [0, 2.6, 0]);
    const chain = (beads, from, to, out) =>
      beads.forEach((b, i) => {
        const k = (i + 0.5) / beads.length;
        b.moveTo(V.go(V.lerp(from, to, k), out, hop(k)), dt);
      });
    for (const f of g.feet) {
      if (g.sit > 0 || g.joy) f.pos = V.lerp(f.pos, on(g, sits ? [f.side * 0.8, 0, 1.3] : [f.side * 0.68, joy * 0.6, 0], g.turn), 0.5);
      if (sits || g.joy) f.turn = g.turn;
      f.shoe.moveTo(f.pos, dt, f.turn);
      f.ring.moveTo(V.at(f, 0.16), dt);
      f.ring.hidden = g.feet[g.lit] !== f;
      chain(f.leg, on(g, [f.side * 0.55, up + 0.15, 0], g.turn), V.add(f.pos, [0, 0.55, 0]), V.scale(V.dir(g.turn), 0.12));
    }
    const punch = g.swing > 0 ? hop(g.swing / 0.5) : 0;
    // The free arm swings with the feet, and both go up for joy.
    const swing = g.feet[1].k < 1 ? 0.55 : g.feet[0].k < 1 ? 0.05 : 0.3;
    [-1, 1].forEach((side, i) => {
      const [x, y, z] = g.joy ? [side * 1.5, 2.9, 0] : i ? [lerp(1.25, 0.3, punch), 0.85 + punch * 0.3, 0.45 + punch * 1.8] : [-1.25, 0.45, swing];
      put(g.hands[i], [x, y, z]);
      chain(g.arms[i], on(g, [side * 1.15, up + 1.9, 0]), on(g, [x, up + y + 0.2, z - 0.4]), V.scale(V.dir(g.look - 90 * side), 0.25));
    });
    g.beam.moveTo(on(g, [0, up + 2.6, 0.8]), dt, g.look);
    g.stars.hidden = !sits;
    put(g.stars, [0, 4.5, 0]);
    for (const t of g.you) t.moveTo(this.piece(g, t.data).pos, dt, this.piece(g, t.data).turn);
  },

  hud(game, p) {
    const { parts } = p.data;
    const next = Math.ceil(game.state.swap - game.time);
    if (!parts.length) return { crosshair: false };
    return {
      objective: 'You: ' + this.title(p),
      lines: [...this.todo(p), ...(next > 0 && next < 6 ? ['New parts in ' + next] : [])],
      bars: parts[0] > 1 ? [] : [{ label: 'In step', value: game.state.giants[p.team].row, max: 5, color: game.teams[p.team].color }],
      crosshair: false,
    };
  },

  bot() {},
  move(game: Game, g, p: Player, dt: number) {
    for (const part of p.data.parts) this.mind(game, g, part, p, dt);
  },
  /** A bot knows what a person with its part knows: feet see the ring, and the fist hears the honk. */
  mind(game: Game, g, part, p: Player, dt: number) {
    const s = game.state;
    // A person who wakes up has the time to be first.
    const slow = p.isBot ? p.data.slow : part < 2 ? 0.3 : 0.6;
    if (g.sit > 0) return;
    if (part < 2) {
      // Now and then a foot is too early.
      const early = g.feet[1 - part].k < 0.6 && chance(0.15 * dt);
      if (early || (g.lit === part && game.time - s.lit > slow)) this.act(game, g, part);
      return;
    }
    const honked = game.time - g.honk;
    if (part === 2) return honked > 0.25 + slow && honked < 1 && g.cool <= 0 && g.feet.every((f) => f.k >= 0.65) && this.act(game, g, 2);
    const foe = s.giants[1 - g.team];
    const near = V.flat(g.pos, foe.pos) < REACH && !foe.sit && foe.safe < game.time && V.flat(g.pos, s.want) > REACH;
    let at = near ? foe.pos : s.want.data.home;
    // Something is in the way: past it, on the shorter side.
    const way = V.norm(V.sub(at, g.pos));
    const side = (t) => (t.data.home[0] - g.pos[0]) * way[2] - (t.data.home[2] - g.pos[2]) * way[0];
    const along = (t) => (t.data.home[0] - g.pos[0]) * way[0] + (t.data.home[2] - g.pos[2]) * way[2];
    const rock = s.toys.find((t) => t !== s.want && !t.hidden && along(t) > 0.3 && along(t) < Math.min(6, V.flat(g.pos, at) - 1) && Math.abs(side(t)) < 2.6);
    if (rock) at = V.go(rock.data.home, [-way[2], 0, way[0]], side(rock) > 0 ? 3.1 : -3.1);
    this.turnEyes(g, V.turn(g.pos, at), 150 * dt);
    const aimed = Math.abs(V.bend(g.look, V.turn(g.pos, at))) < 14 && V.flat(g.pos, at) < REACH - 0.15;
    if (!rock && aimed && honked > 1.4 && chance(dt * 2.5)) this.act(game, g, 3);
  },
});
