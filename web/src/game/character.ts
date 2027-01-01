// A character: a few round boxes that walk, wave, fall over and hold things. All movement is worked out
// from speed and state; there are no animation files.
import * as THREE from 'three';
import { MOVES, type ActorView, type Paint } from '../../../shared/protocol.ts';
import type { Kind, Look } from '../../../shared/look.ts';
import { SOFT, build, model, type Built } from './models.ts';
import { Shelf } from './shelf.ts';
import { canvas, flash, material } from './materials.ts';
import { Bow, onBow, reach } from './bow.ts';
import { NOSE, SHEET, ears, pale, snout, tail } from './kinds.ts';

type Parts = Parameters<typeof build>[0];
const shelf = new Shelf(400);
const get = (key: string, parts: () => Parts, a: string, b: string): Built => shelf.get(key + a + b, () => build(parts(), a, b));
export const forgetCharacters = () => shelf.clear();

const HAT_PARTS: Record<string, Parts> = {
  cap: [
    ['s', 'A', [0, 0.02, 0.02], [0.6, 0.34, 0.6]],
    ['b', 'A', [0, 0.02, -0.34], [0.42, 0.05, 0.28]],
  ],
  tophat: [
    ['c', 'A', [0, 0, 0], [0.78, 0.05, 0.78]],
    ['c', 'A', [0, 0.25, 0], [0.5, 0.48, 0.5]],
    ['c', 'B', [0, 0.08, 0], [0.52, 0.09, 0.52]],
  ],
  beanie: [
    ['s', 'A', [0, 0, 0], [0.62, 0.44, 0.62]],
    ['s', 'B', [0, 0.25, 0], [0.17, 0.17, 0.17]],
    ['c', 'B', [0, -0.05, 0], [0.63, 0.12, 0.63]],
  ],
  cowboy: [
    ['c', 'A', [0, 0, 0], [0.98, 0.05, 0.84]],
    ['s', 'A', [0, 0.12, 0], [0.5, 0.42, 0.54]],
    ['c', 'B', [0, 0.06, 0], [0.53, 0.07, 0.56]],
  ],
  crown: [
    ['c', '#ffd23f', [0, 0.06, 0], [0.5, 0.16, 0.5], undefined, 'metal'],
    ...[0, 1, 2, 3, 4, 5].map(
      (i) => ['k', '#ffd23f', [Math.cos(i * 1.047) * 0.21, 0.2, Math.sin(i * 1.047) * 0.21], [0.12, 0.2, 0.12], undefined, 'metal'] as Parts[number],
    ),
    ['s', 'A', [0, 0.07, -0.25], [0.09, 0.09, 0.05]],
  ],
  viking: [
    ['s', '#8d99ae', [0, 0, 0], [0.64, 0.46, 0.64], undefined, 'metal'],
    ['k', '#f3e9d8', [-0.36, 0.16, 0], [0.14, 0.34, 0.14], [0, 0, 35]],
    ['k', '#f3e9d8', [0.36, 0.16, 0], [0.14, 0.34, 0.14], [0, 0, -35]],
    ['c', 'B', [0, -0.04, 0], [0.65, 0.07, 0.65]],
  ],
  chef: [
    ['c', '#ffffff', [0, 0.06, 0], [0.5, 0.22, 0.5]],
    ['s', '#ffffff', [0, 0.25, 0], [0.66, 0.34, 0.66]],
  ],
  party: [
    ['k', 'A', [0, 0.22, 0], [0.4, 0.56, 0.4]],
    ['s', 'B', [0, 0.5, 0], [0.13, 0.13, 0.13]],
    ['t', 'B', [0, 0.05, 0], [0.38, 0.05, 0.38]],
  ],
  headphones: [
    ['t', '#30343f', [0, -0.12, 0], [0.72, 0.07, 0.72], [90, 0, 0]],
    ['c', 'A', [-0.33, -0.24, 0], [0.24, 0.12, 0.24], [0, 0, 90]],
    ['c', 'A', [0.33, -0.24, 0], [0.24, 0.12, 0.24], [0, 0, 90]],
  ],
  flower: [
    ['c', '#4f9a68', [0, 0.1, 0], [0.04, 0.24, 0.04]],
    ...[0, 1, 2, 3, 4].map((i) => ['s', 'A', [Math.cos(i * 1.257) * 0.12, 0.26, Math.sin(i * 1.257) * 0.12], [0.17, 0.08, 0.17]] as Parts[number]),
    ['s', '#ffd23f', [0, 0.28, 0], [0.12, 0.1, 0.12]],
  ],
  antenna: [
    ['c', '#6b7688', [0, 0.02, 0], [0.26, 0.08, 0.26], undefined, 'metal'],
    ['c', '#6b7688', [0, 0.16, 0], [0.035, 0.28, 0.035], undefined, 'metal'],
    ['s', 'A', [0, 0.33, 0], [0.13, 0.13, 0.13], undefined, 'glow'],
    ['c', '#6b7688', [-0.31, -0.24, 0], [0.2, 0.08, 0.2], [0, 0, 90], 'metal'],
    ['c', '#6b7688', [0.31, -0.24, 0], [0.2, 0.08, 0.2], [0, 0, 90], 'metal'],
    ['c', 'A', [-0.35, -0.24, 0], [0.1, 0.05, 0.1], [0, 0, 90], 'glow'],
    ['c', 'A', [0.35, -0.24, 0], [0.1, 0.05, 0.1], [0, 0, 90], 'glow'],
  ],
  hood: [
    ['r', 'B', [0, -0.03, 0.05], [0.72, 0.3, 0.6]],
    ['r', 'B', [0, -0.26, 0.2], [0.7, 0.5, 0.32]],
    ['r', 'B', [-0.32, -0.24, 0.02], [0.1, 0.46, 0.4]],
    ['r', 'B', [0.32, -0.24, 0.02], [0.1, 0.46, 0.4]],
    ['k', 'B', [0, -0.02, 0.38], [0.3, 0.34, 0.3], [115, 0, 0]],
  ],
  helmet: [
    ['s', 'B', [0, 0, 0], [0.66, 0.46, 0.66]],
    ['c', 'B', [0, -0.02, -0.06], [0.74, 0.045, 0.8]],
    ['r', 'B', [0, 0.16, 0], [0.12, 0.16, 0.56]],
    ['c', '#fbf7ef', [0, 0.08, -0.3], [0.17, 0.06, 0.17], [75, 0, 0], 'glow'],
  ],
  // Open in front, with a comb of feathers.
  knight: [
    ['s', '#aab3c3', [0, 0, 0.02], [0.66, 0.46, 0.66], undefined, 'metal'],
    ['c', '#8d97a9', [0, -0.03, 0.02], [0.675, 0.07, 0.675], undefined, 'metal'],
    ['r', '#aab3c3', [0, -0.26, 0.2], [0.66, 0.46, 0.3], undefined, 'metal'],
    ...[-1, 1].map((k): Parts[number] => ['r', '#aab3c3', [k * 0.3, -0.2, 0.02], [0.055, 0.34, 0.3], undefined, 'metal']),
    ...[0, 1, 2, 3].map((i): Parts[number] => ['s', 'A', [0, 0.27 - i * i * 0.028, -0.08 + i * 0.14], [0.12, 0.24, 0.2]]),
  ],
  goggles: [
    ['o', '#30343f', [0, -0.17, 0], [0.61, 0.09, 0.56]],
    ['r', 'A', [0, -0.02, -0.27], [0.5, 0.2, 0.07]],
    ...[-1, 1].map((k): Parts[number] => ['r', '#9fe6f5', [k * 0.115, -0.02, -0.305], [0.19, 0.13, 0.03]]),
    ['c', 'A', [0.36, -0.12, 0], [0.055, 0.6, 0.055]],
    ['c', '#ffffff', [0.36, 0.17, 0], [0.06, 0.07, 0.06]],
  ],
  bubble: [
    ['s', '#dff4ff', [0, -0.22, 0], [0.9, 0.9, 0.9], undefined, 'clear'],
    ['t', '#f3f5fa', [0, -0.55, 0], [0.6, 0.1, 0.52]],
  ],
  propeller: [
    ['s', 'A', [0, 0, 0], [0.6, 0.34, 0.6]],
    ['c', '#30343f', [0, 0.2, 0], [0.04, 0.12, 0.04]],
    ['b', 'B', [0, 0.27, 0], [0.56, 0.03, 0.09]],
  ],
};
const BACK_PARTS: Record<string, Parts> = {
  cape: [['b', 'A', [0, -0.2, 0.04], [0.56, 0.72, 0.04], [-9, 0, 0]]],
  backpack: [
    ['b', 'A', [0, 0, 0.12], [0.38, 0.42, 0.2]],
    ['b', 'B', [0, -0.06, 0.24], [0.26, 0.2, 0.07]],
  ],
  wings: [
    ['b', '#ffffff', [-0.3, 0.1, 0.08], [0.5, 0.34, 0.04], [0, 25, 20]],
    ['b', '#ffffff', [0.3, 0.1, 0.08], [0.5, 0.34, 0.04], [0, -25, -20]],
    ['b', '#ffffff', [-0.24, -0.1, 0.07], [0.34, 0.22, 0.04], [0, 25, 5]],
    ['b', '#ffffff', [0.24, -0.1, 0.07], [0.34, 0.22, 0.04], [0, -25, -5]],
  ],
  jetpack: [
    ['c', 'A', [-0.12, 0, 0.13], [0.2, 0.46, 0.2]],
    ['c', 'A', [0.12, 0, 0.13], [0.2, 0.46, 0.2]],
    ['k', '#ff9b42', [-0.12, -0.3, 0.13], [0.13, 0.18, 0.13], [180, 0, 0], 'glow'],
    ['k', '#ff9b42', [0.12, -0.3, 0.13], [0.13, 0.18, 0.13], [180, 0, 0], 'glow'],
  ],
  tail: [
    ['s', 'A', [0, -0.26, 0.16], [0.16, 0.16, 0.28]],
    ['s', 'A', [0, -0.18, 0.33], [0.2, 0.26, 0.22]],
    ['s', 'B', [0, -0.05, 0.4], [0.16, 0.2, 0.16]],
  ],
};

