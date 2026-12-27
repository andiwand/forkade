import { expect, test } from 'vitest';
import { LEVEL, STEP, SolidWorld, makeSolid, newCharState, stepChar, type CharInput, type CharParams } from '../shared/physics.ts';

const wings: CharParams = { speed: 12, sprint: 12, jump: 8, gravity: 22, grip: 1, frozen: false, height: 2.5, radius: 1.1, ride: 'fly', soar: 1.3 };
const ahead: CharInput = { mx: 0, mz: -1, jump: false, sprint: false, yaw: 0, pitch: LEVEL };

function flight(p = wings, solids: [number[], number[]][] = []) {
  const world = new SolidWorld();
  solids.forEach(([pos, size], i) => world.set(makeSolid(i + 1, 'box', pos, size, 0)));
  const c = newCharState(0, 8, 0);
  let low = Infinity;
  const go = (secs: number, i: Partial<CharInput>) => {
    for (let k = 0; k < secs / STEP; k++) {
      stepChar(c, { ...ahead, ...i }, p, world);
      low = Math.min(low, c.y);
    }
    return c;
  };
  return { c, go, low: () => low };
}

test('who soars goes where they look, and stays level when they look ahead', () => {
  const { c, go } = flight();
  go(2, {});
  expect(c.y).toBeCloseTo(8, 1);
  expect(c.z).toBeLessThan(-15);
  go(1, { pitch: 0.6 });
  expect(c.y).toBeGreaterThan(11);
  // Looking up without flying does nothing: one hangs in the air.
  go(1, { mz: 0 });
  const high = c.y;
  go(1, { mz: 0, pitch: 0.6 });
  expect(c.y).toBeCloseTo(high, 0);
  go(0.5, { mz: 0, jump: true });
  expect(c.y).toBeGreaterThan(high + 1);
});

test('nobody who soars touches the floor or is stopped by what is low', () => {
  const { c, go, low } = flight(wings, [
    [
      [0, 0, -45],
      [30, 4, 4],
    ],
  ]);
  go(3, { pitch: -1.2 });
  expect(c.y).toBeCloseTo(1.3, 1);
  expect(low()).toBeGreaterThan(1.1);
  expect(c.ground).toBe(false);
  go(4, { pitch: -1.2 });
  expect(c.z).toBeLessThan(-60);
});

test('with less grip the turn is wider', () => {
  const side = (grip: number) => {
    const { c, go } = flight({ ...wings, grip });
    go(2, {});
    go(0.6, { mx: 1, mz: 0, yaw: -Math.PI / 2 });
    return c.vx;
  };
  expect(side(1)).toBeGreaterThan(side(0.6) + 1);
});
