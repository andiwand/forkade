// Friendly dinosaurs: a T. rex on two legs, a triceratops, a long-neck and a stegosaurus. Round, with big eyes. They walk,
// stomp, look where they go, open their mouth to roar, chew, tumble and sit down by themselves. A small one looks like a
// baby: a big head with bigger eyes, a short neck, and hardly any horns.
import * as THREE from 'three';
import { skin, type Ring } from './loft.ts';
import { material } from './materials.ts';
import { build } from './models.ts';
import type { Part } from './shapes.ts';
import { Shelf } from './shelf.ts';
import { bone, mix, moved, own, pair, soft, within, type P3 } from './soft.ts';

const DARK = '#2b2430';
const CREAM = '#fff1d6';
const MOUTH = '#a8384a';

interface Leg {
  /** The hip, for the right side: the left leg is a mirror image. */
  at: P3;
  /** From the hip to the knee and from there to the sole, and how thick. */
  long: [number, number];
  thick: number;
  foot: [number, number, number];
}
interface Kind {
  body: Ring[];
  /** Spots or stripes: how far along, how many degrees from the top, how long around it and along it. */
  marks: [number, number, number, number][];
  /** Plates on the back. Babies have hardly any. */
  crest?: { y: number; parts: Part[] };
  neck: { at: P3; rings: Ring[] };
  /** Seen from the neck. jaw, eye and horns are seen from the head. */
  head: { at: P3; parts: Part[]; jaw: P3; long: number; wide: number; eye: P3; big: number; horns?: { at: P3; parts: Part[] }[] };
  tail: { at: P3; long: number; thick: number[]; parts?: (i: number) => Part[] };
  hind: Leg;
  /** Without it, it walks on two legs and has small arms there. */
  front?: Leg;
  arms?: P3;
}

/** The body at a place along it: how high its middle is, how wide and how high. */
const along = (body: Ring[], z: number): P3 => {
  const i = Math.max(
    1,
    body.findIndex((r) => r[2] >= z),
  );
  const [a, b] = [body[i - 1]!, body[i]!];
  const k = (z - a[2]) / (b[2] - a[2]);
  return [1, 3, 4].map((n) => a[n]! + (b[n]! - a[n]!) * k) as P3;
};
const ball = (color: string, at: P3, size: P3, turn?: P3): Part => ['s', color, at, size, turn];
const horn = (rings: Ring[]) => skin(CREAM, rings, { corners: 12 });
/** A plate like a leaf that stands on its stem. */
const plate = (x: number, y: number, z: number, s: number): Part =>
  own('B', () =>
    new THREE.SphereGeometry(0.5, 14, 10)
      .scale(s * 0.2, s * 1.05, s * 0.8)
      .translate(0, s * 0.3, 0)
      .rotateZ(-x * 1.4)
      .translate(x, y, z),
  );

