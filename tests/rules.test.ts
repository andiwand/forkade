// What scripts can rely on: pushes, rides, things that only some can see, bows, and bots that go on.
import { expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { Room } from '../engine/room.ts';
import { DEFAULT_ANIMALS, type Animals } from '../shared/animals.ts';
import { DEFAULT_LOOK } from '../shared/look.ts';
import { TUNES as TUNE_NAMES } from '../shared/models.ts';
import { BTN, TOUCHES, type ClientMsg } from '../shared/protocol.ts';
import { chord, notes, TUNES } from '../web/src/game/tunes.ts';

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

test('anything but a bow is thrown, also with a quick press, and swings when it is let go', async () => {
  const { errors, got, tick, things } = await play(`
    setup(g) { g.spawnPoints = [[0, 0, 0]]; g.players[0].give({ kind: 'bow', model: 'crate', cooldown: 1 }); },
    onLoose(g, { pull }) { g.spawn({ pos: [3, 0, 3], size: [pull + 1, 1, 1] }); }`);
  const before = things.length;
  tick(2, { p: { b: BTN.primary } });
  tick(3);
  expect(errors).toEqual([]);
  expect(before).toBe(0);
  expect(JSON.stringify(got.get('p'))).toContain('"swing"');
});

test('what is thrown begins in the hand and comes down where it should, also at another height', async () => {
  const { errors, things } = await play(`
    setup(g) {
      const [a, b] = [[1, 1.5, 2], [6, 4, -3]];
      const v = V.lob(a, b, 0.8, 15);
      for (const t of [0, 0.8]) g.spawn({ pos: V.flown(a, v, t, 15), size: [1, 1, 1] });
    }`);
  expect(errors).toEqual([]);
  things[0].pos.forEach((x: number, i: number) => expect(x).toBeCloseTo([1, 1.5, 2][i]!));
  things[1].pos.forEach((x: number, i: number) => expect(x).toBeCloseTo([6, 4, -3][i]!));
});

test('what flies is told where it ended, and what only stood there is just gone', async () => {
  const { got, tick, things } = await play(`
    setup(g) { for (const x of [0, 3]) g.spawn({ pos: [x, 1, 5], size: [1, 1, 1] }); },
    tick(g) { if (!g.players[0].input.use || !g.things.length) return; g.things[0].pos = [9, 2, 5]; for (const t of [...g.things]) t.remove(); }`);
  const [flies, stands] = things.map((t) => t.id);
  tick(2, { p: { b: BTN.use } });
  const news = got
    .get('p')!
    .flatMap((m) => (m.e && (flies in m.e || stands in m.e) ? [m.e] : []))
    .at(-1);
  expect(news[flies]).toEqual({ p: [9, 2, 5], gone: true });
  expect(news[stands]).toBeNull();
});

test('a game knows who plays on a touch screen', async () => {
  const { errors, tick, things } = await play(`
    setup(g) { g.spawn({ pos: [0, 0, 5], size: [1, 1, 1] }); },
    tick(g) { g.things[0].size = [g.players[0].input.touch ? 2 : 1, 1, 1]; }`);
  tick(3);
  expect(things[0].size[0]).toBe(1);
  tick(3, { p: { b: TOUCHES } });
  expect(things[0].size[0]).toBe(2);
  expect(errors).toEqual([]);
});

test('a low invisible fence stops people, and not what flies over it', async () => {
  const { errors, things } = await play(`use: [bounds({ radius: 6, high: 1.7 })],
    setup(g) { g.spawnPoints = [[0, 0, 0]]; }`);
  expect(errors).toEqual([]);
  expect(things.length).toBe(24);
  for (const t of things) expect(t.pos[1] + t.size[1]).toBeCloseTo(1.7);
});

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

test('a game for both ways: in teams nobody hurts their own, and one round counts for all of them', async () => {
  const body = (modes: string) => `modes: ${modes}, use: [rounds({ count: 1, last: true, points: 5 })],
    setup(g) { g.spawnPoints = [[0, 0, 0], [3, 0, 0], [6, 0, 0], [9, 0, 0]]; g.got = {}; },
    tick(g) {
      if (!g.live || g.did) return;
      g.did = true;
      const [a, ...rest] = g.players;
      console.log(JSON.stringify([g.teams.map((t) => t.name), rest.map((o) => [a.mate(o), o.hit({ by: a }), o.hit({ by: a, friends: true }), a.foes().includes(o)])]));
      for (const o of a.foes()) o.kill();
      if (g.teams.length) a.kill();
    },
    onRoundEnd(g, e) { console.log(JSON.stringify(e.winners.map((p) => p.score))); }`;
  for (const [modes, teams] of [
    ["['teams', 'alone']", true],
    ["['alone', 'teams']", false],
  ] as const) {
    const said: unknown[] = [];
    const room = await Room.open({
      code: `defineGame({ name: 'T', about: 'x', realm: 'plaza', players: { max: 4 }, duration: 0, ${body(modes)} });`,
      match: 't',
      seed: 1,
      seats: [0, 1, 0, 1].map((team, i) => ({ pid: null, name: 'B' + i, look: DEFAULT_LOOK, team })),
      send() {},
      onEnd() {},
      onLog: (kind, text) => said.push(kind === 'error' ? text : JSON.parse(text)),
    });
    for (let i = 0; i < 300; i++) room.tick();
    const foe = [false, true, true, true];
    expect(said).toEqual(
      teams
        ? [
            [
              ['Red', 'Blue'],
              [foe, [true, false, true, false], foe],
            ],
            [5, 5],
          ]
        : [[[], [foe, foe, foe]], [5]],
    );
    room.close();
  }
});

test('the dead have no ride, and it is there again after the revival', async () => {
  const { errors, tick, inside, actors } = await play(`
    setup(g) { g.spawnPoints = [[0, 0, 0]]; }, respawn: 2,
    start(g) { const p = g.players[0]; p.pose = 'flat'; p.pose = 'stand'; p.ride = 'fly'; g.after(1.5, () => p.kill()); }`);
  const a = actors[0];
  expect(inside.shown.actorView(a)).toMatchObject({ ride: 'fly', pose: 'sit' });
  tick(30, { p: { b: BTN.jump } });
  expect(a.c.y).toBeGreaterThan(1);
  expect(a.dead).toBe(true);
  tick(35);
  expect(inside.shown.actorView(a).ride).toBe(null);
  expect(a.c.y).toBeLessThan(0.2);
  tick(40);
  expect(inside.shown.actorView(a).ride).toBe('fly');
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
  expect(inside.shown.hudAll.objective).toBeUndefined();
  tick(60, { ada: { mz: -1 } });
  expect(inside.shown.hudAll.objective).toBe('ada');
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
  const half = inside.shown.actorView(actors[0]).draw;
  expect(half).toBeGreaterThan(0.2);
  expect(half).toBeLessThan(0.7);
  tick(30, { p: { b: BTN.primary } });
  expect(inside.shown.actorView(actors[0]).draw).toBe(1);
  tick(3);
  expect(inside.shown.actorView(actors[0]).draw).toBe(0);
  expect(inside.shown.hudAll.objective).toBe('1 0');
  // There is no other arrow.
  tick(20, { p: { b: BTN.primary } });
  expect(inside.shown.actorView(actors[0]).draw).toBe(0);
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
      code: readFileSync(new URL('../games/one-bullet.ts', import.meta.url), 'utf8'),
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

test('effects end, and what is different for a while goes back', async () => {
  const { errors, inside, tick } = await play(`
    setup(g) { g.spawnPoints = [[0, 0, 0]]; g.box = g.spawn({ pos: [3, 0, 0], color: '#111111' }); g.gone = g.spawn({ pos: [5, 0, 0] }); },
    start(g) {
      const p = g.players[0];
      p.effect('fast', 0.5);
      g.box.during(0.4, { hidden: true, color: '#222222' });
      g.after(0.2, () => g.box.during(0.4, { hidden: true }));
      g.gone.remove(0.3);
      const is = (secs, want) => g.after(secs, () => {
        const got = [p.wait('fast') > 0, g.box.hidden, g.box.color, g.gone.exists].join();
        if (got !== want) throw new Error(secs + ': ' + got);
      });
      is(0.1, 'true,true,#222222,true');
      is(0.52, 'false,true,#111111,false');
      is(0.8, 'false,false,#111111,false');
      const at = g.freePlace({ radius: 4, inner: 3.5, where: (q) => q[0] > 0 });
      if (!at || Math.hypot(at[0], at[2]) < 3.4 || at[0] < 0) throw new Error('freePlace ' + at);
      if (g.freePlace({ where: () => false }) !== null) throw new Error('nothing is free');
    }`);
  tick(60);
  expect(errors).toEqual([]);
  const things = [...inside.ents.values()];
  expect(things.map((t) => [t.v.hidden, t.v.color])).toEqual([[false, '#111111']]);
});

test('an arrow counts by its ring, and stays in a target that moves', async () => {
  const { errors, inside, tick } = await play(`
    use: [archery({ hits: ['target', 'nut'], walls: true })],
    setup(g) {
      g.spawnPoints = [[0, 0, 0]];
      g.t = g.spawn({ model: 'target', pos: [0, 0.5, -10], turn: 180, tag: 'target' });
      g.back = g.spawn({ model: 'target', pos: [6, 0.5, -10], turn: 0, tag: 'target' });
      g.block([-3, 0, -5], [2, 4, 0.5], '#888888');
      g.spawn({ pos: [-6, 0, -10], shape: 'sphere', size: [1, 1, 1], tag: 'nut' });
    },
    start(g) {
      const p = g.players[0];
      g.shoot(p, [0, 1.42, -10]);
      g.shoot(p, [6, 1.42, -10]);
      g.shoot(p, [-6, 0.6, -10]);
      g.after(1.5, () => g.t.moveTo([0, 0.5, -20], 0.5));
    },
    onArrow(g, { player, thing, ring }) { player.score += thing === g.t ? ring : 100; },
    onMiss(g, { player }) { player.score += 1000; }`);
  tick(60);
  expect(errors).toEqual([]);
  expect(inside.actors.values().next().value.score).toBe(2005);
  const arrows = [...inside.ents.values()].filter((e) => e.v.model === 'arrow');
  // One went along with the target, and one is in the wall.
  expect(arrows.map((e) => Math.round(e.pos[2]))).toEqual(expect.arrayContaining([-20, -5]));
});

test('one sees the own health, and nobody can tell who looks around in an anonymous game', async () => {
  const { got, tick, actors } = await play(
    'setup(g) { g.anonymous = true; g.spawnPoints = [[0, 0, 0]]; }, start(g) { const p = g.players[0]; p.maxHp = 200; p.hp = 200; p.damage(50); }',
    ['p', 'q'],
  );
  expect(
    got
      .get('p')!
      .map((m) => m.me?.hp)
      .filter(Boolean)
      .at(-1),
  ).toEqual([150, 200]);
  tick(4);
  const old = got.get('q')!.length;
  for (let i = 0; i < 20; i++) tick(1, { p: { r: i / 5 } });
  const seen = got
    .get('q')!
    .slice(old)
    .flatMap((m) => Object.values(m.a ?? {}) as { r?: number }[]);
  expect(seen.filter((a) => a?.r !== undefined)).toEqual([]);
  expect(actors[0].yaw).toBeGreaterThan(3);
});

test('a shot from a horse goes where the crosshair is', async () => {
  const { errors, tick } = await play(
    `setup(g) { g.spawnPoints = [[0, 0, 0]]; g.block([0, 0, -9], [40, 30, 1], '#888888'); g.players[0].ride = 'gallop'; g.players[0].give({ ...WEAPONS.pistol, spread: 0 }); },
    onShot(g, { player, pos }) { const a = player.aim(90).pos; if (V.dist(a, pos) > 0.3) throw new Error(a + ' but ' + pos); g.shot = true; },
    tick(g) { if (g.time > 0.9 && !g.shot) throw new Error('no shot'); }`,
  );
  tick(3, { p: { b: BTN.primary } });
  expect(errors.filter((e) => e.includes(' but '))).toEqual([]);
});

test('nobody is in a wall with a pose that bends or stretches', async () => {
  for (const [pose, turn, room] of [
    ['curl', 0, 0.95],
    ['star', 90, 0.8],
    ['lean', -90, 0.85],
    ['flat', 0, 0.35],
  ] as const) {
    const { errors, tick, actors } = await play(`
      setup(g) { g.spawnPoints = [[0, 0, -4.6, ${turn}]]; g.block([0, 0, -5.25], [20, 3, 0.5], '#888888'); },
      start(g) { g.players[0].pose = '${pose}'; }`);
    tick(20, { p: { r: turn / 57.2958 } });
    expect(errors).toEqual([]);
    expect(actors[0].c.z + 5).toBeGreaterThan(room - 0.02);
    expect(actors[0].c.z + 5).toBeLessThan(room + 0.12);
  }
});

test('there is one countdown: that of the engine, or that of the rounds', async () => {
  const phases = async (use: string) => {
    const { got, errors } = await play(use);
    expect(errors).toEqual([]);
    return [...new Set(got.get('p')!.flatMap((m) => (m.top ? [m.top.phase] : [])))];
  };
  expect(await phases('use: [rounds({ count: 2, seconds: 60 })]')).toEqual(['countdown', 'play']);
  expect(await phases('use: [rounds({ count: 2, seconds: 60, ready: 3 })]')).toEqual(['intro']);
});

test('a game sees the animals of a person, and when they change', async () => {
  const { style } = DEFAULT_ANIMALS.pet.look;
  const horse = { name: 'Comet', look: { model: 'horse' as const, color: '#112233', color2: '#445566', color3: '#778899', style } };
  const pet = { name: 'Tofu', follows: true, look: { model: 'cat' as const, color: '#112233', color2: '#445566', color3: '#778899', style } };
  const body = `setup(g) { g.sign = g.spawn({ label: 'none' }); }, onDress(g, { player }) { g.sign.label = (player.pet?.name ?? '-') + ' ' + (player.horse?.look.color ?? '-'); g.spawn({ ...player.pet?.look }); }`;
  const { room, tick, inside, errors } = await play(body);
  const label = () => [...inside.ents.values()][0].v.label;
  room.setLook('p', DEFAULT_LOOK, 'p', { pet, horse });
  tick(2);
  expect(label()).toBe('Tofu #112233');
  expect([...inside.ents.values()].at(-1).v).toMatchObject({ model: 'cat', color3: '#778899', style });
  room.setLook('p', DEFAULT_LOOK, 'p', { pet: null, horse: null });
  tick(2);
  expect(label()).toBe('- -');
  expect(errors).toEqual([]);
  // In a crowd nobody may be known by their cat.
  const secret = await play('setup(g) { g.anonymous = true; g.sign = g.spawn({ label: "none" }); }, onDress(g) { g.sign.label = "seen"; }');
  secret.room.setLook('p', DEFAULT_LOOK, 'p', { pet, horse });
  secret.tick(2);
  expect([...secret.inside.ents.values()][0].v.label).toBe('none');
});

test('a dog has a style, and only words that exist', async () => {
  const { inside, errors } = await play(
    `setup(g) { g.spawn({ model: 'dog', style: { ears: 'pointed', wears: 'hat', other: 'x' } }); g.spawn({ model: 'dog', style: 'odd' }); g.spawn({ model: 'cat', style: null }); g.spawn({ model: 'horse', style: { horn: 'gold', mane: 'pink' } }); }`,
  );
  expect([...inside.ents.values()].map((e) => e.v.style)).toEqual([{ ears: 'pointed' }, {}, null, { horn: 'gold' }]);
  expect(errors.join()).toContain('there is no "hat"');
});

test('what a race needs: a flat way, a clean start, and how far one slides', async () => {
  const { errors, inside, tick } = await play(`
    use: [race({ tracks: [{ name: 'Ring', way: [-30, 0, 0, -30, 30, 0, 0, 30] }], laps: 1 })],
    start(g) {
      const p = g.players[0];
      p.effect('boost', 9);
      p.ready('jump', 9);
      p.effect(null);
      if (p.wait('boost') || p.wait('jump')) throw new Error('not over');
      g.after(6, () => { p.look; p.push([0, 0, 0]); });
    },
    tick(g) { const s = g.players[0].slip; if (!Number.isFinite(s)) throw new Error('slip ' + s); }`);
  tick(30);
  expect(errors).toEqual([]);
  expect(inside.finished).toBeFalsy();
});

test('a place keeps its distance from each thing, also from a big one', async () => {
  const { errors } = await play(`setup(g) {
    for (let i = 0; i < 60; i++) {
      const at = g.freePlace({ radius: 12, gap: 1, avoid: [{ at: [0, 0, 0], radius: 8 }] });
      if (at && Math.hypot(at[0], at[2]) < 8.9) throw new Error('too near: ' + at);
    }
    for (const t of g.scatter('tree', 12, { radius: 14, avoid: [{ at: [0, 0, 0], radius: 7 }] }))
      if (Math.hypot(t.pos[0], t.pos[2]) < 7) throw new Error('in the way: ' + t.pos);
  }`);
  expect(errors).toEqual([]);
});

test('a name that does not exist is reported once', async () => {
  const { errors, tick } = await play("tick(g) { g.fx('glitterstorm', [0, 1, 0]); g.sound('kazoo'); }");
  tick(30);
  expect(errors.filter((e) => e.includes('glitterstorm'))).toHaveLength(1);
  expect(errors.filter((e) => e.includes('kazoo'))).toHaveLength(1);
});

test('a bow is not drawn any more after another weapon was in the hand', async () => {
  const { errors, tick } = await play(
    `setup(g) { g.players[0].give(WEAPONS.bow); g.after(4.6, () => { g.players[0].give(WEAPONS.pistol); g.players[0].give(WEAPONS.bow); g.then = g.time; }); },
    onShot(g) { if (g.then && g.time - g.then < 0.2) throw new Error('shot at once'); }`,
  );
  tick(20, { p: { b: BTN.primary } });
  tick(10);
  expect(errors).toEqual([]);
});

test('NPCs and people never share a number', async () => {
  const { room, inside } = await play('setup(g) { for (let i = 0; i < 5; i++) g.npc({ pos: [i, 0, 0] }); }');
  room.connect('late', 'Late', DEFAULT_LOOK);
  const ids = [...inside.actors.keys()];
  expect(new Set(ids).size).toBe(ids.length);
  expect([...inside.actors.values()].filter((a) => a.npc).every((a) => a.id >= 1e9)).toBe(true);
});

const real = async (name: string, seats: ({ team?: number; pet?: Animals['pet'] } | null)[], settings = {}) => {
  const errors: string[] = [];
  const room = await Room.open({
    code: readFileSync('games/' + name + '.ts', 'utf8'),
    match: 'x',
    settings,
    seed: 5,
    seats: seats.map((s, i) => ({
      pid: s ? 'p' + i : null,
      name: 'P' + i,
      look: DEFAULT_LOOK,
      team: s?.team,
      animals: s?.pet ? { pet: s.pet, horse: null } : undefined,
    })),
    send() {},
    onEnd() {},
    onLog: (kind, text) => kind === 'error' && errors.push(text),
  });
  seats.forEach((s, i) => s && room.connect('p' + i, 'P' + i, DEFAULT_LOOK, {}, false, s.pet ? { pet: s.pet, horse: null } : undefined));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const inside = room as any;
  const run = (secs: number) => {
    for (let i = 0; i < secs * 30; i++) room.tick();
  };
  return { errors, room, inside, run };
};

test('the first dog of a sled is the own pet', async () => {
  const pet = { ...DEFAULT_ANIMALS.pet, look: { ...DEFAULT_ANIMALS.pet.look, model: 'cat' as const, color: '#123456' } };
  const { errors, inside, run } = await real('snow-paws', [{ pet }, null]);
  run(2);
  const cats = [...inside.ents.values()].filter((e) => e.v.model === 'cat');
  expect(cats.map((e) => e.v.color)).toEqual(['#123456']);
  expect(errors).toEqual([]);
}, 60_000);

test('seven against one start in the factory, and nobody in somebody else', async () => {
  const { errors, inside, run } = await real(
    'spaghetti-factory',
    [0, 0, 0, 0, 0, 0, 0, 1].map((team) => ({ team })),
  );
  run(0.2);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const all: any[] = [...inside.actors.values()].filter((a) => !a.npc);
  for (const a of all) for (const b of all) if (a !== b) expect(Math.hypot(a.c.x - b.c.x, a.c.z - b.c.z)).toBeGreaterThan(0.6);
  expect(errors).toEqual([]);
}, 60_000);

test('who changes clothes while hiding stays painted and without a hat', async () => {
  const { errors, room, inside, run } = await real('wet-paint', [{}, {}, null, null]);
  run(8);
  room.setLook('p0', { ...DEFAULT_LOOK, hat: 'crown', shirt: '#abcdef' }, 'P0');
  room.setLook('p1', { ...DEFAULT_LOOK, hat: 'crown', shirt: '#abcdef' }, 'P1');
  run(0.2);
  expect([...inside.actors.values()].map((a) => a.look.hat)).not.toContain('crown');
  expect(errors).toEqual([]);
}, 60_000);

test('who was refused gets nothing later from far away', async () => {
  const { errors, inside } = await play(
    `spawnPoint(g, p) { return p === g.players[0] ? [0, 0, 0] : [20, 0, 0]; },
      setup(g) { g.log = []; g.players[0].data.no = true; g.spawn({ model: 'crate', solid: false, pos: [0, 0, 0], touch: true, tag: 'pad' }); },
      start(g) {
        const [a, b] = g.players;
        g.after(1, () => b.teleport([0.5, 0, 0]));
        g.after(2, () => { a.teleport([-30, 0, 0]); b.teleport([30, 0, 0]); });
        g.after(3, () => (a.data.no = false));
      },
      onTouch(g, { player: p, thing: t }) { if (p.data.no) return false; t.touch = false; t.attach(p); p.score++; }`,
    ['p', 'q'],
  ).then(async (r) => (r.tick(200), r));
  expect(errors).toEqual([]);
  expect(inside.players.map((p: { score: number }) => p.score)).toEqual([0, 1]);
});

test('a thing in the hand lets go when it gets another place, and one sees what is solid', async () => {
  const { errors, inside, tick } = await play(
    `setup(g) { g.a = g.spawn({ model: 'crate', carry: true, pos: [5, 0, 0] }); g.f = g.spawn({ model: 'fridge', pos: [0, 0, -6] }); g.spawnPoints = [[0, 0, 0]]; },
      start(g) {
        const [p] = g.players;
        p.pickUp(g.a);
        if (!p.canSee(g.f)) throw new Error('blind');
        g.after(1, () => { if (p.holding !== g.a) throw new Error('not held'); g.a.pos = [9, 0, 9]; if (p.holding || g.a.holder) throw new Error('still held'); });
      }`,
  );
  tick(90);
  expect(errors).toEqual([]);
  expect(inside.players[0].hold).toBe(null);
  expect([...inside.ents.values()].find((e) => e.v.model === 'crate').pos).toEqual([9, 0, 9]);
});

test('a bot can press for whatever a game calls it, and a weapon needs a model that exists', async () => {
  const { errors, inside, tick } = await play(
    `start(g) { g.players[1].press('ability'); g.players[0].give({ kind: 'gun', model: 'constructor', ammo: 5 }); },
      onAction(g, { player, action }) { if (action === 'ability') player.score++; }`,
    ['p'],
    1,
  );
  tick(10);
  expect(inside.players[1].score).toBe(1);
  expect(errors).toEqual([expect.stringContaining('unknown model')]);
});

test('an error is never longer than somebody would read', async () => {
  const { errors } = await play(`setup() { throw new Error('x'.repeat(1e6)); }`).catch((e: Error) => ({ errors: [e.message] }));
  expect(errors.length).toBeGreaterThan(0);
  expect(Math.max(...errors.map((e) => e.length))).toBeLessThan(3000);
});

test('the clock of a zone starts with the game, not with the countdown', async () => {
  const { errors, inside, tick } = await play(
    `use: [rounds({ count: 1, seconds: 40, pause: 4 }), zone({ from: 30, to: 5, seconds: 20 })],
      setup(g) { g.spawnPoints = [[0, 0, 0]]; }, 
      onGo(g) { g.after(2, () => { const now = g.zone.radius; if (Math.abs(now - 27.5) > 0.3) throw new Error('radius ' + now); g.players[0].score = 7; }); }`,
  );
  tick(200);
  expect(errors).toEqual([]);
  expect(inside.players[0].score).toBe(7);
});

test('what can be carried is in the way when it is solid, but only while it lies still', async () => {
  const { errors, tick, inside, actors } = await play(`
    setup(g) {
      g.spawnPoints = [[0, 0, 0, 0]];
      g.box = g.spawn({ model: 'crate', pos: [0, 0, -3], carry: true, solid: true });
    },
    start(g) { g.after(5, () => g.players[0].pickUp(g.box)); g.after(7, () => g.players[0].drop()); }`);
  tick(60, { p: { mz: -1 } });
  expect(actors[0].c.z).toBeLessThan(-1);
  expect(actors[0].c.z).toBeGreaterThan(-2.3);
  const box = [...inside.ents.values()][0];
  expect(box.v.solid).toBe(true);
  tick(100);
  expect(box.holder).toBe(actors[0]);
  expect(inside.world.solids.has(box.id)).toBe(false);
  tick(90, { p: { mz: 1 } });
  expect(box.v.solid).toBe(true);
  expect(errors).toEqual([]);
});

test('a big thing slides along the walls and never ends up in one', async () => {
  const { errors, tick, things } = await play(`
    setup(g) {
      g.block([0, 0, -3], [10, 2, 0.3], '#ffffff');
      g.sofa = g.spawn({ pos: [0, 0, 0], size: [2, 1, 1], solid: true });
    },
    tick(g, dt) {
      const t = g.time;
      const [to, turn] = t < 1 ? [[0, 0, 0], 0] : t < 6 ? [[3, 0, -9], 40] : [[-3, 0, 4], 90];
      g.sofa.moveTo(g.sofa.slide(to, turn), dt, turn);
      if (t > 8 && !g.said) {
        g.said = true;
        const c = [[-3, 0, 4.9], [-2.2, 0, 4]].map((p) => g.sofa.covers(p));
        if (c.join() !== 'true,false' || !g.sofa.covers([-2.2, 0, 4], 0.4)) throw new Error('covers ' + c);
      }
    }`);
  const sofa = things[1];
  tick(90);
  // It wants to go through the wall, and stops where its corner touches it.
  expect(sofa.pos[2]).toBeGreaterThan(-2);
  expect(sofa.pos[2]).toBeLessThan(-1);
  expect(sofa.pos[0]).toBeCloseTo(3, 1);
  tick(200);
  expect([sofa.pos[0], sofa.pos[2]]).toEqual([-3, 4]);
  expect(errors).toEqual([]);
});

test('whoever stands on a crate goes along when the floor under it moves', async () => {
  const { errors, tick, things, actors } = await play(`
    setup(g) {
      g.spawnPoints = [[0, 1.6, 0]];
      g.floor = g.spawn({ pos: [0, 0, 0], size: [6, 0.3, 6], solid: true });
      g.box = g.spawn({ pos: [0, 0.4, 0], size: [1.4, 0.8, 1.4], loose: true, solid: true });
      g.card = g.spawn({ pos: [2, 0.4, 0], size: [0.4, 0.04, 0.4], loose: true, solid: true });
    },
    start(g) { g.after(1, () => g.floor.moveTo([8, 0, 0], 4)); g.after(6, () => g.floor.remove()); }`);
  tick(150);
  const [me, box] = [actors[0].c, things[1]];
  expect(box.pos[0]).toBeCloseTo(8, 0);
  expect(Math.abs(me.x - box.pos[0])).toBeLessThan(0.3);
  expect(me.y).toBeGreaterThan(1);
  tick(90);
  // Nothing hangs in the air, not even what is as thin as a card.
  expect(things.slice(1).map((t) => Math.round(t.pos[1] * 10))).toEqual([0, 0]);
  expect(errors).toEqual([]);
});

test('a small thing does not slip through a thin wall on a long way', async () => {
  const { errors, inside } = await play(`
    setup(g) { g.block([0, 0, -3], [10, 2, 0.1], '#ffffff'); g.a = g.spawn({ pos: [0, 0, 0], size: [0.06, 0.5, 0.06] }); g.b = g.spawn({ pos: [2, 0, 0], size: [1, 1, 1] }); },
    start(g) { for (const [t, x, far] of [[g.a, 0, -5], [g.b, 2, -80]]) g.players[0].score += t.slide([x, 0, far])[2] > -3 ? 1 : 0; }`);
  expect(inside.players[0].score).toBe(2);
  expect(errors).toEqual([]);
});

test('nobody gets two roles in a round', async () => {
  const { errors, inside, tick } = await play(
    `use: [rounds({ count: 6, seconds: 1, pause: 1, roles: { king: 1, thief: 2 } })],
      onRound(g) { if (g.players.filter((p) => p.role !== 'player').length !== 3) throw new Error('roles ' + g.players.map((p) => p.role)); g.players[0].score = g.round; }`,
    ['p'],
    5,
  );
  tick(1200);
  expect(errors).toEqual([]);
  expect(inside.players[0].score).toBe(6);
});

test('the tunes of the jukebox have full bars, and a chord for each', () => {
  expect(Object.keys(TUNES)).toEqual(TUNE_NAMES.filter((n) => n !== 'none'));
  for (const [name, t] of Object.entries(TUNES)) {
    const long = t.bars.map((b) => b.split(' ').reduce((n, x) => n + Number(x.split('/')[1]), 0));
    expect([name, ...new Set(long)]).toEqual([name, t.style === 'waltz' ? 12 : 16]);
    expect([name, t.chords.split(' ').length]).toEqual([name, t.bars.length]);
    expect(notes(t).size).toBeGreaterThan(25);
    for (const c of t.chords.split(/[ ,]/)) expect(chord(c).length).toBeGreaterThan(2);
  }
});

test('what is a part of a big thing is not in its way', async () => {
  const { errors, inside } = await play(`
    setup(g) {
      g.sofa = g.spawn({ pos: [0, 0, 0], size: [2, 1, 1], solid: true });
      const back = g.spawn({ on: g.sofa, pos: [0, 0.2, 0.45], size: [2, 1.2, 0.2], solid: true });
      g.spawn({ on: back, pos: [0, 0.2, 0.6], size: [0.4, 1.4, 0.2], solid: true });
    },
    start(g) { g.players[0].score = Math.round(g.sofa.slide([0, 0, 4])[2] * 10); }`);
  expect(inside.players[0].score).toBe(40);
  expect(errors).toEqual([]);
});

test('a bot that goes to something solid stops at its edge, without looking at the whole field', async () => {
  const { errors, inside, tick, things, actors } = await play(
    `
    setup(g) {
      g.spawnPoints = [[15, 0, 15]];
      g.scatter('crate', 30, { radius: 24, gap: 3, avoid: g.spawnPoints });
      g.snail = g.spawn({ pos: [0, 0, 0], size: [2, 1.4, 3], solid: true });
    },
    tick(g, dt) { g.snail.moveTo([Math.sin(g.time * 0.15) * 10, 0, Math.cos(g.time * 0.15) * 10], dt); },
    bot(g, b) { b.goTo(g.snail); }`,
    [],
    1,
  );
  let looked = 0;
  for (let i = 0; i < 900; i++) {
    tick(1);
    looked += inside.nav.spent;
  }
  expect(looked / 900).toBeLessThan(60);
  const snail = things.find((e) => e.size[2] === 3);
  expect(Math.hypot(actors[0].c.x - snail.pos[0], actors[0].c.z - snail.pos[2])).toBeLessThan(3.5);
  expect(errors).toEqual([]);
});

test('a new wall changes the ways around it, and what is far away is not looked at again', async () => {
  const { inside, tick } = await play(
    `setup(g) { g.after(2, () => g.spawn({ pos: [0, 0, 0], size: [8, 3, 1], solid: true })); g.after(6, () => g.world({ ground: { on: false } })); }`,
  );
  const way = () => inside.nav.path([0, 0, 5], [0, 0, -5]) ?? [];
  const wide = () => Math.max(...way().map((p: number[]) => Math.abs(p[0]!)));
  tick(10);
  expect(wide()).toBeLessThan(1);
  inside.nav.path([40, 0, 40], [44, 0, 40]);
  const seen = inside.nav.cache.size;
  tick(90);
  expect(wide()).toBeGreaterThan(4);
  expect(inside.nav.cache.size).toBeGreaterThan(seen - 5);
  tick(120);
  expect(way()).toEqual([]);
});

test('who is shut in does not hide the way of the others', async () => {
  const { inside, tick } = await play(
    `setup(g) { for (const [x, z, w, d] of [[-20, -3, 6, 0.4], [-20, 3, 6, 0.4], [-23, 0, 0.4, 6], [-17, 0, 0.4, 6]]) g.spawn({ pos: [x, 0, z], size: [w, 3, d], solid: true }); }`,
  );
  tick(1);
  const { nav } = inside;
  const end = (from: number[]) => nav.path(from, [8, 0, 0])?.at(-1)?.[0] ?? null;
  expect(end([-20, 0, 0])).toBeLessThan(-17);
  expect(end([0, 0, 12])).toBeCloseTo(8, 0);
  // The one inside doesn't look at it all again.
  nav.spent = 0;
  end([-20, 0, 0]);
  expect(nav.spent).toBeLessThan(60);
});

test('a small room or platform is no closed place for who is inside of it', async () => {
  const room = await play(
    `setup(g) { for (const [x, z, w, d] of [[0, -2.7, 5.8, 0.4], [0, 2.7, 5.8, 0.4], [-2.7, 0, 0.4, 5.8], [2.7, 0, 0.4, 5.8]]) g.spawn({ pos: [x, 0, z], size: [w, 3, d], solid: true }); }`,
  );
  room.tick(1);
  const to = [0, 0, 0];
  const end = room.inside.nav.path([-2, 0, -2], to)?.at(-1) ?? [-2, 0, -2];
  expect(Math.hypot(end[0] - to[0]!, end[2] - to[2]!)).toBeLessThan(0.9);
});

test('a free place knows what was built in the same step', async () => {
  const { errors, things } = await play(`setup(g) {
    g.spawn({ pos: [0, 0, 0], size: [10, 2, 10], solid: true });
    for (let i = 0; i < 30; i++) { const pos = g.freePlace({ radius: 9, gap: 0, tries: 200 }); if (pos) g.spawn({ pos, size: [0.2, 0.2, 0.2], tag: 'small' }); }
  }`);
  expect(errors).toEqual([]);
  const small = things.filter((t) => t.size[0] < 1);
  expect(small.length).toBe(30);
  for (const t of small) expect(Math.max(Math.abs(t.pos[0]), Math.abs(t.pos[2]))).toBeGreaterThan(5);
});

test('a model with too many parts says so', async () => {
  const { errors } = await play(`setup(g) { g.model('m', { parts: Array.from({ length: 41 }, () => ({ at: [1, 0, 0], size: [1, 1, 1], both: true })) }); }`);
  expect(errors.join()).toContain('at most 80 parts');
});

test('the wind can change again and again, and stays a direction', async () => {
  const t = await play(`setup(game) { game.world({ wind: [1, 0, 2] }); game.every(0.1, () => game.world({ wind: [rand(-5, 5), 0, 3] })); }`);
  t.tick(30);
  expect(t.errors).toEqual([]);
  const winds = t.got.get('p')!.flatMap((m) => (m.w?.wind ? [m.w.wind] : []));
  expect(winds.length).toBeGreaterThan(3);
  for (const w of winds) expect(Array.isArray(w) && w.length === 3).toBe(true);
});

test('V: going, turning and leaning', async () => {
  const t = await play(`setup(game) {
    const near = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 0.001);
    if (!near(V.go([1, 2, 3], 0, 2), [1, 2, 1])) throw new Error('go by turn');
    if (!near(V.go([1, 2, 3], [0, 1, 0], 2), [1, 4, 3])) throw new Error('go by direction');
    if (V.bend(170, -170) !== 20 || V.bend(-170, 170) !== -20 || V.bend(0, 725) !== 5) throw new Error('bend');
    if (!near(V.lean(0, 30), [-30, 0, 0])) throw new Error('lean ' + V.lean(0, 30));
  }`);
  t.tick();
  expect(t.errors).toEqual([]);
});

test('felling: a tree falls on who stands under it, meets what is in its way once, and lies down', async () => {
  const t = await play(`use: [felling()],
    setup(g) { g.spawnPoints = [[0, 0, -3]]; g.state = { met: [], heads: 0, steps: 0 }; },
    start(g) {
      const thing = g.spawn({ model: 'tree', size: [2, 5, 2] });
      g.woodSound('creak', thing);
      g.state.f = { thing, at: [0, 0, 0], d: [0, 0, -1], tall: 5, a: 0.07, w: 0.3, meets: [{ far: 4, name: 'near' }, { far: 9, name: 'far' }],
        onMeet: (m) => g.state.met.push(m.name), onHead: () => g.state.heads++ };
    },
    tick(g, dt) {
      const s = g.state;
      if (!s.f) return;
      s.steps++;
      if (g.topple(s.f, dt)) return;
      if (s.steps < 20 || s.steps > 90) throw new Error('it took ' + s.steps);
      if (s.met.join() !== 'near' || !s.heads) throw new Error('met ' + s.met + ' heads ' + s.heads);
      if (Math.abs(s.f.thing.tilt[0] + 90) > 1) throw new Error('tilt ' + s.f.thing.tilt);
      s.f = null;
      g.players[0].score = 7;
    }`);
  t.tick(120);
  expect(t.errors).toEqual([]);
  expect(t.actors[0].score).toBe(7);
});

test('the light goes over slowly when asked, and at once the next time', async () => {
  const t = await play('start(g) { g.world({ exposure: 0.5, fade: 20 }); g.after(0.5, () => g.world({ exposure: 1 })); }');
  t.tick(60);
  expect(t.errors).toEqual([]);
  const fades = t.got.get('p')!.flatMap((m) => (m.w?.exposure === undefined ? [] : [m.w.fade]));
  expect(fades).toEqual([20, 0]);
});

test('who falls with the rescue kit is helped up by a friend, or gets up alone later', async () => {
  const { errors, tick } = await play(
    `
    use: [rescue({ secs: 1, alone: 4 })],
    setup(g) { g.spawnPoints = [[0, 0, 0], [1, 0, 0], [9, 0, 0]]; g.state = []; },
    start(g) { g.players.forEach((p, i) => p.teleport([[0, 0, 0], [1, 0, 0], [9, 0, 0]][i])); g.fall(g.players[0]); g.fall(g.players[2]); if (!g.players[0].down) throw new Error('stands'); },
    onRise(g, { player, friend }) { g.state.push([player.id, friend?.id ?? 0, Math.round(g.time)].join()); if (player.down || player.frozen) throw new Error('still down'); },
    tick(g) { if (g.time > 6 && !g.told) { g.told = true; const [a, b, c] = g.players; const want = [[a.id, b.id, 1], [c.id, 0, 4]].join('|'); if (g.state.join('|') !== want) throw new Error(g.state.join('|') + ' not ' + want); } }`,
    ['p', 'q', 'r'],
  );
  tick(400);
  expect(errors).toEqual([]);
});

test('the finale comes once, a throw lands where it should, and a move reaches the nearest', async () => {
  const { errors, tick } = await play(`
    setup(g) { g.spawnPoints = [[0, 0, 0, 0]]; g.n = 0; g.setTimer(4); g.finale(2, { text: 'Now' }, () => { g.n++; g.at = g.time; }); },
    start(g) {
      const v = V.lob([0, 1, 0], [6, 0, 2], 0.8, 12);
      if (V.dist(V.flown([0, 1, 0], v, 0.8, 12), [6, 0, 2]) > 0.001) throw new Error('lob');
      const list = [[0, 0, -3], [0, 0, -1], [0, 0, 3], [0, 0, -9]].map((pos) => ({ pos }));
      const got = g.players[0].within(list, { far: 4, wide: 0.5 }).map((o) => o.pos[2]).join();
      if (got !== '-1,-3') throw new Error('within ' + got);
    },
    onTimeUp(g) { if (g.n !== 1 || Math.abs(g.at - 2) > 0.2) throw new Error('finale ' + g.n + ' at ' + g.at); g.end(); }`);
  tick(200);
  expect(errors).toEqual([]);
});

test('a smaller team gets as much more as it has fewer players', async () => {
  const { errors } = await play(
    `
    teams: [{ name: 'A', color: '#ff0000' }, { name: 'B', color: '#0000ff' }],
    start(g) {
      g.players.forEach((p) => (p.score = 6));
      const n = [0, 1].map((t) => g.team(t).length);
      const want = [0, 1].map((t) => 6 * Math.max(...n)).join();
      const got = [g.teamScore(0), g.teamScore(1)].join();
      if (got !== want) throw new Error(got + ' for ' + n);
    }`,
    ['a', 'b', 'c'],
  );
  expect(errors).toEqual([]);
});

test('limbs reach the browser, and so does what a monster and a player do', async () => {
  const { errors, got, tick } = await play(`
    setup(g) {
      g.model('bug', { parts: [{ shape: 'sphere', at: [0, 1, 0], size: [1, 1, 1] }, { at: [0.2, 0.2, 0], size: [0.1, 0.4, 0.1], both: true, limb: 'leg' }, { at: [0, 1, 0], size: [1, 1, 1], limb: 'nose' }] });
      g.bug = g.spawn({ model: 'bug', trail: '#ff0000' });
    },
    start(g) { g.bug.act('wind', 0.5).act('nothing'); g.players[0].act('slam'); g.players[0].act('nothing'); g.bug.act('fall').remove(0.5); }`);
  tick(30);
  expect(errors).toEqual([]);
  const all = got.get('p')!;
  expect(JSON.stringify(all).match(/"limb":"\w+"/g)).toEqual(['"limb":"leg"', '"limb":"leg"']);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const events = all.flatMap((m) => m.ev ?? m.events ?? []).filter((e: any) => e.e === 'act' || e.e === 'move');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  expect(events.map((e: any) => e.n).sort()).toEqual(['fall', 'slam', 'wind']);
  expect(JSON.stringify(all)).toContain('"trail":"#ff0000"');
});

test('a button that does nothing says why, from the kits and from the game', async () => {
  const { errors, got } = await play(
    `use: [{ hud: () => ({ off: { Q: 'Nothing to drop', R: 'Not yet' } }) }], setup() {}, hud: () => ({ off: { R: '', F: 'Too far away' } })`,
  );
  expect(errors).toEqual([]);
  const seen = got.get('p')!.map((m) => JSON.stringify(m));
  const last = seen.findLast((s) => s.includes('"off"'));
  expect(last).toContain('"Q":"Nothing to drop"');
  expect(last).toContain('"F":"Too far away"');
  expect(last).not.toContain('Not yet');
});
