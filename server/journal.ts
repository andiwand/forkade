// What went wrong, for the people who can do something about it: an admin reads all of it, and whoever may change a game
// reads the mistakes that it has made in real matches. Nothing that anybody has said or typed stands here.
import { format } from 'node:util';
import type { JournalLine } from '../shared/protocol.ts';
import type { Db } from './db.ts';

const MOST = 5000;
/** One game with many mistakes doesn't push out those of the others. */
const EACH = 200;
/** The server itself. No game can be called that. */
export const SERVER = '@server';
/** The same again within this time only counts. */
const SAME = 6 * 3_600_000;

export class Journal {
  private db: Db;
  /** The output of the server, as it was before anybody listened. */
  private say = console.error.bind(console);
  constructor(db: Db) {
    this.db = db;
  }

  /** source: the game, 'lobby' or SERVER. */
  add(source: string, version: number, text: string, line = 0) {
    text = text.slice(0, 2000);
    if (source !== SERVER) this.say(source + (version ? '/v' + version : '') + ':', text);
    const at = Date.now();
    const again = this.db.run(
      'UPDATE journal SET n = n + 1, at = ? WHERE source = ? AND version = ? AND text = ? AND line = ? AND at > ?',
      at,
      source,
      version,
      text,
      line,
      at - SAME,
    );
    if (again) return;
    this.db.run('INSERT INTO journal (at, source, version, text, line, n) VALUES (?, ?, ?, ?, ?, 1)', at, source, version, text, line);
    this.db.run(
      'DELETE FROM journal WHERE source = ? AND id <= (SELECT id FROM journal WHERE source = ? ORDER BY id DESC LIMIT 1 OFFSET ?)',
      source,
      source,
      EACH,
    );
    this.db.run('DELETE FROM journal WHERE source <> ? AND id <= (SELECT max(id) FROM journal) - ?', SERVER, MOST);
  }

  /** The newest first. Without a source, all of them. */
  list(source: string | null = null, most = 300): JournalLine[] {
    return this.db.all<JournalLine>(
      'SELECT at, source, version, text, line, n FROM journal WHERE ? IS NULL OR source = ? ORDER BY at DESC, id DESC LIMIT ?',
      source,
      source,
      most,
    );
  }

  /** What the server itself complains about goes to its own output, as before, and here. */
  listen() {
    for (const kind of ['error', 'warn'] as const) {
      const say = console[kind].bind(console);
      console[kind] = (...a: unknown[]) => {
        say(...a);
        try {
          this.add(SERVER, 0, format(...a));
        } catch {
          // The database may be closed already.
        }
      };
    }
  }
}
