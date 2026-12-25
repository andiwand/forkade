// What a realm does to the people in it, and playing from the side.
import { expect, test } from 'vitest';
import { Room } from '../engine/room.ts';
import { DEFAULT_LOOK } from '../shared/look.ts';
import { cleanManifest } from '../engine/manifest.ts';
import type { ClientMsg } from '../shared/protocol.ts';

async function open(rest: string) {
  const errors: string[] = [];
  const room = await Room.open({
    code: `defineGame({ name: 'T', about: 'x', players: { max: 2 }, duration: 0, ${rest} });`,
    match: 't',
    settings: {},
    seed: 1,
    seats: [{ pid: 'p', name: 'Ada', look: { ...DEFAULT_LOOK, shirt: '#ff5d5d', face: 'cool' } }],
    send() {},
    onEnd() {},
    onLog: (kind, text) => kind === 'error' && errors.push(text),
  });
  room.connect('p', 'Ada', { ...DEFAULT_LOOK, shirt: '#ff5d5d', face: 'cool' });
  let s = 0;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const me = () => [...(room as any).actors.values()][0] as { c: { x: number; y: number; z: number }; look: typeof DEFAULT_LOOK; dead: boolean };
  const go = (secs: number, o: object = {}) => {
    for (let i = 0; i < secs * 30; i++) {
      const steps = [0, 1].map(() => ({ s: ++s, mx: 0, mz: 0, b: 0, r: 0, p: 0, ...o }));
      room.message('p', { t: 'in', i: steps } as unknown as ClientMsg);
      room.tick();
    }
  };
  go(4);
  return { room, me, go, errors };
}

test('a realm dresses its people, and they stay who they are', async () => {
  const north = await open("realm: 'north', setup(g) { g.block([0, -1, 0], [20, 1, 20]); }");
  expect(north.me().look).toMatchObject({ hat: 'viking', outfit: 'fur', shirt: '#ff5d5d', face: 'cool' });
  const neon = await open("realm: 'neon', setup() {}");
  expect(neon.me().look).toMatchObject({ outfit: 'robot', shirt: '#ff5d5d' });
  const own = await open("realm: 'neon', costume: 'own', setup() {}");
  expect(own.me().look.outfit).toBe(DEFAULT_LOOK.outfit);
  const raw = { name: 'x', realm: 'neon' };
  expect(cleanManifest({ ...raw, costume: 'constructor' }).costume).toBe('robot');
});

test('styles are checked', async () => {
  expect((await open("realm: 'plaza', setup(g) { g.world({ style: 'pixel' }); }")).errors).toEqual([]);
  expect((await open("realm: 'plaza', setup(g) { g.world({ style: 'cubism' }); }")).errors.join()).toContain('styles');
});

test('from the side: one line, and ledges to jump through from below', async () => {
  const { me, go, errors } = await open(
    "realm: 'plaza', camera: 'side', setup(g) { g.spawn({ pos: [0, 1.2, 0], size: [6, 0.3, 3], solid: 'top' }); g.spawnPoints = [[0, 0, 0]]; }",
  );
  expect(errors).toEqual([]);
  go(0.5, { mz: 1 });
  expect(me().c.z).toBe(0);
  expect(me().c.y).toBeLessThan(0.1);
  go(0.1, { b: 1 });
  go(1.5);
  expect(me().c.y).toBeCloseTo(1.5, 1);
});

test('who has fallen out of the world does not fall for ever', async () => {
  const { me, go } = await open("realm: 'manor', setup(g) { g.spawnPoints = [[0, 0, 0]]; }");
  go(6);
  expect(me().dead).toBe(true);
  expect(me().c.y).toBeGreaterThan(-20);
});

test('a crowd of NPCs is not a crowd of twins', async () => {
  const { room } = await open("realm: 'plaza', setup(g) { for (let i = 0; i < 12; i++) g.npc({ pos: [i, 0, 5] }); }");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const looks = [...(room as any).actors.values()].map((a) => JSON.stringify(a.look));
  expect(new Set(looks).size).toBeGreaterThan(10);
});
