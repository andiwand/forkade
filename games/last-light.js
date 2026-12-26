// Last Light: only the lantern keeps the dark away. Whoever carries it scores, but can't fight.
defineGame({
  name: 'Last Light',
  about:
    'It is a very dark night, and there is one lantern. Outside its light you do not last long. Carry it to score, but then your hands are full, and everybody else has a club. On the ground the flame shrinks, so somebody has to.',
  realm: 'nightwood',
  players: { min: 1, max: 8, fill: 6 },
  duration: 160,
  respawn: 4,
  use: [bounds({ radius: 24 })],
  settings: {
    radius: { type: 'number', label: 'Radius of the light', default: 9, min: 5, max: 16, step: 1 },
    dark: { type: 'number', label: 'Damage in the dark per second', default: 11, min: 2, max: 40, step: 1 },
    wraiths: { type: 'number', label: 'Wraiths', default: 4, min: 0, max: 12, step: 1 },
  },
  controls: [
    { key: 'E', label: 'Take the lantern' },
    { key: 'Click', label: 'Swing your club, or throw the lantern' },
  ],
  tags: ['survival', 'king of the hill'],

  setup(game) {
    const ruins = [];
    for (const [x, z, w, d, h] of [
      [-8, -6, 5, 0.6, 1.5],
      [-10.2, -3.6, 0.6, 5, 2.2],
      [9, 7, 0.6, 6, 1.8],
      [6.4, 10, 5, 0.6, 1.2],
      [8, -9, 4, 0.6, 2],
      [-7, 9, 0.6, 4, 1.4],
    ])
      ruins.push(game.block([x, 0, z], [w, h, d], '#59636b', { pattern: 'bricks' }));
    game.spawnPoints = Array.from({ length: 8 }, (_, i) => V.circle(5.5, i, 8, 0.1));
    const avoid = [...ruins, ...game.spawnPoints];
    game.scatter(['pine', 'pine', 'deadtree'], 26, { radius: 21, inner: 5, gap: 3, avoid, color: '#2f5a45' });
    game.scatter(['pine', 'pine', 'rock'], 70, { radius: 36, inner: 23, gap: 1.9, color: '#264a3a' });
    game.scatter(['rock', 'stump', 'log'], 12, { radius: 19, inner: 4, gap: 3, avoid });
    game.scatter(['mushroom', 'bush'], 26, { radius: 22, inner: 2, gap: 1.6, avoid: game.spawnPoints, color: '#3f7a5a' });
    game.state = {
      r: game.settings.radius,
      lamp: game.spawn({
        model: 'lantern',
        pos: [0, 0.1, 0],
        carry: true,
        bounce: 0.3,
        reach: 2.4,
        label: 'Lantern',
        light: { color: '#ffb454', power: 40, range: 17 },
      }),
      ring: game.spawn({ shape: 'ring', pos: [0, 0.06, 0], size: [18, 0.08, 18], color: '#ffb454', mat: 'glow' }),
    };
    for (const p of game.players) p.maxHp = p.hp = 100;
  },

  start(game) {
    for (const p of game.players) p.give({ ...WEAPONS.club, damage: 26, push: 9 });
    for (let i = 0; i < game.settings.wraiths; i++) this.wraith(game);
    game.hud({ objective: 'Stay in the light. Carry the lantern to score.' });
    game.every(1, () => {
      const p = game.state.lamp.holder;
      if (p && !p.isNpc) {
        p.score += 1;
        p.sound('tick', { volume: 0.3 });
      }
    });
  },

  wraith(game) {
    const n = game.npc({
      pos: V.circle(20, rand(1), 1, 0.1),
      look: { skin: '#0a0f18', shirt: '#0a0f18', pants: '#0a0f18', accent: '#5fe0ff', hair: 'none', hat: 'none', face: 'grumpy', back: 'cape', shape: 'tall' },
    });
    n.maxHp = n.hp = 60;
    n.glow = '#3fb6d8';
    n.speed = 1.15;
    n.give({ kind: 'melee', damage: 18, range: 1.7, cooldown: 1.1, push: 5, stun: 0.1 });
  },

  spawnPoint(game) {
    if (!game.playing) return null;
    const c = game.state.lamp.pos;
    for (let i = 0; i < 12; i++) {
      const p = V.add([c[0], 0.1, c[2]], V.circle(rand(2.5, 5), rand(1), 1));
      if (Math.hypot(p[0], p[2]) < 21 && game.floorAt(p[0], p[2]) === 0) return p;
    }
    return [c[0], 0.2, c[2]];
  },

  inLight(game, p) {
    return V.flat(p, game.state.lamp) < game.state.r;
  },

  tick(game, dt) {
    const s = game.state;
    const full = game.settings.radius;
    s.r = clamp(s.r + (s.lamp.holder ? 2.5 : -0.55) * dt, 3, full);
    const c = s.lamp.pos;
    s.ring.pos = [c[0], 0.06, c[2]];
    const size = Math.round(s.r * 20) / 10;
    if (Math.abs(size - s.ring.size[0]) > 0.15) {
      s.ring.size = [size, 0.08, size];
      s.lamp.light = { color: '#ffb454', power: 14 + s.r * 3, range: s.r * 1.9 };
    }
    // Somebody who throws it out of the wood has to live with it here.
    // On a rock or a tree nobody can reach it.
    s.high = !s.lamp.holder && c[1] > 1.7 ? (s.high ?? 0) + dt : 0;
    if (!s.lamp.holder && (Math.hypot(c[0], c[2]) > 23 || c[1] < -3 || s.high > 3)) s.lamp.pos = [0, 1, 0];
    for (const p of game.alive) {
      if (this.inLight(game, p)) p.heal(4 * dt);
      else {
        p.hp = Math.max(0, p.hp - game.settings.dark * dt);
        if (p.hp <= 0) p.kill(null, 'the dark');
      }
    }
    if (Math.floor(game.time * 5) !== Math.floor((game.time - dt) * 5)) {
      for (const p of game.players) {
        const lit = !p.alive || this.inLight(game, p);
        if (p.data.lit !== lit) {
          p.data.lit = lit;
          p.hud({ objective: lit ? 'Stay in the light. Carry the lantern to score.' : 'Back into the light!', dark: lit ? 0 : 0.35 });
          if (!lit) p.sound('hurt');
        }
      }
      for (const n of game.npcs) this.haunt(game, n);
    }
  },

  /** A wraith goes for who has left the light, and doesn't dare to go in. */
  haunt(game, n) {
    if (!n.alive) return;
    if (this.inLight(game, n)) {
      n.attack(null);
      return n.flee(game.state.lamp);
    }
    const prey = game.alive.filter((p) => !this.inLight(game, p)).sort((a, b) => n.distance(a) - n.distance(b))[0];
    if (prey) {
      n.goTo(prey, { near: 1.2, run: true });
      n.attack(prey, { error: 5 });
    } else {
      const c = game.state.lamp.pos;
      n.wander({ around: V.add([c[0], 0, c[2]], V.circle(game.state.r + 4, rand(1), 1)), radius: 2 });
    }
  },

  onHit(game, { player, by }) {
    // A good hit knocks the lantern out of the hands.
    if (player.holding === game.state.lamp) {
      player.drop();
      player.speed = 1;
      game.state.lamp.push([rand(-3, 3), 5, rand(-3, 3)]);
      game.feed(by.name + ' knocked the lantern out of ' + player.name + '’s hands');
    }
  },

  onPickup(game, { player, thing }) {
    if (thing !== game.state.lamp) return;
    game.sound('powerup', player);
    player.speed = 0.92;
  },
  onDrop(game, { player }) {
    player.speed = 1;
  },

  onDeath(game, { player, by }) {
    if (player.isNpc) {
      game.fx('smoke', player, { color: '#3fb6d8' });
      if (by) by.score += 2;
      game.after(6, () => {
        player.removeNpc();
        this.wraith(game);
      });
      return;
    }
    player.speed = 1;
    if (by && !by.isNpc) {
      by.score += 3;
      game.feed(by.name + ' clubbed ' + player.name + ' (+3)');
    } else game.feed(player.name + ' was lost in the dark');
  },

  onTimeUp(game) {
    game.world({
      sky: { top: '#6a8fc0', bottom: '#ffd9a0', stars: false },
      fog: { color: '#d8b79a', near: 20, far: 90 },
      ambient: { intensity: 1.6 },
      sun: { intensity: 2 },
    });
    game.end({ reason: 'The sun comes up' });
  },

  bot(game, p) {
    const lamp = game.state.lamp;
    const foes = p.foes();
    if (p.holding === lamp) {
      p.attack(null);
      const near = foes[0];
      if (near && p.distance(near) < 5 && chance(0.6)) {
        if (V.len(p.pos) > 15) p.goTo([0, 0, 0], { run: true });
        else p.flee(near);
      } else p.wander({ around: [0, 0, 0], radius: 11 });
      return;
    }
    if (!lamp.holder) {
      p.attack(null);
      return p.useThing(lamp, { run: true });
    }
    if (!this.inLight(game, p) || V.flat(p, lamp) > game.state.r - 1.5) return p.goTo(lamp, { run: true, near: 2 });
    const foe =
      lamp.holder.isNpc || lamp.holder === p
        ? foes[0]
        : p.data.brave === undefined
          ? ((p.data.brave = chance(0.7)), foes[0])
          : p.data.brave
            ? lamp.holder
            : foes[0];
    if (!foe) return;
    p.goTo(foe, { near: 1.3, run: p.distance(foe) > 3 });
    p.attack(foe, { error: 9, delay: 0.3 });
  },
});
