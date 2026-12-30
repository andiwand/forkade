// Three Fuses: the generator of a polar station carries only a few rooms. Whoever switches one on puts out the one that has been on longest,
// and locks in who is still there.
const [HALF, DEEP, WIDE, HIGH] = [2, 8.4, 8, 3]; // the corridor to each side of its middle, where rooms end, how wide they are, the ceiling
const [DOOR, DOOR_W] = [-2.6, 1.6]; // seen from the middle of a room
const [PANE, PANE_W] = [1.5, 3.4];
const SWITCH = -1.35;
const DIAL = 3.55;
const SEATS = [4.9, 6.5]; // two stools, by their z
const STOOL = 2.1;
const [FULL, HALFWAY, RATE, TOGETHER] = [100, 50, 5, 1.5]; // a sheet, what of it is safe, points a second, with a second person
const [CRANK, TAKE] = [8, 0.75];
const [RED, AMBER, WHITE, OFF] = ['#ff3b30', '#ffb13d', '#e8f4ff', '#20252b'];
const [STEEL, FLOOR, TRIM, BLACK] = ['#7c8a92', '#59636a', '#4a555d', '#0b0d10'];

/** What bots are like, for a whole match, and the coat by which one knows them. alert: how often they notice in time that the light
 *  flickers. look: seconds between two looks out of the window. */
const HABITS = {
  switcher: { coat: '#b3372f', hat: 'helmet', alert: 0.8, look: 9, wait: [0.6, 2.6], lie: [0.3, 0.55] }, // always switches a room on for itself
  wary: { coat: '#3f6fa8', hat: 'beanie', alert: 0.95, look: 4, wait: [0.35, 1] }, // leaves when the light turns red
  stayer: { coat: '#c79a3a', hat: 'headphones', alert: 0.45, look: 20, wait: [0.6, 2.6] }, // fills every sheet
  hunter: { coat: '#24272c', hat: 'hood', alert: 0.7, look: 6, wait: [0.6, 2.6], lie: [0.55, 0.8] }, // switches when somebody sits in the red room
  follower: { coat: '#4d8265', hat: 'cap', alert: 0.6, look: 8, wait: [0.6, 2.6] }, // goes where somebody is, and leaves with them
} as const;

