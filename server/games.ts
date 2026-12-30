// Which games there are, who may see and change them, and what they say about themselves.
import { fileURLToPath } from 'node:url';
import type { Device } from '../shared/devices.ts';
import type { GameInfo, GameStatus, Manifest, Role } from '../shared/protocol.ts';
import { REALMS } from '../shared/realms.ts';
import { TWO } from '../shared/teams.ts';
import { rank, type User } from './auth.ts';
import type { Db } from './db.ts';
import { HttpError } from './http.ts';
import { isSlug, type Library } from './library.ts';
import { Pictures } from './pictures.ts';
import { manifestOf, playtestOf } from './rooms.ts';
import type { PlaytestReport } from '../engine/playtest.ts';

interface Row {
  id: string;
  status: GameStatus;
  owner: string | null;
  plays: number;
  /** The version that an admin has published, or 0. */
  approved: number;
  created: number;
}

const MAX_SAVES = 200;

export class Games {
  private db: Db;
  readonly library: Library;
  readonly pictures: Pictures;
  private manifests = new Map<string, Manifest | null>();
  private measuring = false;
  private builtin = '';
  onChange: () => void = () => undefined;

  constructor(db: Db, library: Library) {
    this.db = db;
    this.library = library;
    this.pictures = new Pictures(db, fileURLToPath(new URL('../games/pictures', import.meta.url)));
  }

  async open(builtin: string) {
    this.builtin = builtin;
    await this.library.open(builtin);
    await this.library.seed(builtin);
    await Promise.all(this.library.list().map((id) => this.manifest(id)));
    for (const id of this.library.list()) this.arrived(id, this.library.history(id)[0]!.builtin ? 'published' : 'draft');
    // What comes with Forkade needs nobody's approval.
    for (const id of this.library.list()) {
      const last = this.library.history(id).findLast((v) => v.builtin && !v.synced);
      if (last) this.db.run('UPDATE games SET approved = max(approved, ?) WHERE id = ?', last.n, id);
    }
    // The same when it came from the repository first, and with an update of Forkade later.
    for (const { id, n } of this.library.shipped(builtin)) this.db.run('UPDATE games SET approved = max(approved, ?) WHERE id = ?', n, id);
    await Promise.all(
      this.db
        .all<Row>('SELECT * FROM games WHERE approved > 0')
        .filter((g) => this.library.latest(g.id))
        .map((g) => this.manifest(g.id, g.approved)),
    );
  }

  /** A game that nobody here has made. What is still being tried out waits for an admin as a beta. */
  private arrived(id: string, status: GameStatus) {
    const beta = status === 'published' && this.manifestNow(id)?.tags.includes('prototype');
    this.db.run('INSERT OR IGNORE INTO games (id, status, created) VALUES (?, ?, ?)', id, beta ? 'beta' : status, Date.now());
  }

  async manifest(id: string, version = this.library.latest(id)): Promise<Manifest | null> {
    const key = id + '/v' + version;
    const known = this.manifests.get(key);
    if (known !== undefined) return known;
    const code = await this.library.code(id, version).catch((e: Error) => {
      // One game that can't be read must not keep the server from starting.
      console.error('The game ' + key + ' can not be read:', e.message.slice(0, 200));
      return null;
    });
    if (code === null) return null;
    const r = await manifestOf(code);
    // The computer was too busy: that says nothing about the game.
    if ('error' in r && r.late) return null;
    const m = 'manifest' in r ? r.manifest : null;
    this.manifests.set(key, m);
    return m;
  }

  /** What the newest version says about itself. */
  manifestNow(id: string): Manifest | null {
    return this.manifests.get(id + '/v' + this.library.latest(id)) ?? null;
  }

  /** A version from the repository that this server follows. Children wait until an admin publishes it. */
  async synced(id: string, code: string, commit: string, report: PlaytestReport, base: number): Promise<number> {
    const known = base > 0;
    const version = await this.library.save(id, code, {
      base,
      author: 'Forkade',
      note: known ? 'Update from the repository' : 'From the repository',
      builtin: this.library.hash(code),
      synced: commit,
    });
    await this.manifest(id, version);
    this.arrived(id, 'published');
    this.took(id, version, report);
    this.onChange();
    return version;
  }

