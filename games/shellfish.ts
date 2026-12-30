// Shellfish: divers fetch pearls out of clams. There is air only under the diving bell, and the bell moves on. The more one
// carries, the slower one gets, and without air all of it is gone.
const { ball, cone, cyl, ring, rock } = PART;
const AIR = 30; // seconds
const FILL = 14; // seconds of air for each second under the bell
const UNDER = 3.4; // metres around the bell with air
const LOW = 3.6; // how high it hangs
const REEF = 29;
const STOPS = V.ring(16, 7, 0);
const [REST, FAST] = [7, 2.8];
const MOST = 9; // pearls
// What is in the clams. The best ones are far out.
const PEARLS = {
  white: { color: '#fff4f8', worth: 1, load: 1, size: 0.3, clam: 1.1, shut: 3, shell: '#ff9d8a', from: 5, to: 21 },
  pink: { color: '#ff7fc4', worth: 3, load: 2, size: 0.42, clam: 1.6, shut: 6, shell: '#b98cff', from: 15, to: 27 },
  gold: { color: '#ffc93c', worth: 7, load: 4, size: 0.6, clam: 2.5, shut: 12, shell: '#3fb8c9', from: 23, to: 27.5 },
};
type Kind = keyof typeof PEARLS;

defineGame({
  name: 'Shellfish',
  about:
    'Fetch pearls from the floor of the sea. Clams open and shut, the more you carry the slower you get, and there is air only under the diving bell. It does not wait for you!',
  story: `
    You are divers on the floor of the sea, and the only air is under a diving bell that does not stay where it is.
    Aim: most points, for pearls that are brought to the bell. A pearl counts only when it is there.

    1. Clams open and shut. While one is open, somebody can take the pearl out of it. It trembles before it shuts.
    2. The best pearls are far out, in large clams that stay shut for longer, and they are heavy.
    3. The more one carries, the slower one is. Everybody sees the pearls on the back of the others.
    4. The bell rests for a moment, then a horn sounds, and it moves on. A ring on the floor shows where it goes next.
    5. A bump makes somebody drop a pearl, and anybody can take it.

    Tense: one more pearl, or back while there is air? And where will the bell be when I get there?
    The end: the time is up, with a warning before. What is not at the bell then is worth nothing.
    Nobody is out: who has no air left loses all they carry, which lies there for a while for everybody, and a bubble brings them
    back to the bell.
    In teams everybody dives for the points of the team, and a bump does nothing to friends.
    Never: a bell that leaves without a sign, or goes somewhere else than the ring. A clam that shuts without trembling first.
  `,
  realm: 'reef',
  rating: 'everyone',
  players: { min: 1, max: 8, fill: 6 },
  modes: ['alone', 'teams'],
  duration: 165,
  use: [bounds({ radius: REEF }), shove({ button: 'primary', every: 2.5, push: 7, stun: 0.5 })],
  controls: [
    { key: 'E', label: 'Take a pearl' },
    { key: 'Click', label: 'Bump: a pearl falls out' },
    { key: 'Space', label: 'Jump high' },
  ],
  tags: ['party', 'greed', 'under water'],

  start(game) {
    game.finale(25, { text: 'The dive is over soon', sub: 'Only what you bring back counts' });
  },
  setup(game) {
    const n = game.players.length;
    const s = (game.state = { clams: [], fish: [], at: 0, next: 3, until: REST + 3 } as any);
    this.models(game);
    const stop = STOPS[0]!;
    s.air = game.spawn({ shape: 'cyl', pos: V.at(stop, 0.03), size: [UNDER * 2, 0.05, UNDER * 2], color: '#bff6ff', mat: 'glass' });
    s.goal = game.spawn({ shape: 'ring', pos: V.at(STOPS[s.next]!, 0.06), size: [UNDER * 2, 0.12, UNDER * 2], color: '#ffd23f', mat: 'glow' });
    s.bell = game.spawn({ model: 'bell', pos: V.at(stop, LOW), light: { color: '#ffe9a8', power: 14, range: 11 }, color: '#e8a33d' });
    game.spawnPoints = V.ring(1.9, Math.max(n, 3), 0).map((p) => V.add(stop, p));
    this.reef(game);
    const count = { white: 7 + n, pink: 4 + Math.ceil(n * 0.7), gold: 2 + Math.floor(n / 3) };
    for (const kind of Object.keys(PEARLS) as Kind[]) for (let i = 0; i < count[kind]; i++) this.clam(game, kind);
    const avoid = [...s.clams.map((c) => ({ at: c.pos, radius: 2 })), ...STOPS.map((at) => ({ at, radius: UNDER }))];
    for (const [model, count, color, color2] of [
      ['weed', 26],
      ['coral', 7, '#ff7f6b', '#ffd9a0'],
      ['coral', 7, '#ffb52e', '#fff3c4'],
      ['fan', 8, '#d86bff', '#8a3fb0'],
      ['fan', 7, '#ff5f8f', '#a8325c'],
      ['starfish', 12, '#ff8a4c'],
    ] as [ModelName, number, Color?, Color?][])
      game.scatter(model, count, { radius: REEF, gap: 1.5, solid: false, avoid, color, color2 });
    for (const p of game.players) Object.assign(p.data, { air: AIR, bag: [], dare: rand(4, 9), spare: rand(2.5, 7) });
  },
  models(game: Game) {
    game.models({
      bell: [
        [4.4, 3, 4.4],
        cyl([0, 0.02, 0], [4, 0.05, 4], '#ffeaa8', { mat: 'glow' }),
        ring([0, 0.1, 0], [4.4, 0.4, 4.4], 'A', { mat: 'metal' }),
        cyl([0, 0.5, 0], [4.05, 0.9, 4.05], 'A', { mat: 'metal' }),
        cyl([0, 1.05, 0], [4.15, 0.22, 4.15], '#b5742a', { mat: 'metal' }),
        ball([0, 1.3, 0], [4, 2.4, 4], 'A', { mat: 'metal' }),
        ...V.ring(2.02, 8, 0.6).map((p, i) =>
          ball(p, i % 2 ? [0.24, 0.24, 0.24] : [0.66, 0.66, 0.66], i % 2 ? '#fff1c4' : '#d8fbff', { mat: i % 2 ? 'metal' : 'glow' }),
        ),
        cyl([0, 2.5, 0], [0.7, 0.4, 0.7], '#7d5a35', { mat: 'metal' }),
        cyl([0, 16, 0], [0.13, 27, 0.13], '#5a4632'),
      ],
      // Both halves turn about the hinge behind.
      clam: [
        [1, 0.36, 1],
        ball([0, 0.1, -0.5], [1.1, 0.4, 1], 'A'),
        ball([0, 0.2, -0.5], [0.94, 0.28, 0.84], '#ffe3ea'),
        ball([0, 0.1, 0], [0.4, 0.3, 0.3], 'A'),
      ],
      lid: [
        [1, 0.4, 1],
        ball([0, 0.12, -0.5], [1.12, 0.46, 1.02], 'A'),
        ...[-0.32, 0, 0.32].map((x) => ball([x, 0.2, -0.5], [0.16, 0.38, 0.84], 'A')),
        ball([0, 0.02, -0.5], [0.92, 0.28, 0.84], '#ffd3e0'),
      ],
      fish: [
        [0.3, 0.45, 0.9],
        ball([0, 0.22, -0.08], [0.24, 0.42, 0.66], 'A'),
        cone([0, 0.22, 0.36], [0.1, 0.4, 0.4], 'B', { turn: [-90, 0, 0], limb: 'tail' }),
        ball([0.1, 0.28, -0.26], [0.07, 0.09, 0.09], '#1a1030', { both: true, limb: 'eye' }),
        ball([0, 0.22, 0], [0.255, 0.4, 0.13], 'B'),
      ],
      weed: [
        [0.7, 1.7, 0.7],
        ...[0, 1, 2, 3].map((i) => {
          const h = 1 + ((i * 7) % 4) * 0.22;
          return ball([[-0.2, 0.18, 0, 0.1][i]!, h / 2, [0.1, 0.14, -0.2, 0][i]!], [0.17, h, 0.1], i % 2 ? '#2f9e6b' : '#4fc07f', {
            turn: [i * 5 - 8, i * 50, 8 - i * 6],
          });
        }),
      ],
      coral: [
        [1.3, 1.3, 1.3],
        ...[0, 1, 2, 3, 4].map((i) => {
          const at = V.dir(i * 72);
          return cyl([at[0] * 0.3, 0.45, at[2] * 0.3], [0.2, 0.95, 0.2], 'A', { turn: [at[2] * 28, 0, -at[0] * 28] });
        }),
        ...[0, 1, 2, 3, 4].map((i) => ball(V.add(V.scale(V.dir(i * 72), 0.53), [0, 0.93, 0]), [0.32, 0.32, 0.32], 'B')),
        cyl([0, 0.55, 0], [0.24, 1.1, 0.24], 'A'),
        ball([0, 1.12, 0], [0.38, 0.38, 0.38], 'B'),
      ],
      fan: [
        [1.6, 1.5, 0.3],
        cyl([0, 0.25, 0], [0.16, 0.5, 0.16], 'B'),
        ...[-50, -25, 0, 25, 50].map((a) =>
          ball([-Math.sin((a * Math.PI) / 180) * 0.62, 0.35 + Math.cos((a * Math.PI) / 180) * 0.6, 0], [0.4, 1.15, 0.14], 'A', { turn: [0, 0, a] }),
        ),
      ],
      starfish: [
        [0.7, 0.14, 0.7],
        ball([0, 0.05, 0], [0.3, 0.16, 0.3], 'A'),
        ...[0, 1, 2, 3, 4].map((i) => ball(V.add(V.scale(V.dir(i * 72), 0.2), [0, 0.04, 0]), [0.15, 0.11, 0.38], 'A', { turn: [0, i * 72, 0] })),
      ],
      reefrock: [
        [6, 7, 6],
        rock([0, 2, 0], [6, 5.6, 6], 'A'),
        rock([0.4, 4.6, 0.2], [4.2, 4, 4.4], 'B', { turn: [0, 60, 0] }),
        rock([-1.9, 0.9, 1.7], [3, 2.6, 3], 'B'),
      ],
    });
  },
  reef(game: Game) {
    const s = game.state;
    game.world({ ground: { color: '#dcc48e', pattern: 'none' }, follow: 1.15 });
    for (const [i, at] of V.ring(REEF + 5, 20, 0).entries()) {
      const w = rand(8, 12);
      game.spawn({
        model: 'reefrock',
        pos: V.go(at, rand(360), rand(1.5)),
        size: [w, rand(6, 13), w],
        turn: rand(360),
        color: i % 2 ? '#5b7f9c' : '#6a6fa8',
        color2: pick(['#ff8f7a', '#c78bff', '#4fb8a8']),
        solid: false,
      });
    }
    for (let i = 0; i < 26; i++) {
      const w = rand(3, 9);
      const pos = V.at(V.circle(rand(REEF), rand(1), 1), -0.02 + 0.001 * i);
      game.spawn({ shape: 'cyl', pos, size: [w, 0.02, w * rand(0.5, 0.9)], turn: rand(360), color: i % 2 ? '#d3b97f' : '#e6d3a0', solid: false });
    }
    // Low enough for the bell to pass over them, and not where it rests.
    s.rocks = game.scatter('rock', 13, {
      radius: 26,
      inner: 4,
      gap: 5.5,
      color: '#7d93a8',
      size: [2.4, 1.5, 2.2],
      avoid: STOPS.map((at) => ({ at, radius: UNDER + 1.8 })),
    });
    const colors = [
      ['#ffb52e', '#ffffff'],
      ['#ff6f91', '#ffe66d'],
      ['#7a5cff', '#8ff0ff'],
    ];
    for (let i = 0; i < 12; i++) {
      const [color, color2] = colors[i % 3]!;
      s.fish.push({
        t: game.spawn({ model: 'fish', color, color2, solid: false, pos: [0, 4, 0], size: V.scale([0.3, 0.45, 0.9], 1.3) }),
        r: 9 + (i % 3) * 7 + rand(1.4),
        up: 2.9 + rand(1.6),
        a: (i % 3) * 130 + Math.floor(i / 3) * 9,
      });
    }
  },

  // --- Clams and pearls ---
  clam(game: Game, kind: Kind) {
    const s = game.state;
    const { clam, shell, from, to } = PEARLS[kind];
    const pos = game.freePlace({ radius: to, inner: from, gap: 2.6, avoid: [...s.clams.map((c) => c.pos), ...STOPS.map((at) => ({ at, radius: 2.5 }))] });
    if (!pos) return;
    const turn = V.turn(pos, [0, 0, 0]) + rand(-50, 50);
    // pos is the hinge, and the pearl lies in front of it.
    const c: any = { pos, kind, turn, open: false, until: game.time + rand(1, 8), pearl: null, bed: V.add(V.go(pos, turn, clam * 0.5), [0, clam * 0.24, 0]) };
    const size: Pos = [clam, clam * 0.4, clam];
    game.spawn({ model: 'clam', pos, turn, size, color: shell, solid: false });
    c.lid = game.spawn({ model: 'lid', pos: V.add(pos, [0, clam * 0.2, 0]), turn, size, color: shell, solid: false });
    s.clams.push(c);
  },
  pearl: (game: Game, kind: Kind, pos: Pos, more: ThingOptions = {}) => {
    const { color, size } = PEARLS[kind];
    return game.spawn({
      shape: 'sphere',
      pos,
      size: [size, size, size],
      color,
      mat: 'metal',
      solid: false,
      use: 'Take the pearl',
      reach: 2,
      tag: 'pearl',
      data: { kind },
      ...more,
    });
  },
  /** Open for a while with a pearl in it, then shut for a while. It trembles before it shuts. */
  turnClam(game: Game, c) {
    c.open = !c.open;
    c.until = game.time + (c.open ? rand(5, 9) : rand(1, 2) * PEARLS[c.kind as Kind].shut);
    c.lid.tilt = [c.open ? 62 : 0, 0, 0];
    c.lid.shake = 0;
    if (c.open) {
      c.pearl = this.pearl(game, c.kind, c.bed, { data: { kind: c.kind, clam: c } });
      game.fx('dust', c.bed, { size: 0.5, color: '#ffffff' });
    } else {
      c.pearl?.remove();
      c.pearl = null;
      game.sound('step', c.pos);
    }
  },
  total: (p: Player, what: 'load' | 'worth'): number => p.data.bag.reduce((n: number, kind: Kind) => n + PEARLS[kind][what], 0),
  /** Everybody sees what one carries: the pearls are in a heap on the back. */
  weigh(game: Game, p: Player) {
    const d = p.data;
    p.speed = 1 / (1 + this.total(p, 'load') * 0.065);
    p.jump = 1 / (1 + this.total(p, 'load') * 0.03);
    for (const t of d.shown ?? []) t.remove();
    d.shown = d.bag.map((kind: Kind, i: number) => {
      const t = this.pearl(game, kind, p.pos, { use: null, tag: null });
      return t.attach(p, [((i % 3) - 1) * 0.3, 0.75 + Math.floor(i / 3) * 0.32, 0.42 + (i % 2) * 0.08], { turns: false });
    });
  },
  onUse(game, { player: p, thing }) {
    if (thing.tag !== 'pearl' || p.data.out) return;
    if (p.data.bag.length >= MOST) return p.tip('You can not carry more');
    const { kind, clam } = thing.data;
    if (clam) {
      clam.pearl = null;
      clam.until = game.time + 0.5;
    }
    thing.remove();
    p.data.bag.push(kind);
    this.weigh(game, p);
    game.sound('pop', p);
  },
  /** Some of it falls down, and lies there for everybody. */
  spill(game: Game, p: Player, count = MOST) {
    for (const kind of p.data.bag.splice(-count)) {
      const at = game.freePlace({ at: p, radius: 2.2, gap: 0.5, avoid: game.find('pearl') }) ?? p.pos;
      this.pearl(game, kind, [at[0], 0.1, at[2]]).remove(25);
    }
    this.weigh(game, p);
  },
  onShove(game, { player: p }) {
    if (!p.data.bag.length || p.data.out) return;
    this.spill(game, p, 1);
    game.sound('pop', p);
  },

  // --- Air ---
  tick(game, dt) {
    const s = game.state;
    for (const f of s.fish) {
      f.a += (dt * 98) / f.r;
      const to = V.circle(f.r, f.a / 360, 1, f.up + Math.sin(f.a / 12) * 0.3);
      f.t.moveTo(to, dt, V.turn(f.t.pos, to));
    }
    if (!game.playing) return;
    for (const c of s.clams) {
      if (game.time > c.until) this.turnClam(game, c);
      else if (c.open && !c.lid.shake && c.until - game.time < 1.2) c.lid.shake = 0.5;
    }
    this.sail(game, dt);
    for (const p of game.players) this.breathe(game, p, dt);
  },
  /** The bell rests, rises a little, and goes on to the ring. Then the ring shows the stop after that. */
  sail(game: Game, dt: number) {
    const s = game.state;
    const to = STOPS[s.next]!;
    const at = V.at(s.bell.pos);
    const left = V.flat(at, to);
    const going = game.time > s.until;
    if (going && !s.going) game.sound('horn', s.bell, { volume: 0.5 });
    s.going = going;
    if (going && left < 0.05) {
      s.at = s.next;
      s.next = pick(STOPS.map((_, i) => i).filter((i) => i !== s.at && V.flat(STOPS[i]!, to) > 10));
      s.until = game.time + REST;
      s.goal.moveTo(V.at(STOPS[s.next]!, 0.06), 0.6);
      return;
    }
    const pos = going ? V.add(at, V.scale(V.norm(V.sub(to, at)), Math.min(left, FAST * dt))) : at;
    const high = going && left > 1.5 ? LOW + 0.7 : LOW;
    s.bell.moveTo(V.at(pos, s.bell.pos[1] + clamp(high - s.bell.pos[1], -dt, dt)), dt);
    s.air.moveTo(V.at(pos, 0.03), dt);
  },
  breathe(game: Game, p: Player, dt: number) {
    const [s, d] = [game.state, p.data];
    if (d.out) return;
    if (V.flat(p.pos, s.bell.pos) < UNDER) {
      d.air = Math.min(AIR, d.air + FILL * dt);
      if (d.bag.length) this.bank(game, p);
      return;
    }
    const before = d.air;
    d.air -= dt;
    if (d.air < 8 && Math.ceil(before) !== Math.ceil(d.air)) p.sound('tick', { volume: 0.7 });
    if (d.air <= 0) this.faint(game, p);
  },
  bank(game: Game, p: Player) {
    const n = p.data.bag.length;
    p.gain(this.total(p, 'worth'), 'for ' + n + (n > 1 ? ' pearls' : ' pearl'));
    if (this.total(p, 'worth') > 11) game.feed(p.name + ' brings ' + n + ' pearls to the bell');
    p.data.bag = [];
    this.weigh(game, p);
    game.sound('ding', p);
    game.fx('sparks', V.add(p.pos, [0, 1.6, 0]), { color: '#ffd23f' });
  },
  /** Out of air: a big bubble brings them back to the bell, but not the pearls. */
  faint(game: Game, p: Player) {
    p.data.out = true;
    const lost = p.data.bag.length;
    this.spill(game, p);
    p.banner('Out of air!', { sub: lost ? 'Your pearls are still down there' : 'A bubble brings you back', color: '#ff6f91', secs: 2 });
    game.sound('splash', p);
    game
      .spawn({ shape: 'sphere', pos: p.pos, size: [2.3, 2.3, 2.3], color: '#d8fbff', mat: 'glass', solid: false })
      .attach(p, [0, -0.2, 0])
      .remove(2.2);
    p.stun(2.2);
    p.push([0, 7, 0]);
    game.after(2.2, () => {
      p.teleport(V.add(V.at(game.state.bell.pos), V.circle(1.6, p.id, 7)));
      Object.assign(p.data, { out: false, air: AIR });
    });
  },

  hud(game, p) {
    const s = game.state;
    const { air, bag } = p.data;
    const low = air < 9;
    p.point(low || bag.length > 2 ? s.bell : null, { up: 4, color: '#ffd23f' });
    return {
      objective: low ? 'Back to the bell for air!' : bag.length ? 'Bring them to the bell, or take one more' : 'Take pearls out of open clams',
      lines: [
        bag.length
          ? 'Your pearls: ' + this.total(p, 'worth') + (this.total(p, 'worth') > 1 ? ' points' : ' point')
          : 'The yellow ring shows where the bell goes next',
      ],
      bars: [{ label: 'Air', value: Math.max(0, air), max: AIR, color: low ? '#ff4d5e' : '#5bd8ff' }],
      crosshair: false,
      dark: clamp(0.55 - air / 11, 0, 0.55),
    };
  },

  // --- Bots ---
  /** The place where one meets the bell, and the seconds until one has air there. */
  home(game: Game, p: Player, from: Pos = p.pos) {
    const s = game.state;
    const pace = 5 * p.speed;
    const here = V.at(s.bell.pos);
    const way = Math.max(0, V.flat(from, here) - UNDER) / pace;
    if (!s.going && game.time + way < s.until) return { at: here, secs: way };
    // On its way: somewhere on the line to its next stop.
    const to = STOPS[s.next]!;
    const wait = Math.max(0, s.until - game.time);
    const long = V.flat(here, to);
    for (let secs = wait; ; secs += 0.5) {
      const at = V.lerp(here, to, Math.min(1, ((secs - wait) * FAST) / Math.max(long, 0.1)));
      if ((V.flat(from, at) - UNDER) / pace <= secs || secs > wait + 60) return { at, secs };
    }
  },
  bot(game, bot) {
    const [s, d] = [game.state, bot.data];
    if (d.out) return;
    const rich = bot.foes().find((o) => o.data.bag.length && bot.distance(o) < 2);
    if (rich && !bot.wait('shove') && chance(0.3)) bot.press('primary', rich);
    const under = V.flat(bot.pos, s.bell.pos) < UNDER;
    if (under && d.air < AIR - 1) return bot.goTo(s.bell, { run: true, near: 1.2 });
    const home = this.home(game, bot);
    const left = Math.min(d.air, game.timeLeft!);
    if (this.total(bot, 'load') >= d.dare || left < home.secs + d.spare) {
      if (!d.back) Object.assign(d, { back: true, dare: rand(4, 9), spare: rand(2.5, 7) });
      return bot.goTo(home.at, { run: true, near: 1.5 });
    }
    d.back = false;
    const list = [...game.find('pearl'), ...s.clams.filter((c) => !c.open)];
    const one = bot.claim(list, (o: any) => {
      const at = o.bed ?? o.pos;
      const go = Math.max(bot.distance(at) / (5 * bot.speed), o.bed ? o.until - game.time : 0);
      return go + this.home(game, bot, at).secs + d.spare > left ? 0.001 : PEARLS[(o.kind ?? o.data.kind) as Kind].worth / (go + 2.5);
    }) as any;
    if (one?.bed) bot.goTo(one.bed, { run: true, near: 1.4 });
    else if (one) bot.useThing(one, { run: true });
  },
});
