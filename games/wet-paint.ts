// Wet Paint: hide by painting yourself like the wall behind you, stripe by stripe. Then the lights go out,
// the walls change, and everybody needs a new place.
const COLORS = ['#e63946', '#f4a261', '#ffd166', '#06a77d', '#3a86ff', '#8338ec', '#ff8fab', '#8d99ae', '#2b2d42', '#c08552'];
const POSES: Pose[] = ['stand', 'flat', 'crouch', 'curl', 'star', 'lean', 'statue'];
const PARTS = ['head', 'top', 'legs'];
const BLANK = '#fbfaf6';
/** The stripes of a wall, from above to below: as high as head, top and legs of somebody in front of it. */
const STRIPES = [
  [1, 2.2],
  [0.44, 0.56],
  [0, 0.44],
];
/** How long it stays dark, and how far one has to go in that time. */
const DARK = 9;
const AWAY = 4;
const W = 30;
const D = 24;

const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
/** 0 for the same colour, 1 for very different ones. */
const differs = (a, b) => Math.min(1, Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i])) / 220);

/** Who is painted looks like a dummy, also in the face. */
const PLAIN = { kind: 'person', hair: 'none', hat: 'none', back: 'none', shape: 'normal', face: 'smile' } as const;
/** What a dummy costs. With less it pays to shoot at everything. */
const DUMMY = 8;

