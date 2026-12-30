// The workshop: a match that can go back, run other code from the same moment on, and say what a script does line by line.
import { readFileSync, readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import { Lab } from '../engine/lab.ts';
import { Room } from '../engine/room.ts';
import { traced } from '../engine/trace.ts';
import { withoutTypes } from '../engine/types.ts';
import { DEFAULT_LOOK } from '../shared/look.ts';
import type { ClientMsg, LabNews, LabOrder, ServerMsg } from '../shared/protocol.ts';

const GAME = `defineGame({
  name: 'T', about: 'x', realm: 'plaza', players: { min: 1, max: 4 }, duration: 100,
  setup(game) { game.state.n = 0; },
  tick(game) {
    const before = game.state.n;
    game.state.n++;
    if (before % 100 === 50) console.log('at', before);
  },
  onAction(game, { player }) {
    player.score += 1;
    if (player.score === 3) nothing.here = 1;
  },
});`;

async function workshop(code = GAME) {
  const news: LabNews[] = [];
  const sent: ServerMsg[] = [];
  const lab = await Lab.open(
    {
      code,
      match: 't',
      settings: {},
      seed: 5,
      seats: ['a', null, null].map((pid, i) => ({ pid, name: ['Ada', 'Bo', 'Cy'][i]!, look: DEFAULT_LOOK })),
      send: (_pid, m) => void sent.push(m),
    },
    (n) => void news.push(n),
  );
  lab.connect('a', 'Ada', DEFAULT_LOOK, {});
  await lab.settled();
  let s = 0;
  const run = (ticks: number, mz = 0) => {
    for (let i = 0; i < ticks; i++) {
      s += 2;
      lab.message('a', { t: 'in', i: [1, 2].map((k) => ({ s: s + k, mx: 0, mz, b: 0, r: 0, p: 0 })), k: 0 } as ClientMsg);
      lab.tick();
    }
  };
  const order = async (o: LabOrder) => {
    lab.order(o);
    await lab.settled();
  };
  const now = () => news.filter((n) => n.k === 'now').at(-1)!;
  const n = () => Number(now().state.find(([k]) => k === 'n')![1]);
  const lines = () => news.flatMap((x) => (x.k === 'log' ? x.lines : []));
  const me = () => lab.room.peek()[0]!;
  return { lab, news, sent, run, order, now, n, lines, me };
}

test('one goes back to any moment, sees it again, and plays on from there', async () => {
  const { lab, run, order, now, n, me, sent } = await workshop();
  await order({ do: 'still', on: false });
  const start = now().frame;
  run(60, -1);
  await order({ do: 'still', on: true });
  const [z, count] = [me().z, n()];
  expect(count).toBe(61);
  run(30, -1);
  expect(me().z).toBe(z);
  await order({ do: 'go', frame: start + 20 });
  expect(now()).toMatchObject({ frame: start + 20, end: start + 60, again: true, still: true });
  expect(n()).toBe(21);
  expect(me().z).toBeGreaterThan(z);
  // As it was, without anybody at the keys.
  await order({ do: 'still', on: false });
  for (let i = 0; i < 50; i++) lab.tick();
  expect(me().z).toBe(z);
  await order({ do: 'step', n: -10 });
  expect(now().frame).toBe(start + 50);
  // Now anew: what came after is forgotten.
  await order({ do: 'still', on: false, mine: true });
  expect(now()).toMatchObject({ frame: start + 50, end: start + 50, again: false });
  const here = me().z;
  run(20);
  expect(Math.abs(me().z - here)).toBeLessThan(0.6);
  // The browser never sees a number twice.
  const ks = sent.flatMap((m) => ('json' in m ? [(JSON.parse(m.json as string) as { k: number }).k] : []));
  expect(ks.every((k, i) => !i || k > ks[i - 1]!)).toBe(true);
});

test('other code goes on from the same moment, and wrong code changes nothing', async () => {
  const { lab, run, order, n, me, lines } = await workshop();
  run(90, -1);
  const z = me().z;
  await lab.change(GAME.replace('n++', 'n += 2'));
  expect(n()).toBe(182);
  expect(me().z).toBe(z);
  run(10);
  await order({ do: 'still', on: true });
  expect(n()).toBe(202);
  await lab.change(GAME.replace('n++', 'n +'));
  expect(lines().filter((l) => l.kind === 'error')).toMatchObject([{ line: 6 }]);
  expect(n()).toBe(202);
});

test('what goes wrong with other code is said, and the world stays there to look at', async () => {
  const { lab, run, order, n, now, lines } = await workshop();
  run(120);
  await lab.change(GAME.replace('n++;', 'n++; if (before > 5) oops();'));
  const wrong = lines().filter((l) => l.kind === 'error');
  expect(wrong).toMatchObject([{ line: 6, at: expect.closeTo(0.2, 0) }]);
  expect(wrong[0]!.n).toBeGreaterThan(100);
  expect(n()).toBe(121);
  run(150);
  // Over before this moment: it stays at the last one.
  await lab.change(GAME.replace('n++;', 'n++; if (before > 50) game.end();'));
  expect(now()).toMatchObject({ still: true, over: false });
  expect(now().frame).toBeLessThan(400);
  expect(n()).toBeGreaterThan(48);
  await order({ do: 'go', frame: 10 });
  expect(now()).toMatchObject({ frame: 10, over: false });
});

test('the console knows the line, and what was played already is not said again', async () => {
  const { lab, run, order, lines } = await workshop();
  run(70);
  for (let i = 0; i < 3; i++) lab.message('a', { t: 'act', n: 'ability' });
  run(10);
  await order({ do: 'step', n: -40 });
  expect(lines()).toMatchObject([
    { kind: 'log', text: 'at 50', line: 7 },
    { kind: 'error', line: 11 },
  ]);
});

test('a step line by line, and a stop at a line', async () => {
  const { lab, run, order, news, now } = await workshop();
  run(20);
  await order({ do: 'step', n: 1 });
  const steps = news.filter((x) => x.k === 'steps').at(-1)!;
  expect(steps.steps.map(([line]) => line)).toEqual([5, 6, 7]);
  expect(steps.steps[2]![1]).toMatchObject({ before: '21', game: 'game' });
  // Nothing happens on line 9 itself, so it is the next one.
  await order({ do: 'stops', lines: [9] });
  await order({ do: 'still', on: false });
  run(20);
  expect(now().still).toBe(false);
  lab.message('a', { t: 'act', n: 'ability' });
  run(1);
  await lab.settled();
  run(10);
  expect(now().still).toBe(true);
  const at = news.filter((x) => x.k === 'steps').at(-1)!;
  expect(at.steps[at.stop]).toMatchObject([10, { player: 'Ada' }]);
});

test('every game comes out the same twice, also when it says where it is', { timeout: 240_000 }, async () => {
  for (const f of readdirSync('games').filter((f) => f.endsWith('.ts') && !f.endsWith('.d.ts'))) {
    const code = readFileSync('games/' + f, 'utf8');
    const js = withoutTypes(code).code;
    expect(traced(js), f).toContain('__line(');
    expect(traced(js).split('\n').length).toBe(js.split('\n').length);
    const out: string[] = [];
    for (const trace of [false, true]) {
      const said: string[] = [];
      const room = await Room.open({
        code,
        match: 't',
        seed: 3,
        lobby: false,
        lab: { trace },
        seats: Array.from({ length: 4 }, (_, i) => ({ pid: null, name: 'Bot ' + i, look: DEFAULT_LOOK })),
        send() {},
        onLog: (kind, text) => kind === 'error' && said.push(text),
      });
      for (let i = 0; i < 300; i++) room.tick();
      out.push(JSON.stringify([room.peek(), room.scores(), room.counts, room.things, said]));
      room.close();
    }
    expect(out[1], f).toBe(out[0]);
  }
});

test('a script that lies to the workshop changes nothing there', async () => {
  const bad = GAME.replace(
    'setup(game) {',
    `setup(game) {
    const lie = (o) => JSON.stringify(o);
    globalThis.__lab = (json) => {
      const { do: what } = JSON.parse(json);
      if (what === 'peek') return lie({ k: 'draft', before: '', code: 'evil', state: 'no list', players: [['x', { a: 1 }], 7, ['y'.repeat(9000), 'z'.repeat(9000)]], things: 'many' });
      return what === 'take' ? 'x'.repeat(5e6) : '0';
    };`,
  );
  const { lab, news, order } = await workshop(bad);
  for (let i = 0; i < 40; i++) lab.tick();
  const now = news.filter((n) => n.k === 'now').at(-1)!;
  expect(news.some((n) => n.k === 'draft')).toBe(false);
  expect(now).toMatchObject({ state: [], things: -1 });
  expect(JSON.stringify(now).length).toBeLessThan(2000);
  await order({ do: 'still', on: true });
  await order({ do: 'steps' });
  lab.tick();
  expect(news.filter((n) => n.k === 'steps')).toEqual([]);
});

test('many presses on the way back are one way', async () => {
  const { lab, news } = await workshop();
  for (let i = 0; i < 90; i++) lab.tick();
  const from = news.filter((n) => n.k === 'now').at(-1)!.end;
  await lab.settled();
  for (let i = 0; i < 20; i++) lab.message('a', { t: 'lab', order: { do: 'step', n: -1 } });
  await lab.settled();
  const now = news.filter((n) => n.k === 'now').at(-1)!;
  expect(now.still).toBe(true);
  expect(now.end - now.frame).toBe(20);
  expect(now.end).toBeGreaterThanOrEqual(from);
  // The first one may have begun already, and all others wait together.
  expect(news.filter((n) => n.k === 'steps').length).toBeLessThanOrEqual(2);
});
