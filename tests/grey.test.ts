// The world without colour (game.grey): what a script paints, what the browsers get, and what a hostile script may send.
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { cleanGrey } from '../engine/clean.ts';
import { Room } from '../engine/room.ts';
import { Raw } from '../engine/view.ts';
import { DEFAULT_ANIMALS } from '../shared/animals.ts';
import { DEFAULT_LOOK } from '../shared/look.ts';

async function open(code: string, horse?: object) {
  const errors: string[] = [];
  const logs: string[] = [];
  const sent: string[] = [];
  const animals = horse ? { pet: null, horse: { ...DEFAULT_ANIMALS.horse, look: { ...DEFAULT_ANIMALS.horse.look, ...horse } } } : undefined;
  const room = await Room.open({
    code,
    match: 't',
    settings: {},
    seed: 1,
    seats: [{ pid: 'p', name: 'Ada', look: DEFAULT_LOOK, animals }],
    send: (_, m) => void sent.push(m instanceof Raw ? m.json : JSON.stringify(m)),
    onEnd() {},
    onLog: (kind, text) => void (kind === 'error' ? errors : logs).push(text),
  });
  room.connect('p', 'Ada', DEFAULT_LOOK);
  const run = (secs: number) => {
    for (let i = 0; i < secs * 30; i++) room.tick();
  };
  /** What was sent about it since the last time. */
  const news = () =>
    sent
      .splice(0)
      .map((s) => (JSON.parse(s) as { g?: unknown }).g)
      .filter((g) => g !== undefined);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { room, inside: room as any, errors, logs, run, news };
}
const game = (rest: string) => `defineGame({ name: 'T', about: 'x', realm: 'plaza', players: { max: 8 }, duration: 0, ${rest} });`;

test('paints, washes and measures, and sends only what has changed', async () => {
  const { errors, logs, run, news, room } = await open(
    game(`setup(g) { g.state = g.grey({ size: [20, 10], flowers: ['#ff0000', 'red'], bare: [[1, 0, 2], { at: [3, 0, 3], radius: 4 }] }); },
      start(g) {
        const s = g.state;
        const by = s.paint([0, 0, 0], 3);
        console.log(s.share([0, 0, 0], 1) === 1, s.share([9, 0, 0], 1) === 0, by > 20 && by < 36, Math.abs(s.share() * 200 - by) < 0.01, s.paint([0, 0, 0], 3) === 0);
        g.after(0.5, () => console.log(Math.abs(s.wash([0, 0, 0], 40) - by) < 0.01, s.share() === 0));
        g.after(1, () => g.grey(null));
      }`),
  );
  run(3.4);
  expect(news()).toEqual([
    {
      at: [0, 0, 0],
      nx: 10,
      nz: 5,
      cell: 2,
      cells: '0'.repeat(50),
      flowers: ['#ff0000'],
      bare: [
        [1, 2, 1],
        [3, 3, 4],
      ],
    },
  ]);
  run(0.5);
  const [patch, ...more] = news() as number[][];
  expect(more).toEqual([]);
  expect(patch!.length).toBeLessThan(40);
  // Who comes later gets all of it at once.
  room.connect('q', 'Bo', DEFAULT_LOOK, {}, true);
  run(0.1);
  expect((news()[0] as { cells: string }).cells).toMatch(/9/);
  run(1);
  expect(news().at(-1)).toBe(null);
  expect(errors).toEqual([]);
  expect(logs).toEqual(['true true true true true', 'true true']);
});

test('a hostile script gets a small grid with small numbers', async () => {
  expect(cleanGrey({ nx: 1e9, nz: -4, cell: 0, at: 'x', flowers: Array(999).fill('#ffffff'), bare: Array(999).fill(['a', 1e9]) })).toMatchObject({
    nx: 64,
    nz: 1,
    cell: 0.5,
    at: [0, 0, 0],
    flowers: Array(12).fill('#ffffff'),
  });
  expect(cleanGrey({ bare: Array(999).fill([1, 2, 3]) })!.bare.length).toBe(200);
  expect(cleanGrey('x')).toBe(null);
  const { errors, inside, run } = await open(
    game(
      `setup(g) { g.grey({ size: [1e9, 'x'] }).paint([NaN, 0, 0], 1e9); g.grey({}).paint(g.players[0], 'x'); g.grey({ size: [400, 400] }).paint([0, 0, 0], 1e6); }`,
    ),
  );
  run(0.2);
  expect(errors).toEqual([]);
  expect(inside.shown.grey.cells.length).toBe(64 * 64);
  // What comes straight from the sandbox, without game.grey.
  inside.apply([
    ['grey', { nx: 2, nz: 2 }],
    ['grey=', [0, 1e9, 1, -5, 9, 3, -1, 3, 'x', 3, 2, 'y']],
    ['grey=', 'x'],
  ]);
  expect([...inside.shown.grey.cells]).toEqual([9, 0, 0, 0]);
  inside.apply([
    ['grey', 5],
    ['grey=', [0, 9]],
  ]);
  run(0.1);
  expect(inside.shown.grey).toBe(null);
});

test('in Neigh More Grey everybody rides a unicorn', { timeout: 30_000 }, async () => {
  const code = readFileSync('games/neigh-more-grey.ts', 'utf8');
  const ridden = async (horse?: object) => {
    const { inside } = await open(code, horse);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return ([...inside.ents.values()] as any[]).find((e) => e.v.model === 'horse').v;
  };
  expect(await ridden()).toMatchObject({ style: { horn: 'gold', mane: 'rainbow' } });
  expect(await ridden({ color: '#123456' })).toMatchObject({ color: '#123456', style: { horn: 'gold', mane: 'rainbow' } });
  expect(await ridden({ style: { horn: 'pink', mane: 'plain' } })).toMatchObject({ style: { horn: 'pink', mane: 'plain' } });
});
