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
  type Watching,
} from '../shared/protocol.ts';
import { fillTeams } from '../shared/teams.ts';
import { cleanPlays, deviceOf, type Plays } from '../shared/devices.ts';
import { BOT_NAMES, randomLook } from '../shared/look.ts';
import { SIDES, cleanSettings, teamsOf } from '../engine/manifest.ts';
import type { Auth, User } from './auth.ts';
import type { Db } from './db.ts';
import type { Games } from './games.ts';
import { MAIN, type Lobbies } from './lobbies.ts';
import { Night } from './night.ts';
import type { Resources } from './resources.ts';
import { RoomProcess } from './rooms.ts';
import { EVENING, INNER, WEEK, Watch, type Spectator } from './watch.ts';

interface Client {
  ws: WebSocket;
  user: User;
  /** The lobby it is in, also while it plays. */
  lobby: string;
  /** The match it plays, or null for the lobby. */
  match: Match | null;
  /** The match it has signed up for. */
  party: Match | null;
  /** What it plays on, as far as the browser can tell. */
  plays: Plays;
  /** Only watches, without a character. */
  eyes: Eyes | null;
  burst: number;
  /** What it asked about matches, one after the other: "create" takes a moment, and "start" must wait for it. */
  queue: Promise<void>;
}

/** What somebody who watches has chosen: a match, or null for the lobby. undefined: wherever something happens. */
interface Eyes {
  want: string | null | undefined;
}

interface Match {
  id: string;
  /** Where it was proposed. Only people there hear of it. */
  lobby: string;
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
  /** What these people have played together, what they could play next, and who wants what. */
  had: string[];
  next: { game: string; title: string }[];
  votes: Map<string, string>;
  night: Night | null;
  /** Between two games of a night. */
  timer: NodeJS.Timeout | null;
}
/** Between two games of a night: time to look at the points and to choose. And when everybody has chosen. */
const PAUSE = 25_000;
const SOON = 3000;
/** And before a game with teams, to choose them. */
const TEAMS = 15_000;

/** As many games run as the admin allows. Children read this too. */
class Full extends Error {
  constructor() {
    super('Every table is taken right now. Yours can start as soon as another game is over');
  }
}
/** Then a night tries again after so long. */
const AGAIN = 15_000;

/** A lobby that runs. */
interface Place {
  room: RoomProcess;
  key: string;
  code: string;
  crashes: number[];
  /** When the last one left. */
  empty: number;
}
/** An empty lobby stays open for a while: people come back. */
const LINGER = 300_000;

export class Hub {
  private db: Db;
  private auth: Auth;
  private games: Games;
  private clients = new Map<string, Client>();
  private matches = new Map<string, Match>();
  private lobbies: Lobbies;
  private resources: Resources;
  private places = new Map<string, Place>();
  /** The lobby that comes with Forkade, for when the chosen one doesn't work. */
  private shipped: string;
  /** Versions that crashed. They get no second chance until the server starts again. */
  private broken = new Set<string>();
  private changing: Promise<void> = Promise.resolve();
  aiReady = false;
  build = '';
  /** What the computer does, and what people suggest. */
  jobs: () => { jobs: AiJob[]; ideas: Idea[]; role: Role } = () => ({ jobs: [], ideas: [], role: 'dev' });
  /** The last things that were said, for whoever comes in later. */
  private chats: { from: string; text: string; at: number; kids: boolean; lobby: string }[] = [];
  /** When each person has said or proposed something lately, also over a new connection. */
  private said = new Map<string, number[]>();
  /** What children don't read in the lobby. null: it has to be worked out again. */
  private veiled: { title: string; inside: string; known: string | null }[] | null = null;
  private jobsTimer: NodeJS.Timeout | null = null;
  private gamesTimer: NodeJS.Timeout | null = null;
  private gamesAgain = false;
  private peopleTimer: ReturnType<typeof setTimeout> | null = null;
  private peopleAgain = false;
  /** Who has lost the connection keeps the place in a match for a while. */
  private away = new Map<string, NodeJS.Timeout>();
  /** Who watches without an account. */
  readonly watch: Watch;

  constructor(db: Db, auth: Auth, games: Games, lobbies: Lobbies, resources: Resources, shipped: string) {
    this.db = db;
    this.resources = resources;
    this.watch = new Watch(db);
    this.auth = auth;
    this.games = games;
    this.lobbies = lobbies;
    this.shipped = shipped;
    setInterval(() => {
      for (const c of this.clients.values()) c.burst = 0;
    }, 1000).unref();
    setInterval(() => {
      this.closeEmpty();
      this.checkLinks();
    }, 20_000).unref();
    this.watch.onChange = (lobby) => this.tellWatched(lobby);
    this.watch.onEnter = (s) => {
      this.meet(s.link.lobby);
      this.show(s, true);
      void this.checkLobbies();
    };
    this.watch.onSee = (s) => this.show(s);
    this.watch.onLeave = (s) => this.seen(s)?.send({ t: 'disconnect', pid: s.id });
  }

