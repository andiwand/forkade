// Last Circle: a whole battle royale out of kits. Everything the game itself does is build the place.
defineGame({
  name: 'Last Circle',
  about: 'You land with nothing but your fists. Find a weapon, stay inside the shrinking circle, and be the last one standing.',
  realm: 'plaza',
  music: { style: 'tense' },
  players: { min: 1, max: 8, fill: 8 },
  duration: 0,
  use: [
    rounds({ count: 3, last: true, points: 5 }),
    credit({ points: 2 }),
    zone({ from: 27, to: 3, seconds: 75, damage: 9 }),
    loot({ count: 9, area: 22 }),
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
      avoid: [
        [-9, 0, -8],
        [10, 0, -6],
        [-8, 0, 10],
        [9, 0, 10],
      ],
      color: undefined,
    });
    game.scatter(['pine', 'tree'], 50, { radius: 48, inner: 31, gap: 2.6 });
  },

  onRound(game) {
    for (const p of game.players) {
      p.maxHp = p.hp = 100;
      p.give({ ...WEAPONS.fists, damage: 12 });
    }
    game.hud({ objective: 'Find a weapon. Stay in the circle.', crosshair: true });
  },
});
