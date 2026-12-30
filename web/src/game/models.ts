// Builds the models in shared/models.ts out of their parts, which are in shapes.ts. All parts of a model
// become one mesh with the colours in its corners, so a model costs one or two draw calls.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BEASTS, standing } from './beast.ts';
import { CRITTERS, resting } from './critter.ts';
import { DINOS, posed } from './dino.ts';
import { spread } from './dragon.ts';
import { breaker, plank, railing, sail, strake } from './loft.ts';
import { MODELS, type ModelDef } from '../../../shared/models.ts';
import type { OwnModel } from '../../../shared/protocol.ts';
import { SHAPES, type Part, type Shape } from './shapes.ts';
import { Shelf } from './shelf.ts';

/** Models that the script of the running game has made. */
let own: Record<string, OwnModel> = {};
const OWN_SHAPE = { box: 'b', cyl: 'c', slant: 'u', sphere: 's', cone: 'k', ring: 't', rock: 'i' } as const;
export function ownModels(list: Record<string, OwnModel>) {
  own = list;
}
/** Not what every object has: a script may call its model "constructor". */
const mine = <T>(list: Record<string, T>, name: string): T | undefined => (Object.hasOwn(list, name) ? list[name] : undefined);
export const modelDef = (name: string): ModelDef | null => {
  const o = mine(own, name);
  return mine(MODELS, name) ?? (o ? { size: o.size, group: 'own', ...(o.solid ? { solid: o.solid } : {}) } : null);
};
/** The colours of beasts, and the third one: the blanket, the collar or the harness. */
export const COATS: Record<string, [string, string, string?]> = {
  horse: ['#a9673c', '#f3e2c0'],
  dog: ['#c98a4b', '#fff3e0', '#e4572e'],
  husky: ['#5f6b7d', '#f6f4ee', '#e4572e'],
  cat: ['#e8893c', '#fff3e0', '#3f8cff'],
  sheep: ['#f7f2e8', '#4a3f4a'],
  sled: ['#a9673c', '#e4572e'],
  squirrel: ['#b5602f', '#fbe9cf'],
  bird: ['#6b5848', '#e8763a'],
  dragon: ['#58b368', '#ffe7a8'],
  trex: ['#7cc46a', '#fff0c2'],
  triceratops: ['#5fb3e8', '#ffe3b0'],
  longneck: ['#b18cf0', '#ffe6f2'],
  stegosaurus: ['#f29a4a', '#ffe48a'],
};
const own1 = (p: OwnModel['parts'][number]): Part => [OWN_SHAPE[p.shape], p.color ?? 'A', p.at, p.size, p.turn, p.mat];
const shapeOf = (name: string): [Part[], string, string] => {
  if (name === 'dragon') return [spread(), ...(COATS.dragon as [string, string])];
  if (DINOS.has(name)) return [posed(name), ...(COATS[name] as [string, string])];
  if (BEASTS.has(name) || CRITTERS.has(name)) return [(CRITTERS.has(name) ? resting : standing)(name), COATS[name]![0], COATS[name]![1]];
  const o = mine(own, name);
  return mine(SHAPES, name) ?? (o ? [o.parts.map(own1), '#cccccc', '#ffd23f'] : SHAPES.crate!);
};

const color = new THREE.Color();
/** How round a round box is: this part of its shortest side. */
export const SOFT = 0.42;
const euler = new THREE.Euler();
const matrix = new THREE.Matrix4();
const quat = new THREE.Quaternion();

