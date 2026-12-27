// A friendly dragon to ride: round, with short horns and big eyes. Its wings, neck, jaw, legs and tail turn around
// joints of their own. It flaps when it climbs or hangs in the air, and glides when it is fast or goes down.
import * as THREE from 'three';
import { skin, type Ring } from './loft.ts';
import { material } from './materials.ts';
import { build, type Part } from './models.ts';
import { Shelf } from './shelf.ts';

type P3 = [number, number, number];
const DARK = '#2b2430';
const CREAM = '#fff1d6';
const SADDLE = '#8a4b2d';
const LEATHER = '#5a3020';
const pair = (f: (k: number) => Part[]): Part[] => [-1, 1].flatMap(f);

/** Where things are joined. The wings and legs are for the right side: the left ones are mirror images. */
const AT = {
  saddle: [0, 1.7, -0.36] as P3,
  neck: [0, 1.5, -0.92] as P3,
  head: [0, 0.88, -0.6] as P3,
  jaw: [0, -0.1, -0.2] as P3,
  mouth: [0, -0.06, -0.86] as P3,
  tail: [0, 1.2, 1.02] as P3,
  wing: [0.36, 1.6, 0.12] as P3,
  hand: [1.35, 0, -0.42] as P3,
  hind: [0.42, 0.92, 0.58] as P3,
  front: [0.36, 0.98, -0.62] as P3,
};
/** The parts of the tail: how long each is, and how thick it begins. The last number is where the tip begins. */
const TAIL = 0.52;
const THICK = [0.72, 0.52, 0.36, 0.24, 0.14];

