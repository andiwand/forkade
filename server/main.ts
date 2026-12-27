// Forkade's server: accounts, games, the LLM, and one WebSocket per player.
import { mkdirSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { join, resolve } from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import { isMini } from '../shared/minis.ts';
import type { Role } from '../shared/protocol.ts';
import { Ai } from './ai.ts';
import { Auth, isRole, rank, type User } from './auth.ts';
import { Db } from './db.ts';
import { Games } from './games.ts';
import { HttpError, asset, body, cookie, json, origin } from './http.ts';
import { Hub } from './hub.ts';
import { Conflict, Library, MAX_CODE, TOO_LONG } from './library.ts';
import { Lobbies } from './lobbies.ts';
import { Records } from './records.ts';
import { Mcp } from './mcp.ts';
import { Resources, advised } from './resources.ts';
import { playtestOf, tests } from './rooms.ts';
import { Sync } from './sync.ts';

const ROOT = join(import.meta.dirname, '..');
const DATA = resolve(process.env.FORKADE_DATA || join(ROOT, 'data'));
const PORT = Number(process.env.PORT) || 8090;
const HOST = process.env.HOST || '127.0.0.1';
const WEB = join(ROOT, 'web/dist');
const COOKIE = 'forkade';
/** Its name with HTTPS. */
const SAFE = '__Host-' + COOKIE;

mkdirSync(DATA, { recursive: true });
const db = new Db(join(DATA, 'forkade.db'));
/** Behind a reverse proxy: believe its X-Forwarded-* headers. An admin can change it in the game. */
let proxy = db.config('proxy', process.env.FORKADE_TRUST_PROXY === '1');
const auth = new Auth(db);
const games = new Games(db, new Library(join(DATA, 'games')));
await games.open(join(ROOT, 'games'));
const ai = new Ai(db, games);
const lobbies = new Lobbies(db, games);
const records = new Records(db, games, lobbies);
const resources = new Resources(db, DATA);
const hub = new Hub(db, auth, games, lobbies, resources, readFileSync(join(ROOT, 'games/lobby.ts'), 'utf8'));
hub.aiReady = ai.ready;
// The files of a page are named by what is in them, so their names say whether it is another one.
hub.build = ((await readFile(join(WEB, 'index.html'), 'utf8').catch(() => '')).match(/\/assets\/[^"]+/g) ?? []).join();
hub.jobs = () => ({ jobs: ai.list(), ideas: ai.ideas(), role: ai.settings().role });
games.onChange = () => hub.gamesChanged();
ai.onChange = () => hub.jobsChanged();
ai.onIdea = (t, about, from) => hub.toast(t, about, from);
ai.onDone = (job) => {
  void games.measure();
  if (job.game) hub.toast('The computer has finished “' + job.game + '” for ' + job.userName, [job.game], [job.user]);
};

await hub.checkLobbies();

const sync = new Sync(db, games, join(DATA, 'sync'));
sync.onNews = (t) => hub.toast(t);

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const code = (v: unknown) => {
  if (typeof v !== 'string' || v.length < 10 || v.length > 2 * MAX_CODE) throw new HttpError(400, 'That is not a script');
  if (v.length > MAX_CODE) throw new HttpError(400, TOO_LONG);
  return v;
};
let warned = false;
const ip = (req: IncomingMessage) => {
  const by = String(req.headers['x-forwarded-for'] ?? '');
  if (by && !proxy && !warned) {
    warned = true;
    console.warn('Requests come through a proxy that is not trusted, so all players count as one address. An admin can change it in the admin panel.');
  }
  return origin((proxy && by.split(',').at(-1)!.trim()) || req.socket.remoteAddress || '');
};

/** Requests that change something must come from this very site. */
function sameSite(req: IncomingMessage, trust = proxy): boolean {
  const origin = req.headers.origin;
  if (!origin) return req.headers['sec-fetch-site'] === undefined || req.headers['sec-fetch-site'] === 'same-origin';
  const host = (trust && req.headers['x-forwarded-host']) || req.headers.host;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function signIn(req: IncomingMessage, res: ServerResponse, token: string) {
  const secure = proxy && req.headers['x-forwarded-proto'] === 'https';
  const rest = '; Path=/; HttpOnly; SameSite=Lax; Max-Age=';
  // The browser takes the safe one only from this very host, so no other page on the same domain can put in its own.
  res.setHeader('set-cookie', [
    (secure ? SAFE : COOKIE) + '=' + token + rest + (token ? 5_184_000 : 0) + (secure ? '; Secure' : ''),
    ...(secure ? [COOKIE + '=' + rest + '0; Secure'] : []),
  ]);
}
const session = (req: IncomingMessage) => cookie(req, SAFE) ?? cookie(req, COOKIE);

/** One playtest at a time for each person. */
const testing = new Set<string>();
async function exclusive<T>(u: User, f: () => Promise<T>): Promise<T> {
  if (testing.has(u.id)) throw new HttpError(429, 'A test is still running');
  testing.add(u.id);
  try {
    return await f();
  } finally {
    testing.delete(u.id);
  }
}

const mcp = new Mcp(games, ai, exclusive);
/** For programs with a key of a player. No cookie counts here, so no other page can use somebody's session. */
async function programs(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.headers.origin && !sameSite(req)) throw new HttpError(403, 'Not from here');
  const who = auth.byKey(req.headers.authorization);
  if (!who) {
    res.setHeader('www-authenticate', 'Bearer');
    throw new HttpError(401, 'This needs a key from Forkade: menu, Options, Connect your own Claude');
  }
  if (req.method !== 'POST') throw new HttpError(405, 'POST');
  const out = await mcp.answer(who.user, who.id, await body(req));
  if (out) json(res, 200, out);
  else res.writeHead(202).end();
}

async function api(req: IncomingMessage, res: ServerResponse, url: URL): Promise<unknown> {
  const path = url.pathname.slice(5).split('/');
  const post = req.method === 'POST';
  if (!post && req.method !== 'GET') throw new HttpError(405, 'GET or POST');
  if (post && (!sameSite(req) || !req.headers['content-type']?.startsWith('application/json'))) throw new HttpError(403, 'Not from here');
  const o = post ? await body(req) : {};
  const route = (post ? 'POST ' : 'GET ') + path[0];
  const token = session(req);
  const u = auth.bySession(token);

  if (route === 'GET session') return u ? { me: auth.me(u) } : { me: null, setup: auth.setupCode !== null };
  if (route === 'POST login') {
    signIn(req, res, await auth.login(text(o.name, 40), String(o.password ?? '').slice(0, 200), ip(req)));
    return { ok: true };
  }
  if (route === 'POST register') {
    signIn(req, res, await auth.register(text(o.code, 40), text(o.name, 40), String(o.password ?? ''), ip(req)));
    return { ok: true };
  }
  if (route === 'POST reset' && path[1] === 'name') return { name: auth.resetName(text(o.code, 60), ip(req)) };
  if (route === 'POST reset') {
    const { user, token: fresh } = await auth.reset(text(o.code, 60), String(o.password ?? ''), ip(req));
    signIn(req, res, fresh);
    hub.drop(user);
    return { ok: true };
  }
  if (!u) throw new HttpError(401, 'Please sign in');
  const need = (r: Role) => {
    if (rank(u.role) < rank(r)) throw new HttpError(403, 'Only for ' + r + 's');
  };

  if (route === 'POST logout') {
    auth.close(token);
    signIn(req, res, '');
    hub.drop(u.id);
    return { ok: true };
  }
  if (route === 'POST password') {
    signIn(req, res, await auth.changePassword(u, String(o.old ?? '').slice(0, 200), String(o.password ?? '')));
    hub.drop(u.id);
    return { ok: true };
  }
  if (route === 'GET records') return path[1] ? records.game(games.need(u, path[1]).id, u) : records.players(u);
  if (path[0] === 'mini' && isMini(path[1])) {
    if (post) records.setMini(path[1], u, o.score);
    return records.mini(path[1], u);
  }
  if (route === 'POST look') {
    auth.setLook(u.id, o.look);
    hub.userChanged(u.id);
    return { ok: true };
  }
  if (route === 'POST animals') {
    auth.setAnimals(u, o.animals);
    hub.userChanged(u.id);
    return { ok: true };
  }
  if (route === 'POST outfit') {
    if (o.look !== null && (typeof o.look !== 'object' || !o.look)) throw new HttpError(400, 'A look, or null to remove it');
    auth.setOutfit(u, text(o.name, 24), o.look);
    hub.userChanged(u.id);
    return { ok: true };
  }
  if (route === 'GET picture' && path[1]) {
    const p = games.pictures.get(u, games.need(u, path[1]).id, path[2] ?? '');
    // Its address never gets another picture, except for the one that comes with Forkade.
    res.writeHead(200, { 'content-type': p.type, 'content-length': p.data.length, 'cache-control': 'private, max-age=' + (path[2] === '0' ? 600 : 864_000) });
    res.end(p.data);
    return;
  }
  // From here on it is about code and the computer. Children may only like a game.
  if (u.kid && !(route === 'POST games' && path[2] === 'like')) throw new HttpError(403, 'Ask a grown-up for this');
  if (route === 'GET keys') return auth.keys(u);
  if (route === 'POST keys') {
    if (!path[1]) return { key: auth.makeKey(u, text(o.name, 30)) };
    auth.removeKey(u, Number(path[1]) || 0);
    return { ok: true };
  }
  if (route === 'POST playtest') return exclusive(u, () => playtestOf(code(o.code)));

  if (route === 'POST new') return exclusive(u, () => games.create(u, code(o.code), { from: [], note: text(o.note, 200) }));

  if (path[0] === 'games' && path[1]) {
    const g = games.need(u, path[1]);
    const lib = games.library;
    const what = path[2];
    if (!post && what === 'code') {
      const v = Number(url.searchParams.get('v')) || lib.latest(g.id);
      return {
        id: g.id,
        version: v,
        code: await lib.code(g.id, v).catch(() => {
          throw new HttpError(404, 'There is no such version');
        }),
        history: lib
          .history(g.id)
          .map(({ builtin: _, ...h }) => h)
          .reverse(),
        edit: games.edits(u, g),
        status: g.status,
      };
    }
    if (!post && what === 'story') return { chapters: ai.story(u, g.id) };
    if (post && what === 'code') {
      if (!games.edits(u, g)) throw new HttpError(403, 'Make a fork to change this game');
      if (Number(o.base) !== lib.latest(g.id)) throw new Conflict(lib.latest(g.id));
      return exclusive(u, () => games.save(u, g.id, code(o.code), text(o.note, 200), Number(o.base)));
    }
    if (post && what === 'fork') {
      const v = Number(o.version) || lib.latest(g.id);
      if (!lib.history(g.id).some((x) => x.n === v)) throw new HttpError(404, 'There is no such version');
      return exclusive(u, () => games.create(u, code(o.code), { from: [g.id + '/v' + v], note: text(o.note, 200) }));
    }
    if (post && what === 'status') {
      games.setStatus(u, g.id, o.status, o.version, o.pictures);
      return { ok: true };
    }
    if (post && what === 'picture') {
      games.picture(u, g.id, typeof o.image === 'string' ? o.image : null, text(o.remove, 20));
      return { ok: true };
    }
    if (post && what === 'like') {
      games.like(u, g.id);
      return { ok: true };
    }
  }

  if (route === 'POST ideas') {
    // Only ideas of people that one may meet.
    if (path[1] && !lobbies.known(u).has(ai.ideaBy(Number(path[1]) || 0) ?? '')) throw new HttpError(404, 'This idea is gone');
    if (path[1] && (path[2] === 'pass' || path[2] === 'back')) ai.pass(u, Number(path[1]) || 0, path[2] === 'pass');
    else if (path[1]) await ai.decide(u, Number(path[1]) || 0, path[2] === 'take');
    else ai.suggest(u, text(o.text, 500), text(o.job, 20) || null, text(o.game, 80) || null);
    return { ok: true };
  }

  if (route === 'GET ai' && path[1]) {
    if (!hub.seesJob(u, path[1])) throw new HttpError(404, 'There is no such talk');
    return { log: ai.talk(path[1]) };
  }
  if (route === 'POST ai') {
    const prompt = text(o.prompt, 4000);
    if (path[1] && path[2] === 'stop') {
      ai.stop(u, path[1]);
      return { ok: true };
    }
    if (prompt.length < 3) throw new HttpError(400, 'What should it be?');
    if (path[1]) {
      ai.more(u, path[1], prompt);
      return { id: path[1] };
    }
    const ids = Array.isArray(o.games) ? o.games.map(String) : [];
    return { id: await ai.start(u, prompt, ids, o.change === true) };
  }

  if (path[0] === 'admin') {
    need('admin');
    if (!post && path[1] === 'resources')
      return {
        computer: await resources.computer(),
        running: hub.running(),
        tests: { running: tests.running, waiting: tests.waiting },
        limits: resources.limits(),
        advised: advised(),
      };
    if (route === 'GET admin')
      return {
        users: db.all('SELECT id, name, role, kid, blocked, stars, created, lobbies FROM users ORDER BY created'),
        invites: db.all('SELECT code, role, kid, uses, expires, lobby FROM invites WHERE uses > 0 AND expires > ? ORDER BY expires', Date.now()),
        ai: { ...ai.settings(), models: ai.models, spent: ai.spent(), ready: ai.ready, source: ai.source },
        lobbies: lobbies.list().map((l) => {
          const w = hub.watch.link(l.id);
          return { ...l, watch: w ? { code: w.code, until: w.until, count: hub.watch.of(l.id).length } : null };
        }),
        proxy,
        sync: sync.state,
      };
    if (!post) throw new HttpError(405, 'POST');
    if (path[1] === 'limits') {
      resources.configure(o);
      return { ok: true };
    }
    if (path[1] === 'sync') {
      if (typeof o.url === 'string') sync.set(text(o.url, 300));
      await sync.now();
      return { ok: true };
    }
    if (path[1] === 'lobby') {
      const id = await lobbies.save(u, text(o.id, 20), text(o.name, 24), o.game);
      hub.lobbiesChanged();
      return { id };
    }
    if (path[1] === 'watch') {
      const id = text(o.id, 20);
      if (!lobbies.get(id)) throw new HttpError(404, 'This lobby is gone');
      if (o.on === true) hub.openLink(id, u.id, o.week === true);
      else hub.watch.end(id);
      return { ok: true };
    }
    if (path[1] === 'unlobby') {
      lobbies.remove(text(o.id, 20));
      hub.lobbiesChanged();
      return { ok: true };
    }
    if (path[1] === 'lobbies') {
      lobbies.assign(text(o.id, 40), o.lobbies);
      hub.lobbiesChanged();
      return { ok: true };
    }
    if (path[1] === 'invite') {
      if (!isRole(o.role)) throw new HttpError(400, 'Which role?');
      const lobby = text(o.lobby, 20);
      // Somebody may have removed it a moment ago: the invite must not lead to another one.
      if (lobby && !lobbies.get(lobby)) throw new HttpError(404, 'This lobby is gone');
      return { code: auth.invite(u, o.role, o.kid === true, Math.max(1, Math.min(50, Number(o.uses) || 1)), 14, lobby || undefined) };
    }
    if (path[1] === 'uninvite') return { ok: db.run('DELETE FROM invites WHERE code = ?', text(o.code, 40)) > 0 };
    if (path[1] === 'reset') return { code: auth.resetCode(text(o.id, 40)) };
    if (path[1] === 'role') {
      if (!isRole(o.role)) throw new HttpError(400, 'Which role?');
      if (o.id === u.id) throw new HttpError(400, 'Somebody else has to change your role');
      auth.setRole(text(o.id, 40), o.role, o.kid === true);
      hub.userChanged(text(o.id, 40));
      return { ok: true };
    }
    if (path[1] === 'block') {
      const id = text(o.id, 40);
      // So there is always an admin left.
      if (id === u.id) throw new HttpError(400, 'You can’t block yourself');
      auth.block(id, o.on === true);
      if (o.on === true) {
        ai.stopAll(id);
        hub.putOut(id);
      }
      return { ok: true };
    }
    if (path[1] === 'ai') {
      ai.configure(o);
      return { ok: true };
    }
    if (path[1] === 'key') {
      await ai.setKey(String(o.key ?? '').trim());
      hub.power(ai.ready);
      return { ok: true };
    }
    if (path[1] === 'proxy') {
      const on = o.on === true;
      // Without a proxy anybody could write these headers, and with a wrong answer nobody could save anything.
      if (on && !req.headers['x-forwarded-for'])
        throw new HttpError(409, 'You are not here through a proxy: it sends no X-Forwarded-For. Open the game by its public address.');
      if (!sameSite(req, on)) throw new HttpError(409, 'This would lock you out, because the proxy changes the name of the host');
      db.setConfig('proxy', (proxy = on));
      return { ok: true };
    }
  }
  throw new HttpError(404, 'Not found');
}

const server = createServer(async (req, res) => {
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('referrer-policy', 'same-origin');
  res.setHeader(
    'content-security-policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:; connect-src 'self' ws: wss:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  );
  try {
    const url = URL.parse(req.url ?? '/', 'http://x');
    if (!url) throw new HttpError(400, 'Bad path');
    if (url.pathname === '/healthz') json(res, 200, { ok: true });
    else if (url.pathname === '/mcp') await programs(req, res);
    else if (url.pathname.startsWith('/.well-known/')) throw new HttpError(404, 'Not found');
    else if (url.pathname.startsWith('/api/')) {
      const out = await api(req, res, url);
      if (!res.headersSent) json(res, 200, out);
    } else await asset(res, WEB, url.pathname, String(req.headers['accept-encoding'] ?? ''));
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    // Somebody who left in the middle of an upload is no error of ours.
    if (status === 500 && (e as NodeJS.ErrnoException).code !== 'ECONNRESET') console.error(e);
    if (!res.headersSent) json(res, status, { error: e instanceof HttpError ? e.message : 'Something went wrong' });
    else res.end();
  }
});

const sockets = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
/** Whoever has walked out of the network says nothing any more, not even goodbye. */
function keep(ws: WebSocket): WebSocket {
  let missed = 0;
  const heard = () => (missed = 0);
  const beat = setInterval(() => {
    if (++missed > 2) ws.terminate();
    else if (ws.readyState === 1) ws.ping();
  }, 15_000).unref();
  ws.on('pong', heard)
    .on('message', heard)
    .on('close', () => clearInterval(beat));
  return ws;
}
server.on('upgrade', (req, socket, head) => {
  // Without this, a connection that breaks here takes the server down.
  socket.on('error', () => socket.destroy());
  // Spectators have no account. Their link comes with the first message, so that no log on the way sees it.
  if (req.url === '/watch' && sameSite(req)) return void sockets.handleUpgrade(req, socket, head, (ws) => hub.watch.connect(keep(ws), ip(req)));
  const u = auth.bySession(session(req));
  if (req.url !== '/ws' || !u || !sameSite(req)) {
    socket.end('HTTP/1.1 ' + (u ? '403 Forbidden' : '401 Unauthorized') + '\r\nConnection: close\r\n\r\n');
    return;
  }
  sockets.handleUpgrade(req, socket, head, (ws) => hub.connect(keep(ws), u));
});

server.listen(PORT, HOST, () => {
  console.log('Forkade is on http://' + (HOST === '0.0.0.0' ? 'localhost' : HOST) + ':' + PORT);
  if (auth.setupCode) console.log('The first account becomes the admin. Setup code: ' + auth.setupCode);
  if (!ai.ready) console.log('No Claude key: the computer in the lobby is off. Everything else works.');
  sync.start(process.env.FORKADE_SYNC);
  void games.measure();
});

for (const s of ['SIGINT', 'SIGTERM'] as const)
  process.once(s, async () => {
    sync.stop();
    hub.stop();
    // A version that is being saved is finished first.
    await Promise.race([games.library.settled(), new Promise((r) => setTimeout(r, 5000))]);
    db.close();
    process.exit(0);
  });
