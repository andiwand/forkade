// Scribble Scramble: one draws a secret word on a huge canvas, the others guess. Who guesses it first draws the next one.
const W = 10; // the canvas, in metres
const H = 5.8;
const LOW = 1.4; // its lower edge
const FACE = -6.4; // its front side
/** How far the brush goes for each degree that one looks around. */
const REACH = 0.1;
const PAINTS = ['#2b2838', '#e8453c', '#f7b51e', '#3da35a', '#3a7be0', '#9a6240'];
/** What stands on the shelf below the canvas, so far apart. The brush can go down there. */
const SHELF: { color?: Color; wide?: number; label?: string }[] = [
  ...PAINTS.map((color) => ({ color })),
  { wide: 0.16, label: 'Thin' },
  { wide: 0.36, label: 'Thick' },
  { label: 'Sponge' },
];
const THICK = SHELF.findIndex((t) => t.label === 'Thick');
const APART = 0.95;
const shelfX = (i: number) => (i - (SHELF.length - 1) / 2) * APART;
/** The finished drawings hang on the walls, so much smaller. There are frames for the last ten. */
const SMALL = 0.3;
const FRAMES = 10;
/** Some drawings have a catch. */
const TRICKS = {
  shaky: 'Shaky hand: too much cocoa',
  giant: 'Giant brush: no room for details',
  fading: 'Fading paint: every line is gone after a few seconds',
  mirror: 'Mirror hand: left is right',
};
/** The words to choose from are of one kind, so one has to look closely. */
const KINDS = [
  'cat, snail, fish, spider, elephant, penguin, octopus, giraffe, snake, cow, hedgehog, frog, whale, bee, sheep, crocodile, butterfly, dinosaur',
  'apple, mushroom, ice cream, pizza, banana, sandwich, carrot, cake, sausage, hamburger, cheese, egg',
  'sun, tree, flower, star, rainbow, cactus, balloon, moon, island, volcano, cloud, campfire',
  'house, boat, car, rocket, castle, bicycle, airplane, train, lighthouse, windmill, bridge, parachute',
  'umbrella, ladder, glasses, key, heart, guitar, crown, toothbrush, bed, sock, spoon, chair, telephone, treasure chest',
  'snowman, dragon, robot, ghost, unicorn, pirate, monster, wizard, mermaid, clown',
].map((list) => list.split(', '));

interface Stroke {
  id: number;
  points: Spot[];
  /** null is the sponge. */
  color: Color | null;
  wide: number;
}
/** What bots can draw, on a sheet of 100 x 58 where y goes up. Each line is its paint and its corners, 'paint x y x y ...', or
 *  a part of an oval, 'o paint x y rx ry from to'. */