/** A flat piece of skin between points [x, z]. Between two of them that are marked it hangs in, like the edge of an umbrella. */
function membrane(points: [number, number, number?][]): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(points[0]![0], points[0]![1]);
  points.slice(1).forEach(([x, z, sag], i) => {
    const [px, pz] = points[i]!;
    if (sag) s.quadraticCurveTo((x + px) / 2 - 0.02, (z + pz) / 2 - sag, x, z);
    else s.lineTo(x, z);
  });
  return new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: false, curveSegments: 6 }).rotateX(Math.PI / 2).translate(0, 0.018, 0);
}
/** A bone from one place to another, round at both ends. */
function bone(a: P3, b: P3, thick: number, thin = thick): THREE.BufferGeometry {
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
const own = (color: string, make: () => THREE.BufferGeometry): Part => [make, color, [0, 0, 0], [1, 1, 1]];
const mix = (a: string, b: string, k: number) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();

const BODY: Ring[] = [
  [0, 1.36, -1.2, 0.2, 0.24],
  [0, 1.34, -1.08, 0.62, 0.72],
  [0, 1.28, -0.8, 0.86, 0.92],
  [0, 1.24, -0.36, 0.94, 0.94],
  [0, 1.17, 0.1, 1.16, 1.12],
  [0, 1.14, 0.5, 1.16, 1.12],
  [0, 1.17, 0.88, 0.92, 0.92],
  [0, 1.2, 1.18, 0.56, 0.58],
  [0, 1.2, 1.26, 0.16, 0.16],
];
/** The body at a place along it: how high its middle is, how wide and how high. */
const bodyAt = (z: number) => {
  const i = Math.max(
    1,
    BODY.findIndex((r) => r[2] >= z),
  );
  const [a, b] = [BODY[i - 1]!, BODY[i]!];
  const k = (z - a[2]) / (b[2] - a[2]);
  return [1, 3, 4].map((n) => a[n]! + (b[n]! - a[n]!) * k) as P3;
};

/** All parts, by the joint that they hang on. */
function shapes(a: string): Record<string, Part[]> {
  const deep = mix(a, '#20183a', 0.3);
  const light = mix(a, '#fff3d8', 0.42);
  const spike = (y: number, z: number, s: number): Part => ['k', 'B', [0, y + s * 0.42, z + s * 0.12], [s * 0.42, s, s * 0.9], [24, 0, 0]];
  return {
    body: [
      skin('A', BODY, { upright: true, corners: 22 }),
      // Scales across the belly, each over the edge of the next one.
      ...Array.from({ length: 8 }, (_, i): Part => {
        const z = -0.98 + i * 0.26;
        const [y, w, h] = bodyAt(z);
        return ['s', 'B', [0, y - h * 0.29, z], [w * 0.8, h * 0.52, 0.36], [i < 3 ? 14 : i > 5 ? -12 : 0, 0, 0]];
      }),
      ...[0.34, 0.66, 0.96].map((z) => spike(bodyAt(z)[0] + bodyAt(z)[2] / 2 - 0.05, z, 0.34 - Math.abs(z - 0.5) * 0.12)),
    ],
    // The saddle with its blanket, which goes around the belly.
    tack: [
      skin(
        deep,
        [
          [0, 1.28, -0.64, 0.88, 0.9],
          [0, 1.27, -0.6, 0.95, 0.98],
          [0, 1.25, -0.36, 1.0, 1.0],
          [0, 1.24, -0.12, 1.1, 1.08],
          [0, 1.24, -0.08, 1.05, 1.02],
        ],
        { upright: true, corners: 22 },
      ),
      skin(
        SADDLE,
        [
          [0, 1.9, -0.66, 0.1, 0.06],
          [0, 1.87, -0.61, 0.26, 0.16],
          [0, 1.76, -0.46, 0.44, 0.14],
          [0, 1.75, -0.24, 0.52, 0.16],
          [0, 1.85, -0.06, 0.48, 0.18],
          [0, 1.93, 0.0, 0.3, 0.08],
        ],
        { square: 2.6 },
      ),
    ],
    neck: [
      skin(
        'A',
        [
          [0, -0.3, 0.2, 0.3, 0.3],
          [0, -0.12, 0.08, 0.74, 0.72],
          [0, 0.16, -0.14, 0.62, 0.6],
          [0, 0.44, -0.34, 0.5, 0.5],
          [0, 0.72, -0.5, 0.46, 0.46],
          [0, 0.95, -0.6, 0.4, 0.4],
        ],
        { corners: 18 },
      ),
      ...Array.from({ length: 5 }, (_, i): Part => {
        const k = i / 4;
        return ['s', 'B', [0, -0.12 + k * 0.72, -0.13 - k * 0.45], [0.5 - k * 0.14, 0.3, 0.36 - k * 0.08], [-38, 0, 0]];
      }),
      spike(0.26, 0.24, 0.3),
      spike(0.52, 0.04, 0.29),
      spike(0.78, -0.13, 0.26),
    ],
    // The reins, from the head to where the hands are.
    reins: [
      ...pair((k) => [
        own(LEATHER, () => bone([k * 0.3, 0.8, -0.72], [k * 0.31, 0.42, -0.1], 0.022)),
        own(LEATHER, () => bone([k * 0.31, 0.42, -0.1], [k * 0.1, 0.66, 0.24], 0.022)),
      ]),
    ],
    head: [
      // A round skull, and a snout that is a little wider in front.
      skin(
        'A',
        [
          [0, 0.1, 0.36, 0.14, 0.14],
          [0, 0.12, 0.28, 0.5, 0.5],
          [0, 0.16, 0.06, 0.78, 0.74],
          [0, 0.16, -0.16, 0.76, 0.7],
          [0, 0.1, -0.4, 0.6, 0.48],
          [0, 0.05, -0.62, 0.58, 0.36],
          [0, 0.05, -0.84, 0.56, 0.34],
          [0, 0.05, -0.96, 0.4, 0.24],
          [0, 0.05, -1.0, 0.12, 0.08],
        ],
        { upright: true, corners: 20, square: 2.2 },
      ),
      ...pair((k): Part[] => [
        ['s', 'A', [k * 0.15, 0.22, -0.84], [0.19, 0.16, 0.22]],
        ['s', DARK, [k * 0.165, 0.245, -0.925], [0.075, 0.07, 0.06]],
        // Eyes, with lids that look kind.
        ['s', '#ffffff', [k * 0.27, 0.3, -0.26], [0.26, 0.3, 0.24]],
        ['s', DARK, [k * 0.31, 0.3, -0.335], [0.16, 0.2, 0.13]],
        ['s', '#ffffff', [k * 0.335, 0.35, -0.392], [0.06, 0.065, 0.04]],
        ['s', 'A', [k * 0.265, 0.4, -0.21], [0.31, 0.2, 0.28], [0, 0, k * -16]],
        ['s', '#ff9a8a', [k * 0.315, 0.1, -0.34], [0.1, 0.12, 0.17]],
        // Horns that bend back, and ears like small fins.
        skin(CREAM, [
          [k * 0.2, 0.4, 0.05, 0.2, 0.2],
          [k * 0.25, 0.6, 0.14, 0.17, 0.17],
          [k * 0.29, 0.78, 0.29, 0.11, 0.11],
          [k * 0.3, 0.86, 0.45, 0.03, 0.03],
        ]),
        skin(
          light,
          [
            [k * 0.32, 0.16, 0.08, 0.05, 0.22],
            [k * 0.5, 0.22, 0.18, 0.05, 0.32],
            [k * 0.68, 0.28, 0.3, 0.03, 0.16],
            [k * 0.74, 0.3, 0.35, 0.01, 0.02],
          ],
          { corners: 8 },
        ),
      ]),
      ['k', 'B', [0, 0.6, 0.06], [0.13, 0.28, 0.24], [26, 0, 0]],
      ...pair((k): Part[] => [['k', '#ffffff', [k * 0.17, -0.12, -0.84], [0.07, 0.11, 0.07], [180, 0, 0]]]),
    ],
    bridle: [own(LEATHER, () => new THREE.TorusGeometry(0.31, 0.024, 6, 24).scale(1, 0.72, 1).translate(0, 0.06, -0.56))],
    lids: pair((k) => [['s', 'A', [k * 0.287, 0.3, -0.285], [0.32, 0.37, 0.36]]]),
    jaw: [
      skin(
        'B',
        [
          [0, 0.0, 0.14, 0.3, 0.12],
          [0, -0.01, -0.02, 0.54, 0.2],
          [0, -0.01, -0.34, 0.52, 0.18],
          [0, 0.0, -0.6, 0.48, 0.16],
          [0, 0.01, -0.72, 0.3, 0.1],
          [0, 0.01, -0.75, 0.08, 0.04],
        ],
        { upright: true, corners: 16, square: 2.3 },
      ),
      ['s', '#e8636b', [0, 0.06, -0.34], [0.3, 0.08, 0.52]],
    ],
    ...Object.fromEntries(
      [0, 1, 2, 3].map((i): [string, Part[]] => {
        const [w, n] = [THICK[i]!, THICK[i + 1]!];
        return [
          'tail' + i,
          [
            skin(
              'A',
              [
                [0, 0, -w * 0.4, w * 0.5, w * 0.5],
                [0, 0, -w * 0.16, w * 0.94, w * 0.94],
                [0, 0, 0.06, w, w],
                [0, 0, TAIL * 0.6, (w + n) / 2, (w + n) / 2],
                [0, 0, TAIL + 0.05, n, n],
                [0, 0, TAIL + n * 0.4, n * 0.5, n * 0.5],
              ],
              { upright: true, corners: 16 },
            ),
            ['s', 'B', [0, -w * 0.24, TAIL * 0.42], [w * 0.7, w * 0.48, TAIL * 1.02]],
            spike(w * 0.4, TAIL * 0.4, 0.25 - i * 0.03),
            // A tip like the ace of spades.
            ...(i === 3
              ? ([
                  ['k', 'B', [0, 0, TAIL + 0.38], [0.62, 0.62, 0.17], [90, 0, 0]],
                  ['s', 'B', [0.15, 0, TAIL + 0.08], [0.32, 0.17, 0.22]],
                  ['s', 'B', [-0.15, 0, TAIL + 0.08], [0.32, 0.17, 0.22]],
                ] as Part[])
              : []),
          ],
        ];
      }),
    ),
    // The arm of a wing, up to its wrist, and the hand with three fingers.
    wing: [
      own(light, () =>
        membrane([
          [-0.12, -0.12],
          [1.35, -0.42],
          [1.2, 0.98],
          [0.62, 0.86, 0.16],
          [-0.12, 0.78, 0.14],
        ]),
      ),
      own(deep, () => bone([-0.08, 0, -0.04], [0.68, 0.05, -0.36], 0.12, 0.085)),
      own(deep, () => bone([0.68, 0.05, -0.36], [1.35, 0, -0.42], 0.085, 0.07)),
      own(deep, () => bone([0.5, 0, -0.24], [0.62, 0, 0.84], 0.045, 0.02)),
    ],
    hand: [
      own(light, () =>
        membrane([
          [0, 0],
          [0.75, -0.08],
          [1.55, 0.5],
          [0.98, 1.02, 0.2],
          [0.42, 1.36, 0.2],
          [-0.15, 1.4, 0.16],
        ]),
      ),
      own(deep, () => bone([0, 0, 0], [0.8, 0.02, -0.06], 0.07, 0.05)),
      own(deep, () => bone([0.8, 0.02, -0.06], [1.55, 0, 0.5], 0.05, 0.02)),
      own(deep, () => bone([0.02, 0, 0.02], [0.98, 0, 1.0], 0.045, 0.02)),
      own(deep, () => bone([0, 0, 0.02], [0.42, 0, 1.34], 0.045, 0.02)),
      own(deep, () => bone([0, 0, 0.02], [-0.13, 0, 1.38], 0.045, 0.02)),
      own(CREAM, () => bone([0, 0.02, -0.02], [0.04, 0.05, -0.2], 0.05, 0.012)),
    ],
    hind: [
      skin('A', [
        [0, 0.26, 0, 0.2, 0.3],
        [0.02, 0.08, 0, 0.44, 0.62],
        [0.03, -0.2, 0.02, 0.38, 0.5],
        [0.03, -0.44, 0.06, 0.25, 0.28],
        [0.03, -0.66, 0.06, 0.22, 0.24],
      ]),
      ['s', 'A', [0.03, -0.72, -0.06], [0.32, 0.22, 0.48]],
      ...[-0.1, 0, 0.1].map((x): Part => own(CREAM, () => bone([0.03 + x, -0.74, -0.25], [0.03 + x * 1.15, -0.8, -0.38], 0.05, 0.016))),
    ],
    front: [
      skin('A', [
        [0, 0.18, 0, 0.14, 0.16],
        [0, 0.04, 0, 0.3, 0.34],
        [0.01, -0.2, -0.02, 0.23, 0.25],
        [0.01, -0.44, -0.08, 0.18, 0.19],
      ]),
      ['s', 'A', [0.01, -0.5, -0.14], [0.24, 0.18, 0.32]],
      ...[-0.075, 0, 0.075].map((x): Part => own(CREAM, () => bone([0.01 + x, -0.52, -0.27], [0.01 + x * 1.15, -0.57, -0.37], 0.038, 0.013))),
    ],
  };
}

const shelf = new Shelf(260);
export const forgetDragons = () => shelf.clear();

/** The parts of a dragon with its wings out, for places where nothing moves. */
export const spread = (): Part[] => {
  const s = shapes('#58b368');
  const by = (parts: Part[], [x, y, z]: P3, k = 1): Part[] =>
    parts.map(([g, c, at, size, turn, mat]) => [
      k < 0 && typeof g === 'function' ? () => mirrored(g()) : g,
      c,
      [at[0] * k + x, at[1] + y, at[2] + z],
      size,
      turn && [turn[0], turn[1] * k, turn[2] * k],
      mat,
    ]);
  const sum = (a: P3, b: P3): P3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const side = (at: P3, k: number): P3 => [at[0] * k, at[1], at[2]];
  const head = sum(AT.neck, AT.head);
  return [
    ...s.body!,
    ...s.tack!,
    ...by(s.neck!, AT.neck),
    ...by(s.head!, head),
    ...by(s.jaw!, sum(head, AT.jaw)),
    ...[0, 1, 2, 3].flatMap((i) => by(s['tail' + i]!, sum(AT.tail, [0, 0, i * TAIL]))),
    ...[-1, 1].flatMap((k) => [
      ...by(s.wing!, side(AT.wing, k), k),
      ...by(s.hand!, side(sum(AT.wing, AT.hand), k), k),
      ...by(s.hind!, side(AT.hind, k), k),
      ...by(s.front!, side(AT.front, k), k),
    ]),
  ];
};
/** The other side of a shape, with its faces to the outside again. */
function mirrored(from: THREE.BufferGeometry): THREE.BufferGeometry {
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

/** Fire: balls that grow on their way and go from yellow to red. */
const PUFFS = 48;
const REACH = 6.6;
const HOT = ['#fff3b0', '#ffd23f', '#ff9b2f', '#f2552c'].map((c) => new THREE.Color(c));
const ball = new THREE.IcosahedronGeometry(0.5, 1);
const flame = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.86 });

