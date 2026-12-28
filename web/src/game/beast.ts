// Animals that walk by themselves: legs, neck and tail follow how fast they move and whether they are in the air.
import * as THREE from 'three';
import { styleOf, type Style } from '../../../shared/animals.ts';
import { skin } from './loft.ts';
import { material } from './materials.ts';
import { build } from './models.ts';
import type { Part } from './shapes.ts';
import { Shelf } from './shelf.ts';
import { moved } from './soft.ts';

interface Shape {
  /** How long the legs are, and where: half the width between them, in front and behind. */
  leg: number;
  legs: [number, number, number];
  body: Part[];
  /** Upper and lower part of a leg, hanging down from 0. */
  upper: Part[];
  /** The upper part of a hind leg, where it is another one. */
  hind?: Part[];
  lower: Part[];
  neck: { at: [number, number, number]; parts: Part[] };
  /** Where on the neck it holds something, how big that can be, and the lower jaw that is open for it. */
  mouth?: { at: [number, number, number]; size: number; jaw: Part[] };
  /** up: how far it is lifted to the back, in radians. wags: a dog. It is held like that and moves fast,
   *  and the animal sits down when nothing happens. */
  tail: { at: [number, number, number]; parts: Part[]; up: number; wags?: boolean; slow?: boolean };
  /** Its head goes down to the grass when nothing happens. */
  grazes?: boolean;
}

const DARK = '#2b2430';
const SADDLE = '#7a4128';
const LEATHER = '#5a3020';
const SOCK = '#e9dcc6';
const eyes = (x: number, y: number, z: number, r: number): Part[] =>
  [-1, 1].flatMap((k): Part[] => [
    ['s', DARK, [k * x, y, z], [r, r * 1.3, r]],
    ['s', '#ffffff', [k * (x + r * 0.28), y + r * 0.32, z - r * 0.28], [r * 0.34, r * 0.34, r * 0.34]],
  ]);

/** What goes around the body, and around the neck. */
const HARNESS: Part[] = [
  ['t', 'C', [0, 0.555, -0.2], [0.39, 0.055, 0.44], [90, 0, 0]],
  ['r', 'C', [0, 0.73, 0.04], [0.055, 0.03, 0.5]],
  ['s', '#d9a441', [0, 0.75, 0.28], [0.06, 0.05, 0.06]],
];
const COLLAR: Part[] = [
  ['t', 'C', [0, 0.05, 0], [0.275, 0.05, 0.295], [-28, 0, 0]],
  ['s', '#ffd23f', [0, -0.05, -0.165], [0.055, 0.065, 0.025]],
];

