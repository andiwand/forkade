// The camera that follows a thing from higher up, and the balls of Tee Party, which stay on their course.
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { cleanEvent } from '../engine/clean.ts';
import { playtest } from '../engine/playtest.ts';

test('a camera behind a thing can be higher, within limits', () => {
  const cam = (o: object) => cleanEvent({ e: 'camera', cam: { follow: 3, ...o } });
  expect(cam({ back: 5, up: 2 })).toMatchObject({ cam: { follow: 3, back: 5, up: 2 } });
  expect(cam({})).toMatchObject({ cam: { back: 3, up: 0 } });
  expect(cam({ up: 1e9 })).toMatchObject({ cam: { up: 30 } });
  expect(cam({ up: 'high' })).toMatchObject({ cam: { up: 0 } });
});

test('a putt never goes through a board, always ends, and is the same every time', { timeout: 60_000 }, async () => {
  // The game itself without its setup: it only putts, from many places and in all directions.
  const code = readFileSync('games/tee-party.ts', 'utf8');
  const start = code.indexOf('defineGame({');
  const tail = code.slice(code.indexOf('/** The floor that a ball lies on. */'));
  const body = `
    let n = 0;
    const putt = (h, x, z, turn, speed, t) => {
      const b = Object.assign(newBall(x, heightAt(h, x, z), z), { vx: Math.sin(turn) * speed, vz: Math.cos(turn) * speed, still: false });
      for (let i = 0; i < 600 && !b.still && !b.in && !b.out; i++) {
        clock(h, (t += 1 / 30));
        for (let j = stepsOf(b, 1 / 30), k = j; j > 0; j--) roll(h, b, 1 / 30 / k);
      }
      return b;
    };
    defineGame({ name: 'T', about: 'x', realm: 'plaza', players: { min: 1, max: 2 }, duration: 8, tick() {
      for (let i = 0; i < 4; i++, n++) {
        const def = HOLES[n % HOLES.length];
        const h = lay(def, def.big && chance(0.5) ? 2.2 : 1);
        const [x, z] = n % 2 ? def.way[0] : def.cup;
        const args = [x + rand(-0.6, 0.6), z + rand(0, 0.8), rand(7), rand(1, speedOf(1)), rand(20)];
        const [a, b] = [putt(h, ...args), putt(h, ...args)];
        const say = def.name + ' ' + args.map((v) => v.toFixed(3)).join(' ');
        if (a.x !== b.x || a.z !== b.z) throw new Error('not the same: ' + say);
        if (!a.still && !a.in && !a.out) throw new Error('does not end: ' + say);
        if (a.out ? !def.water : heightAt(h, a.x, a.z) === null) throw new Error('off the course: ' + say);
      }
    } });`;
  const r = await playtest(code.slice(0, start) + body + '\n' + tail, { seed: 4, players: 1 });
  expect(r.errors).toEqual([]);
  expect(r.seconds).toBeGreaterThan(7);
});