const KINDS: Record<string, Kind> = {
  trex: {
    body: [
      [0, 1.66, -0.94, 0.24, 0.26],
      [0, 1.64, -0.82, 0.7, 0.76],
      [0, 1.55, -0.48, 1.02, 1.08],
      [0, 1.42, -0.05, 1.18, 1.22],
      [0, 1.34, 0.36, 1.06, 1.08],
      [0, 1.34, 0.74, 0.8, 0.8],
      [0, 1.36, 0.98, 0.3, 0.3],
    ],
    marks: [-0.5, -0.18, 0.14, 0.46].flatMap((z): [number, number, number, number][] => [
      [z, 30, 0.52, 0.14],
      [z, -30, 0.52, 0.14],
    ]),
    neck: {
      at: [0, 1.82, -0.6],
      rings: [
        [0, -0.36, 0.22, 0.5, 0.5],
        [0, -0.14, 0.08, 0.86, 0.86],
        [0, 0.14, -0.08, 0.76, 0.76],
        [0, 0.42, -0.18, 0.7, 0.7],
        [0, 0.6, -0.22, 0.4, 0.4],
      ],
    },
    head: {
      at: [0, 0.5, -0.2],
      parts: [
        skin(
          'A',
          [
            [0, 0.13, 0.4, 0.3, 0.28],
            [0, 0.14, 0.32, 0.56, 0.52],
            [0, 0.18, 0.06, 0.86, 0.76],
            [0, 0.18, -0.2, 0.84, 0.7],
            [0, 0.12, -0.5, 0.7, 0.52],
            [0, 0.09, -0.8, 0.66, 0.44],
            [0, 0.08, -0.98, 0.48, 0.32],
            [0, 0.08, -1.04, 0.14, 0.1],
          ],
          { upright: true, corners: 22, square: 2.3 },
        ),
        ...pair((k) => [
          ball('A', [k * 0.17, 0.27, -0.88], [0.2, 0.15, 0.2]),
          ball(DARK, [k * 0.19, 0.3, -0.955], [0.07, 0.06, 0.05]),
          ...[-0.62, -0.77, -0.9].map((z, i): Part => ['k', '#ffffff', [k * (0.29 - i * 0.045), -0.13, z], [0.085, 0.12, 0.085], [180, 0, 0]]),
        ]),
      ],
      jaw: [0, -0.08, 0.02],
      long: 0.94,
      wide: 0.64,
      eye: [0.33, 0.34, -0.24],
      big: 1.1,
    },
    tail: { at: [0, 1.36, 0.7], long: 0.5, thick: [0.82, 0.62, 0.42, 0.26, 0.12] },
    hind: { at: [0.44, 1.2, 0.16], long: [0.56, 0.64], thick: 0.6, foot: [0.46, 0.24, 0.66] },
    arms: [0.4, 1.4, -0.72],
  },
  triceratops: {
    body: [
      [0, 1.06, -1.04, 0.3, 0.34],
      [0, 1.06, -0.9, 0.86, 0.86],
      [0, 1.08, -0.5, 1.18, 1.1],
      [0, 1.1, 0.0, 1.34, 1.22],
      [0, 1.08, 0.5, 1.26, 1.14],
      [0, 1.05, 0.92, 0.86, 0.84],
      [0, 1.04, 1.12, 0.3, 0.3],
    ],
    marks: [
      [-0.42, 14, 0.36, 0.34],
      [-0.1, -34, 0.42, 0.4],
      [0.12, 32, 0.38, 0.36],
      [0.42, -12, 0.36, 0.34],
      [0.58, 44, 0.3, 0.3],
      [0.68, -46, 0.3, 0.28],
      [-0.2, 66, 0.3, 0.28],
      [0.3, -74, 0.3, 0.28],
    ],
    neck: {
      at: [0, 1.2, -0.84],
      rings: [
        [0, -0.12, 0.26, 0.5, 0.5],
        [0, -0.02, 0.06, 0.8, 0.78],
        [0, 0.06, -0.2, 0.68, 0.66],
        [0, 0.08, -0.4, 0.3, 0.3],
      ],
    },
    head: {
      at: [0, 0.06, -0.26],
      parts: [
        skin(
          'A',
          [
            [0, 0.12, 0.3, 0.2, 0.2],
            [0, 0.12, 0.2, 0.66, 0.62],
            [0, 0.12, -0.06, 0.84, 0.76],
            [0, 0.1, -0.32, 0.76, 0.66],
            [0, 0.03, -0.6, 0.54, 0.46],
            [0, -0.02, -0.8, 0.38, 0.34],
          ],
          { upright: true, corners: 20 },
        ),
        // The beak bends down in front.
        skin(CREAM, [
          [0, 0.04, -0.7, 0.4, 0.34],
          [0, 0.02, -0.86, 0.34, 0.32],
          [0, -0.05, -1.0, 0.2, 0.22],
          [0, -0.15, -1.06, 0.04, 0.06],
        ]),
        // The frill, light inside, with knobs around its edge.
        own('A', () => new THREE.SphereGeometry(0.5, 24, 14).scale(1.62, 1.5, 0.3).rotateX(0.42).translate(0, 0.5, 0.26)),
        own('B', () => new THREE.SphereGeometry(0.5, 24, 14).scale(1.32, 1.22, 0.3).rotateX(0.42).translate(0, 0.53, 0.2)),
        ...Array.from({ length: 9 }, (_, i): Part => {
          const a = ((i - 4) * 28) / 57.3;
          const y = Math.cos(a) * 0.74;
          return ball(CREAM, [Math.sin(a) * 0.8, 0.5 + y * 0.913, 0.26 + y * 0.408], [0.2, 0.2, 0.18]);
        }),
        ...pair((k) => [ball(DARK, [k * 0.17, 0.09, -0.72], [0.07, 0.08, 0.07])]),
      ],
      jaw: [0, -0.14, -0.12],
      long: 0.62,
      wide: 0.5,
      eye: [0.32, 0.2, -0.36],
      big: 1,
      horns: [
        ...[-1, 1].map((k) => ({
          at: [k * 0.24, 0.38, -0.26] as P3,
          parts: [
            horn([
              [0, -0.08, 0.06, 0.22, 0.22],
              [k * 0.02, 0.14, -0.1, 0.19, 0.19],
              [k * 0.05, 0.34, -0.32, 0.13, 0.13],
              [k * 0.06, 0.44, -0.6, 0.03, 0.03],
            ]),
          ],
        })),
        {
          at: [0, 0.24, -0.62],
          parts: [
            horn([
              [0, -0.08, 0.06, 0.22, 0.22],
              [0, 0.1, -0.02, 0.17, 0.17],
              [0, 0.26, -0.12, 0.04, 0.04],
            ]),
          ],
        },
      ],
    },
    tail: { at: [0, 1.06, 0.86], long: 0.38, thick: [0.74, 0.54, 0.38, 0.24, 0.12] },
    hind: { at: [0.44, 0.92, 0.56], long: [0.4, 0.52], thick: 0.54, foot: [0.42, 0.22, 0.46] },
    front: { at: [0.42, 0.88, -0.56], long: [0.38, 0.5], thick: 0.46, foot: [0.4, 0.22, 0.42] },
  },
  longneck: {
    body: [
      [0, 1.42, -1.1, 0.26, 0.28],
      [0, 1.4, -0.96, 0.72, 0.76],
      [0, 1.36, -0.56, 1.06, 1.06],
      [0, 1.32, 0.0, 1.26, 1.22],
      [0, 1.3, 0.5, 1.18, 1.14],
      [0, 1.32, 0.94, 0.82, 0.82],
      [0, 1.32, 1.18, 0.3, 0.3],
    ],
    marks: [
      [-0.6, -16, 0.26, 0.26],
      [-0.4, 32, 0.34, 0.34],
      [-0.1, -30, 0.38, 0.38],
      [0.1, 14, 0.3, 0.3],
      [0.34, 50, 0.34, 0.34],
      [0.44, -26, 0.34, 0.34],
      [0.66, 14, 0.3, 0.3],
      [0.06, -72, 0.32, 0.32],
      [-0.2, 74, 0.3, 0.3],
      [0.72, -58, 0.26, 0.26],
    ],
    neck: {
      at: [0, 1.56, -0.8],
      rings: [
        [0, -0.36, 0.3, 0.44, 0.44],
        [0, -0.14, 0.06, 0.78, 0.78],
        [0, 0.22, -0.2, 0.58, 0.58],
        [0, 0.68, -0.36, 0.46, 0.46],
        [0, 1.16, -0.48, 0.4, 0.4],
        [0, 1.52, -0.62, 0.36, 0.36],
        [0, 1.62, -0.7, 0.2, 0.2],
      ],
    },
    head: {
      at: [0, 1.5, -0.6],
      parts: [
        skin(
          'A',
          [
            [0, 0.1, 0.24, 0.12, 0.12],
            [0, 0.12, 0.16, 0.42, 0.4],
            [0, 0.16, -0.04, 0.6, 0.54],
            [0, 0.14, -0.24, 0.56, 0.46],
            [0, 0.08, -0.46, 0.5, 0.34],
            [0, 0.07, -0.62, 0.46, 0.3],
            [0, 0.07, -0.7, 0.16, 0.12],
          ],
          { upright: true, corners: 20 },
        ),
        ...pair((k) => [ball('A', [k * 0.12, 0.2, -0.56], [0.14, 0.11, 0.14]), ball(DARK, [k * 0.13, 0.225, -0.615], [0.05, 0.045, 0.04])]),
      ],
      jaw: [0, -0.03, -0.04],
      long: 0.6,
      wide: 0.44,
      eye: [0.235, 0.27, -0.17],
      big: 0.86,
    },
    tail: { at: [0, 1.32, 0.9], long: 0.66, thick: [0.74, 0.5, 0.33, 0.2, 0.08] },
    hind: { at: [0.42, 1.16, 0.6], long: [0.52, 0.64], thick: 0.52, foot: [0.42, 0.24, 0.46] },
    front: { at: [0.4, 1.18, -0.58], long: [0.54, 0.64], thick: 0.46, foot: [0.4, 0.24, 0.42] },
  },
  stegosaurus: {
    body: [
      [0, 0.98, -1.12, 0.24, 0.26],
      [0, 1.0, -0.98, 0.66, 0.66],
      [0, 1.12, -0.56, 1.0, 1.02],
      [0, 1.22, 0.0, 1.22, 1.26],
      [0, 1.2, 0.46, 1.14, 1.16],
      [0, 1.1, 0.88, 0.8, 0.8],
      [0, 1.06, 1.1, 0.28, 0.28],
    ],
    marks: [-0.5, -0.16, 0.18, 0.52].flatMap((z, i): [number, number, number, number][] => [
      [z, 62 + (i % 2) * 12, 0.3, 0.26],
      [z + 0.12, -62 - (i % 2) * 12, 0.3, 0.26],
    ]),
    crest: {
      y: 1.72,
      parts: [
        [-0.78, 1.34, 0.44],
        [-0.46, 1.62, 0.6],
        [-0.12, 1.8, 0.78],
        [0.24, 1.8, 0.8],
        [0.58, 1.64, 0.66],
        [0.88, 1.42, 0.5],
      ].map(([z, y, s], i) => plate(i % 2 ? 0.13 : -0.13, y!, z!, s!)),
    },
    neck: {
      at: [0, 1.06, -0.92],
      rings: [
        [0, -0.04, 0.26, 0.4, 0.42],
        [0, 0, 0.06, 0.64, 0.64],
        [0, 0.06, -0.22, 0.52, 0.52],
        [0, 0.16, -0.46, 0.44, 0.44],
        [0, 0.2, -0.6, 0.24, 0.24],
      ],
    },
    head: {
      at: [0, 0.14, -0.46],
      parts: [
        skin(
          'A',
          [
            [0, 0.08, 0.26, 0.14, 0.14],
            [0, 0.1, 0.16, 0.48, 0.46],
            [0, 0.14, -0.06, 0.66, 0.6],
            [0, 0.12, -0.28, 0.6, 0.5],
            [0, 0.05, -0.54, 0.46, 0.34],
            [0, 0.03, -0.72, 0.38, 0.27],
            [0, 0.02, -0.8, 0.14, 0.1],
          ],
          { upright: true, corners: 20 },
        ),
        ...pair((k) => [ball(DARK, [k * 0.11, 0.12, -0.735], [0.055, 0.05, 0.05])]),
      ],
      jaw: [0, -0.06, -0.06],
      long: 0.66,
      wide: 0.42,
      eye: [0.26, 0.25, -0.2],
      big: 0.92,
    },
    tail: {
      at: [0, 1.08, 0.84],
      long: 0.46,
      thick: [0.7, 0.52, 0.36, 0.24, 0.13],
      parts: (i) =>
        i < 3
          ? [plate(i % 2 ? 0.07 : -0.07, 0.24 - i * 0.07, 0.2, 0.44 - i * 0.08)]
          : pair((k) => [0.12, 0.38].map((z) => own(CREAM, () => bone([k * 0.05, 0.03, z], [k * 0.36, 0.24, z + 0.22], 0.075, 0.02)))),
    },
    hind: { at: [0.42, 1.04, 0.5], long: [0.46, 0.58], thick: 0.54, foot: [0.42, 0.22, 0.46] },
    front: { at: [0.38, 0.86, -0.58], long: [0.36, 0.5], thick: 0.42, foot: [0.38, 0.22, 0.42] },
  },
};
export const DINOS = new Set(Object.keys(KINDS));

