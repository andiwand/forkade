/// <reference lib="dom" />
import * as THREE from 'three';
import { expect, test } from 'vitest';
import { Room } from '../engine/room.ts';
import { DEFAULT_LOOK } from '../shared/look.ts';
import { MODELS } from '../shared/models.ts';
import { CAMERA_UP, aimRay } from '../shared/physics.ts';
import { DINOS, Dino, posed } from '../web/src/game/dino.ts';
import { build } from '../web/src/game/models.ts';

const still = { speed: 0, up: 0, turn: 0, dizzy: false };

test('a dinosaur is as big as the list of models says', () => {
  expect(DINOS.size).toBe(4);
  for (const name of DINOS) {
    const box = new THREE.Box3();
    for (const p of build(posed(name), '#7cc46a', '#fff0c2')) {
      p.geometry.computeBoundingBox();
      box.union(p.geometry.boundingBox!);
    }
    const size = box.getSize(new THREE.Vector3()).toArray();
    MODELS[name]!.size.forEach((v: number, i: number) => expect(Math.abs(size[i]! / v - 1), name + ' ' + size).toBeLessThan(0.12));
    expect(Math.abs(box.min.y), name).toBeLessThan(0.05);
  }
});

test('its feet stay near the ground, whatever it does', { timeout: 30_000 }, () => {
  for (const name of DINOS)
    for (const big of [0.36, 1, 2]) {
      const d = new Dino(name, '#7cc46a', '#fff0c2');
      d.grow(big, true);
      const low = (g: Partial<typeof still> & { emote?: string }, secs: number) => {
        let min = Infinity;
        for (let i = 0; i < secs * 60; i++) {
          d.move(1 / 60, { ...still, ...g });
          if (i > 30) min = Math.min(min, new THREE.Box3().setFromObject(d.root, true).min.y);
          if (i > 60) break;
        }
        return min / big;
      };
      for (const [what, y] of Object.entries({
        stands: low({}, 2),
        walks: low({ speed: 5 }, 2),
        sits: low({ emote: 'sit' }, 2),
        roars: low({ emote: 'angry' }, 2),
      }))
        expect(Math.abs(y), [name, big, what].join(' ')).toBeLessThan(0.15);
    }
});

test('it steps, chews when it grows, and is never lost in numbers', () => {
  const d = new Dino('trex', '#7cc46a', '#fff0c2');
  let steps = 0;
  d.onStep = () => steps++;
  for (let i = 0; i < 120; i++) d.move(1 / 60, { ...still, speed: 4 });
  expect(steps).toBeGreaterThan(3);
  d.grow(1.5);
  for (let i = 0; i < 120; i++) d.move(1 / 60, { ...still, dizzy: i < 60, turn: 3 });
  expect(d.root.scale.x).toBeCloseTo(1.5, 2);
  expect(d.root.children[0]!.position.y).not.toBeNaN();
});

test('the camera and the body grow with the scale of a player', async () => {
  const at = { x: 0, y: 0, z: 0 } as Parameters<typeof aimRay>[0];
  expect(aimRay(at, 0, 0, 'third', null, 2).o[1]).toBeCloseTo(CAMERA_UP * 2);
  const logs: string[] = [];
  const room = await Room.open({
    code: `defineGame({ name: 'T', about: 'x', realm: 'plaza', players: { min: 1, max: 1, fill: 1 }, duration: 9,
      setup(game) {
        game.spawnPoints = [[0, 0, 0, 0]];
        game.world({ follow: 1.5 });
        const giant = game.npc({ pos: [10, 0, 0] });
        giant.scale = 4;
        const small = game.npc({ pos: [10.3, 0, 0] });
        const same = game.npc({ pos: [10, 0, 0.2] });
        same.scale = 3.5;
        game.spawn({ shape: 'cyl', pos: [1.2, 0, 0], size: [0.4, 1, 0.4], touch: true });
        game.after(1, () => console.log('before'));
        game.after(1.1, () => { game.players[0].scale = 3; });
        game.after(3, () => {
          console.log('small ' + (V.flat(small, [10.3, 0, 0]) < 0.1));
          console.log('same ' + (V.flat(giant, same) > 1.5));
        });
      },
      bot() {},
      onTouch() { console.log('touch'); } });`,
    match: 't',
    settings: {},
    seed: 1,
    seats: [{ pid: null, name: 'Bot', look: DEFAULT_LOOK }],
    send() {},
    onLog: (_kind, text) => logs.push(text),
  });
  for (let i = 0; i < 300; i++) room.tick();
  room.close();
  expect(logs).toEqual(['before', 'touch', 'small true', 'same true']);
});
