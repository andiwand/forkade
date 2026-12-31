// The House Wins: one player is the house itself, and the others are in it. They want the keys, and the house wants
// them in the cellar. Under every carpet is a trapdoor, and what turns red is about to happen.
const [S, COLS, ROWS] = [5, 5, 3]; // a room in metres, and how many
const [W, D] = [S * COLS, S * ROWS];
const [H, DOOR, PIT] = [1.5, 1.8, 3]; // walls are this high, doors and carpets this wide
const WARN = { carpet: 0.75, door: 0.45, barrel: 0.9 };
const COST = { carpet: 3, door: 2, barrel: 4, lights: 5 };
const [FULL, ROLL] = [10, 8.5];
/** By the number of runners: the locks of the front door, and how many keys lie around at once. */
const LOCKS = [5, 10, 10, 10, 8, 13, 14];
const KEYS = [1, 2, 2, 2, 2, 3, 3];
const [RED, GOLD, GREEN, WALL, DARK] = ['#ff4d3d', '#ffd23f', '#7be35a', '#8f6a9e', '#6d4c80'];
const RUGS = ['#3f8c94', '#4f6fae', '#6f9a5c'];
/** x and z of what grows on the right side of the garden. The left side is the same. */
const PLANTS = { tree: [15.6, -10.5, 15.8, -3.5, 15.8, 6.5, 8.5, -11], bush: [14.6, 1.5, 9, 10.6, 3, 10], flower: [2, 12, 4.5, 11.5, 6.5, 12.2] };
const X = (c) => (c - (COLS - 1) / 2) * S;
const Z = (r) => (r - (ROWS - 1) / 2) * S;
/** The hall is in the middle of the front, and has no trapdoor. */
const HALL = [0, 0, Z(2)];
const MAT = [0, 0, Z(2) + 1.6];
const inPit = (p: Place, t, more = 0) => Math.abs(p[0] - t.pos[0]) < PIT / 2 + more && Math.abs(p[2] - t.pos[2]) < PIT / 2 + more;
const rowAt = (z) => clamp(Math.round(z / S) + 1, 0, ROWS - 1);

const HOUSE = 'Only the house can do that';

