// Hands Off the Cake: the towers do the shooting, but somebody has to carry them, turn them and feed them.
const { cone } = PART;

const FAR = 17;
const VIEW = 65; // degrees that a tower sees to each side
const CAKE = 12;
const FOES = {
  goose: { hp: 3, speed: 1.7, bites: 1, size: [0.75, 1.3, 1.1], name: 'Geese', tip: 'Let the towers look at the path' },
  tomato: { hp: 2, speed: 3.6, bites: 1, size: [0.8, 0.9, 0.8], name: 'Tomatoes', tip: 'They are fast. Honey makes them slow' },
  snail: { hp: 5, speed: 1.1, bites: 2, size: [0.8, 1.1, 1.4], name: 'Snails', tip: 'Shots from ahead bounce off. Hit them from the side' },
  gnome: { hp: 2, speed: 2.1, bites: 0, size: [0.6, 1.25, 0.6], name: 'Gnomes', tip: 'They sit on your towers. Lift a tower to shake them off' },
  boss: { hp: 36, speed: 1.15, bites: 1, size: [2.5, 4.3, 3.7], name: 'Mother Goose', tip: 'She is big, and she tries every side' },
};
const WAVES = 'goose|tomato goose|goose snail|gnome tomato|snail goose|tomato gnome goose|snail tomato goose|goose tomato|snail gnome|boss gnome'.split('|');
const TOWERS = {
  pea: { every: 0.75, hurt: 1, range: 7, ammo: 10, color: '#8be35f', sound: 'pop', fx: 'sparks', name: 'Pea shooter' },
  honey: { every: 0.9, hurt: 0, range: 5.5, ammo: 8, color: '#ffc233', sound: 'splash', fx: 'paint', name: 'Honey pump' },
  melon: { every: 2.4, hurt: 2, range: 9, ammo: 4, color: '#ff6b81', sound: 'squish', fx: 'splash', name: 'Melon thrower' },
};
const ORDER = ['pea', 'honey', 'melon', 'pea', 'pea', 'melon', 'honey', 'pea'];
const LEVELS = { Easy: 0.5, Normal: 1, Hard: 1.25 };
const BEDS = V.ring(15.5, 4, 0, 0.5);
const patch = () => V.add(pick(BEDS), V.circle(1.6, randInt(0, 7), 8)); // where a berry grows
const MID = [0, 0, 0];
const SIGNS = ['▲ ', '▶ ', '▼ ', '◀ '];
/** A place on the way from a side to the cake: so far from the cake, and so far beside the way. The sides go around from the top. */
const way = (side, far, off = 0) => V.go(V.scale(V.dir(side * -90), far), side * -90 - 90, off);
/** How many degrees a place is away from where something looks. */
const angle = (from, turn, to) => Math.abs(V.bend(turn, V.turn(from, to)));

