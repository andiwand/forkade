// Building by hand: what somebody does with a thing in the workshop becomes a change of the script, and nothing else changes with it.
import { expect, test } from 'vitest';
import { Lab } from '../engine/lab.ts';
import type { Birth } from '../engine/origin.ts';
import { DEFAULT_LOOK } from '../shared/look.ts';
import type { BuildChange, LabNews, LabOrder } from '../shared/protocol.ts';

const GAME = `const PLACES = [
  ['rock', 8, 2],
  ['bush', -8, 3],
];
defineGame({
  name: 'T', about: 'x', realm: 'plaza', players: { min: 1, max: 4 }, duration: 100,
  setup(game) {
    game.spawn({ model: 'bench', pos: [3, 0, 4] });
    for (const [model, x, z] of PLACES) {
      game.spawn({ model, pos: [x, 0, z] });
      game.spawn({ shape: 'box', size: [1, 1, 1], pos: [x + 2, 0, z] });
    }
    for (let i = 0; i < 4; i++) game.spawn({ model: 'streetlamp', pos: [i * 3 - 4, 0, -9] });
    game.spawn({ model: 'tree', pos: [rand(-5, 5), 0, rand(9, 14)] });
  },
});`;

interface Inside {
  code: string;
  births(code: string, other: boolean): Promise<Birth[] | null>;
}

async function workshop(code = GAME) {
  const news: LabNews[] = [];
  const seats = ['a', null].map((pid, i) => ({ pid, name: ['Ada', 'Bo'][i]!, look: DEFAULT_LOOK }));
  const lab = await Lab.open({ code, match: 't', settings: {}, seed: 5, seats, send: () => undefined }, (n) => void news.push(n));
  lab.connect('a', 'Ada', DEFAULT_LOOK, {});
  const order = async (o: LabOrder) => {
    lab.order(o);
    await lab.settled();
  };
  await order({ do: 'build' });
  const last = <K extends LabNews['k']>(k: K) => news.filter((n) => n.k === k).at(-1) as Extract<LabNews, { k: K }>;
  /** All that the script which runs puts there. */
  const things = async () => (await (lab as unknown as Inside).births((lab as unknown as Inside).code, false))!;
  const find = async (kind: string, i = 0) => (await things()).filter((t) => t.kind === kind)[i]!;
  const build = async (...change: BuildChange[]) => {
    await order({ do: 'build', change });
    return last('built');
  };
  const about = async (id: number) => {
    await order({ do: 'about', id });
    return last('thing').thing;
  };
  return { lab, news, order, things, find, build, about };
}

test('what has numbers of its own gets other numbers', async () => {
  const { find, build } = await workshop();
  const { code, why } = await build({ id: (await find('bench')).id, pos: [5, 0, 6.5] });
  expect(why).toBeUndefined();
  expect(code).toBe(GAME.replace('[3, 0, 4]', '[5, 0, 6.5]'));
  expect((await find('bench')).pos).toEqual([5, 0, 6.5]);
});

test('what comes out of a loop is written down, and only this one changes', async () => {
  const { find, build, things } = await workshop();
  const before = await things();
  const { code } = await build({ id: (await find('streetlamp', 1)).id, pos: [-1, 0, -6], turn: 90 });
  expect(code).toContain("handmade: [\n    { was: 'streetlamp -1 0 -9', pos: [-1, 0, -6], turn: 90 },");
  const now = await things();
  expect(now.filter((t, i) => JSON.stringify(t) !== JSON.stringify(before[i])).length).toBe(1);
  expect(await find('streetlamp', 1)).toMatchObject({ pos: [-1, 0, -6], turn: 90 });
  // The same thing again changes the same entry.
  const again = await build({ id: (await find('streetlamp', 1)).id, color: '#ff0000' });
  expect(again.code.match(/was:/g)).toHaveLength(1);
  expect(again.code).toContain("turn: 90, color: '#ff0000'");
});

