// Who is connected and where: in the lobby or in a match. It carries messages between the browsers
// and the processes of the games.
import { randomUUID } from 'node:crypto';
import type { WebSocket } from 'ws';
import {
  PHRASES,
  type AiJob,
  type ClientMsg,
  type Idea,
  type MatchInfo,
  type MatchResult,
  type Role,
  type ServerMsg,
  type Settings,
} from '../shared/protocol.ts';
import { cleanPlays, type Plays } from '../shared/devices.ts';
import { BOT_NAMES, cleanLook, randomLook } from '../shared/look.ts';
import { cleanSettings } from '../engine/manifest.ts';
import type { Auth, User } from './auth.ts';
import type { Db } from './db.ts';
import type { Games } from './games.ts';
import { RoomProcess } from './rooms.ts';

interface Client {
  ws: WebSocket;
  user: User;
  /** The match it plays, or null for the lobby. */
  match: Match | null;
  /** The match it has signed up for. */
  party: Match | null;
  /** What it plays on, as far as the browser can tell. */
  plays: Plays;
  burst: number;
  /** What it asked about matches, one after the other: "create" takes a moment, and "start" must wait for it. */
  queue: Promise<void>;
}

interface Match {
  id: string;
  game: string;
  version: number;
  title: string;
  host: string;
  state: MatchInfo['state'];
  settings: Settings;
  bots: number;
  max: number;
  min: number;
  teams: { name: string; color: string }[];
  /** The team of a person, and who has said so: 0 they themselves, 1 the host, 2 an admin. */
  picks: Map<string, { team: number; by: number }>;
  members: string[];
  results: MatchResult | null;
  began: number;
  room: RoomProcess | null;
}

/** Fields that are names for the engine, not words for people. */
const INNER = new Set(['t', 'e', 'n', 'model', 'shape', 'mat', 'color', 'color2', 'name']);

export class Hub {
  private db: Db;
  private auth: Auth;
  private games: Games;
  private clients = new Map<string, Client>();
  private matches = new Map<string, Match>();
  private lobby!: RoomProcess;
  /** The lobby that comes with Forkade, for when the chosen one doesn't work. */
  private shipped: string;
  /** What runs as the lobby now. */
  private running = { key: '', code: '' };
  /** Versions that crashed. They get no second chance until the server starts again. */
  private broken = new Set<string>();
  private crashes: number[] = [];
  private changing: Promise<void> = Promise.resolve();
  aiReady = false;
  build = '';
  /** What the computer does, and what people suggest. */
  jobs: () => { jobs: AiJob[]; ideas: Idea[]; role: Role } = () => ({ jobs: [], ideas: [], role: 'dev' });
  /** The last things that were said, for whoever comes in later. */
  private chats: { from: string; text: string; at: number; kids: boolean }[] = [];
  /** When each person has said something lately, also over a new connection. */
  private said = new Map<string, number[]>();
  private jobsTimer: NodeJS.Timeout | null = null;

  constructor(db: Db, auth: Auth, games: Games, shipped: string) {
    this.db = db;
    this.auth = auth;
    this.games = games;
    this.shipped = shipped;
    setInterval(() => {
      for (const c of this.clients.values()) c.burst = 0;
    }, 1000).unref();
  }

  /** Opens the lobby that an admin has chosen, and moves everybody over when it is another one now. */
  checkLobby(): Promise<void> {
    return (this.changing = this.changing.then(async () => {
      const own = await this.games.lobby().catch(() => null);
      const next = own && !this.broken.has(own.key) ? own : { key: 'shipped', code: this.shipped };
      if (next.key === this.running.key) return;
      const old = this.lobby as RoomProcess | undefined;
      this.running = next;
      this.crashes = [];
      this.openLobby();
      old?.stop();
    }));
  }

