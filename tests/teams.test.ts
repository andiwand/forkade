import { expect, test } from 'vitest';
import { fillTeams } from '../shared/teams.ts';

test('who has chosen stays, and the others even it out', () => {
  expect(fillTeams([null, null, null, null], 2)).toEqual([0, 1, 0, 1]);
  expect(fillTeams([1, 1, null, null, null], 2)).toEqual([1, 1, 0, 0, 0]);
  expect(fillTeams([null, 2, null, 0], 3)).toEqual([1, 2, 0, 0]);
  expect(fillTeams([7, -1, undefined], 2)).toEqual([0, 1, 0]);
});