/** All parts, by the joint that they hang on. */
function shapes(k: Kind, a: string): Record<string, Part[]> {
  const deep = mix(a, '#20183a', 0.24);
  const { body, head, tail } = k;
  const [from, to] = [body[1]![2], body.at(-2)![2]];
  const plates = 8;
  const leg = ({ long: [up, low], thick: w, foot }: Leg) => ({
    upper: [
      skin('A', [
        [-0.02, w * 0.42, 0, w * 0.4, w * 0.6],
        [0, w * 0.1, 0, w * 0.82, w * 1.12],
        [0, -up * 0.5, 0, w * 0.74, w * 0.88],
        [0, -up, 0, w * 0.56, w * 0.58],
        [0, -up - w * 0.2, 0, w * 0.3, w * 0.32],
      ]),
    ],
    lower: [
      skin('A', [
        [0, w * 0.22, 0, w * 0.32, w * 0.32],
        [0, 0, 0, w * 0.56, w * 0.58],
        [0, -low * 0.5, 0, w * 0.5, w * 0.52],
        [0, -low + foot[1] * 0.5, 0, w * 0.52, w * 0.54],
        [0, -low + foot[1] * 0.2, 0, w * 0.3, w * 0.3],
      ]),
    ],
    // Seen from the ankle, which is half as high as the foot.
    foot: [
      own('A', () => new THREE.SphereGeometry(0.5, 18, 12).scale(foot[0], foot[1] * 1.15, foot[2]).translate(0, -foot[1] * 0.02, -foot[2] * 0.16)),
      ...[-1, 0, 1].map((x) =>
        ball(CREAM, [x * foot[0] * 0.28, -foot[1] * 0.22, -foot[2] * (x ? 0.56 : 0.63)], [foot[0] * 0.25, foot[1] * 0.5, foot[0] * 0.27]),
      ),
    ],
  });
  const hind = leg(k.hind);
  const front = k.front && leg(k.front);
  return {
    body: [
      skin('A', body, { upright: true, corners: 24 }),
      ...Array.from({ length: plates }, (_, i): Part => {
        const z = from + 0.06 + ((to - from - 0.12) * i) / (plates - 1);
        const [y, w, h] = along(body, z);
        return ball('B', [0, y - h * 0.29, z], [w * 0.8, h * 0.5, ((to - from) / plates) * 1.5]);
      }),
      ...k.marks.map(([z, deg, w, d]): Part => {
        const [y, wide, high] = along(body, z);
        const t = deg / 57.3;
        // It lies in the skin, so that only its middle stands out a bit.
        return ball(deep, [Math.sin(t) * (wide / 2 - 0.035), y + Math.cos(t) * (high / 2 - 0.035), z], [w, 0.115, d], [0, 0, -deg]);
      }),
    ],
    crest: k.crest?.parts.map((p) => moved([p], [0, -k.crest!.y, 0])[0]!) ?? [],
    neck: [
      skin('A', k.neck.rings, { corners: 20 }),
      // Light in front, all the way up.
      skin(
        'B',
        k.neck.rings.slice(1).map(([x, y, z, w, h], i): Ring => {
          const [, up, back] = k.neck.rings[i]!;
          const lean = Math.atan2(y - up, back - z);
          return [x, y - Math.cos(lean) * h * 0.14, z - Math.sin(lean) * h * 0.14, w * 0.8, h * 0.8];
        }),
        { corners: 16 },
      ),
    ],
    head: [...head.parts, ball(MOUTH, [0, head.jaw[1] + 0.05, head.jaw[2] - head.long * 0.42], [head.wide * 0.84, 0.1, head.long * 0.8])],
    eye: [
      ball('#ffffff', [0, 0, 0], [0.27, 0.34, 0.26]),
      ball(DARK, [0.035, -0.005, -0.055], [0.2, 0.255, 0.19]),
      ball('#ffffff', [0.075, 0.055, -0.12], [0.075, 0.085, 0.05]),
      ball('#ffffff', [0.115, -0.055, -0.085], [0.035, 0.04, 0.03]),
      ball('A', [-0.02, 0.145, 0.045], [0.31, 0.17, 0.31], [0, 0, -4]),
      ball('#ff9a8a', [0.0, -0.2, -0.02], [0.13, 0.12, 0.17]),
    ],
    lid: [ball('A', [0.012, 0, -0.03], [0.3, 0.37, 0.31])],
    jaw: [
      skin(
        'B',
        [
          [0, 0.02, 0.12, head.wide * 0.5, 0.1],
          [0, 0, 0, head.wide * 0.94, 0.2],
          [0, 0, -head.long * 0.5, head.wide, 0.19],
          [0, 0.005, -head.long * 0.85, head.wide * 0.8, 0.16],
          [0, 0.015, -head.long, head.wide * 0.3, 0.07],
        ],
        { upright: true, corners: 16, square: 2.3 },
      ),
      ball('#ff7d8a', [0, 0.075, -head.long * 0.5], [head.wide * 0.6, 0.09, head.long * 0.72]),
    ],
    ...Object.fromEntries((head.horns ?? []).map((h, i) => ['horn' + i, h.parts])),
    ...Object.fromEntries(
      [0, 1, 2, 3].map((i): [string, Part[]] => {
        const [w, n, l] = [tail.thick[i]!, tail.thick[i + 1]!, tail.long];
        return [
          'tail' + i,
          [
            skin(
              'A',
              [
                [0, 0, -w * 0.4, w * 0.5, w * 0.5],
                [0, 0, -w * 0.16, w * 0.94, w * 0.94],
                [0, 0, 0.06, w, w],
                [0, 0, l * 0.6, (w + n) / 2, (w + n) / 2],
                [0, 0, l + 0.05, n, n],
                [0, 0, l + n * 0.4, n * 0.5, n * 0.5],
              ],
              { upright: true, corners: 18 },
            ),
            ...(i > 2 ? [ball('A', [0, 0, l + 0.05], [n * 1.02, n * 1.02, n * 1.7])] : []),
            ball('B', [0, -w * 0.24, l * 0.42], [w * 0.7, w * 0.48, l * 1.02]),
            ...(k.crest || i > 2 ? [] : [ball(deep, [0, w * 0.45, l * 0.35], [w * 0.62, w * 0.14, l * 0.4])]),
            ...(tail.parts?.(i) ?? []),
          ],
        ];
      }),
    ),
    arm: [
      skin('A', [
        [0, 0.1, 0.04, 0.14, 0.14],
        [0, 0, 0, 0.22, 0.24],
        [0.02, -0.16, -0.08, 0.17, 0.18],
        [0, -0.25, -0.24, 0.14, 0.14],
        [0, -0.25, -0.31, 0.06, 0.06],
      ]),
      ...[-0.04, 0.04].map((x) => own(CREAM, () => bone([x, -0.26, -0.28], [x * 1.4, -0.32, -0.39], 0.035, 0.014))),
    ],
    upper: hind.upper,
    lower: hind.lower,
    foot: hind.foot,
    ...(front && { upper2: front.upper, lower2: front.lower, foot2: front.foot }),
  };
}

