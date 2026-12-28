// How much a game may use of the computer.
import { expect, test } from 'vitest';
import { Lane } from '../server/resources.ts';
import { RoomProcess } from '../server/rooms.ts';

const HUNGRY = `defineGame({ name: 'Hungry', about: 'x', realm: 'plaza', rating: 'everyone', players: { min: 1, max: 2 }, duration: 0,
  tick() { const end = Date.now() + 12; while (Date.now() < end); } });`;

const runs = (limits: { mb: number; cpu: number }) =>
  new Promise<string>((done) => {
    const room = new RoomProcess(
      (m) => {
        if (m.t === 'opened')
          setTimeout(() => {
            room.stop();
            done('still runs with ' + (room.usage!.cpu > 15 ? 'much' : 'little'));
          }, 25_000);
        else if (m.t === 'failed') done(m.error);
      },
      () => ({ games: 1, ...limits }),
    );
    room.send({ t: 'open', code: HUNGRY, match: 'x', settings: {}, seats: [], lobby: true });
  });

test('a game that needs too much is stopped, and others are left alone', { timeout: 60_000 }, async () => {
  expect(await Promise.all([runs({ mb: 4000, cpu: 15 }), runs({ mb: 20, cpu: 400 }), runs({ mb: 4000, cpu: 400 })])).toEqual([
    'The game needed too much time of the processor',
    'The game needed too much memory',
    'still runs with much',
  ]);
});

test('a script that hangs while its match opens is stopped', { timeout: 60_000 }, async () => {
  // To sort a long list is one step for the sandbox, so its own limit of time does not end this.
  const code = `defineGame({ name: 'Stuck', about: 'x', realm: 'plaza', rating: 'everyone', players: { min: 1, max: 2 }, duration: 0,
    setup() { const a = Array.from({ length: 300000 }, (_, i) => 'k' + ((i * 7919) % 300007)); for (;;) { a.sort(); a.reverse(); } } });`;
  const said = await new Promise((done) => {
    const room = new RoomProcess((m) => {
      if (m.t === 'opened' || m.t === 'failed') done(m.t === 'failed' ? m.error : 'opened');
    });
    room.send({ t: 'open', code, match: 'x', settings: {}, seats: [], lobby: true });
  });
  expect(said).toBe('The game hung');
});

test('playtests wait for their turn, also after one that failed', async () => {
  const lane = new Lane(2);
  const done: number[] = [];
  let most = 0;
  const job = (i: number) => async () => {
    most = Math.max(most, lane.running);
    await new Promise((r) => setTimeout(r, 5));
    done.push(i);
    if (i === 1) throw new Error('no');
  };
  const all = [0, 1, 2, 3, 4].map((i) => lane.run(job(i)));
  expect(lane.waiting).toBe(3);
  await Promise.allSettled(all);
  expect([most, lane.running, lane.waiting, done]).toEqual([2, 0, 0, [0, 1, 2, 3, 4]]);
});
