// A world without colour that gets it back in soft patches (game.grey), and the flowers that grow there. A small picture
// says how much colour each cell of the ground has, and the materials look into it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GreyView } from '../../../shared/protocol.ts';
import { GREY, greyed } from './materials.ts';

/** How many flowers there are for each square metre, and how many at most. */
const DENSE = 0.42;
const MOST = 3200;

/** A few triangles in one colour. petal: 1 takes the colour of the flower. */
function leaf(g: THREE.BufferGeometry, color: string, petal: number): THREE.BufferGeometry {
  const flat = g.index ? g.toNonIndexed() : g;
  const n = flat.getAttribute('position').count;
  const c = new THREE.Color(color);
  flat.deleteAttribute('uv');
  // The light falls on all of it as on the ground, so that a meadow looks soft.
  flat.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => [0, 1, 0]).flat()), 3));
  flat.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat()), 3));
  flat.setAttribute('petal', new THREE.BufferAttribute(new Float32Array(n).fill(petal), 1));
  return flat;
}
function flower(): THREE.BufferGeometry {
  const parts = [leaf(new THREE.ConeGeometry(0.022, 0.4, 3, 1, true).translate(0, 0.2, 0), '#63a353', 0)];
  for (let i = 0; i < 5; i++) {
    const petal = new THREE.CircleGeometry(0.095, 6).scale(0.8, 1.15, 1).translate(0, 0.12, 0).rotateX(-1.2);
    parts.push(leaf(petal.rotateY((i * Math.PI * 2) / 5).translate(0, 0.38, 0), '#ffffff', 1));
  }
  parts.push(leaf(new THREE.OctahedronGeometry(0.065).scale(1, 0.7, 1).translate(0, 0.415, 0), '#ffd766', 0));
  for (const k of [-1, 1])
    parts.push(
      leaf(
        new THREE.CircleGeometry(0.09, 5)
          .scale(0.5, 1.2, 1)
          .rotateX(-1)
          .translate(0, 0.1, -0.09)
          .rotateY(k * 1.4),
        '#6fb35c',
        0,
      ),
    );
  return mergeGeometries(parts)!;
}
function grass(): THREE.BufferGeometry {
  const blades = Array.from({ length: 6 }, (_, i) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.035, 0, 0, 0.035, 0, 0, 0.02, 0.26 + (i % 3) * 0.05, 0.1]), 3));
    return leaf(g.translate(0, 0, 0.04).rotateY(i * 1.05), i % 2 ? '#7cc065' : '#93d078', 0);
  });
  return mergeGeometries(blades)!;
}

/** Each plant looks for itself how much colour there is under it, and pops up when that is enough. */
function plants(): THREE.Material {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, envMapIntensity: 0.35, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, GREY);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float petal; uniform sampler2D greyMap; uniform vec4 greyBox;')
      .replace('#include <color_vertex>', 'vColor = vec4(mix(color, instanceColor.rgb, petal), 1.);')
      .replace(
        '#include <begin_vertex>',
        `vec2 root = instanceMatrix[3].xz;
        float late = fract(sin(dot(root, vec2(12.9, 78.2))) * 437.5);
        float pop = smoothstep(.42 + late * .2, .72 + late * .28, texture2D(greyMap, (root - greyBox.xy) * greyBox.zw).r);
        vec3 transformed = position * pop * (1. + .7 * sin(pop * 3.1416));`,
      );
  };
  return m;
}

