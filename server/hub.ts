// Who is connected and where: in the lobby or in a match. It carries messages between the browsers
// and the processes of the games. What happens around a match is in matches.ts.
import type { WebSocket } from 'ws';
import { PHRASES, type AiJob, type ClientMsg, type Idea, type Role, type ServerMsg, type TalkLine, type Watching } from '../shared/protocol.ts';
import { cleanPlays, type Plays } from '../shared/devices.ts';
import { randomLook } from '../shared/look.ts';
import type { Auth, User } from './auth.ts';
import type { Db } from './db.ts';
import type { Games } from './games.ts';
import { Journal } from './journal.ts';
import { MAIN, type Lobbies } from './lobbies.ts';
import { Matches, type Bench, type Match } from './matches.ts';
import type { Resources } from './resources.ts';
import { RoomProcess } from './rooms.ts';
import { EVENING, INNER, WEEK, Watch, type Spectator } from './watch.ts';

export interface Client {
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
  /** The last message of these kinds, and the lines of each talk with Claude that it has. */
  told: Map<string, string>;
  talks: Map<string, string[]>;
  /** What it asked about matches, one after the other: "create" takes a moment, and "start" must wait for it. */
  queue: Promise<void>;
}

/** What somebody who watches has chosen: a match, or null for the lobby. undefined: wherever something happens. */
export interface Eyes {
  want: string | null | undefined;
}

/** A lobby that runs. */
interface Place {
  room: RoomProcess;
  key: string;
  code: string;
  crashes: number[];
  /** When the last one left. */
  empty: number;
}
/** Of a long talk with Claude only the end comes by itself. */
const LINES = 30;
/** An empty lobby stays open for a while: people come back. */
const LINGER = 300_000;

export class Hub {
  private auth: Auth;
  private games: Games;
  clients = new Map<string, Client>();
  private matches: Matches;
  private lobbies: Lobbies;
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
  talk: (job: string) => TalkLine[] = () => [];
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
  /** Who only watched when the connection ended, and until when they go on with it. */
  private rested = new Map<string, { eyes: Eyes; until: number }>();
  /** Who watches without an account. */
  readonly watch: Watch;
  /** What goes wrong. */
  readonly journal: Journal;

  constructor(db: Db, auth: Auth, games: Games, lobbies: Lobbies, resources: Resources, shipped: string) {
    this.watch = new Watch(db);
    this.journal = new Journal(db);
    this.auth = auth;
    this.games = games;
    this.lobbies = lobbies;
    this.shipped = shipped;
    this.matches = new Matches(this, db, auth, games, resources);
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
      else if (m.t === 'log' && m.kind === 'error') this.journal.add('lobby', 0, m.text, m.line);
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
    if (c.party) this.matches.quit(c.party, c.user.id);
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
    let party = [...this.matches.all.values()].find((m) => m.members.includes(user.id)) ?? null;
    // An admin may have closed its lobby, or made this the account of a child, in the meantime.
    // A child that was in it goes on also when a newer version was published since.
    const goesOn = !!party && party.state === 'playing' && party.forKids && this.games.row(party.game)?.status === 'published';
    if (party && !((goesOn || this.matches.plays(user, party)) && this.lobbies.of(user).some((l) => l.id === party!.lobby))) {
      this.matches.quit(party, user.id);
      party = null;
    }
    const rest = this.rested.get(user.id);
    this.rested.delete(user.id);
    const eyes = old ? old.eyes : rest && rest.until > Date.now() ? rest.eyes : null;
    const lobby = party ? party.lobby : this.lobbies.home(user);
    const c: Client = {
      ws,
      user,
      lobby,
      match: null,
      party,
      plays: old?.plays ?? { on: 'pc', with: 'keys' },
      eyes: party ? null : eyes,
      burst: 0,
      told: new Map(),
      talks: new Map(),
      queue: Promise.resolve(),
    };
    this.clients.set(user.id, c);
    this.hello(c);
    this.send(c, this.gameList(user));
    this.tellJobs(c);
    this.arrive(c);
    // After a lost connection one goes on where one was, and who only watched still does.
    this.enter(c, party?.state === 'playing' ? party : null);
    void this.checkLobbies();
    this.everyoneChanged();
    ws.on('message', (data, binary) => {
      if (binary || ws.readyState !== 1 || this.clients.get(user.id) !== c || ++c.burst > 240) return;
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
      if (c.eyes) this.rested.set(user.id, { eyes: c.eyes, until: Date.now() + LINGER });
      const p = c.party;
      if (p) this.away.set(user.id, setTimeout(() => this.matches.quit(p, user.id), 20_000).unref());
      this.everyoneChanged();
    });
    ws.on('error', () => ws.close());
  }

