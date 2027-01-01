// Long Worm: eat, grow, and don't bite yourself. It gets faster with every few apples.
const [W, H] = [17, 11];
const EVERY = 5;

defineGame({
  name: 'Long Worm',
  about: 'Eat apples and grow longer and faster. A wall costs a life, and so does biting a worm, also your own. The golden apple is gone in a moment.',
  story: `
    You are a worm of light in an old arcade machine, and always hungry.
    Aim: as many points as possible before all lives are gone. It is for one, or for two in the same field.

    1. The worm never stops, one only turns it. Each apple makes it longer and scores, and the next one lies somewhere else.
    2. After every few apples comes the next level: all worms are faster, and apples are worth more.
       With two players their apples count together for it.
    3. Each new level also brings a golden apple. It is worth more and doesn't make one longer, but it is soon gone.
    4. A wall costs a life, and so does biting a worm, also the own one. Then a short worm hatches at the side, and waits a moment.
       The level stays, so it is short again, but still fast.

    Tense: go for the golden apple past the own tail, or keep to the safe way? The own length takes the room away.
    The end: it has no goal and only gets harder, until nobody has a life left. Who is out first watches the other.
    With two, the most points win, so the one who lives longer has not won yet.
    Never: one of two that always gets the cell which both want. A worm that turns straight back into itself. An apple that is put onto a worm, or a worm onto an apple or another worm
    while there is a free row.
  `,
  realm: 'neon',
  rating: 'everyone',
  arcade: true,
  camera: 'top',
  players: { min: 1, max: 2, fill: 1 },
  use: [arcade({ size: [W, H], view: 'top', color: '#7dff6a' })],
  controls: [{ key: 'W A S D', label: 'Turn' }],
  tags: ['arcade', '2D', 'for one'],

  setup(game) {
    const s = game.state;
    s.eaten = 0;
    s.next = 0;
    s.apple = game.spawn({ shape: 'sphere', size: [0.8, 0.8, 0.8], color: '#ff4d5e', mat: 'glow', pos: [0, 0, 0], bob: 0.1 });
    s.gold = game.spawn({ shape: 'sphere', size: [0.9, 0.9, 0.9], color: '#ffd23f', mat: 'glow', pos: [0, 0, 0], bob: 0.2, hidden: true });
    game.players.forEach((p, i) => {
      p.hidden = p.ghost = p.frozen = true;
      p.teleport([0, 0, i]);
      Object.assign(p.data, { row: i ? 1 : -1, color: i ? '#ff8ad1' : '#7dff6a', body: [], cells: [] });
      this.hatch(game, p);
    });
    this.grow(game, s.apple);
  },

  /** Where a cell lies in the field. */
  at: ([x, y]: Point) => [x - (W - 1) / 2, 0.05, y - (H - 1) / 2],
  taken: (game: Game, [x, y]: Point) => game.players.some((p) => p.data.cells?.some((c) => c[0] === x && c[1] === y)),

  /** At its side of the field, in the nearest row where nothing is in the way. */
  hatch(game: Game, p: Player) {
    const s = game.state;
    const d = p.data;
    d.cells = [];
    for (const t of d.body) t.remove();
    const home = (H - 1) / 2 + d.row * 2;
    const food = [s.cell, s.gold.hidden ? null : s.goldCell].map(String);
    const free = (y: number) => [2, 3, 4, 5, 6, 7, 8].every((x) => !this.taken(game, [x, y]) && !food.includes([x, y] + ''));
    const y = best(Array.from({ length: H }, (_, i) => i).filter(free), (i) => -Math.abs(i - home)) ?? home;
    d.cells = [4, 3, 2].map((x) => [x, y]);
    d.dir = d.want = [1, 0];
    d.grow = 0;
    d.wait = game.time + 1;
    d.body = d.cells.map((c, i) => this.part(game, d, c, !i));
  },
  part(game: Game, d, cell, head) {
    return game.spawn({ pos: this.at(cell), size: head ? [0.98, 0.9, 0.98] : [0.86, 0.6, 0.86], color: head ? '#ffffff' : d.color, mat: 'glow' });
  },

  /** Puts something to eat on a free cell. */
  grow(game: Game, apple) {
    let c;
    do c = [randInt(0, W - 1), randInt(0, H - 1)];
    while (this.taken(game, c) || (apple === game.state.apple ? game.state.goldCell : game.state.cell) + '' === c + '');
    if (apple === game.state.apple) game.state.cell = c;
    else game.state.goldCell = c;
    apple.pos = this.at(c);
    apple.hidden = false;
  },

  tick(game) {
    const s = game.state;
    for (const p of game.players) {
      const { x, z } = p.input;
      if (p.isBot || Math.max(Math.abs(x), Math.abs(z)) < 0.4) continue;
      const want = Math.abs(x) > Math.abs(z) ? [Math.sign(x), 0] : [0, Math.sign(z)];
      // Straight back into oneself is never what somebody wants.
      if (want[0] !== -p.data.dir[0] || want[1] !== -p.data.dir[1]) p.data.want = want;
    }
    if (game.time < s.next) return;
    s.next = game.time + Math.max(0.085, 0.2 - s.level * 0.014);
    if (!s.gold.hidden && game.time > s.goldEnd) s.gold.hidden = true;
    // By turns the other one is first, or the same one would always win the race for a cell.
    s.turn = !s.turn;
    for (const p of s.turn ? game.players : game.players.toReversed()) if (p.data.lives > 0 && game.time > p.data.wait) this.step(game, p);
  },

  step(game: Game, p: Player) {
    const s = game.state;
    const d = p.data;
    d.dir = d.want;
    const to = [d.cells[0][0] + d.dir[0], d.cells[0][1] + d.dir[1]];
    // The own tail moves away in time, unless the worm grows.
    const tail = d.grow ? null : d.cells.pop();
    if (to[0] < 0 || to[1] < 0 || to[0] >= W || to[1] >= H || this.taken(game, to)) {
      if (tail) d.cells.push(tail);
      for (const t of d.body) game.fx('sparks', t, { color: d.color });
      if (game.lose(p)) {
        for (const t of d.body) t.remove();
        Object.assign(d, { body: [], cells: [] });
      } else this.hatch(game, p);
      return;
    }
    d.cells.unshift(to);
    // The last part becomes the first one behind the head.
    const [head] = d.body;
    if (d.grow) {
      d.grow--;
      d.body.splice(1, 0, this.part(game, d, d.cells[1], false));
    } else {
      const t = d.body.pop();
      t.pos = this.at(d.cells[1]);
      d.body.splice(1, 0, t);
    }
    head.pos = this.at(to);
    if (to + '' === s.cell + '') this.eat(game, p);
    else if (!s.gold.hidden && to + '' === s.goldCell + '') {
      s.gold.hidden = true;
      p.score += 50 + s.level * 10;
      game.sound('powerup');
      game.fx('confetti', head);
    }
  },

  eat(game: Game, p: Player) {
    const s = game.state;
    p.score += 10 * s.level;
    p.data.grow += 2;
    game.synth([
      { from: 300 + s.level * 40, secs: 0.05, type: 'square', volume: 0.3 },
      { from: 450 + s.level * 40, secs: 0.07, at: 0.05, type: 'square', volume: 0.3 },
    ]);
    game.fx('sparks', s.apple, { color: '#ff4d5e' });
    this.grow(game, s.apple);
    if (++s.eaten % EVERY) return;
    s.level++;
    s.goldEnd = game.time + 6;
    this.grow(game, s.gold);
  },

  bot(game, bot) {
    const d = bot.data;
    if (d.lives <= 0) return;
    const [x, y] = d.cells[0];
    const s = game.state;
    const to = (c) => Math.abs(c[0] - x) + Math.abs(c[1] - y);
    // The golden one is worth more, when there is time to get it.
    const goal = !s.gold.hidden && to(s.goldCell) < to(s.cell) + 8 ? s.goldCell : s.cell;
    const free = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ].filter(([a, b]) => {
      const c = [x + a, y + b];
      return !(a === -d.dir[0] && b === -d.dir[1]) && c[0] >= 0 && c[1] >= 0 && c[0] < W && c[1] < H && !this.taken(game, c);
    });
    if (free.length) d.want = best(free, (d) => -Math.hypot(x + d[0] - goal[0], y + d[1] - goal[1]));
  },
});
