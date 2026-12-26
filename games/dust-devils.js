// Dust Devils: a cup of three kart races through a canyon. Slide through the curves for a boost.
const ITEMS = {
  turbo: { label: 'Turbo', color: '#5fe0ff' },
  tar: { label: 'Tar', color: '#7a5cff' },
  horn: { label: 'Horn', color: '#ffd23f' },
};
// The corners of each track, in the order in which one drives.
const TRACKS = [
  {
    name: 'Dusty Loop',
    way: [
      [-40, 30],
      [-52, 0],
      [-40, -32],
      [-8, -40],
      [14, -22],
      [40, -34],
      [56, -6],
      [40, 22],
      [16, 14],
      [-4, 34],
    ],
    world: {},
  },
  {
    name: 'Snake Bend',
    way: [
      [-55, 10],
      [-46, -28],
      [-24, -40],
      [-10, -14],
      [10, -10],
      [20, -38],
      [44, -38],
      [56, -12],
      [38, 8],
      [50, 32],
      [22, 44],
      [0, 22],
      [-26, 40],
    ],
    world: {
      sky: { top: '#5a3f8f', bottom: '#ff9a5c', clouds: true },
      fog: { color: '#ee9566', near: 70, far: 230 },
      sun: { color: '#ffb070', intensity: 2.8, dir: [-0.8, 0.35, 0.3] },
    },
  },
  {
    name: 'Coyote Pass',
    way: [
      [-60, -10],
      [-40, -42],
      [0, -30],
      [38, -46],
      [62, -16],
      [34, -4],
      [32, 16],
      [58, 34],
      [26, 48],
      [-6, 24],
      [-30, 46],
      [-60, 32],
      [-36, 10],
    ],
    world: {
      sky: { top: '#0d1440', bottom: '#5a4a9c', stars: true, clouds: false },
      fog: { color: '#453a7c', near: 60, far: 200 },
      sun: { color: '#cdd6ff', intensity: 2.4, dir: [0.4, 0.7, 0.3] },
      ambient: { sky: '#b9c3ff', ground: '#7a4a58', intensity: 1.7 },
    },
  },
];

// The first track is in the light of the realm; each track brings all of its own.
const DAY = {
  sky: { top: '#3f8fc9', bottom: '#ffdca8', clouds: true, stars: false },
  fog: { color: '#f3c79a', near: 70, far: 230 },
  sun: { color: '#ffe2b0', intensity: 3.2, dir: [-0.6, 0.6, 0.35] },
  ambient: { sky: '#ffe6cf', ground: '#a8603f', intensity: 1.35 },
};

