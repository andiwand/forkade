// Brick Brunch: carry a tray, bounce the egg, and clear the shelf. Two eggs are better than one.
const [W, H] = [16, 12];
const COLUMNS = 8;
/** Half of the tray, and a little more: the picture is a moment behind. */
const REACH = 1.75;
const COLORS = ['#ff5d8f', '#ff9f43', '#ffe14d', '#7dff6a', '#00e5ff'];

defineGame({
  name: 'Brick Brunch',
  about: 'Keep the egg in the air with your tray and break all the bricks. The edge of the tray sends it off at an angle. Shining bricks drop another egg.',
  story: `
    You carry a tray on your head, in an old arcade machine, and an egg flies around.
    Aim: break all the bricks on the shelf with the egg, shelf after shelf, for as many points as possible.

    1. The egg comes down, and one runs under it. The middle of the tray sends it straight up, the edge off to the side.
    2. Each brick that it hits breaks and gives points, the upper ones more.
    3. A shining brick lets another egg out. More eggs break more, but one can't be everywhere.
    4. The egg gets a little faster with each hit of the tray, until the shelf is empty. That gives extra points, and the next one comes.
    5. Each new level begins a little faster than the one before, up to a limit. The shelves get more rows, and then they have holes.

    Tense: which egg do I save? And catch it with the edge, to get at the last brick, or safely in the middle?
    The end: when the last egg is on the floor, it costs a life. Without lives the game is over, there is no clock.
    For two: they share the shelf and the eggs, and lose their lives together. A brick counts for whose tray had the egg last.
    An egg that nobody has touched yet belongs to who broke its brick, or to each in turn. Who has more points wins.
    Never: a life lost while another egg is still in the air. An egg that only flies from side to side.
  `,
  realm: 'neon',
  rating: 'everyone',
  arcade: true,
  camera: 'side',
  players: { min: 1, max: 2, fill: 1 },
  use: [arcade({ size: [W, H], color: '#ff9f43' })],
  controls: [{ key: 'A D', label: 'Run under the egg' }],
  tags: ['arcade', '2D', 'for one'],

  setup(game) {
    game.world({ move: { speed: 9, sprint: 9, jump: 0, grip: 2 } });
    Object.assign(game.state, { bricks: [], eggs: [] });
    for (const p of game.players) {
      p.data.tray = game.spawn({ shape: 'cyl', size: [2.8, 0.25, 2.8], color: '#dfe6ff', pos: [0, 1.75, 0] });
      p.data.tray.attach(p, [0, 1.75, 0]);
    }
    this.shelf(game);
  },
  start(game) {
    this.lay(game);
  },

  shelf(game: Game) {
    const s = game.state;
    const w = W / COLUMNS;
    for (let y = 0; y < Math.min(6, 3 + s.level); y++)
      for (let x = 0; x < COLUMNS; x++) {
        // Later shelves have holes, and no two are the same.
        if (s.level > 1 && chance(0.18)) continue;
        const extra = chance(0.09);
        const pos = [(x + 0.5) * w - W / 2, H - 2.2 - y * 0.75, 0];
        const color = extra ? '#c9952e' : COLORS[y % COLORS.length];
        s.bricks.push(
          game.spawn({ pos, size: [w - 0.12, 0.62, 1], color, mat: extra ? 'glow' : 'matte', data: { extra, points: 10 + (5 - Math.min(5, y)) * 5 } }),
        );
      }
  },

  /** An egg out of a brick belongs to who broke it, the first one of a shelf to each in turn, until a tray has it. */
  lay(game: Game, from?, by?) {
    const s = game.state;
    const up = game.players.filter((p) => p.data.lives > 0);
    const a = rand(-0.5, 0.5);
    const egg = game.spawn({ shape: 'sphere', pos: from ?? [0, 4, 0], size: [0.55, 0.65, 0.55], color: '#fff6e0', mat: 'glow' });
    egg.data = { at: from ?? [0, 4, 0], dir: [Math.sin(a), Math.cos(a)], by: by ?? up[(s.laid = (s.laid ?? -1) + 1) % up.length] };
    s.eggs.push(egg);
  },

  tick(game, dt) {
    const s = game.state;
    const speed = Math.min(13, 7 + s.level * 0.7 + (s.hits ?? 0) * 0.02);
    for (const egg of [...s.eggs]) {
      for (let i = 0; i < 4 && egg.exists; i++) this.fly(game, egg, (speed * dt) / 4);
      if (egg.exists) egg.moveTo([...egg.data.at], dt);
    }
  },

  fly(game: Game, egg, way) {
    const s = game.state;
    const e = egg.data;
    const [x, y] = [e.at[0] + e.dir[0] * way, e.at[1] + e.dir[1] * way];
    const old = e.at;
    e.at = [x, y, 0];
    if (Math.abs(x) > W / 2 - 0.3) e.dir[0] = -Math.sign(x) * Math.abs(e.dir[0]);
    if (y > H - 0.3) e.dir[1] = -Math.abs(e.dir[1]);
    if (e.dir[1] < 0 && y < 2.2 && old[1] >= 1.6) {
      const p = game.players
        .filter((q) => q.data.lives > 0 && Math.abs(q.pos[0] - x) < REACH)
        .sort((a, b) => Math.abs(a.pos[0] - x) - Math.abs(b.pos[0] - x))[0];
      if (p) {
        // The middle sends it up, the edge to the side.
        const a = clamp((x - p.pos[0]) / 1.5, -1, 1) * 1.05 + rand(-0.06, 0.06);
        e.dir = [Math.sin(a), Math.cos(a)];
        e.by = p;
        s.hits = (s.hits ?? 0) + 1;
        game.synth([{ from: 330, to: 440, secs: 0.06, type: 'square', volume: 0.25 }]);
      }
    }
    if (y < 0.3) return this.drop(game, egg);
    const b = s.bricks.find((q) => Math.abs(q.pos[0] - x) < q.size[0] / 2 + 0.25 && y > q.pos[1] - 0.28 && y < q.pos[1] + q.size[1] + 0.28);
    if (!b) return;
    // From the side when it was beside the brick before.
    if (Math.abs(old[0] - b.pos[0]) >= b.size[0] / 2 + 0.25) e.dir[0] = Math.sign(x - b.pos[0]) * Math.abs(e.dir[0]);
    else e.dir[1] = Math.sign(y - b.pos[1] - 0.31) * Math.abs(e.dir[1]);
    this.smash(game, b, e.by);
  },

  smash(game: Game, b, by) {
    const s = game.state;
    s.bricks.splice(s.bricks.indexOf(b), 1);
    if (by) by.score += b.data.points;
    game.fx('sparks', b, { color: b.color });
    game.synth([{ from: 520 + b.data.points * 8, to: 260, secs: 0.09, type: 'square', volume: 0.3 }]);
    if (b.data.extra) this.lay(game, b.pos, by);
    b.remove();
    if (s.bricks.length) return;
    s.hits = 0;
    for (const e of s.eggs) e.remove();
    s.eggs = [];
    game.nextLevel({ points: 100 });
  },
  onLevel(game) {
    this.shelf(game);
    this.lay(game);
  },

  drop(game: Game, egg) {
    const s = game.state;
    game.fx('splash', egg, { color: '#ffe14d' });
    game.sound('squish');
    egg.remove();
    s.eggs = s.eggs.filter((e) => e !== egg);
    if (s.eggs.length) return;
    // The last egg is on the floor: that is everybody's fault.
    if (!game.loseAll()) game.after(1.2, () => s.eggs.length || this.lay(game));
  },

  bot(game, bot) {
    const e = best(
      game.state.eggs.filter((q) => q.data.dir[1] < 0),
      (q) => -q.pos[1],
    );
    if (!e) return;
    const { at, dir } = e.data;
    // Where it comes down, with a mistake now and then.
    let x = at[0] + (dir[0] / -dir[1]) * (at[1] - 2) + (bot.data.off ??= rand(-1, 1));
    if (chance(0.03)) bot.data.off = rand(-2.6, 2.6);
    if (Math.abs(x) > W / 2) x = Math.sign(x) * W - x;
    bot.goTo([clamp(x, -W / 2 + 1, W / 2 - 1), 0, 0], { near: 0.3 });
  },
});