  private openLobby() {
    const started = Date.now();
    const room: RoomProcess = new RoomProcess((m) => {
      if (this.lobby !== room) return;
      if (m.t === 'send') this.raw(m.pid, m.json, null);
      else if (m.t === 'log' && m.kind === 'error') console.error('lobby:', m.text);
      else if (m.t === 'failed' || m.t === 'end') {
        console.error('The lobby has stopped:', m.t === 'failed' ? m.error : m.result.error);
        room.stop();
        const { key } = this.running;
        const quick = Date.now() - started < 5000;
        this.crashes = [...this.crashes.filter((t) => t > Date.now() - 600_000), Date.now()];
        if (key !== 'shipped' && (quick || this.crashes.length > 2)) {
          this.broken.add(key);
          this.toast('The lobby ' + key + ' has crashed. Here is the one that comes with Forkade.');
          void this.checkLobby();
          return;
        }
        setTimeout(() => this.lobby === room && this.openLobby(), quick ? 5000 : 200);
      }
    });
    this.lobby = room;
    room.send({ t: 'open', code: this.running.code, match: null, settings: {}, seats: [], lobby: true, games: this.games.doors() });
    for (const c of this.clients.values()) if (!c.match) this.enter(c, null);
  }

  // --- Connections ---

  connect(ws: WebSocket, user: User) {
    const old = this.clients.get(user.id);
    if (old) {
      this.leaveRoom(old);
      old.ws.close(4001, 'You came in from somewhere else');
    }
    const party = [...this.matches.values()].find((m) => m.members.includes(user.id)) ?? null;
    const c: Client = { ws, user, match: null, party, plays: old?.plays ?? { on: 'pc', with: 'keys' }, burst: 0, queue: Promise.resolve() };
    this.clients.set(user.id, c);
    this.send(c, { t: 'hello', me: this.auth.me(user), ai: this.aiReady && !user.kid, build: this.build });
    this.send(c, this.gameList(user));
    this.send(c, { t: 'ai', ...this.visible(user) });
    this.send(c, { t: 'chats', list: this.chats.filter((l) => !user.kid || l.kids).map(({ from, text, at }) => ({ from, text, at })) });
    // After a lost connection one goes on where one was.
    this.enter(c, party?.state === 'playing' ? party : null);
    this.everyoneChanged();
    ws.on('message', (data, binary) => {
      if (binary || this.clients.get(user.id) !== c || ++c.burst > 240) return;
      let m: ClientMsg;
      try {
        m = JSON.parse(String(data)) as ClientMsg;
      } catch {
        return;
      }
      if (typeof m !== 'object' || !m || typeof m.t !== 'string') return;
      const run = () => this.message(c, m).catch((e: Error) => this.send(c, { t: 'toast', text: e.message }));
      if (m.t.startsWith('match.')) c.queue = c.queue.then(run);
      else void run();
    });
    ws.on('close', () => {
      if (this.clients.get(user.id) !== c) return;
      this.leaveRoom(c);
      this.clients.delete(user.id);
      const p = c.party;
      if (p)
        setTimeout(() => {
          if (!this.clients.has(user.id)) this.quit(p, user.id);
        }, 20_000).unref();
      this.everyoneChanged();
    });
    ws.on('error', () => ws.close());
  }

  private send(c: Client, m: ServerMsg) {
    if (c.ws.readyState === 1) c.ws.send(JSON.stringify(m));
  }

  private raw(pid: string, json: string, from: Match | null) {
    const c = this.clients.get(pid);
    // Whoever can't keep up closes and comes back, instead of falling behind more and more.
    if (!c || c.match !== from || c.ws.readyState !== 1) return;
    if (c.ws.bufferedAmount > 4_000_000) c.ws.close(4002, 'Too slow');
    else c.ws.send(!from && c.user.kid ? this.forKid(json) : json);
  }

  /** The lobby knows the names of all games. A child reads only those of its own, wherever a script shows them. */
  private forKid(json: string): string {
    for (const g of this.games.doors()) {
      const row = this.games.row(g.id);
      if (row && this.games.forKids(g.id, row.approved)) continue;
      const name = JSON.stringify(g.title).slice(1, -1);
      if (!json.includes(name)) continue;
      json = JSON.stringify(
        JSON.parse(json, (k, v: unknown) => (typeof v !== 'string' || !v.includes(g.title) || INNER.has(k) ? v : k === 'use' ? 'Closed' : 'Not for you yet')),
      );
    }
    return json;
  }