const dog = ({ ears, tail, wears }: Style): Shape => ({
  leg: 0.4,
  legs: [0.11, -0.28, 0.26],
  body: [
    skin(
      'A',
      [
        [0, 0.57, 0.43, 0.05, 0.07],
        [0, 0.57, 0.39, 0.2, 0.22],
        [0, 0.57, 0.26, 0.29, 0.31],
        [0, 0.58, 0.05, 0.27, 0.28],
        [0, 0.56, -0.15, 0.33, 0.37],
        [0, 0.57, -0.3, 0.34, 0.39],
        [0, 0.59, -0.42, 0.26, 0.31],
        [0, 0.61, -0.48, 0.1, 0.13],
      ],
      { upright: true, corners: 16 },
    ),
    // Light below, from the belly up to the chest.
    skin(
      'B',
      [
        [0, 0.48, 0.28, 0.06, 0.06],
        [0, 0.46, 0.1, 0.2, 0.13],
        [0, 0.43, -0.15, 0.27, 0.2],
        [0, 0.45, -0.32, 0.29, 0.25],
        [0, 0.53, -0.46, 0.22, 0.26],
        [0, 0.58, -0.51, 0.06, 0.08],
      ],
      { upright: true, corners: 16 },
    ),
    ...(wears === 'harness' ? HARNESS : []),
  ],
  upper: [
    skin('A', [
      [0, 0.11, 0.01, 0.09, 0.15],
      [0, 0, 0, 0.13, 0.17],
      [0, -0.1, 0, 0.1, 0.12],
      [0, -0.2, 0, 0.08, 0.09],
      [0, -0.23, 0, 0.06, 0.07],
    ]),
  ],
  hind: [
    skin('A', [
      [0, 0.13, -0.01, 0.09, 0.15],
      [0, 0.02, -0.01, 0.15, 0.24],
      [0, -0.1, 0, 0.12, 0.16],
      [0, -0.2, 0.01, 0.085, 0.1],
      [0, -0.23, 0.01, 0.06, 0.07],
    ]),
  ],
  lower: [
    skin('B', [
      [0, 0.03, 0, 0.065, 0.075],
      [0, -0.06, 0, 0.08, 0.085],
      [0, -0.12, 0, 0.078, 0.085],
      [0, -0.16, -0.015, 0.105, 0.14],
      [0, -0.2, -0.025, 0.11, 0.17],
    ]),
  ],
  neck: {
    at: [0, 0.64, -0.4],
    parts: [
      skin('A', [
        [0, -0.12, 0.1, 0.22, 0.24],
        [0, 0.03, 0.01, 0.24, 0.26],
        [0, 0.16, -0.06, 0.22, 0.23],
        [0, 0.25, -0.09, 0.1, 0.1],
      ]),
      skin(
        'A',
        [
          [0, 0.25, 0.07, 0.06, 0.06],
          [0, 0.25, 0.03, 0.23, 0.21],
          [0, 0.255, -0.07, 0.31, 0.28],
          [0, 0.245, -0.16, 0.29, 0.25],
          [0, 0.22, -0.23, 0.21, 0.18],
          [0, 0.2, -0.27, 0.08, 0.07],
        ],
        { upright: true, corners: 16 },
      ),
      // The muzzle, with nose and tongue.
      skin(
        'B',
        [
          [0, 0.17, -0.15, 0.17, 0.14],
          [0, 0.17, -0.22, 0.18, 0.155],
          [0, 0.165, -0.31, 0.145, 0.13],
          [0, 0.168, -0.38, 0.12, 0.1],
          [0, 0.175, -0.41, 0.05, 0.04],
        ],
        { upright: true, corners: 14 },
      ),
      ['s', DARK, [0, 0.21, -0.4], [0.07, 0.05, 0.05]],
      // It begins inside the mouth, and hangs over the lip.
      ['r', '#ff7a8a', [0, 0.114, -0.38], [0.06, 0.022, 0.11], [-35, 0, 0]],
      ...eyes(0.085, 0.275, -0.228, 0.05),
      ...[-1, 1].flatMap((k): Part[] =>
        ears === 'pointed'
          ? [
              ['s', 'B', [k * 0.075, 0.2, -0.185], [0.14, 0.13, 0.11]],
              ['s', 'B', [k * 0.07, 0.345, -0.19], [0.055, 0.035, 0.04]],
              ['k', 'A', [k * 0.1, 0.43, -0.06], [0.12, 0.18, 0.07], [0, 0, k * -8]],
              ['k', '#ffc2c2', [k * 0.1, 0.415, -0.082], [0.07, 0.12, 0.04], [0, 0, k * -8]],
            ]
          : [
              skin('dark', [
                [k * 0.09, 0.37, -0.05, 0.05, 0.08],
                [k * 0.15, 0.36, -0.055, 0.05, 0.12],
                [k * 0.18, 0.27, -0.07, 0.045, 0.14],
                [k * 0.185, 0.17, -0.08, 0.04, 0.11],
                [k * 0.18, 0.12, -0.08, 0.01, 0.02],
              ]),
            ],
      ),
      ...(wears === 'collar' ? COLLAR : []),
    ],
  },
  // Between the jaws, below the nose, so that the eyes look over it.
  mouth: {
    at: [0, 0.03, -0.355],
    size: 0.24,
    jaw: [
      skin('B', [
        [0, 0.13, -0.16, 0.13, 0.07],
        [0, 0.02, -0.215, 0.125, 0.05],
        [0, -0.065, -0.29, 0.115, 0.045],
        [0, -0.105, -0.37, 0.09, 0.04],
        [0, -0.095, -0.42, 0.03, 0.02],
      ]),
    ],
  },
  tail: {
    at: [0, 0.62, 0.38],
    up: 0,
    wags: true,
    parts:
      tail === 'curled'
        ? [
            skin('A', [
              [0, -0.03, -0.05, 0.08, 0.08],
              [0, 0.07, 0.06, 0.12, 0.12],
              [0, 0.2, 0.1, 0.16, 0.16],
              [0, 0.31, 0.05, 0.17, 0.17],
              [0, 0.34, -0.03, 0.12, 0.12],
            ]),
            skin('B', [
              [0, 0.31, 0.05, 0.12, 0.12],
              [0, 0.345, -0.04, 0.165, 0.165],
              [0, 0.31, -0.13, 0.12, 0.12],
              [0, 0.26, -0.18, 0.02, 0.02],
            ]),
          ]
        : [
            skin('A', [
              [0, -0.03, -0.05, 0.07, 0.07],
              [0, 0.05, 0.08, 0.085, 0.085],
              [0, 0.16, 0.17, 0.09, 0.09],
              [0, 0.25, 0.21, 0.08, 0.08],
            ]),
            skin('B', [
              [0, 0.21, 0.195, 0.07, 0.07],
              [0, 0.26, 0.215, 0.088, 0.088],
              [0, 0.33, 0.225, 0.06, 0.06],
              [0, 0.37, 0.22, 0.01, 0.01],
            ]),
          ],
  },
});