const soft = (dt: number, rate: number) => 1 - Math.exp(-dt * rate);
const within = (v: number, most: number) => Math.max(-most, Math.min(most, v));

export interface Flight {
  speed: number;
  up: number;
  /** Radians per second. */
  turn: number;
  /** It sits, with folded wings. */
  rests: boolean;
  /** It tumbles. */
  dizzy: boolean;
  /** Somebody sits on it. */
  ridden: boolean;
}

export class Dragon {
  readonly root = new THREE.Group();
  /** Where its rider sits. */
  readonly saddle = new THREE.Object3D();
  /** Called with each beat of the wings. */
  onStep: (() => void) | null = null;
  private body = new THREE.Group();
  private neck = new THREE.Group();
  private head = new THREE.Group();
  private jaw = new THREE.Group();
  private tail: THREE.Group[] = [];
  private wings: { arm: THREE.Group; hand: THREE.Group }[] = [];
  private legs: { g: THREE.Group; front: boolean; k: number }[] = [];
  /** Saddle and reins: only for who has a rider. */
  private tack: THREE.Group[] = [];
  private lids = new THREE.Group();
  private fire: THREE.InstancedMesh | null = null;
  private burns: string | null = null;
  private heat = 0;
  private life = Math.random() * 20;
  private beat = Math.random() * 6;
  /** 1 in the air, 0 at rest. */
  private air = 1;
  /** For how long it has been at rest: after a while it sleeps. */
  private still = 99;
  private sleep = 0;
  private effort = 0.5;
  private lean = 0;
  private tip = 0;
  private roll = 0;
  private bend = 0;

