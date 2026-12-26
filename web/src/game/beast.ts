// Animals that walk by themselves: legs, neck and tail follow how fast they move and whether they are in the air.
import * as THREE from 'three';
import { build, type Part } from './models.ts';
import { material } from './materials.ts';

interface Shape {
  /** How long the legs are, and where: half the width between them, in front and behind. */
  leg: number;
  legs: [number, number, number];
  body: Part[];
  /** Upper and lower part of a leg, hanging down from 0. */
  upper: Part[];
  lower: Part[];
  neck: { at: [number, number, number]; parts: Part[] };
  tail: { at: [number, number, number]; parts: Part[]; up: number };
  /** Steps per metre, and how far the legs swing. */
  pace: number;
}

const DARK = '#2b2430';
const eyes = (x: number, y: number, z: number, r: number): Part[] =>
  [-1, 1].flatMap((k): Part[] => [
    ['s', DARK, [k * x, y, z], [r, r * 1.3, r]],
    ['s', '#ffffff', [k * (x + r * 0.28), y + r * 0.32, z - r * 0.28], [r * 0.34, r * 0.34, r * 0.34]],
  ]);

const SHAPES: Record<string, Shape> = {
  horse: {
    leg: 1.02,
    legs: [0.21, -0.56, 0.56],
    body: [
      ['r', 'A', [0, 1.28, 0], [0.62, 0.66, 1.62]],
      ['s', 'A', [0, 1.3, 0.55], [0.7, 0.72, 0.8]],
      ['s', 'A', [0, 1.28, -0.58], [0.64, 0.7, 0.7]],
      // Blanket, saddle, girth and stirrups.
      ['o', 'B', [0, 1.34, 0.06], [0.68, 0.62, 0.78]],
      ['r', '#7a4128', [0, 1.62, 0.04], [0.46, 0.16, 0.62]],
      ['r', '#7a4128', [0, 1.72, 0.34], [0.42, 0.18, 0.14]],
      ['o', '#5a3020', [0, 1.28, -0.06], [0.69, 0.7, 0.1]],
      ...[-1, 1].flatMap((k): Part[] => [
        ['b', '#5a3020', [k * 0.38, 1.24, -0.04], [0.04, 0.5, 0.07]],
        ['t', '#c9ced8', [k * 0.4, 0.96, -0.04], [0.18, 0.05, 0.18], [90, 90, 0], 'metal'],
      ]),
    ],
    upper: [['r', 'A', [0, -0.24, 0], [0.24, 0.6, 0.28]]],
    lower: [
      ['r', 'A', [0, -0.2, 0], [0.16, 0.5, 0.17]],
      ['c', '#fff3e0', [0, -0.36, 0], [0.19, 0.14, 0.2]],
      ['c', DARK, [0, -0.46, -0.01], [0.21, 0.12, 0.23]],
    ],
    neck: {
      at: [0, 1.46, -0.72],
      parts: [
        ['r', 'A', [0, 0.3, -0.2], [0.34, 0.92, 0.42], [-32, 0, 0]],
        ['r', 'A', [0, 0.72, -0.62], [0.32, 0.36, 0.5], [22, 0, 0]],
        ['r', 'A', [0, 0.6, -0.88], [0.26, 0.28, 0.4], [22, 0, 0]],
        ['r', '#fff3e0', [0, 0.56, -1.02], [0.24, 0.24, 0.2], [22, 0, 0]],
        ['r', '#fff3e0', [0, 0.86, -0.78], [0.1, 0.06, 0.34], [22, 0, 0]],
        ...eyes(0.15, 0.78, -0.72, 0.09),
        ...[-1, 1].flatMap((k): Part[] => [
          ['k', 'A', [k * 0.1, 0.98, -0.46], [0.11, 0.24, 0.08], [-8, 0, k * -12]],
          ['s', DARK, [k * 0.07, 0.6, -1.11], [0.04, 0.05, 0.04]],
        ]),
        // Mane and reins.
        ...[0, 1, 2, 3, 4].map((i): Part => ['r', 'B', [0, 0.04 + i * 0.2, 0.09 - i * 0.12], [0.13, 0.3, 0.24], [-32, 0, 0]]),
        ['r', 'B', [0, 0.92, -0.56], [0.14, 0.14, 0.26], [30, 0, 0]],
        ['o', '#5a3020', [0, 0.62, -0.86], [0.3, 0.07, 0.42], [-68, 0, 0]],
        ...[-1, 1].map((k): Part => ['b', '#5a3020', [k * 0.19, 0.42, -0.38], [0.025, 0.04, 1.02], [-26, 0, 0]]),
      ],
    },
    tail: {
      at: [0, 1.5, 0.92],
      up: 0.55,
      parts: [
        ['r', 'B', [0, -0.24, 0.02], [0.18, 0.56, 0.18]],
        ['r', 'B', [0, -0.56, 0.03], [0.22, 0.5, 0.2]],
      ],
    },
    pace: 0.62,
  },
  dog: {
    leg: 0.4,
    legs: [0.12, -0.27, 0.27],
    body: [
      ['r', 'A', [0, 0.54, 0], [0.34, 0.34, 0.84]],
      ['s', 'A', [0, 0.55, -0.26], [0.4, 0.42, 0.44]],
      ['r', 'B', [0, 0.44, -0.12], [0.3, 0.2, 0.66]],
      ['s', 'B', [0, 0.5, -0.4], [0.26, 0.3, 0.22]],
      // The harness.
      ['o', '#e4572e', [0, 0.55, -0.2], [0.41, 0.42, 0.07]],
      ['b', '#e4572e', [0, 0.73, 0.06], [0.06, 0.03, 0.56]],
    ],
    upper: [['r', 'A', [0, -0.1, 0], [0.13, 0.26, 0.16]]],
    lower: [
      ['r', 'B', [0, -0.09, 0], [0.09, 0.22, 0.1]],
      ['s', 'B', [0, -0.18, -0.03], [0.12, 0.08, 0.16]],
    ],
    neck: {
      at: [0, 0.62, -0.38],
      parts: [
        ['r', 'A', [0, 0.18, -0.12], [0.34, 0.32, 0.32]],
        ['r', 'B', [0, 0.12, -0.2], [0.29, 0.2, 0.2]],
        ['r', 'B', [0, 0.1, -0.35], [0.16, 0.14, 0.2]],
        ['s', DARK, [0, 0.15, -0.45], [0.07, 0.055, 0.05]],
        ['r', '#ff7a8a', [0.02, 0.03, -0.4], [0.07, 0.03, 0.13], [22, 0, 0]],
        ...eyes(0.085, 0.23, -0.275, 0.06),
        ...[-1, 1].flatMap((k): Part[] => [
          ['s', 'B', [k * 0.08, 0.3, -0.255], [0.06, 0.03, 0.04]],
          ['k', 'A', [k * 0.11, 0.4, -0.08], [0.12, 0.2, 0.07], [0, 0, k * -10]],
          ['k', '#ffc2c2', [k * 0.11, 0.38, -0.105], [0.07, 0.13, 0.04], [0, 0, k * -10]],
        ]),
      ],
    },
    tail: {
      at: [0, 0.66, 0.38],
      up: -2.1,
      parts: [
        ['r', 'A', [0, -0.14, 0], [0.13, 0.32, 0.13]],
        ['r', 'B', [0, -0.3, 0.07], [0.12, 0.16, 0.2]],
      ],
    },
    pace: 1.25,
  },
};
export const BEASTS = new Set(Object.keys(SHAPES));

