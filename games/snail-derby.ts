// Snail Derby: a very slow race. Everybody has secretly backed one snail, and whoever helps it too openly gives it away.
const { box } = PART;

const GOLD = '#ffc928';
const WHITE = '#fff8ea';
const SKIN = '#ecd3a0';
const part = (shape, at, size, color, turn?) => ({ shape, at, size, color, turn });
const ball = (at, size, color?) => part('sphere', at, size, color);
/** A round piece of a hat: how high it is, how wide, and its own height. */
const hat = (shape, y, wide, high, color) => part(shape, [0, y - 0.05, 0.03], [wide, high, wide], color);
/** name, the shell, its second colour and every which piece has that one, and the hat. */
const SNAILS: [string, Color, Color, number, Part[]][] = [
  ['Turbo', '#e5383b', '#ffffff', 5, [hat('sphere', 0.08, 0.4, 0.26, '#e5383b'), hat('ring', 0.1, 0.43, 0.06, '#ffffff')]],
  ['Slimy', '#4fae4e', '#c9ec7a', 3, [hat('cyl', 0.16, 0.12, 0.2, WHITE), hat('sphere', 0.28, 0.44, 0.24, '#d9482b')]],
  ['Princess', '#ff7ab8', '#ffe3f1', 5, V.ring(0.12, 5, 0.24).map(([x, y, z]) => part('cone', [x, y - 0.05, z + 0.03], [0.14, 0.24, 0.14], GOLD))],
  ['Rocket', '#2f7de1', '#ffd23f', 8, [hat('sphere', 0.1, 0.42, 0.3, '#f2f5fa'), hat('cone', 0.32, 0.16, 0.26, '#e5383b')]],
  ['Grandma', '#9b5de5', '#e6d4ff', 3, [hat('sphere', 0.09, 0.42, 0.26, '#e4e0ea'), hat('sphere', 0.26, 0.22, 0.2, '#e4e0ea')]],
  ['Butter', '#f7b718', '#fff3c4', 5, [hat('cyl', 0.13, 0.62, 0.04, '#e9cf8f'), hat('cyl', 0.2, 0.32, 0.18, '#d9b25f')]],
  ['Minty', '#16a3a0', '#bff0e4', 8, [hat('cone', 0.3, 0.3, 0.46, '#ff9b42'), hat('sphere', 0.54, 0.12, 0.12, '#ffffff')]],
];
/** The silks of the players: the pins on a snail have the same colours. */
const SILKS = ['#e02d3c', '#2563eb', '#ffd400', '#12a150', '#ff7a00', '#8b2fc9', '#f5f5f5', '#17171f'];
const LONG = 24;
const LANE = 2.3;
const DEEP = 27;
const PLACES = [5, 3, 1];
/** For a right guess, for a wrong one, what it costs who was found out, and for a bet that nobody has guessed. */
const FOUND = 3;
const WRONG = -1;
const LOST = -2;
const SECRET = 2;
/** The last sprint begins when the first snail is over this line, or so many seconds before the end: no more guesses,
 *  and lettuce works twice as well. */
const LINE = 5;
const SPRINT = 22;
/** So many seconds one can see on a snail who has fed it. */
const PIN = 40;

