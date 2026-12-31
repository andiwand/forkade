// Murder at the Manor: a logic puzzle that one walks around in. The floor of the manor is the board, with one person in each
// row and column. Who was alone in a room with the victim is the murderer.
const T = 3.2; // metres of one tile
const VICTIM = 'Lord Crumb';
const GUESTS: { name: string; color: Color; look: Partial<Look> }[] = [
  { name: 'Rosa', color: '#e0475b', look: { hair: 'long', hairColor: '#4a2a1a', hat: 'flower', outfit: 'dress' } },
  { name: 'Otto', color: '#3f7fd9', look: { hair: 'short', hairColor: '#2b2b2b', hat: 'tophat', outfit: 'suit' } },
  { name: 'Mabel', color: '#f2b632', look: { hair: 'bun', hairColor: '#d9d9d9', hat: 'none', outfit: 'dress' } },
  { name: 'Basil', color: '#3fa35c', look: { hair: 'curly', hairColor: '#a3522a', hat: 'cap', outfit: 'suit' } },
  { name: 'Violet', color: '#9257c9', look: { hair: 'bob', hairColor: '#1f1a3a', hat: 'crown', outfit: 'dress' } },
];
/** Each room has a thing of its own. */
const ROOMS = [
  { name: 'Library', color: '#b98a5e', thing: 'bookshelf' },
  { name: 'Music Room', color: '#8fa8d6', thing: 'piano' },
  { name: 'Kitchen', color: '#efe3c2', thing: 'fridge' },
  { name: 'Garden Room', color: '#8fc48a', thing: 'plant' },
  { name: 'Clock Hall', color: '#d98f8f', thing: 'clock' },
  { name: 'Gallery', color: '#b79ad1', thing: 'statue' },
];
/** More furniture. Some things are there twice, so "next to a plant" can mean more than one place. */
const EXTRAS = ['plant', 'bed', 'lamp', 'sofa', 'bed', 'plant'];
const COLS = 'ABCDEF';
/** What one has to know to solve it. */
const RULES = [
  'One person in each row and column, nobody on furniture',
  'Only the murderer was in the room of ' + VICTIM,
  '"Next to": left, right, above or below, also across a wall',
];
/** When the first one has solved the case, the others have so many seconds left. */
const POLICE = 120;
/** So many tricky cases are thrown away before one of the guests gives a place away. */
const tries = (n: number) => (n > 5 ? 6 : 12);

// --- The puzzle. A cell is a number: row * n + column. People are numbers too: the guests, and the victim is the last. ---

interface Plan {
  n: number;
  /** For each cell. */
  room: number[];
  kinds: typeof ROOMS;
  things: { cell: number; name: string }[];
  /** The furniture next to each cell. */
  near: string[][];
  /** Where somebody can stand. */
  free: number[];
  rugs: number[];
  /** Where everybody was. */
  at: number[];
}
/** Something true about where a guest was, alone or compared with another one. */
interface Clue {
  who: number;
  other: number | null;
  text: string;
  ok: (cell: number, other?: number) => boolean;
}
interface Case extends Plan {
  tricky: boolean;
  /** What each guest says at first, and what they add when one knows where they were. */
  first: Clue[];
  second: (Clue | null)[];
  /** An order in which the guests can be placed, each of them for certain. */
  order: number[];
  murderer: number;
}

/** What one can do with a thing that has a use, and which guest or cell it is about. */
interface Offer {
  act: 'ask' | 'take' | 'put' | 'accuse';
  guest?: number;
  cell?: number;
}

const beside = (n: number, c: number) => [c - n, c + n, c % n ? c - 1 : -1, c % n < n - 1 ? c + 1 : -1].filter((x) => x >= 0 && x < n * n);
const rowOf = (n: number, c: number) => Math.floor(c / n);