/** The parts of a beast that stands still, for places where nothing moves. */
export const standing = (name: string): Part[] => {
  const s = SHAPES[name]!;
  const by = (parts: Part[], at: [number, number, number]): Part[] =>
    parts.map(([a, b, p, ...rest]) => [a, b, [p[0] + at[0], p[1] + at[1], p[2] + at[2]], ...rest]);
  return [
    ...s.body,
    ...by(s.neck.parts, s.neck.at),
    ...by(s.tail.parts, s.tail.at),
    ...[-1, 1].flatMap((k) =>
      [s.legs[1], s.legs[2]].flatMap((z) => [...by(s.upper, [k * s.legs[0], s.leg, z]), ...by(s.lower, [k * s.legs[0], s.leg / 2, z])]),
    ),
  ];
};

export class Beast {
  readonly root = new THREE.Group();
  readonly meshes: THREE.Mesh[] = [];
  private shape: Shape;
  private neck = new THREE.Group();
  private tail = new THREE.Group();
  private legs: { upper: THREE.Group; lower: THREE.Group; k: number; front: boolean }[] = [];
  private own: THREE.BufferGeometry[] = [];
  /** Where it is in its step, from 0 to 2π. */
  phase = Math.random() * 6;
  private life = Math.random() * 9;
  private tip = 0;
  /** Called with each beat of the hooves. */
  onStep: (() => void) | null = null;

