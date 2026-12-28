// What makes a cat, a dragon or a ghost out of a character: ears, a tail, and what is drawn into the face. They walk, sit
// and wear hats like everybody else.
import * as THREE from 'three';
import type { Kind, Look } from '../../../shared/look.ts';
import type { Part } from './shapes.ts';

/** Closer to white: the belly, the snout and the inside of the ears. */
export function pale(hex: string, k = 0.62): string {
  const n = parseInt(hex.slice(1), 16);
  return (
    '#' +
    [16, 8, 0]
      .map((s) =>
        Math.round(((n >> s) & 255) + (255 - ((n >> s) & 255)) * k)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}

const both = (f: (k: number) => Part[]): Part[] => [-1, 1].flatMap(f);
const INK = '#2b2430';

/** On the head, whose middle is at 0.3 and whose top is at 0.6. A is the fur, B the paler one. */
const EARS: Record<Kind, Part[]> = {
  person: [],
  ghost: [],
  cat: both((k) => [
    ['k', 'A', [k * 0.21, 0.66, 0.03], [0.25, 0.3, 0.15], [0, 0, k * -12]],
    ['k', 'B', [k * 0.208, 0.645, -0.03], [0.15, 0.2, 0.06], [0, 0, k * -12]],
  ]),
  fox: both((k) => [
    ['k', 'A', [k * 0.22, 0.7, 0.03], [0.27, 0.4, 0.15], [0, 0, k * -14]],
    ['k', 'B', [k * 0.215, 0.67, -0.03], [0.16, 0.26, 0.06], [0, 0, k * -14]],
    ['k', INK, [k * 0.257, 0.84, 0.03], [0.095, 0.13, 0.065], [0, 0, k * -14]],
  ]),
  bear: both((k) => [
    ['s', 'A', [k * 0.27, 0.58, 0.04], [0.25, 0.25, 0.15]],
    ['s', 'B', [k * 0.27, 0.58, -0.02], [0.15, 0.15, 0.07]],
  ]),
  mouse: both((k) => [
    ['s', 'A', [k * 0.33, 0.61, 0.06], [0.38, 0.38, 0.1]],
    ['s', '#ffb3c7', [k * 0.33, 0.61, 0.025], [0.27, 0.27, 0.08]],
  ]),
  bunny: both((k) => [
    ['r', 'A', [k * 0.14, 0.82, 0.05], [0.16, 0.56, 0.11], [0, 0, k * -9]],
    ['r', '#ffb3c7', [k * 0.142, 0.83, 0], [0.085, 0.4, 0.05], [0, 0, k * -9]],
  ]),
  dragon: [
    ...both((k) => [
      ['k', '#f3e9d8', [k * 0.2, 0.68, 0.06], [0.12, 0.3, 0.12], [-16, 0, k * -20]],
      ['k', 'A', [k * 0.4, 0.33, 0.08], [0.2, 0.26, 0.07], [0, 0, k * -78]],
    ]),
    ...[0.62, 0.5, 0.32].map((y, i): Part => ['k', 'B', [0, y, 0.12 + i * 0.12], [0.09, 0.2, 0.2], [30 + i * 28, 0, 0]]),
  ],
};
/** A thin tail along a curve from the hips: out by z, up by y. */
const thin = (color: string, w: number, at: (k: number) => [y: number, z: number]): Part[] =>
  Array.from({ length: 7 }, (_, i): Part => {
    const [a, b] = [at(i / 7), at((i + 1) / 7)];
    const [dy, dz] = [b[0] - a[0], b[1] - a[1]];
    return ['r', color, [0, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [w, w, Math.hypot(dy, dz) + w * 0.8], [(-Math.atan2(dy, dz) * 180) / Math.PI, 0, 0]];
  });
/** Behind the hips, from the torso. */
const TAILS: Record<Kind, Part[]> = {
  person: [],
  ghost: [],
  cat: [...thin('A', 0.1, (k) => [-0.02 + 0.5 * k ** 1.6, 0.15 + 0.36 * Math.sin(k * 2.1)]), ['s', 'B', [0, 0.5, 0.45], [0.11, 0.13, 0.11]]],
  fox: [
    ['s', 'A', [0, 0, 0.28], [0.17, 0.17, 0.3], [-20, 0, 0]],
    ['s', 'A', [0, 0.12, 0.46], [0.27, 0.28, 0.4], [-42, 0, 0]],
    ['s', 'B', [0, 0.28, 0.58], [0.18, 0.2, 0.28], [-50, 0, 0]],
  ],
  bear: [['s', 'A', [0, 0.02, 0.21], [0.17, 0.17, 0.15]]],
  bunny: [['s', 'B', [0, 0.03, 0.23], [0.21, 0.21, 0.19]]],
  mouse: thin('#f2a0b5', 0.05, (k) => [-0.03 - 0.1 * Math.sin(k * 3.1) + 0.22 * k ** 3, 0.15 + 0.52 * k]),
  dragon: [
    ['s', 'A', [0, -0.02, 0.27], [0.26, 0.24, 0.36], [16, 0, 0]],
    ['s', 'A', [0, -0.08, 0.47], [0.18, 0.16, 0.34], [4, 0, 0]],
    ['s', 'A', [0, -0.06, 0.66], [0.11, 0.1, 0.28], [-16, 0, 0]],
    ...[0, 1, 2].map((i): Part => ['k', 'B', [0, 0.1 - i * 0.065, 0.3 + i * 0.15], [0.06, 0.13 - i * 0.02, 0.13], [18, 0, 0]]),
    ['k', 'B', [0, -0.02, 0.83], [0.17, 0.2, 0.05], [74, 0, 0]],
  ],
};
/** A ghost has no legs: a sheet that gets wider, with a hem of waves a hand above the floor. */
const sheet = () => {
  const line = [0.1, 0.02, -0.06, -0.14, -0.22, -0.28].map((y, i) => new THREE.Vector2(0.285 + 0.085 * (i / 5) ** 1.5, y));
  const g = new THREE.LatheGeometry([...line].reverse(), 40);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const low = Math.max(0, (0.02 - y) / 0.3);
    const wave = Math.cos(Math.atan2(z, x) * 7) * low;
    p.setXYZ(i, x * (1 + wave * 0.1), y + wave * 0.035, z * 0.8 * (1 + wave * 0.1));
  }
  g.computeVertexNormals();
  return g;
};
export const SHEET: Part[] = [
  [sheet, 'A', [0, 0, 0], [1, 1, 1]],
  ['s', 'A', [0, -0.2, 0], [0.6, 0.12, 0.48]],
];

/** Ears that go with the hat: beside it, or folded under the glass of an astronaut. */
export function ears(look: Look, over: boolean): Part[] {
  const list = EARS[look.kind];
  if (over || look.hat === 'party' || look.hat === 'antenna') return list;
  const glass = look.hat === 'bubble';
  return list.map(([shape, color, [x, y, z], [w, h, d], turn, mat]): Part => {
    if (glass) return [shape, color, [x * 0.9, 0.52 + (y - 0.52) * 0.5, z], [w * 0.62, h * 0.5, d * 0.8], turn, mat];
    // Below 0.5 nothing is in the way of a hat.
    if (y < 0.5 || !x) return [shape, color, [x, Math.min(y, 0.36), Math.max(z, 0.3)], [w, h, d], turn, mat];
    const side = Math.sign(x);
    const long = look.kind === 'bunny' ? 1.1 : 1;
    // Out at the side, turned away from the head.
    return [shape, color, [side * (0.39 + (y - 0.58) * 0.62 * long), 0.4 + (y - 0.58) * 0.5, z + 0.04], [w * 0.85, h * 0.85, d], [0, 0, side * -52], mat];
  });
}
export const tail = (look: Look): Part[] =>
  ['cape', 'tail', 'backpack', 'jetpack'].includes(look.back) && look.kind !== 'mouse' && look.kind !== 'dragon' ? [] : TAILS[look.kind];

/** Under the eyes and the mouth: a pale snout, whiskers, cheeks. The picture is 128 wide, and the nose at 64, 73. */
export function snout(g: CanvasRenderingContext2D, kind: Kind, color: string) {
  if (kind === 'person' || kind === 'ghost') return;
  g.save();
  g.fillStyle = color;
  const disc = (x: number, y: number, rx: number, ry: number) => {
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, 7);
    g.fill();
  };
  if (kind === 'fox')
    for (const k of [-1, 1]) {
      g.beginPath();
      g.moveTo(64, 68);
      g.quadraticCurveTo(64 + k * 30, 68, 64 + k * 58, 62);
      g.quadraticCurveTo(64 + k * 44, 112, 64, 112);
      g.fill();
    }
  else if (kind === 'cat' || kind === 'bunny') for (const k of [-1, 1]) disc(64 + k * 12, 83, 17, 14);
  else disc(64, 85, kind === 'dragon' ? 34 : 27, 19);
  g.strokeStyle = '#2b243080';
  g.lineWidth = 2.2;
  if (kind === 'cat' || kind === 'mouse' || kind === 'bunny')
    for (const k of [-1, 1])
      for (const y of [80, 88]) {
        g.beginPath();
        g.moveTo(64 + k * 32, y);
        g.lineTo(64 + k * 50, y + (y - 85) * 0.7);
        g.stroke();
      }
  if (kind === 'dragon') {
    g.fillStyle = '#2b2430a0';
    for (const k of [-1, 1]) disc(64 + k * 11, 74, 2.6, 3.4);
  }
  g.restore();
}
/** The colour of the nose, or null for none. */
export const NOSE: Record<Kind, string | null> = {
  person: 'A',
  cat: '#e8788c',
  bear: INK,
  bunny: '#e8788c',
  fox: INK,
  mouse: '#e8788c',
  dragon: null,
  ghost: null,
};
