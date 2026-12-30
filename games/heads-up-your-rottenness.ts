// Heads Up, Your Rottenness: a giant zombie wizard king against everybody else. Only his head can be hurt.
/** Who with this name is here is always the king. Without them, everybody takes turns. */
const STAR = 'thomsl';
const [GREEN, PURPLE, PINK, GOLD, RED] = ['#7dff6b', '#b46bff', '#ff8fd0', '#ffd23f', '#ff5d3d'];
const [STONE, PALE] = ['#8f8792', '#a59a93'];
const THRONE = [0, 0.1, -15, 180];
const BIG = 2.7;
/** By the number of heroes. They get up again, so each one more counts for more. */
const KING_HP = [90, 180, 290, 470, 600, 800, 1030];
const HEAL = 3; // seconds that he prays
const FURY = 0.35; // below this share of his health
const ROBE: Partial<Look> = {
  ...{ skin: '#8fc27a', shirt: '#5b3a86', pants: '#3a2a55', accent: GOLD, hairColor: '#4c6b45' },
  ...{ hair: 'spiky', hat: 'crown', face: 'grumpy', back: 'cape', outfit: 'plain', shape: 'normal' },
};
/** What the king can do: the button, and the seconds between two. */
const SPELLS = [
  { name: 'fire', action: 'primary', key: 'Click', label: 'Fire', color: GREEN, every: 0.45 },
  { name: 'storm', action: 'secondary', key: 'Right click', label: 'Lightning', color: PURPLE, every: 9 },
  { name: 'heal', action: 'ability', key: 'Q', label: 'Heal', color: PINK, every: 8 },
];
/** Walls to hide behind, on the right side. The left one is the same. x, z, width, height, depth. */
const WALLS = [
  [9, 5, 5, 2.6, 0.9],
  [9, -6, 5, 2.6, 0.9],
  [15, 0, 0.9, 2.2, 5],
  [4.5, 11, 3.4, 1.2, 0.9],
  [4.5, -11, 3.4, 1.2, 0.9],
  [23, 0, 0.8, 3.4, 38],
];
type Ball = { thing: Thing; at: Pos; dir: Pos; until: number };

const KINGS = 'Only the zombie king can do that';