  constructor(name: string, a: string, b: string) {
    const s = (this.shape = SHAPES[name]!);
    const add = (to: THREE.Object3D, parts: Part[]) => {
      for (const p of build(parts, a, b)) {
        const m = new THREE.Mesh(p.geometry, material(p.kind));
        m.castShadow = m.receiveShadow = true;
        this.own.push(p.geometry);
        this.meshes.push(m);
        to.add(m);
      }
    };
    add(this.root, s.body);
    this.neck.position.set(...s.neck.at);
    add(this.neck, s.neck.parts);
    this.tail.position.set(...s.tail.at);
    add(this.tail, s.tail.parts);
    this.root.add(this.neck, this.tail);
    for (const front of [true, false])
      for (const k of [-1, 1]) {
        const upper = new THREE.Group();
        const lower = new THREE.Group();
        upper.position.set(k * s.legs[0], s.leg, front ? s.legs[1] : s.legs[2]);
        lower.position.y = -s.leg / 2;
        add(upper, s.upper);
        add(lower, s.lower);
        upper.add(lower);
        this.root.add(upper);
        this.legs.push({ upper, lower, k, front });
      }
  }

  /** speed over the ground, and up. */
  move(dt: number, speed: number, up: number) {
    const s = this.shape;
    this.life += dt;
    const run = Math.min(1, speed / 11);
    const before = this.phase;
    const air = Math.abs(up) > 1.2;
    if (speed > 0.25 && !air) this.phase += dt * (3.5 + speed * s.pace * (1.35 - run * 0.45));
    if (!air && speed > 0.4 && Math.floor(before / Math.PI) !== Math.floor(this.phase / Math.PI)) this.onStep?.();
    const k = 1 - Math.exp(-dt * 16);
    const wide = speed > 0.25 ? 0.24 + run * 0.62 : 0;
    // A walk goes crosswise. In a gallop both front legs go nearly together, and so do the hind legs.
    const cross = Math.max(0, 1 - run * 1.6);
    for (const l of this.legs) {
      const t = this.phase + (l.front ? 0 : 2.6) + (l.k < 0 ? 0.55 : 0) + (l.k < 0 ? (Math.PI - 0.55) * cross : 0);
      let a = Math.sin(t) * wide;
      let b = -Math.max(0, Math.cos(t)) * wide * 1.35;
      if (air) [a, b] = l.front ? [up > 0 ? 1.15 : 0.75, up > 0 ? -1.7 : -0.5] : [up > 0 ? -0.55 : -0.95, up > 0 ? -0.2 : -0.75];
      // Forward is to -z.
      l.upper.rotation.x += (a - l.upper.rotation.x) * k;
      l.lower.rotation.x += (b - l.lower.rotation.x) * k;
    }
    this.tip += ((air ? Math.max(-0.42, Math.min(0.42, up * 0.055)) : Math.sin(this.phase + 1) * 0.075 * run) - this.tip) * (1 - Math.exp(-dt * 12));
    this.root.rotation.x = this.tip;
    this.root.position.y = air ? 0 : Math.abs(Math.sin(this.phase)) * 0.07 * run * s.leg;
    const idle = 1 - Math.min(1, speed);
    this.neck.rotation.x = -this.tip * 0.6 - run * 0.24 + Math.sin(this.life * 0.7) * 0.07 * idle - Math.sin(this.phase + 0.6) * 0.09 * run;
    this.neck.rotation.y = Math.sin(this.life * 0.37) * 0.22 * idle;
    this.tail.rotation.set(
      -s.tail.up * (s.tail.up > 0 ? 0.35 + run * 1.3 : 1) + Math.sin(this.life * 2.1) * 0.05,
      0,
      Math.sin(this.life * (s.tail.up < 0 ? 9 : 1.7)) * (s.tail.up < 0 ? 0.28 : 0.16),
    );
  }

  dispose() {
    for (const g of this.own) g.dispose();
  }
}
