import { expect, test } from 'vitest';
import { turnsBearer } from '../web/src/game/bearer.ts';

test('a mark over the head or at the feet leaves it to the legs where somebody looks', () => {
  expect(turnsBearer([1, 0, 2.05, 0], [0.6, 0.6, 0.6])).toBe(false);
  expect(turnsBearer([1, 0, 0.05, 0], [1.3, 0.05, 1.3])).toBe(false);
});
test('what is held in front, or sat in, turns with the aim', () => {
  expect(turnsBearer([1, 0, 0.8, -0.55], [0.6, 0.1, 0.6])).toBe(true);
  expect(turnsBearer([1, 0, 0, 0], [1.4, 0.8, 2])).toBe(true);
});
test('what is only carried along leaves it to the legs', () => {
  expect(turnsBearer([1, 0, 0.55, 0.42, undefined, undefined, 1], [0.8, 0.6, 0.6])).toBe(false);
});
