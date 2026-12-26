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
