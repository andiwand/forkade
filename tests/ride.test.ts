// Standing on things that move, and sitting in them.
import { expect, test } from 'vitest';
import { Room } from '../engine/room.ts';
import { DEFAULT_LOOK } from '../shared/look.ts';
import { BTN, type ClientMsg } from '../shared/protocol.ts';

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

const ride = async (body: string) => {
  const errors: string[] = [];
  const room = await Room.open({
    code: `defineGame({ name: 'T', about: 'x', realm: 'plaza', players: { max: 2 }, duration: 0, ${body} });`,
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
  const me = () => [...inside.actors.values()][0].c;
  let s = 0;
  const tick = (o: { mx?: number; mz?: number; b?: number } = {}) => {
    room.message('p', { t: 'in', i: [1, 2].map(() => ({ s: ++s, mx: 0, mz: 0, b: 0, r: 0, p: 0, ...o })) } as unknown as ClientMsg);
    room.tick();
  };
  const things = [...inside.ents.values()];
  for (let k = 0; k < 130; k++) tick();
  return { errors, me, tick, things, room };
};
/** Where p is, seen from a thing that has turned. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const seen = (e: any, p: { x: number; z: number }) => {
  const [x, z, c, s] = [p.x - e.pos[0], p.z - e.pos[2], Math.cos(e.yaw), Math.sin(e.yaw)];
  return [x * c - z * s, x * s + z * c];
};

test('a floor that turns takes people, loose things and its parts around', async () => {
  const { errors, me, tick, things } = await ride(`
    setup(g) {
      g.disc = g.spawn({ shape: 'cyl', pos: [0, 0.1, 0], size: [12, 0.2, 12], solid: true });
      g.spawn({ on: g.disc, pos: [4, 0.3, 0], size: [1, 1, 1], turn: 45, solid: true });
      g.spawn({ pos: [0, 0.3, 3], size: [0.5, 0.5, 0.5], loose: true, bounce: 0 });
      g.spawnPoints = [[-3, 0.3, 0]];
    },
    tick(g, dt) { if (g.time > 0.5) g.disc.moveTo([Math.sin(g.time) * 2, 0.1, 0], dt, (g.time - 0.5) * 40); }`);
  const [disc, part, box] = things;
  const at = seen(disc, me());
  const lies = seen(disc, box.loose);
  for (let k = 0; k < 400; k++) {
    tick({ b: k > 200 && k < 206 ? 1 : 0 });
    seen(disc, me()).forEach((v, i) => expect(v).toBeCloseTo(at[i]!, 1));
    seen(disc, box.loose).forEach((v, i) => expect(v).toBeCloseTo(lies[i]!, 1));
    const p = seen(disc, { x: part.pos[0], z: part.pos[2] });
    expect(p[0]).toBeCloseTo(4, 1);
    expect(p[1]).toBeCloseTo(0, 1);
    expect(part.yaw - disc.yaw).toBeCloseTo(Math.PI / 4, 2);
  }
  expect(disc.yaw).toBeGreaterThan(9);
  expect(errors).toEqual([]);
});

test('a long turn takes the parts around in a bow, and the turn is known in the script', async () => {
  const { errors, tick, things } = await ride(`
    setup(g) {
      g.a = g.spawn({ pos: [0, 5, 0], size: [1, 1, 1] });
      g.b = g.spawn({ on: g.a, pos: [3, 5, 0], size: [1, 1, 1] });
      g.c = g.spawn({ on: g.b, pos: [3, 6, 1], size: [1, 1, 1] });
    },
    start(g) {
      g.a.moveTo([10, 5, 0], 3, 180);
      g.after(1.5, () => { if (Math.abs(g.a.turn - 90) > 4) throw new Error('turn ' + g.a.turn); });
      g.after(3.5, () => {
        const near = (p, q) => { if (V.dist(p, q) > 0.03) throw new Error(JSON.stringify([p, q])); };
        near(g.b.pos, [7, 5, 0]);
        near(g.c.pos, [7, 6, -1]);
        g.a.turn = 0;
        near(g.b.pos, [13, 5, 0]);
        near(g.c.pos, [13, 6, 1]);
      });
    }`);
  const [a, b] = things;
  for (let k = 0; k < 120; k++) {
    tick();
    expect(Math.hypot(b.pos[0] - a.pos[0], b.pos[2] - a.pos[2])).toBeCloseTo(3, 2);
  }
  expect(errors).toEqual([]);
});

test('who leaves a train keeps its speed, and a halt throws nobody off', async () => {
  const game = `
    setup(g) {
      g.train = g.spawn({ pos: [0, 1.5, 0], size: [4, 0.5, 60], solid: true });
      g.spawnPoints = [[0, 2, 0]];
    },
    tick(g, dt) { if (g.time > 0.5 && g.time < 5) g.train.moveTo([0, 1.5, (g.time - 0.5) * 8], dt); }`;
  // Stepping off to the side: on in the direction of the train.
  const a = await ride(game);
  let left = NaN;
  for (let k = 0; k < 60; k++) {
    a.tick({ mx: 1 });
    if (Number.isNaN(left) && !a.me().ground) left = a.me().z;
  }
  expect(a.me().y).toBe(0);
  expect(a.me().z - left).toBeGreaterThan(3);
  expect(a.errors).toEqual([]);
  // Standing until it stops.
  const b = await ride(game);
  const at = b.me().z - b.things[0].pos[2];
  for (let k = 0; k < 90; k++) b.tick();
  expect(b.me().z - b.things[0].pos[2]).toBeCloseTo(at, 1);
});

test('a thing that is dropped on a train stays there', async () => {
  const { me, tick, things } = await ride(`
    setup(g) {
      g.train = g.spawn({ pos: [0, 0.1, 0], size: [4, 0.2, 60], solid: true });
      g.box = g.spawn({ pos: [0, 0.3, -1], size: [0.4, 0.4, 0.4], carry: true, bounce: 0 });
      g.spawnPoints = [[0, 0.4, 0]];
    },
    tick(g, dt) { if (g.time > 0.3) g.train.moveTo([0, 0.1, (g.time - 0.3) * 6], dt); }`);
  const box = things[1];
  expect(box.pos[2] - me().z).toBeCloseTo(-1, 1);
  tick({ b: BTN.use });
  for (let k = 0; k < 10; k++) tick();
  expect(box.holder).toBeTruthy();
  tick({ b: BTN.use });
  for (let k = 0; k < 60; k++) tick();
  expect(box.holder).toBeNull();
  expect(Math.abs(box.pos[2] - me().z)).toBeLessThan(1.5);
});

test('a car goes where it points to, a helicopter hangs in the air, and a parachute brakes', async () => {
  const errors: string[] = [];
  const room = await Room.open({
    code: `defineGame({ name: 'T', about: 'x', realm: 'plaza', players: { max: 2 }, duration: 0,
      setup(g) { g.world({ move: { speed: 12 } }); g.spawnPoints = [[0, 0, 0, 90]]; },
      start(g) { g.players[0].ride = 'drive'; g.after(4, () => { g.players[0].teleport([0, 0, 0], 0); g.players[0].ride = 'fly'; });
        g.after(8, () => { g.players[0].ride = 'glide'; }); g.after(12, () => { g.players[0].ride = 'rocket'; }); } });`,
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
  const a = [...(room as any).actors.values()][0];
  let s = 0;
  const go = (secs: number, o: object) => {
    for (let k = 0; k < secs * 30; k++) {
      room.message('p', { t: 'in', i: [0, 1].map(() => ({ s: ++s, mx: 0, mz: 0, b: 0, r: 0, p: 0, ...o })) } as unknown as ClientMsg);
      room.tick();
    }
  };
  // The fourth number of the place is the turn.
  room.tick();
  expect(a.yaw).toBeCloseTo(Math.PI / 2, 2);
  while (a.ride !== 'drive') go(0.1, { r: Math.PI / 2 });
  go(0.2, { r: Math.PI / 2 });
  // Sideways does nothing, and nobody turns around at once.
  go(0.5, { mz: 1, r: Math.PI / 2 });
  expect(Math.hypot(a.c.x, a.c.z)).toBeLessThan(0.1);
  go(0.1, { r: -Math.PI / 2 });
  expect(Math.abs(a.yaw)).toBeGreaterThan(1);
  go(1.5, { mx: 1, r: -Math.PI / 2 });
  go(0.5, { mx: 1, r: -Math.PI / 2 });
  expect(a.c.vx).toBeGreaterThan(5);
  expect(Math.abs(a.c.vz)).toBeLessThan(1);
  while (a.ride !== 'fly') go(0.1, {});
  go(2, { b: BTN.jump });
  const high = a.c.y;
  expect(high).toBeGreaterThan(6);
  go(1, {});
  const hangs = a.c.y;
  go(0.7, {});
  expect(a.c.y).toBeCloseTo(hangs, 0);
  while (a.ride !== 'glide') go(0.1, {});
  go(1, {});
  expect(a.c.vy).toBeCloseTo(-2.6, 1);
  // What there is not is no ride.
  while (a.ride) go(0.1, {});
  expect(errors).toEqual([]);
});
