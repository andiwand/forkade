// Grumpy Woods: carry the flame from fire to fire before night. What one friend stops, another one breaks.
const N = 5; // fires
const GAP = 28; // metres from one to the next
const at = (i, x = 0, z = 0) => [x, 0, z - GAP * i];
/** foes: how many come. burns: how fast the flame loses light. */
const HARD = {
  Easy: { foes: 0.5, hearts: 6, secs: 360, burns: 0.4 },
  Normal: { foes: 1, hearts: 4, secs: 280, burns: 1 },
  Hard: { foes: 1.25, hearts: 4, secs: 260, burns: 1.3 },
};
/** wind: seconds in which one sees the blow coming. rest: seconds after it. turns: degrees a second. */
const SMALL = { reach: 1.3, wind: 0.6, rest: 1.1, hurt: 1, turns: 999 };
const GRUMPS = {
  mushroom: { ...SMALL, hp: 7, speed: 2.7, color: '#e2503f', name: 'Mushrooms' },
  turnip: { ...SMALL, hp: 17, speed: 3.1, color: '#b765c9', name: 'Turnips' },
  wasp: { ...SMALL, hp: 5, speed: 3.9, color: '#ffc928', name: 'Wasps', flies: true },
  troll: { hp: 14, speed: 2, reach: 2.6, wind: 0.9, rest: 1.4, hurt: 2, turns: 75, color: '#8fae7c', big: true },
};
/** far and wide: where a move hits (wide as in facing). stop: for how many seconds. low: can't reach a wasp in the air. */
const ROLES = {
  knight: {
    color: '#ff6b5a',
    look: { hat: 'viking', back: 'cape' },
    weapon: { kind: 'melee', model: 'sword', cooldown: 0.55 },
    main: { label: 'Swing', every: 0.55, far: 2.6, wide: 0.3, hurt: 2, low: true },
    extra: { label: 'Whirl', every: 6, far: 3.2, wide: -1, hurt: 1, stop: 2.5, low: true },
  },
  shield: {
    color: '#ffc83d',
    look: { hat: 'helmet', back: 'none' },
    weapon: null,
    main: { label: 'Push over', every: 0.9, far: 2.9, wide: 0.2, hurt: 1, stop: 2.8, low: true },
    extra: { label: 'Come here!', every: 8, far: 9, wide: -1, call: true },
  },
  archer: {
    color: '#5fcf5a',
    look: { hat: 'hood', back: 'backpack' },
    weapon: { kind: 'bow', model: 'bow', cooldown: 0.15 },
    main: { label: 'Shoot', every: 0.6, far: 13, wide: 0.93, most: 1, hurt: 2, arrow: 0.12 },
    extra: { label: 'Big arrow', every: 5, far: 13, wide: 0.93, hurt: 1, stop: 2.5, arrow: 0.3 },
  },
  mage: {
    color: '#5aa9ff',
    look: { hat: 'party', back: 'cape' },
    weapon: { kind: 'melee', model: 'grumpy-staff', cooldown: 1.8 },
    main: { label: 'Freeze', every: 1.8, far: 6.5, wide: 0.85, most: 4, hurt: 1, stop: 3, ice: true },
    extra: { label: 'Light a fire', every: 9, far: 4, wide: 0.7, fire: true },
  },
};
const NAMES = Object.keys(ROLES);
/** The light of the sun, from fire to fire. */
const EVENING = ['#ffe0a8', '#ffc985', '#ffab70', '#ffa58c', '#c9b0dc'];

