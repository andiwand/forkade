import { describe, expect, test } from 'vitest';
import { playtest } from '../engine/playtest.ts';

/** Runs a small game whose script checks itself; what is not as it should be comes back as an error. */
const run = async (body: string, use = '') => {
  const code =
    "const is = (what, a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(what + ': ' + JSON.stringify(a)); };" +
    `defineGame({ name: 'T', about: 'x', realm: 'plaza', duration: 8, players: { min: 1, max: 4, fill: 3 }, use: [${use}], bot() {}, ${body} });`;
  const r = await playtest(code, { seed: 2 });
  expect(r.errors).toEqual([]);
  expect(r.text).toContain('Ended:');
};

describe('helpers for games', () => {
  test('ready is true once in so many seconds', () =>
    run(`start(game) {
      const p = game.players[0];
      is('first', p.ready('a', 1), true);
      is('again', p.ready('a', 1), false);
      is('another', p.ready('b', 1), true);
      is('somebody else', game.players[1].ready('a', 1), true);
      game.after(0.5, () => is('half', p.wait('a') > 0.3 && p.wait('a') < 0.6, true));
      game.after(1.1, () => is('later', p.ready('a', 1), true));
    }`));

  test('hit asks onHit, and hurts only when it may', () =>
    run(`setup(game) { for (const p of game.players) p.maxHp = p.hp = 100; game.state = { no: true }; },
    onHit(game, { damage }) { is('damage', damage, 30); if (game.state.no) return false; },
    start(game) {
      const [a, b] = game.players;
      is('refused', b.hit({ by: a, damage: 30 }), false);
      is('hp', b.hp, 100);
      game.state.no = false;
      is('taken', b.hit({ by: a, damage: 30, push: 5, stun: 0.5 }), true);
      is('hp', b.hp, 70);
    }`));

  test('a shotgun pushes once, however many pellets hit', () =>
    run(`setup(game) { for (const p of game.players) p.maxHp = p.hp = 1000; },
    start(game) {
      const [a, b, c] = game.players;
      a.teleport([0, 0.1, 0], 0);
      b.teleport([0, 0.1, -3]);
      c.teleport([20, 0.1, 20]);
      a.give({ ...WEAPONS.shotgun, spread: 0.5 });
      let high = 0;
      game.every(0.05, () => { high = Math.max(high, b.pos[1]); });
      game.after(0.5, () => a.press('primary', [0, 1, -3]));
      game.after(2.5, () => {
        is('pellets', b.hp < 1000 - 3 * 13, true);
        is('back a little', b.pos[2] < -3.2 && b.pos[2] > -6.5, true);
        is('not into the air', high < 0.7, true);
      });
    }`));

  test('what somebody throws with push does not bounce off them, also when they run after it', () =>
    run(`setup(game) { game.state = { hits: [] }; },
    onThrowHit(game, { player, by }) { game.state.hits.push([player.id, by?.id]); return false; },
    start(game) {
      const [a, b, c] = game.players;
      a.teleport([0, 0.1, 8], 0);
      b.teleport([20, 0.1, 20]);
      c.teleport([-20, 0.1, 20]);
      a.push([0, 0, -6]);
      const t = game.spawn({ model: 'duck', pos: [0, 1.4, 7.6], size: [0.5, 0.5, 0.5], loose: true, bounce: 0.5 });
      t.push([0, 3.5, -13], a);
      game.after(0.6, () => {
        is('hits', game.state.hits, []);
        is('far ahead', t.pos[2] < 3, true);
        b.teleport([0, 0.1, -10]);
        const u = game.spawn({ model: 'duck', pos: [0, 1, -8], size: [0.5, 0.5, 0.5], loose: true });
        u.push([0, 1, -13], a);
        game.after(0.5, () => is('the throw of a', game.state.hits[0], [b.id, a.id]));
      });
    }`));

  test('parts go along, also over a part of a part', () =>
    run(`setup(game) {
      const a = game.spawn({ pos: [0, 5, 0], size: [1, 1, 1] });
      const b = game.spawn({ on: a, pos: [1, 5, 0], size: [1, 1, 1] });
      const c = game.spawn({ on: b, pos: [1, 7, 0], size: [1, 1, 1] });
      a.pos = [10, 5, 0];
      is('b', b.pos, [11, 5, 0]);
      is('c', c.pos, [11, 7, 0]);
      b.pos = [12, 5, 0];
      is('c with b', c.pos, [12, 7, 0]);
      a.pos = [0, 5, 0];
      is('b keeps its new place', b.pos, [2, 5, 0]);
      let no = '';
      try { a.on = c; } catch (e) { no = e.message; }
      is('no circles', no.includes('itself'), true);
      a.moveTo([0, 9, 0], 1);
      game.after(1.5, () => {
        is('c after gliding', c.pos.map(Math.round), [2, 11, 0]);
        a.remove();
        is('all gone', [a.exists, b.exists, c.exists], [false, false, false]);
      });
    }`));

  test('collapse takes a thing and its parts away', () =>
    run(`start(game) {
      const a = game.block([0, 0, 0], [2, 1, 2], '#ffffff');
      const b = game.spawn({ on: a, pos: [0, 1, 0], size: [1, 1, 1] });
      a.collapse({ after: 0.5, secs: 0.5 });
      is('falling', [a.falling, b.falling, a.solid], [true, true, true]);
      game.after(0.8, () => is('no floor any more', a.solid, false));
      game.after(1.5, () => is('gone', [a.exists, b.exists], [false, false]));
    }`));

  test('a loose thing with stay comes back', () =>
    run(`setup(game) { game.state = game.spawn({ model: 'ball', pos: [0, 1, 0], loose: true, stay: 5 }); },
    start(game) {
      game.state.pos = [30, 1, 0];
      game.after(1, () => is('back', V.flat(game.state, [0, 0, 0]) < 5, true));
    }`));

  test('V.around goes beside a circle, and leaves alone what is outside', () =>
    run(`start(game) {
      is('outside', V.around([3, 0, 0], [0, 0, 0], 2), [3, 0, 0]);
      const at = V.around([1, 5, 0], game.spawn({ pos: [0, 0, 0] }), 2);
      is('beside', [V.flat(at, [0, 0, 0]) >= 2, at[0], at[1], at[2] !== 0], [true, 2, 5, true]);
    }`));

  test('a gun with reload fills itself', () =>
    run(`start(game) {
      const p = game.players[0];
      p.give({ kind: 'gun', ammo: 1, reload: 1, cooldown: 0.2, damage: 0 });
      game.after(1, () => p.press('primary'));
      game.after(1.5, () => is('empty', p.ammo, 0));
      game.after(3, () => is('full', p.ammo, 1));
    }`));

  test('best, claim with objects of a game, and directions', () =>
    run(`start(game) {
      is('best', best([3, 9, 9, 2], (n) => n), 9);
      is('nothing', best([], (n) => n), null);
      const [a, b] = game.players;
      a.isBot = b.isBot = true;
      const jobs = [{ n: 1 }, { n: 5 }];
      is('first', a.claim(jobs, (j) => j.n).n, 5);
      is('second', b.claim(jobs, (j) => j.n).n, 1);
      const round = (p) => p.map((n) => Math.round(n * 100) / 100 + 0);
      is('at', V.at([1, 2, 3]), [1, 0, 3]);
      is('at height', V.at({ pos: [1, 2, 3] }, 5), [1, 5, 3]);
      is('dir', round(V.dir(90, 30)), [-0.87, 0.5, 0]);
      is('turn', Math.round(V.turn(V.dir(70, 20))), 70);
      is('pitch', Math.round(V.pitch(V.dir(70, 20))), 20);
      is('from', round(V.from([10, 0, 0], 90, [1, 2, -3])), [7, 2, -1]);
    }`));

  test('slow changes of the speed add up', () =>
    run(`start(game) {
      const p = game.players[0];
      for (let i = 0; i < 50; i++) p.speed -= 0.01;
      is('speed', Math.round(p.speed * 100), 50);
    }`));

  test('during: a short change on top of a long one ends in the long one', () =>
    run(`setup(game) {
      const t = game.spawn({ color: '#111111' });
      t.during(2, { color: '#222222' });
      t.during(1, { color: '#333333' });
      is('now', t.color, '#333333');
      game.after(1.5, () => is('the long one', t.color, '#222222'));
      game.after(2.5, () => is('as before', t.color, '#111111'));
    }`));

  test('an arrow over a place: once, only for one person, and not for bots', () =>
    run(`start(game) {
      const [a, b] = game.players;
      const n = game.things.length;
      a.point([0, 0, 0]);
      is('a bot has none', game.things.length, n);
      a.isBot = false;
      a.point([1, 0, 1], { up: 2 });
      a.point([1, 0, 1], { up: 2 });
      const t = game.things.at(-1);
      is('one', game.things.length, n + 1);
      is('where', [t.pos, t.only.id], [[1, 2, 1], a.id]);
      a.point(null);
      is('gone', t.hidden, true);
    }`));

  test('a horse gives back what its rider has put on it', () =>
    run(
      `setup(game) {
      const h = game.horses.add([0, 0, 0], 0, { color: '#aa5500' });
      const p = game.players[0];
      p._animals = { horse: { name: 'X', look: { color: '#ffffff', style: { horn: 'gold' } } } };
      const use = () => game.hook('onUse', { player: p, thing: h });
      use();
      is('unicorn', h.style, { horn: 'gold' });
      game.horses.getOff(p);
      game.after(4, () => is('horse', [h.color, h.style], ['#aa5500', null]));
    }`,
      'horses({ back: 3 })',
    ));

  test('who takes a seat of somebody else puts them out of the car', () =>
    run(
      `setup(game) {
      const car = game.cars.add({ pos: [0, 0, 0], turn: 0, size: [3, 0.6, 7], seats: [[0, 0.6, -1]] });
      const [a, b] = game.players;
      car.put(a, 0);
      car.put(b, 0);
      is('seats', [game.cars.of(a), game.cars.of(b) === car, a.speed], [null, true, 1]);
    }`,
      'cars()',
    ));

  test('a score has to be a number', async () => {
    const r = await playtest(
      "defineGame({ name: 'T', about: 'x', realm: 'plaza', duration: 3, players: { min: 1, max: 2, fill: 2 }, start(game) { game.players[0].score += undefined; } });",
    );
    expect(r.errors.join()).toContain('score has to be a number');
  });
});