const DOODLES = {
  sun: 'o 2 50 29 11 | 2 65 29 74 29 | 2 61 40 67 46 | 2 50 44 50 53 | 2 39 40 33 46 | 2 35 29 26 29 | 2 39 18 33 12 | 2 50 14 50 5 | 2 61 18 67 12',
  house: '0 30 6 30 32 70 32 70 6 30 6 | 1 26 32 50 53 74 32 | 5 45 6 45 20 55 20 55 6 | 4 34 20 34 27 41 27 41 20 34 20',
  tree: '5 46 5 46 26 | 5 54 5 54 26 | o 3 50 38 19 14 | o 1 43 38 2 | o 1 57 42 2',
  flower: '3 50 4 50 30 | o 2 50 37 5 | o 1 60 37 5 | o 1 53 46.5 5 | o 1 42 43 5 | o 1 42 31 5 | o 1 53 27.5 5 | 3 50 12 62 20 50 16',
  fish: 'o 4 45 29 20 12 | 4 64 29 80 41 80 17 64 29 | o 0 33 32 1.8 | 0 28 24 35 23',
  snail: '5 20 10 80 10 | o 5 55 25 16 | o 5 55 25 9 | 5 38 12 28 30 20 26 20 10 | 0 28 30 32 40 | 0 22 28 20 39',
  cat: 'o 0 50 27 18 16 | 0 35 37 34 53 45 43 | 0 65 37 66 53 55 43 | o 3 43 31 2 | o 3 57 31 2 | 0 25 26 42 23 | 0 58 23 75 26 | 1 45 20 50 23 55 20',
  snowman:
    'o 4 50 16 14 13 | o 4 50 38 10 9 | 2 50 38 60 36 | o 0 46 41 1.3 | o 0 54 41 1.3 | 0 38 47 62 47 | 0 43 47 43 56 57 56 57 47 | 5 36 20 20 32 | 5 64 20 80 32',
  boat: '5 25 20 33 8 67 8 75 20 25 20 | 0 50 20 50 52 | 1 50 51 72 25 50 25 | 4 10 6 20 9 30 5 42 9 54 5 66 9 78 5 90 9',
  car: '1 18 14 18 26 33 28 41 42 62 42 70 28 84 25 84 14 18 14 | o 0 33 13 7 | o 0 69 13 7 | 4 38 28 43 38 51 38 51 28 38 28',
  'ice cream': '5 38 30 50 4 62 30 38 30 | o 1 50 31 13 13 0 180 | o 2 50 46 8 7 | 5 42 22 56 16',
  heart: '1 50 6 28 28 25 40 33 50 44 48 50 38 56 48 67 50 75 40 72 28 50 6',
  star: '2 50 54 57 36 76 35 61 23 67 5 50 16 33 5 39 23 24 35 43 36 50 54',
  balloon: 'o 1 50 38 13 16 | 1 50 22 46 18 54 18 50 22 | 0 50 18 46 13 53 8 48 2',
  umbrella: 'o 4 50 28 28 23 0 180 | 4 22 28 78 28 | 5 50 51 50 9 54 5 59 9',
  apple: '1 50 40 40 45 29 38 29 22 40 8 50 11 60 8 71 22 71 38 60 45 50 40 | 5 50 40 52 52 | 3 52 48 64 55 66 49 52 48',
  mushroom: 'o 1 50 28 26 22 0 180 | 1 24 28 76 28 | 5 43 28 41 6 59 6 57 28 | o 1 40 38 4 | o 1 59 40 5',
  rainbow: 'o 1 50 10 40 42 0 180 | o 2 50 10 34 36 180 0 | o 3 50 10 28 30 0 180 | o 4 50 10 22 24 180 0',
  ladder: '5 40 4 40 55 | 5 60 4 60 55 | 5 40 12 60 12 | 5 40 22 60 22 | 5 40 32 60 32 | 5 40 42 60 42',
  glasses: 'o 0 34 28 13 12 | o 0 66 28 13 12 | 0 47 30 53 30 | 0 21 30 10 38 | 0 79 30 90 38',
  spider:
    'o 0 50 25 10 | 0 50 35 50 57 | 0 40 28 28 40 20 28 | 0 40 24 28 31 20 17 | 0 40 20 28 22 20 6 | 0 60 28 72 40 80 28 | 0 60 24 72 31 80 17 | 0 60 20 72 22 80 6 | o 1 46 27 1.5 | o 1 54 27 1.5',
  rocket: '0 41 14 41 38 50 55 59 38 59 14 41 14 | o 4 50 33 4 | 1 41 24 31 12 41 15 | 1 59 24 69 12 59 15 | 2 44 13 47 3 50 9 53 3 56 13',
  key: 'o 2 28 30 11 | 2 39 30 80 30 80 20 | 2 70 30 70 21 | o 2 28 30 4',
  cactus: '3 44 5 44 46 50 53 56 46 56 5 | 3 44 20 29 22 29 37 | 3 56 26 71 28 71 43 | 5 25 5 75 5 | o 1 50 54 2.5',
};
/** The paint and the corners of each line. */
const linesOf = (word: string): [number, Spot[]][] =>
  DOODLES[word].split(' | ').map((line: string) => {
    const [paint, ...c] = line.replace('o ', '').split(' ').map(Number);
    if (!line.startsWith('o')) return [paint, Array.from({ length: c.length / 2 }, (_, i) => [c[i * 2], c[i * 2 + 1]])];
    const [x, y, rx, ry = rx, from = 0, to = 360] = c;
    const n = Math.round(Math.abs(to - from) / 15);
    const angle = (i: number) => ((from + ((to - from) * i) / n) * Math.PI) / 180;
    return [paint, Array.from({ length: n + 1 }, (_, i) => [x + Math.cos(angle(i)) * rx, y + Math.sin(angle(i)) * ry])];
  });

