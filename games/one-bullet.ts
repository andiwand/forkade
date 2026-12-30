// One Bullet: two teams or nobody's friend, and one bullet for everybody. Miss, and you have to go and get it.
defineGame({
  name: 'One Bullet',
  about:
    'On a rooftop at night, everybody has exactly one bullet, and one hit is enough. After a shot the bullet lies where it landed, and whoever has room in the pistol can take it. A shove knocks the bullet out of your enemy’s hand.',
  story: `
    You stand on a rooftop at night with a pistol and a single bullet, and one hit is enough.
    Aim: be the last side standing. Who first wins enough rounds wins the match.

    1. The sides start behind a wall each, and nobody can shoot from one start to the other. The places take turns.
    2. After a shot the bullet lies where it landed and glows, and anybody with room in the pistol can take it.
    3. Without a bullet one can still shove. That knocks a bullet out of the hand of the enemy, and it lands behind them.
    4. Who is out leaves the bullets that they still had.

    Tense: shoot now, or get closer first? After a miss: run for the bullet, or go and shove who still has one?
    The end: one is left, or one team, and one sees it in slow motion. Who is hit is out until the next round, and a round is short.
    When the time is up, the team wins of which the bigger share still stands. If that is equal, nobody does.
    Teams: the smaller one gets more bullets, and its players take turns with them.
    Alone: everybody against everybody. When the time is up and more than one is left, nobody wins the round.
    Never: more bullets in one pistol than it had at the start of the round. A bullet that lands outside of the roof.
  `,
  realm: 'neon',
  players: { min: 1, max: 8, fill: 6 },
  teams: [
    { name: 'Cyan', color: '#00e5ff' },
    { name: 'Magenta', color: '#ff2e88' },
  ],
  modes: ['teams', 'alone'],
  use: [
    bounds({ size: [36, 26] }),
    rounds({ wins: 4, last: true, slow: true, seconds: 75, pause: 3.5, ready: 3, sub: 'One bullet. Make it count.' }),
    shove({ every: 1.4, range: 2, push: 9, stun: 0.6 }),
    credit({ text: (by, who) => by + ' → ' + who }),
  ],
  settings: {
    bullets: { type: 'number', label: 'Bullets each', default: 1, min: 1, max: 5, step: 1 },
  },
  controls: [
    { key: 'Click', label: 'Fire your bullet' },
    { key: 'Right click', label: 'Shove: the enemy drops the bullet' },
    { key: 'Walk over it', label: 'Pick up a bullet' },
  ],
  tags: ['shooter', 'teams'],

  setup(game) {
    const wall = '#2b2250';
    game.room({ size: [36, 26], height: 1.3, thick: 0.6, color: wall });
    for (const [x, z, w, d] of [
      [0, -13, 36, 0.1],
      [0, 13, 36, 0.1],
      [-18, 0, 0.1, 26],
      [18, 0, 0.1, 26],
    ])
      game.spawn({ pos: [x, 1.3, z], size: [Math.max(0.12, w), 0.08, Math.max(0.12, d)], color: '#7a5cff', mat: 'glow' });
    // Each block on one side has a twin on the other.
    const [one, two] = game.teams.length ? game.teams.map((t) => t.color) : ['#00e5ff', '#ff2e88'];
    const twin = (x, z, w, h, d, o = {}) => {
      for (const k of [1, -1]) {
        const c = k > 0 ? two : one;
        game.block([x * k, 0, z * k], [w, h, d], wall, o);
        game.spawn({ pos: [x * k, h - 0.2, z * k], size: [w + 0.05, 0.08, d + 0.05], color: c, mat: 'glow' });
      }
    };
    twin(11, 6, 1, 2.4, 5);
    twin(10.3, -5, 2.6, 1.1, 1);
    twin(6, 0, 1, 2.4, 4);
    twin(5, 8.5, 4, 1.1, 1);
    twin(5.5, -8.5, 1, 2.4, 4);
    // Between the two places where the teams start: nobody is hit before they have moved.
    twin(13, 0, 0.8, 2.4, 11.4);
    twin(1.5, 4.8, 1.6, 1.1, 1.6);
    game.block([0, 0, 0], [2.6, 0.4, 2.6], '#3a2c70');
    game.block([0, 0.4, 0], [1.4, 1.5, 1.4], '#3a2c70');
    game.spawn({
      shape: 'sphere',
      pos: [0, 2.3, 0],
      size: [0.9, 0.9, 0.9],
      color: '#ffe14d',
      mat: 'glow',
      bob: 0.2,
      light: { color: '#ffe14d', power: 14, range: 12 },
    });
    // The city around.
    for (let i = 0; i < 40; i++) {
      const p = V.circle(rand(34, 60), i, 40, -20);
      const h = rand(14, 38);
      game.spawn({ pos: p, size: [rand(5, 10), h, rand(5, 10)], color: '#1a1233', turn: rand(90) });
      if (chance(0.7))
        game.spawn({ pos: V.at(p, p[1] + h), size: [rand(1, 4), 0.5, 0.4], turn: rand(90), color: pick(['#00e5ff', '#ff2e88', '#ffe14d']), mat: 'glow' });
    }
  },

  spawnPoint(game, p) {
    const i = game.players.indexOf(p);
    // Everybody for themselves: half of them on each side, and all behind a wall.
    const list = game.teams.length ? game.team(p.team) : game.players.filter((_, n) => n % 2 === i % 2);
    const k = (game.teams.length ? p.team : i % 2) ? 1 : -1;
    // The places in the middle see less, so all take turns.
    const at = (list.indexOf(p) + game.round) % list.length;
    return [k * 15.5, 0.1, (at - (list.length - 1) / 2) * 3];
  },

  hud: (game, p) => ({
    objective: game.teams.length
      ? game.teams[0].name + ' ' + game.roundWins.join(' : ') + ' ' + game.teams[1].name
      : 'Rounds won: ' + game.roundWins[game.players.indexOf(p)],
  }),

  onRound(game) {
    game.clear('bullet');
    // Fewer hands get more bullets, taking turns.
    const sizes = game.teams.map((_, i) => game.team(i).length);
    const extra = (p) => {
      if (!sizes.length) return 0;
      const missing = Math.max(...sizes) - sizes[p.team];
      const team = game.team(p.team);
      const i = (team.indexOf(p) + game.round) % team.length;
      return Math.floor(missing / team.length) + (i < missing % team.length ? 1 : 0);
    };
    for (const p of game.players) {
      p.data.most = game.settings.bullets + extra(p);
      p.give({
        kind: 'gun',
        model: 'pistol',
        damage: 100,
        ammo: p.data.most,
        range: 90,
        cooldown: 0.45,
        spread: 0.05,
        push: 9,
        color: game.teams[p.team]?.color ?? p.look.shirt,
      });
    }
    game.sound('reload');
  },

  /** A bullet on the floor under a point, a little nearer to the shooter. */
  leave(game: Game, pos, from) {
    const back = V.norm(V.sub(from, pos));
    let p = V.go(pos, V.at(back), 0.5);
    // Not into a wall, and not behind one.
    const flat = V.norm([from[0] - pos[0], 0, from[2] - pos[2]]);
    for (let i = 0; i < 12 && (game.floorAt(clamp(p[0], -17, 17), clamp(p[2], -12, 12)) ?? 0) > p[1]; i++) p = V.go(p, flat, 0.35);
    p = [clamp(p[0], -17, 17), Math.max(0.3, p[1]), clamp(p[2], -12, 12)];
    const floor = game.raycast(p, [0, -1, 0], 40);
    game.spawn({
      model: 'bullet',
      shape: 'cyl',
      pos: V.at(p, floor ? floor.pos[1] + 0.25 : 0.25),
      size: [0.22, 0.6, 0.22],
      color: '#ffe14d',
      mat: 'glow',
      spin: 0.5,
      bob: 0.1,
      touch: true,
      tag: 'bullet',
      light: { color: '#ffe14d', power: 5, range: 5 },
    });
  },

  onShot(game, { player, pos, target }) {
    this.leave(game, target ? target.pos : pos, player.pos);
    if (!target) player.tip('Missed! Get it back.');
  },

  onTouch(game, { player, thing }) {
    if (thing.tag !== 'bullet' || !player.alive) return;
    // Whoever stands on it when they have fired gets it then.
    if (player.ammo >= (player.data.most ?? game.settings.bullets)) return false;
    thing.remove();
    player.setAmmo(player.ammo + 1);
    game.sound('reload', player);
    player.tip('Loaded');
  },

  /** Who is shoved drops a bullet. */
  onShove(game, { player, dir }) {
    if (!player.ammo) return;
    player.setAmmo(player.ammo - 1);
    this.leave(game, V.go(player.pos, dir, 2), player.pos);
    player.tip('You dropped your bullet!');
  },

  onHit: (game) => game.live,

  onDeath(game, { player }) {
    for (let i = 0; i < player.ammo; i++) this.leave(game, V.add(player.pos, [rand(-0.5, 0.5), 0, rand(-0.5, 0.5)]), player.pos);
    game.fx('explosion', V.add(player.pos, [0, 1, 0]), { size: 1.2, color: game.teams[player.team]?.color ?? '#ffe14d' });
  },

  bot(game, p) {
    if (!game.live) return;
    const foes = p.foes();
    const foe = foes.find((o) => p.canSee(o)) ?? foes[0];
    if (!foe) return p.stop();
    if (p.ammo > 0) return p.fight(foe);
    p.attack(null);
    if (p.distance(foe) < 1.8 && chance(0.5)) p.press('secondary', foe);
    const b = p.claim(game.find('bullet'));
    if (b) p.goTo(b.pos, { run: true, near: 0.3 });
    else if (foe.ammo > 0) p.flee(foe);
    else p.goTo(foe, { run: true, near: 1 });
  },
});
