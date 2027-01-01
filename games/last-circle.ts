// Last Circle: a whole battle royale out of kits. The game itself builds the place, and drops supplies.
/** Seconds that supplies come down, and that it takes to open them. */
const FALLS = 6;
const OPENS = 1;
/** Points for a knock-out and for a round, and what it is worth to get back whoever got you. */
const KNOCK = 2;
const ROUND = 5;
const BACK = 3;
defineGame({
  name: 'Last Circle',
  about:
    'You land with nothing but your fists. Find a weapon, stay inside the shrinking circle, and be the last one standing. The best things come down by parachute, and everybody sees where.',
  story: `
    You land in a canyon with nothing but your fists, and only one leaves it.
    Aim: be the last one alive. It takes a few rounds, and a knock-out counts too.

    1. Everybody starts at the edge, equally far from everything, and runs for a weapon. They lie around, new ones come.
    2. The circle shrinks, and outside of it one loses health. It ends in another place each round.
    3. Supplies come down by parachute, slowly, and everybody sees where. A strong weapon and armour are inside. Opening them takes a
       moment in which one can't shoot, so that is where the fight will be.
    4. Who falls leaves the weapon and first aid, so the winner of a fight can go on.
    5. At the end there is no circle left, and no place to hide.
    6. Whoever got you is marked for you in the next round, and only you see it. Getting them back is worth more.
    7. The others aim better from round to round, and in the last round everything counts double. So nobody has won before the end.

    Tense: go for the supplies, or wait for who does?
    The end: one is left, or one team. Nobody comes back within a round, but a round is short.
    Never: a last place that one could know before. Supplies that somebody gets without the others knowing.
  `,
  realm: 'canyon',
  costume: 'own',
  music: { style: 'tense' },
  players: { min: 1, max: 8, fill: 8 },
  modes: ['alone', 'teams'],
  use: [
    rounds({ count: 3, last: true, slow: true, points: ROUND }),
    credit({ points: KNOCK }),
    zone({ from: 27, to: 0, seconds: 85, damage: 9 }),
    loot({ count: 14, area: 25, drop: true, put: true }),
    bounds({ radius: 30 }),
  ],
  controls: [
    { key: 'Walk over it', label: 'Take a weapon or first aid' },
    { key: 'Click', label: 'Shoot or strike' },
    { key: 'E', label: 'Swap your weapon, open supplies' },
    { key: 'Q', label: 'Drop it, also for a friend' },
  ],
  tags: ['shooter', 'survival'],

  setup(game) {
    game.world({ move: { speed: 3.4, sprint: 6.4 } });
    // High enough to hide behind.
    game.model('spire', {
      size: [2.2, 4.4, 2.2],
      solid: 'cyl',
      parts: [
        PART.rock([0, 1.1, 0], [2.5, 2.6, 2.4], '#b8553a'),
        PART.rock([0.1, 2.5, 0], [1.9, 1.9, 1.8], '#cc6f47', { turn: [0, 50, 0] }),
        PART.rock([-0.1, 3.7, 0.05], [2.2, 1.4, 2], '#dd8c58', { turn: [0, 110, 0] }),
      ],
    });
    game.model('mesa', {
      size: [12, 9, 12],
      parts: [
        PART.rock([0, 2, 0], [14, 7, 13], '#a94c34'),
        PART.rock([0.4, 4.6, 0], [11.5, 5, 11], '#c2603f', { turn: [0, 40, 0] }),
        PART.rock([0, 7.4, 0], [10.5, 4, 10], '#dd8c58', { turn: [0, 80, 0] }),
      ],
    });
    // Sand that the wind has sorted, and dry grass.
    game.patches({ size: [84, 84], colors: ['#eda06a', '#e39259', '#f2ab78', '#dc8a52'], count: 44, wide: [7, 15] });
    game.model('tuft', {
      size: [0.7, 0.6, 0.7],
      parts: [-34, -12, 10, 32].map((a, i) =>
        PART.cone([a / 130, 0.28, (i % 2) * 0.14 - 0.07], [0.13, 0.62, 0.13], i % 2 ? '#d8b45a' : '#b99a48', { turn: [i * 9 - 14, 0, -a] }),
      ),
    });
    game.spawnPoints = V.ring(23, 8, 0.1);
    for (const [x, z, turn] of [
      [-9, -8, 20],
      [10, -6, -70],
      [-8, 10, 130],
      [9, 10, 200],
    ])
      game.spawn({ model: 'house', pos: [x, 0, z], turn, size: [6, 5.5, 5], color: pick(['#e8b98a', '#f6dcb4', '#d99a6c']), color2: '#7a4a35' });
    game.scatter(['spire', 'spire', 'cactus', 'crate', 'crate', 'barrel'], 46, {
      radius: 27,
      inner: 3,
      gap: 3.2,
      avoid: [[-9, 0, -8], [10, 0, -6], [-8, 0, 10], [9, 0, 10], ...game.spawnPoints],
      color: undefined,
    });
    game.model('aidkit', {
      size: [0.7, 0.5, 0.45],
      parts: [
        PART.box([0, 0.22, 0], [0.7, 0.44, 0.4], '#fbf7ef'),
        PART.box([0, 0.48, 0], [0.26, 0.07, 0.1], '#8d99ae'),
        PART.box([0, 0.22, 0], [0.3, 0.1, 0.42], '#ff4d5e'),
        PART.box([0, 0.22, 0], [0.1, 0.3, 0.42], '#ff4d5e'),
      ],
    });
    game.scatter('tuft', 60, { radius: 40, gap: 1.6, solid: false });
    game.scatter('mesa', 13, { radius: 62, inner: 44, gap: 11 });
    game.scatter(['cactus', 'rock', 'spire'], 40, { radius: 44, inner: 31, gap: 2.6 });
  },

  /** A box with something good. The smoke tells everybody. */
  supply(game: Game) {
    if (!game.live) return;
    // Not onto a roof.
    const pos = game.freePlace({ at: game.zone.at, radius: game.zone.radius * 0.6 });
    if (!pos) return;
    const weapon = pick(['rifle', 'shotgun']);
    const box = game.spawn({
      model: 'crate',
      pos: V.add(pos, [0, 24, 0]),
      size: [1.1, 0.9, 1.1],
      color: '#ffd23f',
      solid: false,
      tag: 'supply',
      data: { weapon },
    });
    const chute = game.spawn({ on: box, shape: 'sphere', pos: V.add(pos, [0, 26, 0]), size: [3, 1.5, 3], color: '#ff5d5d' });
    game.spawn({ on: box, shape: 'cyl', pos: V.add(pos, [0, 10, 0]), size: [0.35, 40, 0.35], color: '#ffd23f', mat: 'ghost' });
    box.moveTo(pos, FALLS);
    box.label = 'Supplies';
    game.feed('Supplies are coming down');
    game.sound('horn', null, { volume: 0.5 });
    game.after(FALLS, () => {
      if (!box.exists) return;
      chute.remove();
      game.fx('dust', box, { size: 1.6, sound: 'crack' });
      // Whoever has waited right under it doesn't get stuck in it.
      box.solid = game.alive.every((p) => V.flat(p, box) > 1.2);
      Object.assign(box, { use: 'Open the supplies', hold: OPENS, reach: 2.4 });
    });
  },
  onTouch(game, { player, thing }) {
    if (thing.tag === 'aid') {
      if (player.hp >= player.maxHp) return false;
      player.heal(70);
      player.sound('powerup');
      game.fx('hearts', player);
      thing.remove();
    }
  },
  /** Armour for everybody, and the weapon. Who has a good one that still shoots keeps it, and gets shots for it. */
  onUse(game, { player, thing }) {
    if (thing.tag !== 'supply') return;
    const mine = player.ammo > 0 && WEAPONS[player.weapon?.model] && player.weapon.model !== 'pistol' ? player.weapon.model : null;
    const weapon = mine ?? thing.data.weapon;
    const shots = Math.round(WEAPONS[weapon].ammo * 1.5);
    thing.remove();
    player.give({ ...WEAPONS[weapon], ammo: shots + (mine ? player.ammo : 0) });
    player.maxHp = 260;
    player.hp = Math.min(260, player.hp + 60);
    player.score += 1;
    player.sound('powerup');
    game.fx('confetti', player);
    game.feed(player.name + ' has the supplies: ' + (mine ? 'shots for the ' : '') + weapon + ' and armour');
  },

  /** Who is out leaves the weapon (that is the kit) and something for the wounds of who won. */
  onDeath(game, { player, by }) {
    if (!game.live) return;
    const who = by ?? game.lastHitter(player);
    game.impact(V.add(player.pos, [0, 0.8, 0]), { size: 1.6, color: '#ffd23f' });
    if (who && who !== player && !who.mate(player)) {
      // The kit gives what it is worth in any round.
      if (this.last(game)) who.score += KNOCK;
      if (who.data.foe === player) {
        const more = BACK * (this.last(game) ? 2 : 1);
        who.score += more;
        who.data.foe = null;
        who.banner('Got them back!', { sub: '+' + more, color: '#ffd23f', secs: 1.6 });
        who.sound('powerup');
      }
      player.data.next = who;
    }
    const at = V.add(player.pos, V.circle(0.9, rand(1), 1));
    game.spawn({ model: 'aidkit', pos: V.at(at, 0.25), bob: 0.12, spin: 0.2, touch: true, solid: false, tag: 'aid' });
  },

  last: (game: Game) => game.round > 1 && game.round === game.rounds,
  onRoundEnd(game, { winners }) {
    if (!this.last(game)) return;
    for (const p of winners) {
      p.score += ROUND;
      p.tip('+' + ROUND + ' more for the last round');
    }
  },

  onRound(game) {
    if (this.last(game)) {
      game.banner('The last round', { sub: 'Everything counts double', color: '#ffd23f', secs: 3 });
      game.sound('bell');
      game.music({ energy: 1 });
    }
    for (const p of game.players) {
      p.data.foe = p.data.next ?? null;
      p.data.next = null;
      if (p.data.foe) p.tip(p.data.foe.name + ' got you. Get them back!');
    }
    // The last place is somewhere else each time. On the way there the circle never leaves its old one.
    game.state.goal = V.circle(rand(2, 11), rand(1), 1);
    game.clear('supply', 'aid');
    for (const secs of [2, 16, 32]) game.inRound.after(secs, () => this.supply(game));
    for (const p of game.players) {
      p.maxHp = p.hp = 200;
      p.give({ ...WEAPONS.fists, damage: 12 });
    }
  },
  tick(game) {
    game.zone.at = V.scale(game.state.goal ?? [0, 0, 0], 1 - game.zone.radius / 27);
    for (const p of game.players) if (!p.isBot) p.point(p.alive && p.data.foe?.alive ? p.data.foe : null, { color: '#ff5d5d' });
  },
  hud: (game, p) => ({
    objective: p.weapon?.damage > 12 && p.ammo !== 0 ? 'Be the last one inside the circle' : 'Find a weapon, and stay inside the circle',
  }),

  bot(game, p) {
    const { at, radius } = game.zone;
    const d = p.data;
    if (V.flat(p, at) > radius - 1.5) return p.goTo(at, { run: true });
    const w = p.weapon;
    const gun = w?.kind === 'gun' && p.ammo > 0;
    const armed = gun || (w?.kind !== 'gun' && w?.damage > 12);
    const inside = (t) => V.flat(t, at) < radius;
    const foe = p.foes()[0];
    const far = foe ? p.distance(foe) : 99;
    if (foe && (far < (armed ? 11 : 2.5) || (gun && far < 24 && p.canSee(foe)))) {
      // From round to round they aim better.
      const k = Math.min(1, (game.round - 1) / 2);
      return p.fight(foe, { error: 13 - 5 * k, delay: 0.9 - 0.35 * k });
    }
    p.attack(null);
    const go = (t) => p.goTo(V.flat(p, t) < 2 || t.touch ? t : V.at(t), { run: true, near: 0.3 });
    const aid = p.hp < p.maxHp * 0.6 && p.nearest(game.find('aid').filter(inside));
    if (aid && p.distance(aid) < 14) return go(aid);
    // Only who is near goes for the supplies, and now and then somebody greedy. The others know who will be there.
    const box = game.find('supply').find(inside);
    if (box && d.box !== box.id) {
      const first = game.alive.toSorted((a, b) => V.flat(a, box) - V.flat(b, box)).slice(0, 2);
      Object.assign(d, { box: box.id, greedy: first.includes(p) || chance(0.15) });
    }
    if (box && d.greedy) return box.use ? p.useThing(box, { run: true }) : go(box);
    const loot = armed ? null : p.nearest(game.find('loot').filter(inside));
    if (loot) return go(loot);
    // Looks for somebody, or goes round the houses, each its own way.
    if (d.way && game.time < d.until && V.flat(p, d.way) > 2 && inside(d.way)) return p.goTo(d.way, { run: d.run });
    d.way = foe && chance(0.5) ? pick(p.foes()).pos : V.add(at, V.circle(radius * rand(0.2, 0.8), rand(1), 1));
    d.until = game.time + rand(5, 9);
    d.run = chance(0.5);
  },
});
