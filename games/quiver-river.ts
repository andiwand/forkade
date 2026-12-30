// Quiver River: everybody stands on one raft, and the river brings the targets.
const { cyl, ball } = PART;

const LONG = 172;
const START = 84;
/** How far from the middle the banks begin. */
const BANK = 11;
const SKIES = [
  {
    name: 'In the morning',
    sky: { top: '#2f8fd8', bottom: '#dff6ff', clouds: true, stars: false },
    fog: { color: '#cdeef5', near: 60, far: 170 },
    sun: { color: '#fff4d8', intensity: 3, dir: [0.5, 0.75, 0.35] },
    ambient: { sky: '#e2f6ff', ground: '#5fa87a', intensity: 1.3 },
    water: { color: '#23a6b5' },
  },
  {
    name: 'At sunset',
    sky: { top: '#5a3f8f', bottom: '#ffab6b', clouds: true, stars: false },
    fog: { color: '#f0a070', near: 55, far: 160 },
    sun: { color: '#ffb878', intensity: 2.9, dir: [-0.7, 0.35, 0.4] },
    ambient: { sky: '#ffd0b0', ground: '#6a5a78', intensity: 1.3 },
    water: { color: '#2f7f95' },
  },
  {
    name: 'By lantern light',
    sky: { top: '#0c1440', bottom: '#3f4f98', clouds: false, stars: true },
    fog: { color: '#2f3d78', near: 45, far: 140 },
    sun: { color: '#b9c8ff', intensity: 1.6, dir: [0.4, 0.7, 0.3] },
    ambient: { sky: '#a9b8ff', ground: '#3f4a6a', intensity: 1.5 },
    water: { color: '#1b4a70' },
  },
];
const BRIGHT = ['#ff7a59', '#ff8ad1', '#9be37a', '#5fe0ff'];