  constructor(a: string, b: string) {
    const s = shapes(a);
    const add = (to: THREE.Object3D, part: string) => {
      for (const p of shelf.get([a, b, part].join(), () => build(s[part]!, a, b))) {
        const m = new THREE.Mesh(p.geometry, material(p.kind));
        m.castShadow = m.receiveShadow = true;
        to.add(m);
      }
      return to as THREE.Group;
    };
    add(this.body, 'body');
    this.neck.position.set(...AT.neck);
    this.head.position.set(...AT.head);
    this.jaw.position.set(...AT.jaw);
    this.body.add(add(this.neck, 'neck'));
    this.neck.add(add(this.head, 'head'));
    this.head.add(add(this.jaw, 'jaw'), add(this.lids, 'lids'));
    for (const [to, part] of [
      [this.body, 'tack'],
      [this.neck, 'reins'],
      [this.head, 'bridle'],
    ] as const) {
      const g = add(new THREE.Group(), part);
      to.add(g);
      this.tack.push(g);
    }
    let last: THREE.Object3D = this.body;
    for (const i of [0, 1, 2, 3]) {
      const g = add(new THREE.Group(), 'tail' + i);
      if (i) g.position.z = TAIL;
      else g.position.set(...AT.tail);
      last.add(g);
      this.tail.push((last = g) as THREE.Group);
    }
    for (const k of [-1, 1]) {
      // One side is the mirror image of the other.
      const side = new THREE.Group();
      side.scale.x = k;
      const arm = add(new THREE.Group(), 'wing');
      const hand = add(new THREE.Group(), 'hand');
      arm.position.set(...AT.wing);
      hand.position.set(...AT.hand);
      arm.add(hand);
      side.add(arm);
      this.wings.push({ arm, hand });
      for (const front of [true, false]) {
        const g = add(new THREE.Group(), front ? 'front' : 'hind');
        g.position.set(...(front ? AT.front : AT.hind));
        side.add(g);
        this.legs.push({ g, front, k });
      }
      this.body.add(side);
    }
    this.saddle.position.set(...AT.saddle);
    this.body.add(this.saddle);
    // It leans and tumbles around its middle, not around its feet.
    this.body.position.y = -1.2;
    this.root.add(new THREE.Group().add(this.body));
    this.root.children[0]!.position.y = 1.2;
  }