/** The same animal in another size. */
const sized = (s: Shape, k: number): Shape => {
  const by = (v: [number, number, number]): [number, number, number] => [v[0] * k, v[1] * k, v[2] * k];
  const all = (parts: Part[]) =>
    parts.map(([shape, c, at, size, ...rest]): Part => [typeof shape === 'function' ? () => shape().scale(k, k, k) : shape, c, by(at), by(size), ...rest]);
  return {
    ...s,
    leg: s.leg * k,
    legs: by(s.legs),
    body: all(s.body),
    upper: all(s.upper),
    ...(s.hind ? { hind: all(s.hind) } : {}),
    lower: all(s.lower),
    neck: { at: by(s.neck.at), parts: all(s.neck.parts) },
    ...(s.mouth ? { mouth: { at: by(s.mouth.at), size: s.mouth.size * k, jaw: all(s.mouth.jaw) } } : {}),
    tail: { ...s.tail, at: by(s.tail.at), parts: all(s.tail.parts) },
  };
};

/** Smaller than a dog, with a round head, a short nose and a long tail. */
const cat = (style: Style): Shape => {
  const d = dog(style);
  return sized(
    {
      ...d,
      legs: [0.085, -0.27, 0.27],
      neck: {
        at: d.neck.at,
        parts: [
          skin('A', [
            [0, -0.12, 0.1, 0.2, 0.22],
            [0, 0.03, 0.01, 0.21, 0.22],
            [0, 0.16, -0.05, 0.2, 0.2],
            [0, 0.22, -0.07, 0.1, 0.1],
          ]),
          skin(
            'A',
            [
              [0, 0.26, 0.08, 0.07, 0.07],
              [0, 0.26, 0.04, 0.27, 0.24],
              [0, 0.26, -0.06, 0.38, 0.33],
              [0, 0.25, -0.16, 0.36, 0.31],
              [0, 0.24, -0.23, 0.25, 0.21],
              [0, 0.23, -0.26, 0.09, 0.08],
            ],
            { upright: true, corners: 16 },
          ),
          ...[-1, 1].flatMap((k): Part[] => [
            ['s', 'B', [k * 0.038, 0.185, -0.25], [0.1, 0.085, 0.09]],
            ['k', 'A', [k * 0.12, 0.45, -0.06], [0.14, 0.17, 0.08], [0, 0, k * -14]],
            ['k', '#ffc2c2', [k * 0.12, 0.44, -0.085], [0.08, 0.11, 0.04], [0, 0, k * -14]],
            ...[-1, 1].map((n): Part => ['b', '#fff8ee', [k * 0.17, 0.19 + n * 0.014, -0.25], [0.15, 0.007, 0.007], [0, k * 14, n * k * 7]]),
          ]),
          ['s', '#ff8a96', [0, 0.215, -0.292], [0.04, 0.028, 0.03]],
          ...eyes(0.085, 0.285, -0.228, 0.055),
          ...((style.wears === 'collar'
            ? [
                ['t', 'C', [0, 0.05, 0], [0.245, 0.045, 0.255], [-24, 0, 0]],
                ['s', '#ffd23f', [0, -0.03, -0.14], [0.055, 0.055, 0.055]],
              ]
            : []) as Part[]),
        ],
      },
      mouth: {
        at: [0, 0.07, -0.265],
        size: 0.2,
        jaw: [
          skin('B', [
            [0, 0.16, -0.14, 0.12, 0.06],
            [0, 0.05, -0.17, 0.11, 0.045],
            [0, -0.03, -0.24, 0.09, 0.035],
            [0, -0.03, -0.29, 0.03, 0.02],
          ]),
        ],
      },
      tail: {
        ...d.tail,
        slow: true,
        parts: [
          skin('A', [
            [0, -0.03, -0.05, 0.07, 0.07],
            [0, 0.06, 0.1, 0.075, 0.075],
            [0, 0.22, 0.2, 0.075, 0.075],
            [0, 0.42, 0.2, 0.075, 0.075],
            [0, 0.5, 0.18, 0.07, 0.07],
          ]),
          skin('B', [
            [0, 0.47, 0.187, 0.065, 0.065],
            [0, 0.52, 0.178, 0.08, 0.08],
            [0, 0.6, 0.18, 0.065, 0.065],
            [0, 0.64, 0.19, 0.01, 0.01],
          ]),
        ],
      },
    },
    0.74,
  );
};

