// Accounts by invite: a name, a password (scrypt) and a session in a cookie.
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { AccessKey, Me, Role } from '../shared/protocol.ts';
import { cleanAnimals } from '../shared/animals.ts';
import { MAX_OUTFITS, cleanLook, randomLook, type Look, type Outfit } from '../shared/look.ts';
import type { Db } from './db.ts';
import { HttpError } from './http.ts';

const slow = promisify(scrypt) as (p: string, s: Buffer, n: number) => Promise<Buffer>;
/** One after the other: each takes 16 MB and a thread that the files need too. */
let turn: Promise<unknown> = Promise.resolve();
function derive(p: string, s: Buffer, n: number): Promise<Buffer> {
  const mine = turn.then(() => slow(p, s, n));
  turn = mine.catch(() => undefined);
  return mine;
}
const DAY = 86_400_000;
const SESSION = 60 * DAY;
const MAX_KEYS = 10;
const hash = (t: string) => createHash('sha256').update(t).digest('hex');

async function lock(password: string): Promise<string> {
  const salt = randomBytes(16);
  return salt.toString('hex') + ':' + (await derive(password, salt, 64)).toString('hex');
}
async function fits(password: string, stored: string): Promise<boolean> {
  const [salt, want] = stored.split(':');
  return timingSafeEqual(await derive(password, Buffer.from(salt!, 'hex'), 64), Buffer.from(want!, 'hex'));
}
function longEnough(password: string) {
  if (password.length < 8 || password.length > 200) throw new HttpError(400, 'The password needs at least 8 characters');
}

export interface User {
  id: string;
  name: string;
  password: string;
  role: Role;
  look: string;
  outfits: string;
  animals: string;
  stars: number;
  kid: number;
  /** The lobbies they may go to, as JSON. Empty: the first one. */
  lobbies: string;
  /** The one they were in last. */
  lobby: string;
}

export const rank = (r: Role) => ({ user: 0, dev: 1, admin: 2 })[r];
export const isRole = (v: unknown): v is Role => v === 'user' || v === 'dev' || v === 'admin';

export class Auth {
  private db: Db;
  private tries = new Map<string, { n: number; until: number }>();
  /** Makes the first admin. It is only in the log of the server. */
  setupCode: string | null = null;

  constructor(db: Db) {
    this.db = db;
    if (!db.get('SELECT 1 FROM users LIMIT 1')) this.setupCode = randomBytes(5).toString('hex');
    db.run('DELETE FROM sessions WHERE expires < ?', Date.now());
  }

  user(id: string): User | undefined {
    return this.db.get<User>('SELECT * FROM users WHERE id = ?', id);
  }

  me(u: User): Me {
    return {
      id: u.id,
      name: u.name,
      role: u.role,
      look: cleanLook(JSON.parse(u.look)),
      outfits: this.outfits(u),
      animals: cleanAnimals(JSON.parse(u.animals)),
      stars: u.stars,
      kid: !!u.kid,
    };
  }

  bySession(token: string | undefined): User | undefined {
    if (!token) return undefined;
    return this.db.get<User>('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user WHERE s.token = ? AND s.expires > ?', hash(token), Date.now());
  }

  private open(user: string): string {
    const token = randomBytes(24).toString('base64url');
    this.db.run('INSERT INTO sessions VALUES (?, ?, ?)', hash(token), user, Date.now() + SESSION);
    return token;
  }

  close(token: string | undefined) {
    if (token) this.db.run('DELETE FROM sessions WHERE token = ?', hash(token));
  }

  /** Keys for programs of a player, such as their own Claude. Only what is left of a key after hashing is kept. */
  keys(u: User): AccessKey[] {
    return this.db.all<AccessKey>('SELECT id, name, created, used FROM keys WHERE user = ? ORDER BY id', u.id);
  }
  makeKey(u: User, name: string): string {
    if (u.kid) throw new HttpError(403, 'Ask a grown-up for this');
    if (this.keys(u).length >= MAX_KEYS) throw new HttpError(400, 'You have ' + MAX_KEYS + ' keys. Remove one first.');
    const key = 'forkade_' + randomBytes(24).toString('base64url');
    this.db.run('INSERT INTO keys (key, user, name, created) VALUES (?, ?, ?, ?)', hash(key), u.id, name || 'My Claude', Date.now());
    return key;
  }
  removeKey(u: User, id: number) {
    this.db.run('DELETE FROM keys WHERE id = ? AND user = ?', id, u.id);
  }
  /** Whose key it is, out of the Authorization header. A child has none. */
  byKey(header: string | undefined): { user: User; id: string } | undefined {
    const key = /^Bearer (forkade_[\w-]{32})$/i.exec(header ?? '')?.[1];
    if (!key) return undefined;
    const k = this.db.get<{ id: number; user: string }>('SELECT id, user FROM keys WHERE key = ?', hash(key));
    const user = k && this.user(k.user);
    if (!user || user.kid) return undefined;
    this.db.run('UPDATE keys SET used = ? WHERE id = ? AND used < ?', Date.now(), k.id, Date.now() - 60_000);
    // Not its number: that can be given out again after a key is gone.
    return { user, id: hash(key) };
  }

