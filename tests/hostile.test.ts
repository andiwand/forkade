// What a hostile script or a changed browser may try, and what must keep on working for a long time.
import { expect, test } from 'vitest';
import { cleanEvent, cleanWorld } from '../engine/clean.ts';
import { Room } from '../engine/room.ts';
import { Raw } from '../engine/view.ts';
import { cleanManifest } from '../engine/manifest.ts';
import { DEFAULT_LOOK } from '../shared/look.ts';
import { BTN, type ClientMsg } from '../shared/protocol.ts';

async function open(rest: string, pids = ['p']) {
  const errors: string[] = [];
  const sent: string[] = [];
  const saves: unknown[] = [];
  const room = await Room.open({
    code: `defineGame({ name: 'T', about: 'x', realm: 'plaza', players: { max: 8 }, duration: 0, ${rest} });`,
    match: 't',
    settings: {},
    seed: 1,
    seats: pids.map((pid, i) => ({ pid: pid || null, name: 'P' + i, look: DEFAULT_LOOK })),
    send: (_, m) => void sent.push(m instanceof Raw ? m.json : JSON.stringify(m)),
    onEnd() {},
    onSave: (_, data) => void saves.push(data),
    onLog: (kind, text) => kind === 'error' && errors.push(text),
  });
  for (const pid of pids) if (pid) room.connect(pid, 'Ada', DEFAULT_LOOK);
  const run = (secs: number) => {
    for (let i = 0; i < secs * 30; i++) room.tick();
  };
  run(4);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { room, inside: room as any, errors, sent, saves, run };
}
const nasty = { toString: 1, valueOf: 1 };

test('messages that are not what they should be', async () => {
  const { room, inside, run } = await open('setup() {}');
  for (const t of ['act', 'emote']) room.message('p', { t, n: nasty } as unknown as ClientMsg);
  room.message('p', { t: 'in', i: [{ s: 1, mx: 5000, mz: NaN, b: 'x', r: nasty }] } as unknown as ClientMsg);
  expect(inside.players[0].inputs[0]).toMatchObject({ mx: 1, mz: 0, b: 0, r: 0 });
  run(0.2);
  expect(room.finished).toBe(false);
});

test('who has played for hours can still move', async () => {
  const { room, inside, run } = await open('setup() {}');
  const x = inside.players[0].c.x;
  for (let k = 0; k < 40; k++) {
    room.message('p', { t: 'in', i: [1, 2].map((n) => ({ s: 5_000_000 + k * 2 + n, mx: 1, mz: 0, b: 0, r: 0, p: 0 })) } as unknown as ClientMsg);
    run(1 / 30);
  }
  expect(inside.players[0].c.x - x).toBeGreaterThan(2);
});

test('the lobby can make things for weeks', async () => {
  const { inside, errors, run } = await open(
    "setup() {}, tick(g) { if (g.n > 101000) return; g.n = (g.n ?? 0) + 1000; for (let i = 0; i < 1000; i++) g.spawn({ shape: 'none' }).remove(); if (g.n > 101000) { g.spawn({ tag: 'a' }); g.spawn({ tag: 'b' }); } }",
  );
  run(9);
  expect(errors).toEqual([]);
  expect(inside.ents.size).toBe(2);
});

test('events and worlds are copied field by field', async () => {
  expect(cleanEvent({ e: 'banner', text: 'x'.repeat(5000), html: '<b>' })).toMatchObject({ e: 'banner', text: 'x'.repeat(120) });
  expect(cleanEvent({ e: 'banner', text: nasty })).toMatchObject({ text: '' });
  expect(cleanEvent({ e: 'swing', a: 1 })).toBe(null);
  expect(cleanEvent({ e: 'fx', n: 'x', p: null })).toMatchObject({ p: [0, 0, 0] });
  const wrong: string[] = [];
  expect(cleanWorld({ fog: 5, camera: 'nope', sky: { top: 'red', bottom: '#112233' }, music: { style: 'y'.repeat(99) } }, (t) => wrong.push(t))).toEqual({
    fog: {},
    sky: { bottom: '#112233' },
    music: {},
  });
  expect(wrong.length).toBe(3);
  const { errors, sent, run } = await open(
    "setup() {}, tick(g) { g.players[0].banner('x', { e: 'fx', n: 'dust', p: null }); g.hud({ lines: [{ toString: 1, valueOf: 1 }] }); }",
  );
  run(1);
  expect(errors).toEqual([]);
  expect(sent.join()).not.toContain('"p":null');
  expect(() => cleanManifest({ name: 'x', realm: 'plaza', settings: { a: { type: 'number', default: 'abc' } } })).toThrow('default');
});

