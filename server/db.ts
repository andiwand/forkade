// Accounts, sessions, invites, the state of games, results and what the LLM has cost. The code of
// the games is not here: it is in a git repository (server/library.ts).
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

export class Db {
  private db: DatabaseSync;
  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, password TEXT NOT NULL,
        role TEXT NOT NULL, look TEXT NOT NULL, stars INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS invites (
        code TEXT PRIMARY KEY, role TEXT NOT NULL, uses INTEGER NOT NULL, expires INTEGER NOT NULL, by_user TEXT);
      CREATE TABLE IF NOT EXISTS games (
        id TEXT PRIMARY KEY, status TEXT NOT NULL, owner TEXT, plays INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS likes (game TEXT NOT NULL, user TEXT NOT NULL, PRIMARY KEY (game, user));
      CREATE TABLE IF NOT EXISTS saves (game TEXT NOT NULL, user TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (game, user));
      CREATE TABLE IF NOT EXISTS results (
        id INTEGER PRIMARY KEY, game TEXT NOT NULL, version INTEGER NOT NULL, at INTEGER NOT NULL, rows TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS results_game ON results (game);
      CREATE TABLE IF NOT EXISTS lengths (game TEXT NOT NULL, version INTEGER NOT NULL, secs REAL NOT NULL, PRIMARY KEY (game, version));
      CREATE TABLE IF NOT EXISTS ai_usage (at INTEGER NOT NULL, user TEXT, usd REAL NOT NULL);
      CREATE TABLE IF NOT EXISTS talks (
        game TEXT NOT NULL, version INTEGER NOT NULL, log TEXT NOT NULL, PRIMARY KEY (game, version));
      CREATE TABLE IF NOT EXISTS journal (
        id INTEGER PRIMARY KEY, at INTEGER NOT NULL, source TEXT NOT NULL, version INTEGER NOT NULL, text TEXT NOT NULL,
        line INTEGER NOT NULL, n INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS ideas (
        id INTEGER PRIMARY KEY, job TEXT, game TEXT, user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        text TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'open', at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS resets (
        code TEXT PRIMARY KEY, user TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS minis (
        game TEXT NOT NULL, user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, score INTEGER NOT NULL, at INTEGER NOT NULL,
        PRIMARY KEY (game, user));
      CREATE TABLE IF NOT EXISTS keys (
        id INTEGER PRIMARY KEY, key TEXT NOT NULL UNIQUE, user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL, created INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS pictures (
        id INTEGER PRIMARY KEY, game TEXT NOT NULL, type TEXT NOT NULL, data BLOB NOT NULL, seen INTEGER NOT NULL, at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS lobbies (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, game TEXT NOT NULL, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS config (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    `);
    this.column('users', 'kid', 'INTEGER NOT NULL DEFAULT 0');
    this.column('users', 'outfits', "TEXT NOT NULL DEFAULT '[]'");
    this.column('users', 'animals', "TEXT NOT NULL DEFAULT '{}'");
    this.column('users', 'lobbies', "TEXT NOT NULL DEFAULT '[]'");
    this.column('users', 'lobby', "TEXT NOT NULL DEFAULT ''");
    this.column('users', 'blocked', 'INTEGER NOT NULL DEFAULT 0');
    this.column('invites', 'kid', 'INTEGER NOT NULL DEFAULT 0');
    this.column('invites', 'lobby', "TEXT NOT NULL DEFAULT ''");
    this.column('games', 'approved', 'INTEGER NOT NULL DEFAULT 0');
    this.column('ideas', 'taker', 'TEXT');
    this.column('ideas', 'reply', "TEXT NOT NULL DEFAULT ''");
    this.column('results', 'secs', 'REAL NOT NULL DEFAULT 0');
  }
  /** Columns that came later: databases from before get them too. */
  private column(table: string, name: string, type: string) {
    if (!this.all<{ name: string }>('SELECT name FROM pragma_table_info(?)', table).some((c) => c.name === name))
      this.db.exec('ALTER TABLE ' + table + ' ADD COLUMN ' + name + ' ' + type);
  }
  all<T>(sql: string, ...args: SQLInputValue[]): T[] {
    return this.db.prepare(sql).all(...args) as T[];
  }
  get<T>(sql: string, ...args: SQLInputValue[]): T | undefined {
    return this.db.prepare(sql).get(...args) as T | undefined;
  }
  run(sql: string, ...args: SQLInputValue[]): number {
    return Number(this.db.prepare(sql).run(...args).changes);
  }
  config<T>(key: string, d: T): T {
    const r = this.get<{ value: string }>('SELECT value FROM config WHERE key = ?', key);
    return r ? (JSON.parse(r.value) as T) : d;
  }
  setConfig(key: string, value: unknown) {
    this.run('INSERT INTO config VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, JSON.stringify(value));
  }
  close() {
    this.db.close();
  }
}
