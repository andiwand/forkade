import { expect, test } from 'vitest';
import { Glance } from '../web/src/game/glance.ts';

test('one looks around in both directions, and the view comes back the short way', () => {
  const g = new Glance();
  g.turn(Math.PI * 2 + 1, 0.5, 0, 0);
  g.settle(0.1, 5000, true, false);
  expect([g.yaw, g.pitch]).toEqual([Math.PI * 2 + 1, 0.5]);
  g.settle(0.016, 5000, false, false);
  expect(g.yaw).toBeGreaterThan(0);
  expect(g.yaw).toBeLessThan(1);
  for (let i = 0; i < 120; i++) g.settle(0.016, 5000, false, false);
  expect(g.away).toBe(false);
});

test('in a car it stays for a moment, and nobody looks further up or down than usual', () => {
  const g = new Glance();
  g.turn(1, 9, -0.26, 1000);
  expect(g.pitch - 0.26).toBeCloseTo(1.2);
  g.settle(0.1, 2000, false, true);
  expect(g.yaw).toBe(1);
  g.settle(0.1, 3000, false, true);
  expect(g.yaw).toBeLessThan(1);
});
