// Giddy Up: horses, hedges and three tracks. Jump late enough to be at the top right over the fence.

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
const PACE = 12.5;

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
    jumping(),
  ],
  controls: [
    { key: 'W A S D', label: 'Ride and steer' },
    { key: 'Space', label: 'Jump: late, so that you are highest over the fence' },
    { key: 'Click', label: 'Spur: costs a carrot' },
  ],
  tags: ['racing', 'horses', 'jumping'],

  setup(game) {
    game.world({ ground: { color: '#86bd63', pattern: 'grass' }, move: { speed: PACE, sprint: PACE, jump: 8.4, gravity: 22 } });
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

  onDrive(game, { player: p }) {
    if (p.wait('fast') && p.onGround && p.ready('dust', 0.15)) game.fx('dust', p, { color: '#d8b483', size: 0.9 });
  },
});
