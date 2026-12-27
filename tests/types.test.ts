// Games in TypeScript: the types are taken out before a script runs, and nothing else changes.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, test } from 'vitest';
import { readManifest } from '../engine/manifest.ts';
import { withoutTypes } from '../engine/types.ts';
import { Library, gameOf } from '../server/library.ts';

const dir = mkdtempSync(join(tmpdir(), 'forkade-types-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const game = (before = '', about = 'x') =>
  before +
  `defineGame({ name: 'Typed', about: '${about}', realm: 'plaza', rating: 'everyone', players: { max: 4 }, setup(game: Game) { const n = 1 as number; } });`;

test('types go, and everything else stays in its place', () => {
  const code = 'type A = { b: number };\nconst f = (a: A, k?: number): number => a.b;\nf({ b: 1 });';
  const { code: out, wrong } = withoutTypes(code);
  expect(wrong).toBeNull();
  expect(out).toHaveLength(code.length);
  expect(out.split('\n')[2]).toBe('f({ b: 1 });');
  expect(out).not.toContain('number');
});

test('a game with types loads, and one without does too', async () => {
  await expect(readManifest(game('interface Cup { full: boolean }\n'))).resolves.toMatchObject({ manifest: { name: 'Typed' } });
  await expect(readManifest(game().replace(': Game', '').replace(' as number', ''))).resolves.toBeTruthy();
});

test('what only TypeScript can run is refused with a reason', async () => {
  await expect(readManifest(game('enum Side { Left, Right }\n'))).rejects.toThrow(/enum/i);
});

test('an error keeps its line', async () => {
  await expect(readManifest(game('interface Cup {\n  full: boolean;\n}\nnope();\n'))).rejects.toMatchObject({ where: expect.stringContaining('game.ts:4') });
});

test('which files are games', () => {
  expect(['long-worm.ts', 'long-worm.js', 'forkade.d.ts', 'tsconfig.json', 'a.b.ts', '../x.ts'].map(gameOf)).toEqual([
    'long-worm',
    'long-worm',
    null,
    null,
    null,
    null,
  ]);
});

test('a game from the days of JavaScript keeps its old versions', async () => {
  const lib = new Library(join(dir, 'games'));
  await lib.open();
  const git = (...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: join(dir, 'games'), stdio: 'pipe' });
  mkdirSync(join(dir, 'games/worm'));
  writeFileSync(join(dir, 'games/worm/game.js'), game('', 'old'));
  git('add', '-A');
  git('commit', '-m', 'worm');
  git('tag', '-a', 'worm/v1', '-m', 'worm');
  const again = new Library(join(dir, 'games'));
  await again.open();
  expect(again.latest('worm')).toBe(1);
  expect(await again.code('worm', 1)).toContain('old');
});
