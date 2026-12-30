// Copycat: walls with figures in them come over the water. Be in front of a figure, in its pose, or go for a swim.
const LANES = 6;
const LANE = 2.3;
const W = LANES * LANE;
const FAR = -46;
const END = 12;
/** pose, its name, and the parts of the figure: [at, size, turn] for a body that is 1.6 m tall. */
const BODY = [
  [[0, 1.27, 0], [0.62, 0.62, 0.36], 0, 'sphere'],
  [[0, 0.74, 0], [0.44, 0.5, 0.36], 0],
];
const LEGS = [
  [[-0.13, 0.26, 0], [0.18, 0.54, 0.36], 0],
  [[0.13, 0.26, 0], [0.18, 0.54, 0.36], 0],
];
const POSES: [Pose, string, any[]][] = [
  ['stand', 'Straight', [...BODY, ...LEGS, [[-0.3, 0.72, 0], [0.14, 0.5, 0.36], 0], [[0.3, 0.72, 0], [0.14, 0.5, 0.36], 0]]],
  ['tpose', 'Arms out', [...BODY, ...LEGS, [[0, 0.92, 0], [1.4, 0.16, 0.36], 0]]],
  ['star', 'Arms up', [...BODY, ...LEGS, [[-0.48, 1.12, 0], [0.16, 0.66, 0.36], 48], [[0.48, 1.12, 0], [0.16, 0.66, 0.36], -48]]],
  ['curl', 'Ball', [[[0, 0.5, 0], [0.86, 0.9, 0.36], 0, 'sphere']]],
];
const COLORS = ['#ff7a59', '#7a5cff', '#2fb8a6', '#ff5d8f', '#3f8cff', '#e0a100'];
const laneX = (i) => (i - (LANES - 1) / 2) * LANE;

