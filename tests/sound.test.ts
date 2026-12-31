// What a script and the people in a room can't break: aiming at walls, pauses, limits, and matches that come again.
import { expect, test } from 'vitest';
import { Room } from '../engine/room.ts';
import { DEFAULT_LOOK } from '../shared/look.ts';
import { BTN, type ClientMsg } from '../shared/protocol.ts';
import { Glance } from '../web/src/game/glance.ts';

async function play(code: string, more: { now?: number } = {}) {
  const errors: string[] = [];
  const logs: string[] = [];
  const room = await Room.open({
    code: `defineGame({ name: 'T', about: 'x', realm: 'plaza', players: { min: 1, max: 4 }, ${code} });`,
    match: 't',
    settings: {},
    seed: 1,
    seats: ['a', 'b'].map((pid) => ({ pid, name: pid, look: DEFAULT_LOOK })),
    send() {},
    onEnd() {},
    onLog: (kind, text) => void (kind === 'error' ? errors : logs).push(text),
    ...more,
  });
  for (const p of ['a', 'b']) room.connect(p, p, DEFAULT_LOOK);
  let s = 0;
  const run = (secs: number, b = 0) => {
    for (let i = 0; i < secs * 30; i++) {
      s += 2;
      for (const p of ['a', 'b'])
        room.message(p, { t: 'in', i: [1, 2].map((k) => ({ s: s + k, mx: 0, mz: 0, b: p === 'a' ? b : 0, r: 0, p: 0 })) } as unknown as ClientMsg);
      room.tick();
    }
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { room, inside: room as any, errors, logs, run };
}

test('beside a wall one still aims ahead', async () => {
  // The camera is over the right shoulder, and there is the wall.
  const { logs, errors, run } = await play(`camera: 'third',
    setup(g) { g.block([0.75, 0, 0], [0.6, 4, 8], '#ffffff'); g.block([0, 0, -12], [20, 6, 0.5], '#ffffff'); },
    start(g) { const p = g.players[0]; p.teleport([0, 0.1, 0], 0); g.after(1, () => { const a = p.aim(); console.log(a.dist > 5 && a.pos[2] < -10); }); }`);
  run(6);
  expect(logs.join()).toContain('true');
  expect(errors).toEqual([]);
});

test('a blow does not go through a wall', async () => {
  const script = (wall: string) => `setup(g) { ${wall} g.state.t = g.spawn({ pos: [0, 0, -1.6], size: [0.6, 1.8, 0.6], solid: true }); },
    start(g) { g.players[0].teleport([0, 0.1, 0], 0); g.players[0].give({ kind: 'melee', damage: 1, range: 2.6, cooldown: 0.3 }); },
    onHitThing(g, { thing }) { if (thing === g.state.t) console.log('hit'); }`;
  const free = await play(script(''));
  free.run(5);
  free.run(1, BTN.primary);
  expect(free.logs.join()).toContain('hit');
  const behind = await play(script("g.block([0, 0, -0.9], [4, 3, 0.2], '#ffffff');"));
  behind.run(5);
  behind.run(1, BTN.primary);
  expect(behind.logs).toEqual([]);
});

test('nobody holds a pause forever by asking for it again', async () => {
  const { room, run } = await play('');
  run(5);
  room.message('a', { t: 'pause', on: true });
  run(595);
  for (let i = 0; i < 12; i++) {
    run(1);
    if (room.paused) room.message('a', { t: 'pause', on: true });
  }
  expect(room.paused).toBeNull();
});

test('too many things are one mistake, and the match goes on', async () => {
  const { room, errors, run } = await play(`tick(g) { for (let i = 0; i < 300; i++) g.spawn({ pos: [i, 0, 0] }); }`);
  run(6);
  expect(errors.length).toBe(1);
  expect(errors[0]).toContain('at most');
  expect(room.paused).toBeNull();
});

test('with a seed the clock comes again too, and it goes on with the match', async () => {
  const script = `start(g) { const from = Date.now(); console.log(from, new Date().getTime(), new Date(5).getTime()); g.after(2, () => console.log(Date.now() - from)); }`;
  const [one, two] = [await play(script, { now: 1e12 }), await play(script, { now: 1e12 })];
  one.run(8);
  two.run(8);
  expect(one.logs).toEqual(two.logs);
  expect(one.logs[0]).toMatch(/^1000000\d{6} 1000000\d{6} 5$/);
  expect(Math.abs(Number(one.logs[1]) - 2000)).toBeLessThan(100);
  expect(one.errors).toEqual([]);
});

test('a player with a thing in the hand can be printed', async () => {
  const { logs, errors, run } = await play(
    `start(g) { const p = g.players[0]; p.data.friend = p; p.data.t = g.spawn({ pos: [0, 0, 0], data: { by: p } }); console.log(p.data, p); }`,
  );
  run(5);
  expect(errors).toEqual([]);
  expect(logs.length).toBe(1);
});

test('a model of a game comes before a built-in one with its name, but not before an animal', async () => {
  const { inside, errors, run } =
    await play(`setup(g) { for (const n of ['snowman', 'horse', 'bird']) g.model(n, { size: [3, 4, 5], parts: [{ shape: 'box', size: [1, 1, 1] }] });
    g.spawn({ model: 'snowman', pos: [0, 0, 0] }); }`);
  run(1);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  expect([...inside.ents.values()].find((e: any) => e.v.model === 'snowman').size).toEqual([3, 4, 5]);
  expect(errors).toEqual(['model: the name "horse" is taken or too long', 'model: the name "bird" is taken or too long']);
});

test('teams of different sizes count as if they were as many', async () => {
  const { logs, errors, run } = await play(`teams: [{ name: 'A' }, { name: 'B' }], start(g) {
    for (const p of g.players) p.data.n = 3; console.log(g.teamSum(0, (p) => p.data.n), g.teamSum(1, (p) => p.data.n)); }`);
  run(5);
  expect(errors).toEqual([]);
  expect(logs).toEqual(['3 3']);
});

test('the view stays upright when what one sits in pulls up its nose', () => {
  const g = new Glance();
  g.turn(0, 9, 0, 0);
  expect(g.from(0.8)).toBeCloseTo(1.2);
  g.clear();
  expect(g.from(0.8)).toBe(0.8);
});
