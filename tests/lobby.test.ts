// The lobby: its pets, its football field, and coming back to where one was.
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { Room } from '../engine/room.ts';
import { DEFAULT_ANIMALS } from '../shared/animals.ts';
import { DEFAULT_LOOK } from '../shared/look.ts';

test('a pet comes, changes and goes with its person', async () => {
  const errors: string[] = [];
  const room = await Room.open({
    code: readFileSync('games/lobby.ts', 'utf8'),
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
        style: { ears: 'pointed' as const, tail: 'straight' as const, wears: 'nothing' as const, horn: 'none' as const, mane: 'plain' as const },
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

test('a cat leaves the ball to the dogs', async () => {
  const { errors, inside, run, me, put } = await visit(4, ['a']);
  const { pet } = DEFAULT_ANIMALS;
  inside.setLook('a', DEFAULT_LOOK, 'Ada', { pet: { ...pet, look: { ...pet.look, model: 'cat' } }, horse: null });
  put('a', 0, 0.3, 5);
  run(60);
  const ball = [...inside.ents.values()].find((e) => e.v.model === 'ball' && e.size[0] < 0.4);
  const by = new Set<string>();
  for (let r = 0; r < 6; r++) {
    if (!ball.stuck && !ball.holder) {
      inside.matter.take(me('a'), ball, true);
      run(2);
      inside.matter.letGo(me('a'), [Math.sin(r) * 6, 4, Math.cos(r) * 6]);
    }
    for (let i = 0; i < 30 * 14; i++) {
      run(1);
      const mouth = ball.stuck?.a;
      if (!mouth) continue;
      for (const e of inside.ents.values()) if (e !== ball && e.stuck?.a === mouth) by.add(e.v.model);
    }
  }
  expect(by.size).toBeGreaterThan(0);
  expect(by.has('cat')).toBe(false);
  expect(errors).toEqual([]);
}, 60_000);

test('the balls lie in their bucket, and a forgotten one is back in it after a while', async () => {
  const { errors, inside, run, me, put } = await visit(4, ['a']);
  put('a', 0, 0.3, 5);
  run(60);
  const ents = [...inside.ents.values()];
  const balls = ents.filter((e) => e.v.model === 'ball' && e.size[0] < 0.4);
  const bucket = ents.find((e) => e.v.model === 'bucket' && e.size[0] > 0.7);
  const inIt = () => balls.filter((b) => Math.hypot(b.pos[0] - bucket.pos[0], b.pos[2] - bucket.pos[2]) < 0.4 && b.pos[1] > 0.4).length;
  expect([balls.length, inIt()]).toEqual([3, 3]);
  // Let go and not thrown: no dog goes for it.
  inside.matter.take(me('a'), balls[0], true);
  run(5);
  inside.matter.letGo(me('a'));
  run(60);
  expect(inIt()).toBe(2);
  run(30 * 60);
  expect(inIt()).toBe(3);
  expect(errors).toEqual([]);
}, 60_000);

test('a pet brings back what its person throws', async () => {
  const errors: string[] = [];
  const room = await Room.open({
    code: readFileSync('games/lobby.ts', 'utf8'),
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
  inside.matter.take(me, first, true);
  run(0.2);
  me.yaw = 0;
  inside.matter.letGo(me, [0, 4, -9]);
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
    code: readFileSync('games/lobby.ts', 'utf8'),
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
    inside.matter.kick(ball, [Math.sin(a) * 22, kick % 9, Math.cos(a) * 22], null);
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

/** A lobby with people in it, who walk where `go` says. */
const visit = async (seed: number, people: string[]) => {
  const errors: string[] = [];
  const room = await Room.open({
    code: readFileSync('games/lobby.ts', 'utf8'),
    match: null,
    settings: {},
    seed,
    seats: [],
    lobby: true,
    send() {},
    onLog: (kind, text) => kind === 'error' && errors.push(text),
  });
  for (const p of people) room.connect(p, p, DEFAULT_LOOK, {}, false, DEFAULT_ANIMALS);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const inside = room as any;
  let s = 0;
  const run = (n: number, go: Record<string, [number, number]> = {}) => {
    for (let i = 0; i < n; i++) {
      for (const a of inside.players) {
        const [mx, mz] = go[a.pid] ?? [0, 0];
        room.message(a.pid, { t: 'in', y: a.pub, k: 0, i: [1, 2].map((k) => ({ s: s + k, mx, mz, b: 0, r: a.yaw, p: 0 })) });
      }
      s += 2;
      room.tick();
    }
  };
  const me = (p: string) => inside.players.find((a: { pid: string }) => a.pid === p);
  const put = (p: string, x: number, y: number, z: number) => Object.assign(me(p).c, { x, y, z, vx: 0, vy: 0, vz: 0, on: 0, ground: false });
  const model = (name: string) => [...inside.ents.values()].filter((e) => e.v.model === name);
  return { errors, inside, run, me, put, model };
};

test('the Ferris wheel takes somebody all the way around, and stands still only at the platform', async () => {
  const { errors, run, me, put, model } = await visit(3, ['a']);
  run(5);
  put('a', 25.6, 0.6, 25.5);
  const [cabin] = model('gondola');
  let [high, stops, still] = [0, 0, 0];
  for (let i = 0; i < 30 * 60; i++) {
    const { pos } = cabin;
    run(1);
    const c = me('a').c;
    expect(Math.hypot(c.x - cabin.pos[0], c.y - cabin.pos[1] - 0.16, c.z - cabin.pos[2])).toBeLessThan(0.2);
    high = Math.max(high, c.y);
    const moved = Math.hypot(cabin.pos[1] - pos[1], cabin.pos[2] - pos[2]) > 1e-4;
    if (moved && still && still < 30) stops++;
    still = moved ? 0 : still + 1;
  }
  expect(high).toBeGreaterThan(13);
  expect(stops).toBe(0);
  expect(errors).toEqual([]);
}, 60_000);

test('a squirrel that is frightened on its way down climbs up again', async () => {
  const { errors, run, put, model } = await visit(2, ['a', 'b']);
  run(5);
  const squirrels = model('squirrel');
  let fast = 0;
  let up = 0;
  for (let t = 0; t < 4000; t++) {
    if (t % 3000 === 900) put('a', -32, 0.1, 30);
    if (t % 3000 === 0) put('a', 0, 0.3, 5);
    const before = squirrels.map((e) => e.pos);
    run(1, t % 3000 < 900 ? {} : { a: [Math.sin(t / 200), Math.cos(t / 150)] });
    squirrels.forEach((e, i) => {
      fast = Math.max(fast, Math.hypot(...[0, 1, 2].map((k) => e.pos[k] - before[i][k])) * 30);
      up = Math.max(up, e.pos[1]);
    });
  }
  expect(up).toBeGreaterThan(1);
  expect(fast).toBeLessThan(9);
  expect(errors).toEqual([]);
}, 60_000);

test('only one animal goes for the ball, and none takes it from another or out of a hand', async () => {
  const { errors, inside, run, me, put } = await visit(4, ['a', 'b']);
  put('a', 0, 0.3, 5);
  put('b', 3, 0.3, 5);
  run(60);
  const ball = [...inside.ents.values()].find((e) => e.v.model === 'ball' && e.size[0] < 0.4);
  let [taken, carried] = [0, 0];
  for (let r = 0; r < 12; r++) {
    for (const p of ['a', 'b']) {
      if (ball.stuck || ball.holder) continue;
      inside.matter.take(me(p), ball, true);
      run(2);
      me(p).yaw = r;
      inside.matter.letGo(me(p), [Math.sin(r) * 7, 4, Math.cos(r) * 7]);
      run(10);
    }
    let had = null;
    for (let i = 0; i < 30 * 14; i++) {
      run(1);
      const by = ball.stuck?.a ?? null;
      if (by) carried++;
      if (had && by && by !== had) taken++;
      had = by;
      if (by || ball.holder || i % 90 !== 45 || !ball.v.carry) continue;
      inside.matter.take(me('a'), ball, true);
      run(68);
      if (ball.holder === me('a')) inside.matter.letGo(me('a'), [0, 3, -6]);
      else taken++;
    }
  }
  expect(carried).toBeGreaterThan(100);
  expect(taken).toBe(0);
  expect(errors).toEqual([]);
}, 60_000);

test('animals are stroked now and then, and eat out of a hand and from the ground', async () => {
  const errors: string[] = [];
  const room = await Room.open({
    code: readFileSync('games/lobby.ts', 'utf8'),
    match: null,
    settings: {},
    seed: 5,
    seats: [],
    lobby: true,
    send() {},
    onLog: (kind, text) => kind === 'error' && errors.push(text),
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const inside = room as any;
  room.connect('p', 'Ada', DEFAULT_LOOK, {}, false, { pet: DEFAULT_ANIMALS.pet, horse: null });
  const run = (secs: number) => {
    for (let i = 0; i < secs * 30; i++) room.tick();
  };
  run(1);
  const me = [...inside.actors.values()].find((a) => a.pid === 'p');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const find = (ok: (v: any) => boolean) => [...inside.ents.values()].find((e) => ok(e.v));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const use = (e: any) => {
    inside.events.push(['use', me.id, e.id]);
    run(0.2);
  };
  // A horse, at its head: once, and then not for a while.
  const head = find((v) => v.use === 'Pet' && v.shape === 'none');
  use(head);
  expect(head.v.use).toBeNull();
  run(11);
  expect(head.v.use).toBe('Pet');
  // Out of the hand. Taking a second one replaces nothing.
  const basket = find((v) => v.use === 'Take a carrot');
  use(basket);
  expect(me.hold?.v.model).toBe('carrot');
  use(basket);
  use(head);
  expect(me.hold).toBeNull();
  expect(head.v.use).toBe('Pet');
  // Each has its own food: a horse does not take a biscuit, and nobody rides off instead.
  const biscuits = find((v) => v.use === 'Take a biscuit');
  use(biscuits);
  use(head);
  expect(me.hold?.v.model).toBe('biscuit');
  // From the ground: the dog runs for it.
  const snack = me.hold;
  inside.matter.letGo(me, [0, 4, -6]);
  run(12);
  expect(inside.ents.has(snack.id)).toBe(false);
  // But no dog, cat, squirrel or bird eats a carrot.
  use(basket);
  const carrot = me.hold;
  inside.matter.letGo(me, [0, 4, -6]);
  run(12);
  expect(inside.ents.has(carrot.id)).toBe(true);
  expect(errors).toEqual([]);
}, 60_000);
