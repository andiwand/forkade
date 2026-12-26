// Dust Devils: a cup of three kart races through a canyon. Slide through the curves for a boost.
const WIDE = 9;
const STEP = 5;
const POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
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

/** A smooth closed way through the corners, with a point every few metres. */
function smooth(way) {
  const n = way.length;
  const fine = way.flatMap((_, i) => {
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => way[(i + k + n) % n]);
    return Array.from({ length: 40 }, (_, j) => {
      const t = j / 40;
      return [0, 1].map(
        (x) => 0.5 * (2 * b[x] + (c[x] - a[x]) * t + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * t * t + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * t ** 3),
      );
    });
  });
  const out = [];
  let far = STEP;
  fine.forEach((p, i) => {
    const q = fine[(i + fine.length - 1) % fine.length];
    far += Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (far < STEP) return;
    far -= STEP;
    out.push([p[0], 0, p[1]]);
  });
  return out;
}

defineGame({
  name: 'Dust Devils',
  about: 'Three kart races through the canyon. Hold the slide in a curve and let go for a boost, and keep a turbo for the last bend.',
  realm: 'canyon',
  rating: 'everyone',
  players: { min: 1, max: 8, fill: 6 },
  duration: 0,
  use: [rounds({ count: 3, banner: false, pause: 5, reason: 'The cup is over' })],
  settings: { laps: { type: 'number', label: 'Laps', default: 3, min: 1, max: 6, step: 1 } },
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
    game.state = { parts: [], road: [], go: false, done: [], hud: 0 };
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
      p.frozen = true;
    }
    this.track(game, TRACKS[0]);
    this.line(game);
  },

  /** Builds the road, and what stands around it. */
  track(game, { way, world }) {
    const s = game.state;
    for (const t of [...s.parts, ...game.find('tar')]) t.remove();
    s.parts = [];
    s.road = this.road = smooth(way);
    game.world(world);
    const add = (o) => s.parts.push(game.spawn(o));
    const road = s.road;
    const n = road.length;
    road.forEach((p, i) => {
      const q = road[(i + 1) % n];
      const mid = V.lerp(p, q, 0.5);
      const turn = V.turn(p, q);
      add({ shape: 'cyl', pos: V.add(p, [0, 0.01, 0]), size: [WIDE, 0.05, WIDE], color: '#6b5a58' });
      add({ pos: V.add(mid, [0, 0.01, 0]), turn, size: [WIDE, 0.05, V.dist(p, q) + 0.1], color: '#6b5a58' });
      // Kerbs on the outside of the curves, and a line in the middle.
      const bend = this.bend(i);
      const side = V.dir(turn - 90);
      if (Math.abs(bend) > 14)
        add({
          pos: V.add(mid, V.scale(side, (Math.sign(bend) * WIDE) / 2)),
          turn,
          size: [0.7, 0.14, V.dist(p, q) + 0.5],
          color: i % 2 ? '#e4572e' : '#fff3e0',
        });
      else if (i % 2) add({ pos: V.add(mid, [0, 0.02, 0]), turn, size: [0.25, 0.05, 2.4], color: '#ffe0b0' });
    });
    // The start: a chequered line under an arch.
    const turn = this.heading(0);
    const right = V.dir(turn - 90);
    for (let i = 0; i < 9; i++)
      for (const k of [0, 1])
        add({
          pos: V.add(V.add(road[0], V.scale(right, i - 4)), V.scale(V.dir(turn), k)),
          turn,
          size: [1, 0.09, 1],
          color: (i + k) % 2 ? '#ffffff' : '#22222c',
        });
    for (const k of [-1, 1]) add({ shape: 'cyl', pos: V.add(road[0], V.scale(right, k * 5.6)), size: [0.7, 6, 0.7], color: '#fff3e0', solid: true });
    add({ pos: V.add(road[0], [0, 5, 0]), turn, size: [12.4, 1.3, 0.5], color: '#e4572e', label: 'Start' });
    // Boxes in rows, and arrows to drive over.
    for (const f of [0.22, 0.52, 0.8]) {
      const i = Math.round(f * n);
      const out = V.dir(this.heading(i) - 90);
      for (const k of [-2.8, 0, 2.8])
        add({
          model: 'crate',
          pos: V.add(road[i], V.add(V.scale(out, k), [0, 0.35, 0])),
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
      add({ model: 'arrow', pos: V.add(road[i], [0, 0.07, 0]), turn: this.heading(i), size: [4, 0.1, 3], color: '#5fe0ff', touch: true, tag: 'pad' });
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
  /** Where the road goes at a point, as a turn. */
  heading(i) {
    const { road } = this;
    const n = road.length;
    return V.turn(road[(i + n * 9) % n], road[(i + n * 9 + 1) % n]);
  },
  /** How much it turns there, in degrees: more than 0 to the left. */
  bend(i) {
    const d = (this.heading(i + 1) - this.heading(i - 1)) / 57.3;
    return Math.atan2(Math.sin(d), Math.cos(d)) * 57.3;
  },

  /** Everybody behind the line, two by two. Who is last in the cup starts in front. */
  line(game) {
    const { road } = game.state;
    const n = road.length;
    const order = [...game.players].sort((a, b) => a.score - b.score || a.data.skill - b.data.skill);
    for (const p of game.players) {
      const place = order.indexOf(p);
      const back = n - 1 - Math.floor(place / 2);
      const turn = this.heading(back);
      const at = V.add(road[back], V.scale(V.dir(turn - 90), place % 2 ? 2 : -2));
      Object.assign(p.data, { at: back - n, from: back - n, end: 0, boost: 0, charge: 0, spun: 0, item: null, lost: 0, still: 0, lap: 0 });
      p.data.start = [at[0], 0.05, at[2], turn];
    }
  },
  spawnPoint: (game, player) => player.data.start,

  onRound(game, { round }) {
    const s = game.state;
    const track = TRACKS[(round - 1) % TRACKS.length];
    if (round > 1) {
      this.track(game, track);
      this.line(game);
      for (const p of game.players) p.teleport(p.data.start, p.data.start[3]);
    }
    Object.assign(s, { go: false, done: [], name: track.name });
    game.setTimer(null);
    game.banner(track.name, { sub: 'Race ' + round + ' of ' + game.rounds, secs: 2.2 });
    for (const p of game.players) {
      p.frozen = true;
      p.speed = 1;
    }
    [2.5, 3.3, 4.1].forEach((at, i) =>
      game.after(at, () => {
        game.banner(String(3 - i), { secs: 0.7 });
        game.synth([{ from: 330, to: 330, secs: 0.18, type: 'square', volume: 0.3 }]);
      }),
    );
    game.after(4.9, () => {
      s.go = true;
      s.began = game.time;
      for (const p of game.players) p.frozen = false;
      game.banner('Go!', { color: '#9be37a', secs: 0.9 });
      game.synth([{ from: 660, to: 660, secs: 0.45, type: 'square', volume: 0.35 }]);
    });
  },

  /** The order in the race: who is through, and then who is farther. */
  order(game) {
    const { done } = game.state;
    return [...done, ...game.players.filter((p) => !done.includes(p)).sort((a, b) => b.data.at - a.data.at)];
  },

  tick(game, dt) {
    const s = game.state;
    if (!s.go || !game.live) return;
    const order = this.order(game);
    const lead = order.find((p) => !s.done.includes(p))?.data.at ?? 0;
    for (const p of game.players) this.drive(game, p, dt, lead);
    if ((s.hud += dt) < 0.25) return;
    s.hud = 0;
    order.forEach((p, i) => p.isBot || this.panel(game, p, i));
  },

  drive(game, p, dt, lead) {
    const d = p.data;
    const { road } = game.state;
    const n = road.length;
    // Only the next points count, so nobody gets ahead by a short cut.
    let near = Infinity;
    let at = d.at;
    for (let i = d.at - 4; i <= d.at + 8; i++) {
      const far = V.flat(p, road[((i % n) + n) % n]);
      if (far < near) [near, at] = [far, i];
    }
    d.at = Math.max(at, d.from);
    if (d.end) return;
    const off = near > WIDE / 2 + 0.9;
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
    const help = 1 + clamp((lead - d.at) / n, 0, 0.5) * 0.3;
    const speed = (p.isBot ? d.skill : 1) * help * (boost ? 1.45 : 1) * (off && !boost ? 0.5 : 1) * (d.spun > game.time ? 0.12 : 1);
    if (Math.abs(p.speed - speed) > 0.015) p.speed = speed;
    d.kart.shake = d.spun > game.time ? 0.8 : 0;
    const lean = clamp(Math.round(slips) * 1.2, 0, 7) * Math.sign(p.vel[0] * dir[2] - p.vel[2] * dir[0]);
    if (d.lean !== lean) d.kart.tilt = [0, 0, (d.lean = lean)];

    // Too far away from the road, or stuck: back to where one left it.
    d.lost = near > 24 ? d.lost + dt : 0;
    d.still = pace < 0.8 && (p.isBot || off) ? d.still + dt : 0;
    if (d.lost > 1.5 || d.still > (p.isBot ? 3 : 6)) {
      const k = ((d.at % n) + n) % n;
      p.teleport(V.add(road[k], [0, 0.3, 0]), this.heading(k));
      d.lost = d.still = 0;
    }
    if (d.at >= n * game.settings.laps) this.through(game, p);
    else if (Math.floor(d.at / n) > (d.lap ?? 0) && d.at < n * game.settings.laps) {
      if (Math.floor(d.at / n) === game.settings.laps - 1) p.banner('Last lap', { secs: 1.4 });
      p.sound('bell');
    }
    d.lap = Math.floor(d.at / n);
  },

  through(game, p) {
    const s = game.state;
    p.data.end = game.time;
    s.done.push(p);
    const place = s.done.length;
    p.score += POINTS[place - 1] ?? 0;
    p.frozen = true;
    game.fx('confetti', p);
    game.sound('fanfare', p);
    game.feed(p.name + ' is number ' + place + ', ' + (game.time - s.began).toFixed(1) + ' s');
    p.banner(place === 1 ? 'You win the race!' : 'Number ' + place, { sub: '+' + (POINTS[place - 1] ?? 0), color: '#ffd23f', secs: 3 });
    if (place === game.players.length) return this.over(game);
    // Nobody waits for long, and not at all for bots alone.
    const left = game.players.filter((x) => !s.done.includes(x));
    const time = left.every((x) => x.isBot) ? 5 : 25;
    if (place === 1 || time < (game.timeLeft ?? 99)) game.setTimer(time);
  },
  onTimeUp(game) {
    this.over(game);
  },
  over(game) {
    const s = game.state;
    if (!s.go) return;
    s.go = false;
    // Who is still on the way gets the points of the place, too.
    const order = this.order(game);
    order.slice(s.done.length).forEach((p, i) => (p.score += POINTS[s.done.length + i] ?? 0));
    for (const p of game.players) {
      p.frozen = true;
      p.data.kart.shake = 0;
      p.hud({ slots: [] });
    }
    game.endRound({ winners: [order[0]] });
  },

  boost(game, p, secs) {
    p.data.boost = game.time + secs;
    p.push(V.scale(V.dir(p.turn), 5));
    game.sound('whoosh', p);
    game.fx('smoke', V.sub(p.pos, V.scale(V.dir(p.turn), 1.2)), { size: 0.8 });
  },
  spin(game, p, by) {
    const d = p.data;
    if (d.spun > game.time - 1.5 || d.end) return;
    d.spun = game.time + 1.2;
    d.boost = 0;
    p.push(V.scale([p.vel[0], 0, p.vel[2]], -0.6));
    game.fx('sparks', V.add(p.pos, [0, 1.6, 0]));
    game.sound('punch', p);
    if (by && by !== p) game.feed(by.name + ' got ' + p.name);
  },

  onTouch(game, { player: p, thing: t }) {
    if (!game.state.go || p.data.end) return;
    if (t.tag === 'pad') this.boost(game, p, 1);
    if (t.tag === 'tar' && game.time > t.data.from) {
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
    const rank = this.order(game).indexOf(p) / Math.max(1, game.players.length - 1);
    p.data.item = rank < 0.3 ? pick(['tar', 'tar', 'horn', 'turbo']) : rank > 0.7 ? pick(['turbo', 'turbo', 'horn']) : pick(['turbo', 'tar', 'horn']);
    p.data.got = game.time;
  },

  onAction(game, { player, action }) {
    if (action === 'primary') this.useItem(game, player);
  },
  useItem(game, p) {
    const d = p.data;
    const item = d.item;
    if (!item || !game.state.go || d.end || d.spun > game.time) return;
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

  /** What a driver sees: the lap, the place, the item, and a map. */
  panel(game, p, rank) {
    const { road } = game.state;
    const { laps } = game.settings;
    const d = p.data;
    const at = (v) => ({ x: -66 + v[0] * 0.19, y: 62 + v[2] * 0.19 });
    p.hud({
      crosshair: false,
      objective: d.end ? 'Through!' : 'Lap ' + clamp(d.lap + 1, 1, laps) + ' of ' + laps + ', place ' + (rank + 1) + ' of ' + game.players.length,
      slots: d.item ? [{ key: 'Click', ...ITEMS[d.item], active: true }] : [],
      draw: [
        ...road.filter((_, i) => i % 3 === 0).map((v) => ({ kind: 'circle', ...at(v), w: 1.1, h: 1.1, color: '#ffffff55' })),
        ...game.players.map((o) => ({
          kind: 'circle',
          ...at(o.pos),
          w: o === p ? 2.4 : 1.7,
          h: o === p ? 2.4 : 1.7,
          color: o === p ? '#ffd23f' : o.look.shirt,
        })),
      ],
    });
  },

  bot(game, bot) {
    const d = bot.data;
    const { road, go } = game.state;
    if (!go || d.end) return bot.stop();
    const n = road.length;
    const i = (((d.at + 3) % n) + n) % n;
    if (chance(0.03)) d.lane = rand(-2.6, 2.6);
    bot.goTo(V.add(road[i], V.scale(V.dir(this.heading(i) - 90), d.lane)), { near: 0.5 });
    if (!d.item || game.time - d.got < 1.5 || !chance(0.12)) return;
    const near = game.players.some((o) => o !== bot && bot.distance(o) < 9);
    if (d.item === 'turbo' ? Math.abs(this.bend(i)) < 9 : d.item === 'tar' || near) this.useItem(game, bot);
  },
});
