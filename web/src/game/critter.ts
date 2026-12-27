// Small animals of the forest: a squirrel that hops and climbs, and a bird that pecks and flies.
import * as THREE from 'three';
import { material } from './materials.ts';
import { build, type Part } from './models.ts';
import { Shelf } from './shelf.ts';

const DARK = '#2b2430';
type P3 = [number, number, number];
const pair = (f: (k: number) => Part[]): Part[] => [-1, 1].flatMap(f);
const by = (parts: Part[], [x, y, z]: P3): Part[] => parts.map(([a, b, p, ...rest]) => [a, b, [p[0] + x, p[1] + y, p[2] + z], ...rest]);

interface Shape {
  /** The body turns around its hips. */
  hips: P3;
  body: Part[];
  head: { at: P3; parts: Part[] };
  /** The big tail of a squirrel, and the short one of a bird. */
  tail: { at: P3; parts: Part[] };
  /** A wing or a hind leg, for the right side: the left one is its mirror image. */
  limb: { at: P3; parts: Part[] };
}
const SHAPES: Record<string, Shape> = {
  squirrel: {
    hips: [0, 0.1, 0.09],
    body: [
      ['s', 'A', [0, 0.03, -0.09], [0.17, 0.18, 0.34]],
      ['s', 'A', [0, 0.02, 0], [0.2, 0.2, 0.2]],
      ['s', 'B', [0, -0.01, -0.13], [0.13, 0.13, 0.22]],
      ...pair((k) => [['c', 'A', [k * 0.055, -0.045, -0.2], [0.045, 0.12, 0.045], [-12, 0, 0]]]),
    ],
    head: {
      at: [0, 0.08, -0.25],
      parts: [
        ['s', 'A', [0, 0.05, -0.02], [0.17, 0.16, 0.18]],
        ['s', 'B', [0, 0.02, -0.095], [0.1, 0.085, 0.1]],
        ['s', DARK, [0, 0.035, -0.145], [0.03, 0.025, 0.025]],
        ...pair((k): Part[] => [
          ['s', DARK, [k * 0.066, 0.075, -0.07], [0.03, 0.042, 0.035]],
          ['s', '#ffffff', [k * 0.074, 0.087, -0.082], [0.012, 0.012, 0.012]],
          ['k', 'A', [k * 0.055, 0.15, 0.005], [0.055, 0.1, 0.045], [0, 0, k * -12]],
        ]),
      ],
    },
    tail: {
      at: [0, 0.02, 0.07],
      parts: [
        ['s', 'A', [0, 0.05, 0.07], [0.1, 0.13, 0.16]],
        ['s', 'A', [0, 0.17, 0.12], [0.14, 0.22, 0.16]],
        ['s', 'A', [0, 0.3, 0.13], [0.16, 0.2, 0.17]],
        ['s', 'B', [0, 0.38, 0.17], [0.12, 0.13, 0.12]],
      ],
    },
    limb: {
      at: [0.075, 0, 0],
      parts: [
        ['s', 'A', [0.01, -0.02, 0], [0.075, 0.13, 0.14]],
        ['s', 'B', [0.012, -0.085, -0.05], [0.05, 0.035, 0.13]],
      ],
    },
  },
  bird: {
    hips: [0, 0.11, 0.02],
    body: [
      ['s', 'A', [0, 0.02, 0], [0.15, 0.16, 0.24]],
      ['s', 'B', [0, 0, -0.035], [0.135, 0.145, 0.18]],
      ...pair((k): Part[] => [
        ['c', '#c9803a', [k * 0.035, -0.08, 0], [0.013, 0.07, 0.013]],
        ['b', '#c9803a', [k * 0.035, -0.108, -0.018], [0.028, 0.008, 0.06]],
      ]),
    ],
    head: {
      at: [0, 0.07, -0.08],
      parts: [
        ['s', 'A', [0, 0.04, 0], [0.13, 0.125, 0.13]],
        ['s', 'B', [0, 0.02, -0.025], [0.1, 0.085, 0.1]],
        ['k', '#f2a53a', [0, 0.03, -0.085], [0.034, 0.07, 0.034], [-90, 0, 0]],
        ...pair((k): Part[] => [
          ['s', DARK, [k * 0.05, 0.055, -0.035], [0.022, 0.032, 0.028]],
          ['s', '#ffffff', [k * 0.057, 0.064, -0.044], [0.009, 0.009, 0.009]],
        ]),
      ],
    },
    tail: { at: [0, 0.03, 0.1], parts: [['b', 'A', [0, 0.01, 0.06], [0.07, 0.018, 0.14], [14, 0, 0]]] },
    limb: {
      at: [0.065, 0.05, 0],
      parts: [
        ['s', 'A', [0.09, 0, 0.01], [0.2, 0.03, 0.15]],
        ['s', 'A', [0.19, 0, 0.035], [0.14, 0.022, 0.1]],
      ],
    },
  },
};
export const CRITTERS = new Set(Object.keys(SHAPES));

/** Its parts while it stands still, for places where nothing moves. */
export const resting = (name: string): Part[] => {
  const s = SHAPES[name]!;
  const add = (a: P3): P3 => [s.hips[0] + a[0], s.hips[1] + a[1], s.hips[2] + a[2]];
  const folded: Part[] =
    name === 'bird' ? pair((k) => [['s', 'A', [k * 0.075, 0.03, 0.03], [0.03, 0.1, 0.2]]]) : pair((k) => by(s.limb.parts, [k * s.limb.at[0], 0, 0]));
  return [...by([...s.body, ...folded], s.hips), ...by(s.head.parts, add(s.head.at)), ...by(s.tail.parts, add(s.tail.at))];
};

