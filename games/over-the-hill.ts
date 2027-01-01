// Over the Hill: king of the hill with sword, shield and bow, on a real hill. Who is beaten rolls down to its foot.
const { ball, box, cone, cyl } = PART;

/** The hill is the top of a big ball: how large that is, and how much of it looks out of the ground. */
const BALL = 30;
const HIGH = 6;
/** So far from the middle the hill ends, and so far from it one is still on the top. */
const FOOT = 18;
const TOP = 4.5;
const GOLD = '#ffd23f';
/** One for each knight, when there are no teams. */
const COLORS = ['#e4413a', '#3f7fe0', '#f2a922', '#3fa35c', '#9a5bd6', '#ff7ab8', '#2bb5b8', '#5a4a42'];
const MID: Pos = [0, 0, 0];
const SWORD: Weapon = { ...WEAPONS.sword, damage: 30, range: 2.3, cooldown: 0.75, auto: false };
const BOW: Weapon = { ...WEAPONS.bow, cooldown: 0.7 };
/** For a bow that is fully drawn. One that was only plucked does little. */
const ARROW = { damage: 32, push: 4 };
const QUIVER = 6;
/** What a shield takes until it breaks. */
const GUARD = 110;
/** So long one is open after a blow against a shield, and so much more it hurts then. */
const REEL = 0.8;
const OPEN = 1.5;
/** Places with something to hide behind. They lie right between the tents, so that all of these are equally good. */
const WALLS = [22.5, 112.5, 202.5, 292.5].map((turn) => ({ at: V.go(MID, turn, 12.6), turn }));
const ROCKS = [67.5, 157.5, 247.5, 337.5].map((turn) => V.go(MID, turn, 8.6));

const far = (at: Place) => V.flat(at, MID);
/** How high the hill is so far from its middle. One sees a ball with 16 flat bands, so this goes straight from edge to edge. */
const high = (r: number) => {
  const band = Math.PI / 16;
  const edge = (k: number) => [Math.sin(k * band) * BALL * 0.996, HIGH - BALL + Math.cos(k * band) * BALL];
  let k = 1;
  while (edge(k)[0] < r && k < 7) k++;
  const [a, b] = [edge(k - 1), edge(k)];
  return Math.max(0, lerp(a[1], b[1], (r - a[0]) / (b[0] - a[0])));
};
/** A place on the hill, or so far above it. */
const on = (at: Point, up = 0): Pos => [at[0], high(Math.hypot(at[0], at[2])) + up, at[2]];