  /** Every lobby in which somebody is runs the world that an admin has chosen for it. */
  checkLobbies(): Promise<void> {
    return (this.changing = this.changing.then(async () => {
      const wanted = new Set([MAIN, ...[...this.clients.values()].map((c) => c.lobby), ...this.watched()]);
      for (const l of this.lobbies.list()) {
        if (!wanted.has(l.id) && !this.places.has(l.id)) continue;
        const own = await this.games.lobby(l.game).catch(() => null);
        const old = this.places.get(l.id);
        const good = own && !this.broken.has(own.key) ? own : null;
        if ((good?.key ?? 'shipped') === old?.key) continue;
        const code = await good?.code().catch(() => null);
        // It may have been removed in the meantime.
        if ((!code && old?.key === 'shipped') || !this.lobbies.get(l.id)) continue;
        this.openLobby(l.id, code ? { key: good!.key, code, crashes: [] } : { key: 'shipped', code: this.shipped, crashes: [] });
        old?.room.stop();
      }
    }));
  }

  private openLobby(id: string, o: Pick<Place, 'key' | 'code' | 'crashes'>) {
    const started = Date.now();
    const room: RoomProcess = new RoomProcess((m) => {
      if (this.places.get(id) !== place) return;
      if (m.t === 'send') this.raw(m.pid, m.json, null, id);
      else if (m.t === 'log' && m.kind === 'error') console.error('lobby:', m.text);
      else if (m.t === 'failed' || m.t === 'end') {
        console.error('The lobby has stopped:', m.t === 'failed' ? m.error : m.result.error);
        room.stop();
        const quick = Date.now() - started < 5000;
        place.crashes = [...place.crashes.filter((t) => t > Date.now() - 600_000), Date.now()];
        if (place.key !== 'shipped' && (quick || place.crashes.length > 2)) {
          this.broken.add(place.key);
          this.toast('The lobby ' + place.key + ' has crashed. Here is the one that comes with Forkade.');
          void this.checkLobbies();
          return;
        }
        setTimeout(() => this.places.get(id) === place && this.openLobby(id, place), quick ? 5000 : 200);
      }
    });
    const place: Place = { ...o, room, empty: Date.now() };
    this.places.set(id, place);
    room.send({ t: 'open', code: o.code, match: null, settings: {}, seats: [], lobby: true, games: this.games.doors(this.lobbies.people(id)) });
    for (const c of this.clients.values()) if (!c.match && c.lobby === id) this.enter(c, null);
    for (const s of this.watch.of(id)) if (!s.at) this.show(s, true);
  }

  private closeEmpty() {
    const now = Date.now();
    for (const id of [...[...this.clients.values()].map((c) => c.lobby), ...this.watched()]) {
      const p = this.places.get(id);
      if (p) p.empty = now;
    }
    for (const [id, p] of this.places) {
      if (id === MAIN || now - p.empty < LINGER) continue;
      this.places.delete(id);
      p.room.stop();
    }
  }

  /** The process that this person is in: a match, or the lobby. */
  private room(c: Client): RoomProcess | null | undefined {
    return c.match ? c.match.room : this.places.get(c.lobby)?.room;
  }

  /** Goes to another lobby. A match belongs to the one that it was proposed in. */
  private move(c: Client, id: string) {
    if (c.lobby === id) return;
    if (c.party) this.quit(c.party, c.user.id);
    this.leaveRoom(c);
    c.lobby = id;
    this.lobbies.stay(c.user, id);
    this.arrive(c);
    this.enter(c, null);
    void this.checkLobbies();
    this.everyoneChanged();
  }

  /** What one needs to know about the lobby one is in. */
  private arrive(c: Client) {
    this.send(c, { t: 'lobbies', now: c.lobby, list: this.lobbies.of(c.user).map(({ id, name, game }) => ({ id, name, game })) });
    const lines = this.chats.filter((l) => l.lobby === c.lobby && (!c.user.kid || l.kids));
    this.send(c, { t: 'chats', list: lines.map(({ from, text, at }) => ({ from, text, at })) });
    this.tellWatched(c.lobby, [c]);
  }

  /** An admin has changed the lobbies, or who may go where. Nobody stays where they may not be. */
  lobbiesChanged() {
    for (const c of this.clients.values()) {
      const u = this.auth.user(c.user.id);
      if (!u) continue;
      c.user = u;
      if (this.lobbies.of(u).some((l) => l.id === c.lobby)) this.arrive(c);
      else this.move(c, this.lobbies.home(u));
    }
    this.checkLinks();
    const all = new Set(this.lobbies.list().map((l) => l.id));
    for (const [id, p] of this.places) {
      if (all.has(id)) continue;
      this.places.delete(id);
      p.room.stop();
    }
    void this.checkLobbies();
    this.tellDoors();
    this.everyoneChanged();
  }

  // --- Connections ---

