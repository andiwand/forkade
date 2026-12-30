// Dust Devils: a cup of three kart races through a canyon. Slide through the curves for a boost.
const { box, cyl } = PART;

const ITEMS = {
  turbo: { label: 'Turbo', tip: 'Turbo: the longest boost there is', color: '#5fe0ff' },
  tar: { label: 'Tar', tip: 'Tar: drop it behind you', color: '#7a5cff' },
  horn: { label: 'Horn', tip: 'Horn: who is near you spins', color: '#ffd23f' },
};
// The corners of each track, in the order in which one drives.
const TRACKS = [
  {
    name: 'Dusty Loop',
    way: [-40, 30, -52, 0, -40, -32, -8, -40, 14, -22, 40, -34, 56, -6, 40, 22, 16, 14, -4, 34],
    world: {},
  },
  {
    name: 'Snake Bend',
    way: [-55, 10, -46, -28, -24, -40, -10, -14, 10, -10, 20, -38, 44, -38, 56, -12, 38, 8, 50, 32, 22, 44, 0, 22, -26, 40],
    world: {
      sky: { top: '#5a3f8f', bottom: '#ff9a5c', clouds: true },
      fog: { color: '#ee9566', near: 70, far: 230 },
      sun: { color: '#ffb070', intensity: 2.8, dir: [-0.8, 0.35, 0.3] },
    },
  },
  {
    name: 'Coyote Pass',
    way: [-60, -10, -40, -42, 0, -30, 38, -46, 62, -16, 34, -4, 32, 16, 58, 34, 26, 48, -6, 24, -30, 46, -60, 32, -36, 10],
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
  story: `
    You drive a kart through a canyon, in a cup of a few races, each on another track and in another light.
    Aim: most points in the whole cup. Each race gives them by place.

    1. Everybody starts in rows, and who has the fewest points so far stands in front.
    2. In the curves one slides, and letting go gives a boost. A longer slide gives a longer boost. Beside the road one is slow.
    3. Arrows on the road give a boost, and boxes an item: a turbo, tar to drop behind, or a horn that makes who is near spin.
       In front one gets more tar, at the end more turbos.
    4. Who is behind drives a little faster, so the field stays together.
    5. When the first one is through, the others have a short time left. Who is still on the way then gets the points of their place.

    Tense: slide longer for more boost, or let go before the edge of the road? Use the item now, or keep it for the last bend?
    The end: after the last race the points of all races count. Nobody is out in between.
    In teams: the points count together, and tar and horn do nothing to the own team.
    Never: a way ahead by a short cut. A second item while one still has one. Spinning again right after a spin.
    Somebody lost in the country: who is too far away from the road is put back onto it.
  `,
  realm: 'canyon',
  rating: 'everyone',
  players: { min: 1, max: 8, fill: 6 },
  modes: ['alone', 'teams'],
  use: [race({ tracks: TRACKS, world: DAY, skill: [0.82, 0.95], rounds: { reason: 'The cup is over' } })],
  controls: [
    { key: 'W A S D', label: 'Drive and steer' },
    { key: 'Space', label: 'Slide: let go for a boost' },
    { key: 'Click', label: 'Item' },
  ],
  tags: ['racing', 'karts', 'items'],

  setup(game) {
    game.world({ move: { speed: 17, sprint: 17, gravity: 26 } });
    game.model('mesa', {
      size: [10, 10, 10],
      solid: 'cyl',
      parts: [
        cyl([0, 1.5, 0], [10, 3, 10], 'A'),
        cyl([0, 4.4, 0], [8.4, 3, 8.4], 'B'),
        cyl([0, 6.6, 0], [7.8, 1.6, 7.8], 'A'),
        cyl([0, 8.6, 0], [7, 2.8, 7], 'B'),
      ],
    });
    game.model('arrow', {
      size: [4, 0.1, 3],
      parts: [-0.6, 0.7].map((z) => box([0.75, 0.05, z], [2, 0.08, 0.5], 'A', { turn: [0, -38, 0], mat: 'glow', both: true })),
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
      p.data = { kart: p.mount('drive', { model: 'kart', color: p.look.shirt, color2: pick(['#ffd23f', '#fff3e0', '#5fe0ff']) }) };
    }
  },

  onDress(game, { player: p }) {
    p.data.kart.color = p.look.shirt;
  },

  /** What stands on the road and around it. */
  onTrack(game, { road }) {
    const { race } = game;
    const n = road.length;
    game.clear('tar', 'box', 'pad');
    const add = (o) => game.spawn(o);
    road.forEach((p, i) => {
      // Kerbs on the outside of the curves, and a line in the middle.
      const long = V.dist(p, race.at(i + 1));
      const turn = race.heading(i);
      const mid = V.go(p, turn, long / 2);
      const bend = race.bend(i);
      const side = V.dir(turn - 90);
      if (Math.abs(bend) > 14)
        add({
          pos: V.go(mid, side, (Math.sign(bend) * race.wide) / 2),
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
    race.land(70, 9.5, (at, off) => {
      if (chance(0.2) && off > 17) {
        const w = rand(7, 12);
        add({ model: 'mesa', pos: at, size: [w, rand(5, 13), w], color: '#b8553a', color2: '#dd8c58', solid: true });
      } else if (chance(0.5)) add({ model: 'cactus', pos: at, size: [1.4, rand(1.8, 3), 0.8], turn: rand(360), solid: true });
      else {
        const w = rand(0.8, 2.6);
        add({ model: 'rock', pos: at, size: [w, w * 0.7, w], turn: rand(360), color: pick(['#b8653f', '#c97a4d', '#a45a40']), solid: w > 1.4 });
      }
    });
  },
  onRound(game) {
    for (const p of game.players) {
      Object.assign(p.data, { charge: 0, item: null });
    }
  },
  onRoundEnd(game) {
    for (const p of game.players) p.data.kart.shake = 0;
  },

  onDrive(game, { player: p, dt }) {
    const d = p.data;
    const { out, help } = p.race;
    const { pace } = p;

    // Sliding fills the boost, and letting go gives it.
    const dir = V.dir(p.turn);
    const slips = Math.abs(p.slip);
    if (p.input.jump && slips > 1.6 && pace > 7) {
      d.charge += dt;
      if (p.ready('smoke', 0.12))
        game.fx(d.charge > 0.55 ? 'sparks' : 'dust', V.sub(p.pos, V.scale(dir, 1)), { color: d.charge > 1.3 ? '#ff7ad9' : '#5fe0ff', size: 0.7 });
    } else if (!p.input.jump) {
      if (d.charge > 0.55) this.boost(game, p, d.charge > 1.3 ? 1.5 : 0.8);
      d.charge = 0;
    }
    if (out && pace > 5 && p.ready('dust', 0.2)) game.fx('dust', p, { color: '#e0a070', size: 1.3 });

    p.speed = help * (p.wait('spun') ? 0.12 : 1) * (p.wait('boost') ? 1.45 : out ? 0.5 : 1);
    const lean = clamp(Math.round(slips) * 1.2, 0, 7) * -Math.sign(p.slip);
    if (d.lean !== lean) d.kart.tilt = [0, 0, (d.lean = lean)];
  },

  boost(game: Game, p: Player, secs) {
    p.effect('boost', secs);
    p.push(V.scale(V.dir(p.turn), 5));
    game.fx('smoke', V.sub(p.pos, V.scale(V.dir(p.turn), 1.2)), { size: 0.8, sound: 'whoosh' });
  },
  spin(game: Game, p: Player, by) {
    if (p.race.end || !p.ready('hurt', 2.7)) return;
    p.effect('spun', 1.2);
    p.effect('boost', 0);
    p.data.kart.during(1.2, { shake: 0.8 });
    p.push(V.scale(V.at(p.vel), -0.6));
    game.fx('sparks', V.add(p.pos, [0, 1.6, 0]), { sound: 'punch' });
    if (by && by !== p) game.feed(by.name + ' got ' + p.name);
  },

  onTouch(game, { player: p, thing: t }) {
    if (!game.live || p.race.end) return;
    if (t.tag === 'pad') this.boost(game, p, 1);
    if (t.tag === 'tar' && !p.mate(t.data.by) && (p !== t.data.by || game.time > t.data.from)) {
      t.remove();
      this.spin(game, p, t.data.by);
    }
    if (t.tag !== 'box' || t.hidden) return;
    t.during(4, { hidden: true });
    game.fx('sparks', t, { color: '#ffd23f', sound: 'coin' });
    if (p.data.item) return;
    // In front there is more to throw behind, and at the end more to catch up with.
    const rank = (p.race.place - 1) / Math.max(1, game.players.length - 1);
    p.data.item = rank < 0.3 ? pick(['tar', 'tar', 'horn', 'turbo']) : rank > 0.7 ? pick(['turbo', 'turbo', 'horn']) : pick(['turbo', 'tar', 'horn']);
    p.data.got = game.time;
    // Once for each.
    if (p.data['knew' + p.data.item]) return;
    p.data['knew' + p.data.item] = true;
    p.tip(ITEMS[p.data.item].tip);
  },

  onAction(game, { player, action }) {
    if (action === 'primary') this.useItem(game, player);
  },
  useItem(game: Game, p: Player) {
    const d = p.data;
    const item = d.item;
    if (!item || !game.live || p.race.end || p.wait('spun')) return;
    d.item = null;
    if (item === 'turbo') this.boost(game, p, 1.7);
    if (item === 'tar') {
      const pos = V.add(V.sub(p.pos, V.scale(V.dir(p.turn), 2)), [0, 0.03, 0]);
      const t = game.spawn({
        shape: 'cyl',
        pos: V.at(pos, 0.05),
        size: [2.6, 0.06, 2.6],
        color: '#241c2e',
        mat: 'metal',
        touch: true,
        tag: 'tar',
        data: { by: p, from: game.time + 0.5 },
      });
      game.sound('splash', p);
      t.remove(30);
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
      for (const o of game.players) if (o !== p && !p.mate(o) && p.distance(o) < 7) this.spin(game, o, p);
    }
  },

  /** The kit shows the lap, the place and the map. */
  hud: (game, p) => ({
    off: { Click: !p.data.item && 'No item yet: drive through a box' },
    slots: p.data.item && game.live ? [{ key: 'Click', ...ITEMS[p.data.item], active: true }] : [],
  }),

  bot(game, bot) {
    const d = bot.data;
    const { race } = game;
    if (!race.follow(bot) || !d.item || game.time - d.got < 1.5 || !chance(0.12)) return;
    const i = bot.race.at + 3;
    const near = game.players.some((o) => o !== bot && bot.distance(o) < 9);
    if (d.item === 'turbo' ? Math.abs(race.bend(i)) < 9 : d.item === 'tar' || near) this.useItem(game, bot);
  },
});