// Models in short: shape, colour, place, size, maybe a turn, and ~ with a limb. A big letter makes two, left and right.
const SHAPES = { s: 'sphere', c: 'cyl', k: 'cone', b: 'box' };
const BARREL = 'c #9a6a42 0 .28 0 .8 .56 .8; c #5f4630 0 .12 0 .84 .07 .84; c #5f4630 0 .46 0 .84 .07 .84; ';
const MODELS = {
  goose: `s A 0 .5 .12 .62 .54 .86; k A 0 .62 .58 .3 .4 .2 60 0 0 ~tail; S B .29 .54 .16 .14 .36 .6 ~arm; c A 0 .82 -.26 .17 .56 .17 -10 0 0; s A 0 1.1 -.34 .3 .28 .34;
    k #ff9a2e 0 1.07 -.56 .17 .26 .13 -90 0 0; S #2b2b33 .12 1.16 -.44 .07 .07 .07 ~eye; C #ff9a2e .14 .16 .08 .06 .3 .06 ~leg; S #ff9a2e .14 .03 0 .18 .06 .28 ~leg`,
  tomato: `s #f2503f 0 .42 0 .8 .72 .8; b #4fae4a 0 .79 0 .46 .04 .12; B #4fae4a 0 .79 0 .46 .04 .12 0 60 0; S #ffffff .15 .54 -.32 .2 .22 .12 ~eye;
    S #2b2b33 .14 .54 -.38 .09 .09 .09 ~eye; B #8a1f22 .16 .7 -.36 .2 .05 .06 0 0 22; S #f2503f .44 .36 -.06 .14 .26 .16 0 0 24 ~arm; s #8a1f22 0 .32 -.36 .26 .1 .1`,
  snail: `s #f0d29a 0 .14 0 .46 .28 1.36 ~foot; s #f0d29a 0 .34 -.5 .32 .5 .32; s #a86bd6 0 .62 .16 .56 .9 .9; s #ffd6f2 0 .62 .16 .64 .5 .5; s #a86bd6 0 .62 .16 .7 .24 .24;
    C #f0d29a .11 .72 -.56 .06 .4 .06; S #ffffff .11 .95 -.56 .16 .16 .16 ~eye; S #2b2b33 .11 .96 -.63 .08 .08 .06 ~eye`,
  gnome: `c #3f7cff 0 .3 0 .5 .5 .44; c #5b3a26 0 .26 0 .52 .08 .46; S #5b3a26 .13 .05 -.08 .2 .12 .3 ~leg; S #3f7cff .3 .38 0 .15 .36 .17 0 0 22 ~arm; S #ffd9b8 .35 .2 -.02 .14 .13 .14 ~arm; s #ffd9b8 0 .68 0 .4 .38 .38; s #ffffff 0 .52 -.15 .36 .4 .2;
    s #ff9d86 0 .66 -.22 .12 .12 .12; S #2b2b33 .1 .74 -.18 .06 .06 .06 ~eye; k #e8323c 0 1 0 .46 .5 .46`,
  pea: BARREL + 's A 0 .86 .04 .68 .64 .68; c A 0 .88 -.36 .24 .5 .24 90 0 0; c #4f9e3f 0 .88 -.62 .36 .12 .36 90 0 0; S #2b2b33 .17 1 -.25 .12 .12 .12',
  honey: BARREL + 'c A 0 .7 0 .7 .24 .7; c #ffd970 0 .92 0 .6 .24 .6; s A 0 1.06 0 .54 .36 .54; k #fff3d0 0 .84 -.46 .42 .36 .42 90 0 0',
  melon: BARREL + 'c #3d8f4a 0 .94 -.1 .6 .8 .6 -50 0 0; c #bfe8a0 0 1.18 -.38 .66 .1 .66 -50 0 0; s A 0 1.17 -.37 .46 .46 .46',
  sack: 's #d9b27a 0 .26 0 .6 .52 .56; k #d9b27a 0 .52 0 .4 .3 .4; c #b5462f 0 .54 0 .24 .07 .24',
  berry: 's #f0386b 0 .32 0 .5 .42 .5; k #f0386b 0 .14 0 .42 .28 .42 180 0 0; B #4fae4a 0 .53 0 .4 .05 .1 0 45 0',
  post: 'c #f0e2c8 0 .6 0 .5 1.2 .5; c #ff7a9a 0 .3 0 .52 .2 .52; c #ff7a9a 0 .8 0 .52 .2 .52; s #ff7a9a 0 1.5 0 .7 .7 .7',
  arrow: 'B A .28 .02 0 .8 .03 .26 0 -40 0',
};
const SIZES = { post: [0.7, 1.9, 0.7], sack: [0.6, 0.7, 0.6], berry: [0.5, 0.6, 0.5], arrow: [1.2, 0.04, 0.9] };