/** Rooms with furniture and people, or null when nobody was alone with the victim. */
function makePlan(n: number): Plan | null {
  const room: number[] = Array(n * n).fill(-1);
  const cells = shuffle(room.map((_, c) => c));
  // The rooms grow from one cell each, the small ones first.
  const areas = cells.slice(0, n).map((c) => [c]);
  areas.forEach(([c], i) => (room[c] = i));
  const around = (area: number[]) => area.flatMap((c) => beside(n, c)).filter((c) => room[c] < 0);
  while (room.includes(-1)) {
    const area = best(shuffle(areas.filter((a) => around(a).length)), (a) => -a.length - rand(2.5));
    const c = pick(around(area));
    room[c] = areas.indexOf(area);
    area.push(c);
  }
  const kinds = shuffle(ROOMS).slice(0, n);
  const things = areas.map((area, i) => ({ cell: pick(area), name: kinds[i].thing }));
  const empty = (c: number) => !things.some((t) => t.cell === c);
  for (const name of shuffle(EXTRAS).slice(0, n - 2)) {
    const cell = cells.find((c) => empty(c) && areas[room[c]].filter(empty).length > 2);
    if (cell !== undefined) things.push({ cell, name });
  }
  const near = room.map((_, c) => {
    const by = beside(n, c);
    return things.filter((t) => by.includes(t.cell)).map((t) => t.name);
  });
  const free = cells.filter(empty);
  for (let i = 0; i < 40; i++) {
    const rows = shuffle(room.slice(0, n).map((_, r) => r));
    const at = shuffle(rows).map((col, p) => rows[p] * n + col);
    const inRoom = at.filter((c) => room[c] === room[at[n - 1]]).length;
    if (inRoom === 2 && at.every((c) => free.includes(c))) return { n, room, kinds, things, near, free, rugs: shuffle(free).slice(0, n), at };
  }
  return null;
}

/** The clues of a list that are true. */
const clues = (k: Plan, who: number, other: number | null, list: [string, Clue['ok']][]): Clue[] =>
  list.filter(([, ok]) => ok(k.at[who], k.at[other])).map(([text, ok]) => ({ who, other, text, ok }));
/** The furniture, the rugs and the corners near guest h. */
function soft(k: Case, h: number): Clue[] {
  const { n, room, kinds, near, rugs } = k;
  const here = room[k.at[h]];
  const rug = (c: number) => rugs.includes(c);
  const byRug = rugs.flatMap((c) => beside(n, c));
  const edge = (i: number) => i === 0 || i === n - 1;
  const all: [string, Clue['ok']][] = [
    ['standing on a rug', rug],
    ['next to a rug, but not on one', (c) => !rug(c) && byRug.includes(c)],
    ['in a corner of the manor', (c) => edge(c % n) && edge(rowOf(n, c))],
    ['not next to any furniture', (c) => !near[c].length],
  ];
  for (const name of new Set(near.flat())) {
    const ok = (c: number) => near[c].includes(name);
    all.push(['next to a ' + name, ok], ['next to a ' + name + ', but not on a rug', (c) => ok(c) && !rug(c)]);
    // Rules out a room where it could have been, too.
    const r = pick(k.free.filter((c) => ok(c) && room[c] !== here).map((c) => room[c]));
    if (r !== undefined) all.push(['next to a ' + name + ', but not in the ' + kinds[r].name, (c) => ok(c) && room[c] !== r]);
  }
  return clues(k, h, null, all);
}
/** The room, the row and the column of guest h. */
function plain(k: Case, h: number): Clue[] {
  const { n, room, kinds } = k;
  const here = k.at[h];
  const r = room[here];
  const two = shuffle([r, pick(kinds.map((_, i) => i).filter((i) => i !== r))]);
  return clues(k, h, null, [
    ['in the ' + kinds[r].name, (c) => room[c] === r],
    ['in the ' + two.map((i) => kinds[i].name).join(' or the '), (c) => two.includes(room[c])],
    ['in row ' + (rowOf(n, here) + 1), (c) => rowOf(n, c) === rowOf(n, here)],
    ['in column ' + COLS[here % n], (c) => c % n === here % n],
  ]);
}
/** What one can say about guest h alone. Tricky clues are about the furniture and fit several cells. */
function facts(k: Case, h: number): Clue[] {
  if (!k.tricky) return [...plain(k, h), ...soft(k, h)];
  const good = soft(k, h).filter((q) => {
    const many = k.free.filter((c) => q.ok(c)).length;
    return many > 1 && many <= k.n + 3;
  });
  return good.length ? good : plain(k, h).slice(1);
}
/** And about h compared with g. */
function links(k: Case, h: number, g: number): Clue[] {
  const { n, room } = k;
  return clues(k, h, g, [
    ['in the same room as', (a, b) => room[a] === room[b]],
    ['not in the same room as', (a, b) => room[a] !== room[b]],
    ['further left than', (a, b) => a % n < b % n],
    ['further right than', (a, b) => a % n > b % n],
    ['exactly one row above', (a, b) => rowOf(n, a) === rowOf(n, b) - 1],
    ['exactly one row below', (a, b) => rowOf(n, a) === rowOf(n, b) + 1],
    ['in a column right next to', (a, b) => Math.abs((a % n) - (b % n)) === 1],
  ]);
}
/** Two facts that leave only one cell. */
function exact(k: Case, h: number): Clue {
  const all = [...soft(k, h), ...plain(k, h)];
  const pairs = all.flatMap((p, i) => all.slice(i + 1).map((q) => ({ ...p, text: p.text + ', and ' + q.text, ok: (c: number) => p.ok(c) && q.ok(c) })));
  // Those about furniture come first.
  return pick(pairs.filter((q) => k.free.filter(q.ok).length === 1).slice(0, 3));
}

