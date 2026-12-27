import { expect, test } from 'vitest';
import { Night } from '../server/night.ts';

const row = (pid: string | null, score: number, won = false) => ({ id: 1, name: pid ?? 'bot', pid, score, won, team: -1, bot: !pid, alive: true });

test('points over several games: bots take no places, and the same score is the same place', () => {
  const n = new Night(2);
  n.count({ rows: [row(null, 9, true), row('a', 7), row(null, 6), row('b', 5), row('c', 5), row('d', 1)], reason: '' });
  const points = () => Object.fromEntries(n.view((id) => id).rows.map((r) => [r.id, r.points]));
  // A bot has won: nobody gets the five.
  expect(points()).toEqual({ a: 3, b: 2, c: 2, d: 1 });
  expect([n.over, n.view(String).played]).toEqual([false, 1]);
  // Won together.
  n.count({ rows: [row('b', 3, true), row('c', 0, true), row('a', 8), row('e', 8)], reason: '' });
  expect(points()).toEqual({ a: 6, b: 7, c: 7, d: 1, e: 3 });
  expect([n.over, n.best()]).toEqual([true, ['b', 'c']]);
});

test('nobody wins a night alone, and it has two to eight games', () => {
  const n = new Night(1);
  n.count({ rows: [row('a', 1, true)], reason: '' });
  expect([n.of, n.best(), new Night(50).of, new Night(NaN).of]).toEqual([2, [], 8, 2]);
});
test('with the same teams all night, a team gets a point for each game, and its people win together', () => {
  const n = new Night(3, 'same');
  const at = (pid: string | null, team: number, won: boolean, score = 0) => ({ ...row(pid, score, won), team });
  n.count({ rows: [at('a', 0, true), at('b', 0, true), at('c', 1, false), at(null, 1, false)], reason: '' });
  // Nobody has won, or both: no point.
  n.count({ rows: [at('a', 0, false), at('c', 1, false)], reason: '' });
  expect([n.view(String).sides.map((s) => s.wins), n.best()]).toEqual([
    [1, 0],
    ['a', 'b'],
  ]);
  n.count({ rows: [at('a', 0, false), at('b', 0, false), at('c', 1, true)], reason: '' });
  expect([n.over, n.view(String).sides.map((s) => s.wins), n.best()]).toEqual([true, [1, 1], []]);
  expect(
    n
      .view(String)
      .rows.map((r) => [r.id, r.team])
      .sort(),
  ).toEqual([
    ['a', 0],
    ['b', 0],
    ['c', 1],
  ]);
  const plain = new Night(2, 'nonsense').view(String);
  expect([plain.teams, plain.sides]).toEqual(['own', []]);
});
