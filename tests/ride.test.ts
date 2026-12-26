// Standing on things that move.
import { expect, test } from 'vitest';
import { Room } from '../engine/room.ts';
import { DEFAULT_LOOK } from '../shared/look.ts';
import type { ClientMsg } from '../shared/protocol.ts';

test('who stands still on a moving floor stays in place on it, also after a jump', async () => {
  const errors: string[] = [];
  const room = await Room.open({
    code: `defineGame({ name: 'T', about: 'x', realm: 'plaza', players: { max: 2 }, duration: 0,
      setup(g) {
        g.lift = g.spawn({ pos: [0, 0.1, 0], size: [4, 0.2, 4], solid: true });
        g.wall = g.spawn({ pos: [0, 0.3, 2], size: [4, 1, 0.1], solid: true });
        g.spawnPoints = [[0.5, 0.3, 0.7]];
      },
      tick(g, dt) {
        if (g.time < 1) return;
        const t = g.time - 1;
        const p = [Math.sin(t) * 6, 0.1 + (1 - Math.cos(t * 0.7)) * 5, t * 4];
        g.lift.moveTo(p, dt);
        g.wall.moveTo(V.add(p, [0, 0.2, 2]), dt);
      } });`,
    match: 't',
    settings: {},
    seed: 1,
    seats: [{ pid: 'p', name: 'Ada', look: DEFAULT_LOOK }],
    send() {},
    onEnd() {},
    onLog: (kind, text) => kind === 'error' && errors.push(text),
  });
  room.connect('p', 'Ada', DEFAULT_LOOK);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const inside = room as any;
  const lift = [...inside.ents.values()][0];
  const me = [...inside.actors.values()][0].c;
  let s = 0;
  const from = () => [me.x - lift.pos[0], me.y - lift.pos[1], me.z - lift.pos[2]];
  let at: number[] = [];
  let jumped = 0;
  for (let k = 0; k < 480; k++) {
    // The network brings the steps in bunches: carrying must not depend on their number.
    const n = [2, 0, 4, 2][k % 4]!;
    const i = Array.from({ length: n }, () => ({ s: ++s, mx: 0, mz: 0, b: k > 300 && k < 310 ? 1 : 0, r: 0, p: 0 }));
    if (n) room.message('p', { t: 'in', i } as unknown as ClientMsg);
    room.tick();
    if (k === 170) at = from();
    if (k <= 170) continue;
    if (k < 300) expect(from()[1]).toBeCloseTo(at[1]!, 1);
    jumped = Math.max(jumped, from()[1]! - at[1]!);
    expect(from()[0]).toBeCloseTo(at[0]!, 1);
    expect(from()[2]).toBeCloseTo(at[2]!, 1);
  }
  expect(lift.pos[2]).toBeGreaterThan(20);
  expect(jumped).toBeGreaterThan(1);
  expect(errors).toEqual([]);
});

test('what is attached to a player stays with them, and is free again where it was', async () => {
  const errors: string[] = [];
  const room = await Room.open({
    code: `defineGame({ name: 'T', about: 'x', realm: 'plaza', players: { max: 2 }, duration: 0,
      setup(g) { g.spawnPoints = [[0, 0, 0]]; g.ball = g.spawn({ shape: 'sphere', solid: true }); },
      start(g) { g.ball.attach(g.players[0], [0, 0.5, -1]); g.after(2, () => g.ball.attach(null)); } });`,
    match: 't',
    settings: {},
    seed: 1,
    seats: [{ pid: 'p', name: 'Ada', look: DEFAULT_LOOK }],
    send() {},
    onEnd() {},
    onLog: (kind, text) => kind === 'error' && errors.push(text),
  });
  room.connect('p', 'Ada', DEFAULT_LOOK);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const inside = room as any;
  const ball = [...inside.ents.values()][0];
  const a = [...inside.actors.values()][0];
  let held = 0;
  let s = 0;
  for (let k = 0; k < 400; k++) {
    const r = k * 0.05;
    room.message('p', { t: 'in', i: [1, 2].map(() => ({ s: ++s, mx: 0, mz: -1, b: 0, r, p: 0 })) } as unknown as ClientMsg);
    room.tick();
    if (!ball.stuck) continue;
    held++;
    expect(ball.v.to).toEqual([a.pub, 0, 0.5, -1]);
    expect(ball.pos[0]).toBeCloseTo(a.c.x - Math.sin(a.yaw), 5);
    expect(ball.pos[1]).toBeCloseTo(a.c.y + 0.5, 5);
    expect(ball.pos[2]).toBeCloseTo(a.c.z - Math.cos(a.yaw), 5);
  }
  expect(held).toBeGreaterThan(30);
  expect(ball.v.to).toBe(null);
  expect(ball.v.p[0]).toBeCloseTo(ball.pos[0], 1);
  expect(Math.hypot(ball.pos[0], ball.pos[2])).toBeGreaterThan(0.5);
  expect(errors).toEqual([]);
});