/** Hair: what is left under a hat, and what goes on top without one. Around the head, front at -z. */
const CAP: Parts = [['r', 'A', [0, 0.47, 0.06], [0.73, 0.32, 0.58]]];
const NAPE: Parts = [['r', 'A', [0, 0.34, 0.14], [0.72, 0.42, 0.42]]];
const ball = (x: number, y: number, z: number, s: number): Parts[number] => ['s', 'A', [x, y, z], [s, s, s]];
const HAIR_PARTS: Record<string, [Parts, Parts]> = {
  short: [NAPE, [...CAP, ['r', 'A', [0.07, 0.54, -0.23], [0.5, 0.15, 0.2], [0, 0, -9]]]],
  bob: [[['r', 'A', [0, 0.22, 0.1], [0.8, 0.56, 0.5]]], [...CAP, ['r', 'A', [0, 0.52, -0.25], [0.66, 0.16, 0.16]]]],
  long: [
    [
      ['r', 'A', [0, 0.08, 0.2], [0.72, 0.92, 0.3]],
      ['r', 'A', [-0.34, 0.16, 0], [0.13, 0.6, 0.24]],
      ['r', 'A', [0.34, 0.16, 0], [0.13, 0.6, 0.24]],
    ],
    [...CAP, ['r', 'A', [-0.16, 0.53, -0.23], [0.36, 0.14, 0.18], [0, 0, 14]], ['r', 'A', [0.16, 0.53, -0.23], [0.36, 0.14, 0.18], [0, 0, -14]]],
  ],
  ponytail: [
    [...NAPE, ['s', 'B', [0, 0.42, 0.37], [0.15, 0.15, 0.12]], ['r', 'A', [0, 0.24, 0.47], [0.2, 0.48, 0.18], [-14, 0, 0]]],
    [...CAP, ['r', 'A', [-0.1, 0.53, -0.23], [0.46, 0.14, 0.18], [0, 0, 10]]],
  ],
  bun: [
    NAPE,
    [...CAP, ball(0, 0.7, 0.12, 0.32), ['t', 'B', [0, 0.6, 0.12], [0.25, 0.05, 0.25]], ['r', 'A', [0.12, 0.53, -0.23], [0.4, 0.13, 0.18], [0, 0, -12]]],
  ],
  spiky: [
    NAPE,
    [
      ...CAP,
      ...[-0.24, -0.08, 0.08, 0.24].flatMap((x, i): Parts => [
        ['k', 'A', [x, 0.64, -0.16], [0.2, 0.32, 0.2], [-28, 0, -x * 90]],
        ['k', 'A', [x * 1.05, 0.68, 0.04 + (i % 2) * 0.04], [0.22, 0.36, 0.22], [0, 0, -x * 100]],
        ['k', 'A', [x, 0.6, 0.26], [0.2, 0.32, 0.2], [38, 0, -x * 90]],
      ]),
    ],
  ],
  curly: [
    [ball(-0.3, 0.3, 0.16, 0.3), ball(0.3, 0.3, 0.16, 0.3), ball(-0.14, 0.24, 0.27, 0.32), ball(0.14, 0.24, 0.27, 0.32), ball(0, 0.4, 0.28, 0.34)],
    [
      ...[0, 1, 2, 3, 4, 5, 6].map((i) => ball(Math.cos(i * 0.9) * 0.27, 0.54, Math.sin(i * 0.9) * 0.25, 0.32)),
      ball(0, 0.63, 0, 0.42),
      ball(-0.2, 0.55, -0.22, 0.24),
      ball(0.04, 0.58, -0.25, 0.24),
      ball(0.24, 0.54, -0.2, 0.22),
    ],
  ],
  mohawk: [
    [],
    [0, 1, 2, 3, 4, 5].map((i): Parts[number] => ['r', 'A', [0, 0.62 - Math.max(0, i - 3) * 0.11, -0.22 + i * 0.11], [0.12, 0.3, 0.17], [-20 + i * 16, 0, 0]]),
  ],
};
/** These leave the hair as it is. */
const OVER_HAIR = ['none', 'headphones', 'flower', 'crown'];
/** Pressed flat under a hat: it shows on the forehead and at the temples, and nothing comes through the hat. */
const UNDER_HAT: Parts = [
  ['r', 'A', [0, 0.43, 0.06], [0.73, 0.27, 0.58]],
  ['r', 'A', [0, 0.475, -0.24], [0.66, 0.13, 0.18]],
];
/** A small hat sits on the hair, so there is more of it, and one sees all of it through the glass of a helmet. */
const ON_TOP: Parts = [...CAP, ['r', 'A', [0, 0.52, -0.24], [0.64, 0.16, 0.18]]];
const SMALL_HATS = ['party', 'antenna', 'chef', 'bubble'];