const shelf = new Shelf(80);
export const forgetCritters = () => shelf.clear();

export class Critter {
  readonly root = new THREE.Group();
  readonly lean = 0;
  onStep: (() => void) | null = null;
  private bird: boolean;
  private body = new THREE.Group();
  private head = new THREE.Group();
  private tail = new THREE.Group();
  private limbs: { g: THREE.Group; k: number }[] = [];
  private life = Math.random() * 20;
  private phase = 0;
  private still = 0;
  /** From 0 to 1: how upright a squirrel sits, and how much a bird flies. */
  private pose = 0;
  private nod = 0;

  constructor(name: string, a: string, b: string) {
    this.bird = name === 'bird';
    const s = SHAPES[name]!;
    const add = (to: THREE.Object3D, part: string, parts: Part[]) => {
      for (const p of shelf.get([name, a, b, part].join(), () => build(parts, a, b))) {
        const m = new THREE.Mesh(p.geometry, material(p.kind));
        m.castShadow = true;
        to.add(m);
      }
    };
    this.body.position.set(...s.hips);
    add(this.body, 'body', s.body);
    this.head.position.set(...s.head.at);
    add(this.head, 'head', s.head.parts);
    this.tail.position.set(...s.tail.at);
    add(this.tail, 'tail', s.tail.parts);
    for (const k of [-1, 1]) {
      const g = new THREE.Group();
      g.position.set(k * s.limb.at[0], s.limb.at[1], s.limb.at[2]);
      if (k < 0) g.rotation.y = Math.PI;
      add(g, 'limb', s.limb.parts);
      if (this.bird) this.body.add(g);
      this.limbs.push({ g, k });
    }
    if (!this.bird) for (const l of this.limbs) (l.g.rotation.set(0, 0, 0), this.body.add(l.g));
    this.body.add(this.head, this.tail);
    this.root.add(this.body);
  }

  move(dt: number, speed: number, up: number, turn = 0) {
    this.life += dt;
    const fast = Math.hypot(speed, up);
    this.still = fast < 0.25 ? this.still + dt : 0;
    const look = Math.sin(this.life * 0.9) * Math.sin(this.life * 0.37);
    this.head.rotation.y = look * 0.7 * Math.min(1, this.still * 2) + Math.max(-0.4, Math.min(0.4, turn * 0.1));
    if (this.bird) this.fly(dt, speed, up);
    else this.hop(dt, fast);
  }

  private hop(dt: number, speed: number) {
    const go = Math.min(1, speed / 1.5);
    this.phase += dt * (speed > 0.25 ? 7 + speed * 1.7 : 0);
    // After a moment it sits up and nibbles.
    this.pose += ((this.still > 0.7 ? 1 : 0) - this.pose) * (1 - Math.exp(-dt * 7));
    const s = Math.sin(this.phase);
    this.body.rotation.x = this.pose * 1.05 + s * 0.24 * go;
    this.body.position.y = 0.1 + Math.max(0, s) * 0.07 * go;
    this.head.rotation.x = -this.pose * 0.95 - s * 0.16 * go + (this.pose > 0.5 && Math.sin(this.life * 0.5) > 0 ? Math.sin(this.life * 26) * 0.05 : 0);
    // Level while it runs, and up along the back when it sits.
    this.tail.rotation.x = 0.95 * go - this.pose * 1.15 + Math.sin(this.phase - 0.9) * 0.22 * go + Math.sin(this.life * 1.7) * 0.05;
    for (const { g } of this.limbs) g.rotation.x = -this.pose * 1 + s * 0.8 * go;
  }

  private fly(dt: number, speed: number, up: number) {
    const air = Math.abs(up) > 0.5 || speed > 2.2;
    this.pose += ((air ? 1 : 0) - this.pose) * (1 - Math.exp(-dt * 14));
    // On the ground it hops, and pecks a few times in a row.
    this.phase += dt * (air ? 34 : speed > 0.2 ? 16 : 0);
    const peck = !air && this.still > 0.4 && Math.sin(this.life * 0.8) > 0.25 ? Math.max(0, Math.sin(this.life * 9)) : 0;
    this.nod += (peck - this.nod) * (1 - Math.exp(-dt * 25));
    this.body.rotation.x = -this.nod * 0.95 + this.pose * Math.max(-0.5, Math.min(0.6, up * 0.12));
    this.body.position.y = 0.11 + (air || speed < 0.2 ? 0 : Math.abs(Math.sin(this.phase * 0.5)) * 0.045);
    this.head.rotation.x = -this.nod * 0.3;
    this.tail.rotation.x = this.nod * 0.4 + Math.max(0, Math.sin(this.life * 2.3) - 0.85) * 3;
    for (const { g, k } of this.limbs) {
      const flap = Math.sin(this.phase) * 0.95 + 0.15;
      // Folded they lie along its sides, with the tips to the back.
      g.scale.setScalar(0.72 + this.pose * 0.6);
      g.rotation.set(0, (k < 0 ? Math.PI : 0) + (1 - this.pose) * -k * 1.35, 0);
      g.rotation.z = this.pose * flap - (1 - this.pose) * 0.5;
    }
  }
}