/** Wool in A, and a face and legs in B. */
const SHEEP: Shape = {
  leg: 0.36,
  legs: [0.14, -0.26, 0.26],
  body: [
    skin(
      'A',
      [
        [0, 0.62, 0.52, 0.1, 0.12],
        [0, 0.62, 0.44, 0.46, 0.44],
        [0, 0.63, 0.22, 0.66, 0.6],
        [0, 0.63, -0.05, 0.68, 0.62],
        [0, 0.64, -0.3, 0.6, 0.56],
        [0, 0.66, -0.46, 0.38, 0.38],
        [0, 0.67, -0.53, 0.1, 0.12],
      ],
      { upright: true, corners: 18 },
    ),
    // Locks that stand out all around.
    ...[-0.34, -0.12, 0.12, 0.34].flatMap((z, row): Part[] =>
      [-75, -38, 0, 38, 75].map((a, i): Part => {
        const [x, y] = [Math.sin(a / 57.3), Math.cos(a / 57.3)];
        const s = 0.25 + ((i + row) % 2) * 0.05;
        return ['s', 'A', [x * 0.27, 0.63 + y * 0.24, z + (i % 2 ? 0.05 : -0.05)], [s, s * 0.85, s]];
      }),
    ),
  ],
  upper: [
    skin('A', [
      [0, 0.12, 0, 0.14, 0.18],
      [0, 0, 0, 0.16, 0.18],
      [0, -0.09, 0, 0.12, 0.13],
      [0, -0.12, 0, 0.05, 0.05],
    ]),
    skin('B', [
      [0, -0.06, 0, 0.075, 0.085],
      [0, -0.2, 0, 0.07, 0.08],
    ]),
  ],
  lower: [
    skin('B', [
      [0, 0.02, 0, 0.07, 0.08],
      [0, -0.1, 0, 0.066, 0.074],
      [0, -0.14, -0.01, 0.09, 0.11],
      [0, -0.18, -0.015, 0.095, 0.12],
    ]),
  ],
  neck: {
    at: [0, 0.74, -0.44],
    parts: [
      skin('A', [
        [0, -0.14, 0.1, 0.22, 0.24],
        [0, 0, 0, 0.27, 0.28],
        [0, 0.12, -0.06, 0.24, 0.24],
        [0, 0.18, -0.08, 0.08, 0.08],
      ]),
      skin(
        'B',
        [
          [0, 0.13, 0.02, 0.06, 0.06],
          [0, 0.13, -0.03, 0.2, 0.2],
          [0, 0.1, -0.14, 0.215, 0.215],
          [0, 0.05, -0.25, 0.165, 0.16],
          [0, 0.02, -0.32, 0.13, 0.11],
          [0, 0.02, -0.345, 0.05, 0.04],
        ],
        { upright: true, corners: 14 },
      ),
      // The wool on its forehead.
      ['s', 'A', [0, 0.235, -0.05], [0.24, 0.16, 0.22]],
      ['s', 'A', [-0.075, 0.21, -0.12], [0.13, 0.11, 0.12]],
      ['s', 'A', [0.075, 0.21, -0.12], [0.13, 0.11, 0.12]],
      ...[-1, 1].flatMap((k): Part[] => [
        ['s', '#ffffff', [k * 0.088, 0.13, -0.19], [0.06, 0.07, 0.05]],
        ['s', DARK, [k * 0.095, 0.127, -0.21], [0.032, 0.042, 0.025]],
        skin('B', [
          [k * 0.09, 0.16, -0.04, 0.04, 0.05],
          [k * 0.17, 0.145, -0.04, 0.05, 0.09],
          [k * 0.235, 0.1, -0.045, 0.035, 0.06],
          [k * 0.255, 0.08, -0.045, 0.01, 0.01],
        ]),
      ]),
    ],
  },
  tail: { at: [0, 0.7, 0.5], up: 0, parts: [['s', 'A', [0, -0.03, 0.03], [0.14, 0.2, 0.14]]] },
  grazes: true,
};

/** A horn on the forehead, with a line that winds around it. */
const HORNS = { gold: ['#ffcf5c', '#fff0b8'], silver: ['#c3cbe0', '#ffffff'], pink: ['#ff9cc8', '#ffe3f0'] } as const;
const horn = ([color, line]: readonly [string, string]): Part[] => {
  // Along it, from 0 to 1, and around it.
  const at = (t: number, turn: number, r: number): [number, number, number] => [
    Math.cos(turn) * r,
    0.86 + t * 0.44 + Math.sin(turn) * r * 0.62,
    -0.53 - t * 0.35 + Math.sin(turn) * r * 0.78,
  ];
  const thick = (t: number) => 0.052 * (1 - t) + 0.006;
  return [
    skin(
      color,
      [0, 0.35, 0.7, 1].map((t) => [...at(t, 0, 0), thick(t) * 2, thick(t) * 2]),
      { corners: 10 },
    ),
    skin(
      line,
      Array.from({ length: 22 }, (_, i) => [...at(0.16 + (i / 21) * 0.76, i * 0.9, thick(0.16 + (i / 21) * 0.76)), 0.02, 0.02]),
      { corners: 5 },
    ),
  ];
};
const RAINBOW = ['#c79bff', '#7db8ff', '#79dba0', '#ffdf6e', '#ff8fb6'];