describe('kits', () => {
  test('shove reaches who stands in front, and then has to wait', () =>
    run(
      `onShove(game, { player }) { game.state = player.name; },
      start(game) {
        const [a, b, c] = game.players;
        a.teleport([0, 0, 0], 0);
        b.teleport([0, 0, -1], 0);
        c.teleport([0, 0, 1.2], 0);
        game.after(0.3, () => {
          is('shoves', game.shove(a), true);
          is('the one in front', game.state, b.name);
          is('too soon', game.shove(a), false);
        });
      }`,
      'shove({ every: 2 })',
    ));

  test('floor drops a tile with what stands on it, and knows where somebody is', () =>
    run(
      `setup(game) { game.state = game.block([0, 0, 0], [0.5, 1, 0.5], '#ffffff'); },
      start(game) {
        const n = game.floor.tiles.length;
        is('tiles', n, 25);
        const t = game.floor.at([0, 0, 0]);
        game.floor.drop(t);
        is('one less', [game.floor.tiles.length, game.floor.at([0.5, 0, 0.5])], [n - 1, null]);
        is('takes along', game.state.falling, true);
      }`,
      'floor({ tile: 2, size: [5, 5], every: null })',
    ));

  test('zone hurts outside, heals inside, and says who went out', () =>
    run(
      `setup(game) { game.state = []; for (const p of game.players) { p.maxHp = 100; p.hp = 50; } },
      onZone(game, { player, inside }) { game.state.push([player.name, inside]); },
      start(game) {
        const [a, b] = game.players;
        a.teleport([0, 0, 0]);
        b.teleport([12, 0, 0]);
        game.after(2, () => {
          is('inside', a.hp > 55, true);
          is('outside', b.hp < 40, true);
          is('told', game.state.some(([n, inside]) => n === b.name && !inside), true);
        });
      }`,
      'zone({ from: 5, seconds: null, damage: 10, heal: 5 })',
    ));
});
