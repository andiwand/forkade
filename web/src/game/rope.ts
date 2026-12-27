// A soft round tube through some places: a rope, a hose, or a stream of water. The server says only where the places are,
// a few times a second, and the picture goes there smoothly.
import * as THREE from 'three';

/** Edges around it, and pieces between two places. */
const SIDES = 7;
const PIECES = 4;
/** Metres between two rings of the second colour, and between two bulges. */
const RINGS = 1.6;
const BULGE = 1.3;

export interface RopeLook {
  points: readonly (readonly number[])[];
  wide: number;
  flow: number;
  color: string;
  color2: string;
}

export class Rope {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  private room = 0;
  /** Where the places are drawn now, without both ends. */
  private way: THREE.Vector3[] = [];
  private from = new THREE.Vector3();
  private to = new THREE.Vector3();
  private wide = 0;
  private curve = new THREE.CatmullRomCurve3([], false, 'centripetal');
  private colors = [new THREE.Color(), new THREE.Color()] as const;

  constructor(scene: THREE.Scene) {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry());
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  private need(rings: number) {
    if (rings <= this.room) return;
    this.room = Math.ceil(rings * 1.4) + 8;
    const g = this.mesh.geometry;
    g.dispose();
    for (const name of ['position', 'normal', 'color'])
      g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(this.room * SIDES * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const index: number[] = [];
    for (let i = 0; i + 1 < this.room; i++)
      for (let k = 0; k < SIDES; k++) {
        const [a, b] = [i * SIDES + k, i * SIDES + ((k + 1) % SIDES)];
        index.push(a, b, a + SIDES, a + SIDES, b, b + SIDES);
      }
    g.setIndex(index);
  }

  private go = new THREE.Vector3();
  private side = new THREE.Vector3();
  private up = new THREE.Vector3();
  private out = new THREE.Vector3();
  private spot = new THREE.Vector3();
  /** at: the place of the thing. end: that of the thing at its other end, when there is one. */
  update(dt: number, time: number, at: readonly number[], end: readonly number[] | null, look: RopeLook, material: THREE.Material) {
    const { points } = look;
    const inner = end ? points.length : points.length - 1;
    const last = end ?? points.at(-1) ?? at;
    // Places come and go at the beginning when the end hangs on something, and at the end when it is free.
    while (this.way.length > Math.max(0, inner)) end ? this.way.shift() : this.way.pop();
    while (this.way.length < inner) {
      const p = points[end ? inner - this.way.length - 1 : this.way.length]!;
      const v = new THREE.Vector3(p[0], p[1], p[2]);
      end ? this.way.unshift(v) : this.way.push(v);
    }
    const k = 1 - Math.exp(-dt * 16);
    const near = (v: THREE.Vector3, p: readonly number[]) => (v.distanceTo(this.spot.set(p[0]!, p[1]!, p[2]!)) > 5 ? v.copy(this.spot) : v.lerp(this.spot, k));
    this.way.forEach((v, i) => near(v, points[i]!));
    this.from.set(at[0]!, at[1]!, at[2]!);
    if (end) this.to.set(last[0]!, last[1]!, last[2]!);
    else near(this.to, last);
    this.wide += (look.wide - this.wide) * (1 - Math.exp(-dt * 6));
    this.colors[0].set(look.color);
    this.colors[1].set(look.color2);

    this.mesh.material = material;
    const all = [this.from, ...this.way, this.to];
    const way = all.filter((p, i) => !i || p.distanceToSquared(all[i - 1]!) > 1e-4);
    this.mesh.visible = way.length > 1;
    if (way.length < 2) return;
    this.curve.points = way;
    const rings = (way.length - 1) * PIECES + 1;
    this.need(rings);
    const g = this.mesh.geometry;
    const [p, n, c] = ['position', 'normal', 'color'].map((name) => (g.getAttribute(name) as THREE.BufferAttribute).array as Float32Array);
    const { go, side, up, out, spot } = this;
    let far = 0;
    let j = 0;
    this.curve.getPoint(0, spot);
    for (let i = 0; i < rings; i++) {
      const t = i / (rings - 1);
      this.curve.getPoint(t, out);
      far += out.distanceTo(spot);
      spot.copy(out);
      this.curve.getTangent(t, go);
      side.set(go.z, 0, -go.x);
      // Straight up and down any side will do.
      if (side.lengthSq() < 0.001) side.set(1, 0, 0);
      side.normalize();
      up.crossVectors(go, side).normalize();
      const r = (this.wide / 2) * (look.flow ? 1 + 0.16 * Math.sin(((far - time * look.flow) / BULGE) * Math.PI * 2) : 1);
      const tint = this.colors[far % RINGS < 0.16 ? 1 : 0]!;
      for (let k = 0; k < SIDES; k++, j += 3) {
        const a = (k / SIDES) * Math.PI * 2;
        const [x, y] = [Math.cos(a), Math.sin(a)];
        out.set(side.x * x + up.x * y, side.y * x + up.y * y, side.z * x + up.z * y);
        n![j] = out.x;
        n![j + 1] = out.y;
        n![j + 2] = out.z;
        p![j] = spot.x + out.x * r;
        p![j + 1] = spot.y + out.y * r;
        p![j + 2] = spot.z + out.z * r;
        c![j] = tint.r;
        c![j + 1] = tint.g;
        c![j + 2] = tint.b;
      }
    }
    for (const name of ['position', 'normal', 'color']) g.getAttribute(name).needsUpdate = true;
    g.setDrawRange(0, (rings - 1) * SIDES * 6);
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
  }
}
