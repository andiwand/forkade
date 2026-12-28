// The lobby for children: ten of them at once, nobody gets stuck, and everything begins by itself.
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { Room } from '../engine/room.ts';
import { playtest } from '../engine/playtest.ts';
import { DEFAULT_LOOK } from '../shared/look.ts';

const code = readFileSync('games/kids-lobby.ts', 'utf8');
const JUMP = 1;

async function open(people: number) {
  const errors: string[] = [];
  const onLog = (kind: string, text: string) => kind === 'error' && errors.push(text);
  const room = await Room.open({ code, match: null, settings: {}, seed: 7, seats: [], lobby: true, send() {}, onLog });
  const join = (i: number) => room.connect('p' + i, 'Child ' + i, DEFAULT_LOOK, {}, false);
  for (let i = 0; i < people; i++) join(i);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const inside = room as any;
  const who = (i: number) => [...inside.actors.values()].find((a) => a.pid === 'p' + i);
  const put = (i: number, x: number, y: number, z: number) => inside.order(who(i), 'teleport', [x, y, z], 0);
  let n = 0;
  /** Everybody pushes the stick to where to says, for so many seconds. null: they let go. */
  const walk = (secs: number, to: (i: number, t: number) => [number, number] | null, b = 0) => {
    for (let t = 0; t < secs * 30; t++) {
      for (let i = 0; i < people; i++) {
        const a = who(i);
        const [x, z] = a ? (to(i, t) ?? [a.c.x, a.c.z]) : [0, 0];
        if (!a) continue;
        const long = Math.hypot(x - a.c.x, z - a.c.z);
        const k = long > 0.3 ? 1 / long : 0;
        const one = { mx: k * (x - a.c.x), mz: k * (z - a.c.z), b, r: 0, p: 0 };
        room.message('p' + i, { t: 'in', y: a.pub, k: 0, i: [1, 2].map((s) => ({ s: n + s, ...one })) });
      }
      n += 2;
      room.tick();
    }
  };
  walk(1, () => null);
  return { room, inside, errors, who, put, walk, join };
}

test('ten children play for three minutes', async () => {
  const r = await playtest(code, { players: 10, seconds: 180, seed: 5 });
  expect(r.errors).toEqual([]);
  expect(r.text).toContain('A lobby');
}, 90_000);

test('nobody falls through, gets out or stays stuck, wherever they run', async () => {
  const { errors, who, walk, inside } = await open(10);
  const aim = Array.from({ length: 10 }, () => [0, 0] as [number, number]);
  let [low, far] = [0, 0];
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 40; k++) {
    for (const a of aim) [a[0], a[1]] = [-34 + random() * 66, -22 + random() * 47];
    walk(5, (i) => aim[i]!, k % 3 ? 0 : JUMP);
    for (let i = 0; i < 10; i++) {
      low = Math.min(low, who(i).c.y);
      far = Math.max(far, Math.abs(who(i).c.x + 1), Math.abs(who(i).c.z - 1.5) + 9.5);
    }
  }
  expect(low).toBeGreaterThan(-0.3);
  expect(far).toBeLessThan(35.5);
  // Whoever still sits somewhere gets up when they walk on.
  for (let k = 0; k < 3; k++) {
    walk(4, () => null);
    walk(4, () => [0, 3]);
  }
  for (let i = 0; i < 10; i++) expect(who(i).frozen).toBe(false);
  expect(inside.phase).toBe('play');
  expect(errors).toEqual([]);
}, 120_000);

test('three swing, four are on the seesaws, and one gets off by walking', async () => {
  const { room, errors, who, walk, put, join } = await open(8);
  const seats = [
    ...[-11.2, -9.2, -7.2].map((x) => [x, -2.4]),
    ...[-24.1, -19.9].flatMap((x) => [9.4, 11.8].map((z) => [x, z])),
    // One more comes to a swing where somebody sits already.
    [-9.2, -2.4],
  ] as [number, number][];
  const up = (i: number): [number, number] => (i > 2 && i < 7 ? [seats[i]![0], seats[i]![1]] : [seats[i]![0], 1.5]);
  for (let i = 0; i < 8; i++) put(i, up(i)[0] + (i === 3 || i === 4 ? -1.8 : i > 4 && i < 7 ? 1.8 : 0), 0.1, up(i)[1]);
  walk(1.5, (i) => (i < 7 ? seats[i]! : null));
  walk(2, (i) => (i === 7 ? seats[7]! : null));
  const sits = () => Array.from({ length: 8 }, (_, i) => !!who(i)?.frozen);
  expect(sits()).toEqual([true, true, true, true, true, true, true, false]);
  // They are carried: nobody stays behind in the air.
  const high = [0, 0, 0];
  for (let k = 0; k < 40; k++) {
    walk(0.1, () => null);
    for (const [n, i] of [0, 1, 3].entries()) high[n] = Math.max(high[n]!, who(i).c.y);
  }
  for (const y of high) expect(y).toBeGreaterThan(1);
  walk(1, (i) => (i === 0 ? [-11.2, 6] : null));
  expect(sits()[0]).toBe(false);
  // Whoever goes home leaves a free seat, and the next one takes it.
  room.disconnect('p1');
  walk(3, () => null);
  walk(0.7, (i) => (i === 7 ? seats[7]! : null));
  expect(sits()[7]).toBe(true);
  join(1);
  walk(0.5, () => null);
  expect(who(1).frozen).toBe(false);
  expect(errors).toEqual([]);
}, 60_000);

test('several go down the slide one after the other, and stand at its end', async () => {
  const { errors, who, walk, put } = await open(4);
  for (let i = 0; i < 4; i++) put(i, -23 + (i % 2) * 0.7, 3.1, -3.5 + Math.floor(i / 2));
  const slid = new Set<number>();
  for (let k = 0; k < 120; k++) {
    walk(0.1, (i) => (slid.has(i) ? null : [-25.5, -3]));
    for (let i = 0; i < 4; i++) if (who(i).frozen) slid.add(i);
  }
  walk(4, () => null);
  expect(slid.size).toBe(4);
  for (let i = 0; i < 4; i++) {
    expect(who(i).frozen).toBe(false);
    expect(who(i).c.y).toBeLessThan(0.5);
    expect(who(i).c.z).toBeGreaterThan(0.5);
  }
  expect(errors).toEqual([]);
}, 60_000);

test('whoever falls into the water of the course goes on where they were', async () => {
  const { errors, who, walk, put } = await open(1);
  put(0, 14.4, 0.6, -13);
  walk(0.5, () => null);
  put(0, 24.5, 0.6, -13);
  walk(0.5, () => null);
  put(0, 26, 0.6, -16);
  walk(1.5, () => null);
  expect([who(0).c.x, who(0).c.z].map(Math.round)).toEqual([25, -13]);
  // Who leaves out a stone hasn't done it yet.
  put(0, 14.4, 0.6, -18.6);
  walk(0.5, () => null);
  expect(who(0).emote ?? '').not.toContain('dance');
  for (const x of [28.3, 19.4, 14.4]) {
    put(0, x, 0.6, -18.6);
    walk(0.5, () => null);
  }
  expect(who(0).emote ?? '').toContain('dance');
  expect(errors).toEqual([]);
}, 60_000);
