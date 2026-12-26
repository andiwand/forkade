// A bow that bends: limbs, string and arrow follow how far it is drawn, and tremble after the shot. The middle of
// the grip is at 0, the arrow points to -z.
import * as THREE from 'three';
import type { Look } from '../../../shared/look.ts';
import { DEFAULT_LOOK } from '../../../shared/look.ts';

const paint = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.75 });
const WOOD = paint('#9a5b34');
const PALE = paint('#e9c48f');
const GRIP = paint('#e8604c');
const SHAFT = paint('#ead2a4');
const TIP = paint('#4b5160');
const FEATHER = paint('#ffd23f');
const STRING = new THREE.MeshBasicMaterial({ color: '#fff6e6' });
const rod = new THREE.CylinderGeometry(1, 1, 1, 10);
const ball = new THREE.SphereGeometry(1, 14, 10);
const cone = new THREE.ConeGeometry(1, 1, 10);
const box = new THREE.BoxGeometry(1, 1, 1);
const limb = (from: number, to: number) => new THREE.CylinderGeometry(to, from, 1, 10).scale(1, 1, 0.62);
const INNER = limb(0.034, 0.028);
const OUTER = limb(0.028, 0.015);
const DOWN = new THREE.Vector3(0, -1, 0);
const UP = new THREE.Vector3(0, 1, 0);
const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

const mesh = (g: THREE.BufferGeometry, m: THREE.Material, size?: [number, number, number], at?: [number, number, number]) => {
  const o = new THREE.Mesh(g, m);
  if (size) o.scale.set(...size);
  if (at) o.position.set(...at);
  o.castShadow = true;
  return o;
};
/** Lays something of length 1 along y from one point to another. */
const span = (o: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, thick?: number) => {
  c.subVectors(to, from);
  const l = c.length() || 0.001;
  o.position.copy(from).addScaledVector(c, 0.5);
  o.quaternion.setFromUnitVectors(UP, c.divideScalar(l));
  if (thick) o.scale.set(thick, l, thick);
  else o.scale.y = l;
};

const HALF = 0.31;
/** How far the hand pulls. */
const PULL = 0.4;

export class Bow {
  readonly root = new THREE.Group();
  /** Where the string is held. */
  readonly nock = new THREE.Vector3();
  /** 0 hangs in one hand, 1 is up and in both. */
  up = 0;
  /** How far it is drawn in the picture. */
  pull = 0;
  /** Seconds since the last shot. */
  since = 9;
  private limbs = [1, -1].map((k) => ({ k, inner: mesh(INNER, WOOD), outer: mesh(OUTER, PALE), string: mesh(rod, STRING) }));
  private arrow = new THREE.Group();

  constructor() {
    this.root.add(mesh(rod, GRIP, [0.032, 0.2, 0.038]), this.arrow);
    for (const l of this.limbs) this.root.add(l.inner, l.outer, l.string);
    const shaft = mesh(rod, SHAFT, [0.0085, 0.82, 0.0085], [0, 0, -0.41]);
    const tip = mesh(cone, TIP, [0.022, 0.07, 0.022], [0, 0, -0.85]);
    shaft.rotation.x = tip.rotation.x = -Math.PI / 2;
    this.arrow.add(shaft, tip);
    for (let i = 0; i < 3; i++) {
      const f = mesh(box, FEATHER, [0.004, 0.045, 0.13], [0, 0, -0.1]);
      f.rotation.z = (i * Math.PI * 2) / 3;
      f.translateY(0.026);
      this.arrow.add(f);
    }
    this.move(0, 0);
  }

  /** want: how far it is drawn, 0 to 1. */
  move(want: number, dt: number) {
    if (this.pull > 0.15 && want === 0 && this.since > 0.3) this.since = 0;
    this.since += dt;
    // The string snaps back at once, but the hand draws smoothly.
    this.pull += (want - this.pull) * (1 - Math.exp(-dt * (want < this.pull ? 60 : 16)));
    if (want > 0 || this.since < 0.8) this.up += (1 - this.up) * (1 - Math.exp(-dt * 13));
    else this.up *= Math.exp(-dt * 4);
    const hum = this.since < 0.6 ? Math.sin(this.since * 95) * Math.exp(-this.since * 9) : 0;
    const d = this.pull + hum * 0.16;
    for (const l of this.limbs) {
      const bend = 0.3 + d * 0.3;
      const far = bend + 0.12 + d * 0.34;
      a.set(0, l.k * 0.08, 0);
      b.set(0, a.y + l.k * Math.cos(bend) * HALF, Math.sin(bend) * HALF);
      span(l.inner, a, b);
      a.copy(b);
      b.set(0, a.y + l.k * Math.cos(far) * HALF, a.z + Math.sin(far) * HALF);
      span(l.outer, a, b);
      this.nock.set(0, 0, 0.2 + this.pull * PULL + hum * 0.05);
      span(l.string, b, this.nock, 0.0035);
    }
    // The next arrow comes when the string is still.
    this.arrow.visible = this.since > 0.55;
    this.arrow.position.set(0.022, 0, this.nock.z);
  }
}

