// Wet Paint: hide by painting yourself like the wall behind you. Then the wall changes colour.
const COLORS = ['#e63946', '#f4a261', '#ffd166', '#06a77d', '#3a86ff', '#8338ec', '#ff8fab', '#8d99ae', '#2b2d42', '#c08552'];
const POSES = ['stand', 'flat', 'crouch', 'curl', 'star', 'lean', 'statue'];
const W = 30;
const D = 24;

const mix = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
/** 0 for the same colour, 1 for very different ones. */
const differs = (a, b) => Math.min(1, Math.hypot(...mix(a).map((v, i) => v - mix(b)[i])) / 220);

defineGame({
  name: 'Wet Paint',
  about:
    'You are a blank canvas. Dip your brush into anything you look at, paint yourself to match, strike a pose and hold still. But the paint in this gallery never dries for long: every half minute something changes its colour.',
  realm: 'gallery',
  players: { min: 1, max: 8, fill: 6 },
  duration: 0,
  rating: 'everyone',
  use: [
    bounds({ size: [W + 0.6, D + 0.6] }),
    rounds({ count: 2, pause: 5, roles: { critic: (n) => Math.max(1, Math.floor(n / 4)) }, banner: false, reason: 'The gallery closes' }),
  ],
  settings: {
    hide: { type: 'number', label: 'Seconds to hide', default: 35, min: 10, max: 90, step: 5 },
    seek: { type: 'number', label: 'Seconds to seek', default: 110, min: 40, max: 300, step: 10 },
    wet: { type: 'number', label: 'New colour every … seconds', default: 28, min: 8, max: 90, step: 2 },
    whistle: { type: 'boolean', label: 'Hidden players whistle now and then', default: true },
  },
  controls: [
    { key: 'Click', label: 'Paint yourself in the colour you look at' },
    { key: '1 2 3 4', label: 'All, head, top, legs' },
    { key: 'Q', label: 'Next pose' },
  ],
  tags: ['hide and seek', 'painting'],

  setup(game) {
    game.state = { phase: 'idle', groups: [], nextWet: 0 };
    game.world({ ground: { color: '#e0d4c3' } });
    const c = shuffle(COLORS);
    const group = (things, name) => game.state.groups.push({ name, things });
    // The outer walls, in four colours, then the inner ones.
    const outer = game.room({ size: [W, D], height: 4, color: [c[0], c[1], c[2], c[3]] });
    outer.forEach((t, i) => group([t], ['the north wall', 'the east wall', 'the south wall', 'the west wall'][i]));
    const wall = (x, z, w, d, i, name) => group([game.block([x, 0, z], [w, 3, d], c[i], {})], name);
    wall(-6, -5, 0.4, 9, 4, 'the long wall');
    wall(6, 5, 0.4, 9, 5, 'the tall wall');
    wall(-9.5, 4, 7, 0.4, 6, 'the short wall');
    wall(9.5, -4, 7, 0.4, 7, 'the crooked wall');
    wall(0, 0, 5, 0.4, 8, 'the middle wall');
    // Things in sets of one colour.
    const set = (name, i, list) =>
      group(
        list.map(([model, x, z, turn, size]) => game.spawn({ model, pos: [x, 0, z], turn: turn ?? 0, color: c[i], ...(size ? { size } : {}) })),
        name,
      );
    set('the sofas', 9, [
      ['sofa', -12, 10.8, 180],
      ['sofa', 11.5, 10.8, 180],
      ['sofa', 0, -10.8, 0],
    ]);
    set('the crates', 4, [
      ['crate', 10, 2, 10, [1.4, 1.4, 1.4]],
      ['crate', 11.4, 1.2, 30, [1, 1, 1]],
      ['crate', -2, 8, 5, [1.6, 1.2, 1.2]],
      ['crate', -13, -9, 0, [1.5, 1.5, 1.5]],
    ]);
    set('the shelves', 2, [
      ['bookshelf', -14.4, 0, -90],
      ['bookshelf', 14.4, 6, 90],
      ['bookshelf', 3, -11.5, 0],
    ]);
    set('the barrels', 0, [
      ['barrel', 2, 4],
      ['barrel', 3, 4.6],
      ['barrel', -8, -10.4],
      ['barrel', 13, -10.6],
    ]);
    set('the counters', 6, [
      ['counter', -10, -2.5, 0],
      ['counter', 9, -8, 90],
    ]);
    for (const [x, z] of [
      [-3.5, 3.5],
      [8, 9],
      [-10, 7.4],
      [3, -5],
    ])
      game.spawn({ model: 'statue', pos: [x, 0, z], color: '#f4f1ea' });
    for (const [x, z, t] of [
      [-10, -11.75, 0],
      [9, -11.75, 0],
      [-6, 11.75, 180],
      [6, 11.75, 180],
    ])
      game.spawn({ model: 'painting', pos: [x, 1.3, z], turn: t + 180, size: [2.4, 1.5, 0.1], color: pick(COLORS), color2: '#30343f' });
    for (const [x, z] of [
      [0, 3],
      [-12, 1.5],
      [12.5, -1.5],
    ])
      game.spawn({ model: 'easel', pos: [x, 0, z], turn: rand(360), color: pick(COLORS) });
    game.scatter('paintbucket', 8, { radius: 11, gap: 2, solid: false });
    game.spawnPoints = [
      [0, 0.1, 6.5],
      [-3, 0.1, -8],
      [10, 0.1, -10],
      [-11, 0.1, -6],
      [11, 0.1, 8],
      [-11, 0.1, 8.5],
      [3, 0.1, 9],
      [-1, 0.1, -3],
    ];
    for (const p of game.players) p.data = { home: p.look };
  },

  onRound(game) {
    const s = game.state;
    s.phase = 'hide';
    s.nextWet = game.time + game.settings.hide + game.settings.wet * 0.6;
    for (const p of game.players) {
      Object.assign(p.data, { seeks: false, part: 0, pose: 0, spot: null, painted: false });
      if (p.role === 'critic') this.makeSeeker(game, p, true);
      else {
        p.nameHidden = true;
        p.look = { ...p.data.home, hair: 'none', hat: 'none', back: 'none', shape: 'normal' };
        p.paint = { head: '#fbfaf6', top: '#fbfaf6', legs: '#fbfaf6' };
        p.pose = 'stand';
        p.give(null);
        this.palette(p, 'Hide! Paint yourself like something in this room.');
        p.banner('You are the canvas', { sub: 'Look at a colour and click', color: '#06a77d' });
      }
    }
    game.setTimer(game.settings.hide);
  },

  /** Somebody else plays on: under the paint is now their look. */
  onSwap(game, { player }) {
    if (!player.data.home) return;
    const home = player.look;
    player.data.home = home;
    player.look = player.data.seeks ? { ...home, hat: 'party' } : { ...home, hair: 'none', hat: 'none', back: 'none', shape: 'normal' };
    if (player.data.seeks) player.hud({ objective: 'Find the fakes and splash them.', crosshair: true });
    else this.palette(player);
  },

  makeSeeker(game, p, first) {
    p.data.seeks = true;
    p.nameHidden = false;
    p.look = { ...p.data.home, hat: 'party' };
    p.paint = null;
    p.pose = 'stand';
    p.glow = '#ff2e88';
    p.give({ ...WEAPONS.paintgun, damage: 0, ammo: 6, cooldown: 0.5, color: '#ff2e88' });
    if (first) {
      p.frozen = true;
      p.hud({ objective: 'No peeking! They are painting themselves.', dark: 0.985 });
      p.banner('You are the critic', { sub: 'Find the fakes', color: '#ff2e88' });
    } else p.hud({ objective: 'Now help the critics. Splash the fakes.', crosshair: true });
  },

  palette(p, text) {
    const pt = p.paint ?? {};
    p.hud({
      objective: text ?? 'Hold still. Repaint when a colour changes.',
      crosshair: true,
      slots: ['All', 'Head', 'Top', 'Legs'].map((label, i) => ({
        key: String(i + 1),
        label,
        active: p.data.part === i,
        color: [pt.top, pt.head, pt.top, pt.legs][i],
      })),
      keys: [
        { key: 'Click', label: 'Paint' },
        { key: 'Q', label: 'Pose: ' + POSES[p.data.pose] },
      ],
    });
  },

  onAction(game, { player, action }) {
    const d = player.data;
    if (d.seeks) return;
    if (action >= '1' && action <= '4') d.part = Number(action) - 1;
    else if (action === 'ability') {
      d.pose = (d.pose + 1) % POSES.length;
      player.pose = POSES[d.pose];
    } else if (action === 'primary') {
      const a = player.aim(30);
      if (a.player) return;
      const pt = { ...player.paint };
      if (d.part === 0) pt.head = pt.top = pt.legs = a.color;
      else pt[['', 'head', 'top', 'legs'][d.part]] = a.color;
      player.paint = pt;
      player.sound('squish');
      game.fx('paint', player, { color: a.color, size: 0.5 });
    }
    this.palette(player);
  },

  tick(game) {
    const s = game.state;
    if (s.phase !== 'hide' && s.phase !== 'seek') return;
    for (const p of game.alive) {
      if (p.data.seeks || !p.moving || !p.data.pose) continue;
      p.data.pose = 0;
      p.pose = 'stand';
      if (!p.isBot) this.palette(p);
    }
    if (s.phase === 'seek' && game.time > s.nextWet) {
      s.nextWet = game.time + game.settings.wet;
      const g = pick(s.groups);
      const color = pick(COLORS.filter((c) => c !== g.things[0].color));
      game.banner('Wet paint: ' + g.name + '!', { sub: 'It changes in 4 seconds', color, secs: 3 });
      game.sound('squish');
      for (const t of g.things) t.shake = 0.15;
      game.after(4, () => {
        for (const t of g.things) {
          t.shake = 0;
          t.color = color;
          game.fx('paint', V.add(t.pos, [0, 1.5, 0]), { color, size: 2 });
        }
        game.sound('splash', g.things[0]);
        for (const p of game.bots) if (!p.data.seeks) p.data.repaint = game.time + rand(1.5, 9);
      });
    }
  },

  onTimeUp(game) {
    const s = game.state;
    if (s.phase === 'hide') {
      s.phase = 'seek';
      game.setTimer(game.settings.seek);
      game.banner('The gallery is open!', { sub: 'Hold still', color: '#ff2e88' });
      game.sound('horn');
      for (const p of game.players)
        if (p.data.seeks) {
          p.frozen = false;
          p.hud({ objective: 'Splash everything that looks too alive. 6 splashes, then a pause.', crosshair: true });
        } else if (!p.isBot) this.palette(p);
      const r = game.round;
      const stop = game.every(5, () => {
        if (s.phase !== 'seek' || game.round !== r) return stop();
        for (const p of game.players) if (!p.data.seeks) p.score += 1;
      });
      if (game.settings.whistle) {
        const quiet = game.every(20, () => {
          if (s.phase !== 'seek' || game.round !== r) return quiet();
          for (const p of game.players)
            if (!p.data.seeks) game.after(rand(3), () => s.phase === 'seek' && !p.data.seeks && game.sound('whistle', p, { volume: 0.5 }));
        });
      }
    } else if (s.phase === 'seek') this.over(game);
  },

  onShot(game, { player, pos, target }) {
    game.fx('paint', pos, { color: '#ff2e88', size: 0.7 });
    if (player.ammo === 0) {
      player.tip('Mixing new paint …');
      game.after(5, () => player.data.seeks && game.state.phase === 'seek' && player.setAmmo(6));
    }
  },

  onHit(game, { player, by }) {
    if (player.data.seeks || game.state.phase !== 'seek') return false;
    by.score += 5;
    game.fx('confetti', player);
    game.sound('fanfare', player, { volume: 0.4 });
    game.feed(by.name + ' found ' + player.name + ' (+5)');
    this.makeSeeker(game, player, false);
    player.banner('Found!', { sub: 'Now you are a critic', color: '#ff2e88' });
    if (game.players.every((p) => p.data.seeks)) this.over(game);
    return false;
  },

  over(game) {
    if (game.state.phase === 'over') return;
    game.state.phase = 'over';
    const left = game.players.filter((p) => !p.data.seeks);
    for (const p of left) p.glow = '#ffd23f';
    game.endRound({ winners: left, points: 10, text: left.length ? left.map((p) => p.name).join(', ') + ' stayed hidden!' : 'All fakes found!' });
    game.after(4.8, () => {
      for (const p of game.players) Object.assign(p, { glow: null, frozen: false, nameHidden: false, look: p.data.home, paint: null, pose: 'stand' });
    });
  },

  /** The colour of what is right behind somebody, seen from a place. */
  behind(game, p, from) {
    const eye = V.add(from, [0, 1.3, 0]);
    const dir = V.sub(V.add(p.pos, [0, 0.9, 0]), eye);
    const at = V.add(p.pos, V.add([0, 0.9, 0], V.scale(V.norm(dir), 0.6)));
    const r = game.raycast(at, dir, 30);
    return r?.thing ? r.thing.color : '#e0d4c3';
  },

  bot(game, p) {
    const s = game.state;
    const d = p.data;
    if (d.seeks) {
      if (s.phase !== 'seek') return;
      if (d.target && (d.target.data.seeks || game.time > d.until)) {
        d.target = null;
        p.attack(null);
      }
      if (!d.target)
        for (const o of game.players) {
          if (o.data.seeks || !p.canSee(o, 14)) continue;
          // The better the paint, the longer it takes to notice.
          const seen = differs(o.paint?.top ?? '#ffffff', this.behind(game, o, p.pos)) + (o.moving ? 0.7 : 0);
          if (chance((0.01 + seen * 0.12) * (6 / Math.max(3, p.distance(o))))) {
            d.target = o;
            d.until = game.time + 5;
          }
        }
      if (d.target) {
        p.goTo(d.target, { near: 6 });
        p.attack(d.target, { error: 2.5, delay: 0.5 });
      } else p.wander({ around: [0, 0, 0], radius: 12 });
      return;
    }
    if (!d.spot) {
      const g = pick(s.groups.slice(0, 9));
      const t = g.things[0];
      const along = rand(-0.4, 0.4);
      const wide = t.size[0] > t.size[2];
      const side = Math.abs(t.pos[wide ? 2 : 0]) > 10 ? -Math.sign(t.pos[wide ? 2 : 0]) : pick([-1, 1]);
      d.spot = { t, pos: wide ? [t.pos[0] + along * t.size[0], 0, t.pos[2] + side * 0.75] : [t.pos[0] + side * 0.75, 0, t.pos[2] + along * t.size[2]] };
      p.goTo(d.spot.pos, { near: 0.4, run: true });
      return;
    }
    if (p.arrived && !d.painted) {
      d.painted = true;
      p.lookAt(V.add(p.pos, V.sub(p.pos, [d.spot.t.pos[0], 0, d.spot.t.pos[2]])));
      p.paint = { head: d.spot.t.color, top: d.spot.t.color, legs: d.spot.t.color };
      d.pose = 1;
      p.pose = 'flat';
    }
    if (d.repaint && game.time > d.repaint) {
      d.repaint = 0;
      d.painted = false;
    }
  },
});
