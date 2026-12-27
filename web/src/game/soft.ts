// What animals out of soft shapes have in common: parts for both sides, bones, colours, and movements that ease.
import * as THREE from 'three';
import type { Part } from './models.ts';

export type P3 = [number, number, number];
/** The same on both sides: k is -1 and 1. */
export const pair = (f: (k: number) => Part[]): Part[] => [-1, 1].flatMap(f);
/** Parts at another place, and with k = -1 as their own mirror image. */
export const moved = (parts: Part[], [x, y, z]: P3, k = 1): Part[] =>
  parts.map(([g, c, at, size, turn, mat]) => [
    k < 0 && typeof g === 'function' ? () => mirrored(g()) : g,
    c,
    [at[0] * k + x, at[1] + y, at[2] + z],
    size,
    turn && [turn[0], turn[1] * k, turn[2] * k],
    mat,
  ]);
/** A part from a shape that has its size and place already. */
export const own = (color: string, make: () => THREE.BufferGeometry): Part => [make, color, [0, 0, 0], [1, 1, 1]];
/** A colour between two others. */
export const mix = (a: string, b: string, k: number) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
/** A bone from one place to another, round at both ends. */
export function bone(a: P3, b: P3, thick: number, thin = thick): THREE.BufferGeometry {
  const from = new THREE.Vector3(...a);
  const way = new THREE.Vector3(...b).sub(from);
  const n = 7;
  const outline = [
    ...Array.from({ length: n }, (_, i) => new THREE.Vector2(Math.sin((i / (n - 1)) * 1.571) * thick, -Math.cos((i / (n - 1)) * 1.571) * thick)),
    ...Array.from({ length: n }, (_, i) => new THREE.Vector2(Math.cos((i / (n - 1)) * 1.571) * thin, way.length() + Math.sin((i / (n - 1)) * 1.571) * thin)),
  ];
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize());
  return new THREE.LatheGeometry(outline, 10).applyQuaternion(turn).translate(...a);
}
/** The other side of a shape, with its faces to the outside again. */
export function mirrored(from: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = (from.index ? from.toNonIndexed() : from).scale(-1, 1, 1);
  for (const name of ['position', 'normal']) {
    const a = g.getAttribute(name);
    for (let i = 0; i < a.count; i += 3) {
      const b = [a.getX(i), a.getY(i), a.getZ(i)] as const;
      a.setXYZ(i, a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1));
      a.setXYZ(i + 1, ...b);
    }
  }
  return g;
}

/** How much of the way to go in this frame, for something that eases to its goal. */
export const soft = (dt: number, rate: number) => 1 - Math.exp(-dt * rate);
export const within = (v: number, most: number) => Math.max(-most, Math.min(most, v));