const sum = (...list: P3[]): P3 => list.reduce((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]);
const side = (at: P3, k: number): P3 => [at[0] * k, at[1], at[2]];
/** Its parts while it stands still, for places where nothing moves. */
export const posed = (name: string): Part[] => {
  const k = KINDS[name]!;
  const s = shapes(k, '#7cc46a');
  const head = sum(k.neck.at, k.head.at);
  return [
    ...s.body!,
    ...moved(s.crest!, [0, k.crest?.y ?? 0, 0]),
    ...moved(s.neck!, k.neck.at),
    ...moved(s.head!, head),
    ...moved(s.jaw!, sum(head, k.head.jaw)),
    ...(k.head.horns ?? []).flatMap((h) => moved(h.parts, sum(head, h.at))),
    ...[0, 1, 2, 3].flatMap((i) => moved(s['tail' + i]!, sum(k.tail.at, [0, 0, i * k.tail.long]))),
    ...[-1, 1].flatMap((x) => [
      ...moved(s.eye!, sum(head, side(k.head.eye, x)), x),
      ...(k.arms ? moved(s.arm!, side(k.arms, x), x) : []),
      ...[k.hind, ...(k.front ? [k.front] : [])].flatMap((l, i) => {
        const n = i ? '2' : '';
        const at = side(l.at, x);
        return [
          ...moved(s['upper' + n]!, at, x),
          ...moved(s['lower' + n]!, sum(at, [0, -l.long[0], 0]), x),
          ...moved(s['foot' + n]!, sum(at, [0, l.foot[1] / 2 - l.long[0] - l.long[1], 0]), x),
        ];
      }),
    ]),
  ];
};