/** Every way in which everybody can have stood. It stops when no guest is on the same cell in all of them: then nobody can begin. */
function solve({ n, room, free }: Plan, all: Clue[]): number[][] {
  const out: number[][] = [];
  let same = Array.from({ length: n - 1 }, (_, i) => i);
  const at: number[] = Array(n).fill(-1);
  // Who has the fewest cells comes first. No clue is about the victim, so that one is the last.
  const people = at
    .map((_, i) => ({ i, cells: free.filter((c) => all.every((q) => q.who !== i || q.other !== null || q.ok(c))) }))
    .sort((a, b) => a.cells.length - b.cells.length);
  const pairs = all.filter((q) => q.other !== null);
  const go = (d: number, rows: number, cols: number) => {
    if (d === n) {
      if (at.filter((c) => room[c] === room[at[n - 1]]).length !== 2) return;
      out.push([...at]);
      same = same.filter((i) => at[i] === out[0][i]);
      return;
    }
    const { i, cells } = people[d];
    for (const c of cells) {
      if (!same.length) return;
      const [r, l] = [1 << rowOf(n, c), 1 << (c % n)];
      if (rows & r || cols & l) continue;
      at[i] = c;
      if (pairs.every((q) => at[q.who] < 0 || at[q.other] < 0 || q.ok(at[q.who], at[q.other]))) go(d + 1, rows | r, cols | l);
      at[i] = -1;
    }
  };
  go(0, 0, 0);
  return out;
}

/** A case with one solution, that one can find step by step: order is one way. */
function makeCase(n: number, tricky: boolean): Case {
  const ids = Array.from({ length: n - 1 }, (_, i) => i);
  /** The guests who stand on the same cell in every solution. */
  const sure = (all: number[][]) => ids.filter((i) => all.every((at) => at[i] === all[0][i]));
  let k: Case;
  let left: number[][];
  for (let good = 0; ;) {
    const plan = makePlan(n);
    if (!plan) continue;
    good++;
    const { room, at } = plan;
    k = { ...plan, tricky, first: [], second: ids.map(() => null), order: [], murderer: ids.find((i) => room[at[i]] === room[at[n - 1]]) };
    // A tricky case begins with clues that only help together. After some tries one gives a place away, so that there is always a case.
    const start = tricky && good < tries(n) ? -1 : pick(ids);
    k.first = ids.map((i) => (i === start ? exact(k, i) : pick(chance(0.25) ? links(k, i, pick(ids.filter((j) => j !== i))) : facts(k, i))));
    left = solve(k, k.first);
    const known = sure(left).length;
    if (known && (known <= Math.max(1, n - 3) || good > tries(n))) break;
  }
  // Each guest who is placed says something that helps with those who are not.
  const open: number[] = [];
  for (;;) {
    const known = sure(left);
    for (const i of known) if (!k.order.includes(i)) (k.order.push(i), open.push(i));
    const rest = ids.filter((i) => !known.includes(i));
    if (!rest.length) return k;
    const g = open.shift();
    const after = (q: Clue) => left.filter((at) => q.ok(at[q.who], at[q.other]));
    // The last one who can still say something has to give a place away.
    const helps = (q: Clue) => (open.length ? after(q).length < left.length : sure(after(q)).length > known.length);
    const q = shuffle(rest.flatMap((h) => [...facts(k, h), ...links(k, h, g)])).find(helps) ?? exact(k, pick(rest));
    k.second[g] = q;
    left = after(q);
  }
}

