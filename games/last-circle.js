// Last Circle: a whole battle royale out of kits. The game itself builds the place, and drops supplies.
defineGame({
  name: 'Last Circle',
  about:
    'You land with nothing but your fists. Find a weapon, stay inside the shrinking circle, and be the last one standing. The best things come down by parachute, and everybody sees where.',
  realm: 'plaza',
  music: { style: 'tense' },
  players: { min: 1, max: 8, fill: 8 },
  duration: 0,
  use: [
    rounds({ count: 3, last: true, points: 5 }),
    credit({ points: 2 }),
    zone({ from: 27, to: 0, seconds: 85, damage: 9 }),
    loot({ count: 14, area: 25, drop: true }),
    bounds({ radius: 30 }),
  ],
  controls: [
    { key: 'Walk over it', label: 'Take a weapon or first aid' },
    { key: 'Click', label: 'Shoot or strike' },
  ],
  tags: ['shooter', 'survival'],

  setup(game) {
    game.world({ ground: { color: '#8fb573', pattern: 'grass' } });
    game.spawnPoints = Array.from({ length: 8 }, (_, i) => V.circle(23, i, 8, 0.1));
    for (const [x, z, turn] of [
      [-9, -8, 20],
      [10, -6, -70],
      [-8, 10, 130],
      [9, 10, 200],
    ])
      game.spawn({ model: 'house', pos: [x, 0, z], turn, size: [6, 5.5, 5], color: pick(['#f4a261', '#fdf6e3', '#e9c46a', '#a8c5b5']) });
    game.scatter(['tree', 'pine', 'rock', 'crate', 'crate', 'barrel'], 46, {
      radius: 27,
      inner: 3,
      gap: 3.2,
      avoid: [[-9, 0, -8], [10, 0, -6], [-8, 0, 10], [9, 0, 10], ...game.spawnPoints],
      color: undefined,
    });
    game.model('aidkit', {
      size: [0.7, 0.5, 0.45],
      parts: [
        { at: [0, 0.22, 0], size: [0.7, 0.44, 0.4], color: '#fbf7ef' },
        { at: [0, 0.48, 0], size: [0.26, 0.07, 0.1], color: '#8d99ae' },
        { at: [0, 0.22, 0], size: [0.3, 0.1, 0.42], color: '#ff4d5e' },
        { at: [0, 0.22, 0], size: [0.1, 0.3, 0.42], color: '#ff4d5e' },
      ],
    });
    game.scatter(['pine', 'tree'], 50, { radius: 48, inner: 31, gap: 2.6 });
  },

  /** A box with something good. The smoke tells everybody. */
  supply(game) {
    if (!game.live) return;
    // Not onto a roof.
    const place = () => V.add([game.zone.at[0], 0, game.zone.at[2]], V.circle(rand(game.zone.radius * 0.6), rand(1), 1));
    const pos = Array.from({ length: 12 }, place).find((p) => game.floorAt(p[0], p[2]) === 0);
    if (!pos) return;
    const weapon = pick(['rifle', 'shotgun']);
    const box = game.spawn({ model: 'crate', pos: V.add(pos, [0, 24, 0]), size: [1.1, 0.9, 1.1], color: '#ffd23f', tag: 'supply', data: { weapon } });
    game.spawn({ on: box, shape: 'sphere', pos: V.add(pos, [0, 26, 0]), size: [3, 1.5, 3], color: '#ff5d5d' });
    game.spawn({ on: box, shape: 'cyl', pos: V.add(pos, [0, 10, 0]), size: [0.35, 40, 0.35], color: '#ffd23f', mat: 'ghost' });
    box.moveTo(pos, 7);
    box.label = 'Supplies';
    game.feed('Supplies are coming down');
    game.sound('horn', null, { volume: 0.5 });
    game.after(7, () => box.exists && (box.touch = true));
  },
  onTouch(game, { player, thing }) {
    if (thing.tag === 'aid') {
      if (player.hp >= player.maxHp) return false;
      player.heal(70);
      player.sound('powerup');
      game.fx('hearts', player);
      thing.remove();
    }
    if (thing.tag !== 'supply') return;
    const { weapon } = thing.data;
    thing.remove();
    player.give({ ...WEAPONS[weapon], ammo: Math.round(WEAPONS[weapon].ammo * 1.5) });
    player.maxHp = 260;
    player.hp = Math.min(260, player.hp + 60);
    player.score += 1;
    player.sound('powerup');
    game.fx('confetti', player);
    game.feed(player.name + ' has the supplies: ' + weapon + ' and armour');
  },

  /** Who is out leaves the weapon (that is the kit) and something for the wounds of who won. */
  onDeath(game, { player }) {
    if (!game.live) return;
    const at = V.add(player.pos, V.circle(0.9, rand(1), 1));
    game.spawn({ model: 'aidkit', pos: [at[0], 0.25, at[2]], bob: 0.12, spin: 0.2, touch: true, solid: false, tag: 'aid' });
  },

  onRound(game) {
    // The last place is somewhere else each time. On the way there the circle never leaves its old one.
    game.state.goal = V.circle(rand(2, 11), rand(1), 1);
    game.clear('supply', 'aid');
    game.inRound.after(9, () => game.banner('Now it counts', { color: '#ff5d5d', secs: 1.5 }));
    for (const secs of [2, 16, 32]) game.inRound.after(secs, () => this.supply(game));
    for (const p of game.players) {
      p.maxHp = p.hp = 200;
      p.give({ ...WEAPONS.fists, damage: 12 });
    }
  },
  tick(game) {
    game.zone.at = V.scale(game.state.goal ?? [0, 0, 0], 1 - game.zone.radius / 27);
  },
  hud: (game, p) => ({
    objective: p.weapon?.damage > 12 ? 'Be the last one inside the circle' : 'Find a weapon. Nobody gets hurt in the first seconds',
    crosshair: true,
  }),

  /** First everybody finds something. */
  peace: (game) => game.time - game.zone.began < 9,
  onHit(game) {
    if (this.peace(game)) return false;
  },

  bot(game, p) {
    const { at, radius } = game.zone;
    const d = p.data;
    if (V.flat(p, at) > radius - 1.5) return p.goTo(at, { run: true });
    const w = p.weapon;
    const gun = w?.kind === 'gun' && p.ammo > 0;
    const armed = gun || w?.damage > 12;
    const inside = (t) => V.flat(t, at) < radius;
    const fair = !this.peace(game);
    const foe = p.foes()[0];
    const far = foe ? p.distance(foe) : 99;
    if (foe && fair && (far < (armed ? 11 : 2.5) || (gun && far < 24 && p.canSee(foe)))) return p.fight(foe, { error: 13, delay: 0.9 });
    p.attack(null);
    const go = (t) => p.goTo(V.flat(p, t) < 2 || t.touch ? t : [t.pos[0], 0, t.pos[2]], { run: true, near: 0.3 });
    const aid = p.hp < p.maxHp * 0.6 && p.nearest(game.find('aid').filter(inside));
    if (aid && p.distance(aid) < 14) return go(aid);
    // Only who is near goes for the supplies, and now and then somebody greedy. The others know who will be there.
    const box = game.find('supply').find(inside);
    if (box && d.box !== box.id) {
      const first = game.alive.toSorted((a, b) => V.flat(a, box) - V.flat(b, box)).slice(0, 2);
      Object.assign(d, { box: box.id, greedy: first.includes(p) || chance(0.15) });
    }
    if (box && d.greedy) return go(box);
    const loot = armed ? null : p.nearest(game.find('loot').filter(inside));
    if (loot) return go(loot);
    // Looks for somebody, or goes round the houses, each its own way.
    if (d.way && game.time < d.until && V.flat(p, d.way) > 2 && inside(d.way)) return p.goTo(d.way, { run: d.run });
    d.way = foe && fair && chance(0.5) ? pick(p.foes()).pos : V.add(at, V.circle(radius * rand(0.2, 0.8), rand(1), 1));
    d.until = game.time + rand(5, 9);
    d.run = chance(0.5);
  },
});
