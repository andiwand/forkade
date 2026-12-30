// What a browser is not told: where somebody is who is hidden. And what it is told of a thing that one sees through.
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { Room } from '../engine/room.ts';
import { DEFAULT_LOOK } from '../shared/look.ts';

type State = { t: string; a?: Record<string, { p?: number[]; hidden?: boolean } | null>; e?: Record<string, Record<string, unknown> | null> };

async function open(code: string, people = ['Ada', 'Bo']) {
  const got: Record<string, State[]> = {};
  const errors: string[] = [];
  const room = await Room.open({
    code,
    match: 't',
    settings: {},
    seed: 4,
    lobby: false,
    seats: people.map((name) => ({ pid: name, name, look: DEFAULT_LOOK })),
    send: (pid: string, m: unknown) => {
      const s = m as State & { json?: string };
      (got[pid] ??= []).push(s.json ? (JSON.parse(s.json) as State) : s);
    },
    onLog: (kind: string, text: string) => kind === 'error' && void errors.push(text),
  } as unknown as Parameters<typeof Room.open>[0]);
  for (const name of people) room.connect(name, name, DEFAULT_LOOK);
  const run = (secs: number) => {
    for (let i = 0; i < secs * 30; i++) room.tick();
  };
  /** The places of all characters that somebody has got since the last time. */
  const places = (pid: string, who: number) => {
    const all = got[pid]!.splice(0).flatMap((m) => (m.t === 's' && m.a?.[who]?.p ? [m.a[who]!.p!] : []));
    return all;
  };
  return { room, run, places, got, errors };
}

const game = (body: string) => `defineGame({ name: 'T', about: 'x', realm: 'plaza', players: { min: 1, max: 4 }, duration: 100, ${body} });`;

test('where somebody is who is hidden, only they know, until one sees something that is with them', async () => {
  const { room, run, places, errors } = await open(
    game(`
    setup(game) { game.state.t = 0; },
    start(game) {
      const [a, b] = game.players;
      a.hidden = true;
      game.every(0.2, () => a.teleport([20 + (game.state.t++ % 5), 0, 20]));
      const own = game.spawn({ shape: 'box', pos: [0, 0, 0], only: a });
      own.attach(a);
      const box = game.spawn({ shape: 'box', pos: [0, 0, 0], hidden: true });
      box.attach(a);
      game.after(4, () => (box.hidden = false));
      game.after(8, () => (box.hidden = true));
      game.after(12, () => (a.hidden = false));
    }`),
  );
  const at = (secs: number) => {
    while (room.time < secs) room.tick();
  };
  while (room.phase !== 'play') room.tick();
  const [ada] = room.peek();
  const id = [...room.actors.values()].find((x) => x.name === 'Ada')!.pub;
  expect(ada).toBeTruthy();
  const far = (all: number[][]) => all.filter((p) => p[0]! > 15).length;
  at(1);
  places('Ada', id);
  places('Bo', id);
  at(3.5);
  expect(far(places('Bo', id))).toBe(0);
  expect(far(places('Ada', id))).toBeGreaterThan(5);
  // A box that everybody sees is on them.
  at(6);
  expect(far(places('Bo', id))).toBeGreaterThan(5);
  at(8.5);
  places('Bo', id);
  at(11.5);
  expect(far(places('Bo', id))).toBe(0);
  // Whoever comes only now doesn't get it either.
  room.connect('Bo', 'Bo', DEFAULT_LOOK);
  at(11.8);
  expect(places('Bo', id).every((p) => p[1] === -60)).toBe(true);
  at(13);
  expect(far(places('Bo', id))).toBeGreaterThan(0);
  run(0.1);
  expect(errors).toEqual([]);
  room.close();
});