function basic(shape: Shape, size: [number, number, number]): THREE.BufferGeometry {
  const [w, h, d] = size;
  let g: THREE.BufferGeometry;
  if (shape === 'w') return strake(w, h, d);
  if (shape === 'e') return railing(w);
  if (shape === 'd') return plank(w, h);
  if (shape === 'v') return sail(w, h);
  if (shape === 'q') return breaker(!!w);
  if (shape === 'b') {
    const r = Math.min(0.06, Math.min(w, h, d) * 0.22);
    g = Math.min(w, h, d) < 0.06 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 1, r);
    return g.index ? g.toNonIndexed() : g;
  }
  if (shape === 'r') {
    g = new RoundedBoxGeometry(w, h, d, 4, Math.min(w, h, d) * SOFT);
    return g.index ? g.toNonIndexed() : g;
  }
  if (shape === 'o') {
    const r = Math.min(w, d) * SOFT;
    const [x, z] = [w / 2 - r, d / 2 - r];
    const s = new THREE.Shape()
      .absarc(x, z, r, 0, Math.PI / 2)
      .absarc(-x, z, r, Math.PI / 2, Math.PI)
      .absarc(-x, -z, r, Math.PI, Math.PI * 1.5)
      .absarc(x, -z, r, Math.PI * 1.5, Math.PI * 2);
    g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, -h / 2).rotateX(Math.PI / 2);
    return g.index ? g.toNonIndexed() : g;
  }
  if (shape === 'u') {
    // As high as it is at -z, and nothing is left of it at +z.
    g = new THREE.CylinderGeometry(0.5, 0.5, 1, 16).toNonIndexed().scale(w, h, d);
    const [p, n] = [g.getAttribute('position'), g.getAttribute('normal')];
    const long = Math.hypot(h, d);
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) < 0) continue;
      p.setY(i, -h * (p.getZ(i) / d));
      if (n.getY(i) > 0.5) n.setXYZ(i, 0, d / long, h / long);
    }
    return g;
  }
  if (shape === 'c') g = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
  else if (shape === 's') g = new THREE.SphereGeometry(0.5, 16, 11);
  else if (shape === 'i') g = new THREE.IcosahedronGeometry(0.5, 1);
  else if (shape === 'k') g = new THREE.ConeGeometry(0.5, 1, 9);
  else if (shape === 't') {
    // Flat on the ground; the height is the thickness of the ring.
    const t = h / 2;
    g = new THREE.TorusGeometry(Math.max(0.01, w / 2 - t), t, 7, 22).rotateX(Math.PI / 2);
    if (Math.abs(d - w) > 0.01) g.scale(1, 1, d / w);
    return g.toNonIndexed();
  } else g = new THREE.BoxGeometry(1, 1, 1);
  if (g.index) g = g.toNonIndexed();
  if (shape === 'i') {
    // Stones and leaves: moved corners and hard edges.
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const k = 1 + 0.16 * Math.sin(x * 17 + y * 11) * Math.cos(z * 13 + y * 7);
      p.setXYZ(i, x * k, y * k, z * k);
    }
    g.computeVertexNormals();
  }
  g.scale(w, h, d);
  return g;
}

function paint(g: THREE.BufferGeometry, hex: string) {
  color.set(hex);
  const n = g.getAttribute('position').count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    a[i * 3] = color.r;
    a[i * 3 + 1] = color.g;
    a[i * 3 + 2] = color.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
}

const shade = (hex: string, k: number) => '#' + color.set(hex).multiplyScalar(k).getHexString();

export type Built = { kind: string; geometry: THREE.BufferGeometry }[];

/** Parts with a colour, a place and a material, as one geometry for each material. */
export function build(parts: Part[], a: string, b: string, third = b): Built {
  const by = new Map<string, THREE.BufferGeometry[]>();
  for (const [shape, c, at, size, turn, mat] of parts) {
    const made = typeof shape === 'function' ? shape() : basic(shape, size);
    const g = made.index ? made.toNonIndexed() : made;
    paint(g, c === 'A' ? a : c === 'B' ? b : c === 'C' ? third : c === 'dark' ? shade(a, 0.62) : c);
    g.deleteAttribute('uv');
    quat.setFromEuler(euler.set(((turn?.[0] ?? 0) * Math.PI) / 180, ((turn?.[1] ?? 0) * Math.PI) / 180, ((turn?.[2] ?? 0) * Math.PI) / 180));
    g.applyMatrix4(matrix.compose(new THREE.Vector3(...at), quat, new THREE.Vector3(1, 1, 1)));
    const kind = mat ?? 'matte';
    by.set(kind, [...(by.get(kind) ?? []), g]);
  }
  return [...by].map(([kind, list]) => {
    const geometry = mergeGeometries(list)!;
    list.forEach((g) => g.dispose());
    return { kind, geometry };
  });
}

const shelf = new Shelf(400);

const colours = (def: [Part[], string, string], a = def[1], b = def[2]): [string, string] => [a, b === 'A' ? a : b === 'dark' ? shade(a, 0.62) : b];

/** A model in its colours, at its normal size. Shared: don't change or dispose it. */
export function model(name: string, a?: string, b?: string): Built {
  const def = shapeOf(name);
  const [ca, cb] = colours(def, a, b);
  return shelf.get(name + ca + cb, () => build(def[0], ca, cb, COATS[name]?.[2]));
}

