// Accounts by invite: a name, a password (scrypt) and a session in a cookie.
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';
import { promisify } from 'node:util';
import type { AccessKey, Me, Role } from '../shared/protocol.ts';
import { cleanAnimals } from '../shared/animals.ts';
import { MAX_OUTFITS, cleanLook, randomLook, type Look, type Outfit } from '../shared/look.ts';
import type { Db } from './db.ts';
import { HttpError } from './http.ts';

const slow = promisify(scrypt) as (p: string, s: Buffer, n: number, o: ScryptOptions) => Promise<Buffer>;
/** How much work a guess is for whoever has got hold of the database. Passwords from before had less. */
const HARD: ScryptOptions = { N: 2 ** 15, r: 8, p: 3, maxmem: 2 ** 26 };
const BEFORE: ScryptOptions = { N: 2 ** 14, r: 8, p: 1 };
/** One after the other: each takes 32 MB and a thread that the files need too. */
let turn: Promise<unknown> = Promise.resolve();
function derive(p: string, s: Buffer, o = HARD): Promise<Buffer> {
  const mine = turn.then(() => slow(p, s, 64, o));
  turn = mine.catch(() => undefined);
  return mine;
}
const DAY = 86_400_000;
const SESSION = 60 * DAY;
const MAX_KEYS = 10;
const hash = (t: string) => createHash('sha256').update(t).digest('hex');

/** In front of a password that is kept with HARD. */
const MARK = '2:';
/** What is missing from BEFORE to HARD. */
const REST: ScryptOptions = { N: 2 ** 14, r: 8, p: 5 };
async function lock(password: string): Promise<string> {
  const salt = randomBytes(16);
  return MARK + salt.toString('hex') + ':' + (await derive(password, salt)).toString('hex');
}
async function fits(password: string, stored: string): Promise<boolean> {
  const hard = stored.startsWith(MARK);
  const [salt, want] = (hard ? stored.slice(MARK.length) : stored).split(':');
  const good = timingSafeEqual(await derive(password, Buffer.from(salt!, 'hex'), hard ? HARD : BEFORE), Buffer.from(want!, 'hex'));
  // The same work for all, so the time says nothing about whose password is an old one.
  if (!good && !hard) await derive(password, Buffer.from(salt!, 'hex'), REST);
  return good;
}
/** What everybody tries first, also with digits and signs around it. */
const COMMON = new Set(
  (
    'password passwort passwrd psswrd psswort qwerty qwertz qwertyuiop qwertzuiop asdfghjkl asdfasdf yxcvbnm zxcvbnm iloveyou ichliebedich ' +
    'qwer qazwsx letmein welcome willkommen hallo hello hallohallo schatz geheim secret test testtest admin administrator master changeme default dragon ' +
    'monkey princess prinzessin sunshine shadow superman batman football fussball baseball starwars pokemon minecraft fortnite computer ' +
    'internet sommer summer winter abc abcd abcdefgh forkade'
  ).split(' '),
);
const ROWS = ['abcdefghijklmnopqrstuvwxyz', '01234567890', 'qwertyuiop', 'qwertzuiop', 'asdfghjkl', 'yxcvbnm', 'zxcvbnm'];
/** How many of its signs are not just the next one on the keyboard, in the alphabet, or the same again. */
const fresh = (s: string) =>
  [...s].filter((c, i) => {
    const before = s[i - 1] ?? ' ';
    return c !== before && !ROWS.some((r) => r.includes(before + c) || r.includes(c + before));
  }).length;