defineGame({
  name: 'Over the Hill',
  about: 'Be the king of a real hill. Fight your way up with sword, shield and bow, and stay at the top. Whoever is beaten rolls all the way down again.',
  story: `
    You are knights at a tournament with blunt swords and arrows, and there is one green hill in the middle.
    Aim: most points when the sun has set. The king of the hill gets some each second, and that is worth much more than any blow.

    1. Everybody starts at a tent around the foot. The first one at the top gets the crown, and is king for as long as they stay up there. A new king is
       at full strength again, and nobody can hurt them for a moment. Who only steps out and in again gets none of that.
    2. Everybody has a sword, a shield and a bow, and holds either the sword or the bow. The shield works only with the sword, only to
       the front, and breaks when it takes too much. Arrows stick in it. They are few, and come back slowly.
       How much one hurts depends on how far the bow was drawn.
    3. Each blow also pushes, more from above. So a king behind a shield can still be pushed off the top.
    4. A fight is about the right moment, and not about clicking fast. A shield stops a blow, and whoever struck it reels and is open for
       a moment. A blow out of a jump breaks the shield. A plain blow gets who jumps, and they land badly. Who strikes has the shield down for
       a moment, also when they strike at nothing. And one blow at a time: who was just struck is safe from the next sword for a blink.
    5. Who is beaten curls up and rolls down the hill. Nobody dies and nobody waits: what one loses is the way up. Whoever did it
       gets points, and more for a king. Who beats the king while standing at the top is the next one.
    6. The king can send a barrel down the slope now and then. It bowls over everybody in its way, and no shield helps. One jumps over it.

    Tense: up with the shield, slow and safe, or run? Two who fight each other below the top both help the king.
    The end: the sun goes down, and in the last part the crown counts double, so that nobody is too far behind.
    In teams the points count together, and nobody hurts their own team.
    Never: somebody beaten again while they roll or have just got up. Blood. A king whom nobody can get at.
  `,
  realm: 'castle',
  rating: 'everyone',
  players: { min: 1, max: 8, fill: 6 },
  modes: ['alone', 'teams'],
  duration: 180,
  use: [bounds({ radius: 26 }), archery({ hits: ['knight'], walls: true })],
  settings: {
    barrels: { type: 'boolean', label: 'The king can roll barrels', default: true },
  },
  controls: [
    { key: 'Click', label: 'Strike, out of a jump to break a shield. With the bow: hold to draw, let go to shoot' },
    { key: 'Right click', label: 'Hold up the shield: who strikes it is open for a moment' },
    { key: 'Q', label: 'Change between sword and bow' },
    { key: 'R', label: 'Roll a barrel down, as the king' },
  ],
  tags: ['king of the hill', 'archery', 'knights'],

  setup(game) {
    this.models(game);
    this.hill(game);
    game.spawnPoints = V.ring(22, 8, 0.1);
    game.state = {
      king: null,
      barrels: [],
      sum: 0,
      worth: 2,
      crown: game.spawn({ model: 'crown', pos: on(MID, 1.3), bob: 0.12, spin: 0.2 }),
      flag: game.spawn({ model: 'flag', pos: on(MID, -0.1), size: [1, 3.2, 0.12], solid: false, color: '#f1e6cf' }),
      ring: game.spawn({ shape: 'ring', pos: [0, high(TOP) + 0.08, 0], size: [TOP * 2, 0.06, TOP * 2], color: '#f1e6cf', mat: 'glow' }),
    };
    game.players.forEach((p, i) => {
      const color = this.color(game, p);
      Object.assign(p, { maxHp: 100, hp: 100 });
      p.data = { guard: GUARD, arrows: QUIVER, bow: false, up: false, roll: null, since: null, brace: 0, stood: 0, leapt: -9, plan: null, archer: i % 3 === 2 };
      p.data.shield = game.spawn({ model: 'crest', color, color2: '#f1e6cf' });
      // What an arrow has to meet.
      p.data.body = game.spawn({ shape: 'none', size: [0.9, 0.9, 0.9], tag: 'knight', data: { p } }).attach(p, [0, 0.45, 0]);
      this.carry(p);
      this.arm(p, false);
      const at = V.go(MID, V.turn(MID, game.spawnPoints[i % 8]), 29);
      game.spawn({ model: 'tent', pos: at, turn: V.turn(at, MID), color, color2: '#f1e6cf' });
    });
  },
  color: (game: Game, p: Player) => (p.team < 0 ? COLORS[game.players.indexOf(p) % 8] : game.teams[p.team].color),

  models(game: Game) {
    game.model('crown', {
      size: [0.62, 0.4, 0.62],
      parts: [
        cyl([0, 0.1, 0], [0.58, 0.18, 0.58], GOLD, { mat: 'metal' }),
        ...V.ring(0.25, 6).map(([x, , z]) => cone([x, 0.27, z], [0.17, 0.22, 0.17], GOLD, { mat: 'metal' })),
        ...V.ring(0.25, 6).map(([x, , z], i) => ball([x, 0.37, z], [0.08, 0.08, 0.08], i % 2 ? '#ff5b7f' : '#58c7f0')),
      ],
    });
    game.model('crest', {
      size: [0.86, 0.86, 0.16],
      parts: [
        cyl([0, 0.43, 0], [0.86, 0.08, 0.86], '#8d93a3', { turn: [90, 0, 0], mat: 'metal' }),
        cyl([0, 0.43, -0.02], [0.74, 0.09, 0.74], 'A', { turn: [90, 0, 0] }),
        box([0, 0.43, -0.045], [0.16, 0.7, 0.06], 'B'),
        box([0, 0.43, -0.045], [0.7, 0.16, 0.06], 'B'),
        ball([0, 0.43, -0.06], [0.2, 0.2, 0.14], GOLD, { mat: 'metal' }),
      ],
    });
    game.model('tent', {
      size: [3.2, 3.6, 3.2],
      solid: 'cyl',
      parts: [
        cyl([0, 0.85, 0], [2.8, 1.7, 2.8], 'B'),
        cone([0, 2.45, 0], [3.4, 1.6, 3.4], 'A'),
        box([0, 0.75, -1.36], [0.9, 1.5, 0.12], '#4a3b32'),
        ball([0, 3.3, 0], [0.24, 0.24, 0.24], GOLD),
      ],
    });
    // It lies across the way that it rolls.
    game.model('keg', {
      size: [1.3, 1, 1],
      parts: [
        cyl([0, 0.5, 0], [0.86, 1.3, 0.86], '#a4683c', { turn: [0, 0, 90] }),
        cyl([0, 0.5, 0], [1, 0.8, 1], '#b5794a', { turn: [0, 0, 90] }),
        ...[-0.42, 0.42].map((x) => cyl([x, 0.5, 0], [1.02, 0.1, 1.02], '#4b5160', { turn: [0, 0, 90], mat: 'metal' })),
        box([0, 0.96, 0], [0.5, 0.1, 0.16], '#f1e6cf'),
      ],
    });
    // A round step that nobody sees. Its only part is under the ground.
    game.model('step', { size: [1, 1, 1], solid: 'cyl', parts: [box([0, -2, 0], [0.01, 0.01, 0.01], '#6f9a4f')] });
  },

  /** One sees a smooth hill, and walks on small round steps in it. */
  hill(game: Game) {
    const green = '#7fae58';
    game.world({ ground: { color: '#86b05c' } });
    game.patches({ size: [130, 130], colors: ['#93bc68', '#7aa352', '#9cc471'], count: 60, wide: [8, 17] });
    game.spawn({ shape: 'sphere', pos: [0, HIGH - BALL * 2, 0], size: [BALL * 2, BALL * 2, BALL * 2], color: green });
    const rise = 0.2;
    let r = FOOT + 1;
    for (let y = rise; y <= HIGH + 0.01; y += rise) {
      while (r > 0.3 && high(r) < y - rise / 2) r -= 0.02;
      game.spawn({ model: 'step', pos: MID, size: [r * 2, y, r * 2] });
    }
    for (const { at, turn } of WALLS) game.block(on(at, -0.8), [3.4, 1.9, 0.6], '#9a9486', { turn, pattern: 'bricks' });
    for (const at of ROCKS) game.spawn({ model: 'rock', pos: on(at, -0.4), size: [1.8, 1.5, 1.6], turn: rand(360), color: '#8f8b80', solid: true });
    // Tufts and flowers show how steep it is.
    for (let i = 0; i < 46; i++) {
      const at = V.go(MID, rand(360), rand(TOP + 0.8, FOOT + 5));
      const bush = chance(0.25);
      game.spawn({
        model: bush ? 'bush' : 'flower',
        pos: on(at, -0.05),
        size: V.scale(bush ? [0.8, 0.5, 0.8] : [0.5, 0.45, 0.5], rand(0.7, 1.3)),
        solid: false,
        color: bush ? '#5f9a4a' : pick(['#ff8ad1', GOLD, '#f1e6cf']),
      });
    }
    game.scatter(['tree', 'tree', 'pine'], 46, { radius: 58, inner: 33, gap: 4, solid: false });
    for (const [i, [x, , z]] of V.ring(100, 7, 0, 0.3).entries())
      game.spawn({ shape: 'sphere', pos: [x, -22, z], size: [80, 30 + (i % 3) * 5, 60], color: pick(['#7aa35c', '#6b9656']) });
  },

  start(game) {
    game.banner('To the top!', { sub: 'The king of the hill gets points each second', color: GOLD, secs: 3 });
    // The sun goes down until the end.
    const secs = this.duration;
    game.world({
      sky: { top: '#5a4a9a', bottom: '#ffae70' },
      fog: { color: '#f2b083' },
      sun: { color: '#ffb070', intensity: 2.5 },
      ambient: { sky: '#ffd0c0', intensity: 1.1 },
      fade: secs,
    });
    game.finale(30, { text: 'The crown counts double!', sub: 'Until the sun is down', color: GOLD, sound: 'horn', music: { energy: 1, tempo: 132 } }, () => {
      game.state.worth = 4;
    });
    game.every(1.7, () => {
      for (const p of game.players) {
        if (p.data.bow && p.ammo < QUIVER) p.setAmmo(p.ammo + 1);
        else if (!p.data.bow) p.data.arrows = Math.min(QUIVER, p.data.arrows + 1);
      }
    });
  },

  // --- Sword, shield and bow ---
  arm(p: Player, bow: boolean) {
    const d = p.data;
    if (d.bow) d.arrows = p.ammo;
    d.bow = bow;
    p.give(bow ? { ...BOW, ammo: d.arrows } : SWORD);
  },
  /** The shield in front, or on the back. */
  carry(p: Player) {
    const { shield, up } = p.data;
    if (up) shield.attach(p, [0, 0.35, -0.62]);
    else shield.attach(p, [0, 0.42, 0.36], { turns: false });
    shield.turn = up ? 0 : 180;
  },
  /** In the air because of a jump, and not because of a step in the hill. */
  leaps: (game: Game, p: Player) => !p.onGround && game.time - p.data.leapt < 0.9,
  guards(game: Game, p: Player, dt: number) {
    const d = p.data;
    if (p.onGround) d.stood = game.time;
    // Who jumps is off the ground as soon as one hears of the key.
    if (p.input.jump && game.time - d.stood < 0.15) d.leapt = game.time;
    const reels = p.wait('reel') > 0;
    if (p.frozen !== reels) p.frozen = reels;
    const wants = p.input.secondary || d.brace > game.time;
    const up = wants && !p.input.primary && !d.bow && !d.roll && !p.wait('broken') && !p.wait('swung') && !p.wait('reel');
    if (!up) d.guard = Math.min(GUARD, d.guard + dt * 16);
    if (up === d.up) return;
    d.up = up;
    p.speed = up ? 0.6 : 1;
    this.carry(p);
    if (up) p.sound('click');
  },
  onAction(game, { player: p, action }) {
    const d = p.data;
    if (d.roll || !game.playing) return;
    if (action === 'primary' && !d.bow) p.effect('swung', 0.4);
    if (action === 'ability') this.arm(p, !d.bow);
    if (action === '1' || action === '2') this.arm(p, action === '2');
    if (action === 'secondary' && d.bow) p.tip('The shield needs the sword in your hand');
    if (action === 'secondary' && p.wait('broken')) p.tip('Your shield is broken for a moment');
    if (action === 'reload' && game.settings.barrels) this.barrel(game, p);
  },

  // --- Blows ---
  onHit(game, { player, by, damage }) {
    this.struck(game, player, by, damage, 6, true);
    return false;
  },
  onArrow(game, { player: by, thing, pull }) {
    const p = thing.data.p;
    if (p === by || by.mate(p) || !this.struck(game, p, by, ARROW.damage * pull, ARROW.push * pull)) return false;
    by.sound('ding', { volume: 0.5 });
    return true;
  },
  /** false: it did nothing, because nobody can hit them right now. */
  struck(game: Game, p: Player, by: Player, damage: number, push: number, blade = false) {
    const d = p.data;
    if (d.roll || p.wait('fresh') || !game.playing || (blade && p.wait('struck'))) return false;
    const leaps = blade && this.leaps(game, by);
    const dir = V.norm(V.sub(V.at(p), V.at(by)));
    // It is good to stand higher.
    if (by.pos[1] > p.pos[1] + 0.4) push *= 1.4;
    if (d.up && p.facing(by) > 0.3) {
      d.guard -= leaps ? GUARD : damage;
      p.push(V.scale(dir, push * 0.6));
      if (blade && !leaps) {
        by.effect('reel', REEL);
        by.push(V.scale(dir, -4));
        if (by.ready('told', 12)) by.tip('Blocked! A blow out of a jump breaks a shield');
      }
      game.fx('sparks', V.add(V.go(p.pos, p.turn, 0.7), [0, 0.8, 0]), { color: GOLD, size: 0.6, sound: 'hammer', volume: 0.5 });
      if (d.guard > 0) return true;
      d.guard = 0;
      p.effect('broken', 5);
      p.tip('Your shield is broken for a moment');
      game.sound('crack', p);
      return true;
    }
    d.hurt = game.time;
    if (blade) p.effect('struck', 0.45);
    if (p.wait('reel')) damage *= OPEN;
    if (this.leaps(game, p)) p.effect('reel', 0.5);
    p.hp = Math.max(1, p.hp - damage);
    if (p.hp <= 1) {
      this.beaten(game, p, by, dir);
      return true;
    }
    p.push(V.scale(dir, push));
    game.sound('hurt', p, { volume: 0.6 });
    p.shake(0.3);
    return true;
  },

  // --- Down the hill ---
  beaten(game: Game, p: Player, by: Player, dir: Point) {
    const s = game.state;
    const king = s.king === p;
    // Down is away from the middle. Right at the top it is where the blow went.
    const down = far(p) > 1.5 ? V.norm(V.add(V.norm(V.at(p)), V.scale(dir, 0.4))) : V.norm(V.at(dir));
    p.effect('reel', 0);
    p.data.roll = { dir: down, end: game.time + 3.2 };
    p.stun(0.5);
    p.pose = 'curl';
    p.grip = 0.15;
    p.push(V.add(V.scale(down, 9), [0, 3, 0]));
    game.fx('dust', p, { sound: 'whoosh' });
    by.gain(king ? 3 : 1, king ? 'for the king' : '');
    game.feed(by.name + (king ? ' has thrown the king off the hill: ' : ' sent down ') + p.name);
    if (king) this.crown(game, far(by) < TOP && !by.data.roll ? by : null);
  },
  rolling(game: Game, p: Player) {
    const { roll, body } = p.data;
    if (far(p) < FOOT + 1.5 && game.time < roll.end) {
      if (!p.ready('push', 0.2)) return;
      p.stun(0.5);
      const dir = far(p) > 2 ? V.norm(V.add(roll.dir, V.norm(V.at(p)))) : roll.dir;
      const more = 9.5 - V.dot(p.vel, dir);
      if (more > 0) p.push(V.scale(dir, more));
      return void game.fx('dust', p, { size: 0.6 });
    }
    p.data.roll = null;
    Object.assign(p, { pose: 'stand', grip: 1, hp: 100 });
    p.effect('fresh', 1.5);
    p.data.guard = GUARD;
    for (const t of body.data.arrows ?? []) t.remove();
    body.data.arrows = [];
    if (p.isBot) p.data.archer = chance(0.35);
  },

  // --- The king ---
  crown(game: Game, p: Player | null) {
    const s = game.state;
    if (s.king) s.king.glow = null;
    s.king = p;
    s.sum = 0;
    const color = p ? this.color(game, p) : '#f1e6cf';
    s.flag.color = s.ring.color = color;
    if (!p) {
      s.crown.attach(null);
      s.crown.pos = on(MID, 1.3);
      return;
    }
    s.crown.attach(p, [0, 1.72, 0]);
    p.glow = GOLD;
    // A new king is fresh, or nobody would stay one for long. But not again for a step out of the ring and back.
    if (p.ready('crowned', 15)) {
      p.hp = 100;
      p.data.guard = GUARD;
      p.effect('broken', 0);
      p.effect('fresh', 2);
      p.effect('barrel', 3);
    }
    p.banner('You are the king!', { sub: 'Stay in the ring', color: GOLD, secs: 1.8 });
    game.feed(p.name + ' is the king of the hill');
    game.sound('fanfare', p, { volume: 0.6 });
    game.fx('ring', on(MID, 0.2), { color, size: TOP });
  },
  reign(game: Game, dt: number) {
    const s = game.state;
    for (const p of game.players) {
      const there = far(p) < TOP && !p.data.roll;
      p.data.since = there ? (p.data.since ?? game.time) : null;
    }
    if (s.king && (s.king.data.roll || far(s.king) > TOP + 0.5)) this.crown(game, null);
    // Who has been there for longest is next.
    if (!s.king) {
      const next = best(
        game.players.filter((p) => p.data.since !== null),
        (p) => -p.data.since,
      );
      if (next) this.crown(game, next);
    }
    if (!s.king || (s.sum += dt) < 1) return;
    s.sum -= 1;
    s.king.score += s.worth;
    s.king.sound('coin', { volume: 0.3 });
  },

  // --- Barrels ---
  barrel(game: Game, p: Player) {
    if (game.state.king !== p) return p.tip('Only the king has barrels');
    if (!p.ready('barrel', 8)) return;
    const dir = V.dir(p.data.aim ?? p.turn);
    p.data.aim = null;
    const at = V.go(V.at(p), dir, 1.2);
    game.state.barrels.push({
      by: p,
      dir,
      at,
      v: 6,
      gone: 0,
      hit: new Set(),
      thing: game.spawn({ model: 'keg', pos: on(at), turn: V.turn(dir), solid: false }),
    });
    p.act('thrust');
    game.sound('hoof', p);
  },
  /** One step of a barrel. false when it is gone. */
  rolls(game: Game, b, dt: number) {
    const steep = (high(far(b.at)) - high(far(V.go(b.at, b.dir, 0.5)))) / 0.5;
    b.v = clamp(b.v + (steep * 13 - 1.5) * dt, 3, 14);
    b.at = V.go(b.at, b.dir, b.v * dt);
    b.gone += b.v * dt;
    // It turns around its middle, but a tilt goes around the middle of its bottom.
    const a = -b.gone / 0.5;
    const mid = on(b.at, 0.5);
    b.thing.moveTo(V.sub(V.go(mid, b.dir, Math.sin(a) * 0.5), [0, Math.cos(a) * 0.5, 0]), dt);
    b.thing.tilt = [((a * 180) / Math.PI) % 360, 0, 0];
    for (const p of game.players) {
      if (p === b.by || p.mate(b.by) || p.data.roll || p.wait('fresh') || b.hit.has(p)) continue;
      // Who jumps gets over it.
      if (V.flat(p, b.at) > 1.05 || p.pos[1] > mid[1] + 0.25) continue;
      b.hit.add(p);
      game.sound('punch', p);
      this.beaten(game, p, b.by, b.dir);
    }
    if (far(b.at) < 24 && ![...WALLS.map((w) => w.at), ...ROCKS].some((o) => V.flat(o, b.at) < 1.3)) return true;
    game.fx('dust', b.thing, { sound: 'break', volume: 0.6 });
    b.thing.remove();
    return false;
  },

  tick(game, dt) {
    const s = game.state;
    if (!game.playing) return;
    for (const p of game.players) {
      if (p.data.roll) this.rolling(game, p);
      this.guards(game, p, dt);
      if (!p.data.roll && game.time - (p.data.hurt ?? 0) > 5) p.heal(12 * dt);
    }
    this.reign(game, dt);
    s.barrels = s.barrels.filter((b) => this.rolls(game, b, dt));
  },

  onTimeUp(game) {
    game.end({ reason: 'The sun is down' });
  },

  hud(game, p) {
    const d = p.data;
    const { king, worth } = game.state;
    const mine = king === p;
    const wait = Math.ceil(p.wait('barrel'));
    return {
      objective: mine
        ? 'You are the king! Stay in the ring' + (worth > 2 ? '. The crown counts double' : '')
        : !king
          ? 'Nobody has the crown: get to the top!'
          : p.mate(king)
            ? 'Protect your king, ' + king.name
            : 'Throw ' + king.name + ' off the hill',
      bars:
        d.up || d.guard < GUARD ? [{ label: p.wait('broken') ? 'Shield is broken' : 'Shield', value: Math.max(0, d.guard), max: GUARD, color: '#8fd0ff' }] : [],
      slots: [
        { key: '1', label: 'Sword and shield', active: !d.bow },
        { key: '2', label: 'Bow', active: !!d.bow, count: d.bow ? p.ammo : d.arrows },
      ],
      off: {
        'Right click': d.bow ? 'The shield needs the sword in your hand' : p.wait('broken') ? 'Your shield is broken for a moment' : null,
        R: !game.settings.barrels
          ? 'There are no barrels in this match'
          : !mine
            ? 'Only the king has barrels'
            : wait > 0 && 'The next barrel comes in ' + wait + ' s',
      },
    };
  },

  /** A bot does one thing at a time, long enough to be read: strike, stand behind the shield, or jump at a shield. */
  duel(game: Game, p: Player, foe: Player) {
    const d = p.data;
    const open = foe.wait('reel') > 0;
    if (!d.plan || d.plan.end < game.time || d.plan.foe !== foe || (open && d.plan.does !== 'strike')) {
      // Not everybody at once.
      const busy = game.players.filter((o) => o !== p && o.isBot && o.data.plan?.foe === foe && o.data.plan.end > game.time && o.data.plan.does !== 'guard');
      const guards = !p.wait('broken') && d.guard > 30;
      const does = open ? 'strike' : busy.length > 1 && guards ? 'guard' : foe.data.up && chance(0.5) ? 'leap' : guards && chance(0.45) ? 'guard' : 'strike';
      d.plan = { foe, does, end: game.time + rand(0.7, 1.3) };
    }
    const { does, end } = d.plan;
    d.brace = does === 'guard' ? end : 0;
    if (does === 'strike') return p.attack(foe, { error: 8, delay: open ? 0.1 : 0.3 });
    if (does === 'leap' && this.leaps(game, p)) return p.attack(foe, { error: 8, delay: 0 });
    p.attack(null);
    p.lookAt(foe);
    if (does === 'leap' && p.onGround && p.distance(foe) < 2.6 && p.ready('leap', 1.2)) {
      d.leapt = game.time;
      p.press('jump');
    }
  },

  bot(game, p) {
    const d = p.data;
    if (d.roll) return;
    const { king, barrels } = game.state;
    const foes = p.foes().filter((o) => !o.data.roll);
    const near = foes[0];
    const close = near && p.distance(near) < 3.2;
    if (barrels.some((b) => b.by !== p && V.flat(b.at, p) < 3) && p.ready('hop', 0.8) && chance(0.45)) p.press('jump');
    // An archer goes on as long as nobody is near, and there are arrows.
    const prey = king && !p.mate(king) && king !== p ? king : near;
    const shoots = d.archer && king !== p && prey && !close && (d.bow ? p.ammo : d.arrows - 2) > 0;
    if (shoots !== d.bow) this.arm(p, shoots);
    if (shoots) {
      p.attack(prey, { error: 3, delay: 0.25 });
      const away = V.flat(p, prey);
      if (away > 15 || !p.canSee(prey)) p.goTo(prey, { near: 9, run: true });
      else if (away < 8) p.flee(prey);
      else p.wander({ around: p.pos, radius: 3 });
      return;
    }
    if (close) this.duel(game, p, near);
    else p.attack(null);
    if (king === p) {
      const below = foes.find((o) => far(o) > TOP && p.distance(o) > 3 && p.distance(o) < 12);
      if (below && game.settings.barrels && !p.wait('barrel') && chance(0.3)) {
        d.aim = V.turn(p, below) + rand(-7, 7);
        p.press('reload', below);
      }
      if (!close && foes.some((o) => o.data.bow) && chance(0.3)) d.brace = game.time + 1;
      return p.goTo(close && far(near) < TOP - 0.5 ? near : MID, { near: 1 });
    }
    // Up with the shield when somebody shoots, but not all the way.
    if (!close && far(p) < FOOT && far(p) > TOP && foes.some((o) => o.data.bow && o.facing(p) > 0.95) && p.ready('brace', 4))
      d.brace = game.time + rand(0.8, 1.6);
    const to = king && !p.mate(king) ? king : close ? near : MID;
    p.goTo(to, { near: to === MID ? 2 : 1.4, run: true });
  },
});
