import { expect, test } from 'vitest';
import { playtest } from '../engine/playtest.ts';
import { compared } from '../engine/tale.ts';

const game = (code: string) => `defineGame({ name: 'T', about: 'x', realm: 'plaza', players: { min: 2, max: 4, fill: 4 }, bot() {}, ${code} });`;

test('a playtest tells who was ahead, when nothing happened, and how long somebody was out', async () => {
  const r = await playtest(
    game(`start(game) {
      const [a, b, c] = game.players;
      game.after(2, () => (a.score = 1));
      game.after(4, () => (b.score = 5));
      game.after(5, () => c.kill());
      game.after(15, () => { a.score = 9; game.sound('bell'); });
      game.after(20, () => game.end());
    },`),
  );
  const t = r.tale!;
  expect(r.errors).toEqual([]);
  expect(t.seconds).toBeCloseTo(20, 0);
  expect(t.leads).toBe(2);
  expect(t.decided).toBeCloseTo(0.75, 1);
  expect(t.quiet[0]).toBeCloseTo(10, 0);
  expect(t.quiet[1]).toBeCloseTo(5, 0);
  expect(t.wait).toBeCloseTo(15, 0);
  expect(t.sounds.bell).toBe(1);
  expect(r.text).toContain('Ahead: changed 2 times, and the winner was ahead for good after 75 %');
  expect(compared([t, t])).toContain('First and second: 9/5, 9/5');
});

test('nobody is ahead where all win together, and a team counts as one', async () => {
  const all = await playtest(game(`start(game) { game.after(3, () => game.end({ winners: game.players })); },`));
  expect(all.tale!.leads).toBe(null);
  expect(all.tale!.winner).toBe(null);
  const teams = await playtest(
    game(
      `modes: ['teams'], teams: [{ name: 'Red', color: '#ff0000' }, { name: 'Blue', color: '#0000ff' }], start(game) { game.after(2, () => (game.team(1)[0].score = 3)); game.after(4, () => game.end({ team: 1 })); },`,
    ),
  );
  expect(teams.tale!.winner).toBe('Blue');
  expect(teams.tale!.first).toBe(3);
});

test('a strong blow is seen, heard and felt, and patches lie flat on the ground', async () => {
  const r = await playtest(
    game(`start(game) {
      const made = game.patches({ size: [40, 30], colors: ['#aabbcc', '#bbccdd'], count: 9 });
      if (made.length !== 9 || made.some((t) => t.solid || Math.abs(t.pos[0]) > 20 || Math.abs(t.pos[2]) > 15)) game.fail();
      game.after(1, () => game.impact(game.players[0], { size: 2, slow: true }));
      game.after(3, () => game.end());
    },`),
  );
  expect(r.errors).toEqual([]);
  expect(r.tale!.fx).toMatchObject({ sparks: 1, ring: 1, dust: 1 });
  expect(r.tale!.sounds.break).toBe(1);
  expect(r.tale!.shakes).toBe(1);
});

test('who hit somebody last is known in onDeath, also when something else did the rest', async () => {
  const r = await playtest(
    game(`use: [credit({ points: 2 })], start(game) {
      const [a, b] = game.players;
      game.after(1, () => b.hit({ damage: 10, by: a }));
      game.after(2, () => b.kill());
      game.after(4, () => game.end());
    }, onDeath(game, { player }) { console.log('by ' + game.lastHitter(player)?.name); },`),
  );
  expect(r.errors).toEqual([]);
  expect(r.text).toContain('by Biscuit');
  expect(r.tale!.first).toBe(2);
});

test('a playtest also finds mistakes in what people have on their screen', async () => {
  const r = await playtest(game(`start(game) { game.after(1, () => game.end()); }, hud: (game, p) => ({ objective: p.data.nothing.here }),`));
  expect(r.errors.join()).toContain('hud');
});
