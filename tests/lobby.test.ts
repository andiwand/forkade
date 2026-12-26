// The football field in the lobby.
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { Room } from '../engine/room.ts';

test('the ball stays in the field, and stands still after a goal', async () => {
  const errors: string[] = [];
  const room = await Room.open({
    code: readFileSync('games/lobby.js', 'utf8'),
    match: 'l',
    settings: {},
    seed: 3,
    seats: [],
    send() {},
    onEnd() {},
    onLog: (kind, text) => kind === 'error' && errors.push(text),
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const inside = room as any;
  const ball = [...inside.ents.values()].find((e) => e.v.model === 'ball');
  let goals = 0;
  for (let kick = 0; kick < 90; kick++) {
    const a = kick * 2.4;
    inside.kick(ball, [Math.sin(a) * 22, kick % 9, Math.cos(a) * 22], null);
    for (let i = 0; i < 40; i++) {
      const z = ball.pos[2];
      room.tick();
      expect(Math.abs(ball.pos[0] - 23)).toBeLessThan(5);
      expect(Math.abs(ball.pos[2] - 6)).toBeLessThan(9);
      if (Math.abs(ball.pos[2] - z) < 3) continue;
      goals++;
      expect(Math.hypot(ball.loose.vx, ball.loose.vz)).toBe(0);
    }
  }
  expect(goals).toBeGreaterThan(2);
  expect(errors).toEqual([]);
}, 60_000);
