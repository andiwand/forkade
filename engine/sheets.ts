// Flat paint on the front of things (game.sheet): the lines of each picture, and what is new in them since the last message.
import type { SheetNews } from '../shared/protocol.ts';
import { isColor } from '../shared/look.ts';
import { count, finite, r3 } from './clean.ts';
import type { Room } from './room.ts';

const SHEETS = 12;
const LINES = 600;
/** Numbers in all lines of a sheet, two for each place. Whoever comes later gets all of them at once. */
const NUMBERS = 24_000;
/** What may be new on all sheets together, in one tick and in each one after it. */
const AT_ONCE = 2 * NUMBERS;
const MORE = NUMBERS / 30;

interface Sheet {
  lines: Map<number, { color: string | null; wide: number; at: number[] }>;
  numbers: number;
  news: SheetNews;
}

export class Sheets {
  private all = new Map<number, Sheet>();
  private told = false;
  private left = AT_ONCE;
  private room: Room;

  constructor(room: Room) {
    this.room = room;
  }

  private full(what: string) {
    // Said once: a script may try it in every tick.
    if (!this.told) this.room.error('sheet', what);
    this.told = true;
  }

  /** id: of the thing. how: 0 wipes all, 1 begins a line, 2 goes on with it, 3 takes it away. */
  change(id: number, how: unknown, line: number, places: unknown, look: { color?: unknown; wide?: unknown } | undefined) {
    if (!this.room.ents.has(id)) return;
    let s = this.all.get(id);
    if (!s) {
      for (const old of this.all.keys()) if (!this.room.ents.has(old)) this.all.delete(old);
      if (this.all.size >= SHEETS) return this.full('at most ' + SHEETS + ' sheets');
      this.all.set(id, (s = { lines: new Map(), numbers: 0, news: [] }));
    }
    const at = (Array.isArray(places) ? places : []).slice(0, Math.min(NUMBERS - s.numbers, this.left)).map((v) => r3(finite(v)));
    if (at.length % 2) at.pop();
    this.left -= at.length;
    const old = s.lines.get(line);
    if (how === 0) {
      s.lines.clear();
      s.numbers = 0;
      s.news = [[0]];
    } else if (how === 3) {
      if (!old) return;
      s.lines.delete(line);
      s.numbers -= old.at.length;
      // Who draws and wipes in one tick has nothing to tell of it.
      const told = !s.news.some((n) => n[0] === 1 && n[1] === line);
      s.news = s.news.filter((n) => n[1] !== line || n[0] === 3);
      if (told) s.news.push([3, line]);
    } else if (!at.length) {
      if (Array.isArray(places) && places.length)
        this.full('too much on the sheets: at most ' + NUMBERS / 2 + ' places on each, and not all of them again and again');
    } else if (how === 1) {
      if (line < 1 || old) return;
      if (s.lines.size >= LINES) return this.full('at most ' + LINES + ' lines on a sheet');
      const color = isColor(look?.color) ? (look.color as string) : null;
      const wide = r3(Math.max(0.005, Math.min(20, finite(look?.wide, 0.1))));
      s.lines.set(line, { color, wide, at });
      s.numbers += at.length;
      s.news.push([1, line, color, wide, ...at]);
    } else if (old) {
      old.at.push(...at);
      s.numbers += at.length;
      s.news.push([2, line, ...at]);
    }
  }

  /** What is new on the sheet of a thing, or all of it for who sees it for the first time. */
  news(id: number, all: boolean): SheetNews | null {
    const s = this.all.get(id);
    if (!s) return null;
    if (!all) return s.news.length ? s.news : null;
    return s.lines.size ? [...s.lines].map(([line, l]) => [1, line, l.color, l.wide, ...l.at]) : null;
  }
  sent() {
    this.left = Math.min(AT_ONCE, this.left + MORE);
    for (const s of this.all.values()) if (s.news.length) s.news = [];
  }
}
