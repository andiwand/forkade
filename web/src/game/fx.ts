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
  /** A streak: long, and it points to where it flies. */
  streak: boolean;
}
interface Flash {
  o: THREE.Object3D;
  age: number;
  life: number;
  step: (k: number) => void;
}

const AHEAD = new THREE.Vector3(0, 0, 1);
const WHITE = new THREE.Color('#ffffff');
/** For flat light: each corner says how strong it is there. */
const light = (color: string, power = 1.2) =>
  new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).multiplyScalar(power),
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
const faces = (corners: number[], alpha: number[], n: number) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  g.setAttribute(
    'color',
    new THREE.Float32BufferAttribute(
      alpha.flatMap((a) => [1, 1, 1, a]),
      4,
    ),
  );
  g.setIndex(Array.from({ length: n }, (_, i) => [0, 1, 2, 1, 3, 2].map((k) => i * 2 + k)).flat());
  return g;
};
/** A flat ring, or a piece of it, that looks to -z. alpha at its inner edge (0) and the outer one (1); thin: how wide it is along the way. */
function fan(inner: number, outer: number, from: number, to: number, n: number, alpha: (u: number) => number, thin: (u: number) => number = () => 1) {
  const at: number[] = [];
  const a: number[] = [];
  for (let i = 0; i <= n; i++) {
    const w = from + ((to - from) * i) / n;
    const r = outer - (outer - inner) * thin(i / n);
    for (const [x, u] of [
      [r, 0],
      [outer, 1],
    ] as const) {
      at.push(-Math.sin(w) * x, 0, -Math.cos(w) * x);
      a.push(alpha(u));
    }
  }
  return faces(at, a, n);
}
/** A tube around the upright axis that fades to the top. */
function tubeOf(n: number) {
  const at: number[] = [];
  const a: number[] = [];
  for (let i = 0; i <= n; i++) {
    const w = (i / n) * Math.PI * 2;
    at.push(Math.sin(w), 0, Math.cos(w), Math.sin(w), 1, Math.cos(w));
    a.push(0.7, 0);
  }
  return faces(at, a, n);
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
    o: {
      colors: string[];
      speed: number;
      up?: number;
      size: number;
      life: number;
      gravity?: number;
      drag?: number;
      grow?: number;
      spread?: number;
      streak?: boolean;
    },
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
        streak: !!o.streak,
      });
    }
  }

  private flash(o: THREE.Object3D, life: number, step: (k: number) => void) {
    this.scene.add(o);
    step(0);
    this.flashes.push({ o, age: 0, life, step });
    if (this.flashes.length > 160) this.drop(this.flashes.shift()!.o);
  }

  play(name: string, p: Vec3, color?: string, size = 1, to?: Vec3) {
    const c = color ?? '#ffffff';
    if (name === 'explosion') {
      this.burst(1, 26, p, { colors: [color ?? '#ff9b42', '#ffe14d', '#ff5d2c'], speed: 9 * size, up: 2, size: 0.4 * size, life: 0.5, drag: 4 });
      this.burst(1, 12, p, {
        colors: ['#fff3c0', color ?? '#ffb142'],
        speed: 17 * size,
        up: 3,
        size: 0.16 * size,
        life: 0.4,
        drag: 3,
        gravity: 9,
        streak: true,
      });
      this.star(p, 1.9 * size, color ?? '#ffb142', 0.2);
      this.burst(0, 24, p, { colors: ['#4a4550', '#6b6470', '#8a8390'], speed: 5 * size, up: 2, size: 0.55 * size, life: 1.1, drag: 3, grow: 0.5 });
      this.play('ring', p, color ?? '#ffd9a0', size * 3);
    } else if (name === 'sparks') {
      this.burst(1, 12, p, {
        colors: [color ?? '#ffe14d', '#fff3c0'],
        speed: 8 * size,
        up: 1.5,
        size: 0.11 * size,
        life: 0.34,
        gravity: 12,
        drag: 2,
        streak: true,
      });
      this.star(p, 0.75 * size, color ?? '#ffe14d', 0.15);
    } else if (name === 'slash') this.slash(p, size, c, to);
    else if (name === 'pillar') this.pillar(p, size, c);
    else if (name === 'charge') this.charge(p, size, c);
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
      // A wave of light on the ground follows the ring.
      const wave = new THREE.Mesh(
        fan(0.55, 1, 0, Math.PI * 2, 48, (u) => u * 0.55),
        light(c),
      );
      const g = new THREE.Group().add(m, wave);
      g.position.set(p[0], p[1] + 0.08, p[2]);
      this.flash(g, 0.45, (k) => {
        g.scale.setScalar(0.2 + size * (1 - (1 - k) ** 2));
        m.material.opacity = 1 - k;
        wave.material.opacity = (1 - k) ** 1.5;
      });
    } else if (name === 'tracer' && to) {
      this.line(p, to, c, 0.035, 0.12);
      this.star(p, 0.42, c, 0.07);
    } else if (name === 'lightning') {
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

  /** A flash with spikes to all sides. */
  private star(p: Vec3, size: number, color: string, life: number) {
    const spikes = [0, 1, 2].map((i) => {
      const g = new THREE.OctahedronGeometry(1, 0).scale(1, 0.13, 0.13);
      return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(i ? color : '#ffffff').lerp(WHITE, 0.45).multiplyScalar(2.2) }))
        .rotateY(i * 1.05)
        .rotateZ(i * 1.05 + 0.4);
    });
    const g = new THREE.Group().add(...spikes);
    g.position.set(...p);
    g.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    this.flash(g, life, (k) => g.scale.setScalar(Math.max(0.01, size * (k < 0.3 ? 0.4 + k * 2 : 1.4 * (1 - k)))));
  }

  /** The arc that a blade leaves in the air: thin at both ends, white inside. The next one comes from the other side. */
  private side = 1;
  /** Seen from the side an arc stands upright. */
  upright = false;
  private slash(p: Vec3, size: number, color: string, to?: Vec3) {
    const s = (this.side = -this.side);
    const thin = (u: number) => Math.sin(Math.min(1, u * 1.02) * Math.PI) ** 0.7;
    const outer = new THREE.Mesh(
      fan(0.58, 1, -1.25, 1.25, 26, () => 0.9, thin),
      light(color, 1.25),
    );
    const inner = new THREE.Mesh(
      fan(0.84, 0.97, -1.1, 1.15, 26, () => 1, thin),
      light('#ffffff', 1.6),
    );
    inner.position.y = 0.01;
    const turns = new THREE.Group().add(outer, inner);
    const g = new THREE.Group().add(turns);
    g.position.set(...p);
    g.rotation.set(0.12, to ? Math.atan2(p[0] - to[0], p[2] - to[2]) : 0, s * (this.upright ? 1.35 : 0.3), 'YXZ');
    this.flash(g, 0.24, (k) => {
      // Fast at first: the blade is ahead of its light.
      turns.rotation.y = s * (1.5 - 1.7 * (1 - (1 - k) ** 3));
      g.scale.setScalar(size * (0.8 + 0.25 * k));
      outer.material.opacity = (1 - k) ** 0.8;
      inner.material.opacity = Math.max(0, 1 - k * 1.6);
    });
  }

  /** Light that rises around somebody, for what heals and what makes stronger. */
  private pillar(p: Vec3, size: number, color: string) {
    const tube = new THREE.Mesh(tubeOf(24), light(color));
    const foot = new THREE.Mesh(
      fan(0, 1.15, 0, Math.PI * 2, 32, (u) => 0.75 - u * 0.75),
      light(color),
    );
    foot.position.y = 0.06;
    const g = new THREE.Group().add(tube, foot);
    g.position.set(...p);
    this.flash(g, 0.75, (k) => {
      const wide = size * 0.75 * (0.6 + 0.4 * Math.min(1, k * 6)) * (1 - k * 0.35);
      tube.scale.set(wide, size * 2.6 * Math.min(1, k * 4), wide);
      foot.scale.setScalar(size * (0.5 + k * 0.7));
      tube.material.opacity = foot.material.opacity = Math.min(1, (1 - k) * 1.6);
    });
    this.burst(1, 14, p, { colors: [color, '#ffffff'], speed: 0.5 * size, up: 3.4, size: 0.12 * size, life: 0.8, spread: 0.7 * size, streak: true });
  }

  /** Light that gathers in one place, before something big. */
  private charge(p: Vec3, size: number, color: string) {
    const life = 0.45;
    const list = this.bits[1];
    const from = list.length;
    this.burst(1, 16, p, { colors: [color, '#ffffff'], speed: 0, size: 0.13 * size, life, drag: 0, spread: size, streak: true });
    for (const b of list.slice(from))
      b.v
        .set(...p)
        .sub(b.p)
        .divideScalar(b.life);
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), light(color, 1.5));
    ball.position.set(...p);
    this.flash(ball, life, (k) => {
      ball.scale.setScalar(0.02 + size * 0.24 * k * k);
      ball.material.opacity = 0.4 + 0.5 * k;
    });
  }

  /** What something that flies leaves behind on its way from a to b. */
  trail(a: Vec3, b: Vec3, color: string, size: number) {
    const far = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    // They leave room for sparks and explosions.
    if (far > 6 || this.bits[1].length > MAX * 0.6) return;
    for (let i = Math.min(8, Math.ceil(far / 0.16)); i > 0; i--) {
      const k = Math.random();
      const at: Vec3 = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
      this.burst(1, 1, at, { colors: i % 3 ? [color] : ['#ffffff'], speed: 0.35, size, life: 0.36, drag: 2, spread: size * 0.3 });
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
  private dir = new THREE.Vector3();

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
        const v = b.streak ? b.v.length() : 0;
        if (v > 0.2) {
          this.q.setFromUnitVectors(AHEAD, this.dir.copy(b.v).divideScalar(v));
          this.s.set(s * 0.55, s * 0.55, s * (1 + Math.min(5, v * 0.45)));
        } else {
          this.q.setFromEuler(this.e.set(b.spin + b.age * 4, b.spin * 2, b.age * 3));
          this.s.setScalar(s);
        }
        mesh.setMatrixAt(n, this.m.compose(b.p, this.q, this.s));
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
    o.traverse((m) => {
      if (!(m instanceof THREE.Mesh)) return;
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    });
  }
}
