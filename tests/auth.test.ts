// Who gets in, who is kept out for a while, and whom nobody can lock out.
import { scryptSync } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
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

test('a password that everybody tries first is not taken', async () => {
  const code = auth.invite(db.get<User>('SELECT * FROM users')!, 'user', false, 9, 1);
  for (const p of [
    'short',
    'Passwort123!',
    '12345678',
    '24121990',
    'aaaaaaaaaa',
    'Berta2024',
    'qwertz!!',
    '12345678a',
    '1q2w3e4r',
    'qwer1234',
    'passwordpassword',
    'abcdefg1',
    'Asdfasdf1!',
  ])
    expect([p, await status(auth.register(code, 'Berta', p, 'inn'))]).toEqual([p, 400]);
  // A name that is the same word twice.
  expect(await status(auth.register(code, 'Jojo', 'jojo2024!!', 'inn'))).toBe(400);
  expect(await status(auth.register(code, 'Berta', 'green tea at nine', 'inn'))).toBe(200);
});

test('an old password still fits, and is kept in the better way afterwards', async () => {
  const salt = Buffer.alloc(16, 7);
  db.run('UPDATE users SET password = ? WHERE name = ?', salt.toString('hex') + ':' + scryptSync('older than that', salt, 64).toString('hex'), 'Berta');
  const kept = () => db.get<User>('SELECT * FROM users WHERE name = ?', 'Berta')!.password;
  expect(await status(auth.login('Berta', 'not this one', 'inn'))).toBe(403);
  expect(kept()).toMatch(/^07/);
  expect(await status(auth.login('Berta', 'older than that', 'inn'))).toBe(200);
  expect(kept()).toMatch(/^2:/);
  expect(await status(auth.login('Berta', 'older than that', 'inn'))).toBe(200);
  expect(await status(auth.login('Berta', 'not this one', 'inn'))).toBe(403);
});

test('two sign-ins at once with an old password both work', async () => {
  const salt = Buffer.alloc(16, 9);
  db.run('UPDATE users SET password = ? WHERE name = ?', salt.toString('hex') + ':' + scryptSync('older than that', salt, 64).toString('hex'), 'Berta');
  expect(await Promise.all([1, 2].map(() => status(auth.login('Berta', 'older than that', 'inn'))))).toEqual([200, 200]);
});

test('a new password also ends a sign-in that has just begun with the old one', async () => {
  const { id } = db.get<User>('SELECT * FROM users WHERE name = ?', 'Berta')!;
  const link = auth.resetCode(id);
  const [a, b] = await Promise.all([status(auth.reset(link, 'green tea at six', 'inn')), status(auth.login('Berta', 'older than that', 'inn'))]);
  expect([a, b]).toEqual([200, 403]);
});

test('who is no admin any more has no way back', async () => {
  const [ada, berta] = ['Ada', 'Berta'].map((n) => db.get<User>('SELECT * FROM users WHERE name = ?', n)!);
  auth.setRole(berta!.id, 'admin', false);
  const back = auth.invite(berta!, 'admin', false, 1, 1);
  const good = auth.invite(ada!, 'user', false, 1, 1);
  const link = auth.resetCode(ada!.id);
  auth.setRole(berta!.id, 'user', false);
  expect(await status(auth.register(back, 'Carl', 'green tea at ten', 'inn'))).toBe(403);
  expect(await status(auth.reset(link, 'green tea at ten', 'inn'))).toBe(403);
  expect(await status(auth.register(good, 'Carl', 'green tea at ten', 'inn'))).toBe(200);
});

/** Somebody new, with an invite. */
async function guest(name: string) {
  const token = await auth.register(auth.invite(db.get<User>('SELECT * FROM users')!, 'user', false, 1, 1), name, right, 'home');
  return { token, id: auth.bySession(token)!.id, user: () => auth.user(auth.bySession(token)!.id)! };
}

