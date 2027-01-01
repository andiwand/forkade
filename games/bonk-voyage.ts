// Bonk Voyage: a platform brawl on a floating island. The more you are hit, the farther you fly.
/** Half of the island. Who flies so far to the side, so high, or into the sea is out. */
const EDGE = 10;
const OUT = 21;
const ROOF = 19;
const SEA = -7;
const JUMP = 12.6;
const GOLD = '#ffd23f';
/** A smash can be held for so many seconds, and is then so much stronger. */
const HOLD = 0.9;
const HELD = 0.45;
/** Seconds in which one may still choose another fighter: at the start, and after coming back. */
const PICK = 9;
const AGAIN = 4;

/** A blow: how much damage, how strong, and where to, with x away from who strikes. */
interface Blow {
  dmg: number;
  power: number;
  dir: [number, number];
}
interface Fighter {
  name: string;
  special: string;
  /** What the special does, for who chooses. */
  does: string;
  color: Color;
  model: ModelName | null;
  /** How hard to throw. */
  weight: number;
  speed: number;
  scale: number;
  /** The quick hit: damage, reach, seconds between two. */
  jab: [number, number, number];
  /** Damage, reach, power. */
  smash: [number, number, number];
  /** Seconds until the special is there again, and from how far away a bot uses it. */
  wait: number;
  far: number;
  /** big: 1, or 2 with the star. In the air each special also lifts, so it helps to come back. */
  use(game: Game, p: Player, big: number): void;
  look: Partial<Look>;
}
interface Shot extends Blow {
  by: Player;
  from: Pos;
  speed: Pos;
  fall: number;
  since: number;
  fx: Parameters<Game['fx']>[2] & { name: FxName };
}

const facing = (p: Player) => (V.dir(p.turn)[0] < 0 ? -1 : 1);
const chest = (p: Player) => V.add(p.pos, [0, 1, 0]);
/** Sets the speed. A push upwards stops a fall by itself. */
const launch = (p: Player, x: number, y: number) => p.push([x - p.vel[0], y - Math.max(0, p.vel[1]), 0]);
const lift = (p: Player) => !p.onGround && launch(p, p.vel[0], 10);

/** The heart of the game: more damage, and a longer flight. */
function knock(game: Game, o: Player, by: Player, { dmg, power, dir }: Blow, side = facing(by)) {
  const d = o.data;
  if (!o.alive || o.ghost) return;
  d.pct += Math.round(dmg);
  d.by = by;
  o.effect('chased', 6);
  // Who is hit loses the smash, but gets the second jump back.
  d.smash = null;
  d.jumps = 1;
  o.speed = FIGHTERS[d.f].speed;
  const [x, y] = V.norm(dir.concat(0));
  const force = Math.min(34, ((power * (0.6 + d.pct / 72)) / FIGHTERS[d.f].weight) * game.settings.power);
  // Hits one after the other don't add up to a rocket.
  const up = force * 0.85 * y - Math.max(0, o.vel[1]) * 0.8;
  o.hit({ dir: [side, 0, 0], push: force * x, up, stun: Math.min(1, 0.12 + force * 0.028), sound: force > 13 ? 'bigshot' : 'punch' });
  game.fx('sparks', chest(o), { color: GOLD, size: clamp(force / 9, 0.6, 2.2) });
  if (force < 17) return;
  game.fx('ring', chest(o), { color: '#ffffff', size: 3 });
  game.shake(0.3);
  o.say(pick(['Wheee!', 'Bye-bye!', 'Not again!', 'I can fly!']), 1.2);
}

/** Runs into everybody on the way for a moment. */
function rush(game: Game, p: Player, secs: number, speed: [number, number], blow: Blow) {
  const side = facing(p);
  launch(p, side * speed[0], speed[1]);
  p.data.rush = { ...blow, side, until: game.time + secs, hits: [] };
}

function throwIt(game: Game, by: Player, thing: ThingOptions, speed: [number, number], shot: Pick<Shot, 'fall' | 'fx'> & Blow) {
  const side = facing(by);
  const from = V.add(by.pos, [side * 0.9, 0.9, 0]);
  const data: Shot = { ...shot, by, from, speed: [side * speed[0], speed[1], 0], since: game.time };
  game.spawn({ ...thing, pos: from, solid: false, tag: 'shot', data }).remove(1.5);
}

