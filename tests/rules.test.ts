// What scripts can rely on: pushes, rides, things that only some can see, bows, and bots that go on.
import { expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { Room } from '../engine/room.ts';
import { DEFAULT_LOOK } from '../shared/look.ts';
import { BTN, type ClientMsg } from '../shared/protocol.ts';

const play = async (body: string, people = ['p'], bots = 0) => {
  const errors: string[] = [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const got = new Map<string, any[]>(people.map((p) => [p, []]));
  const room = await Room.open({
    code: `defineGame({ name: 'T', about: 'x', realm: 'plaza', players: { max: 8 }, duration: 0, ${body} });`,
    match: 't',
    settings: {},
    seed: 1,
    seats: [
      ...people.map((pid) => ({ pid, name: pid, look: DEFAULT_LOOK })),
      ...Array.from({ length: bots }, (_, i) => ({ pid: null, name: 'Bot' + i, look: DEFAULT_LOOK })),
    ],
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    send: (pid, m) => got.get(pid)?.push(JSON.parse((m as any).json ?? JSON.stringify(m))),
    onEnd() {},
    onLog: (kind, text) => kind === 'error' && errors.push(text),
  });
  for (const p of people) room.connect(p, p, DEFAULT_LOOK);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const inside = room as any;
  const steps = new Map<string, number>();
  const tick = (n = 1, o: Record<string, { mx?: number; mz?: number; b?: number; r?: number }> = {}) => {
    for (; n > 0; n--) {
      for (const p of people) {
        const i = [1, 2].map(() => {
          steps.set(p, (steps.get(p) ?? 0) + 1);
          return { s: steps.get(p), mx: 0, mz: 0, b: 0, r: 0, p: 0, ...o[p] };
        });
        room.message(p, { t: 'in', i } as unknown as ClientMsg);
      }
      room.tick();
    }
  };
  tick(125);
  const actors = [...inside.actors.values()];
  const things = [...inside.ents.values()];
  return { errors, got, tick, room, inside, actors, things };
};

test('a push to the side does not stop a fall', async () => {
  const { errors, tick, actors } = await play(`
    setup(g) { g.spawnPoints = [[0, 0, 0]]; },
    tick(g) { if (g.time > 0.5 && !g.up) { g.up = true; g.players[0].teleport([0, 30, 0]); } if (g.up) g.players[0].push([0.01, 0, 0]); }`);
  tick(20);
  const y = actors[0].c.y;
  tick(30);
  expect(y - actors[0].c.y).toBeGreaterThan(8);
  expect(errors).toEqual([]);
});

test('the dead have no ride, and it is there again after the revival', async () => {
  const { errors, tick, inside, actors } = await play(`
    setup(g) { g.spawnPoints = [[0, 0, 0]]; }, respawn: 2,
    start(g) { const p = g.players[0]; p.pose = 'flat'; p.pose = 'stand'; p.ride = 'fly'; g.after(1.5, () => p.kill()); }`);
  const a = actors[0];
  expect(inside.actorView(a)).toMatchObject({ ride: 'fly', pose: 'sit' });
  tick(30, { p: { b: BTN.jump } });
  expect(a.c.y).toBeGreaterThan(1);
  expect(a.dead).toBe(true);
  tick(35);
  expect(inside.actorView(a).ride).toBe(null);
  expect(a.c.y).toBeLessThan(0.2);
  tick(40);
  expect(inside.actorView(a).ride).toBe('fly');
  expect(errors).toEqual([]);
});

test('a wall that only one can see stops nobody and touches only them', async () => {
  const { errors, tick, actors, inside } = await play(
    `setup(g) {
        g.seen = [];
        g.spawnPoints = [[0, 0, 3], [2, 0, 3]];
        g.spawn({ pos: [0, 0, 0], size: [9, 3, 0.3], solid: true, touch: true, only: [g.players[0]] });
      },
      onTouch(g, { player }) { g.hud({ objective: player.name }); }`,
    ['ada', 'bob'],
  );
  tick(60, { bob: { mz: -1 } });
  expect(actors[1].c.z).toBeLessThan(-1);
  expect(inside.hudAll.objective).toBeUndefined();
  tick(60, { ada: { mz: -1 } });
  expect(inside.hudAll.objective).toBe('ada');
  expect(errors).toEqual([]);
});

test('a bot goes on after it has died, and after a person had its place', async () => {
  const { errors, tick, actors, room } = await play(
    `setup(g) { g.spawnPoints = [[0, 0, 0], [5, 0, 0]]; }, start(g) { g.after(1, () => g.bots[0].kill()); g.after(1.5, () => g.bots[0].revive([0, 0, 0])); },
      bot(g, p) { p.wander({ radius: 9 }); }`,
    ['p'],
    1,
  );
  const bot = actors.find((a) => !a.pid);
  tick(40);
  const moved = (n: number) => {
    let far = 0;
    let [x, z] = [bot.c.x, bot.c.z];
    for (let i = 0; i < n; i++) {
      tick();
      far += Math.hypot(bot.c.x - x, bot.c.z - z);
      [x, z] = [bot.c.x, bot.c.z];
    }
    return far;
  };
  expect(bot.dead).toBe(false);
  expect(moved(200)).toBeGreaterThan(5);
  room.disconnect('p');
  const other = actors.find((a) => a !== bot);
  const at = [other.c.x, other.c.z];
  tick(200);
  expect(Math.hypot(other.c.x - at[0], other.c.z - at[1])).toBeGreaterThan(0.5);
  expect(errors).toEqual([]);
});

test('a new place counts after attach, and what gets free keeps looking where it looked', async () => {
  const { errors, tick, things } = await play(`
    setup(g) { g.spawnPoints = [[0, 0, 0]]; g.a = g.spawn({ size: [1, 1, 1] }); g.b = g.spawn({ size: [1, 1, 1] }); },
    start(g) {
      const p = g.players[0];
      g.a.color = '#ff0000'; g.a.attach(p); g.a.pos = [7, 0, 7];
      g.b.attach(p);
      g.after(2, () => g.b.attach(null));
    }`);
  const [a, b] = things;
  expect(a.stuck).toBe(null);
  expect(a.pos).toEqual([7, 0, 7]);
  tick(60, { p: { r: 1.5 } });
  expect(b.stuck).toBe(null);
  expect(b.yaw).toBeCloseTo(1.5, 1);
  expect(errors).toEqual([]);
});

test('a bow is drawn while the button is held, and shoots when it is let go', async () => {
  const { errors, tick, inside, actors } = await play(`
    setup(g) { g.spawnPoints = [[0, 0, 0]]; }, start(g) { g.players[0].give({ ...WEAPONS.bow, ammo: 1 }); },
    onLoose(g, { player, pull }) { g.hud({ objective: pull + ' ' + player.ammo }); }`);
  tick(10, { p: { b: BTN.primary } });
  const half = inside.actorView(actors[0]).draw;
  expect(half).toBeGreaterThan(0.2);
  expect(half).toBeLessThan(0.7);
  tick(30, { p: { b: BTN.primary } });
  expect(inside.actorView(actors[0]).draw).toBe(1);
  tick(3);
  expect(inside.actorView(actors[0]).draw).toBe(0);
  expect(inside.hudAll.objective).toBe('1 0');
  // There is no other arrow.
  tick(20, { p: { b: BTN.primary } });
  expect(inside.actorView(actors[0]).draw).toBe(0);
  expect(errors).toEqual([]);
});

test('messages carry only what is new', async () => {
  const { errors, tick, got } = await play(
    `setup(g) { g.model('hat', { parts: [{ at: [0, 0, 0], size: [1, 1, 1] }] }); },
      tick(g) { g.world({ fog: { near: 20 } }); if (g.time > 2) g.world({ rock: 0.5 }); }`,
    ['ada', 'bob'],
  );
  for (const list of got.values()) list.length = 0;
  tick(60);
  for (const list of got.values()) {
    const views = list.filter((m) => m.w);
    expect(views.map((m) => m.w)).toEqual(views.length ? [{ rock: 0.5 }] : []);
    expect(list.filter((m) => m.top).length).toBeLessThan(5);
  }
  expect(errors).toEqual([]);
});

test('a hit that the game refuses gives nobody the credit', async () => {
  const { errors, actors, tick } = await play(
    `use: [credit()], setup(g) { g.spawnPoints = [[0, 0, 0], [3, 0, 0], [-3, 0, 0]]; }, onHit(g) { return g.ok ? undefined : false; },
    start(g) { const [a, b, c] = g.players; a.hit({ by: b, damage: 1 }); g.ok = true; c.hit({ by: b, damage: 1 }); a.kill(); c.kill(); }`,
    ['a', 'b', 'c'],
  );
  tick(3);
  expect(actors.map((a) => a.score)).toEqual([0, 1, 0]);
  expect(errors).toEqual([]);
});

test('the hud comes from a hook, with what the kits say below it', async () => {
  const { errors, got } = await play(
    `use: [{ hud: () => ({ objective: 'kit', lines: ['line'] }) }], setup() {}, hud: (g, p) => ({ objective: 'For ' + p.name })`,
    ['a', 'b'],
  );
  const hud = (p: string) =>
    got.get(p)!.findLast((m) => m.t === 'hud')?.hud ??
    got
      .get(p)!
      .map((m) => JSON.stringify(m))
      .findLast((s) => s.includes('objective'));
  expect(JSON.stringify(hud('a'))).toMatch(/For a.*line|line.*For a/);
  expect(JSON.stringify(hud('b'))).toContain('For b');
  expect(errors).toEqual([]);
});

test('two bots never claim the same thing, and a touch that did nothing is asked again', async () => {
  const { errors, things } = await play(
    `setup(g) { g.spawnPoints = [[0, 0, 0]]; g.crates = [1, 2].map((x) => g.spawn({ model: 'crate', pos: [9 + x, 0, 0] })); g.n = 0;
      g.pad = g.spawn({ pos: [0, 0, 0], size: [9, 0.1, 9], touch: true }); },
    bot(g, p) { const c = p.claim(g.crates); if (c) c.label = p.name; }, onTouch(g) { g.pad.label = String(++g.n); return g.n > 3; }`,
    ['p'],
    2,
  );
  const labels = things.map((t) => t.v.label);
  expect(labels.slice(0, 2).sort()).toEqual(['Bot0', 'Bot1']);
  expect(Number(labels[2])).toBeGreaterThan(3);
  expect(errors).toEqual([]);
});

test('a race knows its road, and a horse jumps', async () => {
  const { errors, actors, tick, things } = await play(
    `use: [race({ tracks: [{ name: 'Ring', way: [[-30, 0], [0, -30], [30, 0], [0, 30]] }], laps: 1 })], setup(g) { for (const p of g.players) p.ride = 'gallop'; },
    onTrack(g, { road }) { g.spawn({ model: 'tree', pos: g.race.beside(4, 9), label: road.length + ' ' + g.race.off(g.race.at(7)) }); }`,
    ['a'],
  );
  expect(things.map((t) => t.v.label).find((l) => / 0$/.test(l ?? ''))).toMatch(/^3\d /);
  // First the countdown.
  tick(150);
  const before = actors[0].c.y;
  tick(8, { a: { b: BTN.jump } });
  expect(actors[0].c.y).toBeGreaterThan(before + 0.3);
  expect(errors).toEqual([]);
});

test('in One Bullet nobody has an enemy in sight from where they start', async () => {
  for (const n of [2, 4, 6, 8]) {
    const room = await Room.open({
      code: readFileSync(new URL('../games/one-bullet.js', import.meta.url), 'utf8'),
      match: 't',
      settings: {},
      seed: 1,
      seats: Array.from({ length: n }, (_, i) => ({ pid: null, name: 'Bot' + i, look: DEFAULT_LOOK })),
      send() {},
      onEnd() {},
      onLog() {},
    });
    room.tick();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { actors, world } = room as any;
    const at = [...actors.values()].map((a) => a.c);
    for (const a of at.filter((c) => c.x < 0))
      for (const b of at.filter((c) => c.x > 0))
        for (const from of [1.2, 2.6])
          for (const to of [0.3, 1.5]) {
            const d = [b.x - a.x, to - from, b.z - a.z];
            const far = Math.hypot(...d);
            expect(
              world.raycast(
                [a.x, from, a.z],
                d.map((v) => v / far),
                far,
              ),
            ).toBeTruthy();
          }
    expect(at.length).toBe(n);
  }
});

test('two sleds with their dogs are never in each other', async () => {
  const { errors, actors, tick } = await play(`setup(g) { g.spawnPoints = [[0, 0, 0, 0], [0.4, 0, 2, 0]]; for (const p of g.players) p.ride = 'sled'; }`, [
    'a',
    'b',
  ]);
  tick(60);
  expect(Math.abs(actors[0].c.x - actors[1].c.x)).toBeGreaterThan(1.3);
  expect(errors).toEqual([]);
});
