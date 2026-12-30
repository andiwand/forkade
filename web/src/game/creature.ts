// Moves a model of a game that has limbs: it walks, hops, flies or crawls when it goes somewhere, breathes
// and blinks when it stands, and shows what it is about to do. The script marks the limbs, and says no more
// than what happens: thing.act('wind'), 'strike', 'hurt', 'fall', 'cheer'.
import * as THREE from 'three';
import type { Act } from '../../../shared/protocol.ts';
import { flash, material } from './materials.ts';
import type { Limb } from './models.ts';

/** Seconds that each of them takes when the game doesn't say. */
const SECS: Record<Act, number> = { wind: 0.5, strike: 0.4, hurt: 0.26, fall: 0.7, cheer: 1.2 };
/** How long after winding up it still waits for the blow. */
const HELD = 0.5;
const FLASH = 0.07;
const ease = (u: number) => u * u * (3 - 2 * u);
const between = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

export class Creature {
  readonly root = new THREE.Group();
  /** A big one is heard and felt. */
  onStep: (() => void) | null = null;
  /** Everything but the legs: it bends over them. */
  private trunk = new THREE.Group();
  private limbs: { kind: Limb['kind']; side: number; at: THREE.Vector3; g: THREE.Group }[] = [];
  readonly meshes: THREE.Mesh[] = [];
  private high: number;
  /** How fast the wings beat: big ones slower. */
  private beat = 40;
  /** How it gets along. */
  private gait: 'walk' | 'hop' | 'fly' | 'crawl';
  private life = Math.random() * 30;
  private blink = Math.random() * 4;
  private phase = Math.random() * 6;
  private age: number;
  private acts: { what: Act; t: number; secs: number } | null = null;
  private hurt = 1;
  private white = false;
  /** Bent to the back, raised arms, pushed forward, height: they follow what they should be. */
  private pose = { bend: 0, arms: 0, push: 0, tall: 1 };

  /** fresh: it has just come into the world, and grows out of the ground. */
  constructor(limbs: Limb[], high: number, mat: string | undefined, fresh: boolean) {
    this.high = high;
    this.age = fresh ? 0 : 1;
    const has = (k: Limb['kind']) => limbs.some((l) => l.kind === k);
    this.gait = has('foot') ? 'crawl' : has('wing') ? 'fly' : has('leg') ? 'walk' : has('tail') ? 'fly' : 'hop';
    this.root.add(this.trunk);
    for (const l of limbs) {
      const g = new THREE.Group();
      g.position.set(...l.at);
      for (const p of l.built) {
        const m = new THREE.Mesh(p.geometry, material(mat === 'ghost' ? 'ghost' : p.kind));
        m.castShadow = l.kind !== 'eye' && !['glow', 'glass'].includes(p.kind);
        m.receiveShadow = p.kind !== 'glow';
        g.add(m);
        this.meshes.push(m);
        if (l.kind === 'wing') {
          p.geometry.computeBoundingBox();
          const { min, max } = p.geometry.boundingBox!;
          this.beat = between(16 / (max.x - min.x), 8, 40);
        }
      }
      (l.kind === 'leg' ? this.root : this.trunk).add(g);
      if (l.kind) this.limbs.push({ kind: l.kind, side: l.side, at: g.position.clone(), g });
    }
  }

  /** The same one in another colour: it does what it was doing. */
  goOn(o: Creature) {
    for (const k of ['life', 'blink', 'phase', 'age', 'acts', 'hurt', 'pose'] as const) Object.assign(this, { [k]: o[k] });
  }

  act(what: Act, secs?: number) {
    // Nothing gets up again after it has fallen, and a blow doesn't keep it from striking.
    if (this.acts?.what === 'fall') return;
    if (what === 'hurt') this.hurt = 0;
    else this.acts = { what, t: 0, secs: secs || SECS[what] };
  }