const horse = (style: Style): Shape => {
  const rainbow = style.mane === 'rainbow';
  const crest: [number, number, number, number, number][] = [
    [0, 0.24, 0.24, 0.04, 0.06],
    [0, 0.34, 0.12, 0.09, 0.15],
    [0, 0.62, -0.08, 0.1, 0.17],
    [0, 0.86, -0.25, 0.1, 0.17],
    [0, 0.97, -0.38, 0.09, 0.12],
    [0, 0.95, -0.5, 0.05, 0.06],
  ];
  return {
    leg: 1.02,
    legs: [0.2, -0.56, 0.54],
    body: [
      skin(
        'A',
        [
          [0, 1.36, 0.95, 0.12, 0.2],
          [0, 1.36, 0.87, 0.4, 0.5],
          [0, 1.34, 0.6, 0.64, 0.74],
          [0, 1.29, 0.2, 0.62, 0.67],
          [0, 1.25, -0.2, 0.64, 0.7],
          [0, 1.29, -0.58, 0.58, 0.72],
          [0, 1.33, -0.84, 0.38, 0.52],
          [0, 1.29, -0.9, 0.22, 0.32],
          [0, 1.27, -0.94, 0.04, 0.06],
        ],
        { upright: true, square: 2.2, corners: 18 },
      ),
      // Blanket, saddle, girth and stirrups.
      skin(
        'C',
        [
          [0, 1.4, 0.4, 0.66, 0.56],
          [0, 1.4, 0.36, 0.7, 0.6],
          [0, 1.38, 0, 0.7, 0.6],
          [0, 1.38, -0.32, 0.7, 0.6],
          [0, 1.38, -0.36, 0.66, 0.56],
        ],
        { upright: true, square: 2.8, corners: 24 },
      ),
      skin(
        SADDLE,
        [
          [0, 1.75, -0.3, 0.1, 0.05],
          [0, 1.73, -0.25, 0.24, 0.12],
          [0, 1.67, -0.08, 0.36, 0.11],
          [0, 1.67, 0.12, 0.42, 0.12],
          [0, 1.75, 0.29, 0.36, 0.12],
          [0, 1.8, 0.35, 0.2, 0.05],
        ],
        { square: 2.6 },
      ),
      ['t', LEATHER, [0, 1.26, -0.12], [0.69, 0.05, 0.75], [90, 0, 0]],
      ...[-1, 1].flatMap((k): Part[] => [
        skin(
          SADDLE,
          [
            [k * 0.2, 1.69, 0, 0.05, 0.4],
            [k * 0.345, 1.53, -0.02, 0.05, 0.42],
            [k * 0.367, 1.3, -0.05, 0.04, 0.36],
            [k * 0.362, 1.14, -0.06, 0.03, 0.26],
            [k * 0.35, 1.1, -0.06, 0.02, 0.14],
          ],
          { square: 2.6 },
        ),
        ['b', LEATHER, [k * 0.392, 1.2, -0.06], [0.02, 0.42, 0.05]],
        ['t', '#c9ced8', [k * 0.392, 0.93, -0.06], [0.16, 0.04, 0.16], [90, 90, 0], 'metal'],
      ]),
    ],
    upper: [
      skin('A', [
        [0, 0.24, 0.02, 0.12, 0.26],
        [0, 0.06, 0, 0.23, 0.34],
        [0, -0.2, 0, 0.19, 0.25],
        [0, -0.44, 0, 0.145, 0.165],
        [0, -0.56, 0, 0.12, 0.13],
      ]),
    ],
    hind: [
      skin('A', [
        [0, 0.34, 0, 0.14, 0.34],
        [0, 0.12, -0.02, 0.27, 0.46],
        [0, -0.16, 0, 0.21, 0.31],
        [0, -0.4, 0.05, 0.145, 0.19],
        [0, -0.55, 0.05, 0.12, 0.14],
      ]),
    ],
    lower: [
      skin('A', [
        [0, 0.09, 0.01, 0.12, 0.12],
        [0, 0, 0.01, 0.15, 0.17],
        [0, -0.12, 0.01, 0.11, 0.13],
        [0, -0.28, 0.01, 0.1, 0.115],
        [0, -0.42, 0, 0.13, 0.15],
      ]),
      skin(SOCK, [
        [0, -0.2, 0.01, 0.112, 0.13],
        [0, -0.28, 0.01, 0.118, 0.135],
        [0, -0.36, 0, 0.145, 0.165],
        [0, -0.43, -0.01, 0.14, 0.17],
      ]),
      skin(DARK, [
        [0, -0.4, -0.01, 0.15, 0.18],
        [0, -0.44, -0.015, 0.16, 0.2],
        [0, -0.51, -0.03, 0.19, 0.24],
      ]),
    ],
    neck: {
      at: [0, 1.46, -0.72],
      parts: [
        skin(
          'A',
          [
            [0, -0.2, 0.24, 0.2, 0.3],
            [0, -0.02, 0.04, 0.36, 0.62],
            [0, 0.28, -0.14, 0.28, 0.48],
            [0, 0.56, -0.29, 0.22, 0.36],
            [0, 0.8, -0.42, 0.19, 0.28],
            [0, 0.88, -0.47, 0.1, 0.14],
          ],
          { corners: 14 },
        ),
        // The head is long and gets narrow, and the mouth is darker.
        skin(
          'A',
          [
            [0, 0.86, -0.34, 0.1, 0.12],
            [0, 0.83, -0.4, 0.22, 0.28],
            [0, 0.74, -0.54, 0.27, 0.37],
            [0, 0.62, -0.7, 0.21, 0.29],
            [0, 0.52, -0.84, 0.17, 0.21],
            [0, 0.45, -0.94, 0.16, 0.19],
          ],
          { square: 2.3, corners: 14 },
        ),
        skin(
          'dark',
          [
            [0, 0.5, -0.87, 0.168, 0.205],
            [0, 0.46, -0.93, 0.18, 0.212],
            [0, 0.41, -1.0, 0.17, 0.19],
            [0, 0.385, -1.035, 0.08, 0.09],
          ],
          { square: 2.3, corners: 14 },
        ),
        // The white stripe down the nose.
        skin(SOCK, [
          [0, 0.875, -0.63, 0.02, 0.02],
          [0, 0.835, -0.69, 0.085, 0.03],
          [0, 0.73, -0.81, 0.06, 0.03],
          [0, 0.6, -0.92, 0.05, 0.03],
          [0, 0.57, -0.95, 0.02, 0.01],
        ]),
        ...eyes(0.118, 0.76, -0.6, 0.075),
        ...[-1, 1].flatMap((k): Part[] => [
          skin('A', [
            [k * 0.07, 0.88, -0.42, 0.06, 0.05],
            [k * 0.085, 0.97, -0.43, 0.1, 0.06],
            [k * 0.1, 1.07, -0.45, 0.06, 0.04],
            [k * 0.1, 1.12, -0.46, 0.01, 0.01],
          ]),
          ['s', DARK, [k * 0.055, 0.44, -1.025], [0.04, 0.055, 0.04]],
          // From the bridle over the neck to where the hands are.
          skin(
            LEATHER,
            [
              [k * 0.105, 0.49, -0.84, 0.025, 0.025],
              [k * 0.165, 0.42, -0.56, 0.025, 0.03],
              [k * 0.185, 0.3, -0.24, 0.025, 0.03],
              [k * 0.16, 0.24, 0.08, 0.025, 0.03],
              [k * 0.03, 0.2, 0.36, 0.025, 0.03],
            ],
            { corners: 6 },
          ),
          skin(
            LEATHER,
            [
              [k * 0.108, 0.56, -0.77, 0.02, 0.035],
              [k * 0.142, 0.66, -0.62, 0.02, 0.035],
              [k * 0.142, 0.76, -0.48, 0.02, 0.035],
              [k * 0.1, 0.9, -0.42, 0.02, 0.035],
            ],
            { corners: 6 },
          ),
        ]),
        ['t', LEATHER, [0, 0.565, -0.775], [0.215, 0.036, 0.285], [54, 0, 0]],
        // The mane: along the neck, with locks that fall to one side, and one between the ears.
        ...(rainbow ? RAINBOW.map((c, i) => skin(c, [crest[i]!, crest[i + 1]!])) : [skin('B', crest)]),
        ...[0, 1, 2, 3, 4].map((i): Part => {
          const [y, z] = [0.42 + i * 0.12, 0.08 - i * 0.085];
          return skin(rainbow ? RAINBOW[i]! : 'B', [
            [0.02, y, z, 0.05, 0.16],
            [0.13 - i * 0.006, y - 0.07, z - 0.04, 0.05, 0.17],
            [0.18 - i * 0.012, y - 0.2, z - 0.09, 0.04, 0.13],
            [0.175 - i * 0.012, y - 0.32, z - 0.11, 0.01, 0.02],
          ]);
        }),
        ...(style.horn === 'none' ? [] : horn(HORNS[style.horn])),
        skin(rainbow ? RAINBOW[4]! : 'B', [
          [0, 0.98, -0.4, 0.06, 0.05],
          [0.01, 0.95, -0.52, 0.11, 0.07],
          [0.02, 0.88, -0.62, 0.08, 0.05],
          [0.025, 0.81, -0.7, 0.01, 0.01],
        ]),
      ],
    },
    tail: {
      at: [0, 1.52, 0.88],
      up: 0.55,
      // One tail, or a strand of each colour beside each other.
      parts: (rainbow ? RAINBOW : ['B']).map((c, i, { length }) => {
        const x = (i - (length - 1) / 2) / length;
        const w = length > 1 ? 1.35 / length : 1;
        return skin(c, [
          [x * 0.06, 0.02, -0.08, 0.06 * w, 0.06],
          [x * 0.1, 0.03, 0.03, 0.1 * w, 0.1],
          [x * 0.14, -0.12, 0.13, 0.14 * w, 0.13],
          [x * 0.24, -0.42, 0.14 + Math.abs(x) * 0.04, 0.24 * w, 0.17],
          [x * 0.24, -0.72, 0.1, 0.2 * w, 0.13],
          [x * 0.12, -0.94 + Math.abs(x) * 0.2, 0.06, 0.02, 0.02],
        ]);
      }),
    },
  };
};
export const BEASTS = new Set(['horse', 'sheep', 'dog', 'husky', 'cat']);
/** What of its style makes another shape. */
const PICKED: Record<string, (keyof Style)[]> = { horse: ['horn', 'mane'], sheep: [], cat: ['wears'] };
const shapes = new Map<string, Shape>();
const shapeOf = (name: string, style: Style, key: string): Shape => {
  let s = shapes.get(key);
  if (!s) shapes.set(key, (s = name === 'horse' ? horse(style) : name === 'sheep' ? SHEEP : name === 'cat' ? cat(style) : dog(style)));
  return s;
};