  /** Games that come with Forkade, but were changed or made here, so that ours is not seen. */
  async shadowed(): Promise<{ id: string; title: string; by: string }[]> {
    return (await this.library.shadowed(this.builtin)).map((id) => ({
      id,
      title: this.manifestNow(id)?.name ?? id,
      by: this.library.history(id).at(-1)!.author,
    }));
  }
  /** Takes the version that comes with Forkade after all. What was here stays in the history, and whose game it is too. */
  async takeOurs(id: string) {
    await this.library.takeOurs(id, this.builtin);
    const version = this.library.latest(id);
    await this.manifest(id, version);
    this.db.run('UPDATE games SET approved = ? WHERE id = ?', version, id);
    this.onChange();
    void this.measure();
  }

  // --- How long a game takes ---

  private took(id: string, version: number, report: PlaytestReport | null) {
    // 0: the bots did not come to an end. Known too, so they don't try it again at every start.
    if (report?.ok) this.db.run('INSERT OR REPLACE INTO lengths VALUES (?, ?, ?)', id, version, report.ended ? report.seconds : 0);
  }

  /** Seconds of a match: what the last real ones took, before that what the bots needed, before that the timer. */
  length(id: string): number | null {
    const real = this.db
      .all<{ secs: number }>('SELECT secs FROM results WHERE game = ? AND secs > 20 ORDER BY id DESC LIMIT 15', id)
      .map((r) => r.secs)
      .sort((a, b) => a - b);
    if (real.length >= 3) return real[real.length >> 1]!;
    const bots = this.db.get<{ secs: number }>('SELECT secs FROM lengths WHERE game = ? AND secs > 0 ORDER BY version DESC LIMIT 1', id);
    return bots?.secs ?? (this.manifestNow(id)?.duration || null);
  }

  /** Lets bots play what nobody has timed yet, one game after the other. */
  async measure() {
    if (this.measuring) return;
    this.measuring = true;
    try {
      for (const id of this.library.list()) {
        const v = this.library.latest(id);
        if (!this.manifestNow(id) || this.db.get('SELECT 1 FROM lengths WHERE game = ? AND version = ?', id, v)) continue;
        this.took(id, v, await playtestOf(await this.library.code(id, v)));
      }
    } catch (e) {
      console.error('measure:', (e as Error).message);
    }
    this.measuring = false;
    this.onChange();
  }

  row(id: string): Row | undefined {
    return this.db.get<Row>('SELECT * FROM games WHERE id = ?', id);
  }

  /** What children may play: this version was published by an admin, and it is for everyone. */
  forKids(id: string, version: number): boolean {
    const g = this.row(id);
    return g?.status === 'published' && g.approved === version && this.manifests.get(id + '/v' + version)?.rating === 'everyone';
  }
  /** A game for children, and no lobby: that would show them the doors of all the others. */
  kidsPlay(id: string, version: number): boolean {
    return this.forKids(id, version) && !this.manifests.get(id + '/v' + version)?.lobby;
  }
  /** The games of the doors that a child must not read about, and the name that it may read instead, if any. */
  veiled(): { title: string; known: string | null }[] {
    return this.doors().flatMap(({ id, title }) => {
      const g = this.row(id);
      const known = g && this.forKids(id, g.approved) ? this.manifests.get(id + '/v' + g.approved)!.name : null;
      return known === title ? [] : [{ title, known }];
    });
  }
  /** The version that somebody gets. */
  version(u: User, g: Row): number {
    return u.kid ? g.approved : this.library.latest(g.id);
  }
  /** The name of a game as this person may know it. */
  title(u: User, id: string): string | null {
    const g = this.row(id);
    return g && this.sees(u, g) ? (this.manifests.get(id + '/v' + this.version(u, g))?.name ?? null) : null;
  }

  /** All games that a group could play next, the best first: made for all of them, and good on what they play on. The host's version counts.
   *  had: what they have played, the last one at the end. It comes again only when nothing else is left. */
  suggest(host: User, group: { user: User; device: Device }[], had: string[], teams = false): { game: string; title: string }[] {
    const all = this.db.all<Row>("SELECT * FROM games WHERE status = 'published'").flatMap((g) => {
      const version = this.version(host, g);
      const m = this.manifests.get(g.id + '/v' + version);
      if (teams && m?.teams.length !== TWO.length) return [];
      if (!m || m.lobby || m.arcade || m.players.max < group.length || !this.sees(host, g)) return [];
      if (group.some(({ user }) => user.kid && !this.kidsPlay(g.id, version))) return [];
      const hard = group.filter(({ device }) => m.devices[device] === 'hard').length;
      return [{ game: g.id, title: m.name, rank: (had.lastIndexOf(g.id) + 1) * 10 + hard + Math.random() }];
    });
    return all.sort((a, b) => a.rank - b.rank).map(({ game, title }) => ({ game, title }));
  }

