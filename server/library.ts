// The games, as a git repository in the data folder: one folder per game with its game.ts.
//
//   <data>/games/bad-manners/game.ts     the newest version
//   tag bad-manners/v3                   version 3
//
// Games were JavaScript once: versions from then are a game.js, and stay as they are.
//
// Each saved version is a commit by the person who made it, and a tag. Where a game comes from is in
// the trailers of the commit ("Forked-From: bad-manners/v3"). So one can clone the repository, look at
// the history or push it somewhere with plain git. Who may play a game is in the database.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { HttpError } from './http.ts';

const exec = promisify(execFile);
const SLUG = /^[a-z0-9][a-z0-9-]{0,47}$/;
/** Letters in a script. The longest one that comes with Forkade has a third of it. */
export const MAX_CODE = 200_000;
export const TOO_LONG = 'A game has at most ' + MAX_CODE / 1000 + ',000 letters';
const FILE = 'game.ts';
const OLD = 'game.js';
/** The id of a game from the name of its file in games/, or null when it is none. */
export const gameOf = (file: string): string | null => {
  const id = /^([^.]+)\.[tj]s$/.exec(file)?.[1];
  return isSlug(id) ? id : null;
};
export const isSlug = (v: unknown): v is string => typeof v === 'string' && SLUG.test(v);

interface Version {
  n: number;
  author: string;
  at: number;
  note: string;
  from: string[];
  /** Who had the ideas in it, besides the author. */
  ideas: string[];
  /** Hash of the built-in file it was copied from. */
  builtin: string | null;
  /** The commit of the repository that it came from while the server ran. */
  synced: string | null;
}

/** Somebody else has saved in the meantime. */
export class Conflict extends HttpError {
  constructor(latest: number) {
    super(409, 'Somebody saved version ' + latest + ' in the meantime. Copy your text, reload, and merge.');
  }
}