  connect(ws: WebSocket, user: User) {
    clearTimeout(this.away.get(user.id));
    this.away.delete(user.id);
    const old = this.clients.get(user.id);
    if (old) {
      this.leaveRoom(old);
      old.ws.close(4001, 'You came in from somewhere else');
    }
    let party = [...this.matches.values()].find((m) => m.members.includes(user.id)) ?? null;
    // An admin may have closed its lobby, or made this the account of a child, in the meantime.
    if (party && !(this.plays(user, party) && this.lobbies.of(user).some((l) => l.id === party!.lobby))) {
      this.quit(party, user.id);
      party = null;
    }
    const lobby = party ? party.lobby : this.lobbies.home(user);
    const c: Client = { ws, user, lobby, match: null, party, plays: old?.plays ?? { on: 'pc', with: 'keys' }, eyes: null, burst: 0, queue: Promise.resolve() };
    this.clients.set(user.id, c);
    this.hello(c);
    this.send(c, this.gameList(user));
    this.send(c, { t: 'ai', ...this.visible(user) });
    this.arrive(c);
    // After a lost connection one goes on where one was.
    this.enter(c, party?.state === 'playing' ? party : null);
    void this.checkLobbies();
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
      // What waited in the queue is nothing any more when the connection has ended in the meantime.
      const run = async () => {
        if (this.clients.get(user.id) === c) await this.message(c, m).catch((e: Error) => this.send(c, { t: 'toast', text: e.message }));
      };
      if (m.t.startsWith('match.')) c.queue = c.queue.then(run);
      else void run();
    });
    ws.on('close', () => {
      if (this.clients.get(user.id) !== c) return;
      this.leaveRoom(c);
      this.clients.delete(user.id);
      const p = c.party;
      if (p) this.away.set(user.id, setTimeout(() => this.quit(p, user.id), 20_000).unref());
      this.everyoneChanged();
    });
    ws.on('error', () => ws.close());
  }

  private send(c: Client, m: ServerMsg) {
    this.write(c, JSON.stringify(m));
  }
  private write(c: Client, json: string) {
    if (c.ws.readyState !== 1) return;
    // Whoever can't keep up closes and comes back, instead of falling behind more and more.
    if (c.ws.bufferedAmount > 4_000_000) c.ws.close(4002, 'Too slow');
    else c.ws.send(json);
  }

  private raw(pid: string, json: string, from: Match | null, lobby = '') {
    const s = this.watch.get(pid);
    if (s) {
      if (s.at === (from?.id ?? null) && s.link.lobby === (from?.lobby ?? lobby)) this.watch.write(s, json);
      return;
    }
    const c = this.clients.get(pid);
    if (!c || c.match !== from || (!from && c.lobby !== lobby)) return;
    this.write(c, !from && c.user.kid ? this.forKid(json) : json);
  }

  /** The lobby knows the names of all games. A child reads only those of its own, wherever a script shows them. A new
   *  name of one of them comes when an admin has published it. */
  private forKid(json: string): string {
    // This is asked for every message, so it is worked out only when the games have changed.
    this.veiled ??= this.games.veiled().map((g) => ({ ...g, inside: JSON.stringify(g.title).slice(1, -1) }));
    for (const g of this.veiled) {
      if (!json.includes(g.inside)) continue;
      json = JSON.stringify(
        JSON.parse(json, (k, v: unknown) => {
          if (typeof v !== 'string' || !v.includes(g.title) || INNER.has(k) || k === 'name') return v;
          if (g.known !== null) return v.replaceAll(g.title, () => g.known!);
          return k === 'use' ? 'Closed' : 'Not for you yet';
        }),
      );
    }
    return json;
  }

  /** News about the computer and its games. Children don't get them, nor who can't see one of the games or may not
   *  meet one of the people. */
  toast(text: string, about: string[] = [], from: string[] = []) {
    for (const c of this.clients.values()) {
      if (c.user.kid || !about.every((id) => this.open(c.user, id))) continue;
      const known = from.length ? this.lobbies.known(c.user) : null;
      if (from.every((id) => known!.has(id))) this.send(c, { t: 'toast', text });
    }
  }

  /** Five lines in five seconds are enough, and so are ten games in twenty. */
  private mayTalk(c: Client, what: 'say' | 'propose' = 'say'): boolean {
    const now = Date.now();
    const key = what + c.user.id;
    const said = (this.said.get(key) ?? []).filter((t) => t > now - (what === 'say' ? 5000 : 20_000));
    if (said.length >= (what === 'say' ? 5 : 10)) {
      this.send(c, { t: 'toast', text: 'Slowly! Wait a moment before you ' + (what === 'say' ? 'say more.' : 'propose more.') });
      return false;
    }
    this.said.set(key, [...said, now]);
    return true;
  }

  /** A match is for the people of its lobby. */
  private sees(c: Client, m: Match): boolean {
    return m.lobby === c.lobby && this.plays(c.user, m);
  }
  private plays(u: User, m: Match): boolean {
    return !u.kid || this.games.kidsPlay(m.game, m.version);
  }

  /** Children say and read phrases only. */
  private chat(c: Client, text: string, kids: boolean) {
    const line = { from: c.user.name, text, at: Date.now() };
    // The last fifty of each lobby: a busy one takes no lines from the others.
    const here = this.chats.filter((l) => l.lobby === c.lobby);
    const old = here.length >= 50 ? here[0] : null;
    this.chats = [...this.chats.filter((l) => l !== old), { ...line, kids, lobby: c.lobby }];
    for (const o of this.clients.values()) if (o.lobby === c.lobby && (kids || !o.user.kid)) this.send(o, { t: 'chat', ...line });
  }

  private enter(c: Client, m: Match | null) {
    c.match = m;
    this.room(c)?.send({ t: 'connect', pid: c.user.id, ...this.auth.appearance(c.user), saved: m ? this.saved(m.game, c.user.id) : {}, watch: !!c.eyes });
  }
  /** What a game has kept about somebody. */
  private saved(game: string, user: string): Record<string, unknown> {
    const s = this.db.get<{ data: string }>('SELECT data FROM saves WHERE game = ? AND user = ?', game, user);
    return s ? (JSON.parse(s.data) as Record<string, unknown>) : {};
  }

  private leaveRoom(c: Client) {
    this.room(c)?.send({ t: 'disconnect', pid: c.user.id });
  }

  private go(c: Client, m: Match | null) {
    this.leaveRoom(c);
    this.enter(c, m);
  }

  // --- What everybody sees in the panels ---

  private gameList(u: User): ServerMsg {
    return { t: 'games', games: this.games.list(u) };
  }

  gamesChanged() {
    // This at once: it is what children don't read.
    this.veiled = null;
    // The first change goes out at once, and what follows soon after it goes out together.
    if (this.gamesTimer) return void (this.gamesAgain = true);
    this.tellGames();
    this.gamesTimer = setTimeout(() => {
      this.gamesTimer = null;
      if (!this.gamesAgain) return;
      this.gamesAgain = false;
      this.gamesChanged();
    }, 200).unref();
  }
  private tellGames() {
    for (const c of this.clients.values()) this.send(c, this.gameList(c.user));
    if ([...this.matches.values()].some((m) => m.next.length)) this.everyoneChanged();
    void this.checkLobbies();
    this.tellDoors();
  }
  /** What the doors and machines of the lobbies show. */
  private tellDoors() {
    this.veiled = null;
    for (const [id, p] of this.places) p.room.send({ t: 'tell', what: 'games', value: this.games.doors(this.lobbies.people(id)) });
  }

  /** Nothing for children, and nothing about drafts that this person can't open or people they may not meet. */
  private visible(u: User): { jobs: AiJob[]; ideas: Idea[]; role: Role } {
    if (u.kid) return { jobs: [], ideas: [], role: 'admin' };
    const { jobs, ideas, role } = this.jobs();
    const known = this.lobbies.known(u);
    const may = jobs.filter((j) => known.has(j.user) && [j.game, ...j.about].every((id) => this.open(u, id)));
    const hidden = new Set(jobs.filter((j) => !may.includes(j)).map((j) => j.id));
    // What still runs, and the last ones that are done.
    const last = new Set(may.filter((j) => j.state !== 'working').slice(-6));
    return {
      jobs: may.filter((j) => j.state === 'working' || last.has(j)),
      ideas: ideas.filter((i) => known.has(i.user) && this.open(u, i.game) && !(i.job && hidden.has(i.job))),
      role,
    };
  }
  seesJob(u: User, id: string): boolean {
    return this.visible(u).jobs.some((j) => j.id === id);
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
    this.room(c)?.send({ t: 'look', pid: id, ...this.auth.appearance(u) });
    if (role !== u.role) {
      this.send(c, this.gameList(u));
      this.lobbiesChanged();
    }
  }

  private hello(c: Client) {
    this.send(c, { t: 'hello', me: this.auth.me(c.user), ai: this.aiReady && !c.user.kid, build: this.build });
  }

  /** The computer has got a key, or lost it. */
  power(on: boolean) {
    this.aiReady = on;
    for (const c of this.clients.values()) this.hello(c);
  }
  drop(id: string) {
    this.clients.get(id)?.ws.close(4003, 'Signed out');
  }
  /** Somebody may not be here any more: out of the match at once, and out of the door. */
  putOut(id: string) {
    for (const m of [...this.matches.values()]) if (m.members.includes(id)) this.quit(m, id);
    this.drop(id);
    this.checkLinks();
  }

  /** Who is here and what is played. The first change goes out at once, and what follows soon after it together. */
  private everyoneChanged() {
    if (this.peopleTimer) return void (this.peopleAgain = true);
    this.tellPeople();
    this.peopleTimer = setTimeout(() => {
      this.peopleTimer = null;
      if (!this.peopleAgain) return;
      this.peopleAgain = false;
      this.everyoneChanged();
    }, 50).unref();
  }
  private tellPeople() {
    const all = [...this.clients.values()];
    for (const id of this.watch.lobbies) this.meet(id);
    for (const m of this.matches.values()) if (m.next.length) this.offer(m);
    for (const c of all) {
      // People in a lobby that is closed to somebody are nobody to them.
      const may = new Set(this.lobbies.of(c.user).map((l) => l.id));
      this.send(c, {
        t: 'online',
        users: all
          .filter((o) => may.has(o.lobby))
          .map((o) => ({
            id: o.user.id,
            name: o.user.name,
            role: o.user.role,
            plays: o.plays,
            lobby: o.lobby,
            where: o.eyes ? 'Watching' : !o.match ? 'Lobby' : this.plays(c.user, o.match) ? o.match.title : 'In a game',
          })),
      });
      this.send(c, {
        t: 'matches',
        matches: [...this.matches.values()].filter((m) => m === c.party || this.sees(c, m)).map((m) => this.info(m, m === c.party)),
        mine: c.party?.id ?? null,
      });
    }
    for (const id of this.watch.lobbies) for (const s of this.watch.of(id)) this.show(s);
    for (const c of all) if (c.eyes) this.look(c, c.eyes);
  }

  // --- Spectators ---

  private watched(): string[] {
    return this.watch.lobbies.filter((id) => this.watch.of(id).length);
  }
  /** A link belongs to a grown-up who may still be in that lobby. */
  private checkLinks() {
    this.watch.check((l) => {
      const u = this.auth.user(l.by);
      return !!u && !u.kid && !u.blocked && this.lobbies.of(u).some((x) => x.id === l.lobby);
    });
  }
  /** Everybody who may turn up in a lobby has a nickname before a spectator sees them. */
  private meet(lobby: string) {
    this.watch.link(lobby)?.names.meet([...this.lobbies.people(lobby)].flatMap((id) => this.auth.user(id) ?? []));
  }
  /** For an evening, or for a week when it is sent around before. */
  openLink(lobby: string, by: string, week = false) {
    this.watch.start(lobby, by, week ? WEEK : EVENING);
    this.meet(lobby);
  }
  private tellWatched(lobby: string, who: Iterable<Client> = this.clients.values()) {
    const l = this.watch.link(lobby);
    const count = this.watch.of(lobby).length;
    for (const c of who)
      if (c.lobby === lobby)
        this.send(c, {
          t: 'watched',
          on: !!l,
          count,
          nick: l?.names.of(c.user.id) ?? '',
          code: l && !c.user.kid ? l.code : null,
          until: l?.until ?? 0,
        });
  }
  /** The process that a spectator sees. */
  private seen(s: Spectator): RoomProcess | null | undefined {
    return s.at ? this.matches.get(s.at)?.room : this.places.get(s.link.lobby)?.room;
  }
  /** What there is to see, and where somebody goes who is at one of these places now. */
  private sights(here: Match[], eyes: Eyes, at: string | null): { to: Match | null; run: Match[]; news: Match | undefined } {
    const run = here.filter((m) => m.state === 'playing' && m.room);
    if (eyes.want && !run.some((m) => m.id === eyes.want)) eyes.want = undefined;
    run.sort((a, b) => Number(!!b.night) - Number(!!a.night) || b.members.length - a.members.length);
    const to = eyes.want === null ? null : (run.find((m) => m.id === eyes.want) ?? run.find((m) => m.id === at) ?? run[0] ?? null);
    return { to, run, news: to ?? here.find((x) => x.night) ?? here.find((x) => x.state === 'results') };
  }
  private watching(to: Match | null, run: Match[], m: Match | undefined, name: (id: string) => string): Watching {
    const night = m?.night?.view(name) ?? null;
    return {
      now: to?.id ?? null,
      games: run.map((x) => ({ id: x.id, title: x.title })),
      night: night && { ...night, rows: night.rows.map((r, i) => ({ ...r, id: String(i) })) },
      // What went wrong inside a game is for those who can change it.
      last: m?.state === 'results' && m.results && !m.results.error ? { title: m.title, result: m.results } : null,
    };
  }
  /** Somebody with an account who only watches. They see what they could also join, with the names. */
  private look(c: Client, eyes: Eyes, fresh = false) {
    const { to, run, news } = this.sights(
      [...this.matches.values()].filter((m) => this.sees(c, m)),
      eyes,
      c.match?.id ?? null,
    );
    if (fresh || c.match !== to) this.go(c, to);
    this.send(c, { t: 'watch', build: this.build, ...this.watching(to, run, news, (id) => this.name(id)) });
  }
  /** Back to a character of one's own. */
  private wake(c: Client, to: Match | null = null) {
    if (!c.eyes) return;
    c.eyes = null;
    this.send(c, { t: 'play' });
    this.go(c, to);
  }

  /** Brings a spectator to what they want to see, or to where something happens, and says what else there is. */
  private show(s: Spectator, fresh = false) {
    const { lobby, names } = s.link;
    const here = [...this.matches.values()].filter((m) => m.lobby === lobby);
    const { to, run, news } = this.sights(here, s, s.at);
    if (fresh || s.at !== (to?.id ?? null)) {
      this.seen(s)?.send({ t: 'disconnect', pid: s.id });
      s.at = to?.id ?? null;
      this.seen(s)?.send({ t: 'connect', pid: s.id, name: '', look: randomLook(), animals: { pet: null, horse: null }, saved: {}, watch: true });
    }
    this.watch.send(s, { t: 'watch', build: this.build, ...this.watching(to, run, news, (id) => names.of(id)) });
  }

  private name(id: string): string {
    return this.clients.get(id)?.user.name ?? this.auth.user(id)?.name ?? '?';
  }

  private info(m: Match, inside: boolean): MatchInfo {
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
        plays: this.playsOn(id),
      })),
      results: m.results,
      next: inside ? m.next : [],
      votes: inside ? Object.fromEntries(m.votes) : {},
      night: m.night?.view((id) => this.name(id)) ?? null,
    };
  }

  // --- Matches ---

  private async message(c: Client, m: ClientMsg) {
    switch (m.t) {
      case 'in':
      case 'act':
      case 'emote':
        this.room(c)?.send({ t: 'msg', pid: c.user.id, m });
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
      case 'lobby':
        if (!this.lobbies.of(c.user).some((l) => l.id === m.id)) throw new Error('This lobby is not open for you');
        return this.move(c, m.id);
      case 'see':
        if (m.id !== null && typeof m.id !== 'string') return;
        // One can't play and watch at the same time.
        if (c.party) this.quit(c.party, c.user.id);
        {
          const fresh = !c.eyes;
          c.eyes = { want: m.id };
          this.look(c, c.eyes, fresh);
        }
        return this.everyoneChanged();
      case 'play':
        this.wake(c);
        return this.everyoneChanged();
      case 'watch.link':
        if (c.user.kid) throw new Error('Ask a grown-up for this');
        if (m.on === true) {
          if (!this.watch.link(c.lobby) && !this.mayTalk(c, 'propose')) return;
          this.openLink(c.lobby, c.user.id);
        } else this.watch.end(c.lobby);
        return;
      case 'match.create':
        return this.mayTalk(c, 'propose') ? this.create(c, m) : undefined;
      case 'match.join': {
        const match = typeof m.id === 'string' ? this.matches.get(m.id) : undefined;
        // Who is in it already may come back, also when a newer version was published since.
        if (!match || (c.party !== match && !this.sees(c, match))) throw new Error('This match is over');
        if (c.party === match) {
          if (match.state === 'playing' && c.match !== match) this.go(c, match);
          return this.everyoneChanged();
        }
        if (match.members.length >= match.max) throw new Error('This match is full');
        if (c.party) this.quit(c.party, c.user.id);
        match.members.push(c.user.id);
        c.party = match;
        const to = match.state === 'playing' ? match : null;
        this.wake(c, to);
        if (to && c.match !== to) this.go(c, to);
        return this.everyoneChanged();
      }
      case 'match.leave':
        if (c.party) this.quit(c.party, c.user.id);
        return;
      case 'match.set': {
        const p = c.party;
        if (!p || p.host !== c.user.id || p.state === 'playing') return;
        const man = await this.games.manifest(p.game, p.version);
        if (man && m.settings) {
          p.settings = cleanSettings(man, m.settings);
          p.teams = teamsOf(man, p.settings);
          if (!p.teams.length) p.picks.clear();
        }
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
        await this.change(p, c.user, m.game);
        return this.everyoneChanged();
      }
      case 'match.vote': {
        const p = c.party;
        if (!p || p.state === 'playing' || !(p.next.some((n) => n.game === m.game) || (p.next.length && m.game === p.game))) return;
        p.votes.set(c.user.id, m.game);
        this.hurry(p);
        return this.everyoneChanged();
      }
      case 'match.night': {
        const p = c.party;
        const night = m.of ? new Night(m.of, m.teams) : null;
        if (!p) {
          const [first] = this.games.suggest(c.user, [{ user: c.user, device: deviceOf(c.plays) }], [], !!night?.sides);
          if (!first) throw new Error('There are no games for this');
          return this.mayTalk(c, 'propose') ? this.create(c, { game: first.game }, night) : undefined;
        }
        if (p.host !== c.user.id || p.state === 'playing') return;
        this.schedule(p, null);
        if ((night?.teams ?? 'own') !== (p.night?.teams ?? 'own')) {
          // Another way to play needs a game for it.
          const fits = night?.sides ? this.games.suggest(c.user, this.group(p), p.had, true) : [];
          if (night?.sides && !fits.length) throw new Error('There are no games for this');
          await this.change(p, c.user, night?.sides && !fits.some((g) => g.game === p.game) ? fits[0]!.game : p.game, night);
          if (!this.matches.has(p.id) || p.host !== c.user.id || (p.state as Match['state']) === 'playing') return;
        }
        p.night = night;
        if (p.night || p.state === 'results') this.offer(p);
        else p.next = [];
        return this.everyoneChanged();
      }
      case 'match.start': {
        const p = c.party;
        if (!p || p.host !== c.user.id || p.state === 'playing') return;
        return this.next(p).catch((e: Error) => {
          // It may have become another game on the way.
          this.everyoneChanged();
          throw e;
        });
      }
    }
  }

  /** What a match has to know about a game. */
  private async choose(u: User, game: string, want?: number, settings: Settings = {}, bots?: number, night: Night | null = null) {
    const g = this.games.need(u, game);
    const latest = this.games.version(u, g);
    const version = !u.kid && Number.isInteger(want) && want! > 0 && want! <= latest ? want! : latest;
    const man = await this.games.manifest(g.id, version);
    if (!man) throw new Error('This version does not load');
    const chosen = cleanSettings(man, night && night.teams !== 'own' ? { ...settings, sides: SIDES.teams } : settings);
    const teams = teamsOf(man, chosen);
    if (night?.sides && teams.length !== night.sides.length) throw new Error(man.name + ' has no two teams. This night has the same teams all the time');
    return {
      game: g.id,
      version,
      title: man.name,
      settings: chosen,
      bots: Math.max(0, Math.min(man.players.max, Math.round(Number(bots ?? man.players.fill) || 0))),
      min: man.players.min,
      max: man.players.max,
      teams: night?.sides ?? teams,
      meeting: man.lobby,
    };
  }

  /** Another game for the same people. */
  private async change(m: Match, u: User, game: string, night = m.night) {
    const { meeting: _, ...next } = await this.choose(u, game, undefined, {}, undefined, night);
    // Things may have changed while the game was loading.
    if (!this.matches.has(m.id) || m.host !== u.id || m.state === 'playing') return;
    if (next.max < m.members.length) throw new Error(next.title + ' is for ' + next.max + ' players at most');
    if (!this.allPlay({ ...m, ...next })) throw new Error('Not everybody here may play ' + next.title);
    this.schedule(m, null);
    Object.assign(m, next, { state: 'gathering', results: null, picks: night?.sides && m.night?.sides ? m.picks : new Map(), next: [], votes: new Map() });
  }

  /** May everybody in it play this version? */
  private allPlay(m: Match): boolean {
    return m.members.every((id) => this.plays(this.auth.user(id)!, m));
  }
  private playsOn(id: string): Plays {
    return this.clients.get(id)?.plays ?? { on: 'pc', with: 'keys' };
  }

  /** Who is in it, and on what. */
  private group(m: Match) {
    return m.members.map((id) => ({ user: this.auth.user(id)!, device: deviceOf(this.playsOn(id)) }));
  }
  /** Three games to choose from. A night that has not begun yet has its first one among them. Asked again whenever
   *  something changes, because the group and what it may play change too. What still fits stays, with its votes. */
  private offer(m: Match) {
    const host = this.auth.user(m.host);
    if (!host) return;
    const all = this.games.suggest(host, this.group(m), [...m.had, m.game], !!m.night?.sides);
    const others = all.filter((o) => o.game !== m.game);
    const isOld = (o: { game: string }) => m.next.some((n) => n.game === o.game);
    const list = [...others.filter(isOld), ...others.filter((o) => !isOld(o))].slice(0, 3);
    if (m.state === 'gathering') m.next = [{ game: m.game, title: m.title }, ...list.slice(0, 2)];
    // In a night the same game comes again only when there is no other.
    else m.next = m.night && !list.length ? all : list;
    for (const [id, game] of m.votes) if (game !== m.game && !m.next.some((n) => n.game === game)) m.votes.delete(id);
  }
  /** When everybody has chosen, a night goes on soon. Who has lost the connection doesn't hold up the others. */
  private hurry(m: Match) {
    const at = m.night?.at;
    if (at && at > Date.now() + SOON && m.members.every((id) => m.votes.has(id) || !this.clients.has(id))) this.schedule(m, SOON);
  }

  /** The game with the most votes. A night goes on with another one when nobody has said anything. */
  private wanted(m: Match): string {
    const votes = [...m.votes.values()];
    if (!votes.length) return m.night && m.state === 'results' && m.next.length ? m.next[Math.floor(Math.random() * m.next.length)]!.game : m.game;
    const many = (game: string) => votes.filter((v) => v === game).length;
    const most = Math.max(...votes.map(many));
    const best = [...new Set(votes)].filter((v) => many(v) === most);
    return best[Math.floor(Math.random() * best.length)]!;
  }

  /** Begins what the people want to play. */
  private async next(m: Match) {
    this.vacant(m);
    if (m.night?.over) m.night = null;
    const host = this.auth.user(m.host);
    const game = this.wanted(m);
    // Also the same game again may have another version by now, or none for somebody here.
    if (host && (game !== m.game || !this.allPlay(m))) {
      await this.change(m, host, game);
      // First one chooses the teams. The host can start at once.
      if (m.teams.length && m.members.length > 1 && m.state === 'gathering' && (m.night?.teams ?? 'own') === 'own') {
        this.schedule(m, TEAMS);
        return this.everyoneChanged();
      }
    }
    if (this.matches.has(m.id) && m.state !== 'playing') await this.start(m);
  }

  /** The next game of a night begins by itself. null: it doesn't. */
  private schedule(m: Match, ms: number | null) {
    if (m.timer) clearTimeout(m.timer);
    m.timer = null;
    if (!m.night) return;
    m.night.at = ms === null ? null : Date.now() + ms;
    if (ms === null) return;
    m.timer = setTimeout(() => {
      // Everybody reads this, children too, so it names no game. Then it waits for the host.
      this.next(m).catch((e: Error) => {
        const full = e instanceof Full;
        if (!full) console.error('The next game of a night has not started:', e.message);
        // When only the computer is full, it tries again.
        this.schedule(m, full ? AGAIN : null);
        this.offer(m);
        for (const id of m.members) {
          const c = this.clients.get(id);
          if (c) this.send(c, { t: 'toast', text: full ? e.message : 'The next game did not start. Choose another one' });
        }
        this.everyoneChanged();
      });
    }, ms).unref();
  }

  private async create(c: Client, m: { game: string; settings?: Settings; bots?: number; version?: number }, night: Night | null = null) {
    const { meeting, ...what } = await this.choose(c.user, m.game, m.version, m.settings, m.bots, night);
    // Gone, or here again over a new connection, while the game was loading.
    if (this.clients.get(c.user.id) !== c) return;
    if (c.party) this.quit(c.party, c.user.id);
    const match: Match = {
      ...what,
      id: randomUUID().slice(0, 8),
      lobby: c.lobby,
      host: c.user.id,
      state: 'gathering',
      picks: new Map(),
      members: [c.user.id],
      results: null,
      began: 0,
      room: null,
      had: [],
      next: [],
      votes: new Map(),
      night,
      timer: null,
    };
    if (night) this.offer(match);
    this.matches.set(match.id, match);
    c.party = match;
    this.wake(c);
    for (const o of this.clients.values())
      if (o !== c && !meeting && this.sees(o, match))
        this.send(o, { t: 'toast', text: c.user.name + (night ? ' starts a game night' : ' proposes ' + what.title), match: match.id });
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

  /** What runs now, for the admin. */
  running() {
    return [
      ...[...this.places].map(([id, p]) => ({
        lobby: true,
        title: this.lobbies.get(id)?.name ?? 'Lobby',
        people: [...this.clients.values()].filter((c) => !c.match && c.lobby === id).length,
        usage: p.room.usage,
      })),
      ...[...this.matches.values()].filter((m) => m.room).map((m) => ({ lobby: false, title: m.title, people: m.members.length, usage: m.room!.usage })),
    ];
  }

  /** Is there room for one more? */
  private vacant(m: Match) {
    const others = [...this.matches.values()].filter((x) => x !== m && x.state === 'playing').length;
    if (others >= this.resources.limits().games) throw new Full();
  }

  private async start(m: Match) {
    this.vacant(m);
    // The teams of a whole night are made when it begins, and who comes later goes where the fewest are.
    if (m.night?.sides)
      fillTeams(
        m.members.map((id) => m.picks.get(id)?.team),
        m.night.sides.length,
      ).forEach((team, i) => m.picks.set(m.members[i]!, { team, by: Math.max(1, m.picks.get(m.members[i]!)?.by ?? 0) }));
    this.sides(m);
    this.schedule(m, null);
    m.state = 'playing';
    m.results = null;
    m.next = [];
    m.votes.clear();
    let code: string;
    try {
      code = await this.games.library.code(m.game, m.version);
    } catch (e) {
      m.state = 'gathering';
      throw e;
    }
    if (!this.matches.has(m.id)) return;
    const seats = m.members.map((id) => ({
      pid: id as string | null,
      ...this.auth.appearance(this.auth.user(id)!),
      saved: this.saved(m.game, id),
      team: m.picks.get(id)?.team ?? null,
    }));
    // m.bots is the number of players that bots fill up to. A game for more people gets at least that many.
    const man = await this.games.manifest(m.game, m.version);
    const names = [...BOT_NAMES].sort(() => Math.random() - 0.5);
    const bot = () =>
      seats.push({ pid: null, name: names[seats.length % names.length]!, look: randomLook(), animals: { pet: null, horse: null }, saved: {}, team: null });
    while (seats.length < Math.max(m.bots, m.min, this.sides(m))) bot();
    // Teams of the same size, if there is room for it: the points of a team count together.
    if (m.teams.length) {
      const team = fillTeams(
        seats.map((s) => s.team),
        m.teams.length,
      );
      const most = Math.max(...m.teams.map((_, i) => team.filter((t) => t === i).length));
      while (seats.length < Math.min(m.max, most * m.teams.length)) bot();
    }
    // People don't always start, or always play for the first team.
    seats.sort(() => Math.random() - 0.5);
    const room: RoomProcess = new RoomProcess(
      (msg) => {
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
      },
      () => this.resources.limits(),
    );
    m.room = room;
    m.began = Date.now();
    room.send({
      t: 'open',
      code,
      match: m.id,
      settings: m.settings,
      seats,
      lobby: false,
      teams: m.night?.sides ?? null,
      games: man?.lobby ? this.games.doors() : [],
    });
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
    m.had.push(m.game);
    const { night } = m;
    // It doesn't go on by itself after a crash: the next one could crash too.
    if (night && !r.error) {
      night.count(r);
      if (night.over) for (const id of night.best()) this.star(id, 3);
      else this.schedule(m, PAUSE);
    }
    this.offer(m);
    if (!r.error && r.rows.length) {
      this.db.run(
        'INSERT INTO results (game, version, at, rows, secs) VALUES (?, ?, ?, ?, ?)',
        m.game,
        m.version,
        Date.now(),
        JSON.stringify(r.rows.map((x) => ({ user: x.pid, name: x.name, score: x.score, won: x.won }))),
        (Date.now() - m.began) / 1000,
      );
      // A star is for beating somebody, or for doing it together.
      for (const row of r.rows) if (row.won && row.pid && r.rows.length > 1) this.star(row.pid, 1);
    }
    for (const c of this.clients.values()) if (c.match === m) this.enter(c, null);
    if (this.games.manifestNow(m.game)?.arcade) this.tellDoors();
    this.everyoneChanged();
  }

  private star(id: string, n: number) {
    this.db.run('UPDATE users SET stars = stars + ? WHERE id = ?', n, id);
    this.userChanged(id);
  }

  private quit(m: Match, id: string) {
    const c = this.clients.get(id);
    m.votes.delete(id);
    m.members = m.members.filter((x) => x !== id);
    m.picks.delete(id);
    if (c?.party === m) c.party = null;
    if (c?.match === m) this.go(c, null);
    if (!m.members.length) {
      this.schedule(m, null);
      m.room?.stop();
      m.room = null;
      this.matches.delete(m.id);
    } else {
      if (m.host === id) m.host = m.members[0]!;
      this.hurry(m);
    }
    this.everyoneChanged();
  }

  stop() {
    for (const p of this.places.values()) p.room.stop();
    for (const m of this.matches.values()) m.room?.stop();
  }
}