/** Bow and both arms, as one sees them with one's own eyes. */
export class Archer {
  readonly root = new THREE.Group();
  readonly bow = new Bow();
  private arms = [0, 1].map(() => ({
    sleeve: mesh(rod, paint('#ffffff')),
    wrist: mesh(rod, paint('#ffffff')),
    hand: mesh(ball, paint('#ffffff'), [0.052, 0.06, 0.056]),
  }));
  private sway = new THREE.Vector2();
  private was = new THREE.Vector2();
  private time = 0;

  constructor(look: Look = DEFAULT_LOOK) {
    this.root.add(this.bow.root);
    for (const x of this.arms) {
      this.root.add(x.sleeve, x.wrist, x.hand);
      (x.sleeve.material as THREE.MeshStandardMaterial).color.set(look.shirt);
      (x.wrist.material as THREE.MeshStandardMaterial).color.set(look.skin);
      (x.hand.material as THREE.MeshStandardMaterial).color.set(look.skin);
    }
    this.root.traverse((o) => (o.castShadow = false));
  }

  /** yaw and pitch are where one looks, v is how fast one walks. */
  move(want: number, dt: number, yaw: number, pitch: number, v: number) {
    const { bow } = this;
    bow.move(want, dt);
    this.time += dt;
    // It is heavy: it comes a bit after the eyes.
    const dy = Math.atan2(Math.sin(yaw - this.was.x), Math.cos(yaw - this.was.x));
    const dp = pitch - this.was.y;
    this.was.set(yaw, pitch);
    this.sway.x = THREE.MathUtils.clamp(this.sway.x + dy * 0.5, -0.16, 0.16) * Math.exp(-dt * 9);
    this.sway.y = THREE.MathUtils.clamp(this.sway.y + dp * 0.5, -0.16, 0.16) * Math.exp(-dt * 9);
    const t = this.time;
    const u = bow.up;
    const walk = Math.min(1, v / 5) * (1 - u * 0.6);
    const kick = bow.since < 0.5 ? Math.exp(-bow.since * 11) : 0;
    const shiver = bow.pull > 0.95 ? Math.sin(t * 43) * 0.0012 : 0;
    const lerp = THREE.MathUtils.lerp;
    const g = bow.root;
    g.position.set(
      lerp(-0.2, 0.1, u) + this.sway.x * 0.35 + Math.sin(t * 5.5) * 0.012 * walk + shiver,
      lerp(-0.36, -0.17, u) - this.sway.y * 0.35 + Math.abs(Math.cos(t * 5.5)) * 0.016 * walk + Math.sin(t * 1.7) * 0.004,
      lerp(-0.62, -0.96, u) - kick * 0.05,
    );
    g.rotation.set(lerp(0.32, 0.0, u) - this.sway.y * 0.5 - kick * 0.16, lerp(-0.4, 0.02, u) + this.sway.x * 0.6, lerp(-1.05, -0.36, u) - kick * 0.1);
    g.updateMatrix();
    const [left, right] = this.arms;
    // The left hand holds the grip, the right one the string. After the shot it stays open behind for a moment.
    a.set(0, -0.01, 0.012).applyMatrix4(g.matrix);
    left!.hand.position.copy(a);
    this.arm(left!, a, b.set(-0.5, -0.5, 0.1));
    a.copy(bow.nock);
    if (bow.since < 0.5) a.add(b.set(0.12, -0.05, PULL * 0.85).multiplyScalar(1 - bow.since * 1.7));
    a.x += 0.02;
    a.applyMatrix4(g.matrix);
    // At rest the hand is ready, but not on the string.
    a.lerp(b.set(0.26, -0.42, -0.5), (1 - u) * 0.85);
    right!.hand.position.copy(a);
    this.arm(right!, a, b.set(0.52, -0.42, 0.22));
  }

  private arm(x: { sleeve: THREE.Mesh; wrist: THREE.Mesh }, hand: THREE.Vector3, elbow: THREE.Vector3) {
    const h = hand.clone();
    const e = elbow.clone();
    const cuff = h.clone().lerp(e, 0.28);
    span(x.wrist, h, cuff, 0.034);
    span(x.sleeve, cuff, e, 0.058);
  }

  dispose() {
    for (const x of this.arms) for (const o of [x.sleeve, x.wrist, x.hand]) (o.material as THREE.Material).dispose();
  }
}

const [q, m] = [new THREE.Quaternion(), new THREE.Matrix4()];
/** Lets an arm of a character, which hangs down from its shoulder, reach for a point beside it. */
export const reach = (arm: THREE.Object3D, to: THREE.Vector3, k: number) => {
  a.subVectors(to, arm.position);
  const l = a.length() || 0.001;
  q.setFromUnitVectors(DOWN, a.divideScalar(l));
  arm.quaternion.slerp(q, k);
  arm.scale.y = 1 + (THREE.MathUtils.clamp(l / 0.38, 0.8, 1.35) - 1) * k;
};
/** From the bow to what it is fixed to. */
export const onBow = (bow: Bow, p: THREE.Vector3, out: THREE.Vector3) =>
  out.copy(p).applyMatrix4(m.compose(bow.root.position, bow.root.quaternion, bow.root.scale));
