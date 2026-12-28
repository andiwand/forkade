// Flying a plane: it is the same in the browser and on the server, and it gets nobody stuck.
import { expect, test } from 'vitest';
import { Room } from '../engine/room.ts';
import { Raw } from '../engine/view.ts';
import { DEFAULT_LOOK } from '../shared/look.ts';
import { PLANE, RIDE, SolidWorld, makeSolid, newCharState, stepChar, type CharParams, type CharState } from '../shared/physics.ts';
import { BTN, type ClientMsg, type MeState, type ServerMsg } from '../shared/protocol.ts';

const P: CharParams = {
  speed: 16,
  sprint: 16,
  jump: 0,
  gravity: 20,
  grip: 1,
  frozen: false,
  height: RIDE.plane.height,
  radius: RIDE.plane.radius,
  ride: 'plane',
};
/** A field with a fence, a lid and some pillars. */
function field(pillars: [number, number, number, number][] = []) {
  const w = new SolidWorld();
  w.ground = 0;
  let id = 0;
  const add = (kind: 'box' | 'cyl', pos: number[], size: number[]) => w.set(makeSolid(++id, kind, pos, size, 0));
  add('box', [0, 32, 0], [160, 0.5, 160]);
  for (const k of [-70, 70]) {
    add('box', [k, -1, 0], [0.5, 40, 141]);
    add('box', [0, -1, k], [141, 40, 0.5]);
  }
  for (const [x, z, r, h] of pillars) add('cyl', [x, 0, z], [r, h, r]);
  return w;
}
const start = (o: Partial<CharState> = {}) => Object.assign(newCharState(0, 12, 0), { vz: -16 }, o);
const fly = (c: CharState, w: SolidWorld, secs: number, i: { mx?: number; mz?: number; jump?: boolean; down?: boolean } = {}, p = P) => {
  let hit = 0;
  for (let k = 0; k < secs * 60; k++) hit = Math.max(hit, stepChar(c, { mx: 0, mz: 0, jump: false, sprint: false, ...i }, p, w));
  return hit;
};
const speed = (c: CharState) => Math.hypot(c.vx, c.vy, c.vz);

test('it flies on by itself, slower up and faster down', () => {
  const w = field();
  const c = start();
  fly(c, w, 1);
  expect(c.y).toBeCloseTo(12, 0);
  expect(speed(c)).toBeCloseTo(16, 0);
  const up = start({ y: 4 });
  fly(up, w, 1.4, { mz: -1 });
  const down = start({ y: 26 });
  fly(down, w, 1.2, { mz: 1 });
  expect(up.y).toBeGreaterThan(12);
  expect(down.y).toBeLessThan(16);
  expect(speed(up)).toBeLessThan(speed(down) - 4);
  const right = start();
  fly(right, w, 0.8, { mx: 1 });
  expect(right.x).toBeGreaterThan(3);
});

test('the boost runs empty and fills again', () => {
  const w = field();
  const c = start({ z: 60 });
  fly(c, w, 2, { jump: true });
  expect(speed(c)).toBeGreaterThan(21);
  expect(c.tank).toBeLessThan(0.3);
  fly(c, w, 1, { jump: true, mx: 1 });
  expect(c.tank).toBeLessThan(0.1);
  fly(c, w, PLANE.fill * 1.3, { mx: 1 });
  expect(c.tank).toBe(1);
});

test('a loop comes back to where it began, and those behind are in front', () => {
  const w = field();
  const c = start({ z: 30 });
  const behind = start({ z: 38 });
  let high = 0;
  for (let k = 0; k < PLANE.loop * 60 + 12; k++) {
    fly(c, w, 1 / 60, { down: k < 3 });
    fly(behind, w, 1 / 60);
    high = Math.max(high, c.y);
  }
  expect(c.loop).toBe(0);
  expect(high).toBeGreaterThan(14);
  expect(Math.abs(c.y - 12)).toBeLessThan(2);
  expect(Math.abs(c.yaw)).toBeLessThan(0.1);
  expect(behind.z).toBeLessThan(c.z);
  expect(c.tank).toBeLessThan(1);
});

test('whatever one does, it stays in the field, off the ground, and never stands still', () => {
  const pillars: [number, number, number, number][] = [
    [20, 10, 12, 20],
    [-25, -20, 10, 25],
    [0, 40, 14, 15],
    [-30, 30, 9, 40],
  ];
  const w = field(pillars);
  for (const mx of [-1, -0.4, 0, 0.4, 1])
    for (const mz of [-1, 0, 1])
      for (const jump of [false, true]) {
        const c = start({ yaw: mx * 3 + mz });
        fly(c, w, 1);
        for (let s = 0; s < 40; s++) {
          const from = [c.x, c.y, c.z];
          fly(c, w, 1.5, { mx, mz, jump });
          const name = JSON.stringify([mx, mz, jump, s, from]);
          expect(Math.max(Math.abs(c.x), Math.abs(c.z)), name).toBeLessThan(70);
          expect(c.y, name).toBeGreaterThan(0.3);
          expect(c.y, name).toBeLessThan(32);
          expect(speed(c), name).toBeGreaterThan(3);
          expect(speed(c), name).toBeLessThan(40);
        }
      }
});