const shelf = new Shelf(420);
export const forgetDinos = () => shelf.clear();

interface Gait {
  speed: number;
  up: number;
  /** Radians per second. */
  turn: number;
  /** It has been knocked over. */
  dizzy: boolean;
  /** The gesture of who plays it: 'angry' roars, 'sit' sits, 'dance' hops. */
  emote?: string | null | undefined;
}

export class Dino {
  readonly root = new THREE.Group();
  /** Called with each step, and how big it is: 1 is the normal size. */
  onStep: ((big: number) => void) | null = null;
  private kind: Kind;
  private pivot = new THREE.Group();
  private body = new THREE.Group();
  private crest = new THREE.Group();
  private neck = new THREE.Group();
  private head = new THREE.Group();
  private jaw = new THREE.Group();
  private lids: THREE.Group[] = [];
  private eyes: THREE.Group[] = [];
  private horns: THREE.Group[] = [];
  private tail: THREE.Group[] = [];
  private arms: THREE.Group[] = [];
  private legs: { upper: THREE.Group; lower: THREE.Group; foot: THREE.Group; k: number; front: boolean; leg: Leg }[] = [];
  private life = Math.random() * 20;
  private phase = Math.random() * 6;
  private big = 1;
  private goal = 1;
  private swell = 0;
  private still = 0;
  private sit = 0;
  private roar = 0;
  private chews = 0;
  private roll = 0;
  private skins: [THREE.Mesh, THREE.Material][] = [];
  private veiled = false;
  private wasDizzy = false;
  private bend = 0;
  private hop = 0;

