// Links for spectators. Whoever has one watches a lobby and the games in it for an evening, without an account. They
// get what everybody may see, with nicknames instead of names, and nothing that they send reaches a game.
import { randomBytes, randomUUID } from 'node:crypto';
import type { WebSocket } from 'ws';
import type { ServerMsg } from '../shared/protocol.ts';
import type { Db } from './db.ts';

/** How long a link works. An admin can also make one that is sent around before. */
export const EVENING = 12 * 3_600_000;
export const WEEK = 7 * 24 * 3_600_000;
/** Spectators of one link, all of them, and from one address. */
const MAX = 12;
const MAX_ALL = 60;
const MAX_HOME = 12;
/** So long one has to say which link it is. */
const HELLO = 5000;

const HOW = ['Brave', 'Quick', 'Happy', 'Clever', 'Sunny', 'Merry', 'Bold', 'Lucky', 'Swift', 'Jolly', 'Bright', 'Gentle'];
const WHO = ['Otter', 'Fox', 'Badger', 'Heron', 'Lynx', 'Panda', 'Robin', 'Seal', 'Tiger', 'Wombat', 'Koala', 'Falcon', 'Beaver', 'Dolphin'];

/** Fields that are names for the engine, not words for people. */
export const INNER = new Set([
  't',
  'e',
  'n',
  'model',
  'shape',
  'mat',
  'color',
  'color2',
  'color3',
  'ears',
  'tail',
  'wears',
  'horn',
  'mane',
  'cells',
  'limb',
  'trail',
]);

/** Hides the names of people wherever a script may have written them. */
export class Nicknames {
  private nicks = new Map<string, string>();
  private byName = new Map<string, string>();
  private some: RegExp | null = null;
  private word: RegExp | null = null;

  /** Who may be seen. Whoever was here stays known: a bot goes on under their name. */
  meet(people: { id: string; name: string }[]) {
    const fresh = people.filter((p) => !this.byName.has(p.name.toLowerCase()));
    if (!fresh.length) return;
    for (const p of fresh) this.byName.set(p.name.toLowerCase(), this.of(p.id));
    const all = [...this.byName.keys()].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    this.some = new RegExp(all.join('|'), 'iu');
    this.word = new RegExp('(?<![\\p{L}\\p{N}])(?:' + all.join('|') + ')(?![\\p{L}\\p{N}])', 'giu');
  }

  of(id: string): string {
    let nick = this.nicks.get(id);
    if (!nick) {
      const taken = new Set(this.nicks.values());
      const free = HOW.flatMap((h) => WHO.map((w) => h + ' ' + w)).filter((n) => !taken.has(n));
      nick = free[Math.floor(Math.random() * free.length)] ?? 'Player ' + (taken.size + 1);
      this.nicks.set(id, nick);
    }
    return nick;
  }

  hide(json: string): string {
    if (!json.includes('"pid":"') && !this.some?.test(json)) return json;
    return JSON.stringify(
      JSON.parse(json, (k, v: unknown) => {
        if (typeof v !== 'string' || INNER.has(k)) return v;
        if (k === 'pid') return null;
        return this.word ? v.replace(this.word, (n) => this.byName.get(n.toLowerCase()) ?? 'Somebody') : v;
      }),
    );
  }
}

interface Link {
  code: string;
  lobby: string;
  /** Who has made it. */
  by: string;
  until: number;
  names: Nicknames;
}
export interface Spectator {
  id: string;
  ws: WebSocket;
  link: Link;
  /** The match they see, or null for the lobby. */
  at: string | null;
  /** What they have chosen: a match, or null for the lobby. undefined: wherever something happens. */
  want: string | null | undefined;
}

export class Watch {
  private links = new Map<string, Link>();
  private all = new Map<string, Spectator>();
  /** Open connections of each address, also those that have not said anything yet. */
  private homes = new Map<string, number>();
  private open = 0;
  /** Somebody has come or gone, or a link has ended. */
  onChange: (lobby: string) => void = () => undefined;
  onEnter: (s: Spectator) => void = () => undefined;
  onLeave: (s: Spectator) => void = () => undefined;
  onSee: (s: Spectator) => void = () => undefined;
  private db: Db;