/** The parts of a beast that stands still, for places where nothing moves. */
export const standing = (name: string): Part[] => {
  const s = shapeOf(name, styleOf(name), name);
  return [
    ...s.body,
    ...moved(s.neck.parts, s.neck.at),
    ...moved(s.tail.parts, s.tail.at),
    ...[-1, 1].flatMap((k) =>
      [s.legs[1], s.legs[2]].flatMap((z) => [
        ...moved((z > 0 && s.hind) || s.upper, [k * s.legs[0], s.leg, z]),
        ...moved(s.lower, [k * s.legs[0], s.leg / 2, z]),
      ]),
    ),
  ];
};

/** Dogs of the same coat share their shapes: a race can have thirty of them. */
const shelf = new Shelf(240);
export const forgetBeasts = () => shelf.clear();

export class Beast {
  readonly root = new THREE.Group();
  private shape: Shape;
  private neck = new THREE.Group();
  private tail = new THREE.Group();
  /** What it holds goes here. It is seen while there is something in it. */
  readonly mouth: (THREE.Group & { size: number }) | null = null;
  private legs: { upper: THREE.Group; lower: THREE.Group; k: number; front: boolean }[] = [];
  /** Where it is in its step, from 0 to 2π. */
  phase = Math.random() * 6;
  private life = Math.random() * 9;
  private tip = 0;
  /** Called with each beat of the hooves. */
  onStep: (() => void) | null = null;

