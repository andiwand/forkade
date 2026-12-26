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
    loot({ count: 9, area: 22, tag: 'loot' }),
    bounds({ radius: 30 }),
  ],
  controls: [
    { key: 'Walk over it', label: 'Take a weapon' },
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
    if (thing.tag !== 'supply') return;
    const { weapon } = thing.data;
    thing.remove();
    player.give({ ...WEAPONS[weapon], ammo: WEAPONS[weapon].ammo * 2 });
    player.maxHp = 300;
    player.hp = Math.min(300, player.hp + 150);
    player.score += 1;
    player.sound('powerup');
    game.fx('confetti', player);
    game.feed(player.name + ' has the supplies: ' + weapon + ' and armour');
  },

  onRound(game) {
    // The last place is somewhere else each time.
    game.zone.at = V.circle(rand(9), rand(1), 1);
    for (const t of game.find('supply')) t.remove();
    const { round } = game;
    game.after(9, () => game.round === round && game.live && game.banner('Now it counts', { color: '#ff5d5d', secs: 1.5 }));
    for (const secs of [2, 16, 32]) game.after(secs, () => game.round === round && this.supply(game));
    for (const p of game.players) {
      p.maxHp = p.hp = 200;
      p.give({ ...WEAPONS.fists, damage: 12 });
    }
    game.hud({ objective: 'Find a weapon. Nobody gets hurt in the first seconds.', crosshair: true });
  },

  /** First everybody finds something. */
  peace: (game) => game.time - game.zone.began < 9,
  onHit(game) {
    if (this.peace(game)) return false;
  },

  bot(game, p) {
    const { at, radius } = game.zone;
    if (V.flat(p, at) > radius - 1.5) return p.goTo(at, { run: true });
    const w = p.weapon;
    const armed = w?.kind === 'gun' ? p.ammo > 0 : w?.damage > 12;
    const foe = p.foes()[0];
    if (foe && !this.peace(game) && p.distance(foe) < (armed ? 13 : 2.5)) return p.fight(foe, { error: 13, delay: 0.9 });
    p.attack(null);
    const box = p.nearest([...game.find('supply'), ...(armed ? [] : game.find('loot'))].filter((t) => V.flat(t, at) < radius));
    if (box) p.goTo(V.flat(p, box) < 2 || box.touch ? box : [box.pos[0], 0, box.pos[2]], { run: true, near: 0.3 });
    else if (foe && !this.peace(game) && chance(0.1)) p.goTo(foe, { near: 9 });
    else p.wander({ around: at, radius: 8 });
  },
});
