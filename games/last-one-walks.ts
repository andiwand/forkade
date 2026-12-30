// Last One Walks: a door between the camp and a frame on somebody's back. It takes everybody except whoever set it down.
const { box, cyl, cone, ball } = PART;

const WALK = 4.4;
/** How far out finds lie, and what they are worth there. */
const [NEAR, FAR] = [26, 105];
const WORTH = ['#6fb7e8', '#b79bff', '#ffb35c'];
const CAMP = 9;
/** Nearer to the camp the frame stays shut. */
const SHUT = 17;
const COLD = 2.2;
/** The part of the cold that a big fire in camp keeps off, for who is near the frame. */
const GLOW = 0.6;
const WARM = 3.5;
/** Points that the group needs, by how many there are, for three days. */
const DAYS = 3;
const NEED = [0, 5, 10, 20, 29, 38, 46, 55, 66];
const LIT = '#ffc873';
const ICE = '#a9c7dc';
/** The door in camp: its place, and where its front looks to. */
const DOOR: Pos = [0, 0, -3];
/** In front of the door, so that one sees both together, and the fire in the frame. */
const FIRE: Pos = [0, 0, 3];
const TABLE: Pos = [4.8, 0, 1.2];
/** The side of the camp where one leaves it. */
const GATE: Pos = [0, 0, -7];
const SCALE = 1.7 / FAR;

const FIND = { model: 'shard', use: 'Dig it out', hold: 3.5, reach: 2, emote: 'sweep', tag: 'find' } as const;
/** A color between two others. */
const mix = (a: string, b: string, k: number) => {
  const part = (i: number) => Math.round(lerp(parseInt(a.slice(i, i + 2), 16), parseInt(b.slice(i, i + 2), 16), k));
  return '#' + [1, 3, 5].map((i) => (256 + part(i)).toString(16).slice(1)).join('');
};
/** A few notes, one after the other. */
const chime = (game: Game, at: Place, notes: number[], secs: number, gap = 0.16) => {
  const tones = notes.map((from, i) => ({ from, secs, at: i * gap, volume: 0.45 }));
  game.synth(tones, V.at(at));
};

/** What bots are like, for a whole match. plan: how far out they go. keep: lamps they leave for the way home. relief: they take over
 *  from who is colder than this. go: how warm they want to be. rings: they use the bell. wood: they feed a fire smaller than this. */
const HABITS = [
  { plan: 0.72, keep: 2, relief: 60, go: 50, rings: true, wood: 0.5 },
  { plan: 1, keep: 2, relief: 75, go: 45, rings: false, wood: 0.3 },
  { plan: 0.5, keep: 2, relief: 45, go: 60, rings: true, wood: 0.8 },
  { plan: 0.8, keep: 4, relief: 70, go: 55, rings: false, wood: 0.4 },
  { plan: 0.9, keep: 0, relief: 35, go: 30, rings: true, wood: 0.15 },
];
type Site = { at: Pos; far: number; worth: number; beam: Thing; dot: Thing; finds: Thing[] };