/** A clue as speaker says it. */
const words = (q: Clue, speaker: number) =>
  (q.who === speaker ? 'I was ' : GUESTS[q.who].name + ' was ') + q.text + (q.other === null ? '' : ' ' + (q.other === speaker ? 'me' : GUESTS[q.other].name));

defineGame({
  name: 'Murder at the Manor',
  author: 'Samira',
  about:
    'Lord Crumb has been murdered! Ask the guests where they were, and carry the figure of each one to the right tile: then they tell you more. Whoever was alone in a room with Lord Crumb is the murderer. To accuse a guest, bring the figure to the victim. You can do that before you know it all, but nobody listens for long to who is wrong. Everybody sees what you carry and where, so bluff!',
  story: `
    You are detectives in a manor. Lord Crumb has been murdered, and the floor of the manor is the board of a logic puzzle.
    Aim: most points after a few cases. They come from placing guests and from finding the murderer, best before the others do.

    1. The guests wait in the hall beside the victim. Ask each of them: they say where they were, sometimes compared with another guest.
    2. There is one person in each row and column, and nobody on furniture. Only the murderer was in the room of the victim.
    3. Carry the figure of a guest to the tile where that guest was. If it is right, the guest says more, and that helps with the next one.
    4. A wrong tile costs points, and one has to think for a moment. A hint places the next guest, and costs points too.
    5. Bring the figure of the murderer to the victim to accuse. That works before all are placed, but not without evidence.
       After a wrong accusation nobody listens for a while.
    6. When the first one has solved it, the police are on their way, and the others have little time left.
       Who has solved it can still carry figures around, to send the others the wrong way.

    Tense: accuse now on a guess, or place one more guest while somebody else gets there first?
    The end: all people have solved the case, or the time is up. Then everybody stands where they were, and the murderer says why.
    Others see which figure one carries and where, so one can bluff. Clues, placed figures and lines are only for oneself.
    It is good alone, too: no bots join unless one wants them.
    Never: a case with two solutions, or one where the clues don't lead from guest to guest. A player who is stuck without a way on.
  `,
  realm: 'manor',
  rating: '12',
  camera: 'top',
  players: { min: 1, max: 8, fill: 1 },
  use: [rounds({ count: 2, seconds: 600, pause: 9, banner: false, reason: 'Case closed' })],
  settings: {
    guests: { type: 'number', label: 'Suspects (more is harder)', default: 4, min: 3, max: 5, step: 1 },
    clues: { type: 'choice', label: 'Clues', default: 'Tricky', options: ['Easy', 'Tricky'] },
  },
  controls: [
    { key: 'E', label: 'Ask a guest, take a figure, put it down' },
    { key: 'Q', label: 'Hint: places a guest (-2)' },
  ],
  tags: ['prototype', 'puzzle', 'detective', 'logic', 'for one'],

  setup(game) {
    const n = game.settings.guests + 1;
    const half = (n * T) / 2;
    game.state = { n, half, solved: [] };
    game.killY = -6;
    game.world({ ambient: { intensity: 1.5 } });
    for (const p of game.players) this.overview(game, p);
    const wide = half * 2 + 6;
    const deep = half * 2 + 10;
    game.block([0, -0.5, 3], [wide, 0.5, deep], '#6b4630', { pattern: 'planks' });
    game.spawn({ pos: [0, 0, half + 4], size: [wide - 2, 0.03, 4.6], color: '#8c2f3f', pattern: 'carpet' });
    game.block([0, 0, -half - 1.8], [wide, 3, 0.4], '#2f4b45');
    game.block([0, 0, half + 7.8], [wide, 0.8, 0.4], '#2f4b45');
    for (const k of [-1, 1]) {
      game.block([k * (wide / 2 - 0.2), 0, 3], [0.4, 1.1, deep], '#2f4b45');
      for (const z of [-half + 1, half + 2])
        game.spawn({ model: 'candelabra', pos: [k * (half + 1.9), 0, z], light: { color: '#ffcf8a', power: 7, range: 14 } });
      game.spawn({ model: 'sofa', pos: [k * (half + 1.7), 0, half + 5.5], turn: k * 90, color: '#7b2d3b' });
    }
    for (let i = 0; i < n; i++) {
      const at = (i - (n - 1) / 2) * T;
      game.spawn({ shape: 'none', pos: [at, 2, -half - 1.5], label: COLS[i] });
      game.spawn({ shape: 'none', pos: [-half - 2.2, 0.2, at], label: String(i + 1) });
    }
    const { ball, cone, cyl } = PART;
    game.models({
      doll: [
        [0.8, 1.6, 0.8],
        cyl([0, 0.05, 0], [0.9, 0.1, 0.9], '#c9a227', { mat: 'metal' }),
        cone([0, 0.65, 0], [0.75, 1.1, 0.75], 'A'),
        ball([0, 1.25, 0], [0.55, 0.55, 0.55], '#f2c9a5'),
        cyl([0, 1.55, 0], [0.4, 0.2, 0.4], 'A'),
      ],
    });
    game.spawnPoints = Array.from({ length: 8 }, (_, i) => [(i - 3.5) * 1.5, 0.1, half + 5.2, 0]);
    // Nobody stays down for longer than ten seconds, but the victim has to.
    game.every(5, () => game.state.case?.npcs[n - 1].stun(10));
  },

  // --- The place ---

  /** The whole board and the hall, a little to the right of the notes. */
  overview(game: Game, p: Player) {
    const { half } = game.state;
    p.camera({ mode: 'top', at: [-2.5, half * 2.2 + 11, half * 1.2 + 12], to: [-2.5, 0, 3.2], fov: 46 });
  },
  spot(game: Game, cell: number, y = 0): Pos {
    const { n } = game.state;
    return [((cell % n) - (n - 1) / 2) * T, y, (rowOf(n, cell) - (n - 1) / 2) * T];
  },
  build(game: Game, k: Case) {
    const { n, half } = game.state;
    const wall = (pos: Point, size: Point) => game.spawn({ pos, size, color: '#3b2418', tag: 'case' });
    for (let c = 0; c < n * n; c++) {
      const [x, , z] = this.spot(game, c);
      game.spawn({ pos: [x, 0, z], size: [T - 0.1, 0.03, T - 0.1], color: k.kinds[k.room[c]].color, tag: 'case' });
      // Low walls between rooms: one just walks over them.
      if (c % n < n - 1 && k.room[c] !== k.room[c + 1]) wall([x + T / 2, 0, z], [0.2, 0.28, T + 0.2]);
      if (c + n < n * n && k.room[c] !== k.room[c + n]) wall([x, 0, z + T / 2], [T + 0.2, 0.28, 0.2]);
    }
    // What one can do here. Each player sees only what makes sense now: see offer().
    const use = (pos: Point, size: number, reach: number, use: string, data: Offer, hold = 0) =>
      game.spawn({ shape: 'none', pos, size: [size, 1, size], reach, use, hold, data, tag: 'use' });
    for (const cell of k.free) use(this.spot(game, cell), T - 0.4, 0.75, 'Put the figure here', { act: 'put', cell });
    for (const { cell, name } of k.things) game.spawn({ model: name, pos: this.spot(game, cell), turn: 180, label: name, tag: 'case' });
    // The name of a room is where no furniture has its own.
    k.kinds.forEach(({ name }, i) => {
      const cells = k.free.filter((c) => k.room[c] === i);
      const cell = best(cells, (c) => -k.things.filter((t) => Math.abs(t.cell - n - c) < 2).length) ?? k.things[i].cell;
      game.spawn({ shape: 'none', pos: V.add(this.spot(game, cell), [0, 0, 0.9]), label: name.toUpperCase(), tag: 'case' });
    });
    for (const c of k.rugs) {
      game.spawn({ pos: this.spot(game, c, 0.03), size: [2.3, 0.02, 1.8], color: '#f3d27a', tag: 'case' });
      game.spawn({ pos: this.spot(game, c, 0.04), size: [2, 0.03, 1.5], color: '#a3243b', pattern: 'carpet', tag: 'case' });
    }
    // The guests wait in the hall, next to the victim.
    const place = (i: number): Pos => [(i - (n - 1) / 2) * ((half * 2) / n), 0.05, half + 2.6];
    const guests = GUESTS.slice(0, n - 1).map(({ name, color, look }, guest) => {
      const pos = place(guest);
      use(pos, 0.8, 1.6, 'Ask ' + name, { act: 'ask', guest });
      use(pos, 0.8, 1.6, 'Take the figure of ' + name, { act: 'take', guest });
      return game.npc({ pos, turn: 180, name, look: { ...look, shirt: color, pants: color, accent: '#c9a227' } });
    });
    const look: Partial<Look> = { shirt: '#ffffff', pants: '#dfe4ea', hat: 'none', hair: 'none', outfit: 'suit', face: 'sleepy', shape: 'round' };
    use(place(n - 1), 1.2, 3, 'Accuse the guest whose figure you carry', { act: 'accuse' }, 1.2);
    const victim = game.npc({ pos: place(n - 1), turn: 180, name: VICTIM, look });
    this.lay(game, victim, place(n - 1));
    for (const npc of guests) npc.frozen = true;
    return [...guests, victim];
  },
  /** The victim lies on the floor in a white ring, and has nothing to say. */
  lay(game: Game, npc: Player, pos: Point) {
    game.clear('victim');
    npc.stun(10);
    npc.nameHidden = true;
    game.spawn({ shape: 'cyl', pos: V.add(pos, [0, 0.03, 0]), size: [2.5, 0.03, 2.5], color: '#f7f1e6', tag: 'victim' });
    game.spawn({ shape: 'none', pos: V.add(pos, [0, 0.1, 1.6]), label: 'Victim: ' + VICTIM, tag: 'victim' });
    for (const k of [-1, 1]) game.spawn({ model: 'flower', pos: V.add(pos, [k * 1.1, 0, 0.7]), color: '#ffffff', solid: false, tag: 'victim' });
  },

  onRound(game) {
    const s = game.state;
    game.clear('case', 'use', 'note', 'figure');
    for (const npc of [...game.npcs]) npc.removeNpc();
    s.solved = [];
    const k = makeCase(s.n, game.settings.clues === 'Tricky');
    s.case = { ...k, npcs: this.build(game, k) };
    for (const p of game.players) p.data = { asked: [], found: [], holds: null, figure: null, done: false, goal: null };
    for (const p of game.players) p.effect('liar', 0);
    this.offer(game);
    game.banner(VICTIM + ' was murdered!', { sub: 'Case ' + game.round + ' of ' + game.rounds + ': one of the guests did it', color: '#ff5d5d', secs: 5 });
    game.sound('thunder');
  },

  // --- Asking, placing, accusing ---

  /** Only for bots: they think as long as a person would, and then have a new idea. */
  rest(p: Player, from: number, to: number) {
    p.effect('think', rand(from, to));
    p.data.goal = p.data.guess = null;
  },
  /** Without evidence nobody believes an accusation: at most two guests may still be missing. */
  proves: (game: Game, p: Player) => p.data.found.length >= game.state.n - 3 && p.data.asked.length === game.state.n - 1,
  /** Who can do what now. */
  offer(game: Game) {
    const can = (p: Player, { act, guest }: Offer) => {
      const { asked, found, holds, done } = p.data;
      // Who has solved it may still carry any figure around, to fool the others.
      if (done) return act === 'take' && holds !== guest;
      if (act === 'ask') return !asked.includes(guest);
      if (act === 'take') return asked.includes(guest) && holds !== guest && (!found.includes(guest) || this.proves(game, p));
      return holds !== null && (act === 'put' ? !found.includes(holds) : this.proves(game, p));
    };
    for (const t of game.find('use')) t.only = game.players.filter((p) => can(p, t.data));
  },
  /** The figure of a guest in the hands of a player, or null for none. */
  carry(game: Game, p: Player, guest: number | null) {
    p.data.figure?.remove();
    p.data.holds = guest;
    p.data.figure = guest === null ? null : game.spawn({ model: 'doll', color: GUESTS[guest].color, solid: false, tag: 'figure' });
    p.data.figure?.attach(p, [0, 0.8, -0.6], { turns: false });
    this.offer(game);
  },
  onUse(game, { player: p, thing }) {
    if (!game.live) return;
    const { act, guest, cell }: Offer = thing.data;
    if ((act === 'accuse' || act === 'put') && p.data.holds === null) return;
    if (act === 'accuse') return this.accuse(game, p, p.data.holds);
    if (act === 'put') return this.place(game, p, p.data.holds, cell);
    if (act === 'take') {
      p.sound('click');
      return this.carry(game, p, guest);
    }
    const { case: k, n } = game.state;
    p.data.asked.push(guest);
    this.offer(game);
    k.npcs[guest].emote('point', 1.5);
    k.npcs[guest].say(pick(['Psst, come closer...', 'Me? Never!', 'I hardly knew him.', 'How dare you!', 'Between you and me...']), 2);
    p.sound('pop');
    p.tip(GUESTS[guest].name + ': "' + words(k.first[guest], guest) + '."');
    if (p.data.asked.length === n - 1) this.rest(p, 8, 18);
  },
  onAction(game, { player, action }) {
    if (game.live && !player.data.done && action === 'ability') this.hint(game, player);
  },
  /** Nobody is ever stuck: a hint places the next guest. */
  hint(game: Game, p: Player) {
    const i = game.state.case.order.find((x) => !p.data.found.includes(x));
    if (i === undefined) return p.tip('All guests are in their places. Who else was in the room with ' + VICTIM + '?');
    if (!p.ready('hint', 2)) return;
    p.gain(-2, 'for a hint');
    this.found(game, p, i);
  },
  place(game: Game, p: Player, i: number, cell: number) {
    this.rest(p, 12, 26);
    if (p.wait('wrong')) return p.tip('Think again for a moment');
    if (game.state.case.at[i] !== cell) {
      p.effect('wrong', 8);
      p.sound('error');
      return p.gain(-2, 'because ' + GUESTS[i].name + ' was not here');
    }
    p.gain(2, 'for placing ' + GUESTS[i].name);
    this.found(game, p, i);
  },
  found(game: Game, p: Player, i: number) {
    const { found } = p.data;
    found.push(i);
    p.data.goal = p.data.guess = null;
    this.carry(game, p, p.data.holds === i ? null : p.data.holds);
    this.show(game, p, i);
    const q = game.state.case.second[i];
    const sub = found.length === game.state.n - 1 ? 'Now: who was alone with ' + VICTIM + '?' : q ? '"' + words(q, i) + '."' : '"That is all I know."';
    p.banner(GUESTS[i].name + ' was here!', { sub, color: GUESTS[i].color, secs: 4 });
    p.sound('ding');
  },
  /** The figure on the board, and lines through its row and column. Only for this player. */
  show(game: Game, p: Player, i: number) {
    if (p.isBot) return;
    const { case: k, half } = game.state;
    const pos = this.spot(game, k.at[i], 0.07);
    const note = { color: GUESTS[i].color, only: p, solid: false, tag: 'note' };
    game.spawn({ ...note, model: 'doll', pos });
    game.spawn({ ...note, pos: [0, 0.07, pos[2]], size: [half * 2, 0.03, 0.16] });
    game.spawn({ ...note, pos: [pos[0], 0.075, 0], size: [0.16, 0.03, half * 2] });
  },
  /** The walls are low enough to jump over. */
  onFall: (game, { player }) => player.revive(),
  onSwap(game, { player }) {
    this.overview(game, player);
    if (!game.live) return;
    for (const i of player.data.found) this.show(game, player, i);
    // It was the last one who still had to find it.
    if (game.state.solved.length && this.all(game)) this.reveal(game);
  },
  /** Whether everybody knows it. Nobody waits for a bot. */
  all(game: Game) {
    const people = game.players.filter((o) => !o.isBot);
    return (people.length ? people : game.players).every((o) => o.data.done);
  },
  accuse(game: Game, p: Player, i: number) {
    const s = game.state;
    if (p.wait('liar')) return p.tip('Nobody listens to you right now. Find more evidence!');
    if (i !== s.case.murderer) {
      p.effect('liar', 30);
      this.rest(p, 5, 10);
      p.sound('error');
      s.case.npcs[i].emote('angry', 2);
      return p.gain(-4, 'because ' + GUESTS[i].name + ' was not alone with ' + VICTIM);
    }
    p.data.done = true;
    this.carry(game, p, null);
    s.solved.push(p);
    p.gain([10, 7, 5][s.solved.length - 1] ?? 3, 'for finding the murderer');
    p.sound('fanfare');
    p.emote('dance', 2);
    p.banner('Case solved!', { sub: 'Now carry a wrong figure around, and fool the others', color: '#ffd23f', secs: 3 });
    if (this.all(game)) return this.reveal(game);
    if (s.solved.length > 1) return;
    game.setTimer(Math.min(game.timeLeft, POLICE));
    game.sound('bell');
    for (const o of game.players)
      if (o !== p) o.banner(p.name + ' knows who it was!', { sub: 'The police are on their way. Hurry up!', color: '#ff5d5d', secs: 3 });
  },
  onTimeUp(game) {
    if (game.live) this.reveal(game);
  },
  reveal(game: Game) {
    const { case: k, solved, n } = game.state;
    const { name, color } = GUESTS[k.murderer];
    game.clear('note', 'use', 'figure');
    k.npcs.forEach((npc, i) => npc.teleport(this.spot(game, k.at[i], 0.05), 180));
    this.lay(game, k.npcs[n - 1], this.spot(game, k.at[n - 1]));
    const murderer = k.npcs[k.murderer];
    murderer.say(pick(['He ate my last biscuit!', 'He never returned my umbrella!', 'He cheated at croquet!']), 7);
    murderer.glow = '#ff5d5d';
    game.fx('ring', murderer, { color: '#ff5d5d', size: 2 });
    game.endRound({ winners: solved, text: 'It was ' + name + '!', sub: 'Alone with ' + VICTIM + ' in the ' + k.kinds[k.room[k.at[n - 1]]].name, color });
  },

  hud(game, p) {
    const { case: k, n } = game.state;
    if (!k) return;
    const { asked, found, done } = p.data;
    const all = found.length === n - 1;
    const knows = (i: number | null) => i === null || found.includes(i);
    // What helps with nobody any more is crossed off.
    const notes = [...asked.map((i) => [k.first[i], i]), ...found.map((i) => [k.second[i], i])]
      .filter(([q]) => q && !(knows(q.who) && knows(q.other)))
      .map(([q, i]) => GUESTS[i].name + ': ' + words(q, i));
    return {
      off: { Q: done && 'Your case is solved' },
      objective: done
        ? 'Case solved! Fool the others with a wrong figure'
        : asked.length < n - 1
          ? 'Ask the guests in the hall where they were'
          : all
            ? 'Who was alone in a room with ' + VICTIM + '? Bring that figure to him'
            : 'Carry the figure of each guest to where they were',
      lines: all ? [VICTIM + ' was in the row and column without a line'] : done ? [] : [...RULES, ...notes],
    };
  },

  /** It thinks as long as a person would, and strolls over the board meanwhile, so nobody learns much from where it stands. */
  bot(game, p) {
    const { case: k, half } = game.state;
    if (!game.live || !k) return;
    const d = p.data;
    const use = (act: Offer['act'], key?: 'guest' | 'cell', value?: number) =>
      p.useThing(
        game.find('use').find((t) => t.data.act === act && (!key || t.data[key] === value)),
        { run: true },
      );
    const ask = k.order.find((i) => !d.asked.includes(i));
    if (ask !== undefined) return use('ask', 'guest', ask);
    if (d.done || p.wait('think')) return p.wander({ around: [0, 0, 0], radius: half - 1 });
    const next = k.order.find((i) => !d.found.includes(i));
    // Now and then it takes the risk before it knows for certain.
    d.guess ??= next === undefined || (this.proves(game, p) && chance(0.3)) ? (next === undefined || chance(0.6) ? k.murderer : pick(k.order)) : -1;
    if (d.guess >= 0) {
      if (p.wait('liar')) return this.rest(p, 5, 10);
      return d.holds === d.guess ? use('accuse') : use('take', 'guest', d.guess);
    }
    if (d.holds !== next) return use('take', 'guest', next);
    if (d.goal === null && chance(0.08)) {
      this.rest(p, 12, 26);
      return this.hint(game, p);
    }
    d.goal ??= chance(0.2) ? pick(k.free) : k.at[next];
    use('put', 'cell', d.goal);
  },
});