const FIGHTERS: Fighter[] = [
  {
    ...{
      name: 'Big Bonk',
      special: 'Boom Bounce',
      does: 'throws back everybody around you',
      color: '#ff8a3d',
      model: 'hammer',
      weight: 1.2,
      speed: 0.88,
      scale: 1.4,
    },
    ...{ jab: [7, 2.1, 0.6], smash: [16, 2.5, 8.8], wait: 5, far: 2.6 },
    look: { hat: 'viking', outfit: 'fur', shirt: '#d9622b', pants: '#5a3825', accent: GOLD, shape: 'round', face: 'grumpy' },
    use(game, p, big) {
      const r = 3 * big;
      launch(p, p.vel[0], 13);
      p.act('slam', 0.6);
      game.fx('ring', p, { color: this.color, size: r, sound: 'explosion', volume: 0.6 });
      for (const o of p.foes()) if (V.dist(o, p) < r) knock(game, o, p, { dmg: 10 * big, power: 6 * big, dir: [1, 0.8] }, o.pos[0] < p.pos[0] ? -1 : 1);
    },
  },
  {
    ...{ name: 'Zip', special: 'Turbo Dash', does: 'races through them', color: '#3fc8ff', model: null, weight: 0.9, speed: 1.25, scale: 1.12 },
    ...{ jab: [5, 1.9, 0.28], smash: [14, 2.2, 8.6], wait: 2.6, far: 5 },
    look: {
      hat: 'goggles',
      outfit: 'stripes',
      shirt: '#2a8fe0',
      pants: '#1f3a6b',
      accent: '#ffffff',
      shape: 'small',
      face: 'happy',
      back: 'tail',
      hair: 'spiky',
    },
    use(game, p, big) {
      rush(game, p, 0.4 * big, [19, p.onGround ? 5 : 9], { dmg: 10 * big, power: 6.8 * big, dir: [1, 0.7] });
      p.act('thrust', 0.4 * big);
      for (const k of [0, 0.1, 0.2, 0.3]) game.after(k, () => game.fx('sparks', chest(p), { color: this.color, size: 1.2 }));
      game.sound('whoosh', p);
    },
  },
  {
    ...{ name: 'Sir Slice', special: 'Rising Slash', does: 'cuts upwards', color: '#b9c7e6', model: 'sword', weight: 1.05, speed: 1, scale: 1.25 },
    ...{ jab: [5, 2.5, 0.42], smash: [15, 3, 8.6], wait: 3, far: 2.2 },
    look: { hat: 'knight', outfit: 'knight', shirt: '#8d99ae', pants: '#4b5670', accent: '#e4475b', face: 'cool', back: 'cape' },
    use(game, p, big) {
      rush(game, p, 0.45, [5, 16], { dmg: 12 * big, power: 7.2 * big, dir: [0.8, 1] });
      p.act('spin', 0.45);
      for (const k of [0, 0.15, 0.3]) game.after(k, () => game.fx('slash', chest(p), { to: V.add(p.pos, [facing(p), 0, 0]), size: 2, color: '#6fb4ff' }));
      game.sound('swing', p);
    },
  },
  {
    ...{ name: 'Ember', special: 'Fireball', does: 'flies far and straight', color: '#ff4d5e', model: 'torch', weight: 1.05, speed: 1.05, scale: 1.2 },
    ...{ jab: [6, 2.2, 0.4], smash: [16, 2.6, 9.2], wait: 2, far: 12 },
    look: {
      hat: 'none',
      outfit: 'dress',
      shirt: '#d93650',
      pants: '#7b1f3b',
      accent: '#ffb35c',
      face: 'smile',
      back: 'wings',
      hair: 'long',
      hairColor: '#ff7a2f',
    },
    use(game, p, big) {
      lift(p);
      p.act('thrust');
      for (const up of big > 1 ? [-3, 0, 3, 6] : [0])
        throwIt(game, p, { shape: 'sphere', size: [0.9, 0.9, 0.9], color: '#ff7a2f', mat: 'glow', trail: '#ff9a3a' }, [15, up], {
          ...{ dmg: 10, power: 6.6 + big, dir: [1, 0.7], fall: 0 },
          fx: { name: 'explosion', color: '#ff7a2f', size: 0.8 },
        });
      game.sound('shot', p, { volume: 0.5 });
    },
  },
  {
    ...{ name: 'Chef Splat', special: 'Flying Cake', does: 'goes over their heads', color: '#ffa6cb', model: 'broom', weight: 1.1, speed: 0.95, scale: 1.3 },
    ...{ jab: [7, 2.4, 0.48], smash: [16, 2.8, 9.3], wait: 2.6, far: 8 },
    look: { hat: 'chef', outfit: 'overalls', shirt: '#fff7f0', pants: '#e2718c', accent: '#ffb3c7', shape: 'round', face: 'happy', hair: 'short' },
    use(game, p, big) {
      lift(p);
      p.act('cast', 0.5);
      for (const k of big > 1 ? [0.6, 1, 1.4, 1.8] : [1])
        throwIt(game, p, { model: 'cake', size: [1.1, 0.8, 1.1], color: '#ffb3c7', trail: '#ff8fb8' }, [10 * k, 8], {
          ...{ dmg: 12, power: 6 + 1.5 * big, dir: [1, 0.7], fall: 20 },
          fx: { name: 'paint', color: '#ffb3c7', size: 0.8, sound: 'squish' },
        });
      game.sound('whoosh', p);
    },
  },
  {
    ...{ name: 'Tuggy', special: 'Fishing Line', does: 'pulls the nearest one over', color: '#5fe0a8', model: 'oar', weight: 1, speed: 1.02, scale: 1.25 },
    ...{ jab: [5, 2.3, 0.42], smash: [15, 2.6, 8.7], wait: 3.6, far: 8 },
    look: { hat: 'bubble', outfit: 'diver', shirt: '#2f9a78', pants: '#1f5a5a', accent: GOLD, shape: 'tall', face: 'surprised', back: 'backpack' },
    use(game, p, big) {
      lift(p);
      p.act('cast', 0.5);
      const near = p.foes().filter((o) => !o.ghost && V.dist(o, p) < 9 * big && (big > 1 || (o.pos[0] - p.pos[0]) * facing(p) > -0.5));
      for (const o of big > 1 ? near : near.slice(0, 1)) {
        game.spawn({ shape: 'none', pos: chest(p), color: GOLD, rope: { points: [chest(o)], wide: 0.12 } }).remove(0.3);
        // It pulls: over to Tuggy, and past him when there is a lot of damage.
        knock(game, o, p, { dmg: 7 * big, power: 5.4 * big, dir: [1, 0.5] }, p.pos[0] < o.pos[0] ? -1 : 1);
      }
      game.sound('whistle', p, { volume: 0.4 });
    },
  },
];

