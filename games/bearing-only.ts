// Bearing Only: small salvage boats in black water. A noise is a line on the chart: it tells where to, and never how far.
const HALF = 40; // the chart is a square, so many metres from its middle to the edge
const NEAR = 3; // the lamp of a boat shows a wreck so near
const PING = 28;
const PING_WAIT = 8;
const WINCH = 5;
const REACH = 32; // of a torpedo
const FAST = 8;
const EARS = 14; // so far a torpedo hears
const VEER = 70; // degrees a second
const RELOAD = 30;
const HIT = 1.6;
const OUT = 4;
const FADE = 7; // seconds that a line stays on the chart, and one from a winch for less
const WINCH_FADE = 5;
const TELL = 2.5; // seconds from one line of a winch to the next
const LONG = 75; // it ends outside of what one sees
/** Every noise has its own colour. */
const NOISE: any = {
  winch: { color: '#ffae42', wide: 0.16 },
  launch: { color: '#ff3b3b', wide: 0.3 },
  ping: { color: '#5fe3ff', wide: 0.34 },
  blast: { color: '#fff2dc', wide: 0.45 },
};
const WATER = '#06131b';
const HULL = '#73858f';
/** What the bots are like, all match long. They get lines with an error, as people see them, and never the place of a boat. */
const HABITS: any = {
  reader: { pings: true, crosses: true, wary: true },
  hunter: { blind: true },
  salvager: { pings: true, wary: true },
  careful: { pings: true, quiet: true, wary: true },
};
const ORDER = ['reader', 'hunter', 'salvager', 'careful', 'reader', 'salvager', 'hunter'];