defineGame({
  name: 'Heads Up, Your Rottenness',
  author: 'thomsl',
  about:
    'A giant zombie wizard king against everybody else. Only shots at his head hurt him, and one of them breaks his healing spell. Help up who is on the floor: when all of you lie there, he has won. Is thomsl here? Then thomsl is the king!',
  story: `
    One of you is a giant zombie wizard king in the yard of his castle, all the others are heroes with pistols.
    Aim: the heroes shoot at his head until he falls. The king knocks them all down, or holds out until the time is up.

    1. Each round begins with the king at his throne and the heroes at the other end. Walls and gravestones stand between them.
    2. He throws balls of fire that burst, calls lightning under everybody at once, and shakes the ground when he lands from a jump.
    3. When he is hurt he can pray and heal. He stands still then, and a shot at his head breaks the spell and hurts him more.
    4. Low on health he gets furious, and his fire comes faster.
    5. Who has no health left sits on the floor. A friend who stays close gets them up again, and after a while they get up alone.

    Tense: help up a friend, or go on shooting while he heals? For the king: heal now, or first hide from them?
    The end: the king falls and all heroes score, or he scores alone, and more. Also points for breaking a spell, for helping,
    and for the best aim. After all rounds the most points win.
    If the player thomsl is here, they are always the king. Else, or if the host wants it so, everybody is the king equally often.
    Never: a shot at his body that hurts him. Heroes who hurt each other. Lightning without a circle that one can run out of.
  `,
  realm: 'castle',
  costume: 'ranger',
  rating: '12',
  music: 'boss',
  players: { min: 2, max: 8, fill: 6 },
  use: [
    bounds({ size: [44, 40] }),
    rounds({ count: 5, seconds: 60, pause: 4, ready: 3, sub: 'Aim for the head!', reason: 'The castle is quiet again' }),
    rescue({ alone: 14 }),
  ],
  settings: {
    king: { type: 'choice', label: 'The zombie king is', default: STAR, options: [STAR, 'taking turns'] },
    health: { type: 'number', label: 'Health of the king, in percent', default: 100, min: 40, max: 250, step: 10 },
  },
  controls: [
    { key: 'Click', label: 'Shoot at the head (king: throw fire)' },
    { key: 'Right click', label: 'Lightning under everybody (king)' },
    { key: 'Q', label: 'Heal yourself (king)' },
    { key: 'Space', label: 'Jump (king: shakes the ground)' },
    { key: 'R', label: 'Reload' },
  ],
  tags: ['prototype', 'shooter', 'one against all', 'boss'],

  setup(game) {
    const n = game.players.length;
    // People come before bots.
    game.state = { king: null, balls: [], turns: game.players.toSorted((a, b) => +a.isBot - +b.isBot) };
    // Everybody is the king equally often.
    if (!this.star(game)) game.rounds = Math.ceil(game.rounds / n) * n;
    for (const p of game.players) this.onDress(game, { player: p });
    this.castle(game);
  },
  castle(game: Game) {
    game.world({
      sky: { top: '#2b2450', bottom: '#e08a6a', stars: true },
      fog: { color: '#8d6a86', near: 40, far: 110 },
      sun: { color: '#ffc08a', intensity: 1.4 },
      air: 'fireflies',
    });
    const { box, cyl } = PART;
    const stone = [box([0, 0.5, 0], [1.1, 1, 0.35], 'A'), cyl([0, 0.98, 0], [1.1, 0.35, 1.04], 'A', { turn: [90, 0, 0] })];
    game.models({ gravestone: [[1.3, 1.5, 0.45], ...stone, box([0, 0.08, 0], [1.3, 0.16, 0.45], '#6d7480')] }, { solid: 'box' });
    game.spawn({ shape: 'cyl', pos: [0, 0, 0], size: [15, 0.04, 15], color: PALE, pattern: 'tiles' });
    game.spawn({ model: 'well', pos: [0, 0, 0] });
    for (const k of [-1, 1]) {
      for (const [x, z, w, h, d] of WALLS) game.block([k * x, 0, z], [w, h, d], h < 2 ? PALE : STONE, { pattern: 'bricks' });
      game.block([0, 0, k * 21], [42, 3.4, 0.8], STONE, { pattern: 'bricks' });
      for (const z of [-1, 1]) {
        game.block([k * 23, 0, z * 21], [4, 9, 4], STONE, { shape: 'cyl', pattern: 'bricks' });
        game.spawn({ shape: 'cone', pos: [k * 23, 9, z * 21], size: [5.4, 4, 5.4], color: '#6b4a8c' });
        game.spawn({ model: 'torch', pos: [k * 11.8, 0, z * 5.5], light: { color: '#ffb35c', power: 8, range: 9 } });
      }
    }
    const avoid = [THRONE, [0, 0, 16]].map((at) => ({ at, radius: 7 }));
    game.scatter('gravestone', 14, { radius: 18, inner: 7, gap: 3.4, avoid, color: '#9aa2ad' });
    game.scatter(['mushroom', 'flower', 'bush'], 24, { radius: 19, inner: 7, gap: 1.8, avoid });
    game.scatter(['deadtree', 'pine'], 34, { radius: 52, inner: 34, gap: 4 });
  },

  // --- Who is who ---
  star: (game: Game) => (game.settings.king === STAR ? game.players.find((p) => p.name.trim().toLowerCase() === STAR) : undefined),
  /** The king of this round. */
  crowned(game: Game): Player {
    const { turns } = game.state;
    return this.star(game) ?? turns[Math.max(0, game.round - 1) % turns.length];
  },
  heroes: (game: Game) => game.players.filter((p) => p !== game.state.king),
  standing: (game: Game) => game.players.filter((p) => p !== game.state.king && !p.down),
  onDress(game, { player: p }) {
    // Who leaves as the king has the robe on, and the bot that goes on keeps the look from before.
    p.data.look = (p.isBot && p.data.look) || p.look;
    if (p === game.state.king) p.look = { ...p.look, ...ROBE };
  },
  spawnPoint(game, p) {
    // It is asked before onRound.
    const king = this.crowned(game);
    if (p === king) return THRONE;
    const list = game.players.filter((o) => o !== king);
    return [(list.indexOf(p) - (list.length - 1) / 2) * 2.4, 0.1, 16, 0];
  },

  onRound(game) {
    const king: Player = (game.state.king = this.crowned(game));
    const n = game.players.length - 1;
    for (const p of game.players) {
      p.effect(null);
      Object.assign(p, { role: 'hero', scale: 1, speed: 1, jump: 1, glow: null, look: p.data.look, ghost: false });
      p.data.heads = 0;
      if (p === king) continue;
      p.maxHp = p.hp = Math.round(130 + 420 / n);
      p.give({ kind: 'gun', model: 'pistol', damage: 0, ammo: 8, reload: 1.3, range: 60, cooldown: 0.35, spread: 0.4, color: '#ffe14d' });
      p.banner('Aim for the head!', { sub: king.name + ' is the zombie king', color: GOLD, secs: 3 });
    }
    king.give(null);
    Object.assign(king, { role: 'king', scale: BIG, speed: 0.95, jump: 1.6, glow: GREEN, look: { ...king.data.look, ...ROBE } });
    king.maxHp = king.hp = Math.round(KING_HP[n - 1] * (game.settings.health / 100));
    king.banner('You are the zombie king', { sub: 'Knock them all down, and protect your head', color: GREEN, secs: 4 });
  },
  onGo(game) {
    // A moment before the first lightning.
    game.state.king.ready('storm', 5);
    // Shorter rounds for many people, or it takes too long until everybody was the king.
    if (game.rounds > 5) game.setTimer(game.settings.seconds * 0.75);
  },
  onRoundEnd(game) {
    const s = game.state;
    for (const b of s.balls) b.thing.remove();
    s.balls = [];
    game.clear('storm');
    this.stopHealing(s.king);
    // Alone one is always the best. Shuffled, or the first in the list wins every tie.
    const first = best(shuffle(this.heroes(game)), (p: Player) => p.data.heads);
    if (first?.data.heads && game.players.length > 2) first.gain(2, 'for the best aim');
  },
  onTimeUp(game) {
    if (game.live) this.kingWins(game, 'The zombie king is still standing');
  },
  kingWins(game: Game, text: string) {
    const { king } = game.state;
    king.emote('laugh', 3);
    game.sound('roar');
    game.endRound({ winners: [king], points: 8, text, color: GREEN });
  },
  onDeath(game, { player }) {
    if (!game.live || player !== game.state.king) return;
    game.slow(0.3, 1.5);
    game.fx('confetti', player, { size: 3 });
    game.endRound({ winners: this.heroes(game), points: 3, text: 'The zombie king is defeated!', color: GOLD });
  },

  // --- Shots: only the head counts ---
  onHit: (game, { by }) => by === game.state.king,
  onShot(game, { player: p, pos, target }) {
    const { king } = game.state;
    if (!game.live || target !== king) return;
    if (pos[1] < king.pos[1] + (king.crouching ? 0.7 : 1) * king.scale) {
      game.fx('dust', pos, { color: '#8fc27a' });
      p.sound('click');
      if (p.ready('hint', 4)) p.tip('That only tickles him. Aim for the head!');
      return;
    }
    const broken = king.wait('healing') > 0;
    if (broken) {
      this.stopHealing(king);
      p.gain(1, 'for breaking the spell');
      game.banner(p.name + ' breaks the healing spell!', { color: GOLD, secs: 1.6 });
      game.sound('break', king);
    }
    game.fx('sparks', pos, { color: GOLD, size: broken ? 2 : 1 });
    p.sound('ding');
    p.data.heads++;
    king.shake(0.3);
    if (king.ready('ouch', 3)) king.say(pick(['My crown!', 'Ouch, my brain!', 'Not the head!', 'I just combed that!']));
    king.damage(broken ? 25 : 10, p, 'headshot');
    if (!this.furious(king) || !king.ready('fury', 60)) return;
    king.glow = RED;
    game.banner('Now he is furious!', { sub: 'His fire comes twice as fast', color: RED, secs: 2 });
    game.sound('roar');
  },
  furious: (king: Player) => king.alive && king.hp < king.maxHp * FURY,

  // --- Spells ---
  onAction(game, { player: p, action }) {
    const spell = SPELLS.find((o) => o.action === action);
    if (!spell || !game.live || p !== game.state.king || p.wait('healing')) return;
    if (spell.name === 'heal' && p.hp >= p.maxHp) return p.tip('You are as healthy as a zombie can be');
    if (p.ready(spell.name, this.furious(p) && spell.name === 'fire' ? spell.every / 2 : spell.every)) this[spell.name](game, p);
  },
  fire(game: Game, p: Player) {
    const hand = V.add(p.pos, [0, 1.1 * p.scale, 0]);
    p.act('thrust');
    // The eyes of a bot are not as high as those of a giant.
    const dir = V.norm(V.sub(p.isBot ? p.data.aim : p.aim(60).pos, hand));
    const at = V.go(hand, dir, 1.5);
    const thing = game.spawn({
      shape: 'sphere',
      pos: at,
      size: [0.8, 0.8, 0.8],
      color: GREEN,
      mat: 'glow',
      trail: GREEN,
      light: { color: GREEN, power: 8, range: 7 },
    });
    game.state.balls.push({ thing, at, dir, until: game.time + 3 });
    game.sound('whoosh', p);
  },
  /** One step of a ball of fire. false when it has burst. */
  fly(game: Game, b: Ball, dt: number) {
    const wall = game.raycast(b.at, b.dir, 17 * dt + 0.3, { solid: true });
    b.at = wall ? wall.pos : V.go(b.at, b.dir, 17 * dt);
    b.thing.pos = b.at;
    const met = this.standing(game).some((p: Player) => V.dist(V.add(p.pos, [0, 0.8, 0]), b.at) < 1.1);
    if (!met && !wall && b.at[1] > 0.2 && game.time < b.until) return true;
    b.thing.remove();
    game.fx('explosion', b.at, { color: GREEN, size: 1.2, sound: 'explosion', volume: 0.5 });
    this.hurt(game, b.at, 2.6, 28, 6);
    return false;
  },
  /** A circle under everybody, and a moment to run out of it. */
  storm(game: Game, king: Player) {
    king.say('Thunder!');
    king.act('cast', 1.3);
    game.fx('charge', V.add(king.pos, [0, 2.3 * king.scale, 0]), { color: PURPLE, size: 1.6 });
    game.sound('thunder');
    for (const p of this.standing(game)) {
      const at = V.at(p, 0.06);
      const ring = game.spawn({ shape: 'cyl', pos: at, size: [4.4, 0.05, 4.4], color: PURPLE, mat: 'glow', tag: 'storm' });
      p.tip('Get out of the circle!');
      game.inRound.after(1.3, () => {
        ring.remove();
        game.fx('lightning', at, { color: PURPLE, size: 2, to: V.at(at, 14), sound: 'crack' });
        this.hurt(game, V.at(at, 0.8), 2.2, 80, 4);
      });
    }
  },
  heal(game: Game, king: Player) {
    king.effect('healing', HEAL);
    Object.assign(king, { frozen: true, glow: PINK });
    king.emote('pray', HEAL);
    game.sound('powerup', king);
    game.banner('The king is healing!', { sub: 'A shot at his head breaks the spell', color: PINK, secs: 1.8 });
  },
  stopHealing(king: Player) {
    king.effect('healing', 0);
    Object.assign(king, { frozen: false, glow: this.furious(king) ? RED : GREEN });
  },
  onLand(game, { player, speed }) {
    if (!game.live || player !== game.state.king || speed < 7 || !player.ready('slam', 3)) return;
    game.fx('ring', player, { color: GREEN, size: 4, sound: 'bigshot', volume: 0.5 });
    game.fx('dust', player, { size: 2 });
    this.hurt(game, player.pos, 4.5, 15, 10);
  },
  /** Hurts and pushes the heroes around a place. Nobody is out for good, but all at once is the end. */
  hurt(game: Game, at: Point, radius: number, damage: number, push: number) {
    const { king } = game.state;
    for (const p of this.standing(game)) {
      const far = V.dist(V.add(p.pos, [0, 0.8, 0]), at);
      if (!game.live || far > radius) continue;
      // Less at the edge.
      const hurts = damage * (1 - (0.6 * far) / radius);
      const falls = p.hp <= hurts;
      p.shake(0.6);
      p.hit({ by: king, dir: V.sub(p.pos, at), push, up: 3, damage: falls ? 0 : hurts, sound: 'hurt', how: 'magic' });
      if (!falls) continue;
      game.fall(p);
      Object.assign(p, { hp: 1, ghost: true, glow: RED });
      game.feed(king.name + ' has knocked down ' + p.name);
      if (!this.standing(game).length) this.kingWins(game, 'Nobody is left on their feet');
    }
  },
  onRise(game, { player: p, friend }) {
    Object.assign(p, { hp: p.maxHp * 0.6, ghost: false, glow: null });
    if (game.live) friend?.gain(1, 'for helping ' + p.name);
  },

  tick(game, dt) {
    const s = game.state;
    if (!game.live) return;
    s.balls = s.balls.filter((b: Ball) => game.live && this.fly(game, b, dt));
    const { king } = s;
    if (king.glow !== PINK) return;
    if (!king.wait('healing')) return this.stopHealing(king);
    king.heal(king.maxHp * 0.13 * dt);
    if (king.ready('hearts', 0.5)) {
      game.fx('hearts', V.add(king.pos, [0, 2, 0]));
      game.fx('pillar', king, { color: PINK, size: king.scale });
    }
  },

  hud(game, p) {
    const { king } = game.state;
    if (!king) return;
    const bars = [{ label: 'Zombie king', value: Math.max(0, Math.round(king.hp)), max: king.maxHp, color: king.glow ?? GREEN }];
    if (p === king) {
      const slots = SPELLS.map(({ name, key, label, color, every }) => {
        const left = Math.ceil(p.wait(name));
        return { key, label: left && every > 1 ? label + ' ' + left : label, color, active: !left };
      });
      return { objective: 'Knock them all down, or hold out until the time is up', slots, crosshair: true, off: { R: 'Magic needs no reloading' } };
    }
    const friend = this.heroes(game).find((o: Player) => o !== p && o.down);
    const job = friend ? 'Help ' + friend.name + ' up, or go on shooting' : 'Shoot the zombie king in the head';
    return {
      objective: p.down ? 'A friend can help you up' : king.wait('healing') ? 'He is healing: hit his head now!' : job,
      bars,
      off: { 'Right click': KINGS, Q: KINGS },
    };
  },

  // --- Bots ---
  bot(game, p) {
    const { king } = game.state;
    if (!game.live) return p.stop();
    if (p === king) return this.rule(game, p);
    if (p.down) return;
    const head = V.add(king.pos, [0, 1.3 * king.scale, 0]);
    const far = V.flat(p, king);
    const sees = p.canSee(head);
    const off = 0.35 + far * 0.035;
    if (sees) p.press('primary', V.add(head, [rand(-off, off), rand(-off, off), rand(-off, off)]));
    // It takes them a moment to see the circle, and some are too slow.
    const ring = game.find('storm').find((t) => V.flat(t, p) < 2.6);
    if (ring && (p.arrived || chance(0.25))) return p.flee(ring, { run: true });
    if (far < 6) return p.flee(king, { run: true });
    const friend = p.claim(this.heroes(game).filter((o: Player) => o.down && V.flat(o, king) > 5));
    if (friend) return p.goTo(friend, { run: true, near: 1 });
    if (far > 17 || !sees) return p.goTo(king, { run: true, near: 9 });
    p.wander({ around: p, radius: 5, run: chance(0.5) });
  },
  rule(game: Game, p: Player) {
    if (p.wait('healing')) return;
    const heroes = this.standing(game);
    const seen = heroes.filter((o: Player) => p.canSee(o));
    const foe: Player | null = p.nearest(seen) ?? p.nearest(heroes);
    if (!foe) return p.stop();
    // It heals best where nobody sees it.
    if (p.hp < p.maxHp * 0.6 && !p.wait('heal') && chance(seen.length ? 0.06 : 0.6)) return p.press('ability');
    if (!p.wait('storm') && chance(0.1)) return p.press('secondary');
    const far = p.distance(foe);
    p.goTo(foe, { near: 5, run: far > 12 });
    if (far < 6 && chance(0.06)) p.press('jump');
    if (!seen.length || p.wait('fire') || chance(0.3)) return;
    p.data.aim = V.add(foe.pos, [rand(-1.5, 1.5), 0.7, rand(-1.5, 1.5)]);
    p.press('primary', p.data.aim);
  },
});
