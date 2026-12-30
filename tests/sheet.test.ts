// Flat paint on things (game.sheet): what the browsers get, and what a hostile script may send.
import { expect, test } from 'vitest';
import { Room } from '../engine/room.ts';
import { Raw } from '../engine/view.ts';
import { DEFAULT_LOOK } from '../shared/look.ts';
import type { SheetNews } from '../shared/protocol.ts';

async function open(setup: string, start = '') {
  const errors: string[] = [];
  const sent: [string, string][] = [];
  const room = await Room.open({
    code: `defineGame({ name: 'T', about: 'x', realm: 'plaza', players: { max: 8 }, duration: 0, setup(g) { ${setup} }, start(g) { ${start} } });`,
    match: 't',
    settings: {},
    seed: 1,
    seats: [{ pid: 'p', name: 'Ada', look: DEFAULT_LOOK }],
    send: (pid, m) => void sent.push([pid, m instanceof Raw ? m.json : JSON.stringify(m)]),
    onEnd() {},
    onLog: (kind, text) => void (kind === 'error' && errors.push(text)),
  });
  room.connect('p', 'Ada', DEFAULT_LOOK);
  const run = (secs: number) => {
    for (let i = 0; i < secs * 30; i++) room.tick();
  };
  /** What somebody has got since the last time, all sheets in one list. */
  const news = (who = 'p') =>
    sent.splice(0).flatMap(([pid, s]) => (pid === who ? Object.values((JSON.parse(s) as { c?: Record<string, SheetNews> }).c ?? {}).flat() : []));
  return { room, errors, run, news };
}
const WALL = 'const t = g.spawn({ size: [4, 3, 0.2] }); const s = g.state.s = g.sheet(t);';

test('only what is new is sent, and all of it to whoever comes later', async () => {
  const { room, errors, run, news } = await open(
    WALL,
    `const s = g.state.s;
     const a = s.line([[0, 1], [1, 1.23456]], { color: '#ff0000', wide: 0.2 });
     g.after(0.5, () => s.more(a, [1, 2]));
     g.after(1, () => { const b = s.line([0, 0], { color: null }); s.line([[2, 2]], { color: '#00ff00' }); g.after(0.2, () => s.remove(b)); s.remove(s.line([3, 3])); });
     g.after(2.5, () => s.clear());`,
  );
  run(3.7);
  expect(news()).toEqual([[1, 1, '#ff0000', 0.2, 0, 1, 1, 1.235]]);
  run(1.2);
  expect(news()).toEqual([
    [2, 1, 1, 2],
    [1, 2, null, 0.1, 0, 0],
    [1, 3, '#00ff00', 0.1, 2, 2],
    [3, 2],
  ]);
  room.connect('q', 'Bo', DEFAULT_LOOK, {}, true);
  run(0.1);
  expect(news('q')).toEqual([
    [1, 1, '#ff0000', 0.2, 0, 1, 1, 1.235, 1, 2],
    [1, 3, '#00ff00', 0.1, 2, 2],
  ]);
  run(2);
  expect(news()).toEqual([[0]]);
  expect(errors).toEqual([]);
});

test('a hostile script gets a sheet of a sensible size', async () => {
  const { errors, run, news } = await open(
    WALL,
    `const s = g.state.s;
     const a = s.line([NaN, 'x'], { color: 'url(x)', wide: 1e9 });
     s.more(99, [1, 1]);
     s.more(a, Array.from({ length: 20000 }, () => [1e9, 1]));
     s.more(a, [1, 1]);
     for (let i = 0; i < 20; i++) g.sheet(g.spawn({})).line([0, 0]);`,
  );
  run(3.7);
  const all = news();
  expect(all[0]).toEqual([1, 1, null, 20, 0, 0]);
  expect(all[1]!.length).toBe(24_000);
  expect(Math.max(...(all[1] as number[]))).toBe(1e5);
  // One warning, not twenty.
  expect(errors.length).toBe(1);
  expect(all.length).toBe(2 + 11);
});
