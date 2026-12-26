// Several games in a row for the same people, with points over all of them.
import type { MatchResult, Night as View } from '../shared/protocol.ts';

/** For who won, and then for each place behind them. */
const POINTS = [5, 3, 2, 1];
export const MAX_NIGHT = 8;

export class Night {
  of: number;
  played = 0;
  /** When the next game begins by itself. */
  at: number | null = null;
  private rows = new Map<string, { points: number; wins: number }>();

  constructor(of: number) {
    this.of = Math.max(2, Math.min(MAX_NIGHT, Math.round(Number(of)) || 0));
  }

  get over() {
    return this.played >= this.of;
  }

  /** Bots take no places, and who has the same score shares one. Without a winner nobody gets the most. */
  count(r: MatchResult) {
    this.played++;
    const people = r.rows.filter((x) => x.pid);
    const places = [...new Set(people.filter((x) => !x.won).map((x) => x.score))].sort((a, b) => b - a);
    for (const x of people) {
      const row = this.rows.get(x.pid!) ?? { points: 0, wins: 0 };
      row.points += x.won ? POINTS[0]! : POINTS[Math.min(places.indexOf(x.score) + 1, POINTS.length - 1)]!;
      row.wins += x.won ? 1 : 0;
      this.rows.set(x.pid!, row);
    }
  }

  view(name: (id: string) => string): View {
    return {
      of: this.of,
      played: this.played,
      wait: this.at === null ? null : Math.max(0, Math.round((this.at - Date.now()) / 1000)),
      rows: this.ranking().map(([id, r]) => ({ id, name: name(id), ...r })),
    };
  }
  /** Who is best over all games. Nobody when there was nobody to beat. */
  best(): string[] {
    const all = this.ranking();
    return all.length < 2 ? [] : all.filter(([, r]) => r.points === all[0]![1].points).map(([id]) => id);
  }
  private ranking() {
    return [...this.rows].sort(([, a], [, b]) => b.points - a.points || b.wins - a.wins);
  }
}