  /** News about the computer and its games. Children don't get them, nor who can't see one of the games. */
  toast(text: string, about: string[] = []) {
    for (const c of this.clients.values()) if (!c.user.kid && about.every((id) => this.open(c.user, id))) this.send(c, { t: 'toast', text });
  }

  /** Five lines in five seconds are enough. */
  private mayTalk(c: Client): boolean {
    const now = Date.now();
    const said = (this.said.get(c.user.id) ?? []).filter((t) => t > now - 5000);
    if (said.length >= 5) {
      this.send(c, { t: 'toast', text: 'Slowly! Wait a moment before you say more.' });
      return false;
    }
    this.said.set(c.user.id, [...said, now]);
    return true;
  }

  private plays(u: User, m: Match): boolean {
    return !u.kid || this.games.forKids(m.game, m.version);
  }

  /** Children say and read phrases only. */
  private chat(c: Client, text: string, kids: boolean) {
    const line = { from: c.user.name, text, at: Date.now() };
    this.chats = [...this.chats.slice(-49), { ...line, kids }];
    for (const o of this.clients.values()) if (kids || !o.user.kid) this.send(o, { t: 'chat', ...line });
  }

  private enter(c: Client, m: Match | null) {
    c.match = m;
    const u = c.user;
    const saved = m ? this.db.get<{ data: string }>('SELECT data FROM saves WHERE game = ? AND user = ?', m.game, u.id) : undefined;
    (m ? m.room : this.lobby)?.send({
      t: 'connect',
      pid: u.id,
      name: u.name,
      look: cleanLook(JSON.parse(u.look)),
      saved: saved ? (JSON.parse(saved.data) as Record<string, unknown>) : {},
    });
  }

  private leaveRoom(c: Client) {
    (c.match ? c.match.room : this.lobby)?.send({ t: 'disconnect', pid: c.user.id });
  }

  private go(c: Client, m: Match | null) {
    this.leaveRoom(c);
    this.enter(c, m);
  }

  // --- What everybody sees in the panels ---

  private gameList(u: User): ServerMsg {
    return { t: 'games', games: this.games.list(u), lobby: this.games.lobbyId };
  }

  gamesChanged() {
    for (const c of this.clients.values()) this.send(c, this.gameList(c.user));
    void this.checkLobby();
    this.lobby.send({ t: 'tell', what: 'games', value: this.games.doors() });
  }

  /** Nothing for children, and nothing about drafts that this person can't open. */
  private visible(u: User): { jobs: AiJob[]; ideas: Idea[]; role: Role } {
    if (u.kid) return { jobs: [], ideas: [], role: 'admin' };
    const { jobs, ideas, role } = this.jobs();
    const shown = jobs.filter((j) => [j.game, ...j.about].every((id) => this.open(u, id)));
    const hidden = new Set(jobs.filter((j) => !shown.includes(j)).map((j) => j.id));
    return { jobs: shown, ideas: ideas.filter((i) => this.open(u, i.game) && !(i.job && hidden.has(i.job))), role };
  }
  private open(u: User, id: string | null): boolean {
    const g = id ? this.games.row(id) : null;
    return !g || this.games.sees(u, g);
  }

  jobsChanged() {
    this.jobsTimer ??= setTimeout(() => {
      this.jobsTimer = null;
      for (const c of this.clients.values()) if (!c.user.kid) this.send(c, { t: 'ai', ...this.visible(c.user) });
    }, 200);
  }

  userChanged(id: string) {
    const c = this.clients.get(id);
    const u = this.auth.user(id);
    if (!c || !u) return;
    const { role, kid } = c.user;
    c.user = u;
    if (kid !== u.kid) {
      // Everything that this person has seen so far may be wrong now: the page starts again.
      if (c.party && !this.plays(u, c.party)) this.quit(c.party, id);
      c.ws.close(4004, 'Your account has changed');
      return;
    }
    this.send(c, { t: 'me', me: this.auth.me(u) });
    (c.match ? c.match.room : this.lobby)?.send({ t: 'look', pid: id, look: cleanLook(JSON.parse(u.look)), name: u.name });
    if (role !== u.role) this.send(c, this.gameList(u));
  }

