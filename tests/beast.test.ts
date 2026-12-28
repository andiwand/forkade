/// <reference lib="dom" />
import * as THREE from 'three';
import { expect, test } from 'vitest';
import { Beast } from '../web/src/game/beast.ts';

/** How fast the feet go to the back while they are on the ground, as a part of the speed: 1 is a foot that doesn't slide. */
function grip(name: string, speed: number, big = 1) {
  const b = new Beast(name, '#e8893c', '#fff3e0');
  b.root.scale.setScalar(big);
  const legs = (b as unknown as { legs: { lower: THREE.Group; k: number; front: boolean }[]; shape: { leg: number } }).legs;
  const long = (b as unknown as { shape: { leg: number } }).shape.leg;
  const foot = () => {
    b.root.updateMatrixWorld(true);
    return legs[0]!.lower.localToWorld(new THREE.Vector3(0, -long / 2, 0));
  };
  let was = foot();
  let most = 0;
  for (let i = 0; i < 480; i++) {
    b.move(1 / 120, speed, 0);
    const now = foot();
    if (i > 120) most = Math.max(most, (now.z - was.z) * 120);
    was = now;
  }
  return most / speed;
}

test('no animal slides over the ground: its legs are as fast as it runs', () => {
  for (const name of ['cat', 'dog', 'sheep', 'horse'])
    for (const speed of [0.6, 1.5, 3, 4.6, 7]) {
      const g = grip(name, speed);
      expect(g, name + ' ' + speed).toBeGreaterThan(0.75);
      expect(g, name + ' ' + speed).toBeLessThan(1.35);
    }
  expect(grip('cat', 2, 0.6)).toBeGreaterThan(0.75);
});
