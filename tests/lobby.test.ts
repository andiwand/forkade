// The lobby: its pets, its football field, and coming back to where one was.
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { Room } from '../engine/room.ts';
import { DEFAULT_ANIMALS } from '../shared/animals.ts';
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

test('a pet brings back what its person throws', async () => {
  const errors: string[] = [];
  const room = await Room.open({
    code: readFileSync('games/lobby.js', 'utf8'),
    match: null,
    settings: {},
    seed: 4,
    seats: [],
    lobby: true,
    send() {},
    onLog: (kind, text) => kind === 'error' && errors.push(text),
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const inside = room as any;
  const { pet } = DEFAULT_ANIMALS;
  room.connect('p', 'Ada', DEFAULT_LOOK, {}, false, { pet, horse: null });
  const run = (secs: number) => {
    for (let i = 0; i < secs * 30; i++) room.tick();
  };
  run(1);
  const me = [...inside.actors.values()].find((a) => a.pid === 'p');
  // The small one: it lies there, is thrown, and comes back in a mouth.
  const ball = () => [...inside.ents.values()].find((e) => e.v.model === 'ball' && e.size[0] < 0.4);
  const first = ball();
  inside.take(me, first, true);
  run(0.2);
  me.yaw = 0;
  inside.letGo(me, [0, 4, -9]);
  run(0.6);
  let carried = 0;
  let gap = 99;
  for (let i = 0; i < 25 && gap > 5; i++) {
    run(1);
    const b = ball();
    if (b?.stuck) carried++;
    else if (carried && b) gap = Math.hypot(b.pos[0] - me.c.x, b.pos[2] - me.c.z);
  }
  expect(carried).toBeGreaterThan(0);
  expect(gap).toBeLessThan(5);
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

test('who comes back stands where they were, but not on what moves or in what is there now', async () => {
  const errors: string[] = [];
  const room = await Room.open({
    code: `defineGame({
      name: 'L', about: 'x', realm: 'plaza', lobby: true, players: { min: 1, max: 32, fill: 0 }, duration: 0,
      setup(game) {
        game.spawnPoints = [[0, 0.1, 0, 0]];
        game.lift = game.spawn({ pos: [20, 0, 0], size: [4, 0.5, 4], solid: true, color: '#ffffff' });
        game.lift.moveTo([20, 0, 40], 60);
      },
      onData(game) { game.block([-8, 0, 5], [3, 3, 3], '#ffffff'); },
    })`,
    match: null,
    settings: {},
    seed: 1,
    seats: [],
    lobby: true,
    send() {},
    onLog: (kind, text) => kind === 'error' && errors.push(text),
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const inside = room as any;
  const come = () => {
    room.connect('p', 'Ada', DEFAULT_LOOK);
    room.tick();
    room.tick();
    return inside.players.find((a: { pid: string }) => a.pid === 'p');
  };
  const rest = (n = 20) => {
    for (let i = 0; i < n; i++) room.tick();
  };
  const at = (a: { c: { x: number; z: number }; yaw: number }) => [a.c.x, a.c.z, a.yaw].map((v) => Math.round(v * 100) / 100);
  let me = come();
  expect(at(me)).toEqual([0, 0, 0]);
  Object.assign(me.c, { x: -8, z: 5 });
  me.yaw = 1.2;
  rest();
  room.disconnect('p');
  rest();
  me = come();
  expect(at(me)).toEqual([-8, 5, 1.2]);
  // On the lift, which is somewhere else by then: back to the last place on the ground.
  const lift = [...inside.ents.values()][0];
  Object.assign(me.c, { x: lift.pos[0], y: 0.6, z: lift.pos[2] });
  rest();
  expect(me.c.on).toBe(lift.id);
  room.disconnect('p');
  rest();
  me = come();
  expect(at(me)).toEqual([-8, 5, 1.2]);
  // Something was built there: then it is the entrance.
  rest();
  room.disconnect('p');
  room.tell('games', []);
  rest();
  expect(at(come())).toEqual([0, 0, 0]);
  expect(errors).toEqual([]);
});
