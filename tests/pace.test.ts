import { expect, test } from 'vitest';
import { Pace, type Graphics } from '../web/src/game/graphics.ts';

const count = (screen: number, rate: Graphics['rate'], secs = 10) => {
  const p = new Pace();
  let n = 0;
  // Never exactly on time, like in a browser.
  for (let i = 0; i < screen * secs; i++) if (p.draws(5000 + (i * 1000) / screen + ((i * 7) % 5) * 0.1, rate)) n++;
  return n / secs;
};

test('the frame rate stays at the limit, on every screen', () => {
  for (const [screen, rate, want] of [
    [60, '30', 30],
    [60, '60', 60],
    [60, '120', 60],
    [120, '60', 60],
    [120, '120', 120],
    [144, '60', 60],
    [120, 'off', 120],
  ] as const)
    expect(Math.abs(count(screen, rate) - want), screen + ' Hz, ' + rate).toBeLessThan(1);
});

test('after a pause it does not catch up', () => {
  const p = new Pace();
  p.draws(0, '30');
  p.draws(60_000, '30');
  expect(p.draws(60_008, '30')).toBe(false);
});