  /** Slows down guessing: ten wrong tries for a name or an address, then a pause. */
  private guard(key: string) {
    const t = this.tries.get(key);
    if (t && t.n >= 10 && t.until > Date.now()) throw new HttpError(429, 'Too many tries. Wait a few minutes.');
    if (t && t.until <= Date.now()) this.tries.delete(key);
  }
  private miss(key: string) {
    if (this.tries.size > 5000) for (const [k, t] of this.tries) if (t.until <= Date.now()) this.tries.delete(k);
    const t = this.tries.get(key) ?? { n: 0, until: 0 };
    this.tries.set(key, { n: t.n + 1, until: Date.now() + 5 * 60_000 });
  }

  async login(name: string, password: string, ip: string): Promise<string> {
    const keys = ['n:' + name.toLowerCase(), 'i:' + ip];
    keys.forEach((k) => this.guard(k));
    // Counted before the slow part, so that a hundred tries at once are a hundred tries.
    keys.forEach((k) => this.miss(k));
    const u = this.db.get<User>('SELECT * FROM users WHERE name = ?', name);
    // The same work with an unknown name, so the time says nothing.
    if (!(await fits(password, u?.password ?? '00:' + '00'.repeat(64))) || !u) throw new HttpError(403, 'Wrong name or password');
    // The own name is free again. The address only loses this one try: it may belong to somebody who guesses names.
    this.tries.delete(keys[0]!);
    const t = this.tries.get(keys[1]!);
    if (t) t.n--;
    return this.open(u.id);
  }

  async register(code: string, name: string, password: string, ip: string): Promise<string> {
    this.guard('i:' + ip);
    if (!/^[\p{L}\p{N}][\p{L}\p{N} ._-]{1,19}$/u.test(name)) throw new HttpError(400, 'A name has 2 to 20 letters or digits');
    longEnough(password);
    const first = this.setupCode !== null && code === this.setupCode;
    const invite = first
      ? null
      : this.db.get<{ role: Role; uses: number; kid: number; lobby: string }>(
          'SELECT * FROM invites WHERE code = ? AND uses > 0 AND expires > ?',
          code,
          Date.now(),
        );
    if (!first && !invite) {
      this.miss('i:' + ip);
      throw new HttpError(403, 'This invite is not valid (any more)');
    }
    const stored = await lock(password);
    if (this.db.get('SELECT 1 FROM users WHERE name = ?', name)) throw new HttpError(409, 'This name is taken');
    // Checked again after the wait above: two people may use the last invite at once.
    if (first ? this.setupCode === null : !this.db.run('UPDATE invites SET uses = uses - 1 WHERE code = ? AND uses > 0', code))
      throw new HttpError(403, 'This invite is not valid (any more)');
    const id = randomUUID();
    this.db.run(
      'INSERT INTO users (id, name, password, role, look, created, kid, lobbies) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      id,
      name,
      stored,
      first ? 'admin' : invite!.role,
      JSON.stringify(randomLook()),
      Date.now(),
      invite?.kid ?? 0,
      JSON.stringify(invite?.lobby ? [invite.lobby] : []),
    );
    if (first) this.setupCode = null;
    return this.open(id);
  }

  /** A new password ends every session and every key, also the ones of whoever knew the old one. Returns a new session. */
  private async renew(id: string, password: string, still: () => boolean): Promise<string> {
    const stored = await lock(password);
    if (!still()) throw new HttpError(403, 'This is not valid any more');
    this.db.run('UPDATE users SET password = ? WHERE id = ?', stored, id);
    this.db.run('DELETE FROM sessions WHERE user = ?', id);
    this.db.run('DELETE FROM keys WHERE user = ?', id);
    this.db.run('DELETE FROM resets WHERE user = ?', id);
    return this.open(id);
  }