  constructor(name: string, a: string, b: string) {
    const k = (this.kind = KINDS[name]!);
    const s = shapes(k, a);
    const add = (to: THREE.Object3D, part: string) => {
      for (const p of shelf.get([name, a, b, part].join(), () => build(s[part]!, a, b))) {
        const m = new THREE.Mesh(p.geometry, material(p.kind === 'matte' ? 'char' : p.kind, undefined, true));
        this.skins.push([m, m.material]);
        m.castShadow = m.receiveShadow = true;
        to.add(m);
      }
      return to as THREE.Group;
    };
    const joint = (to: THREE.Object3D, part: string, at: P3) => {
      const g = add(new THREE.Group(), part);
      g.position.set(...at);
      to.add(g);
      return g;
    };
    add(this.body, 'body');
    if (k.crest) this.crest = joint(this.body, 'crest', [0, k.crest.y, 0]);
    this.neck = joint(this.body, 'neck', k.neck.at);
    this.head = joint(this.neck, 'head', k.head.at);
    this.jaw = joint(this.head, 'jaw', k.head.jaw);
    this.horns = (k.head.horns ?? []).map((h, i) => joint(this.head, 'horn' + i, h.at));
    let last: THREE.Object3D = this.body;
    for (const i of [0, 1, 2, 3]) this.tail.push((last = joint(last, 'tail' + i, i ? [0, 0, k.tail.long] : k.tail.at)) as THREE.Group);
    for (const x of [-1, 1]) {
      // One side is the mirror image of the other.
      const face = new THREE.Group();
      face.scale.x = x;
      this.head.add(face);
      const eye = joint(face, 'eye', k.head.eye);
      this.eyes.push(eye);
      this.lids.push(joint(eye, 'lid', [0, 0, 0]));
      const half = new THREE.Group();
      half.scale.x = x;
      this.body.add(half);
      if (k.arms) this.arms.push(joint(half, 'arm', k.arms));
      for (const leg of [k.hind, k.front]) {
        if (!leg) continue;
        const n = leg === k.front ? '2' : '';
        const upper = joint(half, 'upper' + n, leg.at);
        const lower = joint(upper, 'lower' + n, [0, -leg.long[0], 0]);
        const foot = joint(lower, 'foot' + n, [0, leg.foot[1] / 2 - leg.long[1], 0]);
        this.legs.push({ upper, lower, foot, k: x, front: leg === k.front, leg });
      }
    }
    // It leans and rolls around its middle.
    const y = k.body[3]![1];
    this.body.position.y = -y;
    this.pivot.position.y = y;
    this.pivot.add(this.body);
    this.root.add(this.pivot);
    this.grow(1, true);
  }