defineGame({
  name: 'The House Wins',
  about:
    'One of you is the house, with doors, trapdoors and barrels, and the others carry keys to the front door to get out. What turns red is about to happen, and who falls into the cellar closes a lock again.',
  story: `
    One of you is the house itself, and looks down on the others, who are locked up in it and want out.
    Aim: most points when everybody was the house equally often. Runners open the front door together, the house keeps them in until time is up.

    1. The runners begin in the hall. Keys lie in the rooms, and each one opens a lock of the front door. Who carries one is slower and glows.
    2. The house pays for everything with energy, which comes back by itself: it shuts doors, pulls carpets away over the cellar,
       and rolls barrels through a row of rooms. Lights out makes it dark for the runners.
    3. What turns red is about to happen. Runners stop, run on, or jump over barrels and holes.
    4. Who falls into the cellar loses the key, closes a lock again, and is soon back in the hall. A barrel only knocks the key out of the hands,
       and it stays there for somebody else.
    5. The more locks are open, the faster the energy of the house comes back.

    Tense: for the runners, over the carpet now or wait? For the house, a small trap now, or save up for a better one?
    The end: all locks are open and the runners are out, or the time is up and the house wins the round. Then the next one is the house.
    Points for each lock and for getting out, and for the house for each fall and for keeping them in.
    Never: a door, carpet or barrel without a warning. Two carpets at once. A trapdoor in the hall. A new key right at the front door.
  `,
  realm: 'manor',
  camera: 'top',
  rating: 'everyone',
  music: 'quirky',
  players: { min: 2, max: 8, fill: 5 },
  use: [
    bounds({ size: [36, 27] }),
    rounds({ count: 3, seconds: 40, pause: 3.5, ready: 3, turns: true, roles: { house: 1 }, reason: 'Everybody was the house' }),
  ],
  settings: { energy: { type: 'number', label: 'How strong the house is', default: 1, min: 0.5, max: 2, step: 0.1 } },
  controls: [
    { key: 'Space', label: 'Jump: over barrels and holes' },
    { key: 'Click', label: 'Trap: door or carpet (house)' },
    { key: 'Right click', label: 'Barrel: in that row (house)' },
    { key: 'Q', label: 'Lights out (house)' },
  ],
  tags: ['one against all', 'traps'],

  setup(game) {
    const s: any = (game.state = { traps: [], barrels: [], locks: [], runners: [] });
    game.world({ height: 11.5 });
    this.build(game, s);
    this.garden(game);
    s.mark = game.spawn({ size: [1, 0.05, 1], mat: 'ghost', hidden: true });
    game.spawnPoints = V.ring(1.3, 8, 0.1).map(([x, y, z]) => [x, y, z + HALL[2], 0]);
    game.killY = -3.4;
  },
  build(game: Game, s) {
    const wood = (x, z, w, d) => game.block([x, -0.4, z], [w, 0.4, d], '#9a6f50', { pattern: 'planks' });
    // Low walls, so that one sees over them. Something invisible on top keeps everybody from jumping across.
    const wall = (x, z, w, d, color) => {
      game.block([x, 0, z], [w, H, d], color);
      game.spawn({ shape: 'none', pos: [x, H, z], size: [w, 2, d], solid: true });
    };
    // Two pieces of wall with a door between them.
    const door = (x, z, upright) => {
      const pos = [x, 0, z];
      const size = (long, high, wide) => (upright ? [wide, high, long] : [long, high, wide]);
      const t = game.spawn({ pos, size: size(DOOR, H, 0.2), pattern: 'planks', hidden: true });
      const top = game.spawn({ shape: 'none', pos: [x, H, z], size: size(DOOR, 2, 0.2) });
      // Doors come first: they lie close to the carpets.
      s.traps.unshift({ t, top, pos, upright, sill: game.spawn({ pos, size: size(DOOR, 0.05, 0.4) }) });
      const [part, off] = [(S - DOOR) / 2, (S + DOOR) / 4];
      for (const k of [-off, off]) upright ? wall(x, z + k, 0.2, part, WALL) : wall(x + k, z, part, 0.2, WALL);
    };
    for (let r = 0; r <= ROWS; r++)
      for (let c = 0; c <= COLS; c++) {
        const [x, z] = [X(c) - S / 2, Z(r) - S / 2];
        if (!c) wood(0, z, W + S - PIT, S - PIT);
        // A post with a lamp where walls meet, but not where the locks are.
        if (r < ROWS || c % COLS === 0) {
          game.spawn({ shape: 'cyl', pos: [x, 0, z], size: [0.44, H + 0.12, 0.44], color: '#5a3c2e' });
          game.spawn({ shape: 'sphere', pos: [x, H + 0.1, z], size: [0.3, 0.3, 0.3], color: '#ffe6a8', mat: 'glow' });
        }
        if (r === ROWS) continue;
        wood(x, Z(r), S - PIT, PIT);
        if (c % COLS) door(x, Z(r), true);
        if (c === COLS) continue;
        if (r) door(X(c), z, false);
        const color = pick(['#c9705a', '#5a8fc9', '#d9a441', '#7a9e6a']);
        game.spawn({ model: 'painting', pos: [X(c) + ((c + r) % 2 ? 1.65 : -1.65), 0.45, z + 0.16], turn: 180, size: [1, 0.75, 0.08], color });
        const pos = [X(c), 0, Z(r)];
        const hall = !V.dist(pos, HALL);
        const rug = hall ? '#f0dcae' : RUGS[(c + r) % 3];
        const t = game.block([X(c), -0.4, Z(r)], [PIT, 0.4, PIT], rug, { pattern: hall ? 'tiles' : 'carpet' });
        if (!hall) s.traps.push({ t, pos, color: rug });
      }
    wall(0, -D / 2 - 0.05, W + 0.4, 0.3, DARK);
    for (const k of [-1, 1]) {
      wall(k * (W / 2 + 0.05), 0, 0.3, D, DARK);
      wall(k * (W / 4 + DOOR / 4 + 0.05), D / 2 + 0.05, W / 2 - DOOR / 2 + 0.1, 0.3, DARK);
    }
    s.front = game.spawn({ model: 'door', color: GOLD, size: [DOOR, 1.9, 0.3] });
    game.spawn({ pos: MAT, size: [1.7, 0.04, 0.9], color: '#5fbf6a', pattern: 'stripes' });
    game.spawn({ pos: [0, -4.6, 0], size: [W, 0.4, D], color: '#4a3a3a', pattern: 'tiles' });
  },
  garden(game: Game) {
    const lawn = (x, z, w, d) => game.block([x, -0.5, z], [w, 0.48, d], '#86bf6a', { pattern: 'grass' });
    for (const k of [-1, 1]) {
      lawn(0, k * 10.7, 37, 6);
      lawn(k * 15.6, 0, 5.8, 15.4);
      for (const [model, at] of Object.entries(PLANTS))
        for (let i = 0; i < at.length; i += 2) game.spawn({ model, pos: [k * at[i], -0.02, at[i + 1]], ...(model === 'flower' && { color: '#ff70a6' }) });
    }
    game.spawn({ pos: [0, -0.02, 10.7], size: [2.4, 0.05, 5.9], color: '#e6d3b1', pattern: 'tiles' });
    game.spawn({ shape: 'cyl', pos: [0, -0.02, -10.6], size: [4, 1.4, 4], color: DARK, pattern: 'bricks', solid: true });
    game.spawn({ model: 'sofa', pos: [0, 1.38, -11], turn: 180, color: '#c9a227', solid: false });
  },
  spawnPoint: (game, p) => (p.role === 'house' ? [0, 1.5, -10.9, 180] : null),

  onRound(game) {
    const s = game.state;
    s.house = s.mark.only = game.players.find((p) => p.role === 'house');
    s.runners = game.players.filter((p) => p !== s.house);
    const n = s.runners.length;
    Object.assign(s, { energy: FULL / 2, dark: 0, open: 0, barrels: [] });
    game.clear('key', 'held', 'barrel', 'lock');
    for (const t of s.traps) this.rest(t);
    Object.assign(s.front, { pos: [0, 0, 7.55], turn: 0, solid: true });
    s.locks = Array.from({ length: LOCKS[n - 1] }, (_, i) => {
      const pos = [(i % 2 ? 1 : -1) * (1.3 + (i >> 1) * 0.55), H, 7.55];
      return game.spawn({ shape: 'sphere', pos, size: [0.42, 0.42, 0.42], color: RED, mat: 'glow', tag: 'lock' });
    });
    for (const p of game.players) {
      const is = p === s.house;
      p.data = { key: null };
      Object.assign(p, { speed: 1, jump: 1, glow: null, pose: is ? 'sit' : 'stand' });
      p.camera(is ? { mode: 'top', at: [0, 23, 13.5], to: [0, 0, 0.7] } : null);
      if (is) p.banner('You are the house', { sub: 'Keep them in', color: RED, secs: 3 });
      else p.banner('Get out of here', { sub: s.house.name + ' is the house', color: GOLD, secs: 3 });
    }
    for (let i = 0; i < KEYS[n - 1]; i++) this.newKey(game);
  },
  onGo(game) {
    // It stays in its seat. Who is frozen could not click.
    Object.assign(game.state.house, { speed: 0, jump: 0 });
    // Shorter rounds for many people, or it takes too long until everybody was the house.
    if (game.players.length > 5) game.setTimer(game.settings.seconds * 0.75);
  },

  // --- Keys ---
  newKey(game: Game, at) {
    // Never near the front door.
    const free = game.state.traps.filter((t) => !t.sill && V.flat(t.pos, HALL) > S * 1.2 && game.find('key').every((k) => V.flat(k, t.pos) > 2));
    const [x, , z] = at ?? pick(free).pos;
    const light = { color: GOLD, power: 4, range: 3 };
    game.spawn({ model: 'key', pos: [x, 0.4, z], size: [0.6, 1.1, 0.3], color: GOLD, mat: 'glow', spin: 0.4, touch: 0.4, light, tag: 'key' });
  },
  onTouch(game, { player: p, thing }) {
    if (thing.tag !== 'key' || p.data.key || !game.live || p.stunned) return false;
    Object.assign(thing, { touch: false, tag: 'held', spin: 0, light: null });
    thing.attach(p, [0, 0.75, 0.42], { turns: false });
    Object.assign(p, { speed: 0.88, glow: GOLD });
    p.data.key = thing;
    p.tip('To the front door!');
    game.sound('coin', p);
  },
  /** Takes the key away from somebody. true when there was one. */
  takeKey(p: Player) {
    const { key } = p.data;
    key?.remove();
    Object.assign(p, { speed: 1, glow: null, data: { key: null } });
    return !!key;
  },
  unlock(game: Game, p: Player) {
    const s = game.state;
    this.takeKey(p);
    s.locks[s.open].color = GREEN;
    game.fx('sparks', s.locks[s.open++], { color: GREEN, sound: 'bell' });
    p.gain(1, 'for a lock');
    if (s.open < s.locks.length) return this.newKey(game);
    Object.assign(s.front, { pos: [-DOOR / 2, 0, 8.4], turn: 90, solid: false });
    for (const r of s.runners) r.emote('dance', 3);
    game.endRound({ winners: s.runners, points: 2, text: 'They are out!' });
  },
  onTimeUp(game) {
    if (game.live) game.endRound({ winners: [game.state.house], points: 3, text: 'The house wins', color: RED });
  },

  // --- Traps ---
  pay({ state: s }, what) {
    if (s.energy >= COST[what]) return (s.energy -= COST[what]) >= 0;
    s.house.tip('Not enough energy');
    return false;
  },
  /** Can it be used now? One carpet at a time, or the house only has to press fast. And a door that was shut stays open for a while,
   *  or nobody would ever get out of the hall. */
  free: (game: Game, t) => !(t.calm > game.time) && !(t.sill ? [t] : game.state.traps.filter((o) => !o.sill)).some((o) => o.at || o.until),
  arm(game: Game, t) {
    const what = t.sill ? 'door' : 'carpet';
    if (!this.free(game, t) || !this.pay(game, what)) return;
    Object.assign(t, { at: game.time + WARN[what], since: game.time, seen: {} });
    Object.assign(t.t, { shake: 0.6, color: RED });
    game.sound(t.sill ? 'tick' : 'crack', t.pos);
    // A door looks out of the floor already.
    if (t.sill) t.sill.color = RED;
    if (t.sill) Object.assign(t.t, { hidden: false, pos: V.at(t, 0.25 - H) });
  },
  rest(t) {
    Object.assign(t, { at: 0, until: 0 });
    if (t.sill) t.sill.color = GOLD;
    if (t.sill) t.top.solid = false;
    Object.assign(t.t, t.sill ? { hidden: true, solid: false } : { shake: 0, color: t.color, solid: true, pos: V.add(t.pos, [0, -0.4, 0]) });
  },
  spring(game: Game, t) {
    Object.assign(t, { at: 0, until: game.time + (t.sill ? 3.5 : 1.8) });
    game.sound(t.sill ? 'hammer' : 'whoosh', t.pos);
    if (!t.sill) {
      t.t.solid = false;
      return t.t.moveTo(V.add(t.pos, [0, -4.1, 0]), 0.4);
    }
    // Nobody gets stuck in it.
    const i = t.upright ? 0 : 2;
    for (const p of game.state.runners) {
      const off = p.pos[i] - t.pos[i];
      if (Math.abs(off) > 0.55 || V.flat(p, t.pos) > 1.2) continue;
      p.teleport(p.pos.with(i, t.pos[i] + (Math.sign(p.vel[i]) || Math.sign(off) || 1) * 0.6), p.turn);
    }
    t.top.solid = true;
    Object.assign(t.t, { solid: true, shake: 0, pos: t.pos, color: '#c98a4b' });
    game.fx('dust', t.pos);
  },
  barrel(game: Game, r, side) {
    const s = game.state;
    if (s.barrels.some((b) => b.r === r) || !this.pay(game, 'barrel')) return;
    const t = game.spawn({ model: 'barrel', size: [0.95, 1.2, 0.95], tilt: [90, 0, 0], color: RED, solid: false, shake: 0.7, tag: 'barrel' });
    t.pos = [side * (W / 2 - 0.8), 0.5, Z(r) - 0.6];
    // Everybody in the row sees where it will roll.
    game.spawn({ pos: [0, 0.02, Z(r)], size: [W - 0.4, 0.03, 0.3], color: RED, mat: 'glow', tag: 'barrel' }).remove(WARN.barrel + 0.3);
    s.barrels.push({ t, r, x: side * (W / 2 - 0.8), side, since: game.time, seen: {}, at: game.time + WARN.barrel, hit: new Set() });
    game.sound('horn', t, { volume: 0.5 });
  },
  lights(game: Game) {
    if (game.time < game.state.dark || !this.pay(game, 'lights')) return;
    game.state.dark = game.time + 4;
    game.sound('thunder', null, { volume: 0.5 });
  },
  target: (game: Game, c) =>
    c && game.state.traps.find((t) => (t.sill ? Math.max(Math.abs(c[0] - t.pos[0]), Math.abs(c[2] - t.pos[2])) < 1 : inPit(c, t, 0.2))),
  onAction(game, { player: p, action }) {
    if (p !== game.state.house || !game.live) return;
    const c = p.cursor;
    if (action === 'ability') this.lights(game);
    if (action === 'secondary' && c) this.barrel(game, rowAt(c[2]), c[0] < 0 ? -1 : 1);
    const to = action === 'primary' && this.target(game, c);
    if (to) this.arm(game, to);
  },

  tick(game, dt) {
    const s = game.state;
    if (!s.house) return;
    this.point(game, s);
    if (!game.live) return;
    // The more people and the more open locks, the angrier it gets.
    s.energy = Math.min(FULL, s.energy + game.settings.energy * (1.5 + s.runners.length * 0.35) * (0.7 + (0.9 * s.open) / s.locks.length) * dt);
    for (const t of s.traps) {
      if (t.at && game.time >= t.at) this.spring(game, t);
      else if (t.until && game.time >= t.until) {
        this.rest(t);
        if (t.sill) t.calm = game.time + 4;
      }
    }
    for (const b of s.barrels) this.roll(game, b, dt);
    s.barrels = s.barrels.filter((b) => b.t.exists);
    for (const p of s.runners) if (game.live && p.data.key && p.onGround && V.flat(p, MAT) < 1.1) this.unlock(game, p);
  },
  /** Shows the house what a click would do, and what it costs. */
  point(game: Game, s) {
    const to = game.live && this.target(game, s.house.cursor);
    s.mark.hidden = !to;
    if (!to) return;
    const cost = to.sill ? COST.door : COST.carpet;
    const size = !to.sill ? [PIT + 0.1, 0.05, PIT + 0.1] : to.upright ? [0.7, 0.05, 2] : [2, 0.05, 0.7];
    const color = s.energy >= cost && this.free(game, to) ? '#ffffff' : '#30343f';
    Object.assign(s.mark, { pos: V.add(to.pos, [0, 0.05, 0]), size, color, label: (to.sill ? 'Shut: ' : 'Pull: ') + cost });
  },
  roll(game: Game, b, dt: number) {
    if (game.time < b.at) return;
    const { traps, runners } = game.state;
    b.x -= b.side * ROLL * dt;
    const at = [b.x, 0, Z(b.r)];
    b.t.moveTo(V.add(at, [0, 0.5, -0.6]), dt);
    Object.assign(b.t, { shake: 0, tilt: [90, b.x * -120, 0] });
    // Shut doors and holes stop it.
    if (b.x * b.side < 0.6 - W / 2 || traps.some((t) => t.until && V.flat(t.pos, at) < 0.9)) {
      game.fx('dust', at, { sound: 'break' });
      return b.t.remove();
    }
    for (const p of runners) {
      const [x, y, z] = V.sub(p.pos, at);
      if (b.hit.has(p) || p.wait('safe') || y > 0.75 || y < -0.5 || Math.abs(x) > 0.8 || Math.abs(z) > 0.85) continue;
      b.hit.add(p);
      // The key stays there, for somebody else.
      if (this.takeKey(p)) this.newKey(game, p.pos);
      p.hit({ dir: [-b.side, 0, 0], push: 8, up: 4, stun: 1.6 });
    }
  },
  onFall(game, { player: p }) {
    const s = game.state;
    if (game.live && p !== s.house) {
      if (this.takeKey(p)) this.newKey(game);
      if (s.open) s.locks[--s.open].color = RED;
      s.house.gain(1, 'for the cellar');
      game.feed(p.name + pick([' looks at the cellar', ' has found the potatoes', ' is down with the jam']));
    }
    p.revive();
    game.fx('smoke', p);
    p.stun(2);
    p.effect('safe', 3);
  },

  hud(game, p) {
    const s = game.state;
    if (p === s.house) {
      const slot = (key, label, cost) => ({ key, label, active: s.energy >= cost });
      const slots = [slot('Click', 'Door 2, carpet 3', COST.door), slot('Right click', 'Barrel 4', COST.barrel), slot('Q', 'Lights 5', COST.lights)];
      return { objective: 'Trap them before they get there', bars: [{ label: 'Energy', value: s.energy, max: FULL, color: GOLD }], slots };
    }
    const bars = [{ label: 'Open locks', value: s.open ?? 0, max: s.locks.length || 1, color: GREEN }];
    // Where to go, when that is not in the picture.
    const { key } = p.data;
    const [x, , z] = V.sub(key ? MAT : (p.nearest(game.find('key'))?.pos ?? p.pos), p.pos);
    const far = Math.hypot(x, z);
    const text = (key ? 'Door ' : 'Key ') + '→↘↓↙←↖↑↗'[(Math.round(Math.atan2(z, x) / (Math.PI / 4)) + 8) % 8];
    const draw = game.live && (Math.abs(x) > 9 || z < -7 || z > 5) ? [{ x: (x / far) * 55, y: 47 + (z / far) * 32, size: 5, text, color: GOLD }] : [];
    return {
      objective: key ? 'Bring the key to the front door' : 'Find a key. Mind what is red',
      bars,
      draw,
      dark: game.time < s.dark ? 0.7 : 0,
      off: { 'Right click': HOUSE, Q: HOUSE },
    };
  },

  // --- Bots ---
  bot(game, bot) {
    if (!game.live) return bot.stop();
    if (bot === game.state.house) return this.haunt(game, bot);
    if (this.careful(game, bot)) return;
    const keys = game.find('key');
    const goal = bot.data.key ? MAT : (bot.claim(keys) ?? bot.nearest(keys));
    if (goal) bot.goTo(goal, { run: true, near: 0.3 });
  },
  /** Has it noticed this trap? It takes a moment, longer in the dark, and sometimes it doesn't look at all. */
  sees(game: Game, bot: Player, trap) {
    const dark = game.time < game.state.dark;
    trap.seen[bot.id] ??= chance(dark ? 0.5 : 0.18) ? 9 : rand(0.25, 0.5) + (dark ? 0.3 : 0);
    return game.time > trap.since + trap.seen[bot.id];
  },
  /** Jumps over barrels, and stops in front of a carpet that is about to go. */
  careful(game: Game, bot: Player) {
    for (const b of game.state.barrels) {
      const gap = (bot.pos[0] - b.x) * -b.side;
      if (Math.abs(bot.pos[2] - Z(b.r)) > 1.3 || gap < 0 || game.time < b.at || !this.sees(game, bot, b)) continue;
      if (gap / Math.max(3, ROLL + bot.vel[0] * b.side) < 0.42) bot.press('jump');
    }
    const t = game.state.traps.find((o) => !o.sill && o.at);
    if (!t || !inPit(bot.pos, t, 1.1) || !this.sees(game, bot, t)) return false;
    const later = (secs) => V.go(bot.pos, bot.vel, secs);
    // Fast enough to be over it in time, or to jump?
    if (inPit(bot.pos, t, 0.3) || (bot.pace > 4 && !inPit(later(t.at - game.time), t, 0.1))) return false;
    if (bot.pace > 6 && inPit(later(0.15), t)) return bot.press('jump');
    bot.stop();
    return true;
  },
  /** Thinks of where they will be when the trap works. Who has a key comes first. */
  haunt(game: Game, bot: Player) {
    const s = game.state;
    if (bot.wait('trap')) return;
    const did = (_done: unknown) => bot.effect('trap', rand(0.35, 0.8));
    const list = s.runners.filter((p) => p.pos[1] > -0.5 && !p.wait('safe')).sort((a, b) => +!!b.data.key - +!!a.data.key || V.flat(a, MAT) - V.flat(b, MAT));
    for (const p of list) {
      if (!p.data.key && s.energy <= 6) continue;
      const later = (secs) => V.go(p.pos, p.vel, secs);
      // Who stands or lies on the floor doesn't get away.
      const slow = p.stunned || p.pace < 1.5;
      const under = s.traps.find((t) => !t.sill && inPit(slow ? p.pos : later(WARN.carpet + 0.1), t, -0.3));
      if (under && this.free(game, under) && s.energy >= COST.carpet && chance(slow ? 0.9 : 0.35)) return did(this.arm(game, under));
      const r = rowAt(p.pos[2]);
      const row = list.filter((o) => Math.abs(o.pos[2] - Z(r)) < 1.2 && Math.abs(o.vel[0]) > 2);
      if (s.energy >= COST.barrel && row.length && chance(0.12 + row.length * 0.12)) return did(this.barrel(game, r, Math.sign(row[0].vel[0])));
      const d = s.traps.find((t) => t.sill && this.free(game, t) && V.flat(later(WARN.door + 0.25), t.pos) < 0.9);
      if (d && s.energy > COST.door + 1 && chance(0.4)) return did(this.arm(game, d));
    }
    if (s.energy > 8 && list.some((p) => p.data.key) && chance(0.1)) did(this.lights(game));
  },
});