test('what hangs on the same numbers moves together, when one wants that', async () => {
  const { find, build, about } = await workshop();
  const rock = await find('rock');
  const box = await find('box');
  expect((await about(rock.id)).all).toEqual([rock.id, box.id]);
  const { code } = await build({ id: rock.id, pos: [6, 0, -1], all: true });
  expect(code).toBe(GAME.replace("'rock', 8, 2", "'rock', 6, -1"));
  expect((await find('box')).pos).toEqual([8, 0, -1]);
});

test('new things, copies of them, and taking them away', async () => {
  const { find, build, things } = await workshop();
  const n = (await things()).length;
  await build({ add: { model: 'pine', pos: [1, 0, 1], color: '#123456' } });
  const { code } = await build({ add: { pos: [2, 0, 2] }, like: (await find('pine')).id });
  expect(code).toContain("{ model: 'pine', pos: [2, 0, 2], color: '#123456' }");
  expect((await things()).length).toBe(n + 2);
  await build({ id: (await find('pine', 1)).id, gone: true }, { id: (await find('streetlamp')).id, gone: true });
  expect((await things()).filter((t) => t.kind === 'pine').length).toBe(1);
});

test('several changes at once are one, or none', async () => {
  const { find, build, lab } = await workshop();
  const { code, why } = await build({ id: (await find('bench')).id, pos: [5, 0, 5] }, { id: (await find('tree')).id, pos: [0, 0, 0] });
  expect(why).toMatch(/chance/);
  expect(code).toBe(GAME);
  expect((await find('bench')).pos).toEqual([3, 0, 4]);
  await lab.settled();
});

test('what stands somewhere by chance says so', async () => {
  const { find, about } = await workshop();
  expect((await about((await find('tree')).id)).chance).toBe(true);
  expect((await about((await find('bench')).id)).chance).toBe(false);
  expect((await about(12345)).chance).toBe(true);
});

test('the editor gives back what was built without anything happening, and an older text goes back', async () => {
  const { lab, find, build } = await workshop();
  const { code } = await build({ id: (await find('bench')).id, pos: [5, 0, 6.5] });
  const room = lab.room;
  await lab.change(code);
  expect(lab.room).toBe(room);
  await lab.change(GAME);
  expect((await find('bench')).pos).toEqual([3, 0, 4]);
});

test('nonsense from a browser builds nothing that does not belong there', async () => {
  const { find, build, news } = await workshop();
  const id = (await find('bench')).id;
  const { code } = await build({ id, pos: ['x', 1e99, null] as never, color: "'});evil(" });
  expect(code).not.toContain('evil');
  expect((await find('bench')).pos).toEqual([0, 1000, 0]);
  expect((await build({ add: { model: 'x'.repeat(3000), pos: [0, 0, 0] } })).why).toBeTruthy();
  const sly = await build({ add: { model: "'}],setup(){evil()},x:[{a:'", pos: [0, 0, 0], 'a: evil(), b': 1 } as never });
  expect(sly.code === sly.before || !/[^'\\]evil\(\)/.test(sly.code.replace(/'(?:[^'\\]|\\.)*'/g, "''"))).toBe(true);
  expect(news.filter((n) => n.k === 'log' && n.lines.some((l) => l.kind === 'error'))).toEqual([]);
});

test('a comma in a comment at the end is no comma of the code', async () => {
  const { build, find } = await workshop(GAME.replace('  },\n});', '  } // one, two\n});'));
  const { code, why } = await build({ add: { model: 'pine', pos: [1, 0, 1] } });
  expect(why).toBeUndefined();
  expect(code).toContain('// one, two');
  expect((await find('pine')).pos).toEqual([1, 0, 1]);
});

test('a script that lies about its things stops nobody', async () => {
  const { find, build } = await workshop('String.prototype.matchAll = () => [["", 1e300, 1e300], ["", -5, "x"]];\n' + GAME);
  const { code } = await build({ id: (await find('bench')).id, pos: [5, 0, 5] });
  expect(code).toContain('bench');
}, 20000);
