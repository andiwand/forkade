// The whole server as a process of its own, with a new data folder: accounts, children, matches, code.
import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'node:http';
import { connect, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { WebSocket } from 'ws';
import type { ClientMsg, GameInfo, MatchInfo, Me, ServerMsg } from '../shared/protocol.ts';

const PORT = 8300 + Math.floor(Math.random() * 600);
const BASE = 'http://127.0.0.1:' + PORT;
const data = mkdtempSync(join(tmpdir(), 'forkade-'));
/** Stands in for Claude: it knows one key. */
const GOOD = 'sk-ant-only-for-this-test';
const claude = createServer((q, r) => {
  const ok = [q.headers['x-api-key'], q.headers.authorization?.replace('Bearer ', '')].includes(GOOD);
  r.writeHead(ok ? 200 : 401, { 'content-type': 'application/json' });
  r.end(
    JSON.stringify(
      ok ? { data: [], has_more: false, first_id: null, last_id: null } : { type: 'error', error: { type: 'authentication_error', message: 'no' } },
    ),
  );
});
let server: ChildProcess;
let setup = '';

class Player {
  cookie = '';
  ws!: WebSocket;
  got: ServerMsg[] = [];
  me!: Me;
  async api(path: string, o?: unknown, origin = BASE): Promise<{ status: number; v: any }> {
    const r = await fetch(BASE + '/api/' + path, {
      headers: { cookie: this.cookie, origin, 'content-type': 'application/json' },
      ...(o === undefined ? {} : { method: 'POST', body: JSON.stringify(o) }),
    });
    const set = r.headers.get('set-cookie');
    if (set) this.cookie = set.split(';')[0]!;
    return { status: r.status, v: await r.json() };
  }
  static async join(name: string, code: string): Promise<Player> {
    const p = new Player();
    const r = await p.api('register', { name, code, password: 'only for this test' });
    if (r.status !== 200) throw new Error(r.v.error);
    await p.connect();
    return p;
  }
  async connect() {
    this.got = [];
    this.ws = new WebSocket(BASE.replace('http', 'ws') + '/ws', { headers: { cookie: this.cookie, origin: BASE } });
    this.ws.on('message', (d) => this.got.push(JSON.parse(String(d)) as ServerMsg));
    this.me = (await this.wait('hello')).me;
  }
  send(m: ClientMsg) {
    this.ws.send(JSON.stringify(m));
  }
  /** The newest message of a kind that fits, or the next one. */
  async wait<T extends ServerMsg['t']>(
    t: T,
    fits: (m: Extract<ServerMsg, { t: T }>) => boolean = () => true,
    ms = 8000,
  ): Promise<Extract<ServerMsg, { t: T }>> {
    const end = Date.now() + ms;
    for (;;) {
      const m = this.got.findLast((x) => x.t === t && fits(x as never));
      if (m) return m as never;
      if (Date.now() > end) throw new Error('no ' + t);
      await new Promise((r) => setTimeout(r, 20));
    }
  }
  /** Forgets what came so far, except for the list of games: it comes only when something has changed. */
  fresh() {
    this.got = this.got.filter((m) => m.t === 'games').slice(-1);
  }
  games = async (): Promise<GameInfo[]> => (await this.wait('games')).games;
}
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

let admin: Player;
let user: Player;
let kid: Player;

beforeAll(async () => {
  await new Promise<void>((r) => claude.listen(0, '127.0.0.1', r));
  server = spawn('node', ['server/main.ts'], {
    env: {
      PATH: process.env.PATH,
      HOME: data,
      PORT: String(PORT),
      FORKADE_DATA: data,
      ANTHROPIC_BASE_URL: 'http://127.0.0.1:' + (claude.address() as AddressInfo).port,
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  await new Promise<void>((done, fail) => {
    let out = '';
    server.stdout!.on('data', (d) => {
      out += String(d);
      setup = /Setup code: (\w+)/.exec(out)?.[1] ?? '';
      if (setup && out.includes('No Claude key')) done();
    });
    server.on('exit', () => fail(new Error('the server stopped')));
  });
  admin = await Player.join('Ada', setup);
  const link = async (role: string, k = false) => (await admin.api('admin/invite', { role, kid: k, uses: 1 })).v.code as string;
  user = await Player.join('Uwe', await link('user'));
  kid = await Player.join('Kim', await link('admin', true));
}, 60_000);
afterAll(() => {
  for (const p of [admin, user, kid]) p?.ws?.terminate();
  server.kill();
  claude.close();
  rmSync(data, { recursive: true, force: true });
});

describe('accounts', () => {
  test('the setup code works once, and so does an invite', async () => {
    await expect(Player.join('Eve', setup)).rejects.toThrow('not valid');
  });
  test('nobody gets in without a session', async () => {
    const p = new Player();
    expect((await p.api('games/longship/code')).status).toBe(401);
    expect((await p.api('login', { name: 'Ada', password: 'wrong one' })).status).toBe(403);
  });
  test('other sites can not post', async () => {
    expect((await admin.api('look', { look: {} }, 'https://evil.example')).status).toBe(403);
  });
  test('outfits are put aside, replaced and removed, and belong to one person', async () => {
    const mine = async () => (await user.api('session')).v.me.outfits as Me['outfits'];
    const look = { ...user.me.look, hat: 'crown' };
    expect((await user.api('outfit', { name: 'King', look })).status).toBe(200);
    expect((await user.api('outfit', { name: 'Odd', look: { hat: 'bomb', extra: 1 } })).status).toBe(200);
    expect((await mine()).map((o) => [o.name, o.look.hat])).toEqual([
      ['King', 'crown'],
      ['Odd', 'none'],
    ]);
    expect(Object.keys((await mine())[1]!.look)).not.toContain('extra');
    await user.api('outfit', { name: 'king', look: { ...look, hat: 'cap' } });
    await user.api('outfit', { name: 'Odd', look: null });
    expect((await mine()).map((o) => [o.name, o.look.hat])).toEqual([['king', 'cap']]);
    // What one wears stays as it is.
    expect((await user.api('session')).v.me.look).toEqual(user.me.look);
    expect((await admin.api('session')).v.me.outfits).toEqual([]);
    expect((await user.api('outfit', { name: ' ', look })).status).toBe(400);
    expect((await user.api('outfit', { name: 'x' })).status).toBe(400);
    for (let i = 0; i < 23; i++) await user.api('outfit', { name: 'n' + i, look });
    expect((await user.api('outfit', { name: 'one more', look })).status).toBe(400);
    expect((await kid.api('outfit', { name: 'Star', look })).status).toBe(200);
  });
  test('animals are kept, and a child does not type a name for them', async () => {
    const mine = async (p: Player) => (await p.api('session')).v.me.animals as Me['animals'];
    expect(await mine(user)).toEqual({ pet: null, horse: null });
    const look = { model: 'cat', color: '#112233', color2: 'red', color3: '#445566' };
    await user.api('animals', { animals: { pet: { name: 'Tofu', look }, horse: { name: '  Sir <b>Älfred</b> 123 of the long name', look } } });
    const { pet, horse } = await mine(user);
    expect(pet).toMatchObject({ name: 'Tofu', look: { model: 'cat', color: '#112233', color2: '#fff3e0' } });
    expect(horse).toMatchObject({ name: 'Sir bÄlfredb of', look: { model: 'horse', color3: '#445566' } });
    expect((await kid.api('animals', { animals: { pet: { name: 'Luna' } } })).status).toBe(200);
    expect((await mine(kid)).pet!.name).toBe('Luna');
    await kid.api('animals', { animals: { pet: { name: 'typed' } } });
    expect((await mine(kid)).pet!.name).toBe('Biscuit');
    // A husky of an older version is a dog, and one can keep it at home.
    await user.api('animals', { animals: { pet: { look: { model: 'husky' } } } });
    expect((await mine(user)).pet).toMatchObject({ follows: true, look: { model: 'dog', style: { ears: 'pointed', tail: 'curled', wears: 'harness' } } });
    await user.api('animals', { animals: { pet: { follows: false } } });
    expect((await mine(user)).pet!.follows).toBe(false);
    await user.api('animals', { animals: {} });
    expect(await mine(user)).toEqual({ pet: null, horse: null });
  });
  test('a talk that one does not see is not there', async () => {
    expect((await user.api('ai/nothing')).status).toBe(404);
    expect((await kid.api('ai/nothing')).status).toBe(403);
  });
  test('users are no admins', async () => {
    expect((await user.api('admin')).status).toBe(403);
    expect((await user.api('admin/role', { id: user.me.id, role: 'admin' })).status).toBe(403);
  });
});

describe('games', () => {
  const code = "defineGame({ name: 'Mine', about: 'x', realm: 'plaza', rating: 'everyone', duration: 5, use: [collect({ count: 4, area: 6 })] });";
  test('a fork is a draft with a history in git', { timeout: 30_000 }, async () => {
    const r = await user.api('games/longship/fork', { code, version: 1, note: 'smaller' });
    expect(r.v.id).toBe('mine');
    const g = (await user.wait('games', (m) => m.games.some((x) => x.id === 'mine'))).games.find((x) => x.id === 'mine')!;
    expect([g.status, g.from, g.version]).toEqual(['draft', ['longship/v1'], 1]);
    const saved = await user.api('games/mine/code', { code: code + '\n// two', base: 1, note: 'again' });
    expect(saved.v.version).toBe(2);
    expect((await user.api('games/mine/code', { code: code + '\n// late', base: 1 })).status).toBe(409);
    const tags = execFileSync('git', ['-C', join(data, 'games'), 'tag', '-l', 'mine/*'], { encoding: 'utf8' });
    expect(tags.trim().split(/\s+/)).toEqual(['mine/v1', 'mine/v2']);
  });
  test('broken code is not saved', async () => {
    const r = await user.api('new', { code: "defineGame({ name: 'Bad', about: 'x', realm: 'plaza', duration: 5, setup() { oops(); } });" });
    expect(r.v.id).toBe('');
    expect(r.v.report.ok).toBe(false);
  });
  test('a user can not change or publish what is not theirs', async () => {
    expect((await user.api('games/longship/code', { code, base: 1 })).status).toBe(403);
    expect((await user.api('games/mine/status', { status: 'published' })).status).toBe(403);
  });
});

describe('trouble', () => {
  test('strange messages and broken connections do no harm', async () => {
    const p = user.ws;
    for (const m of [
      'null',
      '5',
      '[]',
      '{"t":{"toString":1}}',
      '{"t":"chat","text":{"toString":1}}',
      '{"t":"match.join","id":{"toString":1}}',
      '{"t":"phrase","n":"length"}',
      '{',
    ])
      p.send(m);
    for (let i = 0; i < 8; i++) {
      const s = connect(PORT, '127.0.0.1');
      s.on('error', () => undefined);
      s.write('GET /ws HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n', () => s.resetAndDestroy());
    }
    await pause(200);
    user.send({ t: 'ping', n: 77 });
    await user.wait('pong', (m) => m.n === 77);
  });
  test('control characters in a note do not break the history', { timeout: 30_000 }, async () => {
    const code = "defineGame({ name: 'Odd Note', about: 'x', realm: 'plaza', rating: 'everyone', duration: 5, use: [collect({ count: 4, area: 6 })] });";
    const r = await user.api('new', {
      code,
      note: 'a' + String.fromCharCode(0) + 'b' + String.fromCharCode(30) + 'c' + String.fromCharCode(31) + 'd\nBuiltin: x',
    });
    expect([r.status, r.v.id]).toEqual([200, 'odd-note']);
    expect((await user.api('games/odd-note/code')).v.history[0].note).toBe('a b c d Builtin: x');
  });
  test('two who make a game of the same name at once get two games', { timeout: 40_000 }, async () => {
    const code = "defineGame({ name: 'Twins', about: 'x', realm: 'plaza', rating: 'everyone', duration: 5, use: [collect({ count: 4, area: 6 })] });";
    const r = await Promise.all([user.api('new', { code }), admin.api('new', { code: code + '\n// b' })]);
    expect(r.map((x) => x.v.id).sort()).toEqual(['twins', 'twins-2']);
  });
  test('nobody can flood the chat', { timeout: 30_000 }, async () => {
    for (let i = 0; i < 30; i++) user.send({ t: 'chat', text: 'spam ' + i });
    await user.wait('toast', (m) => m.text.startsWith('Slowly'));
    await pause(100);
    expect(admin.got.filter((m) => m.t === 'chat' && m.text.startsWith('spam')).length).toBeLessThanOrEqual(5);
    // For the tests after this one.
    await pause(5100);
  });
});

describe('children', () => {
  /** The lobby of Forkade has other doors each day, this one always has all of them. */
  const DOORS = `defineGame({ name: 'All Doors', about: 'x', realm: 'plaza', lobby: true, rating: 'everyone', players: { min: 1, max: 32, fill: 0 }, duration: 0, setup(game) { this.show(game); }, onData(game) { this.show(game); }, show(game) { game.clear('door'); game.games.forEach((g, i) => game.spawn({ model: 'sign', tag: 'door', pos: [(i % 8) * 2, 0, 5 + i / 4], label: g.title })); } });`;
  beforeAll(async () => {
    const { id } = (await admin.api('new', { code: DOORS })).v;
    await admin.api('games/' + id + '/status', { status: 'published', version: 1 });
    expect((await admin.api('admin/lobby', { id: 'main', game: id })).status).toBe(200);
  }, 30_000);
  afterAll(async () => {
    await admin.api('admin/lobby', { id: 'main', game: 'lobby' });
  });
  test('are users, whatever the invite said', () => {
    expect(kid.me).toMatchObject({ kid: true, role: 'user' });
  });
  test('see only published games for everyone', async () => {
    const list = await kid.games();
    expect(list.length).toBeGreaterThan(3);
    expect(list.every((g) => g.manifest?.rating === 'everyone' && g.status === 'published')).toBe(true);
    expect(list.some((g) => g.id === 'one-bullet')).toBe(false);
    // Nor on the doors of the lobby, which are others every day.
    const doors = (p: Player) => JSON.stringify(p.got.filter((m) => m.t === 's'));
    await admin.wait('s', (m) => JSON.stringify(m).includes('All games'));
    await kid.wait('s', (m) => JSON.stringify(m).includes('All games'));
    await pause(300);
    const today = (await admin.games()).filter((g) => !g.manifest?.arcade && doors(admin).includes('Play ' + g.title));
    const [mine, others] = [true, false].map((yes) => today.filter((g) => list.some((l) => l.id === g.id) === yes));
    expect(mine!.length).toBeGreaterThan(0);
    for (const g of mine!) expect(doors(kid)).toContain('Play ' + g.title);
    for (const g of others!) expect(doors(kid)).not.toContain(g.title);
    if (others!.length) expect(doors(kid)).toContain('Not for you yet');
  });
  test('get no code and no computer', async () => {
    for (const [path, o] of [
      ['games/longship/code'],
      ['new', { code: 'x'.repeat(20) }],
      ['playtest', { code: 'x'.repeat(20) }],
      ['ai', { prompt: 'a game' }],
      ['games/longship/fork', { code: 'x'.repeat(20) }],
    ] as [string, unknown?][])
      expect([path, (await kid.api(path, o)).status]).toEqual([path, 403]);
    expect((await kid.api('games/longship/like', {})).status).toBe(200);
  });
  test('neither send nor receive open chat, but phrases go around', async () => {
    kid.send({ t: 'chat', text: 'my address is' });
    user.send({ t: 'chat', text: 'open words' });
    kid.send({ t: 'phrase', n: 0 });
    expect((await admin.wait('chat', (m) => m.from === 'Uwe' && !m.text.startsWith('spam'))).text).toBe('open words');
    expect((await admin.wait('chat', (m) => m.from === 'Kim')).text).toBe('Hi!');
    await pause(100);
    expect(admin.got.some((m) => m.t === 'chat' && m.text.includes('address'))).toBe(false);
    expect(JSON.stringify(kid.got)).not.toContain('open words');
    kid.ws.terminate();
    await kid.connect();
    expect((await kid.wait('chats')).list.map((l) => l.text)).toEqual(['Hi!']);
  });
  test('can not get into a match that is not for them', async () => {
    user.send({ t: 'match.create', game: 'one-bullet', settings: {}, bots: 4 });
    const id = (await user.wait('matches', (m) => !!m.mine)).mine!;
    await pause(150);
    expect(JSON.stringify(kid.got)).not.toContain('One Bullet wants');
    expect(kid.got.some((m) => m.t === 'toast')).toBe(false);
    kid.send({ t: 'match.join', id });
    expect((await kid.wait('toast')).text).toBe('This match is over');
    kid.send({ t: 'match.create', game: 'one-bullet', settings: {}, bots: 4 });
    await kid.wait('toast', (m) => m.text === 'There is no such game');
    // A lobby as a game would show the doors of all the others.
    user.send({ t: 'match.create', game: 'lobby', settings: {}, bots: 0 });
    const inside = (await user.wait('matches', (m) => !!m.mine && m.mine !== id)).mine!;
    kid.fresh();
    kid.send({ t: 'match.join', id: inside });
    expect((await kid.wait('toast')).text).toBe('This match is over');
    user.send({ t: 'match.leave' });
  });
  test('get a new version only after an admin has published it', { timeout: 30_000 }, async () => {
    await admin.api('games/mine/status', { status: 'published', version: 2 });
    expect((await kid.wait('games', (m) => m.games.some((g) => g.id === 'mine'))).games.find((g) => g.id === 'mine')!.version).toBe(2);
    const { code } = (await user.api('games/mine/code')).v;
    kid.fresh();
    await user.api('games/mine/code', { code: code.replace(/name: '[^']*'/, "name: 'Rude Words'"), base: 2 });
    await user.wait('games', (m) => m.games.some((g) => g.id === 'mine' && g.version === 3));
    await pause(100);
    expect((await kid.games()).find((g) => g.id === 'mine')!.version).toBe(2);
    // Not on its door either, whatever the new version is called.
    await admin.wait('s', (m) => JSON.stringify(m).includes('Rude Words'));
    await pause(100);
    expect(JSON.stringify(kid.got)).not.toContain('Rude Words');
    // What the admin has seen was version 2.
    expect((await admin.api('games/mine/status', { status: 'published', version: 2 })).status).toBe(409);
    await admin.api('games/mine/status', { status: 'published', version: 3 });
    await kid.wait('games', (m) => m.games.some((g) => g.id === 'mine' && g.version === 3));
  });
});

describe('matches', () => {
  test('two people play, one leaves and comes back, and there is a result', { timeout: 40_000 }, async () => {
    kid.send({ t: 'match.create', game: 'mine', settings: {}, bots: 3 });
    const id = (await kid.wait('matches', (m) => !!m.mine)).mine!;
    user.send({ t: 'match.join', id });
    await kid.wait('matches', (m) => m.matches.some((x) => x.id === id && x.members.length === 2));
    kid.send({ t: 'match.start' });
    expect((await user.wait('scene', (m) => m.scene.match === id)).scene.title).toBe('Rude Words');
    await kid.wait('scene', (m) => m.scene.match === id);
    user.ws.terminate();
    await user.connect();
    await user.wait('scene', (m) => m.scene.match === id);
    const done = await kid.wait('matches', (m) => m.matches.some((x) => x.id === id && x.state === 'results'), 25_000);
    const r = done.matches.find((x) => x.id === id)!.results!;
    expect(r.error).toBeUndefined();
    expect(r.rows.map((x) => x.name)).toEqual(expect.arrayContaining(['Kim', 'Uwe']));
    expect(r.rows).toHaveLength(3);
  });
  test('people agree or disagree with what somebody proposes, and another game asks them again', { timeout: 20_000 }, async () => {
    for (const p of [admin, user, kid]) {
      p.send({ t: 'match.leave' });
      p.fresh();
    }
    admin.send({ t: 'match.create', game: 'longship', settings: {}, bots: 2 });
    const id = (await admin.wait('matches', (m) => !!m.mine)).mine!;
    const says = (yes: string[], no: string[], game = 'longship') =>
      admin.wait('matches', (m) => {
        const x = m.matches.find((o) => o.id === id);
        return x?.game === game && x.members.map((o) => o.name).join() === yes.join() && x.against.map((o) => o.name).join() === no.join();
      });
    await user.wait('matches', (m) => m.matches.some((x) => x.id === id));
    user.send({ t: 'match.no', id });
    kid.send({ t: 'match.join', id });
    await says(['Ada', 'Kim'], ['Uwe']);
    // One may think again, in both directions.
    user.send({ t: 'match.join', id });
    await says(['Ada', 'Kim', 'Uwe'], []);
    kid.send({ t: 'match.no', id });
    await says(['Ada', 'Uwe'], ['Kim']);
    await kid.wait('matches', (m) => !m.mine && m.matches.some((x) => x.against.some((o) => o.name === 'Kim')));
    admin.send({ t: 'match.game', game: 'high-noon' });
    await says(['Ada', 'Uwe'], [], 'high-noon');
    for (const p of [admin, user]) p.send({ t: 'match.leave' });
    await admin.wait('matches', (m) => !m.matches.some((x) => x.id === id));
  });
  test('who becomes a child leaves the wrong match', async () => {
    user.send({ t: 'match.create', game: 'one-bullet', settings: {}, bots: 4 });
    await user.wait('matches', (m) => m.matches.some((x) => x.game === 'one-bullet' && x.id === m.mine));
    const closed = new Promise<number>((r) => user.ws.on('close', r));
    await admin.api('admin/role', { id: user.me.id, role: 'user', kid: true });
    expect(await closed).toBe(4004);
    await admin.wait('matches', (m) => m === admin.got.findLast((x) => x.t === 'matches') && !m.matches.some((x) => x.game === 'one-bullet'));
  });
});

describe('settings that count at once', () => {
  const ai = { role: 'dev', budget: 3, model: 'claude-sonnet-5-6', effort: 'high' };
  test('model, effort and budget', async () => {
    expect((await user.api('admin/ai', ai)).status).toBe(403);
    expect((await admin.api('admin/ai', ai)).status).toBe(200);
    expect((await admin.api('admin')).v.ai).toMatchObject(ai);
    for (const bad of [{ model: 'gpt' }, { model: 'constructor' }, { effort: 'huge' }, { budget: -1 }, { budget: null }, { role: 'king' }])
      expect((await admin.api('admin/ai', { ...ai, ...bad })).status, JSON.stringify(bad)).toBe(400);
  });
  test('the Claude key is tried, counts at once, and is never shown', async () => {
    const ready = (p: Player, on: boolean) => p.wait('hello', (m) => m === p.got.findLast((x) => x.t === 'hello') && m.ai === on);
    expect((await user.api('admin/key', { key: GOOD })).status).toBe(403);
    for (const bad of ['nonsense', 'sk-ant-not-the-right-one']) {
      const r = await admin.api('admin/key', { key: bad });
      expect(r.status).toBe(400);
      expect(r.v.error).not.toContain(bad);
    }
    expect((await admin.api('admin')).v.ai).toMatchObject({ ready: false, source: null });
    expect((await admin.api('admin/key', { key: ' ' + GOOD + ' ' })).status).toBe(200);
    await ready(admin, true);
    expect((await kid.wait('hello', (m) => m === kid.got.findLast((x) => x.t === 'hello'))).ai).toBe(false);
    const all = (await admin.api('admin')).v;
    expect(all.ai).toMatchObject({ ready: true, source: 'game' });
    expect(JSON.stringify(all) + JSON.stringify(admin.got)).not.toContain(GOOD);
    // A wrong one doesn't replace it.
    expect((await admin.api('admin/key', { key: 'sk-ant-not-the-right-one' })).status).toBe(400);
    expect((await admin.api('admin')).v.ai.source).toBe('game');
    expect((await admin.api('admin/key', { key: '' })).status).toBe(200);
    await ready(admin, false);
    expect((await admin.api('admin')).v.ai).toMatchObject({ ready: false, source: null });
  });
  test('a proxy can only be trusted when there is one', async () => {
    const r = await admin.api('admin/proxy', { on: true });
    expect(r.status).toBe(409);
    expect((await admin.api('admin')).v.proxy).toBe(false);
    const send = (on: boolean, headers: Record<string, string>) =>
      fetch(BASE + '/api/admin/proxy', {
        method: 'POST',
        headers: { cookie: admin.cookie, 'content-type': 'application/json', ...headers },
        body: JSON.stringify({ on }),
      }).then((x) => x.status);
    const through = { origin: 'https://play.test', 'x-forwarded-for': '10.0.0.9', 'x-forwarded-host': 'play.test', 'x-forwarded-proto': 'https' };
    // From the machine itself, with the header of a proxy.
    expect(await send(true, { origin: BASE, 'x-forwarded-for': '10.0.0.9' })).toBe(200);
    expect(await send(true, through)).toBe(200);
    // Turning it off from outside would lock the admin out.
    expect(await send(false, through)).toBe(409);
    expect(await send(false, { origin: BASE })).toBe(200);
  });
  test('an admin sees what the computer does, and says how many games may run', { timeout: 40_000 }, async () => {
    expect((await user.api('admin/resources')).status).toBe(403);
    expect((await user.api('admin/limits', { games: 9, mb: 500, cpu: 100 })).status).toBe(403);
    const { limits, computer, running, advised } = (await admin.api('admin/resources')).v;
    expect(limits).toEqual({ games: advised, mb: 500, cpu: 100 });
    expect(computer.memory.used).toBeGreaterThan(100);
    expect(running[0]).toMatchObject({ lobby: true, people: expect.any(Number) });
    for (const bad of [{ games: 0 }, { games: '' }, { mb: 10 }, { cpu: 'x' }, { cpu: null }])
      expect((await admin.api('admin/limits', { ...limits, ...bad })).status, JSON.stringify(bad)).toBe(400);
    expect((await admin.api('admin/limits', { ...limits, games: 1 })).status).toBe(200);
    await user.connect();
    for (const p of [admin, user]) {
      p.fresh();
      p.send({ t: 'match.create', game: 'high-noon', settings: {}, bots: 2 });
      p.send({ t: 'match.start' });
      if (p === admin) await p.wait('scene', (m) => m.scene.game === 'High Noon');
    }
    await user.wait('toast', (m) => m.text.startsWith('Every table is taken'));
    await vi.waitFor(async () => {
      const all = (await admin.api('admin/resources')).v.running;
      expect(all.find((r: { lobby: boolean }) => !r.lobby)).toMatchObject({ title: 'High Noon', people: 1, usage: { step: expect.any(Number) } });
    }, 8000);
    admin.send({ t: 'match.leave' });
    await pause(300);
    user.send({ t: 'match.start' });
    await user.wait('scene', (m) => m.scene.game === 'High Noon');
    user.send({ t: 'match.leave' });
    expect((await admin.api('admin/limits', limits)).status).toBe(200);
  });
  test('only a plain https address for the games', async () => {
    expect((await admin.api('admin/sync', { url: 'file:///etc' })).status).toBe(400);
    expect((await user.api('admin/sync', {})).status).toBe(403);
    expect((await admin.api('admin/sync', { url: '' })).status).toBe(200);
  });
  test('an admin chooses the lobby, and only in a version that was published', { timeout: 60_000 }, async () => {
    const place = (word: string, more = "lobby: true, rating: 'everyone',") =>
      `defineGame({ name: 'Den', about: 'x', realm: 'plaza', ${more} players: { min: 1, max: 32, fill: 0 }, duration: 0, setup(game) { game.spawn({ model: 'sign', pos: [0, 0, 3], label: '${word}' }); this.show(game); }, onData(game) { this.show(game); }, show(game) { game.hud({ lines: game.games.map((g) => 'Try ' + g.title).filter((l) => /Last Circle|Not for you/.test(l)) }); } });`;
    const sees = (p: Player, text: string) => p.wait('s', (m) => JSON.stringify(m).includes(text), 15_000);
    const { id } = (await admin.api('new', { code: place('first words') })).v;
    const lobby = (p: Player, to = id) => p.api('admin/lobby', { id: 'main', game: to });
    const publish = (version: number) => admin.api('games/' + id + '/status', { status: 'published', version });
    expect((await lobby(admin)).status).toBe(400);
    await publish(1);
    expect((await lobby(user)).status).toBe(403);
    expect((await lobby(admin, 'last-circle')).status).toBe(400);
    for (const p of [admin, kid]) p.fresh();
    expect((await lobby(admin)).status).toBe(200);
    await sees(admin, 'first words');
    await sees(admin, 'Try Last Circle');
    // A child reads no names of games that are not for it, wherever the script puts them.
    await sees(kid, 'first words');
    await sees(kid, 'Not for you yet');
    expect(JSON.stringify(kid.got)).not.toContain('Last Circle');
    // It is no game to play, and has no door.
    expect((await admin.games()).find((g) => g.id === id)!.manifest!.lobby).toBe(true);
    expect((await kid.games()).some((g) => g.id === id)).toBe(false);
    // A new version waits for the admin.
    admin.fresh();
    expect((await admin.api('games/' + id + '/code', { code: place('second words'), note: '', base: 1 })).v.version).toBe(2);
    await pause(600);
    expect(JSON.stringify(admin.got)).not.toContain('second words');
    await publish(2);
    await sees(admin, 'second words');
    // One that crashes gives its place to the lobby that comes with Forkade.
    admin.fresh();
    const loops = place('third words').replace('setup(game) {', 'tick(game) { if (game.players.some((p) => !p.isBot)) for (;;); }, setup(game) {');
    await admin.api('games/' + id + '/code', { code: loops, note: '', base: 2 });
    await publish(3);
    await sees(admin, 'Balloon ride');
    expect((await lobby(admin, 'lobby')).status).toBe(200);
  });
  test('there are several lobbies, and an admin says who may go where', { timeout: 60_000 }, async () => {
    const olaf = await Player.join('Olaf', (await admin.api('admin/invite', { role: 'user', uses: 1 })).v.code);
    const make = async (name: string) => (await admin.api('admin/lobby', { name })).v.id as string;
    expect((await olaf.api('admin/lobby', { name: 'Mine' })).status).toBe(403);
    const kids = await make('Kids');
    expect((await admin.api('admin/lobby', { name: 'kids' })).status).toBe(409);
    const where = async (p: Player) => (await p.wait('lobbies')).now;
    const names = async (p: Player) => (await p.wait('lobbies')).list.map((l) => l.name);
    expect(await names(olaf)).toEqual(['Forkade']);
    expect(await names(admin)).toEqual(['Forkade', 'Kids']);
    const assign = (p: Player, lobbies: string[]) => admin.api('admin/lobbies', { id: p.me.id, lobbies });
    expect((await olaf.api('admin/lobbies', { id: olaf.me.id, lobbies: [kids] })).status).toBe(403);

    // The child is moved at once, and its lobby runs.
    for (const p of [admin, olaf, kid]) p.fresh();
    await assign(kid, [kids]);
    await kid.wait('lobbies', (m) => m.now === kids);
    await kid.wait('scene', () => true, 15_000);
    await kid.wait('s', () => true, 15_000);
    // Who may not go there doesn't see it, nor what is said and played there.
    await olaf.wait('online', (m) => !m.users.some((o) => o.name === 'Kim'));
    await admin.wait('online', (m) => m.users.some((o) => o.name === 'Kim' && o.lobby === kids));
    for (const p of [admin, olaf, kid]) p.fresh();
    olaf.send({ t: 'lobby', id: kids });
    await olaf.wait('toast', (m) => m.text.includes('not open'));
    kid.send({ t: 'phrase', n: 3 });
    kid.send({ t: 'match.create', game: 'longship', settings: {}, bots: 2 });
    const match = (await kid.wait('matches', (m) => m.mine !== null)).mine!;
    await pause(200);
    for (const p of [admin, olaf]) {
      expect(p.got.some((m) => m.t === 'chat')).toBe(false);
      expect(p.got.some((m) => m.t === 'matches' && m.matches.some((x) => x.id === match))).toBe(false);
    }
    olaf.send({ t: 'match.join', id: match });
    await olaf.wait('toast', (m) => m.text.includes('over'));

    // The admin goes there, and is there with everything that was said.
    admin.send({ t: 'lobby', id: kids });
    await admin.wait('lobbies', (m) => m.now === kids);
    expect((await admin.wait('chats')).list.map((l) => l.from)).toEqual(['Kim']);
    await admin.wait('matches', (m) => m.matches.some((x) => x.id === match));
    admin.send({ t: 'match.join', id: match });
    await admin.wait('matches', (m) => m.mine === match);
    // Going away leaves the match, and the next time one is where one was.
    admin.send({ t: 'lobby', id: 'main' });
    await admin.wait('matches', (m) => m.mine === null && !m.matches.some((x) => x.id === match));
    kid.ws.close();
    await pause(100);
    await kid.connect();
    expect(await where(kid)).toBe(kids);
    kid.send({ t: 'match.leave' });

    // An invite can lead there.
    const { code } = (await admin.api('admin/invite', { role: 'user', uses: 1, lobby: kids })).v;
    const guest = await Player.join('Gina', code);
    expect(await where(guest)).toBe(kids);
    expect(await names(guest)).toEqual(['Kids']);

    // A machine shows the best of the people one can meet there, not of a child in another lobby.
    const row = (p: Player, score: number) => ({ id: 1, name: p.me.name, score, user: p.me.id });
    const db = new DatabaseSync(join(data, 'forkade.db'), { timeout: 5000 });
    db.prepare('INSERT INTO results (game, version, at, rows, secs) VALUES (?, 1, 1, ?, 30)').run('long-worm', JSON.stringify([row(olaf, 40), row(kid, 90)]));
    db.close();
    const seen = async (p: Player) => JSON.stringify((await p.api('records/long-worm')).v.best);
    expect(await seen(olaf)).toContain('Olaf');
    expect(await seen(olaf)).not.toContain('Kim');
    expect(await seen(kid)).toContain('Kim');
    expect(await seen(kid)).not.toContain('Olaf');

    // Nobody is thrown together with others only because a lobby is gone.
    expect((await admin.api('admin/unlobby', { id: kids })).status).toBe(409);
    expect((await admin.api('admin/unlobby', { id: 'main' })).status).toBe(400);
    await assign(guest, []);
    await guest.wait('lobbies', (m) => m.now === 'main');
    // Who was away when their lobby was closed to them doesn't come back into its match.
    await assign(olaf, ['main', kids]);
    olaf.send({ t: 'lobby', id: kids });
    await olaf.wait('lobbies', (m) => m.now === kids);
    olaf.send({ t: 'match.create', game: 'longship', settings: {}, bots: 2 });
    await olaf.wait('matches', (m) => m.mine !== null);
    olaf.ws.terminate();
    await pause(100);
    await assign(olaf, ['main']);
    await olaf.connect();
    expect(await where(olaf)).toBe('main');
    expect((await olaf.wait('matches')).mine).toBe(null);
    await assign(kid, ['main', kids, 'nowhere']);
    expect(await names(kid)).toContain('Forkade');
    expect((await admin.api('admin/unlobby', { id: kids })).status).toBe(200);
    await kid.wait('lobbies', (m) => m.now === 'main' && m.list.length === 1);
    expect((await admin.api('admin/invite', { role: 'user', uses: 1, lobby: kids })).status).toBe(404);
    for (const p of [guest, olaf]) p.ws.terminate();
  });
  test('games say how long they take', async () => {
    const until = Date.now() + 50_000;
    // These don't say it themselves, so the server plays them with bots, one after the other.
    const open = readdirSync('games').filter(
      (f) => f.endsWith('.ts') && f !== 'forkade.d.ts' && !/\n  (duration: [1-9]|lobby: true)/.test(readFileSync('games/' + f, 'utf8')),
    );
    let g: GameInfo | undefined;
    while (!g && Date.now() < until) {
      await pause(300);
      g = (await admin.games()).find((x) => open.includes(x.id + '.ts') && (x.secs ?? 0) > 20);
    }
    expect(g).toBeDefined();
  }, 60_000);
});

// The last one: afterwards this address has to wait.
describe('accounts', () => {
  test('a password can be changed, and an admin helps who has forgotten it', async () => {
    const { code } = (await admin.api('admin/invite', { role: 'user', uses: 1 })).v;
    const p = await Player.join('Forgetful', code);
    const other = new Player();
    const sign = (password: string) => other.api('login', { name: 'Forgetful', password });
    expect((await sign('only for this test')).status).toBe(200);
    expect((await p.api('password', { old: 'wrong one', password: 'a second one' })).status).toBe(403);
    expect((await p.api('password', { old: 'only for this test', password: 'short' })).status).toBe(400);
    expect((await p.api('password', { old: 'only for this test', password: 'a second one' })).status).toBe(200);
    // This one goes on, every other session is over.
    expect((await p.api('session')).v.me.name).toBe('Forgetful');
    expect((await other.api('session')).v.me).toBeNull();
    expect((await sign('only for this test')).status).toBe(403);
    expect((await sign('a second one')).status).toBe(200);

    expect((await user.api('admin/reset', { id: p.me.id })).status).toBe(403);
    const first = (await admin.api('admin/reset', { id: p.me.id })).v.code as string;
    const second = (await admin.api('admin/reset', { id: p.me.id })).v.code as string;
    const fresh = new Player();
    expect((await fresh.api('reset', { code: first, password: 'a third one' })).status).toBe(403);
    expect((await fresh.api('reset/name', { code: first })).status).toBe(403);
    expect((await fresh.api('reset/name', { code: second })).v).toEqual({ name: 'Forgetful' });
    expect((await fresh.api('reset', { code: second, password: 'tiny' })).status).toBe(400);
    expect((await fresh.api('reset', { code: second, password: 'a third one' })).status).toBe(200);
    expect((await fresh.api('session')).v.me.name).toBe('Forgetful');
    expect((await other.api('session')).v.me).toBeNull();
    expect((await fresh.api('reset', { code: second, password: 'a fourth one' })).status).toBe(403);
    expect((await sign('a third one')).status).toBe(200);
  });
});

test('an admin can block somebody, but not the only one who could undo it', async () => {
  const p = await Player.join('Gone', (await admin.api('admin/invite', { role: 'dev', uses: 1 })).v.code);
  expect((await user.api('admin/block', { id: p.me.id, on: true })).status).toBe(403);
  expect((await admin.api('admin/block', { id: admin.me.id, on: true })).status).toBe(400);
  const closed = new Promise((r) => p.ws.on('close', r));
  expect((await admin.api('admin/block', { id: p.me.id, on: true })).status).toBe(200);
  expect(await closed).toBe(4003);
  expect((await p.api('session')).v.me).toBeNull();
  expect((await p.api('login', { name: 'Gone', password: 'only for this test' })).v.error).toContain('blocked');
  await admin.api('admin/block', { id: p.me.id, on: false });
  expect((await p.api('login', { name: 'Gone', password: 'only for this test' })).status).toBe(200);
  await p.api('logout', {});
  expect((await p.api('session')).v.me).toBeNull();
});

test('an invite can be taken back', async () => {
  const { code } = (await admin.api('admin/invite', { role: 'user', uses: 3 })).v;
  expect((await admin.api('admin/uninvite', { code })).v.ok).toBe(true);
  await expect(Player.join('Nobody', code)).rejects.toThrow('not valid');
});

describe('spectators', () => {
  class Guest {
    ws = new WebSocket(BASE.replace('http', 'ws') + '/watch', { headers: { origin: BASE } });
    text = '';
    got: ServerMsg[] = [];
    closed = 0;
    constructor(code: string) {
      this.ws.on('open', () => this.ws.send(JSON.stringify({ t: 'watch', code })));
      this.ws.on('message', (d) => {
        this.text += String(d);
        this.got.push(JSON.parse(String(d)) as ServerMsg);
      });
      this.ws.on('close', (c) => (this.closed = c));
    }
    async until(fits: (g: Guest) => boolean, ms = 15_000) {
      for (const end = Date.now() + ms; !fits(this); await pause(20)) if (Date.now() > end) throw new Error('the spectator waits in vain');
    }
    at = () => this.got.findLast((m) => m.t === 'watch')?.now;
  }
  const scenes = (g: Guest) => g.got.filter((m) => m.t === 'scene').length;

  test('watch a lobby and its games with a link, and learn no name', { timeout: 60_000 }, async () => {
    for (const p of [admin, user, kid]) if (p.ws.readyState !== 1) await p.connect();
    // Only grown-ups make a link, and a child does not get it.
    kid.fresh();
    kid.send({ t: 'watch.link', on: true });
    await kid.wait('toast', (m) => m.text.includes('grown-up'));
    admin.fresh();
    admin.send({ t: 'watch.link', on: true });
    const { code } = await admin.wait('watched', (m) => m.on);
    expect(code!.length).toBeGreaterThan(30);
    const forKid = await kid.wait('watched', (m) => m.on);
    expect(forKid.code).toBe(null);
    expect(forKid.nick).toMatch(/\w/);

    const wrong = new Guest('x'.repeat(32));
    await wrong.until((g) => g.closed > 0);
    expect([wrong.closed, wrong.got]).toEqual([4010, []]);

    const g = new Guest(code!);
    await g.until((x) => scenes(x) === 1 && x.text.includes('"a":{'));
    await user.wait('watched', (m) => m.count === 1);
    expect(g.at()).toBe(null);

    // They come along into a game, and back.
    admin.send({ t: 'match.create', game: 'thin-ice', settings: {}, bots: 4 });
    const mine = (await admin.wait('matches', (m) => !!m.mine)).mine!;
    user.send({ t: 'match.join', id: mine });
    await admin.wait('matches', (m) => m.matches.find((x) => x.id === mine)?.members.length === 2);
    admin.send({ t: 'chat', text: 'the secret plan' });
    admin.send({ t: 'match.start' });
    await g.until((x) => x.at() === mine && scenes(x) === 2 && x.text.includes('"scores":[{'));
    expect(g.got.findLast((m) => m.t === 'scene')!.scene.you).toBe(null);

    // Nothing that they send does anything.
    for (const m of [
      { t: 'chat', text: 'hello from outside' },
      { t: 'match.join', id: mine },
      { t: 'emote', n: 'wave' },
      { t: 'watch.link', on: false },
      null,
      7,
    ])
      g.ws.send(JSON.stringify(m));
    // The lobby, although there is a game.
    g.ws.send(JSON.stringify({ t: 'see', id: null }));
    await g.until((x) => x.at() === null && scenes(x) === 3);
    expect(admin.got.some((m) => m.t === 'chat' && m.text.includes('outside'))).toBe(false);
    expect((await admin.wait('online')).users.some((u) => u.id.includes('watch'))).toBe(false);
    expect((await admin.wait('online')).users.every((u) => /\w/.test(u.name))).toBe(true);
    expect((await admin.wait('matches', (m) => !!m.mine)).matches.find((x) => x.id === mine)!.members.length).toBe(2);
    g.ws.send(JSON.stringify({ t: 'see', id: mine }));
    await g.until((x) => x.at() === mine && scenes(x) === 4);
    for (const p of [admin, user]) p.send({ t: 'match.leave' });
    await g.until((x) => x.at() === null && scenes(x) === 5);

    for (const word of ['Ada', 'Uwe', 'Kim', 'secret plan', admin.me.id, user.me.id, kid.me.id]) expect(g.text).not.toMatch(new RegExp('\\b' + word + '\\b'));
    for (const t of ['me', 'hello', 'games', 'online', 'matches', 'chat', 'chats', 'ai', 'lobbies']) expect(g.got.some((m) => m.t === t)).toBe(false);

    // The end of the link is the end for everybody who has it.
    admin.send({ t: 'watch.link', on: false });
    await g.until((x) => x.closed === 4010);
    const late = new Guest(code!);
    await late.until((x) => x.closed === 4010);
    await kid.wait('watched', (m) => !m.on && m.count === 0);
  });

  test('an admin makes a link without a game night, also for a week', async () => {
    expect((await user.api('admin/watch', { id: 'main', on: true })).status).toBe(403);
    expect((await admin.api('admin/watch', { id: 'nowhere', on: true })).status).toBe(404);
    const link = async () => (await admin.api('admin')).v.lobbies[0].watch as { code: string; until: number } | null;
    await admin.api('admin/watch', { id: 'main', on: true, week: true });
    const l = await link();
    expect(l!.until - Date.now()).toBeGreaterThan(6 * 86_400_000);
    const g = new Guest(l!.code);
    await g.until((x) => scenes(x) === 1);
    await admin.api('admin/watch', { id: 'main', on: false });
    await g.until((x) => x.closed === 4010);
    expect(await link()).toBe(null);
  });

  test('a workshop runs code that is not saved, and only its owner knows of it', { timeout: 60_000 }, async () => {
    for (const p of [admin, user, kid]) if (p.ws.readyState !== 1) await p.connect();
    const code = "defineGame({ name: 'Secret Ducks', about: 'x', realm: 'plaza', tick(game) { game.state.n = 1; } });";
    expect((await kid.api('try', { code })).status).toBe(403);
    expect((await kid.api('try/text', { code })).status).toBe(403);
    expect((await admin.api('try', { code: code.replace('tick(', 'tick((') })).v).toMatchObject({ line: 1 });
    for (const p of [admin, user, kid]) p.fresh();
    expect((await admin.api('try', { code })).v).toEqual({ ok: true });
    await admin.wait('matches', (m) => !!m.matches.find((x) => x.id === m.mine)?.trial);
    await admin.wait('lab', (m) => m.news.k === 'now' && m.news.state.some(([k]) => k === 'n'));
    // Other code, in the middle of it.
    expect((await admin.api('try', { code: code.replace('n = 1', 'n = 7') })).v).toEqual({ ok: true });
    await admin.wait('lab', (m) => m.news.k === 'now' && m.news.state.some(([, v]) => v === '7'));
    // An order from somebody who has no workshop does nothing.
    user.send({ t: 'lab', order: { do: 'go', frame: 0 } });
    await user.wait('online', (m) => m.users.some((u) => u.where === 'In the workshop'));
    admin.send({ t: 'match.leave' });
    await admin.wait('matches', (m) => !m.mine);
    for (const p of [user, kid]) expect(JSON.stringify(p.got)).not.toContain('Secret Ducks');
    expect(user.got.some((m) => m.t === 'lab')).toBe(false);
  });

  test('mistakes are kept for an admin, and for who may change the game', async () => {
    expect((await admin.api('admin/log')).v.lines).toBeInstanceOf(Array);
    expect((await user.api('admin/log')).status).toBe(403);
    expect((await admin.api('games/timber/log')).v.lines).toEqual([]);
    expect((await user.api('games/timber/log')).status).toBe(403);
    expect((await kid.api('games/timber/log')).status).toBe(403);
  });

  test('a player can only watch for a while, and play again', { timeout: 60_000 }, async () => {
    for (const p of [admin, user]) p.fresh();
    admin.send({ t: 'match.create', game: 'thin-ice', settings: {}, bots: 4 });
    const id = (await admin.wait('matches', (m) => !!m.mine)).mine!;
    admin.send({ t: 'match.start' });
    await admin.wait('scene', (m) => m.scene.match === id);
    user.send({ t: 'see', id });
    const scene = await user.wait('scene', (m) => m.scene.match === id);
    expect(scene.scene.you).toBe(null);
    expect((await user.wait('watch', (m) => m.now === id)).games).toEqual([{ id, title: 'Thin Ice' }]);
    expect((await admin.wait('online', (m) => m.users.some((u) => u.where === 'Watching'))).users.find((u) => u.where === 'Watching')!.id).toBe(user.me.id);
    // They hold no place in the match, and with the end of it they are back in the lobby.
    expect((await admin.wait('matches', (m) => !!m.mine)).matches.find((m) => m.id === id)!.members.length).toBe(1);
    user.fresh();
    user.send({ t: 'match.join', id });
    await user.wait('play');
    expect((await user.wait('scene', (m) => m.scene.match === id)).scene.you).not.toBe(null);
    user.fresh();
    user.send({ t: 'see', id: null });
    expect((await user.wait('scene', (m) => !m.scene.match)).scene.you).toBe(null);
    await admin.wait('matches', (m) => m.matches.find((x) => x.id === id)?.members.length === 1);
    // They still only watch after a lost connection, and also when the server has not noticed yet that the old one is gone.
    for (const lost of [true, false]) {
      admin.fresh();
      if (lost) {
        user.ws.terminate();
        await admin.wait('online', (m) => !m.users.some((u) => u.id === user.me.id));
      }
      user.fresh();
      await user.connect();
      expect((await user.wait('scene', (m) => !m.scene.match)).scene.you).toBe(null);
      await user.wait('watch');
    }
    user.fresh();
    user.send({ t: 'play' });
    expect((await user.wait('scene', (m) => !m.scene.match)).scene.you).not.toBe(null);
    admin.send({ t: 'match.leave' });
    await admin.wait('matches', (m) => !m.mine);
  });
});

test('who comes when all places are taken hears that they only watch', { timeout: 60_000 }, async () => {
  for (const p of [admin, user]) p.fresh();
  admin.send({ t: 'match.create', game: 'high-tide', settings: {}, bots: 0 });
  const id = (await admin.wait('matches', (m) => !!m.mine)).mine!;
  admin.send({ t: 'match.start' });
  await admin.wait('scene', (m) => m.scene.match === id);
  user.send({ t: 'match.join', id });
  expect((await user.wait('toast', (m) => m.text.includes('You watch now'))).t).toBe('toast');
  expect((await user.wait('scene', (m) => m.scene.match === id)).scene.you).toBe(null);
  for (const p of [user, admin]) p.send({ t: 'match.leave' });
  await admin.wait('matches', (m) => !m.mine);
});

describe('teams', () => {
  beforeAll(async () => {
    await admin.api('admin/role', { id: user.me.id, role: 'user', kid: false });
    await pause(200);
    await user.connect();
  });
  const party = async (p: Player, f: (m: MatchInfo) => boolean) => {
    const m = await p.wait('matches', (x) => x.matches.some((y) => y.id === x.mine && f(y)));
    return m.matches.find((y) => y.id === m.mine)!;
  };
  test('people choose, the host and above them an admin overrule, and bots even it out', { timeout: 40_000 }, async () => {
    const { code } = (await admin.api('admin/invite', { role: 'user', uses: 1 })).v;
    const guest = await Player.join('Guest', code);
    user.got = [];
    user.send({ t: 'match.create', game: 'one-bullet', settings: {}, bots: 0 });
    const { id, teams } = await party(user, (m) => m.game === 'one-bullet');
    expect(teams.length).toBe(2);
    guest.send({ t: 'match.join', id });
    admin.send({ t: 'match.join', id });
    await party(user, (m) => m.members.length === 3);
    const is = (who: Player, team: number | null, fixed: number) =>
      party(user, (m) => m.members.some((x) => x.id === who.me.id && x.team === team && x.fixed === fixed));

    guest.send({ t: 'match.team', id: guest.me.id, team: 1 });
    await is(guest, 1, 0);
    user.send({ t: 'match.team', id: guest.me.id, team: 0 });
    await is(guest, 0, 1);
    guest.got = [];
    guest.send({ t: 'match.team', id: guest.me.id, team: 1 });
    expect((await guest.wait('toast')).text).toContain('The host');
    admin.send({ t: 'match.team', id: guest.me.id, team: 1 });
    await is(guest, 1, 2);
    user.got = [];
    user.send({ t: 'match.team', id: guest.me.id, team: 0 });
    expect((await user.wait('toast')).text).toContain('An admin');
    // An admin who was moved has the last word about that too.
    user.send({ t: 'match.team', id: admin.me.id, team: 0 });
    await is(admin, 0, 1);
    admin.send({ t: 'match.team', id: admin.me.id, team: 1 });
    await is(admin, 1, 2);
    admin.send({ t: 'match.team', id: admin.me.id, team: null });
    await is(admin, null, 0);

    // Nobody moves other people without being the host, nor to a team that isn't there.
    guest.send({ t: 'match.team', id: user.me.id, team: 1 });
    admin.send({ t: 'match.team', id: admin.me.id, team: 7 });

    // All three on one side: three bots come for the other.
    user.send({ t: 'match.team', id: user.me.id, team: 1 });
    admin.send({ t: 'match.team', id: admin.me.id, team: 1 });
    await is(admin, 1, 0);
    user.got = [];
    user.send({ t: 'match.start' });
    const top = await user.wait('s', (m) => !!m.top?.scores?.length, 20_000);
    const rows = top.top!.scores!;
    expect(rows.filter((r) => r.pid).map((r) => r.team)).toEqual([1, 1, 1]);
    expect(rows.filter((r) => !r.pid).map((r) => r.team)).toEqual([0, 0, 0]);
    for (const p of [guest, admin, user]) p.send({ t: 'match.leave' });
    await user.wait('matches', (m) => m.mine === null);
  });

  test('the same people go on with another game', { timeout: 40_000 }, async () => {
    user.got = [];
    user.send({ t: 'match.create', game: 'one-bullet', settings: {}, bots: 0 });
    const { id } = await party(user, (m) => m.game === 'one-bullet');
    kid.got = [];
    kid.send({ t: 'match.join', id });
    await kid.wait('toast');
    admin.send({ t: 'match.join', id });
    await party(user, (m) => m.members.length === 2);
    user.send({ t: 'match.team', id: user.me.id, team: 1 });
    admin.send({ t: 'match.game', game: 'thin-ice' });
    user.send({ t: 'match.game', game: 'high-tide' });
    const m = await party(user, (x) => x.game === 'high-tide');
    expect([m.id, m.state, m.teams.length, m.members.length]).toEqual([id, 'gathering', 0, 2]);
    expect(m.members.every((x) => x.team === null)).toBe(true);
    for (const p of [admin, user]) p.send({ t: 'match.leave' });
  });

  test('the host says whether a game is played in teams, when it can be both', { timeout: 40_000 }, async () => {
    for (const p of [user, admin]) p.fresh();
    user.send({ t: 'match.create', game: 'thin-ice', settings: {}, bots: 0 });
    const m = await party(user, (x) => x.game === 'thin-ice');
    expect([m.teams, m.settings.sides]).toEqual([[], 'Everybody for themselves']);
    user.send({ t: 'match.set', settings: { ...m.settings, sides: 'In teams' } });
    expect((await party(user, (x) => x.teams.length > 0)).teams.map((t) => t.name)).toEqual(['Red', 'Blue']);
    user.send({ t: 'match.team', id: user.me.id, team: 1 });
    await party(user, (x) => x.members[0]!.team === 1);
    user.fresh();
    user.send({ t: 'match.set', settings: { ...m.settings, sides: 'whatever' } });
    const back = await party(user, (x) => !x.teams.length);
    expect(back.members[0]!.team).toBe(null);
    user.send({ t: 'match.leave' });
    await user.wait('matches', (x) => x.mine === null);
  });

  test('a game night with the same teams: they are made before it begins, and stay', { timeout: 40_000 }, async () => {
    await user.connect();
    const list = await user.games();
    for (const p of [user, admin]) p.fresh();
    user.send({ t: 'match.night', of: 3, teams: 'same' });
    const first = await party(user, (m) => m.night?.teams === 'same');
    expect([first.teams.map((t) => t.name), first.night!.sides.map((s) => s.wins)]).toEqual([
      ['Red', 'Blue'],
      [0, 0],
    ]);
    admin.send({ t: 'match.join', id: first.id });
    await party(user, (m) => m.members.length === 2);
    user.send({ t: 'match.team', id: user.me.id, team: 1 });
    await party(user, (m) => m.members.some((x) => x.team === 1));
    // Every choice has two teams, and nothing else can be taken.
    const now = await party(user, (m) => m.next.length === 3);
    for (const n of now.next) expect(list.find((g) => g.id === n.game)!.manifest!.teams.length, n.game).toBe(2);
    user.fresh();
    user.send({ t: 'match.game', game: 'longship' });
    expect((await user.wait('toast')).text).toContain('no two teams');
    // Another game, and the teams are still there.
    user.send({ t: 'match.game', game: 'one-bullet' });
    const other = await party(user, (m) => m.game === 'one-bullet');
    expect([other.teams[0]!.name, other.members.find((x) => x.id === user.me.id)!.team]).toEqual(['Red', 1]);
    user.send({ t: 'match.start' });
    const run = await party(user, (m) => m.state === 'playing');
    // Who had said nothing is in the smaller team now, and nobody changes it alone.
    expect(run.members.map((x) => [x.team, x.fixed > 0]).sort()).toEqual([
      [0, true],
      [1, true],
    ]);
    const scene = await user.wait('scene', (s) => s.scene.game === 'One Bullet', 20_000);
    expect(scene.scene.teams.map((t) => t.name)).toEqual(['Red', 'Blue']);
    for (const p of [admin, user]) p.send({ t: 'match.leave' });
    await user.wait('matches', (m) => m.mine === null);
  });

  test('a game night: everybody votes, and there is only what all of them may play', { timeout: 40_000 }, async () => {
    for (const p of [user, admin]) p.fresh();
    await kid.connect();
    user.send({ t: 'match.night', of: 99 });
    const night = await party(user, (m) => !!m.night);
    expect([night.night!.of, night.night!.played, night.state, night.next.length]).toEqual([8, 0, 'gathering', 3]);
    expect(night.next[0]!.game).toBe(night.game);
    // Who is not in it hears of the night, but not what they vote about.
    const seen = (await admin.wait('matches', (m) => m.matches.some((x) => x.id === night.id))).matches.find((x) => x.id === night.id)!;
    expect([seen.night!.of, seen.next, seen.votes]).toEqual([8, [], {}]);
    // Only for everyone: then a child can come, and what it may not play is gone from the choice.
    user.send({ t: 'match.game', game: 'high-tide' });
    await party(user, (m) => m.game === 'high-tide');
    kid.send({ t: 'match.join', id: night.id });
    await party(user, (m) => m.members.length === 2);
    user.send({ t: 'match.night', of: 3 });
    const all = await party(kid, (m) => m.night?.of === 3 && m.next.length === 3);
    const list = await kid.games();
    expect(all.next.every((n) => list.some((g) => g.id === n.game))).toBe(true);
    const other = all.next[1]!.game;
    kid.send({ t: 'match.night', of: 8 });
    kid.send({ t: 'match.vote', game: 'one-bullet' });
    kid.send({ t: 'match.vote', game: other });
    const voted = await party(user, (m) => !!m.votes[kid.me.id]);
    expect([voted.votes, voted.night!.of]).toEqual([{ [kid.me.id]: other }, 3]);
    user.send({ t: 'match.start' });
    const now = await party(user, (m) => m.game === other);
    if (now.teams.length) {
      // There is time to choose the teams, and the host can go on at once.
      expect([now.state, now.night!.wait! > 10]).toEqual(['gathering', true]);
      user.send({ t: 'match.start' });
    }
    expect((await party(user, (m) => m.state === 'playing')).game).toBe(other);
    for (const p of [kid, user]) p.send({ t: 'match.leave' });
    await user.wait('matches', (m) => m.mine === null);
  });
});

test('everybody sees what is proposed, and on what the others play', async () => {
  user.send({ t: 'plays', on: 'phone', with: 'pad' });
  user.send({ t: 'plays', on: 'toaster' as 'phone', with: 'keys' });
  user.send({ t: 'match.create', game: 'high-tide', settings: {}, bots: 3 });
  for (const p of [admin, kid]) {
    const { matches, mine } = await p.wait('matches', (m) => m.matches.some((x) => x.host === user.me.id && x.bots === 3));
    const m = matches.find((x) => x.host === user.me.id)!;
    expect([mine === m.id, m.state, m.game, m.bots, m.members[0]!.plays]).toEqual([false, 'gathering', 'high-tide', 3, { on: 'phone', with: 'pad' }]);
  }
  user.send({ t: 'match.set', bots: 5 });
  await admin.wait('matches', (m) => m.matches.some((x) => x.host === user.me.id && x.bots === 5));
  user.send({ t: 'match.leave' });
  await admin.wait('matches', (m) => !m.matches.some((x) => x.host === user.me.id));
  expect((await admin.wait('online')).users.find((u) => u.id === user.me.id)?.plays).toEqual({ on: 'phone', with: 'pad' });
});

test('the small machines keep the best of each, and nothing strange', async () => {
  expect((await user.api('mini/hot-air', { score: 12 })).v).toMatchObject({ best: [{ name: 'Uwe', score: 12 }], mine: 12 });
  await user.api('mini/hot-air', { score: 5 });
  expect((await user.api('mini/hot-air')).v.mine).toBe(12);
  for (const score of [-1, 1.5, 1e9, 'x', null]) expect((await user.api('mini/hot-air', { score })).status).toBe(400);
  expect((await kid.api('mini/hot-air', { score: 20 })).v.mine).toBe(20);
  expect((await user.api('mini/nothing')).status).toBe(404);
});

test('pictures on the cards', async () => {
  const picture = (p: Player, name: string, game = 'thin-ice') => fetch(BASE + '/api/picture/' + game + '/' + name, { headers: { cookie: p.cookie } });
  const of = async (p: Player) => (await p.games()).find((g) => g.id === 'thin-ice')!.pictures;
  for (const p of [admin, user, kid]) p.got = p.got.filter((m) => m.t !== 'games');
  await user.api('games/thin-ice/like', {});
  expect(await of(admin)).toEqual(['0']);
  const first = await picture(kid, '0');
  expect([first.status, first.headers.get('content-type')]).toEqual([200, 'image/webp']);
  expect((await fetch(BASE + '/api/picture/thin-ice/0')).status).toBe(401);

  const jpeg = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString('base64');
  const path = 'games/thin-ice/picture';
  expect((await user.api(path, { image: jpeg })).status).toBe(403);
  expect((await kid.api(path, { image: jpeg })).status).toBe(403);
  for (const bad of ['data:image/svg+xml;base64,PHN2Zz4=', 'data:image/jpeg;base64,PHN2Zz4=', 'nothing', jpeg + '<'])
    expect((await admin.api(path, { image: bad })).status, bad).toBe(400);

  // Somebody who is no admin takes one: children don't see it before an admin has published the game.
  const { code } = (await admin.api('admin/invite', { role: 'dev', uses: 1 })).v;
  const dev = await Player.join('Dev', code);
  expect((await dev.api(path, { image: jpeg })).status).toBe(200);
  await dev.wait('games', (m) => m.games.some((g) => g.id === 'thin-ice' && g.pictures.length === 2));
  const [name] = await of(dev);
  expect((await picture(user, name!)).status).toBe(200);
  expect((await picture(user, name!, 'high-tide')).status).toBe(404);
  expect((await picture(kid, name!)).status).toBe(404);
  expect(await of(kid)).toEqual(['0']);
  const { version } = (await admin.games()).find((g) => g.id === 'thin-ice')!;
  // What came while the admin was looking stays closed for children.
  expect((await admin.api('games/thin-ice/status', { status: 'published', version, pictures: ['0'] })).status).toBe(200);
  expect((await picture(kid, name!)).status).toBe(404);
  expect((await admin.api('games/thin-ice/status', { status: 'published', version, pictures: ['0', name] })).status).toBe(200);
  expect((await picture(kid, name!)).status).toBe(200);
  expect((await dev.api(path, { remove: name })).status).toBe(200);
  expect((await picture(user, name!)).status).toBe(404);
  dev.ws.terminate();
});

test('records count people, and tell nobody about games they do not see', async () => {
  const db = new DatabaseSync(join(data, 'forkade.db'), { timeout: 5000 });
  const add = (game: string, rows: unknown[]) =>
    db.prepare('INSERT INTO results (game, version, at, rows, secs) VALUES (?, 1, 1, ?, 60)').run(game, JSON.stringify(rows));
  const row = (p: Player | null, score: number, won: boolean) => ({ user: p?.me.id ?? null, name: 'x', score, won });
  add('high-tide', [row(user, 40, true), row(admin, 10, false), row(null, 99, false)]);
  add('high-tide', [row(user, 5, false), row(admin, 30, true)]);
  add('last-light', [row(user, 5, true), row(admin, 30, true)]);
  add('last-light', [row(user, 5, true)]);
  db.close();
  const g = (await kid.api('records/high-tide')).v;
  expect(g.best.map((b: { name: string; score: number }) => [b.name, b.score]).slice(0, 2)).toEqual([
    [user.me.name, 40],
    [admin.me.name, 30],
  ]);
  expect((await kid.api('records/last-light')).status).toBe(404);
  const all = (await user.api('records')).v;
  const vs = all.against.find((a: { name: string }) => a.name === admin.me.name);
  expect([vs.ahead, vs.behind, vs.together]).toEqual([1, 1, 1]);
  // What comes later counts too.
  const later = new DatabaseSync(join(data, 'forkade.db'), { timeout: 5000 });
  later
    .prepare("INSERT INTO results (game, version, at, rows, secs) VALUES ('high-tide', 1, 1, ?, 60)")
    .run(JSON.stringify([row(user, 9, true), row(admin, 1, false)]));
  later.close();
  expect((await user.api('records')).v.against.find((a: { name: string }) => a.name === admin.me.name).ahead).toBe(2);
  const favourites = (await kid.api('records')).v.players.map((p: { favourite: string }) => p.favourite);
  expect(favourites).not.toContain('Last Light');
});

test('nobody can fill the list with proposals', async () => {
  const eve = await Player.join('Eve', (await admin.api('admin/invite', { role: 'user', uses: 1 })).v.code);
  admin.fresh();
  for (let i = 0; i < 16; i++) eve.send({ t: 'match.create', game: 'longship', settings: {}, bots: 2 });
  await eve.wait('toast', (m) => m.text.includes('propose'));
  await pause(200);
  expect(admin.got.filter((m) => m.t === 'toast' && m.text.includes('proposes')).length).toBeLessThan(11);
  eve.send({ t: 'match.leave' });
  eve.ws.terminate();
});
test('many tries at once are many tries', async () => {
  const r = await Promise.all(Array.from({ length: 25 }, () => new Player().api('login', { name: 'Nobody', password: 'wrong one' })));
  expect(r.filter((x) => x.status === 429).length).toBeGreaterThan(12);
});

describe('the Claude of a player', () => {
  let n = 0;
  const post = (key: string, o: unknown, headers: Record<string, string> = {}) =>
    fetch(BASE + '/mcp', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key, ...headers },
      body: JSON.stringify(o),
    });
  const ask = async (key: string, method: string, params: unknown = {}) => (await (await post(key, { jsonrpc: '2.0', id: ++n, method, params })).json()) as any;
  const tool = async (key: string, name: string, args: unknown = {}): Promise<{ text: string; bad: boolean }> => {
    const { result } = await ask(key, 'tools/call', { name, arguments: args });
    return { text: result.content[0].text, bad: result.isError };
  };
  const keyOf = async (p: Player) => (await p.api('keys', { name: 'laptop' })).v.key as string;
  const CODE = "defineGame({ name: 'Kite Race', about: 'x', realm: 'plaza', rating: 'everyone', duration: 5, use: [collect({ count: 5, area: 6 })] });";

  test('needs a key, and a child gets none', async () => {
    expect((await post('nonsense', {})).status).toBe(401);
    // A session is no key: another page could use it.
    expect((await fetch(BASE + '/mcp', { method: 'POST', headers: { cookie: admin.cookie }, body: '{}' })).status).toBe(401);
    expect((await kid.api('keys', { name: 'x' })).status).toBe(403);
    const key = await keyOf(user);
    expect((await post(key, {}, { origin: 'https://elsewhere.example' })).status).toBe(403);
    expect((await post(key, { jsonrpc: '2.0', method: 'notifications/initialized' })).status).toBe(202);
    const list = (await user.api('keys')).v;
    expect(list).toHaveLength(1);
    expect(JSON.stringify(list)).not.toContain(key);
    // Nobody else can remove it.
    await admin.api('keys/' + list[0].id, {});
    expect((await ask(key, 'ping')).result).toEqual({});
    await user.api('keys/' + list[0].id, {});
    expect((await post(key, {})).status).toBe(401);
  });

  test('makes and changes games with the rights of its owner', { timeout: 60_000 }, async () => {
    const key = await keyOf(user);
    expect((await ask(key, 'initialize', { protocolVersion: '2025-06-18' })).result.protocolVersion).toBe('2025-06-18');
    const names = (await ask(key, 'tools/list')).result.tools.map((t: { name: string }) => t.name);
    expect(names).toContain('save_game');
    expect(names).not.toContain('list_wishes');
    expect((await ask(key, 'tools/call', { name: 'list_wishes', arguments: {} })).error).toBeTruthy();
    expect((await tool(key, 'guide', { part: 'api' })).text).toContain('defineGame');
    expect((await tool(key, 'write_game', { code: CODE.replace('defineGame', 'quack') })).bad).toBe(true);
    expect((await tool(key, 'save_game', { note: 'broken' })).bad).toBe(true);
    await tool(key, 'write_game', { code: CODE });
    expect((await tool(key, 'save_game', { note: 'Kites' })).text).toContain('kite-race');
    await tool(key, 'edit_game', { old: 'count: 5', new: 'count: 7' });
    expect((await tool(key, 'save_game', { id: 'kite-race', note: 'More of them' })).text).toContain('version 2');
    expect((await user.api('games/kite-race/code')).v.history.map((h: { author: string }) => h.author)).toEqual(['Uwe', 'Uwe']);
    // The draft of one game never lands in another one.
    await tool(key, 'open_game', { id: 'kite-race' });
    await tool(key, 'open_game', { id: 'longship' });
    expect((await tool(key, 'save_game', { id: 'kite-race', note: 'Mixed up' })).text).toContain('Open it first');
    // A new key begins with an empty draft, whatever number it gets.
    for (const k of (await user.api('keys')).v as { id: number }[]) await user.api('keys/' + k.id, {});
    expect((await tool(await keyOf(user), 'save_game', { note: 'Whose?' })).text).toContain('no draft');
  });

  test('can change only the games of its owner', { timeout: 60_000 }, async () => {
    const key = await keyOf(user);
    await tool(key, 'open_game', { id: 'longship' });
    expect((await tool(key, 'save_game', { id: 'longship', note: 'Mine now' })).text).toContain('can’t change');
  });

  test('reads only wishes that its owner has let through, and answers them', { timeout: 60_000 }, async () => {
    const key = await keyOf(admin);
    await user.api('ideas', { text: 'A race with kites in a storm' });
    const all = (await user.wait('ideas', (m) => m.ideas.some((i) => i.text.includes('storm')))).ideas.find((i) => i.text.includes('storm'))!;
    expect((await tool(key, 'list_wishes')).text).not.toContain('storm');
    expect((await tool(key, 'answer_wish', { wish: all.id, text: 'Hello' })).bad).toBe(true);
    expect((await user.api('ideas/' + all.id + '/pass', {})).status).toBe(403);
    expect((await admin.api('ideas/' + all.id + '/pass', {})).status).toBe(200);
    // Each reads only their own ones.
    const other = await keyOf(user);
    await admin.api('admin/role', { id: user.me.id, role: 'dev' });
    expect((await tool(other, 'list_wishes')).text).toContain('No wish');
    await admin.api('admin/role', { id: user.me.id, role: 'user' });
    expect((await tool(key, 'list_wishes')).text).toContain('storm');
    await tool(key, 'answer_wish', { wish: all.id, text: 'How many kites?' });
    await tool(key, 'write_game', { code: CODE.replace('Kite Race', 'Storm Kites') });
    expect((await tool(key, 'save_game', { note: 'Your storm is here', wish: all.id })).bad).toBe(false);
    const [first] = (await admin.api('games/storm-kites/story')).v.chapters;
    expect([first.author, first.ideas]).toEqual(['Ada', ['Uwe']]);
    expect(first.log.map((l: { text: string }) => l.text)).toEqual(['A race with kites in a storm', 'Your storm is here']);
    expect((await tool(key, 'list_wishes')).text).not.toContain('storm');
  });
});
