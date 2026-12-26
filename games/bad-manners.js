// Bad Manners: a brawl at a fancy dinner, on a floor that falls apart.
// Shoving is fine. Bumping into somebody without saying pardon is not.
const TILE = 2.8;
const N = 8;

defineGame({
  name: 'Bad Manners',
  about:
    'A very formal dinner on a floor that falls apart. Shove your friends off the edge, throw the furniture, and be the last guest standing. But if you bump into somebody, bow and apologise, or it costs you a point.',
  realm: 'manor',
  players: { min: 1, max: 8, fill: 6 },
  duration: 0,
  rating: 'everyone',
  use: [
    rounds({
      count: 3,
      last: true,
      points: 5,
      reason: 'Dinner is over',
      sub: ['Dinner is served', 'Mind the floor', 'Elbows off the table', 'The soup is getting cold'],
    }),
    floor({
      tile: TILE,
      size: [N, N],
      every: (game) => ({ politely: 2.6, briskly: 1.7, rudely: 1.05 })[game.settings.pace],
      after: 1.7,
      warn: '#d9482b',
      look: (x, z, i, j) =>
        Math.abs(x) < 3 && Math.abs(z) < 9 ? { color: '#8c2f3f', pattern: 'carpet' } : { color: (i + j) % 2 ? '#7a4e2f' : '#8d5d39', pattern: 'planks' },
    }),
    credit({ points: 2, text: (by, who) => by + ' showed ' + who + ' the door (+2)', alone: (who) => who + ' left the table' }),
  ],
  settings: {
    pace: { type: 'choice', label: 'The floor falls', default: 'briskly', options: ['politely', 'briskly', 'rudely'] },
    manners: { type: 'boolean', label: 'Apologies required', default: true },
    furniture: { type: 'number', label: 'Chairs', default: 14, min: 0, max: 30, step: 1 },
  },
  controls: [
    { key: 'Click', label: 'Shove, or throw what you hold' },
    { key: 'E', label: 'Pick up a chair, a bottle or the cake' },
    { key: 'F', label: 'Bow: "Pardon me!" after a bump' },
  ],
  tags: ['brawl', 'party'],

  setup(game) {
    game.killY = -7;
    game.spawnPoints = Array.from({ length: 8 }, (_, i) => V.circle(7, i + 0.5, 8, 0.1));
    // The rest of the house floats around the room.
    const edge = (N * TILE) / 2 + 2.2;
    for (let i = 0; i < 4; i++) {
      const turn = i * 90;
      const d = V.dir(turn);
      const side = [d[2], 0, -d[0]];
      for (const k of [-10, -3.4, 3.4, 10]) {
        const p = [d[0] * edge + side[0] * k, -3, d[2] * edge + side[2] * k];
        game.spawn({ shape: 'cyl', pos: p, size: [1, 10, 1], color: '#f3e9d8' });
        game.spawn({ shape: 'box', pos: [p[0], 7, p[2]], size: [1.5, 0.5, 1.5], color: '#c9a227', mat: 'metal' });
      }
      const wide = i % 2 ? [0.7, 0.7, 26] : [26, 0.7, 0.7];
      game.spawn({ pos: [d[0] * edge, 7.5, d[2] * edge], size: wide, color: '#7b2d3b' });
      for (const k of [-6.7, 0, 6.7])
        game.spawn({
          model: 'painting',
          pos: [d[0] * (edge + 0.2) + side[0] * k, 2.2, d[2] * (edge + 0.2) + side[2] * k],
          turn,
          size: [2.6, 3, 0.15],
          color: pick(['#2f4b45', '#5a3825', '#7b2d3b', '#31456b']),
          color2: '#c9a227',
        });
    }
    for (const [x, z] of [
      [-5, -5],
      [5, 5],
      [-5, 5],
      [5, -5],
    ])
      game.spawn({ model: 'chandelier', pos: [x, 5.4, z], light: { color: '#ffcf8a', power: 6, range: 14 } });
    this.lay(game);
  },

  /** The table, and the chairs along it. */
  lay(game) {
    for (const t of game.find('room')) t.remove();
    for (const z of [-5.6, 0, 5.6]) {
      const table = game.spawn({ model: 'table', pos: [0, 0, z], size: [2.2, 0.85, 3.6], color: '#f7f1e6', color2: '#5a3825', tag: 'room' });
      game.spawn({ model: 'candelabra', pos: [0, 0.85, z], on: table, light: { color: '#ffb35c', power: 2, range: 6 } });
      for (const k of [-1, 1]) {
        game.spawn({ model: 'bottle', pos: [0.4 * k, 0.86, z + k], carry: true, color: '#2f6b46', tag: 'room' });
        game.spawn({ model: 'plate', pos: [-0.6 * k, 0.86, z + 0.7 * k], on: table });
      }
    }
    game.spawn({ model: 'cake', pos: [0, 0.86, 3.2], carry: true, color: '#ffb3c7', tag: 'room' });
    for (let i = 0; i < game.settings.furniture; i++) {
      const k = i % 2 ? 1 : -1;
      game.spawn({
        model: 'chair',
        pos: [k * 1.9, 0, -7 + (i * 14) / Math.max(1, game.settings.furniture)],
        turn: k * 90,
        carry: true,
        color: '#7b2d3b',
        color2: '#c9a227',
        tag: 'room',
      });
    }
  },

  onRound(game, { round }) {
    if (round > 1) this.lay(game);
    for (const p of game.players) {
      p.data = { owes: null };
      p.give({ ...WEAPONS.fists, push: 11 });
    }
    game.sound('bell');
    game.hud({ objective: 'Stay on the floor. Be the last guest standing.' });
  },

  tick(game) {
    if (!game.live) return;
    for (const p of game.alive) {
      const o = p.data.owes;
      if (o && game.time > o.until) {
        p.data.owes = null;
        p.score -= 1;
        p.sound('error');
        o.to.say(pick(['How rude!', 'Well, I never!', 'Barbarian!', 'Uncouth!', 'Hmpf!']));
        game.feed(p.name + ' has bad manners (-1)');
      }
    }
  },

  onRoundEnd(game, { winners }) {
    for (const w of winners) {
      w.data.owes = null;
      w.emote('bow', 3);
    }
  },

  onBump(game, { player, other, force }) {
    if (!game.live || !game.settings.manners || force < 3.6 || player.data.owes || !player.alive) return;
    player.data.owes = { to: other, until: game.time + 2.6 };
    player.tip('You bumped into ' + other.name + '. Be polite and bow!');
    player.sound('tick');
  },

  pardon(game, player) {
    const o = player.data.owes;
    if (!o) return;
    player.data.owes = null;
    player.say(pick(['Pardon me!', 'So sorry!', 'After you!', 'My mistake!', 'I do apologise!']));
    player.sound('ding');
  },

  onEmote(game, { player, emote }) {
    if (emote === 'bow') this.pardon(game, player);
  },

  onHit(game, { player }) {
    if (chance(0.25)) player.say(pick(['Oof!', 'My monocle!', 'I say!', 'Sir!']));
  },

  onThrowHit(game, { player, by, thing }) {
    if (by && by !== player) {
      by.score += 1;
      by.tip('A good throw (+1)');
    }
    if (thing.model === 'cake') {
      game.fx('paint', player, { color: '#ffb3c7' });
      game.sound('squish', player);
      player.paint = { head: '#ffb3c7', top: '#ffd9e4' };
      game.after(8, () => (player.paint = null));
    }
    if (thing.model === 'bottle') {
      game.sound('break', thing);
      game.fx('sparks', thing, { color: '#9be3b4' });
      thing.remove();
    }
  },

  onDeath(game, { player }) {
    game.sound('whoosh', player);
  },

  bot(game, p) {
    if (!game.live) return;
    if (p.data.owes && chance(0.12)) {
      p.emote('bow', 1);
      this.pardon(game, p);
    }
    if (game.floor.escape(p)) return;
    const foe = p.foes()[0];
    if (!foe) return;
    if (p.holding) {
      p.attack(null);
      p.lookAt(foe);
      if (p.distance(foe) < 7 && chance(0.4)) p.press('primary');
      else p.goTo(foe, { near: 4 });
      return;
    }
    if (p.distance(foe) < 5) {
      p.goTo(foe, { near: 1.1, run: chance(0.3) });
      p.attack(foe, { error: 12, delay: 0.25 });
      return;
    }
    const chair = game.find('room').find((t) => t.carry && !t.holder && p.distance(t) < 4);
    if (chair && chance(0.3)) p.useThing(chair);
    else p.wander({ around: [0, 0, 0], radius: 6 });
  },
});
