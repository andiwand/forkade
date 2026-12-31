// Pool Party: buy, plant, defuse. Two teams around a pool, one bomb, and grenades that quack.
const [HALF_X, HALF_Z] = [22, 15];
const GATE = 16; // behind this line the teams wait and shop
const [POOL_X, POOL_Z] = [8, 5];
const FUSE = 25;
const RICH = 8000;
const BOUNTY = 300;
const [CREAM, RED, GOLD, INK] = ['#fff8ea', '#ff4d4d', '#ffd23f', '#33304a'];
const [CORAL, TEAL, WOOD] = ['#ff9f6b', '#5cc7b2', '#e0a35c'];
const { ball, box, cyl, cone } = PART;

type Item = { name: string; what: string; price: number; gun?: Weapon; model?: ModelName };
const gun = (model: ModelName, more: Partial<Weapon>): Weapon => ({ kind: 'gun', model, range: 70, push: 1, ...more });
const PISTOL = gun('pistol', { damage: 22, cooldown: 0.27, spread: 1, ammo: 12, reload: 1.2 });
const GUNS = [
  gun('shotgun', { damage: 14, pellets: 8, spread: 4.5, cooldown: 0.8, ammo: 6, reload: 1.8, range: 28, push: 4 }),
  gun('paintgun', { damage: 14, spread: 2.4, cooldown: 0.09, ammo: 32, reload: 1.7, auto: true, range: 45 }),
  gun('rifle', { damage: 23, spread: 1.1, cooldown: 0.13, ammo: 30, reload: 2, auto: true }),
  gun('sniperrifle', { damage: 115, spread: 0.1, cooldown: 1.5, ammo: 5, reload: 2.6, range: 100, push: 5 }),
];
/** In the order in which it stands on the shelves. */
const SHOP: Item[] = [
  { name: 'Duck grenade', what: 'quacks, then explodes', price: 300, model: 'duck' },
  { name: 'Shotgun', what: 'strong close up', price: 1100, gun: GUNS[0] },
  { name: 'Sprayer', what: 'fast, not exact', price: 1400, gun: GUNS[1] },
  { name: 'Rifle', what: 'good at any distance', price: 2600, gun: GUNS[2] },
  { name: 'Sniper', what: 'slow, one hit, zoom', price: 3600, gun: GUNS[3] },
  { name: 'Vest', what: '50 more health', price: 600, model: 'vest' },
];
const SHELVES = [-13.25, -6.1, -3.4, 3.4, 6.1, 13.25];
const [DUCK, SNIPER, VEST] = [0, 4, 5];
const DUCKS = 2;
/** What stands on both sides of the pool: model, x, z and more. Without a colour it has that of the side. */
const COVER: [ModelName, number, number, ThingOptions?][] = [
  ['cabin', -10.5, 6.8],
  ['cabin', 3.4, 12.6],
  ['crate', 13.6, 12.8, { size: [1.4, 1.3, 1.4], color: WOOD }],
  ['crate', 13.2, 6.6, { size: [1.3, 1.2, 1.3], color: WOOD }],
  ['barrel', 7.4, 11.4],
  ['lounger', -13.4, 12.8, { color: GOLD }],
  ['lounger', -7.6, 12.8, { color: GOLD }],
  ['sunshade', -12.2, 13.4],
  ['sunshade', -6.4, 13.4],
  ['bar', -3.5, 10],
  ['crate', 5.2, 7.4, { size: [2.6, 1.2, 0.9], color: WOOD }],
  ['slide', 0, 6.7],
];
type Site = { name: string; at: Pos; spot: Thing };