const part = (shape) => (at, size, color, more) => ({ shape, at, size, color, ...more });
const [ball, cyl, cone] = ['sphere', 'cyl', 'cone'].map(part);
const GLOW = { mat: 'glow' };
const BOTH = { both: true };
/** White eyes under angry brows, and feet. */
const face = (y, z, k, feet) => [
  ball([0.17 * k, y, z], [0.24 * k, 0.28 * k, 0.14 * k], '#ffffff', BOTH),
  ball([0.15 * k, y - 0.02, z - 0.06 * k], [0.11 * k, 0.14 * k, 0.08 * k], '#2b2b33', BOTH),
  part('box')([0.18 * k, y + 0.15 * k, z - 0.05 * k], [0.28 * k, 0.07 * k, 0.1 * k], '#3a2a33', { turn: [0, 0, 24], both: true }),
  ball([feet, feet * 0.4, -feet * 0.4], [feet * 1.3, feet * 0.8, feet * 1.8], '#7a4a3a', BOTH),
];
/** The size, and the parts. */
const MODELS = {
  mushroom: [
    [1.1, 1.1, 1.1],
    cyl([0, 0.36, 0], [0.56, 0.6, 0.56], '#fff0d8'),
    ball([0, 0.76, 0], [1.1, 0.66, 1.1], 'A'),
    ...V.ring(0.33, 5, 0.98).map((p) => ball(p, [0.22, 0.12, 0.22], '#ffffff')),
    ...face(0.46, -0.27, 0.9, 0.2),
  ],
  turnip: [
    [1, 1.4, 1],
    ball([0, 0.55, 0], [1, 0.92, 1], 'A'),
    ball([0, 0.4, 0], [0.9, 0.72, 0.9], '#fff6ea'),
    ...[-35, 0, 35].map((a) => ball([a / 130, 1.16, 0], [0.2, 0.56, 0.12], '#5bb450', { turn: [0, 0, -a] })),
    ...face(0.62, -0.45, 1, 0.22),
  ],
  wasp: [
    [1.1, 0.8, 1.2],
    ...[-0.25, 0, 0.25, 0.45].map((z, i) => ball([0, 0.4, z], [0.62 - i * 0.08, 0.6 - i * 0.08, 0.42], i % 2 ? '#2b2b33' : 'A')),
    cone([0, 0.4, 0.7], [0.12, 0.25, 0.12], '#2b2b33', { turn: [90, 0, 0] }),
    ball([0.4, 0.7, 0.05], [0.6, 0.06, 0.34], '#eaf6ff', { turn: [0, 0, 24], mat: 'glass', both: true }),
    ...face(0.47, -0.44, 0.8, 0.1),
  ],
  troll: [
    [2.8, 3.6, 2.2],
    ball([0, 1.35, 0], [2.2, 2.2, 1.7], 'A'),
    ball([0, 1.2, -0.35], [1.5, 1.6, 1.2], '#d9e0b0'),
    ball([0, 2.65, -0.25], [1.3, 1.15, 1.15], 'A'),
    ball([0, 2.5, -0.92], [0.42, 0.4, 0.5], '#e0906a'),
    ball([0, 1.45, 0.62], [1.2, 1.2, 0.6], '#ff8fa0'), // the soft back
    ...V.ring(0.35, 6, 3.2).map(([x, y, z]) => ball([x, y, z - 0.15], [0.5, 0.4, 0.5], '#4f8f45')),
    ball([1.15, 1.2, -0.35], [0.6, 1.6, 0.65], 'A', BOTH),
    ...face(2.8, -0.74, 1.4, 0.55),
  ],
  staff: [[0.3, 1.5, 0.3], cyl([0, 0.6, 0], [0.08, 1.2, 0.08], '#8a5a3c'), ball([0, 1.32, 0], [0.32, 0.32, 0.32], '#8fe0ff', GLOW)],
  buckler: [
    [1.1, 1.1, 0.25],
    cyl([0, 0.55, 0], [1.1, 0.12, 1.1], '#8a5a3c', { turn: [90, 0, 0] }),
    cyl([0, 0.55, -0.03], [0.92, 0.12, 0.92], '#ffc83d', { turn: [90, 0, 0] }),
    ball([0, 0.55, -0.1], [0.36, 0.36, 0.2], '#fff3d0'),
  ],
  flame: [
    [0.8, 1.2, 0.8],
    cyl([0, 0.08, 0], [0.5, 0.16, 0.5], '#4a4452'),
    ball([0, 0.34, 0], [0.8, 0.5, 0.8], '#6b6478'),
    cyl([0, 0.5, 0], [0.82, 0.1, 0.82], '#d9a441'),
    cone([0, 0.85, 0], [0.7, 0.8, 0.7], '#ff6a1a', GLOW),
    ...V.ring(0.22, 3, 0.75).map((p) => cone(p, [0.3, 0.5, 0.3], '#ffd23f', GLOW)),
  ],
  dizzy: [[1.2, 0.2, 1.2], ...V.ring(0.5, 4, 0.1).map((p) => ball(p, [0.2, 0.2, 0.2], '#ffe066', GLOW))],
  blaze: [
    [1, 1, 1],
    cone([0, 0.45, 0], [0.7, 0.9, 0.7], '#ff6a1a', GLOW),
    ...V.ring(0.32, 5, 0.3).map((p, i) => cone(p, [0.4, 0.6, 0.4], i % 2 ? '#ff8a2a' : '#ffd23f', GLOW)),
  ],
  ice: [[1, 1, 1], ...[-0.12, 0.12].map((x) => part('rock')([x, 0.5 - x, x], [0.95, 1, 0.95], '#a9e4ff', { mat: 'glass' }))],
  grass: [
    [0.7, 0.5, 0.7],
    ...V.ring(0.18, 5, 0.24).map((p, i) => cone(p, [0.12, 0.5, 0.12], i % 2 ? '#7fbf5a' : '#4f9048', { turn: [p[2] * 90, 0, -p[0] * 90] })),
  ],
};
/** The way from a turn to another one, -180 to 180. */
const bend = (from, to) => ((((to - from) % 360) + 540) % 360) - 180;
/** 180: right behind the back of a grump. */
const round = (e, p) => bend(e.turn, V.turn(e, p));

