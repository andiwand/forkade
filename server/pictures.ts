// Pictures of a game for its card: some come with the built-in games, others are taken during a match.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { User } from './auth.ts';
import type { Db } from './db.ts';
import { HttpError } from './http.ts';

const MOST = 4;
const LARGEST = 400_000;

/** Only what really is one of these, whatever it says it is. */
function kind(b: Buffer): string | null {
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'image/jpeg' : null;
}

export class Pictures {
  private db: Db;
  private folder: string;
  constructor(db: Db, folder: string) {
    this.db = db;
    this.folder = folder;
  }

  private shipped(game: string): string | null {
    const p = join(this.folder, game + '.webp');
    return /^[a-z0-9-]+$/.test(game) && existsSync(p) ? p : null;
  }

  /** Names for the address. Children see those that an admin has seen. */
  list(u: User, game: string): string[] {
    const own = this.db.all<{ id: number }>('SELECT id FROM pictures WHERE game = ? AND seen >= ? ORDER BY id DESC', game, u.kid ? 1 : 0);
    return [...own.map((p) => String(p.id)), ...(this.shipped(game) ? ['0'] : [])].slice(0, MOST);
  }

  get(u: User, game: string, name: string): { type: string; data: Uint8Array } {
    const file = name === '0' ? this.shipped(game) : null;
    if (file) return { type: 'image/webp', data: readFileSync(file) };
    const p = this.db.get<{ type: string; data: Uint8Array }>(
      'SELECT type, data FROM pictures WHERE id = ? AND game = ? AND seen >= ?',
      Number(name) || 0,
      game,
      u.kid ? 1 : 0,
    );
    if (!p) throw new HttpError(404, 'There is no such picture');
    return p;
  }

  add(u: User, game: string, image: string) {
    const data = Buffer.from(/^data:image\/(?:webp|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(image)?.[1] ?? '', 'base64');
    const type = kind(data);
    if (!type || data.length > LARGEST) throw new HttpError(400, 'A picture as WebP or JPEG, up to 400 kB');
    // Browsers keep a picture by its number, so no number comes twice, also not after the newest one is gone.
    const id = Math.max(Date.now(), (this.db.get<{ n: number | null }>('SELECT max(id) n FROM pictures')!.n ?? 0) + 1);
    this.db.run(
      'INSERT INTO pictures (id, game, type, data, seen, at) VALUES (?, ?, ?, ?, ?, ?)',
      id,
      game,
      type,
      data,
      u.role === 'admin' ? 1 : 0,
      Date.now(),
    );
    this.trim(game);
  }
  /** The newest ones stay. Those that an admin has seen count on their own, so new ones don't take them away from children. */
  private trim(game: string) {
    for (const seen of [0, 1])
      this.db.run(
        'DELETE FROM pictures WHERE game = ? AND seen = ? AND id NOT IN (SELECT id FROM pictures WHERE game = ? AND seen = ? ORDER BY id DESC LIMIT ?)',
        ...[game, seen, game, seen, MOST],
      );
  }

  remove(game: string, name: string) {
    this.db.run('DELETE FROM pictures WHERE game = ? AND id = ?', game, Number(name) || 0);
  }

  /** An admin has published the game with these. One that came a second ago waits for the next time. */
  approve(game: string, names: unknown[]) {
    for (const name of names.slice(0, MOST)) this.db.run('UPDATE pictures SET seen = 1 WHERE game = ? AND id = ?', game, Number(name) || 0);
    this.trim(game);
  }
}
