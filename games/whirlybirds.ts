// Whirlybirds: helicopters over a town that sinks. Lower the rope to whoever waves, and bring them to the raft.
const { box } = PART;

const SEATS = 3;
const REACH = 9;
const TOP = 24;
const TIME = 210;
// The town: x, z, width, height, depth. What is low sinks first.
const HOUSES = [
  [-20, -14, 7, 4.5, 6],
  [-32, -4, 6, 7.5, 6],
  [-18, 12, 6, 3, 7],
  [-34, 16, 8, 5.5, 6],
  [-8, -30, 6, 8.5, 6],
  [-26, -30, 7, 3.5, 6],
  [14, -26, 7, 5.5, 7],
  [30, -20, 6, 9, 6],
  [22, -6, 6, 3.5, 6],
  [36, 2, 7, 4.5, 6],
  [20, 16, 7, 7, 6],
  [34, 22, 6, 3, 6],
  [6, 32, 8, 4.5, 6],
  [-14, 32, 6, 6.5, 6],
];

defineGame({
  name: 'Whirlybirds',
  about:
    'The town is sinking. Hang still over whoever waves until the rope has them, and fly them to the raft. Ram the others, and their passengers float away.',
  story: `
    You are helicopter pilots over a town that sinks into the sea, and people wave from the roofs and from the water.
    Aim: bring the most people to the raft before the town is under water.

    1. Everybody starts at the raft in the middle. A ring shows each pilot who is nearest, and when the rope can reach them.
    2. Hang still over somebody, and the rope pulls them up. Who drifts away too far loses them again.
    3. There are only a few seats. Fly low over the raft, and they get off one by one. A full load is worth more.
    4. The sea rises, faster and faster. Low roofs go under first, and more and more people float in the water with a ring.
    5. Ram another helicopter hard, and one of its passengers falls out, with a parachute. Then anybody can pick them up.
    6. Now and then a gust pushes everybody to the same side.

    Tense: fly home with what you have, or fill the last seat, while others would like to ram you?
    The end: near the end everybody brought to the raft counts double. When the time is up, the best score wins. Nobody is ever out.
    In teams: the points count together, and a bump between friends shakes nobody out.
    Never: somebody who drowns. One person on the ropes of two helicopters. A helicopter that crashes and is gone.
  `,
  realm: 'lagoon',
  rating: 'everyone',
  players: { min: 1, max: 8, fill: 5 },
  modes: ['alone', 'teams'],
  duration: TIME,
  use: [parachutes({ color: '#ffd23f', when: (p) => !p.data.by })],
  controls: [
    { key: 'W A S D', label: 'Fly' },
    { key: 'Space', label: 'Up' },
    { key: 'C', label: 'Down' },
  ],
  devices: { phone: 'ok', tablet: 'good', laptop: 'good', gamepad: 'good' },
  tags: ['flying', 'rescue', 'helicopters'],

  setup(game) {
    game.world({ move: { speed: 13, sprint: 13 } });
    const s: any = (game.state = { level: -0.6, drawn: -0.6, wind: null, next: 40, roofs: [] });
    // One can't dive, and people in the water stand on this. It rises with the sea.
    s.sea = game.spawn({ shape: 'none', pos: [0, -3, 0], size: [150, 1.2, 150], solid: true });
    game.spawn({ shape: 'none', pos: [0, TOP + 3, 0], size: [150, 1, 150], solid: true });
    this.town(game);
    this.raft(game);
    for (const p of game.players) {
      const i = game.players.indexOf(p);
      const at = V.circle(5.4, i, game.players.length, 0.9);
      p.data = { start: [...at, V.turn(at)], load: [], hoist: null, wild: chance(0.3) };
      p.speed = p.isBot ? 0.72 : 1;
      const color = p.look.shirt;
      p.data.heli = p.mount('fly', { model: 'helicopter', color, color2: '#fff3e0' }, [0, 0, 0], { lean: [1.1, 1.1] });
      game.spawn({ model: 'rotor', spin: 3 }).attach(p, [0, 2.3, 0], { lean: [1.1, 1.1] });
      // Only the pilot sees who is next, and when it hangs right.
      p.data.mark = game.spawn({ shape: 'ring', size: [2.6, 0.1, 2.6], mat: 'glow', hidden: true, only: p });
      p.data.rope = game.spawn({ shape: 'cyl', size: [0.07, 1, 0.07], color: '#fff3e0', hidden: true });
    }
  },
  spawnPoint: (game, player) => player.data.start,

  town(game: Game) {
    game.model('block', {
      size: [6, 6, 6],
      solid: 'box',
      parts: [
        box([0, 2.9, 0], [5.8, 5.8, 5.8], 'A'),
        box([0, 5.85, 0], [6, 0.3, 6], 'B'),
        ...[1.4, 3, 4.6].flatMap((y) =>
          [-1.7, 0, 1.7].flatMap((x) => [box([x, y, 0], [0.9, 0.9, 5.9], '#bfe6ff'), box([0, y, x], [5.9, 0.9, 0.9], '#bfe6ff')]),
        ),
      ],
    });
    for (const [x, z, w, h, d] of HOUSES) {
      const color = pick(['#f2b8a0', '#f6d186', '#a8d5ba', '#f7a072', '#e8e2d0', '#b8c8e8']);
      game.spawn({ model: 'block', pos: [x, -4, z], size: [w, h + 4, d], color, color2: '#fff3e0' });
      game.spawn({ model: pick(['barrel', 'crate', 'plant']), pos: [x + w * 0.34, h, z - d * 0.32], solid: false });
      game.state.roofs.push([x, h, z]);
    }
    // The tops of trees, a lighthouse, and islands far away.
    for (let i = 0; i < 26; i++) {
      const at = [rand(-46, 46), rand(-3, -1.6), rand(-46, 46)];
      if (V.flat(at, [0, 0, 0]) < 12 || HOUSES.some(([x, z]) => V.flat(at, [x, 0, z]) < 7)) continue;
      game.spawn({ model: chance(0.7) ? 'tree' : 'pine', pos: at, color: pick(['#5aa469', '#79b473', '#4c956c']), solid: false });
    }
    game.spawn({ model: 'lighthouse', pos: [-44, -2, -40], solid: true, light: { color: '#ffe9a8', power: 30, range: 24 } });
    for (let i = 0; i < 12; i++)
      game.spawn({ model: 'island', pos: V.circle(rand(105, 130), i, 12, -5), size: [rand(26, 44), rand(12, 24), 24], solid: false });
  },

  /** The raft in the middle floats, so everything on it goes up with the sea. */
  raft(game: Game) {
    const raft = game.spawn({ shape: 'cyl', pos: [0, -0.9, 0], size: [17, 1.2, 17], color: '#cf9d6c', pattern: 'planks', solid: true });
    const on = (o) => game.spawn({ on: raft, ...o });
    on({ shape: 'ring', pos: [0, 0.32, 0], size: [9, 0.1, 9], color: '#fff3e0' });
    for (const x of [-1.2, 1.2]) on({ pos: [x, 0.3, 0], size: [0.7, 0.08, 4], color: '#fff3e0' });
    on({ pos: [0, 0.3, 0], size: [2.4, 0.08, 0.7], color: '#fff3e0' });
    for (let i = 0; i < 12; i++) on({ shape: 'sphere', pos: V.circle(8.7, i, 12, -0.3), size: [1.3, 1, 1.3], color: i % 2 ? '#e4572e' : '#fff3e0' });
    on({ shape: 'none', pos: [0, 5, 0], size: [0.1, 0.1, 0.1], label: 'Bring them here' });
    game.state.raft = raft;
  },

  start(game) {
    game.finale(40, { text: 'The town goes under', sub: 'Everybody on the raft counts double' }, () => (game.state.rush = true));
    for (let i = 0; i < 9; i++) this.someone(game);
    game.every(2.5, () => game.npcs.length < 7 + game.players.length && this.someone(game));
  },

  /** Somebody who waits on a roof, or in the water with a ring. */
  someone(game: Game) {
    const s = game.state;
    const free = (at) => !game.npcs.some((o) => V.flat(o, at) < 3);
    const roofs = s.roofs.filter((r) => r[1] > s.level + 0.6 && free(r));
    let at = roofs.length && chance(0.7) ? pick(roofs) : null;
    for (let i = 0; !at && i < 12; i++) {
      const p = [rand(-42, 42), s.level, rand(-42, 42)];
      if (V.flat(p, [0, 0, 0]) > 14 && free(p) && !HOUSES.some(([x, z]) => V.flat(p, [x, 0, z]) < 6.5)) at = p;
    }
    if (at) this.wait(game, at, null);
  },
  /** Puts a person there. Who falls out of a helicopter has a parachute. */
  wait(game: Game, at, look) {
    const n = game.npc({ pos: V.add(at, [0, 0.1, 0]), turn: rand(360), name: ' ', ...(look && { look }) });
    n.nameHidden = true;
    n.ride = 'glide';
    n.data = { ring: null, by: null, wave: rand(0, 2) };
    return n;
  },
  leave(npc: Player) {
    npc.data.ring?.remove();
    npc.removeNpc();
  },

  tick(game, dt) {
    const s = game.state;
    // From -0.6 to 4.4, faster at the end.
    const t = 1 - (game.timeLeft ?? 0) / TIME;
    s.level = -0.6 + 5 * t * t * (1.6 - 0.6 * t);
    if (s.level - s.drawn > 0.02) {
      s.drawn = s.level;
      game.world({ water: { level: s.level } });
      s.sea.moveTo([0, s.level - 2.4, 0], 0.4);
      s.raft.moveTo([0, s.level - 0.3, 0], 0.4);
    }
    for (const n of [...game.npcs]) this.person(game, n, dt);
    this.weather(game, dt);
    for (const p of game.players) this.pilot(game, p, dt);
  },
  hud(game, p) {
    const { load } = p.data;
    return {
      objective: load.length === SEATS ? 'Full! Off to the raft' : load.length ? 'Fill the seats, or fly to the raft' : 'Hang still over somebody who waves',
      crosshair: false,
      slots: Array.from({ length: SEATS }, (_, i) => ({
        key: load[i] ? '●' : '○',
        label: load[i] ? 'Aboard' : 'Free',
        color: '#ffd23f',
        active: !!load[i],
      })),
    };
  },

  person(game: Game, n, dt: number) {
    const { level } = game.state;
    const d = n.data;
    const wet = n.onGround && n.pos[1] < level - 0.4;
    if (wet !== !!d.ring) {
      d.ring?.remove();
      d.ring = wet ? game.spawn({ shape: 'ring', size: [1.3, 0.28, 1.3], color: '#e4572e' }) : null;
      d.ring?.attach(n, [0, 0.95, 0]);
      if (wet) game.fx('splash', n);
    }
    if ((d.wave -= dt) < 0 && !d.by) {
      d.wave = rand(2.5, 4.5);
      n.emote('wave', 2.2);
    }
  },

  pilot(game: Game, p: Player, dt: number) {
    const d = p.data;
    // Beyond the town the wind turns everybody around.
    const far = V.flat(p, [0, 0, 0]);
    if (far > 54) p.push(V.scale(V.at(p), (-(far - 54) * 3 * dt) / far));

    if (d.load.length) d.mark.hidden = true;
    // Whoever is on the rope comes up first.
    d.hoist = d.hoist && this.hoist(game, p, d.hoist, dt) ? d.hoist : null;
    if (!d.hoist && far < 7.5 && p.pos[1] - game.state.level < 7 && d.load.length) return this.unload(game, p, dt);
    d.wait = 0;
    this.point(game, p);
    if (d.hoist || d.load.length >= SEATS || p.pace > 5) {
      if (!d.hoist) d.rope.hidden = true;
      return;
    }
    const n = p.nearest(game.npcs.filter((o) => !o.data.by && o.onGround && V.flat(o, p) < 2.4 && p.pos[1] - o.pos[1] > 1 && p.pos[1] - o.pos[1] < REACH));
    if (!n) return void (d.rope.hidden = true);
    n.data.by = p;
    n.ghost = true;
    d.hoist = { n, y: n.pos[1] };
    game.sound('swing', p);
  },

  /** A ring around the nearest one who waits, green when the rope can reach. */
  point(game: Game, p: Player) {
    const { mark, load, hoist } = p.data;
    const n = load.length < SEATS && !hoist ? p.nearest(game.npcs.filter((o) => !o.data.by && o.onGround)) : null;
    const far = n && V.flat(n, p) > 22;
    p.point(load.length === SEATS ? game.state.raft : far ? n : null, { up: 3 });
    mark.hidden = !n || far;
    if (mark.hidden) return;
    mark.pos = V.add(n.pos, [0, n.data.ring ? 1.3 : 0.08, 0]);
    mark.color = V.flat(n, p) < 2.4 && p.pos[1] - n.pos[1] < REACH ? '#7dff9a' : '#ffd23f';
  },

  /** Pulls somebody up. false when it is over. */
  hoist(game: Game, p: Player, h, dt: number) {
    const d = p.data;
    const { n } = h;
    h.y += dt * 4.2;
    const off = V.flat(n, p);
    // Too far to the side, and they let go.
    if (off > 4 || p.pos[1] - n.pos[1] > REACH + 3) {
      n.data.by = null;
      n.ghost = false;
      d.rope.hidden = true;
      if (!p.isBot) p.tip('Hang still until they are up');
      return false;
    }
    const at = V.lerp(n.pos, p.pos, Math.min(1, dt * 5));
    n.teleport(V.at(at, Math.min(h.y, p.pos[1])));
    const len = Math.max(0.2, p.pos[1] - h.y - 1.2);
    d.rope.hidden = false;
    d.rope.size = [0.07, len, 0.07];
    d.rope.attach(p, [0, -len + 0.3, 0]);
    if (h.y < p.pos[1] - 0.9) return true;
    d.load.push(n.look);
    this.leave(n);
    this.seats(p);
    d.rope.hidden = true;
    game.sound('coin', p);
    if (d.load.length === SEATS) p.tip('Full! Three at once give a point more');
    return false;
  },

  unload(game: Game, p: Player, dt: number) {
    const d = p.data;
    d.rope.hidden = true;
    d.wait += dt;
    if (d.wait < 0.35) return;
    d.wait = 0;
    d.full ||= d.load.length === SEATS;
    d.load.pop();
    this.seats(p);
    p.score += game.state.rush ? 2 : 1;
    game.fx('hearts', V.sub(p.pos, [0, 1, 0]), { sound: 'ding' });
    if (d.load.length) return;
    if (d.full) {
      p.score++;
      p.banner('A full load', { sub: '+1', color: '#ffd23f', secs: 1.4 });
      game.fx('confetti', p);
    }
    d.full = false;
  },
  seats(p: Player) {
    p.data.heli.label = p.data.load.length ? '●'.repeat(p.data.load.length) + '○'.repeat(SEATS - p.data.load.length) : null;
  },

  /** A gust pushes everybody to one side for a few seconds. */
  weather(game: Game, dt: number) {
    const s = game.state;
    if (s.wind) {
      for (const p of game.players) p.push(V.scale(s.wind.dir, 6 * dt));
      if (game.time > s.wind.until) s.wind = null;
      return;
    }
    if ((s.next -= dt) > 0) return;
    s.next = rand(28, 42);
    s.wind = { dir: V.dir(rand(360)), until: game.time + 4 };
    game.banner('A gust!', { sub: 'Hold on', secs: 1.4 });
    game.synth([
      { from: 300, to: 900, secs: 1.6, type: 'noise', volume: 0.5 },
      { from: 900, to: 200, secs: 2.2, type: 'noise', volume: 0.4 },
    ]);
  },

  onBump(game, { player, other, force }) {
    if (player.isNpc || other.isNpc || player.mate(other) || force < 5 || !player.ready('ram', 1.5)) return;
    game.fx('sparks', V.add(V.lerp(player.pos, other.pos, 0.5), [0, 1.2, 0]), { sound: 'punch' });
    game.shake(0.2);
    // The one who was rammed loses somebody.
    const d = other.data;
    if (!d.load.length || !other.ready('lost', 3)) return;
    const look = d.load.pop();
    d.full = false;
    this.seats(other);
    other.tip('Somebody fell out. Keep away from the others');
    this.wait(game, V.go(other.pos, rand(360), 1.6), look);
    game.feed(player.name + ' shook somebody out of ' + other.name + "'s helicopter");
  },

  bot(game, bot) {
    const d = bot.data;
    const { level } = game.state;
    const cruise = level + 12;
    if (d.hoist) return bot.stop();
    // Now and then one goes for a full helicopter.
    const prey = !d.load.length && bot.nearest(bot.foes().filter((p) => p.data.load.length));
    if (prey && V.flat(prey, bot) < 14 && d.wild && !bot.wait('ram')) return bot.goTo(prey.pos, { near: 0.2 });
    if (d.goal && (!game.npcs.includes(d.goal) || (d.goal.data.by && d.goal.data.by !== bot))) d.goal = null;
    d.goal ??= bot.claim(game.npcs.filter((n) => !n.data.by && n.onGround));
    const home = d.load.length >= SEATS || !d.goal || (d.load.length && (game.timeLeft < 25 || V.flat(bot, [0, 0, 0]) * 1.6 < V.flat(bot, d.goal)));
    if (home && !d.load.length) return bot.goTo(V.at(bot, cruise));
    const to = home ? V.at(d.start, level + 3) : V.add(d.goal.pos, [0, 4.5, 0]);
    // High on the way, and down only over the place.
    const near = V.flat(bot, to) < 5;
    bot.goTo(near ? to : V.at(to, cruise), { near: 0.4 });
  },

  /** Somebody takes over from a bot, or the other way around. */
  onSwap(game, { player }) {
    player.speed = player.isBot ? 0.72 : 1;
  },
  onDress(game, { player }) {
    player.data.heli.color = player.look.shirt;
  },

  onTimeUp(game) {
    game.end({ reason: 'The town is under water' });
  },
});