  /** The computer has got a key, or lost it. */
  power(on: boolean) {
    this.aiReady = on;
    for (const c of this.clients.values()) this.send(c, { t: 'hello', me: this.auth.me(c.user), ai: on && !c.user.kid, build: this.build });
  }
  drop(id: string) {
    this.clients.get(id)?.ws.close(4003, 'Signed out');
  }

  private everyoneChanged() {
    const all = [...this.clients.values()];
    for (const c of all) {
      this.send(c, {
        t: 'online',
        users: all.map((o) => ({
          id: o.user.id,
          name: o.user.name,
          role: o.user.role,
          plays: o.plays,
          where: !o.match ? 'Lobby' : this.plays(c.user, o.match) ? o.match.title : 'In a game',
        })),
      });
      this.send(c, {
        t: 'matches',
        matches: [...this.matches.values()].filter((m) => this.plays(c.user, m)).map((m) => this.info(m)),
        mine: c.party?.id ?? null,
      });
    }
  }

  private name(id: string): string {
    return this.clients.get(id)?.user.name ?? this.auth.user(id)?.name ?? '?';
  }

  private info(m: Match): MatchInfo {
    return {
      id: m.id,
      game: m.game,
      version: m.version,
      title: m.title,
      host: m.host,
      state: m.state,
      settings: m.settings,
      bots: m.bots,
      teams: m.teams,
      members: m.members.map((id) => ({
        id,
        name: this.name(id),
        team: m.picks.get(id)?.team ?? null,
        fixed: m.picks.get(id)?.by ?? 0,
        plays: this.clients.get(id)?.plays ?? { on: 'pc', with: 'keys' },
      })),
      results: m.results,
    };
  }

  // --- Matches ---

  private async message(c: Client, m: ClientMsg) {
    switch (m.t) {
      case 'in':
      case 'act':
      case 'emote':
        (c.match ? c.match.room : this.lobby)?.send({ t: 'msg', pid: c.user.id, m });
        return;
      case 'ping':
        this.send(c, { t: 'pong', n: Number(m.n) || 0 });
        return;
      case 'chat': {
        const text = typeof m.text === 'string' ? m.text.trim().slice(0, 300) : '';
        if (text && !c.user.kid && this.mayTalk(c)) this.chat(c, text, false);
        return;
      }
      case 'phrase': {
        const text = typeof m.n === 'number' ? PHRASES[m.n] : undefined;
        if (text && this.mayTalk(c)) this.chat(c, text, true);
        return;
      }
      case 'plays': {
        const plays = cleanPlays(m);
        if (!plays || (plays.on === c.plays.on && plays.with === c.plays.with)) return;
        c.plays = plays;
        return this.everyoneChanged();
      }
      case 'match.create':
        return this.create(c, m);
      case 'match.join': {
        const match = typeof m.id === 'string' ? this.matches.get(m.id) : undefined;
        // Who is in it already may come back, also when a newer version was published since.
        if (!match || (c.party !== match && !this.plays(c.user, match))) throw new Error('This match is over');
        if (c.party === match) {
          if (match.state === 'playing' && c.match !== match) this.go(c, match);
          return this.everyoneChanged();
        }
        if (match.members.length >= match.max) throw new Error('This match is full');
        if (c.party) this.quit(c.party, c.user.id);
        match.members.push(c.user.id);
        c.party = match;
        if (match.state === 'playing') this.go(c, match);
        return this.everyoneChanged();
      }
      case 'match.leave':
        if (c.party) this.quit(c.party, c.user.id);
        return;
      case 'match.set': {
        const p = c.party;
        if (!p || p.host !== c.user.id || p.state === 'playing') return;
        const man = await this.games.manifest(p.game, p.version);
        if (man && m.settings) p.settings = cleanSettings(man, m.settings);
        if (m.bots !== undefined) p.bots = Math.max(0, Math.min(p.max, Math.round(Number(m.bots) || 0)));
        return this.everyoneChanged();
      }
      case 'match.team': {
        const p = c.party;
        if (!p || p.state === 'playing' || typeof m.id !== 'string' || !p.members.includes(m.id)) return;
        const by = c.user.role === 'admin' ? 2 : p.host === c.user.id ? 1 : 0;
        const mine = m.id === c.user.id;
        if (!mine && !by) return;
        const old = p.picks.get(m.id);
        if (old && old.by > by) throw new Error((old.by === 2 ? 'An admin' : 'The host') + ' has set this team');
        if (m.team === null) p.picks.delete(m.id);
        else if (Number.isInteger(m.team) && p.teams[m.team]) p.picks.set(m.id, { team: m.team, by: mine && !old?.by ? 0 : by });
        return this.everyoneChanged();
      }
      case 'match.game': {
        const p = c.party;
        if (!p || p.host !== c.user.id || p.state === 'playing') return;
        const next = await this.choose(c, m.game);
        // Things may have changed while the game was loading.
        if (c.party !== p || p.host !== c.user.id || (p.state as Match['state']) === 'playing') return;
        if (next.max < p.members.length) throw new Error(next.title + ' is for ' + next.max + ' players at most');
        if (p.members.some((id) => !this.plays(this.auth.user(id)!, { ...p, ...next }))) throw new Error('Not everybody here may play ' + next.title);
        Object.assign(p, next, { state: 'gathering', results: null, picks: new Map() });
        return this.everyoneChanged();
      }
      case 'match.start': {
        const p = c.party;
        if (!p || p.host !== c.user.id || p.state === 'playing') return;
        return this.start(p);
      }
    }
  }

