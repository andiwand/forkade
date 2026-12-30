// Giddy Up: horses, hedges and three tracks. Jump late enough to be at the top right over the fence.
const { rock, ball, box } = PART;

const TRACKS = [
  {
    name: 'Meadow Mile',
    way: [-46, 26, -56, -6, -38, -34, -4, -38, 28, -30, 54, -14, 48, 18, 18, 26, -10, 38],
    world: {},
  },
  {
    name: 'Windmill Hill',
    way: [-58, 14, -52, -26, -24, -42, -6, -16, 18, -12, 26, -42, 54, -34, 56, 4, 30, 14, 34, 40, -4, 44, -24, 22],
    world: {
      sky: { top: '#e08a5a', bottom: '#ffe2ad', clouds: true },
      fog: { color: '#f7cf9c', near: 70, far: 220 },
      sun: { color: '#ffc37a', intensity: 3, dir: [-0.8, 0.4, 0.2] },
    },
  },
  {
    name: 'Moonlight Ride',
    way: [-60, -4, -44, -38, -12, -32, 6, -46, 40, -40, 60, -10, 36, 2, 40, 34, 10, 46, -8, 20, -34, 42, -56, 28],
    world: {
      sky: { top: '#0e1a4a', bottom: '#5b6fb0', stars: true, clouds: false },
      fog: { color: '#46558f', near: 60, far: 200 },
      sun: { color: '#d5defc', intensity: 2.3, dir: [0.4, 0.7, 0.3] },
      ambient: { sky: '#c0ccff', ground: '#3f5a55', intensity: 1.6 },
      air: 'fireflies',
    },
  },
];
const DAY: World = {
  sky: { top: '#4aa3df', bottom: '#e6f6ff', clouds: true, stars: false },
  fog: { color: '#d3ecf2', near: 80, far: 240 },
  sun: { color: '#fff1cf', intensity: 3.1, dir: [0.5, 0.8, 0.35] },
  ambient: { sky: '#e4f4ff', ground: '#6f9a55', intensity: 1.3 },
  air: 'none',
};
const COATS = [
  ['#a9673c', '#f3e2c0'],
  ['#3b2f3a', '#e4572e'],
  ['#f1ece2', '#c9b48f'],
  ['#c98a4b', '#5a3020'],
  ['#8d99ae', '#ffffff'],
  ['#6b3f2a', '#1f1a22'],
  ['#e3b778', '#fff6e0'],
  ['#4a4e69', '#c9ced8'],
];
/** What stands in the way: how high one has to be over its middle. */
const FENCES = { rails: 0.85, hedge: 1, wall: 1.05, brook: 0.6 };
const PACE = 12.5;
/** Seconds from the ground to the top of a jump. */
const RISE = 0.38;

