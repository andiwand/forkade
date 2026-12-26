// The places where people meet. Each lobby has a name and a world, which is a game with lobby: true. An admin
// says who may go where; whoever has nothing else is in the first one.
import { randomBytes } from 'node:crypto';
import type { User } from './auth.ts';
import type { Db } from './db.ts';
import type { Games } from './games.ts';
import { HttpError } from './http.ts';

export interface Lobby {
  id: string;
  name: string;
  game: string;
}
/** The one that is always there. */
export const MAIN = 'main';
/** Each that somebody is in runs in a process of its own. */
const MAX = 12;

export class Lobbies {
  private db: Db;
  private games: Games;
  constructor(db: Db, games: Games) {
    this.db = db;
    this.games = games;
    // Before there were several, the settings knew the world of the only one.
    db.run('INSERT OR IGNORE INTO lobbies VALUES (?, ?, ?, 0)', MAIN, 'Forkade', db.config('lobby', 'lobby'));
  }

  list(): Lobby[] {
    return this.db.all<Lobby>('SELECT id, name, game FROM lobbies ORDER BY created, id');
  }
  get(id: string): Lobby | undefined {
    return this.db.get<Lobby>('SELECT id, name, game FROM lobbies WHERE id = ?', id);
  }

  /** Where somebody may go, and never nowhere. An admin may go everywhere. */
  of(u: User, all = this.list()): Lobby[] {
    if (u.role === 'admin') return all;
    const may = new Set(JSON.parse(u.lobbies) as string[]);
    const own = all.filter((l) => may.has(l.id));
    return own.length ? own : all.filter((l) => l.id === MAIN);
  }
  /** Everybody who may come to a lobby. */
  people(id: string): Set<string> {
    return this.who(new Set([id]));
  }
  /** Everybody whom somebody may meet. The others are nobody to them. */
  known(u: User): Set<string> {
    return this.who(new Set(this.of(u).map((l) => l.id)));
  }
  private who(ids: Set<string>): Set<string> {
    const all = this.list();
    const users = this.db.all<User>('SELECT * FROM users');
    return new Set(users.filter((u) => this.of(u, all).some((l) => ids.has(l.id))).map((u) => u.id));
  }

  /** Where somebody comes in: where they were the last time, if they still may. */
  home(u: User): string {
    const may = this.of(u);
    // An admin may go everywhere, but begins where the others are.
    return (may.find((l) => l.id === u.lobby) ?? may.find((l) => l.id === MAIN) ?? may[0]!).id;
  }
  stay(u: User, id: string) {
    u.lobby = id;
    this.db.run('UPDATE users SET lobby = ? WHERE id = ?', id, u.id);
  }

  /** A new lobby, or another name or world for one. Returns its id. */
  async save(u: User, id: string, name: string, game: unknown): Promise<string> {
    const old = id ? this.get(id) : undefined;
    if (id && !old) throw new HttpError(404, 'There is no such lobby');
    const next = { name: name || old?.name || '', game: game === undefined ? (old?.game ?? 'lobby') : await this.games.world(u, game) };
    if (!next.name) throw new HttpError(400, 'A lobby needs a name');
    const all = this.list();
    if (all.some((l) => l.id !== id && l.name.toLowerCase() === next.name.toLowerCase())) throw new HttpError(409, 'There is a lobby with this name');
    if (old) {
      this.db.run('UPDATE lobbies SET name = ?, game = ? WHERE id = ?', next.name, next.game, id);
      return id;
    }
    if (all.length >= MAX) throw new HttpError(400, 'There are ' + MAX + ' lobbies. Remove one first.');
    const fresh = randomBytes(4).toString('hex');
    this.db.run('INSERT INTO lobbies VALUES (?, ?, ?, ?)', fresh, next.name, next.game, Date.now());
    return fresh;
  }

  /** Nobody may end up in the first lobby only because their own one is gone. */
  remove(id: string) {
    if (id === MAIN) throw new HttpError(400, 'The first lobby always stays');
    if (!this.get(id)) throw new HttpError(404, 'There is no such lobby');
    const left = this.db.all<{ name: string; lobbies: string }>('SELECT name, lobbies FROM users').filter((u) => u.lobbies === JSON.stringify([id]));
    if (left.length) throw new HttpError(409, 'It is the only lobby of ' + left.map((u) => u.name).join(', ') + '. Choose another one for them first.');
    for (const u of this.db.all<{ id: string; lobbies: string }>('SELECT id, lobbies FROM users')) {
      const may = JSON.parse(u.lobbies) as string[];
      if (may.includes(id))
        this.assign(
          u.id,
          may.filter((x) => x !== id),
        );
    }
    this.db.run('UPDATE invites SET uses = 0 WHERE lobby = ?', id);
    this.db.run('DELETE FROM lobbies WHERE id = ?', id);
  }

  assign(user: string, ids: unknown) {
    const want = Array.isArray(ids) ? ids : [];
    const may = this.list().flatMap((l) => (want.includes(l.id) ? [l.id] : []));
    if (!this.db.run('UPDATE users SET lobbies = ? WHERE id = ?', JSON.stringify(may), user)) throw new HttpError(404, 'There is no such player');
  }
}
