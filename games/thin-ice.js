// Thin Ice: roll a snowball bigger and bigger, let it go, and don't be where the ice breaks.
const TILE = 3;
const ICE = '#8fd0ea';
const SNOW = '#f4f9ff';
const CRACKED = '#4f9fc4';

defineGame({
  name: 'Thin Ice',
  about:
    'Roll over fresh snow and your snowball grows. Let it go, and it throws people across the frozen lake. A really big one breaks the ice under everybody.',
  realm: 'north',
  costume: 'winter',
  rating: 'everyone',
  players: { min: 1, max: 8, fill: 8 },
  duration: 0,
  use: [
    rounds({ count: 3, last: true, points: 5, sub: ['Snow makes it grow', 'Big ones break the ice', 'Mind the edge'] }),
    floor({
      tile: TILE,
      radius: 16,
      first: (game) => game.settings.melt,
      every: 0.55,
      faster: 1,
      mix: 2.5,
      after: 0.7,
      depth: 2.5,
      fx: 'splash',
      look: () => ({ color: SNOW, data: { snow: 1, hurt: 0, back: 0 } }),
    }),
    credit({ points: 2, text: (by, who) => by + ' sent ' + who + ' for a swim', alone: (who) => who + ' went for a swim' }),
  ],
  settings: {
    melt: { type: 'number', label: 'Seconds until the ice melts', default: 30, min: 10, max: 90, step: 5 },
    slippery: { type: 'choice', label: 'The ice is', default: 'slippery', options: ['rough', 'slippery', 'polished'] },
  },
  controls: [
    { key: 'Walk', label: 'Roll your snowball over fresh snow' },
    { key: 'Click', label: 'Let it go' },
  ],
  tags: ['snow', 'last one standing'],

  setup(game) {
    game.killY = -1.4;
    game.world({
      sky: { top: '#0b1640', bottom: '#4f7fb0', stars: true, clouds: false, aurora: true },
      fog: { color: '#5d86b4', near: 45, far: 150 },
      sun: { color: '#cfe0ff', intensity: 2.2 },
      ambient: { sky: '#dce7ff', ground: '#7f93bd', intensity: 1.9 },
      water: { color: '#12395e', level: -0.9, waves: 0.12, flow: 0 },
      air: 'snow',
      height: 8.5,
      move: { grip: { rough: 0.8, slippery: 0.3, polished: 0.14 }[game.settings.slippery] },
    });
    game.model('penguin', {
      parts: [
        { shape: 'sphere', color: '#26324d', at: [0, 0.45, 0], size: [0.6, 0.85, 0.55] },
        { shape: 'sphere', color: '#ffffff', at: [0, 0.42, -0.08], size: [0.46, 0.68, 0.46] },
        { shape: 'sphere', color: '#26324d', at: [0, 0.95, 0], size: [0.44, 0.42, 0.42] },
        { shape: 'sphere', color: '#ffffff', at: [0, 0.93, -0.08], size: [0.32, 0.28, 0.3] },
        { shape: 'cone', color: '#ff9f43', at: [0, 0.92, -0.27], size: [0.12, 0.2, 0.12], turn: [-90, 0, 0] },
        { shape: 'sphere', color: '#10131c', at: [-0.09, 0.98, -0.21], size: [0.06, 0.07, 0.04] },
        { shape: 'sphere', color: '#10131c', at: [0.09, 0.98, -0.21], size: [0.06, 0.07, 0.04] },
        { color: 'A', at: [0, 0.75, 0], size: [0.46, 0.1, 0.44] },
        { shape: 'sphere', color: '#ff9f43', at: [-0.13, 0.04, -0.12], size: [0.2, 0.08, 0.28] },
        { shape: 'sphere', color: '#ff9f43', at: [0.13, 0.04, -0.12], size: [0.2, 0.08, 0.28] },
      ],
      size: [0.6, 1.15, 0.6],
    });
    this.shore(game);
    game.spawnPoints = Array.from({ length: 8 }, (_, i) => V.circle(9.5, i, 8, 0.2));
    game.state = { balls: [] };
  },

  /** The land around the lake: snow, trees, cabins with warm windows, northern lights and an audience. */
  shore(game) {
    const banks = [];
    // The top of the snow, some metres from the middle of a bank to the lake and some to the side.
    const snow = (i, ahead, side) => {
      const to = V.norm(V.sub([0, 0, 0], [banks[i][0], 0, banks[i][2]]));
      const p = V.add(banks[i], [to[0] * ahead - to[2] * side, 0, to[2] * ahead + to[0] * side]);
      return [p[0], Math.max(...banks.filter((b) => V.flat(b, p) < 8.5).map((b) => b[1])), p[2]];
    };
    for (let i = 0; i < 14; i++) {
      const p = V.circle(33 + (i % 3) * 2, i, 14, -1.6);
      const high = 1.5 + (i % 2) * 0.35;
      game.spawn({ shape: 'cyl', pos: p, size: [17, high, 17], color: i % 2 ? '#e4eefb' : '#f3f8ff' });
      banks.push(V.add(p, [0, high, 0]));
      for (let k = 0; k < 3; k++)
        game.spawn({
          model: 'pine',
          pos: V.add(p, [rand(-5, 5), 1.3, rand(-5, 5)]),
          size: [2.4, rand(4, 7), 2.4],
          color: pick(['#3f6f78', '#4c8088', '#e6f0fa']),
          solid: false,
        });
    }
    for (const [i, color] of [
      [1, '#b5533c'],
      [5, '#4a6d9c'],
      [9, '#c98b3c'],
      [12, '#7a4f86'],
    ]) {
      const p = snow(i, 4.5, 0);
      game.spawn({ model: 'house', pos: p, turn: V.turn(p, [0, 0, 0]), size: [4.6, 4.2, 4], color, color2: '#ffffff', solid: false });
      game.spawn({ shape: 'none', pos: V.add(V.scale(p, 0.9), [0, 1.5, 0]), light: { color: '#ffb35c', power: 30, range: 15 } });
    }
    for (let i = 0; i < 14; i++) {
      const p = snow(i, 7.3, rand(-2.5, 2.5));
      game.spawn({
        model: 'penguin',
        pos: p,
        turn: V.turn(p, [0, 0, 0]),
        color: pick(['#ff5d5d', '#ffd23f', '#63c74d', '#5ab8ff']),
        shake: i % 3 ? 0 : 0.35,
        solid: false,
      });
    }
  },

  onRound(game) {
    for (const b of game.state.balls) b.thing.remove();
    for (const t of game.find('out')) t.remove();
    game.state.balls = [];
    for (const [place, p] of game.players.entries()) {
      p.data = { ball: this.ball(game, p), dir: V.dir(p.turn), wait: 0, place };
      p.teleport(p.pos, V.turn(p.pos, [0, 0, 0]));
    }
    game.hud({ objective: 'Roll over snow, then let go. Stay on the ice.' });
  },

  ball(game, owner) {
    const b = { owner, r: 0.3, v: null, age: 0, hit: new Set(), thing: null };
    b.thing = game.spawn({ shape: 'sphere', pos: owner.pos, size: [0.6, 0.6, 0.6], color: '#ffffff' });
    this.push(b);
    game.state.balls.push(b);
    return b;
  },

  /** The first time it only cracks. */
  crack(game, tile, much = 1) {
    if (!tile) return;
    tile.data.hurt += much;
    if (tile.data.hurt > 1) return game.floor.drop(tile);
    game.sound('crack', tile);
    tile.color = CRACKED;
    tile.shake = 0.12;
  },

  letGo(game, p) {
    const b = p.data.ball;
    if (!b || !game.live || b.r < 0.36) return;
    b.thing.attach(null);
    b.v = V.scale(p.data.dir, 11.5 - b.r * 2.5);
    b.age = 0;
    p.data.ball = null;
    p.data.wait = 0.7;
    p.speed = 1;
    p.push(V.scale(p.data.dir, -2 * b.r));
    game.sound('whoosh', p);
  },

  burst(game, b) {
    game.fx('dust', b.thing, { color: '#ffffff', size: 0.6 + b.r * 1.6 });
    game.sound(b.r > 0.7 ? 'break' : 'squish', b.thing);
    if (b.r > 0.72) {
      const at = b.thing.pos;
      this.crack(game, game.floor.at(at), 2);
      for (const d of [
        [TILE, 0, 0],
        [-TILE, 0, 0],
        [0, 0, TILE],
        [0, 0, -TILE],
      ])
        this.crack(game, game.floor.at(V.add(at, d)));
      game.shake(0.35);
    }
    b.thing.remove();
    game.state.balls = game.state.balls.filter((o) => o !== b);
  },

  onAction(game, { player, action }) {
    if (action === 'primary' && player.alive) this.letGo(game, player);
  },
  onDeath(game, { player }) {
    game.fx('splash', player, { size: 1.6 });
    game.sound('splash', player);
    // And comes up again near the shore, as a penguin on a floe.
    const at = V.circle(20, player.data.place, game.players.length, -2.6);
    const floe = game.spawn({ shape: 'cyl', pos: at, size: [2.2, 0.35, 2.2], color: SNOW, solid: false, tag: 'out' });
    const turn = V.turn(at, [0, 0, 0]);
    game.spawn({
      on: floe,
      model: 'penguin',
      pos: V.add(at, [0, 0.35, 0]),
      turn,
      size: [0.8, 1.5, 0.8],
      color: player.look.shirt,
      solid: false,
      tag: 'out',
      label: player.name,
    });
    game.after(1, () => {
      if (!floe.exists) return;
      floe.moveTo([at[0], -1, at[2]], 0.6);
      game.fx('splash', [at[0], -0.9, at[2]], { size: 0.8 });
    });
    if (player.data.ball) this.burst(game, { ...player.data.ball, r: 0.3 });
    game.state.balls = game.state.balls.filter((b) => b.thing.exists);
  },

  tick(game, dt) {
    const s = game.state;
    if (!game.live) return;
    for (const p of game.alive) {
      const v = [p.vel[0], 0, p.vel[2]];
      const speed = V.len(v);
      p.data.dir = V.dir(p.turn);
      p.data.wait -= dt;
      if (!p.data.ball && p.data.wait <= 0) p.data.ball = this.ball(game, p);
      const b = p.data.ball;
      if (!b) continue;
      const tile = game.floor.at(b.thing.pos);
      if (tile && tile.data.snow > 0 && speed > 1 && b.r < 1.15) {
        b.r = Math.min(1.15, b.r + speed * dt * 0.034);
        tile.data.snow -= speed * dt * 0.3;
        if (tile.data.snow <= 0) {
          tile.data.back = game.time + 14;
          if (!tile.data.hurt) tile.color = ICE;
        }
      }
      p.speed = 1.12 - b.r * 0.38;
      if (b.r * 2 - b.thing.size[0] > 0.03) this.push(b);
    }
    for (const b of [...s.balls]) {
      if (!b.v) continue;
      b.age += dt;
      b.v = V.scale(b.v, 1 - dt * 0.35);
      const at = V.add([b.thing.pos[0], 0, b.thing.pos[2]], V.scale(b.v, dt));
      b.thing.pos = at;
      if (!game.floor.at(at)) {
        game.fx('splash', at, { size: 0.6 + b.r });
        b.r = 0.3;
        this.burst(game, b);
        continue;
      }
      if (b.age > 2.6 || this.meets(game, b)) this.burst(game, b);
    }
    for (const t of game.floor.tiles) {
      if (t.data.snow <= 0 && game.time > t.data.back && !t.data.hurt) {
        t.data.snow = 1;
        t.color = SNOW;
      }
    }
  },

  /** The ball of a player rolls ahead of them, further away the bigger it is. */
  push(b) {
    const d = b.r * 2;
    b.thing.size = [d, d, d];
    b.thing.attach(b.owner, [0, 0, -(b.r + 0.42)]);
  },

  /** What a rolling ball runs into. A big one goes on through the small ones. */
  meets(game, b) {
    for (const p of game.alive) {
      if (b.hit.has(p) || (p === b.owner && b.age < 0.6) || V.flat(p, b.thing) > b.r + 0.4 || p.pos[1] > b.r * 2) continue;
      b.hit.add(p);
      const k = 5 + b.r * 13;
      p.hit({ by: b.owner, dir: b.v, push: k, up: 2.2 + b.r * 2.4, stun: 0.35 + b.r * 0.5 });
      game.fx('dust', p, { color: '#ffffff', size: 1 });
      if (b.owner !== p) b.owner.sound('ding');
      if (b.r < 0.72) return true;
    }
    for (const o of [...game.state.balls]) {
      if (o === b || o.owner === b.owner || V.flat(o.thing, b.thing) > o.r + b.r) continue;
      if (o.r > b.r + 0.12) return true;
      if (o.owner.data.ball === o) {
        o.owner.data.ball = null;
        o.owner.data.wait = 0.8;
      }
      this.burst(game, { ...o, r: Math.min(o.r, 0.6) });
      game.state.balls = game.state.balls.filter((x) => x !== o);
      if (o.r > b.r - 0.12) return true;
    }
    return false;
  },

  bot(game, bot) {
    if (!game.live) return;
    const d = bot.data;
    if (!game.floor.tiles.length || game.floor.escape(bot)) return;
    const safe = game.floor.tiles.filter((t) => t.data.hurt === 0);
    const top = (t) => V.add(t.pos, [0, 0.5, 0]);
    if (game.floor.at(bot)?.data.hurt && safe.length) return bot.goTo(top(bot.nearest(safe)), { run: true });
    const foe = bot.foes()[0];
    if (d.ball && d.ball.r > (d.want ??= rand(0.45, 1)) && foe) {
      const to = V.norm(V.sub(foe.pos, bot.pos));
      const ahead = V.add(bot.pos, V.scale(d.dir, 1.8));
      if (bot.distance(foe) < 9 && to[0] * d.dir[0] + to[2] * d.dir[2] > 0.96) {
        d.want = rand(0.45, 1.05);
        return bot.press('primary');
      }
      if (game.floor.at(ahead)) {
        if (bot.distance(foe) < 3) return bot.lookAt(foe);
        return bot.goTo(foe, { near: 2.5 });
      }
    }
    if (bot.arrived || chance(0.04)) {
      const snowy = safe.filter((t) => t.data.snow > 0.3 && V.flat(t, bot) > 2.5 && V.flat(t, bot) < 9 && t.data.far < 4.6);
      bot.goTo(top(pick(snowy.length ? snowy : safe.length ? safe : game.floor.tiles)));
    }
  },
});