  constructor(name: string, a: string, b: string, third?: string, own?: Partial<Style> | null) {
    const style = styleOf(name, own);
    const kind = [name, ...(PICKED[name] ?? (['ears', 'tail', 'wears'] as const)).map((k) => style[k])].join();
    const s = (this.shape = shapeOf(name, style, kind));
    const coat = [kind, a, b, third].join();
    const add = (to: THREE.Object3D, part: string, parts: Part[]) => {
      for (const p of shelf.get(coat + part, () => build(parts, a, b, third))) {
        const m = new THREE.Mesh(p.geometry, material(p.kind, undefined, true));
        m.castShadow = m.receiveShadow = true;
        to.add(m);
      }
    };
    add(this.root, 'body', s.body);
    this.neck.position.set(...s.neck.at);
    add(this.neck, 'neck', s.neck.parts);
    if (s.mouth) {
      this.mouth = Object.assign(new THREE.Group(), { size: s.mouth.size });
      this.mouth.position.set(...s.mouth.at);
      const jaw = new THREE.Group();
      jaw.position.set(...s.mouth.at).negate();
      add(jaw, 'jaw', s.mouth.jaw);
      this.mouth.add(jaw);
      this.mouth.visible = false;
      this.neck.add(this.mouth);
    }
    this.tail.position.set(...s.tail.at);
    add(this.tail, 'tail', s.tail.parts);
    this.root.add(this.neck, this.tail);
    for (const front of [true, false])
      for (const k of [-1, 1]) {
        const upper = new THREE.Group();
        const lower = new THREE.Group();
        upper.position.set(k * s.legs[0], s.leg, front ? s.legs[1] : s.legs[2]);
        lower.position.y = -s.leg / 2;
        if (!front && s.hind) add(upper, 'hind', s.hind);
        else add(upper, 'upper', s.upper);
        add(lower, 'lower', s.lower);
        upper.add(lower);
        this.root.add(upper);
        this.legs.push({ upper, lower, k, front });
      }
  }