  sees(u: User, g: Row): boolean {
    // Children meet in the lobby that an admin has chosen, and don't try others.
    if (u.kid) return this.kidsPlay(g.id, g.approved);
    return g.status === 'published' || g.status === 'beta' || g.owner === u.id || rank(u.role) >= 1;
  }
  edits(u: User, g: Row): boolean {
    return !u.kid && (g.owner === u.id || rank(u.role) >= 1);
  }

  /** A game that this person may see, or an error. */
  need(u: User, id: unknown): Row {
    const g = isSlug(id) ? this.row(id) : undefined;
    if (!g || !this.sees(u, g) || !this.library.latest(g.id)) throw new HttpError(404, 'There is no such game');
    return g;
  }

  list(u: User): GameInfo[] {
    const likes = new Map(this.db.all<{ game: string; n: number }>('SELECT game, count(*) n FROM likes GROUP BY game').map((r) => [r.game, r.n]));
    const mine = new Set(this.db.all<{ game: string }>('SELECT game FROM likes WHERE user = ?', u.id).map((r) => r.game));
    return this.db
      .all<Row & { ownerName: string | null }>('SELECT g.*, u.name ownerName FROM games g LEFT JOIN users u ON u.id = g.owner ORDER BY g.created, g.id')
      .filter((g) => this.sees(u, g) && this.library.latest(g.id))
      .map((g) => {
        const version = this.version(u, g);
        const history = this.library.history(g.id);
        const manifest = this.manifests.get(g.id + '/v' + version) ?? null;
        return {
          id: g.id,
          title: manifest?.name ?? g.id,
          status: g.status,
          owner: g.owner,
          ownerName: g.ownerName ?? (manifest?.author || null),
          version,
          from: history[0]?.from ?? [],
          manifest,
          plays: g.plays,
          secs: this.length(g.id),
          likes: likes.get(g.id) ?? 0,
          liked: mine.has(g.id),
          approved: g.approved,
          pictures: this.pictures.list(u, g.id),
          created: g.created,
        };
      });
  }

  /** The doors and machines of a lobby: what everybody may play. people: who may come there, for the best scores. */
  doors(people: Set<string> = new Set()) {
    const rows = this.db.all<Row>("SELECT * FROM games WHERE status IN ('published', 'beta') ORDER BY status DESC, created, id");
    return rows.flatMap((g) => {
      const m = this.manifests.get(g.id + '/v' + this.library.latest(g.id));
      if (!m || m.lobby) return [];
      const p = REALMS[m.realm].palette;
      const best = m.arcade && people.size ? (this.best(g.id).find((b) => people.has(b.user)) ?? null) : null;
      return [
        {
          id: g.id,
          title: m.name,
          status: g.status,
          color: p[0],
          color2: p[1],
          realm: m.realm,
          arcade: m.arcade,
          best: best && { name: best.name, score: best.score },
        },
      ];
    });
  }

  /** The best score of each person in a game. */
  best(id: string) {
    return this.db.all<{ user: string; name: string; score: number; at: number }>(
      `SELECT u.id user, u.name, max(json_extract(j.value, '$.score')) score, r.at FROM results r, json_each(r.rows) j
       JOIN users u ON u.id = json_extract(j.value, '$.user') WHERE r.game = ? GROUP BY u.id HAVING score > 0 ORDER BY score DESC, r.at`,
      id,
    );
  }

  private saves = new Map<string, number>();
  private savesOf = 0;
  /** Git keeps every version for good, so nobody makes more than so many a day. */
  private countSave(user: string) {
    const day = Math.floor(Date.now() / 86_400_000);
    if (day !== this.savesOf) this.saves.clear();
    this.savesOf = day;
    const n = this.saves.get(user) ?? 0;
    if (n >= MAX_SAVES) throw new HttpError(429, 'You have saved ' + MAX_SAVES + ' versions today. Go on tomorrow.');
    this.saves.set(user, n + 1);
  }

  /** The playtest takes a while. Who has been blocked meanwhile saves nothing. */
  private stillHere(id: string): User {
    const u = this.db.get<User>('SELECT * FROM users WHERE id = ? AND blocked = 0', id);
    if (!u || u.kid) throw new HttpError(403, 'This account may not do that any more');
    return u;
  }

  /** Checks a script with bots, then keeps it as a new version. */
  async save(
    u: { name: string; id: string },
    id: string,
    code: string,
    note: string,
    /** The version that the code was made from: a conflict when there is a newer one. */
    base: number,
    tested = false,
    ideas: string[] = [],
  ): Promise<{ version: number; report: PlaytestReport | null }> {
    const report = tested ? null : await playtestOf(code);
    if (report && !report.ok) return { version: 0, report };
    const now = this.stillHere(u.id);
    if (!this.edits(now, this.need(now, id))) throw new HttpError(403, 'You may not change this game any more');
    this.countSave(u.id);
    const version = await this.library.save(id, code, { author: u.name, note, ideas, base });
    await this.manifest(id, version);
    this.took(id, version, report);
    this.onChange();
    return { version, report };
  }