  /** big: 1 is grown up, and less than half of it a baby. It chews and swells when it grows. */
  grow(big: number, atOnce = false) {
    if (big > this.goal * 1.001) this.chews = Math.max(this.chews, 0.55);
    this.goal = big;
    if (atOnce) this.shape(big);
  }
  /** One sees through it: it stands in front of somebody's camera. */
  veil(on: boolean) {
    if (on === this.veiled) return;
    this.veiled = on;
    for (const [m, own] of this.skins) m.material = on ? material('veil', undefined, true) : own;
  }
  private shape(big: number) {
    this.big = big;
    this.root.scale.setScalar(big);
    const young = Math.max(0, Math.min(1, (1.15 - big) / 0.75));
    const neck = 1 - young * (this.kind.head.at[1] > 1 ? 0.42 : 0.14);
    this.neck.scale.setScalar(neck);
    this.head.scale.setScalar((1 + young * (this.kind.head.at[1] > 1 ? 0.95 : 0.42)) / neck);
    for (const e of this.eyes) e.scale.setScalar(this.kind.head.big * (1 + young * 0.28));
    for (const h of this.horns) h.scale.setScalar(1 - young * 0.6);
    this.crest.scale.set(1, 1 - young * 0.55, 1);
    this.tail[0]!.scale.setScalar(1 - young * 0.2);
    for (const l of this.legs) l.upper.scale.set(1 + young * 0.12, 1, 1 + young * 0.12);
  }

