// Last Light: one lantern in a dark forest, and it burns down. Somebody has to go out and get wood.
const GOAL = 'Stay in the light. Bring wood, or carry the lantern to the blue fire.';
/** Seconds that somebody keeps the lantern before others can take it over. */
const KEEP = 10;

defineGame({
  name: 'Last Light',
  about:
    'It is a very dark night, there is one lantern, and it burns down. Whoever carries it scores and leads the way. The others go out into the dark for wood, not too far, because something waits there. Bring the light to the fire that calls, and everybody in it scores.',
  story: `
    You are lost in a dark forest with one lantern, and it burns down.
    Aim: most points when the sun comes up. But nobody gets them without the light, so everybody needs the others.

    1. Who carries the lantern scores all the time and leads the way, but walks slower. After a while others may take it over.
    2. The light gets smaller. Wood makes it bigger again, and lies a few steps out in the dark. Who brings it scores.
    3. In the dark one loses health, and wraiths wait there. They don't dare to go into the light.
    4. Now and then a cold fire far out calls. Who brings the lantern there scores a lot, and everybody else in the light a little.
    5. Twice something else wakes up, and the light burns faster.

    Tense: how far do I go for the wood? Does the leader wait for me?
    The end: the sun comes up after a fixed time. Who was lost in the dark is soon back, near the lantern.
    Never: fighting each other. A lantern that nobody can reach, or that goes out for good.
  `,
  realm: 'nightwood',
  players: { min: 1, max: 8, fill: 6 },
  duration: 180,
  respawn: 4,
  use: [bounds({ radius: 24 }), zone({ from: (game) => game.settings.radius, seconds: null, damage: (game) => game.settings.dark, heal: 6, color: '#ffb454' })],
  settings: {
    radius: { type: 'number', label: 'Radius of the light', default: 9, min: 5, max: 16, step: 1 },
    burn: { type: 'number', label: 'Metres of light that burn down in 10 seconds', default: 2.5, min: 0.5, max: 8, step: 0.5 },
    dark: { type: 'number', label: 'Damage in the dark per second', default: 6, min: 1, max: 40, step: 1 },
    wraiths: { type: 'number', label: 'Wraiths', default: 3, min: 0, max: 12, step: 1 },
  },
  controls: [
    { key: 'E', label: 'Take the lantern, or wood' },
    { key: 'Click', label: 'Take over the lantern from who has it, or throw what you hold' },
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
    game.spawnPoints = V.ring(5.5, 8, 0.1);
    const fires = V.ring(16, 4, 0, 0.35);
    const avoid = [...ruins, ...game.spawnPoints, ...fires];
    game.scatter(['pine', 'pine', 'deadtree'], 26, { radius: 21, inner: 5, gap: 3, avoid, color: '#2f5a45' });
    game.scatter(['pine', 'pine', 'rock'], 70, { radius: 36, inner: 23, gap: 1.9, color: '#264a3a' });
    game.scatter(['rock', 'stump'], 12, { radius: 19, inner: 4, gap: 3, avoid });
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
    for (const p of game.players) Object.assign(p, { maxHp: 100, hp: 100, speed: 0.92 });
  },

  /** A free place so far from the lantern, not outside of the forest. */
  near: (game: Game, inner, radius) => game.freePlace({ at: game.state.lamp, inner, radius, up: 0.1, tries: 30, where: (p) => V.flat(p, [0, 0, 0]) < 21 }),

  // --- Wood lies in the dark, a few steps outside the light. ---
  wood(game: Game) {
    const pos = this.near(game, game.zone.radius + 1.5, game.zone.radius + 6);
    game.spawn({
      ...{ model: 'log', pos: pos ?? V.circle(12, rand(1), 1, 0.1), size: [0.8, 0.3, 0.3], carry: true, reach: 2.2, tag: 'wood', label: 'Wood' },
      light: { color: '#9be37a', power: 3, range: 3 },
    });
  },
  /** Wood that comes near the lantern goes into the flame, carried or thrown. */
  feed(game: Game) {
    const { lamp } = game.state;
    for (const t of game.find('wood')) {
      const p = (t.data.by = t.holder ?? t.data.by);
      if (!p || p.isNpc || V.flat(t.holder ?? t, lamp) > 2.6) continue;
      if (t.holder) p.drop();
      t.remove();
      p.gain(4);
      game.zone.radius = Math.min(game.settings.radius, game.zone.radius + 2.5);
      game.fx('sparks', lamp, { color: '#ff9b42', sound: 'powerup', volume: 0.5 });
      game.after(3, () => this.wood(game));
    }
  },

  // --- Four cold fires far out in the dark. One of them calls, and wants the lantern. ---
  fires(game: Game, places) {
    const s = game.state;
    s.fires = places.map((pos) => ({
      logs: game.spawn({ model: 'campfire', pos, solid: false }),
      beam: game.spawn({ shape: 'cyl', pos, size: [0.5, 14, 0.5], color: '#5fe0ff', mat: 'ghost', hidden: true }),
    }));
  },
  call(game: Game) {
    const s = game.state;
    s.fire = s.burnt = pick(s.fires.filter((f) => f !== s.burnt));
    s.fire.beam.hidden = false;
    s.fire.logs.label = 'Bring the light';
    s.fire.logs.light = { color: '#5fe0ff', power: 14, range: 8 };
    game.sound('bell', s.fire.logs);
  },
  kindle(game: Game, p: Player) {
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
    game.fx('ring', f.logs, { size: 3, color: '#ffb454', sound: 'powerup' });
    game.banner(p.name + ' lights the fire', { sub: 'Everybody in the light scores', color: '#ffb454', secs: 2.5 });
    game.after(14, () => {
      this.call(game);
      f.logs.light = null;
    });
  },

  start(game) {
    for (let i = 0; i < Math.max(3, Math.ceil(game.players.length * 0.7)); i++) this.wood(game);
    for (let i = 0; i < game.settings.wraiths; i++) this.wraith(game);
    game.after(15, () => this.call(game));
    // The night gets worse.
    for (const k of [1, 2])
      game.after((this.duration * k) / 3, () => {
        if (!game.settings.wraiths) return;
        this.wraith(game);
        game.banner('Something else has woken up', { sub: 'And the light burns faster', color: '#5fe0ff', secs: 2.2 });
        game.sound('roar', null, { volume: 0.4 });
      });
    game.every(0.2, () => game.npcs.forEach((n) => this.haunt(game, n)));
    game.every(1, () => {
      const p = game.state.lamp.holder;
      if (p && !p.isNpc) {
        p.score += 1;
        p.sound('tick', { volume: 0.3 });
      }
    });
  },

  wraith(game: Game) {
    const n = game.npc({
      pos: V.circle(20, rand(1), 1, 0.1),
      look: { skin: '#0a0f18', shirt: '#0a0f18', pants: '#0a0f18', accent: '#5fe0ff', hair: 'none', hat: 'none', face: 'grumpy', back: 'cape', shape: 'tall' },
    });
    n.maxHp = n.hp = 60;
    n.glow = '#3fb6d8';
    n.speed = 0.75;
    n.give({ kind: 'melee', damage: 22, range: 1.6, cooldown: 2, push: 5, stun: 0.1 });
  },

  spawnPoint(game) {
    if (!game.playing) return null;
    const [x, , z] = game.state.lamp.pos;
    return this.near(game, 2.5, 5) ?? [x, 0.2, z];
  },

  tick(game, dt) {
    const { lamp } = game.state;
    const { zone } = game;
    zone.at = lamp.pos;
    zone.radius = Math.max(3, zone.radius - (game.settings.burn / 10) * lerp(0.8, 1.6, 1 - game.timeLeft / this.duration) * (lamp.holder ? 1 : 1.6) * dt);
    this.feed(game);
    const { fire } = game.state;
    if (fire && lamp.holder && !lamp.holder.isNpc && V.flat(lamp.holder, fire.logs) < 2.4) this.kindle(game, lamp.holder);
    const range = Math.round(zone.radius * 5) / 5;
    if (range !== game.state.range) {
      game.state.range = range;
      lamp.light = { color: '#ffb454', power: 14 + range * 3, range: range * 1.9 };
    }
  },

  hud(game, p) {
    const by = game.state.lamp?.holder;
    const off = { Click: !p.holding && !(by && p.distance(by) < 2.4) && 'Get close to who has the lantern, or take some wood to throw' };
    return game.inZone(p) ? { objective: GOAL, off } : { objective: 'Back into the light!', dark: 0.35, off };
  },

  /** A wraith goes for who has left the light, and doesn't dare to go in. */
  haunt(game: Game, n) {
    if (!n.alive) return;
    if (game.inZone(n)) {
      n.attack(null);
      return n.flee(game.state.lamp);
    }
    const prey = n.nearest(game.alive.filter((p) => !game.inZone(p)));
    if (prey) {
      n.goTo(prey, { near: 1.2, run: true });
      n.attack(prey, { error: 5 });
    } else {
      const c = game.state.lamp.pos;
      n.wander({ around: V.add(V.at(c), V.circle(game.zone.radius + 4, rand(1), 1)), radius: 2 });
    }
  },

  /** Nobody fights here: a click close to whoever has the lantern takes it over, after a while. */
  onAction(game, { player, action }) {
    const { lamp } = game.state;
    const p = lamp.holder;
    if (action !== 'primary' || player.holding || !p || p === player || player.distance(p) > 2.4 || !player.ready('take', 1)) return;
    const wait = Math.ceil(KEEP - (game.time - game.state.since));
    if (wait > 0) return player.tip(p.name + ' has just got it. ' + wait + ' s');
    p.drop();
    p.speed = 0.92;
    player.pickUp(lamp);
    this.lead(game, player);
    game.sound('whoosh', player);
    game.feed(player.name + ' leads the way now');
  },

  onPickup(game, { player, thing }) {
    if (thing !== game.state.lamp) return;
    this.lead(game, player);
    game.sound('powerup', player);
  },
  lead(game: Game, player: Player) {
    game.state.since = game.time;
    player.speed = 0.8;
  },
  onDrop(game, { player }) {
    player.speed = 0.92;
  },

  onDeath(game, { player }) {
    if (player.isNpc) return;
    player.speed = 0.92;
    game.feed(player.name + ' was lost in the dark');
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
    const { lamp, fire, since } = game.state;
    const d = (p.data ??= {});
    if (p.holding === lamp) {
      // A leader waits for the others, and goes to the fire when the flame is big enough.
      if (fire && game.zone.radius > game.settings.radius * 0.55) return p.goTo(fire.logs, { near: 1.5 });
      return p.wander({ around: [0, 0, 0], radius: 9 });
    }
    if (p.holding) return p.goTo(lamp, { near: 1.5, run: true });
    if (!lamp.holder) return p.useThing(lamp, { run: true });
    const edge = V.flat(p, lamp) - game.zone.radius;
    if (edge > 7 || (edge > -1 && p.hp < 55)) d.wood = null;
    if (d.wood?.exists && !d.wood.holder && p.hp > 50) return p.useThing(d.wood, { run: true });
    d.wood = null;
    if (edge > -1.5) return p.goTo(lamp, { run: true, near: 2.5 });
    if (p.hp > 85 && p.ready('dare', 4) && chance(0.6)) {
      d.wood = p.claim(game.find('wood').filter((t) => !t.holder && V.flat(t, lamp) < game.zone.radius + 7));
      if (d.wood) return;
    }
    if (game.time - since > KEEP + 5 && p.ready('lead', 6) && chance(0.2)) d.lead = game.time + 4;
    if (d.lead > game.time) {
      p.goTo(lamp.holder, { near: 1.5 });
      if (p.distance(lamp.holder) < 2.2) p.press('primary');
    } else p.wander({ around: lamp, radius: Math.max(2, game.zone.radius - 2.5) });
  },
});
