// Who gets in, who is kept out for a while, and whom nobody can lock out.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { Auth, type User } from '../server/auth.ts';
import { Db } from '../server/db.ts';
import { origin } from '../server/http.ts';

const dir = mkdtempSync(join(tmpdir(), 'forkade-auth-'));
const db = new Db(join(dir, 'x.db'));
const auth = new Auth(db);
const right = 'only for this test';
beforeAll(() => auth.register(auth.setupCode!, 'Ada', right, 'home'));
afterAll(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});
const status = (p: Promise<unknown>) =>
  p.then(
    () => 200,
    (e: { status: number }) => e.status,
  );

test('an address in all its ways to write it', () => {
  expect(['::ffff:10.0.0.7', '10.0.0.7'].map(origin)).toEqual(['10.0.0.7', '10.0.0.7']);
  // One home has a whole /64 of them.
  expect(origin('2001:db8:0:42:1:2:3:4')).toBe(origin('2001:0db8::42:ffff:0:0:1'));
  expect(origin('2001:db8:0:43::1')).not.toBe(origin('2001:db8:0:42::1'));
  expect(origin('::1')).toBe('0:0:0:0');
});

test('who guesses waits, and a reset link still helps', { timeout: 60_000 }, async () => {
  for (let i = 0; i < 10; i++) expect(await status(auth.login('Ada', 'wrong ' + i, 'cafe'))).toBe(403);
  expect(await status(auth.login('Ada', right, 'cafe'))).toBe(429);
  const { id } = db.get<User>('SELECT * FROM users')!;
  const code = auth.resetCode(id);
  expect(auth.resetName(code, 'cafe')).toBe('Ada');
  expect((await auth.reset(code, right, 'cafe')).user).toBe(id);
  // Codes that nobody has are counted.
  for (let i = 0; i < 12; i++) await status(auth.reset('nothing' + i, right, 'library'));
  expect(await status(auth.reset('nothing', right, 'library'))).toBe(429);
});

test('strangers cannot lock somebody out from home', { timeout: 60_000 }, async () => {
  expect(await status(auth.login('Ada', right, 'home'))).toBe(200);
  const tries = await Promise.all(Array.from({ length: 60 }, (_, i) => status(auth.login('Ada', 'wrong', 'far' + i))));
  expect(tries.filter((s) => s === 429).length).toBe(10);
  expect(await status(auth.login('Ada', right, 'elsewhere'))).toBe(429);
  expect(await status(auth.login('Ada', right, 'home'))).toBe(200);
});