test('who holds nothing flies around what is in the way', () => {
  const w = field([[0, -30, 12, 40]]);
  for (const x of [-5, -2, 0, 2, 5]) {
    const c = start({ x });
    expect(fly(c, w, 3), String(x)).toBeLessThan(9);
    expect(c.z).toBeLessThan(-25);
  }
});

test('a loop under a lid flies on along it', () => {
  const w = field();
  const c = start({ y: 29, z: 50 });
  fly(c, w, 0.1, { down: true });
  for (let k = 0; k < 120; k++) {
    fly(c, w, 1 / 60);
    expect(speed(c)).toBeGreaterThan(10);
  }
});

test('who is held at the start does not move or turn', () => {
  const w = field([[0, -12, 8, 20]]);
  const c = start({ y: 4, vz: 0, yaw: 0.2 });
  fly(c, w, 3, { mx: 1, jump: true }, { ...P, frozen: true });
  expect([c.x, c.y, c.z, c.yaw]).toEqual([0, 4, 0, 0.2]);
  fly(c, w, 2);
  expect(speed(c)).toBeGreaterThan(10);
});

test('with no speed it lands', () => {
  const c = start();
  fly(c, field(), 8, {}, { ...P, speed: 0, sprint: 0 });
  expect(c.ground).toBe(true);
  expect(speed(c)).toBeLessThan(0.5);
});

test('the browser gets the same way as the server, and a bot gets to where it is sent', async () => {
  const errors: string[] = [];
  const got: MeState[] = [];
  const room = await Room.open({
    code: `defineGame({ name: 'T', about: 'x', realm: 'plaza', players: { max: 2, fill: 2 }, duration: 0,
      setup(g) {
        g.world({ move: { speed: 16, sprint: 16 } });
        g.spawnPoints = [[0, 0, 0, 90], [20, 0, 20, 0]];
        g.at = 0;
        g.places = [[40, 12, -40], [-45, 6, -30], [-40, 20, 40], [35, 8, 38]];
        g.spawn({ shape: 'cyl', pos: [0, 0, -38], size: [14, 30, 14], solid: true });
        for (const p of g.players) p.mount('plane', { model: 'plane' });
      },
      bot(g, b) {
        if (V.dist(b.pos, g.places[g.at % 4]) < 5) g.at++;
        b.score = g.at;
        b.goTo(g.places[g.at % 4], { near: 1 });
      } });`,
    match: 't',
    settings: {},
    seed: 1,
    seats: [
      { pid: 'p', name: 'Ada', look: DEFAULT_LOOK },
      { pid: null, name: 'Bot', look: DEFAULT_LOOK },
    ],
    send: (_, m) => {
      const s = m instanceof Raw ? (JSON.parse(m.json) as ServerMsg) : m;
      if (s.t === 's' && s.me) got.push(s.me);
    },
    onEnd() {},
    onLog: (kind, text) => kind === 'error' && errors.push(text),
  });
  room.connect('p', 'Ada', DEFAULT_LOOK);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const inside = room as any;
  const [me, bot] = [...inside.actors.values()];
  let s = 0;
  const done: { s: number; mx: number; mz: number; b: number; r: number; p: number }[] = [];
  let checked = 0;
  for (let k = 0; k < 40 * 30; k++) {
    const i = [0, 1].map(() => ({
      s: ++s,
      mx: Math.round(Math.sin(s / 90) * 100) / 100,
      mz: Math.round(Math.cos(s / 70) * 60) / 100,
      b: (s % 400 < 90 ? BTN.jump : 0) | (s % 700 === 300 ? BTN.crouch : 0),
      r: 0,
      p: 0,
    }));
    done.push(...i);
    room.message('p', { t: 'in', i } as unknown as ClientMsg);
    room.tick();
    // From what the server has said a second ago, the browser comes to where the server is now.
    const old = got[got.length - 31];
    const now = got[got.length - 1];
    const same = JSON.stringify(now?.params);
    if (!old || !now || k % 20 || now.params.ride !== 'plane' || got.slice(-31).some((g) => JSON.stringify(g.params) !== same)) continue;
    const [x, y, z, vx, vy, vz, ground, air, on, fx, fz, yaw = 0, nose = 0, tank = 1, loop = 0] = old.s;
    const c: CharState = { x, y, z, vx, vy, vz, ground: !!ground, air, on, fx, fz, yaw, nose, tank, loop };
    for (const q of done)
      if (q.s > old.ack && q.s <= now.ack)
        stepChar(c, { mx: q.mx, mz: q.mz, jump: !!(q.b & BTN.jump), sprint: false, yaw: q.r, down: !!(q.b & BTN.crouch) }, old.params, inside.world);
    expect(Math.hypot(c.x - now.s[0], c.y - now.s[1], c.z - now.s[2]), 'at ' + k).toBeLessThan(0.15);
    checked++;
  }
  expect(checked).toBeGreaterThan(40);
  expect(me.c.loop).toBeGreaterThanOrEqual(0);
  // Four places in less than 40 seconds: no circles around one of them.
  expect(bot.score).toBeGreaterThan(3);
  expect(errors).toEqual([]);
});