  send(c: Client, m: ServerMsg) {
    this.write(c, JSON.stringify(m));
  }
  private write(c: Client, json: string) {
    if (c.ws.readyState !== 1) return;
    // Whoever can't keep up closes and comes back, instead of falling behind more and more.
    if (c.ws.bufferedAmount > 4_000_000) c.ws.close(4002, 'Too slow');
    else c.ws.send(json);
  }

  raw(pid: string, json: string, from: Match | null, lobby = '') {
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
  mayTalk(c: Client, what: 'say' | 'propose' = 'say'): boolean {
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
  sees(c: Client, m: Match): boolean {
    return !m.trial && m.lobby === c.lobby && this.matches.plays(c.user, m);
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

  enter(c: Client, m: Match | null) {
    // Before a room says their name: spectators with a link only get the nickname.
    this.meet(c.lobby);
    c.match = m;
    this.room(c)?.send({
      t: 'connect',
      pid: c.user.id,
      ...this.auth.appearance(c.user),
      saved: m ? this.matches.saved(m.game, c.user.id) : {},
      watch: !!c.eyes,
    });
  }
  private leaveRoom(c: Client) {
    this.room(c)?.send({ t: 'disconnect', pid: c.user.id });
  }

  go(c: Client, m: Match | null) {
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
    if ([...this.matches.all.values()].some((m) => m.next.length)) this.everyoneChanged();
    void this.checkLobbies();
    this.tellDoors();
  }
  /** What the doors and machines of the lobbies show. */
  tellDoors() {
    this.veiled = null;
    for (const [id, p] of this.places) p.room.send({ t: 'tell', what: 'games', value: this.games.doors(this.lobbies.people(id)) });
  }

  /** Nothing for children, and nothing about drafts that this person can't open or people they may not meet. */
  private visible(u: User): { jobs: AiJob[]; ideas: Idea[]; role: Role } {
    if (u.kid) return { jobs: [], ideas: [], role: 'admin' };
    const { jobs, ideas, role } = this.jobs();
    const known = this.lobbies.known(u);
    const may = jobs.filter(
      (j) => (j.bench ? j.user === u.id && this.bench(u.id)?.id === j.bench : known.has(j.user)) && [j.game, ...j.about].every((id) => this.open(u, id)),
    );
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
      for (const c of this.clients.values()) if (!c.user.kid) this.tellJobs(c);
    }, 200);
  }
  /** The computer writes several times a second, so everybody gets only what they don't have yet. */
  tellJobs(c: Client) {
    const { jobs, ideas, role } = this.visible(c.user);
    for (const m of [
      { t: 'ai', jobs, role },
      { t: 'ideas', ideas },
    ] as const) {
      const json = JSON.stringify(m);
      if (c.told.get(m.t) === json) continue;
      c.told.set(m.t, json);
      this.write(c, json);
    }
    for (const id of c.talks.keys()) if (!jobs.some((j) => j.id === id)) c.talks.delete(id);
    for (const { id } of jobs) {
      const lines = this.talk(id);
      const had = c.talks.get(id);
      let from = had ? lines.findIndex((l, i) => l.text !== had[i]) : Math.max(0, lines.length - LINES);
      if (from < 0) from = lines.length;
      if (had && from === lines.length) continue;
      c.talks.set(
        id,
        lines.map((l) => l.text),
      );
      this.send(c, { t: 'talk', id, from, lines: lines.slice(from) });
    }
  }

  userChanged(id: string) {
    const c = this.clients.get(id);
    const u = this.auth.user(id);
    if (!c || !u) return;
    const { role, kid } = c.user;
    c.user = u;
    if (kid !== u.kid) {
      // Everything that this person has seen so far may be wrong now: the page starts again.
      if (c.party && !this.matches.plays(u, c.party)) this.matches.quit(c.party, id);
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
    // A page that says hello plays. Who only watches is told so again.
    this.everyoneChanged();
  }
  drop(id: string) {
    this.clients.get(id)?.ws.close(4003, 'Signed out');
  }
  /** Somebody may not be here any more: out of the match at once, and out of the door. */
  putOut(id: string) {
    for (const m of [...this.matches.all.values()]) if (m.members.includes(id)) this.matches.quit(m, id);
    this.drop(id);
    this.checkLinks();
  }

  /** Who is here and what is played. The first change goes out at once, and what follows soon after it together. */
  everyoneChanged() {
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
    for (const m of this.matches.all.values()) if (m.next.length) this.matches.offer(m);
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
            where: o.eyes
              ? 'Watching'
              : !o.match
                ? 'Lobby'
                : o.match.trial
                  ? 'In the workshop'
                  : this.matches.plays(c.user, o.match)
                    ? o.match.title
                    : 'In a game',
          })),
      });
      this.send(c, {
        t: 'matches',
        matches: [...this.matches.all.values()].filter((m) => m === c.party || this.sees(c, m)).map((m) => this.matches.info(m, m === c.party)),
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
    return s.at ? this.matches.all.get(s.at)?.room : this.places.get(s.link.lobby)?.room;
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
      [...this.matches.all.values()].filter((m) => this.sees(c, m)),
      eyes,
      c.match?.id ?? null,
    );
    if (fresh || c.match !== to) this.go(c, to);
    this.send(c, { t: 'watch', build: this.build, ...this.watching(to, run, news, (id) => this.name(id)) });
  }
  /** Back to a character of one's own. */
  wake(c: Client, to: Match | null = null) {
    if (!c.eyes) return;
    c.eyes = null;
    this.send(c, { t: 'play' });
    this.go(c, to);
  }

  /** Brings a spectator to what they want to see, or to where something happens, and says what else there is. */
  private show(s: Spectator, fresh = false) {
    const { lobby, names } = s.link;
    const here = [...this.matches.all.values()].filter((m) => m.lobby === lobby && !m.trial);
    const { to, run, news } = this.sights(here, s, s.at);
    if (fresh || s.at !== (to?.id ?? null)) {
      this.seen(s)?.send({ t: 'disconnect', pid: s.id });
      s.at = to?.id ?? null;
      this.seen(s)?.send({ t: 'connect', pid: s.id, name: '', look: randomLook(), animals: { pet: null, horse: null }, saved: {}, watch: true });
    }
    this.watch.send(s, { t: 'watch', build: this.build, ...this.watching(to, run, news, (id) => names.of(id)) });
  }

  /** Somebody tries out code that is not saved. */
  try(u: User, code: string, game: string, fresh: boolean) {
    return this.matches.try(u, code, game, fresh);
  }

  /** The workshop that somebody has open. */
  bench(id: string): Bench | null {
    return this.clients.get(id)?.party?.trial ?? null;
  }
  /** Claude has changed the code there: the editor takes it in, and runs it. */
  tellBench(id: string, before: string, code: string) {
    const c = this.clients.get(id);
    if (c?.party?.trial) this.send(c, { t: 'lab', news: { k: 'draft', before, code } });
  }

  name(id: string): string {
    return this.clients.get(id)?.user.name ?? this.auth.user(id)?.name ?? '?';
  }

  // --- What a browser says ---

  private async message(c: Client, m: ClientMsg) {
    switch (m.t) {
      case 'in':
      case 'act':
      case 'emote':
      case 'pause':
      case 'lab':
        if (m.t === 'lab' && !(c.match?.trial && typeof m.order === 'object' && m.order)) return;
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
        if (c.party) this.matches.quit(c.party, c.user.id);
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
      default:
        if (m.t.startsWith('match.')) return this.matches.message(c, m);
    }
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
      ...[...this.matches.all.values()].filter((m) => m.room).map((m) => ({ lobby: false, title: m.title, people: m.members.length, usage: m.room!.usage })),
    ];
  }

  stop() {
    for (const p of this.places.values()) p.room.stop();
    this.matches.stop();
  }
}