test('saves are few, and always an object', async () => {
  const { saves, run, room } = await open('setup() {}, tick(g) { for (let i = 0; i < 50; i++) g.players[0].save({ i }); }');
  run(3);
  expect(saves.length).toBeLessThan(6);
  expect(saves.at(-1)).toEqual({ i: 49 });
  const bad = await open('setup() { JSON.stringify = () => \'[["save",1]]\'; }');
  bad.run(2);
  expect(bad.saves).toEqual([]);
  expect(room.finished).toBe(false);
});

test('a mistake with the winners does not leave a match without an end', async () => {
  const { room, run } = await open("setup(g) { g.after(1, () => g.end({ winners: [g.players[7], 'x', null] })); }");
  run(12);
  expect(room.finished).toBe(true);
});

test('a mistake in spawnPoint does not end the match', async () => {
  const { room, errors, run } = await open("setup() {}, spawnPoint() { throw new Error('oh no'); }");
  run(1);
  expect(room.finished).toBe(false);
  expect(errors.join()).toContain('oh no');
});

test('who comes back gets the own character', async () => {
  const { room, inside } = await open('setup() {}', ['', '', 'p']);
  const mine = inside.players[2];
  room.disconnect('p');
  room.connect('p', 'Ada', DEFAULT_LOOK);
  expect(mine.pid).toBe('p');
});