defineGame({
  name: 'Copycat',
  about:
    'Walls come over the water, and each has a few figures cut into it. Stand in front of one and take its pose, then the wall goes right through you. Everybody else goes for a swim. Every wall is faster, has fewer figures, and some of them hide the figures before they arrive. A little shove is allowed.',
  story: `
    You stand on a wooden stage over the water, and walls come towards you, with a few figures cut into each.
    Aim: be in front of a figure, in its pose, when the wall arrives. Most points when the time is up win.

    1. One sees the wall from far away, looks for a figure and runs to its lane.
    2. There one takes the pose and holds it: straight, arms out, arms up, or a ball.
    3. Who fits goes right through and scores. From a few walls in a row on, each counts double.
    4. Who doesn't fit is thrown into the water, and the row is over.
    5. Each wall is faster, up to a limit, and there are fewer figures, so people have to share one or push for it.
    6. Later some walls hide their figures before they arrive. One has to remember them.

    Tense: go for the near figure where everybody is, or for the far one? A shove at the right moment costs somebody the wall.
    The end: the clock. Nobody is out: who falls into the water is back on the stage at once.
    In teams: the points count together, and one can't shove the own team.
    Never: a wall without any figure. A wall that hits somebody from behind who has just come back,
    or one that counts for them when it is almost there.
  `,
  realm: 'lagoon',
  costume: 'own',
  rating: 'everyone',
  music: 'bouncy',
  players: { min: 1, max: 8, fill: 6 },
  modes: ['alone', 'teams'],
  duration: 150,
  use: [shove({ button: 'primary', push: 7, up: 2, stun: 0, every: 2 }), bounds({ size: [W + 6, 60] })],
  settings: {
    speed: { type: 'number', label: 'Speed of the first wall', default: 7, min: 4, max: 14, step: 0.5 },
    memory: { type: 'boolean', label: 'Some walls hide their figures', default: true },
  },
  controls: [
    { key: 'Space', label: 'Arms up, while you hold it' },
    { key: 'Right click', label: 'Arms out, while you hold it' },
    { key: 'C', label: 'Ball, while you hold it' },
    { key: 'Click', label: 'Shove' },
  ],
  devices: { gamepad: 'good', phone: 'good' },
  tags: ['reaction', 'party'],

  setup(game) {
    game.killY = -4;
    game.state = { wall: null, count: 0 };
    for (const [pose, , parts] of POSES)
      game.model('figure-' + pose, {
        size: [1.5, 1.6, 0.4],
        parts: parts.map(([at, size, turn, shape]) => ({ shape: shape ?? 'box', at, size, turn: [0, 0, turn], color: 'A', mat: 'glow' })),
      });
    // A wooden stage with a lane for each figure.
    game.block([0, -0.6, 0], [W + 0.6, 0.6, 7], '#c98a5a', { pattern: 'planks' });
    for (let i = 0; i < LANES; i++) game.spawn({ pos: [laneX(i), 0, 0], size: [LANE - 0.25, 0.03, 6.6], color: i % 2 ? '#ffe3b0' : '#fff3e0', tag: 'lane' });
    for (const x of [-W / 2, W / 2]) for (const z of [-3, 3]) game.spawn({ shape: 'cyl', pos: [x, -4, z], size: [0.6, 4.1, 0.6], color: '#8a5a3c' });
    // The rails on which the walls come.
    for (const x of [-W / 2 - 1.2, W / 2 + 1.2]) {
      game.spawn({ pos: [x, -1, (FAR + END) / 2], size: [0.35, 0.3, END - FAR + 4], color: '#5b6b8c', mat: 'metal' });
      for (let z = FAR; z <= END; z += 8) game.spawn({ shape: 'cyl', pos: [x, -5, z], size: [0.35, 4.2, 0.35], color: '#46536e' });
      game.spawn({ model: 'streetlamp', pos: [x * 1.12, 0, 0], light: { color: '#ffd9a0', power: 5, range: 9 } });
    }
    game.block([0, -0.6, 4.4], [W + 0.6, 0.6, 0.35], '#c98a5a');
    game.spawnPoints = Array.from({ length: 8 }, (_, i) => [((i % LANES) - 2.5) * LANE, 0.1, i < LANES ? 0.8 : 2.4, 0]);
    for (const p of game.players) {
      p.jump = 0;
      Object.assign(p.data, { pose: 0, row: 0, passed: 0 });
    }
  },
  start(game) {
    this.wall(game);
  },

  wall(game: Game) {
    const s = game.state;
    if (!game.playing) return;
    const n = s.count++;
    const people = game.players.length;
    // At first there is a figure for everybody who wants one; later one has to share, or to be quick.
    const holes = clamp(Math.round(LANES - 1 - n * 0.35), Math.max(1, Math.ceil(people / 4)), LANES - 1);
    const speed = Math.min(20, game.settings.speed + n * 0.75);
    const blind = game.settings.memory && n >= 4 && n % 3 === 1;
    const color = COLORS[n % COLORS.length];
    const base = game.spawn({ pos: [0, 0, FAR], size: [W + 0.4, 0.05, 0.5], color });
    const add = (at, size, color, more?) => game.spawn({ pos: [at[0], at[1], FAR + at[2]], size, color, on: base, ...more });
    add([0, 2.6, 0], [W + 0.4, 0.7, 0.5], color, { pattern: 'stripes' });
    for (const x of [-W / 2 - 0.7, W / 2 + 0.7]) add([x, -0.9, 0], [1, 4.4, 0.7], '#fff3e0');
    const open = shuffle(Array.from({ length: LANES }, (_, i) => i)).slice(0, holes);
    // Not all the same: two next to each other are different whenever there are two.
    const poses = shuffle(POSES.map((_, i) => i));
    const wall = { base, speed, blind, z: FAR, open: {}, met: new Set(), figures: [] };
    for (let i = 0; i < LANES; i++) {
      const k = open.indexOf(i);
      add([laneX(i), 0, 0], [LANE - 0.06, 2.6, 0.32], color);
      if (k < 0) continue;
      const pose = (wall.open[i] = poses[k % poses.length]);
      wall.figures.push(add([laneX(i), 0.05, 0.12], [1.72, 1.84, 0.42], '#fffbe8', { model: 'figure-' + POSES[pose][0] }));
    }
    s.wall = wall;
    const secs = (END - FAR) / speed;
    base.moveTo([0, 0, END], secs);
    game.sound('whoosh', null, { volume: 0.4 });
    if (blind) {
      if (n === 4) game.banner('This one hides its figures', { sub: 'Look now, and remember', color: '#ffd23f', secs: 2 });
      game.after(Math.min(2, secs * 0.4), () => {
        for (const f of wall.figures) if (f.exists) f.hidden = true;
      });
    }
    game.after(secs, () => {
      game.fx('splash', [0, -1, END], { size: 3 });
      base.remove();
      this.wall(game);
    });
  },

  /** Does somebody fit through? Else the lane is closed, the pose is wrong, or they stand between two. */
  fits(wall, p: Player) {
    const i = Math.round(p.pos[0] / LANE + (LANES - 1) / 2);
    return wall.open[i] === p.data.pose && Math.abs(p.pos[0] - laneX(i)) < 0.75;
  },
  tick(game) {
    const { wall } = game.state;
    for (const p of game.alive) {
      if (p.isBot) continue;
      const { crouch, jump, secondary } = p.input;
      const pose = crouch ? 3 : jump ? 2 : secondary ? 1 : 0;
      if (pose === p.data.pose) continue;
      this.strike(p, pose);
      p.sound('pop', { volume: 0.5 });
    }
    if (!wall?.base.exists) return;
    const z = wall.base.pos[2];
    for (const p of game.alive) {
      if (wall.met.has(p) || p.pos[2] - 0.25 > z || p.pos[1] < -0.4) continue;
      wall.met.add(p);
      const d = p.data;
      // Who has just come back from the water is not hit from behind.
      if (z - p.pos[2] > 1.2) continue;
      if (this.fits(wall, p)) {
        d.row++;
        d.passed++;
        const gain = d.row >= 3 ? 2 : 1;
        p.gain(gain, d.row >= 3 ? '(' + d.row + ' in a row)' : '');
        p.sound('ding');
        game.fx('sparks', p, { color: '#ffd23f' });
      } else {
        d.row = 0;
        p.push([rand(-2, 2), 6, 13]);
        p.stun(1.2);
        game.fx('dust', p, { sound: 'punch' });
      }
    }
  },
  onFall(game, { player: p }) {
    game.fx('splash', V.at(p, -1), { size: 1.6, sound: 'splash' });
    p.data.row = 0;
    p.revive([laneX(randInt(0, LANES - 1)), 0.1, 2]);
    this.strike(p, p.data.pose);
    // One needs a moment before the next one counts.
    const { wall } = game.state;
    if (wall?.base.exists && -wall.base.pos[2] / wall.speed < 1.5) wall.met.add(p);
  },
  strike(p: Player, i) {
    p.data.pose = i;
    p.pose = POSES[i][0];
  },
  hud: (game, p) => ({
    objective: 'Stand in front of a figure, in its pose',
    crosshair: false,
    lines: ['Walls passed: ' + (p.data.passed ?? 0), ...(p.data.row > 2 ? [p.data.row + ' in a row: double points'] : [])],
    keys: [
      { key: 'Space', label: 'Arms up' },
      { key: 'Right click', label: 'Arms out' },
      { key: 'C', label: 'Ball' },
    ],
  }),

  bot(game, bot) {
    const d = bot.data;
    const { wall } = game.state;
    if (!wall?.base.exists || wall.met.has(bot)) return bot.goTo([bot.pos[0], 0, 0.8], { near: 0.6 });
    if (d.wall !== wall) {
      // It takes a moment to see where to go, and now and then it remembers the wrong pose.
      const lanes = Object.keys(wall.open).map(Number);
      const cost = (i) => Math.abs(laneX(i) - bot.pos[0]) + 3 * game.bots.filter((b) => b.data.wall === wall && b.data.lane === i).length + rand(2);
      const costs = new Map(lanes.map((i) => [i, cost(i)]));
      const lane = best(lanes, (i) => -costs.get(i));
      const wrong = chance(0.08 + (wall.blind ? 0.12 : 0) + wall.speed * 0.008);
      Object.assign(d, { wall, lane, want: wrong ? randInt(0, POSES.length - 1) : wall.open[lane], at: game.time + rand(0.4, 1.6) });
    }
    if (game.time < d.at) return;
    bot.goTo([laneX(d.lane), 0, 0.2 + (bot.id % 3) * 0.9], { run: true, near: 0.25 });
    if (d.pose !== d.want && game.time > d.at + 0.5) this.strike(bot, d.want);
  },
});