test('the guards of Night Shift are not told where the ghost is', async () => {
  const { room, places, errors } = await open(readFileSync('games/night-shift.ts', 'utf8'), ['Ada', 'Bo', 'Cy', 'Di']);
  while (room.phase !== 'play') room.tick();
  let ghost = [...room.actors.values()].find((x) => x.hidden);
  for (let i = 0; i < 300 && !ghost; i++) {
    room.tick();
    ghost = [...room.actors.values()].find((x) => x.hidden);
  }
  const guard = [...room.actors.values()].find((x) => !x.hidden)!;
  for (let i = 0; i < 5; i++) room.tick();
  places(guard.name, ghost!.pub);
  places(ghost!.name, ghost!.pub);
  for (let i = 0; i < 60; i++) {
    ghost!.c.x += 0.02;
    room.tick();
  }
  expect(places(guard.name, ghost!.pub)).toEqual([]);
  expect(places(ghost!.name, ghost!.pub).length).toBeGreaterThan(20);
  expect(errors).toEqual([]);
  room.close();
});

test('a thing that one sees through names the other one, until that is gone', async () => {
  const { room, got, errors } = await open(
    game(`
    start(game) {
      const a = game.spawn({ pos: [5, 0, 5], size: [2, 3, 0.1], tag: 'a' });
      const b = game.spawn({ pos: [-5, 0, 5], size: [2, 3, 0.1], tag: 'b', through: a });
      a.through = b;
      if (a.through !== b || b.through !== a) throw new Error('not a pair');
      game.after(1, () => (a.through = null));
    }`),
    ['Ada'],
  );
  while (room.phase !== 'play' || room.time < 0.5) room.tick();
  const now = () => {
    const all: Record<string, Record<string, unknown>> = {};
    for (const m of got.Ada!) for (const [k, v] of Object.entries(m.e ?? {})) all[k] = { ...all[k], ...v };
    return Object.entries(all).filter(([, v]) => typeof v.through === 'number');
  };
  const pair = now();
  expect(pair.length).toBe(2);
  expect(pair.map(([k]) => Number(k)).sort()).toEqual(pair.map(([, v]) => v.through).sort());
  while (room.time < 1.5) room.tick();
  expect(now().length).toBe(1);
  expect(errors).toEqual([]);
  room.close();
});

test('neither a shot nor a hidden thing tells where somebody hidden is', async () => {
  const { room, got, errors } = await open(
    game(`
    start(game) {
      const [a, b] = game.players;
      a.teleport([20, 0, 20]);
      a.hidden = true;
      a.give({ kind: 'gun', model: 'pistol', damage: 1, cooldown: 0.2, range: 5 });
      const box = game.spawn({ shape: 'box', pos: [0, 0, 0], tag: 'box', hidden: true });
      game.after(1, () => box.attach(a));
      game.after(3, () => (a.hidden = false));
    }`),
  );
  while (room.phase !== 'play') room.tick();
  const ada = [...room.actors.values()].find((x) => x.name === 'Ada')!;
  const all = (pid: string) => JSON.stringify(got[pid]!.splice(0));
  for (let i = 0; i < 5; i++) room.tick();
  all('Bo');
  all('Ada');
  let s = 1;
  const run = (secs: number) => {
    const end = room.time + secs;
    while (room.time < end) {
      room.message('Ada', { t: 'in', i: [{ s: s++, mx: 0, mz: 0, r: 0, p: 0, b: s % 20 < 10 ? 8 : 0 }], k: room.ticks });
      room.tick();
    }
  };
  const shots = ada.ammo;
  run(2.5);
  const blind = all('Bo');
  expect(all('Ada')).toContain('tracer');
  expect(blind).not.toContain('tracer');
  expect(blind).not.toMatch(/"p":\[(19|20)/);
  expect(blind).not.toContain('"to":[' + ada.pub);
  run(1);
  const seen = all('Bo');
  expect(seen).toContain('"to":[' + ada.pub);
  expect(seen).toContain('tracer');
  expect(shots).toBeDefined();
  expect(errors).toEqual([]);
  room.close();
});