defineGame({
  name: 'Quiver River',
  about:
    'One raft, one river, and everybody has a bow. Targets come by on both sides, and balloons, coconuts and tin ducks for whoever is first. Hit after hit counts more, a miss begins again.',
  story: `
    You all stand on one raft with bows, and the river carries it past everything that one can shoot at.
    Aim: most points at the end of the river. Nobody steers, and nobody shoots at each other.

    1. The raft starts, and things come up on both banks: targets, balloons, coconuts in the palms, ducks on the water, gongs far back.
    2. Balloons, coconuts and ducks are gone when somebody has hit them, so it matters who is first. Targets stay for everybody, and the
       middle is worth most. A gong counts once for each.
    3. Balloons fly off when the raft comes near. A golden one is worth the most, but it is small and faster.
    4. Hit after hit counts more. One arrow that hits nothing, and the row begins again.
    5. The parts of the river are a morning, a sunset and a night with lanterns. After the first one some targets walk.

    Tense: the easy target now, or the golden balloon before it is too high? With a long row a miss hurts more.
    The end: the raft arrives, and who was best on this part gets extra points. After the last part all points count.
    In teams the best team on a part gets the extra points, and a smaller team is not worse off there.
    Never: arrows that hurt somebody. Somebody left behind in the water: they stand on the raft again. A bow without arrows.
  `,
  realm: 'lagoon',
  costume: 'ranger',
  rating: 'everyone',
  camera: 'first',
  players: { min: 1, max: 8, fill: 5 },
  modes: ['alone', 'teams'],
  music: { style: 'sunny' },
  use: [
    rounds({ count: 3, ready: 3, seconds: 55, banner: false, reason: 'The river ends here' }),
    archery({ hits: ['target', 'balloon', 'nut', 'duck', 'gong'], walls: true, floor: -0.6 }),
  ],
  controls: [{ key: 'Hold Click', label: 'Draw the bow, let go to shoot' }],
  devices: { phone: 'ok', tablet: 'good', laptop: 'good', gamepad: 'good' },
  tags: ['archery', 'river', 'shooting gallery'],

  setup(game) {
    game.world({ move: { jump: 0 } });
    const leaf = (turn, color) => {
      const d = V.dir(turn);
      return ball([d[0] * 0.95, 4.75, d[2] * 0.95], [0.62, 0.16, 2.1], color, { turn: [-20, turn, 0] });
    };
    game.model('palm', {
      size: [3.6, 5.2, 3.6],
      parts: [
        ...[0, 1, 2, 3, 4].map((i) => cyl([0, 0.5 + i * 0.95, 0], [0.42 - i * 0.04, 1, 0.42 - i * 0.04], i % 2 ? '#9a6b45' : '#8a5d3b')),
        ...[0, 1, 2, 3, 4, 5, 6].map((i) => leaf((i / 7) * 360, i % 2 ? '#3f9a5f' : '#54b06d')),
      ],
    });
    this.banks(game);
    this.raft(game);
  },

  /** The land on both sides, the same for all rounds. */
  banks(game: Game) {
    for (const k of [-1, 1]) {
      game.spawn({ pos: [k * (BANK + 25), -2, 0], size: [50, 2.1, 330], color: '#7dbb6a', pattern: 'grass', solid: true });
      // The edge is not straight.
      for (let z = -130; z < 130; z += rand(7, 11)) {
        const w = rand(6, 11);
        game.spawn({ shape: 'cyl', pos: [k * (BANK + 1.6), -2, z], size: [w, 2.03, w * 1.3], color: pick(['#e9d8a6', '#dfcb94', '#83c06f']) });
        if (chance(0.5))
          game.spawn({ model: 'rock', pos: [k * (BANK - rand(0.4, 1.4)), -0.9, z + 3], size: [1.6, 1.1, 1.6], turn: rand(360), color: '#8d93a3' });
      }
      for (let z = -132; z < 125; z += rand(2.6, 4.2)) {
        const x = k * (BANK + rand(13, 24));
        const s = rand(1, 1.5);
        const t = game.spawn({ model: pick(['palm', 'palm', 'tree', 'bush']), pos: [x, 0, z], turn: rand(360), solid: false });
        if (t.model === 'tree') t.color = pick(['#4f9f63', '#6ab56f']);
        t.size = V.scale(t.size, s);
      }
      for (let z = -150; z <= 150; z += 34)
        game.spawn({ shape: 'sphere', pos: [k * rand(62, 74), -14, z], size: [58, rand(36, 52), 52], color: pick(['#5fa66a', '#549a62', '#6cb274']) });
    }
    // It comes round a hill, and goes round another one.
    for (const z of [-165, 165]) game.spawn({ shape: 'sphere', pos: [z * 0.12, -16, z], size: [120, 52, 60], color: '#4f9560' });
  },

  /** Wide, and higher at the back, so that nobody stands in the view of somebody else. */
  raft(game: Game) {
    const raft = (game.state.raft = game.spawn({ pos: [0, -0.5, START], size: [8.4, 0.5, 8.4], color: '#a9764b', pattern: 'planks', solid: true }));
    const on = (o) => game.spawn({ on: raft, ...o, pos: V.add(o.pos, [0, 0, START]) });
    for (const x of [-3.5, -1.2, 1.2, 3.5]) on({ shape: 'cyl', pos: [x, -0.62, -4.3], size: [0.5, 8.6, 0.5], tilt: [90, 0, 0], color: '#8a5d3b' });
    on({ pos: [0, 0, 1], size: [8.2, 0.36, 0.8], color: '#96683f', pattern: 'planks', solid: true });
    on({ pos: [0, 0, 2.8], size: [8.2, 0.72, 2.8], color: '#b5824f', pattern: 'planks', solid: true });
    // Low enough to shoot over.
    const rail = { color: '#c98f5a', solid: true };
    for (const k of [-1, 1]) {
      on({ ...rail, pos: [k * 4.15, 0, -1.8], size: [0.12, 0.6, 4.8] });
      on({ ...rail, pos: [k * 4.15, 0, 2.4], size: [0.12, 1.3, 3.6] });
      for (const z of [-4.1, 4.1]) {
        on({ shape: 'cyl', pos: [k * 4.1, 0, z], size: [0.2, 3, 0.2], color: '#6b4630' });
        on({ model: 'lantern', pos: [k * 4.1, 3, z], light: { color: '#ffb454', power: 5, range: 8 } });
      }
    }
    on({ ...rail, pos: [0, 0, -4.15], size: [8.2, 0.6, 0.12] });
    on({ ...rail, pos: [0, 0, 4.15], size: [8.2, 1.3, 0.12] });
    on({ model: 'flag', pos: [0, 0.72, 4], color: '#e4572e' });
  },
  /** Four in front and four behind them on the deck. */
  spawnPoint(game, p) {
    const i = game.players.indexOf(p);
    const x = [-1, 1, -3, 3, 0, -2, 2, 3.4][i % 8];
    return [x, i < 4 ? 0.1 : 0.8, game.state.raft.pos[2] + (i < 4 ? -2.6 : 2.6), 0];
  },

  onRound(game, { round }) {
    const s = game.state;
    const { name, ...world } = SKIES[(round - 1) % SKIES.length];
    game.world(world);
    game.clear('target', 'balloon', 'nut', 'duck', 'gong', 'course');
    s.raft.pos = [0, -0.5, START];
    s.wait = [];
    this.course(game, round);
    for (const p of game.players) {
      const at = this.spawnPoint(game, p);
      p.teleport(at, at[3]);
      p.give({ ...WEAPONS.bow, ammo: -1 });
      p.data = { row: 0, sum: 0, next: 0 };
    }
    game.banner(name, { sub: 'Round ' + round + ' of ' + game.rounds, secs: 2.2 });
  },
  onGo(game) {
    game.state.raft.moveTo([0, -0.5, START - LONG], game.timeLeft);
  },

  /** What waits along the river: each time something else, first on one side and then on the other. */
  course(game: Game, round) {
    let bag = [];
    let k = pick([-1, 1]);
    for (let z = START - 16; z > START - LONG - 12; z -= rand(4.2, 6)) {
      if (!bag.length) bag = shuffle(['target', 'target', 'target', 'balloons', 'balloons', 'palm', 'palm', 'duck', 'duck', 'gong']);
      this[bag.pop()](game, k, z, round);
      if (chance(0.8)) k = -k;
    }
  },
  /** A target that looks up the river, on two legs. In later rounds some of them walk. */
  target(game: Game, k, z, round) {
    const pos = [k * (BANK + rand(1, 9)), rand(0.4, 2.2), z];
    const size = rand(1.5, 2.1);
    const t = game.spawn({ model: 'target', pos, turn: V.turn(pos, [0, 0, z + 9]), size: [size, size, 0.24], tag: 'target' });
    for (const x of [-0.5, 0.5]) {
      const leg = V.go(pos, t.turn + 90, x);
      game.spawn({ on: t, pos: V.at(leg, -0.1), size: [0.12, pos[1] + size / 2, 0.12], color: '#6b4630' });
    }
    if (round > 1 && chance(0.4)) game.state.wait.push({ z: z + 45, go: () => this.walk(game, t, pos, k) });
  },
  walk(game: Game, t, pos, k) {
    let out = true;
    const step = () => {
      t.moveTo(V.add(pos, [out ? k * 5 : 0, 0, 0]), 2.4);
      out = !out;
      if (t.exists) game.inRound.after(2.4, step);
    };
    step();
  },
  /** They fly off when the raft comes near. */
  balloons(game: Game, k, z) {
    const at = [k * (BANK + rand(0, 6)), 0, z];
    const gold = chance(0.35);
    const list = [0, 1, 2].map((i) => {
      const best = gold && i === 1;
      return game.spawn({
        ...{ shape: 'sphere', tag: 'balloon', pos: V.add(at, [(i - 1) * 1.1, 0.4 + (i % 2) * 0.5, 0]), data: { gold: best } },
        ...{ size: best ? [0.7, 0.84, 0.7] : [0.95, 1.14, 0.95], color: best ? '#ffd23f' : pick(BRIGHT), mat: best ? 'glow' : 'matte' },
      });
    });
    game.state.wait.push({
      z: z + rand(20, 30),
      go: () => list.forEach((t, i) => t.exists && t.moveTo(V.add(t.pos, [rand(-2, 2), 22, rand(-2, 2)]), t.data.gold ? 9 : 14 + i * 3)),
    });
  },
  palm(game: Game, k, z) {
    const at = [k * (BANK + rand(1.5, 6)), 0, z];
    const palm = game.spawn({ model: 'palm', pos: at, turn: rand(360), tag: 'course', solid: false });
    palm.size = V.scale(palm.size, 1.25);
    for (const p of V.ring(0.62, 3, 5.1, rand(1))) game.spawn({ shape: 'sphere', pos: V.add(at, p), size: [0.62, 0.62, 0.62], color: '#6b4226', tag: 'nut' });
  },
  /** Ducks swim from one bank to the other and back. */
  duck(game: Game, k, z) {
    for (let i = 0; i < 3; i++) {
      const t = game.spawn({
        model: 'duck',
        pos: [k * (5.2 + i * 1.5), -0.7, z],
        turn: k > 0 ? 90 : -90,
        size: [0.8, 1.3, 1.3],
        color: '#ffd23f',
        tag: 'duck',
      });
      game.state.wait.push({
        z: z + 48,
        go: () => t.moveTo([-k * (9 - i * 1.5), -0.7, z], 9),
      });
    }
  },
  gong(game: Game, k, z) {
    const at = [k * (BANK + rand(9, 13)), 0, z];
    const turn = V.turn(at, [0, 0, z + 12]);
    game.spawn({ shape: 'cyl', pos: V.add(at, [0, 1.6, 0]), size: [1.9, 0.16, 1.9], tilt: [90, 0, 0], turn, color: '#e0a92e', mat: 'metal', tag: 'course' });
    const side = V.dir(turn + 90);
    for (const x of [-1.2, 1.2]) game.spawn({ shape: 'cyl', pos: V.go(at, side, x), size: [0.18, 3.4, 0.18], color: '#b5402f', tag: 'course' });
    game.spawn({ pos: V.add(at, [0, 3.3, 0]), size: [2.9, 0.2, 0.24], turn, color: '#b5402f', tag: 'course' });
    // What the arrow has to meet.
    game.spawn({ shape: 'none', pos: V.add(at, [0, 1.65, 0]), size: [1.8, 1.8, 1.8], tag: 'gong' });
  },

  tick(game) {
    const s = game.state;
    if (!game.live) return;
    const { pos } = s.raft;
    for (const w of s.wait) if (pos[2] < w.z) w.go();
    s.wait = s.wait.filter((w) => pos[2] >= w.z);
  },

  onArrow(game, { player: p, thing: t, pos, ring }) {
    if (!game.live) return false;
    const d = p.data;
    if (t.tag === 'gong') {
      // It rings for everybody once. After that it gives nothing, but the row goes on: it is no miss.
      if ((t.data.by ??= []).includes(p)) return void game.sound('bell', t);
      t.data.by.push(p);
    }
    const worth = { target: ring === 5 ? 8 : ring, balloon: t.data.gold ? 10 : 3, nut: 4, duck: 4, gong: 6 }[t.tag];
    d.row++;
    const n = worth * Math.min(3, 1 + Math.floor(d.row / 3));
    d.sum += n;
    p.gain(n, ring === 5 ? 'Bullseye!' : t.data.gold ? 'Gold!' : '');
    p.sound(d.row > 2 ? 'coin' : 'ding');
    if (ring === 5) game.fx('sparks', pos, { color: '#ffd23f' });
    if (t.tag === 'target') return void game.sound('punch', t);
    if (t.tag === 'gong') {
      game.sound('bell', t);
      return void game.fx('ring', pos, { color: '#ffd23f', size: 2 });
    }
    game.sound(t.tag === 'balloon' ? 'pop' : 'squish', t);
    if (t.tag === 'balloon') {
      game.fx('paint', t, { color: t.color });
      return t.remove();
    }
    t.tag = 'course';
    // Ducks fall over, and coconuts fall down.
    if (t.model === 'duck') t.tilt = [0, 0, 100];
    t.moveTo(V.at(t, t.model === 'duck' ? -2 : 0.2), t.model === 'duck' ? 0.9 : 0.7);
    if (t.model === 'duck') game.fx('splash', t);
    t.remove(1.2);
  },
  onMiss(game, { player }) {
    player.data.row = 0;
  },

  onTimeUp(game) {
    // Together with the team, if there is one.
    const most = Math.max(1, ...game.teams.map((_, i) => game.team(i).length));
    const crew = (p: Player) => (p.team < 0 ? [p] : game.team(p.team));
    // A smaller team gets as much more as it has fewer archers.
    const sum = (p: Player) => crew(p).reduce((n, o) => n + o.data.sum, 0) * (p.team < 0 ? 1 : most / crew(p).length);
    const best = Math.max(...game.players.map(sum));
    game.endRound({ winners: best ? game.players.filter((p) => sum(p) === best) : [], points: 10 });
  },
  onFall(game, { player }) {
    const at = this.spawnPoint(game, player);
    player.teleport(at, at[3]);
  },

  hud: (game, p) => ({
    objective: (p.data.sum ?? 0) + ' points on this part of the river',
    lines: [p.data.row > 2 ? p.data.row + ' hits in a row: points ×' + Math.min(3, 1 + Math.floor(p.data.row / 3)) : 'Three hits in a row count double'],
  }),

  bot(game, p) {
    const d = p.data;
    if (!game.live || game.time < d.next) return;
    if (d.aim) {
      const t = d.aim;
      d.aim = null;
      d.next = game.time + rand(0.7, 1.6);
      if (!t.exists || t.hidden) return;
      // It holds a little higher for what is far away, and nobody aims perfectly.
      const far = p.distance(t);
      const off = () => rand(-1, 1) * rand(1) * far * 0.09;
      return game.shoot(p, V.add(t.pos, [off(), t.size[1] / 2 + far * far * 0.0013 + off(), off()]));
    }
    const near = ['target', 'balloon', 'nut', 'duck', 'gong']
      .flatMap((tag) => game.find(tag))
      .filter((t) => t.pos[2] < p.pos[2] + 3 && t.pos[1] < 12 && p.distance(t) < 28 && !t.data.by?.includes(p));
    if (!near.length) return;
    d.aim = pick(near);
    d.next = game.time + 0.75;
    p.lookAt(V.add(d.aim.pos, [0, d.aim.size[1] / 2, 0]));
  },
});