  /** The colour of the fire that it breathes, or null for none. */
  breathe(color: string | null) {
    this.burns = color;
    if (!color || this.fire) return;
    this.fire = new THREE.InstancedMesh(ball, flame, PUFFS);
    this.fire.frustumCulled = false;
    this.fire.position.set(...AT.mouth);
    this.fire.setColorAt(0, HOT[0]!);
    this.head.add(this.fire);
  }

  move(dt: number, f: Flight) {
    this.life += dt;
    const t = this.life;
    this.air += ((f.rests ? 0 : 1) - this.air) * soft(dt, 5);
    const air = this.air;
    this.still = f.rests ? this.still + dt : 0;
    this.sleep += ((this.still > 12 ? 1 : 0) - this.sleep) * soft(dt, 3);
    const sleep = this.sleep;
    for (const g of this.tack) g.visible = f.ridden;
    this.lids.visible = sleep > 0.5 || f.dizzy || t % 3.7 < 0.13;
    const fast = Math.min(1, f.speed / 9);
    // Hard work on the way up and on the spot, and now and then a few beats while it glides.
    const now = f.up > 0.8 ? 1 : f.up < -1.2 ? 0 : f.speed < 5 ? 0.75 : Math.sin(t * 0.9) > 0.35 ? 0.5 : 0.06;
    this.effort += ((f.dizzy ? 1 : now) - this.effort) * soft(dt, 4);
    const e = this.effort;
    const before = this.beat;
    this.beat += dt * (3 + e * (f.dizzy ? 16 : 7.5)) * air;
    if (e > 0.4 && air > 0.6 && Math.floor(before / 6.283) !== Math.floor(this.beat / 6.283)) this.onStep?.();

    this.lean += (within(f.turn * 0.32, 0.62) * (0.35 + fast * 0.65) - this.lean) * soft(dt, 6);
    this.tip += (within(Math.atan2(f.up, Math.max(5, f.speed)) * 0.8, 0.6) - this.tip) * soft(dt, 6);
    // A tumble is a whole turn, and it ends upright.
    this.roll = f.dizzy ? this.roll + dt * 6.6 : this.roll % 6.283 > 0.05 ? Math.min(Math.ceil(this.roll / 6.283) * 6.283, this.roll + dt * 7) : 0;
    const pivot = this.root.children[0]!;
    pivot.rotation.set(this.tip * air + (1 - air) * 0.05, 0, this.lean * air + this.roll);
    const flap = Math.sin(this.beat);
    this.body.position.y = -1.2 - flap * 0.13 * e * air - (1 - air) * 0.12 - sleep * 0.42;

    for (const { arm, hand } of this.wings) {
      // Down fast, up slowly, and the hand comes after the arm.
      const up = Math.sin(this.beat + Math.sin(this.beat) * 0.35);
      const late = Math.sin(this.beat - 0.95);
      arm.rotation.set(0, -(1 - air) * 1.12, air * (0.16 - this.tip * 0.15 + up * (0.05 + e * 0.62)) + (1 - air) * 0.5, 'ZYX');
      hand.rotation.set(0, -(1 - air) * 0.95 - air * (1 - fast) * 0.05, air * (-0.12 + late * (0.04 + e * 0.5)) - (1 - air) * 0.25);
      const s = 1 - (1 - air) * 0.25;
      arm.scale.set(s, s, s);
    }
    for (const { g, front, k } of this.legs) {
      // They hang back in the wind, and dangle a little.
      const swing = Math.sin(t * 2.3 + (front ? 0 : 1.4) + k) * 0.07;
      const x = air * ((front ? -0.5 : -0.32) - fast * 0.35 + swing);
      // Asleep it lies on its belly, with the legs under it.
      g.rotation.x += (x + sleep * (front ? 1.35 : 1.2) - g.rotation.x) * soft(dt, 8);
    }
    this.bend += (within(f.turn * 0.16, 0.3) - this.bend) * soft(dt, 4);
    this.tail.forEach((g, i) => {
      g.rotation.y = -this.bend * (0.5 + i * 0.35) + Math.sin(t * 1.9 - i * 0.8) * (0.07 + (1 - fast) * 0.06);
      g.rotation.x = (i ? 0.02 : 0.1) - this.tip * 0.18 * air + Math.sin(this.beat - 0.8 - i * 0.7) * 0.07 * e * air - (1 - air) * (i ? -0.1 : 0.32);
    });

    const hot = !!this.burns;
    this.heat = hot ? Math.min(1, this.heat + dt * 5) : Math.max(0, this.heat - dt * 5);
    const look = Math.sin(t * 0.7) * Math.sin(t * 0.31) * 0.35 * (1 - fast) * (1 - this.heat);
    this.neck.rotation.x =
      -fast * 0.34 * air - this.tip * 0.25 + Math.sin(this.beat - 0.5) * 0.05 * e - this.heat * 0.12 - sleep * (1.15 + Math.sin(t * 1.4) * 0.05);
    this.neck.rotation.y = this.bend * 0.7 + look;
    this.head.rotation.x = fast * 0.26 * air - this.tip * 0.4 + this.heat * 0.1 + Math.sin(t * 1.3) * 0.03 + sleep * 0.75;
    this.head.rotation.y = this.bend * 0.6 + look * 0.8;
    this.jaw.rotation.x = -0.05 - this.heat * 0.5 - (f.dizzy ? 0.3 : 0);
    if (this.fire) this.burn(this.fire, t);
  }