  /** What a match has to know about a game. */
  private async choose(c: Client, game: string, want?: number, settings: Settings = {}, bots?: number) {
    const g = this.games.need(c.user, game);
    const latest = this.games.version(c.user, g);
    const version = !c.user.kid && Number.isInteger(want) && want! > 0 && want! <= latest ? want! : latest;
    const man = await this.games.manifest(g.id, version);
    if (!man) throw new Error('This version does not load');
    return {
      game: g.id,
      version,
      title: man.name,
      settings: cleanSettings(man, settings),
      bots: Math.max(0, Math.min(man.players.max, Math.round(Number(bots ?? man.players.fill) || 0))),
      min: man.players.min,
      max: man.players.max,
      teams: man.teams,
      lobby: man.lobby,
    };
  }

  private async create(c: Client, m: Extract<ClientMsg, { t: 'match.create' }>) {
    const { lobby, ...what } = await this.choose(c, m.game, m.version, m.settings, m.bots);
    // Gone, or here again over a new connection, while the game was loading.
    if (this.clients.get(c.user.id) !== c) return;
    if (c.party) this.quit(c.party, c.user.id);
    const match: Match = {
      ...what,
      id: randomUUID().slice(0, 8),
      host: c.user.id,
      state: 'gathering',
      picks: new Map(),
      members: [c.user.id],
      results: null,
      began: 0,
      room: null,
    };
    this.matches.set(match.id, match);
    c.party = match;
    for (const o of this.clients.values())
      if (o !== c && !lobby && this.plays(o.user, match)) this.send(o, { t: 'toast', text: c.user.name + ' proposes ' + what.title, match: match.id });
    this.everyoneChanged();
  }

  /** How many players it takes until nobody has chosen a team that plays against nobody. */
  private sides(m: Match): number {
    const chosen = new Set(m.members.flatMap((id) => m.picks.get(id)?.team ?? []));
    if (!chosen.size) return 0;
    const free = m.members.filter((id) => !m.picks.has(id)).length;
    const need = m.members.length + Math.max(0, m.teams.length - chosen.size - free);
    if (need > m.max) throw new Error('Nobody is left for ' + m.teams.find((_, i) => !chosen.has(i))!.name + '. Somebody has to change the team.');
    return need;
  }

