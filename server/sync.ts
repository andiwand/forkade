// Takes games from a git repository while the server runs: write a game with any tool, push it, and it
// is here a few minutes later. Only the files in games/ are read, never the engine. A
// version has to pass the playtest first, and one that somebody has changed here stays as it is.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { Db } from './db.ts';
import type { Games } from './games.ts';
import { HttpError } from './http.ts';
import { MAX_CODE, gameOf } from './library.ts';
import { playtestOf } from './rooms.ts';

const exec = promisify(execFile);
const EVERY = 5 * 60_000;
const MAX_GAMES = 200;

interface SyncState {
  /** "https://github.com/somebody/games", with "#branch" if it is not the main one. Empty is off. */
  url: string;
  at: number;
  commit: string;
  /** What the last look brought, one line for each game that is worth a word. */
  notes: string[];
  error: string;
}

/** Splits an address, or throws. Only https: git also knows addresses that run commands or read files. */
export function parseUrl(v: string): { repo: string; branch: string } {
  const m = /^(https:\/\/[a-z0-9.-]+(?::\d+)?\/[\w./~-]+?)\/?(?:#([\w./-]+))?$/i.exec(v.trim());
  if (!m || m[1]!.includes('..') || m[2]?.startsWith('-') || m[2]?.includes('..'))
    throw new HttpError(400, 'An address looks like https://github.com/name/repository');
  return { repo: m[1]!, branch: m[2] ?? 'HEAD' };
}

export class Sync {
  private db: Db;
  private games: Games;
  private dir: string;
  private timer: ReturnType<typeof setInterval> | null = null;
  private running: Promise<void> | null = null;
  /** Counts up with every new address: a run for an old one stops. */
  private era = 0;
  private ran = -1;
  /** Versions that did not pass, so that they are not tried again and again. */
  private refused = new Map<string, string>();
  /** Something could not be tested, so the same commit is looked at again. */
  private again = false;
  state: SyncState = { url: '', at: 0, commit: '', notes: [], error: '' };
  onNews: (text: string) => void = () => undefined;

  constructor(db: Db, games: Games, dir: string) {
    this.db = db;
    this.games = games;
    this.dir = dir;
  }

  /** What an admin has set comes before the environment. */
  start(preset = '') {
    this.state.url = this.db.config('sync.url', preset);
    this.timer = setInterval(() => void this.now(), EVERY);
    this.timer.unref();
    void this.now();
  }
  stop() {
    if (this.timer) clearInterval(this.timer);
  }

  set(url: string) {
    if (url) parseUrl(url);
    this.era++;
    this.db.setConfig('sync.url', url);
    this.refused.clear();
    this.state = { url, at: 0, commit: '', notes: [], error: '' };
  }

  now(): Promise<void> {
    if (!this.state.url) return Promise.resolve();
    const era = this.era;
    return (this.running ??= this.look().finally(() => (this.running = null))).then(() => (era === this.era && this.ran !== era ? this.now() : undefined));
  }

  private async git(...args: string[]): Promise<string> {
    const { stdout } = await exec('git', ['-C', this.dir, '-c', 'core.hooksPath=/dev/null', ...args], {
      timeout: 60_000,
      maxBuffer: 4 * 1024 * 1024,
      env: { PATH: process.env.PATH, HOME: this.dir, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0', GIT_ALLOW_PROTOCOL: 'https' },
    });
    return stdout;
  }

  private async look(): Promise<void> {
    const { url } = this.state;
    const era = (this.ran = this.era);
    try {
      const { repo, branch } = parseUrl(url);
      mkdirSync(this.dir, { recursive: true });
      if (!existsSync(join(this.dir, 'HEAD'))) await this.git('init', '-q', '--bare');
      await this.git('fetch', '-q', '--depth', '1', '--no-tags', '--', repo, branch);
      const commit = (await this.git('rev-parse', 'FETCH_HEAD')).trim();
      if (era !== this.era) return;
      if (commit !== this.state.commit) await this.take(commit, era);
      if (era !== this.era) return;
      Object.assign(this.state, { commit: this.again ? '' : commit, at: Date.now(), error: '' });
    } catch (e) {
      const said = String((e as { stderr?: string }).stderr || (e as Error).message);
      if (era === this.era) Object.assign(this.state, { at: Date.now(), error: said.trim().split('\n').at(-1)!.slice(0, 200) });
    }
  }

  private async take(commit: string, era: number) {
    const notes: string[] = [];
    this.again = false;
    const tree = (await this.git('ls-tree', '-l', commit, 'games/')).split('\n').slice(0, MAX_GAMES);
    for (const line of tree) {
      if (era !== this.era) return;
      const m = /^100\d{3} blob [0-9a-f]+ +(\d+)\tgames\/([^/]+)$/.exec(line);
      const id = m && gameOf(m[2]!);
      if (!id) continue;
      if (Number(m[1]) > MAX_CODE) {
        notes.push(id + ': too long');
        continue;
      }
      const note = await this.offer(id, await this.git('show', commit + ':games/' + m[2]), commit);
      if (note) notes.push(id + ': ' + note);
    }
    this.state.notes = notes;
  }

  /** One game from the repository. Returns what there is to say about it, or null when all is as it was. */
  async offer(id: string, code: string, commit: string): Promise<string | null> {
    const lib = this.games.library;
    const what = lib.compare(id, code);
    const now = lib.history(id).at(-1);
    // An older version counts again when the repository has gone back to it.
    // Or when an update of the server brought an older one than what was here from the repository.
    const hash = lib.hash(code);
    const back = !!now?.builtin && now.builtin !== hash && (!!now.synced || lib.history(id).some((v) => v.builtin === hash && v.synced));
    if (what === 'known' && !back) return null;
    if (what === 'changed here') return 'changed on this server, so it stays as it is';
    const key = id + ' ' + lib.hash(code);
    const before = this.refused.get(key);
    if (before) return before;
    // The playtest takes a while. Who saves here in that time wins.
    const base = lib.latest(id);
    const report = await playtestOf(code);
    if (report.late) {
      this.again = true;
      return 'could not be tested yet, because the server is busy';
    }
    if (!report.ok) {
      const why = 'did not pass the playtest: ' + (report.errors[0] ?? 'it crashed').slice(0, 200);
      this.refused.set(key, why);
      return why;
    }
    const version = await this.games.synced(id, code, commit, report, base);
    this.onNews((version > 1 ? 'A new version of ' : 'A new game: ') + (this.games.manifestNow(id)?.name ?? id));
    return 'v' + version + ' is here';
  }
}
