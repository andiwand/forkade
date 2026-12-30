// Growl Up: everybody hatches as a tiny dinosaur, eats, and grows as big as a house. A roar shakes the food out of the others.
const { cyl, ring, cone } = PART;

const TIME = 170;
const HATCH = 7;
/** Where the jungle gets too thick to go on. */
const EDGE = 32;
const KINDS = { trex: [1.4, 2.9, 4.7], triceratops: [1.8, 2.55, 4.75], longneck: [1.3, 3.6, 5.75], stegosaurus: [1.3, 2.45, 5] };
/** Where the crown sits on their heads. */
const CROWN = { trex: [0, 2.62, -1.22], triceratops: [0, 2.27, -0.9], longneck: [0, 3.31, -1.5], stegosaurus: [0, 1.43, -1.42] };
const NAMES = Object.keys(KINDS);
const LEAST = 0.36;
const MOST = 2.1;
/** From this size on: what one reads then. */
const STAGES: [number, string][] = [
  [0.75, 'You are growing!'],
  [1.1, 'Bigger and bigger!'],
  [1.5, 'The ground shakes!'],
  [1.8, 'As big as a house!'],
];
/** What there is to eat: how much it counts, how big it is, and how often it grows. */
const FOOD = {
  leaves: { worth: 1, size: [0.95, 0.75, 0.95], often: 5 },
  berries: { worth: 2, size: [0.85, 0.75, 0.85], often: 3 },
  melon: { worth: 5, size: [1.35, 1, 1], often: 0.7 },
  coconut: { worth: 2, size: [0.7, 0.7, 0.7], often: 0 },
  popcorn: { worth: 2, size: [0.95, 0.85, 0.95], often: 0 },
};
const LAGOON = [11, 0, 7];
const DEEP = 6.5;
const NESTS = V.ring(25, 8, 0, 0.5);
/** Palms stand far enough from everything that also a giant gets through. */
const PALMS = [
  [-9, 0, -5],
  [2, 0, -13],
  [19, 0, -9],
  [-3, 0, 15],
  [-20, 0, 6],
  [22, 0, 17],
];
/** The ribs of somebody very old: x, z, turn, size. */
const RIBS = [
  [-19, -13.5, 62, 1],
  [-15, -15.6, 62, 0.92],
  [-11.2, -17.6, 62, 0.82],
];
const ROCKS = [
  [-17, 0, 17],
  [16, 0, -17],
  [-26, 0, -4],
  [27, 0, 4],
];
/** One of them for each, as near as possible to the colour of their shirt. */
const COLORS = ['#ff6b5e', '#ff9d3c', '#ffd23f', '#2fb070', '#35c3b1', '#4fa8f5', '#a07bf0', '#ff85c0'];
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const bigger = (score) => Math.min(MOST, LEAST + 0.125 * Math.sqrt(score));

