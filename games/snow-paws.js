// Snow Paws: dog sleds. More dogs pull faster, and slide wider. Who crashes loses one, and it waits for the next sled.
const TRACKS = [
  {
    name: 'First Snow',
    way: [
      [-44, 28],
      [-58, 0],
      [-44, -32],
      [-10, -42],
      [16, -24],
      [44, -36],
      [60, -6],
      [42, 24],
      [10, 20],
      [-12, 40],
    ],
    world: {},
  },
  {
    name: 'Frozen Lake',
    way: [
      [-60, 8],
      [-50, -34],
      [-14, -44],
      [0, -18],
      [24, -14],
      [36, -44],
      [60, -24],
      [50, 10],
      [56, 38],
      [20, 46],
      [2, 22],
      [-28, 42],
    ],
    world: {
      sky: { top: '#7a6fc0', bottom: '#ffc9a8', clouds: true },
      fog: { color: '#e9c3c4', near: 60, far: 200 },
      sun: { color: '#ffb890', intensity: 2, dir: [-0.8, 0.35, 0.3] },
    },
  },
  {
    name: 'Northern Lights',
    way: [
      [-62, -8],
      [-42, -44],
      [-6, -34],
      [22, -48],
      [58, -34],
      [40, -6],
      [62, 18],
      [40, 46],
      [8, 30],
      [-20, 48],
      [-58, 36],
      [-34, 10],
    ],
    world: {
      sky: { top: '#071437', bottom: '#2f8f86', stars: true, clouds: false },
      fog: { color: '#2c5f74', near: 55, far: 180 },
      sun: { color: '#c9e6ff', intensity: 1.5, dir: [0.4, 0.7, 0.3] },
      ambient: { sky: '#a8f0e0', ground: '#4a5f8f', intensity: 1 },
    },
  },
];
const DAY = {
  sky: { top: '#5fa8dc', bottom: '#f2f9ff', clouds: true, stars: false },
  fog: { color: '#c3ddf0', near: 80, far: 260 },
  sun: { color: '#fff0d2', intensity: 2, dir: [0.5, 0.6, 0.35] },
  ambient: { sky: '#cfe2f6', ground: '#8fa6c6', intensity: 0.85 },
};
const COATS = [
  ['#5f6b7d', '#f6f4ee'],
  ['#3a3340', '#f0e6da'],
  ['#b9744a', '#fff3e0'],
  ['#e9e4da', '#ffffff'],
  ['#8a7f8c', '#f6f4ee'],
];
const PACK = 6;
const START = 3;
/** Metres from one pair of dogs to the next. */
const PAIR = 1.55;