export class Grey {
  private scene: THREE.Scene;
  private view: Omit<GreyView, 'cells'> | null = null;
  /** What each cell shall have, and what it has now, 0 to 1. */
  private want = new Float32Array(0);
  private now = new Float32Array(0);
  private pixels = new Uint8Array(0);
  private sum = 0;
  private busy = false;
  private meadow = new THREE.Group();
  /** The share of everything that has its colour; it follows slowly. 1 without a grey world. */
  share = 1;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  set(g: GreyView | number[] | null) {
    if (Array.isArray(g)) {
      for (let i = 0; i < g.length; i += 2) {
        const v = g[i + 1]! / 9;
        this.sum += v - this.want[g[i]!]!;
        this.want[g[i]!] = v;
      }
      this.busy = true;
      return;
    }
    const n = g ? g.nx * g.nz : 0;
    const want = Float32Array.from({ length: n }, (_, i) => Number(g!.cells[i] ?? 0) / 9);
    // Much of the same world has changed at once: the flowers stay.
    if (g && this.view && JSON.stringify({ ...g, cells: '' }) === JSON.stringify({ ...this.view, cells: '' })) {
      this.want = want;
      this.sum = want.reduce((a, b) => a + b, 0);
      this.busy = true;
      return;
    }
    this.clear();
    if (!g) return;
    this.view = g;
    this.want = want;
    this.now = this.want.slice();
    this.sum = this.want.reduce((a, b) => a + b, 0);
    this.share = this.sum / n;
    this.pixels = new Uint8Array(n * 2);
    const map = new THREE.DataTexture(this.pixels, g.nx, g.nz, THREE.RGFormat);
    map.minFilter = map.magFilter = THREE.LinearFilter;
    map.unpackAlignment = 1;
    GREY.greyMap.value = map;
    const [w, d] = [g.nx * g.cell, g.nz * g.cell];
    GREY.greyBox.value.set(g.at[0] - w / 2, g.at[2] - d / 2, 1 / w, 1 / d);
    this.busy = true;
    greyed(true);
    if (g.flowers.length) this.plant(g, w, d);
  }

  private plant(g: GreyView, w: number, d: number) {
    const n = Math.min(MOST, Math.round(w * d * DENSE));
    const mat = plants();
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const color = new THREE.Color();
    // In pieces, so that what is behind the camera costs nothing.
    const [cols, rows] = [4, 3];
    const shapes = [flower(), grass()];
    const spots: [number, number, number][][] = Array.from({ length: cols * rows }, () => []);
    for (let i = 0; i < n; i++) {
      const [u, v] = [Math.random(), Math.random()];
      const [x, z] = [g.at[0] + (u - 0.5) * w, g.at[2] + (v - 0.5) * d];
      // Flowers of a kind stand together.
      const kind = Math.sin(x * 0.21 + 1) + Math.sin(z * 0.27 + x * 0.09) + Math.random() * 1.1 + 2;
      if (g.bare.every((b) => Math.hypot(x - b[0], z - b[1]) > b[2])) spots[Math.floor(v * rows) * cols + Math.floor(u * cols)]!.push([x, z, kind]);
    }
    for (const list of spots)
      shapes.forEach((shape, k) => {
        const some = list.filter((_, i) => i % 2 === k);
        if (!some.length) return;
        const mesh = new THREE.InstancedMesh(shape, mat, some.length);
        some.forEach(([x, z, kind], i) => {
          const s = 0.8 + Math.random() * 0.6;
          mesh.setMatrixAt(i, m.compose(this.spot.set(x, 0, z), q.setFromAxisAngle(up, Math.random() * 6.3), this.size.setScalar(s)));
          mesh.setColorAt(i, color.set(g.flowers[Math.floor((kind / 5.2) * g.flowers.length) % g.flowers.length]!));
        });
        mesh.receiveShadow = true;
        mesh.computeBoundingSphere();
        this.meadow.add(mesh);
      });
    this.scene.add(this.meadow);
  }
  private spot = new THREE.Vector3();
  private size = new THREE.Vector3();

  update(dt: number) {
    if (!this.view) return;
    this.share += (this.sum / this.want.length - this.share) * (1 - Math.exp(-dt * 0.8));
    // The land around, which nobody can reach, waits for a good part of it.
    GREY.greyRest.value = this.share * this.share;
    if (!this.busy) return;
    this.busy = false;
    const k = 1 - Math.exp(-dt * 3.4);
    for (let i = 0; i < this.want.length; i++) {
      const gap = this.want[i]! - this.now[i]!;
      if (Math.abs(gap) > 0.004) {
        this.now[i]! += gap * k;
        this.busy = true;
      } else this.now[i] = this.want[i]!;
      this.pixels[i * 2] = this.now[i]! * 255;
      this.pixels[i * 2 + 1] = Math.max(0, Math.min(1, gap * 1.6)) * 255;
    }
    GREY.greyMap.value!.needsUpdate = true;
  }

  clear() {
    if (!this.view) return;
    this.view = null;
    this.share = 1;
    greyed(false);
    GREY.greyMap.value?.dispose();
    GREY.greyMap.value = null;
    this.meadow.removeFromParent();
    for (const o of this.meadow.children as THREE.InstancedMesh[]) {
      o.dispose();
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
    this.meadow.clear();
  }
}
