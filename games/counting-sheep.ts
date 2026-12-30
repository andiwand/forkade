// Counting Sheep: two teams of dogs, one flock. Sheep run away from a dog, so the trick is where one stands.
const W = 30;
const D = 21;
/** A pen on each side: where its gate stands, how far it goes to the sides, and half the width of the gate. */
const GATE = 21;
const SIDE = 5.5;
const OPEN = 2.6;
const PONDS = [
  [-7, 0, 9, 3],
  [7, 0, -9, 3],
];
const BARK = 10;

/** In a pen: 0 or 1, or -1 on the meadow. */
const penOf = (x, z) => (Math.abs(x) < GATE || Math.abs(z) > SIDE ? -1 : x < 0 ? 0 : 1);
const away = (from, x, z) => {
  const far = Math.hypot(x - from[0], z - from[2]) || 0.01;
  return [(x - from[0]) / far, (z - from[2]) / far, far];
};

defineGame({
  name: 'Counting Sheep',
  about:
    'You are a sheepdog. Sheep run away from you, so get behind them and drive them into the pen of your team. A bark sends them off, lying low keeps them calm. The black ones are quick and count three. And now and then somebody comes out of the woods who only looks like a dog.',
  story: `
    You are a sheepdog, two teams of dogs share one meadow, and the sheep run away from every dog.
    Aim: drive them into the pen of your team, and have more points than the other team when the time is up.

    1. One gets behind a sheep, seen from the gate, and drives it there. Where one stands is everything.
    2. Who runs scares them from farther away. Who sneaks can get close, and they stay calm.
    3. A bark sends the sheep ahead off to where one looks. It is strong, but it also scatters them.
    4. A sheep in the pen counts for the team of that pen, whoever drove it. It goes into the barn, and a new one comes to the meadow.
    5. Black sheep are quicker and worth more. Towards the end some more of them come.
    6. Now and then a wolf comes out of the woods and runs after the flock. Who barks at it chases it away and scores.

    Tense: one black sheep, or a few white ones? Go on driving, or see to the wolf first?
    The end: the clock. Nobody is ever out, and the points of a team count together.
    A team with fewer dogs sometimes gets a point more for a sheep.
    In front of a gate the sheep run only from the dogs of that team, so nobody can block it by standing there. A bark still works.
    Never: a sheep that gets out of a pen again. A meadow that stays empty. A wolf that eats a sheep, it only scares them.
  `,
  realm: 'plaza',
  rating: 'everyone',
  music: { style: 'sunny' },
  players: { min: 1, max: 8, fill: 4 },
  duration: 170,
  teams: [
    { name: 'Red', color: '#ff5d5d' },
    { name: 'Blue', color: '#3f8cff' },
  ],
  use: [bounds({ size: [W * 2, D * 2] })],
  settings: { flock: { type: 'number', label: 'Sheep on the meadow', default: 15, min: 6, max: 24, step: 1 } },
  controls: [
    { key: 'Click', label: 'Bark: they run where you look' },
    { key: 'C', label: 'Sneak: they stay calm' },
    { key: 'Shift', label: 'Run' },
  ],
  tags: ['dogs', 'teams', 'herding'],

  setup(game) {
    game.world({ ground: { color: '#86b96a', pattern: 'grass' }, move: { speed: 6.2, sprint: 9.2, jump: 1.1 } });
    game.state = { sheep: [], wolf: null };
    const fence = (x, z, w, d) => {
      const long = Math.max(w, d);
      for (const y of [0.32, 0.68]) game.spawn({ pos: [x, y, z], size: [w || 0.08, 0.12, d || 0.08], color: '#f5ead8' });
      for (let i = 0; i <= long; i += long / Math.ceil(long / 2.6))
        game.spawn({ pos: [x + (w ? i - w / 2 : 0), 0, z + (d ? i - d / 2 : 0)], size: [0.2, 0.95, 0.2], color: '#e6d5b8' });
    };
    for (const k of [-1, 1]) {
      fence(0, k * D, W * 2, 0);
      fence(k * W, 0, 0, D * 2);
      for (const z of [-1, 1]) {
        fence((k * (GATE + W)) / 2, z * SIDE, W - GATE, 0);
        fence(k * GATE, (z * (SIDE + OPEN)) / 2, 0, SIDE - OPEN);
      }
      const { name, color } = game.teams[k < 0 ? 0 : 1];
      game.spawn({ pos: [(k * (GATE + W)) / 2, 0.01, 0], size: [W - GATE, 0.04, SIDE * 2], color: '#e3c878' });
      for (const z of [-OPEN, OPEN]) {
        game.spawn({ shape: 'cyl', pos: [k * GATE, 0, z], size: [0.28, 4, 0.28], color: '#fff3e0' });
        game.spawn({ shape: 'sphere', pos: [k * GATE, 3.9, z], size: [0.55, 0.55, 0.55], color });
      }
      game.spawn({ pos: [k * GATE, 3, 0], size: [0.12, 0.8, OPEN * 2], color, label: 'The pen of ' + name });
      game.spawn({ model: 'house', pos: [k * (W + 6), 0, 0], turn: k * 90, size: [9, 7, 7], color, color2: '#fff3e0' });
    }
    for (const [x, , z, r] of PONDS) {
      game.spawn({ shape: 'cyl', pos: [x, 0, z], size: [r * 2 + 0.7, 0.05, r * 2 + 0.7], color: '#d8c79a' });
      game.spawn({ shape: 'cyl', pos: [x, 0.02, z], size: [r * 2, 0.05, r * 2], color: '#5db7de', mat: 'glow' });
    }
    game.scatter(['tree', 'tree', 'pine', 'bush'], 70, { radius: 64, inner: 39, gap: 3, color: '#5aa469' });
    game.scatter(['flower', 'flower', 'mushroom'], 34, { radius: 20, gap: 2, avoid: PONDS.map(([x, y, z, r]) => ({ at: [x, y, z], radius: r + 0.5 })) });
    for (const p of game.players) {
      p.hidden = true;
      p.data.dog = game.spawn({ model: 'dog' });
      p.data.dog.attach(p);
      this.onDress(game, { player: p });
    }
    for (let i = 0; i < game.settings.flock; i++) this.sheep(game);
  },
  /** People play their own pet, with a collar in the colour of the team. */
  onDress(game, { player: p }) {
    const coat = pick([
      ['#3a3340', '#f6f4ee'],
      ['#c98a4b', '#fff3e0'],
      ['#8d99ae', '#f6f4ee'],
      ['#5b4038', '#f0dcc0'],
    ]);
    const own = p.pet?.look ?? { model: 'dog', color: coat[0], color2: coat[1], style: { ears: pick(['hanging', 'pointed']) } };
    Object.assign(p.data.dog, { ...own, color3: game.teams[p.team].color, style: { ...own.style, wears: 'collar' }, label: p.name });
  },
  spawnPoint(game, p) {
    const k = p.team ? 1 : -1;
    const i = game.team(p.team).indexOf(p);
    return [k * (GATE - 9), 0.1, (i - (game.team(p.team).length - 1) / 2) * 2.6, k * 90];
  },

  // --- The flock ---
  sheep(game: Game, black = chance(0.16)) {
    const at = [rand(-9, 9), 0, rand(-14, 14)];
    const t = game.spawn({ model: 'sheep', pos: at, turn: rand(360), ...(black ? { color: '#4a4452', color2: '#2b2430' } : {}) });
    game.state.sheep.push({ t, x: at[0], z: at[2], vx: 0, vz: 0, worth: black ? 3 : 1, fear: 0, by: null, home: 0, mood: rand(360), next: rand(4) });
  },
  /** Everything that a sheep wants, as a speed: away from teeth, near the others but not into them, and off the fences. */
  wish(game: Game, s) {
    let [x, z] = [0, 0];
    const add = (dx, dz, k) => {
      x += dx * k;
      z += dz * k;
    };
    const inside = penOf(s.x, s.z);
    // In front of a gate they mind only the dogs of that team, so nobody can guard it by standing there. A bark still sends them off.
    const gate = Math.abs(s.z) < SIDE && Math.abs(s.x) > GATE - 7 ? (s.x < 0 ? 0 : 1) : null;
    let nearest = 99;
    for (const p of game.players) {
      const [dx, dz, far] = away(p.pos, s.x, s.z);
      const near = p.crouching ? 2.6 : p.running ? 7.5 : 6;
      if (far > near || (gate !== null && p.team !== gate)) continue;
      add(dx, dz, 8.5 * (1 - far / near) + 0.8);
      if (s.home || far > nearest) continue;
      nearest = far;
      s.by = p;
      s.fear = Math.max(s.fear, 0.4);
    }
    const { wolf } = game.state;
    if (wolf) {
      const [dx, dz, far] = away(wolf.t.pos, s.x, s.z);
      if (far < 9) {
        add(dx, dz, 9 * (1 - far / 9) + 1);
        s.fear = 0.6;
      }
    }
    let [mx, mz, n] = [0, 0, 0];
    for (const o of game.state.sheep) {
      if (o === s) continue;
      const [dx, dz, far] = away([o.x, 0, o.z], s.x, s.z);
      if (far < 1.25) add(dx, dz, (1.25 - far) * 7);
      else if (far < 6 && !o.home && !s.home) {
        mx += o.x;
        mz += o.z;
        n++;
      }
    }
    if (n) {
      const [dx, dz, far] = away([mx / n, 0, mz / n], s.x, s.z);
      if (far > 1) add(-dx, -dz, s.fear > 0 ? 1.5 : 0.35);
    }
    for (const [px, , pz, r] of PONDS) {
      const [dx, dz, far] = away([px, 0, pz], s.x, s.z);
      if (far < r + 1.2) add(dx, dz, (r + 1.2 - far) * 6);
    }
    // Along a fence they find out of a corner by themselves.
    const edge = (v, end) => (Math.abs(v) > end - 1.6 ? -Math.sign(v) * (Math.abs(v) - end + 1.6) * 5 : 0);
    if (inside < 0) add(edge(s.x, Math.abs(s.z) < SIDE ? 99 : W), edge(s.z, D), 1);
    if (s.home) add(inside < 0 ? Math.sign(s.x) * 3 : edge(s.x, W) + (Math.abs(s.x) < GATE + 1.5 ? Math.sign(s.x) * 3 : 0), edge(s.z, SIDE), 1);
    return [x, z];
  },
  graze(game: Game, s, dt: number) {
    if ((s.next -= dt) < 0) {
      s.next = rand(2, 6);
      s.walk = chance(0.45);
      s.mood += rand(-90, 90);
    }
    let [x, z] = this.wish(game, s);
    if (s.walk && s.fear <= 0) {
      const d = V.dir(s.mood);
      x += d[0] * 0.9;
      z += d[2] * 0.9;
    }
    s.fear = Math.max(0, s.fear - dt);
    const most = (s.worth > 1 ? 8.2 : 6.6) * (s.home ? 0.6 : 1);
    const k = Math.min(1, most / (Math.hypot(x, z) || 1));
    const soft = 1 - Math.exp(-dt * 5);
    s.vx += (x * k + (s.push?.[0] ?? 0) - s.vx) * soft;
    s.vz += (z * k + (s.push?.[2] ?? 0) - s.vz) * soft;
    if (s.push) s.push = V.len(s.push) < 0.4 ? null : V.scale(s.push, Math.exp(-dt * 1.8));
    if (Math.hypot(s.vx, s.vz) < 0.25) return;
    // The fence of a pen stops them, except where its gate is.
    let [nx, nz] = [clamp(s.x + s.vx * dt, 0.6 - W, W - 0.6), clamp(s.z + s.vz * dt, 0.6 - D, D - 0.6)];
    if (penOf(nx, nz) !== penOf(s.x, s.z) && (s.home || Math.abs(nz) > OPEN - 0.2)) {
      if (penOf(nx, s.z) !== penOf(s.x, s.z)) nx = s.x;
      if (penOf(nx, nz) !== penOf(s.x, s.z)) nz = s.z;
    }
    const turn = V.turn([s.vx, 0, s.vz]);
    const old = s.t.turn;
    s.x = nx;
    s.z = nz;
    s.t.moveTo([nx, 0, nz], dt, old + V.bend(old, turn) * (1 - Math.exp(-dt * 9)));
  },
  /** One more in a pen: it goes to who has driven it there last. */
  count(game: Game, s) {
    const team = penOf(s.x, s.z);
    if (s.home || team < 0 || Math.abs(s.x) < GATE + 0.9) return;
    s.home = game.time;
    s.push = null;
    const p = s.by?.team === team ? s.by : pick(game.team(team));
    if (p) {
      // A smaller team gets as much more as it has fewer dogs.
      const size = game.team(team).length;
      const worth = s.worth + (chance(game.team(1 - team).length / size - 1) ? 1 : 0);
      p.score += worth;
      s.t.label = '+' + worth;
      game.fx('confetti', s.t, { sound: 'coin' });
    }
    this.baa(game, s);
    // It goes into the barn, and another one comes to the meadow.
    game.after(4, () => {
      game.fx('dust', s.t);
      s.t.remove();
      game.state.sheep = game.state.sheep.filter((o) => o !== s);
      this.sheep(game);
    });
  },
  baa: (game: Game, s) =>
    game.synth(
      Array.from({ length: 5 }, (_, i) => ({ from: 340 - i * 14 + (i % 2) * 45, to: 310 - i * 14, secs: 0.09, at: i * 0.085, type: 'sawtooth', volume: 0.16 })),
      s.t,
    ),

  // --- Who comes out of the woods ---
  prowl(game: Game) {
    if (game.state.wolf || game.timeLeft < 15) return;
    const at = [rand(-10, 10), 0, pick([-1, 1]) * (D + 6)];
    const t = game.spawn({
      model: 'dog',
      pos: at,
      color: '#5a5f6b',
      color2: '#a9adb8',
      size: [0.55, 1.25, 1.5],
      style: { ears: 'pointed', wears: 'nothing' },
      label: 'Wolf',
    });
    game.state.wolf = { t, home: at, until: game.time + 16, off: false };
    game.banner('A wolf!', { sub: 'Bark at it before it scatters the flock', color: '#c9ced8', secs: 2.2 });
    game.sound('roar', t, { volume: 0.5 });
  },
  hunt(game: Game, dt: number) {
    const w = game.state.wolf;
    if (!w) return;
    const { pos } = w.t;
    if (game.time > w.until) w.off = true;
    const free = best(
      game.state.sheep.filter((s) => !s.home),
      (s) => -V.flat([s.x, 0, s.z], pos),
    );
    const to = w.off || !free ? w.home : [free.x, 0, free.z];
    const far = V.flat(pos, to);
    if (far < 0.8 && (w.off || !free)) {
      w.t.remove();
      game.state.wolf = null;
      return;
    }
    const step = V.scale(V.norm(V.sub(to, pos)), Math.min(far, (w.off ? 9 : 5.4) * dt));
    w.t.moveTo(V.add(pos, step), dt, V.turn(pos, to));
  },

  onAction(game, { player: p, action }) {
    if (action !== 'primary' || !p.ready('bark', 1.3)) return;
    const dir = V.dir(p.turn);
    const at = (s) => [s.x, 0, s.z];
    game.fx('ring', V.go(p.pos, dir, 1.2), { size: 1.6, color: game.teams[p.team].color, sound: 'bark' });
    const heard = (pos) => {
      const far = V.flat(p, pos);
      return far < BARK && (far < 2 || p.facing(pos) > 0.55) ? 1 - far / BARK / 2 : 0;
    };
    for (const s of game.state.sheep) {
      const k = s.home ? 0 : heard(at(s));
      if (!k) continue;
      s.push = V.scale(dir, 8.5 * k);
      s.fear = 1;
      s.by = p;
    }
    const w = game.state.wolf;
    if (!w || w.off || !heard(w.t.pos)) return;
    w.off = true;
    p.gain(2, 'for chasing the wolf away');
    game.fx('dust', w.t);
    game.feed(p.name + ' has chased the wolf away');
  },

  start(game) {
    game.every(33, () => this.prowl(game));
    game.finale(40, { text: 'The black sheep are loose', sub: 'They are quick, and each counts three' }, () => {
      for (let i = 0; i < 3; i++) this.sheep(game, true);
    });
    game.every(3, () => {
      const s = pick(game.state.sheep);
      if (s) this.baa(game, s);
    });
  },
  tick(game, dt) {
    for (const s of game.state.sheep) {
      this.graze(game, s, dt);
      if (game.playing) this.count(game, s);
    }
    this.hunt(game, dt);
  },
  hud: (game, p) => ({
    objective: 'Drive the sheep into the pen of ' + game.teams[p.team].name,
    crosshair: false,
    slots: [{ key: 'Click', label: 'Bark', color: '#ffd23f', active: !p.wait('bark') }],
  }),

  bot(game, bot) {
    const d = bot.data;
    const k = bot.team ? 1 : -1;
    const gate = [k * (GATE + 2), 0, 0];
    const w = game.state.wolf;
    if (w && !w.off && d.brave && bot.distance(w.t) < 22) {
      bot.goTo(w.t, { run: true, near: 3 });
      if (bot.distance(w.t) < 7) bot.press('primary', w.t);
      return;
    }
    if (!w) d.brave = chance(0.4);
    const free = game.state.sheep.filter((s) => !s.home);
    if (!free.includes(d.goal) || chance(0.02)) {
      const taken = game.bots.filter((b) => b !== bot && b.team === bot.team).map((b) => b.data.goal);
      const cost = (s) => V.flat([s.x, 0, s.z], gate) + bot.distance([s.x, 0, s.z]) * 0.7 - s.worth * 3 + (taken.includes(s) ? 9 : 0);
      d.goal = best(free, (s) => -cost(s));
    }
    if (!d.goal) return bot.wander({ radius: 10 });
    const at = [d.goal.x, 0, d.goal.z];
    // Not straight through the fence: first to where the gate can be seen.
    const via = Math.abs(at[2]) > OPEN && Math.abs(at[0]) > GATE - 5 ? [k * (GATE - 7), 0, 0] : gate;
    const [dx, dz] = away(via, at[0], at[2]);
    const behind = [clamp(at[0] + dx * 3.4, 1 - W, W - 1), 0, clamp(at[2] + dz * 3.4, 1 - D, D - 1)];
    const [bx, bz, far] = away(bot.pos, at[0], at[2]);
    // How well it stands behind the sheep: 1 is exactly on the line to the gate.
    const line = -(bx * dx + bz * dz);
    if (line > 0.86 && far < 7) {
      bot.goTo(at, { near: 1.5 });
      if (line > 0.95 && far < 6 && chance(0.12)) bot.press('primary', at);
    } else if (line < 0 && far < 6) {
      // Around it, so that it doesn't run the wrong way.
      const side = Math.sign(bx * dz - bz * dx) || 1;
      bot.goTo([clamp(at[0] - dz * 6 * side, 1 - W, W - 1), 0, clamp(at[2] + dx * 6 * side, 1 - D, D - 1)], { run: true, near: 0.8 });
    } else bot.goTo(behind, { run: far > 5, near: 0.7 });
  },
});