defineGame({
  name: 'Bonk Voyage',
  about:
    'Six fighters brawl on a floating island. Every hit adds to your damage, and the more you have, the farther you fly. Bonk the others off the screen, jump twice to come back, and grab the star for a MEGA special.',
  story: `
    You are one of six fighters on a small floating island over the sea, seen from the side.
    Aim: most points when the time is up. One gets them for bonking others off the screen.

    1. Everybody has a fighter, and may change it at the beginning. Each has a weight, a speed and a special of their own.
    2. Hits take no health. They add to the damage, and the more somebody has, the farther the next hit throws them.
    3. A quick hit is safe and weak. A smash is strong, and stronger when it is held, but one hardly walks meanwhile, and a hit ends it.
    4. Who flies off can come back: a second jump, and the special, which also lifts in the air. A hit gives the second jump back.
    5. Now and then a star appears. Who gets it has a MEGA special, once, and loses it by going out before.
    6. Who is clearly ahead wears a crown, and is worth one point more. So all go for them, and nobody has won early.
    7. At the end each bonk counts double.

    Tense: hold the smash a little longer, or hit now? Follow somebody over the edge, or stay where it is safe?
    The end: the clock. Who is out is back after a moment, without damage, and may take another fighter then.
    A bonk counts for who hit last, if that is not long ago. Who falls off alone loses a point.
    In teams: the points count together, and nobody can hit their own team.
    Never: being hit right after coming back, before one strikes. Two stars on the island at the same time.
    Another fighter in the middle of the fight.
    Going out over the top by one's own jump.
  `,
  author: 'thomsl',
  realm: 'lagoon',
  camera: 'side',
  costume: 'own',
  rating: 'everyone',
  music: { style: 'bouncy', energy: 0.8 },
  players: { min: 2, max: 8, fill: 5 },
  modes: ['alone', 'teams'],
  duration: 180,
  respawn: 2.5,
  settings: {
    power: { type: 'number', label: 'How far everybody flies', default: 1, min: 0.6, max: 1.8, step: 0.1 },
    stars: { type: 'number', label: 'Seconds between two stars', default: 16, min: 6, max: 60, step: 2 },
  },
  controls: [
    { key: 'A D', label: 'Run' },
    { key: 'Space', label: 'Jump, and again in the air' },
    { key: 'Click', label: 'Hit quickly' },
    { key: 'Right click', label: 'Smash, and hold it for more' },
    { key: 'Q', label: 'Use your special' },
    { key: 'R', label: 'Change your fighter, at the start or when you are out' },
  ],
  tags: ['prototype', '2D', 'brawl', 'party'],

  setup(game) {
    game.model('bonkcrown', {
      size: [0.6, 0.36, 0.6],
      parts: [
        PART.cyl([0, 0.09, 0], [0.58, 0.18, 0.58], GOLD, { mat: 'metal' }),
        ...V.ring(0.24, 6).map(([x, , z]) => PART.cone([x, 0.26, z], [0.17, 0.22, 0.17], GOLD, { mat: 'metal' })),
      ],
    });
    game.killY = SEA;
    game.world({ water: { on: true, level: SEA + 0.6 }, move: { speed: 6.2, sprint: 7.8, jump: JUMP, gravity: 27 } });
    game.spawnPoints = Array.from({ length: 8 }, (_, i) => [-7.7 + i * 2.2, 0.1, 0]);
    this.island(game);
    const order = shuffle([0, 1, 2, 3, 4, 5]);
    game.players.forEach((p, i) => {
      const old = p.saved?.fighter;
      p.data = { f: Number.isInteger(old) && FIGHTERS[old] ? old : order[i % 6], pct: 0, jumps: 1, air: 0 };
      this.wear(p);
      p.camera({ mode: 'side', at: [0, 6.5, 27], to: [0, 4.6, 0], fov: 50 });
    });
  },

  island(game: Game) {
    const slab = (x: number, y: number, w: number, top: Color) => {
      const t = game.spawn({ pos: [x, y - 0.6, 0], size: [w, 0.6, 3.4], color: '#8a5a4a', solid: 'top' });
      game.spawn({ on: t, pos: [x, y - 0.16, 0], size: [w + 0.2, 0.18, 3.6], color: top });
      return t;
    };
    slab(0, 0, EDGE * 2, '#6fd08c');
    for (const x of [-6, 6]) slab(x, 2.8, 5, '#ffd27a');
    game.state.lift = slab(0, 5.6, 5, '#ff9dbb');
    // The rock under it, and a garden behind the fight.
    for (const [x, y, w, h] of [
      [0, -3.6, 15, 3.4],
      [-4, -4.6, 7, 3],
      [4.5, -4.3, 6, 3],
      [0.5, -5.6, 6, 3],
    ])
      game.spawn({ model: 'rock', pos: [x, y, -0.8], size: [w, h, 4], color: '#9a6b58', solid: false });
    const garden: [ModelName, number, number][] = [
      ['tree', -8.6, 3.6],
      ['bush', -5, 1],
      ['flower', -2, 0.8],
      ['bush', 3, 1.1],
      ['flower', 6, 0.8],
      ['tree', 8.4, 4],
    ];
    for (const [model, x, h] of garden) game.spawn({ model, pos: [x, 0, -1.5], size: [h * 0.8, h, 0.9], solid: false });
    for (let i = 0; i < 7; i++) game.spawn({ model: 'island', pos: [(i - 3) * 19, SEA, -45 - (i % 3) * 14], size: [15, rand(6, 13), 12], solid: false });
    for (let i = 0; i < 12; i++)
      game.spawn({
        shape: 'sphere',
        pos: [rand(-40, 40), rand(3, 22), rand(-40, -22)],
        size: [rand(6, 12), rand(1.4, 2.8), 4],
        color: '#ffffff',
        mat: 'ghost',
      });
  },

  start(game) {
    for (const p of game.players) {
      p.effect('pick', PICK);
      p.effect('safe', 2);
    }
    game.after(7, () => this.star(game));
    game.every(game.settings.stars, () => this.star(game));
    game.finale(30, { text: 'Double points!', color: GOLD, music: { tempo: 160, energy: 1 } }, () => (game.state.late = true));
  },

  // --- Fighters ---
  wear(p: Player) {
    const f = FIGHTERS[p.data.f];
    p.look = { ...p.look, back: 'none', hair: 'none', shape: 'normal', ...f.look };
    p.speed = f.speed;
    p.scale = f.scale;
    const [, range, cooldown] = f.jab;
    p.give({ kind: 'melee', model: f.model, damage: 0, push: 0, stun: 0, range, cooldown });
  },
  mayChoose: (p: Player) => !p.alive || p.wait('pick') > 0,
  /** The next one. */
  choose(game: Game, p: Player) {
    if (!this.mayChoose(p)) return p.tip('You can change when you are out');
    p.data.f = (p.data.f + 1) % FIGHTERS.length;
    p.save({ fighter: p.data.f });
    p.sound('click');
    if (!p.alive) return;
    this.wear(p);
    game.fx('ring', p, { color: FIGHTERS[p.data.f].color, size: 2 });
  },
  onDress(game, { player }) {
    if (FIGHTERS[player.data.f]) this.wear(player);
  },

  // --- Hits ---
  /** The quick hit is the weapon in the hand. What it does is up to us. */
  onHit(game, { player, by }) {
    knock(game, player, by, { dmg: FIGHTERS[by.data.f].jab[0], power: 4, dir: [1, 0.55] });
    return false;
  },

  onAction(game, { player: p, action }) {
    if (action === 'reload') return this.choose(game, p);
    if (!game.playing || !p.alive || p.stunned) return;
    const d = p.data;
    const f = FIGHTERS[d.f];
    if (action === 'secondary' && !d.smash && p.ready('smash', 1.1)) {
      d.smash = { from: game.time, bot: rand(0.2, HOLD) };
      p.speed = f.speed * 0.3;
      game.sound('whoosh', p, { volume: 0.6 });
    } else if (action === 'ability' && p.ready('special', f.wait)) {
      const mega = d.mega;
      d.mega = false;
      if (mega) {
        p.glow = null;
        game.banner('MEGA ' + f.special + '!', { color: f.color, secs: 1.2 });
        game.fx('lightning', p, { sound: 'thunder' });
        game.shake(0.5);
      }
      f.use(game, p, mega ? 2 : 1);
    } else if (action !== 'primary') return;
    p.effect('safe', 0);
  },

  /** The smash is drawn back for as long as the button is held, and gets stronger. */
  smash(game: Game, p: Player) {
    const d = p.data;
    const held = game.time - d.smash.from;
    p.emote('hammer', 0.3);
    if (held < 0.25 || (held < HOLD && (p.isBot ? held < d.smash.bot : p.input.secondary))) return;
    const f = FIGHTERS[d.f];
    const [dmg, reach, power] = f.smash;
    d.smash = null;
    p.speed = f.speed;
    const side = facing(p);
    p.act('strike');
    game.fx('slash', chest(p), { to: V.add(p.pos, [side, 0, 0]), size: reach, color: f.color });
    game.sound('swing', p);
    for (const o of p.within(p.foes(), { far: reach, wide: 0.3 })) {
      const up = o.pos[1] - p.pos[1];
      if (Math.abs(up) > 1.7) continue;
      const down = !p.onGround && !o.onGround && up < 0.3;
      knock(game, o, p, { dmg, power: power * (1 + HELD * (held / HOLD)), dir: down ? [0.5, -0.8] : [1, 0.75] });
    }
  },

  // --- The star ---
  star(game: Game) {
    if (game.find('star').length) return;
    const pos = pick([
      [-6, 3.6, 0],
      [6, 3.6, 0],
      [0, 0.8, 0],
      [-8, 0.8, 0],
      [8, 0.8, 0],
    ]);
    game.spawn({
      model: 'star',
      pos,
      size: [1.2, 1.2, 1.2],
      color: GOLD,
      mat: 'glow',
      touch: true,
      solid: false,
      spin: 0.5,
      bob: 0.2,
      tag: 'star',
      label: 'MEGA',
    });
    game.fx('ring', pos, { color: GOLD, size: 2, sound: 'bell' });
  },
  onTouch(game, { player, thing }) {
    thing.remove();
    player.data.mega = true;
    player.glow = GOLD;
    player.effect('special', 0);
    player.tip('Your next special is MEGA!');
    game.feed(player.name + ' has the star. Run!');
    game.fx('confetti', player, { sound: 'powerup' });
  },

  tick(game, dt) {
    if (!game.playing) return;
    game.state.lift.moveTo([Math.sin(game.time * 0.6) * 4, 5, 0], dt);
    this.crown(game);
    for (const t of game.find('shot')) this.fly(game, t, dt);
    for (const p of game.alive) {
      const d = p.data;
      const [x, y] = p.pos;
      p.ghost = p.wait('safe') > 0;
      if (p.onGround) Object.assign(d, { air: 0, jumps: 1 });
      else d.air += dt;
      const { jump } = p.input;
      if (jump && !d.jump && d.air > 0.12) this.leap(game, p);
      d.jump = jump;
      if (d.smash) this.smash(game, p);
      if (d.rush) {
        for (const o of p.foes()) {
          if (d.rush.hits.includes(o) || V.dist(o, p) > 1.9) continue;
          d.rush.hits.push(o);
          knock(game, o, p, d.rush, d.rush.side);
        }
        if (game.time > d.rush.until) d.rush = null;
      }
      if (Math.abs(x) > OUT || (y > ROOF && p.wait('chased'))) this.out(game, p);
    }
  },
  /** For who is ahead by more than one bonk. In teams it is the best of the team that is ahead. */
  crown(game: Game) {
    const s = game.state;
    const sum = (p: Player) => (p.team < 0 ? p.score : game.teamSum(p.team, (o) => o.score));
    const [a, ...others] = game.players.toSorted((x, y) => sum(y) - sum(x) || y.score - x.score);
    const next = a && others.find((p) => p.team < 0 || p.team !== a.team);
    const king = next && sum(a) >= sum(next) + 3 ? a : null;
    if (king === s.king) return;
    s.king = king;
    s.crown?.remove();
    s.crown = king && game.spawn({ model: 'bonkcrown', bob: 0.06 }).attach(king, [0, 2.15, 0]);
    if (!king) return;
    king.tip('You are ahead, and worth one more');
    game.sound('bell', king);
  },
  leap(game: Game, p: Player) {
    if (!p.data.jumps || p.stunned) return;
    p.data.jumps--;
    launch(p, p.vel[0], JUMP);
    game.fx('dust', p, { sound: 'jump', volume: 0.6 });
  },
  fly(game: Game, t: Thing, dt: number) {
    const s: Shot = t.data;
    const at = V.flown(s.from, s.speed, game.time - s.since, s.fall);
    t.pos = at;
    const o = s.by.foes().find((q) => !q.ghost && Math.abs(q.pos[0] - at[0]) < 1 && Math.abs(q.pos[1] + 0.9 - at[1]) < 1.3);
    if (!o) return;
    knock(game, o, s.by, s, Math.sign(s.speed[0]));
    game.fx(s.fx.name, at, s.fx);
    t.remove();
  },

  // --- Out, and back again ---
  onFall(game, { player }) {
    this.out(game, player);
  },
  out(game: Game, p: Player) {
    if (!p.alive) return;
    const d = p.data;
    const at = [clamp(p.pos[0], -OUT + 2, OUT - 2), clamp(p.pos[1], SEA + 1, ROOF - 4), 0];
    const wet = at[1] < 0;
    game.fx(wet ? 'splash' : 'confetti', at, { size: 2.5, sound: wet ? 'splash' : 'pop' });
    game.fx('ring', at, { size: 4, color: FIGHTERS[d.f].color });
    const hero = p.wait('chased') ? d.by : null;
    if (game.playing && hero) {
      const king = p === game.state.king;
      hero.gain((game.state.late ? 4 : 2) + (king ? 1 : 0), king ? 'for the crown of ' + p.name : 'for ' + p.name);
      hero.sound('coin');
      game.feed(hero.name + ' bonked ' + p.name + ' at ' + d.pct + '%');
    } else if (game.playing) {
      p.score -= 1;
      game.feed(p.name + ' fell off alone (-1)');
    }
    Object.assign(d, { rush: null, smash: null, mega: false });
    p.glow = null;
    p.kill(hero);
  },
  spawnPoint: (game) => (game.playing ? [rand(-6, 6), 8, 0] : null),
  onRevive(game, { player: p }) {
    const d = p.data;
    Object.assign(d, { pct: 0, jumps: 1, air: 0 });
    this.wear(p);
    p.effect(null);
    p.effect('safe', 2);
    p.effect('pick', AGAIN);
  },

  /** Name and special of the fighter, large over the head of who may still change it. The camera stands still, so one metre is 4 % of the screen. */
  card(p: Player): NonNullable<Hud['draw']> {
    if (!this.mayChoose(p)) return [];
    const { name, special, does, color } = FIGHTERS[p.data.f];
    const [x, y] = p.alive ? [clamp(p.pos[0] * 4, -45, 45), clamp(42 - p.pos[1] * 4, 18, 42)] : [0, 36];
    return [
      { x, y, size: 6, text: name, color, align: 'center' },
      { x, y: y + 7, size: 3, text: special + ' ' + does, align: 'center' },
    ];
  },
  hud(game, p) {
    const d = p.data;
    const f = FIGHTERS[d.f];
    return {
      objective: !p.alive ? 'You are back in a moment' : d.mega ? 'Your special is MEGA now!' : 'Bonk the others off the screen',
      off: { Q: p.wait('special') > 0 && 'Your special is not ready yet', R: !this.mayChoose(p) && 'You can change when you are out' },
      bars: [{ label: f.special, value: Math.round((1 - p.wait('special') / f.wait) * 10), max: 10, color: f.color }],
      draw: this.card(p).concat(
        game.players.flatMap((o, i) => {
          const x = (i - (game.players.length - 1) / 2) * 15;
          const { pct, f } = o.data;
          return [
            { x, y: 71, size: 2.2, text: o.name.slice(0, 10), color: FIGHTERS[f].color, align: 'center' as const },
            { x, y: 74.5, size: 4.5, text: o.alive ? pct + '%' : 'OUT', color: pct > 100 ? '#ff5d5d' : pct > 50 ? GOLD : '#ffffff', align: 'center' as const },
          ];
        }),
      ),
    };
  },

  bot(game, p) {
    const d = p.data;
    const f = FIGHTERS[d.f];
    const [x, y] = p.pos;
    if (p.stunned) return;
    // Back to the island first: second jump, then the special.
    if (Math.abs(x) > EDGE - 0.3 || y < -0.3) {
      p.goTo([clamp(x, -EDGE + 2, EDGE - 2), 0, 0], { run: true });
      if (p.vel[1] < 0 && y < 1.5 && !p.onGround) {
        if (d.jumps) this.leap(game, p);
        else if (x * facing(p) < 0) p.press('ability');
      }
      return;
    }
    const star = p.claim(game.find('star'));
    if (star && p.distance(star) < 9) return p.goTo(star, { run: true, near: 0.2 });
    const [near] = p.foes();
    if (!near) return;
    // Everybody goes for somebody else for a while, so they don't all stand in one heap.
    if (!d.foe?.alive || p.ready('mood', 5)) {
      const { king } = game.state;
      d.foe = king?.alive && king !== p && !p.mate(king) && chance(0.35) ? king : chance(0.6) ? near : pick(p.foes());
    }
    p.goTo([clamp(d.foe.pos[0], -EDGE + 1, EDGE - 1), Math.max(0, d.foe.pos[1]), 0], { run: true, near: 1.2 });
    if (near.ghost) return;
    const far = Math.abs(near.pos[0] - x);
    const level = Math.abs(near.pos[1] - y) < 1.6;
    if (far < f.far + 1 && p.facing(near) < 0.5) return p.lookAt(near);
    if (level && far < f.smash[1] && chance(near.data.pct > 60 ? 0.22 : 0.07)) p.press('secondary', near);
    else if (level && far < f.jab[1] && chance(0.35)) p.press('primary', near);
    else if (far < f.far && level && chance(d.mega ? 0.4 : 0.13)) p.press('ability', near);
  },
});
