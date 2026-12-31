// What people play together: a match from the moment somebody proposes it, through votes, teams and nights with
// several games, until the last one has left. The hub knows who is here, and this is what they do.
import { randomUUID } from 'node:crypto';
import type { ClientMsg, LabLine, LabNews, Manifest, MatchInfo, MatchResult, Settings } from '../shared/protocol.ts';
import { fillTeams } from '../shared/teams.ts';
import { deviceOf, type Plays } from '../shared/devices.ts';
import { BOT_NAMES, randomLook } from '../shared/look.ts';
import { SIDES, cleanSettings, teamsOf } from '../engine/manifest.ts';
import type { Seat } from '../engine/room.ts';
import { lineOf } from '../engine/sandbox.ts';
import type { Auth, User } from './auth.ts';
import type { Db } from './db.ts';
import type { Games } from './games.ts';
import type { Client, Hub } from './hub.ts';
import { Night } from './night.ts';
import type { Resources } from './resources.ts';
import { HttpError } from './http.ts';
import { RoomProcess, manifestOf } from './rooms.ts';

export interface Match {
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
  /** An admin had let children play this version when it was chosen. */
  forKids: boolean;
  /** Who would rather not play this. */
  against: Set<string>;
  results: MatchResult | null;
  /** The characters of the game that runs now. */
  seats: number;
  began: number;
  room: RoomProcess | null;
  /** What these people have played together, what they could play next, and who wants what. */
  had: string[];
  next: { game: string; title: string }[];
  votes: Map<string, string>;
  night: Night | null;
  /** Between two games of a night. */
  timer: NodeJS.Timeout | null;
  /** The workshop of one person, with code that is not saved. Nobody else hears of it, and nothing in it counts. */
  trial: Bench | null;
}
/** What Claude knows of a workshop when it helps there. */
export interface Bench {
  /** Which workshop it is. A match that begins again there doesn't change it. */
  id: string;
  /** What stands in the editor right now. */
  text: string;
  lines: LabLine[];
  now: Extract<LabNews, { k: 'now' }> | null;
}
/** Between two games of a night: time to look at the points and to choose. And when everybody has chosen. */
const PAUSE = 25_000;
const SOON = 3000;
/** And before a game with teams, to choose them. */
const TEAMS = 15_000;

/** As many games run as the admin allows. Children read this too. */
class Full extends HttpError {
  constructor() {
    super(503, 'Every table is taken right now. Yours can start as soon as another game is over');
  }
}
/** Then a night tries again after so long. */
const AGAIN = 15_000;

export class Matches {
  readonly all = new Map<string, Match>();
  private hub: Hub;
  private db: Db;
  private auth: Auth;
  private games: Games;
  private resources: Resources;

  constructor(hub: Hub, db: Db, auth: Auth, games: Games, resources: Resources) {
    this.hub = hub;
    this.db = db;
    this.auth = auth;
    this.games = games;
    this.resources = resources;
  }