  private spot = new THREE.Matrix4();
  private tint = new THREE.Color();
  private burn(m: THREE.InstancedMesh, t: number) {
    m.visible = this.heat > 0.02;
    if (!m.visible) return;
    for (let i = 0; i < PUFFS; i++) {
      const k = (t * 1.9 + i / PUFFS) % 1;
      const a = i * 2.4;
      const wide = k * 1.05 * Math.sqrt(((i * 7) % PUFFS) / PUFFS);
      const s = k > this.heat ? 0 : (0.16 + k * 1.05) * Math.min(1, (1 - k) * 4) * (0.8 + 0.2 * Math.sin(i * 5 + t * 20));
      this.spot.makeScale(s, s, s).setPosition(Math.cos(a) * wide, Math.sin(a) * wide * 0.8 + k * k * 0.3, -0.1 - k * REACH);
      m.setMatrixAt(i, this.spot);
      const c = k * (HOT.length - 1);
      const n = Math.min(HOT.length - 2, Math.floor(c));
      m.setColorAt(
        i,
        this.tint
          .copy(HOT[n]!)
          .lerp(HOT[n + 1]!, c - n)
          .multiplyScalar(1.35),
      );
    }
    m.instanceMatrix.needsUpdate = true;
    m.instanceColor!.needsUpdate = true;
  }

  dispose() {
    this.fire?.dispose();
  }
}
