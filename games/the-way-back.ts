// The Way Back: down is easy. The one rope out carries only so many, and everybody below knows how many are left.

/** What a reading from each level is worth. 0 is the ice above. */
const WORTH = [0, 1, 3, 6, 10];
const DEEP = WORTH.length - 1;
/** Each level is so wide and so much lower than the one before it. To the right it goes down, to the left home. */
const WIDE = 27;
const HIGH = 5.5;
const GRAVITY = 24;
/** From the feet up to the hands of who hangs, and from there to the rope of a flying fox. */
const HANDS = 1.3;
const STRAP = 0.95;
const LONG = 5;
const GLOW: Color[] = ['#ffffff', '#9fd4ff', '#fff0b0', '#ffb14a', '#ff6a3c'];
const [WARM, DARK, STEEL] = ['#ffb35c', '#2b3442', '#aeb8c6'];
const HABITS = ['reads', 'counts', 'three', 'follows', 'two', 'deepest', 'moody'];
/** The left end of a level is the cliff of the one above it. */
const left = (level: number) => (level - 1) * WIDE;
const floorOf = (level: number) => -level * HIGH;
/** Seconds down a level and up again, as people learn them in the first dives. */
const [DOWN, UP] = [5.6, 6];

defineGame({
  name: 'The Way Back',
  about: 'Bring readings out of the glacier. The deeper they are from, the more they are worth. But the last rope out holds only so many people.',
  story: `
    You take readings in a glacier, on the last day before the plane comes. Everybody works for themselves.
    Aim: the most points when the time is up. A reading counts only when you have brought it up to the ice.

    1. Steel ropes with handles carry you down, one level after the other. Down is easy, and each level pays much more than the one before.
    2. The way up is on foot, and different on each level: a lift, a trampoline, a narrow gap between two walls, and at the end a rope.
    3. That last rope is the same for all. Each person who gets out on it breaks one strand. The lamps on every level show how many are left.
    4. When the last strand breaks, all who are still below lose what they carry. A winch brings them up, and a new rope is hung up for all.
    5. The colour around a person shows how deep they have been. Who is out goes down again at once.

    Tense: three strands, and four people nearer to the rope than I am. Deeper for more, or turn now, and take a strand from the others?
    The end: the time is up. What is still below then counts nothing. Nobody is ever out.
    Never: a rope that breaks without having shown its last strand. More than a few seconds of waiting. A fall that costs more than time.
  `,
  realm: 'north',
  rating: 'everyone',
  camera: 'side',
  costume: 'winter',
  music: { style: 'tense', energy: 0.35 },
  players: { min: 1, max: 8, fill: 6 },
  duration: 330,
  controls: [
    { key: 'A D', label: 'Run. Right is down, left is home' },
    { key: 'Space', label: 'Jump, let go, and kick off a wall' },
  ],
  tags: ['climbing', 'nerve'],

  setup(game) {
    game.killY = floorOf(DEEP) - 20;
    game.world({
      water: { on: false },
      air: 'snow',
      height: 21,
      style: 'soft',
      sky: { top: '#5f7f9c', bottom: '#c9d8e2', stars: false, clouds: false },
      fog: { color: '#51687c', near: 35, far: 120 },
      sun: { color: '#e8f2ff', intensity: 1.6, dir: [-0.5, 1, 0.6] },
      ambient: { sky: '#bcd2e6', ground: '#3b4a5c', intensity: 1.1 },
      move: { speed: 5, sprint: 7, jump: 10, gravity: GRAVITY },
    });
    game.spawnPoints = game.players.map((_, i) => [-16 + i * 1.1, 0.05, 0]);
    this.models(game);
    this.ice(game);
    const cars = [];
    for (let level = 0; level < DEEP; level++) cars.push(...this.fox(game, level, level ? 3 : 5));
    const knot = game.spawn({ shape: 'sphere', pos: [4.6, -2.6 + HANDS, -0.35], size: [0.26, 0.3, 0.26], color: WARM });
    const top = game.spawn({ shape: 'none', pos: [4.6, -2.6 + HANDS + LONG, -0.35], size: [0.1, 0.1, 0.1], color: '#d9b98a' });
    const next = game.spawn({
      shape: 'sphere',
      pos: [0, -3, 0],
      size: [0.22, 0.22, 0.22],
      color: WARM,
      mat: 'glow',
      label: 'Next',
      hidden: true,
      solid: false,
    });
    const lift = game.spawn({ pos: [left(4) + 1.45, floorOf(4) - 0.1, 0], size: [2.5, 0.3, 2.4], color: '#8a5a3a', solid: 'top' });
    game.state = {
      cars,
      swing: { next, line: [], tall: 3.4, a: 0, v: 0, by: null, thing: knot, top },
      lift: { thing: lift, y: floorOf(4) + 0.2, v: 0, wait: 0 },
      gone: [],
      left: 0,
      all: 0,
      ropes: 0,
    };
  },
  models(game: Game) {
    const { box, cyl } = PART;
    // The hands are at its foot. The rope runs over their heads.
    game.model('trolley', {
      parts: [
        cyl([0, STRAP, -0.1], [0.3, 0.08, 0.3], STEEL, { turn: [90, 0, 0] }),
        box([0, STRAP / 2, -0.32], [0.07, STRAP, 0.04], DARK),
        box([0, 0, -0.2], [0.62, 0.09, 0.3], WARM),
      ],
    });
  },
  /** The levels, darker the deeper they are, with a post of lamps on each. */
  ice(game: Game) {
    const shade = ['#dfe9f0', '#a9c3d6', '#7b9cb7', '#557794', '#3a566f'];
    const lamps: Thing[][] = [];
    for (let level = 0; level <= DEEP; level++) {
      const [x, wide] = level ? [left(level), WIDE] : [-22, 22];
      const y = floorOf(level);
      game.block([x + wide / 2, y - 9, 0], [wide, 9, 5], shade[level]!);
      // The wall behind it.
      game.spawn({ pos: [x + wide / 2, y - 1, -7], size: [wide, 16 - level, 2], color: shade[Math.min(DEEP, level + 1)], solid: false });
      for (let i = 0; i < 4; i++)
        game.spawn({
          model: 'rock',
          pos: [x + rand(1, wide - 1), y, -3.4 - rand(0, 1)],
          size: [rand(1, 3), rand(0.8, 3), 1.5],
          turn: rand(0, 360),
          color: shade[level],
          solid: false,
        });
      const post = level ? x + 18.6 : -9;
      game.spawn({ pos: [post, y, -2], size: [0.16, 4, 0.16], color: DARK, solid: false });
      const light = game.spawn({ shape: 'none', pos: [post, y + 3.4, 0.4], size: [0.1, 0.1, 0.1], light: { color: WARM, power: 26, range: 15 } });
      lamps.push([
        light,
        ...Array.from({ length: 16 }, (_, i) =>
          game.spawn({
            shape: 'sphere',
            pos: [post - 1.4 + (i % 8) * 0.4, y + 4.4 - Math.floor(i / 8) * 0.5, -1.9],
            size: [0.27, 0.27, 0.27],
            color: DARK,
            hidden: true,
          }),
        ),
      ]);
      // Daylight comes through the ice, less on each level.
      if (level) game.spawn({ shape: 'none', pos: [x + 9, y + 5, 1.5], size: [0.1, 0.1, 0.1], light: { color: '#bfe0ff', power: 40 - level * 10, range: 18 } });
      if (level < DEEP) game.spawn({ pos: [x + wide - 6, y + 1.35, 0], size: [2, 0.25, 2], color: '#6b5646', solid: 'top' });
      if (level) game.spawn({ shape: 'none', pos: [x + 16.5, y + 1.4, 0], size: [0.1, 0.1, 0.1], label: '+' + WORTH[level] });
    }
    game.block([left(DEEP) + WIDE + 1, floorOf(DEEP) - 1, 0], [2, 14, 5], shade[4]!);
    game.block([-23, -2, 0], [2, 14, 5], shade[1]!);
    // What the last rope hangs from, and up to it.
    game.spawn({ pos: [-1, 0, -1.1], size: [0.24, 3.9, 0.24], color: DARK, solid: false });
    game.spawn({ pos: [1.95, 3.75, -1], size: [6.2, 0.24, 0.24], color: DARK, solid: false });
    const step = (x: number, y: number, wide: number) => game.spawn({ pos: [x, y - 0.3, 0], size: [wide, 0.3, 2.2], color: '#6b5646', solid: 'top' });
    step(11.4, floorOf(1) + 1.6, 3.2);
    step(8.5, floorOf(1) + 3.1, 2.6);
    // The narrow gap, and the trampoline.
    game.block([left(2) + 3.65, floorOf(2) + 2.3, 0], [0.5, 2.6, 2.4], shade[1]!);
    game.spawn({ shape: 'box', pos: [left(3) + 3, floorOf(3), 0], size: [5.8, 0.12, 2.2], color: '#c7803e', solid: 'top' });
    this.lamps = lamps;
  },
  /** A rope from the end of one level far into the next, with some handles that come back by themselves. */
  fox(game: Game, level: number, count: number) {
    const from: Pos = [left(level + 1) - 3.5, floorOf(level) + 3.3 + HANDS, 0];
    const to: Pos = [left(level + 1) + 17, floorOf(level + 1) + 1.1 + HANDS, 0];
    const up = (p: Pos): Pos => [p[0], p[1] + STRAP + 0.05, -0.1];
    game.spawn({ shape: 'none', pos: up(from), size: [0.1, 0.1, 0.1], color: STEEL, rope: { points: [up(to)], wide: 0.06 } });
    // A lamp, so that one sees that the box and the handle belong together.
    game.spawn({
      shape: 'sphere',
      pos: [from[0], from[1] + 1.25, -1],
      size: [0.4, 0.4, 0.4],
      color: WARM,
      mat: 'glow',
      solid: false,
      light: { color: WARM, power: 22, range: 7 },
    });
    for (const p of [from, to])
      game.spawn({ pos: [p[0], p[1] - (p === from ? 4.6 : 1.9), -1.1], size: [0.2, p === from ? 5.8 : 3, 0.2], color: DARK, solid: false });
    return Array.from({ length: count }, () => ({
      tall: 1.8,
      level,
      from,
      to,
      k: 0,
      v: 0,
      by: null,
      idle: 9,
      thing: game.spawn({ model: 'trolley', pos: from, solid: false }),
    }));
  },

  start(game) {
    const habits = shuffle(HABITS);
    game.bots.forEach((p, i) => (p.data.habit = habits[i % habits.length]));
    for (const p of game.players) {
      Object.assign(p.data, { trips: 0, sum: 0 });
      // They climb past each other.
      p.ghost = true;
    }
    this.hang(game);
  },

  // --- The rope that counts ---

  /** A new rope, and everybody stands on the ice. */
  hang(game: Game) {
    const s = game.state;
    s.all = s.left = clamp(Math.round(game.players.length * rand(0.5, 1.9)), 3, 16);
    s.ropes++;
    s.over = false;
    Object.assign(s.swing, { a: 0, v: 0, by: null });
    s.swing.thing.hidden = false;
    game.players.forEach((p, i) => {
      if (p.data.dev) this.letGo(game, p, [0, 0, 0]);
      Object.assign(p.data, { deep: 0, up: false, think: null, flies: null });
      p.camera(null);
      Object.assign(p, { glow: null, frozen: false, speed: 1, jump: 1, pose: 'stand' });
      if (s.ropes > 1) p.teleport([-8 - i * 1.1, 0.05, 0]);
    });
    this.show(game);
    game.banner('The rope holds ' + s.left, { secs: 1.8 });
    game.sound('bell');
  },
  show(game: Game) {
    const s = game.state;
    s.swing.top.rope = s.left ? { points: [], wide: 0.03 + 0.012 * s.left, to: s.swing.thing } : null;
    for (const [light, ...row] of this.lamps) {
      light.light = s.left ? { color: s.left > 2 ? WARM : '#ff5a3c', power: 8 + 18 * Math.min(1, s.left / 6), range: 15 } : null;
      row.forEach((l, i) => {
        l.hidden = i >= s.all;
        const lit = i < s.left;
        Object.assign(l, { color: lit ? (s.left > 2 ? WARM : '#ff5a3c') : DARK, mat: lit ? 'glow' : 'matte' });
      });
    }
  },
  out(game: Game, p: Player) {
    const s = game.state;
    const d = p.data;
    const deep = d.deep;
    p.gain(WORTH[deep]!, 'from level ' + deep);
    Object.assign(d, { deep: 0, up: false, think: null, trips: d.trips + 1, sum: d.sum + deep });
    p.glow = null;
    s.left--;
    this.show(game);
    p.sound('coin');
    game.sound('crack', null, { volume: s.left > 2 ? 0.8 : 1 });
    game.fx('sparks', s.swing.top, { color: WARM });
    if (s.left > 0) return;
    // The last strand.
    s.over = true;
    s.swing.thing.hidden = true;
    game.sound('break');
    game.shake(0.4);
    game.banner('The rope is gone', { sub: p.name + ' was the last one out', secs: 2.6 });
    for (const q of game.players) {
      const e = q.data;
      if (!e.deep) continue;
      e.trips++;
      e.sum += e.deep;
      q.tip('You lose the reading from level ' + e.deep);
      q.sound('lose');
    }
    game.after(3.4, () => !game.ended && this.hang(game));
  },
  /** On which level somebody is, seen from the side. */
  level: (p: Player) => (p.pos[0] < 0 ? 0 : Math.min(DEEP, Math.floor(p.pos[0] / WIDE) + 1)),

  // --- To hold on: a small floor under the feet that goes along ---

  hold(game: Game, p: Player, dev, hands: Point) {
    const feet = V.add([hands[0]!, hands[1]!, 0], [0, -HANDS, 0]);
    dev.by = p;
    const grip = game.spawn({ shape: 'none', pos: V.add(feet, [0, -0.1, 0]), size: [1, 0.1, 1], solid: 'top' });
    Object.assign(p.data, { dev, grip, held: game.time, press: null });
    if (p.isBot) p.stop();
    // On the way down one sees farther.
    if (dev !== game.state.swing) p.camera({ fov: 66 });
    p.teleport(feet);
    // Whoever still holds the key from the jump has to let go of it first.
    Object.assign(p, { pose: 'hang', speed: 0, jump: 0.6, frozen: true });
    game.sound('click', p);
  },
  /** The engine counts who jumps off as on that floor for another second. So it goes on straight, but out of the way. */
  letGo(game: Game, p: Player, speed: Point) {
    const d = p.data;
    // It must not take anybody down with it who still stands on it.
    if (p.onGround) d.grip.remove();
    else game.state.gone.push({ grip: d.grip, v: speed[0], t: 0 });
    d.dev.by = null;
    Object.assign(d, { dev: null, grip: null, flies: true });
    p.effect('grab', 0.6);
    if (speed[1]) p.push([0, speed[1], 0]);
    Object.assign(p, { pose: 'stand', speed: 0.7, jump: 1, frozen: false });
    game.sound('whoosh', p, { volume: 0.5 });
  },
  ride(game: Game, dev, hands: Point, speed: Point, dt: number) {
    dev.thing.moveTo(hands, dt);
    const p: Player | null = dev.by;
    if (p) {
      const { grip, held } = p.data;
      if (p.frozen && game.time - held > 0.1 && !p.input.jump) p.frozen = false;
      const off = !p.onGround && game.time - held > 0.1;
      if (off || Math.abs(p.pos[0] - grip.pos[0]) > 1) return this.letGo(game, p, speed);
      grip.moveTo([hands[0]!, hands[1]! - HANDS - 0.1, 0], dt);
      return;
    }
    for (const q of dev.line ?? game.alive) {
      const up = q.pos[1] + HANDS - hands[1]!;
      if (q.data.dev || q.onGround || q.stunned || q.wait('grab') || Math.abs(q.pos[0] - hands[0]!) > 1.1 || up < -0.9 || up > dev.tall) continue;
      dev.catches?.(q);
      return this.hold(game, q, dev, hands);
    }
  },

  tick(game, dt) {
    const s = game.state;
    if (!s.ropes || game.ended) return;
    for (const g of s.gone) {
      g.t += dt;
      if (g.t > 1.3) g.grip.remove();
      else {
        // Never just above the floor, where it would lift somebody who stands there and take them down with it.
        const [x, y] = g.grip.pos;
        const over = y - floorOf(x < 0 ? 0 : Math.min(DEEP, Math.floor(x / WIDE) + 1));
        const by = [1, 1.4, 0.4].find((b) => over - b < -0.4 || over - b > 0.6)!;
        g.grip.moveTo([x + g.v * dt, y - (g.t < 0.35 ? by : 0), 0], dt);
      }
    }
    s.gone = s.gone.filter((g) => g.t <= 1.3);
    const waits = new Set();
    for (const c of s.cars) this.glide(game, c, waits, dt);
    this.swings(game, s.swing, dt);
    this.lifts(game, s.lift, dt);
    for (const p of game.alive) {
      this.body(game, p, dt);
      if (p.isBot) this.quick(game, p);
      p.data.jumped = p.input.jump;
    }
  },
  /** Nobody keeps a handle for ever. */
  slips(game: Game, p: Player): boolean {
    if (game.time - p.data.held < 7) return false;
    p.tip('Your hands slip');
    this.letGo(game, p, [0, 0, 0]);
    return true;
  },
  glide(game: Game, c, waits: Set<number>, dt: number) {
    const far = V.sub(c.to, c.from);
    const long = V.len(far);
    if (c.by && c.k === 1) this.slips(game, c.by);
    if (c.by) {
      c.v += (GRAVITY * (-far[1] / long) - 0.07 * c.v * c.v) * dt;
      c.idle = 0;
    } else c.v = (c.idle += dt) > 0.4 ? -16 : 0;
    c.k = clamp(c.k + (c.v * dt) / long, 0, 1);
    if (c.k === 1 || (c.k === 0 && !c.by)) c.v = 0;
    const at = V.add(c.from, V.scale(far, c.k));
    // Only one handle at a time is in reach, the others wait a little farther up.
    const first = !c.by && c.k === 0 && !waits.has(c.level);
    if (first) waits.add(c.level);
    if (c.by || first) this.ride(game, c, at, V.scale(far, c.v / long), dt);
    else c.thing.moveTo(at, dt);
  },
  swings(game: Game, w, dt: number) {
    const p: Player | null = w.by;
    // Who stood on the steps first is next, and has a light over their head while somebody else swings.
    for (const q of game.alive) {
      const there = q.data.deep && !q.data.dev && !q.data.flies && this.level(q) === 1 && q.pos[1] > floorOf(1) + 1.4;
      q.data.queue = there ? (q.data.queue ?? game.time) : null;
    }
    w.line = game.alive.filter((q) => q.data.queue).sort((a, b) => a.data.queue - b.data.queue);
    w.next.hidden = !p || !w.line.length;
    if (w.line.length) w.next.moveTo(V.add(w.line[0].pos, [0, 2.5, 0]), dt);
    const push = p ? (p.isBot ? Math.sign(w.v) : p.input.x) : 0;
    w.v += ((-GRAVITY / LONG) * Math.sin(w.a) - (p ? 0.05 : 0.9) * w.v + (push * w.v > 0 && Math.abs(w.a) < 0.7 ? push * 0.8 : 0)) * dt;
    w.a += w.v * dt;
    if (game.state.over) return p ? this.letGo(game, p, [0, 0, 0]) : undefined;
    // Nobody hangs there for ever while others wait.
    if (p && this.slips(game, p)) return;
    const at: Point = [4.6 + Math.sin(w.a) * LONG, -2.6 + HANDS + LONG - Math.cos(w.a) * LONG, -0.35];
    // Who jumps on brings their speed along, and that is at least enough to get out on the first swing.
    w.catches = (q: Player) => (w.v = ((q.vel[0] < 0 ? -1 : 1) * Math.max(9, Math.abs(q.vel[0]))) / LONG);
    this.ride(game, w, at, [Math.cos(w.a) * w.v * LONG, Math.sin(w.a) * w.v * LONG, 0], dt);
  },
  /** It goes up with whoever is on it, and comes back empty. */
  lifts(game: Game, l, dt: number) {
    const x = l.thing.pos[0];
    const [low, high] = [floorOf(4) + 0.2, floorOf(3)];
    const on = game.alive.filter((p) => Math.abs(p.pos[0] - x) < 1.3 && Math.abs(p.pos[1] - l.y) < 0.4 && p.onGround).length;
    l.wait = on ? 0 : l.wait + dt;
    const want = on ? 4.5 : l.wait > 0.4 ? -4.5 : 0;
    l.v += clamp(want - l.v, -14 * dt, 14 * dt);
    const y = clamp(l.y + l.v * dt, low, high);
    if (y === l.y) l.v = 0;
    l.y = y;
    l.thing.moveTo([x, y - 0.3, 0], dt);
  },

  /** What a place does with who is there. */
  body(game: Game, p: Player, dt: number) {
    const s = game.state;
    const d = p.data;
    const [x, y] = p.pos;
    const level = this.level(p);
    if (p.onGround && !d.dev) {
      if (d.flies) p.camera(null);
      d.flies = null;
      if (p.speed !== 1) p.speed = 1;
      // The first touch of anything on a level counts, also of a box. But not the edge of the cliff above it.
      if (y > -0.3 && d.deep && !s.over) this.out(game, p);
      else if (level > d.deep && y < floorOf(level) + 4.5 && !s.over) {
        d.deep = level;
        p.glow = GLOW[level]!;
        p.sound('ding');
      }
    }
    if (y < floorOf(level) - 0.5 && y > floorOf(level) - 9 && !d.dev) p.teleport([x, floorOf(level) + 0.05, 0]);
    // On a bot one sees it when it turns, and on a person by where they are.
    if (!p.isBot) d.up = !!d.deep && (level < d.deep || x < left(level) + 11);
    if (p.input.jump && !d.jumped) d.pressed = game.time;
    // The trampoline reaches to the cliff, so that who comes down again is on it. It also lifts who only walks on, or holds the key.
    const pad = x - left(3) < 5.9 && y - floorOf(3) < 0.6 && level === 3;
    if (pad && p.vel[1] > -0.5 && (d.fall < -2 || p.onGround) && p.ready('pad', 0.25)) {
      p.push([0, clamp(-d.fall * 0.9 + 6.5, 12, 21.5) - Math.max(0, p.vel[1]), 0]);
      game.sound('jump', p);
    }
    d.fall = p.onGround || (pad && p.vel[1] > -0.5) ? 0 : p.vel[1];
    // The narrow gap: a kick from wall to wall.
    const [a, b] = [left(2), left(2) + 3.4];
    const between = !p.onGround && y > floorOf(2) + 0.3 && y < floorOf(1) && x > a && x < b;
    d.side = !between ? 0 : x - a < 0.6 ? 1 : b - x < 0.6 && y > floorOf(2) + 0.9 ? -1 : 0;
    d.wall = d.side ? (d.wall ?? 0) + dt : 0;
    if (d.side && p.vel[1] < -3) {
      // Slides down slowly. Only a push up ends a fall.
      p.push([0, 0.01, 0]);
      p.push([0, -3, 0]);
    }
    // People may press a little too early or too late.
    if (d.side) Object.assign(d, { near: d.side, nearAt: game.time });
    if (between && !p.isBot && game.time - (d.nearAt ?? -9) < 0.2 && game.time - (d.pressed ?? -9) < 0.25) this.kick(game, p);
    // How it works, and once more for who is still down there after a while.
    if (p.isBot || !d.up || level !== 2 || x > a + 4 || y > floorOf(1) - 0.3) d.told = null;
    else if (game.time - (d.told ?? -9) > 6) {
      d.told = game.time;
      p.tip('Jump to a wall, and off it to the other');
    }
  },
  kick(game: Game, p: Player) {
    if (!p.ready('kick', 0.2)) return;
    p.data.pressed = -9;
    p.push([p.data.near * 7 - p.vel[0], 10.5 - Math.max(0, p.vel[1]), 0]);
    game.sound('step', p);
  },
  /** Off the edge is a way down as well. It takes about as long as the rope. */
  onLand(game, { player: p, speed }) {
    if (speed < 15.7 || p.data.dev || game.state.over || Math.abs(p.pos[0] - left(3) - 3) < 3.2) return;
    p.stun(0.7);
    game.sound('step', p);
  },

  /** Nobody should get out of the world. If it happens, it costs the way and the reading. */
  onFall(game, { player: p }) {
    Object.assign(p.data, { deep: 0, up: false, think: null });
    p.glow = null;
    p.teleport([-8, 0.05, 0]);
  },

  // --- Bots ---

  /** Whether a bot goes deeper from where it stands. It knows what everybody sees: the lamps, and where people are. */
  deeper(game: Game, p: Player) {
    const s = game.state;
    const at = p.data.deep;
    if (at >= DEEP) return false;
    const others = game.players.filter((o) => o !== p && o.data.deep);
    const home = others.filter((o) => o.data.up);
    switch (p.data.habit) {
      case 'two':
        return at < 2;
      case 'three':
        return at < 3;
      case 'deepest':
        return true;
      case 'moody':
        return chance(0.55);
      case 'follows':
        return !home.length;
      case 'counts':
        return s.left > home.length + at;
    }
    // Reads: for each depth, how many will be out before me, and is it worth the time?
    const before = (o: Player, secs: number) => {
      const usual = o.data.trips ? clamp(Math.round(o.data.sum / o.data.trips), 1, DEEP) : 2;
      const now = this.level(o);
      const to = Math.max(usual, now);
      let t = o.data.up ? now * UP : (to - now) * DOWN + to * UP;
      let n = 0;
      for (; t < secs; t += usual * (UP + DOWN)) n++;
      return n;
    };
    const rate = (to: number) => {
      const t = (to - at) * DOWN + to * UP;
      const n = game.players.reduce((n, o) => n + (o === p ? 0 : before(o, t)), 0);
      const spare = s.left - Math.min(n, t / 3) + rand(-1, 1);
      return WORTH[to]! / (1 + Math.exp(-(spare - 0.6) / 0.7)) / (t + 3);
    };
    return best([0, 1, 2, 3, 4].slice(at), rate)! > at;
  },
  /** What needs the right moment. Like people they are up to a tenth of a second late, and hold the key for a while. */
  quick(game: Game, p: Player) {
    const d = p.data;
    const { swing } = game.state;
    if (!p.onGround && p.vel[1] > 7 && !d.jumped && !(d.key > game.time)) d.key = game.time + rand(0.15, 0.4);
    if (d.key > game.time) return p.press('jump');
    if (d.dev && !p.frozen) {
      const now = d.dev === swing ? swing.a < -0.55 && swing.v < 0 : d.dev.k > 0.86;
      if (now) d.press ??= game.time + rand(0, 0.1);
      if (d.press && game.time >= d.press) {
        d.press = null;
        d.key = game.time + rand(0.15, 0.4);
        p.press('jump');
      }
    }
    if (d.side && d.wall > (d.late ??= rand(0.05, 0.22))) {
      this.kick(game, p);
      d.late = null;
    }
  },
  bot(game, p) {
    const s = game.state;
    const d = p.data;
    if (d.dev || s.over || p.stunned) return;
    const [x, y] = p.pos;
    const level = this.level(p);
    const at = left(level);
    const floor = floorOf(level);
    const run = { run: true };
    if (level && p.onGround && level === d.deep && !d.up && d.asked !== s.ropes * 10 + level + d.trips * 1000) {
      // They stop for a moment and look at the lamps.
      d.think ??= game.time + rand(0.2, 0.8);
      if (game.time < d.think) return p.stop();
      d.think = null;
      d.asked = s.ropes * 10 + level + d.trips * 1000;
      d.up = !this.deeper(game, p);
    }
    if (!d.up) {
      const edge = left(level + 1);
      if (d.flies) return p.goTo([at + 19, floor, 0], run);
      // Onto the box, and from there to the handle.
      if (y < floor + 1.4) return p.goTo([edge - 6 + (p.id % 3) * 0.2, floor + 1.6, 0], run);
      const free = s.cars.some((c) => c.level === level && !c.by && c.k === 0);
      if (p.onGround && !free) return p.goTo([edge - 6.4, floor + 1.6, 0]);
      return p.goTo([edge - 3.5, floor + 3.3, 0], run);
    }
    // Home.
    const roof = floorOf(level - 1);
    if (level === 0) return p.goTo([-3, 0, 0], run);
    if (level === 1) {
      if (d.flies) return p.goTo([-3, 0, 0], run);
      if (y < floor + 1.4) return p.goTo([x < 9.8 ? 13 : 11.8, x < 9.8 ? floor : floor + 1.6, 0], run);
      if (y < floor + 2.9) return p.goTo([8.9, floor + 3.1, 0]);
      const ready = !s.swing.by && Math.abs(s.swing.a) < 0.25 && Math.abs(s.swing.v) < 0.8;
      return ready || !p.onGround ? p.goTo([4.6, floor + 3.1, 0], run) : p.goTo([8.9, floor + 3.1, 0]);
    }
    if (level === 2) {
      if (y > roof - 0.4) return p.goTo([at - 2, roof, 0], run);
      if (!p.onGround) return p.goTo([d.side ? (d.side > 0 ? at - 1 : at + 5) : p.vel[0] < 0 ? at - 1 : at + 5, y, 0], run);
      if (x < at + 2.6) p.press('jump');
      return p.goTo([at + 0.2, floor, 0], run);
    }
    if (level === 3) {
      if (y > roof + 0.3) return p.goTo([at - 2, roof, 0], run);
      if (Math.abs(x - at - 4.6) < 1.2 && p.onGround) p.press('jump');
      // Over the edge only with the bounce that gets there.
      const high = y + (Math.max(0, p.vel[1]) * p.vel[1]) / 2 / GRAVITY > roof + 0.7;
      return p.goTo([at + (high ? 1.2 : 4.5), y, 0], run);
    }
    // The lift.
    const free = s.lift.y < floor + 0.5;
    const on = Math.abs(x - at - 1.45) < 1.3 && Math.abs(y - s.lift.y) < 0.5;
    if (on) return p.goTo([s.lift.y > roof - 0.3 ? at - 2 : at + 1.45, y, 0], { run: s.lift.y > roof - 0.3 });
    return p.goTo([free ? at + 1.45 : at + 4 + (p.id % 3) * 0.6, floor, 0], run);
  },

  hud(game, p) {
    const s = game.state;
    const d = p.data;
    if (!s.ropes) return;
    const carry = d.deep ? 'You carry ' + WORTH[d.deep]! + (WORTH[d.deep] === 1 ? ' point' : ' points') : 'Nothing with you';
    return {
      objective: s.over ? 'A new rope is coming' : d.deep ? 'Deeper, or back while the rope holds?' : 'Take a handle down',
      lines: [carry],
    };
  },
  onTimeUp: (game) => game.end({ reason: 'The plane is here' }),
});