  /** What somebody wants to do with a match. */
  async message(c: Client, m: ClientMsg) {
    switch (m.t) {
      case 'match.create':
        return this.hub.mayTalk(c, 'propose') ? this.create(c, m) : undefined;
      case 'match.join': {
        const match = typeof m.id === 'string' ? this.all.get(m.id) : undefined;
        // Who is in it already may come back, also when a newer version was published since.
        if (!match || (c.party !== match && !this.hub.sees(c, match))) throw new Error('This match is over');
        if (c.party === match) {
          if (match.state === 'playing' && c.match !== match) this.hub.go(c, match);
          return this.hub.everyoneChanged();
        }
        if (match.members.length >= match.max) throw new Error('This match is full');
        if (c.party) this.quit(c.party, c.user.id);
        match.members.push(c.user.id);
        match.against.delete(c.user.id);
        c.party = match;
        const to = match.state === 'playing' ? match : null;
        this.hub.wake(c, to);
        // While it is still loading there is a place for everybody.
        if (to && match.room && match.members.length > match.seats)
          this.hub.send(c, { t: 'toast', text: 'All places are taken. You watch now, and play from the next game on' });
        if (to && c.match !== to) this.hub.go(c, to);
        return this.hub.everyoneChanged();
      }
      case 'match.no': {
        const match = typeof m.id === 'string' ? this.all.get(m.id) : undefined;
        if (!match) return;
        // It may have changed, or begun, while the answer was on its way.
        const asked = match.state === 'gathering' && (m.game === undefined || m.game === match.game);
        if (c.party === match) {
          if (asked) match.against.add(c.user.id);
          return this.quit(match, c.user.id);
        }
        if (!asked || !this.hub.sees(c, match)) return;
        match.against.add(c.user.id);
        return this.hub.everyoneChanged();
      }
      case 'match.leave':
        if (c.party) this.quit(c.party, c.user.id);
        return;
      case 'match.set': {
        const p = c.party;
        if (!p || p.host !== c.user.id || p.state === 'playing') return;
        const man = await this.games.manifest(p.game, p.version);
        if (man && m.settings) {
          p.settings = this.settle(man, m.settings, p.night);
          p.teams = p.night?.sides ?? teamsOf(man, p.settings);
          if (!p.teams.length) p.picks.clear();
        }
        if (m.bots !== undefined) p.bots = Math.max(0, Math.min(p.max, Math.round(Number(m.bots) || 0)));
        return this.hub.everyoneChanged();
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
        return this.hub.everyoneChanged();
      }
      case 'match.game': {
        const p = c.party;
        if (!p || p.host !== c.user.id || p.state === 'playing') return;
        await this.change(p, c.user, m.game);
        return this.hub.everyoneChanged();
      }
      case 'match.vote': {
        const p = c.party;
        if (!p || p.state === 'playing' || !(p.next.some((n) => n.game === m.game) || (p.next.length && m.game === p.game))) return;
        p.votes.set(c.user.id, m.game);
        this.hurry(p);
        return this.hub.everyoneChanged();
      }
      case 'match.night': {
        const p = c.party;
        const night = m.of ? new Night(m.of, m.teams) : null;
        if (!p) {
          const [first] = this.games.suggest(c.user, [{ user: c.user, device: deviceOf(c.plays) }], [], !!night?.sides);
          if (!first) throw new Error('There are no games for this');
          return this.hub.mayTalk(c, 'propose') ? this.create(c, { game: first.game }, night) : undefined;
        }
        if (p.host !== c.user.id || p.state === 'playing') return;
        this.schedule(p, null);
        if ((night?.teams ?? 'own') !== (p.night?.teams ?? 'own')) {
          // Another way to play needs a game for it.
          const fits = night?.sides ? this.games.suggest(c.user, this.group(p), p.had, true) : [];
          if (night?.sides && !fits.length) throw new Error('There are no games for this');
          await this.change(p, c.user, night?.sides && !fits.some((g) => g.game === p.game) ? fits[0]!.game : p.game, night);
          if (!this.all.has(p.id) || p.host !== c.user.id || (p.state as Match['state']) === 'playing') return;
        }
        p.night = night;
        if (p.night || p.state === 'results') this.offer(p);
        else p.next = [];
        return this.hub.everyoneChanged();
      }
      case 'match.start': {
        const p = c.party;
        if (!p || p.host !== c.user.id || p.state === 'playing') return;
        return this.next(p).catch((e: Error) => {
          // It may have become another game on the way.
          this.hub.everyoneChanged();
          throw e;
        });
      }
    }
  }

  info(m: Match, inside: boolean): MatchInfo {
    return {
      id: m.id,
      game: m.game,
      version: m.version,
      title: m.title,
      host: m.host,
      state: m.state,
      trial: !!m.trial,
      settings: m.settings,
      bots: m.bots,
      teams: m.teams,
      members: m.members.map((id) => ({
        id,
        name: this.hub.name(id),
        team: m.picks.get(id)?.team ?? null,
        fixed: m.picks.get(id)?.by ?? 0,
        plays: this.playsOn(id),
      })),
      against: [...m.against].filter((id) => this.hub.clients.get(id)?.lobby === m.lobby).map((id) => ({ id, name: this.hub.name(id) })),
      results: m.results,
      next: inside ? m.next : [],
      votes: inside ? Object.fromEntries(m.votes) : {},
      night: m.night?.view((id) => this.hub.name(id)) ?? null,
    };
  }

  plays(u: User, m: Match): boolean {
    return !u.kid || this.games.kidsPlay(m.game, m.version);
  }

  /** What a game has kept about somebody. */
  saved(game: string, user: string): Record<string, unknown> {
    const s = this.db.get<{ data: string }>('SELECT data FROM saves WHERE game = ? AND user = ?', game, user);
    return s ? (JSON.parse(s.data) as Record<string, unknown>) : {};
  }

  playsOn(id: string): Plays {
    return this.hub.clients.get(id)?.plays ?? { on: 'pc', with: 'keys' };
  }