  async changePassword(u: User, old: string, password: string): Promise<string> {
    longEnough(password);
    const key = 'p:' + u.id;
    this.guard(key);
    this.miss(key);
    if (!(await fits(old, u.password))) throw new HttpError(403, 'This is not your password now');
    this.tries.delete(key);
    return this.renew(u.id, password, () => this.user(u.id)?.password === u.password);
  }

  /** A code to set a new password once, for who has forgotten theirs. A newer one replaces it. */
  resetCode(id: string): string {
    if (!this.user(id)) throw new HttpError(404, 'There is no such player');
    const code = randomBytes(18).toString('base64url');
    this.db.run('INSERT OR REPLACE INTO resets VALUES (?, ?, ?)', hash(code), id, Date.now() + DAY);
    return code;
  }

  /** Whose link it is. The browser saves the new password under this name. */
  resetName(code: string, ip: string): string {
    this.guard('i:' + ip);
    const name = this.db.get<{ name: string }>(
      'SELECT u.name FROM resets r JOIN users u ON u.id = r.user WHERE r.code = ? AND r.expires > ?',
      hash(code),
      Date.now(),
    )?.name;
    if (name) return name;
    this.miss('i:' + ip);
    throw new HttpError(403, 'This link is not valid (any more). Ask for a new one.');
  }

  async reset(code: string, password: string, ip: string): Promise<{ user: string; token: string }> {
    this.guard('i:' + ip);
    longEnough(password);
    const valid = () => this.db.get<{ user: string }>('SELECT user FROM resets WHERE code = ? AND expires > ?', hash(code), Date.now())?.user;
    const user = valid();
    if (!user) {
      this.miss('i:' + ip);
      throw new HttpError(403, 'This link is not valid (any more). Ask for a new one.');
    }
    return { user, token: await this.renew(user, password, () => valid() === user) };
  }

  invite(by: User, role: Role, kid: boolean, uses: number, days: number, lobby = ''): string {
    const code = randomBytes(6).toString('base64url');
    this.db.run(
      'INSERT INTO invites (code, role, uses, expires, by_user, kid, lobby) VALUES (?, ?, ?, ?, ?, ?, ?)',
      code,
      kid ? 'user' : role,
      uses,
      Date.now() + days * DAY,
      by.id,
      kid ? 1 : 0,
      lobby,
    );
    return code;
  }

  /** A child is always a user: no code, no computer, nothing to decide. */
  setRole(id: string, role: Role, kid: boolean) {
    this.db.run('UPDATE users SET role = ?, kid = ? WHERE id = ?', kid ? 'user' : role, kid ? 1 : 0, id);
    if (kid) this.db.run('DELETE FROM keys WHERE user = ?', id);
  }

  /** Looks that somebody has put aside. Only they see them, and their names. */
  private outfits(u: User): Outfit[] {
    return (JSON.parse(u.outfits) as Outfit[]).map((o) => ({ name: o.name, look: cleanLook(o.look) }));
  }

  /** Puts a look aside. The same name again replaces it, and no look takes it away. */
  setOutfit(u: User, name: string, look: unknown) {
    if (!name) throw new HttpError(400, 'An outfit needs a name');
    const list = this.outfits(u);
    const i = list.findIndex((o) => o.name.toLowerCase() === name.toLowerCase());
    if (look === null) {
      if (i >= 0) list.splice(i, 1);
    } else if (i >= 0) list[i] = { name, look: cleanLook(look) };
    else if (list.length >= MAX_OUTFITS) throw new HttpError(400, 'You have ' + MAX_OUTFITS + ' outfits. Remove one first.');
    else list.push({ name, look: cleanLook(look) });
    this.db.run('UPDATE users SET outfits = ? WHERE id = ?', JSON.stringify(list), u.id);
  }

  setAnimals(id: string, animals: unknown) {
    this.db.run('UPDATE users SET animals = ? WHERE id = ?', JSON.stringify(cleanAnimals(animals)), id);
  }

  setLook(id: string, look: unknown): Look {
    const l = cleanLook(look);
    this.db.run('UPDATE users SET look = ? WHERE id = ?', JSON.stringify(l), id);
    return l;
  }
}