  private async start(m: Match) {
    this.sides(m);
    m.state = 'playing';
    m.results = null;
    let code: string;
    try {
      code = await this.games.library.code(m.game, m.version);
    } catch (e) {
      m.state = 'gathering';
      throw e;
    }
    if (!this.matches.has(m.id)) return;
    const seats = m.members.map((id) => {
      const u = this.auth.user(id)!;
      const saved = this.db.get<{ data: string }>('SELECT data FROM saves WHERE game = ? AND user = ?', m.game, id);
      return {
        pid: id as string | null,
        name: u.name,
        look: cleanLook(JSON.parse(u.look)),
        saved: saved ? (JSON.parse(saved.data) as Record<string, unknown>) : {},
        team: m.picks.get(id)?.team ?? null,
      };
    });
    // m.bots is the number of players that bots fill up to. A game for more people gets at least that many.
    const man = await this.games.manifest(m.game, m.version);
    const names = [...BOT_NAMES].sort(() => Math.random() - 0.5);
    while (seats.length < Math.max(m.bots, m.min, this.sides(m)))
      seats.push({ pid: null, name: names[seats.length % names.length]!, look: randomLook(), saved: {}, team: null });
    // People don't always start, or always play for the first team.
    seats.sort(() => Math.random() - 0.5);
    const room: RoomProcess = new RoomProcess((msg) => {
      if (m.room !== room) return;
      if (msg.t === 'send') this.raw(msg.pid, msg.json, m);
      else if (msg.t === 'save')
        this.db.run(
          'INSERT INTO saves VALUES (?, ?, ?) ON CONFLICT (game, user) DO UPDATE SET data = excluded.data',
          m.game,
          msg.pid,
          JSON.stringify(msg.data),
        );
      else if (msg.t === 'log' && msg.kind === 'error') console.error(m.game + '/v' + m.version + ':', msg.text);
      else if (msg.t === 'end') this.over(m, msg.result);
      else if (msg.t === 'failed') this.over(m, { rows: [], reason: 'The game crashed', error: msg.error });
    });
    m.room = room;
    m.began = Date.now();
    room.send({ t: 'open', code, match: m.id, settings: m.settings, seats, lobby: false, games: man?.lobby ? this.games.doors() : [] });
    this.db.run('UPDATE games SET plays = plays + 1 WHERE id = ?', m.game);
    for (const id of m.members) {
      const c = this.clients.get(id);
      if (c) this.go(c, m);
    }
    this.everyoneChanged();
  }

  private over(m: Match, r: MatchResult) {
    m.room?.stop();
    m.room = null;
    m.state = 'results';
    m.results = r;
    if (!r.error && r.rows.length) {
      this.db.run(
        'INSERT INTO results (game, version, at, rows, secs) VALUES (?, ?, ?, ?, ?)',
        m.game,
        m.version,
        Date.now(),
        JSON.stringify(r.rows.map((x) => ({ user: x.pid, name: x.name, score: x.score, won: x.won }))),
        (Date.now() - m.began) / 1000,
      );
      for (const row of r.rows)
        if (row.won && row.pid) {
          this.db.run('UPDATE users SET stars = stars + 1 WHERE id = ?', row.pid);
          this.userChanged(row.pid);
        }
    }
    for (const c of this.clients.values()) if (c.match === m) this.enter(c, null);
    this.everyoneChanged();
  }

  private quit(m: Match, id: string) {
    const c = this.clients.get(id);
    m.members = m.members.filter((x) => x !== id);
    m.picks.delete(id);
    if (c?.party === m) c.party = null;
    if (c?.match === m) this.go(c, null);
    if (!m.members.length) {
      m.room?.stop();
      m.room = null;
      this.matches.delete(m.id);
    } else if (m.host === id) m.host = m.members[0]!;
    this.everyoneChanged();
  }

  stop() {
    this.lobby.stop();
    for (const m of this.matches.values()) m.room?.stop();
  }
}
