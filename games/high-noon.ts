// High Noon: vampires cross a sunny square from shadow to shadow. One of them steers the sun, and who burns may be next.
const HALF = 15; // the crypts begin here
const DEEP = 9;
const SECS = 150;
const NOON = 30; // the last seconds: short shadows, more points
const REIGN = 9; // seconds that somebody is the sun
const BURN = 40; // heat for each second in the sun, of 100
const COOL = 45;
const SPIN = 65; // degrees a second
const SHADE = '#574d75';
const SIDES = [
  { name: 'red', color: '#ff6b5e' },
  { name: 'green', color: '#4fc98a' },
];
/** What gives shade: model, half the width of its shadow, height, size. The shadow is as long as the height says. */
const KINDS: Record<string, any[]> = {
  tree: ['tree', 1.25, 3.7, [2.3, 3.7, 2.3]],
  stall: ['stall', 1.35, 2.6, [2.2, 2.6, 1.4]],
  statue: ['count', 0.85, 3.4, [1.4, 3.4, 1.4]],
  fountain: ['fountain', 1.7, 2, [3.2, 2, 3.2]],
};
const PLACES: [string, number, number, Color?][] = [
  ['fountain', 0, 0],
  ['stall', -9.6, -5.2, '#ff8a5c'],
  ['tree', -9.2, 4.4],
  ['statue', -5.2, -0.4],
  ['tree', -4, -7],
  ['stall', -3.2, 6.4, '#ffd23f'],
  ['statue', 3.8, 3.8],
  ['stall', 4.6, -6.2, '#5db7de'],
  ['tree', 8.4, -1],
  ['stall', 9.2, 6.2, '#ff8ad1'],
];

