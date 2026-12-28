import { expect, test } from 'vitest';
import { Room } from '../engine/room.ts';
import { Raw } from '../engine/view.ts';
import { DEFAULT_LOOK } from '../shared/look.ts';
import { stepChar, type CharState } from '../shared/physics.ts';
import type { ClientMsg, MeState, ServerMsg } from '../shared/protocol.ts';

async function play(code: string) {
  const got: MeState[] = [];
  const paces: number[] = [];
  const errors: string[] = [];
  const room = await Room.open({
    code: `defineGame({ name: 'T', about: 'x', realm: 'plaza', players: { min: 1, max: 1 }, counts: 1, ${code} });`,
    match: 't',
    settings: {},
    seed: 1,
    seats: [{ pid: 'p', name: 'Ada', look: DEFAULT_LOOK }],
    send: (_, m) => {
      const s = m instanceof Raw ? (JSON.parse(m.json) as ServerMsg) : m;
      if (s.t === 's' && s.me) got.push(s.me);
      if (s.t === 's' && s.w?.pace) paces.push(s.w.pace);
    },
    onEnd() {},
    onLog: (kind, text) => kind === 'error' && errors.push(text),
  });
  room.connect('p', 'Ada', DEFAULT_LOOK);
  let s = 0;
  const step = (mz: number) => {
    room.message('p', { t: 'in', i: [0, 1].map(() => ({ s: ++s, mx: 0, mz, b: 0, r: 0, p: 0 })) } as unknown as ClientMsg);
    room.tick();
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { room, inside: room as any, got, paces, errors, step };
}

test('slow motion slows down time, things and characters alike, and ends by itself', async () => {
  const r = await play(`setup(game) { game.state.lift = game.spawn({ pos: [9, 0, 0] }); },
    start(game) { game.after(1, () => { game.slow(0.25, 2); game.state.lift.moveTo([9, 4, 0], 1); }); }`);
  const a = [...r.inside.actors.values()][0];
  const lift = [...r.inside.ents.values()][0];
  for (let k = 0; k < 45; k++) r.step(-1);
  const [z, time] = [a.c.z, r.inside.time];
  for (let k = 0; k < 30; k++) r.step(-1);
  // One second on the wall is a quarter of one in the world.
  expect(r.inside.time - time).toBeCloseTo(0.25, 2);
  expect(z - a.c.z).toBeGreaterThan(0.7);
  expect(z - a.c.z).toBeLessThan(1);
  expect(lift.pos[1]).toBeGreaterThan(1);
  expect(lift.pos[1]).toBeLessThan(3);
  for (let k = 0; k < 40; k++) r.step(-1);
  expect(r.paces.at(-1)).toBe(1);
  expect(Math.min(...r.paces)).toBe(0.25);
  expect(lift.pos[1]).toBe(4);
  expect(r.errors).toEqual([]);
  r.room.close();
});

test('the browser knows where one is in slow motion', async () => {
  const r = await play('start(game) { game.slow(0.3); }');
  for (let k = 0; k < 60; k++) r.step(-1);
  const [old, now] = [r.got.at(-21)!, r.got.at(-1)!];
  expect(old.params.pace).toBe(0.3);
  const [x, y, z, vx, vy, vz, ground, air, on, fx, fz] = old.s;
  const c: CharState = { x, y, z, vx, vy, vz, ground: !!ground, air, on, fx, fz, yaw: 0, nose: 0, tank: 1, loop: 0 };
  for (let s = old.ack; s < now.ack; s++) stepChar(c, { mx: 0, mz: -1, jump: false, sprint: false, yaw: 0 }, old.params, r.inside.world);
  expect(Math.hypot(c.x - now.s[0], c.z - now.s[2])).toBeLessThan(0.01);
  r.room.close();
});