  constructor(db: Db) {
    this.db = db;
    for (const l of db.config<Omit<Link, 'names'>[]>('watch', [])) this.links.set(l.lobby, { ...l, names: new Nicknames() });
  }
  private save() {
    this.db.setConfig(
      'watch',
      [...this.links.values()].map(({ code, lobby, by, until }) => ({ code, lobby, by, until })),
    );
  }

  link(lobby: string): Link | undefined {
    const l = this.links.get(lobby);
    return l && l.until > Date.now() ? l : undefined;
  }
  get lobbies(): string[] {
    return [...this.links.keys()];
  }
  of(lobby: string): Spectator[] {
    return [...this.all.values()].filter((s) => s.link.lobby === lobby);
  }
  get(id: string): Spectator | undefined {
    return this.all.get(id);
  }

  /** One for each lobby. What is there already stays the same, but may last longer. */
  start(lobby: string, by: string, ms = EVENING): Link {
    const until = Date.now() + ms;
    const old = this.link(lobby);
    const l: Link = old
      ? { ...old, until: Math.max(old.until, until) }
      : { code: randomBytes(24).toString('base64url'), lobby, by, until, names: new Nicknames() };
    if (old) Object.assign(old, l);
    else this.links.set(lobby, l);
    this.save();
    this.onChange(lobby);
    return l;
  }
  end(lobby: string) {
    if (!this.links.delete(lobby)) return;
    this.save();
    for (const s of this.of(lobby)) s.ws.close(4010, 'This link has ended');
    this.onChange(lobby);
  }
  /** Ends what is over, and what its maker may not have any more. */
  check(may: (l: Link) => boolean) {
    for (const l of [...this.links.values()]) if (l.until < Date.now() || !may(l)) this.end(l.lobby);
  }

  connect(ws: WebSocket, home: string) {
    const here = this.homes.get(home) ?? 0;
    ws.on('error', () => ws.close());
    if (this.open >= MAX_ALL || here >= MAX_HOME) return ws.close(4011, 'Too many are watching already');
    this.open++;
    this.homes.set(home, here + 1);
    let me: Spectator | null = null;
    let burst = 0;
    const calm = setInterval(() => (burst = 0), 1000).unref();
    const late = setTimeout(() => ws.close(4002, 'Too slow'), HELLO).unref();
    ws.on('close', () => {
      clearInterval(calm);
      clearTimeout(late);
      this.open--;
      const left = this.homes.get(home)! - 1;
      if (left) this.homes.set(home, left);
      else this.homes.delete(home);
      if (!me) return;
      this.all.delete(me.id);
      this.onLeave(me);
      this.onChange(me.link.lobby);
    });
    ws.on('message', (data, binary) => {
      if (binary || ws.readyState !== 1 || ++burst > 10) return;
      let m: { t?: unknown; code?: unknown; id?: unknown; n?: unknown } | null;
      try {
        m = JSON.parse(String(data)) as typeof m;
      } catch {
        return;
      }
      if (!me && m?.t === 'watch') {
        const link = [...this.links.values()].find((l) => l.code === m.code && l.until > Date.now());
        if (!link) return ws.close(4010, 'This link has ended');
        if (this.of(link.lobby).length >= MAX) return ws.close(4011, 'Too many are watching already');
        clearTimeout(late);
        me = { id: 'watch-' + randomUUID(), ws, link, at: null, want: undefined };
        this.all.set(me.id, me);
        this.onEnter(me);
        this.onChange(link.lobby);
      } else if (me && m?.t === 'see') {
        me.want = typeof m.id === 'string' ? m.id : null;
        this.onSee(me);
      } else if (me && m?.t === 'ping') this.send(me, { t: 'pong', n: Number(m.n) || 0 });
    });
  }

  send(s: Spectator, m: ServerMsg) {
    this.write(s, JSON.stringify(m));
  }
  write(s: Spectator, json: string) {
    if (s.ws.readyState !== 1) return;
    if (s.ws.bufferedAmount > 4_000_000) s.ws.close(4002, 'Too slow');
    else s.ws.send(s.link.names.hide(json));
  }
}