test('nothing in an anonymous game says who is a player', async () => {
  const { room, sent, run } = await open(
    "teams: [{ name: 'A' }, { name: 'B' }], setup(g) { g.anonymous = true; g.players[0].team = 1; for (let i = 0; i < 20; i++) g.npc({ pos: [i, 0, 5] }); }",
  );
  run(1);
  room.setLook('p', { ...DEFAULT_LOOK, hat: 'crown', shirt: '#123456' }, 'Ada');
  sent.length = 0;
  room.connect('q', 'Eve', { ...DEFAULT_LOOK, shirt: '#654321' });
  run(0.1);
  const first = JSON.parse(sent.find((s) => s.includes('"a":{') && s.length > 4000)!);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const people = Object.values<any>(first.a);
  expect(people.length).toBeGreaterThan(20);
  expect(new Set(people.map((p) => p.team + '/' + p.teamColor + '/' + p.name)).size).toBe(1);
  expect(sent.join()).not.toMatch(/#123456|#654321/);
  const lists = sent.map((s) => JSON.parse(s)).flatMap((m) => m.top?.scores ?? m.scores ?? []);
  expect(lists.length).toBeGreaterThan(0);
  expect(new Set(lists.map((r) => r.team + '/' + r.alive + '/' + r.id))).toEqual(new Set(['-1/true/0']));
});

test('only the doors of a lobby open panels, and once for each use', async () => {
  const doors = "g.spawn({ pos: [0, 0, 0], use: 'Open', reach: 9, tag: 'door' })";
  const count = (sent: string[]) => sent.join().split('"e":"ui"').length - 1;
  const use = async (lobby: string) => {
    const { room, sent, run } = await open(
      lobby +
        'setup(g) { ' +
        doors +
        "; }, onUse(g, { player }) { for (let i = 0; i < 9; i++) player.open('games'); }, tick(g) { for (const p of g.players) p.open('games'); }",
    );
    run(1);
    expect(count(sent)).toBe(0);
    for (let s = 1; s < 20; s++) {
      room.message('p', { t: 'in', i: [{ s, mx: 0, mz: 0, b: BTN.use, r: 0 }] } as unknown as ClientMsg);
      room.tick();
    }
    run(6);
    return count(sent);
  };
  expect(await use('lobby: true, ')).toBe(1);
  expect(await use('')).toBe(0);
});

test('loose things: ceilings, thin walls, lifts and the deep', async () => {
  const { inside, errors, run } = await open(`setup(g) {
    g.block([0, 3, 0], [20, 1, 20], '#ffffff');
    g.spawn({ shape: 'sphere', size: [0.6, 0.6, 0.6], pos: [2, 1, 0], loose: true, tag: 'ball' }).push([0, 14, 0]);
    g.block([40, 0, 0], [0.3, 4, 10], '#ffffff');
    for (let i = 0; i < 20; i++) g.spawn({ size: [0.2, 0.3, 0.2], pos: [38 - i * 0.07, 1, i / 5 - 2], loose: true, color: '#aa0000' }).push([17, 2, 0]);
    const lift = g.spawn({ pos: [60, 0, 0], size: [3, 0.2, 3], solid: true });
    g.spawn({ size: [0.5, 0.5, 0.5], pos: [60, 0.2, 0], loose: true, color: '#00aa00' });
    g.after(1, () => lift.moveTo([64, 5, 0], 4));
  }`);
  run(7);
  expect(errors).toEqual([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const loose = [...inside.ents.values()].filter((e: any) => e.loose);
  expect(Math.abs(loose[0].pos[0] - 2)).toBeLessThan(0.5);
  for (const e of loose.filter((x) => x.v.color === '#aa0000')) expect(e.pos[0]).toBeLessThan(40);
  const box = loose.find((x) => x.v.color === '#00aa00');
  expect(box.pos[0]).toBeCloseTo(64, 0);
  expect(box.pos[1]).toBeCloseTo(5.2, 0);
});

test('ropes: only so many, only so long, and always numbers', async () => {
  const { inside, errors, run } = await open(`setup(g) {
    const end = g.spawn({ shape: 'none', tag: 'end' });
    const set = (tag, rope) => (g.spawn({ shape: 'none', tag }).rope = rope);
    set('good', { points: [[1, 2, 3], [4, 5, 6]], wide: 0.2, flow: 5, to: end });
    set('bad', { points: [[NaN, 'x', 1e99], null, 7, { x: 1 }], wide: 1e9, flow: -1e9, to: 'end' });
    set('long', { points: Array.from({ length: 5000 }, (_, i) => [i, 0, 0]) });
    set('odd', { points: 'abc', to: { id: 'x' } });
    set('gone', { points: [[1, 1, 1]] });
    for (let i = 0; i < 200; i++) set('many', { points: [[i, 0, 0]] });
  }, tick(g) { g.find('gone')[0].rope = null; }`);
  run(0.2);
  expect(errors).toEqual(['rope: at most 60 ropes']);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const all = [...inside.ents.values()] as any[];
  const names = ['end', 'good', 'bad', 'long', 'odd', 'gone'];
  const rope = (name: string) => all[names.indexOf(name)].v.rope;
  expect(rope('good')).toEqual({ points: [[1, 2, 3], [4, 5, 6]], wide: 0.2, flow: 5, to: all[0].id }); // prettier-ignore
  expect(rope('bad')).toMatchObject({ wide: 1, flow: -30, to: -1 });
  for (const n of rope('bad').points.flat()) expect(Number.isFinite(n)).toBe(true);
  expect(rope('long').points.length).toBe(40);
  expect(rope('odd')).toMatchObject({ points: [], to: -1 });
  expect(rope('gone')).toBe(null);
  expect(all.filter((e) => e.v.rope).length).toBeLessThanOrEqual(60);
});

test('a bot gives up what it cannot reach', async () => {
  const { inside, run } = await open(
    "setup(g) { g.block([0, 0, 12], [2, 4, 2], '#ffffff'); g.gem = g.spawn({ model: 'gem', pos: [0, 4, 12], use: 'Take' }); g.got = 0; }, bot(g, b) { if (!g.sent) { g.sent = true; b.useThing(g.gem); } }",
    ['p', ''],
  );
  run(30);
  expect(inside.players[1].useEnt).toBe(null);
});
