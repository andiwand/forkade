// Animals and ghosts: who somebody is, whatever they wear.
import { expect, test } from 'vitest';
import { REALMS } from '../shared/realms.ts';
import { cleanLook, DEFAULT_LOOK, dressed, isCostume, KINDS, type Costume } from '../shared/look.ts';

test('a look from an older version is a person, and nonsense is too', () => {
  const { kind: _, ...old } = DEFAULT_LOOK;
  expect(cleanLook(old).kind).toBe('person');
  expect(cleanLook({ ...old, kind: 'constructor' }).kind).toBe('person');
  for (const kind of KINDS) expect(cleanLook({ ...old, kind }).kind).toBe(kind);
});

test('no realm makes a person of a ghost', () => {
  const ghost = { ...DEFAULT_LOOK, kind: 'ghost' as const };
  for (const { costume } of Object.values(REALMS)) {
    expect(isCostume(costume)).toBe(true);
    const look = dressed(ghost, costume as Costume);
    expect(look).toMatchObject({ kind: 'ghost', shirt: ghost.shirt, face: ghost.face });
    // Whatever it wears is something that a player may wear.
    expect(cleanLook(look)).toEqual(look);
  }
});