defineGame({
  name: 'Snow Paws',
  about:
    'Three dog sled races through the snow. Pick up the dogs that wait at the road: more paws pull faster, and slide wider. Crash, and one of them runs off.',
  realm: 'plaza',
  rating: 'everyone',
  music: { style: 'sunny' },
  costume: 'winter',
  players: { min: 1, max: 8, fill: 6 },
  duration: 0,
  use: [
    race({
      tracks: TRACKS,
      laps: 2,
      wide: 10,
      road: '#b4cce4',
      line: { color: '#d6455d', poles: '#7a5236' },
      // A sled with its dogs is long.
      grid: [2, 2],
      rounds: { reason: 'All the dogs get their dinner' },
    }),
  ],
  controls: [
    { key: 'W A S D', label: 'Drive and steer' },
    { key: 'Space', label: 'Brake: turns tighter' },
    { key: 'Click', label: 'Mush! All dogs sprint' },
  ],
  devices: { phone: 'good', tablet: 'good', laptop: 'good', gamepad: 'good' },
  tags: ['racing', 'dogs', 'snow'],

  setup(game) {
    game.world({ ground: { color: '#e8f0f8', pattern: 'none' }, air: 'snow', move: { speed: 11, sprint: 11 } });
    game.model('snowman', {
      size: [1.2, 2.1, 1.2],
      parts: [
        { shape: 'sphere', at: [0, 0.5, 0], size: [1.2, 1.1, 1.2], color: '#ffffff' },
        { shape: 'sphere', at: [0, 1.2, 0], size: [0.85, 0.8, 0.85], color: '#ffffff' },
        { shape: 'sphere', at: [0, 1.75, 0], size: [0.6, 0.58, 0.6], color: '#ffffff' },
        { shape: 'cone', at: [0, 1.74, -0.4], size: [0.12, 0.4, 0.12], turn: [-90, 0, 0], color: '#ff8c2e' },
        ...[-0.12, 0.12].map((x) => ({ shape: 'sphere', at: [x, 1.86, -0.26], size: [0.08, 0.08, 0.08], color: '#2b2430' })),
        { shape: 'cyl', at: [0, 1.44, 0], size: [0.62, 0.14, 0.62], color: 'A' },
      ],
    });
    for (let i = 0; i < 22; i++) {
      const w = rand(34, 58);
      const h = rand(22, 46);
      const at = V.circle(rand(108, 134), i, 22, -2);
      game.spawn({ shape: 'cone', pos: at, size: [w, h, w], color: '#8ea3bd' });
      game.spawn({ shape: 'cone', pos: V.add(at, [0, h * 0.55, 0]), size: [w * 0.47, h * 0.47, w * 0.47], color: '#ffffff' });
    }
    for (const p of game.players) {
      const sled = game.spawn({ model: 'sled', color: '#a9673c', color2: p.look.shirt });
      // One stands behind it on the runners, and it turns where the dogs are tied to it.
      sled.attach(p, [0, 0, 1.4]);
      const ropes = [0, 1, 2].map((i) => {
        const rope = game.spawn({ size: [0.05, 0.05, PAIR + 0.1], color: '#e4572e' });
        rope.attach(p, [0, 0.42, -0.05 - (i + 0.5) * PAIR]);
        return rope;
      });
      p.ride = 'sled';
      p.data = { sled, ropes, dogs: [], skill: rand(0.86, 0.96), lane: rand(-2.4, 2.4) };
      for (let i = 0; i < START; i++) this.join(game, p);
    }
  },

  onTrack(game, { track, road }) {
    const { race } = game;
    const n = road.length;
    game.clear('stray');
    game.world({ ...DAY, ...track.world });
    const add = (o) => game.spawn(o);
    // Snow walls outside of the curves, and ice where it is hard already.
    road.forEach((p, i) => {
      const bend = race.bend(i);
      if (Math.abs(bend) < 13) return;
      const k = Math.sign(bend);
      if (race.off(race.beside(i, k * 11)) > 7)
        add({ shape: 'sphere', pos: race.beside(i, k * 6.6, -0.5), turn: race.heading(i), size: [2.2, 2, 5.8], color: i % 2 ? '#ffffff' : '#e8f1fa' });
    });
    for (const f of [0.3, 0.62, 0.86]) {
      const i = Math.round(f * n);
      add({ shape: 'cyl', pos: race.beside(i, rand(-1.5, 1.5), 0.035), size: [7, 0.05, 7], color: '#8fd3f0', mat: 'glow', touch: true, tag: 'ice' });
    }
    // Dogs without a sled wait beside the middle of the road.
    for (let i = 7; i < n; i += Math.floor(n / 6)) this.stray(game, race.beside(i, pick([-3.2, 3.2])), race.heading(i) + 180);
    let left = 80;
    for (let tries = 0; tries < 500 && left > 0; tries++) {
      const at = [rand(-88, 88), 0, rand(-78, 78)];
      const off = race.off(at);
      if (off < 9.5) continue;
      left--;
      if (chance(0.75)) {
        const s = rand(0.8, 1.5);
        const t = add({ model: 'pine', pos: at, color: pick(['#3f7a5a', '#4b8a66', '#dfeaf2', '#f2f7fb']), solid: true });
        t.size = V.scale(t.size, s);
      } else if (chance(0.4)) add({ model: 'snowman', pos: at, turn: rand(360), color: pick(['#d6455d', '#4b8fd6', '#ffd23f']), solid: false });
      else if (off > 15 && chance(0.4))
        add({
          model: 'house',
          pos: at,
          turn: rand(360),
          size: [6, 5.5, 5],
          color: '#a9673c',
          color2: '#ffffff',
          solid: true,
          light: { color: '#ffb454', power: 8, range: 9 },
        });
      else add({ model: 'rock', pos: at, size: [1.8, 1.2, 1.8], color: '#b9c9da', solid: true });
    }
  },
  stray(game, at, turn) {
    const [color, color2] = pick(COATS);
    return game.spawn({
      model: 'dog',
      pos: [at[0], 0, at[2]],
      turn,
      color,
      color2,
      touch: true,
      size: [0.6, 1.2, 1.6],
      tag: 'stray',
      data: { from: game.time + 1 },
    });
  },

  /** The dogs run in pairs, the last one alone in front. */
  harness(game, p) {
    const { dogs, ropes } = p.data;
    dogs.forEach((t, i) => {
      const alone = i === dogs.length - 1 && i % 2 === 0;
      t.attach(p, [alone ? 0 : i % 2 ? 0.48 : -0.48, 0, -1.3 - Math.floor(i / 2) * PAIR]);
    });
    ropes.forEach((rope, i) => (rope.hidden = i >= dogs.length / 2));
  },
  join(game, p) {
    const [color, color2] = pick(COATS);
    p.data.dogs.push(game.spawn({ model: 'dog', color, color2 }));
    this.harness(game, p);
  },
  lose(game, p) {
    const d = p.data;
    if (d.dogs.length < 2 || !p.ready('lose', 2.5)) return;
    d.dogs.pop().remove();
    this.harness(game, p);
    this.stray(game, V.add(p.pos, V.scale(V.dir(p.turn + pick([-90, 90])), 3)), rand(360));
    game.sound('bark', p);
    game.fx('snow', p, { size: 1.6 });
    p.tip('One of your dogs has run off');
  },

  onRound(game) {
    for (const p of game.players) {
      const d = p.data;
      while (d.dogs.length > START) d.dogs.pop().remove();
      while (d.dogs.length < START) this.join(game, p);
      this.harness(game, p);
      p.speed = p.grip = 1;
      // First straight on, each on their own side, and then where there is room.
      const from = V.sub(p.race.start, game.race.at(p.race.from));
      const right = V.dir(game.race.heading(p.race.from) - 90);
      Object.assign(d, { fast: 0, ice: 0, pace: 0, lane: from[0] * right[0] + from[2] * right[2], keep: game.time + 9 });
    }
  },

  tick(game) {
    if (!game.live) return;
    const lead = game.race.order(game).find((p) => !p.race.end)?.race.at ?? 0;
    for (const p of game.players) if (!p.race.end) this.drive(game, p, lead);
  },
  drive(game, p, lead) {
    const d = p.data;
    const pace = Math.hypot(p.vel[0], p.vel[2]);
    // From fast to slow in a moment: that was a tree.
    if (d.pace > 8 && pace < d.pace * 0.55 && !p.input.jump) this.lose(game, p);
    d.pace = Math.max(pace, d.pace - 1);
    const off = p.race.near > game.race.wide / 2 + 0.6;
    const fast = d.fast > game.time;
    const help = 1 + clamp((lead - p.race.at) / game.race.road.length, 0, 0.5) * 0.3;
    const speed = (0.82 + d.dogs.length * 0.09) * (p.isBot ? d.skill : 1) * help * (fast ? 1.35 : 1) * (off ? 0.62 : 1);
    if (Math.abs(p.speed - speed) > 0.015) p.speed = speed;
    // Many dogs hold the curve worse, and nobody holds it on ice.
    const grip = d.ice > game.time ? 0.25 : 1.35 - d.dogs.length * 0.08;
    if (Math.abs(p.grip - grip) > 0.02) p.grip = grip;
    const dir = V.dir(p.turn);
    const slips = Math.abs(p.vel[0] * dir[2] - p.vel[2] * dir[0]);
    if ((slips > 2.4 || (off && pace > 5) || (p.input.jump && pace > 4)) && p.ready('spray', 0.12))
      game.fx('dust', V.sub(p.pos, V.scale(dir, 0.6)), { color: '#ffffff', size: 1.1 });
  },

  onTouch(game, { player: p, thing: t }) {
    if (!game.live) return false;
    if (t.tag === 'ice') p.data.ice = game.time + 0.7;
    if (t.tag !== 'stray') return;
    if (p.data.dogs.length >= PACK || game.time < t.data.from) return false;
    t.remove();
    this.join(game, p);
    game.sound('bark', p);
    game.fx('hearts', p);
    p.tip(p.data.dogs.length + ' dogs pull your sled');
    // Another one finds its way to the road.
    const at = t.pos;
    game.inRound.after(9, () => game.find('stray').length < 6 && this.stray(game, at, t.turn));
  },

  onAction(game, { player: p, action }) {
    if (action !== 'primary' || !game.live || p.race.end) return;
    if (!p.ready('mush', 7)) return p.tip('They need a breath: ' + Math.ceil(p.wait('mush')) + ' s');
    p.data.fast = game.time + 1.7;
    p.say('Mush!');
    game.sound('bark', p);
  },

  onBump(game, { player, other, force }) {
    if (force < 5 || !player.ready('ram', 1.5)) return;
    game.sound('punch', other);
    this.lose(game, other);
  },

  hud: (game, p) => ({
    lines: [(p.data.dogs?.length ?? 0) + ' of ' + PACK + ' dogs'],
    slots: [{ key: 'Click', label: 'Mush!', color: '#5fb8ff', active: !p.wait('mush') }],
  }),

  bot(game, bot) {
    const { race } = game;
    if (!game.live || bot.race.end) return bot.stop();
    const d = bot.data;
    if (game.time > d.keep && chance(0.03)) d.lane = rand(-3, 3);
    const i = bot.race.at + 3;
    const near = d.dogs.length < PACK && game.find('stray').find((t) => bot.distance(t) < 16 && V.flat(t, race.at(i)) < bot.distance(t));
    bot.goTo(near ? near.pos : race.beside(i, d.lane), { near: 0.5 });
    if (!bot.wait('mush') && chance(0.08) && Math.abs(race.bend(i)) < 7) bot.press('primary');
    if (Math.abs(race.bend(i)) > 24 && d.pace > 12) bot.press('jump');
  },
});
