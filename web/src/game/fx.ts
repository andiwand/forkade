// Short effects: bits that fly, rings, flashes and lines. All bits are two instanced meshes.
import * as THREE from 'three';
import type { Vec3 } from '../../../shared/physics.ts';

const MAX = 500;
interface Bit {
  p: THREE.Vector3;
  v: THREE.Vector3;
  c: THREE.Color;
  size: number;
  grow: number;
  gravity: number;
  drag: number;
  age: number;
  life: number;
  spin: number;
}
interface Flash {
  o: THREE.Object3D;
  age: number;
  life: number;
  step: (k: number) => void;
}

export class Fx {
  private solid: THREE.InstancedMesh;
  private glow: THREE.InstancedMesh;
  private bits: [Bit[], Bit[]] = [[], []];
  private flashes: Flash[] = [];
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    const g = new THREE.IcosahedronGeometry(0.5, 0);
    this.solid = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 0.9 }), MAX);
    this.glow = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial(), MAX);
    for (const m of [this.solid, this.glow]) {
      m.frustumCulled = false;
      m.setColorAt(0, new THREE.Color());
      m.count = 0;
      scene.add(m);
    }
  }

  private burst(
    glow: 0 | 1,
    n: number,
    p: Vec3,
    o: { colors: string[]; speed: number; up?: number; size: number; life: number; gravity?: number; drag?: number; grow?: number; spread?: number },
  ) {
    const list = this.bits[glow];
    for (let i = 0; i < n && list.length < MAX; i++) {
      const a = Math.random() * 6.283;
      const y = Math.random() * 2 - 1;
      const f = Math.sqrt(1 - y * y);
      const s = o.speed * (0.35 + Math.random() * 0.65);
      const r = o.spread ?? 0.1;
      const c = new THREE.Color(o.colors[i % o.colors.length]);
      if (glow) c.multiplyScalar(2);
      list.push({
        p: new THREE.Vector3(p[0] + Math.cos(a) * f * r, p[1] + y * r, p[2] + Math.sin(a) * f * r),
        v: new THREE.Vector3(Math.cos(a) * f * s, y * s + (o.up ?? 0), Math.sin(a) * f * s),
        c,
        size: o.size * (0.6 + Math.random() * 0.8),
        grow: o.grow ?? -1,
        gravity: o.gravity ?? 0,
        drag: o.drag ?? 1,
        age: 0,
        life: o.life * (0.6 + Math.random() * 0.6),
        spin: Math.random() * 10,
      });
    }
  }

  private flash(o: THREE.Mesh, life: number, step: (k: number) => void) {
    this.scene.add(o);
    step(0);
    this.flashes.push({ o, age: 0, life, step });
    if (this.flashes.length > 160) this.drop(this.flashes.shift()!.o);
  }

  play(name: string, p: Vec3, color?: string, size = 1, to?: Vec3) {
    const c = color ?? '#ffffff';
    if (name === 'explosion') {
      this.burst(1, 26, p, { colors: [color ?? '#ff9b42', '#ffe14d', '#ff5d2c'], speed: 9 * size, up: 2, size: 0.4 * size, life: 0.5, drag: 4 });
      this.burst(0, 24, p, { colors: ['#4a4550', '#6b6470', '#8a8390'], speed: 5 * size, up: 2, size: 0.55 * size, life: 1.1, drag: 3, grow: 0.5 });
      this.play('ring', p, color ?? '#ffd9a0', size * 3);
    } else if (name === 'sparks')
      this.burst(1, 14, p, { colors: [color ?? '#ffe14d', '#fff3c0'], speed: 6 * size, up: 1.5, size: 0.09 * size, life: 0.4, gravity: 14 });
    else if (name === 'smoke')
      this.burst(0, 14, p, {
        colors: [color ?? '#b9b4bd', '#d5d1d9'],
        speed: 1.3 * size,
        up: 1.2,
        size: 0.45 * size,
        life: 1.1,
        drag: 1.5,
        grow: 0.8,
        spread: 0.3 * size,
      });
    else if (name === 'dust')
      this.burst(0, 8, p, { colors: [color ?? '#cbb99a'], speed: 1.8 * size, up: 0.6, size: 0.2 * size, life: 0.5, drag: 3, spread: 0.25 });
    else if (name === 'splash')
      this.burst(0, 24, p, {
        colors: [color ?? '#9fdcf5', '#e6f7ff'],
        speed: 3.5 * size,
        up: 5 * Math.sqrt(size),
        size: 0.2 * size,
        life: 0.9,
        gravity: 14,
        spread: 0.3 * size,
      });
    else if (name === 'paint') this.burst(0, 18, p, { colors: [c], speed: 4 * size, up: 1.5, size: 0.2 * size, life: 0.7, gravity: 12 });
    else if (name === 'confetti')
      this.burst(0, 60, p, {
        colors: ['#ff5d5d', '#ffd23f', '#3f8cff', '#63c74d', '#e05cc8', '#7a5cff'],
        speed: 5 * size,
        up: 6,
        size: 0.13,
        life: 2,
        gravity: 6,
        drag: 1.5,
      });
    else if (name === 'hearts')
      this.burst(0, 10, p, { colors: [color ?? '#ff4d6d', '#ff8fab'], speed: 1.4 * size, up: 2.4, size: 0.2 * size, life: 1.1, drag: 1.5, spread: 0.3 });
    else if (name === 'ring') {
      const m = new THREE.Mesh(
        new THREE.TorusGeometry(1, 0.05, 6, 48).rotateX(Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.6), transparent: true }),
      );
      m.position.set(p[0], p[1] + 0.08, p[2]);
      this.flash(m, 0.45, (k) => {
        m.scale.setScalar(0.2 + size * (1 - (1 - k) ** 2));
        m.material.opacity = 1 - k;
      });
    } else if (name === 'tracer' && to) this.line(p, to, c, 0.035, 0.12);
    else if (name === 'lightning') {
      let a: Vec3 = to ?? [p[0] + 3, p[1] + 26, p[2] - 2];
      for (let i = 1; i <= 7; i++) {
        const k = i / 7;
        const s = to ?? [p[0] + 3, p[1] + 26, p[2] - 2];
        const j = i === 7 ? 0 : 1.6;
        const b: Vec3 = [
          s[0]! + (p[0] - s[0]!) * k + (Math.random() - 0.5) * j,
          s[1]! + (p[1] - s[1]!) * k,
          s[2]! + (p[2] - s[2]!) * k + (Math.random() - 0.5) * j,
        ];
        this.line(a, b, color ?? '#dff3ff', 0.16, 0.35);
        a = b;
      }
      this.play('sparks', p, color ?? '#dff3ff', 2);
    }
  }

  private line(a: Vec3, b: Vec3, color: string, w: number, life: number) {
    const from = new THREE.Vector3(...a);
    const at = new THREE.Vector3(...b);
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(w, w, from.distanceTo(at)),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.5), transparent: true }),
    );
    m.position.copy(from).lerp(at, 0.5);
    m.lookAt(at);
    this.flash(m, life, (k) => (m.material.opacity = 1 - k));
  }

  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private s = new THREE.Vector3();

  update(dt: number) {
    for (const g of [0, 1] as const) {
      const mesh = g ? this.glow : this.solid;
      const list = this.bits[g];
      let n = 0;
      for (let i = 0; i < list.length; i++) {
        const b = list[i]!;
        b.age += dt;
        if (b.age >= b.life) continue;
        const d = Math.exp(-b.drag * dt);
        b.v.multiplyScalar(d);
        b.v.y -= b.gravity * dt;
        b.p.addScaledVector(b.v, dt);
        const k = b.age / b.life;
        const s = b.size * (b.grow > 0 ? (1 + k * b.grow) * Math.min(1, (1 - k) * 2.5) : 1 - k * k);
        this.q.setFromEuler(this.e.set(b.spin + b.age * 4, b.spin * 2, b.age * 3));
        mesh.setMatrixAt(n, this.m.compose(b.p, this.q, this.s.setScalar(s)));
        mesh.setColorAt(n, b.c);
        list[n++] = b;
      }
      list.length = n;
      mesh.count = n;
      mesh.visible = n > 0;
      if (!n) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
    this.flashes = this.flashes.filter((f) => {
      f.age += dt;
      if (f.age < f.life) {
        f.step(f.age / f.life);
        return true;
      }
      this.drop(f.o);
      return false;
    });
  }

  clear() {
    for (const f of this.flashes) this.drop(f.o);
    this.flashes = [];
    this.bits = [[], []];
  }
  private drop(o: THREE.Object3D) {
    o.removeFromParent();
    const m = o as THREE.Mesh;
    m.geometry.dispose();
    (m.material as THREE.Material).dispose();
  }
}