defineGame({
  name: 'High Noon',
  about:
    'You are a vampire: run from shadow to shadow, from one crypt to the other. But the shadows move, because one of you is the sun, and who burns may be the next one.',
  story: `
    You are vampires who want to cross a sunny square in front of a castle, from the crypts on one side to those on the other.
    Aim: most points when the time is up. Each crossing counts, there and back again.

    1. Run from shadow to shadow. In the sun one gets hotter, in the shade one cools down, and at the crypts it is always shady.
    2. The shadows turn, because one of you is the sun and steers the light. The sun scores for everybody who burns.
    3. Who is too hot goes up in smoke and flies back as a bat to the crypts where this crossing began. So it only costs time.
    4. After a short while somebody else is the sun: one of those who burnt, and of them who was the sun for the shortest time.
       If nobody burnt, it is the one with the most points.
    5. A parasol is a shade of one's own for a while, but one walks slower with it. A shove makes one lose it.
    6. At the end it is high noon: the shadows get short, and each crossing counts more.

    Tense: run now, or wait for a better shadow? Who shares a shadow may be shoved out of it.
    The end: the time is up, and the most points win. Nobody is ever out.
    With two players, or if the host wants it so, nobody is the sun, and the light turns by itself.
    Never: the same one as the sun twice in a row. A shove from a bat or from the sun.
  `,
  realm: 'castle',
  costume: 'own',
  camera: 'top',
  rating: 'everyone',
  players: { min: 2, max: 8, fill: 6 },
  duration: SECS,
  use: [bounds({ size: [2 * HALF + 7, 2 * DEEP + 3] }), shove({ button: 'primary', push: 8, up: 1.5, stun: 0, every: 2.5 })],
  settings: { steer: { type: 'boolean', label: 'A player is the sun (with 3 or more)', default: true } },
  controls: [
    { key: 'Click', label: 'Shove: out of the shade' },
    { key: 'Walk', label: 'Left and right turn the light when you are the sun' },
  ],
  tags: ['party', 'reaction'],

  setup(game) {
    this.models(game);
    game.world({ height: 17, ground: { color: '#a8a5a3', pattern: 'tiles' }, move: { speed: 3.4, sprint: 6.4 } });
    const s: any = (game.state = { az: rand(360), vel: 0, want: 0, el: 38, casters: [], sun: null, since: 0, ash: [], drawn: 0 });
    // The square is another one each time.
    const [kx, kz] = [pick([-1, 1]), pick([-1, 1])];
    for (const [kind, x, z, color] of PLACES) {
      const [model, r, h, size] = KINDS[kind];
      const pos = [x * kx, 0, z * kz];
      game.spawn({ model, pos, size, solid: true, turn: kind === 'stall' && z * kz > 0 ? 180 : 0, ...(color && { color }) });
      s.casters.push(this.caster(game, pos, r, h));
    }
    // It goes around the square, and its face looks up to the camera.
    s.ball = game.spawn({ model: 'sunny', pos: [0, 5, -13], turn: 180, tilt: [58, 0, 0], size: [4.4, 4.4, 1.5] });
    this.town(game);
    for (let i = 0; i < Math.max(1, Math.round(game.players.length / 3)); i++) this.parasol(game);
    game.spawnPoints = game.players.map((_, i) => [(i % 2 ? 1 : -1) * (HALF + 1.8), 0.1, ((i >> 1) - 1.5) * 4]);
    game.players.forEach((p, i) => {
      this.onDress(game, { player: p });
      Object.assign(p.data, { heat: 0, to: i % 2 ? -1 : 1, nerve: rand(60, 95), sun: 0 });
    });
    this.draw(game);
  },
  // The side where one starts is not the one where one has to go.
  spawnPoint: (game, p) => game.spawnPoints[game.players.indexOf(p)],
  onDress(game, { player }) {
    player.look = { ...player.look, back: 'cape' };
  },
  models(game: Game) {
    const part = (shape, at, size, color, more?) => ({ shape, at, size, color, ...more });
    game.model('sunny', {
      size: [6, 6, 2],
      parts: [
        part('sphere', [0, 3, 0], [4, 4, 2], '#ffc933', { mat: 'glow' }),
        ...V.ring(2.55, 12).map(([x, , z], i) => part('cone', [x, 3 + z, 0.2], [0.8, 1, 0.4], '#ff9f2e', { mat: 'glow', turn: [0, 0, i * -30 + 180] })),
        part('sphere', [0.7, 3.4, -0.92], [0.4, 0.62, 0.2], '#4a2b1a', { both: true }),
        part('sphere', [1.15, 2.7, -0.82], [0.6, 0.4, 0.2], '#ff8a5c', { mat: 'glow', both: true }),
        ...[-0.6, -0.45, -0.3, -0.15, 0, 0.15, 0.3, 0.45, 0.6].map((x) => part('sphere', [x, 2.2 + x * x * 0.9, -0.95], [0.24, 0.15, 0.16], '#4a2b1a')),
      ],
    });
    const [stone, dark] = ['#a49d90', '#847d74'];
    game.model('rampart', {
      size: [8, 4.4, 1.6],
      parts: [
        part('box', [0, 1.8, 0], [8, 3.6, 1.4], stone),
        part('box', [0, 3.6, 0], [8.1, 0.3, 1.8], dark),
        ...[-3.4, -1.7, 0, 1.7, 3.4].map((x) => part('box', [x, 4.05, 0.5], [0.95, 0.7, 0.5], stone)),
        ...[-3, 0, 3].map((x) => part('box', [x, 1.9, 0.68], [0.3, 1, 0.12], '#4a4350')),
      ],
    });
    game.model('keep', {
      size: [3.8, 8.4, 3.8],
      parts: [
        part('cyl', [0, 2.8, 0], [3.4, 5.6, 3.4], stone),
        part('cyl', [0, 5.6, 0], [3.8, 0.7, 3.8], dark),
        part('cone', [0, 7.2, 0], [4.2, 2.6, 4.2], 'A'),
        part('box', [0, 3.6, 1.66], [0.6, 1.1, 0.16], '#ffd98a', { mat: 'glow' }),
      ],
    });
    game.model('bat', {
      size: [1.8, 0.8, 0.6],
      parts: [
        part('sphere', [0, 0.4, 0], [0.6, 0.6, 0.55], '#4a3b66'),
        part('cone', [0.18, 0.74, 0], [0.2, 0.3, 0.12], '#4a3b66', { both: true }),
        part('sphere', [0.13, 0.46, -0.25], [0.14, 0.17, 0.08], '#ffffff', { both: true, limb: 'eye' }),
        part('sphere', [0.13, 0.45, -0.29], [0.06, 0.08, 0.04], '#1f1a2e', { both: true, limb: 'eye' }),
        part('sphere', [0.52, 0.48, 0.03], [0.66, 0.4, 0.07], '#6b5796', { turn: [0, 0, 18], both: true, limb: 'wing' }),
        part('sphere', [0.8, 0.42, 0.03], [0.4, 0.26, 0.06], '#6b5796', { turn: [0, 0, -24], both: true, limb: 'wing' }),
      ],
    });
    game.model('parasol', {
      size: [1.8, 2.3, 1.8],
      parts: [
        part('cyl', [0, 1.1, 0], [0.07, 2.2, 0.07], '#fff3e0'),
        part('cone', [0, 2, 0], [1.8, 0.5, 1.8], 'A'),
        part('cone', [0, 2.1, 0], [1, 0.36, 1], 'B'),
        part('sphere', [0, 2.27, 0], [0.12, 0.12, 0.12], '#ffd23f'),
      ],
    });
    // The statue of an old vampire.
    game.model('count', {
      size: [1.4, 3.4, 1.4],
      solid: 'cyl',
      parts: [
        part('cyl', [0, 0.15, 0], [1.4, 0.3, 1.4], '#b9a78c'),
        part('cyl', [0, 0.7, 0], [1.1, 0.9, 1.1], '#d6c6a8'),
        part('cone', [0, 1.95, 0.06], [1.1, 1.7, 0.9], '#cfc3ae'),
        part('sphere', [0, 2.78, 0], [0.62, 0.62, 0.58], '#e4d9c4'),
        part('cyl', [0, 3.08, 0], [0.74, 0.07, 0.74], '#b9a78c'),
        part('cyl', [0, 3.24, 0], [0.44, 0.32, 0.44], '#b9a78c'),
      ],
    });
    game.model('crypt', {
      size: [4, 4.6, 3],
      solid: 'box',
      parts: [
        part('box', [0, 0.15, 0], [4, 0.3, 3], '#4d4468'),
        part('box', [0, 1.5, 0.1], [3.4, 2.6, 2.6], '#8478a6'),
        part('cone', [0, 3.6, 0.1], [4.4, 1.7, 3.6], '#51466f'),
        part('sphere', [0, 4.45, 0.1], [0.3, 0.3, 0.3], 'A', { mat: 'glow' }),
        part('box', [0, 0.95, -1.22], [1.3, 1.4, 0.1], '#2a2340'),
        part('cyl', [0, 1.65, -1.22], [1.3, 0.1, 1.3], '#2a2340', { turn: [90, 0, 0] }),
        part('cyl', [1.6, 1.5, -1.25], [0.36, 2.6, 0.36], '#a89cc8', { both: true }),
        part('sphere', [1.15, 1.8, -1.2], [0.36, 0.6, 0.12], 'A', { mat: 'glow', both: true }),
      ],
    });
  },
  /** What stands around. Nothing of it may throw a shadow on the square. */
  town(game: Game) {
    [-1, 1].forEach((k, i) => {
      const { color } = SIDES[i];
      const x = k * (HALF + 2);
      game.spawn({ pos: [x, 0, 0], size: [4, 0.03, 2 * DEEP + 3], color: SHADE, mat: 'glow' });
      game.spawn({ pos: [k * HALF, 0, 0], size: [0.22, 0.05, 2 * DEEP + 3], color, mat: 'glow' });
      for (const z of [-7, 0, 7]) game.spawn({ model: 'crypt', pos: [k * (HALF + 5.4), 0, z], turn: k * 90, color });
      for (const z of [-3.5, 3.5]) game.spawn({ model: 'pine', pos: [k * (HALF + 5), 0, z], size: [1.6, 3.4, 1.6] });
    });
    // The castle behind the yard.
    [-16, -8, 0, 8, 16].forEach((x, i) => {
      game.spawn({ model: 'rampart', pos: [x, 0, -DEEP - 6.5] });
      if (i % 2 === 0) game.spawn({ model: 'keep', pos: [x, 0, -DEEP - 7], color: SIDES[x < 0 ? 0 : 1].color });
    });
    game.scatter(['tree', 'tree', 'pine', 'bush'], 16, { radius: 46, inner: 28, gap: 5 });
    for (const k of [-1, 1])
      for (let i = 0; i < 8; i++) {
        const [x, z] = [i * 4 - 14, k * (DEEP + 2.4)];
        if (i % 2 === 0) game.spawn({ model: 'bench', pos: [x, 0, z], turn: k > 0 ? 0 : 180, solid: false });
        else game.spawn({ model: 'bush', pos: [x, 0, z], solid: false });
        game.spawn({ model: 'flower', pos: [x + 2, 0, z], color: pick(['#ff5d8f', '#ffd23f', '#ffffff']) });
      }
  },
  // --- Shadows ---
  /** Something with a shadow: a circle that is drawn out from its foot, away from the sun. */
  caster: (game: Game, pos, r, h) => ({
    pos,
    r,
    h,
    long: 0,
    foot: game.spawn({ shape: 'cyl', pos: V.at(pos), size: [2 * r, 0.03, 2 * r], color: SHADE, mat: 'glow' }),
    parts: [],
  }),
  /** Is a place in the sun? az: another direction of the light than now. */
  lit(game: Game, pos, az = game.state.az) {
    if (Math.abs(pos[0]) > HALF) return false;
    const [dx, , dz] = V.dir(az);
    return !game.state.casters.some((c) => {
      const x = pos[0] - c.pos[0];
      const z = pos[2] - c.pos[2];
      const on = clamp(x * dx + z * dz, 0, c.h / game.state.slope);
      return (x - dx * on) ** 2 + (z - dz * on) ** 2 < c.r ** 2;
    });
  },
  draw(game: Game) {
    const s = game.state;
    s.slope = Math.tan((s.el * Math.PI) / 180);
    s.drawn = game.time;
    const d = V.dir(s.az);
    for (const c of s.casters) {
      const long = c.h / s.slope;
      if (Math.abs(long - c.long) > 0.06) {
        c.long = long;
        for (const t of c.parts) t.remove();
        const [x, , z] = c.foot.pos;
        const part = (o, far) => game.spawn({ color: SHADE, mat: 'glow', on: c.foot, turn: c.foot.turn, pos: V.go([x, 0, z], c.foot.turn, far), ...o });
        c.parts = [part({ size: [2 * c.r, 0.03, long] }, long / 2), part({ shape: 'cyl', size: [2 * c.r, 0.03, 2 * c.r] }, long)];
      }
      c.foot.moveTo(V.at(c), 0.1, s.az);
    }
    s.ball.moveTo([-d[0] * 22.5, 3.5 + d[2] * 1.5, -d[2] * 13.4], 0.1);
    // The sun of the world stands steep: its own small shadows stay inside of ours.
    game.world({ sun: { dir: [-d[0] * 0.3, 1, -d[2] * 0.3] } });
  },

  // --- The sun ---
  start(game) {
    if (game.settings.steer && game.players.length > 2) this.crown(game, pick(game.players));
    else this.drift(game);
  },
  drift(game: Game) {
    game.state.want = pick([-1, 1]) * rand(7, 15);
    game.after(rand(7, 13), () => this.drift(game));
  },
  /** Is somebody no vampire now, but the sun or a bat? */
  away(p: Player, yes) {
    Object.assign(p, { hidden: yes, ghost: yes, nameHidden: yes, frozen: false, glow: null, speed: yes ? 1.25 : 1 });
    p.data.heat = 0;
    p.data.bat?.remove();
    p.data.bat = null;
  },
  /** To the crypt from which one came. */
  home(p: Player) {
    this.away(p, false);
    p.camera(null);
    p.teleport([-p.data.to * (HALF + 1.8), 0.1, rand(-7, 7)], p.data.to * -90);
  },
  crown(game: Game, p: Player) {
    const s = game.state;
    if (s.sun) this.home(s.sun);
    Object.assign(s, { sun: p, since: game.time, want: 0, ash: [] });
    this.fold(game, p);
    this.away(p, true);
    p.frozen = true;
    p.teleport([0, 0.1, -DEEP - 1]);
    p.camera({ mode: 'top', at: [0, 31, 17.5], to: [0, 0, 0.3] });
    p.banner('You are the sun', { sub: 'Turn the light and burn somebody', color: '#ffd23f', secs: 2 });
    s.ball.label = p.name;
    game.sound('powerup', p);
    game.feed(p.name + ' is the sun now');
  },
  /** The next sun is one of those who burnt under this one, and had it least. When nobody has, it is the best of them. */
  next(game: Game) {
    const { sun, ash } = game.state;
    const list = ash.filter((p) => p !== sun).sort((a, b) => a.data.sun - b.data.sun);
    this.crown(game, list[0] ?? game.ranking().find((p) => p !== sun));
  },

  tick(game, dt) {
    const s = game.state;
    const left = game.timeLeft;
    if (left < NOON && !s.noon) {
      s.noon = true;
      game.banner('High noon', { sub: 'Short shadows, and 5 points for each crossing', color: '#ffd23f', secs: 2.5 });
      game.sound('bell');
      game.music({ tempo: 150, energy: 1 });
    }
    s.el = s.noon ? Math.min(58, s.el + 4 * dt) : 46 - (left / SECS) * 8;
    if (s.sun) {
      s.sun.data.sun += dt;
      // Right is clockwise, seen from above.
      if (!s.sun.isBot) s.want = -s.sun.input.x * SPIN;
      if (game.time - s.since > REIGN) this.next(game);
    }
    s.vel += clamp(s.want - s.vel, -160 * dt, 160 * dt);
    s.az += s.vel * dt;
    for (const p of game.players) if (p.data.shade) p.data.shade.cast.pos = p.pos;
    if (game.time - s.drawn > 0.09) this.draw(game);
    for (const p of game.players) {
      if (!p.hidden) this.warm(game, p, dt);
      else if (p.data.bat && (p.pos[0] * p.data.to < -HALF - 0.8 || game.time > p.data.until)) this.land(game, p);
    }
  },
  warm(game: Game, p: Player, dt: number) {
    const d = p.data;
    const lit = this.lit(game, p.pos);
    d.heat = clamp(d.heat + (lit ? BURN : -COOL) * dt, 0, 100);
    const glow = d.heat > 65 ? '#ff5d3d' : d.heat > 30 ? '#ffb454' : null;
    p.glow = glow;
    if (lit && d.heat > 35 && p.ready('sizzle', 0.6)) game.fx('smoke', V.add(p.pos, [0, 1.3, 0]), { size: 0.35, sound: 'tick', volume: 0.5 });
    if (d.shade && game.time > d.shade.until) this.fold(game, p);
    if (d.heat >= 100) return this.burn(game, p);
    if (p.pos[0] * d.to < HALF + 0.6) return;
    d.to = -d.to;
    p.gain(game.state.noon ? 5 : 2, 'for crossing');
    game.fx('confetti', p, { size: 0.6, sound: 'ding' });
  },
  /** Poof: a bat flies home. */
  burn(game: Game, p: Player) {
    const { sun, ash } = game.state;
    this.fold(game, p);
    this.away(p, true);
    game.fx('smoke', V.add(p.pos, [0, 0.8, 0]), { size: 1.3, sound: 'pop' });
    game.synth([{ from: 900, to: 300, secs: 0.35, type: 'triangle' }], p);
    p.banner('Poof!', { sub: 'Fly back to your crypt', color: '#c9b8ff', secs: 1.5 });
    if (sun) {
      sun.gain(1, 'for burning ' + p.name);
      ash.push(p);
    }
    p.data.bat = game.spawn({ model: 'bat', bob: 0.2 });
    p.data.bat.attach(p, [0, 1, 0]);
    p.data.until = game.time + 5;
  },

  land(game: Game, p: Player) {
    if (game.time > p.data.until) this.home(p);
    else this.away(p, false);
    game.fx('smoke', p, { size: 0.8, sound: 'pop' });
  },
  /** A bat can't shove. */
  onHit: (game, { by }) => !by.hidden,

  // --- Parasols ---
  /** It gives shade where it stands, and to whoever carries it. */
  parasol(game: Game) {
    const avoid = game.state.casters.map((c) => ({ at: c.pos, radius: c.r + 1 }));
    const pos = game.freePlace({ size: [2 * HALF - 6, 2 * DEEP - 3], gap: 2.5, avoid });
    if (!pos) return game.after(3, () => this.parasol(game));
    const cast = this.caster(game, pos, 0.95, 2.3);
    game.state.casters.push(cast);
    game.spawn({ model: 'parasol', pos, color: '#ff5d8f', color2: '#ffffff', touch: true, tag: 'parasol', data: cast });
  },
  onTouch(game, { player: p, thing }) {
    if (thing.tag !== 'parasol' || !thing.touch || p.data.shade || p.hidden) return false;
    thing.touch = false;
    thing.attach(p, [0.3, 0.3, 0]);
    p.data.shade = { top: thing, cast: thing.data, until: game.time + 7 };
    Object.assign(p, { speed: 0.72, nameHidden: true });
    game.sound('whoosh', p);
    p.tip('Your own shade, for 7 seconds');
  },
  fold(game: Game, p: Player) {
    const { shade } = p.data;
    if (!shade) return;
    p.data.shade = null;
    Object.assign(p, { speed: 1, nameHidden: false });
    for (const t of [shade.top, shade.cast.foot, ...shade.cast.parts]) t.remove();
    game.state.casters = game.state.casters.filter((c) => c !== shade.cast);
    game.sound('pop', p);
    game.after(5, () => this.parasol(game));
  },
  onShove(game, { player }) {
    this.fold(game, player);
  },

  hud(game, p) {
    const s = game.state;
    const d = p.data;
    if (p === s.sun)
      return {
        objective: 'Turn the light, and burn the vampires',
        bars: [{ label: 'You are the sun', value: Math.ceil(REIGN - game.time + s.since), max: REIGN, color: '#ffd23f' }],
      };
    const to = d.bat ? -d.to : d.to;
    const side = SIDES[to > 0 ? 1 : 0];
    const draw: Hud['draw'] = [{ kind: 'text', text: to > 0 ? '▶' : '◀', x: to * 74, y: 46, size: 9, color: side.color, align: 'center' }];
    if (d.bat) return { objective: 'Fly back to the ' + side.name + ' crypts', draw };
    return {
      objective: 'Run to the ' + side.name + ' crypts',
      draw,
      bars: [
        { label: 'Heat', value: Math.round(d.heat), max: 100, color: '#ff7a3d' },
        ...(d.shade ? [{ label: 'Parasol', value: Math.ceil(d.shade.until - game.time), max: 7, color: '#ff5d8f' }] : []),
      ],
    };
  },

  // --- Bots ---
  /** The most heat on a walk from here to there, when the sun goes on as it does now. */
  heat(game: Game, bot: Player, to) {
    const { az, vel } = game.state;
    const far = V.flat(bot, to);
    const n = Math.ceil(far / 0.9);
    const dt = far / n / (6 * bot.speed);
    let { heat } = bot.data;
    let top = heat;
    for (let i = 1; i <= n && top < 100; i++) {
      heat = Math.max(0, heat + (this.lit(game, V.lerp(bot.pos, to, i / n), az + vel * dt * i) ? BURN : -COOL) * dt);
      top = Math.max(top, heat);
    }
    return top;
  },
  /** Places in the shadows. */
  shades(game: Game) {
    const s = game.state;
    const d = V.dir(s.az + s.vel * 0.5);
    return s.casters
      .slice(0, PLACES.length)
      .flatMap((c) => [c.r + 0.7, Math.max(c.r + 0.7, c.h / s.slope)].map((far) => V.go(c.pos, d, far)))
      .filter((q) => Math.abs(q[2]) < DEEP + 1);
  },
  bot(game, bot) {
    const d = bot.data;
    if (bot === game.state.sun) return this.shine(game, bot);
    if (bot.hidden) return bot.goTo([-d.to * (HALF + 1.6), 0, clamp(bot.pos[2], -7, 7)], { run: true });
    const [x, , z] = bot.pos;
    const lit = this.lit(game, bot.pos);
    // Somebody next to it in the shade, and sun behind them.
    const foe = !lit && !bot.wait('shy') && bot.nearest(bot.foes().filter((p) => !p.hidden && bot.distance(p) < 1.7));
    if (foe && this.lit(game, V.go(foe.pos, V.norm(V.sub(foe.pos, bot.pos)), 2))) {
      if (bot.facing(foe) < 0.8) return bot.lookAt(foe);
      bot.ready('shy', rand(3, 8));
      return bot.press('primary');
    }
    // On its way: still a good idea?
    if (d.next && V.flat(bot, d.next) > 0.7 && game.time < d.end && (!lit || this.heat(game, bot, d.next) < 100))
      return bot.goTo(d.next, { run: true, near: 0.4 });
    // It takes a moment to see the next chance.
    if (!bot.ready('look', rand(0.3, 0.5))) return;
    const spots = this.shades(game);
    // A parasol close by is worth a few steps.
    const own = !d.shade && bot.nearest(game.find('parasol').filter((t) => t.touch && V.flat(bot, t) < 5));
    if (own && this.heat(game, bot, own.pos) < d.nerve) return bot.goTo((d.next = own.pos), { run: true, near: 0.2 });
    const goal = [d.to * (HALF + 1.6), 0, clamp(z, -7, 7)];
    const crowd = (q) => game.players.filter((p) => p !== bot && !p.hidden && V.flat(p, q) < 1.3).length;
    const worth = new Map([goal, ...spots].map((q) => [q, (q[0] - x) * d.to - 2 * crowd(q)]));
    d.next = [...worth.keys()]
      .filter((q) => (q[0] - x) * d.to > 1.5)
      .sort((a, b) => worth.get(b) - worth.get(a))
      .find((q) => this.heat(game, bot, q) < d.nerve);
    d.end = game.time + 4;
    if (d.next) return bot.goTo(d.next, { run: true, near: 0.4 });
    // It waits, cools down, and goes along with the shadow.
    if (Math.abs(x) > HALF) bot.goTo([Math.sign(x) * (HALF + 0.9), 0, clamp(z + rand(-3, 3), -8, 8)], { near: 0.5 });
    else bot.goTo(bot.nearest(spots), { run: lit, near: 0.3 });
  },
  /** Turns to where most of them stand in the light. */
  shine(game: Game, bot: Player) {
    const s = game.state;
    if (!bot.ready('look', 0.5)) return;
    const worth = (turn) => {
      const list = game.players.filter((p) => !p.hidden);
      return rand(25) + list.reduce((a, p) => a + [0.5, 1].filter((k) => this.lit(game, p.pos, s.az + turn * k)).length * (20 + p.data.heat), 0);
    };
    s.want = best(
      [-1, -0.5, 0, 0.5, 1].map((k) => k * SPIN),
      worth,
    );
  },
});
