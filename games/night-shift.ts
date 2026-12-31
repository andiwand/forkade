// Night Shift: a ghost robs the museum. Nobody sees it, but everybody sees a teapot that floats through the hall.
const W = 32;
const D = 22;
const H = 3.2;
/** How far a torch shines, and how wide: the cosine of half its angle. */
const BEAM = 7.5;
const WIDE = 0.9;
/** The mirrors through which the ghost carries things away. Only one is awake, and after each treasure it is the other. */
const MIRRORS = [
  [-14.6, 0, -90],
  [14.6, 0, 90],
];
const PLACES = [
  [-11, -7.4],
  [0, -7.8],
  [11, -7.4],
  [-11, 7.4],
  [0, 7.8],
  [11, 7.4],
  [0, 0],
];
const TREASURES = ['teapot', 'trophy', 'gem', 'key', 'book', 'sword', 'cake'];

defineGame({
  name: 'Night Shift',
  about:
    'A ghost robs the museum tonight. Nobody can see it, only what it carries, and the things that tremble when it is near. The guards have torches: hold the light on it until nothing is left of it. The ghost carries the treasures to the mirror that is awake, and likes to stand right behind somebody. Everybody is the ghost once.',
  story: `
    You are a guard in a museum at night, with a torch, or the ghost that robs it.
    Aim: the ghost carries enough treasures to the mirror that is awake. The guards hold their light on it until it is gone.

    1. Each round another one is the ghost. It starts away from the guards, who stand in the middle.
    2. Nobody sees the ghost, but a treasure that it carries floats through the halls, and is slow to carry.
    3. When it goes fast, one hears its steps, and things near it tremble. When it sneaks, nothing does.
    4. In the light of a torch everybody sees it, and it gets weaker. More torches are faster. In the dark it recovers.
    5. The ghost can scare guards close by: they can't move for a moment and their torches go out. But it shows itself with that.
    6. After each treasure the other mirror is awake, so the guards can't wait at one place all the time.

    Tense: the ghost asks: sneak and lose time, or run and be heard? The guards: watch the mirror, or the treasures?
    The end: the ghost has enough, or its strength is gone, or the sun comes up, which is good for the guards.
    Points for the winners of a round, for each treasure and each guard scared for the first time, and, when
    the ghost is caught, for each guard who has held the light on it for long enough. The most points after all rounds win.
    Never: a ghost with two treasures at once. Light through a wall. A match in which only some get to be the ghost.
  `,
  realm: 'gallery',
  costume: 'guest',
  rating: '12',
  music: 'tense',
  players: { min: 2, max: 8, fill: 5 },
  use: [
    bounds({ size: [W - 0.6, D - 0.6] }),
    rounds({ count: 3, seconds: 80, pause: 5, ready: 3, turns: true, roles: { ghost: 1 }, reason: 'The museum opens' }),
  ],
  settings: { loot: { type: 'number', label: 'Treasures that the ghost needs', default: 3, min: 1, max: 6, step: 1 } },
  controls: [
    { key: 'Hold E', label: 'Take a treasure (ghost)' },
    { key: 'Click', label: 'Boo! Puts out the torches near you (ghost)' },
    { key: 'C', label: 'Sneak: nothing trembles' },
  ],
  tags: ['hide and seek', 'one against all'],

  setup(game) {
    game.world({
      sky: { top: '#0b0d1f', bottom: '#1d1a38', stars: true, clouds: false },
      fog: { color: '#14142a', near: 14, far: 46 },
      sun: { color: '#8fa2e8', intensity: 0.35 },
      ambient: { sky: '#5a68a8', ground: '#2a2440', intensity: 0.75 },
      ground: { color: '#5a4a5e' },
      exposure: 1.1,
      air: 'dust',
    });
    game.model('ghost', {
      size: [0.9, 1.7, 0.9],
      parts: [
        PART.ball([0, 1.25, 0], [0.82, 0.9, 0.78], 'A'),
        PART.cone([0, 0.72, 0.06], [1.05, 1.3, 0.95], 'A'),
        ...[-0.32, 0, 0.32].map((x) => PART.ball([x, 0.16, 0.08], [0.34, 0.3, 0.5], 'A', { limb: 'tail' })),
        PART.ball([0.16, 1.35, -0.34], [0.15, 0.22, 0.1], 'B', { both: true, limb: 'eye' }),
        PART.ball([0, 1.08, -0.36], [0.14, 0.16, 0.08], 'B'),
        PART.ball([0.5, 0.95, -0.2], [0.2, 0.2, 0.42], 'A', { both: true, limb: 'arm' }),
      ],
    });
    const wall = (x, z, w, d, color = '#4e4a78') => game.block([x, 0, z], [w, H, d], color);
    for (const k of [-1, 1]) {
      wall(0, (k * D) / 2, W, 0.3);
      wall((k * W) / 2, 0, 0.3, D);
      // Two long halls beside the big one, with gaps on both sides of every wall.
      for (const z of [-1, 1]) wall(k * 5.6, z * 6, 0.3, 5.2, '#6a4f7c');
      wall(k * 11, 0.1, 4.4, 0.3, '#6a4f7c');
    }
    game.spawn({ pos: [0, 0, 0], size: [9, 0.03, 18], color: '#7b2d4b', pattern: 'carpet' });
    game.state = { beams: {}, ghost: null, spook: null, got: 0, all: [] };
    for (const [x, z] of PLACES) game.block([x, 0, z], [0.8, 0.85, 0.8], '#cfc6e0', { shape: 'cyl' });
    game.state.mirrors = MIRRORS.map(([x, z, t]) => game.spawn({ model: 'mirror', pos: [x, 0, z], turn: t + 180, size: [1.6, 2.5, 0.35], color: '#c9a227' }));
    // Things that tremble when it goes by.
    const prop = (model, x, z, turn = 0, more?) => game.state.all.push(game.spawn({ model, pos: [x, 0, z], turn, ...more }));
    for (const k of [-1, 1]) {
      prop('statue', k * 3.6, -4.2, k * 90, { color: '#dcd6ea' });
      prop('statue', k * 3.6, 4.2, k * 90, { color: '#dcd6ea' });
      prop('plant', k * 6.8, -10, 0);
      prop('plant', k * 6.8, 10, 0);
      prop('clock', k * 15.4, -5, k * 90);
      prop('bench', k * 11, 3.6, 0);
      prop('bookshelf', k * 11, -3.4, 0);
      prop('candelabra', k * 2.4, 0, 0, { size: [0.7, 1.3, 0.3], light: { color: '#ffb454', power: 3, range: 5 } });
      for (const z of [-1, 1])
        game.spawn({ model: 'painting', pos: [k * 5.42, 1.2, z * 6], turn: k * 90, size: [2.2, 1.4, 0.1], color: pick(['#c9705a', '#5a8fc9', '#d9a441']) });
    }
    game.spawnPoints = V.ring(2.4, 8, 0.1);
  },
  spawnPoint: (game, p) => (p.role === 'ghost' ? [pick([-1, 1]) * 13, 0.1, pick([-4, 4])] : null),

  onRound(game) {
    const s = game.state;
    game.clear('treasure', 'grab', 'torch');
    s.spook?.remove();
    const kinds = shuffle(TREASURES);
    const ghost = game.players.find((p) => p.role === 'ghost');
    PLACES.forEach(([x, z], i) => {
      const loot = game.spawn({
        ...{ model: kinds[i], pos: [x, 0.86, z], size: [0.7, 0.7, 0.7], color: '#ffd23f', color2: '#fff3b0', mat: 'glow', tag: 'treasure' },
        light: { color: '#ffd23f', power: 2, range: 3 },
      });
      // Only the ghost can take it.
      game.spawn({ shape: 'none', pos: [x, 0.86, z], size: [0.7, 0.7, 0.7], only: ghost, use: 'Steal', hold: 1.4, reach: 1.6, tag: 'grab', data: { loot } });
    });
    s.got = s.shown = 0;
    s.beams = {};
    this.wake(game);
    for (const p of game.players) {
      const is = p === ghost;
      p.point(null);
      Object.assign(p, { hidden: is, ghost: is, nameHidden: is, speed: is ? 1.08 : 0.94 });
      Object.assign(p.data, { loot: null, lit: 0, off: 0, scared: false });
      if (is) {
        Object.assign(s, { ghost: p, left: 100 });
        // Only it sees itself, until a light falls on it.
        s.spook = game.spawn({ model: 'ghost', color: '#eef4ff', color2: '#1d1a38', only: p });
        s.spook.attach(p);
        const own = game.spawn({ shape: 'none', size: [0.1, 0.1, 0.1], only: p, light: { color: '#a9c4ff', power: 9, range: 7 }, tag: 'torch' });
        own.attach(p, [0, 2.4, 1.6]);
        p.banner('You are the ghost', { sub: 'Carry ' + game.settings.loot + ' treasures to the mirror. Mind the light', color: '#8fd8ff', secs: 4 });
      } else {
        const cone = game.spawn({ model: 'beam', color: '#fff0c4', tag: 'torch' });
        cone.attach(p, [0, 1, -0.45]);
        const lamp = game.spawn({ shape: 'none', size: [0.1, 0.1, 0.1], light: { color: '#fff0c4', power: 26, range: 9 }, tag: 'torch' });
        lamp.attach(p, [0, 1.6, -3.4]);
        s.beams[p.id] = [cone, lamp];
      }
    }
  },
  /** The other mirror. */
  wake(game: Game) {
    const s = game.state;
    s.mirror = s.mirrors.find((m) => m !== s.mirror);
    for (const m of s.mirrors) {
      const on = m === s.mirror;
      Object.assign(m, {
        color2: on ? '#8fd8ff' : '#2b2d42',
        label: on ? 'The mirror is awake' : null,
        light: on ? { color: '#8fd8ff', power: 9, range: 7 } : null,
      });
    }
  },
  /** Seconds without light. */
  out(game: Game, p: Player, secs) {
    p.data.off = game.time + secs;
    for (const t of game.state.beams[p.id] ?? []) t.during(secs, { hidden: true });
  },

  shines(game: Game, p: Player, ghost) {
    if (p.stunned || game.time < p.data.off) return false;
    const far = V.flat(p, ghost);
    return far < BEAM && (far < 0.7 || p.facing(ghost) > WIDE) && game.canSee(p, ghost);
  },
  tick(game, dt) {
    const s = game.state;
    const g = s.ghost;
    if (!game.live || !g) return;
    const lights = game.players.filter((p) => p !== g && this.shines(game, p, g));
    for (const p of lights) p.data.lit += dt;
    // One guard alone has a stronger torch than each of many.
    const power = 26 / (game.players.length - 1) ** 1.1;
    s.left = clamp(s.left + (lights.length ? -power * (1 + (lights.length - 1) * 0.35) : 8) * dt, 0, 100);
    const seen = lights.length > 0 || game.time < (s.shown ?? 0);
    s.spook.only = seen ? null : g;
    s.spook.shake = lights.length ? 0.8 : 0;
    g.speed = lights.length ? 1 : g.data.loot ? 0.72 : 1.05;
    if (lights.length && g.ready('burn', 0.4)) game.sound('tick', g, { volume: 0.6 });
    if (s.left <= 0) return this.caught(game);
    const { loot } = g.data;
    if (loot && V.flat(g, s.mirror) < 1.8) {
      loot.remove();
      g.data.loot = null;
      g.score += 2;
      s.got++;
      game.sound('bell');
      game.fx('sparks', g, { color: '#8fd8ff' });
      this.wake(game);
      if (s.got >= game.settings.loot) return this.close(game, [g], 'The ghost has robbed the museum', 3);
      game.banner(s.got + ' of ' + game.settings.loot + ' are gone', { color: '#8fd8ff', secs: 1.8 });
    }
    // What stands near by feels it.
    if (g.pace < 2.6) return;
    for (const t of s.all) if (V.flat(t, g) < 2.4) t.during(0.5, { shake: 0.6 });
    if (g.ready('creak', 0.9)) game.sound('step', g, { volume: 0.9 });
  },
  caught(game: Game) {
    const s = game.state;
    const best = game.players.filter((p) => p !== s.ghost && p.data.lit > 0.4);
    game.fx('smoke', s.ghost, { size: 2, sound: 'explosion', volume: 0.4 });
    s.spook.hidden = true;
    for (const p of best) p.score += 1;
    this.close(
      game,
      game.players.filter((p) => p !== s.ghost),
      'The ghost is gone',
      2,
    );
  },
  close(game: Game, winners, text, points) {
    game.state.ghost.data.loot?.remove();
    game.endRound({ winners, text, points });
  },
  onTimeUp(game) {
    if (game.live)
      this.close(
        game,
        game.players.filter((p) => p !== game.state.ghost),
        'The sun comes up',
        2,
      );
  },

  onWork(game, { thing }) {
    game.sound('click', thing);
  },
  onUse(game, { player: p, thing }) {
    if (!game.live) return;
    if (p.data.loot) return p.tip('One at a time');
    const { loot } = thing.data;
    p.data.loot = loot;
    thing.remove();
    loot.attach(p, [0, 1.1, -0.55]);
    game.sound('coin', loot);
    for (const o of game.players) if (o !== p) o.tip('Something has been taken');
  },
  onAction(game, { player: p, action }) {
    const s = game.state;
    if (action !== 'primary' || p !== s.ghost || !game.live || !p.ready('boo', 8)) return;
    s.shown = game.time + 0.8;
    game.sound('roar', p, { volume: 0.7 });
    for (const o of game.players) {
      if (o === p || o.distance(p) > 2.7 || !game.canSee(p, o)) continue;
      o.stun(1.4);
      this.out(game, o, 2.5);
      o.banner('Boo!', { sub: 'Your torch is out', color: '#8fd8ff', secs: 1.5 });
      o.shake(1);
      // Everybody is worth a point once.
      if (!o.data.scared) p.gain(1);
      o.data.scared = true;
    }
  },

  hud(game, p) {
    const s = game.state;
    const bars = [{ label: 'Ghost', value: Math.round(s.left ?? 100), max: 100, color: '#8fd8ff' }];
    const lines = ['Stolen: ' + s.got + ' of ' + game.settings.loot];
    if (p.role !== 'ghost')
      return { objective: 'Find the ghost, and keep the light on it', bars, lines, crosshair: false, off: { Click: 'Only the ghost can do that' } };
    if (game.live) p.point(p.data.loot ? s.mirror : null, { up: 2.6, color: '#8fd8ff' });
    return {
      objective: p.data.loot ? 'Carry it to the mirror that is awake' : 'Steal a treasure, and stay out of the light',
      bars,
      lines,
      crosshair: false,
      slots: [{ key: 'Click', label: 'Boo: torches out', color: '#8fd8ff', active: !p.wait('boo') }],
    };
  },

  bot(game, bot) {
    const s = game.state;
    const g = s.ghost;
    const d = bot.data;
    if (!game.live || !g) return bot.stop();
    if (bot === g) return this.haunt(game, bot);
    // It sees what one can see: a ghost in the light, a treasure that floats, or something that trembles.
    const { loot } = g.data;
    const near = game.canSee(bot, g) ? bot.distance(g) : 99;
    if (near < (s.spook.only === null ? 12 : loot ? 8 : 0) && (d.at || chance(0.25))) Object.assign(d, { at: g.pos, until: game.time + 0.9 });
    else if (near < 6 && g.pace > 2.6 && chance(0.2)) Object.assign(d, { at: V.add(g.pos, [rand(-1.5, 1.5), 0, rand(-1.5, 1.5)]), until: game.time + 1.5 });
    if (d.at && game.time < d.until) {
      bot.lookAt(d.at);
      return bot.goTo(d.at, { run: V.flat(bot, d.at) > 5, near: 3.4 });
    }
    d.at = null;
    // Each of them has a part of the house.
    const posts = game.find('treasure').filter((t) => t !== loot);
    const i = game.players.indexOf(bot) + Math.floor(game.time / 14);
    const post = i % 3 ? posts[i % posts.length] : s.mirror;
    if (post) bot.wander({ around: post, radius: 3.5 });
  },
  haunt(game: Game, bot: Player) {
    const d = bot.data;
    const guards = game.players.filter((p) => p !== bot);
    const light = guards.find((p) => this.shines(game, p, bot));
    const close = bot.nearest(guards);
    if (close && bot.distance(close) < 2.3 && !bot.wait('boo') && chance(0.5)) bot.press('primary');
    if (light && (game.state.left < 80 || !d.loot)) return bot.flee(light, { run: true });
    if (d.loot) return bot.goTo(game.state.mirror, { run: true, near: 0.9 });
    const safe = (t) => Math.min(9, ...guards.map((p) => V.flat(p, t))) * 1.4 - bot.distance(t) * 0.6;
    const list = game.find('grab');
    if (!list.includes(d.goal) || chance(0.04)) d.goal = best(list, safe);
    if (d.goal) bot.useThing(d.goal, { run: chance(0.3) });
  },
});