  /** For how long it has stood still, and how far it sits, 0 to 1. */
  private still = 0;
  private sit = 0;
  private nose = 0;
  /** How far it leans into a curve. */
  lean = 0;

  /** speed over the ground, and up. turn: how fast it turns, in radians per second. */
  move(dt: number, speed: number, up: number, turn = 0) {
    const s = this.shape;
    const leg = s.leg * this.root.scale.y;
    this.life += dt;
    // Short legs run already where long ones still walk.
    const run = Math.min(1, speed / (11 * Math.sqrt(leg)));
    const wide = speed > 0.25 ? 0.24 + run * 0.62 : 0;
    const before = this.phase;
    const air = Math.abs(up) > 1.2;
    // As fast as the ground goes by under a foot, so that no foot slides. Only so fast that one can still see it.
    const rate = wide && !air ? Math.min(speed / (leg * wide), 17 / Math.sqrt(leg)) : 0;
    this.phase += dt * rate;
    // The quick feet of small ones are heard only once in a round.
    const beat = leg > 0.6 ? Math.PI : Math.PI * 2;
    if (!air && speed > 0.4 && Math.floor(before / beat) !== Math.floor(this.phase / beat)) this.onStep?.();
    const k = 1 - Math.exp(-dt * (16 + rate * 4));
    this.still = speed < 0.2 && !air ? this.still + dt : 0;
    this.sit += ((s.tail.wags && this.still > 2 ? 1 : 0) - this.sit) * (1 - Math.exp(-dt * 6));
    const sit = this.sit;
    // A walk goes crosswise. In a gallop both front legs go nearly together, and so do the hind legs.
    const cross = Math.max(0, 1 - run * 1.6);
    for (const l of this.legs) {
      const t = this.phase + (l.front ? 0 : 2.6) + (l.k < 0 ? 0.55 : 0) + (l.k < 0 ? (Math.PI - 0.55) * cross : 0);
      let a = Math.sin(t) * wide;
      let b = -Math.max(0, Math.cos(t)) * wide * 1.35;
      if (air) [a, b] = l.front ? [up > 0 ? 1.15 : 0.75, up > 0 ? -1.7 : -0.5] : [up > 0 ? -0.55 : -0.95, up > 0 ? -0.2 : -0.75];
      // The front legs stay upright, and the hind legs fold under it.
      a += (l.front ? -0.5 : 1) * sit;
      b += (l.front ? 0 : -2.36) * sit;
      // Forward is to -z.
      l.upper.rotation.x += (a - l.upper.rotation.x) * k;
      l.lower.rotation.x += (b - l.lower.rotation.x) * k;
    }
    this.tip += ((air ? Math.max(-0.42, Math.min(0.42, up * 0.055)) : Math.sin(this.phase + 1) * 0.075 * run) - this.tip) * (1 - Math.exp(-dt * 12));
    this.lean += (Math.max(-0.26, Math.min(0.26, turn * 0.13)) * run - this.lean) * (1 - Math.exp(-dt * 7));
    this.root.rotation.set(this.tip + sit * 0.5, 0, this.lean);
    this.root.position.y = air ? 0 : Math.abs(Math.sin(this.phase)) * 0.07 * run * s.leg - sit * 0.09;
    const idle = 1 - Math.min(1, speed);
    // Now and then a dog has its nose on the ground while it walks.
    const sniff = s.tail.wags && !this.mouth?.visible && speed < 3.2 && Math.sin(this.life * 0.6) > 0.55 ? 0.75 * (1 - sit) : 0;
    const graze = s.grazes && this.still > 0.6 && Math.sin(this.life * 0.45) > -0.2 ? 0.95 : 0;
    this.nose += (sniff + graze - this.nose) * (1 - Math.exp(-dt * 4));
    this.neck.rotation.x =
      -this.nose - sit * 0.4 - this.tip * 0.6 - run * 0.24 + Math.sin(this.life * 0.7) * 0.07 * idle - Math.sin(this.phase + 0.6) * 0.09 * run;
    this.neck.rotation.y = Math.sin(this.life * 0.37) * 0.22 * idle + Math.max(-0.4, Math.min(0.4, turn * 0.2));
    this.tail.rotation.set(
      -s.tail.up * (s.tail.wags ? 1 : 0.35 + run * 1.3) + Math.sin(this.life * 2.1) * 0.05,
      0,
      Math.sin(this.life * (s.tail.wags && !s.tail.slow ? 9 : 1.7)) * (s.tail.wags ? 0.28 : 0.16),
    );
  }
}
