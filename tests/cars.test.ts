// The cars kit: who sits where, driving with bots along streets, crashes, and the sound of the engine.
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { cleanEvent } from '../engine/clean.ts';
import { Room } from '../engine/room.ts';
import { DEFAULT_LOOK } from '../shared/look.ts';

test('a crew gets on, a bot finds the way around a shut street, and a wall stops the car', async () => {
  const said: any[] = [];
  const room = await Room.open({
    code: `defineGame({ name: 'T', about: 'x', realm: 'plaza', players: { max: 4 }, duration: 0, use: [cars()],
      setup(g) {
        const car = g.cars.add({ pos: [0, 0, 0], turn: 0, size: [3, 0.6, 7], seats: [[-0.6, 0.6, -1], [0.6, 0.6, -1]] });
        const map = g.streets([[0, 0], [0, -40], [40, -40], [40, 0]], [[0, 1], [1, 2], [2, 3], [3, 0]]);
        const long = () => map.from([0, 0, 0], 0).to([40, 0, -20]).long;
        const free = long();
        map.shut.add(3);
        g.state = { car, map, free, shut: long() };
        g.block([40, 0, 9], [12, 3, 1], '#ffffff');
      },
      start(g) {
        const { car, free, shut } = g.state;
        console.log(JSON.stringify(['seats', g.players.map((p) => car.enter(p)), g.cars.of(g.players[1]) === car, g.cars.of(g.players[2])]));
        console.log(JSON.stringify(['long', free, shut]));
      },
      onCrash(g, { car, speed }) { console.log(JSON.stringify(['crash', Math.round(car.at[0] / 4), speed > 4])); g.state.over = true; },
      tick(g, dt) {
        const { car, map, over } = g.state;
        if (!g.playing || over === 2) return;
        if (over) {
          car.leave(g.players[1]);
          console.log(JSON.stringify(['ride', V.flat(g.players[0], car.spot([0.6, 0.6, -1])) < 0.8, V.flat(g.players[1], car.at) < 5]));
          return (g.state.over = 2);
        }
        const to = [40, 0, 30];
        const way = V.flat(car.at, [40, 0, 0]) < 20 && car.at[0] > 30 ? [] : map.from(car.at, car.turn).to([40, 0, 0]).way;
        car.drive(car.pilot(way.find((q) => V.flat(q, car.at) > 8) ?? to, 50, dt), dt);
      } });`,
    match: 't',
    seed: 1,
    seats: [0, 1, 2].map((i) => ({ pid: null, name: 'B' + i, look: DEFAULT_LOOK, team: -1 })),
    send() {},
    onEnd() {},
    onLog: (kind, text) => said.push(kind === 'error' ? text : JSON.parse(text)),
  });
  for (let i = 0; i < 30 * 40; i++) room.tick();
  expect(said).toEqual([
    ['seats', [1, 0, -1], true, null],
    ['long', 60, 100],
    ['crash', 10, true],
    ['ride', true, true],
  ]);
});

test('no car drives by itself while a person has the wheel', async () => {
  // They get the wheel, and touch nothing for longer than anybody would wait.
  const games: [string, (code: string) => string][] = [
    ['wheres-the-fire', (code) => code],
    ['bank-holiday', (code) => code.replace('\n  start(game) {', () => '\n  start(game) {\n    game.after(1, () => this.board(game, game.players[0]!));')],
  ];
  for (const [name, change] of games) {
    const code = readFileSync('games/' + name + '.ts', 'utf8');
    const room = await Room.open({
      code: change(code),
      match: 't',
      seed: 2,
      seats: ['p', null, null].map((pid, i) => ({ pid, name: 'B' + i, look: DEFAULT_LOOK, team: -1 })),
      send() {},
      onEnd() {},
      onLog: (kind, text) => kind === 'error' && expect(text).toBe(''),
    });
    let [heard, fast] = [0, 0];
    for (let i = 0; i < 30 * 45; i++) {
      room.tick();
      for (const e of room.ents.values()) {
        if (typeof e.v.motor !== 'number') continue;
        heard++;
        fast = Math.max(fast, e.v.motor);
      }
    }
    expect(heard, name).toBeGreaterThan(300);
    expect(fast, name).toBe(0);
  }
}, 60_000);

test('one hears the engine while it is on, by how fast it goes, and a horn keeps its tone', async () => {
  const room = await Room.open({
    code: `defineGame({ name: 'T', about: 'x', realm: 'plaza', players: { max: 1 }, duration: 0, use: [cars()],
      setup(g) { g.state.car = g.cars.add({ pos: [0, 0, 0], size: [3, 0.6, 7], speed: 8 }); },
      start(g) { g.state.car.on = true; g.after(3, () => (g.state.car.on = false)); },
      tick(g, dt) { if (g.playing) g.state.car.drive({ go: g.state.car.on ? 1 : 0 }, dt); } });`,
    match: 't',
    seed: 1,
    seats: [{ pid: 'p', name: 'P', look: DEFAULT_LOOK, team: -1 }],
    send() {},
    onEnd() {},
    onLog() {},
  });
  const motor = () => [...room.ents.values()].map((e) => e.v.motor).find((m) => m !== undefined);
  const heard: unknown[] = [];
  for (let i = 0; i < 30 * 9; i++) {
    room.tick();
    if (heard.at(-1) !== motor()) heard.push(motor());
  }
  const fast = heard.filter((m) => typeof m === 'number') as number[];
  expect(Math.max(...fast)).toBe(8);
  expect(fast).toEqual([...fast].sort((a, b) => a - b));
  expect(motor()).toBeNull();
  const say = { e: 'synth', tones: [{ from: 440, secs: 0.4, hold: true }, { from: 780 }] };
  expect(cleanEvent(say)).toMatchObject({ tones: [{ from: 440, hold: true }, { from: 780 }] });
});