function strong(password: string, name: string) {
  if (password.length < 8 || password.length > 200) throw new HttpError(400, 'The password needs at least 8 characters');
  const all = password.toLowerCase();
  const letters = (s: string) => s.toLowerCase().replace(/[^\p{L}]/gu, '');
  // Twice the same word is no better than once.
  const word = letters(password);
  const words = [word, word.replace(/^(.+?)\1+$/u, '$1')];
  // 1q2w3e4r: every second sign.
  const zigzag = [0, 1].every((k) => fresh([...all].filter((_, i) => i % 2 === k).join('')) < 2);
  if (
    fresh(all) < 4 ||
    zigzag ||
    new Set(all).size < 4 ||
    (/^\d+$/.test(all) && all.length < 12) ||
    words.some((w) => COMMON.has(w) || (w && w === letters(name))) ||
    all === name.toLowerCase()
  )
    throw new HttpError(400, 'This password is easy to guess. Take a longer one, such as a few words.');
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
  /** An admin has shut this account. */
  blocked: number;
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
  /** Names together with addresses where they have signed in since the server runs. */
  private homes = new Set<string>();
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

  /** How somebody comes into a room. */
  appearance(u: User) {
    return { name: u.name, look: cleanLook(JSON.parse(u.look)), animals: cleanAnimals(JSON.parse(u.animals), !u.kid) };
  }

  me(u: User): Me {
    return {
      ...this.appearance(u),
      id: u.id,
      role: u.role,
      outfits: this.outfits(u),
      stars: u.stars,
      kid: !!u.kid,
    };
  }

  bySession(token: string | undefined): User | undefined {
    if (!token) return undefined;
    return this.db.get<User>(
      'SELECT u.* FROM sessions s JOIN users u ON u.id = s.user WHERE s.token = ? AND s.expires > ? AND u.blocked = 0',
      hash(token),
      Date.now(),
    );
  }

  private open(user: string): string {
    if (this.user(user)?.blocked) throw new HttpError(403, 'An admin has blocked this account');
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
    if (!user || user.kid || user.blocked) return undefined;
    this.db.run('UPDATE keys SET used = ? WHERE id = ? AND used < ?', Date.now(), k.id, Date.now() - 60_000);
    // Not its number: that can be given out again after a key is gone.
    return { user, id: hash(key) };
  }

  /** Slows down guessing: ten wrong tries from an address, then a pause. */
  private guard(key: string, most = 10) {
    const t = this.tries.get(key);
    if (t && t.n >= most && t.until > Date.now()) throw new HttpError(429, 'Too many tries. Wait a few minutes.');
    if (t && t.until <= Date.now()) this.tries.delete(key);
  }
  private miss(key: string, minutes = 5) {
    if (this.tries.size > 5000) for (const [k, t] of this.tries) if (t.until <= Date.now()) this.tries.delete(k);
    const t = this.tries.get(key) ?? { n: 0, until: 0 };
    this.tries.set(key, { n: t.n + 1, until: Date.now() + minutes * 60_000 });
  }

  async login(name: string, password: string, ip: string): Promise<string> {
    const [who, from] = ['n:' + name.toLowerCase(), 'i:' + ip];
    this.guard(from);
    // Many addresses together don't guess for long. But they can't lock somebody out from where that one signs in.
    if (!this.homes.has(who + ' ' + ip)) this.guard(who, 50);
    // Counted before the slow part, so that a hundred tries at once are a hundred tries.
    // A name rests for longer than an address: whoever has many addresses would come back every few minutes.
    this.miss(who, 60);
    this.miss(from);
    const u = this.db.get<User>('SELECT * FROM users WHERE name = ?', name);
    // The same work with an unknown name, so the time says nothing.
    if (!(await fits(password, u?.password ?? MARK + '00:' + '00'.repeat(64))) || !u) throw new HttpError(403, 'Wrong name or password');
    // The own name is free again. The address only loses this one try: it may belong to somebody who guesses names.
    this.tries.delete(who);
    const t = this.tries.get(from);
    if (t) t.n--;
    if (this.homes.size > 5000) this.homes.clear();
    this.homes.add(who + ' ' + ip);
    // Now it is known, so it can be kept in the better way.
    const kept = u.password.startsWith(MARK) ? u.password : await lock(password);
    if (!this.db.run('UPDATE users SET password = ? WHERE id = ? AND password = ?', kept, u.id, u.password)) {
      // Somebody has set another password in the meantime, which has ended all sessions, also this one. Or it is the same
      // one, from a second sign-in at the same time.
      const now = this.user(u.id)?.password;
      if (!now || !(await fits(password, now)) || this.user(u.id)?.password !== now) throw new HttpError(403, 'Wrong name or password');
    }
    return this.open(u.id);
  }

  async register(code: string, name: string, password: string, ip: string): Promise<string> {
    this.guard('i:' + ip);
    if (!/^[\p{L}\p{N}][\p{L}\p{N} ._-]{1,19}$/u.test(name)) throw new HttpError(400, 'A name has 2 to 20 letters or digits');
    strong(password, name);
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
    const taken = () => {
      if (!this.db.get('SELECT 1 FROM users WHERE name = ?', name)) return;
      this.miss('i:' + ip);
      throw new HttpError(409, 'This name is taken');
    };
    // Before the slow part, and again after it.
    taken();
    const stored = await lock(password);
    taken();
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
    // Whoever has tried the old one too often can use the new one at once.
    this.tries.delete('p:' + id);
    this.tries.delete('n:' + this.user(id)!.name.toLowerCase());
    return this.open(id);
  }

  async changePassword(u: User, old: string, password: string): Promise<string> {
    strong(password, u.name);
    const key = 'p:' + u.id;
    this.guard(key);
    this.miss(key);
    if (!(await fits(old, u.password))) throw new HttpError(403, 'This is not your password now');
    this.tries.delete(key);
    return this.renew(u.id, password, () => this.user(u.id)?.password === u.password);
  }

  /** A code to set a new password once, for who has forgotten theirs. A newer one replaces it. */
  resetCode(id: string): string {
    const u = this.user(id);
    if (!u) throw new HttpError(404, 'There is no such player');
    if (u.blocked) throw new HttpError(400, 'This account is blocked');
    const code = randomBytes(18).toString('base64url');
    this.db.run('INSERT OR REPLACE INTO resets VALUES (?, ?, ?)', hash(code), id, Date.now() + DAY);
    return code;
  }

  /** Whose link it is. The browser saves the new password under this name. */
  resetName(code: string, ip: string): string {
    return this.resetting(code, ip).name;
  }

  async reset(code: string, password: string, ip: string): Promise<{ user: string; token: string }> {
    const { id, name } = this.resetting(code, ip);
    strong(password, name);
    return { user: id, token: await this.renew(id, password, () => this.byReset(code)?.id === id) };
  }
  private byReset(code: string): User | undefined {
    return this.db.get<User>(
      'SELECT u.* FROM resets r JOIN users u ON u.id = r.user WHERE r.code = ? AND r.expires > ? AND u.blocked = 0',
      hash(code),
      Date.now(),
    );
  }
  /** Only wrong links are counted: whoever has forgotten a password has often tried too much already. */
  private resetting(code: string, ip: string): User {
    const u = this.byReset(code);
    if (u) return u;
    this.guard('i:' + ip);
    this.miss('i:' + ip);
    throw new HttpError(403, 'This link is not valid (any more). Ask for a new one.');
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

  /** Nothing that an admin has handed out, or kept, may lead back in. Nobody knows who made which reset link. */
  private takeBack(id: string) {
    if (this.user(id)?.role !== 'admin') return;
    this.db.run('DELETE FROM invites WHERE by_user = ?', id);
    this.db.run('DELETE FROM resets');
  }

  /** Shuts an account, and ends everything that is signed in with it. What belongs to it stays. */
  block(id: string, on: boolean) {
    if (!this.user(id)) throw new HttpError(404, 'There is no such player');
    this.db.run('UPDATE users SET blocked = ? WHERE id = ?', on ? 1 : 0, id);
    if (!on) return;
    this.takeBack(id);
    for (const t of ['sessions', 'keys', 'resets']) this.db.run('DELETE FROM ' + t + ' WHERE user = ?', id);
  }

  /** A child is always a user: no code, no computer, nothing to decide. */
  setRole(id: string, role: Role, kid: boolean) {
    if (role !== 'admin' || kid) this.takeBack(id);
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

  /** A child picks a name for its animals from the list. */
  setAnimals(u: User, animals: unknown) {
    this.db.run('UPDATE users SET animals = ? WHERE id = ?', JSON.stringify(cleanAnimals(animals, !u.kid)), u.id);
  }

  setLook(id: string, look: unknown): Look {
    const l = cleanLook(look);
    this.db.run('UPDATE users SET look = ? WHERE id = ?', JSON.stringify(l), id);
    return l;
  }
}