const CUFFS: Record<string, string> = { suit: '#fbf7ef', fur: '#d8c7ab', robot: '#6b7688', ranger: '#5a3825', knight: '#8d97a9', space: '#f3f5fa' };
/** What is on the shirt. A is the shirt, B the trousers, c the extra colour. */
const OUTFIT_PARTS: Record<string, (c: string) => Parts> = {
  plain: () => [['t', 'dark', [0, 0.535, 0], [0.3, 0.05, 0.27]]],
  stripes: (c) => [0.17, 0.3, 0.43].map((y): Parts[number] => ['o', c, [0, y, 0], [0.51, 0.06, 0.37]]),
  overalls: () => [
    ['o', 'B', [0, 0.12, 0], [0.515, 0.16, 0.375]],
    ['r', 'B', [0, 0.27, -0.165], [0.32, 0.26, 0.06]],
    ...[-0.13, 0.13].flatMap((x): Parts => [
      ['b', 'B', [x, 0.44, -0.165], [0.07, 0.2, 0.05]],
      ['b', 'B', [x, 0.36, 0.17], [0.07, 0.36, 0.04]],
      ['b', 'B', [x, 0.545, 0], [0.07, 0.04, 0.33]],
      ['s', '#ffd23f', [x, 0.37, -0.2], [0.06, 0.06, 0.03]],
    ]),
  ],
  hoodie: (c) => [
    ['r', 'dark', [0, 0.5, 0.14], [0.46, 0.2, 0.26]],
    ['t', 'dark', [0, 0.53, -0.01], [0.38, 0.09, 0.34]],
    ['r', 'dark', [0, 0.14, -0.17], [0.32, 0.17, 0.07]],
    ['b', c, [-0.06, 0.4, -0.19], [0.025, 0.16, 0.025]],
    ['b', c, [0.06, 0.4, -0.19], [0.025, 0.16, 0.025]],
  ],
  suit: (c) => [
    ['r', '#fbf7ef', [0, 0.38, -0.163], [0.2, 0.34, 0.05]],
    ['r', c, [0, 0.35, -0.19], [0.075, 0.27, 0.035]],
    ['r', c, [0, 0.5, -0.19], [0.1, 0.07, 0.05]],
    ['b', 'dark', [-0.12, 0.4, -0.18], [0.07, 0.3, 0.035], [0, 0, 16]],
    ['b', 'dark', [0.12, 0.4, -0.18], [0.07, 0.3, 0.035], [0, 0, -16]],
    ['s', '#ffd23f', [0, 0.13, -0.19], [0.05, 0.05, 0.03]],
  ],
  badge: (c) => [
    ['t', c, [0, 0.535, 0], [0.31, 0.06, 0.28]],
    ['c', c, [0, 0.31, -0.175], [0.24, 0.03, 0.24], [90, 0, 0]],
    ['c', '#fbf7ef', [0, 0.31, -0.185], [0.16, 0.03, 0.16], [90, 0, 0]],
  ],
  // A fur collar, a belt with a buckle, and a hem.
  fur: (c) => [
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((i): Parts[number] => ['s', '#d8c7ab', [Math.cos(i * 0.785) * 0.2, 0.51, Math.sin(i * 0.785) * 0.14], [0.2, 0.17, 0.19]]),
    ['o', '#5a3825', [0, 0.14, 0], [0.53, 0.08, 0.39]],
    ['c', '#ffd23f', [0, 0.14, -0.2], [0.11, 0.03, 0.11], [90, 0, 0], 'metal'],
    ['o', 'A', [0, 0.02, 0], [0.54, 0.16, 0.4]],
    ['o', '#d8c7ab', [0, -0.06, 0], [0.56, 0.06, 0.42]],
    ['b', c, [0, 0.33, -0.182], [0.05, 0.2, 0.02]],
  ],
  // Plates, a panel with lights, and a dial.
  robot: (c) => [
    ['r', '#c3ccda', [0, 0.32, -0.15], [0.36, 0.3, 0.1], undefined, 'metal'],
    ['r', '#262b38', [-0.05, 0.36, -0.2], [0.2, 0.13, 0.03]],
    ...[-0.11, -0.05, 0.01].map((x, i): Parts[number] => ['s', i === 1 ? '#ffffff' : c, [x, 0.36, -0.218], [0.04, 0.04, 0.02], undefined, 'glow']),
    ['c', c, [0.12, 0.36, -0.2], [0.09, 0.03, 0.09], [90, 0, 0]],
    ['b', '#6b7688', [0, 0.235, -0.205], [0.24, 0.02, 0.02]],
    ['c', '#6b7688', [0, 0.55, 0], [0.26, 0.09, 0.26], undefined, 'metal'],
    ['o', '#6b7688', [0, 0.1, 0], [0.515, 0.06, 0.375], undefined, 'metal'],
    ...[-0.27, 0.27].map((x): Parts[number] => ['s', '#c3ccda', [x, 0.45, 0], [0.2, 0.2, 0.22], undefined, 'metal']),
  ],
  // A strap across the chest, and a short cloak over the shoulders.
  ranger: (c) => [
    ['o', 'dark', [0, 0.48, 0.01], [0.56, 0.16, 0.42]],
    ['r', 'dark', [0, 0.28, 0.17], [0.52, 0.52, 0.09]],
    ['b', '#5a3825', [0, 0.3, -0.182], [0.07, 0.52, 0.025], [0, 0, 38]],
    ['o', '#5a3825', [0, 0.09, 0], [0.515, 0.07, 0.375]],
    ['r', '#8a5a3c', [0.19, 0.08, -0.17], [0.13, 0.13, 0.09]],
    ['c', c, [0, 0.47, -0.21], [0.09, 0.03, 0.09], [90, 0, 0], 'metal'],
  ],
  // Plates over a coat with a stripe in one's own colour.
  knight: (c) => [
    ['r', '#aab3c3', [0, 0.38, -0.13], [0.42, 0.26, 0.15], undefined, 'metal'],
    ['b', c, [0, 0.2, -0.186], [0.17, 0.3, 0.02]],
    ['k', '#ffd23f', [0, 0.4, -0.215], [0.1, 0.12, 0.03], [180, 0, 0], 'metal'],
    ['o', '#5a3825', [0, 0.12, 0], [0.52, 0.06, 0.38]],
    ['o', '#8d97a9', [0, 0.03, 0], [0.54, 0.13, 0.4], undefined, 'metal'],
    ['t', '#8d97a9', [0, 0.54, 0], [0.32, 0.08, 0.3], undefined, 'metal'],
    ...[-0.27, 0.27].map((x): Parts[number] => ['s', '#aab3c3', [x, 0.45, 0], [0.22, 0.21, 0.25], undefined, 'metal']),
  ],
  // A dark suit with a stripe at each side, and the bottle on the back.
  diver: (c) => [
    ['o', '#26303f', [0, 0.44, 0], [0.515, 0.2, 0.375]],
    ['b', '#fbf7ef', [0, 0.27, -0.182], [0.025, 0.42, 0.012]],
    ...[-0.17, 0.17].map((x): Parts[number] => ['r', c, [x, 0.26, -0.165], [0.07, 0.36, 0.04]]),
    ['c', c, [0, 0.29, 0.27], [0.21, 0.4, 0.21], undefined, 'metal'],
    ['s', c, [0, 0.49, 0.27], [0.21, 0.16, 0.21], undefined, 'metal'],
    ['c', '#6b7688', [0, 0.58, 0.27], [0.06, 0.07, 0.06], undefined, 'metal'],
    ['o', '#26303f', [0, 0.2, 0], [0.525, 0.05, 0.385]],
  ],
  space: (c) => [
    ['o', '#f3f5fa', [0, 0.45, 0], [0.55, 0.17, 0.42]],
    ['r', '#f3f5fa', [0, 0.29, -0.18], [0.3, 0.2, 0.1]],
    ['c', c, [-0.07, 0.31, -0.235], [0.07, 0.02, 0.07], [90, 0, 0]],
    ['s', '#5bd1d7', [0.03, 0.32, -0.235], [0.04, 0.04, 0.02], undefined, 'glow'],
    ['s', '#ffd23f', [0.09, 0.32, -0.235], [0.04, 0.04, 0.02], undefined, 'glow'],
    ['o', c, [0, 0.13, 0], [0.525, 0.06, 0.385]],
  ],
  dress: (c) => [
    ['o', 'A', [0, 0.04, 0], [0.6, 0.16, 0.46]],
    ['o', 'A', [0, -0.07, 0], [0.7, 0.13, 0.55]],
    ['o', c, [0, -0.13, 0], [0.71, 0.03, 0.56]],
    ['o', c, [0, 0.13, 0], [0.52, 0.05, 0.38]],
  ],
};