defineGame({
  name: 'Growl Up',
  about: 'You hatch as a tiny dinosaur. Eat, and grow as big as a house! A roar shakes the food out of the others, and the coconuts off the palms.',
  story: `
    You are a dinosaur that has just hatched in a jungle clearing, tiny, and could be as big as a house.
    Aim: be the biggest when the time is up. Who eats grows, and only the food counts.

    1. In the egg everybody chooses what they will be. It is only the look: all kinds play the same.
    2. They hatch in a circle, with the first bites right in front of the nest. Leaves are everywhere, a melon is rare and worth more.
    3. Who is bigger is slower, but reaches further with the mouth and with the roar. Now and then one reads how big one is already.
    4. A roar makes others in front tumble and lose a part of their food as berries. Anybody may eat them.
       It also shakes the coconuts off the palms, and after a while new ones hang there.
    5. Half way through, the volcano throws popcorn all over the clearing. Rings show where it lands.
    6. The biggest wears a crown, so everybody sees whom to roar at.

    Tense: go on eating in peace, or walk up to somebody big and roar? The own roar needs a moment before the next.
    The end: the time is up, everybody dances, and the most food wins. Nobody is ever out. New plants often grow near who is behind.
    In teams: the food of a team counts together, and a roar does nothing to the own team.
    Never: food lost by the very small ones. The same one shaken twice in a row without a pause, or right after hatching.
  `,
  realm: 'plaza',
  rating: 'everyone',
  players: { min: 1, max: 8, fill: 6 },
  modes: ['alone', 'teams'],
  duration: TIME + HATCH,
  counts: HATCH,
  music: { style: 'bouncy', energy: 0.5 },
  use: [bounds({ radius: EDGE, high: 12 })],
  controls: [
    { key: 'W A S D', label: 'Walk to the food' },
    { key: 'Click', label: 'Roar' },
  ],
  devices: { phone: 'good', tablet: 'good', laptop: 'good', pc: 'good', gamepad: 'good' },
  tags: ['dinosaurs', 'kids', 'growing'],

  setup(game) {
    game.state = { food: [], bends: [], king: null };
    this.jungle(game);
    const kinds = shuffle(NAMES);
    const colors = [...COLORS];
    // Always some of the same eight places: there is nothing else there.
    const nests = shuffle(game.players.map((_, i) => NESTS[Math.floor((i * 8) / game.players.length)]));
    game.players.forEach((p, i) => {
      const at = nests[i];
      const kind = KINDS[p.saved?.kind] ? p.saved.kind : kinds[i % 4];
      p.data = { kind, k: LEAST, stage: 0, spot: [...at, V.turn(at, [0, 0, 0])], bold: rand(), stuck: 0, was: at };
      const shirt = rgb(p.look.shirt);
      colors.sort((a, b) => V.dist(rgb(a), shirt) - V.dist(rgb(b), shirt));
      p.data.color = colors.shift();
      p.hidden = true;
      p.jump = 0;
      p.speed = 0;
      p.score = 0;
      game.spawn({ model: 'nest', pos: at, turn: rand(360) });
      p.data.egg = game.spawn({ model: 'eggshell', pos: V.add(at, [0, 0.12, 0]), turn: rand(360), color2: this.color(game, p) });
      this.dress(game, p);
    });
    for (let i = 0; i < 26 + game.players.length * 3; i++) this.grow(game);
  },
  spawnPoint: (game, p) => p.data.spot,
  color: (game: Game, p: Player) => game.teams[p.team]?.color ?? p.data.color,

  // --- The jungle ---
  jungle(game: Game) {
    game.world({
      move: { speed: 6.2, sprint: 1, jump: 0 },
      height: 6.4,
      follow: 1.7,
      ground: { pattern: 'grass', color: '#8fcf6a' },
      sky: { top: '#45a5ea', bottom: '#fff0cf', clouds: true },
      fog: { color: '#dff3e2', near: 70, far: 240 },
      sun: { color: '#fff1cf', intensity: 3, dir: [0.5, 0.75, 0.45] },
      air: 'none',
    });
    this.models(game);
    const still = { solid: false };
    game.spawn({ model: 'mountain', pos: [0, -1, -92], ...still });
    game.every(1.6, () => game.fx('smoke', [rand(-3, 3), 41, -92 + rand(-3, 3)], { size: 8, color: '#ffffff' }));
    for (let i = 0; i < 20; i++) {
      const at = V.circle(rand(72, 80), i, 20, -9);
      if (at[2] < -45 && Math.abs(at[0]) < 38) continue;
      game.spawn({ shape: 'sphere', pos: at, size: [rand(36, 46), rand(24, 36), rand(36, 46)], color: pick(['#5fb068', '#6fbd6c', '#54a266']), ...still });
    }
    // Other greens in the meadow, each a little higher than the one before, so that none flickers.
    for (let i = 0; i < 8; i++) {
      const w = rand(10, 18);
      const at = V.circle(rand(8, 26), i * 2.4, 8, -0.02);
      game.spawn({ shape: 'cyl', pos: at, size: [w, 0.024 + i * 0.004, w * rand(0.7, 1)], color: i % 2 ? '#9ed977' : '#84c763', ...still });
    }
    game.spawn({ shape: 'cyl', pos: LAGOON, size: [DEEP * 2 + 2.4, 0.09, DEEP * 2 + 2.4], color: '#f3e2ac', ...still });
    game.spawn({ shape: 'cyl', pos: LAGOON, size: [DEEP * 2, 0.115, DEEP * 2], color: '#5cc8e2', mat: 'metal', ...still });
    for (const at of PALMS) {
      const palm = game.spawn({ model: 'palm', pos: at, turn: rand(360), ...still });
      // Only its foot is in the way, so that the crown does not push the camera around.
      game.spawn({ shape: 'cyl', pos: at, size: [0.75, 1.2, 0.75], color: '#94663f', solid: true });
      const tree = { at, t: palm, nuts: [], lean: 0, stiff: 0.12, wide: 2.5 };
      game.state.bends.push(tree);
      this.nuts(game, tree);
    }
    for (const [x, z, turn, s] of RIBS) {
      game.spawn({ model: 'ribs', pos: [x, 0, z], turn, size: V.scale([9.6, 8, 1.2], s), ...still });
      for (const k of [-90, 90])
        game.spawn({ shape: 'cyl', pos: V.go([x, 0, z], turn + k, 4.2 * s), size: [1.12 * s, 1.6 * s, 1.12 * s], color: '#efe6d2', solid: true });
    }
    for (const at of ROCKS) game.spawn({ model: 'rock', pos: V.add(at, [0, -0.2, 0]), size: [3.6, 1.9, 3.2], turn: rand(360), color: '#b9ac9a' });
    const free = [...NESTS, ...RIBS.map(([x, z]) => [x, 0, z])].map((at) => ({ at, radius: 4 }));
    free.push({ at: LAGOON, radius: DEEP + 2 }, ...[...PALMS, ...ROCKS].map((at) => ({ at, radius: 3.4 })));
    for (const t of game.scatter('fern', 16, { radius: 29, inner: 6, gap: 4, avoid: free, ...still })) {
      const s = rand(0.7, 1.1);
      t.size = V.scale(t.size, s);
      game.state.bends.push({ at: t.pos, t, lean: 0, stiff: 1, wide: 1.6 * s });
    }
    game.scatter('flower', 26, { radius: 30, gap: 1.5, avoid: free, ...still });
    // The thicket around it all: low in front and high behind, so that one sees where it ends.
    for (let i = 0; i < 44; i++)
      game.spawn({ model: i % 3 ? 'fern' : 'bush', pos: V.circle(rand(34, 36), i, 44), turn: rand(360), color: '#4fa35c', ...still });
    for (let i = 0; i < 34; i++) {
      const s = rand(1, 1.5);
      const t = game.spawn({ model: i % 4 ? 'palm' : 'tree', pos: V.circle(rand(38.5, 44), i, 34), turn: rand(360), ...still });
      t.size = V.scale(t.size, s);
      if (t.model === 'tree') t.color = '#5fae62';
    }
  },
  models(game: Game) {
    const ball = (at, size, color, more?) => ({ shape: 'sphere', at, size, color, ...more });
    const blade = (turn, far, y, long, dip, color, w = 0.62) => {
      const d = V.dir(turn);
      return ball([d[0] * far, y, d[2] * far], [w, 0.16, long], color, { turn: [dip, turn, 0] });
    };
    game.model('palm', {
      size: [4.6, 5.6, 4.6],
      parts: [
        ...[0, 1, 2, 3, 4].map((i) => cyl([0, 0.5 + i * 0.98, 0], [0.6 - i * 0.05, 1.02, 0.6 - i * 0.05], i % 2 ? '#a5764d' : '#94663f')),
        ball([0, 1.2, 0], [0.8, 0.3, 0.8], '#a5764d'),
        ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => blade(i * 45, 1.2, 5.15, 2.7, -22, i % 2 ? '#3fa35f' : '#5cbd70', 0.8)),
        ...[0, 1, 2, 3].map((i) => blade(i * 90 + 20, 0.7, 5.5, 1.7, 14, '#74cf7c', 0.6)),
      ],
    });
    game.model('fern', {
      size: [3.4, 1.9, 3.4],
      parts: [
        ...[0, 1, 2, 3, 4, 5, 6].map((i) => blade(i * 51.4, 0.95, 0.85, 2.1, 30, i % 2 ? '#43a15a' : '#58b868', 0.6)),
        ...[0, 1, 2, 3, 4].map((i) => blade(i * 72 + 25, 0.45, 1.15, 1.7, 58, '#7ad07c', 0.46)),
      ],
    });
    game.model('nest', {
      size: [3, 0.4, 3],
      parts: [
        cyl([0, 0.07, 0], [2.5, 0.14, 2.5], '#e2c078'),
        ring([0, 0.18, 0], [2.9, 0.36, 2.9], '#b98a55'),
        ...Array.from({ length: 12 }, (_, i) =>
          cyl(V.circle(1.32, i, 12, 0.3), [0.07, 0.8, 0.07], i % 3 ? '#9a6f43' : '#d3a869', { turn: [i % 2 ? 76 : 104, 90 - i * 30, 0] }),
        ),
      ],
    });
    game.model('eggshell', {
      size: [1.1, 0.62, 1.1],
      parts: [
        ...[0.55, 0.8, 0.96, 1.04].map((w, i) => cyl([0, 0.06 + i * 0.1, 0], [w, 0.12, w], i === 2 ? 'B' : '#fff6e2')),
        ...V.ring(0.47, 10).map(([x, , z]) => cone([x, 0.52, z], [0.3, 0.24, 0.14], '#fff6e2', { turn: [0, V.turn([x, 0, z], [0, 0, 0]), 0] })),
      ],
    });
    game.model('leaves', {
      size: FOOD.leaves.size,
      parts: [0, 1, 2, 3, 4].map((i) => blade(i * 72, 0.22, 0.38, 0.8, 48, i % 2 ? '#35b04a' : '#a4e84e', 0.36)),
    });
    game.model('berries', {
      size: FOOD.berries.size,
      parts: [
        ...V.ring(0.22, 4).map(([x, , z], i) => ball([x, 0.19, z], [0.38, 0.38, 0.38], i % 2 ? '#e8385f' : '#ff5b7f')),
        ball([0, 0.45, 0], [0.38, 0.38, 0.38], '#ff5b7f'),
        blade(40, 0.16, 0.65, 0.36, 20, '#4fbf5b', 0.2),
        blade(220, 0.16, 0.65, 0.36, 20, '#4fbf5b', 0.2),
      ],
    });
    game.model('melon', {
      size: FOOD.melon.size,
      parts: [
        ball([0, 0.5, 0], [1.3, 0.98, 0.98], '#3fae55'),
        ...[-0.42, -0.21, 0, 0.21, 0.42].map((x) => {
          const w = 1.01 * Math.sqrt(1 - (x / 0.65) ** 2);
          return cyl([x, 0.5, 0], [w, 0.08, w], '#c5f07a', { turn: [0, 0, 90] });
        }),
      ],
    });
    game.model('coconut', {
      size: FOOD.coconut.size,
      parts: [
        ball([0, 0.35, 0], [0.7, 0.7, 0.7], '#8a5a36'),
        ...[-0.1, 0.1].map((x) => ball([x, 0.46, -0.3], [0.1, 0.12, 0.08], '#4d3020')),
        ball([0, 0.29, -0.33], [0.13, 0.13, 0.08], '#4d3020'),
      ],
    });
    game.model('popcorn', {
      size: FOOD.popcorn.size,
      parts: [
        ...V.ring(0.22, 5).map(([x, , z], i) => ball([x, 0.24 + (i % 2) * 0.1, z], [0.46, 0.44, 0.46], i % 2 ? '#fffbe9' : '#fff0b8')),
        ball([0, 0.55, 0], [0.5, 0.46, 0.5], '#fffdf3'),
        ball([0.05, 0.1, -0.1], [0.4, 0.2, 0.4], '#f7b84a'),
      ],
    });
    game.model('crown', {
      size: [0.9, 0.55, 0.9],
      parts: [
        cyl([0, 0.13, 0], [0.84, 0.26, 0.84], '#ffc93c', { mat: 'metal' }),
        ...V.ring(0.36, 6).map(([x, , z], i) => cone([x, 0.38, z], [0.26, 0.3, 0.26], '#ffc93c', { mat: 'metal' })),
        ...V.ring(0.36, 6).map(([x, , z], i) => ball([x, 0.53, z], [0.11, 0.11, 0.11], i % 2 ? '#ff5b7f' : '#58c7f0')),
      ],
    });
    // One rib on each side, and the backbone where they meet.
    const bow = (a) => [Math.cos(a) * 4.2, 3.2 + Math.sin(a) * 4.1, 0];
    game.model('ribs', {
      size: [9.6, 8, 1.2],
      parts: [
        ...[-1, 1].flatMap((k) => [ball([k * 4.2, 1.55, 0], [1.26, 1.1, 1.26], '#f6eedd'), ball([k * 4.22, 2.6, 0], [0.98, 1.7, 0.98], '#efe6d2')]),
        ...Array.from({ length: 13 }, (_, i) => {
          const a = (i / 12) * Math.PI;
          const w = 0.72 + Math.abs(i - 6) * 0.045;
          return ball(bow(a), [1.55, w, w], i % 2 ? '#efe6d2' : '#f6eedd', { turn: [0, 0, (a * 180) / Math.PI + 90] });
        }),
        ball([0, 7.35, 0], [1.3, 1.1, 1.2], '#e6dbc3'),
      ],
    });
    game.model('mountain', {
      size: [80, 44, 76],
      parts: [
        cone([0, 21, 0], [76, 42, 76], '#b98a72'),
        cone([-22, 9, 14], [40, 18, 40], '#6db568'),
        cone([24, 8, 12], [42, 16, 38], '#5fa962'),
        cyl([0, 35.5, 0], [15.5, 8, 15.5], '#a97a66'),
        ring([0, 39.4, 0], [18, 3.4, 18], '#9a6c5c'),
        cyl([0, 39.4, 0], [14, 0.8, 14], '#ffb84a', { mat: 'glow' }),
        ball([-4.4, 27.5, 12.6], [5.4, 6.4, 3.4], '#ffffff', { limb: 'eye' }),
        ball([4.4, 27.5, 12.6], [5.4, 6.4, 3.4], '#ffffff', { limb: 'eye' }),
        ball([-3.9, 27.2, 14], [2.9, 3.7, 1.6], '#2b2430', { limb: 'eye' }),
        ball([4.9, 27.2, 14], [2.9, 3.7, 1.6], '#2b2430', { limb: 'eye' }),
        ball([-3.3, 28.4, 14.7], [0.9, 1.1, 0.5], '#ffffff', { limb: 'eye' }),
        ball([5.5, 28.4, 14.7], [0.9, 1.1, 0.5], '#ffffff', { limb: 'eye' }),
        ball([-9, 21, 17], [4.6, 3, 3], '#ff9a8a'),
        ball([9, 21, 17], [4.6, 3, 3], '#ff9a8a'),
        ...Array.from({ length: 17 }, (_, i) => (i - 8) / 2.6).map((i) =>
          ball([i * 1.75, 18.6 + i * i * 0.32, 21.4 - i * i * 0.16], [1.3, 1.3, 1.3], '#7c3f3f'),
        ),
      ],
    });
  },
  hangs: (tree, i) => V.add(V.go(tree.at, tree.to ?? 0, Math.sin(tree.lean / 57.3) * 4.4), V.circle(0.5, i, 3, 4.25)),
  /** What hangs in a palm until somebody roars at it. */
  nuts(game: Game, tree) {
    tree.nuts = [0, 1, 2].map((i) => game.spawn({ model: 'coconut', pos: this.hangs(tree, i), turn: i * 120, solid: false }));
  },

  // --- Eating and growing ---
  /** A new plant, often near somebody who is behind. */
  grow(game: Game) {
    const { food } = game.state;
    if (food.length > 34 + game.players.length * 4) return;
    let n = rand(8.7);
    const name = Object.keys(FOOD).find((k) => (n -= FOOD[k].often) < 0) ?? 'leaves';
    const low = game.ranking().slice(Math.ceil(game.players.length / 2));
    const near = game.time > HATCH && low.length && chance(0.5) ? { at: pick(low).pos, radius: 8, inner: 3 } : { radius: 29, inner: 3 };
    const at = game.freePlace({ gap: 2.2, avoid: food, tries: 12, ...near });
    if (at && V.len(at) < 30) this.put(game, name, at);
  },
  put(game: Game, name, at, more) {
    const t = game.spawn({
      model: name,
      pos: at,
      size: FOOD[name].size,
      turn: rand(360),
      solid: false,
      tag: 'food',
      spin: 0.12,
      data: { worth: FOOD[name].worth, at, ripe: true },
      ...more,
    });
    game.state.food.push(t);
    return t;
  },
  /** Flies there in a bow, and can be eaten when it lies on the ground. */
  toss(game: Game, name, from, to, secs, high, worth) {
    const t = this.put(game, name, from);
    Object.assign(t.data, { at: to, ripe: false, worth: worth ?? t.data.worth });
    t.moveTo(V.add(V.lerp(from, to, 0.5), [0, high, 0]), secs / 2);
    game.after(secs / 2, () => t.exists && t.moveTo(to, secs / 2));
    game.after(secs, () => t.exists && (t.data.ripe = true));
    return t;
  },
  /** Generous: also what one walks past. */
  graze(game: Game, all) {
    for (const { p, at, k } of all) {
      if (!p.data.out || p.stunned) continue;
      const mouth = V.go(at, p.turn, k * 0.7);
      const reach = 0.75 + k * 0.85;
      for (const t of game.state.food) {
        const [x, , z] = t.data.at;
        if (t.data.ripe && Math.hypot(x - mouth[0], z - mouth[2]) < reach) this.eat(game, p, t);
      }
    }
  },
  eat(game: Game, p: Player, t) {
    game.state.food = game.state.food.filter((f) => f !== t);
    p.score += t.data.worth;
    game.fx(t.data.worth > 4 ? 'hearts' : 'sparks', t, { size: 0.4 + p.data.k * 0.5, color: t.model === 'leaves' ? '#a4e84e' : '#ffd35c' });
    // Higher and higher while one goes on eating.
    p.data.row = p.wait('row') ? Math.min(9, p.data.row + 1) : 0;
    p.effect('row', 2.5);
    const hz = (380 * 2 ** (p.data.row / 12)) / (0.8 + p.data.k * 0.25);
    game.synth(
      [
        { from: hz, to: hz * 1.5, secs: 0.07, volume: 0.3, type: 'triangle' },
        { from: hz * 1.5, to: hz * 1.2, secs: 0.06, volume: 0.25, type: 'triangle' },
      ],
      p,
    );
    t.remove();
    this.fit(game, p);
    // Bots enjoy their food for a moment.
    if (p.isBot && chance(0.6)) {
      p.effect('chews', rand(0.6, 1.8));
      p.stop();
    }
  },
  /** As big as what one has eaten. */
  fit(game: Game, p: Player) {
    const d = p.data;
    d.k = bigger(p.score);
    p.scale = 1.5 * d.k;
    p.speed = d.out ? lerp(1.04, 0.76, (d.k - LEAST) / (MOST - LEAST)) * (p.isBot ? 0.72 : 1) : 0;
    d.dino.size = V.scale(KINDS[d.kind], d.k);
    d.sign.attach(p, [0, KINDS[d.kind][1] * d.k + (game.state.king === p ? 0.6 + d.k * 0.7 : 0.25), 0]);
    if (game.state.king === p) this.crown(game, p);
    while (d.stage < STAGES.length && d.k >= STAGES[d.stage][0]) {
      const text = STAGES[d.stage++][1];
      p.banner(text, { color: '#ffd35c', secs: 1.6 });
      p.sound('powerup');
      if (d.stage > 1) p.shake(0.15 * d.stage);
      game.fx('confetti', V.add(p.pos, [0, d.k * 2, 0]), { size: d.k });
      if (d.stage === 4) game.feed(p.name + ' is as big as a house');
    }
  },
  dress(game: Game, p: Player) {
    const d = p.data;
    d.dino?.remove();
    d.sign?.remove();
    const color = this.color(game, p);
    d.dino = game.spawn({ model: d.kind, color, color2: game.teams.length ? '#fff3d0' : '#fff0c2', size: V.scale(KINDS[d.kind], d.k), solid: false });
    d.dino.attach(p, d.out ? [0, 0, 0] : [0, 0.2, 0]);
    d.sign = game.spawn({ shape: 'none', size: [0.1, 0.1, 0.1], label: p.name, only: game.players.filter((o) => o !== p) });
    this.fit(game, p);
  },
  /** On the head of whoever is the biggest. */
  crown(game: Game, p: Player) {
    const { k, kind } = p.data;
    game.state.king = p;
    game.state.crown ??= game.spawn({ model: 'crown', bob: 0.06, spin: 0.15 });
    game.state.crown.size = V.scale([0.9, 0.55, 0.9], (0.6 + k * 0.7) * (kind === 'stegosaurus' ? 0.7 : 1));
    game.state.crown.attach(p, V.add([0, 0.2, 0], V.scale(CROWN[kind], k)));
  },

  // --- Roaring ---
  onAction(game, { player: p, action }) {
    if (action === 'primary') this.roar(game, p);
  },
  roar(game: Game, p: Player) {
    const d = p.data;
    if (!game.playing || p.stunned) return;
    if (!d.out) {
      // In the egg one chooses what one will be.
      if (!p.ready('choose', 0.3) || game.time > HATCH - 0.4) return;
      d.kind = NAMES[(NAMES.indexOf(d.kind) + 1) % 4];
      p.save({ kind: d.kind });
      this.dress(game, p);
      game.sound('pop', p);
      return p.emote('sit', HATCH);
    }
    if (!p.ready('roar', 2.6)) return;
    const { k } = d;
    const far = this.reach(p);
    p.emote('angry', 0.6 + k * 0.25);
    this.voice(game, p, k);
    const mouth = V.go(V.add(p.pos, [0, 0.15, 0]), p.turn, KINDS[d.kind][2] * k * 0.42);
    for (const i of [0.35, 0.65, 1])
      game.after(i * 0.22, () => game.fx('ring', V.go(mouth, p.turn, far * i * 0.6), { size: 0.3 + k * i * 0.9, color: '#fff6d8' }));
    if (k > 1.2) game.fx('dust', V.go(p, p.turn, 2 * k), { size: k });
    let hits = 0;
    for (const o of this.foes(game, p)) if (this.heard(p, o) && this.tumble(game, o, p)) hits++;
    if (hits > 1) p.banner(hits + ' at once!', { color: '#ffd35c', secs: 1.4 });
    for (const tree of game.state.bends) {
      if (!tree.nuts?.length || V.flat(p, tree.at) > far + 0.6 || (V.flat(p, tree.at) > 2 && p.facing(tree.at) < 0.3)) continue;
      tree.t.during(0.7, { shake: 0.6 });
      game.sound('crack', tree.at, { volume: 0.5 });
      for (const [i, nut] of tree.nuts.entries()) {
        this.toss(game, 'coconut', nut.pos, V.add(tree.at, V.circle(rand(2, 3.2), i + rand(0.6), 3)), 0.6, 0.6);
        nut.remove();
      }
      tree.nuts = [];
      game.after(15, () => this.nuts(game, tree));
    }
  },
  /** From a tiny squeak to something that one feels in the belly. */
  voice(game: Game, p: Player, k) {
    if (k < 0.7)
      return game.synth(
        [
          { from: 700 / k ** 0.4, to: 1500, secs: 0.09, volume: 0.35 },
          { from: 1500, to: 620, secs: 0.16, volume: 0.35, type: 'triangle' },
        ],
        p,
      );
    const hz = 230 / k;
    game.synth(
      [
        { from: hz, to: hz * 1.7, secs: 0.16, at: 0, volume: 0.4, type: 'sawtooth' },
        { from: hz * 1.7, to: hz * 0.6, secs: 0.35 + k * 0.2, at: 0.16, volume: 0.42, type: 'sawtooth' },
        { from: 900 / k, to: 240, secs: 0.4 + k * 0.2, at: 0.04, volume: 0.2 + k * 0.08, type: 'noise' },
      ],
      p,
    );
    if (k > 1.4) game.sound('roar', p, { volume: 0.35 });
  },
  /** player.foes() leaves out who is hidden, and here everybody is. */
  foes: (game: Game, p: Player) => game.players.filter((o) => o !== p && !p.mate(o)),
  reach: (p: Player) => 3.4 + p.data.k * 3,
  heard(p: Player, o) {
    const far = V.flat(p, o);
    // Between the legs of a giant one is safe.
    if (far < p.data.k * 0.8 && o.data.k < p.data.k * 0.5) return false;
    return far < this.reach(p) + o.data.k * 0.6 && p.facing(o) > 0.45;
  },
  tumble(game: Game, o, p: Player) {
    if (!o.data.out || !o.ready('safe', 9)) return false;
    const { k } = o.data;
    o.push(V.scale(V.norm(V.sub(o.pos, p.pos)), 7 - k * 1.5));
    game.fx('dust', o, { size: 0.5 + k * 0.6, sound: 'whoosh' });
    // The very small ones have nothing to lose.
    if (o.score < 4) return true;
    o.stun(1.1);
    const lost = Math.max(1, Math.round(o.score * 0.15 * clamp(k / p.data.k, 0.75, 1.6)));
    o.score -= lost;
    this.fit(game, o);
    const parts = Math.min(6, Math.ceil(lost / 2));
    for (let i = 0; i < parts; i++) {
      const to = V.add(V.go(o.pos, p.pos, 1.2), V.circle(rand(1.6, 2.6) + k, i + rand(0.5), parts));
      const at = V.len(to) > 30 ? V.scale(V.norm(to), 30) : to;
      this.toss(game, 'berries', V.add(o.pos, [0, k * 1.6, 0]), V.at(at), 0.7, 1 + k, Math.ceil(lost / parts));
    }
    p.sound('ding');
    return true;
  },

  // --- The course of the match ---
  start(game) {
    for (const p of game.players) {
      p.emote('sit', HATCH);
      p.ready('safe', HATCH + 9);
    }
    for (const n of [3, 2, 1])
      game.after(HATCH - n, () => {
        game.sound('tick');
        for (const p of game.players) p.data.egg.during(0.35, { shake: 0.7 });
      });
    game.after(HATCH, () => this.hatch(game));
    game.after(HATCH + TIME * 0.5, () => this.popcorn(game));
    game.every(0.42, () => this.grow(game));
  },
  hatch(game: Game) {
    game.banner('Eat and grow!', { color: '#ffd35c', secs: 1.8 });
    for (const p of game.players) {
      const { egg, spot } = p.data;
      p.data.out = true;
      p.data.dino.attach(p);
      game.fx('confetti', egg, { size: 0.7, sound: 'crack' });
      egg.remove();
      p.emote('dance', 0.6);
      this.voice(game, p, LEAST + rand(0.2));
      // The first bites wait right in front of the nest.
      for (const i of [1, 2, 3]) this.put(game, i < 3 ? 'leaves' : 'berries', V.go(spot.slice(0, 3), spot[3] + rand(-8, 8), 1.2 + i * 2));
      this.fit(game, p);
    }
  },
  popcorn(game: Game) {
    game.banner('Popcorn!', { sub: 'The volcano has a tickle in its throat', color: '#ffb84a', secs: 2.6 });
    game.shake(0.5);
    game.sound('roar', null, { volume: 0.6 });
    game.music({ style: 'bouncy', energy: 0.9 });
    const count = 18 + game.players.length * 5;
    for (let i = 0; i < count; i++)
      game.after(1 + (i / count) * 15, () => {
        const at = game.freePlace({ radius: 27, gap: 1.5 });
        if (!at) return;
        if (i % 4 === 0) game.fx('explosion', [rand(-3, 3), 40, -92], { size: 4, color: '#ffd98a' });
        const spot = game.spawn({ shape: 'ring', pos: V.add(at, [0, 0.13, 0]), size: [1.8, 0.08, 1.8], mat: 'glow', color: '#ffd35c' });
        this.toss(game, 'popcorn', [rand(-4, 4), 40, -88], at, 2, 12);
        game.after(2, () => {
          spot.remove();
          game.sound('pop', at, { volume: 0.7 });
        });
      });
    game.after(18, () => game.music(null) ?? game.music({ style: 'bouncy', energy: 0.5 }));
  },
  tick(game, dt) {
    const { state } = game;
    state.n = (state.n ?? 0) + 1;
    for (const p of game.players) {
      // The big button of a gamepad and the space bar roar too.
      if (p.input.jump && !p.data.held) this.roar(game, p);
      p.data.held = p.input.jump;
    }
    if (state.n % 2 || !game.playing) return;
    const all = game.players.map((p) => ({ p, at: p.pos, k: p.data.k, moves: p.moving }));
    this.graze(game, all);
    if (state.n % 4) return;
    for (const b of state.bends) this.bend(b, all, dt * 4);
    for (const { p, at, k, moves } of all)
      if (moves && V.flat(at, LAGOON) < DEEP && p.ready('splash', 0.3 + k * 0.1))
        game.fx('splash', V.add(at, [0, 0.1, 0]), { size: 0.3 + k * 0.4, sound: k > 1 ? 'splash' : undefined, volume: 0.3 });
    const first = game.ranking()[0];
    if (first.score >= 6 && first.score > (state.king?.score ?? 0)) {
      const old = state.king;
      if (old === first) return;
      this.crown(game, first);
      this.fit(game, first);
      if (old) this.fit(game, old);
      if (game.time > (state.told ?? 0)) game.feed(first.name + ' is the biggest now');
      state.told = game.time + 12;
    }
  },
  /** Plants lean away from who walks there, and come up again. */
  bend(b, all, dt: number) {
    let lean = 0;
    let from = null;
    for (const { at, k } of all) {
      const reach = b.wide + k * 0.9;
      const far = Math.hypot(at[0] - b.at[0], at[2] - b.at[2]);
      if (far > reach) continue;
      const now = Math.min(68, (1 - far / reach) * 110 * Math.min(1, k)) * b.stiff * (b.nuts ? Math.max(0, k - 0.7) : 1);
      if (now > lean) [lean, from] = [now, at];
    }
    if (from) b.to = V.turn(from, b.at);
    const next = b.lean + (lean - b.lean) * (1 - Math.exp(-dt * (from ? 9 : 3)));
    if (Math.abs(next - b.lean) < 0.3) return;
    b.lean = next;
    b.t.tilt = next < 0.5 ? null : V.lean(b.to, next, b.t.turn);
    // The nuts hang where the crown is.
    b.nuts?.forEach((nut, i) => (nut.pos = this.hangs(b, i)));
  },
  hud(game, p) {
    const d = p.data;
    if (!d.out) return { objective: 'Who will you be? Roar for another one', crosshair: false };
    const from = STAGES[d.stage - 1]?.[0] ?? LEAST;
    const to = STAGES[d.stage]?.[0] ?? MOST;
    return {
      objective: p.score < 6 ? 'Eat and grow' : null,
      crosshair: false,
      bars: [
        { label: 'Growing', value: clamp(Math.round(((d.k - from) / (to - from)) * 20) / 20, 0, 1), max: 1, color: '#7ed957' },
        { label: 'Roar', value: Math.round((1 - p.wait('roar') / 2.6) * 10) / 10, max: 1, color: p.wait('roar') ? '#b9a58c' : '#ffb84a' },
      ],
    };
  },

  // --- Bots ---
  bot(game, bot, dt) {
    const d = bot.data;
    if (!d.out || bot.stunned) return;
    if (!bot.wait('roar') && chance(0.06 + d.bold * 0.08)) {
      const foe = this.foes(game, bot).some((o) => o.score > 5 && !o.wait('safe') && this.heard(bot, o));
      const nuts = game.state.bends.some((b) => b.nuts?.length && V.flat(bot, b.at) < this.reach(bot) && bot.facing(b.at) > 0.6);
      if (foe || nuts) bot.press('primary');
    }
    // Whoever does not get on tries something else for a while.
    const at = bot.pos;
    d.stuck = V.flat(at, d.was) < 0.25 && !bot.wait('chews') ? d.stuck + dt : 0;
    d.was = at;
    if (d.stuck > 1.2) {
      d.stuck = 0;
      bot.effect('lost', 1.6);
      return bot.wander({ around: [0, 0, 0], radius: 22, force: true });
    }
    if (bot.wait('lost') || bot.wait('chews')) return;
    if (d.bold > 0.7 && !bot.wait('roar')) {
      const foe = bot.nearest(this.foes(game, bot).filter((o) => o.score > bot.score * 0.7 && o.score > 8 && !o.wait('safe') && V.flat(o, bot) < 9));
      if (foe) return bot.goTo(foe, { near: 1.5 });
    }
    const food = bot.claim(
      game.state.food.filter((t) => t.data.ripe),
      (t) => (0.6 + t.data.worth) / (3 + V.flat(at, t.data.at)),
    );
    if (food) bot.goTo(food.data.at, { near: 0.2 });
    else bot.wander({ radius: 20 });
  },

  onSwap(game, { player }) {
    this.fit(game, player);
    if (player.data.sign) player.data.sign.label = player.name;
  },
  onTimeUp(game) {
    for (const p of game.players) p.emote('dance', 6);
    game.end({ reason: 'Look how big you all are!' });
  },
});