/** One line without control characters: the history is read back by them. */
const line = (s: string, max: number) =>
  s
    .replace(/[\x00-\x1f\x7f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

export class Library {
  readonly dir: string;
  private versions = new Map<string, Version[]>();
  private queue: Promise<unknown> = Promise.resolve();

  constructor(dir: string) {
    this.dir = dir;
  }

  private async git(...args: string[]): Promise<string> {
    const { stdout } = await exec(
      'git',
      ['-C', this.dir, '-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', '-c', 'core.autocrlf=false', ...args],
      {
        maxBuffer: 32 * 1024 * 1024,
        env: {
          PATH: process.env.PATH,
          HOME: this.dir,
          GIT_CONFIG_NOSYSTEM: '1',
          GIT_TERMINAL_PROMPT: '0',
          GIT_COMMITTER_NAME: 'Forkade',
          GIT_COMMITTER_EMAIL: 'forkade@localhost',
        },
      },
    );
    return stdout;
  }

  /** One change at a time. */
  private serial<T>(f: () => Promise<T>): Promise<T> {
    const p = this.queue.then(f, f);
    this.queue = p.catch(() => undefined);
    return p;
  }

  /** When everything that is being saved is there. */
  async settled() {
    await this.queue;
  }

  /** With the folder of the games that come with Forkade, so that one of them is known also after a crash. */
  async open(from?: string) {
    mkdirSync(this.dir, { recursive: true });
    // Left behind when the computer went off in the middle of a commit. Nobody else writes here now.
    rmSync(join(this.dir, '.git/index.lock'), { force: true });
    if (!existsSync(join(this.dir, '.git'))) {
      await this.git('init', '-q', '-b', 'main');
      writeFileSync(join(this.dir, 'README.md'), '# Games of this Forkade\n\nOne folder per game. Every version is a tag, such as `bad-manners/v3`.\n');
      await this.git('add', 'README.md');
      await this.git('commit', '-q', '-m', 'Start the library', '--author', 'Forkade <forkade@localhost>');
    }
    await this.reload();
    // What was changed with git from outside (a pull, a commit) becomes a version too.
    for (const e of readdirSync(this.dir, { withFileTypes: true })) {
      const file = e.isDirectory() && isSlug(e.name) && [FILE, OLD].map((f) => join(this.dir, e.name, f)).find((f) => existsSync(f));
      if (!file) continue;
      try {
        const code = readFileSync(file, 'utf8');
        const last = this.latest(e.name);
        if (last && (await this.code(e.name, last)) === code) continue;
        const ours = from && this.file(from, e.name);
        if (ours && readFileSync(ours, 'utf8') === code) await this.save(e.name, code, this.own(e.name, code));
        else await this.save(e.name, code, { author: 'git', note: 'Changed outside of Forkade' });
      } catch (err) {
        // One broken game must not keep the others away.
        console.error('The game ' + e.name + ' can not be read:', (err as Error).message);
      }
    }
  }

  private async reload() {
    this.versions.clear();
    const text = await this.git(
      'for-each-ref',
      'refs/tags',
      '--format=%(refname:short)%1f%(authorname)%(*authorname)%1f%(authordate:unix)%(*authordate:unix)%1f%(contents)%1e',
    );
    for (const rec of text.split('\x1e')) {
      const [ref, author, at, message] = rec.replace(/^\n/, '').split('\x1f');
      const m = /^([a-z0-9-]+)\/v(\d+)$/.exec(ref ?? '');
      if (!m) continue;
      const trailer = (k: string) => [...(message ?? '').matchAll(new RegExp('^' + k + ': (.+)$', 'gm'))].map((x) => x[1]!);
      const list = this.versions.get(m[1]!) ?? [];
      list.push({
        n: Number(m[2]),
        author: author ?? '',
        at: Number(at) * 1000,
        note: (message ?? '').split('\n')[0]!.replace(/^[a-z0-9-]+: /, ''),
        from: trailer('Forked-From'),
        ideas: trailer('Idea-By'),
        builtin: trailer('Builtin')[0] ?? null,
        synced: trailer('Synced')[0] ?? null,
      });
      this.versions.set(
        m[1]!,
        list.sort((a, b) => a.n - b.n),
      );
    }
  }

  list(): string[] {
    return [...this.versions.keys()].sort();
  }
  history(id: string): Version[] {
    return this.versions.get(id) ?? [];
  }
  latest(id: string): number {
    return this.history(id).at(-1)?.n ?? 0;
  }

  /** The code of a version, the newest when none is named. */
  async code(id: string, version?: number): Promise<string> {
    const n = version ?? this.latest(id);
    if (!isSlug(id) || !this.history(id).some((v) => v.n === n)) throw new Error('There is no ' + id + '/v' + n);
    const show = (f: string) => this.git('show', 'refs/tags/' + id + '/v' + n + ':' + id + '/' + f);
    return show(FILE).catch(() => show(OLD));
  }

  /** Saves a new version. The same code again makes none. */
  save(
    id: string,
    code: string,
    o: { author: string; note: string; from?: string[]; ideas?: string[]; builtin?: string; synced?: string; base?: number },
  ): Promise<number> {
    return this.serial(() => this.write(id, code, o));
  }
  /** The first version of a new game, under a free name. */
  create(title: string, code: string, o: { author: string; note: string; from?: string[]; ideas?: string[] }): Promise<string> {
    return this.serial(async () => {
      const id = this.slug(title);
      await this.write(id, code, o);
      return id;
    });
  }

  private async write(id: string, code: string, o: Parameters<Library['save']>[2]): Promise<number> {
    if (!isSlug(id)) throw new Error('Not a name for a game: ' + id);
    if (code.length > MAX_CODE) throw new HttpError(400, TOO_LONG);
    const last = this.latest(id);
    if (o.base !== undefined && o.base !== last) throw new Conflict(last);
    if (last && (await this.code(id, last)) === code) return last;
    const n = last + 1;
    mkdirSync(join(this.dir, id), { recursive: true });
    writeFileSync(join(this.dir, id, FILE), code);
    const old = existsSync(join(this.dir, id, OLD)) ? [id + '/' + OLD] : [];
    if (old.length) rmSync(join(this.dir, id, OLD));
    const files = [id + '/' + FILE, ...old];
    const who = line(o.author.replace(/[<>]/g, ''), 60) || 'somebody';
    const note = line(o.note, 200) || (last ? 'Change' : 'First version');
    const ideas = (o.ideas ?? []).map((i) => line(i, 60));
    const trailers = [
      ...(o.from ?? []).map((f) => 'Forked-From: ' + f),
      ...ideas.map((i) => 'Idea-By: ' + i),
      ...(o.builtin ? ['Builtin: ' + o.builtin] : []),
      ...(o.synced ? ['Synced: ' + o.synced] : []),
    ];
    await this.git('add', '-A', '--', ...files);
    await this.git(
      'commit',
      '-q',
      '--allow-empty',
      '--author',
      who + ' <' + createHash('sha256').update(who).digest('hex').slice(0, 12) + '@forkade.local>',
      '-m',
      id + ': ' + note + (trailers.length ? '\n\n' + trailers.join('\n') : ''),
      '--',
      ...files,
    );
    await this.git('tag', id + '/v' + n);
    const list = this.versions.get(id) ?? [];
    list.push({ n, author: who, at: Date.now(), note, from: o.from ?? [], ideas, builtin: o.builtin ?? null, synced: o.synced ?? null });
    this.versions.set(id, list);
    return n;
  }

  /** A free name for a new game. */
  slug(title: string): string {
    const base =
      title
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40) || 'game';
    let s = base;
    for (let i = 2; this.versions.has(s) || s === 'lobby'; i++) s = base + '-' + i;
    return s;
  }

  hash(code: string): string {
    return createHash('sha256').update(code).digest('hex').slice(0, 16);
  }
  /** Whether a file from outside is new here. Who has changed a game here keeps it. */
  compare(id: string, code: string): 'new' | 'known' | 'changed here' {
    const known = this.history(id);
    if (known.some((v) => v.builtin === this.hash(code))) return 'known';
    return known.length && !known.at(-1)!.builtin ? 'changed here' : 'new';
  }

  private file(from: string, id: string): string | undefined {
    return [id + '.ts', id + '.js'].map((x) => join(from, x)).find((x) => existsSync(x));
  }
  private own(id: string, code: string) {
    return { author: 'Forkade', note: this.latest(id) ? 'Update from Forkade' : 'Comes with Forkade', builtin: this.hash(code) };
  }

  /** The versions that are the same as the files that come with Forkade. */
  shipped(from: string): { id: string; n: number }[] {
    return this.list().flatMap((id) => {
      const f = this.file(from, id);
      if (!f) return [];
      const hash = this.hash(readFileSync(f, 'utf8'));
      const v = this.history(id).find((h) => h.builtin === hash);
      return v ? [{ id, n: v.n }] : [];
    });
  }

  /** Those of which the version that comes with Forkade has never been here, because somebody has another one. */
  async shadowed(from: string): Promise<string[]> {
    const all = await Promise.all(this.list().map(async (id) => ((await this.hidden(from, id)) === null ? [] : [id])));
    return all.flat();
  }
  /** Our version of such a game. */
  private async hidden(from: string, id: string): Promise<string | null> {
    const f = this.file(from, id);
    const code = f ? readFileSync(f, 'utf8') : null;
    return code !== null && this.compare(id, code) === 'changed here' && (await this.code(id)) !== code ? code : null;
  }
  async takeOurs(id: string, from: string) {
    const code = await this.hidden(from, id);
    if (code === null) throw new HttpError(400, 'There is no other version of it');
    await this.save(id, code, this.own(id, code));
  }

  /** Copies the games that come with Forkade. A newer one replaces the old, unless somebody has changed it here. */
  async seed(from: string) {
    for (const f of readdirSync(from)) {
      const id = gameOf(f);
      if (!id) continue;
      const code = readFileSync(join(from, f), 'utf8');
      if (this.compare(id, code) !== 'new') continue;
      await this.save(id, code, this.own(id, code));
    }
  }
}