defineGame({
  name: 'Last One Walks',
  about:
    "A storm is coming. One end of a door stands in camp, the other is a frame on somebody's back. Set down, it lets everybody through to dig and come home, except whoever set it down. A day counts only when nobody is left outside.",
  story: `
    You are on an expedition in the polar night, and a storm is coming.
    Aim: bring enough finds into camp in three days, all together.

    1. One end of a door stands in camp. The other is a frame that one of you carries through the snow. Set down, it is open, but not close to the camp.
    2. It takes everybody except whoever set it down. For them it is dark glass, until somebody else takes the frame.
    3. Each passage puts out a lamp on the frame. No lamp comes back that day.
    4. Finds glow in the snow, and are worth more the farther out they lie. One digs them out and carries them, slowly, through the door.
       A few small ones lie near the camp. Those one fetches on foot.
    5. Outside one gets colder, and everybody sees it. Who is frozen lies there until somebody carries them home.
    6. Who takes the frame has it, whether it stands in the snow or is on somebody's back.
    7. Wood on the fire in camp warms whoever is near the frame, through the door. There is only so much wood for a day.
    8. No day is like the other: some are colder, and some storms come early. The sky shows it, but not exactly.

    Those in camp see where the carrier is and how cold, on a table with a map of snow, and through the door. With the bell they can say one thing:
    set it down here. The carrier decides.
    Tense: one place farther, or home? A lamp for one more find, or for somebody who takes over on the way back?
    The end of a day: the storm is there, or all are home, or somebody lies out there and nobody goes. It counts only when nobody is left outside.
    The end: there are enough finds, or three days are over.
    Never: a storm without a warning. A frame that nobody can reach. The same one who begins to carry twice, while others have not.
  `,
  realm: 'nightwood',
  costume: 'winter',
  rating: 'everyone',
  music: { style: 'space', energy: 0.25, tempo: 60 },
  players: { min: 1, max: 8, fill: 6 },
  duration: 0,
  use: [bounds({ radius: FAR + 16 })],
  controls: [
    { key: 'E', label: 'Use: frame, find, wood, bell' },
    { key: 'Click', label: 'Put down what you carry' },
  ],
  tags: ['co-op', 'survival'],

  // --- The world ---
  setup(game) {
    game.world({
      ground: { color: '#8ea2b6', pattern: 'none' },
      sky: { top: '#0a1424', bottom: '#31465e', stars: true },
      ambient: { sky: '#9db7d8', ground: '#5b6b80', intensity: 1.15 },
      sun: { color: '#a9c4ea', intensity: 0.8 },
      air: 'snow',
      move: { speed: WALK, sprint: WALK, jump: 5 },
    });
    const lamps = 6 + 2 * game.players.length;
    const wood = '#39424d';
    // One model for each number of lamps that still burn: the frame, and the large door in camp.
    const gateOf = (name: string, w: number, h: number, t: number, lit: number) =>
      game.model(name + lit, {
        size: [w + 0.34, h + 0.18, t + 0.04],
        solid: null,
        parts: [
          ...[-1, 1].map((x) => box([(x * (w + t)) / 2, h / 2, 0], [t, h, t], wood)),
          box([0, h + 0.08, 0], [w + 2 * t, 0.16, t], wood),
          ...Array.from({ length: lamps }, (_, i) => {
            const at = [((i % 2 ? 1 : -1) * (w + t)) / 2, 0.3 + (Math.floor(i / 2) / Math.ceil(lamps / 2)) * (h - 0.3), 0];
            return ball(at, [t * 0.8, t * 0.8, t + 0.12], i < lit ? LIT : '#1c2229', { mat: i < lit ? 'glow' : 'matte' });
          }),
        ],
      });
    for (let lit = 0; lit <= lamps; lit++) [gateOf('gate', 1.56, 2.42, 0.16, lit), gateOf('barn', 5, 3.5, 0.24, lit)];
    const model = (name: string, size: Pos, parts: Part[], solid: 'cyl' | null = null) => game.model(name, { size, solid, parts });
    model('shard', [0.4, 0.8, 0.4], [cone([0, 0.4, 0], [0.4, 0.8, 0.4], 'A', { mat: 'glow' })]);
    model('bundle', [0.6, 0.5, 1.6], [cyl([0, 0.25, 0], [0.5, 1.5, 0.5], 'A', { turn: [90, 0, 0] }), box([0, 0.25, 0], [0.54, 0.54, 0.2], 'B')]);
    model('tent', [3, 2, 3.4], [cone([0, 1, 0], [3, 2, 3.4], 'A'), box([0, 0.55, -1.2], [0.7, 1.1, 0.5], 'B')], 'cyl');
    model('callbell', [0.5, 2, 0.5], [box([0, 1, 0.2], [0.1, 2, 0.1], wood), cone([0, 1.55, 0], [0.5, 0.5, 0.5], 'A', { mat: 'metal' })]);
    game.spawnPoints = V.ring(3, 8, 0.05).map((at) => V.add(at, FIRE));
    // The camp. From behind the fire one sees all of it: the door in the middle, the map on the right, bell and wood on the left.
    for (const x of [-5.5, 0, 5.5])
      game.spawn({ model: 'tent', pos: [x, 0, 9.5 - Math.abs(x) / 5], turn: V.turn([x, 0, 9], FIRE), color: '#a5553a', color2: '#ffcf8a' });
    const fire = game.spawn({ model: 'campfire', pos: FIRE, solid: false });
    game.spawn({ shape: 'cyl', pos: [0, 0, 8], size: [0.3, 26, 0.3], color: '#ffae5e', mat: 'ghost' });
    const gate = game.spawn({ model: 'barn' + lamps, pos: DOOR, turn: 180 });
    const view = game.spawn({ pos: DOOR, size: [5, 3.5, 0.05], color: LIT, mat: 'glow', turn: 180 });
    // Says also without the view whether it is open.
    const sill = game.spawn({ pos: V.add(DOOR, [0, 0, 0.5]), size: [5, 0.08, 0.4], color: '#26313c', mat: 'glow' });
    const bell = game.spawn({ model: 'callbell', pos: [-4.2, 0, -1.6], turn: 150, color: '#c79a4b', use: 'Ring: set it down here', reach: 2.4 });
    const need = NEED[game.players.length]!;
    // The map: snow on a table, with a dot for each place and each of you. One looks at it from the south.
    game.spawn({ shape: 'cyl', pos: TABLE, size: [4, 0.75, 4], color: '#4a3a30', solid: true });
    game.spawn({ shape: 'cyl', pos: V.add(TABLE, [0, 0.75, 0]), size: [3.8, 0.04, 3.8], color: '#dbe6ef' });
    game.spawn({ shape: 'cone', pos: this.onMap([0, 0, 0]), size: [0.18, 0.2, 0.18], color: '#a5553a' });
    const mark = game.spawn({ shape: 'box', pos: this.onMap([0, 0, 0]), size: [0.16, 0.34, 0.06], color: LIT, mat: 'glow' });
    // The frame, as it stands in the snow and as it is carried, and what one takes hold of.
    const stand = game.spawn({ model: 'gate' + lamps, pos: [0, -9, 0], hidden: true });
    const hole = game.spawn({ on: stand, pos: [0, -9, 0], size: [1.56, 2.42, 0.05], color: LIT, mat: 'glow' });
    const worn = game.spawn({ model: 'gate' + lamps, pos: [0, -9, 0], size: [0.95, 1.3, 0.14], hidden: true });
    const back = game.spawn({ on: worn, pos: [0, -9, 0], turn: 180, size: [0.78, 1.2, 0.05], color: LIT, mat: 'glow' });
    const grip = game.spawn({ shape: 'none', pos: [0, -9, 0], size: [0.6, 0.1, 0.6], use: 'Take the frame', hold: 0.7, reach: 2.6 });
    const down = game.spawn({ shape: 'none', pos: [0, -9, 0], size: [0.6, 0.1, 0.6], use: 'Set the frame down', hold: 0.3, reach: 2.6 });
    // For whoever it does not take it is dark glass, all the time.
    const dark = game.spawn({ on: stand, pos: [0, -9, 0], size: [1.56, 2.42, 0.07], color: '#10161d', only: [] });
    // What the two ends look out of, as large as the other end, so that the ground is at the same height. On the way the camp looks
    // over the shoulder of the carrier, because behind them there is only snow.
    const eye = (at: Pos, size: Pos, on?: Thing, turn = 0) => game.spawn({ shape: 'none', on, pos: at, size, turn });
    const inside = eye(DOOR, [1.56, 2.42, 0.05], undefined, 180);
    hole.through = back.through = inside;
    const [out, ahead] = [eye([0, -9, 0], [5, 3.5, 0.05], stand), eye([0, -9.45, 2.6], [5, 3.5, 0.05], worn)];

    for (let i = 0; i < 60; i++) {
      const at = V.circle(rand(CAMP + 9, FAR + 12), rand(1), 1);
      const big = rand(0.7, 2.2);
      if (chance(0.35)) game.spawn({ model: 'deadtree', pos: at, turn: rand(360), color: '#3c4650' });
      else game.spawn({ model: 'rock', pos: at, turn: rand(360), size: [big * 1.4, big, big], color: chance(0.5) ? '#5c6b7a' : '#b9cddd' });
    }
    const from = randInt(0, 4);
    game.players.forEach((p, i) => (p.data = { warm: 100, carried: 0, began: 0, home: true, habit: HABITS[(i + from) % HABITS.length] }));
    const dots = game.players.map((p) =>
      game.spawn({ shape: 'sphere', pos: this.onMap([0, 0, 0]), size: [0.12, 0.12, 0.12], color: p.look.shirt, hidden: true }),
    );
    game.state = {
      ...{ lamps, all: lamps, need, points: 0, haul: 0, day: 0, len: 1, t: 0, cold: 1, burn: 0.4, calm: 0, live: false, left: false, rung: -99 },
      ...{ gate, view, sill, fire, bell, mark, stand, hole, dark, out, ahead, worn, back, grip, down, dots },
      ...{ at: 'home', by: null, setter: null, site: null, since: 0, sites: [], near: [], tracks: [], rack: [], logs: [] },
    };
  },
  onMap: (at: Place): Pos => {
    const [x, , z] = V.at(at);
    // The camp lies at the near edge, because all places are to the north.
    return [TABLE[0] + x * SCALE, 0.79, TABLE[2] + 1.45 + z * SCALE];
  },

  start(game) {
    this.dawn(game);
    game.every(0.2, () => this.weather(game));
    game.every(3, () => this.wind(game));
  },

  dawn(game: Game) {
    const s = game.state;
    s.day++;
    const err = rand(-0.12, 0.12);
    Object.assign(s, {
      live: true,
      t: 0,
      haul: 0,
      len: rand(95, 175),
      cold: rand(0.65, 1.35),
      err,
      calm: 0,
      left: false,
      warned: false,
      rung: -99,
      site: null,
    });
    for (const t of [...s.sites.flatMap((x: Site) => [x.beam, x.dot, ...x.finds]), ...s.near, ...s.tracks, ...s.rack, ...s.logs]) t.remove();
    Object.assign(s, { tracks: [], rack: [], burn: 0.4 });
    const log = { model: 'log', turn: 90, size: [0.9, 0.28, 0.28] as Pos, carry: true, bounce: 0, tag: 'log' } as const;
    s.logs = Array.from({ length: 4 + game.players.length }, (_, i) => game.spawn({ ...log, pos: [-6 + (i % 2) * 0.7, Math.floor(i / 2) * 0.3, 2.6] }));
    // Small ones that one fetches on foot, without the door.
    const small = { ...FIND, size: [0.35, 0.5, 0.35] as Pos, color: WORTH[0] };
    s.near = Array.from({ length: game.players.length + 4 }, () => {
      const [a, far] = [rand(-1.3, 1.3), rand(15, 22)];
      return game.spawn({ ...small, pos: [Math.sin(a) * far, 0, -Math.cos(a) * far], data: { worth: 1, buried: true, near: true } });
    });
    this.lamp(game, s.all);
    // On the first day a place is near, to learn it.
    s.sites = [];
    for (let i = 0; i < 9; i++) {
      let at: Pos = [0, 0, 0];
      for (let k = 0; k < 20; k++) {
        const far = i ? lerp(NEAR, FAR, rand(1)) : rand(NEAR, NEAR + 14);
        const a = rand(-0.85, 0.85);
        at = [Math.sin(a) * far, 0, -Math.cos(a) * far];
        if (s.sites.every((x: Site) => V.flat(x.at, at) > 17)) break;
      }
      const far = V.len(at);
      const worth = far < FAR * 0.4 ? 1 : far < FAR * 0.7 ? 2 : 3;
      const color = WORTH[worth - 1]!;
      const n = randInt(2, 4);
      const beam = [0.25 + worth * 0.12, 5 + worth * 4, 0.25 + worth * 0.12] as Pos;
      const find = (d: Pos) => game.spawn({ ...FIND, pos: V.add(at, d), turn: rand(360), color, data: { worth, buried: true } });
      s.sites.push({
        ...{ at, far, worth },
        beam: game.spawn({ shape: 'cyl', pos: at, size: beam, color, mat: 'ghost', light: { color, power: 6 + worth * 3, range: 8 } }),
        dot: game.spawn({ shape: 'cone', pos: this.onMap(at), size: [0.1, 0.06 + n * 0.05, 0.1], color, mat: 'glow' }),
        finds: V.ring(2.6, n, -0.3, rand(1)).map(find),
      });
    }
    game.players.forEach((p, i) => {
      this.thaw(game, p, 100);
      p.drop();
      p.teleport(game.spawnPoints[i], 0);
    });
    // Who has begun least often, people first: waiting is not the way to learn it.
    const first = best(game.players, (p) => -p.data.began * 10 - p.data.carried / 100 + (p.isBot ? 0 : 1) + rand(0.2))!;
    first.data.began++;
    first.teleport([0, 0.05, -CAMP + 0.7], 0);
    this.wear(game, first);
    game.banner('Day ' + s.day + ' of ' + DAYS, { sub: first.name + ' carries the frame', color: '#dfeaf4', secs: 3 });
    first.tip('Walk to a light in the snow, and set the frame down there');
    this.sky(game);
  },

  /** How many lamps burn, on all the frames that show them. */
  lamp(game: Game, lamps: number) {
    const { gate, stand, worn } = Object.assign(game.state, { lamps });
    gate.model = 'barn' + lamps;
    stand.model = worn.model = 'gate' + lamps;
  },

  // --- The frame ---
  wear(game: Game, p: Player) {
    const s = game.state;
    const { stand, worn, grip, down, view, back } = s;
    Object.assign(s, { at: 'worn', by: p, setter: null, since: game.time, site: null });
    p.drop();
    stand.hidden = s.hole.hidden = s.dark.hidden = true;
    worn.attach(null).turn = 0;
    worn.attach(p, [0, 0.45, 0.42]);
    worn.hidden = back.hidden = false;
    grip.attach(p, [0, 1.95, 0.2]);
    grip.only = game.players.filter((o) => o !== p);
    down.attach(p, [0, 1.95, -0.2]);
    down.only = [p];
    view.through = s.ahead;
    this.bind(game, null);
  },
  /** Whoever set it down glows like its lamps, and sees dark glass in it, where the others see the camp. */
  bind(game: Game, p: Player | null) {
    const { hole, dark, sill, at } = game.state;
    for (const o of game.players) o.glow = o === p ? LIT : null;
    hole.only = game.players.filter((o) => o !== p);
    // Shut it is dark for all.
    dark.only = at === 'stands' ? (p ? [p] : []) : null;
    sill.color = at === 'stands' ? LIT : '#26313c';
  },
  put(game: Game, at: Pos, turn: number, open: boolean) {
    const s = game.state;
    const { stand, worn, grip, down, view, hole } = s;
    for (const t of [worn, grip, down]) t.attach(null);
    worn.hidden = s.back.hidden = true;
    down.only = [];
    down.pos = [0, -9, 0];
    stand.turn = turn;
    stand.pos = at;
    stand.hidden = s.dark.hidden = false;
    hole.hidden = !open;
    grip.only = null;
    grip.pos = V.add(at, [0, 1.95, 0]);
    view.through = s.out;
    Object.assign(s, { at: open ? 'stands' : 'lies', since: game.time, spot: at, front: V.dir(turn) });
    s.site = best(s.sites as Site[], (x) => -V.flat(x.at, at));
    if (V.flat(s.site.at, at) > 8) s.site = null;
  },
  setDown(game: Game, p: Player) {
    const s = game.state;
    if (V.len(V.at(p)) < SHUT) return p.tip('Too close to the camp. It opens farther out');
    this.put(game, V.at(V.go(p, p.turn, 1.6)), p.turn + 180, true);
    Object.assign(s, { by: null, setter: p });
    this.bind(game, p);
    p.banner('The door does not take you', { color: ICE, secs: 2.6 });
    for (const o of game.players) if (o !== p && !o.data.home) o.tip('It is open, also for you');
    game.fx('ring', s.spot, { color: LIT, size: 2 });
    for (const at of [s.spot, DOOR]) chime(game, at, [196, 392], 1.1);
  },
  onUse(game, { player, thing }) {
    const s = game.state;
    if (!s.live || player.data.ice) return;
    // Bots take a moment after everything they do.
    player.data.thinks = game.time + rand(0.4, 0.9);
    if (thing === s.down && s.by === player) return this.setDown(game, player);
    if (thing === s.grip && s.by !== player && s.at !== 'home') {
      if (player.holding) return player.tip('Put down what you carry first');
      const old: Player | null = s.by ?? s.setter;
      if (old && old !== player) {
        // The best that can happen to somebody out there.
        old.banner('The door will take you again', { sub: player.name + ' has the frame now', color: LIT, secs: 3 });
        player.banner('Now it will not take you', { sub: 'You have the frame of ' + old.name, color: ICE, secs: 3 });
        chime(game, old, [262, 330, 392, 523], 0.9);
        game.fx('ring', old, { color: LIT, size: 2 });
      }
      this.wear(game, player);
      if (old && old !== player) s.flash = { color: '#7fe3ff', till: game.time + 1.5 };
      game.sound('click', player);
      return game.sound('whoosh', player, { volume: 0.4 });
    }
    if (thing === s.bell && player.ready('bell', 3)) {
      s.rung = game.time;
      chime(game, s.bell, [660, 1320], 2, 0);
      const p = s.by;
      if (!p) return;
      chime(game, p, [660, 1320], 2, 0);
      s.flash = { color: LIT, till: game.time + 1.2 };
      return p.banner('The bell', { sub: 'Set it down here', color: LIT, secs: 1.6 });
    }
    if (thing.data?.buried) {
      Object.assign(thing, { use: null, hold: 0, carry: true, bounce: 0, pos: V.at(thing) });
      thing.data.buried = false;
      game.fx('dust', thing, { color: '#dfeaf4' });
      game.sound('crack', thing, { volume: 0.5 });
      // Whoever has set the frame down can't bring it home, so it stays there for the others.
      if (s.by !== player && s.setter !== player && !player.holding) player.pickUp(thing);
    }
  },
  onDrop(game, { player, thing, thrown }) {
    // It is heavy: nothing flies.
    if (thrown) thing.pos = V.at(V.go(player, player.turn, 0.9));
  },

  /** Through the door, from the end where somebody walks into it to the other one. */
  door(game: Game, p: Player) {
    const s = game.state;
    const d = p.data;
    const [here, front, there, out]: [Pos, Pos, Pos, Pos] = d.home ? [DOOR, [0, 0, 1], s.spot, s.front] : [s.spot, s.front, DOOR, [0, 0, 1]];
    const far = here ? V.flat(p, here) : 99;
    if (d.shut && far > 1.7) d.shut = false;
    if (far > (d.home ? 2.6 : 1.2) || d.shut) return;
    const off = V.sub(V.at(p), here);
    const ahead = off[0] * front[0] + off[2] * front[2];
    if (Math.abs(off[0] * front[2] - off[2] * front[0]) > (d.home ? 2.4 : 0.8) || Math.abs(ahead) > 0.6) return;
    // Out there from both sides, but in camp nobody goes out by mistake on the way home. And only for who walks into it.
    if (d.home && ahead < 0) return;
    const side = ahead < 0 ? -1 : 1;
    const into = (x: number, z: number) => (x * front[0] + z * front[2]) * side < -0.3;
    if (!into(p.input.x, p.input.z) && !into(p.vel[0], p.vel[2])) return;
    if (s.at !== 'stands' && !d.home) return;
    let no = p === s.setter ? 'The door does not take you' : s.lamps < 1 ? 'No lamp is left' : '';
    if (s.at !== 'stands') no = 'It is shut while the frame is carried';
    if (no) {
      if (!p.ready('no', 1.2)) return;
      p.push(V.scale(front, 5 * side));
      game.synth([{ from: 95, to: 60, secs: 0.4, type: 'triangle', volume: 0.8 }], p);
      return p.tip(no);
    }
    if (p.holding?.tag === 'log') p.drop();
    this.lamp(game, s.lamps - 1);
    for (const at of [here, there]) {
      game.sound('click', at);
      game.fx('ring', at, { color: LIT, size: 1.2 });
    }
    p.teleport(V.add(V.go(there, out, 0.8), [0, 0.05, 0]), V.turn(out));
    p.push(V.scale(out, 1.5));
    Object.assign(d, { shut: true, home: !d.home, thinks: game.time + rand(0.3, 1) });
  },

  // --- Cold ---
  freeze(game: Game, p: Player) {
    const s = game.state;
    const d = p.data;
    p.drop();
    if (s.by === p) {
      this.put(game, V.at(p), p.turn, false);
      s.by = null;
      this.bind(game, null);
    }
    Object.assign(p, { frozen: true, hidden: true, ghost: true });
    const bundle = { model: 'bundle', carry: true, bounce: 0, reach: 2.4, tag: 'ice', color2: ICE } as const;
    d.ice = game.spawn({ ...bundle, pos: V.at(p), turn: p.turn, color: p.look.shirt, label: p.name });
    p.camera({ follow: d.ice, back: 5, up: 1.6 });
    game.banner(p.name + ' is frozen', { sub: 'The day counts only if somebody brings them home', color: ICE, secs: 3 });
    game.sound('lose', DOOR, { volume: 0.5 });
  },
  thaw(game: Game, p: Player, warm: number) {
    const d = p.data;
    if (d.ice) {
      d.ice.remove();
      d.ice = null;
      p.camera(null);
      p.teleport([rand(-1.5, 1.5), 0.05, 5]);
      Object.assign(p, { frozen: false, hidden: false, ghost: false });
    }
    Object.assign(d, { warm, home: true, shut: false, job: null, find: null });
  },

  tick(game, dt) {
    const s = game.state;
    if (!s.live) return;
    s.t += dt;
    s.burn = Math.max(0, s.burn - dt / 40);
    const warmth = s.at === 'worn' || s.at === 'stands' ? GLOW * Math.min(1, s.burn) : 0;
    const frame = s.by ?? s.spot;
    // Since when whoever carries it hasn't gone anywhere.
    if (!s.by || !s.rest || V.flat(s.by, s.rest) > 1) Object.assign(s, { rest: s.by && V.at(s.by), still: game.time });
    for (const p of game.players) {
      const d = p.data;
      if (d.ice) continue;
      this.door(game, p);
      d.home = V.len(V.at(p)) < CAMP;
      d.warm = clamp(d.warm + (d.home ? WARM : -COLD * s.cold * (1 + s.t / s.len) * (warmth && V.flat(p, frame) < 6 ? 1 - warmth : 1)) * dt, 0, 100);
      if (d.warm <= 0) {
        this.freeze(game, p);
        continue;
      }
      if (s.by === p) {
        d.carried += dt;
        if (!d.home && !s.left) s.left = true;
        // Back in camp it stays there for this day.
        if (d.home && s.left) {
          this.put(game, [4.2, 0, -4.6], 200, false);
          Object.assign(s, { at: 'home', by: null });
          this.bind(game, null);
        }
      }
      if (s.by === p && p.holding) p.drop();
      const load = p.holding;
      // Cold legs are slow, and a load is heavy.
      p.speed = (load ? (load.tag === 'find' ? 0.5 : 0.75) : 1) * (d.warm < 25 ? 0.85 : 1);
      if (load?.tag === 'log') this.feed(game, p, load);
      else if (load && d.home) this.deliver(game, p, load);
    }
    const out = game.players.filter((p) => !p.data.home || p.data.ice);
    // Nobody is on the way any more: the day is over, also when somebody lies out there and nobody goes.
    s.calm = s.left && out.every((p) => p.data.ice) && s.at !== 'worn' ? s.calm + dt : 0;
    if (s.t > s.len || s.calm > (out.length ? 15 : s.at === 'home' || s.lamps < 2 ? 3 : 7)) this.dusk(game, out);
  },
  feed(game: Game, p: Player, log: Thing) {
    const s = game.state;
    if (V.flat(p, FIRE) > 1.6) return;
    p.drop();
    log.remove();
    s.logs = s.logs.filter((t: Thing) => t !== log);
    s.burn = Math.min(1.3, s.burn + 0.4);
    game.fx('sparks', V.add(FIRE, [0, 0.6, 0]), { color: LIT });
    game.sound('crack', FIRE, { volume: 0.6 });
    const who = s.by ?? s.setter;
    if (who && !who.data.home && who.ready('warm', 25)) who.tip('Warmth comes through the frame. They have put wood on the fire');
  },
  deliver(game: Game, p: Player, load: Thing) {
    const s = game.state;
    p.drop();
    const who = game.players.find((o) => o.data.ice === load);
    if (who) {
      this.thaw(game, who, 15);
      return game.sound('powerup', who);
    }
    s.haul += load.data.worth;
    p.gain(load.data.worth);
    const i = s.rack.length;
    Object.assign(load, { carry: false, loose: false });
    load.pos = [-3.4 - (i % 6) * 0.65, 0, 5 + Math.floor(i / 6) * 0.6];
    s.rack.push(load);
    game.synth([{ from: 330 + load.data.worth * 110, secs: 0.8, volume: 0.5 }], load);
  },
  dusk(game: Game, out: Player[]) {
    const s = game.state;
    s.live = false;
    for (const p of game.players) p.frozen = true;
    if (!out.length) s.points += s.haul;
    else for (const t of s.rack) Object.assign(t, { color: '#56616c' });
    const [haul, color] = [s.haul, out.length ? ICE : LIT];
    // Three things, one after the other: who is still out there, whether it counts, and how much it was.
    const where = out.map((p) => p.name).join(', ') + (out.length > 1 ? ' are' : ' is') + ' still out there';
    const why = s.t > s.len ? 'The storm is here' : 'Nobody is on the way any more';
    game.banner(out.length ? where : 'All are home', { sub: why, color, secs: 2.8 });
    game.sound(out.length ? 'lose' : 'bell', null, { volume: 0.6 });
    const last = out[0]?.data.ice ?? out[0];
    if (last) for (const p of game.players) p.camera({ at: V.add(V.at(last), [2.5, 2.4, 3.5]), to: V.at(last, 0.6) });
    game.after(3, () => {
      for (const p of game.players) p.camera(null);
      s.haul = 0;
      const sub = haul + ' brought in' + (out.length ? ', and lost' : '') + '. ' + s.points + ' of ' + s.need;
      game.banner(out.length ? 'The day does not count' : 'The day counts', { sub, color, secs: 3.2 });
    });
    game.after(6.4, () => {
      const won = s.points >= s.need;
      if (!won && s.day < DAYS) {
        for (const p of game.players) p.frozen = false;
        return this.dawn(game);
      }
      const sum = s.points + ' of ' + s.need;
      game.end({ winners: won ? game.players : [], reason: (won ? 'Enough for this winter: ' : 'Not enough: ') + sum });
    });
  },

  // --- What one sees and hears of the cold and the storm ---
  /** How far the day seems to be: near to the truth, but not exactly. */
  gloom: (s) => clamp(s.t / s.len + s.err * (1 - s.t / s.len), 0, 1),
  sky(game: Game) {
    const k = this.gloom(game.state);
    const haze = mix('#31465e', '#7a8692', k);
    game.world({
      fog: { color: haze, near: lerp(30, 5, k), far: lerp(190, 42, k * k) },
      sky: { top: mix('#0a1424', '#46505c', k), bottom: haze, stars: k < 0.5 },
      wind: [lerp(1, 16, k), 0, lerp(1, 7, k)],
      fade: 3,
    });
  },
  wind(game: Game) {
    const s = game.state;
    if (!s.live) return;
    this.sky(game);
    const k = this.gloom(s);
    game.synth([{ from: 180 + k * 260, to: 140 + k * 420, secs: 3.2, type: 'noise', volume: 0.05 + k * k * 0.4, hold: true }]);
    // The last warning is never wrong.
    if (s.warned || s.len - s.t > 24) return;
    s.warned = true;
    game.sound('horn', null, { volume: 0.5 });
    game.banner('The storm is close', { color: ICE, secs: 2 });
  },
  weather(game: Game) {
    const s = game.state;
    if (!s.live) return;
    // One sees at the frame how much warmth comes through.
    const big = Math.ceil(Math.min(1, s.burn) * 10) / 10;
    const flash = s.flash?.till > game.time ? s.flash.color : null;
    const key = s.at + big + flash;
    if (key !== s.key) {
      s.key = key;
      const shine = flash ? { color: flash, power: 45, range: 13 } : { color: LIT, power: 4 + 18 * big, range: 5 + 5 * big };
      s.fire.light = { color: '#ffae5e', power: 12 + 42 * big, range: 9 + 9 * big };
      s.stand.light = s.at === 'stands' ? shine : null;
      s.worn.light = s.at === 'worn' ? shine : null;
    }
    const who = s.by ?? s.setter;
    s.mark.pos = this.onMap(s.by ?? (s.at === 'home' ? [0, 0, 0] : s.spot));
    s.mark.color = !who || who.data.warm > 60 ? LIT : who.data.warm > 30 ? '#c9b3a0' : '#5aa9ff';
    s.sites.forEach((x: Site) => {
      const n = this.left(game, x).length;
      if (n === x.dot.data) return;
      x.dot.data = n;
      x.dot.size = [0.1, 0.06 + n * 0.05, 0.1];
      x.dot.hidden = x.beam.hidden = !n;
      if (!n) x.beam.light = null;
    });
    game.players.forEach((p, i) => {
      const d = p.data;
      const dot = s.dots[i];
      dot.hidden = d.home && !d.ice;
      if (!dot.hidden) dot.pos = this.onMap(d.ice ?? p);
      dot.color = d.ice ? '#5aa9ff' : p.look.shirt;
      if (d.ice) return;
      // Frost creeps over the clothes.
      const frost = clamp((Math.floor((100 - d.warm) / 12) - 2) / 6, 0, 1);
      const pale = (c: Color) => mix(c, '#c4dcec', frost);
      if (frost !== d.frost) p.paint = frost ? { top: pale(p.look.shirt), legs: pale(p.look.pants), head: pale(p.look.skin) } : null;
      d.frost = frost;
      if (d.home) return;
      if (p.ready('breath', lerp(1.2, 3.5, d.warm / 100))) game.fx('dust', V.add(V.go(p, p.turn, 0.45), [0, 1.35, 0]), { color: '#e8f1f8', size: 0.3 });
      if (d.warm < 30 && p.ready('heart', 1.1)) for (const at of [0, 0.22]) p.sound('step', { volume: 0.5 + at });
      if (!d.step || V.flat(d.step, p) > 1.7) {
        d.step = V.at(p);
        s.tracks.push(game.spawn({ shape: 'cyl', pos: V.at(p, 0.005), size: [0.34, 0.015, 0.34], color: '#6b7f95' }));
        if (s.tracks.length > 90) s.tracks.shift().remove();
      }
    });
  },
  /** What to do now. */
  now(game: Game, p: Player) {
    const s = game.state;
    const d = p.data;
    if (!s.live) return '';
    if (d.ice) return 'Frozen. Somebody has to carry you home';
    if (s.by === p) return s.left && d.warm < 35 ? 'Set it down, or walk home' : 'Carry the frame to a light';
    if (s.setter === p) return 'The door does not take you';
    if (s.calm) return game.players.some((o) => o.data.ice) ? 'Fetch who lies out there: ' + Math.ceil(15 - s.calm) + ' s' : 'All are home. The day ends';
    if (p.holding) return p.holding.tag === 'log' ? 'To the fire' : 'Bring it into camp';
    if (!d.home) return 'Dig out a find, and bring it home';
    if (s.at === 'stands') return 'The door is open';
    if (s.at !== 'worn') return 'Warm yourself';
    return s.logs.length ? 'Feed the fire, or fetch what glows near the camp' : 'The wood is gone. Watch the door';
  },
  hud(game, p) {
    const s = game.state;
    const d = p.data;
    return {
      objective: this.now(game, p),
      lines: ['Day ' + s.day + '/' + DAYS, 'Finds ' + (s.points + s.haul) + '/' + s.need, 'Lamps ' + s.lamps],
      bars: [{ label: 'Warmth', value: Math.round(d.warm), max: 100, color: d.warm > 40 ? LIT : '#5aa9ff' }],
      dark: d.ice ? 0.6 : d.warm < 45 ? (45 - d.warm) / 75 : 0,
      crosshair: false,
    };
  },

  // --- Bots ---
  /** What the way takes from somebody, as they feel it: the cold of this day, now. */
  cost: (s, metres: number) => (metres / WALK) * COLD * 0.77 * s.cold * (1.15 + s.t / s.len),
  /** What can still be fetched at a place, without what others are after. */
  left(game: Game, x: Site | null, p?: Player): Thing[] {
    const s = game.state;
    const taken = (t: Thing) => p && game.players.some((o) => o !== p && o !== s.setter && o.data.find === t);
    return x ? x.finds.filter((t) => t.exists && !t.holder && !s.rack.includes(t) && !taken(t)) : [];
  },
  /** Seconds that the sky seems to leave. */
  time(s): number {
    return (1 - this.gloom(s)) * 135;
  },
  /** Step by step, because it is a long way for looking around. */
  trek: (p: Player, to: Pos, near = 1) => (V.flat(p, to) > 18 ? p.goTo(V.go(V.at(p), V.turn(p, to), 13), { near: 1 }) : p.goTo(to, { near })),
  /** The next place for the frame, or null for home. */
  next(game: Game, p: Player): Site | null {
    const s = game.state;
    const { plan, keep } = p.data.habit;
    const lamps = s.lamps - game.players.filter((o) => o !== p && !o.data.home && !o.data.ice).length - keep;
    if (lamps < 2) return null;
    // Whoever is warm in camp can take over.
    const help = 25 * Math.min(2, game.players.filter((o) => o !== p && o.data.home && o.data.warm > 70).length) - 5;
    const can = (x: Site) => {
      const way = V.flat(p, x.at);
      if (x.beam.hidden || x === p.data.was || x.far > plan * FAR + 3 || (way + x.far) / WALK + 9 > this.time(s)) return false;
      return this.cost(s, way) < p.data.warm - 8 && this.cost(s, way + x.far) < p.data.warm + help;
    };
    return best((s.sites as Site[]).filter(can), (x) => Math.min(this.left(game, x).length, lamps / 2) * x.worth - V.flat(p, x.at) / 40);
  },
  /** Bots take the frame from each other at once. A person hears it three seconds before. */
  takes(game: Game, p: Player, from: Player | null) {
    const d = p.data;
    if (from && !from.isBot && !(game.time - d.askedAt < 9)) {
      d.askedAt = game.time;
      p.say('Shall I carry it for you?', 3);
      chime(game, from, [660], 1.2);
    }
    if (from && !from.isBot && game.time - d.askedAt < 3) return p.goTo(from, { near: 1.6 });
    p.useThing(game.state.grip);
  },
  bot(game, p) {
    const s = game.state;
    const d = p.data;
    if (d.ice || game.time >= (d.thinks ?? 0)) d.log = null;
    if (!s.live || d.ice || game.time < (d.thinks ?? 0)) return;
    if (s.by === p) return this.carries(game, p);
    if (s.at === 'stands' && s.setter === p) return this.stands(game, p);
    if (d.home) return this.camps(game, p);
    this.digs(game, p);
  },
  carries(game: Game, p: Player) {
    const s = game.state;
    const d = p.data;
    if (d.job === 'relief') {
      if (s.lamps && V.len(V.at(p)) > SHUT) return p.useThing(s.down);
      d.job = null;
    }
    if (d.day !== s.day || !d.to || d.to.beam?.hidden) Object.assign(d, { day: s.day, to: this.next(game, p) ?? 'camp' });
    const to: Pos = d.to === 'camp' ? GATE : d.to.at;
    const far = V.flat(p, to);
    const open = V.len(V.at(p)) > SHUT + 1 && s.lamps > 1 && game.time - s.since > 2;
    const cold = far > 12 && d.warm < this.cost(s, far) + 5 && game.time - (d.asked ?? -99) > 14;
    const bell = game.time - s.rung > 0.8 && game.time - s.rung < 3 && (d.warm < 65 || d.to !== 'camp') && game.time - (d.asked ?? -99) > 8;
    if (open && (cold || bell)) {
      d.asked = game.time;
      return p.useThing(s.down);
    }
    if (d.to !== 'camp' && far < 3.6 && open) return p.useThing(s.down);
    this.trek(p, to, d.to === 'camp' ? 1 : 2);
  },
  /** Has set it down. Digs for the others, and decides when to go on. */
  stands(game: Game, p: Player) {
    const s = game.state;
    const d = p.data;
    d.to = d.job = null;
    const here = game.players.filter((o) => o !== p && !o.data.home && !o.data.ice && V.flat(o, s.spot) < 15);
    const finds = this.left(game, s.site);
    if (here.length) d.met = game.time;
    const quiet = game.time - Math.max(s.since, d.met ?? 0);
    const late = this.time(s) < V.len(s.spot) / WALK + 9;
    const cold = d.warm < this.cost(s, V.len(s.spot)) + 6;
    const done = !finds.length || s.lamps - here.length < 2;
    // Without lamps nobody comes and nobody goes: all walk, together.
    if (late || s.lamps < 1 || (!here.length && quiet > (s.site ? (done ? 1 : cold ? 4 : 9) : 7))) {
      d.was = s.site;
      return p.useThing(s.grip);
    }
    if (p.busy) return;
    const find = p.nearest(finds.filter((t) => t.data.buried && !game.players.some((o) => o !== p && o.data.find === t)));
    if (find) return p.useThing(find);
    if (p.ready('stamp', 2.5)) p.wander({ around: s.spot, radius: 3, force: true });
  },
  camps(game: Game, p: Player) {
    const s = game.state;
    const d = p.data;
    const h = d.habit;
    const out = game.players.filter((o) => !o.data.home && !o.data.ice);
    const lies = p.nearest(game.find('ice').filter((t) => !t.holder));
    const saver = (t: Thing) => game.players.some((o) => o !== p && o.data.find === t && !o.data.ice);
    const through = lies && s.at === 'stands' && s.lamps > 1 && V.flat(lies, s.spot) < V.len(V.at(lies));
    if (lies && !saver(lies) && d.warm > 50 && (through || this.cost(s, V.len(V.at(lies)) * 2.8) < d.warm)) {
      d.find = lies;
      return through ? p.goTo(DOOR, { near: 0.1 }) : p.useThing(lies);
    }
    // Who has the frame and doesn't go.
    if (s.at === 'worn' && !s.left && game.time - s.still > (s.by.isBot ? 22 : 30) && p.claim([s.grip])) return this.takes(game, p, s.by);
    const spare = s.lamps - out.filter((o) => o !== s.setter).length;
    if (s.at === 'stands' && s.setter) {
      // One sees through the door and on the table what is going on, and takes a moment to decide.
      if (d.seen !== s.since) return void Object.assign(d, { seen: s.since, thinks: game.time + rand(0.4, 2) });
      const c = s.setter.data;
      const need = !s.setter.isBot ? c.warm < 45 : s.site ? c.warm < h.relief : c.warm < this.cost(s, V.len(s.spot)) + 12;
      d.job = !game.players.some((o) => o !== p && o.data.job) && spare >= 2 && need && d.warm > c.warm + 15 && d.warm > 45 ? 'relief' : null;
      const free = this.left(game, s.site, p);
      d.find = !d.job && d.warm > h.go && spare - h.keep >= 2 && this.time(s) > 14 ? (free[0] ?? null) : null;
      if (d.job || d.find) return p.goTo(DOOR, { near: 0.1 });
    } else Object.assign(d, { job: null, find: null });
    // Wood, when the fire is too small for them, and one after the other.
    if (p.holding) return p.goTo(FIRE, { near: 0.8 });
    const others = game.players.some((o) => o !== p && (o.data.log || o.holding?.tag === 'log'));
    d.log = s.left && s.at !== 'home' && s.burn < h.wood && !others && p.nearest(s.logs.filter((t: Thing) => !t.holder));
    if (d.log) return p.useThing(d.log);
    // On foot to what lies near, as long as nobody is needed at the door.
    const small = p.nearest(s.near.filter((t: Thing) => t.exists && t.data.buried && !game.players.some((o) => o !== p && o.data.find === t)));
    const stays = game.players.some((o) => o !== p && o.data.home && o.data.warm > 60);
    if (small && stays && s.at === 'worn' && s.left && d.warm > 75 && this.time(s) > 30 && this.cost(s, 75) < d.warm) {
      d.find = small;
      return p.useThing(small);
    }
    const far = s.at === 'worn' && s.left ? V.len(V.at(s.by)) : 0;
    const calls = h.rings && far > SHUT + 2 && spare >= 2 && game.time - s.rung > 9;
    if (calls && s.by.data.warm < this.cost(s, far) + 10) return p.useThing(s.bell);
    if (p.arrived || p.ready('stroll', 6)) p.goTo(V.add(FIRE, V.circle(rand(1.8, 3.4), rand(1), 1)), { near: 0.6 });
  },
  /** Out there without the frame. */
  digs(game: Game, p: Player) {
    const s = game.state;
    const d = p.data;
    const open = s.at === 'stands' && s.lamps > 0 && s.setter !== p;
    const home = () => (open && V.flat(p, s.spot) < V.len(V.at(p)) ? p.goTo(s.spot, { near: 0.1 }) : this.trek(p, GATE));
    if (d.job === 'relief') {
      if (s.at === 'stands' && s.setter !== p) return this.takes(game, p, s.setter);
      d.job = null;
    }
    if (p.holding) {
      // Too heavy for the way: better alone than frozen.
      if (!open && this.cost(s, V.len(V.at(p)) * 2.4) > d.warm && this.cost(s, V.len(V.at(p))) < d.warm) p.drop();
      d.find = null;
      return home();
    }
    if (d.find && (!d.find.exists || d.find.holder || s.rack.includes(d.find))) d.find = null;
    if (d.find?.tag === 'ice' || d.find?.data.near) return p.useThing(d.find);
    if (open && s.site && d.warm > 15 && this.time(s) > 8) {
      // What is dug out already goes first.
      const list = this.left(game, s.site, p);
      if (!p.busy) d.find = p.nearest(list.filter((t) => !t.data.buried)) ?? d.find ?? p.nearest(list);
      if (d.find) return p.useThing(d.find);
    }
    d.find = null;
    home();
  },
});