defineGame({
  name: 'Scribble Scramble',
  author: 'Salista',
  about:
    'One of you draws a secret word on a giant canvas, and the others race to guess it. Run to the right word on the floor: the first one there scores and draws next. An early guess is worth more, but a wrong one costs a point and lands paint in your face. And some brushes have a mind of their own.',
  story: `
    You are in a gallery with one giant canvas. One of you draws a secret word on it, the others guess what it is.
    Aim: most points after all drawings, as a good artist and as a quick guesser.

    1. The artist alone sees the word, and draws with a few paints, a thin and a thick brush and a sponge.
    2. The words to choose from lie on the floor in front of the canvas. They are all of one kind, so one has to look closely.
    3. Whoever thinks to know it runs to the word and says it. The first right one scores, and the artist gets a part of that.
    4. The earlier, the more it is worth, for both. So the artist wants to be quick, too.
    5. A wrong word costs a point, and paint in the face: one has to wait a moment, and can't take that word again.
    6. Who was right draws next, or everybody in turn if the host wants that. After the first drawings some brushes have a catch:
       a shaky hand, a giant brush, paint that fades, or left and right the wrong way around.

    Tense: guess now, or wait for one more line while the others run already?
    The end: if the time runs out, nobody gets anything for that drawing. The last one counts double. Then the latest drawings hang
    together in an exhibition, with a look at them before the match ends. Nobody is ever out.
    Never: a guess before there is anything to see. A match in which somebody never draws. The same word twice in a match.
  `,
  realm: 'gallery',
  costume: 'own',
  rating: 'everyone',
  players: { min: 2, max: 8, fill: 5 },
  duration: 0,
  settings: {
    drawings: { type: 'number', label: 'Drawings (everybody gets at least one)', default: 10, min: 4, max: 24, step: 1 },
    seconds: { type: 'number', label: 'Seconds for a drawing', default: 45, min: 20, max: 120, step: 5 },
    choices: { type: 'number', label: 'Words to choose from', default: 6, min: 4, max: 9, step: 1 },
    next: { type: 'choice', label: 'Who draws next', default: 'the winner', options: ['the winner', 'in turn'] },
    tricks: { type: 'boolean', label: 'Silly brushes', default: true },
  },
  controls: [
    { key: 'Click', label: 'Draw while you hold it, or take what is under the brush' },
    { key: 'E', label: 'Guess the word where you stand' },
    { key: 'Q', label: 'Undo your last line' },
  ],
  devices: { gamepad: 'ok', phone: 'ok' },
  tags: ['prototype', 'party', 'drawing', 'guessing'],

  setup(game) {
    game.room({ at: [0, 0, 3], size: [25, 24], height: 9.5, color: ['#7fb8b4', '#f0c9a0', '#f0c9a0', '#f0c9a0'], floor: '#c99a6b', floorPattern: 'planks' });
    // The canvas in its frame, with paint below it.
    const mid = LOW + H / 2;
    const canvas = game.spawn({ pos: [0, LOW, FACE - 0.1], turn: 180, size: [W, H, 0.2], color: '#fffdf6' });
    for (const k of [-1, 1]) {
      game.spawn({ pos: [k * (W / 2 + 0.2), LOW - 0.4, FACE - 0.08], size: [0.4, H + 0.8, 0.4], color: '#b5733d' });
      game.spawn({ pos: [0, mid + k * (H / 2 + 0.2) - 0.2, FACE - 0.08], size: [W, 0.4, 0.4], color: '#b5733d' });
      game.spawn({ pos: [k * 3.6, 0, FACE - 0.3], size: [0.35, LOW, 0.35], color: '#8a5230' });
      game.spawn({ model: 'plant', pos: [k * 7.4, 0, -7], size: [1.4, 2.4, 1.4] });
      game.spawn({ model: 'statue', pos: [k * 10.4, 0, -5.5], turn: 180 - k * 30 });
      game.spawn({ model: 'sofa', pos: [k * 8.5, 0.8, 13.4], color: '#4f8f9a' });
    }
    game.models({
      brush: [
        [0.4, 1, 0.4],
        PART.cyl([0, 0.7, 0], [0.12, 0.7, 0.12], '#c98a5a'),
        PART.cyl([0, 0.36, 0], [0.2, 0.14, 0.2], '#cfd4dc'),
        PART.cone([0, 0.15, 0], [0.22, 0.3, 0.22], 'A', { turn: [180, 0, 0] }),
      ],
    });
    game.block([0, LOW - 1.25, FACE + 0.2], [SHELF.length * APART, 0.12, 0.8], '#8a5230');
    SHELF.forEach(({ color, wide, label }, i) => {
      const pos = [shelfX(i), LOW - 1.13, FACE + 0.2];
      if (color) game.spawn({ model: 'paintbucket', pos, size: [0.7, 0.6, 0.7], color, solid: false });
      else if (wide) game.spawn({ model: 'brush', pos, size: [0.3 + wide, 0.75, 0.3 + wide], color: '#2b2838', solid: false });
      else game.spawn({ pos, size: [0.7, 0.35, 0.5], color: '#ffd76b', pattern: 'dots' });
      // Only the artist needs the labels.
      if (label) game.spawn({ shape: 'none', pos, size: [0.5, 0.75, 0.5], label, tag: 'shelf', only: [] });
    });
    // The round carpet of the artist. The others stay behind a fence, and on steps, so that everybody sees something.
    game.spawn({ shape: 'cyl', pos: [0, 0, 0], size: [2.4, 0.04, 2.4], color: '#e8453c', pattern: 'carpet' });
    game.fence([-12, 0, 1.8], [12, 0, 1.8], { color: '#fff3e0' });
    game.spawn({ shape: 'none', pos: [0, 0, 1.8], size: [25, 7, 0.3], solid: true });
    game.block([0, 0, 9], [24.4, 0.4, 3], '#e39a86', { pattern: 'carpet' });
    game.block([0, 0, 12.6], [24.4, 0.8, 4.2], '#cf7f73', { pattern: 'carpet' });
    game.spawnPoints = Array.from({ length: 8 }, (_, i) => [((i % 4) - 1.5) * 2.4, 0.5, 8.4 + Math.floor(i / 4) * 1.4, 0]);

    const brush = game.spawn({ shape: 'sphere', pos: [0, mid, FACE], size: [0.3, 0.3, 0.3], mat: 'glow', hidden: true });
    game.state = {
      brush,
      sheet: game.sheet(canvas),
      frames: Array.from({ length: FRAMES }, (_, i) => this.frame(game, i)),
      n: 0,
      total: Math.max(game.settings.drawings, Math.ceil(game.players.length * 1.5)),
      drawing: false,
      artist: null,
      winner: null,
      used: [],
      lines: [],
    };
    for (const p of game.players) p.data = { drew: 0, goal: null, at: 0 };
  },
  /** A small canvas on one of the side walls, for a drawing that is done. */
  frame(game: Game, i: number) {
    const k = i % 2 ? 1 : -1;
    const pos: Pos = [k * 12.2, 2.4, -3.4 + Math.floor(i / 2) * 3.7];
    const [w, h] = [W * SMALL, H * SMALL];
    const thing = game.spawn({ pos, turn: k * 90, size: [w, h, 0.1], color: '#fffdf6' });
    game.spawn({ on: thing, pos: V.from(pos, k * 90, [0, -0.12, 0.08]), turn: k * 90, size: [w + 0.24, h + 0.24, 0.1], color: '#b5733d' });
    const by = game.spawn({ on: thing, shape: 'none', pos: V.add(pos, [0, -0.9, 0]), size: [0.2, 0.2, 0.2] });
    return { thing, by, sheet: game.sheet(thing) };
  },
  start(game) {
    this.next(game);
  },

  // --- One drawing after the other ---

  /** Whoever has guessed it, but everybody gets a turn before the end. */
  choose(game: Game): Player {
    const s = game.state;
    const others = game.players.filter((p) => p !== s.artist);
    const people = others.filter((p) => !p.isBot);
    if (!s.n) return pick(people.length ? people : others);
    const fresh = others.filter((p) => !p.data.drew);
    const due = fresh.length >= s.total - s.n ? fresh : others;
    if (game.settings.next === 'the winner' && due.includes(s.winner)) return s.winner;
    return best(shuffle(due), (p) => -p.data.drew);
  },
  next(game: Game) {
    const s = game.state;
    if (s.n >= s.total) return this.show(game);
    const { seconds, choices, tricks } = game.settings;
    const artist = this.choose(game);
    s.n++;
    s.last = s.n === s.total;
    game.clear('word');
    s.sheet.clear();
    s.lines = [];
    const all = artist.isBot ? Object.keys(DOODLES) : KINDS.flat();
    const left = all.filter((w) => !s.used.includes(w));
    const word: string = pick(left.length ? left : all);
    s.used.push(word);
    const others = KINDS.find((kind) => kind.includes(word)).filter((w) => w !== word);
    this.lay(game, shuffle([word, ...shuffle(others).slice(0, choices - 1)]));
    s.trick = tricks && s.n > 2 && chance(0.45) ? pick(Object.keys(TRICKS)) : null;
    Object.assign(s, {
      artist,
      word,
      drawing: true,
      winner: null,
      line: null,
      ink: 0,
      look: null,
      at: [0, H / 2],
      path: null,
      beat: 5,
      until: game.time + seconds,
    });
    for (const p of game.players) Object.assign(p.data, { goal: null, at: game.time + seconds * rand(0.25, 0.9) });
    artist.data.drew++;
    this.take(
      game,
      SHELF.findIndex((t) => t.wide),
    );
    this.take(game, 0);
    for (const t of game.find('word')) if (t.use) t.only = game.players.filter((p) => p !== artist);
    this.toCanvas(game);
    game.sound('bell');
    const sub = TRICKS[s.trick] ?? 'What will it be?';
    game.banner(s.last ? 'The last one: double points' : artist.name + ' draws', { sub, color: '#ffd23f', secs: 2 });
    artist.banner('Draw: ' + word, { sub, color: '#ffd23f', secs: 2.5 });
  },
  /** The words to choose from lie on the floor, in two rows, so that no label hides another one. */
  lay(game: Game, words: string[]) {
    words.forEach((word, i) => {
      const pos: Pos = [(i - (words.length - 1) / 2) * 1.9, 0, i % 2 ? 6.6 : 4];
      const color = PAINTS[1 + (i % 5)];
      const pad = game.spawn({ shape: 'cyl', pos, size: [2, 0.05, 2], color, tag: 'word' });
      game.spawn({ on: pad, shape: 'none', pos: V.add(pos, [0, 0.8, 0]), label: word.toUpperCase(), tag: 'word' });
      game.spawn({ on: pad, shape: 'none', pos, size: [1.4, 1, 1.4], use: 'Guess: ' + word, reach: 0.9, tag: 'word', data: { word } });
    });
  },
  toCanvas(game: Game) {
    const { artist, brush } = game.state;
    artist.teleport([0, 0.05, 0], 0);
    Object.assign(artist, { speed: 0, jump: 0, ghost: true, paint: null });
    artist.camera({ at: [0, LOW + H / 2 - 0.6, 3], to: [0, LOW + H / 2 - 0.6, FACE], fov: 55 });
    brush.hidden = false;
    for (const t of game.find('shelf')) t.only = [artist];
  },
  /** What a right guess is worth now. The artist gets half of it, so both want a quick drawing. */
  worth(game: Game): number {
    const { until, last } = game.state;
    return clamp(Math.ceil(((until - game.time) / game.settings.seconds) * 3), 1, 3) * (last ? 2 : 1);
  },
  finish(game: Game, winner: Player | null) {
    const s = game.state;
    const { artist } = s;
    this.lift(game);
    this.hang(game);
    Object.assign(s, { drawing: false, winner });
    game.clear('word');
    s.brush.hidden = true;
    Object.assign(artist, { speed: 1, jump: 1, ghost: false });
    artist.camera(null);
    artist.teleport([rand(-4, 4), 0.5, 9], 0);
    if (winner) {
      const points = this.worth(game);
      winner.gain(points, 'for the right word');
      artist.gain(Math.ceil(points / 2), 'for a good drawing');
      winner.emote('dance', 2.5);
      artist.emote('bow', 2);
      game.fx('confetti', winner, { sound: 'fanfare' });
    } else {
      game.sound('lose');
      artist.emote('cry', 2);
    }
    game.banner('It was: ' + s.word, { sub: winner ? winner.name + ' got it!' : 'Nobody saw that', color: winner ? '#9be37a' : '#ff9a8a', secs: 3 });
    game.after(3.6, () => this.next(game));
  },

  /** Hangs the drawing on the wall. */
  hang(game: Game) {
    const { frames, lines, word, artist, n } = game.state;
    const { thing, by, sheet } = frames[(n - 1) % FRAMES];
    sheet.clear();
    for (const { points, color, wide } of lines)
      sheet.line(
        points.map(([x, y]) => [x * SMALL, y * SMALL]),
        { color, wide: wide * SMALL },
      );
    thing.label = word;
    by.label = artist.name;
  },
  /** At the end the last drawings come together, and everybody looks at them. */
  show(game: Game) {
    const { frames, n, sheet } = game.state;
    game.state.over = true;
    game.clear('shelf');
    sheet.clear();
    frames.slice(0, n).forEach(({ thing }, i) => thing.moveTo([((i % 5) - 2) * 3.5, i < 5 ? 5.3 : 2.4, FACE + 1], 1.5, 180));
    for (const p of game.players) p.camera({ at: [0, 5, 8.6], to: [0, 4.9, FACE], fov: 58 });
    game.banner('The exhibition', { color: '#ffd23f', secs: 2 });
    game.sound('fanfare');
    game.after(9, () => game.end({ reason: 'The gallery is full' }));
  },

  // --- Paint: x from the middle of the canvas, y from its lower edge ---

  spot: ([x, y]: Point): Pos => [x, LOW + y, FACE + 0.05],
  /** The brush goes to a place, and paints on its way when it is down. */
  stroke(game: Game, [x, y]: Spot, down: boolean, dt: number) {
    const s = game.state;
    const shake = s.trick === 'shaky' ? 0.14 : 0;
    const at: Spot = [clamp(x + Math.sin(game.time * 17) * shake, -W / 2, W / 2), clamp(y + Math.sin(game.time * 23) * shake, 0, H)];
    s.brush.moveTo(V.add(this.spot(at), [0, -0.15, 0.1]), dt * 2);
    if (!down) return this.lift(game);
    if (!s.line) {
      const color = s.sponge ? null : s.paint;
      const wide = s.sponge || s.trick === 'giant' ? 0.75 : s.wide;
      s.line = { id: s.sheet.line(at, { color, wide }), points: [at], color, wide } satisfies Stroke;
      s.lines.push(s.line);
      return game.sound('squish', this.spot(at), { volume: 0.25 });
    }
    const { id, points, color } = s.line;
    const last = points.at(-1);
    const far = Math.hypot(at[0] - last[0], at[1] - last[1]);
    if (far < 0.05) return;
    points.push(at);
    s.sheet.more(id, at);
    if (color) s.ink += far;
  },
  /** The line is done. */
  lift(game: Game) {
    const s = game.state;
    if (s.line && s.trick === 'fading') {
      const { id } = s.line;
      const { n } = s;
      game.after(7, () => s.n === n && s.sheet.remove(id));
    }
    s.line = null;
  },
  /** Takes a paint, a brush or the sponge from the shelf. */
  take(game: Game, i: number) {
    const s = game.state;
    const { color, wide } = SHELF[i];
    this.lift(game);
    s.sponge = !color && !wide;
    s.paint = color ?? s.paint;
    s.wide = wide ?? s.wide;
    s.brush.color = s.sponge ? '#ffd76b' : s.paint;
  },

  tick(game, dt) {
    const s = game.state;
    if (!s.drawing) return;
    const left = s.until - game.time;
    if (left <= 0) return this.finish(game, null);
    if (left < s.beat) {
      s.beat = Math.ceil(left) - 1;
      game.sound('tick');
    }
    if (s.artist.isBot) this.doodle(game, dt);
    else this.byHand(game, dt);
  },
  /** The whole canvas stands still in view, and looking around moves the brush. So does walking, which is steadier with a stick or a thumb. */
  byHand(game: Game, dt: number) {
    const s = game.state;
    const { turn, pitch, input }: Player = s.artist;
    const was = s.look ?? { turn, pitch };
    s.look = { turn, pitch };
    // The input is turned with the view, but the canvas is not.
    const walk = V.from([0, 0, 0], -turn, [input.x, 0, input.z]);
    const right = V.bend(turn, was.turn) * REACH + walk[0] * 3.5 * dt;
    const x = clamp(s.at[0] + right * (s.trick === 'mirror' ? -1 : 1), -W / 2, W / 2);
    const y = clamp(s.at[1] + (pitch - was.pitch) * REACH - walk[2] * 3.5 * dt, s.line ? 0 : -0.8, H);
    s.at = [x, y];
    if (y >= 0) return this.stroke(game, s.at, input.primary, dt);
    // Below the canvas is the shelf.
    s.brush.moveTo(V.add(this.spot(s.at), [0, 0, 0.6]), dt * 2);
    const i = SHELF.findIndex((_, i) => Math.abs(x - shelfX(i)) < APART / 2);
    if (!input.primary || i < 0 || !s.artist.ready('take', 0.3)) return;
    this.take(game, i);
    s.artist.sound('pop');
  },
  /** A bot follows the lines that it knows: path has the next places, and whether it paints on the way there. */
  doodle(game: Game, dt: number) {
    const s = game.state;
    const mirror = s.trick === 'mirror' ? -1 : 1;
    if (!s.path && chance(0.3)) this.take(game, THICK);
    s.path ??= linesOf(s.word).flatMap(([paint, corners]) => corners.map(([x, y], i) => ({ paint, down: i > 0, to: [(x / 10 - W / 2) * mirror, y / 10] })));
    const next = s.path[0];
    if (!next) return this.lift(game);
    if (!next.down && s.line) {
      this.lift(game);
      s.rest = game.time + 0.45;
    }
    if (game.time < s.rest) return;
    const far = Math.hypot(next.to[0] - s.at[0], next.to[1] - s.at[1]);
    const step = (next.down ? 3 : 9) * dt;
    const there = far <= step;
    s.at = there ? next.to : V.lerp([...s.at, 0], [...next.to, 0], step / far).slice(0, 2);
    if (there && !next.down) this.take(game, next.paint);
    this.stroke(game, s.at, next.down || there, dt);
    if (there) s.path.shift();
  },

  // --- Guessing ---

  onAction(game, { player: p, action }) {
    const s = game.state;
    if (!s.drawing || p !== s.artist || action !== 'ability') return;
    this.lift(game);
    const line: Stroke = s.lines.pop();
    if (line) s.sheet.remove(line.id);
    p.sound('whoosh');
  },
  onUse(game, { player: p, thing }) {
    const s = game.state;
    if (!s.drawing) return;
    if (s.ink < 1.5) return p.tip('Wait for the first line!');
    if (p.wait('wrong')) return p.sound('error');
    const { word } = thing.data;
    const right = word === s.word;
    p.say(word + (right ? '!' : '?'), 2.5);
    if (right) return this.finish(game, p);
    // This one is no choice any more.
    thing.only = [thing.only].flat().filter((o) => o !== p);
    game.spawn({ shape: 'ring', pos: V.add(thing.pos, [0, 0.06, 0]), size: [2.2, 0.08, 2.2], color: '#2b2838', only: p, tag: 'word' });
    p.gain(s.last ? -2 : -1, 'for a wrong word');
    p.effect('wrong', 5);
    Object.assign(p.data, { goal: null, at: game.time + rand(6, 14) });
    const color = pick(PAINTS.slice(1));
    p.paint = { head: color };
    game.fx('paint', V.add(p.pos, [0, 1.3, 0]), { color, sound: 'squish' });
    game.after(5, () => (p.paint = null));
  },
  /** Somebody takes over from a bot, or the other way around. */
  onSwap(game, { player }) {
    const s = game.state;
    if (!s.drawing || player !== s.artist) return;
    // A bot can't go on with a word that it has never drawn.
    if (player.isBot && !DOODLES[s.word]) return this.finish(game, null);
    this.lift(game);
    s.path = s.look = null;
    this.toCanvas(game);
  },

  hud(game, p) {
    const s = game.state;
    if (!s.artist) return { objective: 'Guess the drawing first, and you draw next' };
    if (s.over) return { objective: 'Look what you have drawn!', crosshair: false };
    const lines = ['Drawing ' + s.n + ' of ' + s.total];
    if (!s.drawing) return { objective: 'It was: ' + s.word, lines, crosshair: false };
    const worth = this.worth(game);
    const common = {
      lines,
      crosshair: false,
      bars: [{ label: worth + (worth > 1 ? ' points' : ' point'), value: s.until - game.time, max: game.settings.seconds, color: '#ffd23f' }],
    };
    if (p === s.artist)
      return {
        ...common,
        off: { Q: !s.lines.length && 'There is no line yet' },
        objective: 'Draw: ' + s.word.toUpperCase() + ' (no letters!)',
      };
    const wait = Math.ceil(p.wait('wrong'));
    return {
      ...common,
      off: { Click: 'You guess now, and somebody else draws', Q: 'You guess now, and somebody else draws' },
      objective: wait ? 'Wrong! Wipe your face: ' + wait : 'What does ' + s.artist.name + ' draw?',
    };
  },

  bot(game, p) {
    const s = game.state;
    if (s.drawing && p === s.artist) return p.lookAt(this.spot(s.at));
    if (s.drawing && game.time > p.data.at && !p.wait('wrong') && s.ink > 6) {
      // They can't really see it, but the more there is, the better they guess.
      const open = game.find('word').filter((t) => t.use && [t.only].flat().includes(p));
      const right = open.length === 1 || chance(0.35 + Math.min(0.4, s.ink / 80));
      p.data.goal ??= pick(open.filter((t) => (t.data.word === s.word) === right));
      return p.useThing(p.data.goal, { run: true });
    }
    if (p.ready('stroll', 4)) p.wander({ around: [0, 0, 7], radius: 4 });
    else if (p.arrived) p.lookAt([0, 4, FACE]);
  },
});