defineGame({
  name: 'Grumpy Woods',
  about: 'Carry the flame home through the woods before it is night. Everybody has a role. What one friend stops, another one breaks!',
  realm: 'arcade',
  costume: 'own',
  rating: 'everyone',
  camera: 'top',
  music: 'quirky',
  players: { min: 2, max: 8, fill: 4 },
  duration: 280,
  use: [bounds({ size: [25, GAP * 4 + 19], at: at(2, 0, 0.5) })],
  settings: { hard: { type: 'choice', label: 'The woods are', default: 'Normal', options: Object.keys(HARD) } },
  controls: [
    { key: 'Click', label: 'Act: what your role does' },
    { key: 'Right click', label: 'Special of your role' },
    { key: 'E', label: 'Take the flame, or put it down' },
    { key: '1 2 3 4', label: 'Knight, shield, archer, mage (at a fire)' },
  ],
  tags: ['co-op', 'adventure'],

  setup(game) {
    for (const [name, [size, ...parts]] of Object.entries(MODELS)) game.model('grumpy-' + name, { size, solid: null, parts });
    const s = (game.state = { foes: [], queue: [], ways: [], round: [], lit: 0, light: 0, calm: 9, beat: 0, seen: 0, gap: 0, hard: HARD[game.settings.hard] });
    this.wood(game);
    this.burn(game, 0);
    s.flame = game.spawn({ model: 'grumpy-flame', pos: at(0, 1.9), use: 'Take the flame', reach: 1.8, light: { color: '#ff9a3a', power: 2.5, range: 9 } });
    s.flame.data = { fuel: 70, by: null };
    game.players.forEach((p, i) => {
      Object.assign(p.data, { down: 0, help: 0 });
      p.maxHp = p.hp = s.hard.hearts;
      this.dress(game, p, NAMES[i % 4]);
      game.spawn({ shape: 'ring', size: [1.3, 0.05, 1.3], color: '#ffffff', mat: 'glow', only: p }).attach(p, [0, 0.05, 0]);
    });
    game.spawnPoints = V.ring(4, 8, 0.1);
  },
  wood(game) {
    const s = game.state;
    const spot = ([x, y, z], wide) => game.spawn({ shape: 'cyl', pos: [x, y, z], size: [wide, 0.03, wide], color: '#8d7a58' });
    const plant = (model, x, z, y = 0) => game.spawn({ model, pos: [x, y, z], turn: rand(360), solid: false });
    for (let i = 0; i < N; i++) {
      spot(at(i), 9.5);
      game.spawn({ model: 'campfire', pos: at(i), size: [1.6, 0.7, 1.6], solid: 'cyl' });
      s.round.push([at(i), 1.3]);
      if (i === N - 1) break;
      // A thicket parts the way in two. The signs say who lives there.
      const mid = at(i + 0.5);
      s.round.push([mid, 4.4]);
      game.block(mid, [8, 0.7, 8], '#3f7a45', { shape: 'cyl' });
      V.ring(2.3, 5).forEach(([x, , z], k) => plant(k % 2 ? 'pine' : 'bush', x, mid[2] + z, 0.7));
      V.ring(3.5, 9).forEach(([x, , z]) => plant('bush', x, mid[2] + z, 0.65));
      const kinds = shuffle(['mushroom', 'turnip', 'wasp']).slice(0, 2);
      s.ways.push(kinds);
      kinds.forEach((kind, j) => {
        const k = j ? 1 : -1;
        for (let n = 0; n <= 20; n++) spot([k * 7.4 * Math.sin((n / 20) * Math.PI) ** 0.7, 0.004 + (n % 4) * 0.004, at(i)[2] - 3 - n * 1.1], 3 + rand(0.5));
        game.spawn({ model: 'sign', pos: at(i, k * 4.6, -6), solid: false, label: GRUMPS[kind].name });
      });
    }
    for (let z = 13; z > -GAP * 4 - 14; z -= 3)
      for (const k of [-1, 1]) {
        plant(pick(['pine', 'pine', 'tree']), k * rand(14.2, 15.4), z + rand(-0.5, 0.5));
        plant(pick(['bush', 'rock', 'stump', 'bush']), k * rand(13.4, 13.6), z + 1.5);
        plant('pine', k * rand(17, 18.4), z + 1.5);
        plant('flower', k * rand(8.5, 12), z + rand(2));
        for (let n = 0; n < 3; n++) plant('grumpy-grass', k * rand(6, 12.6), z + rand(3));
      }
    for (let x = -12; x <= 12; x += 3) for (const z of [12.2, -GAP * 4 - 12]) if (z > 0 || Math.abs(x) > 4) plant('pine', x, z);
    const light = { color: '#ffd08a', power: 6, range: 9 };
    game.spawn({ model: 'house', pos: at(N - 1, 0, -11), turn: 180, color: '#ffe0b0', label: 'Home', light });
  },
  /** A fire is lit, and the sun is lower. */
  burn(game, i) {
    game.spawn({ model: 'grumpy-blaze', pos: V.add(at(i), [0, 0.2, 0]), size: [1.3, 1.5, 1.3], light: { color: '#ff9a4a', power: 7, range: 11 }, tag: 'fire' });
    game.world({
      ...{ height: 16.5, air: 'fireflies', ground: { color: '#5d9150' }, move: { speed: 4.8, sprint: 4.8, jump: 0 } },
      sun: { color: EVENING[i], intensity: 2.9 - i * 0.4, dir: [-0.7, 0.6 - i * 0.05, 0.35] },
      ambient: { sky: i > 2 ? '#c4c8f0' : '#ffe6d0', ground: '#7a6a70', intensity: 1.7 - i * 0.06 },
    });
  },
  dress(game, p, role) {
    const { color, look, weapon } = ROLES[role];
    p.role = role;
    p.look = { ...p.look, ...look, shirt: color, accent: color };
    p.paint = { top: color };
    // Only for the picture: inside() finds what is hit.
    p.give(weapon && { damage: 0, range: 0.5, auto: true, ...weapon });
    p.data.gear?.remove();
    p.data.gear = role === 'shield' ? game.spawn({ model: 'grumpy-buckler' }).attach(p, [0, 0.3, -0.55]) : null;
  },
  onDress(game, { player: p }) {
    this.dress(game, p, p.role);
  },
  start(game) {
    game.setTimer(game.state.hard.secs);
    game.players.forEach(this.tell);
  },
  tell: (p) => p.banner('You are the ' + p.role, { sub: 'A golden ring? A friend has stopped it: hit it now!', color: ROLES[p.role].color, secs: 4 }),
  up: (game) => game.players.filter((p) => !p.data.down),

  // --- Who comes ---
  wave(game, kinds, much, z) {
    const s = game.state;
    const n = Math.round(2 * game.players.length ** 1.45 * s.hard.foes * much * (1 + 0.12 * s.lit));
    for (let k = 0; k < n; k++) s.queue.push([kinds[k % kinds.length], z]);
    game.sound('horn', null, { volume: 0.5 });
  },
  enter(game, [kind, z]) {
    const { hp, color, big, flies } = GRUMPS[kind];
    const n = game.players.length;
    // Out of the earth at the edge, where nobody stands.
    const free = (a) => Math.min(...game.players.map((p) => V.flat(a, p)));
    const spots = Array.from({ length: 6 }, (_, i) => [(i % 2 ? 1 : -1) * rand(8.6, 11.5), 0, z + rand(-6, 6)]);
    const pos = big ? [0, 0, z] : spots.sort((a, b) => free(b) - free(a))[0];
    const e = game.spawn({ model: 'grumpy-' + kind, pos: V.add(pos, [0, flies ? 6 : -1.4, 0]), color });
    e.data = { ...GRUMPS[kind], parts: [], off: 0, by: null, strike: 0, next: 0, low: 0, burn: 0 };
    e.data.hp = hp * (big ? n ** 1.3 * game.state.hard.foes : 0.15 + n * 0.3);
    e.moveTo(V.add(pos, [0, flies ? 1.4 : 0, 0]), 0.5);
    if (!flies) game.fx('dust', pos, { size: 1.2 });
    game.state.foes.push(e);
    return e;
  },
  tick(game, dt) {
    const s = game.state;
    if (s.over) return;
    s.beat++;
    // Not too many at once: the others wait until there is room.
    if (s.queue.length && (s.gap -= dt) < 0 && s.foes.length < 4 + 1.6 * game.players.length) {
      s.gap = 0.4;
      this.enter(game, s.queue.shift());
    }
    this.travel(game, dt);
    for (const p of game.players) this.live(game, p, dt);
    for (const e of s.foes) if ((s.beat + e.id) % 6 === 0) this.walk(game, e, dt * 6);
    s.foes = s.foes.filter((e) => e.data.hp > 0);
  },

  // --- The flame ---
  travel(game, dt) {
    const s = game.state;
    const f = s.flame;
    const z = f.pos[2];
    const next = s.lit + 1;
    const there = V.flat(f, at(next));
    // Who stands still with it for long puts it down, or nobody else could carry it.
    const { by } = f.data;
    if (by?.moving) by.effect('awake', 12);
    else if (by && !by.wait('awake')) this.put(game);
    const home = !f.data.by && V.flat(f, at(s.lit)) < 3;
    f.data.fuel = Math.min(100, f.data.fuel + (home ? 1.5 : -s.hard.burns) * dt);
    s.calm = s.foes.length || s.queue.length ? 0 : s.calm + dt;
    // Who stays too long gets visitors.
    if (s.calm > 16) this.wave(game, ['mushroom', pick(['turnip', 'wasp'])], 0.6, z);
    // Halfway they wait on the way that the flame takes.
    if (s.seen === s.lit && z < at(s.lit)[2] - 8) {
      s.seen++;
      this.wave(game, [s.ways[s.lit][f.pos[0] < 0 ? 0 : 1]], 0.7, z - 6);
    }
    if (next === N - 1 && !s.boss && there < 15) {
      s.boss = this.enter(game, ['troll', at(next)[2] + 3.5]);
      this.wave(game, ['mushroom', 'turnip'], 0.6, at(next)[2]);
      game.banner('A troll sits on the way home', { sub: 'One keeps him busy, the others tickle his pink back', color: '#ffd23f' });
      game.sound('roar');
    }
    const free = there < 3 && !(s.boss?.data.hp > 0) && !s.foes.some((e) => V.flat(e, at(next)) < 4.5);
    s.light = free ? s.light + dt / 3 : 0;
    if (s.light >= 1) this.kindle(game, next);
    else if (f.data.fuel <= 0) this.lose(game, 'The flame went out after ' + next + ' of ' + N + ' fires');
  },
  kindle(game, i) {
    const s = game.state;
    this.put(game);
    s.flame.pos = at(i, 1.9);
    // A new fire takes its share, and gives it back slowly.
    s.flame.data.fuel = Math.max(25, s.flame.data.fuel - 35);
    Object.assign(s, { lit: i, light: 0 });
    this.burn(game, i);
    game.sound('fanfare');
    game.fx('confetti', at(i), { size: 2 });
    if (i === N - 1) return this.win(game);
    game.banner('Fire ' + (i + 1) + ' of ' + N, { sub: 'The flame is small now. Stay until it has grown', color: '#ffb14a' });
    this.wave(game, i === 1 ? ['mushroom', 'wasp'] : ['mushroom', 'turnip', 'wasp'], 1, at(i)[2]);
    if (i === 2) s.queue.push(['troll', at(i)[2] - 9]);
  },
  win(game) {
    const s = game.state;
    s.over = true;
    for (const e of s.foes) this.cheer(game, e);
    // Everybody dances around the last fire, also who was far behind.
    game.players.forEach((p, k) => {
      p.teleport(V.add(at(N - 1), V.circle(3.4, k, game.players.length)));
      Object.assign(p, { frozen: true, pose: 'stand' });
      p.camera({ mode: 'top', at: at(N - 1, 0, 11).with(1, 9), to: at(N - 1, 0, -3) });
      p.emote('dance', 5);
    });
    game.banner('Home!', { sub: 'Everybody is warm, and nobody is grumpy', color: '#ffd23f', secs: 4 });
    for (let k = 0; k < 6; k++) game.after(k * 0.6, () => game.fx('confetti', at(N - 1, rand(-6, 6), rand(-4, 4)), { size: 2 }));
    game.after(4.5, () => game.end({ winners: game.players, reason: 'Home, with ' + Math.round(game.timeLeft ?? 0) + ' seconds of light left' }));
  },
  lose(game, reason) {
    if (game.state.over) return;
    game.state.over = true;
    game.world({ sun: { intensity: 0.4 }, ambient: { intensity: 0.8 } });
    game.fx('smoke', game.state.flame, { size: 2 });
    game.sound('lose');
    game.banner('It is dark now', { sub: reason, secs: 3 });
    game.after(3, () => game.end({ winners: [], reason }));
  },
  onTimeUp(game) {
    this.lose(game, 'Night has come, at fire ' + (game.state.lit + 1) + ' of ' + N);
  },
  put(game) {
    const { flame, grip } = game.state;
    const p = flame.data.by;
    if (!p) return;
    flame.data.by = null;
    flame.attach(null);
    Object.assign(flame, { pos: [p.pos[0], 0, p.pos[2]], use: 'Take the flame' });
    grip.remove();
    p.speed = 1;
  },
  onUse(game, { player: p, thing }) {
    const s = game.state;
    if (p.data.down || s.over) return;
    if (thing === s.grip) return this.put(game);
    // Two at the same moment: the first one has it.
    if (s.flame.data.by) return;
    s.flame.data.by = p;
    p.effect('awake', 12);
    s.flame.use = null;
    s.flame.attach(p, [0, 0.35, -0.75]);
    s.grip = game.spawn({ shape: 'none', size: [0.2, 0.2, 0.2], only: p, use: 'Put it down' }).attach(p, [0, 0.8, -0.6]);
    p.speed = 0.8;
    game.sound('whoosh', p);
    p.say('I have the flame!', 1.5);
  },

  // --- Friends ---
  live(game, p, dt) {
    const s = game.state;
    const d = p.data;
    if (!d.down) {
      if (p.input.primary) this.act(game, p, 'main');
      if (V.flat(p, at(s.lit)) < 6) p.hp = Math.min(p.maxHp, p.hp + (s.calm ? 0.5 : 0.1) * dt);
      return;
    }
    d.down += dt;
    const friend = this.up(game).some((o) => V.flat(o, p) < 1.8);
    d.help = friend ? d.help + dt / 1.5 : 0;
    if (friend && s.beat % 8 === 0) game.fx('hearts', p, { size: 0.6 });
    if (d.help < 1 && d.down < 10) return;
    Object.assign(d, { down: 0, help: 0 });
    Object.assign(p, { frozen: false, pose: 'stand', hp: 3 });
    p.effect('safe', 2);
    game.sound('powerup', p);
  },
  ouch(game, p, n) {
    const s = game.state;
    if (p.data.down || p.wait('safe')) return;
    if (p.wait('hold')) return game.sound('tick', p);
    p.effect('safe', 0.8);
    p.hp = Math.max(0.1, p.hp - n);
    p.shake(0.4);
    game.sound('hurt', p);
    if (p.hp >= 0.9) return;
    if (s.flame.data.by === p) this.put(game);
    s.flame.data.fuel -= 7 * s.hard.burns; // every fall costs light
    p.data.down = 0.01;
    Object.assign(p, { hp: 0.1, frozen: true, pose: 'sit' });
    p.say('Help me up!', 4);
  },

  // --- Moves ---
  /** Those that a move reaches, the nearest first. */
  inside(game, p, m) {
    const far = (e) => V.flat(p, e) - (e.data.big ? 1 : 0);
    const high = ({ data: d }) => d.flies && Math.max(d.low, d.off) < game.time;
    return game.state.foes
      .filter((e) => e.data.hp > 0 && far(e) < m.far && (far(e) < 0.9 || p.facing(e) > m.wide) && !(m.low && high(e)))
      .sort((a, b) => far(a) - far(b))
      .slice(0, m.most);
  },
  act(game, p, which) {
    const s = game.state;
    const { color, [which]: m } = ROLES[p.role];
    if (p.data.down || s.over || s.flame.data.by === p || !p.ready(which, m.every)) return;
    const ahead = (far, up = 0) => V.add([p.pos[0], up, p.pos[2]], V.scale(V.dir(p.turn), far));
    if (which === 'extra') game.fx('ring', p, { color, size: Math.min(m.far, 4) });
    if (m.fire) {
      const fire = game.spawn({ model: 'grumpy-blaze', pos: ahead(3), size: [2.6, 1.2, 2.6], tag: 'fire', light: { color: '#ff9a4a', power: 4, range: 6 } });
      fire.data = { by: p };
      fire.remove(6);
      return game.sound('explosion', p, { volume: 0.4 });
    }
    if (m.call) {
      p.effect('hold', 4);
      p.say('Come here!', 1.5);
      return game.sound('bell', p);
    }
    const list = this.inside(game, p, m);
    if (m.arrow) return this.shoot(game, p, m, list, ahead);
    if (m.ice) for (const far of [2, 3.6, 5.2]) game.fx('splash', ahead(far, 0.3), { color: '#a9e4ff', size: far / 3 });
    game.sound(m.ice ? 'whoosh' : 'swing', p);
    p.data.gear?.attach(p, [0, 0.3, -1]);
    game.after(0.2, () => p.data.gear?.attach(p, [0, 0.3, -0.55]));
    for (const e of list) this.hit(game, e, p, m);
  },
  shoot(game, p, m, list, ahead) {
    const to = m.most && list[0] ? list[0].pos : ahead(m.far);
    // An arrow through a fire burns.
    const near = (f) => V.flat(p, f) < V.flat(p, to) && p.facing(f) > 0 && V.flat(p, f) * Math.sqrt(1 - Math.min(1, p.facing(f) ** 2)) < 1.1;
    const burn = game.find('fire').some(near);
    const color = burn ? '#ff8a2a' : ROLES.archer.color;
    const arrow = game.spawn({ size: [m.arrow, m.arrow, 1.1], color, mat: 'glow', pos: ahead(0.6, 1), turn: V.turn(p, to) });
    const secs = (x) => V.flat(p, x) / 30;
    arrow.moveTo([to[0], 0.7, to[2]], secs(to)).remove(secs(to));
    game.sound('swing', p);
    for (const e of list) game.after(secs(e), () => this.hit(game, e, p, { ...m, burn }));
  },
  /** Every hit goes through here: what a friend has stopped breaks at once. */
  hit(game, e, p, m) {
    const d = e.data;
    if (d.hp <= 0 || game.state.over) return;
    const set = d.off > game.time && d.by !== p;
    let n = m.hurt;
    if (d.big) n *= (Math.abs(round(e, p)) > 100 ? 2 : 0.3) * (set ? 1.5 : 1);
    else if (set) n = 10;
    if (m.burn) this.ignite(game, e, p);
    d.hp -= n;
    if (n > 3) {
      game.fx('sparks', V.add(e.pos, [0, 0.8, 0]), { size: 1.6, color: ROLES[p.role].color, sound: d.big ? 'punch' : 'break' });
      p.score++;
      if (set) d.by.score++;
    } else if (!m.quiet) {
      game.fx('dust', V.add(e.pos, [0, 0.8, 0]), { size: 0.6, sound: 'punch', volume: 0.4 });
      e.during(0.15, { shake: 0.7 });
    }
    if (d.hp <= 0) this.cheer(game, e);
    else if (set) this.free(e);
    else if (m.stop) this.stop(game, e, p, d.big ? m.stop / 2 : m.stop, m.ice);
  },
  /** Frozen, or on its side. */
  stop(game, e, p, secs, ice) {
    const d = e.data;
    const [w, h] = e.size;
    const [x, , z] = e.pos;
    const add = (o) => d.parts.push(game.spawn({ on: e, mat: 'glow', color: '#ffd23f', ...o }));
    this.free(e);
    Object.assign(d, { off: game.time + secs, by: p, strike: 0 });
    // The ring is for those who can break it now.
    add({ shape: 'ring', pos: [x, 0.08, z], size: [w * 1.7, 0.1, w * 1.7], only: game.players.filter((o) => o !== p) });
    if (ice) add({ model: 'grumpy-ice', pos: [x, 0, z], size: [w * 1.4, h * 1.2, w * 1.4], mat: 'matte' });
    else add({ model: 'grumpy-dizzy', pos: [x, h, z], spin: 1 });
    if (ice) e.color = '#bfeaff';
    else if (!d.big) e.tilt = [0, 0, 90];
    e.moveTo([x, e.tilt ? w * 0.45 : 0, z], 0.12);
  },
  /** On its feet again. */
  free(e) {
    for (const t of e.data.parts) t.remove();
    Object.assign(e.data, { off: 0, parts: [] });
    Object.assign(e, { tilt: null, color: e.data.color });
  },
  ignite(game, e, by) {
    if (e.data.burn < game.time) game.spawn({ model: 'grumpy-blaze', on: e, pos: V.add(e.pos, [0, e.size[1] * 0.6, 0]), size: [0.9, 1, 0.9] }).remove(3);
    Object.assign(e.data, { burn: game.time + 3, burner: by });
  },
  /** Nobody is hurt: it is not grumpy any more, and leaves a flower. */
  cheer(game, e) {
    const pos = [e.pos[0], 0, e.pos[2]];
    this.free(e);
    e.data.hp = 0;
    game.fx('confetti', V.add(pos, [0, 0.8, 0]), { sound: 'pop' });
    if (e.data.big) {
      game.banner('The troll goes to sit down. He is not grumpy any more', { color: '#ffd23f' });
      e.label = 'That tickles!';
      game.after(2.5, () => (e.solid = true));
      return e.moveTo([pos[0] < 0 ? -10 : 10, -0.5, pos[2]], 2.4, 180);
    }
    e.remove();
    game.spawn({ model: 'flower', pos, color: e.color, size: [0.45, 0.7, 0.45] }).remove(40);
  },

  // --- Grumps ---
  /** Five times a second for each of them. */
  walk(game, e, dt) {
    const s = game.state;
    const f = s.flame;
    const d = e.data;
    const now = game.time;
    const far = (x) => V.flat(e, x);
    const fire = game.find('fire').find((t) => t.data?.by && far(t) < 1.9);
    if (fire) this.ignite(game, e, fire.data.by);
    if (d.burn > now) this.hit(game, e, d.burner, { hurt: 0.3, quiet: true });
    if (d.hp <= 0 || d.off > now) return;
    if (d.off) this.free(e);
    const up = this.up(game).sort((a, b) => far(a) - far(b));
    const near = up.find((p) => p.wait('hold') && far(p) < 9) ?? up[0];
    const goal = near && (f.data.by || far(near) < far(f) + 5) ? near : f;
    if (d.strike) return d.strike < now && this.strike(game, e, goal);
    const want = V.turn(e, goal);
    const by = bend(e.turn, want);
    if (far(goal) < d.reach && d.next < now && Math.abs(by) < 50) {
      Object.assign(d, { strike: now + d.wind, low: now + 1.6 });
      e.during(d.wind, { shake: 0.5 });
    }
    let to = e.pos;
    // They come from different sides. Around everything, never through it.
    const side = d.big ? 0 : ((e.id % 7) - 3) * 9 * Math.min(1, far(goal) / 5);
    if (far(goal) > d.reach * 0.85) to = V.add(to, V.scale(V.dir(want + side), d.speed * dt));
    for (const o of s.foes) if (o !== e) to = this.outside(to, o.pos, (o.size[0] + e.size[0]) * 0.55);
    for (const p of up) to = this.outside(to, p.pos, 0.35 + e.size[0] * 0.45);
    for (const [pos, r] of s.round) to = this.outside(to, pos, r + e.size[0] * 0.3);
    e.moveTo([to[0], d.flies && d.low < now ? 1.4 : 0, to[2]], dt, e.turn + clamp(by, -d.turns * dt, d.turns * dt));
  },
  strike(game, e, goal) {
    const s = game.state;
    const d = e.data;
    Object.assign(d, { strike: 0, next: game.time + d.rest });
    if (d.big) game.fx('dust', V.add(e.pos, V.scale(V.dir(e.turn), 1.8)), { size: 2.5, sound: 'hammer' });
    if (V.flat(e, goal) > d.reach + 0.5) return;
    if (goal !== s.flame) return this.ouch(game, goal, d.hurt);
    s.flame.data.fuel -= 1.5 * d.hurt * s.hard.burns;
    game.fx('smoke', goal, { size: 0.6 });
  },
  /** The place next to a circle, a little to the side, or who comes straight at it stands still. */
  outside(to, pos, r) {
    const [x, z] = [to[0] - pos[0], to[2] - pos[2]];
    const far = Math.hypot(x, z);
    const out = (r - far) / (far || 1);
    return out > 0 ? [to[0] + x * out + z * out * 0.4, to[1], to[2] + z * out - x * out * 0.4] : to;
  },

  onAction(game, { player: p, action }) {
    if (action === 'primary') this.act(game, p, 'main');
    if (action === 'secondary') this.act(game, p, 'extra');
    const role = NAMES[action - 1];
    if (!role || role === p.role || p.data.down) return;
    if (V.flat(p, at(game.state.lit)) > 6) return p.tip('Change your role at a fire');
    const others = game.players.filter((o) => o.role === role);
    const bot = others.find((o) => o.isBot);
    if (others.length && !bot) return p.tip('Somebody is that already');
    // Bots don't mind.
    if (bot) this.dress(game, bot, p.role);
    this.dress(game, p, role);
    this.tell(p);
  },
  onHit: () => false,

  hud(game, p) {
    const s = game.state;
    const f = s.flame.data;
    if (s.over) return { objective: s.lit === N - 1 ? 'Home!' : 'It is dark now' };
    const { main, extra, color } = ROLES[p.role];
    const texts = [
      [p.data.down, 'Wait for a friend, they can help you up'],
      [f.by === p, 'Carry the flame to the next fire. You can not fight now'],
      [s.light, 'The fire begins to burn!'],
      [f.by, 'Keep ' + f.by?.name + ' safe'],
      [s.calm && f.fuel < 60, 'It is quiet. Let the flame grow a little'],
      [s.calm, 'Take the flame and go on'],
      [true, 'What a friend has stopped, you break'],
    ];
    const slots = [
      { key: 'Click', label: main.label, color, active: !p.wait('main') },
      { key: 'Right click', label: extra.label, color, active: !p.wait('extra') },
    ];
    if (s.calm && V.flat(p, at(s.lit)) < 6) NAMES.forEach((n, i) => slots.push({ key: String(i + 1), label: n, color: ROLES[n].color, active: n === p.role }));
    const bars = [{ label: 'Flame', value: Math.max(0, Math.round(f.fuel)), max: 100, color: '#ffb14a' }];
    return { objective: texts.find(([is]) => is)[1], slots, lines: ['Fire ' + (s.lit + 1) + ' of ' + N], bars };
  },

  // --- Bots ---
  bot(game, b) {
    const s = game.state;
    const f = s.flame;
    if (b.data.down || s.over) return b.stop();
    const first = (to, of = this.up(game)) => of.every((p) => p.data.down || V.flat(p, to) >= V.flat(b, to));
    const goal = at(Math.min(N - 1, s.lit + 1));
    if (f.data.by === b) return this.haul(game, b, goal);
    const hurt = b.nearest(game.players.filter((p) => p.data.down));
    if (hurt && first(hurt)) return b.goTo(hurt, { near: 1 });
    // Somebody has to carry. People get the first chance.
    const home = V.flat(f, at(s.lit)) < 3;
    const well = f.data.fuel > 85 && game.players.every((p) => p.hp > p.maxHp * 0.7);
    const wait = !home ? 1 : !well ? 13 : game.bots.length < game.players.length ? 7 : 4;
    if (!f.data.by && V.flat(f, goal) > 2.8 && s.calm > wait && first(f, game.bots)) return b.useThing(f);
    if (s.foes.length) return this.fight(game, b);
    b.goTo(V.add(f.pos, V.circle(2.8, b.id % 8, 8)), { near: 1 });
  },
  haul(game, b, goal) {
    const s = game.state;
    const close = s.foes.filter((e) => V.flat(b, e) < 4).length;
    if (close > 1 || (V.flat(b, goal) < 2.6 && close + s.foes.length)) return b.press('use');
    // Turnips are the hardest, so it takes the other way.
    const x = s.ways[s.lit][0] === 'turnip' ? 7.6 : -7.6;
    const z = b.pos[2] - goal[2] - GAP / 2;
    b.goTo(z > 6 ? V.add(goal, [x, 0, GAP / 2 + 4]) : z > -4 ? V.add(goal, [x, 0, GAP / 2 - 6]) : V.add(goal, [0, 0, 2]), { near: 0.8 });
  },
  /** Breaks what a friend has stopped, stops what is free, and goes behind the big one. */
  fight(game, b) {
    const { foes } = game.state;
    const { main, extra } = ROLES[b.role];
    const far = (e) => V.flat(b, e);
    const worth = (e) => {
      const { off, by, big, flies } = e.data;
      return (off < game.time + 0.3 ? 0 : by === b ? -5 : 7) - (main.low && flies && !off ? 4 : 0) - (big ? 3 : 0) - far(e);
    };
    const e = foes.reduce((a, o) => (worth(o) > worth(a) ? o : a));
    if (this.inside(game, b, extra).length > 2 || (extra.call && foes.some((o) => o.data.big && far(o) < 6))) b.press('secondary');
    const at = round(e, b);
    const behind = Math.abs(at) > 105;
    // Around the big one, not through him.
    if (e.data.big && b.role !== 'shield') {
      b.goTo(V.add(e.pos, V.scale(V.dir(e.turn + (behind ? 180 : at < 0 ? -110 : 110)), main.arrow ? 6 : behind ? 2.4 : 4.5)), { near: 0.5 });
      if (!behind) return;
    } else if (main.far > 5 && far(b.nearest(foes)) < 3) b.flee(b.nearest(foes));
    else if (far(e) > main.far * 0.7) b.goTo(e, { near: main.far * 0.6 });
    else b.stop();
    b.lookAt(e);
    if (chance(0.8) && this.inside(game, b, main).length) b.press('primary');
  },
});