  /** What a match has to know about a game. */
  private async choose(u: User, game: string, want?: number, settings: Settings = {}, bots?: number, night: Night | null = null) {
    const g = this.games.need(u, game);
    const latest = this.games.version(u, g);
    const version = !u.kid && Number.isInteger(want) && want! > 0 && want! <= latest ? want! : latest;
    const man = await this.games.manifest(g.id, version);
    if (!man) throw new Error('This version does not load');
    const chosen = this.settle(man, settings, night);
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
      forKids: this.games.kidsPlay(g.id, version),
      meeting: man.lobby,
    };
  }

  /** The settings of a match. A night with teams plays everything in teams. */
  private settle(man: Manifest, settings: Settings, night: Night | null): Settings {
    return cleanSettings(man, night && night.teams !== 'own' ? { ...settings, sides: SIDES.teams } : settings);
  }

  /** Another game for the same people. */
  private async change(m: Match, u: User, game: string, night = m.night) {
    const { meeting: _, ...next } = await this.choose(u, game, undefined, {}, undefined, night);
    // Things may have changed while the game was loading.
    if (!this.all.has(m.id) || m.host !== u.id || m.state === 'playing') return;
    if (next.max < m.members.length) throw new Error(next.title + ' is for ' + next.max + ' players at most');
    if (!this.allPlay({ ...m, ...next })) throw new Error('Not everybody here may play ' + next.title);
    this.schedule(m, null);
    Object.assign(m, next, {
      state: 'gathering',
      results: null,
      picks: night?.sides && m.night?.sides ? m.picks : new Map(),
      against: next.game === m.game ? m.against : new Set(),
      next: [],
      votes: new Map(),
    });
  }

  /** May everybody in it play this version? */
  private allPlay(m: Match): boolean {
    return m.members.every((id) => this.plays(this.auth.user(id)!, m));
  }

  /** Who is in it, and on what. */
  private group(m: Match) {
    return m.members.map((id) => ({ user: this.auth.user(id)!, device: deviceOf(this.playsOn(id)) }));
  }

  /** Three games to choose from. A night that has not begun yet has its first one among them. Asked again whenever
   *  something changes, because the group and what it may play change too. What still fits stays, with its votes. */
  offer(m: Match) {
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
    if (at && at > Date.now() + SOON && m.members.every((id) => m.votes.has(id) || !this.hub.clients.has(id))) this.schedule(m, SOON);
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
        return this.hub.everyoneChanged();
      }
    }
    if (!this.all.has(m.id) || m.state === 'playing') return;
    // The host may have changed while the other version was loading.
    if (!this.allPlay(m)) throw new Error('Not everybody here may play this version');
    await this.start(m);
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
          const c = this.hub.clients.get(id);
          if (c) this.hub.send(c, { t: 'toast', text: full ? e.message : 'The next game did not start. Choose another one' });
        }
        this.hub.everyoneChanged();
      });
    }, ms).unref();
  }

  private async create(c: Client, m: { game: string; settings?: Settings; bots?: number; version?: number }, night: Night | null = null) {
    const { meeting, ...what } = await this.choose(c.user, m.game, m.version, m.settings, m.bots, night);
    // Gone, or here again over a new connection, while the game was loading.
    if (this.hub.clients.get(c.user.id) !== c) return;
    if (c.party) this.quit(c.party, c.user.id);
    const match: Match = {
      ...what,
      id: randomUUID().slice(0, 8),
      lobby: c.lobby,
      host: c.user.id,
      state: 'gathering',
      picks: new Map(),
      members: [c.user.id],
      against: new Set(),
      results: null,
      seats: 0,
      began: 0,
      room: null,
      had: [],
      next: [],
      votes: new Map(),
      night,
      timer: null,
      trial: null,
    };
    if (night) this.offer(match);
    this.all.set(match.id, match);
    c.party = match;
    this.hub.wake(c);
    for (const o of this.hub.clients.values())
      if (o !== c && !meeting && this.hub.sees(o, match))
        this.hub.send(o, { t: 'toast', text: c.user.name + (night ? ' starts a game night' : ' proposes ' + what.title), match: match.id });
    this.hub.everyoneChanged();
  }

  /** Plays code that is not saved. When it runs already, the match goes on with the new code from the same moment on,
   *  unless `fresh`. What does not even load is an answer, and changes nothing. */
  async try(u: User, code: string, game: string, fresh: boolean): Promise<{ error: string; line: number } | { ok: true }> {
    const man = await manifestOf(code);
    if ('error' in man) return { error: man.error, line: man.line ?? 0 };
    const c = this.hub.clients.get(u.id);
    if (!c) throw new HttpError(409, 'You are not in Forkade right now');
    if (c.party?.trial && c.party.room && !fresh) {
      c.party.trial.text = code;
      c.party.room.send({ t: 'change', code });
      return { ok: true };
    }
    // A match that ends with this makes room.
    const old = c.party;
    this.vacant(old?.members.length === 1 ? old : null);
    const again = old?.trial && old.game === game ? old.trial.id : null;
    if (old) this.quit(old, u.id);
    this.hub.wake(c);
    const { name, players } = man.manifest;
    const bench: Bench = { id: again ?? randomUUID().slice(0, 8), text: code, lines: [], now: null };
    const m: Match = {
      id: randomUUID().slice(0, 8),
      lobby: c.lobby,
      game,
      version: 0,
      title: name,
      host: u.id,
      state: 'playing',
      settings: {},
      bots: 0,
      min: players.min,
      max: players.max,
      teams: [],
      picks: new Map(),
      members: [u.id],
      forKids: false,
      against: new Set(),
      results: null,
      seats: 0,
      began: Date.now(),
      room: null,
      had: [],
      next: [],
      votes: new Map(),
      night: null,
      timer: null,
      trial: bench,
    };
    const names = [...BOT_NAMES].sort(() => Math.random() - 0.5);
    const more = Math.max(players.min, players.fill, 1) - 1;
    const seats: Seat[] = [
      { pid: u.id, ...this.auth.appearance(u) },
      ...Array.from({ length: more }, (_, i) => ({ pid: null, name: names[i % names.length]!, look: randomLook() })),
    ];
    m.seats = seats.length;
    const room: RoomProcess = new RoomProcess(
      (msg) => {
        if (m.room !== room) return;
        if (msg.t === 'send') this.hub.raw(msg.pid, msg.json, m);
        else if (msg.t === 'lab') {
          if (msg.news.k === 'log') bench.lines = [...bench.lines, ...msg.news.lines].slice(-60);
          else if (msg.news.k === 'now') bench.now = msg.news;
          const own = this.hub.clients.get(u.id);
          if (own?.party === m) this.hub.send(own, { t: 'lab', news: msg.news });
        } else if (msg.t === 'failed') {
          const own = this.hub.clients.get(u.id);
          if (own) this.hub.send(own, { t: 'lab', news: { k: 'log', lines: [{ kind: 'error', text: msg.error, line: lineOf(msg.error), at: null, n: 1 }] } });
          this.quit(m, u.id);
        }
      },
      // Going back in time takes all that there is for a while. So it has no limit, and waits for the games that people play.
      () => ({ ...this.resources.limits(), cpu: Infinity }),
    );
    room.back();
    m.room = room;
    this.all.set(m.id, m);
    c.party = m;
    this.hub.tellJobs(c);
    room.send({ t: 'open', code, match: m.id, settings: {}, seats, lobby: false, games: man.manifest.lobby ? this.games.doors() : [], lab: true });
    this.hub.go(c, m);
    this.hub.everyoneChanged();
    return { ok: true };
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

  /** Is there room for one more? */
  private vacant(m: Match | null) {
    const others = [...this.all.values()].filter((x) => x !== m && x.state === 'playing').length;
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
    if (!this.all.has(m.id)) return;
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
    m.seats = seats.length;
    const room: RoomProcess = new RoomProcess(
      (msg) => {
        if (m.room !== room) return;
        if (msg.t === 'send') this.hub.raw(msg.pid, msg.json, m);
        else if (msg.t === 'save')
          this.db.run(
            'INSERT INTO saves VALUES (?, ?, ?) ON CONFLICT (game, user) DO UPDATE SET data = excluded.data',
            m.game,
            msg.pid,
            JSON.stringify(msg.data),
          );
        else if (msg.t === 'log' && msg.kind === 'error') this.hub.journal.add(m.game, m.version, msg.text, msg.line);
        else if (msg.t === 'end') this.over(m, msg.result);
        else if (msg.t === 'failed') {
          this.hub.journal.add(m.game, m.version, msg.error, lineOf(msg.error));
          this.over(m, { rows: [], reason: 'The game crashed', error: msg.error });
        }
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
      const c = this.hub.clients.get(id);
      if (c) this.hub.go(c, m);
    }
    this.hub.everyoneChanged();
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
    for (const c of this.hub.clients.values()) if (c.match === m) this.hub.enter(c, null);
    if (this.games.manifestNow(m.game)?.arcade) this.hub.tellDoors();
    this.hub.everyoneChanged();
  }

  star(id: string, n: number) {
    this.db.run('UPDATE users SET stars = stars + ? WHERE id = ?', n, id);
    this.hub.userChanged(id);
  }

  quit(m: Match, id: string) {
    const c = this.hub.clients.get(id);
    m.votes.delete(id);
    m.members = m.members.filter((x) => x !== id);
    m.picks.delete(id);
    if (c?.party === m) c.party = null;
    if (c?.match === m) this.hub.go(c, null);
    if (!m.members.length) {
      this.schedule(m, null);
      m.room?.stop();
      m.room = null;
      this.all.delete(m.id);
    } else {
      if (m.host === id) m.host = m.members[0]!;
      this.hurry(m);
    }
    this.hub.everyoneChanged();
  }

  stop() {
    for (const m of this.all.values()) m.room?.stop();
  }
}
