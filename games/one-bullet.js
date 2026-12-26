// One Bullet: two teams, and one bullet for everybody. Miss, and you have to go and get it.
defineGame({
  name: 'One Bullet',
  about:
    'Two teams on a rooftop. Everybody has exactly one bullet, and one hit is enough. After a shot the bullet lies where it landed, and anybody can take it. A shove knocks the bullet out of your enemy’s hand.',
  realm: 'neon',
  players: { min: 1, max: 8, fill: 6 },
  duration: 0,
  teams: [
    { name: 'Cyan', color: '#00e5ff' },
    { name: 'Magenta', color: '#ff2e88' },
  ],
  use: [
    bounds({ size: [36, 26] }),
    rounds({ wins: 4, last: true, seconds: 75, pause: 3.5, sub: 'One bullet. Make it count.' }),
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
    const twin = (x, z, w, h, d, o = {}) => {
      for (const k of [1, -1]) {
        const c = k > 0 ? '#ff2e88' : '#00e5ff';
        game.block([x * k, 0, z * k], [w, h, d], wall, o);
        game.spawn({ pos: [x * k, h - 0.2, z * k], size: [w + 0.05, 0.08, d + 0.05], color: c, mat: 'glow' });
      }
    };
    twin(11, 6, 1, 2.4, 5);
    twin(11, -5, 4, 1.1, 1);
    twin(6, 0, 1, 2.4, 4);
    twin(5, 8.5, 4, 1.1, 1);
    twin(5.5, -8.5, 1, 2.4, 4);
    twin(14.5, 0.5, 1, 1.1, 3);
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
        game.spawn({ pos: [p[0], p[1] + h, p[2]], size: [rand(1, 4), 0.5, 0.4], turn: rand(90), color: pick(['#00e5ff', '#ff2e88', '#ffe14d']), mat: 'glow' });
    }
    this.board(game);
  },

  spawnPoint(game, p) {
    const list = game.team(p.team);
    const k = p.team ? 1 : -1;
    return [k * 16.3, 0.1, (list.indexOf(p) - (list.length - 1) / 2) * 3];
  },

  board(game) {
    const [a, b] = game.roundWins;
    game.hud({ objective: 'Cyan ' + a + ' : ' + b + ' Magenta', crosshair: true });
  },

  onRound(game) {
    for (const t of game.find('bullet')) t.remove();
    // Fewer hands get more bullets, taking turns.
    const sizes = game.teams.map((_, i) => game.team(i).length);
    const extra = (p) => {
      const missing = Math.max(...sizes) - sizes[p.team];
      const team = game.team(p.team);
      const i = (team.indexOf(p) + game.round) % team.length;
      return Math.floor(missing / team.length) + (i < missing % team.length ? 1 : 0);
    };
    for (const p of game.players) {
      p.data = { shove: 0 };
      p.frozen = true;
      p.give({
        kind: 'gun',
        model: 'pistol',
        damage: 100,
        ammo: game.settings.bullets + extra(p),
        range: 90,
        cooldown: 0.45,
        spread: 0.05,
        push: 9,
        color: game.teams[p.team].color,
      });
      game.after(2, () => (p.frozen = false));
    }
    game.sound('reload');
    this.board(game);
  },

  /** A bullet on the floor under a point, a little nearer to the shooter. */
  leave(game, pos, from) {
    const back = V.norm(V.sub(from, pos));
    let p = V.add(pos, V.scale([back[0], 0, back[2]], 0.5));
    // Not into a wall, and not behind one.
    const flat = V.norm([from[0] - pos[0], 0, from[2] - pos[2]]);
    for (let i = 0; i < 12 && (game.floorAt(clamp(p[0], -17, 17), clamp(p[2], -12, 12)) ?? 0) > p[1]; i++) p = V.add(p, V.scale(flat, 0.35));
    p = [clamp(p[0], -17, 17), Math.max(0.3, p[1]), clamp(p[2], -12, 12)];
    const floor = game.raycast(p, [0, -1, 0], 40);
    game.spawn({
      model: 'bullet',
      shape: 'cyl',
      pos: [p[0], floor ? floor.pos[1] + 0.25 : 0.25, p[2]],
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
    if (thing.tag !== 'bullet' || !player.alive || player.ammo >= game.settings.bullets) return;
    thing.remove();
    player.setAmmo(player.ammo + 1);
    game.sound('reload', player);
    player.tip('Loaded');
  },

  onAction(game, { player, action }) {
    if (action === 'secondary') this.shove(game, player);
  },

  shove(game, player) {
    if (game.time < player.data.shove) return;
    player.data.shove = game.time + 1.4;
    game.sound('swing', player);
    const dir = V.dir(player.turn);
    for (const o of game.alive) {
      const d = V.sub(o.pos, player.pos);
      if (o.team === player.team || V.len(d) > 2 || d[0] * dir[0] + d[2] * dir[2] < 0) continue;
      o.push([dir[0] * 9, 3, dir[2] * 9]);
      o.stun(0.6);
      game.sound('punch', o);
      if (o.ammo > 0) {
        o.setAmmo(o.ammo - 1);
        this.leave(game, V.add(o.pos, V.scale(dir, 2)), o.pos);
        o.tip('You dropped your bullet!');
      }
    }
  },

  onHit(game, { player, by }) {
    return player.team !== by.team && game.live;
  },

  onDeath(game, { player }) {
    for (let i = 0; i < player.ammo; i++) this.leave(game, V.add(player.pos, [rand(-0.5, 0.5), 0, rand(-0.5, 0.5)]), player.pos);
    game.fx('explosion', V.add(player.pos, [0, 1, 0]), { size: 1.2, color: game.teams[player.team].color });
  },

  onRoundEnd(game) {
    this.board(game);
  },

  bot(game, p) {
    if (!game.live) return;
    const foes = p.foes();
    const foe = foes.find((o) => p.canSee(o)) ?? foes[0];
    if (!foe) return p.stop();
    if (p.ammo > 0) return p.fight(foe);
    p.attack(null);
    if (p.distance(foe) < 1.8 && chance(0.5)) {
      p.lookAt(foe);
      this.shove(game, p);
    }
    const b = game.find('bullet').sort((a, c) => p.distance(a) - p.distance(c))[0];
    if (b) p.goTo(b.pos, { run: true, near: 0.3 });
    else if (foe.ammo > 0) p.flee(foe);
    else p.goTo(foe, { run: true, near: 1 });
  },
});
