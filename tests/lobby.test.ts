// The football field in the lobby.
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { Room } from '../engine/room.ts';
import { DEFAULT_LOOK } from '../shared/look.ts';

test('a pet comes, changes and goes with its person', async () => {
  const errors: string[] = [];
  const room = await Room.open({
    code: readFileSync('games/lobby.js', 'utf8'),
    match: null,
    settings: {},
    seed: 3,
    seats: [],
    lobby: true,
    send() {},
    onLog: (kind, text) => kind === 'error' && errors.push(text),
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const inside = room as any;
  const cats = () => [...inside.ents.values()].filter((e) => e.v.use === 'Pet Tofu').map((e) => e.v.color);
  const npcs = () => [...inside.actors.values()].filter((a) => a.npc).length;
  const tick = () => {
    for (let i = 0; i < 40; i++) room.tick();
  };
  const pet = (color: string, follows = true) => ({
    horse: null,
    pet: {
      name: 'Tofu',
      follows,
      look: {
        model: 'cat' as const,
        color,
        color2: '#ffffff',
        color3: '#ff0000',
        style: { ears: 'pointed' as const, tail: 'straight' as const, wears: 'nothing' as const },
      },
    },
  });
  tick();
  const before = npcs();
  room.connect('p', 'Ada', DEFAULT_LOOK, {}, false, pet('#111111'));
  tick();
  expect([cats(), npcs()]).toEqual([['#111111'], before + 1]);
  room.setLook('p', DEFAULT_LOOK, 'Ada', pet('#222222'));
  tick();
  expect([cats(), npcs()]).toEqual([['#222222'], before + 1]);
  room.setLook('p', DEFAULT_LOOK, 'Ada', pet('#222222', false));
  tick();
  expect([cats(), npcs()]).toEqual([[], before]);
  room.setLook('p', DEFAULT_LOOK, 'Ada', pet('#222222'));
  tick();
  expect([cats(), npcs()]).toEqual([['#222222'], before + 1]);
  room.disconnect('p');
  tick();
  expect([cats(), npcs()]).toEqual([[], before]);
  expect(errors).toEqual([]);
}, 60_000);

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
      expect(Math.abs(ball.pos[0] - 24)).toBeLessThan(5);
      expect(Math.abs(ball.pos[2])).toBeLessThan(9);
      if (Math.abs(ball.pos[2] - z) < 3) continue;
      goals++;
      expect(Math.hypot(ball.loose.vx, ball.loose.vz)).toBe(0);
    }
  }
  expect(goals).toBeGreaterThan(2);
  expect(errors).toEqual([]);
}, 60_000);