  /** A new game out of code, with the games that it comes from. */
  async create(
    u: User,
    code: string,
    o: { from: string[]; note: string; tested?: boolean; ideas?: string[] },
  ): Promise<{ id: string; report: PlaytestReport | null }> {
    const report = o.tested ? null : await playtestOf(code);
    if (report && !report.ok) return { id: '', report };
    const m = await manifestOf(code);
    if ('error' in m) throw new HttpError(400, m.error);
    this.stillHere(u.id);
    this.countSave(u.id);
    // Who can review games doesn't have to wait for a review.
    const status: GameStatus = rank(u.role) >= 1 ? 'beta' : 'draft';
    const id = await this.library.create(m.manifest.name, code, { author: u.name, note: o.note || 'First version', from: o.from, ideas: o.ideas ?? [] });
    this.db.run('INSERT INTO games (id, status, owner, created) VALUES (?, ?, ?, ?)', id, status, u.id, Date.now());
    this.manifests.set(id + '/v1', m.manifest);
    this.took(id, 1, report);
    this.onChange();
    return { id, report };
  }

  /** version and pictures: what whoever decides has looked at. */
  setStatus(u: User, id: string, to: unknown, version: unknown, pictures: unknown) {
    const g = this.need(u, id);
    const steps: Record<string, [GameStatus[], Role, boolean]> = {
      // to: from, least role, or the owner
      review: [['draft'], 'dev', true],
      draft: [['review', 'beta', 'published'], 'dev', true],
      beta: [['draft', 'review', 'published'], 'dev', false],
      // Again when there is a newer version: children wait for it.
      published: [['draft', 'review', 'beta', 'published'], 'admin', false],
    };
    const s = typeof to === 'string' && Object.hasOwn(steps, to) ? steps[to] : undefined;
    if (!s || !s[0].includes(g.status)) throw new HttpError(400, 'Not possible from ' + g.status);
    if (rank(u.role) < rank(s[1]) && !(s[2] && g.owner === u.id)) throw new HttpError(403, 'Only for ' + s[1] + 's');
    const latest = this.library.latest(id);
    // What gets published is what the admin has looked at, not what came a second ago.
    if (to === 'published' && Number(version) !== latest) throw new HttpError(409, 'There is a newer version now, v' + latest + '. Look at it first.');
    this.db.run('UPDATE games SET status = ?, approved = ? WHERE id = ?', to as string, to === 'published' ? latest : g.approved, id);
    if (to === 'published') this.pictures.approve(id, Array.isArray(pictures) ? pictures : []);
    this.onChange();
  }

  /** A picture for the card, or away with one. By whoever may change the game. */
  picture(u: User, id: string, image: string | null, name = '') {
    if (!this.edits(u, this.need(u, id))) throw new HttpError(403, 'This is not your game');
    if (image !== null) this.pictures.add(u, id, image);
    else this.pictures.remove(id, name);
    this.onChange();
  }

  /** A lobby's world in the version that an admin has published, or null when it can't be one (any more). */
  async lobby(id: string): Promise<{ key: string; code: () => Promise<string> } | null> {
    const g = this.row(id);
    if (!g || g.status !== 'published' || !g.approved) return null;
    const m = await this.manifest(id, g.approved);
    if (!m?.lobby || m.rating !== 'everyone') return null;
    return { key: id + '/v' + g.approved, code: () => this.library.code(id, g.approved) };
  }
  /** The id of a game that can be the world of a lobby, or an error. */
  async world(u: User, id: unknown): Promise<string> {
    const g = this.need(u, id);
    const m = await this.manifest(g.id, g.approved || undefined);
    if (!m?.lobby) throw new HttpError(400, 'A lobby says so in its script: lobby: true');
    if (m.rating !== 'everyone') throw new HttpError(400, "Children are in lobbies too: it needs rating: 'everyone'");
    if (g.status !== 'published' || !g.approved) throw new HttpError(400, 'Publish it first');
    return g.id;
  }

  like(u: User, id: string) {
    this.need(u, id);
    if (!this.db.run('DELETE FROM likes WHERE game = ? AND user = ?', id, u.id)) this.db.run('INSERT INTO likes VALUES (?, ?)', id, u.id);
    this.onChange();
  }
}