defineGame({
  name: 'Three Fuses',
  about:
    'Nerve and quick feet on a polar station: the generator carries only half of the rooms. Fill your sheet in a lit room and get out with it. Whoever switches a dark room on puts out the one that has been on longest, and locks in who is still there. A red light that flickers means run, or somebody bluffs.',
  story: `
    You are on a polar station, on the last evening before the plane. The generator is worn out and carries only three of six rooms:
    two of four when there are few people, four of eight when there are many.
    Aim: bring out the most measurements.

    1. In a lit room your sheet fills as long as you sit at the recorder and look at it. It counts when you walk out. After that
       the room has nothing new for you until it was dark.
    2. A recorder has two stools. Two people are faster than one, and a third finds no place.
    3. Whoever switches on a dark room puts out the one that has been on longest. Its light is red, and it flickers
       for as long as a hand is on any switch. That hand may also let go again. The switch hums and glows, so who looks out can see whose it is.
    4. A room that goes dark locks. Whoever is inside keeps half a sheet, if it was half full. Most of the rest goes to whoever switched.
    5. Shut in, one cranks until the room is on again, faster together. That puts out the next one.

    It is a quick game of nerve and fast feet: how long do I stay, and am I out in time? A look out of the window helps, because it shows
    who is at a switch, but it costs time at the recorder and shows only a part of the corridor. Quick legs win more than clever guesses.
    Bots have habits, and one knows them by their coats: one always goes for the switches, one leaves at red, one stays too long.
    Two of them often let go of a switch, only to chase somebody out, each as often as it likes for the whole match.

    Tense: your sheet is nearly full, and the red light begins to flicker. Run now, or two seconds more?
    The end: the plane lands after a fixed time. Most points win.
    Never: waiting in the dark with nothing to do. A room that goes dark without a warning, or by itself. A flicker that is always true.
  `,
  realm: 'gallery',
  camera: 'first',
  costume: 'winter',
  rating: 'everyone',
  music: { style: 'dark', energy: 0.25, tempo: 66 },
  players: { min: 2, max: 8, fill: 6 },
  duration: 300,
  settings: { hold: { type: 'number', label: 'Seconds to switch a room on', default: 4, min: 1, max: 8, step: 0.5 } },
  controls: [{ key: 'Hold E', label: 'Switch on a dark room, or crank' }],
  tags: ['nerve', 'reaction', 'party'],

  setup(game) {
    const cols = game.players.length > 6 ? 4 : game.players.length > 3 ? 3 : 2;
    const long = cols * WIDE;
    const s = (game.state = { rooms: [], order: [], flick: 0, warned: false, clack: 0 });
    game.world({ sky: { top: '#050914', bottom: '#1d3a4a', stars: true, aurora: true, clouds: false }, fog: { color: '#0c1218', near: 16, far: 60 } });
    game.world({ sun: { color: '#8fb0d0', intensity: 0.12 }, ambient: { sky: '#8fa6b8', ground: '#3a444c', intensity: 0.42 }, exposure: 1.05 });
    game.world({ ground: { color: '#b9c8d2', pattern: 'none' }, air: 'none' });
    game.block([0, 0, 0], [long + 3, 0.05, HALF * 2], FLOOR, { pattern: 'grid' });
    game.block([0, HIGH, 0], [long + 4, 0.2, DEEP * 2 + 1], '#39424a');
    for (const k of [-1, 1]) {
      const x = k * (long / 2 + 1.5);
      // The ends of the corridor: a window to the snow, and pipes.
      game.block([x, 0, 0], [0.3, 1, HALF * 2], STEEL);
      game.block([x, 2.1, 0], [0.3, 0.9, HALF * 2], STEEL);
      game.block([x, 1, 0], [0.06, 1.1, HALF * 2], '#9cc4d8', { mat: 'glass' });
      for (const z of [-1, 1]) game.block([k * (long / 2 + 0.75), 0, z * (HALF + 0.1)], [1.5, HIGH, 0.2], STEEL);
      game.block([0, 2.72, k * 1.75], [long + 2.6, 0.14, 0.14], TRIM, { solid: false });
    }
    for (let c = 0; c < cols; c++) {
      const x = (c - (cols - 1) / 2) * WIDE;
      game.spawn({ pos: [x, 2.93, 0], size: [1.6, 0.05, 0.18], color: '#b9cbd6', mat: 'glow', light: { color: '#a9c0d0', power: 5, range: 8 } });
      for (const side of [-1, 1]) s.rooms.push(this.room(game, s.rooms.length, x, side));
    }
    // Bots get their habits in a random order, so that no name stands for one.
    const kinds = shuffle(Object.keys(HABITS));
    game.players.forEach((p, i) => {
      p.data = { room: -1, seat: -1, work: 0, hand: null, since: 0, ticks: 0 };
      if (p.isBot) this.dress(p, kinds[i % kinds.length]);
      else p.look = { ...p.look, shirt: '#d5dce0', pants: '#4b555c' };
    });
    game.spawnPoints = game.players.map((_, i) => [((i - (game.players.length - 1) / 2) * (long - 4)) / 8, 0.1, i % 2 ? 0.7 : -0.7]);
    const first = shuffle(s.rooms).slice(0, cols);
    for (const r of s.rooms) this.power(game, r, first.includes(r));
    s.order = first;
    this.lamps(game);
  },
  dress(p: Player, habit: string) {
    const h = HABITS[habit];
    p.look = { ...p.look, shirt: h.coat, pants: '#30363c', accent: h.coat, hat: h.hat, outfit: 'hoodie', face: 'cool', back: 'none' };
    p.nameHidden = true;
    Object.assign(p.data, { habit, plan: null, next: rand(0.2, 1.4), look: rand(3, 8), glance: 0, seen: 0, saw: {} });
    // How often it lets go of a switch, only to chase somebody out: the same for the whole match.
    p.data.lie = h.lie ? rand(...h.lie) : 0;
    this.calm(p);
  },
  /** Nothing in a room worries this bot any more. */
  calm(bot: Player) {
    Object.assign(bot.data, { leave: false, wants: 0, flee: Infinity, mate: null, crank: 0 });
  },
  /** A room beside the corridor. side is -1 or 1, and everything in it is turned to that side. */
  room(game: Game, i: number, x: number, side: number) {
    const at = (dx, y, z): Pos => [x + dx, y, side * z];
    const wall = (dx, y, z, w, h, d) => game.block(at(dx, y, z), [w, h, d], STEEL);
    const mid = (HALF + DEEP) / 2;
    game.block(at(0, 0, mid + 0.1), [WIDE, 0.05, DEEP - HALF], '#4d565c', { pattern: 'tiles' });
    wall(0, 0, DEEP + 0.1, WIDE, HIGH, 0.2);
    for (const k of [-1, 1]) wall(k * (WIDE / 2 - 0.05), 0, mid + 0.1, 0.1, HIGH, DEEP - HALF - 0.2);
    // The wall to the corridor, with a door and a wide window.
    const z = HALF + 0.1;
    const [a, b, c, d] = [DOOR - DOOR_W / 2, DOOR + DOOR_W / 2, PANE - PANE_W / 2, PANE + PANE_W / 2];
    const post = (from, to) => wall((from + to) / 2, 0, z, to - from, HIGH, 0.2);
    post(-WIDE / 2, a);
    post(b, c);
    post(d, WIDE / 2);
    wall(DOOR, 2.2, z, DOOR_W, HIGH - 2.2, 0.26);
    wall(PANE, 0, z, PANE_W, 0.95, 0.2);
    wall(PANE, 2.2, z, PANE_W, HIGH - 2.2, 0.2);
    const pane = game.block(at(PANE, 0.95, z), [PANE_W, 1.25, 0.05], '#a8c4d0', { mat: 'glass' });
    const door = game.block(at(DOOR, 0, z), [DOOR_W, 2.2, 0.14], '#5d6a72', { pattern: 'stripes' });
    // Three small lamps over the door, outside and inside: as many shine as switches are left until the room goes dark.
    const lamps = [];
    for (const out of [-0.17, 0.17])
      for (const k of [0, 1, 2]) lamps.push(game.spawn({ pos: at(DOOR - 0.45 + k * 0.45, 2.38, z + out), size: [0.36, 0.2, 0.06], mat: 'glow', data: k }));
    const look = { size: [0.3, 0.5, 0.14], color: '#2f373d' };
    const hand = game.spawn({ ...look, pos: at(SWITCH, 1, HALF - 0.06), hold: game.settings.hold, emote: 'point', reach: 2, data: { on: i } });
    const lever = game.spawn({ pos: at(SWITCH, 1.18, HALF - 0.16), size: [0.1, 0.22, 0.08], mat: 'glow', color: OFF });
    // The recorder at the side wall, with a strip of paper for each of the two stools.
    game.block(at(DIAL + 0.15, 0, (SEATS[0] + SEATS[1]) / 2), [0.5, 0.95, 3], TRIM);
    const seats = SEATS.map((sz) => {
      game.spawn({ model: 'stool', pos: at(STOOL, 0, sz), solid: false, color: '#30383e', size: [0.5, 0.45, 0.5] });
      game.spawn({ pos: at(DIAL + 0.32, 0.95, sz), size: [0.08, 1.25, 0.8], color: '#1b2126' });
      game.spawn({ pos: at(DIAL + 0.25, 1.54, sz), size: [0.05, 0.03, 0.8], color: '#8fe0c0', mat: 'glow' });
      const strip = (color) => game.spawn({ pos: at(DIAL + 0.27, 1, sz), size: [0.05, 0.01, 0.5], color, mat: 'glow', hidden: true });
      return { at: at(STOOL, 0, sz), dial: at(DIAL + 0.27, 1.5, sz), low: strip('#cfe6ee'), high: strip(AMBER), by: null };
    });
    const crank = game.spawn({ pos: at(-3.75, 0.8, 5.6), size: [0.3, 0.6, 0.5], color: TRIM, hold: CRANK + 1, emote: 'hammer', reach: 2.1 });
    const wheel = game.spawn({ shape: 'cyl', pos: at(-3.4, 0.85, 5.6), size: [0.5, 0.08, 0.5], tilt: [0, 0, 90], color: '#9fd8c8', mat: 'glow' });
    const gauge = game.spawn({ pos: at(-3.85, 1.6, 5.6), size: [0.05, 0.01, 0.2], color: '#9fd8c8', mat: 'glow', hidden: true });
    const light = game.spawn({ pos: at(0, 2.9, mid), size: [2, 0.06, 0.3], mat: 'glow', color: WHITE });
    return { i, x, side, door, pane, lamps, hand, lever, seats, crank, wheel, gauge, light, lit: false, cranked: 0, read: new Set() };
  },

  // --- Power ---
  power(game: Game, r, lit: boolean) {
    Object.assign(r, { lit, cranked: 0, crew: 0, call: game.time + 0.35, glow: 0, held: false });
    r.read.clear();
    r.hand.use = lit ? null : 'Switch on';
    if (lit) r.hand.only = r.crank.only = null;
    Object.assign(r.lever, { color: lit ? OFF : '#7fd0ff', light: null });
    r.crank.use = lit ? null : 'Crank';
    // Shut in, one sees and hears first where the crank is.
    Object.assign(r.wheel, { color: lit ? TRIM : '#9fd8c8', light: lit ? null : { color: '#9fd8c8', power: 5, range: 4 } });
    r.gauge.hidden = true;
    // Nobody sees into a dark room, or out of it.
    Object.assign(r.pane, { mat: lit ? 'glass' : 'matte', color: lit ? '#a8c4d0' : BLACK });
    const z = r.side * (HALF + 0.1);
    if (lit) return void Object.assign(r.door, { solid: false }).moveTo([r.x + DOOR, 2.2, z], 0.35);
    // Nobody gets stuck in the door.
    for (const p of game.players)
      if (Math.abs(p.pos[0] - r.x - DOOR) < 1.2 && Math.abs(p.pos[2] - z) < 0.55)
        p.teleport([p.pos[0], 0.06, z + (p.data.room === r.i ? 0.7 : -0.7) * r.side], p.turn);
    r.door.solid = true;
    // The switch is out in the corridor, and the crank inside: nobody reaches through the wall.
    r.crank.only = game.players.filter((p) => p.data.room === r.i);
    r.hand.only = game.players.filter((p) => p.data.room !== r.i);
    r.door.pos = [r.x + DOOR, 0, z];
  },
  /** Shows in each room how long it still has. dim: the red one flickers. */
  lamps(game: Game, dim = 1) {
    const { rooms, order } = game.state;
    for (const r of rooms) {
      const k = order.indexOf(r);
      const color = k < 0 ? OFF : k === 0 ? RED : k === order.length - 1 ? WHITE : AMBER;
      const low = k === 0 && dim < 1;
      for (const l of r.lamps) l.color = l.data <= Math.min(k, 2) && !low ? color : OFF;
      r.light.color = low ? '#5a1512' : color;
      if (k >= 0) r.light.light = { color: k ? color : '#ff7a66', power: 26 * (k ? 1 : dim), range: 11 };
    }
  },
  /** One room goes on, and the one that has been on longest goes dark. */
  clack(game: Game, r, by: Player[]) {
    const s = game.state;
    if (r.lit || !game.playing) return;
    const off = s.order.shift();
    s.order.push(r);
    const shut = game.players.filter((p) => p.data.room === off.i);
    this.power(game, r, true);
    this.power(game, off, false);
    s.warned = false;
    s.flick++;
    s.clack = game.time;
    off.light.light = null;
    this.lamps(game);
    game.synth([{ from: 120, to: 45, secs: 0.28, type: 'square' }], null, { volume: 0.5 });
    game.sound('hammer', r.door);
    game.sound('bigshot', off.door, { volume: 0.35 });
    let loot = 0;
    for (const p of shut) {
      const d = p.data;
      const safe = d.work >= HALFWAY ? HALFWAY : 0;
      const lost = Math.round(d.work - safe);
      loot += lost * TAKE;
      if (safe) p.gain(safe, 'saved');
      p.tip(lost ? 'Shut in. ' + lost + ' points torn off' : 'Shut in');
      this.free(p);
    }
    for (const p of by) {
      const share = Math.round(loot / by.length);
      if (share) p.gain(share, 'from the room that went dark');
      if (share) p.sound('coin');
    }
  },
  /** Gives up the stool, and what is on the sheet. */
  free(p: Player) {
    Object.assign(p.data, { work: 0, seat: -1 });
    p.pose = 'stand';
  },

  onWork(game, { player: p, thing }) {
    Object.assign(p.data, { hand: thing, since: game.time });
  },
  onUse(game, { player: p, thing }) {
    if (thing.data?.on !== undefined) this.clack(game, game.state.rooms[thing.data.on], [p]);
  },
  crew: (game: Game, r) => game.players.filter((p) => p.data.room === r.i && p.busy && p.data.hand === r.crank),
  /** Seconds until somebody has switched something on, if they go on. */
  due(game: Game) {
    let least = Infinity;
    for (const p of game.players) if (p.busy && p.data.hand?.data?.on !== undefined) least = Math.min(least, game.settings.hold - (game.time - p.data.since));
    for (const r of game.state.rooms) if (!r.lit && r.crew) least = Math.min(least, (CRANK - r.cranked) / r.crew);
    return least;
  },

  tick(game, dt) {
    const s = game.state;
    if (!game.playing) return;
    for (const p of game.players) this.follow(game, p, dt);
    for (const r of s.rooms) {
      if (r.lit) this.record(game, r, dt);
      else this.turn(game, r, dt);
    }
    // The lever glows for as long as a hand is on it.
    for (const r of s.rooms) {
      const held = !r.lit && game.players.some((p) => p.data.hand === r.hand);
      if (held === r.held) continue;
      r.held = held;
      Object.assign(r.lever, { color: held ? WHITE : r.lit ? OFF : '#7fd0ff', light: held ? { color: WHITE, power: 12, range: 6 } : null });
    }
    // The red room flickers while somebody has a hand on a switch, or is about to be done at a crank.
    const due = this.due(game);
    const soon = due < game.settings.hold;
    if (soon && !s.warned) s.flick++;
    s.warned = soon;
    const dim = soon && Math.floor(game.time * 9) % 2 ? 0.15 : 1;
    if (dim !== s.dim) this.lamps(game, (s.dim = dim));
    if (soon && game.time > (s.buzz ?? 0)) {
      s.buzz = game.time + 0.3;
      const { x, side } = s.order[0];
      game.synth([{ from: 118, to: 96, secs: 0.16, type: 'sawtooth' }], [x, 2, side * 5], { volume: 0.5 });
    }
  },
  /** Where somebody is, and what they get when they come out. */
  follow(game: Game, p: Player, dt: number) {
    const s = game.state;
    const d = p.data;
    const [x, , z] = p.pos;
    const was = d.room;
    if (Math.abs(z) > HALF + 0.35) d.room = s.rooms.find((r) => r.side === Math.sign(z) && Math.abs(x - r.x) < WIDE / 2)?.i ?? -1;
    else if (Math.abs(z) < HALF - 0.05) d.room = -1;
    if (was >= 0 && d.room !== was) {
      const got = Math.round(d.work);
      if (got) {
        p.gain(got, got >= FULL ? 'a full sheet' : '');
        game.sound('ding', p, { volume: 0.5 });
        s.rooms[was].read.add(p);
      }
      this.free(p);
    }
    if (!p.busy) d.hand = null;
    else if (d.hand?.data?.on !== undefined && game.time > d.ticks) {
      d.ticks = game.time + 0.4;
      game.synth([{ from: 92, to: 98, secs: 0.45, type: 'sawtooth', hold: true }], d.hand, { volume: 0.7 });
    }
  },
  /** The sheets of the two who sit at a recorder. */
  record(game: Game, r, dt: number) {
    const here = game.players.filter((p) => p.data.room === r.i && !r.read.has(p));
    for (const [i, seat] of r.seats.entries()) {
      if (seat.by && (!here.includes(seat.by) || V.flat(seat.by, seat.at) > 1.1)) {
        seat.by.data.seat = -1;
        seat.by.pose = 'stand';
        seat.by = null;
      }
      seat.by ??= here.find((p) => p.data.seat < 0 && V.flat(p, seat.at) < 0.75) ?? null;
      if (seat.by) seat.by.data.seat = i;
    }
    const busy = r.seats.filter((seat) => seat.by && seat.by.data.work < FULL && seat.by.facing(seat.dial) > 0.75);
    for (const seat of r.seats) {
      const p = seat.by;
      const work = p?.data.work ?? 0;
      if (busy.includes(seat)) {
        const more = Math.min(FULL, work + RATE * (busy.length > 1 ? TOGETHER : 1) * dt);
        p.data.work = more;
        const step = (v) => Math.floor(v / 10);
        if (more >= FULL || (work < HALFWAY && more >= HALFWAY)) p.sound(more >= FULL ? 'bell' : 'ding', { volume: 0.6 });
        else if (step(more) > step(work)) game.sound('click', seat.dial, { volume: 0.35 });
      }
      if (p) p.pose = p.moving ? 'stand' : 'sit';
      this.strip(seat, p?.data.work ?? 0);
    }
  },
  /** The paper: pale up to the line in the middle, which is safe, and amber above it. */
  strip(seat, work: number) {
    const show = Math.round(work);
    if (seat.show === show) return;
    seat.show = show;
    const [low, high] = [Math.min(show, HALFWAY), Math.max(0, show - HALFWAY)];
    Object.assign(seat.low, { hidden: !low, size: [0.05, 0.01 + low * 0.011, 0.5] });
    Object.assign(seat.high, { hidden: !high, size: [0.05, 0.01 + high * 0.011, 0.5], pos: V.at(seat.high, 1.57) });
  },
  /** Those who are shut in turn the crank. */
  turn(game: Game, r, dt: number) {
    for (const seat of r.seats) {
      seat.by = null;
      this.strip(seat, 0);
    }
    const crew = this.crew(game, r);
    r.crew = crew.length;
    r.wheel.spin = crew.length;
    if (!crew.length) {
      if (game.time < r.call || !game.players.some((p) => p.data.room === r.i)) return;
      r.call = game.time + 1.5;
      return game.synth([{ from: 520, to: 260, secs: 0.3, type: 'triangle' }], r.crank, { volume: 0.6 });
    }
    r.cranked += crew.length * dt;
    if (r.cranked > r.glow) r.light.light = { color: '#cfe0dc', power: 1 + (13 * ++r.glow) / CRANK, range: 10 };
    Object.assign(r.gauge, { hidden: false, size: [0.05, 0.02 + (r.cranked / CRANK) * 0.9, 0.2] });
    if (game.time > (r.rattle ?? 0)) {
      r.rattle = game.time + 0.45 / crew.length;
      game.synth([{ from: 340, to: 210, secs: 0.05, type: 'square' }], r.crank, { volume: 0.5 });
    }
    if (r.cranked >= CRANK) this.clack(game, r, crew);
  },

  start(game) {
    game.finale(30, { text: 'The plane is landing', sub: 'What is not outside does not count', color: WHITE, sound: 'horn' });
  },
  onSwap(game, { player: p }) {
    if (p.isBot) return this.dress(p, pick(Object.keys(HABITS)));
    // Whoever takes over from a bot has no habit any more.
    p.data.habit = null;
    p.nameHidden = false;
  },
  onTimeUp(game) {
    game.end({ reason: 'The plane is here' });
  },

  hud(game, p) {
    const s = game.state;
    const d = p.data;
    const r = s.rooms[d.room];
    let say = 'Find a lit room';
    if (r && !r.lit) say = 'Turn the crank';
    else if (r?.read.has(p)) say = 'Nothing new here';
    else if (d.work >= FULL) say = 'Sheet full. Walk out';
    else if (d.seat >= 0) say = 'Watch the recorder';
    else if (r) say = r.seats.every((seat) => seat.by) ? 'No free stool' : 'Sit at the recorder';
    const bars = d.work ? [{ label: 'Sheet', value: d.work, max: FULL, color: d.work > HALFWAY ? AMBER : '#cfe6ee' }] : [];
    return { objective: say, bars, dark: r && !r.lit ? 0.35 : 0 };
  },

  // --- Bots ---
  bot(game, bot) {
    const s = game.state;
    const d = bot.data;
    if (!game.playing || !d.habit) return;
    const r = s.rooms[d.room];
    if (!r) return this.outside(game, bot);
    d.plan = null;
    if (r.lit) return this.inside(game, bot, r);
    // Shut in. It takes a moment to understand that.
    d.crank ||= game.time + rand(0.5, 1.6);
    if (game.time > d.crank) bot.useThing(r.crank);
  },
  inside(game: Game, bot: Player, r) {
    const s = game.state;
    const d = bot.data;
    const h = HABITS[d.habit];
    const k = s.order.indexOf(r);
    if (d.crank) this.calm(bot);
    // Has it noticed the flicker, and how fast? Who is close to a mark hesitates.
    if (k === 0 && s.warned && d.seen !== s.flick) {
      d.seen = s.flick;
      const greed = [HALFWAY, FULL].some((m) => m > d.work && m - d.work < 14) ? rand(0, 1.2) : 0;
      if (chance(h.alert)) d.flee = Math.min(d.flee, game.time + rand(...h.wait) + greed);
    }
    // Whoever had a hand on a switch has let go.
    if (!s.warned && d.flee > game.time && !s.rooms.some((o) => o.held)) d.flee = Infinity;
    const mate = r.seats.find((seat) => seat.by && seat.by !== bot)?.by ?? null;
    const done = r.read.has(bot) || d.work >= FULL || game.timeLeft < 5 || game.time > d.flee;
    // Everybody hears a clack. When it was quiet for long, somebody sits in the red room and feels safe.
    const long = game.time - s.clack > 5;
    const goes = {
      switcher: d.work >= HALFWAY && (k === 0 || long),
      wary: k === 0,
      stayer: false,
      hunter: k > 0 && d.work >= HALFWAY && (long || this.prey(game, bot)),
      follower: d.mate && !mate && d.work > 12,
    }[d.habit];
    d.mate = mate;
    if (goes && !d.wants) d.wants = game.time + rand(0.4, 1.8);
    if (done || (d.wants && game.time > d.wants)) d.leave = true;
    const seat = d.seat >= 0 ? r.seats[d.seat] : r.seats.find((o) => !o.by);
    if (d.leave || !seat) return bot.goTo([r.x + DOOR, 0, r.side * 0.8], { run: s.warned && k === 0, near: 0.4 });
    if (V.flat(bot, seat.at) > 0.6) return bot.goTo(seat.at, { near: 0.4 });
    bot.stop();
    // Now and then a look out of the window, for which the pen stops.
    if (game.time > d.look) Object.assign(d, { glance: game.time + rand(0.7, 1.2), look: game.time + h.look * rand(0.7, 1.4) });
    if (game.time > d.glance) return bot.lookAt(seat.dial);
    bot.lookAt([r.x + PANE - 0.6, 1.4, r.side * HALF]);
    this.look(
      game,
      bot,
      s.rooms.find((o) => o.x === r.x && o !== r),
    );
  },
  /** Remembers who sits in a room, and whether there is a sheet above the half. */
  look(game: Game, bot: Player, r) {
    if (!r.lit) return;
    const here = game.players.filter((p) => p !== bot && p.data.room === r.i);
    bot.data.saw[r.i] = { n: here.length, rich: here.some((p) => p.data.work > HALFWAY), at: game.time };
  },
  fresh: (game: Game, bot: Player, r, secs = 3) => game.time - (bot.data.saw[r.i]?.at ?? -99) < secs,
  /** Does it remember somebody in the red room? rich: with a sheet above the half. */
  prey(game: Game, bot: Player, rich = false) {
    const red = game.state.order[0];
    const saw = bot.data.saw[red.i];
    return this.fresh(game, bot, red, 14) && (rich ? saw.rich : saw.n > 0);
  },
  outside(game: Game, bot: Player) {
    const s = game.state;
    const d = bot.data;
    if (d.leave || d.wants || d.crank) {
      this.calm(bot);
      d.next = game.time + rand(0.15, 0.7);
    }
    // Who walks past a window sees who is in there.
    for (const r of s.rooms) if (Math.abs(bot.pos[0] - r.x - PANE) < 4) this.look(game, bot, r);
    // A sheet above the half in the red room is worth a change of plan.
    const hunts = d.habit === 'hunter' || d.habit === 'switcher';
    if (hunts && d.plan?.enter && d.sight !== s.flick && this.prey(game, bot, true)) {
      d.sight = s.flick;
      if (chance(0.85)) Object.assign(d, { plan: null, next: game.time + rand(0.2, 0.6) });
    }
    if (d.plan?.peek && this.fresh(game, bot, d.plan.r)) d.plan = null;
    const plan = d.plan;
    if (plan && (plan.enter !== plan.r.lit || game.time > plan.until || (!plan.enter && this.taken(game, bot, plan.r)))) {
      // The switch has worked: go in. Otherwise think again.
      const works = !plan.enter && plan.r.lit;
      Object.assign(d, { plan: works ? { r: plan.r, enter: true, until: game.time + 6 } : null, next: game.time + rand(0.2, 0.8) });
    }
    if (d.plan?.lie && bot.busy && game.time - d.since > d.plan.lie) {
      d.plan = null;
      d.next = game.time + rand(0.4, 1.2);
      return bot.stop();
    }
    if (!d.plan) {
      if (game.time < d.next) return;
      d.plan = this.choose(game, bot);
    }
    if (d.plan.peek) bot.goTo([d.plan.r.x + PANE, 0, d.plan.r.side * 0.5], { near: 1 });
    else if (d.plan.enter) bot.goTo(d.plan.r.seats[0].at, { near: 0.4 });
    else bot.useThing(d.plan.r.hand);
  },
  taken: (game: Game, bot: Player, r) => game.players.some((p) => p !== bot && p.busy && p.data.hand === r.hand),
  choose(game: Game, bot: Player) {
    const s = game.state;
    const d = bot.data;
    const by = (list) => best(list, (r: any) => -Math.abs(r.x - bot.pos[0]) + rand(0, 1.5));
    const crowd = (r) => (d.saw[r.i] && game.time - d.saw[r.i].at < 6 ? d.saw[r.i].n : 0);
    const lit = s.order.filter((r) => !r.read.has(bot) && crowd(r) < 2);
    const safe = lit.filter((r) => r !== s.order[0]);
    const dark = s.rooms.filter((r) => !r.lit && !this.taken(game, bot, r));
    const enter = (r) => r && { r, enter: true, until: game.time + 9 };
    const press = (r) => r && { r, enter: false, lie: chance(d.lie) ? rand(2.4, 3.7) : 0, until: game.time + 12 };
    // At first everybody goes for the light.
    if (game.time < 10 && lit.length) return enter(by(lit));
    if (chance(0.08)) return enter(by(lit)) ?? press(by(dark)) ?? enter(s.order[0]);
    const want = {
      switcher: () => press(by(dark)),
      wary: () => enter(by(safe)),
      stayer: () => enter(by(lit)),
      hunter: () => {
        if (!this.fresh(game, bot, s.order[0])) return { r: s.order[0], enter: true, peek: true, until: game.time + 6 };
        return this.prey(game, bot) ? press(by(dark)) : enter(by(safe));
      },
      follower: () => enter(by(lit.filter((r) => crowd(r) === 1))) ?? enter(by(lit)),
    }[d.habit]();
    return want ?? press(by(dark)) ?? enter(by(lit)) ?? enter(pick(s.order));
  },
});
