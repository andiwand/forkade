// A long paper streamer that something pulls behind itself. It lies in the air where that thing has been, waves a
// little, and what is cut off flutters down. The server says only how long it is.
import * as THREE from 'three';

/** Metres between two places of the way, and between two edges of the paper. */
const STEP = 0.6;
/** The colours change after so many metres. */
const STRIPE = 2.4;
/** How long a piece falls, in seconds, and how fast a longer one grows, in metres a second. */
const FALL = 2.6;
const GROW = 16;
/** It gets narrow so near to the eye, and has its whole width there, in metres. */
const NEAR = [2.5, 7] as const;

let paper: THREE.MeshStandardMaterial | null = null;
const material = () =>
  (paper ??= new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.75, emissive: '#ffffff', emissiveIntensity: 0.06 }));

/** One strip of paper through some places. */
class Strip {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private room = 0;
  constructor() {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), material());
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
  }
  private need(n: number) {
    if (n <= this.room) return;
    this.room = Math.ceil(n * 1.5) + 8;
    const g = this.mesh.geometry;
    g.dispose();
    for (const name of ['position', 'normal', 'color'])
      g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(this.room * 6), 3).setUsage(THREE.DynamicDrawUsage));
    const index: number[] = [];
    for (let i = 0; i + 1 < this.room; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    g.setIndex(index);
  }

  private go = new THREE.Vector3();
  private side = new THREE.Vector3();
  private wide = new THREE.Vector3();
  private at = new THREE.Vector3();
  /** from: how far from the beginning of the whole streamer the first place is. loose: 0 to 1, how far it has fallen. */
  draw(way: THREE.Vector3[], from: number, width: number, colors: [THREE.Color, THREE.Color], time: number, eye: THREE.Vector3, loose = 0) {
    const n = way.length;
    this.mesh.visible = n > 1;
    if (n < 2) return;
    this.need(n);
    const g = this.mesh.geometry;
    const [p, q, c] = ['position', 'normal', 'color'].map((k) => g.getAttribute(k) as THREE.BufferAttribute) as [
      THREE.BufferAttribute,
      THREE.BufferAttribute,
      THREE.BufferAttribute,
    ];
    const { go, side, wide, at } = this;
    let far = from;
    for (let i = 0; i < n; i++) {
      if (i) far += way[i]!.distanceTo(way[i - 1]!);
      go.subVectors(way[Math.max(0, i - 1)]!, way[Math.min(n - 1, i + 1)]!).normalize();
      // Straight up and down there is no side, so any will do.
      side.set(go.z, 0, -go.x);
      if (side.lengthSq() < 0.01) side.set(1, 0, 0);
      side.normalize();
      wide.crossVectors(go, side).normalize();
      // Held tight at the front, and free at the end.
      const free = Math.min(1, far / 5);
      const twist = Math.sin(far * 0.42 - time * 3.1) * 0.75 * free + loose * Math.sin(far * 1.3 + time * 5) * 1.6;
      const [cos, sin] = [Math.cos(twist), Math.sin(twist)];
      at.copy(way[i]!);
      at.addScaledVector(wide, Math.sin(far * 0.75 - time * 6.5) * 0.24 * free);
      at.addScaledVector(side, Math.sin(far * 0.5 - time * 4.3 + 1) * 0.3 * free);
      const near = THREE.MathUtils.smoothstep(at.distanceTo(eye), ...NEAR);
      const half = (width / 2) * near * (1 - loose ** 4);
      const [wx, wy, wz] = [wide.x * cos + side.x * sin, wide.y * cos + side.y * sin, wide.z * cos + side.z * sin];
      p.setXYZ(i * 2, at.x + wx * half, at.y + wy * half, at.z + wz * half);
      p.setXYZ(i * 2 + 1, at.x - wx * half, at.y - wy * half, at.z - wz * half);
      const [nx, ny, nz] = [side.x * cos - wide.x * sin, side.y * cos - wide.y * sin, side.z * cos - wide.z * sin];
      const tint = colors[Math.floor(far / STRIPE) % 2]!;
      for (const k of [0, 1]) {
        q.setXYZ(i * 2 + k, nx, ny, nz);
        c.setXYZ(i * 2 + k, tint.r, tint.g, tint.b);
      }
    }
    for (const a of [p, q, c]) a.needsUpdate = true;
    g.setDrawRange(0, (n - 1) * 6);
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
  }
}

export class Ribbon {
  private scene: THREE.Scene;
  private strip = new Strip();
  /** Where it has been, the newest place first, a step from each other. */
  private way: THREE.Vector3[] = [];
  private long = 0;
  private pieces: { strip: Strip; way: THREE.Vector3[]; from: number; age: number }[] = [];
  private head = new THREE.Vector3();
  private colors: [THREE.Color, THREE.Color] = [new THREE.Color(), new THREE.Color()];

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    scene.add(this.strip.mesh);
  }

  /** The places from one distance to another, both ends included. */
  private part(from: number, to: number): THREE.Vector3[] {
    const out: THREE.Vector3[] = [];
    let far = 0;
    let last = this.head;
    if (from <= 0) out.push(last);
    for (const p of this.way) {
      const d = p.distanceTo(last);
      if (d < 1e-4) continue;
      if (from > far && from <= far + d) out.push(last.clone().lerp(p, (from - far) / d));
      if (to <= far + d) {
        if (to > from) out.push(last.clone().lerp(p, (to - far) / d));
        break;
      }
      if (far + d > from) out.push(p);
      far += d;
      last = p;
    }
    return out;
  }

  update(
    dt: number,
    time: number,
    at: readonly number[],
    o: { long: number; wide: number; color: string; color2: string; shown: boolean },
    eye: THREE.Vector3,
  ) {
    const jump = Math.hypot(at[0]! - this.head.x, at[1]! - this.head.y, at[2]! - this.head.z) > 0.4 + dt * 70;
    this.head.set(at[0]!, at[1]!, at[2]!);
    // It was put somewhere else, or is not there: then it begins anew.
    if (jump || !o.shown) {
      this.way = [];
      this.long = 0;
    }
    if (!this.way.length || this.way[0]!.distanceTo(this.head) > STEP) this.way.unshift(this.head.clone());
    this.way.length = Math.min(this.way.length, Math.ceil(125 / STEP));
    this.colors[0].set(o.color);
    this.colors[1].set(o.color2);
    if (this.long > o.long + 0.5) {
      const strip = new Strip();
      this.scene.add(strip.mesh);
      this.pieces.push({ strip, way: this.part(o.long, this.long).map((p) => p.clone()), from: o.long, age: 0 });
      this.long = o.long;
    }
    this.long = Math.min(o.long, this.long + dt * GROW);
    this.strip.draw(o.shown ? this.part(0, this.long) : [], 0, o.wide, this.colors, time, eye);
    for (const f of this.pieces) {
      f.age += dt;
      f.way.forEach((p, i) => {
        p.y -= dt * Math.min(3.4, f.age * 5) * (0.75 + 0.25 * Math.sin(i * 0.9 + f.from));
        p.x += Math.sin(time * 3 + i * 0.45) * dt * 0.9;
        p.z += Math.cos(time * 2.6 + i * 0.4) * dt * 0.9;
      });
      f.strip.draw(f.way, f.from, o.wide, this.colors, time, eye, Math.min(1, f.age / FALL));
    }
    for (const f of this.pieces) if (f.age >= FALL) f.strip.dispose();
    this.pieces = this.pieces.filter((f) => f.age < FALL);
  }

  dispose() {
    this.strip.dispose();
    for (const f of this.pieces) f.strip.dispose();
  }
}