defineGame({
  name: 'Snail Derby',
  about: 'A very slow race. One snail is secretly yours: feed it, and turn the others around. But if somebody guesses your snail, you lose points!',
  story: `
    You are at a very slow race, and one of the snails is secretly yours.
    Aim: most points after a few races. Your snail should be in front, and nobody should know that it is yours.

    1. Everybody gets a snail by chance, and only the owner sees the star over it. Two people can have the same one.
    2. Fetch lettuce and feed a snail: it stops to eat, and then is faster for a while. Who is behind is hungrier, so the race stays close.
    3. Or turn a snail around, and it creeps back for a moment, unless somebody turns it the right way again.
    4. Everybody can see who helps whom: a pin in the colour of the feeder stays in the shell for a while. So one also feeds others, as a trick.
    5. Stand beside a snail, look at somebody, and say that it is theirs. Right gives you points and takes some from them,
       wrong costs you a little. There are only a few guesses for each race.
    6. The last sprint begins when a snail is over the green line, or time runs out. No more guesses, and lettuce is twice as good.

    Tense: help my snail now, or wait until nobody can guess any more?
    The end: the first three are through, or the time is up. Points for the place of your snail, and more if nobody has found you out.
    Never: a guess in the last sprint. Being found out twice in a race. A snail that is sent back again while it is still dizzy.
  `,
  realm: 'plaza',
  rating: 'everyone',
  music: 'quirky',
  players: { min: 3, max: 8, fill: 6 },
  use: [bounds({ at: [-2, 0, 0], size: [40, DEEP] }), rounds({ count: 3, seconds: 90, pause: 8, ready: 4, reason: 'The snails need a rest' })],
  controls: [
    { key: 'Hold E', label: 'Take lettuce, feed a snail, or turn it around' },
    { key: 'Click', label: 'Guess whose snail it is: who has the arrow?' },
  ],
  devices: { phone: 'good', gamepad: 'good' },
  tags: ['bluff', 'racing', 'slow'],

  setup(game) {
    this.models(game);
    const n = game.players.length > 6 ? 7 : game.players.length > 4 ? 6 : 5;
    const wide = n * LANE;
    game.world({ ground: { on: true, color: '#86c46a', pattern: 'grass' }, height: 6.5 });
    for (const k of [-1, 1])
      game.patches({ size: [70, 24], at: [0, 0, k * (wide / 2 + 19)], colors: ['#94ce76', '#7ab65f', '#a0d680'], count: 18, wide: [5, 11] });
    game.spawn({ pos: [0, 0, 0], size: [LONG + 4, 0.03, wide], color: '#b98556' });
    for (let i = 0; i <= n; i++) game.spawn({ pos: [0, 0, (i - n / 2) * LANE], size: [LONG + 4, 0.06, 0.1], color: WHITE });
    for (const [x, color] of [
      [-LONG / 2, WHITE],
      [LINE, '#6fd04f'],
    ] as [number, Color][])
      game.spawn({ pos: [x, 0, 0], size: [0.5, 0.05, wide], color });
    // The finish: two posts and a banner over them.
    for (const k of [-1, 1]) game.spawn({ shape: 'cyl', pos: [LONG / 2, 0, k * (wide / 2 + 0.3)], size: [0.3, 3.9, 0.3], color: '#e5383b', solid: true });
    game.spawn({ model: 'checks', pos: [LONG / 2, 3.1, 0], size: [wide + 0.4, 0.8, 0.12], turn: 90 });
    game.spawn({ model: 'checks', pos: [LONG / 2, 0.06, 0], size: [wide, 0.8, 0.04], turn: 90, tilt: [90, 0, 0] });
    for (const x of [-7.5, 7.5])
      for (const k of [-1, 1]) game.spawn({ model: 'patch', pos: [x, 0, k * (wide / 2 + 1.6)], label: 'Lettuce', use: 'Take lettuce', hold: 0.3, tag: 'heap' });
    // For the best three, seen from the track.
    const z = -(wide / 2 + 3);
    const steps = [0, -2.3, 2.3].map((x, i) => [x, [1, 0.65, 0.35][i], z]);
    steps.forEach(([x, h], i) => {
      game.block([x, 0, z], [2.2, h, 1.6], WHITE);
      game.spawn({ pos: [x, h - 0.12, z], size: [2.24, 0.14, 1.64], color: [GOLD, '#c3ccda', '#d08a4e'][i] });
    });
    this.garden(game);
    game.spawnPoints = Array.from({ length: 8 }, (_, i) => [-14.6, 0.1, (i - 3.5) * 1.5]);
    game.state = { n, steps, snails: [], pins: [] };
    for (const p of game.players) this.onDress(game, { player: p });
  },
  models(game: Game) {
    // The coil of a shell: a tube that turns around the middle, and gets thinner.
    const coil = Array.from({ length: 54 }, (_, i) => {
      const r = 0.37 * 0.5 ** (i / 24);
      const a = 0.5 - (i / 24) * 2 * Math.PI;
      return ball([0, 0.68 - r * Math.cos(a), 0.14 - r * Math.sin(a)], [0.5 + 0.55 * (0.37 - r), r * 0.8, r * 0.8]);
    });
    const eyes = [
      part('cyl', [0.13, 0.16, -0.12], [0.07, 0.42, 0.07], SKIN, [-20, 0, -16]),
      ball([0.19, 0.38, -0.2], [0.2, 0.22, 0.2], '#ffffff'),
      ball([0.19, 0.38, -0.27], [0.1, 0.13, 0.1], '#1d1a38'),
    ].map((p) => ({ ...p, both: true }));
    for (const every of [3, 5, 8]) {
      const parts = coil.map((c, i) => ({ ...c, color: i % every ? 'A' : 'B' }));
      game.model('shell' + every, { size: [0.9, 1.2, 1.8], solid: 'box', parts: [ball([0, 0.68, 0.14], [0.52, 0.6, 0.6], 'A'), ...parts] });
    }
    for (const [name, , , , wears] of SNAILS) game.model('head' + name, { size: [0.6, 0.6, 0.6], parts: [...eyes, ...wears] });
    game.model('slug', {
      size: [0.6, 0.6, 1.8],
      parts: [
        ball([0, 0.11, 0.05], [0.6, 0.22, 1.7], SKIN),
        ball([0, 0.2, 0.1], [0.44, 0.3, 1.1], SKIN),
        ball([0, 0.32, -0.62], [0.36, 0.56, 0.42], SKIN),
        ball([0, 0.47, -0.72], [0.4, 0.36, 0.4], SKIN),
        { ...ball([0.15, 0.43, -0.84], [0.1, 0.07, 0.08], '#f3a08a'), both: true },
        ball([0, 0.4, -0.9], [0.13, 0.04, 0.05], '#8a4a3c'),
      ],
    });
    const leaves = (at, k) => [
      ball(at, [0.3 * k, 0.28 * k, 0.3 * k], '#b6e36b'),
      ...V.ring(0.13 * k, 5, -0.03 * k).map((p) => ball(V.add(at, p), [0.26 * k, 0.24 * k, 0.26 * k], '#6cc04a')),
    ];
    game.model('lettuce', { size: [0.5, 0.4, 0.5], parts: leaves([0, 0.18, 0], 1) });
    game.model('patch', {
      size: [2.4, 0.75, 1.3],
      solid: 'box',
      parts: [
        box([0, 0.2, 0], [2.4, 0.4, 1.3], '#a9673c'),
        box([0, 0.4, 0], [2.2, 0.06, 1.1], '#5b3a26'),
        ...[-0.75, 0, 0.75].flatMap((x) => [-0.28, 0.28].flatMap((z) => leaves([x, 0.52, z], 1.25))),
      ],
    });
    game.model('checks', {
      size: [8, 1, 0.1],
      parts: Array.from({ length: 32 }, (_, i) =>
        box([(i >> 1) * 0.5 - 3.75, (i % 2) * 0.5 + 0.25, 0], [0.5, 0.5, 0.1], (i + (i >> 1)) % 2 ? '#1d1a38' : '#ffffff'),
      ),
    });
    game.model('pin', {
      size: [0.24, 0.5, 0.24],
      parts: [part('cyl', [0, 0.16, 0], [0.04, 0.34, 0.04], WHITE), ball([0, 0.38, 0], [0.24, 0.24, 0.24], 'A')],
    });
    game.model('pickets', {
      size: [6, 1, 0.14],
      solid: 'box',
      parts: [
        ...[0.3, 0.68].map((y) => box([0, y, 0.04], [6, 0.09, 0.05], WHITE)),
        ...Array.from({ length: 12 }, (_, i) => i * 0.5 - 2.75).flatMap((x) => [
          box([x, 0.42, 0], [0.2, 0.84, 0.05], WHITE),
          ball([x, 0.85, 0], [0.2, 0.24, 0.06], WHITE),
        ]),
      ],
    });
  },
  /** The fence, and who looks over it. */
  garden(game: Game) {
    const [x, z] = [20.4, DEEP / 2 + 0.4];
    for (const k of [-1, 1]) {
      for (let i = -3; i <= 3; i++) game.spawn({ model: 'pickets', pos: [i * 5.83 - 2, 0, k * z], size: [5.85, 1, 0.14] });
      for (let i = -2; i <= 2; i++) game.spawn({ model: 'pickets', pos: [k * x - 2, 0, i * 5.56], size: [5.6, 1, 0.14], turn: 90 });
      ['sheep', 'cat', 'duck', 'sheep', 'dog'].forEach((model, i) =>
        game.spawn({ model, pos: [(i - 2) * 6 + rand(-1.5, 1.5), 0, k * (z + 1.1)], turn: k > 0 ? rand(-25, 25) : 180 + rand(-25, 25) }),
      );
    }
    game.scatter(['tree', 'tree', 'bush', 'stall'], 22, { radius: 36, inner: 28, gap: 4 });
  },
  /** Everybody wears a colour of their own. */
  onDress(game, { player: p }) {
    p.data.color = SILKS[game.players.indexOf(p) % SILKS.length];
    p.look = { ...p.look, shirt: p.data.color, accent: p.data.color, outfit: 'plain', hat: 'cap' };
  },

  onRound(game) {
    const s = game.state;
    game.clear('snail', 'food', 'slime', 'arrow');
    Object.assign(s, { done: [], sprint: false, pins: [], step: 0 });
    game.music('quirky');
    s.snails = shuffle(SNAILS)
      .slice(0, s.n)
      .map(([name, color, color2, every], i) => {
        const pos = [-LONG / 2, 0.03, (i - (s.n - 1) / 2) * LANE];
        const t = game.spawn({
          ...{ model: 'shell' + every, color, color2, pos, turn: -90, tag: 'snail' },
          ...{ use: 'Feed it, or turn it around', hold: 0.6, reach: 1.7 },
          data: { name, x: pos[0], turn: -90, pace: rand(0.3, 0.36), fast: 0, bite: 0, back: 0, calm: 0 },
        });
        t.data.body = game.spawn({ model: 'slug', pos, turn: -90, on: t });
        game.spawn({ model: 'head' + name, pos: V.add(pos, [0.68, 0.56, 0]), turn: -90, bob: 0.07, on: t });
        t.data.sign = game.spawn({ shape: 'none', pos: V.add(pos, [0, 1.5, 0]), size: [0.1, 0.1, 0.1], label: name, on: t });
        t.data.slime = game.spawn({ pos, size: [0.1, 0.02, 0.4], color: '#dff3e4', mat: 'glass', tag: 'slime' });
        return t;
      });
    for (const p of game.players) {
      p.camera(null);
      const mine = pick(s.snails);
      Object.assign(p.data, { mine, food: null, guesses: 2, found: false, not: [], plan: null, eye: null, at: null });
      // Only its owner sees the star.
      game.spawn({
        model: 'star',
        pos: V.add(mine.pos, [0, 2.25, 0]),
        size: [0.6, 0.6, 0.2],
        color: GOLD,
        mat: 'glow',
        spin: 0.3,
        only: p,
        tag: 'snail',
        on: mine,
      });
      p.data.arrow = game.spawn({
        shape: 'cone',
        size: [0.4, 0.5, 0.4],
        tilt: [180, 0, 0],
        color: '#ff4d6d',
        mat: 'glow',
        only: p,
        hidden: true,
        tag: 'arrow',
      });
      p.banner('Your snail is ' + mine.data.name, { color: mine.color, secs: 4 });
    }
  },

  tick(game, dt) {
    const s = game.state;
    if (!game.live) return;
    if (!s.sprint && (game.timeLeft < SPRINT || s.snails.some((t) => t.data.x > LINE))) {
      s.sprint = true;
      game.banner('Last sprint!', { sub: 'No more guesses, and lettuce is twice as good', color: '#7bd05a', secs: 3 });
      game.sound('bell');
      game.music({ tempo: 170, energy: 1 });
    }
    // Each of them every third time: the engine lets it glide in between.
    s.step = (s.step + 1) % 3;
    s.snails.forEach((t, i) => i % 3 === s.step && this.crawl(game, t, dt * 3));
    for (const p of game.players) if (p.ready('look', 0.2)) this.look(game, p);
    const old = s.pins.filter((m) => m.until < game.time);
    for (const m of old) m.pin.remove();
    if (old.length) s.pins = s.pins.filter((m) => !old.includes(m));
    if (s.done.length >= 3) this.finish(game);
  },
  crawl(game: Game, t, dt: number) {
    const s = game.state;
    const d = t.data;
    const goal = LONG / 2 - 0.9;
    if (d.x >= goal) return;
    // It turns slowly, and creeps where it looks.
    const to = game.time < d.back ? 90 : -90;
    d.turn += clamp(to - d.turn, -150 * dt, 150 * dt);
    const fast = game.time < d.fast && game.time > d.eats;
    const wave = Math.sin(game.time * (fast ? 9 : 3.5) + t.id);
    const pace = game.time < d.eats ? 0 : d.pace * (1 + 0.35 * Math.sin(game.time * 0.5 + t.id)) + (fast ? d.bite * (s.sprint ? 2 : 1) : 0);
    d.x = Math.max(-LONG / 2, d.x + V.dir(d.turn)[0] * pace * dt);
    t.moveTo([d.x, 0.03, t.pos[2]], dt, d.turn);
    // Long and flat, short and high: so a snail creeps.
    d.body.size = [0.6, 0.6 - 0.04 * wave, 1.8 + 0.14 * wave];
    d.slime.size = [Math.max(0.1, d.x + LONG / 2), 0.02, 0.4];
    d.slime.pos = [(d.x - LONG / 2) / 2, 0.03, t.pos[2]];
    if (d.x < goal) return;
    s.done.push(t);
    game.banner(d.name + ' is through!', { color: t.color, secs: 2 });
    game.fx('confetti', t, { sound: 'ding' });
  },
  /** The snails, the first one first. */
  order(game: Game) {
    const s = game.state;
    return [...s.done, ...s.snails.filter((t) => !s.done.includes(t)).sort((a, b) => b.data.x - a.data.x)];
  },

  onUse(game, { player: p, thing: t }) {
    if (!game.live) return;
    if (t.tag === 'heap') {
      if (p.data.food) return p.tip('One at a time');
      p.data.food = game.spawn({ model: 'lettuce', tag: 'food' });
      p.data.food.attach(p, [0, 0.75, -0.5]);
      return game.sound('pop', p);
    }
    p.data.plan = null;
    if (t.tag !== 'snail' || game.state.done.includes(t)) return;
    if (p.data.food) this.feed(game, p, t);
    else this.turn(game, p, t);
  },
  feed(game: Game, p: Player, t) {
    const s = game.state;
    const d = t.data;
    const { food } = p.data;
    p.data.food = null;
    // It stops, and munches the lettuce before its mouth.
    const mouth = V.add(t.pos, V.add(V.scale(V.dir(d.turn), 1.12), [0, 0.02, 0]));
    food.attach(null);
    food.pos = mouth;
    food.on = t;
    [0.25, 0.6, 0.95, 1.3].forEach((secs, i) =>
      game.inRound.after(secs, () => {
        if (!food.exists) return;
        game.synth([{ from: 500, to: 180, secs: 0.09, type: 'noise', volume: 0.5 }], t);
        game.fx('dust', food, { color: '#8fd45f', size: 0.5 });
        if (i === 3) return food.remove();
        const k = 0.8 - i * 0.22;
        food.size = [0.5 * k, 0.4 * k, 0.5 * k];
      }),
    );
    d.eats = game.time + 1.3;
    // Who is behind is hungrier: 0.3 for the first snail, up to 0.7 for the last one.
    d.bite = 0.3 + (0.4 * this.order(game).indexOf(t)) / (s.n - 1);
    d.fast = Math.max(d.eats, d.fast) + 4;
    game.inRound.after(1.3, () => game.fx('hearts', t));
    game.feed(p.name + ' feeds ' + d.name);
    // A pin in the colour of the player stays in the shell for a while.
    const spot = [0, 1, 2, 3, 4, 5, 6].find((i) => !s.pins.some((m) => m.t === t && m.spot === i));
    if (spot === undefined) return;
    const a = ((spot % 2 ? 1 : -1) * Math.ceil(spot / 2) * 24 * Math.PI) / 180;
    const fwd = V.dir(d.turn);
    const pin = game.spawn({
      model: 'pin',
      color: p.data.color,
      pos: V.add(t.pos, [fwd[0] * (Math.sin(a) * 0.45 - 0.14), 0.68 + Math.cos(a) * 0.42, 0]),
      tilt: [0, 0, -Math.sin(a) * 50 * Math.sign(fwd[0])],
      on: t,
    });
    s.pins.push({ p, t, spot, pin, until: game.time + PIN });
  },
  turn(game: Game, p: Player, t) {
    const d = t.data;
    // While it creeps back, somebody can turn it the right way again.
    const good = game.time < d.back;
    if (game.time < d.calm && !good) return p.tip(d.name + ' is still dizzy');
    if (!p.ready('turn', 8)) return p.tip('Not so fast, wait a little');
    d.back = good ? 0 : game.time + 5;
    d.calm = game.time + 9;
    game.fx('ring', t, { color: p.data.color, sound: 'whoosh' });
    game.feed(p.name + ' turns ' + d.name + ' around');
  },

  /** The snail beside somebody. */
  beside: (game: Game, p: Player) => p.nearest(game.state.snails.filter((t) => V.flat(p, t) < 1.8)),
  /** Whom somebody looks at, roughly: it stays with one until another one is clearly better. An arrow shows it. */
  look(game: Game, p: Player) {
    const d = p.data;
    const worth = (o) => p.facing(o) - p.distance(o) * 0.012 + (o === d.eye ? 0.06 : 0);
    d.eye = best(
      game.players.filter((o) => o !== p && !o.data.found && p.facing(o) > 0.55 && p.distance(o) < 18),
      worth,
    );
    // Bots stay on the ground, and don't climb on a snail.
    p.jump = p.isBot ? 0 : 1;
    if (p.isBot) return;
    d.arrow.hidden = !d.eye || !d.guesses || game.state.sprint;
    if (d.eye && d.at !== d.eye) d.arrow.attach(d.eye, [0, 2.6, 0]);
    d.at = d.eye;
  },
  onAction(game, { player: p, action }) {
    if (action !== 'primary' || !game.live) return;
    const s = game.state;
    const d = p.data;
    const t = this.beside(game, p);
    const o = d.eye;
    if (s.sprint) return p.tip('Too late for a guess');
    if (!d.guesses) return p.tip('No guesses left');
    if (!t || !o || o.data.found) return p.tip(t ? 'Look at somebody' : 'Stand beside a snail to guess');
    if (!p.ready('guess', 3)) return p.tip('Think first');
    d.guesses--;
    p.emote('point');
    p.say(o.name + ', yours is ' + t.data.name + '!', 4);
    if (o.data.mine === t) {
      o.data.found = true;
      p.gain(FOUND, 'you found out ' + o.name);
      o.gain(LOST, p.name + ' has found you out');
      o.emote('cry');
      game.sound('fanfare', o);
      game.banner(o.name + ': ' + t.data.name + '!', { sub: p.name + ' has found it out', color: t.color, secs: 2.5 });
    } else {
      p.gain(WRONG, 'wrong');
      o.emote('laugh');
      game.sound('error', p);
      o.data.not.push(t);
    }
  },

  finish(game: Game) {
    if (!game.live) return;
    const s = game.state;
    const order = this.order(game);
    const of = (t) => game.players.filter((p) => p.data.mine === t);
    const names = (list) => list.map((p) => p.name).join(', ');
    for (const p of game.players) {
      const place = order.indexOf(p.data.mine);
      const n = (PLACES[place] ?? 0) + (p.data.found ? 0 : SECRET);
      if (n) p.gain(n, p.data.mine.data.name + ', place ' + (place + 1) + (p.data.found ? '' : ', and nobody knew'));
      p.camera({ at: [0, 3.1, s.steps[0][2] + 7.5], to: [0, 1.6, s.steps[0][2]] });
      p.emote(place ? 'clap' : 'dance', 6);
    }
    game.clear('food', 'arrow');
    order.slice(0, 3).forEach((t, i) => {
      const [x, h, z] = s.steps[i];
      t.turn = -90;
      t.pos = [x, h + 0.02, z];
      t.use = null;
      t.data.sign.label = t.data.name + ': ' + (names(of(t)) || 'nobody');
    });
    of(order[0]).forEach((p, i) => p.teleport([(i % 2 ? -1 : 1) * (4.1 + (i >> 1)), 0.1, s.steps[0][2] + 0.4], 180));
    game.endRound({ winners: of(order[0]), points: 0, text: order[0].data.name + ' wins', color: order[0].color });
  },
  onTimeUp(game) {
    this.finish(game);
  },

  /** What one can see that somebody has fed: [snail, how often], the most first. */
  fed(game: Game, o) {
    const { pins, snails } = game.state;
    return snails
      .map((t) => [t, pins.filter((m) => m.p === o && m.t === t).length])
      .filter((x) => x[1])
      .sort((a, b) => b[1] - a[1]);
  },
  hud(game, p) {
    const d = p.data;
    if (!d.mine) return;
    const s = game.state;
    const t = this.beside(game, p);
    const o = d.eye;
    const lines = this.order(game)
      .slice(0, 3)
      .map((x, i) => i + 1 + '. ' + x.data.name);
    if (!game.live) return { objective: 'Your snail is ' + d.mine.data.name, lines, crosshair: false };
    const may = d.guesses > 0 && !s.sprint;
    const { name } = d.mine.data;
    return {
      objective:
        may && t && o
          ? 'Is ' + t.data.name + ' the snail of ' + o.name + '?'
          : d.food
            ? 'Feed ' + name + ', or another one as a trick'
            : 'Your snail is ' + name + (d.found ? ', and everybody knows' : ': fetch lettuce'),
      lines: o
        ? [
            ...lines,
            o.name +
              ' has fed ' +
              (this.fed(game, o)
                .map(([x, n]) => x.data.name + ' ' + n)
                .join(', ') || 'nobody'),
          ]
        : lines,
      slots: [{ key: 'Click', label: 'Guess', count: d.guesses, active: may && !!t && !!o }],
      crosshair: false,
    };
  },

  /** How sure one can be of somebody's bet: [the snail, 0 to 1]. blur: how badly one remembers. */
  guess(game: Game, o, blur = 0) {
    const w = game.state.snails.map((t) => [t, o.data.not.includes(t) ? 0 : 1 + rand(-blur, blur)]);
    for (const [t, n] of this.fed(game, o)) w.find((x) => x[0] === t)[1] *= 2.1 ** n;
    const [t, sure] = best(w, (o) => o[1]);
    return [t, sure / w.reduce((a, x) => a + x[1], 0)];
  },
  bot(game, bot) {
    const d = bot.data;
    const s = game.state;
    if (!game.live || !d.mine) return bot.stop();
    if (d.plan && (game.time > d.plan.until || s.done.includes(d.plan.snail))) d.plan = null;
    d.plan ??= this.decide(game, bot);
    const { act, snail, who } = d.plan;
    if (act === 'wait') return bot.wander({ around: [0, 0, 0], radius: 9 });
    if (act === 'guess') {
      if (who.data.found || !d.guesses || s.sprint) return (d.plan = null);
      if (this.beside(game, bot) !== snail) return this.go(bot, snail);
      bot.stop();
      bot.lookAt(who);
      if (d.eye === who && chance(0.4)) {
        bot.press('primary');
        d.plan = null;
      }
      return;
    }
    this.go(bot, act === 'feed' && !d.food ? bot.nearest(game.find('heap')) : snail, true);
  },
  /** Goes to the side of a thing, and uses it there. */
  go(bot: Player, thing, use) {
    const [x, , z] = thing.pos;
    if (use && V.flat(bot, thing) < 1.5) bot.useThing(thing);
    else bot.goTo([x, 0, z + (bot.pos[2] < z ? -1.2 : 1.2)], { near: 0.3 });
  },
  /** What a bot does next. It hides its own snail behind other ones, sometimes without need, and drops the mask near the end. */
  decide(game: Game, bot: Player) {
    const d = bot.data;
    const s = game.state;
    const plan = (act, snail?, who?) => ({ act, snail, who, until: game.time + 12 });
    if (d.guesses && !s.sprint && chance(0.35) && !bot.wait('guess')) {
      const best = game.players
        .filter((o) => o !== bot && !o.data.found)
        .map((o) => [o, ...this.guess(game, o, 0.6)])
        .sort((a, b) => b[2] - a[2])[0];
      if (best && best[2] > (1.9 + rand(1)) / s.n) return plan('guess', best[1], best[0]);
    }
    const [top, sure] = this.guess(game, bot);
    const known = d.found || s.sprint || game.timeLeft < SPRINT + 3;
    const hot = !known && top === d.mine && sure > 1.4 / s.n;
    const running = this.order(game).filter((t) => !s.done.includes(t) && t !== d.mine);
    const rival = running.find((t) => game.time > t.data.calm - 2);
    if (!bot.wait('turn') && !d.food && rival && (hot || chance(0.6))) return plan('turn', rival);
    if (!hot && chance(0.65) && !s.done.includes(d.mine)) return plan('feed', d.mine);
    return running.length ? plan('feed', running.at(-1)) : plan('wait');
  },
});
