// Saucer Season: they come down row by row, and faster the fewer there are. Aim ahead.
const { ball } = PART;

const [W, H] = [17, 12];
const [COLUMNS, ROWS] = [7, 4];
const COLORS = ['#ff5d8f', '#c77dff', '#00e5ff', '#7dff6a'];

defineGame({
  name: 'Saucer Season',
  about: 'Saucers full of slime come down row by row. Shoot them before they land, and dodge what they drop. The big one with the light is worth a lot.',
  story: `
    You stand at the bottom of an old arcade screen, and saucers full of slime come down in rows. One plays alone, or two side by side.
    Aim: as many points as possible before all lives are gone.

    1. The saucers fly from side to side together, and go down a step at each edge. The higher rows are worth more.
    2. The fewer are left, the faster they are. The last one is the hardest to hit, and gives extra points.
    3. They drop slime. One runs out of its way, or jumps over it at the right moment.
    4. Now and then a big golden saucer flies past above all others, and is worth a lot.
    5. When all are gone, the next wave comes: lower, faster, and with more slime.

    Tense: a shot takes its time to get up there, so one aims ahead. Stay for that shot, or get out of the way of the slime?
    The end: if the saucers land, everybody loses a life, and the wave starts again from the top. Who has no life left is out,
    and the match goes on as long as the other one has some. Then the higher score wins.
    Never: two lives lost to slime at once: after a hit it does no harm for a moment. An end while somebody still has a life.
  `,
  realm: 'moon',
  rating: 'everyone',
  arcade: true,
  camera: 'side',
  players: { min: 1, max: 2, fill: 1 },
  use: [arcade({ size: [W, H], color: '#c77dff' })],
  controls: [
    { key: 'A D', label: 'Run' },
    { key: 'Click', label: 'Shoot up' },
    { key: 'Space', label: 'Jump over the slime' },
  ],
  tags: ['arcade', '2D', 'for one'],

  setup(game) {
    game.world({ move: { speed: 7.5, sprint: 7.5, jump: 8.8, gravity: 22, grip: 2 } });
    game.model('saucer', {
      size: [1.5, 0.8, 1.5],
      parts: [
        ball([0, 0.3, 0], [1.5, 0.4, 1.5], 'A', { mat: 'glow' }),
        ball([0, 0.48, 0], [0.8, 0.62, 0.8], '#d9fbff'),
        ball([0.13, 0.62, 0.36], [0.13, 0.17, 0.1], '#1a1030', { both: true }),
      ],
    });
    Object.assign(game.state, { fleet: [], shots: [], slime: [], big: null, bigNext: 14 });
    this.arrive(game);
  },

  arrive(game: Game) {
    const s = game.state;
    // All hang on one thing: only that one moves.
    s.lead = game.spawn({ shape: 'none', size: [0.1, 0.1, 0.1], pos: [0, 0, 0] });
    s.at = [0, 0];
    s.dir = 1;
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLUMNS; x++) {
        const home = [(x - (COLUMNS - 1) / 2) * 1.75, H - 1.7 - y * 1.05 - Math.min(2, s.level * 0.25), 0];
        s.fleet.push(game.spawn({ on: s.lead, model: 'saucer', pos: home, color: COLORS[y], solid: false, data: { home, points: 40 - y * 10 } }));
      }
  },
  where: (s, t) => [t.data.home[0] + s.at[0], t.data.home[1] + s.at[1]],

  tick(game, dt) {
    const s = game.state;
    this.march(game, dt);
    this.visit(game, dt);
    for (const list of [s.shots, s.slime])
      for (const t of [...list]) {
        t.data.y += t.data.v * dt;
        if (t.data.y > H - 0.3 || t.data.y < 0.05 || (list === s.shots ? this.struck(game, t) : this.slimed(game, t))) {
          list.splice(list.indexOf(t), 1);
          if (t.data.y < 0.1) game.fx('splash', t, { color: '#7dff6a', size: 0.6 });
          t.remove();
        } else t.moveTo([t.data.x, t.data.y, 0], dt);
      }
  },

  march(game: Game, dt: number) {
    const s = game.state;
    if (!s.fleet.length) return;
    const left = s.fleet.length / (COLUMNS * ROWS);
    const speed = 0.7 + s.level * 0.25 + (1 - left) * 2.6;
    s.at[0] += s.dir * speed * dt;
    const xs = s.fleet.map((t) => this.where(s, t)[0]);
    if (s.dir > 0 ? Math.max(...xs) > W / 2 - 0.9 : Math.min(...xs) < 0.9 - W / 2) {
      s.dir *= -1;
      s.at[1] -= 0.45;
      game.synth([{ from: 110, to: 80, secs: 0.12, type: 'square', volume: 0.3 }]);
    }
    s.lead.moveTo([s.at[0], s.at[1], 0], dt);
    if (chance(dt * (0.45 + s.level * 0.14))) this.spill(game, this.where(s, pick(s.fleet)));
    if (Math.min(...s.fleet.map((t) => this.where(s, t)[1])) > 1.7) return;
    // They have landed: everybody loses a life, and the next ones come from the top again.
    this.clear(game);
    if (game.loseAll()) return;
    game.banner('They have landed!', { secs: 1.5 });
    game.after(1.5, () => this.arrive(game));
  },
  clear(game: Game) {
    const s = game.state;
    for (const t of [...s.fleet, ...s.slime]) t.remove();
    s.lead.remove();
    s.fleet = [];
    s.slime = [];
  },
  spill(game: Game, [x, y]: Point) {
    game.state.slime.push(
      game.spawn({
        shape: 'sphere',
        pos: [x, y, 0],
        size: [0.34, 0.55, 0.34],
        color: '#7dff6a',
        mat: 'glow',
        data: { x, y, v: -4.4 - game.state.level * 0.25 },
      }),
    );
  },

  /** The big one flies past above all others. */
  visit(game: Game, dt: number) {
    const s = game.state;
    if (!s.big) {
      if (game.time < s.bigNext) return;
      const k = chance(0.5) ? 1 : -1;
      s.big = game.spawn({ model: 'saucer', size: [2.4, 1.1, 2.4], pos: [-k * (W / 2 - 1.3), H - 1.25, 0], color: '#ffd23f', solid: false, data: { k } });
      game.synth([{ from: 700, to: 900, secs: 0.5, type: 'triangle', volume: 0.3 }]);
      return;
    }
    const x = s.big.pos[0] + s.big.data.k * 3.6 * dt;
    s.big.moveTo([x, H - 1.25, 0], dt);
    if (Math.abs(x) > W / 2 - 1.2 && Math.sign(x) === s.big.data.k) this.bigGone(game);
  },
  bigGone(game: Game) {
    game.state.big.remove();
    game.state.big = null;
    game.state.bigNext = game.time + rand(14, 24);
  },

  struck(game: Game, shot) {
    const s = game.state;
    const { x, y, by } = shot.data;
    if (s.big && Math.abs(s.big.pos[0] - x) < 1.3 && y > H - 1.2) {
      by.score += 150;
      game.fx('confetti', s.big);
      game.sound('powerup');
      this.bigGone(game);
      return true;
    }
    const t = s.fleet.find((q) => {
      const [a, b] = this.where(s, q);
      return Math.abs(a - x) < 0.8 && y > b && y < b + 0.9;
    });
    if (!t) return false;
    by.score += t.data.points;
    s.fleet.splice(s.fleet.indexOf(t), 1);
    game.fx('explosion', t, { color: t.color, size: 0.5 });
    game.synth([{ from: 600, to: 120, secs: 0.14, type: 'square', volume: 0.35 }]);
    t.remove();
    if (s.fleet.length) return true;
    by.score += 100;
    s.lead.remove();
    game.nextLevel({ text: 'Wave ' + (s.level + 1), sub: '+100 for the last one' });
    return true;
  },
  onLevel(game) {
    this.arrive(game);
  },

  slimed(game: Game, t) {
    const { x, y } = t.data;
    const p = game.players.find(
      (q) => q.data.lives > 0 && !(q.data.safe > game.time) && Math.abs(q.pos[0] - x) < 0.5 && y > q.pos[1] - 0.1 && y < q.pos[1] + 1.5,
    );
    if (!p) return false;
    game.fx('splash', p, { color: '#7dff6a' });
    // A moment without harm, so that one bad place doesn't cost everything.
    p.data.safe = game.time + 2;
    p.glow = '#ffffff';
    game.after(2, () => (p.glow = null));
    game.lose(p);
    return true;
  },

  onAction(game, { player: p, action }) {
    if (action !== 'primary' || !(p.data.lives > 0) || !p.ready('shot', 0.38)) return;
    const [x, y] = [p.pos[0], p.pos[1] + 1.7];
    game.state.shots.push(game.spawn({ pos: [x, y, 0], size: [0.16, 0.7, 0.16], color: '#ffe14d', mat: 'glow', data: { x, y, v: 15, by: p } }));
    game.synth([{ from: 880, to: 440, secs: 0.08, type: 'square', volume: 0.22 }]);
  },

  bot(game, bot) {
    const s = game.state;
    const [x] = bot.pos;
    const danger = s.slime.find((t) => t.data.y < 5 && Math.abs(t.data.x - x) < 0.9);
    if (danger && chance(0.8)) return bot.goTo([clamp(x + (danger.data.x > x ? -2 : 2), 1 - W / 2, W / 2 - 1), 0, 0], { near: 0.2 });
    const t = s.fleet.map((q) => this.where(s, q)).sort((a, b) => a[1] - b[1] || Math.abs(a[0] - x) - Math.abs(b[0] - x))[0];
    if (!t) return;
    const ahead = t[0] + s.dir * 0.7;
    if (Math.abs(ahead - x) < 0.6) bot.press('primary');
    else bot.goTo([clamp(ahead, 1 - W / 2, W / 2 - 1), 0, 0], { near: 0.3 });
  },
});