defineGame({
  name: 'Pool Party',
  author: 'Trigg',
  about:
    'Two teams, one pool, one bomb. Buy your gear before the gates open. The attackers plant the bomb at A or B, the defenders stop them or defuse it. Who is out waits for the next round, and beware of ducks that quack.',
  story: `
    You are in one of two teams at a swimming pool, and it is about one bomb.
    Aim: win enough rounds before the other team does. The attackers plant the bomb at one of two sites, the defenders prevent it.

    1. The gates are closed, and everybody buys: a better gun, a vest, duck grenades. What one can afford depends on the rounds before.
    2. The gates open. One attacker carries the bomb. If they fall, it lies there, and another attacker can pick it up.
    3. Planting takes a moment. Then the bomb beeps faster and faster, and now the defenders have to come and defuse it.
    4. Money for the next round: for each knock-out, for planting, and at the end of the round. The losers get more, so they can come back.
    5. After every second round the teams change sides.

    Tense: spend everything now, or save for a better gun? Which site do they go for, and who watches the other one?
    The end: the attackers win when the bomb goes off, or no defender is left. The defenders win when it is defused, when the time to
    plant is up, or when no attacker is left and nothing is planted. Who falls is out for the rest of the round, and loses the gear.
    A bought gun stays on the floor for anybody. Who survives keeps everything.
    Small teams need more rounds, and who is in the smaller team has more health.
    Never: shots or ducks that hurt the own team, or anybody before the gates open. A duck that explodes without a quack before.
  `,
  realm: 'plaza',
  costume: 'own',
  camera: 'first',
  rating: '12',
  music: { style: 'sunny', energy: 0.4 },
  players: { min: 2, max: 8, fill: 8 },
  teams: [
    { name: 'Flamingos', color: '#ff5d9e' },
    { name: 'Sharks', color: '#2f9bff' },
  ],
  use: [bounds({ size: [HALF_X * 2, HALF_Z * 2] }), rounds({ wins: 4, points: 3, pause: 4.5, banner: false }), credit()],
  settings: {
    buy: { type: 'number', label: 'Seconds to buy', default: 12, min: 6, max: 30, step: 1 },
    secs: { type: 'number', label: 'Seconds to plant the bomb', default: 75, min: 40, max: 150, step: 5 },
    money: { type: 'number', label: 'Money at the start', default: 900, min: 0, max: RICH, step: 100 },
  },
  controls: [
    { key: 'Click', label: 'Fire' },
    { key: 'Right click', label: 'Zoom with the sniper' },
    { key: 'E', label: 'Buy, or take a gun from the floor' },
    { key: 'Hold E', label: 'Plant or defuse the bomb' },
    { key: 'Q', label: 'Throw a duck grenade' },
    { key: 'R', label: 'Reload' },
  ],
  tags: ['prototype', 'shooter', 'teams', 'tactics'],

  // --- The place ---
  setup(game) {
    this.level(game);
    // A duel is over fast, so it takes more of them.
    game.rounds += Math.max(0, 3 - Math.min(game.team(0).length, game.team(1).length));
    game.state = { phase: 'over', gates: [], sites: [], stands: [], bomb: null, defuse: null, carrier: null, goal: 0, beep: 0 };
    game.world({
      ground: { on: false },
      water: { on: true, color: '#35c4e8', level: -0.25, waves: 0.05 },
      sky: { top: '#3fa9e8', bottom: '#ffe6bd', clouds: true },
      fog: { color: '#d9f0f5', near: 60, far: 160 },
      move: { speed: 4.2, sprint: 6 },
    });
    this.models(game);
    this.pool(game);
    this.cover(game);
    for (const k of [-1, 1]) this.room(game, k);
    for (const p of game.players) {
      p.data = { money: game.settings.money, gun: -1, vest: false, ducks: 0, zoom: false, wish: [], skill: rand(0.8, 1.25) };
      this.onDress(game, { player: p });
    }
  },
  /** As many on both sides, also when most people want to be in the same team. Bots move over first. */
  level(game: Game) {
    for (;;) {
      const [few, many] = [0, 1].sort((a, b) => game.team(a).length - game.team(b).length);
      const list = game.team(many!);
      if (list.length - game.team(few!).length < 2) return;
      (list.findLast((p) => p.isBot) ?? list.at(-1)!).team = few!;
    }
  },
  onDress(game, { player: p }) {
    p.look = { ...p.look, shirt: game.teams[p.team]!.color, accent: '#ffffff', hat: p.team ? 'goggles' : 'flower', outfit: 'stripes' };
  },
  models(game: Game) {
    const both = { both: true };
    const leg = (z: number) => box([0.36, 0.15, z], [0.08, 0.3, 0.08], '#ffffff', both);
    const table = {
      palm: [
        [4, 6.4, 4],
        ...[0, 1, 2, 3, 4].map((i) => cyl([i * i * 0.04, 0.55 + i * 1.05, 0], [0.42 - i * 0.03, 1.15, 0.42 - i * 0.03], i % 2 ? '#b98a5a' : '#a67a4d')),
        ...[0, 60, 120, 180, 240, 300].map((a) =>
          ball(V.go([0.6, 5.55, 0], a - 90, 1.1), [2.3, 0.2, 0.75], a % 120 ? '#3fae62' : '#58c472', { turn: [0, a, -16] }),
        ),
      ],
      sunshade: [[3, 2.9, 3], cyl([0, 1.3, 0], [0.1, 2.6, 0.1], CREAM), cone([0, 2.6, 0], [3, 0.6, 3], 'A'), cone([0, 2.72, 0], [1.6, 0.42, 1.6], CREAM)],
      lounger: [
        ...[[0.9, 0.95, 2.2], leg(0.7), leg(-0.5)],
        ...[box([0, 0.35, 0.2], [0.85, 0.14, 1.7], 'A'), box([0, 0.62, -0.8], [0.85, 0.12, 0.85], 'A', { turn: [48, 0, 0] })],
      ],
      cabin: [
        ...[[2, 2.5, 2], box([0, 1.2, 0], [2, 2.4, 2], CREAM), cone([0, 2.65, 0], [2.7, 0.6, 2.7], 'A')],
        ...[-0.75, -0.25, 0.25, 0.75].flatMap((k) => [box([k, 1.2, 0], [0.25, 2.38, 2.03], 'A'), box([0, 1.2, k], [2.03, 2.38, 0.25], 'A')]),
      ],
      bar: [
        ...[[4.2, 1.25, 0.9], box([0, 0.58, 0], [4, 1.15, 0.9], '#b57a4a'), box([0, 1.2, 0], [4.3, 0.1, 1.2], CREAM)],
        ...[cyl([-1.1, 1.45, 0], [0.16, 0.42, 0.16], CORAL), cyl([-0.7, 1.4, 0.1], [0.16, 0.32, 0.16], TEAL)],
      ],
      slide: [
        ...[[1.8, 2.5, 1.8], box([0, 1.25, 0], [1.8, 2.5, 1.8], '#7a6bff'), box([0, 2.55, 0], [2, 0.1, 2], GOLD)],
        ...[box([0, 1.2, -1.75], [1, 0.12, 3], GOLD, { turn: [-52, 0, 0] }), box([0.5, 1.3, -1.75], [0.1, 0.3, 3], CORAL, { turn: [-52, 0, 0], both: true })],
      ],
      vest: [
        ...[[0.7, 0.75, 0.4], box([0, 0.32, 0], [0.62, 0.64, 0.36], INK), box([0.2, 0.68, 0], [0.14, 0.14, 0.34], INK, both)],
        ...[0.2, 0.44].map((y) => box([0, y, 0], [0.64, 0.08, 0.38], GOLD)),
      ],
    };
    game.models(table, { solid: (name) => (['cabin', 'lounger', 'bar', 'slide'].includes(name) ? 'box' : null) });
  },
  pool(game: Game) {
    const deck = (x: number, z: number, w: number, d: number, top = 0, color = '#f3dfc1', pattern: Pattern = 'tiles') =>
      game.block([x, top - 1.5, z], [w, 1.5, d], color, { pattern });
    const [side, long] = [HALF_X - POOL_X, HALF_Z - POOL_Z];
    const [edge, grass] = ['#d5f6ff', '#8fce78'];
    // Four pieces leave a hole in the middle, with a step to climb out of it.
    for (const k of [-1, 1]) {
      deck(k * (POOL_X + side / 2), 0, side, HALF_Z * 2);
      deck(0, k * (POOL_Z + long / 2), POOL_X * 2, long);
      deck(k * (POOL_X - 0.45), 0, 0.9, POOL_Z * 2, -0.45, edge);
      deck(0, k * (POOL_Z - 0.45), POOL_X * 2 - 1.8, 0.9, -0.45, edge);
      deck(k * (HALF_X + 20), 0, 40, 110, -0.02, grass, 'grass');
      deck(0, k * (HALF_Z + 20), HALF_X * 2, 40, -0.02, grass, 'grass');
      for (let x = -24; x <= 24; x += 8) game.spawn({ model: 'palm', pos: [x + k, 0, k * 18.5], turn: x * 17, solid: false });
      for (const z of [-7.5, 7.5]) game.spawn({ model: 'palm', pos: [k * 26, 0, z], turn: z * 30, solid: false });
    }
    deck(0, 0, POOL_X * 2, POOL_Z * 2, -0.9, '#8fe3f5');
    game.room({ size: [HALF_X * 2, HALF_Z * 2], height: 3.4, thick: 0.5, color: ['#ffd1a8', '#a8d8ff', '#ffd1a8', '#ffc2d9'] });
    // Lights over the pool.
    for (const x of [-7, 0, 7]) {
      const points = [-14.8, -10, -5, 0, 5, 10, 14.8].map((z) => [x, 4.6 + (z / 14.8) ** 2 * 1.4, z]);
      game.spawn({ shape: 'none', pos: points[0], size: [0.1, 0.1, 0.1], color: CREAM, rope: { points, wide: 0.05 } });
      const bulb = { shape: 'sphere', size: [0.32, 0.32, 0.32], mat: 'glow' } as const;
      [CORAL, GOLD, TEAL, GOLD, CORAL].forEach((color, i) => game.spawn({ ...bulb, pos: V.add(points[i + 1]!, [0, -0.35, 0]), color }));
    }
  },
  /** Where a team starts, with gates, and with the shop on the walls between them. */
  room(game: Game, k: number) {
    const { gates, stands } = game.state;
    const color = k < 0 ? CORAL : TEAL;
    for (const [z, long] of [-13.25, -4.75, 4.75, 13.25].map((z) => [z, z ** 2 > 100 ? 3.5 : 5.5] as const)) {
      game.block([k * GATE, 0, z], [0.5, 3, long], color);
      // So deep that one sees what one buys.
      game.block([k * (GATE + 0.95), 0, z], [1.4, 0.7, long - 0.2], WOOD, { pattern: 'planks' });
    }
    game.spawn({ pos: [k * GATE, 3, 0], size: [0.7, 0.2, HALF_Z * 2], color: CREAM });
    for (const z of [-9.5, 0, 9.5]) gates.push(game.block([k * GATE, 0, z], [0.35, 3, 4], '#ffe08a', { pattern: 'stripes' }));
    SHOP.forEach(({ name, what, price, gun, model = gun?.model }, i) => {
      const at = [k * (GATE + 0.75), 0.9, SHELVES[i]!];
      const data = { item: i, label: '$' + price, use: 'Buy: ' + name };
      const t = game.spawn({ model, color: gun?.color, pos: at, turn: gun ? 0 : k * -90, solid: false, reach: 2.4, tag: 'stand', data });
      t.size = V.scale(t.size, gun ? 2 : 1.1);
      const sign = (up: number, label: string) => game.spawn({ shape: 'none', pos: V.at(at, up), size: [0.1, 0.1, 0.1], data: { label } });
      stands.push(t, sign(2.3, name), sign(2, what));
    });
  },
  cover(game: Game) {
    const s = game.state;
    // The queen of the pool. Nobody sees from gate to gate.
    game.spawn({ model: 'duck', pos: [0, -0.5, 0], size: [3.6, 3.4, 3.6], color: GOLD, turn: 90, solid: false });
    game.spawn({ shape: 'none', pos: [0, -0.9, 0], size: [2.8, 2.9, 2.8], solid: true });
    for (const k of [-1, 1]) {
      const color = k < 0 ? '#ff5d9e' : '#2f9bff';
      game.spawn({ model: 'cabin', pos: [k * 11.5, 0, 0], color: k < 0 ? CORAL : TEAL });
      for (const [model, x, z, more] of COVER) game.spawn({ model, pos: [x, 0, k * z], turn: k > 0 ? 0 : 180, color, ...more });
      game.spawn({ model: 'ball', pos: [-6.5, 0.1, k * 7], size: [0.8, 0.8, 0.8], color, color2: '#ffffff', loose: true, bounce: 0.8, stay: 24 });
      // A site: a ring on the floor, and what the carrier uses.
      const at: Pos = [10.5, 0, k * 10];
      const name = k < 0 ? 'A' : 'B';
      game.spawn({ shape: 'cyl', pos: at, size: [4.6, 0.03, 4.6], color: RED, mat: 'glow' });
      game.spawn({ shape: 'cyl', pos: at, size: [4, 0.05, 4], color: '#fff3dc' });
      game.spawn({ shape: 'none', pos: V.at(at, 2.4), size: [0.1, 0.1, 0.1], label: 'Site ' + name });
      s.sites.push({ name, at, spot: game.spawn({ shape: 'none', pos: at, size: [1, 0.6, 1], reach: 2.6, hold: 3, emote: 'hammer' }) });
    }
  },

  // --- Rounds ---
  /** Which team attacks: they change after two rounds. */
  attack: (game: Game) => (Math.max(0, game.round - 1) >> 1) % 2,
  attacks(game: Game, p: Player): boolean {
    return p.team === this.attack(game);
  },
  /** Attackers always come from the left. */
  spawnPoint(game, p) {
    const list = game.team(p.team);
    const k = this.attacks(game, p) ? -1 : 1;
    return [k * 20, 0.1, (list.indexOf(p) - (list.length - 1) / 2) * 2.6, k * 90];
  },
  start(game) {
    game.every(0.4, () => this.guide(game));
  },
  onRound(game) {
    const s = game.state;
    this.disarm(game);
    game.clear('drop', 'grenade');
    this.shut(game, true);
    s.phase = 'buy';
    s.goal = randInt(0, 1);
    const most = Math.max(...[0, 1].map((t) => game.team(t).length));
    for (const p of game.players) {
      // A smaller team is a little tougher.
      p.data.base = Math.round((100 * most) / game.team(p.team).length);
      this.health(p);
      this.arm(p);
      if (p.isBot) p.data.wish = this.wishes(p);
      p.speed = 1;
    }
    const crew = game.team(this.attack(game));
    this.carry(game, crew[game.round % crew.length]!);
    game.setTimer(game.settings.buy);
    game.sound('bell');
    game.music({ style: 'sunny', energy: 0.4 });
  },
  /** Closes the gates and opens the shop, or the other way round. */
  shut(game: Game, yes: boolean) {
    const { gates, stands } = game.state;
    for (const g of gates) Object.assign(g, { hidden: !yes, solid: yes });
    for (const t of stands) Object.assign(t, { hidden: !yes, label: yes ? t.data.label : null, use: (yes && t.data.use) || null });
  },
  health(p: Player) {
    p.maxHp = p.hp = p.data.base + (p.data.vest ? 50 : 0);
  },
  arm(p: Player) {
    p.data.zoom = false;
    p.camera(null);
    p.give(SHOP[p.data.gun]?.gun ?? PISTOL);
  },
  onTimeUp(game) {
    const s = game.state;
    if (s.phase === 'live') return this.over(game, 1 - this.attack(game), 'The time is up');
    if (s.phase === 'planted') return this.boom(game);
    if (s.phase !== 'buy') return;
    s.phase = 'live';
    this.shut(game, false);
    for (const g of s.gates) game.fx('dust', g);
    game.setTimer(game.settings.secs);
    const last = game.roundWins.every((n) => n === game.rounds - 1);
    for (const p of game.players) {
      const [title, sub] = this.attacks(game, p) ? ['Attack!', 'Plant the bomb at A or B'] : ['Defend!', 'Guard A and B'];
      p.banner(last ? 'The last round!' : title, { sub, color: game.teams[p.team]!.color, secs: 2 });
    }
    game.sound('whistle');
    game.music({ style: 'tense', energy: 0.6 });
  },
  over(game: Game, team: number, why: string) {
    if (!this.fighting(game)) return;
    game.slow(0.35, 1);
    game.endRound({ team, text: game.teams[team]!.name + ' win the round', sub: why });
  },
  onRoundEnd(game, { winners }) {
    const s = game.state;
    s.phase = 'over';
    for (const t of [s.defuse, ...s.sites.map((o: Site) => o.spot)]) if (t) t.use = null;
    for (const p of game.players) {
      // The losers get more, so that they can come back.
      this.pay(p, winners.includes(p) ? 2000 : 2900);
      if (winners.includes(p) && p.alive) p.emote('dance', 3);
      // Who is out loses the gear.
      if (!p.alive) Object.assign(p.data, { gun: -1, vest: false, ducks: 0 });
    }
  },
  fighting: (game: Game): boolean => game.state.phase === 'live' || game.state.phase === 'planted',
  standing: (game: Game, team: number) => game.team(team).filter((p) => p.alive),
  tick(game) {
    const s = game.state;
    for (const p of game.alive) {
      const speed = p.pos[1] < -0.3 ? 0.65 : 1;
      if (speed === p.speed) continue;
      p.speed = speed;
      game.fx('splash', p, { color: '#bdf3ff', size: 0.7, sound: 'splash', volume: 0.5 });
    }
    if (!this.fighting(game)) return;
    const attack = this.attack(game);
    if (!this.standing(game, 1 - attack).length) return this.over(game, attack, 'All defenders are out');
    if (s.phase === 'live' && !this.standing(game, attack).length) return this.over(game, 1 - attack, 'All attackers are out');
    if (s.phase === 'live' || game.time < s.beep) return;
    s.beep = game.time + clamp(game.timeLeft! / 25, 0.15, 1);
    game.synth([{ from: 1250, secs: 0.08, type: 'square', volume: 0.25 }], s.bomb);
  },

  // --- The bomb ---
  /** There is no bomb any more, neither in a hand nor on the floor. */
  disarm(game: Game) {
    const s = game.state;
    s.bomb?.remove();
    s.defuse?.remove();
    s.bomb = s.defuse = s.carrier = null;
    for (const { spot } of s.sites) spot.use = null;
  },
  lay(game: Game, pos: Point, more: ThingOptions) {
    return game.spawn({ model: 'bomb', pos, size: [0.8, 0.9, 0.8], color: INK, solid: false, ...more });
  },
  carry(game: Game, p: Player) {
    const s = game.state;
    this.disarm(game);
    s.carrier = p;
    s.bomb = this.lay(game, p.pos, { size: [0.5, 0.55, 0.5] }).attach(p, [0, 0.75, 0.42]);
    for (const { spot } of s.sites) Object.assign(spot, { use: 'Plant the bomb', only: p });
    p.tip('You have the bomb! Bring it to A or B');
  },
  onTouch(game, { player: p, thing }) {
    if (thing.tag !== 'bomb' || game.state.phase !== 'live' || !this.attacks(game, p) || !p.alive) return false;
    this.carry(game, p);
    game.sound('powerup', p);
  },
  onUse(game, { player: p, thing }) {
    const s = game.state;
    if (thing.tag === 'stand') return this.buy(game, p, thing.data.item);
    if (thing.tag === 'drop') return this.take(game, p, thing);
    if (thing === s.defuse && s.phase === 'planted') {
      p.gain(3, 'for defusing');
      s.bomb.light = null;
      game.fx('confetti', s.bomb);
      return this.over(game, p.team, p.name + ' has defused the bomb');
    }
    const site = s.sites.find((o: Site) => o.spot === thing);
    if (site && p === s.carrier && s.phase === 'live') this.plant(game, p, site);
  },
  plant(game: Game, p: Player, site: Site) {
    const s = game.state;
    this.disarm(game);
    const pos = V.at(p, 0.05);
    Object.assign(s, { phase: 'planted', beep: 0 });
    s.bomb = this.lay(game, pos, { light: { color: RED, power: 10, range: 8 } });
    const only = game.team(1 - p.team);
    s.defuse = game.spawn({ shape: 'none', pos, size: [0.8, 0.8, 0.8], use: 'Defuse the bomb', hold: 4.5, reach: 2.3, emote: 'hammer', only });
    game.setTimer(FUSE);
    p.gain(2, 'for planting');
    this.pay(p, BOUNTY);
    game.banner('The bomb is at ' + site.name + '!', { sub: 'Defenders: defuse it. Attackers: guard it', color: RED, secs: 2.5 });
    game.sound('horn');
    game.music({ style: 'boss', energy: 0.9 });
  },
  boom(game: Game) {
    const at = game.state.bomb.pos;
    this.disarm(game);
    game.explode(at, { radius: 9, push: 13, color: CORAL });
    for (const x of [-2, 0, 2]) game.fx('confetti', V.add(at, [x, 1.5, 0]), { size: 2 });
    game.shake(1);
    this.over(game, this.attack(game), 'The bomb went off');
  },

  // --- Money and gear ---
  pay(p: Player, n: number) {
    p.data.money = Math.min(RICH, p.data.money + n);
  },
  /** Has somebody as many of it as one can have? */
  has: ({ data: d }: Player, i: number): boolean => (i === VEST ? d.vest : i === DUCK ? d.ducks >= DUCKS : d.gun === i),
  buy(game: Game, p: Player, i: number) {
    const { name, price } = SHOP[i]!;
    const d = p.data;
    d.wish = d.wish.slice(1);
    if (game.state.phase !== 'buy') return;
    if (this.has(p, i) || d.money < price) {
      p.sound('error');
      return p.tip(d.money < price ? 'That is $' + (price - d.money) + ' more than you have' : 'You have that already');
    }
    d.money -= price;
    p.sound('coin');
    p.tip(name + ' bought');
    if (i === DUCK) return d.ducks++;
    if (i === VEST) {
      d.vest = true;
      return this.health(p);
    }
    d.gun = i;
    this.arm(p);
  },
  take(game: Game, p: Player, thing: Thing) {
    if (!p.alive || !thing.exists) return;
    this.leave(game, p);
    p.data.gun = thing.data.gun;
    thing.remove();
    this.arm(p);
    game.sound('reload', p);
  },
  /** A bought gun on the floor, for whoever wants it. */
  leave(game: Game, p: Player) {
    const { gun } = p.data;
    if (gun < 0) return;
    const { model, color } = SHOP[gun]!.gun!;
    const look = { model, color, solid: false, bob: 0.06, spin: 0.2 };
    game.spawn({ ...look, pos: V.add(p.pos, [0.5, 0.25, 0]), use: 'Take the ' + SHOP[gun]!.name.toLowerCase(), tag: 'drop', data: { gun } });
  },
  onAction(game, { player: p, action }) {
    if (action === 'ability') return this.quack(game, p);
    if (action !== 'secondary' || p.data.gun !== SNIPER || !p.alive) return;
    p.data.zoom = !p.data.zoom;
    p.camera(p.data.zoom ? { mode: 'first', fov: 24 } : null);
    p.sound('click');
  },
  quack(game: Game, p: Player) {
    if (!this.fighting(game) || !p.alive || !p.data.ducks || !p.ready('duck', 1)) return;
    p.data.ducks--;
    const dir = V.dir(p.turn, p.pitch);
    const duck = game.spawn({
      ...{ model: 'duck', pos: V.add(V.go(p, p.turn, 0.4), [0, 1.3, 0]), size: [0.5, 0.5, 0.5], color: GOLD },
      ...{ loose: true, bounce: 0.5, tag: 'grenade' },
    });
    duck.push(V.add(V.scale(dir, 13), [0, 3.5, 0]), p);
    game.synth(
      [0, 0.2].map((at) => ({ from: 700, to: 400, secs: 0.14, at, type: 'sawtooth' })),
      p,
    );
    game.inRound.after(1.6, () => {
      if (!duck.exists) return;
      const at = V.add(duck.pos, [0, 0.4, 0]);
      duck.remove();
      game.fx('explosion', at, { size: 1.6, color: GOLD, sound: 'explosion' });
      for (const o of game.alive) {
        const far = o.distance(at);
        if (far < 5 && game.canSee(at, V.add(o.pos, [0, 1, 0]))) o.hit({ by: p, dir: V.sub(o.pos, at), damage: 95 - far * 13, push: 7, up: 3 });
      }
    });
  },
  onHit(game, { player, by }) {
    return this.fighting(game) && !player.mate(by);
  },
  onDeath(game, { player: p, by }) {
    game.fx('splash', V.add(p.pos, [0, 1, 0]), { color: game.teams[p.team]!.color, size: 1.3, sound: 'pop' });
    p.camera(null);
    p.tip('You are out. Back in the next round!');
    if (by) this.pay(by, BOUNTY);
    if (!this.fighting(game)) return;
    this.leave(game, p);
    const s = game.state;
    if (s.carrier !== p) return;
    this.disarm(game);
    s.bomb = this.lay(game, V.add(p.pos, [0, 0.15, 0]), { bob: 0.1, spin: 0.3, touch: true, tag: 'bomb', label: 'Bomb' });
    for (const o of game.team(p.team)) o.tip('The bomb is on the floor. Pick it up!');
  },

  // --- What people see ---
  guide(game: Game) {
    const { phase, carrier, bomb } = game.state;
    for (const p of game.players) {
      const loose = phase === 'live' && !carrier && this.attacks(game, p);
      p.point(p.alive && bomb && (loose || phase === 'planted') ? bomb.pos : null, { up: 1.5, color: RED });
    }
  },
  job(game: Game, p: Player): string {
    const { phase, carrier } = game.state;
    const attacks = this.attacks(game, p);
    if (!p.alive) return 'You are out until the next round';
    if (phase === 'buy') return 'You ' + (attacks ? 'attack' : 'defend') + ' this round. Buy your gear!';
    if (phase === 'over') return 'Next round soon';
    if (phase === 'planted') return attacks ? 'Guard the bomb until it goes off' : 'Defuse the bomb!';
    if (!attacks) return 'Guard A and B, and stop the attackers';
    if (carrier === p) return 'Plant the bomb in the ring at A or B';
    return carrier ? 'Protect ' + carrier.name + ', who has the bomb' : 'Pick up the bomb';
  },
  hud(game, p) {
    if (!game.round) return;
    const [one, two] = game.teams;
    const lines = [one!.name + ' ' + game.roundWins.join(' : ') + ' ' + two!.name, 'Standing: ' + [0, 1].map((t) => this.standing(game, t).length).join(' : ')];
    const money = 'Money: $' + p.data.money;
    // Large where one looks at the shelves, small afterwards.
    const buys = game.state.phase === 'buy' && p.alive;
    if (!buys) lines.push(money);
    if (p.data.ducks) lines.push('Duck grenades: ' + p.data.ducks);
    const off = { 'Right click': p.data.gun !== SNIPER && 'Only the sniper has something to look through', Q: !p.data.ducks && 'You have no duck grenade' };
    return { objective: this.job(game, p), lines, off, draw: buys ? [{ x: 0, y: 70, size: 6, text: money, color: GOLD }] : [] };
  },

  // --- Bots ---
  /** What it will buy, one after the other. */
  wishes(p: Player): number[] {
    const wish: number[] = [];
    let left: number = p.data.money;
    const want = (i: number) => {
      if (this.has(p, i) || SHOP[i]!.price > left) return;
      left -= SHOP[i]!.price;
      wish.push(i);
    };
    const guns = [1, 2, 3, 4].filter((i) => SHOP[i]!.price <= left);
    if (p.data.gun < 0 && guns.length) want(chance(0.6) ? guns.at(-1)! : pick(guns));
    want(VEST);
    want(DUCK);
    return wish;
  },
  bot(game, p) {
    const s = game.state;
    const d = p.data;
    if (s.phase === 'buy') {
      p.attack(null);
      const stand = p.nearest(s.stands.filter((t: Thing) => t.data.item === d.wish[0]));
      return stand && d.wish.length ? p.useThing(stand) : p.wander({ around: [Math.sign(p.pos[0]) * 19, 0, 0], radius: 2 });
    }
    if (!this.fighting(game)) return p.attack(null);
    const foe = p.foes().find((o) => p.distance(o) < 32 && p.canSee(o));
    const far = foe ? p.distance(foe) : 99;
    // With the hands on the bomb only somebody close matters, and nothing when it is nearly over.
    if (p.busy && (far > 9 || (s.phase === 'planted' && game.timeLeft! < 8))) return p.attack(null);
    if (foe) {
      if (d.ducks && far > 5 && far < 14 && chance(0.06)) p.press('ability', foe);
      return p.fight(foe, { error: 9 / d.skill, delay: 0.7 });
    }
    p.attack(null);
    if (this.attacks(game, p)) this.raid(game, p);
    else this.guard(game, p);
  },
  guard(game: Game, p: Player) {
    const s = game.state;
    const mates = game.team(p.team);
    if (s.phase === 'live') return p.wander({ around: s.sites[(mates.indexOf(p) + game.round) % 2].at, radius: 4.5 });
    // One works on the bomb, and the others look after them.
    const first = best(this.standing(game, p.team), (o: Player) => (o.isBot ? -o.distance(s.bomb) : -99));
    if (p === first) p.useThing(s.defuse, { run: true });
    else p.goTo(s.bomb.pos, { run: true, near: 4 });
  },
  raid(game: Game, p: Player) {
    const s = game.state;
    if (s.phase === 'planted') return p.wander({ around: s.bomb, radius: 5 });
    const mates = game.team(p.team);
    const i = mates.indexOf(p);
    const site: Site = s.sites[s.goal];
    if (p === s.carrier) {
      // It lets the others go first.
      if (this.standing(game, p.team).length > 1 && game.timeLeft! > game.settings.secs - 4) return p.goTo([-13.5, 0, site.at[2]], { near: 1 });
      return p.useThing(site.spot, { run: true });
    }
    if (!s.carrier) return p.goTo(s.bomb.pos, { run: true, near: i % 2 ? 0.2 : 3 });
    // One of them takes the way around the other side.
    if (i === (game.round + 2) % mates.length && p.pos[0] < 1) return p.goTo([2, 0, -site.at[2] * 0.9], { run: true, near: 1 });
    if (V.flat(p, site.at) > 5) return p.goTo(site.at, { run: true, near: 3 });
    p.wander({ around: site.at, radius: 4 });
  },
});