  move(dt: number, g: Gait) {
    if (Math.abs(this.goal - this.big) > 0.001 || Math.abs(this.swell) > 0.001) {
      // A little too far at first, like a balloon.
      this.swell += ((this.goal - this.big) * 90 - this.swell * 11) * dt;
      this.shape(this.big + this.swell * dt);
    }
    const { kind: k, big } = this;
    this.life += dt;
    const t = this.life;
    const two = !k.front;
    // In its own measure: a small one has to run where a big one walks.
    const speed = g.dizzy ? 0 : g.speed / big;
    const goes = speed > 0.15;
    const wide = Math.min(0.62, 0.2 + speed * 0.085) * (two ? 1.1 : 0.85);
    const [up, low] = k.hind.long;
    const before = this.phase;
    // As fast as the feet need to stay where they touch the ground.
    if (goes) this.phase += dt * Math.min(24, (Math.PI * speed) / (2 * (up + low) * Math.sin(wide)));
    if (goes && Math.floor(before / Math.PI) !== Math.floor(this.phase / Math.PI)) this.onStep?.(big);
    this.still = goes || g.dizzy ? 0 : this.still + dt;
    const sits = g.emote === 'sit' || (this.still > 7 && !g.emote) || (g.dizzy && this.roll <= 0);
    this.sit += ((sits ? 1 : 0) - this.sit) * soft(dt, sits ? 6 : 9);
    const sit = this.sit;
    // Over once when it is hit, and then it sits there and wonders.
    if (g.dizzy && !this.wasDizzy) this.roll = Math.PI * 2;
    this.wasDizzy = g.dizzy;
    this.roll = Math.max(0, this.roll - dt * (9.5 / Math.max(0.8, big ** 0.4)));
    const wonder = g.dizzy && !this.roll ? 1 : 0;
    this.roar += ((g.emote === 'angry' ? 1 : 0) - this.roar) * soft(dt, g.emote === 'angry' ? 16 : 7);
    const roar = this.roar;
    this.chews = Math.max(0, this.chews - dt);
    const dances = g.emote === 'dance' || g.emote === 'laugh' ? 1 : 0;
    this.hop += (dances - this.hop) * soft(dt, 8);
    this.bend += (within(g.turn * 0.2, 0.5) - this.bend) * soft(dt, 6);

    const step = Math.sin(this.phase);
    const go = goes ? 1 : 0;
    const ease = soft(dt, 20);
    for (const l of this.legs) {
      // Crosswise on four legs.
      const p = this.phase + (l.k > 0 ? 0 : Math.PI) + (l.front ? Math.PI * 0.85 : 0);
      let a = Math.sin(p) * wide * go;
      const lift = Math.max(0, Math.cos(p)) * go;
      let b = -lift * (0.5 + wide * 0.9);
      if (two) {
        // The knees of a T. rex are never quite straight.
        a += 0.16;
        b -= 0.3;
      }
      a += lift * 0.25;
      let c = -(a + b) * (1 - lift * 0.6);
      if (sit > 0.01 || l.front) {
        const [x, y] = l.front ? [0.12, -0.12] : [1.25, -1.0];
        a += (x - a) * sit;
        b += (y - b) * sit;
        c += (-(x + y) - (l.front ? 0.3 : 0.1) - c) * sit;
      }
      if (this.roll > 0) [a, b, c] = [0.5 + l.k * 0.3 * Math.sin(t * 22), -0.7, 0.3];
      l.upper.rotation.x += (a - l.upper.rotation.x) * ease;
      l.lower.rotation.x += (b - l.lower.rotation.x) * ease;
      l.foot.rotation.x += (c - l.foot.rotation.x) * ease;
    }
    for (const [i, arm] of this.arms.entries())
      arm.rotation.x =
        0.15 + Math.sin(t * 2.1 + i) * 0.1 + roar * 0.9 + go * Math.sin(this.phase + i * 3.14) * 0.25 + this.hop * Math.sin(t * 14 + i * 3) * 0.7;

    // Its hips come down as far as the legs lean, so that the feet stay on the ground.
    const stand = two ? 1 - (up * Math.cos(0.16) + low * Math.cos(0.14)) / (up + low) : 0;
    const drop = (up + low) * (stand + go * (1 - Math.cos(Math.abs(step) * wide)) * 0.35);
    const down = sit * (two ? 0.52 : 0.33) * (up + low);
    const jump = this.hop * Math.abs(Math.sin(t * 7)) * 0.35;
    const middle = k.body[3]![1];
    this.pivot.position.y = middle - drop - down + jump + Math.sin((this.roll / (Math.PI * 2)) * Math.PI) * 0.7;
    this.pivot.rotation.set(
      sit * (two ? 0.34 : 0.4) + roar * 0.1 - go * (two ? 0.05 : 0) + Math.sin(this.phase * 2) * 0.02 * go,
      go * step * (two ? 0.1 : 0.05),
      this.roll - this.bend * 0.12 * go + step * (two ? 0.07 : 0.045) * go + wonder * Math.sin(t * 5) * 0.06 + this.hop * Math.sin(t * 7) * 0.12,
      'YXZ',
    );
    const breath = 1 + Math.sin(t * 2.2) * 0.008;
    this.body.scale.set(breath, breath, 1);

    // It looks around while it stands, and into the curve while it goes.
    const look = Math.sin(t * 0.8) * Math.sin(t * 0.33) * (1 - go) * (1 - roar) * (1 - wonder);
    const long = k.head.at[1] > 1 ? 1 : 0;
    const chew = this.chews > 0 ? Math.abs(Math.sin(this.chews * 17)) : 0;
    const nod = Math.sin(this.phase * 2 + 0.6) * 0.045 * go;
    this.neck.rotation.set(
      -sit * 0.3 + roar * (long ? 0.12 : 0.2) - nod * (long ? 1.6 : 1) - go * long * 0.1 - (this.chews > 0 ? 0.1 : 0) + wonder * Math.cos(t * 5) * 0.12,
      this.bend * 0.5 + look * 0.45 - step * go * (two ? 0.07 : 0.03),
      wonder * Math.sin(t * 5) * 0.14,
    );
    const shiver = roar * Math.sin(t * 46) * 0.03;
    this.head.rotation.set(
      roar * 0.18 + nod + go * long * 0.1 - sit * 0.1 + Math.sin(t * 1.3) * 0.025,
      this.bend * 0.7 + look * 0.5 + shiver,
      look * 0.12 + shiver - step * go * 0.03,
    );
    this.jaw.rotation.x = -0.03 - roar * 0.62 - chew * 0.36 - wonder * 0.16 - (this.roll > 0 ? 0.4 : 0);
    const shut = wonder ? t % 0.9 < 0.4 : this.roll > 0 || (this.still > 11 && sit > 0.9 && !g.emote ? t % 5 < 3.6 : t % 3.9 < 0.13);
    for (const l of this.lids) l.visible = shut;
    this.tail.forEach((s, i) => {
      s.rotation.y =
        -this.bend * (0.25 + i * 0.15) +
        Math.sin(t * 1.7 - i * 0.7) * (0.1 + this.hop * 0.25) * (1 - go * 0.6) +
        Math.sin(this.phase - 0.5 - i * 0.6) * 0.13 * go;
      s.rotation.x = (i ? -0.02 : 0.08) + Math.sin(this.phase * 2 - i * 0.7) * 0.03 * go + sit * (i ? 0.03 : -0.36) - roar * 0.05;
    });
  }
}