/** A piece of a model that moves by itself, around the place `at`. Without a kind it is all the rest. side: -1 is left. */
export interface Limb {
  kind: NonNullable<OwnModel['parts'][number]['limb']> | null;
  side: number;
  at: [number, number, number];
  built: Built;
}
/** The pieces of a model of a script that has limbs, or null. Shared, like the ones of model(). */
export function limbsOf(name: string, a?: string, b?: string): Limb[] | null {
  const parts = Object.hasOwn(MODELS, name) ? undefined : mine(own, name)?.parts;
  if (!parts?.some((p) => p.limb)) return null;
  const [ca, cb] = colours(shapeOf(name), a, b);
  const groups = new Map<string, OwnModel['parts']>();
  for (const p of parts) {
    const key = p.limb ? p.limb + (['leg', 'arm', 'wing'].includes(p.limb) ? (p.at[0] < 0 ? -1 : 1) : 0) : '';
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  return [...groups].map(([key, list]) => {
    const kind = list[0]!.limb ?? null;
    const at: Limb['at'] = kind ? joint(kind, list) : [0, 0, 0];
    const moved = list.map((p) => own1({ ...p, at: [p.at[0] - at[0], p.at[1] - at[1], p.at[2] - at[2]] }));
    return { kind, side: key.endsWith('-1') ? -1 : key.endsWith('1') ? 1 : 0, at, built: shelf.get([name, ca, cb, key].join(), () => build(moved, ca, cb)) };
  });
}
/** Where a limb hangs: a leg at its top, eyes in their middle, and the others at the end of the first part that is nearer to the body. */
function joint(kind: string, list: OwnModel['parts']): Limb['at'] {
  const { at, size, turn = [0, 0, 0] } = list[0]!;
  if (kind === 'eye') return [0, list.reduce((n, p) => n + p.at[1], 0) / list.length, at[2]];
  if (kind === 'foot') return [0, 0, 0];
  const long = size.indexOf(Math.max(...size));
  const end = new THREE.Vector3().setComponent(kind === 'leg' ? 1 : long, size[kind === 'leg' ? 1 : long]! / 2);
  end.applyEuler(euler.set(...(turn.map((x) => (x * Math.PI) / 180) as [number, number, number])));
  const ends = [1, -1].map((k): Limb['at'] => [at[0] + end.x * k, at[1] + end.y * k, at[2] + end.z * k]);
  const far = (p: Limb['at']) => (kind === 'leg' ? -p[1] : Math.hypot(p[0], p[2]) - p[1] * 0.01);
  return far(ends[0]!) <= far(ends[1]!) ? ends[0]! : ends[1]!;
}

/** Gives back the memory of models that a scene doesn't need any more. */
export function forgetModels() {
  shelf.clear();
  own = {};
}

/** A box whose texture has the same scale at every size. */
export function box(size: [number, number, number], hex: string, bevel: boolean): THREE.BufferGeometry {
  const [w, h, d] = size;
  const r = Math.min(0.05, Math.min(w, h, d) * 0.2);
  let g: THREE.BufferGeometry = bevel && r > 0.012 ? new RoundedBoxGeometry(w, h, d, 1, r) : new THREE.BoxGeometry(w, h, d);
  if (g.index) g = g.toNonIndexed();
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const nx = Math.abs(n.getX(i));
    const ny = Math.abs(n.getY(i));
    const nz = Math.abs(n.getZ(i));
    const x = p.getX(i) + w / 2;
    const y = p.getY(i) + h / 2;
    const z = p.getZ(i) + d / 2;
    uv[i * 2] = ny > nx && ny > nz ? x : nx > nz ? z : x;
    uv[i * 2 + 1] = ny > nx && ny > nz ? z : y;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.translate(0, h / 2, 0);
  paint(g, hex);
  return g;
}

export function round(shape: 'cyl' | 'sphere' | 'cone' | 'ring', size: [number, number, number], hex: string): THREE.BufferGeometry {
  const [w, h, d] = size;
  let g: THREE.BufferGeometry =
    shape === 'cyl'
      ? new THREE.CylinderGeometry(0.5, 0.5, 1, w > 12 ? 72 : w > 3 ? 48 : 24)
      : shape === 'sphere'
        ? new THREE.SphereGeometry(0.5, 24, 16)
        : shape === 'cone'
          ? new THREE.ConeGeometry(0.5, 1, 20)
          : new THREE.TorusGeometry(0.5, Math.min(0.03, 0.14 / w), 6, 56).rotateX(Math.PI / 2);
  if (shape === 'ring') g.scale(w, Math.max(1, h * 6), d);
  else g.scale(w, h, d);
  if (shape !== 'ring') g.translate(0, h / 2, 0);
  if (shape === 'cyl') {
    const p = g.getAttribute('position');
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) + w / 2, p.getZ(i) + d / 2);
  }
  g = g.index ? g.toNonIndexed() : g;
  paint(g, hex);
  return g;
}

export const normalSize = (name: string): [number, number, number] => modelDef(name)?.size ?? [1, 1, 1];
