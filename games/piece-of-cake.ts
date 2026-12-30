// A Piece of Cake: the picture of the cake hangs in one window far away. Look, remember, run back and bake it. How much to
// remember at once is up to everybody, and nobody has to wait for anybody.
const FLAVOURS: [string, Color][] = [
  ['Cherry', '#ff4d6d'],
  ['Lemon', '#ffd23f'],
  ['Mint', '#3fc9a0'],
  ['Cocoa', '#7a4a34'],
  ['Berry', '#7a5cff'],
  ['Cream', '#fff6ee'],
];
const WINDOW: Pos = [0, 0, -11];
const SHELF = -2.5; // z of the shelves
const PLATES = 6.5; // z of the cakes
const HIGH = 0.34;
const { box, cyl, ball } = PART;

defineGame({
  name: 'A Piece of Cake',
  about:
    'In the window of the bakery hangs the picture of a cake, and there is only a little room in front of it. Have a look, remember as many layers as you dare, and run back to bake it from memory. You may peek at the cakes of the others, but who says that theirs are right?',
  story: `
    You are bakers, and the picture of the cake that you have to bake hangs in a window far away from your plate.
    Aim: get the layers right, from the bottom to the top, and be done before the others.

    1. The picture can only be seen from a small place in front of the window. Everybody has the same one.
    2. One remembers as many layers as one dares, takes them from the shelves one by one, and puts them on the cake.
    3. Everybody can peek at the cakes of the others, but nobody says whether those are right.
    4. When all layers are on it, one hears how many are wrong, but not which. Then one takes them off again from the top.
    5. A shove makes somebody drop the layer that they carry.
    6. The first cake that is right leaves the others only a short while. The cakes get higher from round to round.

    Tense: remember a few layers and walk more, or many and risk a mistake?
    The end: a round is over when all cakes are right, or the time is up. Each layer in the right place is a point, also on a cake
    that is not done, and a cake that is right gives more, the most for the first. Nobody is ever out. Most points win the match.
    Teams: all of a team bake one cake together, and it has one layer more.
    Never: the same flavour twice in a row in the picture. Hands on the cake of somebody else. The picture for who is not at the window.
  `,
  realm: 'candy',
  rating: 'everyone',
  players: { min: 1, max: 8, fill: 5 },
  modes: ['alone', 'teams'],
  duration: 0,
  use: [
    rounds({ count: 4, seconds: 75, pause: 5, ready: 3, sub: 'Look, remember, bake', reason: 'The bakery closes' }),
    shove({ button: 'primary', every: 2.5, push: 7, stun: 0.4 }),
    bounds({ size: [29, 25], at: [0, 0, -1] }),
  ],
  controls: [
    { key: 'E', label: 'Take a layer, put it on the cake, take the top one off' },
    { key: 'Click', label: 'Push' },
  ],
  tags: ['party', 'memory', 'running'],

  setup(game) {
    const s = (game.state = { plan: [], cakes: [], done: 0 } as any);
    game.world({ follow: 1.7 });
    const cream = '#fff6ee';
    game.models({
      layer: [[1.5, HIGH, 1.5], cyl([0, HIGH * 0.42, 0], [1.5, HIGH * 0.84, 1.5], 'A'), cyl([0, HIGH * 0.88, 0], [1.42, HIGH * 0.24, 1.42], cream)],
      stand: [[1.9, 0.6, 1.9], cyl([0, 0.06, 0], [1.2, 0.12, 1.2], 'A'), cyl([0, 0.3, 0], [0.35, 0.5, 0.35], 'A'), cyl([0, 0.56, 0], [1.9, 0.1, 1.9], cream)],
      shelf: [
        [2.6, 1, 1.3],
        box([0, 0.45, 0], [2.5, 0.9, 1.1], cream),
        box([0, 0.94, 0], [2.6, 0.1, 1.3], '#ff9ec4'),
        ...[-0.8, 0, 0.8].map((x) => box([x, 0.45, 0.56], [0.5, 0.6, 0.04], 'A')),
      ],
      bakery: [
        [9, 5, 3],
        box([0, 2, 0], [9, 4, 3], '#ffb3cf'),
        box([0, 4.3, 0], [9.6, 0.7, 3.6], cream),
        ...Array.from({ length: 9 }, (_, i) => ball([-4.4 + i * 1.1, 4, 1.7], [1.1, 0.9, 0.7], cream)),
        box([0, 1.9, 1.5], [3.6, 2.3, 0.12], '#7a4a34'),
        box([0, 1.9, 1.56], [3.2, 1.9, 0.06], '#fff2b8', { mat: 'glow' }),
        ...[-3.2, 3.2].map((x) => box([x, 1.3, 1.52], [1.3, 2.6, 0.1], '#8fe0c8')),
        cyl([0, 5, 0], [1.6, 0.7, 1.6], '#7a4a34'),
        cyl([0, 5.6, 0], [1.2, 0.6, 1.2], '#ff7fb0'),
        ball([0, 6.05, 0], [0.4, 0.4, 0.4], '#ff4d6d'),
      ],
      lolly: [
        [1.2, 3.2, 0.3],
        cyl([0, 1, 0], [0.12, 2, 0.12], cream),
        cyl([0, 2.5, 0], [1.3, 0.24, 1.3], 'A', { turn: [90, 0, 0] }),
        cyl([0, 2.5, 0], [0.7, 0.27, 0.7], cream, { turn: [90, 0, 0] }),
      ],
    });
    game.spawn({ model: 'bakery', pos: V.add(WINDOW, [0, 0, -2.6]), solid: true });
    // One has to stand on it to see the picture, and it is small.
    s.mat = game.spawn({ pos: V.add(WINDOW, [0, 0.02, 0]), size: [3, 0.04, 1.6], color: '#ffd23f', pattern: 'stripes', label: 'Look here' });
    FLAVOURS.forEach(([name, color], i) => {
      const x = (i - 2.5) * 3.9;
      game.spawn({ model: 'shelf', pos: [x, 0, SHELF], color, solid: true, label: name, use: 'Take ' + name, reach: 2, tag: 'shelf', data: i });
      for (const [k, y] of [
        [-0.45, 0.98],
        [0.5, 0.98],
        [0, 1.3],
      ])
        game.spawn({ model: 'layer', pos: [x + k!, y!, SHELF], size: [0.8, 0.28, 0.8], color });
    });
    const crews = game.teams.length ? [game.team(0), game.team(1)] : game.players.map((p) => [p]);
    const gap = Math.min(5, 25 / crews.length);
    crews.forEach((crew, i) => {
      const x = (i - (crews.length - 1) / 2) * gap;
      const color = game.teams[i]?.color ?? crew[0]!.look.shirt;
      const cake: any = { crew, x, layers: [], won: 0 };
      cake.stand = game.spawn({ model: 'stand', pos: [x, 0, PLATES], color, solid: true, use: 'Your cake', reach: 2.1, only: crew, tag: 'cake', data: cake });
      // The others see it too, but can't touch it.
      game.spawn({ model: 'stand', pos: [x, 0, PLATES], color, solid: true });
      cake.sign = game.spawn({ shape: 'cyl', pos: [x, 0.02, PLATES], size: [2.8, 0.03, 2.8], color });
      s.cakes.push(cake);
      crew.forEach((p, k) =>
        Object.assign(p.data, {
          cake,
          know: [],
          many: randInt(2, 4),
          at: [x + (k - (crew.length - 1) / 2) * 1.3, 0.1, PLATES + 2.6, 0],
        }),
      );
    });
    const candy = () => pick(['#ff7fb0', '#8fe0c8', '#ffe08a', '#9cc8ff']);
    for (let i = 0; i < 22; i++) {
      const at = V.circle(rand(18.5, 25), i, 22);
      game.spawn({ model: 'lolly', pos: at, size: V.scale([1.2, 3.2, 0.3], rand(0.8, 1.5)), turn: rand(-30, 30), color: candy() });
      game.spawn({
        shape: 'sphere',
        pos: V.add(V.circle(rand(17.5, 24), i + 0.5, 22), [0, -0.5, 0]),
        size: V.scale([1, 0.8, 1], rand(1, 2.4)),
        color: candy(),
      });
    }
    game.spawnPoints = game.players.map((p) => p.data.at);
  },

  onRound(game, { round }) {
    const s = game.state;
    s.done = 0;
    const many = Math.min(9, 4 + round + (game.teams.length ? 1 : 0));
    // Never the same flavour twice in a row.
    s.plan = [];
    while (s.plan.length < many) {
      const f = randInt(0, FLAVOURS.length - 1);
      if (f !== s.plan.at(-1)) s.plan.push(f);
    }
    for (const c of s.cakes) {
      for (const l of c.layers) l.remove();
      Object.assign(c, { layers: [], place: 0 });
      this.count(c, many);
    }
    for (const p of game.players) {
      this.drop(p);
      Object.assign(p.data, { know: [], look: 0, fix: null });
    }
  },
  count(c: any, many: number) {
    c.stand.label = c.place ? 'Done!' : c.layers.length + ' of ' + many;
  },
  drop(p: Player) {
    p.data.holds?.remove();
    p.data.holds = null;
  },
  /** How many layers are where they should be. */
  right: (game: Game, c: any) => c.layers.filter((l: Thing, i: number) => l.data === game.state.plan[i]).length,
  atWindow: (p: Player) => Math.abs(p.pos[0] - WINDOW[0]) < 1.6 && Math.abs(p.pos[2] - WINDOW[2]) < 1,

  // --- Baking ---
  onUse(game, { player: p, thing }) {
    if (!game.live) return;
    const s = game.state;
    if (thing.tag === 'shelf') {
      this.drop(p);
      p.data.holds = game.spawn({ model: 'layer', color: FLAVOURS[thing.data]![1], size: [0.95, 0.3, 0.95], data: thing.data });
      p.data.holds.attach(p, [0, 0.75, -0.62]);
      return game.sound('pop', p);
    }
    const c = thing.data;
    if (thing.tag !== 'cake' || c.place) return;
    const n = c.layers.length;
    // With a full cake one takes off the top one, whatever one holds.
    if (n === s.plan.length) this.drop(p);
    if (!p.data.holds) {
      if (!n) return p.tip('Take a layer from the shelves first');
      c.layers.pop().remove();
      game.sound('squish', thing);
    } else {
      const f = p.data.holds.data;
      this.drop(p);
      const wide = 1.55 - n * 0.09;
      const l = game.spawn({ model: 'layer', pos: [c.x, 1.4 + n * HIGH, PLATES], size: [wide, HIGH, wide], color: FLAVOURS[f]![1], data: f });
      l.moveTo([c.x, 0.6 + n * HIGH, PLATES], 0.15);
      c.layers.push(l);
      game.sound('squish', thing);
    }
    if (c.layers.length === s.plan.length) this.taste(game, c);
    this.count(c, s.plan.length);
  },
  /** All layers are there: is it right? */
  taste(game: Game, c: any) {
    const s = game.state;
    const wrong = s.plan.length - this.right(game, c);
    if (wrong) {
      for (const p of c.crew) p.banner(wrong === 1 ? 'One layer is wrong' : wrong + ' layers are wrong', { color: '#ffb52e', secs: 2 });
      return game.sound('error', c.stand);
    }
    c.place = ++s.done;
    game.sound('fanfare', c.stand);
    game.fx('confetti', V.add(c.stand.pos, [0, 3, 0]));
    c.layers.push(game.spawn({ shape: 'sphere', pos: [c.x, 0.58 + s.plan.length * HIGH, PLATES], size: [0.34, 0.34, 0.34], color: '#ff2d4d' }));
    for (const p of c.crew) p.emote('dance', 3);
    const left = s.cakes.length - s.done;
    if (!left) this.close(game);
    else if (s.done === 1 && game.timeLeft! > 10) {
      game.setTimer(10);
      game.banner(this.who(c) + ' has it!', { sub: 'The bakery closes in 10 seconds', color: '#ffd23f' });
    }
  },
  who: (c: any) => (c.crew[0].team >= 0 && c.crew.length > 1 ? 'One team' : c.crew[0].name),
  onTimeUp(game) {
    if (game.live) this.close(game);
  },
  /** A point for each right layer, and more for the first ones who were done. */
  close(game: Game) {
    const s = game.state;
    for (const c of s.cakes) {
      const n = this.right(game, c) + (c.place ? Math.max(1, 5 - c.place) : 0);
      if (n) for (const p of c.crew) p.gain(n);
    }
    const first = s.cakes.find((c: any) => c.place === 1);
    game.endRound({ winners: first?.crew ?? [], points: 0, text: first ? 'What a cake!' : 'Nobody got it right' });
  },
  onShove(game, { player }) {
    if (player.data.holds) game.fx('splash', V.add(player.pos, [0, 1, 0]), { color: player.data.holds.color, size: 0.6 });
    this.drop(player);
  },

  hud(game, p) {
    const s = game.state;
    const c = p.data.cake;
    const held = p.data.holds;
    const see = game.live && this.atWindow(p);
    // The picture, only for who stands at the window.
    const draw: Hud['draw'] = [];
    if (see) {
      const n = s.plan.length;
      const top = 44 - n * 2.8;
      draw.push({ kind: 'box', x: 0, y: top - 3, w: 46, h: n * 5.6 + 6, color: '#fff2b8' });
      s.plan.forEach((f: number, i: number) => {
        const y = top + (n - 1 - i) * 5.6;
        draw.push({ kind: 'box', x: 0, y, w: 36 - i * 1.6, h: 5, color: FLAVOURS[f]![1] });
        draw.push({ x: 0, y: y + 0.7, size: 3, text: FLAVOURS[f]![0], color: f === 5 ? '#5a3825' : '#ffffff' });
      });
    }
    return {
      objective: c?.place
        ? 'Done! Have a rest'
        : see
          ? 'From the bottom to the top. Remember it!'
          : held
            ? 'Bring it to your cake'
            : 'Look at the picture in the window, and bake it',
      lines: held ? ['You carry: ' + FLAVOURS[held.data]![0]] : [],
      draw,
      crosshair: false,
    };
  },

  // --- Bots ---
  /** They learn a few layers at once, and the more, the more mistakes they make. */
  bot(game, bot, dt) {
    const { plan } = game.state;
    const d = bot.data;
    const c = d.cake;
    if (!game.live || c.place) return bot.stop();
    const n = c.layers.length;
    if (d.fix >= n) d.fix = null;
    // Down to the first wrong one, with empty hands.
    if (d.fix != null) {
      this.drop(bot);
      return bot.useThing(c.stand, { run: true });
    }
    const next = d.know[n];
    if (next == null) {
      if (!this.atWindow(bot)) {
        d.look = 0;
        return bot.goTo(V.add(WINDOW, [((bot.id % 3) - 1) * 0.9, 0, 0.2]), { run: true, near: 0.5 });
      }
      bot.stop();
      if ((d.look += dt) < 0.8 + d.many * 0.35) return;
      d.look = 0;
      const bad = c.layers.findIndex((l: Thing, i: number) => l.data !== plan[i]);
      if (bad >= 0) d.fix = bad;
      d.know = [];
      for (let i = 0; i < d.many; i++) {
        const at = (bad < 0 ? n : bad) + i;
        if (at < plan.length) d.know[at] = chance(0.012 * (i + 1) ** 2) ? randInt(0, FLAVOURS.length - 1) : plan[at];
      }
      return;
    }
    if (d.holds?.data === next) return bot.useThing(c.stand, { run: true });
    bot.useThing(
      game.find('shelf').find((t) => t.data === next)!,
      { run: true },
    );
  },
});
