// Games that come from a repository while the server runs. The network is not needed: what git brings is
// given to `offer` directly.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { Db } from '../server/db.ts';
import { Games } from '../server/games.ts';
import { Library } from '../server/library.ts';
import { Sync, parseUrl } from '../server/sync.ts';

const dir = mkdtempSync(join(tmpdir(), 'forkade-sync-'));
const db = new Db(join(dir, 'x.db'));
const games = new Games(db, new Library(join(dir, 'games')));
const sync = new Sync(db, games, join(dir, 'sync'));
const code = (n: number, extra = '') =>
  `defineGame({ name: 'Dash', about: 'Version ${n}', realm: 'plaza', rating: 'everyone', players: { max: 4, fill: 3 }, duration: 6, use: [collect({ count: 6, area: 8 })], setup() { ${extra} } });`;
beforeAll(() => games.library.open());
afterAll(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

test('only plain https addresses', () => {
  expect(parseUrl('https://github.com/a/b')).toEqual({ repo: 'https://github.com/a/b', branch: 'HEAD' });
  expect(parseUrl('https://github.com/a/b.git#dev').branch).toBe('dev');
  for (const bad of [
    'ext::sh -c id',
    'file:///etc',
    '/etc',
    '--upload-pack=x',
    'http://github.com/a/b',
    'https://x/a#--exec',
    'git@github.com:a/b.git',
    'https://u:p@x/a',
  ])
    expect(() => parseUrl(bad), bad).toThrow();
});

test('a new version is taken once, knows its commit, and has a length', { timeout: 60_000 }, async () => {
  expect(await sync.offer('dash', code(1), 'c1')).toBe('v1 is here');
  expect(await sync.offer('dash', code(1), 'c2')).toBeNull();
  expect(await sync.offer('dash', code(2), 'c3')).toBe('v2 is here');
  expect(games.library.history('dash').map((v) => v.synced)).toEqual(['c1', 'c3']);
  expect(games.length('dash')).toBeGreaterThan(5);
});

test('children wait for an admin', () => {
  expect(games.row('dash')).toMatchObject({ status: 'published', approved: 0 });
  expect(games.forKids('dash', 2)).toBe(false);
});

test('children get it when it also comes with an update of Forkade', async () => {
  mkdirSync(join(dir, 'shipped'));
  writeFileSync(join(dir, 'shipped/dash.js'), code(1));
  await games.open(join(dir, 'shipped'));
  expect(games.row('dash')!.approved).toBe(1);
  expect(games.forKids('dash', 1)).toBe(true);
  expect(games.forKids('dash', 2)).toBe(false);
});

test('an older version counts again when the repository goes back to it', { timeout: 60_000 }, async () => {
  const go = async (n: number) => [await sync.offer('back', code(n).replace("'Dash'", "'Back'"), 'b' + n), games.library.latest('back')];
  await go(1);
  await go(2);
  expect((await go(2))[1]).toBe(2);
  expect((await go(1))[1]).toBe(3);
  expect(await games.library.code('back', 3)).toContain('Version 1');
  expect((await go(1))[1]).toBe(3);
});

test('what does not pass is not taken', { timeout: 60_000 }, async () => {
  expect(await sync.offer('dash', code(3, 'nope();'), 'c4')).toContain('nope');
  expect(games.library.latest('dash')).toBe(2);
});

test('who has changed a game here keeps it', { timeout: 60_000 }, async () => {
  await games.save({ id: 'x', name: 'Uwe' }, 'dash', code(4), 'My own', 2);
  expect(await sync.offer('dash', code(5), 'c5')).toContain('changed on this server');
  expect(games.library.latest('dash')).toBe(3);
});