test('sessions, invites and reset links end by themselves', { timeout: 60_000 }, async () => {
  const a = await guest('Late');
  const [invite, link] = [auth.invite(a.user(), 'user', false, 5, 14), auth.resetCode(a.id)];
  const now = Date.now();
  const at = (days: number) => vi.spyOn(Date, 'now').mockReturnValue(now + days * 86_400_000);
  try {
    at(0.9);
    expect(auth.resetName(link, 'home')).toBe('Late');
    at(1.1);
    expect(() => auth.resetName(link, 'home')).toThrow();
    at(15);
    expect(await status(auth.register(invite, 'Too Late', right, 'home'))).toBe(403);
    at(59);
    expect(auth.bySession(a.token)?.name).toBe('Late');
    at(61);
    expect(auth.bySession(a.token)).toBeUndefined();
  } finally {
    vi.restoreAllMocks();
  }
  auth.close(a.token);
  expect(auth.bySession(a.token)).toBeUndefined();
});

test('a blocked account is shut everywhere, and works again afterwards', { timeout: 60_000 }, async () => {
  const a = await guest('Blocked');
  const key = 'Bearer ' + auth.makeKey(a.user(), 'x');
  const link = auth.resetCode(a.id);
  expect(auth.byKey(key)?.user.id).toBe(a.id);
  auth.block(a.id, true);
  expect(auth.bySession(a.token)).toBeUndefined();
  expect(auth.byKey(key)).toBeUndefined();
  expect(await status(auth.login('Blocked', right, 'home'))).toBe(403);
  expect(await status(auth.reset(link, right, 'home'))).toBe(403);
  expect(() => auth.resetCode(a.id)).toThrow('blocked');
  auth.block(a.id, false);
  expect(await status(auth.login('Blocked', right, 'home'))).toBe(200);
  expect(auth.byKey(key)).toBeUndefined();
});

test('who becomes a child has no keys any more', { timeout: 60_000 }, async () => {
  const a = await guest('Younger');
  const key = 'Bearer ' + auth.makeKey(a.user(), 'x');
  auth.setRole(a.id, 'user', true);
  expect(auth.byKey(key)).toBeUndefined();
  auth.setRole(a.id, 'user', false);
  expect(auth.byKey(key)).toBeUndefined();
  expect(auth.keys(a.user())).toEqual([]);
});

test('the database of the first version still opens', { timeout: 60_000 }, async () => {
  const path = join(dir, 'old.db');
  const old = new DatabaseSync(path);
  old.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, password TEXT NOT NULL,
      role TEXT NOT NULL, look TEXT NOT NULL, stars INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
    CREATE TABLE sessions (token TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
    CREATE TABLE invites (code TEXT PRIMARY KEY, role TEXT NOT NULL, uses INTEGER NOT NULL, expires INTEGER NOT NULL, by_user TEXT);
    CREATE TABLE games (id TEXT PRIMARY KEY, status TEXT NOT NULL, owner TEXT, plays INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
    INSERT INTO invites VALUES ('come-in', 'user', 1, ${Date.now() + 1e8}, NULL);`);
  const salt = '00'.repeat(16);
  const kept = salt + ':' + scryptSync(right, Buffer.from(salt, 'hex'), 64, { N: 2 ** 14, r: 8, p: 1 }).toString('hex');
  old.prepare('INSERT INTO users VALUES (?, ?, ?, ?, ?, ?, ?)').run('u1', 'Old', kept, 'admin', '{}', 7, 1);
  old.close();
  for (let i = 0; i < 2; i++) {
    const again = new Db(path);
    const a = new Auth(again);
    expect(a.setupCode).toBeNull();
    const u = a.bySession(await a.login('Old', right, 'home'))!;
    expect(a.me(u)).toMatchObject({ name: 'Old', role: 'admin', stars: 7, kid: false, outfits: [] });
    if (!i) await a.register('come-in', 'New', right, 'home');
    again.close();
  }
});