defineGame({
  name: 'Hands Off the Cake',
  about: 'Geese, tomatoes and gnomes want your cake. The towers shoot by themselves, but you have to carry them to the right path and feed them.',
  story: `
    You have a garden with one big cake in the middle, and geese, tomatoes, snails and gnomes come for it.
    Aim: keep at least one slice until the end, all together. The towers shoot by themselves, but only you can carry, turn and feed them.

    1. Paths lead to the cake from every side. Arrows and a word on the screen say from where the next wave comes, and who.
    2. Carry towers to that path and put them down looking at it: a tower sees only what is in front of it. Carrying makes one slower.
    3. A tower runs empty. Take a sack from a barrel and bring it there.
    4. Each kind wants something else: tomatoes are fast and need honey, shots from ahead bounce off snails,
       and gnomes sit down on a tower, which is stuck until somebody lifts it.
    5. With empty hands one can shoo away what is close. Berries from the beds make new slices, so there is always something to do.
    6. The last wave is Mother Goose. She takes a lot, and tries another side when she has had enough of one.

    Tense: feed the towers here, or carry them over to where the next ones come from? There are never enough hands for both.
    The end: Mother Goose is beaten or the time is up, and all have won if some cake is left. Without cake all have lost.
    Never: a wave without arrows before it. A wave from a side that the last one came from. Players who are hurt or out.
  `,
  realm: 'arcade',
  costume: 'own',
  rating: 'everyone',
  music: 'bouncy',
  camera: 'top',
  players: { min: 2, max: 8, fill: 4 },
  duration: 240,
  use: [bounds({ size: [30, 30] }), collect({ model: 'berry', tag: 'berry', count: 6, every: 1.9, up: 0.1, area: patch })],
  settings: { level: { type: 'choice', label: 'How hard', default: 'Normal', options: Object.keys(LEVELS) } },
  controls: [
    { key: 'E', label: 'Take a tower or a sack, or put it down' },
    { key: 'Click', label: 'Shoo! with empty hands' },
  ],
  tags: ['co-op', 'defense'],

  setup(game) {
    for (const [name, text] of Object.entries(MODELS)) {
      const parts = text.split(/;\s+/).map((line) => {
        const [shape, color, ...n] = line.split(' ').filter((w) => w[0] !== '~');
        const [x, y, z, w, h, d, a = 0, b = 0, c = 0] = n.map(Number);
        return { shape: SHAPES[shape.toLowerCase()], color, at: [x, y, z], size: [w, h, d], turn: [a, b, c], both: !SHAPES[shape], limb: line.split('~')[1] };
      });
      game.model(name, { size: FOES[name]?.size ?? SIZES[name] ?? [0.9, 1.3, 1], parts });
    }
    // What a tower sees is five narrow triangles side by side, flat on the floor.
    const ray = (a) => cone(V.scale(V.dir(a), 0.5), [0.46, 1, 0.01], 'A', { turn: [90, 0, -a] });
    game.model('fan', { size: [1, 0.02, 1], parts: [-0.8, -0.4, 0, 0.4, 0.8].map((k) => ray(k * VIEW)) });
    const s: any = (game.state = { foes: [], queue: [], gates: [], next: [], clock: 0, wave: 0, cake: CAKE, fruit: 0, beat: 0 });
    this.garden(game, s);
    const n = game.players.length + 2;
    s.towers = Array.from({ length: n }, (_, i) => this.tower(game, ORDER[i % 8], (i / n) * 360 + 20, i));
    s.towers.forEach(this.show);
    game.spawnPoints = V.ring(4.8, 8);
  },
  tower(game: Game, kind, turn, i) {
    const { color, name, ammo } = TOWERS[kind];
    const pos = V.scale(V.dir(turn), 2.9);
    const t = game.spawn({ model: kind, color, pos, turn, use: name, reach: 2.1, tag: 'tower' });
    // Each fan lies a little higher than the last one, so that two of them don't flicker.
    const fan = game.spawn({ model: 'fan', color, mat: 'ghost', pos: V.add(pos, [0, 0.07 + i * 0.006, 0]), turn, on: t });
    const bead = (a) => game.spawn({ shape: 'sphere', pos: V.go(pos, turn + a, 0.62), size: [0.22, 0.22, 0.22], color, on: t });
    t.data = { ...TOWERS[kind], kind, full: ammo, wait: 0, rider: null, hand: null, by: null, home: null, fan, beads: [130, 155, 180, 205, 230].map(bead) };
    return t;
  },
  garden(game: Game, s) {
    game.world({ height: 19, exposure: 0.8, air: 'leaves', ground: { color: '#6fae5c' }, sun: { dir: [-0.5, 0.8, 0.4], intensity: 2.6 } });
    game.world({ sky: { top: '#6fb8ee', bottom: '#ffe9c4', stars: false }, ambient: { sky: '#dfeaff', ground: '#8a9a76', intensity: 1.5 } });
    const bush = (pos, size) => game.spawn({ model: 'bush', pos, turn: rand(360), size, color: pick(['#3f8a48', '#4b9650', '#38803f']) });
    game.spawn({ shape: 'cyl', pos: MID, size: [8.4, 0.05, 8.4], color: '#c9a77c', pattern: 'tiles' });
    game.spawn({ shape: 'cyl', pos: MID, size: [2.6, 0.3, 2.6], color: '#7fb0c9' });
    s.table = game.spawn({ model: 'cake', pos: [0, 0.3, 0], size: [2, 1.6, 2], tag: 'cake' });
    s.arrows = SIGNS.map((_, g) => {
      const turn = V.turn(way(g, 1), MID);
      game.spawn({ pos: way(g, 10.6), size: [2, 0.03, 13.4], turn, color: '#c29a68', pattern: 'dots' });
      for (const k of [-1.5, 1.5]) game.spawn({ model: 'post', pos: way(g, 15.4, k) });
      // The hedge has a gap at each path.
      for (let i = 2.9; i < 15; i += 1.7) for (const k of [-i, i]) bush(way(g, 15.9 + rand(0.3), k), [2, rand(1, 1.4), 1.8]);
      return [5.5, 8, 10.5, 13].map((r) => game.spawn({ model: 'arrow', pos: V.add(way(g, r), [0, 0.04, 0]), turn, color: '#ff4a2e', hidden: true }));
    });
    game.scatter(['tree', 'pine'], 26, { radius: 30, inner: 24, gap: 3 });
    for (const at of BEDS) {
      game.spawn({ shape: 'cyl', pos: at, size: [4.4, 0.06, 4.4], color: '#8f6240' });
      bush(at, [1.9, 1.2, 1.9]);
    }
    for (const k of [-5, 5]) {
      game.spawn({ model: 'barrel', pos: [k, 0, k], size: [1, 1.2, 1], color: '#6fcf5b', use: 'Take a sack', label: 'Sacks', tag: 'barrel' });
    }
  },
  crowd: (game: Game) => (0.3 * game.players.length ** 1.17 + 0.15) * LEVELS[game.settings.level],
  /** A wave every 18 seconds, from one or two sides, and never from the last ones. */
  plan(game: Game) {
    const s = game.state;
    if (s.wave === WAVES.length) return s.queue.length || s.foes.some((e) => e.kind !== 'gnome') || this.onTimeUp(game);
    if (s.clock < s.wave * 18) return;
    const n = s.wave++;
    const kinds = WAVES[n].split(' ');
    const boss = kinds[0] === 'boss';
    s.gates = shuffle(SIGNS.map((_, g) => g).filter((g) => !s.gates.includes(g))).slice(0, Math.min(2, kinds.length));
    const many = Math.round((boss ? 3 : 5 + n * 1.3) * this.crowd(game));
    for (let i = 0; i < Math.max(2, many); i++) {
      const k = boss ? Math.min(i, 1) : i % kinds.length;
      s.queue.push({ kind: kinds[k], gate: s.gates[k % s.gates.length], at: s.clock + 8 + (i * 10) / many });
    }
    this.warn(game, s.gates, kinds);
    game.sound(boss ? 'horn' : 'bell');
    // Who is new comes with a word about what to do.
    const fresh = kinds.find((k) => WAVES.findIndex((w) => w.includes(k)) === n);
    if (fresh) game.banner(FOES[fresh].name + '!', { sub: FOES[fresh].tip, color: '#ffd23f', secs: 3.5 });
  },
  /** Arrows on the path and a word on the screen say who comes from where. */
  warn(game: Game, gates, kinds) {
    const s = game.state;
    const from = (i) => kinds.filter((_, k) => k % gates.length === i).map((k) => FOES[k].name);
    s.next = gates.map((g, i) => [g, from(i).join(' and ')]);
    s.until = game.time + 13;
    for (const g of gates) for (const a of s.arrows[g]) a.during(13, { hidden: false });
  },
  enter(game: Game, { kind, gate }) {
    const boss = kind === 'boss';
    const hp = FOES[kind].hp * (boss ? this.crowd(game) : 1);
    const e: any = { kind, gate, hp, max: hp, runs: boss ? 2 : 0, r: FAR, side: boss ? 0 : rand(-0.6, 0.6), slow: 0, sit: 0, bite: 0, pos: way(gate, FAR) };
    const look = boss ? { model: 'goose', color2: '#ffb3c8' } : { model: kind, color2: '#cfd8e2' };
    e.thing = game.spawn({ ...look, size: FOES[kind].size, color: '#dcdcd6', pos: e.pos, turn: gate * -90 + 180 });
    game.state.foes.push(e);
  },
  tick(game, dt) {
    const s = game.state;
    s.clock += dt;
    this.plan(game);
    s.queue = s.queue.filter((q) => q.at > s.clock || this.enter(game, q));
    s.beat = (s.beat + 1) % 6;
    for (const e of s.foes) this.walk(game, Object.assign(e, { slow: e.slow - dt, sit: e.sit - dt }), dt);
    for (const t of s.towers) this.shoot(game, t, dt);
    s.foes = s.foes.filter((e) => e.hp > 0 || e.thing.act('fall').remove(0.7));
  },
  walk(game: Game, e, dt: number) {
    const s = game.state;
    const { speed, bites } = FOES[e.kind];
    const boss = e.kind === 'boss';
    const stop = boss ? 3.4 : 1.7;
    const step = e.sit > 0 ? 0 : speed * dt * (e.slow <= 0 ? 1 : boss ? 0.75 : 0.4);
    if (e.kind === 'gnome') {
      const near = (t) => V.flat(t, e.pos);
      const t = best(
        s.towers.filter((t) => !t.data.hand && !t.data.rider),
        (t) => -near(t),
      );
      if (!t) return;
      e.pos = V.go(e.pos, V.turn(e.pos, t), step);
      e.r = V.flat(e.pos, MID);
      if (!s.beat) e.thing.moveTo(e.pos, 0.2, V.turn(e.pos, t));
      if (near(t) > 0.8) return;
      s.foes = s.foes.filter((o) => o !== e);
      e.thing.pos = V.add(t.pos, [0, 1.15, 0]);
      t.data.rider = e.thing;
      game.sound('squish', t);
      return this.show(t);
    }
    e.r = Math.max(stop, e.r - step);
    e.pos = way(e.gate, e.r, e.side * Math.min(1, e.r / 5));
    if (!s.beat) e.thing.moveTo(e.pos, 0.2);
    if (e.r > stop || (e.bite -= dt) > 0) return;
    e.bite = 1.6;
    e.thing.act('strike');
    if (!boss) e.hp = 0;
    this.slice(game, -bites);
  },
  /** More cake, or less. */
  slice(game: Game, n) {
    const s = game.state;
    s.cake = clamp(s.cake + n, 0, CAKE);
    const big = 0.8 + 1.2 * Math.min(1.3, s.cake / CAKE);
    s.table.size = [big, big * 0.8, big];
    this.pop(game, s.table, n > 0 ? 'powerup' : 'squish', n > 0 ? 'hearts' : 'dust', { color: '#ff9ecb', size: 1.5 });
    if (!s.cake) this.onTimeUp(game);
  },
  /** from: where the shot comes from. The shell of a snail stops everything that comes from ahead. */
  hurt(game: Game, e, n, from, by) {
    if (e.hp <= 0) return;
    if (e.kind === 'snail' && angle(e.pos, e.thing.turn, from) < 70) return game.sound('tick', e.pos);
    e.hp -= n;
    if (e.hp <= 0) {
      if (by) by.score += e.max > 9 ? 5 : 1;
      return this.pop(game, e.pos, 'pop', 'confetti', { size: 0.8 });
    }
    e.thing.act('hurt');
    if (e.hp > (e.max * e.runs) / 3) return;
    this.pop(game, e.pos, 'horn', 'smoke', { size: 3, color: '#ffffff' });
    const gate = (e.gate + randInt(1, 3)) % 4;
    Object.assign(e, { gate, runs: e.runs - 1, r: FAR, pos: way(gate, FAR) });
    Object.assign(e.thing, { pos: e.pos, turn: gate * -90 + 180 });
    game.banner('She tries another side!', { color: '#ffd23f', secs: 1.5 });
    this.warn(game, [gate], ['boss']);
  },
  /** The fan is as big as what the tower sees while somebody has it. The beads are its ammunition, and a word says what is wrong. */
  show(t) {
    const { rider, ammo, hand, full, fan, beads, range } = t.data;
    const far = range * (hand ? 1 : 0.3);
    fan.size = [far, 0.02, far];
    fan.hidden = !hand && (!!rider || !ammo);
    beads.forEach((b, i) => (b.hidden = i >= Math.ceil((ammo / full) * 5)));
    t.label = hand ? null : rider ? 'Stuck!' : ammo ? null : 'Empty!';
    t.shake = rider ? 0.3 : 0;
  },
  shoot(game: Game, t, dt: number) {
    const d = t.data;
    if ((d.wait -= dt) > 0 || d.hand || d.rider || !d.ammo) return;
    const { foes } = game.state;
    const honey = d.kind === 'honey';
    const sees = (e) => V.flat(t, e.pos) < d.range && angle(t, t.turn, e.pos) < VIEW && e.r < FAR - 1.5;
    const seen = foes.filter((e) => e.hp > 0 && sees(e) && !(honey && e.slow > 0.4)).sort((a, b) => a.r - b.r);
    d.wait = seen.length ? d.every : 0.1;
    if (!seen.length) return;
    d.ammo--;
    this.show(t);
    const { pos } = seen[0];
    game.fx('tracer', V.add(t.pos, [0, 1, 0]), { to: V.add(pos, [0, 0.5, 0]), color: d.color });
    this.pop(game, pos, d.sound, d.fx, { color: d.color, size: d.kind === 'pea' ? 0.4 : 1 });
    const hit = d.kind === 'melon' ? foes.filter((e) => V.flat(e.pos, pos) < 2) : honey ? seen : [seen[0]];
    for (const e of hit) honey ? (e.slow = 3) : this.hurt(game, e, d.hurt, t.pos, d.by);
  },
  /** Whoever lifts a tower shakes off who sits on it. */
  lift(game: Game, p: Player, t) {
    const { rider } = t.data;
    rider?.remove();
    p.score += rider ? 1 : 0;
    this.pop(game, t, 'pop', rider ? 'confetti' : 'dust');
    Object.assign(t.data, { rider: null, hand: p, by: p });
    Object.assign(t, { use: 'Put it down', turn: 0 });
    t.attach(p, [0, 0.12, -1]);
    p.data.tower = t;
    p.speed = 0.85;
    this.show(t);
  },
  put(game: Game, p: Player) {
    const t = p.data.tower;
    p.data.tower = t.data.hand = null;
    p.speed = 1;
    t.attach(null);
    Object.assign(t, { use: t.data.name, turn: p.turn, pos: this.room(game, t, V.add(V.at(p), V.dir(p.turn))) });
    this.pop(game, t, 'hammer', 'dust', { size: 0.6 });
    this.show(t);
  },
  /** Beside the path and beside everything else, not in it. */
  room(game: Game, t, [x, , z]) {
    const off = (a, b) => (Math.abs(a) < 1.6 && Math.abs(b) > 2 ? (a < 0 ? -1.6 : 1.6) : clamp(a, -14, 14));
    let pos = [off(x, z), 0, off(z, x)];
    for (const o of game.things.filter((o) => ['cake', 'barrel', 'tower'].includes(o.tag) && o !== t && !o.data?.hand)) {
      const gap = o.tag === 'cake' ? 2 : 1.15;
      if (V.flat(pos, o) < gap) pos = V.go(V.at(o), V.turn(o, pos), gap);
    }
    return pos;
  },
  /** What one hears and sees when something happens. */
  pop(game: Game, at, sound, fx, o) {
    game.fx(fx, V.add(at.pos ?? at, [0, 0.8, 0]), { ...o, sound, volume: 0.6 });
  },
  hungry: (t) => !t.data.hand && t.data.ammo <= t.data.full * 0.8,
  onUse(game, { player: p, thing: t }) {
    const h = p.holding;
    if (p.data.tower) return this.put(game, p);
    if (h && t.tag === 'tower' && !this.hungry(t)) return p.tip('It is still full');
    h?.remove();
    if (t.tag === 'barrel') return p.pickUp(game.spawn({ model: 'sack', pos: p.pos, carry: true, tag: 'sack' }));
    if (!h) return t.data.hand || this.lift(game, p, t);
    p.gain(1);
    Object.assign(t.data, { ammo: t.data.full, by: p });
    this.pop(game, t, 'reload', 'hearts');
    this.show(t);
  },
  onDrop(game, { thing }) {
    const drop = (thing.data.drop = game.time);
    game.after(12, () => thing.holder || thing.data.drop !== drop || thing.remove());
  },
  onAction(game, { player: p, action }) {
    if (action !== 'primary' || p.holding) return;
    if (p.data.tower) return this.put(game, p);
    if (!p.ready('shoo', 1.6)) return;
    p.say('Shoo!', 0.8);
    p.act('spin', 0.35);
    game.fx('ring', p, { size: 2.4, color: '#ffffff' });
    game.sound('whoosh', p);
    for (const e of game.state.foes.filter((e) => e.kind !== 'boss' && V.flat(p, e.pos) < 2.4)) {
      if (e.kind === 'gnome') e.pos = V.go(e.pos, V.turn(p, e.pos), 1.5);
      Object.assign(e, { sit: 0.6, r: Math.min(FAR, e.r + 1.6) });
      this.hurt(game, e, 1, p.pos, p);
    }
  },
  /** Enough berries make a new slice, so there is always something to do. */
  berries: (game: Game) => game.players.length + 3,
  onCollect(game, { player: p, thing }) {
    const s = game.state;
    p.gain(1);
    this.pop(game, thing, 'ding', 'hearts', { size: 0.6 });
    s.fruit = (s.fruit + 1) % this.berries(game);
    if (!s.fruit) this.slice(game, 1);
  },
  /** At the end of the time, of the cake, or of Mother Goose. */
  onTimeUp(game) {
    const { cake, wave } = game.state;
    const reason = cake ? 'The cake is safe. Slices left: ' + cake : 'The cake is gone, in wave ' + wave + ' of ' + WAVES.length;
    game.end({ winners: cake ? game.players : [], reason });
  },
  hud(game, p) {
    const s = game.state;
    const sign = ([g, who]) => ({ text: SIGNS[g] + who, x: way(g, 58)[0], y: g ? 47 + way(g, 22)[2] : 12, size: 3.4, color: '#ffd23f' });
    return {
      objective: p.data.tower ? 'Put it beside a path with arrows' : p.holding ? 'Bring the sack to an empty tower' : 'Carry towers to the arrows',
      lines: ['Wave ' + s.wave + ' of ' + WAVES.length, 'Berries for a new slice: ' + (this.berries(game) - s.fruit)],
      bars: [{ label: 'Cake ' + s.cake, value: s.cake, max: CAKE, color: '#ff9ecb' }],
      draw: game.time < s.until ? s.next.map(sign) : [],
    };
  },

  // --- Bots ---
  /** The best thing to do now. What somebody else does already is left out. */
  job(game: Game, b) {
    const s = game.state;
    const list = [];
    const taken = (x) => game.players.some((p) => p !== b && p.isBot && p.data.job?.x === x);
    const add = (what, x, worth, slot?) => taken(x) || list.push({ do: what, x, slot, until: s.clock + 11, worth: worth - V.flat(b, x.pos) * 0.25 });
    for (const t of game.find('berry')) add('berry', t, 2.5);
    // How much comes at each path, and how many towers are missing there.
    const threat = [0, 0, 0, 0];
    for (const q of s.queue) if (q.kind !== 'gnome' && q.at < s.clock + 5) threat[q.gate] += FOES[q.kind].hp;
    for (const e of s.foes) {
      const gnome = e.kind === 'gnome';
      if (!gnome) threat[e.gate] += Math.min(e.hp, 45);
      if (!['snail', 'boss'].includes(e.kind) && e.r < FAR - 2 && (gnome || e.r < 6 || V.flat(b, e.pos) < 7))
        add('shoo', e, e.r < 5 ? 6 : gnome || e.r < 8 ? 3 : 1);
    }
    const all = threat.reduce((a, c) => a + c) || 1;
    const at = (g) => s.towers.filter((t) => t.data.home?.gate === g);
    const miss = threat.map((x, g) => (x / all) * s.towers.length - at(g).length);
    const gate = miss.indexOf(Math.max(...miss));
    // A tower stands well beside the path, looking at it.
    let i = 0;
    while (i < 7 && at(gate).some((t) => t.data.home.i === i)) i++;
    const r = [7.5, 5.5, 9, 6.5][i >> 1];
    const slot = { gate, i, at: way(gate, r, i % 2 ? 2.4 : -2.4), look: way(gate, r - 1.2) };
    for (const t of s.towers.filter((t) => !t.data.hand)) {
      const { ammo, full, home, rider } = t.data;
      const hot = home && threat[home.gate] ? 3 : 0;
      const spare = !home || miss[home.gate] <= -0.7 || !hot;
      if (ammo < full * 0.4) add('feed', t, (ammo ? 3 : 5) + hot);
      if (rider) add('move', t, 5 + hot, home ?? slot);
      else if (spare && miss[gate] >= 0.7) add('move', t, 6 + Math.min(3, miss[gate]), slot);
    }
    return best(list, (o) => o.worth);
  },
  bot(game, b) {
    const d = b.data;
    const { clock } = game.state;
    const { do: what, x, slot, until } = d.job ?? {};
    const has = d.tower ?? b.holding;
    const open = { shoo: () => !has && x.hp > 0, feed: () => this.hungry(x), move: () => !x.data.hand || x === has, berry: () => x.exists };
    if (!what || clock > until || !open[what]() || (d.tower && what !== 'move')) {
      d.job = null;
      if (d.tower) return b.press('use');
      if (clock < (d.think ?? 0)) return;
      b.holding?.remove();
      // It takes a moment to see what to do next.
      d.think = clock + rand(0.3, 1);
      d.job = this.job(game, b);
      if (d.job?.slot) d.job.x.data.home = d.job.slot;
      return d.job ?? b.wander({ radius: 5 });
    }
    if (what === 'berry') b.goTo(x, { run: true, near: 0.3 });
    else if (what === 'shoo') b.distance(x.pos) > 2 ? b.goTo(x.pos, { run: true, near: 1.4 }) : b.press('primary');
    else if (what === 'feed' || !has) b.useThing(what === 'feed' && !has ? b.nearest(game.find('barrel')) : x, { run: true });
    else if (V.flat(b, slot.at) > 0.9) b.goTo(slot.at, { run: true, near: 0.6 });
    else if (b.facing(slot.look) < 0.95) b.lookAt(slot.look);
    else d.job = b.press('use');
  },
});