defineGame({
  name: 'Wet Paint',
  about:
    'You are a blank canvas. Go close to a wall, dip your brush into its stripes for head, top and legs, strike a pose and hold still. You score when a critic comes near and does not notice. Now and then the lights go out: the walls change, and everybody has to be somewhere else when they come back. And not everything that looks like a person is one.',
  story: `
    You are a blank canvas in a gallery, and a critic looks for the fakes among the dummies.
    Aim: most points after a few rounds. Hidden people score by daring, critics by finding them. The critics change with the rounds.

    1. The critics see nothing yet. The others go to a wall, take the colours of its stripes for head, top and legs, and strike a pose.
    2. The gallery opens. Who is hidden scores while a critic is near and could see them, and more when the critic is very near.
    3. Critics splash who they think is alive. A dummy costs them points, and they see nothing for a moment.
    4. Now and then the lights go out. Some walls and furniture change colour, the dummies stand somewhere else, and critics have to wait.
       Who is still near the old place when the lights come back loses all paint.
    5. Hidden people whistle now and then, and so do some dummies. One can turn that off.

    Tense: a safe corner far away, or a place right where the critics pass? And for the critic: is that one alive, or a dummy?
    The end: the time of the round is up, or all are found. Who stayed hidden gets extra points. The best score after all rounds wins.
    Who is found is a critic from then on, and goes on scoring that way.
    Never: a critic who sees the others paint, or run in the dark. A name, hair or a hat that gives a hidden person away.
    Somebody who only watches because they were found.
  `,
  realm: 'gallery',
  players: { min: 2, max: 8, fill: 6 },
  rating: 'everyone',
  use: [
    bounds({ size: [W + 0.6, D + 0.6] }),
    rounds({ count: 2, pause: 5, roles: { critic: (n) => Math.max(1, Math.floor(n / 4)) }, banner: false, reason: 'The gallery closes' }),
  ],
  settings: {
    hide: { type: 'number', label: 'Seconds to hide', default: 35, min: 10, max: 90, step: 5 },
    seek: { type: 'number', label: 'Seconds to seek', default: 125, min: 40, max: 300, step: 10 },
    wet: { type: 'number', label: 'Seconds between two times of darkness', default: 28, min: 12, max: 90, step: 2 },
    dummies: { type: 'number', label: 'Dummies', default: 9, min: 0, max: 14, step: 1 },
    whistle: { type: 'boolean', label: 'Hidden players whistle now and then', default: true },
  },
  controls: [
    { key: 'Click', label: 'Paint: take the colour that you look at' },
    { key: 'Wheel', label: 'Head, top, legs or all' },
    { key: 'Q', label: 'Pose' },
  ],
  tags: ['hide and seek', 'painting'],

  setup(game) {
    game.state = { phase: 'idle', groups: [] };
    game.world({ ground: { color: '#e0d4c3' } });
    const c = shuffle(COLORS);
    const group = (things, name) => game.state.groups.push({ name, things });
    // The outer walls, in four colours, then the inner ones.
    const wall = (name, x, z, w, d) => {
      const c = shuffle(COLORS);
      const things = STRIPES.map(([y, h], i) => game.block([x, y, z], [w, h, d], c[i]));
      game.state.groups.push({ name, things, wall: true });
    };
    wall('the north wall', 0, -D / 2 - 0.15, W, 0.3);
    wall('the south wall', 0, D / 2 + 0.15, W, 0.3);
    wall('the east wall', W / 2 + 0.15, 0, 0.3, D);
    wall('the west wall', -W / 2 - 0.15, 0, 0.3, D);
    wall('the long wall', -6, -5, 0.4, 9);
    wall('the tall wall', 6, 5, 0.4, 9);
    wall('the short wall', -9.5, 4, 7, 0.4);
    wall('the crooked wall', 9.5, -4, 7, 0.4);
    wall('the middle wall', 0, 0, 5, 0.4);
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
    for (let i = 0; i < game.settings.dummies; i++) {
      const n = game.npc({ look: PLAIN, data: { dummy: true } });
      n.nameHidden = true;
    }
  },

  onRound(game) {
    const s = game.state;
    s.phase = 'hide';
    s.dark = false;
    s.nextDark = game.time + game.settings.hide + game.settings.wet;
    this.dress(game);
    for (const p of game.players) {
      Object.assign(p.data, { seeks: false, blind: 0, part: 0, pose: 0, spot: null, painted: false, dare: 0, place: p.pos });
      if (p.role === 'critic') this.makeSeeker(game, p, true);
      else {
        p.nameHidden = true;
        p.look = { ...p.data.home, ...PLAIN };
        p.paint = { head: BLANK, top: BLANK, legs: BLANK };
        p.pose = 'stand';
        p.give(null);
        p.banner('You are the canvas', { sub: 'Go to a wall and paint its stripes on you', color: '#06a77d' });
      }
    }
    game.setTimer(game.settings.hide);
  },

  /** A free place in front of a wall, and its three colours. */
  place(game: Game) {
    const g = pick(game.state.groups.filter((g) => g.wall));
    const t = g.things[2];
    const along = rand(-0.42, 0.42);
    const wide = t.size[0] > t.size[2];
    const at = wide ? 2 : 0;
    const side = Math.abs(t.pos[at]) > 10 ? -Math.sign(t.pos[at]) : pick([-1, 1]);
    const off = side * 0.75;
    return {
      pos: wide ? [t.pos[0] + along * t.size[0], 0, t.pos[2] + off] : [t.pos[0] + off, 0, t.pos[2] + along * t.size[2]],
      turn: wide ? (side > 0 ? 180 : 0) : side > 0 ? -90 : 90,
      paint: Object.fromEntries(PARTS.map((k, i) => [k, g.things[i].color])),
    };
  },
  /** The dummies stand somewhere else, some of them well painted. */
  dress(game: Game) {
    for (const n of game.npcs) {
      const to = this.place(game);
      n.teleport(V.add(to.pos, [0, 0.05, 0]), to.turn);
      n.paint = chance(0.8) ? to.paint : { ...to.paint, [pick(PARTS)]: pick(COLORS) };
      n.pose = pick(POSES);
      n.glow = null;
      n.data.known = false;
    }
  },

  /** Somebody else plays on, or has other clothes: under the paint is now their look. */
  onDress(game, { player }) {
    if (!player.data.home) return;
    // A bot goes on as whoever has left, and that one wears the disguise now.
    const home = player.isBot ? player.data.home : player.look;
    player.data.home = home;
    player.look = player.data.seeks ? { ...home, hat: 'party' } : { ...home, ...PLAIN };
  },

  makeSeeker(game: Game, p: Player, first) {
    Object.assign(p.data, { seeks: true, found: !first });
    p.nameHidden = false;
    p.look = { ...p.data.home, hat: 'party' };
    p.paint = null;
    p.pose = 'stand';
    p.glow = '#ff2e88';
    p.give({ ...WEAPONS.paintgun, damage: 0, ammo: 3, reload: 8, cooldown: 1, color: '#ff2e88' });
    if (game.state.dark) p.frozen = true;
    else if (first) {
      p.frozen = true;
      p.banner('You are the critic', { sub: 'Find the fakes', color: '#ff2e88' });
    }
  },

  hud(game, p) {
    const d = p.data;
    const s = game.state;
    if (d.seeks)
      return d.blind > game.time
        ? { objective: 'Paint in your eyes! That was only a dummy.', dark: 0.985 }
        : s.dark || s.phase === 'hide'
          ? { objective: s.dark ? 'Lights out! They all find a new place.' : 'No peeking! They are painting themselves.', dark: 0.985 }
          : {
              objective: d.found
                ? 'Now help the critics. Splash the fakes, not the dummies.'
                : 'Splash who is alive. A dummy costs you points, and its paint gets into your eyes.',
            };
    return {
      objective: s.dark
        ? 'Run! Be at least ' + AWAY + ' m from here when the lights come back.'
        : s.phase === 'hide'
          ? 'Go close to a wall. Paint its stripes on head, top and legs.'
          : 'Hold still. The nearer a critic who sees you, the more you score.',
      lines: d.dare ? ['+' + d.dare + ' every second!'] : [],
      slots: ['Head', 'Top', 'Legs', 'All'].map((label, i) => ({
        key: String(i + 1),
        label,
        active: d.part === i,
        color: p.paint?.[PARTS[i] ?? 'top'] ?? BLANK,
      })),
      keys: [
        { key: 'Click', label: 'Paint' },
        { key: 'Q', label: 'Pose: ' + POSES[d.pose] },
      ],
    };
  },

  onAction(game, { player, action }) {
    const d = player.data;
    if (d.seeks || !game.live) return;
    if (action >= '1' && action <= '4') d.part = Number(action) - 1;
    else if (action === 'ability') {
      d.pose = (d.pose + 1) % POSES.length;
      player.pose = POSES[d.pose];
    } else if (action === 'primary') {
      const a = player.aim(9);
      if (a.player) return player.tip('That is somebody. Paint from the wall.');
      if (!a.thing && d.part < 3) return player.tip('That is the floor. The stripe for ' + PARTS[d.part] + ' is on the wall, a little higher.');
      if (a.dist > 5) return player.tip('Too far away for the brush. Go closer.');
      player.paint = { ...player.paint, ...(d.part === 3 ? { head: a.color, top: a.color, legs: a.color } : { [PARTS[d.part]]: a.color }) };
      // Then comes the next stripe.
      if (d.part < 3) d.part = (d.part + 1) % 3;
      player.sound('squish');
      game.fx('paint', player, { color: a.color, size: 0.5 });
    }
  },

  tick(game) {
    const s = game.state;
    if (s.phase !== 'hide' && s.phase !== 'seek') return;
    for (const p of game.alive) {
      if (p.data.seeks || !p.moving || !p.data.pose) continue;
      p.data.pose = 0;
      p.pose = 'stand';
    }
    if (s.phase === 'seek' && !s.dark && game.time > s.nextDark && game.timeLeft > DARK + 8) this.lightsOut(game);
  },

  lightsOut(game: Game) {
    const s = game.state;
    s.dark = true;
    game.banner('Lights out!', { sub: 'The walls change. Everybody finds a new place', color: '#8338ec', secs: 3 });
    game.sound('bell');
    for (const g of shuffle(s.groups).slice(0, 5)) {
      const c = shuffle(COLORS);
      g.things.forEach((t, i) => (t.color = g.wall ? c[i] : c[0]));
    }
    this.dress(game);
    for (const p of game.players) {
      Object.assign(p.data, { place: p.pos, spot: null, painted: false, dare: 0 });
      if (p.data.seeks) p.frozen = true;
    }
    game.inRound.after(DARK, () => {
      if (s.phase !== 'seek') return;
      s.dark = false;
      s.nextDark = game.time + game.settings.wet;
      game.sound('horn');
      for (const p of game.players) {
        if (p.data.seeks) {
          p.frozen = false;
          continue;
        }
        if (V.flat(p, p.data.place) < AWAY) {
          p.paint = { head: BLANK, top: BLANK, legs: BLANK };
          p.banner('Your paint ran down', { sub: 'You stayed in your old place', color: '#e63946' });
          game.fx('paint', p, { color: BLANK, size: 1.5 });
        }
      }
    });
  },

  /** Daring pays: points for everybody whom a critic could see right now. */
  dare(game: Game) {
    const critics = game.players.filter((p) => p.data.seeks);
    for (const p of game.players) {
      if (p.data.seeks) continue;
      const near = Math.min(99, ...critics.filter((c) => c.canSee(p, 9)).map((c) => c.distance(p)));
      const dare = near < 4 ? 3 : near < 9 ? 1 : 0;
      p.score += dare;
      if (dare) p.sound('tick', { volume: 0.2 + dare * 0.15 });
      if (dare === p.data.dare) continue;
      p.data.dare = dare;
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
        }
      game.inRound.every(1, () => {
        if (s.phase === 'seek' && !s.dark) this.dare(game);
      });
      if (game.settings.whistle) {
        // Some dummies whistle too.
        game.inRound.every(24, () => {
          for (const p of [...game.players, ...game.npcs.filter(() => chance(0.5))])
            if (!p.data.seeks) game.after(rand(3), () => s.phase === 'seek' && !p.data.seeks && game.sound('whistle', p, { volume: 0.5 }));
        });
      }
    } else if (s.phase === 'seek') this.over(game);
  },

  onShot(game, { player, pos }) {
    game.fx('paint', pos, { color: '#ff2e88', size: 0.7 });
    if (player.ammo === 0) player.tip('Mixing new paint …');
  },

  onHit(game, { player, by }) {
    if (game.state.phase !== 'seek' || player.data.seeks || player.data.known) return false;
    if (player.isNpc) {
      player.data.known = true;
      player.glow = '#8d99ae';
      by.score -= DUMMY;
      by.data.blind = game.time + 4;
      by.tip('Only a dummy. −' + DUMMY);
      game.fx('paint', player, { color: player.paint.top, size: 1.5 });
      by.sound('error');
      return false;
    }
    by.score += 16;
    game.fx('confetti', player, { sound: 'fanfare', volume: 0.4 });
    game.feed(by.name + ' found ' + player.name + ' (+16)');
    this.makeSeeker(game, player, false);
    player.banner('Found!', { sub: 'Now you are a critic', color: '#ff2e88' });
    if (game.players.every((p) => p.data.seeks)) this.over(game);
    return false;
  },

  over(game: Game) {
    if (game.state.phase === 'over') return;
    game.state.phase = 'over';
    const left = game.players.filter((p) => !p.data.seeks);
    for (const p of left) p.glow = '#ffd23f';
    game.endRound({ winners: left, points: 10, text: left.length ? left.map((p) => p.name).join(', ') + ' stayed hidden!' : 'All fakes found!' });
    game.after(4.8, () => {
      for (const p of game.players) Object.assign(p, { glow: null, frozen: false, nameHidden: false, look: p.data.home, paint: null, pose: 'stand' });
    });
  },

  /** How badly the paint of somebody fits what is right behind them, seen from a place: 0 to 1. */
  misfit(game: Game, p: Player, from) {
    const eye = V.add(from, [0, 1.3, 0]);
    return PARTS.reduce((sum, part, i) => {
      const at = V.add(p.pos, [0, [1.2, 0.7, 0.22][i], 0]);
      const dir = V.sub(at, eye);
      const r = game.raycast(V.go(at, V.norm(dir), 0.6), dir, 30);
      return sum + differs(p.paint?.[part] ?? BLANK, r?.thing ? r.thing.color : '#e0d4c3') / 3;
    }, 0);
  },

  bot(game, p) {
    const s = game.state;
    const d = p.data;
    if (d.seeks) {
      if (s.phase !== 'seek' || s.dark || d.blind > game.time) {
        d.target = null;
        return p.attack(null);
      }
      if (d.target && (d.target.data.seeks || d.target.data.known || game.time > d.until)) {
        d.target = null;
        p.attack(null);
      }
      if (!d.target)
        for (const o of [...game.players, ...game.npcs]) {
          if (o.data.seeks || o.data.known || !p.canSee(o, 14)) continue;
          // The better the paint, the longer it takes to notice.
          const seen = this.misfit(game, o, p.pos) + (o.moving ? 0.7 : 0);
          if (chance((0.0001 + seen * seen * 0.016) * (6 / Math.max(3, p.distance(o))))) {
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
      for (let i = 0; i < 8 && (!d.spot || V.flat(d.spot.pos, d.place) < AWAY + 1 || V.flat(d.spot.pos, p) > 17); i++) d.spot = this.place(game);
      return p.goTo(d.spot.pos, { near: 0.4, run: true });
    }
    if (p.arrived && !d.painted) {
      d.painted = true;
      p.lookAt(V.add(p.pos, V.dir(d.spot.turn)));
      p.paint = chance(0.85) ? d.spot.paint : { ...d.spot.paint, [pick(PARTS)]: pick(COLORS) };
      // Like the dummies, so that no pose gives anybody away.
      d.pose = Math.floor(rand(POSES.length));
      p.pose = POSES[d.pose];
    }
  },
});
