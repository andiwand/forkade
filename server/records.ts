// What the results of all matches say: the best of a game, and who beats whom.
import type { GameRecords, PlayerRecords } from '../shared/protocol.ts';
import type { MiniId, MiniScore } from '../shared/minis.ts';
import type { User } from './auth.ts';
import type { Db } from './db.ts';
import type { Games } from './games.ts';
import { HttpError } from './http.ts';
import type { Lobbies } from './lobbies.ts';

/** People only: bots have no user. */
const ROWS = `FROM results r, json_each(r.rows) j JOIN users u ON u.id = json_extract(j.value, '$.user')`;

export class Records {
  private db: Db;
  private games: Games;
  private lobbies: Lobbies;
  constructor(db: Db, games: Games, lobbies: Lobbies) {
    this.db = db;
    this.games = games;
    this.lobbies = lobbies;
  }

  game(id: string, me: User): GameRecords {
    const known = this.lobbies.known(me);
    const top = <T extends { user: string }>(list: T[]) =>
      list
        .filter((r) => known.has(r.user))
        .slice(0, 5)
        .map(({ user: _, ...r }) => r);
    return {
      matches: this.db.get<{ n: number }>('SELECT count(*) n FROM results WHERE game = ?', id)!.n,
      best: top(this.games.best(id)),
      wins: top(
        this.db.all<{ user: string; name: string; wins: number; played: number }>(
          `SELECT u.id user, u.name, sum(json_extract(j.value, '$.won')) wins, count(*) played ${ROWS} WHERE r.game = ? GROUP BY u.id HAVING wins > 0 ORDER BY wins DESC, played`,
          id,
        ),
      ),
    };
  }

  /** The small machines. Their scores come from a browser, so they are worth nothing but the fun. */
  mini(id: MiniId, me: User): MiniScore[] {
    const known = this.lobbies.known(me);
    return this.db
      .all<MiniScore & { user: string }>(
        'SELECT m.user, u.name, m.score, m.at FROM minis m JOIN users u ON u.id = m.user WHERE m.game = ? ORDER BY m.score DESC, m.at',
        id,
      )
      .filter((r) => known.has(r.user))
      .slice(0, 5)
      .map(({ user: _, ...r }) => r);
  }
  setMini(id: MiniId, me: User, score: unknown) {
    if (!Number.isInteger(score) || (score as number) < 1 || (score as number) > 100_000) throw new HttpError(400, 'That is no score');
    this.db.run(
      'INSERT INTO minis VALUES (?, ?, ?, ?) ON CONFLICT (game, user) DO UPDATE SET score = excluded.score, at = excluded.at WHERE excluded.score > score',
      id,
      me.id,
      score as number,
      Date.now(),
    );
  }

  players(me: User): PlayerRecords {
    const known = this.lobbies.known(me);
    const rows = this.db
      .all<{ id: number; game: string; user: string; name: string; won: number }>(
        `SELECT r.id id, r.game, u.id user, u.name, json_extract(j.value, '$.won') won ${ROWS} ORDER BY r.id`,
      )
      .filter((r) => known.has(r.user));
    const seen = new Map<string, string | null>();
    /** The name of a game that this person may know. */
    const title = (id: string) => {
      if (!seen.has(id)) {
        const g = this.games.row(id);
        seen.set(id, g && this.games.sees(me, g) ? (this.games.manifestNow(id)?.name ?? null) : null);
      }
      return seen.get(id) ?? null;
    };
    const people = new Map<string, { id: string; name: string; played: number; wins: number; games: Map<string, number> }>();
    const matches = new Map<number, typeof rows>();
    for (const r of rows) {
      const p = people.get(r.user) ?? { id: r.user, name: r.name, played: 0, wins: 0, games: new Map<string, number>() };
      people.set(r.user, p);
      p.played++;
      p.wins += r.won ? 1 : 0;
      if (title(r.game)) p.games.set(title(r.game)!, (p.games.get(title(r.game)!) ?? 0) + 1);
      matches.set(r.id, [...(matches.get(r.id) ?? []), r]);
    }
    const against = new Map<string, { name: string; ahead: number; behind: number; together: number }>();
    for (const list of matches.values()) {
      const mine = list.find((r) => r.user === me.id);
      if (!mine) continue;
      for (const o of list) {
        if (o === mine) continue;
        const a = against.get(o.user) ?? { name: o.name, ahead: 0, behind: 0, together: 0 };
        against.set(o.user, a);
        if (mine.won && o.won) a.together++;
        else if (mine.won) a.ahead++;
        else if (o.won) a.behind++;
      }
    }
    return {
      players: [...people.values()]
        .map(({ games, ...p }) => ({ ...p, favourite: [...games].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null }))
        .sort((a, b) => b.wins - a.wins || a.played - b.played),
      against: [...against.values()].sort((a, b) => b.ahead + b.behind + b.together - (a.ahead + a.behind + a.together)),
    };
  }
}
