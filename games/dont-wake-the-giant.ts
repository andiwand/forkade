// Don't Wake the Giant: carry its treasure out of the hall, and stand still when it opens an eye. The higher the tower on
// your head, the more it is worth, and the longer it takes to stop.
const W = 28;
const D = 34;
const HOME = 12; // z of the line behind which loot counts
const BED: Pos = [0, 0, -13];
const MOST = 8;
const EYES: Pos = [0, 5, -11];
const { box, cyl, ball } = PART;
/** One thing is worth 1, two 3, three 6, and so on. */
const worth = (n: number) => (n * (n + 1)) / 2;
const LOOT: [ModelName, number, Color][] = [
  ['trophy', 0.55, '#ffd23f'],
  ['teapot', 0.45, '#ff9b42'],
  ['gem', 0.45, '#5bd1d7'],
  ['gem', 0.45, '#ff5d8f'],
  ['crown', 0.4, '#ffd23f'],
  ['chest', 0.5, '#8a5a3c'],
];

defineGame({
  name: "Don't Wake the Giant",
  about:
    'A giant sleeps on its treasure. Pile things on your head and carry them out of the hall. The third thing is worth more than the second, but with a high tower you slide on when you want to stop. And stop you must: when the snoring ends, the giant opens an eye, and whoever still moves is blown out of the hall.',
  story: `
    You are a thief in the hall of a giant that sleeps on its treasure.
    Aim: carry out as much as possible. Most points when the time is up win.

    1. One picks things up and piles them on the head, most of them lie near the giant. Behind the line at the door they count.
    2. Each thing more is worth more than the one before. But with a high tower one is slower, and slides on when one wants to stop.
    3. The snoring ends, and the giant stirs. That is the warning: stand still. Mostly it then opens its eyes, sometimes it sleeps on.
    4. Whoever it sees moving is blown out of the hall, and the tower stays behind for the others. Behind a pillar it sees nobody.
    5. One can snatch the top thing of somebody else. It gives them a push, too, which is bad for them when the giant looks.
    6. At the end it sleeps lightly, and everything counts double.

    Tense: one thing more, or out now? Run on while it snores, or go slowly because it has slept for long?
    The end: the clock. What is still on a head then counts nothing. Nobody is out, who was blown away just goes in again.
    In teams: the points count together, and one can't snatch from the own team.
    Never: an eye that opens without a warning. Two false alarms in a row. Being seen behind the line at the door.
  `,
  realm: 'castle',
  rating: 'everyone',
  players: { min: 2, max: 8, fill: 6 },
  modes: ['alone', 'teams'],
  duration: 150,
  use: [bounds({ size: [W - 1, D + 3], at: [0, 0, 1.5] })],
  controls: [
    { key: 'E', label: 'Pile it on your head' },
    { key: 'Click', label: 'Snatch the top thing of somebody' },
  ],
  tags: ['party', 'stealing', 'greed', 'stand still'],

  start(game) {
    game.finale(30, { text: 'It sleeps lightly now', sub: 'And everything counts double' }, () => (game.state.last = true));
  },
  setup(game) {
    const n = game.players.length;
    const s = (game.state = { mood: 'sleep', until: 5 } as any);
    game.model('crown', {
      size: [0.6, 0.4, 0.6],
      parts: [
        cyl([0, 0.12, 0], [0.6, 0.24, 0.6], 'A', { mat: 'metal' }),
        ...V.ring(0.25, 6, 0.3).map((p) => box(p, [0.1, 0.2, 0.1], 'A', { mat: 'metal' })),
        ball([0, 0.14, -0.3], [0.12, 0.12, 0.1], '#ff4d5e'),
      ],
    });
    game.model('chest', {
      size: [0.7, 0.5, 0.5],
      parts: [
        box([0, 0.15, 0], [0.7, 0.3, 0.5], 'A'),
        cyl([0, 0.3, 0], [0.5, 0.7, 0.38], 'A', { turn: [0, 0, 90] }),
        box([0, 0.24, -0.26], [0.14, 0.16, 0.04], '#ffd23f', { mat: 'metal' }),
        ...[-0.24, 0.24].map((x) => box([x, 0.15, 0], [0.08, 0.32, 0.52], '#ffd23f', { mat: 'metal' })),
      ],
    });
    // Heaps of gold, with coins and stones that stick out.
    game.model('hoard', {
      solid: 'box',
      size: [2, 1, 2],
      parts: [
        ball([0, 0.02, 0], [2, 1.7, 2], 'A', { mat: 'metal' }),
        ...Array.from({ length: 26 }, (_, i) => {
          const [a, up] = [i * 2.4, rand(0.1, 0.75)];
          const r = Math.sqrt(1 - up * up);
          const at = [Math.cos(a) * r * 0.97, up * 0.86, Math.sin(a) * r * 0.97];
          return i % 5
            ? cyl(at, [0.2, 0.035, 0.2], '#ffe27a', { turn: [rand(-50, 50), 0, rand(-50, 50)], mat: 'metal' })
            : ball(at, [0.14, 0.16, 0.14], pick(['#ff4d5e', '#5bd1d7', '#7a5cff']));
        }),
      ],
    });
    game.model('pillar', {
      solid: 'cyl',
      size: [1.7, 5, 1.7],
      parts: [
        cyl([0, 0.25, 0], [1.7, 0.5, 1.7], 'A'),
        cyl([0, 2.5, 0], [1.25, 4.4, 1.25], 'A'),
        cyl([0, 4.75, 0], [1.7, 0.5, 1.7], 'A'),
        cyl([0, 3.6, 0], [1.32, 0.7, 1.32], 'B'),
      ],
    });
    game.world({ ground: { color: '#86a860', pattern: 'grass' } });
    game.room({
      size: [W, D],
      height: 4,
      color: '#a79f8e',
      pattern: 'bricks',
      floor: '#b9ae97',
      floorPattern: 'tiles',
      openings: [{ side: 's', at: 0, width: 12, height: 4 }],
    });
    game.spawn({ pos: [0, 0.02, 3], size: [4, 0.03, 23], color: '#c44536', pattern: 'carpet' });
    s.goal = game.spawn({ pos: [0, 0.03, HOME + 2.4], size: [W - 1.4, 0.04, 4.6], color: '#2fb8a6', pattern: 'stripes' });
    // Whoever is behind one of them can't be seen.
    s.pillars = [
      [-7, -3],
      [7, -3],
      [-7, 5],
      [7, 5],
    ].map(([x, z]) => game.spawn({ model: 'pillar', pos: [x!, 0, z!], color: '#cfc6b2', color2: '#3d5a80' }));
    for (const x of [-1, 1])
      for (const z of [-9, 1, 9])
        game.spawn({ model: 'torch', pos: [x * (W / 2 - 0.7), 1.8, z], turn: x * 90, light: { color: '#ffb35c', power: 12, range: 9 } });
    for (const [x, z, w, h] of [
      [0, -9.6, 8, 1.3],
      [-5.6, -12.6, 6.5, 2.6],
      [5.6, -12.6, 6.5, 2.2],
    ])
      game.spawn({ model: 'hoard', pos: [x!, 0, z!], size: [w!, h!, 4.2], turn: x! * 4, color: '#ffc93c' });
    s.giant = game.npc({
      pos: BED,
      turn: 180,
      name: 'Giant',
      look: {
        kind: 'person',
        skin: '#e8b48c',
        shirt: '#7a8f4a',
        pants: '#6b4a32',
        accent: '#c9a227',
        hair: 'curly',
        hairColor: '#b5532a',
        hat: 'none',
        face: 'sleepy',
        outfit: 'fur',
        shape: 'round',
        back: 'none',
      },
    });
    Object.assign(s.giant, { scale: 4.4, pose: 'sit', ghost: true, nameHidden: true });
    for (let i = 0; i < 10 + n * 2; i++) this.lay(game);
    game.spawnPoints = game.players.map((_, i) => [(i - (n - 1) / 2) * 1.8, 0.1, HOME + 2.6, 0]);
    game.players.forEach((p) => {
      Object.assign(p.data, { bag: [], dare: randInt(3, 6) });
    });
  },
  /** One more thing for the hall, most of them near the giant. */
  lay(game: Game, at?: Pos) {
    const [model, high, color] = pick(LOOT);
    const pos =
      at ??
      game.freePlace({
        at: [0, 0, -9],
        radius: 15,
        gap: 1.6,
        avoid: game.find('loot'),
        where: (q) => q[2] > -9.5 && q[2] < 5 && Math.abs(q[0]) < W / 2 - 1.5 && chance(1.1 - (q[2] + 9.5) / 16),
      });
    if (pos)
      game.spawn({
        model,
        size: [high * 1.25, high, high * 1.1],
        pos: [pos[0], 0.05, pos[2]],
        turn: rand(360),
        color,
        solid: false,
        use: 'Pile it up',
        reach: 1.6,
        tag: 'loot',
        data: { extra: !!at },
      });
  },

  // --- The giant ---
  tick(game, dt) {
    const s = game.state;
    if (!game.playing) return;
    for (const p of game.players) if (p.data.bag.length && p.pos[2] > HOME && !p.stunned) this.bank(game, p);
    if (s.mood === 'look')
      for (const p of game.players) {
        // It takes a moment until it sees something.
        if (game.time > s.since + 0.2 && p.pace > 0.7 && !p.stunned && p.pos[2] < HOME && !this.hidden(game, p)) this.blow(game, p);
      }
    else if (s.mood === 'sleep' && s.giant.ready('snore', 2.4)) {
      s.giant.say('Zzz', 1.4);
      game.synth(
        [
          { from: 75, to: 110, secs: 0.9, type: 'sawtooth', volume: 0.5 },
          { from: 150, to: 70, secs: 0.8, at: 1.1, type: 'sine' },
        ],
        s.giant,
        { volume: 0.7 },
      );
    }
    if (game.time > s.until) this.next(game);
  },
  next(game: Game) {
    const s = game.state;
    const mood = s.mood === 'sleep' ? 'stir' : s.mood === 'stir' && !chance(s.fake) ? 'look' : 'sleep';
    // Twice in a row it never only stirs.
    s.fake = s.mood === 'stir' ? (mood === 'sleep' ? 0 : 0.25) : (s.fake ?? 0);
    const secs = { sleep: s.last ? rand(2.2, 4.5) : rand(3, 7.5), stir: rand(0.85, 1.25), look: rand(1.3, 2.2) }[mood]!;
    Object.assign(s, { mood, since: game.time, until: game.time + secs });
    if (mood === 'stir') {
      game.sound('horn', null, { volume: 0.25 });
    }
    s.giant.look = { ...s.giant.look, face: mood === 'look' ? 'grumpy' : 'sleepy' };
    s.giant.glow = mood === 'look' ? '#ff5d5d' : null;
    if (mood === 'look') game.synth([{ from: 160, to: 110, secs: 0.5, type: 'square' }], null, { volume: 0.5 });
    game.music({ energy: mood === 'sleep' ? 0.5 : 0.1 });
    game.world({ sun: { color: mood === 'look' ? '#ff9a80' : '#ffe3ae' }, fade: 0.25 });
  },
  hidden: (game: Game, p: Player) => !game.canSee(EYES, V.add(p.pos, [0, 1, 0])),
  /** Out with whoever has moved. The tower stays behind, for the others. */
  blow(game: Game, p: Player) {
    this.spill(game, p);
    game.sound('whoosh', p);
    game.fx('smoke', V.add(p.pos, [0, 1, -1]), { size: 2, color: '#ffffff' });
    p.push([rand(-2, 2), 8, clamp((HOME + 3 - p.pos[2]) * 0.8, 6, 17)]);
    p.stun(1.8);
    p.shake(0.6);
    game.feed('The giant blew ' + p.name + ' out of the hall');
  },

  // --- Towers ---
  /** The higher, the slower, and the longer it takes to stop. */
  weigh(p: Player) {
    const n = p.data.bag.length;
    p.speed = 1 / (1 + n * 0.07);
    p.grip = 1 / (1 + n * 0.9);
    let y = 1.66;
    for (const t of p.data.bag) {
      t.attach(p, [0, y, 0], { lean: [0.6 + n * 0.12, 0.6 + n * 0.12] });
      y += t.size[1] * 0.92;
    }
  },
  pile(game: Game, p: Player, thing: Thing) {
    Object.assign(thing, { use: null, tag: null });
    p.data.bag.push(thing);
    this.weigh(p);
  },
  onUse(game, { player: p, thing }) {
    if (thing.tag !== 'loot') return;
    if (p.data.bag.length >= MOST) return p.tip('Higher it does not go');
    const { extra } = thing.data;
    this.pile(game, p, thing);
    game.sound('coin', p);
    if (!extra) game.after(rand(3, 7), () => this.lay(game));
  },
  spill(game: Game, p: Player) {
    for (const t of p.data.bag) {
      this.lay(game, game.freePlace({ at: p, radius: 2, gap: 0.6, avoid: game.find('loot') }) ?? p.pos);
      t.remove();
    }
    if (p.data.bag.length) game.sound('break', p);
    p.data.bag = [];
    this.weigh(p);
  },
  bank(game: Game, p: Player) {
    const n = p.data.bag.length;
    for (const t of p.data.bag) t.remove();
    p.data.bag = [];
    this.weigh(p);
    p.gain(worth(n) * (game.state.last ? 2 : 1), n > 1 ? 'for a tower of ' + n : undefined);
    game.sound('ding', p);
    game.fx('sparks', V.add(p.pos, [0, 2, 0]), { color: '#ffd23f', size: 0.6 + n * 0.2 });
    if (n > 5) game.feed(p.name + ' brings out a tower of ' + n);
  },
  onAction(game, { player: p, action }) {
    if (action !== 'primary' || !game.playing || p.data.bag.length >= MOST) return;
    const o = p.nearest(p.foes().filter((o) => o.data.bag.length && p.distance(o) < 2.1 && p.facing(o) > 0.3));
    if (!o || !p.ready('snatch', 3)) return;
    const thing = o.data.bag.pop();
    this.weigh(o);
    this.pile(game, p, thing);
    // A little push goes with it, and who has a high tower slides far.
    o.push(V.scale(V.norm(V.at(V.sub(o.pos, p.pos))), 2.6));
    o.tip(p.name + ' has taken the top one');
    game.sound('swing', p);
  },
  spawnPoint: (game, p) => game.spawnPoints[game.players.indexOf(p)]!,

  hud(game, p) {
    const s = game.state;
    const n = p.data.bag.length;
    const [text, color] = p.stunned
      ? ['It saw you!', '#ff4d5e']
      : { sleep: ['It sleeps', '#5fbf6a'], stir: ['Hm?', '#ffb52e'], look: ['Stand still!', '#ff4d5e'] }[s.mood as string]!;
    return {
      objective: n ? 'Carry it out of the hall, or take one more' : 'Take something from the treasure',
      lines: [
        n
          ? 'Your tower: ' + n + (n > 1 ? ' things, ' : ' thing, ') + worth(n) + (n > 1 ? ' points' : ' point')
          : 'Each thing more is worth more than the one before',
      ],
      crosshair: false,
      draw: [
        { kind: 'box', x: 0, y: 22.5, w: 26, h: 5.2, color },
        { x: 0, y: 22.8, size: 3.4, text, color: '#ffffff' },
      ],
    };
  },

  // --- Bots ---
  bot(game, bot) {
    const s = game.state;
    const d = bot.data;
    const n = d.bag.length;
    if (s.mood === 'stir' && d.heard !== s.since) Object.assign(d, { heard: s.since, react: s.since + rand(0.2, 0.62) + (chance(0.12) ? 0.5 : 0) });
    const out = bot.pos[2] > HOME;
    // With a high tower a careful one goes slowly when it has slept for long.
    if (s.mood !== 'sleep' && game.time > d.react && !out && !(this.hidden(game, bot) && s.mood === 'look')) return bot.stop();
    const careful = n > 3 && s.mood === 'sleep' && game.time - s.since > 4.5;
    const home: Pos = [clamp(bot.pos[0], -5, 5), 0, HOME + 1.2];
    const late = game.timeLeft! < 7 + V.flat(bot, home) / 3.4;
    if (n >= d.dare || (n && late)) {
      if (out) d.dare = randInt(3, 6);
      return bot.goTo(home, { run: !careful });
    }
    const rich = bot.foes().find((o) => o.data.bag.length > 1 && bot.distance(o) < 3.2);
    if (rich && !bot.wait('snatch')) {
      if (bot.distance(rich) < 1.9) bot.press('primary', rich);
      return bot.goTo(rich, { run: true, near: 1.2 });
    }
    const t = bot.claim(game.find('loot'), (t) => 1 / (3 + bot.distance(t)));
    if (t) bot.useThing(t, { run: !careful });
  },
});
