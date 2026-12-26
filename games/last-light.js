// Last Light: only the lantern keeps the dark away. Whoever carries it scores, but can't fight.
const GOAL = 'Stay in the light. Carry the lantern to score, best to the blue fire.';

defineGame({
  name: 'Last Light',
  about:
    'It is a very dark night, and there is one lantern. Outside its light you do not last long. Carry it to score, but then your hands are full, and everybody else has a club. On the ground the flame shrinks, so somebody has to. Bring the light to the fire that calls, and everybody in it scores.',
  realm: 'nightwood',
  players: { min: 1, max: 8, fill: 6 },
  duration: 160,
  respawn: 4,
  use: [bounds({ radius: 24 }), zone({ from: (game) => game.settings.radius, seconds: null, damage: (game) => game.settings.dark, heal: 4, color: '#ffb454' })],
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
    const fires = [0, 1, 2, 3].map((i) => V.circle(16, i + 0.35, 4));
    const avoid = [...ruins, ...game.spawnPoints, ...fires];
    game.scatter(['pine', 'pine', 'deadtree'], 26, { radius: 21, inner: 5, gap: 3, avoid, color: '#2f5a45' });
    game.scatter(['pine', 'pine', 'rock'], 70, { radius: 36, inner: 23, gap: 1.9, color: '#264a3a' });
    game.scatter(['rock', 'stump', 'log'], 12, { radius: 19, inner: 4, gap: 3, avoid });
    game.scatter(['mushroom', 'bush'], 26, { radius: 22, inner: 2, gap: 1.6, avoid: game.spawnPoints, color: '#3f7a5a' });
    game.state = {
      lamp: game.spawn({
        model: 'lantern',
        pos: [0, 0.1, 0],
        carry: true,
        stay: 23,
        bounce: 0.3,
        reach: 2.4,
        label: 'Lantern',
        light: { color: '#ffb454', power: 40, range: 17 },
      }),
    };
    this.fires(game, fires);
    for (const p of game.players) p.maxHp = p.hp = 100;
  },

  // --- Four cold fires far out in the dark. One of them calls, and wants the lantern. ---
  fires(game, places) {
    const s = game.state;
    s.fires = places.map((pos) => ({
      logs: game.spawn({ model: 'campfire', pos, solid: false }),
      beam: game.spawn({ shape: 'cyl', pos, size: [0.5, 14, 0.5], color: '#5fe0ff', mat: 'ghost', hidden: true }),
    }));
  },
  call(game) {
    const s = game.state;
    s.fire = s.burnt = pick(s.fires.filter((f) => f !== s.burnt));
    s.fire.beam.hidden = false;
    s.fire.logs.label = 'Bring the light';
    s.fire.logs.light = { color: '#5fe0ff', power: 14, range: 8 };
    game.sound('bell', s.fire.logs);
  },
  kindle(game, p) {
    const s = game.state;
    const f = s.fire;
    s.fire = null;
    f.beam.hidden = true;
    f.logs.label = null;
    f.logs.light = { color: '#ff9b42', power: 26, range: 13 };
    p.score += 8;
    for (const o of game.alive) if (o !== p && game.inZone(o)) o.score += 2;
    game.zone.radius = game.settings.radius;
    game.fx('sparks', f.logs, { size: 2, color: '#ff9b42' });
    game.fx('ring', f.logs, { size: 3, color: '#ffb454' });
    game.sound('powerup', f.logs);
    game.banner(p.name + ' lights the fire', { sub: 'Everybody in the light scores', color: '#ffb454', secs: 2.5 });
    game.after(6, () => {
      this.call(game);
      f.logs.light = null;
    });
  },

  start(game) {
    for (const p of game.players) p.give({ ...WEAPONS.club, damage: 26, push: 9 });
    for (let i = 0; i < game.settings.wraiths; i++) this.wraith(game);
    game.hud({ objective: GOAL });
    game.after(8, () => this.call(game));
    game.every(0.2, () => game.npcs.forEach((n) => this.haunt(game, n)));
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

  tick(game, dt) {
    const { lamp } = game.state;
    const { zone } = game;
    zone.at = lamp.pos;
    zone.radius = clamp(zone.radius + (lamp.holder ? 2.5 : -0.55) * dt, 3, game.settings.radius);
    const { fire } = game.state;
    if (fire && lamp.holder && !lamp.holder.isNpc && V.flat(lamp.holder, fire.logs) < 2.4) this.kindle(game, lamp.holder);
    const range = Math.round(zone.radius * 5) / 5;
    if (range !== game.state.range) {
      game.state.range = range;
      lamp.light = { color: '#ffb454', power: 14 + range * 3, range: range * 1.9 };
    }
  },

  onZone(game, { player, inside }) {
    player.hud({ objective: inside ? GOAL : 'Back into the light!', dark: inside ? 0 : 0.35 });
  },

  /** A wraith goes for who has left the light, and doesn't dare to go in. */
  haunt(game, n) {
    if (!n.alive) return;
    if (game.inZone(n)) {
      n.attack(null);
      return n.flee(game.state.lamp);
    }
    const prey = game.alive.filter((p) => !game.inZone(p)).sort((a, b) => n.distance(a) - n.distance(b))[0];
    if (prey) {
      n.goTo(prey, { near: 1.2, run: true });
      n.attack(prey, { error: 5 });
    } else {
      const c = game.state.lamp.pos;
      n.wander({ around: V.add([c[0], 0, c[2]], V.circle(game.zone.radius + 4, rand(1), 1)), radius: 2 });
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
      } else if (game.state.fire) p.goTo(game.state.fire.logs, { near: 1.5 });
      else p.wander({ around: [0, 0, 0], radius: 11 });
      return;
    }
    if (!lamp.holder) {
      p.attack(null);
      return p.useThing(lamp, { run: true });
    }
    if (!game.inZone(p) || V.flat(p, lamp) > game.zone.radius - 1.5) return p.goTo(lamp, { run: true, near: 2 });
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
