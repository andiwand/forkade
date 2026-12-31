// Over the Hill: the hill can be climbed, who is beaten rolls down, and shields hold what comes from the front.
import { expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { Room } from '../engine/room.ts';
import { rayBall } from '../engine/shots.ts';
import { DEFAULT_LOOK } from '../shared/look.ts';
import type { Vec3 } from '../shared/physics.ts';
import { BTN, type ClientMsg } from '../shared/protocol.ts';

/** Two people, and `more` that is put into the script to set the scene. */
const play = async (more: string) => {
  const errors: string[] = [];
  const code = readFileSync('games/over-the-hill.ts', 'utf8').replace('  start(game) {', '  start(game) {\n' + more);
  const room = await Room.open({
    code,
    match: 't',
    settings: {},
    seed: 1,
    seats: ['p', 'q'].map((pid) => ({ pid, name: pid, look: DEFAULT_LOOK })),
    send() {},
    onEnd() {},
    onLog: (kind, text) => kind === 'error' && errors.push(text),
  });
  for (const p of ['p', 'q']) room.connect(p, p, DEFAULT_LOOK);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const inside = room as any;
  const steps: Record<string, number> = { p: 0, q: 0 };
  const tick = (n: number, o: Record<string, object> = {}) => {
    for (; n > 0; n--) {
      for (const p of ['p', 'q']) {
        const i = [1, 2].map(() => ({ s: ++steps[p]!, mx: 0, mz: 0, b: 0, r: 0, p: 0, ...o[p] }));
        room.message(p, { t: 'in', i } as unknown as ClientMsg);
      }
      room.tick();
    }
  };
  tick(125);
  const [p, q] = [...inside.actors.values()];
  const far = (a: { c: { x: number; z: number } }) => Math.hypot(a.c.x, a.c.z);
  const things = (model: string) => [...inside.ents.values()].filter((e) => e.v.model === model);
  return { errors, tick, p, q, far, things };
};
const at = (p: string, q: string) => `const [p, q] = game.players; p.teleport(${p}, 0); q.teleport(${q}, 0);`;

test('one runs up the hill, and gets points each second at the top', async () => {
  const { errors, tick, p, far } = await play(at('[2, 0.1, 21]', '[-22, 0.1, 0]'));
  tick(130, { p: { mz: -1 } });
  expect(far(p)).toBeLessThan(4.5);
  expect(p.c.y).toBeGreaterThan(5.3);
  tick(90);
  expect(p.score).toBeGreaterThanOrEqual(4);
  expect(errors).toEqual([]);
});

test('some blows, and the king rolls all the way down', async () => {
  // p stands at +z of q and looks to -z.
  const { errors, tick, p, q, far } = await play(
    at('[0, 6.1, 1]', '[0, 6.1, -0.6]') + 'game.every(0.1, () => { if (!q.data.roll && q.hp > 1 && !q.wait("fresh")) q.teleport([0, 6.1, -0.6], 0); });',
  );
  for (let i = 0; i < 4; i++) {
    tick(2, { p: { b: BTN.primary } });
    if (i < 3) tick(24);
  }
  expect(q.stun).toBeGreaterThan(0);
  tick(75);
  expect(far(q)).toBeGreaterThan(18);
  expect(q.c.y).toBeLessThan(0.5);
  tick(20);
  expect(q.stun).toBe(0);
  expect(q.hp).toBe(100);
  expect(p.score).toBeGreaterThan(1);
  expect(errors).toEqual([]);
});

test('an arrow stays in a shield that is up, and hurts who holds it down', async () => {
  const shots =
    at('[0, 0.1, 24]', '[4, 0.1, 24]') +
    'q.teleport([8, 0.1, 24], 90); p.teleport([0, 0.1, 24], -90); game.after(1, () => game.shoot(p, V.add(q.pos, [0, 0.9, 0])));';
  const open = await play(shots);
  open.tick(50, { q: { r: Math.PI / 2 } });
  expect(open.q.hp).toBeLessThan(100);
  const up = await play(shots);
  up.tick(50, { q: { r: Math.PI / 2, b: BTN.secondary } });
  expect(up.q.hp).toBe(100);
  const [arrow] = up.things('arrow');
  expect(Math.hypot(arrow.pos[0] - up.q.c.x, arrow.pos[2] - up.q.c.z)).toBeLessThan(1.2);
  // It goes where they go.
  up.tick(40, { q: { mx: 1, r: Math.PI / 2, b: BTN.secondary } });
  expect(Math.hypot(arrow.pos[0] - up.q.c.x, arrow.pos[2] - up.q.c.z)).toBeLessThan(1.2);
  expect([...open.errors, ...up.errors]).toEqual([]);
});

test('the king rolls a barrel over who comes up, and who is no king has none', async () => {
  const { errors, tick, q, things } = await play(at('[0, 6.1, 0]', '[0, 4, -9]') + 'game.after(4, () => { this.barrel(game, q); this.barrel(game, p); });');
  tick(123);
  expect(things('keg').length).toBe(1);
  tick(40);
  expect(q.pose === 'curl' || q.stun > 0).toBe(true);
  tick(150);
  expect(things('keg').length).toBe(0);
  expect(errors).toEqual([]);
});

test('one aims past a hill that is the top of a large ball, and at the hill itself', () => {
  const ball = (o: Vec3, d: Vec3) => rayBall([0, -54, 0], [60, 60, 60], 0.4, o, d);
  // Above it and beside it, but in the box around it.
  expect(ball([0, 7, 0], [0, 0, -1])).toBeNull();
  expect(ball([17, 3, 17], [-0.7, 0.7, 0])).toBeNull();
  expect(ball([0, 7, 0], [0, -1, 0])).toBeCloseTo(1);
  expect(ball([40, -24, 0], [-1, 0, 0])).toBeCloseTo(10);
  expect(rayBall([0, 0, 0], [2, 1, 4], Math.PI / 2, [9, 0.5, 0], [-1, 0, 0])).toBeCloseTo(7);
});

test('an arrow goes where one aims, also down from the hill', async () => {
  // p looks to -z, and down to q on the slope.
  const { errors, tick, q } = await play(at('[0, 6.1, 0]', '[0, 4, -9]') + 'this.arm(p, true);');
  tick(40, { p: { b: BTN.primary, p: -0.24 } });
  tick(20, { p: { p: -0.24 } });
  expect(q.hp).toBeLessThan(100);
  expect(errors).toEqual([]);
});

test('an arrow flies ahead, whatever is right beside the bow or in the way of the eye only', async () => {
  // Flowers in the line of the crosshair, near and far, and arrows that stick in the own shield.
  const { errors, tick, p, things } = await play(
    at('[0, 0.1, 24]', '[-22, 0.1, 0]') +
      `this.arm(p, true); p.data.archer = true;
      for (const z of [23.6, 22.5, 20]) game.spawn({ model: 'flower', pos: [0.55, 0, z], size: [1.5, 3, 0.3], solid: false });`,
  );
  // To +x, along the foot of the hill, and to -z, through the flowers.
  for (const r of [0, -Math.PI / 2]) {
    tick(30, { p: { b: BTN.primary, r } });
    tick(4, { p: { r } });
    const arrow = things('arrow').at(-1);
    const [x, z] = [arrow.pos[0] - p.c.x, arrow.pos[2] - p.c.z];
    const off = Math.atan2(-x, -z) - r;
    expect(Math.abs(Math.atan2(Math.sin(off), Math.cos(off)))).toBeLessThan(0.2);
    tick(60, { p: { r } });
  }
  expect(errors).toEqual([]);
});

test('a shield stops a blow and opens who struck, and a blow out of a jump breaks it', async () => {
  // q looks to +z, at p.
  const scene = at('[0, 0.1, 24]', '[0, 0.1, 22.4]');
  const q = { r: Math.PI, b: BTN.secondary };
  const plain = await play(scene);
  plain.tick(5, { q });
  plain.tick(2, { p: { b: BTN.primary }, q });
  plain.tick(2, { q });
  expect(plain.q.hp).toBe(100);
  expect(plain.p.frozen).toBe(true);
  // Clicking on does nothing until that is over.
  plain.tick(30, { q });
  expect(plain.p.frozen).toBe(false);
  const leap = await play(scene);
  leap.tick(5, { q });
  leap.tick(5, { p: { b: BTN.jump }, q });
  leap.tick(3, { p: { b: BTN.jump | BTN.primary }, q });
  expect(leap.p.frozen).toBe(false);
  leap.tick(24, { q });
  leap.tick(3, { p: { b: BTN.primary }, q });
  expect(leap.q.hp).toBeLessThan(100);
  expect([...plain.errors, ...leap.errors]).toEqual([]);
});