const INK = '#2b2430';
const faces = new Map<string, THREE.Material>();
/** A face, also with closed eyes. "dizzy" and "sad" are only for moments. */
function face(name: string, blink = false, kind: Kind = 'person', light = ''): THREE.Material {
  // The colour is only for a snout.
  const key = name + blink + kind + (kind === 'person' || kind === 'ghost' ? '' : light);
  let m = faces.get(key);
  if (m) return m;
  const [c, g] = canvas(256, 256);
  g.scale(2, 2);
  g.lineCap = g.lineJoin = 'round';
  g.lineWidth = 5.5;
  g.strokeStyle = g.fillStyle = INK;
  const [L, Rt, Y] = [36, 92, 56];
  const disc = (x: number, y: number, rx: number, ry: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, 7);
    g.fill();
    g.fillStyle = INK;
  };
  const arc = (x: number, y: number, r: number, a: number, b: number) => {
    g.beginPath();
    g.arc(x, y, r, a, b);
    g.stroke();
  };
  const line = (...p: number[]) => {
    g.beginPath();
    g.moveTo(p[0]!, p[1]!);
    for (let i = 2; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!);
    g.stroke();
  };
  const eye = (x: number, k = 1) => {
    if (blink) return arc(x, Y - 4, 10, 0.35, Math.PI - 0.35);
    disc(x, Y, 10.5 * k, 14.5 * k, INK);
    disc(x + 3.5, Y - 6 * k, 4.2 * k, 5 * k, '#fff');
    disc(x - 3.5, Y + 6 * k, 2.2 * k, 2.6 * k, '#ffffffb0');
  };
  const eyes = (k = 1) => [L, Rt].forEach((x) => eye(x, k));
  const brows = (y: number, tilt: number) => {
    line(L - 10, y - tilt, L + 9, y + tilt);
    line(Rt - 9, y + tilt, Rt + 10, y - tilt);
  };
  const smile = (r = 11) => arc(64, 74, r, 0.3, Math.PI - 0.3);
  const laugh = () => {
    g.beginPath();
    g.moveTo(47, 76);
    g.quadraticCurveTo(64, 72, 81, 76);
    g.quadraticCurveTo(78, 100, 64, 100);
    g.quadraticCurveTo(50, 100, 47, 76);
    g.fill();
    g.save();
    g.clip();
    disc(64, 99, 11, 8, '#ff7d86');
    g.restore();
  };
  snout(g, kind, light);
  if (name !== 'cool' && name !== 'grumpy') for (const x of [L - 13, Rt + 13]) disc(x, 77, 9, 5.5, '#ff5d6e55');
  if (name === 'happy') {
    for (const x of [L, Rt]) arc(x, Y + 5, 11, Math.PI + 0.15, -0.15);
    laugh();
  } else if (name === 'cool') {
    g.beginPath();
    g.roundRect(18, 40, 38, 27, [5, 5, 14, 14]);
    g.roundRect(72, 40, 38, 27, [5, 5, 14, 14]);
    g.fill();
    line(18, 43, 110, 43);
    g.strokeStyle = '#ffffff90';
    g.lineWidth = 4;
    line(26, 60, 36, 48);
    line(80, 60, 90, 48);
    g.strokeStyle = INK;
    g.lineWidth = 5.5;
    g.beginPath();
    g.moveTo(52, 86);
    g.quadraticCurveTo(68, 92, 78, 81);
    g.stroke();
  } else if (name === 'grumpy') {
    eyes(0.9);
    brows(38, 5);
    arc(64, 95, 11, Math.PI * 1.18, Math.PI * 1.82);
  } else if (name === 'surprised') {
    eyes(1.15);
    brows(31, -2);
    disc(64, 89, 7, 9.5, INK);
    disc(64, 93, 4, 4, '#ff7d86');
  } else if (name === 'sleepy') {
    for (const x of [L, Rt]) arc(x, Y - 2, 10, 0.2, Math.PI - 0.2);
    disc(66, 84, 5, 6, INK);
  } else if (name === 'monocle') {
    eyes(0.9);
    g.lineWidth = 4;
    g.strokeStyle = '#d9a441';
    arc(Rt, Y, 18, 0, 7);
    line(Rt + 15, Y + 10, Rt + 18, 100);
    g.beginPath();
    g.moveTo(64, 80);
    g.bezierCurveTo(56, 74, 46, 78, 40, 90);
    g.bezierCurveTo(50, 94, 60, 90, 64, 85);
    g.bezierCurveTo(68, 90, 78, 94, 88, 90);
    g.bezierCurveTo(82, 78, 72, 74, 64, 80);
    g.fill();
  } else if (name === 'cat') {
    eyes();
    arc(57, 78, 7, 0, Math.PI);
    arc(71, 78, 7, 0, Math.PI);
    g.lineWidth = 3;
    for (const [s, x] of [
      [-1, 22],
      [1, 106],
    ] as const)
      for (const y of [84, 92]) line(x, y, x + s * 17, y - 88 / 22 + (y - 84) * 0.6);
  } else if (name === 'dizzy') {
    for (const x of [L, Rt]) {
      line(x - 9, Y - 9, x + 9, Y + 9);
      line(x - 9, Y + 9, x + 9, Y - 9);
    }
    g.beginPath();
    g.moveTo(46, 86);
    for (const [i, x] of [55, 64, 73, 82].entries()) g.quadraticCurveTo(x - 4.5, i % 2 ? 78 : 94, x, 86);
    g.stroke();
  } else if (name === 'sad') {
    eyes(0.95);
    brows(34, -4);
    arc(64, 97, 11, Math.PI * 1.2, Math.PI * 1.8);
    disc(L - 6, Y + 24, 4.5, 7, '#7cc8ff');
    disc(Rt + 6, Y + 24, 4.5, 7, '#7cc8ff');
  } else {
    eyes();
    smile();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  faces.set(key, m);
  return m;
}
/** What a face does while its owner does something else. */
const MOOD: Record<string, string> = { laugh: 'happy', dance: 'happy', clap: 'happy', wave: 'happy', cry: 'sad', angry: 'grumpy' };

const HEAD: [number, number, number] = [0.68, 0.6, 0.62];
/** The face lies on the round front of the head. */
const FACE = (() => {
  const g = new THREE.PlaneGeometry(0.56, 0.56, 14, 14).rotateY(Math.PI);
  const p = g.getAttribute('position');
  const r = Math.min(...HEAD) * SOFT;
  for (let i = 0; i < p.count; i++) {
    const dx = Math.max(0, Math.abs(p.getX(i)) - (HEAD[0] / 2 - r));
    const dy = Math.max(0, Math.abs(p.getY(i)) - (HEAD[1] / 2 - r));
    p.setZ(i, -(HEAD[2] / 2 - r + Math.sqrt(Math.max(0, r * r - dx * dx - dy * dy))) - 0.006);
  }
  g.computeVertexNormals();
  return g;
})();
const RING = new THREE.TorusGeometry(0.48, 0.035, 6, 32).rotateX(Math.PI / 2);
const SHAPE: Record<string, [number, number]> = { normal: [1, 1], round: [1.24, 0.97], tall: [0.92, 1.09], small: [0.92, 0.86] };

/** Weapons that are held out and point to where one aims. */
export const pointed = (weapon: string) => /(pistol|rifle|gun)$/.test(weapon);
/** An axe is swung with both hands. */
const isAxe = (weapon: string) => weapon.endsWith('axe');
/** A putter hangs from both hands and swings like a pendulum, when its owner stands beside a ball in the pose for that. */
const isPutter = (weapon: string) => weapon.endsWith('putter');
/** 1 on the left of the ball, -1 on the right of it, 0 for every other pose. */
export const putts = (pose: string | undefined) => (pose === 'putt' ? 1 : pose === 'puttleft' ? -1 : 0);
/** Between the shoulders: from there the club goes down to the ball. */
const HANGS = { at: [0, 0.47, -0.08], long: 0.87, lean: 0.8 } as const;
/** How long that takes. It hits after a third. */
const CHOP_SECS = 0.65;
type Three = [number, number, number];
/** A blow for a tree comes from the side, with both hands in front of the belly: far back on the right, flat around the body, and
 *  the edge goes into the wood. There it sticks for a moment. When in the swing; where the right hand is, where the handle
 *  points to and where the edge looks, all as the chest sees it; the chest to the left, and forward. */
const CHOP: { at: number; hand: Three; handle: Three; edge: Three; turn: number; bend: number }[] = [
  { at: 0, hand: [0.24, 0.24, -0.32], handle: [0.3, 0.9, -0.3], edge: [0.2, 0, -1], turn: 0, bend: 0 },
  { at: 0.21, hand: [0.32, 0.4, -0.2], handle: [0.75, 0.6, 0.3], edge: [0.4, 0, -1], turn: -0.85, bend: -0.08 },
  { at: 0.28, hand: [0.24, 0.27, -0.34], handle: [1, 0.05, -0.35], edge: [-0.35, -0.2, -1], turn: -0.2, bend: 0.16 },
  { at: 0.34, hand: [0.02, 0.18, -0.4], handle: [0.42, -0.04, -0.9], edge: [-0.9, -0.15, -0.4], turn: 0.42, bend: 0.3 },
  { at: 0.38, hand: [0.03, 0.19, -0.39], handle: [0.46, -0.02, -0.9], edge: [-0.9, -0.15, -0.4], turn: 0.36, bend: 0.28 },
  { at: 0.56, hand: [0.03, 0.18, -0.4], handle: [0.44, -0.04, -0.9], edge: [-0.9, -0.15, -0.4], turn: 0.38, bend: 0.3 },
  { at: 0.72, hand: [0.2, 0.25, -0.33], handle: [0.6, 0.3, -0.6], edge: [-0.6, 0, -0.8], turn: 0.05, bend: 0.08 },
  { at: 1, hand: [0.24, 0.24, -0.32], handle: [0.3, 0.9, -0.3], edge: [0.2, 0, -1], turn: 0, bend: 0 },
];
/** How an axe is held otherwise, with the edge to the front. */
const CARRIED = { at: new THREE.Vector3(0, 0, 0.12), turn: new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + 0.25, Math.PI / 2 + 0.3, 0)) };
const HIGHER = new THREE.Vector3(0, 0.24, 0);
const GRIP = new THREE.Vector3(0, 0, 0);
const spot = new THREE.Vector3();

