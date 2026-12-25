// The game on the website is a real one.
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { playtest } from '../engine/playtest.ts';

test('the game on the website works', async () => {
  const code = /<code>(defineGame[\s\S]*?)<\/code>/.exec(readFileSync('website/index.html', 'utf8'))![1]!.replace(/<[^>]+>/g, '');
  const r = await playtest(code, { seed: 4 });
  expect(r.errors).toEqual([]);
  expect(r.ended).toBe(true);
}, 60_000);
