// What a script sees of a player: points, directions, and somebody who takes over.
import { expect, test } from 'vitest';
import { Room } from '../engine/room.ts';
import { DEFAULT_LOOK } from '../shared/look.ts';

test('gain, facing, and onDress after a swap', async () => {
  const logs: string[] = [];
  const room = await Room.open({
    code: `defineGame({
      name: 'T', about: 'A test', realm: 'plaza', players: { min: 1, max: 2, fill: 0 }, duration: 60,
      setup(game) { game.spawnPoints = [[0, 0.1, 0, 0]]; },
      start(game) {
        const [p] = game.players;
        p.gain(3, 'for nothing');
        console.log('score ' + p.score);
        console.log([[0, 0, -5], [0, 0, 5], [5, 0, 0]].map((v) => Math.round(p.facing(v))).map((v) => v + 0).join());
      },
      onSwap(game, { player }) { console.log('swap ' + player.isBot); },
      onDress(game, { player }) { console.log('dress ' + player.name); },
    })`,
    match: 't',
    settings: {},
    seed: 1,
    seats: [{ pid: 'a', name: 'Ada', look: DEFAULT_LOOK }],
    send() {},
    onLog: (_kind, text) => logs.push(text),
  });
  for (let i = 0; i < 300; i++) room.tick();
  room.connect('a', 'Ada', DEFAULT_LOOK, {}, false, { pet: null, horse: null });
  room.tick();
  room.disconnect('a');
  for (let i = 0; i < 60; i++) room.tick();
  expect(logs).toContain('score 3');
  expect(logs).toContain('1,-1,0');
  const swap = logs.findIndex((l) => l.startsWith('swap'));
  expect(swap).toBeGreaterThan(-1);
  expect(logs[swap + 1]).toMatch(/^dress/);
});