const mix = (a: string, b: string, k: number) =>
  '#' +
  [1, 3, 5]
    .map((i) =>
      Math.round(lerp(parseInt(a.slice(i, i + 2), 16), parseInt(b.slice(i, i + 2), 16), k))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
const inside = (p: Point, edge = 2): Pos => [clamp(p[0], edge - HALF, HALF - edge), 0.1, clamp(p[2], edge - HALF, HALF - edge)];
const somewhere = () => [rand(5 - HALF, HALF - 5), 0, rand(5 - HALF, HALF - 5)];

defineGame({
  name: 'Bearing Only',
  about:
    'Salvage boats in black water. A noise shows you only its direction, never how far away it is. A ping lights up the wrecks near you, and shows everybody where you are. Most crates win.',
  story: `
    You are the captain of a small salvage boat in deep black water. Others are down here too, after the same cargo.
    Aim: most crates on board when the air runs out.

    1. The chart is black. A ping runs out as a ring, and wrecks light up where it passes. They stay on your chart.
       Everybody else sees a bright line that ends where you were.
    2. Winching up a crate takes a while and is loud. Sailing is silent.
    3. Who hears a noise sees a line towards it, but not how far away it is. Lines fade slowly, so who moves sees them cross.
    4. A torpedo turns towards what is loud. It is heard when it leaves, so there is time to fall silent and move away.
    5. Who is hit loses half of the cargo. It lies there as a new wreck, and the others hear only the explosion.
       Who was hit sees the whole way of the torpedo, back to where it was fired.

    From one place a noise stays one line. Who winches sees how far the crate is, and who only watches sees the whole chart.
    In the first seconds somebody already winches in the middle of the chart, and all others lie around it: their lines cross there.
    Marks show each of them the way to the middle once.
    Tense: ping here, or first sail away from the wreck I want? A launch is heard: let go of the winch, or finish this crate?
    The end: the air runs out for all at once. Who was hit is soon back at another place.
    Never: a boat on the chart of somebody who could not know it. A wreck that shows itself. Waiting for long after a hit.
  `,
  realm: 'neon',
  rating: '12',
  camera: 'top',
  costume: 'diver',
  players: { min: 2, max: 8, fill: 6 },
  duration: 300,
  use: [bounds({ size: [HALF * 2, HALF * 2] })],
  settings: { wrecks: { type: 'number', label: 'Wrecks at the same time', default: 4, min: 2, max: 8, step: 1 } },
  controls: [
    { key: 'Q', label: 'Ping: shows wrecks, and you' },
    { key: 'Hold E', label: 'Winch up a crate (loud)' },
    { key: 'Click', label: 'Fire a torpedo' },
  ],
  tags: ['hide and seek', 'shooting'],

  setup(game) {
    game.world({
      style: 'soft',
      ground: { color: WATER, pattern: 'none' },
      sky: { top: '#02070b', bottom: '#02070b', stars: false, clouds: false },
      fog: { color: '#02070b', near: 200, far: 400 },
      sun: { color: '#9cc4d8', intensity: 0.35 },
      ambient: { sky: '#6f98ab', ground: '#0a1a22', intensity: 0.7 },
      air: 'none',
      exposure: 1.1,
      height: 34,
      move: { speed: 5, sprint: 5, jump: 0, grip: 0.45 },
    });
    game.music(null);
    game.state = {
      wrecks: [],
      torps: [],
      rings: [],
      lines: [],
    };
    this.models(game);
    this.chart(game);
    // One is already at work in the middle. All others lie around it, so that everybody hears it from another side.
    const early = pick(game.bots);
    const others = game.players.filter((p) => p !== early);
    const at = V.ring(23, Math.max(others.length, 1), 0.1, rand());
    game.players.forEach((p) => {
      const d = p.data;
      Object.assign(d, {
        early: p === early,
        start: p === early ? [1, 0.1, 0] : at[others.indexOf(p)],
        known: [],
        heard: [],
        seen: [],
        next: 0,
        tell: 0,
        work: 0,
        rang: -9,
        out: 0,
        m: {},
      });
      Object.assign(p, { hidden: true, nameHidden: true, ghost: true });
      d.boat = game
        .spawn({ model: 'salvage', color: HULL, color2: '#ffdf9e', only: p, motor: 0, light: { color: '#bfe6ff', power: 26, range: 11 } })
        .attach(p, [0, 0.1, 0], { turns: false });
      if (p !== early) this.sink(game, [...inside(V.add(d.start, V.scale(V.norm(d.start), 11)))], 1);
    });
    shuffle(game.players).forEach((p, i) => (p.data.habit = p === early ? 'salvager' : ORDER[i % ORDER.length]));
    const first = this.sink(game, [0, 0, 0], 4);
    if (early) this.find(game, early, first);
    game.spawn({ shape: 'ring', pos: [0, 0.1, 0], size: [9, 0.1, 9], color: '#1d3f4e', mat: 'glow' });
    // Nobody who plays gets the chart of the spectators, not even in the moment when they take over from a bot.
    for (const p of game.players) p.hud({ draw: [] });
    game.every(0.25, () => this.watchers(game));
    game.every(9, () => game.synth([{ from: 46, to: 41, secs: 4, volume: 0.1, type: 'sine', hold: true }]));
  },
  spawnPoint: (_, p) => p.data.start ?? null,

  /** Once, and only for each boat itself: the way to the middle. */
  start(game) {
    for (const p of game.players) {
      if (p.isBot) continue;
      const turn = V.turn(V.at(p), [0, 0, 0]);
      const marks = [4, 7, 10, 13].map((far) => game.spawn({ model: 'heading', pos: V.at(V.go(p, turn, far), 0.2), turn, only: p }));
      marks.forEach((t, i) => game.after(6 + i, () => t.remove()));
    }
  },
  onSwap: (_, { player: p }) => void (p.data.told = false),

  /** The whole chart, for who only watches: what everybody gets, but each player has an empty one of their own instead. */
  watchers(game: Game) {
    const dot = (pos: Point, size: number, color: Color) => ({
      kind: 'circle' as const,
      x: pos[0] * 0.95,
      y: 52 + pos[2] * 0.95 - size / 2,
      w: size,
      h: size,
      color,
    });
    const boats = game.players.filter((p) => p.data.out <= 0);
    game.hud({
      draw: [
        { kind: 'box', x: 0, y: 14, w: 76, h: 76, color: '#071a24' },
        ...game.state.wrecks.slice(0, 14).map((w) => dot(w.pos, 1.4, '#ffc266')),
        ...boats.map((p) => dot(p.pos, 2, p.busy ? NOISE.winch.color : game.time - p.data.rang < 1.5 ? NOISE.ping.color : '#dfeaf0')),
        ...boats.map((p) => ({ kind: 'text' as const, x: p.pos[0] * 0.95, y: 53.5 + p.pos[2] * 0.95, size: 1.8, text: p.name, color: '#8fb0be' })),
        ...game.state.torps.slice(0, 8).map((t) => dot(t.pos, 1, NOISE.launch.color)),
      ],
    });
  },

  models(game: Game) {
    const { ball, box, cyl, cone } = PART;
    game.models({
      salvage: [
        [1.5, 1, 3.2],
        ball([0, 0.4, 0], [1.2, 0.75, 3.1], 'A'),
        box([0, 0.75, 0.25], [0.6, 0.5, 0.9], '#4c5b63'),
        cyl([0, 1.05, 0.1], [0.34, 0.12, 0.34], 'B', { mat: 'glow' }),
        ball([0, 0.45, -1.42], [0.4, 0.32, 0.3], 'B', { mat: 'glow' }),
        box([0, 0.4, 1.55], [1.3, 0.1, 0.4], '#4c5b63'),
      ],
      hulk: [
        [3.4, 0.6, 1.8],
        box([-0.6, 0.18, 0], [2, 0.3, 1.1], '#4e4438', { turn: [0, 8, 6] }),
        box([1.05, 0.14, 0.15], [0.9, 0.24, 0.9], '#3d352c', { turn: [0, -22, -8] }),
        box([-0.5, 0.46, 0.1], [0.5, 0.36, 0.5], 'A', { mat: 'glow' }),
        box([0.15, 0.4, -0.2], [0.4, 0.3, 0.4], 'A', { mat: 'glow' }),
      ],
      heading: [[1.2, 0.2, 1.4], cone([0, 0, 0], [1, 1.4, 0.2], '#4f8398', { turn: [-90, 0, 0], mat: 'glow' })],
      torpedo: [[0.4, 0.4, 1.6], ball([0, 0.2, 0], [0.34, 0.34, 1.5], '#c9d1d5'), ball([0, 0.2, -0.6], [0.28, 0.28, 0.4], NOISE.launch.color, { mat: 'glow' })],
    });
  },

  /** Depth in the colour, a thin grid, and the edge. */
  chart(game: Game) {
    const flat = (pos: Point, size: Point, color: Color, shape: any = 'box', mat: any = 'matte') => game.spawn({ shape, pos, size, color, mat });
    for (let i = 0; i < 5; i++) {
      const [x, , z] = somewhere();
      const wide = rand(16, 26);
      const deep = i % 2;
      for (let k = 0; k < 4; k++)
        flat(
          [x + k * 0.8, 0.01 + i * 0.012 + k * 0.003, z - k * 0.6],
          [wide - k * 4.5, 0.01, wide * 0.8 - k * 3.6],
          mix(WATER, deep ? '#020609' : '#113241', (k + 1) / 4.5),
          'cyl',
        );
    }
    for (let i = -HALF; i <= HALF; i += 10) {
      const edge = Math.abs(i) === HALF;
      const color = edge ? '#2c5566' : '#0f2935';
      flat([i, 0.09, 0], [edge ? 0.25 : 0.07, 0.02, HALF * 2], color, 'box', 'glow');
      flat([0, 0.09, i], [HALF * 2, 0.02, edge ? 0.25 : 0.07], color, 'box', 'glow');
    }
  },

  sink(game: Game, pos: Point, n = 2) {
    const wreck = { pos: [pos[0], 0, pos[2]], n };
    game.state.wrecks.push(wreck);
    return wreck;
  },

  /** A wreck comes on the chart of one player, and stays there until they see that it is empty. */
  find(game: Game, p: Player, wreck: any) {
    if (p.data.known.some((k) => k.wreck === wreck)) return;
    const t = game.spawn({ model: 'hulk', pos: wreck.pos, turn: rand(360), color: '#ffc266', only: p, use: 'Winch up a crate', hold: WINCH, reach: 2.6 });
    p.data.known.push({ wreck, t, pos: wreck.pos });
    if (p.isBot) return;
    const flash = game.spawn({ shape: 'ring', pos: V.at(wreck.pos, 0.2), size: [5, 0.1, 5], color: '#ffc266', mat: 'glow', only: p });
    game.after(1.4, () => flash.remove());
    p.sound('ding', { volume: 0.25 });
  },

  /** A noise: everybody else gets a line. With `end` it stops there, and marks the place. */
  hear(game: Game, kind: string, at: Point, by: Player | null, end = false) {
    const { lines } = game.state;
    for (const p of game.players) {
      if (p === by || p.data.out > 0) continue;
      const from = V.at(p);
      const turn = V.turn(from, at) + (end ? 0 : rand(-4, 4));
      if (p.isBot) {
        // They notice it a moment later.
        game.after(rand(0.3, 0.9), () => {
          p.data.heard = p.data.heard.filter((l) => game.time - l.t < 9);
          p.data.heard.push({ kind, turn, from, t: game.time });
          if (end) p.data.seen = [{ pos: V.at(at), t: game.time }];
        });
        continue;
      }
      if (!p.data.told && kind === 'winch') {
        p.data.told = true;
        p.tip('Sail across the line. Where the next one crosses it, somebody is at work');
      }
      // From the same place to the same noise it stays one line.
      const same = lines.find((l) => l.p === p && l.kind === kind && !end && V.flat(l.from, from) < 3 && Math.abs(V.bend(l.turn, turn)) < 10);
      if (same) {
        Object.assign(same, { t: game.time, step: -1 });
        continue;
      }
      const long = end ? V.flat(from, at) : LONG;
      const { color, wide } = NOISE[kind];
      const line = (w: number, y: number, color: Color, mat: any) =>
        game.spawn({ pos: V.at(V.go(from, turn, long / 2), y), size: [w, 0.03, long], turn, color, mat, only: p });
      const parts = [line(wide, 0.16, color, 'glow')];
      if (kind !== 'winch') parts.push(line(wide * 5, 0.12, mix(WATER, color, 0.22), 'glow'));
      if (end) parts.push(game.spawn({ shape: 'ring', pos: V.at(at, 0.16), size: [3.4, 0.1, 3.4], color, mat: 'glow', only: p }));
      lines.push({ p, kind, from, turn, parts, color, wide, long, t: game.time, step: 0, fade: kind === 'winch' ? WINCH_FADE : FADE });
    }
  },

  /** Where the newest line of a kind crosses an older one from another place, or null. */
  cross(game: Game, p: Player, kind: string) {
    const mine = p.data.heard.filter((l) => l.kind === kind);
    const l = mine.at(-1);
    if (!l || game.time - l.t > 3) return null;
    const a = V.dir(l.turn);
    for (const m of mine) {
      const b = V.dir(m.turn);
      const d = a[0] * b[2] - a[2] * b[0];
      if (V.flat(l.from, m.from) < 5 || Math.abs(d) < 0.12 || V.dot(a, b) < 0.4) continue;
      const far = ((m.from[0] - l.from[0]) * b[2] - (m.from[2] - l.from[2]) * b[0]) / d;
      if (far > 0 && far < 60) return { pos: V.go(l.from, l.turn, far), far, turn: l.turn };
    }
    return null;
  },

  ping(game: Game, p: Player) {
    if (p.data.out > 0 || !p.ready('ping', PING_WAIT)) return;
    p.data.rang = game.time;
    const at = V.at(p);
    // It rolls away, and comes back.
    game.synth([
      { from: 1180, to: 1120, secs: 1.4, volume: 0.32, type: 'sine', at: 0 },
      { from: 590, to: 560, secs: 1.2, volume: 0.12, type: 'sine', at: 0 },
      { from: 1140, to: 1080, secs: 1.6, volume: 0.1, type: 'sine', at: 0.9 },
      { from: 1100, to: 1040, secs: 2, volume: 0.045, type: 'sine', at: 1.8 },
    ]);
    const ring = game.spawn({ shape: 'ring', pos: V.at(at, 0.2), size: [1, 0.1, 1], color: NOISE.ping.color, mat: 'glow', only: p });
    game.state.rings.push({ p, at, ring, r: 0.5, left: [...game.state.wrecks] });
    this.hear(game, 'ping', at, p, true);
  },

  fire(game: Game, p: Player, turn: number) {
    if (p.data.out > 0 || !p.ready('torpedo', RELOAD)) return;
    const pos = V.at(V.go(p, turn, 1.6), 0.4);
    const t = game.spawn({ model: 'torpedo', pos, turn, only: p, trail: NOISE.launch.color });
    game.state.torps.push({ by: p, t, pos, turn, far: 0, way: [V.at(p, 0.3)], next: 0 });
    game.synth([
      { from: 900, to: 160, secs: 0.9, volume: 0.35, type: 'noise', at: 0 },
      { from: 150, to: 60, secs: 0.8, volume: 0.3, type: 'sawtooth', at: 0 },
    ]);
    this.hear(game, 'launch', V.at(p), p);
  },

  onAction(game, { player: p, action }) {
    if (action === 'ability') this.ping(game, p);
    if (action === 'primary') this.fire(game, p, p.turn);
  },

  onUse(game, { player: p, thing }) {
    const k = p.data.known.find((k) => k.t === thing);
    if (!k) return;
    if (k.wreck.n > 0) {
      k.wreck.n--;
      p.gain(1, 'crate');
      p.sound('coin', { volume: 0.4 });
    } else p.tip('Empty. Somebody was faster');
    if (k.wreck.n > 0) return;
    this.forget(p, k);
    const s = game.state;
    if (!s.wrecks.includes(k.wreck)) return;
    s.wrecks = s.wrecks.filter((w) => w !== k.wreck);
    while (s.wrecks.length < game.settings.wrecks) this.sink(game, somewhere());
  },

  forget(p: Player, k: any) {
    k.t.remove();
    p.data.known = p.data.known.filter((o) => o !== k);
  },

  tick(game, dt) {
    const s = game.state;
    for (const p of game.players) this.boat(game, p, dt);
    for (const r of [...s.rings]) {
      r.r += dt * 17;
      r.ring.size = [r.r * 2, 0.1, r.r * 2];
      for (const w of r.left.filter((w) => V.flat(w.pos, r.at) < r.r)) {
        r.left.splice(r.left.indexOf(w), 1);
        if (w.n > 0) this.find(game, r.p, w);
      }
      if (r.r < PING) continue;
      r.ring.remove();
      s.rings.splice(s.rings.indexOf(r), 1);
    }
    for (const t of [...s.torps]) this.swim(game, t, dt);
    // Sharp at first, then thinner and darker, until the water has it back.
    s.lines = s.lines.filter((l) => {
      const step = Math.floor(((game.time - l.t) / l.fade) * 7);
      if (step === l.step) return true;
      l.step = step;
      if (step >= 7) return void l.parts.forEach((t) => t.remove());
      const color = mix(l.color, WATER, 0.12 + step * 0.125);
      Object.assign(l.parts[0], { color, size: [l.wide * (1 - step * 0.09), 0.03, l.long] });
      if (l.parts[1]) l.parts[1].color = mix(WATER, l.color, 0.22 * (1 - step / 6));
      if (l.parts[2]) l.parts[2].color = color;
      return true;
    });
  },

  boat(game: Game, p: Player, dt: number) {
    const d = p.data;
    if (d.out > 0) {
      if ((d.out -= dt) > 0) return;
      const at = best(Array.from({ length: 8 }, somewhere), (a) => Math.min(...game.players.map((o) => (o === p ? 99 : V.flat(a, o)))))!;
      p.teleport(inside(at));
      Object.assign(d, { heard: [], seen: [], m: {} });
      Object.assign(p, { frozen: false });
      d.boat.hidden = false;
      return;
    }
    // The own engine, deep and quiet. Nobody else hears it.
    const pace = Math.round(p.pace);
    if (!p.isBot && d.boat.motor !== pace) d.boat.motor = pace;
    for (const w of game.state.wrecks) if (w.n > 0 && V.flat(w.pos, p) < NEAR) this.find(game, p, w);
    this.progress(game, p, (d.work = p.busy ? d.work + dt : 0));
    if (!p.busy || game.time < d.next) return;
    d.next = game.time + 1;
    game.synth([
      { from: 62, to: 74, secs: 0.45, volume: 0.17, type: 'sawtooth', at: 0 },
      { from: 74, to: 60, secs: 0.4, volume: 0.13, type: 'sawtooth', at: 0.45 },
      { from: 420, to: 340, secs: 0.12, volume: 0.07, type: 'noise', at: 0.2 },
    ]);
    if (game.time < d.tell) return;
    d.tell = game.time + TELL;
    // Its own rings: this is loud.
    if (!p.isBot) {
      const ring = game.spawn({ shape: 'ring', pos: V.at(p, 0.15), size: [4, 0.1, 4], color: NOISE.winch.color, mat: 'glow', only: p });
      game.after(0.35, () => (ring.size = [7, 0.1, 7]));
      game.after(0.7, () => ring.remove());
    }
    this.hear(game, 'winch', V.at(p), p);
  },

  /** A bar beside the wreck, that fills while one holds on. */
  progress(game: Game, p: Player, work: number) {
    const d = p.data;
    if (p.isBot || !work) {
      d.bar?.forEach((t) => t.remove());
      d.bar = null;
      return;
    }
    const full = 5;
    const left = [p.pos[0] - full / 2, 0.5, p.pos[2] + 3];
    const part = (color: Color, y: number, size: Point) => game.spawn({ pos: V.add(left, [size[0]! / 2, y, 0]), size, color, mat: 'glow', only: p });
    d.bar ??= [part('#3a2a12', 0, [full, 0.04, 0.7]), part(NOISE.winch.color, 0.06, [0.05, 0.04, 0.5])];
    const [base, fill] = d.bar;
    const wide = Math.max(0.05, Math.ceil((work / WINCH) * 25) / 25) * full;
    if (Math.abs(fill.size[0] - wide) < 0.01) return;
    fill.size = [wide, 0.04, 0.5];
    fill.pos = [base.pos[0] - full / 2 + wide / 2, fill.pos[1], fill.pos[2]];
  },

  /** A torpedo goes straight, and turns to the nearest noise that it hears. */
  swim(game: Game, t: any, dt: number) {
    const s = game.state;
    const loud = game.players.filter((p) => p.data.out <= 0 && (p !== t.by || t.far > 8) && (p.busy || game.time - p.data.rang < 1) && V.flat(p, t.pos) < EARS);
    const to = best(loud, (p) => -V.flat(p, t.pos));
    if (to) t.turn += clamp(V.bend(t.turn, V.turn(t.pos, V.at(to))), -VEER * dt, VEER * dt);
    t.pos = V.at(V.go(t.pos, t.turn, FAST * dt), 0.4);
    t.far += FAST * dt;
    t.t.moveTo(t.pos, dt, t.turn);
    if (game.time > t.next) {
      t.next = game.time + 0.25;
      t.way.push(V.at(t.pos, 0.3));
      // One sees it only when it is near.
      t.t.only = game.players.filter((p) => p === t.by || V.flat(p, t.pos) < 10);
    }
    const hit = game.players.find((p) => p !== t.by && p.data.out <= 0 && V.flat(p, t.pos) < HIT);
    if (hit) this.sunk(game, hit, t);
    if (!hit && t.far < REACH && Math.max(Math.abs(t.pos[0]), Math.abs(t.pos[2])) < HALF) return;
    t.t.remove();
    s.torps.splice(s.torps.indexOf(t), 1);
  },

  sunk(game: Game, p: Player, t: any) {
    const at = V.at(p);
    const lost = Math.ceil(p.score / 2);
    p.score -= lost;
    if (lost) this.sink(game, at, lost);
    Object.assign(p.data, { out: OUT, work: 0 });
    this.progress(game, p, 0);
    p.frozen = true;
    p.data.boat.hidden = true;
    p.data.boat.motor = 0;
    // Both see the whole way that it went, and a ring where it was fired.
    const only = [p, t.by].filter((o) => !o.isBot);
    if (only.length) {
      const color = NOISE.launch.color;
      const signs = [
        game.spawn({ shape: 'none', pos: at, only, color, rope: { points: [...t.way.slice(-39), V.at(at, 0.3)], wide: 0.3 }, mat: 'glow' }),
        game.spawn({ shape: 'ring', pos: V.at(t.way[0], 0.2), size: [4, 0.1, 4], color, mat: 'glow', only }),
        game.spawn({ shape: 'ring', pos: V.at(at, 0.2), size: [6, 0.1, 6], color: NOISE.blast.color, mat: 'glow', only }),
      ];
      game.after(OUT + 1, () => signs.forEach((x) => x.remove()));
    }
    p.shake(1);
    p.banner('Hit', { sub: lost ? `You lost ${lost} of ${lost + p.score} crates` : 'It came from the red ring', color: NOISE.launch.color, secs: 3 });
    t.by.tip(lost ? 'Hit. The cargo lies there' : 'Hit. That boat was empty');
    game.synth([
      { from: 260, to: 40, secs: 1.8, volume: 0.5, type: 'noise', at: 0 },
      { from: 70, to: 32, secs: 2.2, volume: 0.45, type: 'sine', at: 0 },
    ]);
    this.hear(game, 'blast', at, p);
  },

  bot(game, p) {
    const d = p.data;
    const m = d.m;
    const h = HABITS[d.habit];
    if (d.out > 0 || game.time < (m.wait ?? 0)) return;
    // At first only the one in the middle is heard, so that these lines are easy to read.
    m.begin ??= game.time < 1 && !d.early ? rand(9, 16) : 0;
    const newest = (kind, age = 2.8) => d.heard.findLast((l) => l.kind === kind && game.time - l.t < age);
    const go = (to: Point) => p.goTo(inside(to), { run: true, near: 1 });
    /** Across a line, so that the next one comes from another place. */
    const aside = (turn) => go(V.go(p, turn + (Math.max(...inside(V.go(p, turn + 90, 9), 5).map(Math.abs)) < HALF - 5 ? 90 : -90), 9));

    // Shots: at where two lines cross, or, for a hunter, simply along the line.
    const c = h.crosses ? this.cross(game, p, 'winch') : null;
    if (c) m.foe = { pos: c.pos, t: game.time };
    const rang = d.seen.find((x) => game.time - x.t < 1.2);
    const l = h.blind ? newest('winch') : null;
    const aim = rang && (h.blind || h.crosses) && V.flat(p, rang.pos) < 20 ? V.turn(V.at(p), rang.pos) : c && c.far < 28 ? c.turn : l ? l.turn : null;
    if (aim !== null && !p.wait('torpedo')) {
      m.wait = game.time + rand(0.2, 0.6);
      return this.fire(game, p, aim + rand(-3, 3));
    }
    // A launch: let go and leave, when there is something to lose. Not everybody is quick enough.
    const launch = newest('launch', 0.7);
    if (launch && h.wary && launch !== m.heeded) {
      m.heeded = launch;
      if (p.score > 0 && chance({ careful: 0.95, reader: 0.75, salvager: 0.45 }[d.habit as string]!)) {
        m.wait = game.time + rand(1.8, 2.8);
        return aside(launch.turn);
      }
    }
    const k = best(d.known, (k: any) => -V.flat(p, k.pos));
    if (k) return p.useThing(k.t, { run: true });
    if (l) return go(V.go(p, l.turn, 12));
    const heard = newest('winch');
    if (h.crosses && heard && !p.wait('torpedo')) return aside(heard.turn);
    const near = m.foe && game.time - m.foe.t < 8 && V.flat(p, m.foe.pos) < 25;
    const calm = h.quiet ? !d.heard.some((o) => game.time - o.t < 4) || chance(0.02) : !(h.wary && near && p.score > 2);
    if (h.pings && calm && game.time > m.begin && !p.wait('ping') && chance(0.35)) return this.ping(game, p);
    // Search in long legs. The hunter goes to where somebody pinged.
    if (!m.leg || V.flat(p, m.leg) < 3 || game.time > m.until) {
      m.leg = h.blind && d.seen[0] ? d.seen[0].pos : somewhere();
      m.until = game.time + 14;
      d.seen = [];
    }
    go(m.leg);
  },

  hud(_, p) {
    const bar = (label, name, max, color) => ({ label, value: max - p.wait(name), max, color });
    return {
      draw: [],
      objective:
        p.data.out > 0
          ? 'The red line is the way of the torpedo'
          : p.busy
            ? 'Hold on, or let go and be silent'
            : p.data.known.length
              ? 'Winch up crates'
              : 'Find a wreck',
      bars: [bar('Ping', 'ping', PING_WAIT, NOISE.ping.color), bar('Torpedo', 'torpedo', RELOAD, NOISE.launch.color)],
    };
  },

  onTimeUp: (game) => game.end({ reason: 'The air has run out' }),
});