const [inHand, turnOnly, spun] = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Quaternion()];
const chopped = { hand: new THREE.Vector3(), turned: new THREE.Quaternion(), turn: 0, bend: 0 };
const [along, edge, flat, other] = [0, 1, 2, 3].map(() => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
const axes = new THREE.Matrix4();
/** The axe and the chest at this time of a blow, 0 to 1. */
function chopAt(u: number) {
  const i = Math.max(
    1,
    CHOP.findIndex((c) => c.at >= u),
  );
  const [a, b] = [CHOP[i - 1]!, CHOP[i]!];
  const w = (u - a.at) / (b.at - a.at);
  // Faster and faster into the wood, and gently everywhere else.
  const ease = i === 2 ? w * w : i === 3 ? w : w * w * (3 - 2 * w);
  const mix = (to: THREE.Vector3, from: Three, on: Three) => to.set(...from).lerp(other.set(...on), ease);
  mix(chopped.hand, a.hand, b.hand);
  mix(along, a.handle, b.handle).normalize();
  // The blade of the model looks to +x, and its handle goes up.
  mix(edge, a.edge, b.edge).addScaledVector(along, -edge.dot(along)).normalize();
  chopped.turned.setFromRotationMatrix(axes.makeBasis(edge, along, flat.crossVectors(edge, along)));
  chopped.turn = a.turn + (b.turn - a.turn) * ease;
  chopped.bend = a.bend + (b.bend - a.bend) * ease;
  return chopped;
}

type BodyMove = (typeof MOVES)[number];

export class Character {
  readonly root = new THREE.Group();
  /** Falls over and lies, apart from where the character is. */
  private body = new THREE.Group();
  private hips = new THREE.Group();
  private torso = new THREE.Group();
  private head = new THREE.Group();
  private arms = [new THREE.Group(), new THREE.Group()] as const;
  private legs = [new THREE.Group(), new THREE.Group()] as const;
  readonly hand = new THREE.Group();
  private ring: THREE.Mesh | null = null;
  private hat: THREE.Object3D | null = null;
  private key = '';
  private weapon: string | null | undefined = undefined;
  private bow: Bow | null = null;
  private phase = Math.random() * 6;
  private lean = 0;
  private fall = 0;
  private squash = 0;
  private wasGround = true;
  private back: THREE.Group | null = null;
  private wag: THREE.Group | null = null;
  private faceMesh: THREE.Mesh | null = null;
  private painted = false;
  private hides = false;
  private faceName = 'smile';
  private faceNow = '';
  /** What it is, and the paler colour of its snout. */
  private kind: Kind = 'person';
  private light = '';
  private life = Math.random() * 100;
  private nextBlink = Math.random() * 4;
  private yaw = 0;
  private turn = 0;
  swing = 0;
  /** 1 when something has just hit it, and the health that it had. */
  private flinch = 0;
  /** White for a blink, and then not again at once: under fire one would be nothing but white. */
  private glare = 0;
  private glared = 0;
  /** A move of the whole body that a game asked for. */
  private move: { what: BodyMove; t: number; secs: number } | null = null;
  private hp: number | null = null;
  private white = false;
  /** The axe in the right hand. */
  private axe: THREE.Group | null = null;
  /** The putter: in the hand, and as a pendulum in both hands. */
  private putter: { held: THREE.Group; hangs: THREE.Group; club: THREE.Group } | null = null;
  step: (() => void) | null = null;

  constructor() {
    this.root.add(this.body);
    this.body.add(this.hips);
    this.hips.add(this.torso);
    this.torso.position.y = 0.42;
    this.head.position.y = 0.55;
    this.torso.add(this.head, ...this.arms);
    this.hips.add(...this.legs);
    this.arms[0].position.set(-0.32, 0.45, 0);
    this.arms[1].position.set(0.32, 0.45, 0);
    this.legs[0].position.set(-0.14, 0.42, 0);
    this.legs[1].position.set(0.14, 0.42, 0);
    this.hand.position.set(0, -0.4, -0.06);
    this.arms[1].add(this.hand);
  }

  private fill(g: THREE.Object3D, b: Built, matte = 'matte') {
    for (const p of b) {
      const m = new THREE.Mesh(p.geometry, material(p.kind === 'matte' ? matte : p.kind, undefined, true));
      m.castShadow = m.userData.shadow = p.kind !== 'glow';
      m.receiveShadow = true;
      // The face is seen through the glass.
      if (p.kind === 'clear') m.renderOrder = 1;
      g.add(m);
    }
  }

  dress(look: Look, paint: Paint | null | undefined, weapon: string | null | undefined, glow: string | null | undefined) {
    const key = JSON.stringify([look, paint, glow]);
    if (weapon !== this.weapon) {
      this.weapon = weapon;
      this.hand.clear();
      this.bow?.root.removeFromParent();
      this.putter?.hangs.removeFromParent();
      this.bow = this.axe = this.putter = null;
      // Only the bow turns them like this.
      for (const arm of this.arms) arm.rotation.y = 0;
      if (weapon === 'bow') this.torso.add((this.bow = new Bow()).root);
      else if (weapon) {
        const g = new THREE.Group();
        this.fill(g, model(weapon));
        const gun = pointed(weapon);
        if (gun) {
          // The barrel looks to where the arm points.
          g.rotation.x = -Math.PI / 2;
          g.position.set(0, 0.02, 0.1);
        } else {
          g.rotation.x = -Math.PI / 2 + 0.25;
          g.position.set(0, 0, 0.12);
          if (isPutter(weapon)) {
            const [hangs, club] = [new THREE.Group(), new THREE.Group()];
            this.fill(club, model(weapon));
            for (const o of club.children) o.position.y = -HANGS.long;
            hangs.add(club);
            hangs.position.set(...HANGS.at);
            hangs.rotation.x = HANGS.lean;
            this.torso.add(hangs);
            this.putter = { held: g, hangs, club };
            // The grip is at the other end.
            for (const o of g.children) {
              o.rotation.z = Math.PI;
              o.position.y = 0.72;
            }
          }
          if (isAxe(weapon)) {
            g.quaternion.copy(CARRIED.turn);
            this.axe = g;
          }
        }
        this.hand.add(g);
      }
    }
    if (key === this.key) return;
    this.key = key;
    this.painted = !!paint;
    this.hides = false;
    const top = paint?.top ?? look.shirt;
    // A ghost has a sheet instead of trousers.
    const low = paint?.legs ?? (look.kind === 'ghost' ? look.skin : look.pants);
    const skin = paint?.head ?? look.skin;
    const hands = paint ? top : look.skin;
    for (const g of [this.head, this.legs[0], this.legs[1]]) g.clear();
    for (const o of [...this.torso.children])
      if (o !== this.head && o !== this.arms[0] && o !== this.arms[1] && o !== this.bow?.root && o !== this.putter?.hangs) this.torso.remove(o);
    for (const a of this.arms) for (const o of [...a.children]) if (o !== this.hand) a.remove(o);
    const [wide, high] = SHAPE[look.shape] ?? SHAPE.normal!;
    // Who is painted wants to look like the wall: nothing that shines, and no second colour.
    const kind = paint ? 'matte' : 'char';
    const extra = paint ? top : look.accent;
    const hair = paint ? skin : look.hairColor;
    this.fill(
      this.torso,
      get(
        'torso' + look.outfit + extra,
        () => [
          ['r', 'A', [0, 0.27, 0], [0.5, 0.58, 0.36]],
          ['o', 'B', [0, 0.03, 0], [0.48, 0.12, 0.35]],
          ['c', paint ? 'A' : skin, [0, 0.55, 0], [0.2, 0.1, 0.2]],
          ...(paint ? [] : OUTFIT_PARTS[look.outfit]!(extra)),
        ],
        top,
        low,
      ),
      kind,
    );
    this.torso.scale.x = wide;
    const cuff = paint ? top : (CUFFS[look.outfit] ?? (['badge', 'stripes'].includes(look.outfit) ? extra : top));
    this.arms.forEach((a, i) =>
      this.fill(
        a,
        get(
          'arm' + i + cuff,
          () => [
            ['r', 'A', [0, -0.12, 0], [0.18, 0.36, 0.18]],
            ['c', cuff, [0, -0.275, 0], [0.165, 0.05, 0.165]],
            ['s', 'B', [0, -0.355, 0], [0.18, 0.19, 0.2]],
            ['s', 'B', [i ? -0.08 : 0.08, -0.33, -0.05], [0.075, 0.11, 0.075]],
          ],
          top,
          hands,
        ),
        kind,
      ),
    );
    this.kind = look.kind;
    this.light = paint ? skin : pale(skin);
    const behind = tail(look);
    if (look.kind === 'ghost')
      this.fill(
        this.torso,
        get('sheet', () => SHEET, skin, skin),
        kind,
      );
    const shoe = paint ? low : look.accent;
    if (look.kind !== 'ghost')
      for (const l of this.legs)
        this.fill(
          l,
          get(
            'leg' + shoe,
            () => [
              ['r', 'A', [0, -0.16, 0], [0.21, 0.4, 0.22]],
              ['r', 'B', [0, -0.35, -0.05], [0.23, 0.17, 0.35]],
              ['r', paint ? 'B' : '#fbf7ef', [0, -0.402, -0.05], [0.236, 0.05, 0.355]],
            ],
            low,
            shoe,
          ),
          kind,
        );
    const nose = NOSE[look.kind];
    this.fill(
      this.head,
      get(
        'head' + look.kind,
        () => [
          ['r', 'A', [0, 0.3, 0], HEAD],
          ...(look.kind === 'person'
            ? ([
                ['s', 'A', [-0.345, 0.27, 0.02], [0.1, 0.17, 0.15]],
                ['s', 'A', [0.345, 0.27, 0.02], [0.1, 0.17, 0.15]],
              ] as Parts)
            : []),
          ...(nose ? ([['s', paint ? 'A' : nose, [0, look.kind === 'person' ? 0.245 : 0.258, -0.315], [0.085, 0.07, 0.07]]] as Parts) : []),
        ],
        skin,
        skin,
      ),
      kind,
    );
    const over = OVER_HAIR.includes(look.hat);
    if (ears(look, over).length)
      this.fill(
        this.head,
        get(
          'ears' + look.kind + (over ? '' : look.hat),
          () => (paint ? ears(look, over).map((p) => [p[0], 'A', ...p.slice(2)] as unknown as Parts[number]) : ears(look, over)),
          skin,
          this.light,
        ),
        kind,
      );
    const f = new THREE.Mesh(FACE, face(look.face, false, this.kind, this.light));
    f.position.y = 0.3;
    this.faceMesh = f;
    this.faceName = look.face;
    this.faceNow = '';
    this.head.add(f);
    const locks = HAIR_PARTS[look.hair];
    if (locks) {
      const how = over ? 'all' : SMALL_HATS.includes(look.hat) ? 'top' : 'under';
      // Shaved sides stay shaved.
      const flat = look.hair === 'mohawk' ? [] : how === 'top' ? ON_TOP : UNDER_HAT;
      const parts = [...locks[0], ...(how === 'all' ? locks[1] : flat)];
      if (parts.length)
        this.fill(
          this.head,
          get('hair' + look.hair + how, () => parts, hair, extra),
          kind,
        );
    }
    this.hat = null;
    const hat = HAT_PARTS[look.hat];
    if (hat) {
      const g = new THREE.Group();
      this.fill(
        g,
        get('hat' + look.hat, () => hat, look.accent, look.shirt),
        kind,
      );
      g.position.y = 0.58;
      g.scale.setScalar(1.18);
      this.head.add(g);
      this.hat = look.hat === 'propeller' ? g : null;
    }
    this.back = null;
    this.wag = null;
    if (behind.length) {
      this.wag = new THREE.Group();
      this.fill(
        this.wag,
        get('tail' + look.kind + !!paint, () => (paint ? behind.map((p) => [p[0], 'A', ...p.slice(2)] as unknown as Parts[number]) : behind), skin, this.light),
        kind,
      );
      this.torso.add(this.wag);
    }
    const back = BACK_PARTS[look.back];
    if (back) {
      const g = new THREE.Group();
      this.fill(
        g,
        get('back' + look.back, () => back, look.accent, look.shirt),
        kind,
      );
      g.position.set(0, 0.32, 0.18);
      this.torso.add(g);
      if (look.back === 'cape' || look.back === 'tail' || look.back === 'wings') this.back = g;
    }
    this.body.scale.set(1, high, 1);
    this.unglow();
    if (glow) {
      this.ring = new THREE.Mesh(RING, new THREE.MeshBasicMaterial({ color: new THREE.Color(glow).multiplyScalar(1.8) }));
      this.ring.position.y = 0.05;
      this.root.add(this.ring);
    }
  }

  act(what: BodyMove, secs?: number) {
    if (what === 'strike') this.swing = 1;
    else this.move = { what, t: 0, secs: secs || { slam: 0.5, spin: 0.5, cast: 0.65, thrust: 0.36 }[what] };
  }

  /** Moves the limbs. v is the speed over the ground, vy up; holding is a thing in the hands. */
  animate(dt: number, a: ActorView, v: number, vy: number, holding: boolean, pitch: number) {
    const f = a.f ?? 1;
    const ground = !!(f & 1);
    const down = !!(f & 6);
    const crouch = !!(f & 8);
    const run = Math.min(1, v / 7);
    const moving = v > 0.4 && ground;
    const before = this.phase;
    this.phase += dt * (moving ? 5 + v * 1.9 : 2);
    if (moving && Math.floor(before / Math.PI) !== Math.floor(this.phase / Math.PI)) this.step?.();
    const s = Math.sin(this.phase);
    // A blow is too fast to be smoothed.
    const k = 1 - Math.exp(-dt * (this.move || (this.swing > 0 && !pointed(this.weapon ?? '')) ? 45 : 14));
    if (ground && !this.wasGround) this.squash = 0.22;
    this.wasGround = ground;
    this.squash *= Math.exp(-dt * 9);
    this.swing = Math.max(0, this.swing - dt * (this.axe ? 1 / CHOP_SECS : 3.6));

    const hp = a.hp ?? null;
    if (hp !== null && this.hp !== null && hp < this.hp - 0.01) {
      this.flinch = 1;
      if (this.glared <= 0) [this.glare, this.glared] = [0.07, 0.4];
    }
    this.hp = hp;
    this.flinch = Math.max(0, this.flinch - dt * 4);
    this.glare -= dt;
    this.glared -= dt;
    const white = this.glare > 0;
    if (white !== this.white) flash(this.body, (this.white = white), this.faceMesh);
    const ouch = down ? 0 : this.flinch ** 2;

    const walk = moving ? 0.35 + run * 0.7 : 0;
    // Left arm, right arm, left leg, right leg: forward is positive; then sideways for the arms.
    let la = -s * walk;
    let ra = s * walk;
    let ll = s * walk * 1.1;
    let rl = -s * walk * 1.1;
    let lo = 0.12 + run * 0.1;
    let ro = 0.12 + run * 0.1;
    let y = moving ? Math.abs(Math.cos(this.phase)) * 0.05 : 0;
    let bend = moving ? run * 0.2 : 0;
    let nod = 0;
    let tilt = 0;
    let spin = 0;
    let tall = 1 + (moving ? 0 : Math.sin(this.phase) * 0.012);
    if (!ground && !down) {
      la = ra = vy > 0 ? 2.4 : 1.7;
      lo = ro = 0.7;
      ll = 0.5;
      rl = -0.35;
    }
    if (crouch) {
      bend += 0.45;
      y -= 0.16;
      ll += 0.5;
      rl -= 0.4;
    }
    if (this.weapon && !this.bow) ra = pointed(this.weapon) ? Math.PI / 2 + pitch : 0.9;
    // Drawn back to throw: the arm behind the head, the other one points the way.
    let wind = 0;
    const side = down ? 0 : putts(a.pose);
    if (a.draw && !this.bow && !this.putter && !down) {
      wind = 0.35 + a.draw * 0.65;
      [ra, ro, la, lo] = [2.6 + wind * 0.9, 0.35, 1.5 * wind, 0];
      bend -= wind * 0.16;
    }
    if (holding) {
      la = ra = 1.75;
      lo = ro = -0.12;
    }
    const e = a.emote;
    const t = this.phase;
    const beat = performance.now() / 1000;
    if (e && !down) {
      const w = Math.sin(beat * 9);
      if (e === 'wave') [ra, ro] = [2.9, 0.35 + w * 0.35];
      else if (e === 'bow') [bend, nod, la, ra] = [1.05, 0.2, 0.2, 1.1];
      else if (e === 'dance') {
        const b = Math.sin(beat * 7);
        [la, ra, lo, ro] = [2.2 + b * 0.7, 2.2 - b * 0.7, 0.5, 0.5];
        tilt = b * 0.18;
        spin = Math.sin(beat * 3.5) * 0.7;
        y += Math.abs(Math.cos(beat * 7)) * 0.12;
        [ll, rl] = [b * 0.3, -b * 0.3];
      } else if (e === 'laugh') [bend, nod, la, ra, y] = [0.2 + w * 0.06, -0.3, 0.9, 0.9, y + Math.abs(w) * 0.03];
      else if (e === 'cry') [bend, nod, la, ra, lo, ro] = [0.3, 0.5, 2.3 + w * 0.1, 2.3 - w * 0.1, -0.25, -0.25];
      else if (e === 'point') [ra, ro] = [1.6, 0];
      else if (e === 'clap') [la, ra, lo, ro] = [1.5, 1.5, -0.1 + w * 0.2, -0.1 + w * 0.2];
      else if (e === 'angry') [la, ra, ll, rl, y] = [0.6 + w * 0.5, 0.6 - w * 0.5, Math.max(0, w) * 0.8, Math.max(0, -w) * 0.8, y + Math.abs(w) * 0.04];
      else if (e === 'sit') [ll, rl, y, la, ra] = [1.5, 1.5, -0.3, 0.5, 0.5];
      else if (e === 'sweep') [la, ra, bend, spin] = [1.1 + Math.sin(beat * 4) * 0.4, 0.8 + Math.sin(beat * 4) * 0.4, 0.3, Math.sin(beat * 4) * 0.3];
      else if (e === 'water') [ra, bend] = [1.3 + Math.sin(beat * 2.5) * 0.15, 0.25];
      else if (e === 'read' || e === 'browse')
        [ra, ro, nod, spin] = [e === 'read' ? 2 : 1.2, -0.1, 0.1 + Math.sin(beat * 1.5) * 0.1, Math.sin(beat * 0.8) * 0.2];
      else if (e === 'hammer') [ra, bend] = [1.4 + Math.sin(beat * 11) * 0.8, 0.45];
      else if (e === 'row')
        [la, ra, bend, ll, rl, y] = [1.5 + Math.sin(beat * 3.5) * 0.3, 1.5 + Math.sin(beat * 3.5) * 0.3, Math.sin(beat * 3.5) * 0.45, 1.3, 1.3, -0.28];
      else if (e === 'bail')
        [la, ra, bend, spin] = [
          1.2 + Math.sin(beat * 5) * 0.7,
          1.2 + Math.sin(beat * 5) * 0.7,
          0.4 - Math.sin(beat * 5) * 0.4,
          Math.max(0, Math.sin(beat * 5)) * 0.6,
        ];
      else if (e === 'pray') [la, ra, lo, ro, nod] = [1.35, 1.35, -0.28, -0.28, 0.35];
    } else if (f & 32) [la, ra, bend] = [1.2 + Math.sin(beat * 10) * 0.3, 1.2 - Math.sin(beat * 10) * 0.3, 0.3];
    let flat = 0;
    if (!down)
      switch (a.pose) {
        case 'crouch':
          [bend, y, ll, rl] = [0.5, -0.2, 0.9, 0.9];
          break;
        case 'tpose':
          [la, ra, lo, ro] = [0, 0, 1.57, 1.57];
          break;
        case 'curl':
          [bend, nod, y, ll, rl, la, ra] = [1.1, 0.6, -0.36, 1.9, 1.9, 1.5, 1.5];
          break;
        case 'flat':
          [la, ra, lo, ro, ll, rl, flat] = [0, 0, 0.05, 0.05, 0, 0, 0.55];
          break;
        case 'lean':
          [tilt, ra, ll] = [0.35, 2.4, 0];
          break;
        case 'star':
          [la, ra, lo, ro, ll, rl] = [0, 0, 2.3, 2.3, 0, 0];
          break;
        case 'statue':
          [ra, ro, la] = [2.8, 0.2, 0.9];
          break;
        case 'sit':
          [ll, rl, y] = [1.5, 1.5, -0.3];
          if (a.ride) [la, ra, lo, ro] = [1.25, 1.25, -0.1, -0.1];
          // In the saddle, with a leg on each side.
          if (a.ride === 'gallop') [ll, rl, y, la, ra, bend] = [0.45, 0.45, 0, 1, 1, 0.14];
          break;
        case 'putt':
        case 'puttleft':
          [bend, nod, la, ra, lo, ro, ll, rl] = [0.36, 0.34, 0.8, 0.8, 0, 0, 0.1, 0.1];
          break;
        case 'hang':
          [la, ra, lo, ro, ll, rl] = [2.75, 2.75, 0.35, 0.35, 0.25 + s * 0.12, -0.1 - s * 0.12];
          break;
      }
    // Behind on the runners, with both hands on the bow.
    if (a.ride === 'sled' && !down && !e && (a.pose ?? 'stand') === 'stand') [la, ra, lo, ro, bend, ll, rl] = [1.15, 1.15, 0, 0, 0.16, 0.05, -0.05];
    const chop = this.swing > 0 && this.axe && !down ? chopAt(1 - this.swing) : null;
    if (chop) {
      spin = chop.turn;
      bend += chop.bend;
      if (!moving) [ll, rl] = [0.28, -0.28];
    } else if (this.swing > 0 && !this.putter) {
      const w = Math.sin(this.swing * Math.PI);
      if (this.weapon && pointed(this.weapon)) ra += w * 0.3;
      else if (!this.bow) {
        // Up behind the shoulder, down with the whole body, and out of it slowly.
        const u = 1 - this.swing;
        const [up, on] = [Math.min(1, u / 0.18), Math.max(0, Math.min(1, (u - 0.18) / 0.2))];
        const rest = 1 - Math.max(0, (u - 0.6) / 0.4);
        ra = 0.6 + (up * 2.5 * (1 - on * on) - on * 0.35) * rest;
        ro = 0.35 * up * (1 - on * 1.6) * rest;
        spin += (-0.5 * up * (1 - on) + 0.75 * on) * rest;
        bend += (-0.12 * up * (1 - on) + 0.34 * on) * rest;
        lo += 0.35 * rest;
        if (!moving) [ll, rl] = [0.4 * on * rest, -0.35 * on * rest];
      }
    }
    let whirl = 0;
    if (this.move && (this.move.t += dt) >= this.move.secs) this.move = null;
    if (this.move && !down) {
      const u = this.move.t / this.move.secs;
      const back = 1 - Math.max(0, (u - 0.7) / 0.3);
      if (this.move.what === 'slam') {
        // Up with everything, and down on the ground.
        const up = Math.sin(Math.min(1, u / 0.42) * Math.PI * 0.62);
        if (u < 0.42) [la, ra, lo, ro, bend, y, ll, rl] = [2.9 * up, 2.9 * up, 0.2, 0.2, -0.3 * up, 0.5 * up, 0.5 * up, 0.9 * up];
        else [la, ra, lo, ro, bend, y, ll, rl] = [0.7 * back, 0.7 * back, 0.1, 0.1, 0.85 * back, -0.2 * back, 0.7 * back, -0.5 * back];
        if (u > 0.42 && u < 0.55) this.squash = 0.2;
      } else if (this.move.what === 'spin') {
        whirl = u * Math.PI * 2 * Math.max(1, Math.round(this.move.secs * 3));
        [la, ra, lo, ro, bend] = [0.2, 0.2, 1.45, 1.45, 0.12];
      } else if (this.move.what === 'cast') {
        if (u < 0.4) [la, ra, lo, ro, bend, nod, y] = [2.7, 2.7, 0.55, 0.55, -0.22, 0.35, 0.05];
        else [la, ra, lo, ro, bend] = [1.6 * back, 1.6 * back, 0.35, 0.35, 0.3 * back];
      } else [ra, ro, la, lo, bend, spin, ll, rl] = [1.65 * back, 0, -0.7 * back, 0.3, 0.42 * back, 0.6 * back, 0.75 * back, -0.7 * back];
    }
    this.body.rotation.y = whirl;
    // Thrown back by a hit, with the arms out.
    bend -= ouch * 0.55;
    nod += ouch * 0.35;
    lo += ouch * 0.8;
    ro += ouch * 0.8;
    // Life: blinking, looking around, leaning into a curve, hips that swing.
    this.life += dt;
    this.nextBlink -= dt;
    if (this.nextBlink < -0.12) this.nextBlink = 1.6 + Math.random() * 3.6;
    const mood = down ? 'dizzy' : (e && MOOD[e]) || this.faceName;
    const now = mood + (this.nextBlink < 0 && !down);
    // Who is painted and holds a pose wants to be a piece of the wall.
    const hides = this.painted && !!a.pose && a.pose !== 'stand' && !down;
    if (hides !== this.hides) {
      this.hides = hides;
      if (this.faceMesh) this.faceMesh.visible = !hides;
      this.root.traverse((o) => {
        if (o instanceof THREE.Mesh) o.castShadow = hides ? false : (o.userData.shadow ?? o.castShadow);
      });
    }
    if (this.faceMesh && now !== this.faceNow) {
      this.faceNow = now;
      this.faceMesh.material = face(mood, this.nextBlink < 0 && !down, this.kind, this.light);
    }
    let dy = this.root.rotation.y - this.yaw;
    this.yaw = this.root.rotation.y;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy)) / Math.max(dt, 0.001);
    this.turn += (Math.max(-1, Math.min(1, dy / 6)) - this.turn) * (1 - Math.exp(-dt * 7));
    let glance = 0;
    let hip = 0;
    if (moving) {
      tilt += this.turn * run * 0.22;
      hip = s * walk * 0.16;
      spin -= s * walk * 0.22;
    } else if (!e && !a.pose && !down && ground) {
      const l = Math.sin(this.life * 0.31) + Math.sin(this.life * 0.73);
      glance = Math.abs(l) > 1 ? Math.sign(l) * 0.45 : 0;
      tilt += Math.sin(this.life * 0.9) * 0.018;
    }
    glance += this.turn * (side ? 0 : 0.35);
    // After the ball, once it is on its way.
    if (side && this.swing > 0) glance = side * 0.8;
    spin -= wind * 0.6;
    glance += wind * 0.6;
    const aim = this.bow && !down ? this.bow.up * (0.3 + this.bow.pull * 0.6) : 0;
    // An archer stands sideways and looks along the arrow.
    spin -= aim;
    glance += aim;
    this.hips.rotation.y += (hip - this.hips.rotation.y) * k;
    this.head.rotation.y += (glance - this.head.rotation.y) * (1 - Math.exp(-dt * 6));
    this.head.rotation.z = -this.lean * 0.5;
    if (this.back) this.back.rotation.x = -0.05 - run * (moving ? 0.55 : 0) - Math.sin(this.life * (3 + v)) * (0.04 + run * 0.08);
    if (this.wag) this.wag.rotation.y = Math.sin(this.life * (e === 'dance' || e === 'laugh' ? 9 : 2 + v)) * (0.1 + run * 0.12);
    const to = (o: THREE.Object3D, x: number, z = 0) => {
      o.rotation.x += (x - o.rotation.x) * k;
      o.rotation.z += (z - o.rotation.z) * k;
    };
    to(this.arms[0], la, -lo);
    to(this.arms[1], ra, ro);
    const apart = a.pose === 'star' ? 0.45 : a.ride === 'gallop' && !down ? 0.62 : side ? 0.2 : 0;
    to(this.legs[0], ll, -apart);
    to(this.legs[1], rl, apart);
    for (const x of this.arms) x.scale.y += (1 - x.scale.y) * k;
    if (this.bow) this.archer(this.bow, a.draw ?? 0, dt, pitch + bend, down);
    this.torso.rotation.x += (-bend - this.torso.rotation.x) * k;
    this.torso.rotation.y += (spin - this.torso.rotation.y) * k;
    if (this.axe) this.chopping(this.axe, chop, k);
    if (this.putter) this.putting(this.putter, side, a.draw ?? 0, dt);
    this.head.rotation.x += (Math.max(-0.6, Math.min(0.6, pitch * 0.6)) + bend * 0.7 - nod - this.head.rotation.x) * k;
    this.lean += (tilt - this.lean) * k;
    this.hips.rotation.z = this.lean;
    this.hips.position.y += (y - this.hips.position.y) * k;
    this.body.scale.z += ((flat ? flat : 1) - this.body.scale.z) * k;
    this.hips.scale.set(1 + this.squash * 0.5, tall - this.squash, 1 + this.squash * 0.5);
    // Lying on the back.
    this.fall += ((down ? 1 : 0) - this.fall) * (1 - Math.exp(-dt * 9));
    this.body.rotation.x = this.fall * 1.45;
    this.body.position.y = this.fall * 0.22;
    if (down) {
      to(this.arms[0], 0.3, -1.2 - Math.sin(t) * 0.1);
      to(this.arms[1], 0.3, 1.2 + Math.sin(t) * 0.1);
    }
    if (this.hat) this.hat.rotation.y += dt * (3 + v * 3);
  }

  /** Both hands are on the handle, and the axe goes where the blow wants it. Without one it hangs in the right hand. */
  private chopping(axe: THREE.Group, chop: ReturnType<typeof chopAt> | null, k: number) {
    this.arms[0].rotation.y = this.arms[1].rotation.y = 0;
    if (!chop) {
      axe.position.lerp(CARRIED.at, k);
      axe.quaternion.slerp(CARRIED.turn, k);
      return;
    }
    // At the beginning and the end the hands come to it, and let go of it.
    const w = Math.min(1, (1 - this.swing) * 8, this.swing * 5);
    reach(this.arms[1], chop.hand, w);
    reach(this.arms[0], spot.copy(HIGHER).applyQuaternion(chop.turned).add(chop.hand), w);
    // From the chest into the hand.
    inHand.identity();
    for (const o of [this.hand, this.arms[1]]) {
      o.updateMatrix();
      inHand.premultiply(o.matrix);
    }
    inHand.invert();
    axe.position.lerpVectors(CARRIED.at, spot.copy(chop.hand).applyMatrix4(inHand), w);
    axe.quaternion.slerpQuaternions(CARRIED.turn, spun.setFromRotationMatrix(turnOnly.extractRotation(inHand)).multiply(chop.turned), w);
  }

  /** Behind the ball, back as far as it is drawn, and through. */
  private putting({ held, hangs, club }: NonNullable<Character['putter']>, side: number, draw: number, dt: number) {
    held.visible = !side;
    hangs.visible = !!side;
    // Not from one side to the other.
    if (!side || club.rotation.z * side < -1) club.rotation.z = 0.2 * side;
    if (!side) {
      for (const arm of this.arms) arm.rotation.y = 0;
      return;
    }
    const hits = this.swing > 0;
    club.rotation.z += ((hits ? -0.85 : 0.2 + draw * 0.95) * side - club.rotation.z) * (1 - Math.exp(-dt * (hits ? 24 : 12)));
    for (const [i, arm] of this.arms.entries()) {
      spot.set(0, (i ? 0.72 : 0.62) - HANGS.long, 0);
      for (const o of [club, hangs]) {
        o.updateMatrix();
        spot.applyMatrix4(o.matrix);
      }
      reach(arm, spot, 1);
    }
  }

  /** The left hand has the bow, the right one the string, whatever the body does. */
  private archer(bow: Bow, draw: number, dt: number, pitch: number, down: boolean) {
    bow.move(down ? 0 : draw, dt);
    const u = down ? 0 : bow.up;
    const g = bow.root;
    const turn = -this.torso.rotation.y;
    // Low at the side, or in front of the face to where one looks.
    const far = 0.52 + bow.pull * 0.14;
    const r = [0.02, 0.48 + Math.sin(pitch) * far, -Math.cos(pitch) * far] as const;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    g.position.set(-0.42, 0.12, -0.16).lerp(spot.set(r[0] * cos + r[2] * sin, r[1], -r[0] * sin + r[2] * cos), u);
    g.rotation.set(pitch * u - 0.5 * (1 - u), turn * u, -0.2 * u + 0.15 * (1 - u), 'YXZ');
    if (down) return;
    reach(this.arms[0], onBow(bow, GRIP, spot), 1);
    if (u > 0.05) reach(this.arms[1], onBow(bow, bow.nock, spot), u);
  }

  private unglow() {
    this.ring?.removeFromParent();
    (this.ring?.material as THREE.Material | undefined)?.dispose();
    this.ring = null;
  }

  dispose() {
    this.unglow();
    this.root.removeFromParent();
  }
}

/** For a thing in the hands: where it is held, and how much smaller it looks. */
export function heldAt(size: [number, number, number]): { y: number; z: number; k: number } {
  const big = Math.max(...size);
  return { y: 0.75, z: -0.42 - Math.min(0.4, size[2] / 2), k: big > 1.2 ? 1.2 / big : 1 };
}
