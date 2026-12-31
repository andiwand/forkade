// Longship: one ship, one crew, and always one job more than there are hands.
const { ring, ball, box, cyl } = PART;

/** How an oar lies when nobody rows. */
const OAR = [0, 0, 27];
const FRONT = -7.2;
const BACK = 7.2;
/** How far from the middle one can stand: the ship gets narrow at both ends. */
const wide = (z) => 2.72 * (1 - (z / 8.8) ** 4);

defineGame({
  name: 'Longship',
  about:
    'Bring the ship home together. Row, bail, mend leaks, stamp out fires, steer around the ice and chop at whatever comes out of the sea. There are never enough hands. Maybe one of you does not even want to arrive.',
  story: `
    You are the crew of a longship on a rough sea, far from home, and there is always one job more than there are hands.
    Aim: bring the ship to the harbour together, before it is full of water.

    1. Rowing makes it faster, and without rowers it soon hardly moves. Water in the ship makes it slower too.
    2. Things go wrong, more and more often on the way: leaks, and lightning that sets the deck on fire. A fire that nobody
       stamps out leaves holes. So mend, stamp and bail.
    3. A big wave is announced: who doesn't duck is thrown over, and the ship takes in more water.
    4. A tentacle comes up at the side. It beats holes into the deck until somebody has chopped at it often enough.
    5. Ice ahead: somebody has to hold the rudder in time, or the ship springs leaks and nearly stops.
    6. Close to home a lighthouse comes in sight.

    Tense: row on, or first bail? Every hand at one job is missing at another. More people have more trouble, too.
    The end: at the harbour the crew has won, all of them. When the ship is full of water it sinks, and they have lost.
    Who falls into the sea is back on the ship at once, cold and stunned for a moment. Points only show who did how much.
    With a saboteur, if the host wants it and enough people play: one of them drills holes in secret, and wins when the ship sinks.
    Never: crew members who hurt each other. A wave that fills the ship to the brim by itself.
  `,
  realm: 'north',
  rating: 'everyone',
  players: { min: 1, max: 8, fill: 5 },
  duration: 0,
  settings: {
    distance: { type: 'number', label: 'Way home in metres', default: 900, min: 200, max: 2000, step: 50 },
    trouble: { type: 'choice', label: 'The sea is', default: 'rough', options: ['calm', 'rough', 'furious'] },
    saboteur: { type: 'boolean', label: 'One of you is a saboteur', default: false },
  },
  controls: [
    { key: 'Hold E', label: 'Row, bail, mend, stamp, steer' },
    { key: 'Click', label: 'Swing the axe at tentacles' },
    { key: 'C', label: 'Duck when a big wave comes' },
    { key: 'Q', label: 'Drill a hole (saboteur only)' },
  ],
  tags: ['co-op', 'survival'],

  setup(game) {
    game.killY = -2.2;
    game.world({ rock: 0.35 });
    game.spawn({ model: 'ship', pos: [0, -1.7, 0], color: '#8a5a3c', color2: '#c44536' });
    game.spawn({ shape: 'none', pos: [0, -0.4, 0], size: [5.6, 0.4, 16.4], solid: true });
    // The sides follow the hull in some straight pieces.
    const ends = [-8, -7.2, -6, -4, 0, 4, 6, 7.2, 8];
    for (const k of [-1, 1]) {
      for (let i = 1; i < ends.length; i++) {
        const [a, b] = [ends[i - 1], ends[i]].map((z) => [k * (wide(z) + 0.2), 0, z]);
        game.spawn({ shape: 'none', pos: V.scale(V.add(a, b), 0.5), turn: V.turn(a, b), size: [0.3, 0.95, V.dist(a, b) + 0.15], solid: true });
      }
      game.spawn({ shape: 'none', pos: [0, 0, k * 8.1], size: [2.4, 1.3, 0.3], solid: true });
    }
    // Water that has come in. It rises with the bar.
    const bilge = game.spawn({ shape: 'cyl', pos: [0, -0.4, 0], size: [5, 0.3, 15.4], color: '#2b6c86', mat: 'glass', solid: false });
    game.spawn({ model: 'mast', pos: [0, 0, -0.5], color: '#e8dcc4', color2: '#c44536' });
    game.block([0, 0, -0.5], [0.4, 5, 0.4], '#6b4630');
    for (const [x, z] of [
      [0, 3],
      [1, 3.4],
      [-0.9, -3.6],
    ])
      game.spawn({ model: pick(['barrel', 'crate']), pos: [x, 0, z], size: [0.7, 0.8, 0.7] });
    const s: any = (game.state = { bilge, gone: 0, speed: 1.5, water: 0, trouble: 8, ice: 30, iceHit: 0, sinking: false, level: 0 });
    // For one alone there is less to do, and a full crew is never idle.
    s.hard = { calm: 0.5, rough: 1, furious: 2 }[game.settings.trouble] * Math.min(2.7, 0.35 + 0.4 * game.players.length);
    // It turns where it goes through the side of the ship: the grip inside, the blade in the sea.
    game.model('sweep', {
      parts: [
        cyl([-1.2, 0, 0], [0.11, 5, 0.11], 'A', { turn: [0, 0, 90] }),
        cyl([1.15, 0, 0], [0.15, 0.5, 0.15], '#5c3f2a', { turn: [0, 0, 90] }),
        box([-3.9, 0, 0], [1.25, 0.06, 0.36], 'A'),
        box([-3.1, 0, 0], [0.5, 0.1, 0.2], 'A'),
        cyl([0, 0, 0], [0.34, 0.55, 0.34], '#3b2618', { turn: [0, 0, 90] }),
      ],
    });
    s.oars = [];
    for (const z of [-4.6, 1.6])
      for (const k of [-1, 1]) {
        s.oars.push(
          game.spawn({
            shape: 'ring',
            pos: [k * 1.7, 0.03, z],
            size: [0.9, 0.06, 0.9],
            color: '#d9a441',
            use: 'Row',
            hold: 2.2,
            reach: 1.4,
            emote: 'row',
            data: { job: 'row' },
          }),
        );
        game.spawn({ model: 'bench', pos: [k * 1.7, 0, z + 0.75], size: [1.3, 0.42, 0.4], color: '#8a5a3c' });
        game.spawn({
          model: 'sweep',
          pos: [k * (wide(z) + 0.1), 0.5, z],
          turn: k > 0 ? 180 : 0,
          tilt: OAR,
          color: '#a06b48',
          tag: 'oar',
          data: { k, beat: 0 },
        });
      }
    s.bails = [-1, 1].map((k) =>
      game.spawn({
        model: 'bucket',
        pos: [k * 1.9, 0, 5.4],
        size: [0.6, 0.6, 0.6],
        use: 'Bail water',
        hold: 1.7,
        color: '#5c7a89',
        emote: 'bail',
        data: { job: 'bail' },
      }),
    );
    // A steering oar at the side of the stern, with a bar to hold on to.
    game.model('helm', {
      size: [4, 2.4, 1],
      parts: [
        cyl([1.55, 0.3, 0], [0.16, 3.6, 0.16], 'A'),
        box([1.55, -1.75, 0.2], [0.12, 1.7, 0.9], 'A'),
        box([0.65, 1.35, 0], [2, 0.11, 0.11], '#6b4630', { turn: [0, 0, 14] }),
        ball([-0.35, 1.1, 0], [0.2, 0.2, 0.2], '#d9a441'),
        ring([1.55, 1.2, 0], [0.34, 0.1, 0.34], '#c9b48a'),
      ],
    });
    s.rudder = game.spawn({
      model: 'helm',
      pos: [1, 0, 6.8],
      use: 'Hold the rudder',
      hold: 2,
      color: '#8a5a3c',
      emote: 'point',
      data: { job: 'steer' },
    });
    game.spawnPoints = [
      [0, 0.1, -5.5],
      [-1.4, 0.1, -3],
      [1.4, 0.1, -3],
      [-1.2, 0.1, 0.4],
      [1.2, 0.1, 0.4],
      [-1.4, 0.1, 4.4],
      [1.4, 0.1, 4.4],
      [0, 0.1, 4.6],
    ];
    for (let i = 0; i < 5; i++) this.scenery(game, rand(-90, 70));
  },

  /** Islands and ice go by, and so the ship seems to move. */
  scenery(game: Game, z = -110) {
    const t = game.spawn({ model: pick(['island', 'iceberg', 'iceberg']), pos: [pick([-1, 1]) * rand(24, 60), -1.6, z], turn: rand(360), tag: 'scenery' });
    const k = rand(0.7, 1.5);
    t.size = V.scale(t.size, k);
    return t;
  },

  start(game) {
    const s = game.state;
    for (const p of game.players) {
      p.data = { job: null };
      p.give({ ...WEAPONS.axe, push: 0, stun: 0, damage: 1 });
    }
    if (game.settings.saboteur && game.players.length > 2) {
      s.traitor = pick(game.players);
      s.traitor.ready('drill', 15);
      s.traitor.banner('You are the saboteur', { sub: 'Sink the ship: drill holes.', color: '#ff5d5d', secs: 5 });
    }
    game.banner('Row home!', { sub: game.settings.distance + ' m to the harbour' });
    game.sound('horn');
  },

  /** The nearest place on the deck. */
  onDeck([x, , z]) {
    const to = clamp(z, FRONT, BACK - 1);
    const w = Math.min(2.1, wide(to) - 0.4);
    return [clamp(x, -w, w), 0, to];
  },

  leak(game: Game, at) {
    if (game.find('leak').length >= 9) return null;
    const pos = at ?? [rand(-1.9, 1.9), 0, rand(FRONT + 1, BACK - 1.5)];
    game.fx('splash', pos, { size: 0.8, sound: 'crack' });
    return game.spawn({
      model: 'leak',
      pos: this.onDeck(pos),
      tag: 'leak',
      use: 'Mend the leak',
      hold: 2.4,
      emote: 'hammer',
      data: { job: 'mend' },
    });
  },

  fire(game: Game) {
    const pos = this.onDeck([rand(-1.9, 1.9), 0, rand(FRONT, BACK - 2)]);
    game.fx('lightning', pos);
    game.sound('thunder');
    game.shake(0.5);
    const f = game.spawn({
      model: 'fire',
      pos,
      tag: 'fire',
      use: 'Stamp it out',
      hold: 1.6,
      light: { color: '#ff8a3c', power: 16, range: 9 },
      emote: 'angry',
      data: { job: 'stamp' },
    });
    // A fire that nobody cares about eats a hole into the deck.
    game.after(14, () => {
      if (!f.exists) return;
      f.remove();
      this.leak(game, f.pos);
      this.leak(game);
    });
  },

  /** Who doesn't duck goes for a swim, and lets the water in. */
  wave(game: Game) {
    const k = pick([-1, 1]);
    game.banner('Big wave!', { sub: 'Duck!', color: '#5fb7e5', secs: 2 });
    game.sound('horn', null, { volume: 0.6 });
    // It grows on its way, breaks at the side of the ship and falls back.
    const crest = game.spawn({ model: 'wave', pos: [k * 30, -4.2, 0], turn: k > 0 ? 0 : 180, solid: false });
    crest.moveTo([k * 6.6, -1.1, 0], 2.4);
    // Most of them see it in time.
    for (const p of game.bots) p.data.ducks = chance(0.7);
    game.after(1.7, () => game.bots.forEach((p) => p.data.ducks && (p.pose = 'crouch')));
    game.after(2.4, () => {
      crest.moveTo([k * 5.6, -6, 0], 0.9);
      crest.remove(0.9);
      for (let i = 0; i < 6; i++) game.after(i * 0.07, () => game.fx('splash', [k * (2.2 - i * 0.8), 0.3, rand(-6, 6)], { size: 1.8 }));
      game.sound('splash');
      game.shake(0.6);
      for (let z = FRONT; z < BACK; z += 3) game.fx('splash', [k * 2.6, 0.4, z], { size: 2 });
      let wet = 0;
      for (const p of game.alive) {
        if (p.isBot && p.data.ducks) p.pose = 'stand';
        if (p.isBot ? p.data.ducks : p.crouching) continue;
        wet++;
        p.hit({ dir: [-k, 0, 0], push: 9, up: 4, stun: 0.9 });
      }
      game.state.water = Math.min(99, game.state.water + 4 + (wet / game.players.length) * 16);
    });
  },

  monster(game: Game) {
    const k = pick([-1, 1]);
    const z = rand(FRONT + 1, BACK - 3);
    const t = game.spawn({
      model: 'tentacle',
      pos: [k * 3.7, -5, z],
      turn: k > 0 ? 90 : -90,
      color: '#6d3b6e',
      solid: false,
      tag: 'tentacle',
      data: { hp: 4, k, slam: game.time + 5, z },
    });
    t.moveTo([k * 3.5, -1.4, z], 1.2);
    game.fx('splash', [k * 3.6, -0.8, z], { size: 2.5, sound: 'roar' });
    game.banner('Something is alongside!', { sub: 'Chop it', color: '#c77dff', secs: 2 });
  },

  tick(game, dt) {
    const s = game.state;
    if (s.sinking) return;
    s.speed = Math.max(0.8, s.speed - s.speed * 0.16 * dt);
    const drag = 1 - s.water / 200;
    s.gone += s.speed * drag * dt;
    const leaks = game.find('leak').length;
    s.water = clamp(s.water + (leaks * 1.15 * s.hard + 0.15) * dt, 0, 100);

    s.trouble -= dt;
    if (s.trouble <= 0) {
      const way = s.gone / game.settings.distance;
      s.trouble = (rand(6, 10) * (1.1 - way * 0.55)) / s.hard / (0.66 + game.players.length * 0.1);
      const r = rand(1);
      if (r < 0.36) this.leak(game);
      else if (r < 0.58) this.fire(game);
      else if (r < 0.78) this.wave(game);
      else if (game.find('tentacle').length < 2) this.monster(game);
    }

    this.stroke(game, dt);

    // Ice ahead: somebody has to hold the rudder in time.
    s.ice -= dt;
    if (s.ice <= 0 && !s.berg) {
      s.berg = game.spawn({ model: 'iceberg', pos: [0, -1.8, -75], size: [9, 7, 8] });
      s.berg.moveTo([0, -1.8, -16], 9);
      s.iceHit = game.time + 9;
      s.steered = false;
      game.banner('Ice ahead!', { sub: 'To the rudder!', color: '#bfe9ff', secs: 3 });
      game.sound('bell');
    }
    if (s.berg && game.time > s.iceHit) {
      const b = s.berg;
      s.berg = null;
      s.ice = rand(26, 42) / s.hard;
      if (s.steered) {
        b.moveTo([pick([-1, 1]) * 16, -1.8, 60], 11);
        b.remove(11);
      } else {
        game.fx('explosion', [0, 0, -9], { size: 4, color: '#dff4ff' });
        game.sound('explosion');
        game.shake(1);
        b.remove();
        for (let i = 0; i < 3; i++) this.leak(game, [rand(-2, 2), 0, FRONT + rand(0, 3)]);
        for (const p of game.alive) p.push([0, 4, 7]);
        s.speed *= 0.3;
      }
    }

    for (const t of game.find('tentacle')) {
      if (game.time < t.data.slam) continue;
      t.data.slam = game.time + 5.5;
      const x = t.data.k * 1.6;
      t.during(0.5, { tilt: [62, 0, 0] });
      game.after(0.25, () => {
        if (!t.exists) return;
        game.sound('punch', [x, 0, t.data.z]);
        game.shake(0.5);
        this.leak(game, [x, 0, t.data.z]);
        for (const p of game.alive)
          if (V.flat(p, [x, 0, t.data.z]) < 2) {
            p.push([-t.data.k * 7, 4, 0]);
            p.stun(0.8);
          }
      });
    }

    for (const t of game.find('scenery')) {
      const z = t.pos[2] + s.speed * 1.7 * dt;
      if (z > 95) {
        t.remove();
        this.scenery(game);
      } else t.pos = [t.pos[0], t.pos[1], z];
    }

    const level = Math.round(s.water / 5);
    if (level !== s.level) {
      s.level = level;
      s.bilge.moveTo([0, -0.36 + s.water * 0.004, 0], 0.8);
      game.world({ water: { level: -1.1 + s.water * 0.0085, waves: 0.8 + s.hard * 0.2 } });
    }
    const left = Math.max(0, Math.ceil(game.settings.distance - s.gone));
    if (left < 130 && !s.light) {
      s.light = game.spawn({ model: 'lighthouse', pos: [17, -1.6, -110], light: { color: '#ffe9a8', power: 40, range: 40 } });
      s.light.moveTo([17, -1.6, -14], (110 / Math.max(2, s.speed)) * 1.1);
      game.banner('Land!', { sub: 'Nearly home', color: '#ffe9a8' });
    }
    if (left <= 0) {
      s.sinking = true;
      const crew = game.players.filter((p) => p !== s.traitor);
      game.end({ winners: crew, reason: s.traitor ? 'Home, although ' + s.traitor.name + ' did not want to be' : 'Home at last' });
    } else if (s.water >= 100) {
      s.sinking = true;
      game.world({ water: { level: 0.7 }, rock: 0.9 });
      game.sound('splash');
      game.end({ winners: s.traitor ? [s.traitor] : [], reason: 'The ship went down ' + left + ' m from home' });
    }
  },

  /** Oars go back through the air and forward through the water while somebody rows. */
  stroke(game: Game, dt: number) {
    const s = game.state;
    for (const o of game.find('oar')) {
      const d = o.data;
      const rower = game.alive.some((p) => p.busy && V.flat(p, [d.k * 1.7, 0, o.pos[2]]) < 1.4);
      if (!rower && !d.beat) continue;
      d.beat += dt * 3.6;
      // The last stroke goes on to its end.
      if (d.beat > Math.PI * 2) d.beat = rower ? d.beat - Math.PI * 2 : 0;
      o.tilt = d.beat ? [0, d.k * -20 * Math.sin(d.beat), OAR[2] - 9 * (1 - Math.cos(d.beat))] : OAR;
    }
    const held = game.alive.some((p) => p.busy && V.flat(p, s.rudder) < 1.6);
    const turn = held ? 16 : 0;
    if (s.rudder.turn !== turn) s.rudder.moveTo(s.rudder.pos, 0.5, turn);
  },

  onUse(game, { player, thing }) {
    const s = game.state;
    const job = thing.data.job;
    player.score += 1;
    if (job === 'row') {
      s.speed = Math.min(9, s.speed + 1.5);
      game.sound('splash', player, { volume: 0.4 });
    } else if (job === 'bail') {
      s.water = Math.max(0, s.water - 7);
      game.fx('splash', [Math.sign(player.pos[0]) * 3.6, 0.3, player.pos[2]], { size: 0.8, sound: 'splash' });
    } else if (job === 'mend' || job === 'stamp') {
      thing.remove();
      game.fx(job === 'mend' ? 'dust' : 'smoke', thing.pos, { sound: job === 'mend' ? 'hammer' : 'pop' });
      player.score += 1;
    } else if (job === 'steer') {
      if (s.berg && !s.steered) {
        s.steered = true;
        s.berg.moveTo([14, -1.8, -16], Math.max(1, s.iceHit - game.time));
        game.banner(player.name + ' steers around the ice', { color: '#9be37a', secs: 2 });
        player.score += 3;
      } else player.tip('Steady as she goes');
    }
  },

  /** Whoever takes the place of the saboteur has to know. */
  onSwap(game, { player }) {
    if (player === game.state.traitor) player.banner('You are the saboteur', { sub: 'Sink the ship: drill holes.', color: '#ff5d5d', secs: 5 });
  },

  onAction(game, { player, action }) {
    if (action === 'primary') this.chop(game, player);
    if (action === 'ability' && player === game.state.traitor) {
      if (player.wait('drill')) return player.tip('The drill is hot: ' + Math.ceil(player.wait('drill')) + ' s');
      // The points come at the end: everybody would see them.
      if (this.leak(game, player.pos) && player.ready('drill', 22)) game.state.drilled = (game.state.drilled ?? 0) + 1;
    }
  },

  chop(game: Game, p: Player) {
    if (!p.ready('chop', 0.7)) return;
    const t = game.find('tentacle').find((x) => V.flat(x, p) < 3 && Math.abs(x.data.z - p.pos[2]) < 1.8);
    if (!t) return;
    t.data.hp--;
    game.fx('paint', [t.data.k * 2.9, 1, t.data.z], { color: '#6d3b6e', sound: 'squish' });
    t.during(0.3, { shake: 0.5 });
    if (t.data.hp > 0) return;
    p.score += 4;
    game.feed(p.name + ' drove it off (+4)');
    game.sound('roar', p);
    t.data.slam = Infinity;
    t.tag = 'dying';
    t.moveTo([t.data.k * 4, -7, t.data.z], 1.2);
    t.remove(1.3);
  },

  // Nobody hurts the crew.
  onHit: () => false,

  onFall(game, { player }) {
    game.fx('splash', player, { size: 1.5, sound: 'splash' });
    player.revive([rand(-1, 1), 0.1, 6]);
    player.stun(1.6);
    player.say('Brrr!');
  },

  hud(game, p) {
    const s = game.state;
    const bad = p === s.traitor;
    return {
      objective: bad ? 'Sink the ship, and let nobody notice' : 'Bring the ship home',
      slots: bad ? [{ key: 'Q', label: 'Drill a hole', color: '#ff5d5d', active: !p.wait('drill') }] : [],
      off: { Q: !bad && 'Only a saboteur has a drill' },
      bars: [
        {
          label: Math.max(0, Math.ceil(game.settings.distance - s.gone)) + ' m to go',
          value: Math.round(s.gone),
          max: game.settings.distance,
          color: '#d9a441',
        },
        { label: 'Water in the ship', value: Math.round(s.water), max: 100, color: s.water > 60 ? '#ff5d5d' : '#5fb7e5' },
        { label: 'Speed', value: Math.round(s.speed * 4) / 4, max: 9, color: '#9be37a' },
      ],
    };
  },

  jobs(game: Game) {
    const s = game.state;
    return [...game.find('fire'), ...game.find('leak'), ...(s.berg && !s.steered ? [s.rudder] : []), ...s.bails, ...s.oars];
  },

  bot(game, p) {
    const s = game.state;
    if (p.pose === 'crouch') return p.stop();
    if (s.traitor === p && !p.wait('drill') && chance(0.03)) return this.onAction(game, { player: p, action: 'ability' });
    const old = p.data.job;
    const beast = p.claim(game.find('tentacle'));
    if (beast) {
      p.data.job = beast;
      const to = [beast.data.k * 1.7, 0, beast.data.z];
      p.goTo(to, { run: true, near: 0.6 });
      p.lookAt(V.add(beast.pos, [0, 2, 0]));
      if (V.flat(p, to) < 1.4) {
        p.press('primary');
        this.chop(game, p);
      }
      return;
    }
    if (old && old.exists && p.busy) return void p.claim([old]);
    const worth = (t) => {
      const j = t.data.job;
      const base = j === 'steer' ? 60 : j === 'stamp' ? 40 : j === 'mend' ? 34 : j === 'bail' ? s.water * 0.9 : 22 - s.speed;
      return base - p.distance(t) * 1.4;
    };
    const best = p.claim(this.jobs(game), worth);
    if (!best) return p.wander({ around: [0, 0, 0], radius: 3 });
    p.data.job = best;
    p.useThing(best, { run: true });
  },
});