  /** speed over the ground and up in metres a second, for a thing that is `scale` times its normal size. */
  move(dt: number, speed: number, up: number, turn: number, scale: number) {
    const h = this.high;
    const pace = speed / (h * scale);
    const go = Math.min(1, pace / 1.2);
    this.life += dt;
    this.age = Math.min(1, this.age + dt * 4);
    const before = this.phase;
    if (go > 0.05) this.phase += dt * Math.min(20, 4 + pace * 3.4);
    const s = Math.sin(this.phase);
    const c = Math.abs(Math.cos(this.phase));
    if (this.gait === 'walk' && go > 0.3 && Math.floor(before / Math.PI) !== Math.floor(this.phase / Math.PI)) this.onStep?.();

    let y = 0;
    let bend = -0.13 * go;
    let roll = between(turn * 0.05, -0.25, 0.25);
    let long = 1;
    // It breathes, faster after it has run.
    let tall = 1 + Math.sin(this.life * 2.6) * 0.022 * (1 - go);
    let swing = 0;
    // How far the feet are off the ground as well.
    let jump = 0;
    if (this.gait === 'walk') {
      y = c * 0.05 * h * go;
      roll += s * 0.09 * go;
      swing = s * 0.6 * go;
    } else if (this.gait === 'hop') {
      // Flat on the ground, long in the air.
      const air = Math.abs(s);
      y = air * 0.2 * h * go;
      tall += (air - 0.55) * 0.3 * go;
      bend = -Math.cos(this.phase) * Math.sign(s) * 0.14 * go;
      swing = (air - 0.5) * 1.2 * go;
    } else if (this.gait === 'fly') {
      y = Math.sin(this.life * 3.1) * 0.06 * h;
      bend = -0.24 * go + between(up * 0.08, -0.3, 0.3);
      swing = 0.2 + Math.sin(this.life * 3) * 0.15;
    } else {
      long = 1 + s * 0.1 * go;
      tall -= s * 0.05 * go;
      bend = 0;
    }

    const p = this.pose;
    const want = { bend: 0, arms: 0, push: 0, tall: 1 };
    let quick = 18;
    let lies = 0;
    let size = ease(this.age);
    const a = this.acts;
    if (a) {
      a.t += dt;
      const u = Math.min(1, a.t / a.secs);
      if (a.what === 'wind') {
        // Back, small, and the arms up: one sees what comes.
        const w = ease(u);
        [want.bend, want.arms, want.push, want.tall] = [0.3 * w, 2.3 * w, 0.1 * w, 1 - 0.12 * w];
        roll += Math.sin(this.life * 48) * 0.025 * w;
        if (a.t > a.secs + HELD) this.acts = null;
      } else if (a.what === 'strike') {
        quick = 38;
        if (u < 0.35) [want.bend, want.arms, want.push, want.tall] = [-0.5, 0.5, -0.3, 1.1];
        if (u === 1) this.acts = null;
      } else if (a.what === 'cheer') {
        const j = Math.abs(Math.sin(a.t * 9));
        jump = j * 0.22 * h;
        y += jump;
        [want.arms, want.tall] = [2.6, 0.94 + j * 0.12];
        if (u === 1) this.acts = null;
      } else {
        // On its back, with one small bounce, and then it is gone.
        const f = Math.min(1, a.t / Math.min(0.34, a.secs * 0.55));
        lies = f < 0.8 ? (f / 0.8) ** 2 : 1 - Math.sin(((f - 0.8) / 0.2) * Math.PI) * 0.1;
        want.arms = 2.7;
        size *= 1 - ease(between((u - 0.7) / 0.3, 0, 1));
        y = 0;
      }
    }
    const k = 1 - Math.exp(-dt * quick);
    for (const n of ['bend', 'arms', 'push', 'tall'] as const) p[n] += (want[n] - p[n]) * k;

    this.hurt = Math.min(1, this.hurt + dt / SECS.hurt);
    const ouch = (1 - this.hurt) ** 2;
    const white = this.hurt * SECS.hurt < FLASH;
    if (white !== this.white) flash(this.root, (this.white = white));
    tall *= p.tall * (1 - 0.2 * ouch);
    const wide = 1 + (1 - tall) * 0.6;
    this.trunk.position.set(0, y, p.push * h);
    this.trunk.rotation.set(bend + p.bend + 0.4 * ouch, 0, roll);
    this.trunk.scale.set(wide, tall, wide * long);
    this.root.rotation.x = (lies * Math.PI) / 2;
    // It lies on its back and not in the ground.
    this.root.position.set(0, lies * h * 0.16, 0);
    this.root.scale.setScalar(Math.max(0.001, size));

    this.blink -= dt;
    if (this.blink < -0.11) this.blink = 1.4 + Math.random() * 3.4;
    const shut = this.blink < 0 || lies > 0.5 || ouch > 0.3;
    for (const l of this.limbs) {
      const o = l.g;
      if (l.kind === 'eye') o.scale.y = shut ? 0.15 : 1;
      else if (l.kind === 'tail') o.rotation.y = Math.sin(this.life * (2.4 + pace * 2)) * (0.12 + 0.2 * go);
      else if (l.kind === 'wing') o.rotation.z = l.side * (Math.sin(this.life * this.beat) * 0.55 + 0.15) * (lies ? 0 : 1);
      else if (l.kind === 'arm') {
        // The two arms swing against each other, and strike together.
        o.rotation.x = (this.gait === 'walk' ? -l.side * swing : swing) + p.arms;
        o.rotation.z = l.side * (0.06 + Math.sin(this.life * 2.6) * 0.03 + ouch * 0.7);
      } else if (l.kind === 'leg') {
        const at = this.phase + (l.side < 0 ? Math.PI : 0);
        // Long legs swing. Short ones, that are hardly more than feet, take steps.
        const legs = l.at.y > h * 0.3;
        o.rotation.x = lies ? 0.7 * l.side * Math.sin(this.life * 20) : legs ? Math.sin(at) * 0.75 * go : Math.max(0, Math.cos(at)) * -0.4 * go;
        o.position.set(l.at.x, l.at.y + jump + Math.max(0, Math.cos(at)) * 0.09 * h * go, l.at.z - (legs ? 0 : Math.sin(at) * 0.13 * h * go));
      }
    }
  }
}
