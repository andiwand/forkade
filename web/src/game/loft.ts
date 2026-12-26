// Shapes that boxes can't make: the hull of a ship, its deck, a sail in the wind and a breaking wave. Each is
// a small outline that changes on its way from one end to the other.
import * as THREE from 'three';

type P = [number, number, number];

/** Skin over outlines with the same number of corners. Hard edges, and every face looks away from the middle. */
function skin(rings: P[][]): THREE.BufferGeometry {
  const out: number[] = [];
  const [a, b, c, n, m] = [0, 0, 0, 0, 0].map(() => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
  for (let i = 0; i + 1 < rings.length; i++) {
    const [r, s] = [rings[i]!, rings[i + 1]!];
    m.set(0, 0, 0);
    for (const p of [...r, ...s]) m.add(a.set(...p));
    m.divideScalar(r.length * 2);
    for (let k = 0; k < r.length; k++) {
      const l = (k + 1) % r.length;
      for (const t of [
        [r[k]!, s[k]!, s[l]!],
        [r[k]!, s[l]!, r[l]!],
      ]) {
        a.set(...t[0]!);
        b.set(...t[1]!);
        c.set(...t[2]!);
        n.crossVectors(b.clone().sub(a), c.clone().sub(a));
        if (n.lengthSq() < 1e-10) continue;
        const away = n.dot(a.clone().add(b).add(c).divideScalar(3).sub(m)) > 0;
        out.push(...t[0]!, ...(away ? t[1]! : t[2]!), ...(away ? t[2]! : t[1]!));
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((out.length / 3) * 2), 2));
  return g;
}

/** Half of the length and of the width of the ship, and how high its deck lies. */
export const HULL = { long: 9.5, wide: 3.2, deck: 1.7 };
const keel = (t: number) => 2.2 * Math.abs(t) ** 5;
const rail = (t: number) => 2.4 + 0.9 * Math.abs(t) ** 3.5;
/** How far from the middle the hull is, at a part of its height. The sea stays outside of it: see the water in environment.ts. */
const side = (t: number, h: number) => HULL.wide * (1 - t ** 4) * Math.max(0, h) ** 0.3;
const STEPS = 30;
const along = Array.from({ length: STEPS + 1 }, (_, i) => Math.sin(((i / STEPS) * 2 - 1) * (Math.PI / 2)));

/** One plank of the hull, from a part of its height to another. It lies over the one below. */
export const strake = (k: number, low: number, high: number) =>
  skin(
    along.map((t) => {
      const [y0, y1] = [low, high].map((h) => keel(t) + (rail(t) - keel(t)) * h) as [number, number];
      const [x0, x1] = [side(t, low), side(t, high)];
      const z = t * HULL.long;
      return [
        [k * (x0 + 0.07), y0, z],
        [k * x1, y1, z],
        [k * Math.max(0, x1 - 0.16), y1, z],
        [k * Math.max(0, x0 - 0.12), y0, z],
      ];
    }),
  );

/** The rail on top of the hull. */
export const railing = (k: number) =>
  skin(
    along.map((t) => {
      const [x, y, z] = [side(t, 1), rail(t), t * HULL.long];
      return [
        [k * (x + 0.1), y - 0.08, z],
        [k * (x + 0.1), y + 0.1, z],
        [k * Math.max(0, x - 0.24), y + 0.1, z],
        [k * Math.max(0, x - 0.24), y - 0.08, z],
      ];
    }),
  );

/** A plank of the deck, between two parts of its width. All of them get narrow towards the ends. */
export const plank = (from: number, to: number) =>
  skin(
    along
      .filter((t) => Math.abs(t) < 0.93)
      .map((t) => {
        const w = side(t, (HULL.deck - keel(t)) / (rail(t) - keel(t))) - 0.06;
        const z = t * HULL.long;
        return [
          [from * w, HULL.deck - 0.1, z],
          [to * w, HULL.deck - 0.1, z],
          [to * w, HULL.deck, z],
          [from * w, HULL.deck, z],
        ];
      }),
  );

/** A stripe of a sail that is full of wind, number i of n. The wind blows to -z. */
export const sail = (i: number, n: number) =>
  skin(
    Array.from({ length: 11 }, (_, j) => {
      const v = j / 10;
      const at = (u: number, back: number): P => [
        (u - 0.5) * (5.8 - 0.5 * v),
        7.2 - 3.7 * v + Math.sin(u * Math.PI) * 0.25 * v,
        -0.2 - Math.sin(u * Math.PI) * Math.sin((0.08 + v * 0.8) * Math.PI) * 1.05 + back,
      ];
      return [at(i / n, 0), at((i + 0.5) / n, 0), at((i + 1) / n, 0), at((i + 1) / n, 0.14), at((i + 0.5) / n, 0.14), at(i / n, 0.14)];
    }),
  );

/** From the foot at the back over the crest to the foot in front: how far (to -x) and how high. */
const BACK: [number, number][] = [
  [3.6, -0.4],
  [2.4, 0.5],
  [1.2, 1.7],
  [0.2, 2.9],
  [-0.7, 3.6],
];
const FACE: [number, number][] = [
  [-1.6, 3.2],
  [-1.2, 2.5],
  [-0.9, 1.5],
  [-1.2, 0.6],
  [-2.2, -0.4],
];
const FOAM: [number, number][] = [
  [-0.2, 3.35],
  [-0.8, 3.85],
  [-1.6, 3.7],
  [-2.05, 3.1],
  [-1.5, 3],
  [-0.8, 3.3],
];
/** A wave that breaks towards -x: the water, or the foam on its crest. */
export const breaker = (foam: boolean) =>
  skin(
    Array.from({ length: 27 }, (_, i) => {
      const u = i / 13 - 1;
      const high = (1 - Math.abs(u) ** 2.6) * (0.92 + 0.08 * Math.sin(i * 2.1)) + 0.02;
      const bend = u * u * 2.2 + Math.sin(i * 1.3) * 0.12;
      return (foam ? FOAM : [...BACK, ...FACE]).map(([x, y]): P => [x * (0.45 + 0.55 * high) + bend, y * high - 0.3 * (1 - high), u * 13]);
    }),
  );