defineGame({
  name: 'Giddy Up',
  about: 'Three horse races over hedges, walls and water. Be at the top of your jump right over the fence, and the horse flies on faster and faster.',
  story: `
    You ride a horse in a few races through the country, each on another track, over rails, hedges, walls and water.
    Aim: most points in all races together. Each race gives them by place.

    1. Everybody starts in rows, and who has the fewest points so far stands in front.
    2. Fences stand where the road is straight. Who is at the top of the jump right over one is faster for a moment,
       and each perfect jump in a row makes the horse a little faster, until the row is over.
    3. A jump that is only high enough gives nothing. Who is too low goes through the fence, is slow for a moment, and the row is over.
       Riding around a fence ends the row, too. Rails that somebody hit lie on the ground for a while, and are in nobody's way.
    4. Carrots stand in the curves, on the longer way. One spurs the horse with them, also out of a stumble, but can carry only a few.
    5. Who is behind rides a little faster. When the first one is through, the others have a short time left.

    Tense: jump now, or a moment later? Too early costs the perfect jump, too late the whole row.
    The end: after the last race the points of all races count. Who doesn't get through in time still gets the points of their place.
    In teams: the points count together. Who has a horse of their own rides it here, but it is no faster.
    Never: a fence in a sharp curve, or two in one jump. A fence that stops a horse for good. A way ahead by a short cut.
  `,
  realm: 'plaza',
  rating: 'everyone',
  music: { style: 'bouncy' },
  costume: 'racer',
  players: { min: 1, max: 8, fill: 6 },
  modes: ['alone', 'teams'],
  use: [
    race({ tracks: TRACKS, world: DAY, laps: 2, wide: 8, road: '#d8b483', line: { color: '#3f8f5a' }, rounds: { reason: 'The last horse is in the stable' } }),
  ],
  controls: [
    { key: 'W A S D', label: 'Ride and steer' },
    { key: 'Space', label: 'Jump: late, so that you are highest over the fence' },
    { key: 'Click', label: 'Spur: costs a carrot' },
  ],
  tags: ['racing', 'horses', 'jumping'],

  setup(game) {
    game.world({ ground: { color: '#86bd63', pattern: 'grass' }, move: { speed: PACE, sprint: PACE, jump: 8.4, gravity: 22 } });
    game.state = { fences: [] };
    game.model('hedge', {
      size: [8, 0.95, 1],
      parts: [
        box([0, 0.14, 0], [8, 0.28, 0.8], '#7a5236'),
        ...Array.from({ length: 11 }, (_, i) =>
          ball([i * 0.72 - 3.6, 0.55 + (i % 2) * 0.05, (i % 3) * 0.08 - 0.08], [1, 0.85, 0.95], i % 2 ? '#3f8f4f' : '#4ea35c'),
        ),
      ],
    });
    game.model('stones', {
      size: [8, 1.05, 0.8],
      parts: [0, 1, 2].flatMap((y) =>
        Array.from({ length: 7 }, (_, i) =>
          rock([(i - 3) * 1.13 + (y % 2 ? 0.25 : -0.1), 0.18 + y * 0.33, 0], [1.1, 0.32, 0.75 - y * 0.08], ['#a7a3b3', '#8f8b9e', '#bcb8c6'][(i + y) % 3]),
        ),
      ),
    });
    for (let i = 0; i < 20; i++) {
      const w = rand(34, 60);
      game.spawn({ shape: 'sphere', pos: V.circle(rand(112, 135), i, 20, -w * 0.22), size: [w, w * 0.6, w], color: pick(['#79b25a', '#6aa552', '#8cc26c']) });
    }
    game.players.forEach((p, i) => {
      const [color, color2] = COATS[i % COATS.length];
      p.data = { coat: { color, color2, color3: color2 } };
      p.data.horse = p.mount('gallop', { model: 'horse', ...p.data.coat });
      this.onDress(game, { player: p });
    });
  },
  /** Whoever has a horse of their own brings it. */
  onDress(game, { player: p }) {
    Object.assign(p.data.horse, p.data.coat, p.horse?.look);
  },

  onTrack(game, { road }) {
    const { race } = game;
    const n = road.length;
    const add = (o) => game.spawn(o);
    // Fences where the road goes straight on, never two in one jump.
    const kinds = shuffle(Object.keys(FENCES));
    game.state.fences = [];
    for (let i = 5; i < n - 3; i++) {
      const last = game.state.fences.at(-1)?.i ?? -9;
      if (i - last < 5 || Math.max(...[-1, 0, 1, 2].map((k) => Math.abs(race.bend(i + k)))) > 13) continue;
      const kind = kinds[game.state.fences.length % kinds.length];
      game.state.fences.push({ i, kind, high: FENCES[kind], things: this.fence(game, kind, i) });
    }
    // Carrots in the curves, on the way that is a little longer.
    for (let i = 3; i < n; i += 7) {
      if (game.state.fences.some((f) => Math.abs(f.i - i) < 3)) continue;
      const side = race.bend(i) > 0 ? 2.6 : -2.6;
      add({
        shape: 'cone',
        pos: race.beside(i, side, 0.7),
        size: [0.34, 0.8, 0.34],
        tilt: [180, 0, 0],
        color: '#ff8c2e',
        bob: 0.12,
        spin: 0.4,
        touch: true,
        tag: 'carrot',
      });
    }
    // A fence along the road here and there, and the country around it.
    for (let i = 0; i < n; i += 2) {
      const k = i % 4 ? 1 : -1;
      const turn = race.heading(i) + 90;
      if (race.off(race.beside(i, k * 7)) > 6 && chance(0.7)) add({ model: 'fence', pos: race.beside(i, k * 6.2), turn, color: '#fff6e6', solid: false });
    }
    race.land(75, 7.5, (at, off) => {
      if (off > 16 && chance(0.09))
        add({ model: 'house', pos: at, turn: rand(360), size: [6, 5.5, 5], color: pick(['#fdf6e3', '#f4a261', '#e9c46a']), solid: true });
      else if (chance(0.45)) add({ model: pick(['tree', 'tree', 'pine']), pos: at, color: pick(['#5aa469', '#79b473', '#e9a94f']), solid: off > 9 });
      else if (chance(0.5)) add({ model: 'flower', pos: at, color: pick(['#ff8fab', '#ffd166', '#c77dff', '#ffffff']) });
      else add({ model: 'bush', pos: at, solid: false });
    });
  },

  /** Builds one across the road, with a flag on each side. */
  fence(game: Game, kind, i) {
    const { race } = game;
    const turn = race.heading(i);
    const at = race.at(i);
    const add = (o) => game.spawn({ turn, solid: false, ...o });
    for (const k of [-1, 1]) add({ model: 'flag', pos: race.beside(i, k * 5), color: k > 0 ? '#e4572e' : '#ffffff' });
    if (kind === 'hedge') return [add({ model: 'hedge', pos: at })];
    if (kind === 'wall') return [add({ model: 'stones', pos: at })];
    if (kind === 'brook') {
      add({ pos: V.add(at, [0, 0.03, 0]), size: [9.4, 0.09, 3.2], color: '#3fa9d6', mat: 'glow' });
      for (const k of [-1, 1]) add({ pos: V.go(at, turn, k * 1.7), size: [9.4, 0.18, 0.3], color: '#a7a3b3' });
      return [];
    }
    for (const k of [-1, 1]) add({ pos: race.beside(i, k * 4.1), size: [0.24, 1.3, 0.4], color: '#ffffff' });
    return [0.45, 0.85].map((y, k) => add({ pos: V.add(at, [0, y - 0.1, 0]), size: [8.1, 0.2, 0.2], color: k ? '#e4572e' : '#ffffff' }));
  },

  onRound(game) {
    for (const p of game.players) {
      Object.assign(p.data, { carrots: 1, row: 0, before: null, leap: null });
    }
  },

  onDrive(game, { player: p }) {
    const d = p.data;
    // The next fence, and how far it is along the road. Behind it, one is over it or through it.
    const [f, far] = this.next(game, p);
    const [old, was] = d.before ?? [];
    if (old && old === f && was > 0 && far <= 0) this.over(game, p, f);
    d.before = [f, far];
    if (p.isBot && f && p.onGround) {
      d.leap ??= RISE * (chance(p.race.skill) ? rand(0.8, 1.3) : rand(0.1, 0.45));
      if (far > 0 && far < p.pace * d.leap) {
        p.press('jump');
        d.leap = null;
      }
    }
    p.speed = p.race.help * (p.wait('slow') ? 0.45 : p.wait('fast') ? 1.36 : 1 + d.row * 0.03) * (p.race.out ? 0.6 : 1);
    if (p.wait('fast') && p.onGround && p.ready('dust', 0.15)) game.fx('dust', p, { color: '#d8b483', size: 0.9 });
  },
  /** The nearest fence, and the metres to it: less than 0 behind it. */
  next(game: Game, p: Player) {
    const n = game.race.road.length;
    const here = ((p.race.at % n) + n) % n;
    const f = game.state.fences.find((x) => x.i >= here - 1) ?? game.state.fences[0];
    if (!f || Math.abs(f.i - here) > 6) return [null, 99];
    const dir = V.dir(game.race.heading(f.i));
    const to = V.sub(game.race.at(f.i), p.pos);
    return [f, V.dot(to, dir)];
  },

  over(game: Game, p: Player, f) {
    const d = p.data;
    // Rails on the ground are in nobody's way.
    if (f.down > game.time) return;
    // Around it is no jump, and no fall.
    if (p.race.out) return void (d.row = 0);
    if (p.pos[1] < f.high * 0.72) return this.crash(game, p, f);
    // Near the top it goes neither up nor down.
    const top = Math.abs(p.vel[1]) < 3;
    if (!top) return void p.sound('ding', { volume: 0.5 });
    d.row = Math.min(6, d.row + 1);
    p.effect('fast', 0.7 + d.row * 0.1);
    game.fx('sparks', p, { color: '#ffd23f', size: 1 });
    p.sound('powerup');
    p.tip(d.row > 1 ? 'Perfect, ' + d.row + ' in a row!' : 'Perfect!');
  },
  crash(game: Game, p: Player, f) {
    p.data.row = 0;
    p.effect('slow', 0.9);
    p.effect('fast', 0);
    p.tip(f.kind === 'brook' ? 'Splash! Jump right before the water' : 'Ouch! Jump right before it');
    game.sound(f.kind === 'brook' ? 'splash' : 'neigh', p, { volume: 0.7 });
    game.fx(f.kind === 'brook' ? 'splash' : 'dust', p, { color: f.kind === 'hedge' ? '#4ea35c' : '#ffffff', size: 1.4 });
    if (f.kind !== 'rails') return;
    // The rails lie on the ground for a while.
    f.down = game.time + 3;
    const dir = V.dir(game.race.heading(f.i));
    const up = f.things.map((t) => t.pos);
    f.things.forEach((t, k) => t.moveTo([up[k][0] + dir[0] * (0.5 + k * 0.6), 0.06, up[k][2] + dir[2] * (0.5 + k * 0.6)], 0.25));
    game.inRound.after(2.6, () => f.things.forEach((t, k) => t.moveTo(up[k], 0.3)));
  },

  onTouch(game, { player: p, thing: t }) {
    if (t.tag !== 'carrot' || t.hidden) return;
    if (p.data.carrots >= 3) return false;
    p.data.carrots++;
    p.sound('coin');
    t.during(6, { hidden: true });
  },

  onAction(game, { player: p, action }) {
    const d = p.data;
    if (action !== 'primary' || !game.live || p.race.end || !d.carrots || !p.ready('spur', 1)) return;
    d.carrots--;
    p.effect('slow', 0);
    p.effect('fast', 1.6);
    game.sound('neigh', p, { volume: 0.5 });
  },

  onBump(game, { player, other, force }) {
    if (force > 5 && player.ready('bump', 1)) game.sound('neigh', other, { volume: 0.4 });
  },

  hud: (game, p) => ({
    slots: [{ key: 'Click', label: 'Carrots', color: '#ff8c2e', count: p.data.carrots ?? 0, active: p.data.carrots > 0 }],
    lines: p.data.row > 1 ? [p.data.row + ' perfect jumps in a row'] : [],
  }),

  bot(game, bot) {
    const { race } = game;
    if (race.follow(bot) && bot.data.carrots && chance(0.05) && Math.abs(race.bend(bot.race.at + 3)) < 8) bot.press('primary');
  },
});
