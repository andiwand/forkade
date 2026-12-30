// A match that somebody has stopped, and what one takes on the way with a ride.
import { expect, test } from 'vitest';
import { Room } from '../engine/room.ts';
import { DEFAULT_LOOK } from '../shared/look.ts';
import type { ClientMsg } from '../shared/protocol.ts';

async function play(code: string, lobby = false) {
  const errors: string[] = [];
  const room = await Room.open({
    code: `defineGame({ name: 'T', about: 'x', realm: 'plaza', players: { min: 1, max: 4 }, ${code} });`,
    match: 't',
    settings: {},
    seed: 1,
    lobby,
    seats: ['a', 'b'].map((pid) => ({ pid, name: pid === 'a' ? 'Ada' : 'Bo', look: DEFAULT_LOOK })),
    send() {},
    onEnd() {},
    onLog: (kind, text) => kind === 'error' && errors.push(text),
  });
  for (const p of ['a', 'b']) room.connect(p, p === 'a' ? 'Ada' : 'Bo', DEFAULT_LOOK);
  let s = 0;
  const run = (secs: number, mz = 0) => {
    for (let i = 0; i < secs * 30; i++) {
      s += 2;
      for (const p of ['a', 'b']) room.message(p, { t: 'in', i: [1, 2].map((k) => ({ s: s + k, mx: 0, mz, b: 0, r: 0, p: 0 })) } as unknown as ClientMsg);
      room.tick();
    }
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const inside = room as any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const me = (pid: string) => inside.players.find((a: any) => a.pid === pid);
  return { room, inside, errors, run, me };
}

test('a pause stops everything for everybody, and anybody can end it', async () => {
  const { room, inside, errors, run, me } = await play(`setup(g) { g.state.n = 0; g.state.t = g.spawn({ pos: [9, 0, 0] }); },
    start(g) { g.state.t.moveTo([9, 40, 0], 100); }, onAction(g) { g.state.n++; }, tick(g) { g.state.t.label = 'n' + g.state.n; }`);
  const lift = () => [...inside.ents.values()][0];
  run(5, -1);
  room.message('a', { t: 'pause', on: true });
  const was = [inside.time, me('a').c.z, me('b').c.z, lift().pos[1]];
  room.message('b', { t: 'act', n: 'ability' });
  run(20, -1);
  expect(room.paused).toEqual({ by: 'Ada', left: null });
  expect([inside.time, me('a').c.z, me('b').c.z, lift().pos[1]]).toEqual(was);
  room.message('b', { t: 'pause', on: false });
  run(1.2);
  expect(room.paused?.left).toBe(2);
  expect(inside.time).toBe(was[0]);
  run(3, -1);
  expect(room.paused).toBeNull();
  expect(inside.time).toBeGreaterThan(was[0]!);
  // Nothing that was pressed in the meantime, and nobody has jumped ahead.
  expect(lift().v.label).toBe('n0');
  expect(Math.abs(me('a').c.z - was[1]!)).toBeLessThan(12);
  expect(errors).toEqual([]);
});

test('a pause ends when who asked for it leaves, and after ten minutes, and a lobby has none', async () => {
  const { room, run } = await play('');
  run(5);
  room.message('a', { t: 'pause', on: true });
  room.disconnect('a');
  run(5);
  expect(room.paused).toBeNull();
  run(6);
  room.message('b', { t: 'pause', on: true });
  run(595);
  expect(room.paused).not.toBeNull();
  run(10);
  expect(room.paused).toBeNull();
  const lobby = await play('', true);
  lobby.run(5);
  lobby.room.message('a', { t: 'pause', on: true });
  expect(lobby.room.paused).toBeNull();
});

test('a prize is taken from a little beside it, and with the width of what one rides', async () => {
  const at = async (more: string, ride: string, x: number) => {
    const { inside, run, me, errors } = await play(`setup(g) { g.spawn({ pos: [0, 0, 0], size: [1, 1, 1], solid: false, touch: true, ${more} }); },
      start(g) { ${ride} }, onTouch(g, { thing }) { thing.label = 'got'; }`);
    run(4);
    Object.assign(me('a').c, { x, y: 0, z: 0 });
    Object.assign(me('b').c, { x: 20, z: 20 });
    run(0.2);
    expect(errors).toEqual([]);
    return [...inside.ents.values()][0].v.label === 'got';
  };
  // Half of the box and half of who walks are 0.85 m, a car has 0.4 m more, and what floats another 0.4 m.
  expect([await at('', '', 0.8), await at('', '', 1.1)]).toEqual([true, false]);
  expect([await at('bob: 0.1,', '', 1.1), await at('bob: 0.1,', '', 1.4)]).toEqual([true, false]);
  expect([await at('', "g.players[0].ride = 'drive';", 1.15), await at('', "g.players[0].ride = 'drive';", 1.4)]).toEqual([true, false]);
  expect([await at('touch: 1,', '', 1.7), await at('touch: 1,', '', 2)]).toEqual([true, false]);
});