defineGame({
  name: 'Dust Devils',
  about: 'Three kart races through the canyon. Hold the slide in a curve and let go for a boost, and keep a turbo for the last bend.',
  realm: 'canyon',
  rating: 'everyone',
  players: { min: 1, max: 8, fill: 6 },
  duration: 0,
  use: [race({ tracks: TRACKS, rounds: { reason: 'The cup is over' } })],
  controls: [
    { key: 'W A S D', label: 'Drive and steer' },
    { key: 'Space', label: 'Slide: let go for a boost' },
    { key: 'Click', label: 'Item' },
  ],
  devices: { phone: 'good', tablet: 'good', laptop: 'good', gamepad: 'good' },
  tags: ['racing', 'karts', 'items'],

  setup(game) {
    game.world({ move: { speed: 17, sprint: 17, gravity: 26 } });
    game.model('mesa', {
      size: [10, 10, 10],
      solid: 'cyl',
      parts: [
        { shape: 'cyl', at: [0, 1.5, 0], size: [10, 3, 10], color: 'A' },
        { shape: 'cyl', at: [0, 4.4, 0], size: [8.4, 3, 8.4], color: 'B' },
        { shape: 'cyl', at: [0, 6.6, 0], size: [7.8, 1.6, 7.8], color: 'A' },
        { shape: 'cyl', at: [0, 8.6, 0], size: [7, 2.8, 7], color: 'B' },
      ],
    });
    game.model('arrow', {
      size: [4, 0.1, 3],
      parts: [0, 1].flatMap((i) =>
        [-1, 1].map((k) => ({ at: [k * 0.75, 0.05, i * 1.3 - 0.6], size: [2, 0.08, 0.5], turn: [0, k * -38, 0], color: 'A', mat: 'glow' })),
      ),
    });
    for (let i = 0; i < 26; i++) {
      const w = rand(18, 34);
      const at = V.circle(rand(98, 130), i, 26);
      game.spawn({
        model: 'mesa',
        pos: at,
        size: [w, rand(14, 34), w],
        color: pick(['#b8553a', '#c4633f', '#a94c38']),
        color2: pick(['#d9824f', '#e09a63']),
        solid: false,
      });
    }
    for (const p of game.players) {
      const kart = game.spawn({ model: 'kart', color: p.look.shirt, color2: pick(['#ffd23f', '#fff3e0', '#5fe0ff']) });
      kart.attach(p);
      p.data = { kart, skill: rand(0.82, 0.95), lane: rand(-2.4, 2.4) };
      p.ride = 'drive';
    }
  },

  /** What stands on the road and around it. */
  onTrack(game, { track, road }) {
    const { race } = game;
    const n = road.length;
    game.clear('tar', 'box', 'pad');
    game.world({ ...DAY, ...track.world });
    const add = (o) => game.spawn(o);
    road.forEach((p, i) => {
      // Kerbs on the outside of the curves, and a line in the middle.
      const long = V.dist(p, race.at(i + 1));
      const turn = race.heading(i);
      const mid = V.add(p, V.scale(V.dir(turn), long / 2));
      const bend = race.bend(i);
      const side = V.dir(turn - 90);
      if (Math.abs(bend) > 14)
        add({
          pos: V.add(mid, V.scale(side, (Math.sign(bend) * race.wide) / 2)),
          turn,
          size: [0.7, 0.14, long + 0.5],
          color: i % 2 ? '#e4572e' : '#fff3e0',
        });
      else if (i % 2) add({ pos: V.add(mid, [0, 0.02, 0]), turn, size: [0.25, 0.05, 2.4], color: '#ffe0b0' });
    });
    // Boxes in rows, and arrows to drive over.
    for (const f of [0.22, 0.52, 0.8]) {
      const i = Math.round(f * n);
      for (const k of [-2.8, 0, 2.8])
        add({
          model: 'crate',
          pos: race.beside(i, k, 0.35),
          size: [1.1, 1.1, 1.1],
          color: '#ffd23f',
          color2: '#e4572e',
          spin: 0.3,
          bob: 0.12,
          solid: false,
          touch: true,
          tag: 'box',
        });
    }
    for (const f of [0.38, 0.68]) {
      const i = Math.round(f * n);
      add({ model: 'arrow', pos: V.add(road[i], [0, 0.07, 0]), turn: race.heading(i), size: [4, 0.1, 3], color: '#5fe0ff', touch: true, tag: 'pad' });
    }
    // Nothing stands on the road.
    let left = 70;
    for (let tries = 0; tries < 500 && left > 0; tries++) {
      const at = [rand(-86, 86), 0, rand(-76, 76)];
      const clear = (far) => !road.some((p) => Math.abs(p[0] - at[0]) < far && V.flat(p, at) < far);
      if (!clear(9.5)) continue;
      left--;
      if (chance(0.2) && clear(17)) {
        const w = rand(7, 12);
        add({ model: 'mesa', pos: at, size: [w, rand(5, 13), w], color: '#b8553a', color2: '#dd8c58', solid: true });
      } else if (chance(0.5)) add({ model: 'cactus', pos: at, size: [1.4, rand(1.8, 3), 0.8], turn: rand(360), solid: true });
      else {
        const w = rand(0.8, 2.6);
        add({ model: 'rock', pos: at, size: [w, w * 0.7, w], turn: rand(360), color: pick(['#b8653f', '#c97a4d', '#a45a40']), solid: w > 1.4 });
      }
    }
  },
  onRound(game) {
    for (const p of game.players) {
      p.speed = 1;
      Object.assign(p.data, { boost: 0, charge: 0, spun: 0, item: null });
    }
  },
  onRoundEnd(game) {
    for (const p of game.players) p.data.kart.shake = 0;
  },

  tick(game, dt) {
    if (!game.live) return;
    const lead = game.race.order(game).find((p) => !p.race.end)?.race.at ?? 0;
    for (const p of game.players) if (!p.race.end) this.drive(game, p, dt, lead);
  },

  drive(game, p, dt, lead) {
    const d = p.data;
    const off = p.race.near > game.race.wide / 2 + 0.9;
    const pace = V.len([p.vel[0], 0, p.vel[2]]);

    // Sliding fills the boost, and letting go gives it.
    const dir = V.dir(p.turn);
    const slips = Math.abs(p.vel[0] * dir[2] - p.vel[2] * dir[0]);
    if (p.input.jump && slips > 1.6 && pace > 7) {
      d.charge += dt;
      if (p.ready('smoke', 0.12))
        game.fx(d.charge > 0.55 ? 'sparks' : 'dust', V.sub(p.pos, V.scale(dir, 1)), { color: d.charge > 1.3 ? '#ff7ad9' : '#5fe0ff', size: 0.7 });
    } else if (!p.input.jump) {
      if (d.charge > 0.55) this.boost(game, p, d.charge > 1.3 ? 1.5 : 0.8);
      d.charge = 0;
    }
    if (off && pace > 5 && p.ready('dust', 0.2)) game.fx('dust', p, { color: '#e0a070', size: 1.3 });

    const boost = d.boost > game.time;
    const help = 1 + clamp((lead - p.race.at) / game.race.road.length, 0, 0.5) * 0.3;
    const speed = (p.isBot ? d.skill : 1) * help * (boost ? 1.45 : 1) * (off && !boost ? 0.5 : 1) * (d.spun > game.time ? 0.12 : 1);
    if (Math.abs(p.speed - speed) > 0.015) p.speed = speed;
    d.kart.shake = d.spun > game.time ? 0.8 : 0;
    const lean = clamp(Math.round(slips) * 1.2, 0, 7) * Math.sign(p.vel[0] * dir[2] - p.vel[2] * dir[0]);
    if (d.lean !== lean) d.kart.tilt = [0, 0, (d.lean = lean)];
  },

  boost(game, p, secs) {
    p.data.boost = game.time + secs;
    p.push(V.scale(V.dir(p.turn), 5));
    game.sound('whoosh', p);
    game.fx('smoke', V.sub(p.pos, V.scale(V.dir(p.turn), 1.2)), { size: 0.8 });
  },
  spin(game, p, by) {
    const d = p.data;
    if (d.spun > game.time - 1.5 || p.race.end) return;
    d.spun = game.time + 1.2;
    d.boost = 0;
    p.push(V.scale([p.vel[0], 0, p.vel[2]], -0.6));
    game.fx('sparks', V.add(p.pos, [0, 1.6, 0]));
    game.sound('punch', p);
    if (by && by !== p) game.feed(by.name + ' got ' + p.name);
  },

  onTouch(game, { player: p, thing: t }) {
    if (!game.live || p.race.end) return;
    if (t.tag === 'pad') this.boost(game, p, 1);
    if (t.tag === 'tar' && (p !== t.data.by || game.time > t.data.from)) {
      t.remove();
      this.spin(game, p, t.data.by);
    }
    if (t.tag !== 'box' || t.hidden) return;
    t.hidden = true;
    game.after(4, () => t.exists && (t.hidden = false));
    game.fx('sparks', t, { color: '#ffd23f' });
    game.sound('coin', p);
    if (p.data.item) return;
    // In front there is more to throw behind, and at the end more to catch up with.
    const rank = (p.race.place - 1) / Math.max(1, game.players.length - 1);
    p.data.item = rank < 0.3 ? pick(['tar', 'tar', 'horn', 'turbo']) : rank > 0.7 ? pick(['turbo', 'turbo', 'horn']) : pick(['turbo', 'tar', 'horn']);
    p.data.got = game.time;
  },

  onAction(game, { player, action }) {
    if (action === 'primary') this.useItem(game, player);
  },
  useItem(game, p) {
    const d = p.data;
    const item = d.item;
    if (!item || !game.live || p.race.end || d.spun > game.time) return;
    d.item = null;
    if (item === 'turbo') this.boost(game, p, 1.7);
    if (item === 'tar') {
      const pos = V.add(V.sub(p.pos, V.scale(V.dir(p.turn), 2)), [0, 0.03, 0]);
      const t = game.spawn({
        shape: 'cyl',
        pos: [pos[0], 0.05, pos[2]],
        size: [2.6, 0.06, 2.6],
        color: '#241c2e',
        mat: 'metal',
        touch: true,
        tag: 'tar',
        data: { by: p, from: game.time + 0.5 },
      });
      game.sound('splash', p);
      game.after(30, () => t.exists && t.remove());
    }
    if (item === 'horn') {
      game.synth(
        [
          { from: 220, to: 200, secs: 0.5, type: 'sawtooth', volume: 0.5 },
          { from: 277, to: 250, secs: 0.5, at: 0, type: 'sawtooth', volume: 0.4 },
        ],
        p,
      );
      game.fx('ring', p, { color: '#ffd23f', size: 5 });
      for (const o of game.players) if (o !== p && p.distance(o) < 7) this.spin(game, o, p);
    }
  },

  /** The kit shows the lap, the place and the map. */
  hud: (game, p) => ({ slots: p.data.item && game.live ? [{ key: 'Click', ...ITEMS[p.data.item], active: true }] : [] }),

  bot(game, bot) {
    const d = bot.data;
    const { race } = game;
    if (!game.live || bot.race.end) return bot.stop();
    if (chance(0.03)) d.lane = rand(-2.6, 2.6);
    const i = bot.race.at + 3;
    bot.goTo(race.beside(i, d.lane), { near: 0.5 });
    if (!d.item || game.time - d.got < 1.5 || !chance(0.12)) return;
    const near = game.players.some((o) => o !== bot && bot.distance(o) < 9);
    if (d.item === 'turbo' ? Math.abs(race.bend(i)) < 9 : d.item === 'tar' || near) this.useItem(game, bot);
  },
});
