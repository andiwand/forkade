// Keys and mouse, a gamepad or a touch screen, turned into the steps that the server understands.
import { saved } from '../lib/saved.ts';
import type { How } from '../../../shared/devices.ts';
import { letterOf, normal, type Binds } from './binds.ts';
import * as THREE from 'three';
import { LEVEL, PLANE, ROAD, STEER, STEP, type CameraMode, type Vec3 } from '../../../shared/physics.ts';
import { BTN, TOUCHES, type InputStep } from '../../../shared/protocol.ts';
import { Glance } from './glance.ts';
import { Gamepads, PAD, PadMenu } from './gamepad.ts';
import { Touches, type Stick } from './touch.ts';

const MOVE: Record<string, [number, number]> = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};
const PAD_HOLD: [number, number][] = [
  [PAD.a, BTN.jump],
  [PAD.b, BTN.crouch],
  [PAD.x, BTN.use],
  [PAD.rb, BTN.sprint],
  [PAD.l3, BTN.sprint],
  [PAD.lt, BTN.secondary],
  [PAD.rt, BTN.primary],
];
const PAD_ACT: [number, string][] = [
  [PAD.y, 'ability'],
  [PAD.lb, 'reload'],
  [PAD.up, '1'],
  [PAD.right, '2'],
  [PAD.down, '3'],
  [PAD.left, '4'],
];
const HOLD: Record<string, number> = {
  Space: BTN.jump,
  ShiftLeft: BTN.sprint,
  ShiftRight: BTN.sprint,
  KeyE: BTN.use,
  KeyC: BTN.crouch,
};
const EMOTE_KEYS: Record<string, string> = { KeyF: 'bow', KeyG: 'wave', KeyH: 'laugh', KeyJ: 'dance' };

/** Before each had its own, all of them had the one of the mouse. */
const speedOf = (key: string) => Number(saved(key) ?? saved('mouse') ?? 1) || 1;
const angle = (d: number) => Math.atan2(Math.sin(d), Math.cos(d));

/** So many milliseconds after the mouse was caught, it does not turn the view yet. */
const SETTLES = 120;

export class Input {
  zoom = 1;
  yaw = 0;
  pitch = LEVEL;
  mode: CameraMode = 'third';
  /** How fast the car under one goes, or null without one. Then left and right steer it. */
  wheels: number | null = null;
  /** More than 0 for who soars like a bird: left and right turn it so fast, and one still looks around. */
  soars = 0;
  /** How fast time runs, for what turns with the ride. */
  pace = 1;
  /** How fast the view turns along with who walks to the side, in radians a second. So one thumb is enough. */
  follow = 0;
  /** How far the wheel is turned: it follows the keys, but not at once. */
  private wheel = 0;
  /** One stays behind a thing and doesn't walk: left and right turn the view, slowly at first. */
  turns = false;
  /** Where the nose of the plane under one points to, or null without one. Then the stick steers it, and the mouse shows
   *  where to: `yaw` and `pitch` go ahead, and the plane comes after. */
  plane: { yaw: number; nose: number } | null = null;
  private lever = 0;
  private shows = false;
  /** The match stands still: one looks around, but turns nobody. */
  still = false;
  /** How far one looks away from where one faces. */
  glance = new Glance();
  /** A panel or a text field has the keys. */
  blocked = false;
  /** How fast one looks around, with each of them. */
  speeds: Record<How, number> = { keys: speedOf('mouse'), pad: speedOf('look-pad'), touch: speedOf('look-touch') };
  /** Up is down, and down is up. */
  invert = saved('invert') === '1';
  /** The keys that somebody chose for themselves. */
  binds: Binds = {};
  /** From above: the place on the floor under the mouse. */
  private floor: [number, number] | null = null;
  onKey: (code: string, letter: string) => boolean = () => false;
  onAct: (n: string) => void = () => undefined;
  /** To the next choice, or back: the wheel, Tab, or left and right on the cross of a gamepad. */
  onPick: (step: 1 | -1) => void = () => undefined;
  /** Whether there is something to choose from with it. */
  picks = false;
  private rolled = { sum: 0, at: 0, step: 0 };
  onEmote: (n: string) => void = () => undefined;
  /** taken: the browser has let the mouse go by itself, because of Esc. No page can keep it from doing that. */
  onLock: (locked: boolean, taken: boolean) => void = () => undefined;
  /** The game wants the mouse. While it doesn't have it, moving it still looks around, and each key and click asks for it again. */
  seeks = false;
  /** It is given back by us, and not taken away. */
  private gives = false;
  private takenAt = -Infinity;
  /** Since when we know that the mouse is caught. */
  private lockedAt = Infinity;
  private again = 0;
  /** What one plays with right now: what was used last. */
  how: How = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
  onHow: (how: How) => void = () => undefined;
  /** The stick under the thumb on a touch screen, for drawing it. */
  onStick: (s: Stick | null) => void = () => undefined;
  /** From above, a tap is a right click. */
  second = false;
  private touch = new Touches(this);
  /** Where the gamepad points, from -1 to 1, or null when it doesn't. */
  onPoint: (at: { x: number; y: number } | null) => void = () => undefined;
  private pad = new Gamepads();
  private menu = new PadMenu();
  private padHeld = 0;
  /** Buttons that were pressed in a panel do nothing in the game until they are up again. */
  private padStale = new Set<number>();
  private down = new Set<string>();
  private mouse = 0;
  /** Presses that were shorter than a step still count once. */
  private tapped = 0;
  private clicks = false;
  cursor = { x: 0, y: 0 };
  get size() {
    return { w: this.el.clientWidth, h: this.el.clientHeight };
  }
  private el: HTMLElement;
  private off = new AbortController();

  constructor(el: HTMLElement) {
    this.el = el;
    const o = { signal: this.off.signal };
    // Some browsers also send the Esc that has taken the mouse. It has done its work already.
    addEventListener(
      'keydown',
      (e) => {
        if (e.key !== 'Escape' || performance.now() - this.takenAt > 300) return;
        e.preventDefault();
        e.stopImmediatePropagation();
      },
      { ...o, capture: true },
    );
    addEventListener('keydown', (e) => this.key(e), o);
    addEventListener(
      'keyup',
      (e) => {
        this.down.delete(normal(this.binds, e.code).code);
        // macOS says nothing about keys that go up while Cmd is down.
        if (e.key === 'Meta') this.down.clear();
      },
      o,
    );
    document.addEventListener('visibilitychange', () => document.hidden && this.release(), o);
    addEventListener('blur', () => this.release(), o);
    el.addEventListener(
      'mousedown',
      (e) => {
        if (this.touch.recent()) return;
        this.uses('keys');
        if (this.blocked || this.guest) return;
        e.preventDefault();
        if (this.needsLock && !this.locked) {
          this.lock();
          return;
        }
        const b = e.button === 0 ? BTN.primary : e.button === 2 ? BTN.secondary : 0;
        this.mouse |= b;
        this.tapped |= b;
        if (e.button === 0) this.clicks = true;
      },
      o,
    );
    addEventListener('mouseup', (e) => (this.mouse &= ~(e.button === 0 ? BTN.primary : e.button === 2 ? BTN.secondary : 0)), o);
    el.addEventListener('wheel', (e) => this.roll(e), { ...o, passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault(), o);
    addEventListener(
      'mousemove',
      (e) => {
        if (this.touch.recent()) return;
        const free = this.seeks && this.how === 'keys' && e.target === el;
        if (this.locked || free || (this.guest && e.buttons && e.target === el)) {
          // What piled up while the mouse was caught, and the jump of the pointer that comes with it, is nobody's movement.
          if (this.locked && e.timeStamp < this.lockedAt + SETTLES) return;
          // Without the lock it can come back into the window at another place. With it, a browser that was busy tells of a leap.
          const most = this.locked ? 500 : 120;
          if (Math.abs(e.movementX) < most && Math.abs(e.movementY) < most) this.turn(-e.movementX * 0.0022, -e.movementY * 0.0022);
        } else {
          const r = el.getBoundingClientRect();
          this.cursor = { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: 1 - ((e.clientY - r.top) / r.height) * 2 };
        }
      },
      o,
    );
    this.touch.listen(el, o);
    document.body.classList.toggle('touch', this.how === 'touch');
    document.addEventListener(
      'pointerlockchange',
      () => {
        const taken = !this.locked && !this.gives && document.hasFocus() && !document.hidden;
        this.gives = false;
        if (taken) this.takenAt = performance.now();
        if (this.locked) this.lockedAt = performance.now();
        else {
          this.lockedAt = Infinity;
          this.release();
        }
        this.onLock(this.locked, taken);
      },
      o,
    );
  }

  get needsLock(): boolean {
    return this.mode === 'third' || this.mode === 'first';
  }
  get locked(): boolean {
    return document.pointerLockElement === this.el;
  }
  lock() {
    // The browser refuses for a second after Esc. Later it wants a key or a click, but not a new one.
    clearTimeout(this.again);
    void Promise.resolve(this.el.requestPointerLock()).catch(() => {
      clearTimeout(this.again);
      if (performance.now() - this.takenAt < 1400) this.again = window.setTimeout(() => this.seeks && !this.locked && this.lock(), 1400);
    });
  }
  unlock() {
    if (!this.locked) return;
    this.gives = true;
    document.exitPointerLock();
  }

  /** Looks around, by an angle that fits the mouse at its normal speed. */
  turn(yaw: number, pitch: number) {
    const k = this.speeds[this.how] * this.zoom;
    if (this.invert) pitch = -pitch;
    // The mouse doesn't steer a car, so there it only looks around.
    if (!this.guest && (this.holds || this.wheels !== null))
      return this.glance.turn(yaw * k, pitch * k, this.wheels !== null ? ROAD : this.pitch, performance.now());
    if (yaw || pitch) this.turned = performance.now();
    this.yaw += yaw * k;
    this.pitch = Math.max(-1.35, Math.min(1.2, this.pitch + pitch * k));
    if (!this.plane || (!yaw && !pitch)) return;
    this.shows = true;
    this.yaw = this.plane.yaw + Math.max(-1.3, Math.min(1.3, angle(this.yaw - this.plane.yaw)));
    this.pitch = Math.max(-PLANE.down, Math.min(PLANE.up, this.pitch));
  }
  /** Only the view turns for now, and stays where it is. */
  private get holds(): boolean {
    return this.still || this.down.has('KeyV');
  }
  /** Once a frame: who has looked around looks ahead again. */
  settle(dt: number) {
    this.glance.settle(dt, performance.now(), this.holds, this.wheels !== null);
  }
  /** The stick of a plane, from the keys, a stick or the mouse. */
  private fly(x: number, z: number, nose: { yaw: number; nose: number }): [number, number] {
    const clamp = (v: number) => Math.max(-1, Math.min(1, v));
    // A mouse stays where it is. After a thumb the plane comes back to level flight.
    if (x || z || (this.how !== 'keys' && performance.now() - this.turned > 250)) this.shows = false;
    if (this.shows) {
      this.wheel = this.lever = 0;
      // The stick is full at 0.7, so that both ways at once are full, too.
      return [clamp(-angle(this.yaw - nose.yaw) * 2.4) * 0.7, -clamp(this.pitch / (this.pitch > 0 ? PLANE.up : PLANE.down)) * 0.7];
    }
    this.wheel += (x - this.wheel) * (1 - Math.exp(-STEP * 9));
    this.lever += (z - this.lever) * (1 - Math.exp(-STEP * 9));
    this.yaw = nose.yaw;
    this.pitch = nose.nose;
    return [this.wheel, this.lever];
  }
  /** A button on the screen goes down or up. */
  press(bit: number, on: boolean) {
    this.uses('touch');
    this.touch.press(bit, on);
    if (on) this.tap(bit);
  }
  /** A press that counts even when it is over before the next step. */
  tap(bit: number) {
    this.tapped |= bit;
    if (bit & BTN.primary) this.clicks = true;
  }

  /** One notch is one step. A trackpad sends many small ones, and goes on by itself for a while. */
  private roll(e: WheelEvent) {
    if (!this.picks || this.blocked || this.guest || e.ctrlKey) return;
    e.preventDefault();
    const now = performance.now();
    const r = this.rolled;
    if (now - r.at > 200 || r.sum * e.deltaY < 0) r.sum = 0;
    r.at = now;
    r.sum += e.deltaY;
    if (Math.abs(r.sum) < (e.deltaMode ? 1 : 30) || now - r.step < 130) return;
    r.step = now;
    this.onPick(r.sum > 0 ? 1 : -1);
    r.sum = 0;
  }

  /** Who only watches keeps the cursor for the buttons, and looks around by dragging. */
  guest = false;
  /** When somebody has looked around last. */
  turned = 0;
  watchNext() {
    this.clicks = true;
  }
  /** A finger on a button that also moves: who shoots can still aim. */
  drag(dx: number, dy: number) {
    // Not in a car: there a thumb on the brake would only turn the view.
    if (this.wheels === null) this.touch.turn(dx, dy);
  }

  release() {
    this.down.clear();
    this.touch.release();
    this.mouse = this.tapped = this.padHeld = 0;
  }

  uses(how: How) {
    if (this.how === how) return;
    if (this.how === 'touch') this.touch.release();
    this.how = how;
    document.body.classList.toggle('pad', how === 'pad');
    document.body.classList.toggle('touch', how === 'touch');
    this.onHow(how);
    if (how !== 'pad') this.onPoint(null);
  }

  /** Once a frame: what the gamepad does, in the game or in a panel. */
  poll(dt: number) {
    const { pad } = this;
    if (pad.read()) this.uses('pad');
    this.padHeld = 0;
    if (this.how !== 'pad' || document.hidden) return;
    if (this.blocked) {
      this.onPoint(null);
      this.padStale = new Set(pad.down);
      this.menu.update(pad, dt, () => this.onKey('Escape', ''));
      return;
    }
    for (const b of this.padStale) if (!pad.down.has(b)) this.padStale.delete(b);
    if (pad.pressed.has(PAD.start)) return void this.onKey('Escape', '');
    if (pad.pressed.has(PAD.back)) return void this.onKey('', 'b');
    for (const [b, to] of PAD_HOLD) {
      if (pad.down.has(b) && !this.padStale.has(b)) this.padHeld |= to;
      if (pad.pressed.has(b)) this.tapped |= to;
    }
    if (pad.pressed.has(PAD.rt)) this.clicks = true;
    for (const [b, n] of PAD_ACT) if (pad.pressed.has(b) && !(this.picks && b >= PAD.up)) this.onAct(n);
    if (this.picks && pad.pressed.has(PAD.right)) this.onPick(1);
    if (this.picks && pad.pressed.has(PAD.left)) this.onPick(-1);
    if (pad.pressed.has(PAD.r3)) this.onEmote('bow');
    const [x, y] = pad.right;
    // A little is for aiming, a lot for looking around.
    if (this.needsLock) return void this.turn(-x * Math.abs(x) * dt * 3.4, -y * Math.abs(y) * dt * 2.4);
    const at = this.cursor;
    if (this.mode === 'side') at.x = pad.left[0] ? Math.sign(pad.left[0]) : at.x;
    else {
      at.x = Math.max(-1, Math.min(1, at.x + x * dt * 1.3));
      at.y = Math.max(-1, Math.min(1, at.y - y * dt * 1.3 * (this.size.w / this.size.h)));
      this.onPoint({ ...at });
    }
  }

  private key(e: KeyboardEvent) {
    const t = e.target as HTMLElement;
    // Also the keyboard of a phone writes here, and then one still plays by touch.
    if (t.closest?.('input, textarea, select, .monaco-editor')) return;
    this.uses('keys');
    // Shortcuts of the browser are not for the game.
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (this.seeks && !this.locked && !e.repeat && e.key !== 'Escape') this.lock();
    // What a key is called differs between keyboards; where it is, matters only for walking.
    const { code, letter } = normal(this.binds, e.code, letterOf(e));
    if (!e.repeat && this.onKey(code, letter)) {
      e.preventDefault();
      return;
    }
    if (this.blocked) return;
    // Some browsers search with / and '.
    if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.code) || code !== e.code) e.preventDefault();
    if (e.repeat || !(code || letter)) return;
    this.down.add(code);
    this.tapped |= HOLD[code] ?? 0;
    if (e.code === 'Tab' && this.picks) this.onPick(e.shiftKey ? -1 : 1);
    if (code === 'KeyQ') this.onAct('ability');
    if (letter === 'r') this.onAct('reload');
    if (/^Digit[1-9]$/.test(code)) this.onAct(code.slice(5));
    const m = EMOTE_KEYS[code];
    if (m) this.onEmote(m);
  }

  get buttons(): number {
    let b = this.mouse | this.padHeld | this.touch.held;
    for (const k of this.down) b |= HOLD[k] ?? 0;
    return b;
  }

  clicked(): boolean {
    const c = this.clicks;
    this.clicks = false;
    return c;
  }

  step(s: number): InputStep {
    let x = 0;
    let z = 0;
    for (const k of this.down) {
      const m = MOVE[k];
      if (m) {
        x += m[0];
        z += m[1];
      }
    }
    x = Math.sign(x);
    z = Math.sign(z);
    const len = Math.hypot(x, z) || 1;
    x /= len;
    z /= len;
    if (!this.blocked && !x && !z && this.how !== 'keys') [x, z] = this.how === 'pad' ? this.pad.left : this.touch.walk;
    if (this.plane) [x, z] = this.fly(x, z, this.plane);
    else if (this.wheels !== null) {
      // The nose follows only while it rolls, and faster in a slide.
      const v = Math.max(-1, Math.min(1, this.wheels / 4));
      const to = Math.sign(x) * Math.min(1, Math.abs(x) * 1.42);
      this.wheel += (to - this.wheel) * (1 - Math.exp(-STEP * (to ? 8 : 13)));
      this.yaw -= this.wheel * v * STEER * (this.buttons & BTN.jump ? 1.4 : 1) * STEP * this.pace;
      z = Math.abs(z) > 0.2 ? Math.sign(z) : 0;
      x = 0;
    } else if (this.soars) {
      this.wheel += (x - this.wheel) * (1 - Math.exp(-STEP * 7));
      this.yaw -= this.wheel * STEER * 0.85 * this.soars * STEP * this.pace;
      // With a thumb, any way but back is forward, so one thumb is enough to steer. Backwards it is slow.
      if (this.how !== 'keys') z = z > 0.6 ? z : -Math.min(1, Math.hypot(x, z) * 1.3);
      z = Math.min(0.4, z);
      x = 0;
      // Who doesn't hold the view flies level again after a moment. With a mouse it stays where it is.
      if (this.how !== 'keys' && performance.now() - this.turned > 700) this.pitch += (LEVEL - this.pitch) * (1 - Math.exp(-STEP * 1.6));
    } else if (this.turns) {
      // The other way begins slowly again.
      if (this.wheel * x < 0) this.wheel = 0;
      this.wheel = x ? this.wheel + (x - this.wheel) * (1 - Math.exp(-STEP * 2.5)) : 0;
      this.yaw -= this.wheel * 1.7 * STEP;
      x = z = 0;
    } else {
      this.wheel = 0;
      // Whoever looks around by hand has the view for themselves for a moment.
      if (this.follow && this.mode === 'third' && performance.now() - this.turned > 900) {
        this.yaw -= x * this.follow * STEP;
        this.pitch += (LEVEL - this.pitch) * (1 - Math.exp(-STEP * 0.8 * Math.hypot(x, z)));
      }
    }
    const up = this.mode === 'side' && z < 0 && this.how === 'keys';
    if (this.plane) {
      // The stick is not turned with the view.
    } else if (this.mode === 'side') z = 0;
    else if (this.needsLock || this.wheels !== null) {
      const c = Math.cos(this.yaw);
      const n = Math.sin(this.yaw);
      [x, z] = [x * c + z * n, -x * n + z * c];
    }
    const b = this.buttons | this.tapped | (up ? BTN.jump : 0) | (this.how === 'touch' ? TOUCHES : 0);
    this.tapped = 0;
    const r3 = (v: number) => Math.round(v * 1000) / 1000;
    const out: InputStep = { s, mx: r3(x), mz: r3(z), b, r: r3(this.yaw), p: r3(this.pitch) };
    if (this.mode === 'top' && this.floor) out.c = [r3(this.floor[0]), r3(this.floor[1])];
    return out;
  }

  private ray = new THREE.Raycaster();
  /** From above and from the side one aims with the cursor. */
  aimFrom(cam: THREE.Camera, at: Vec3) {
    if (this.needsLock || this.blocked) return;
    this.ray.setFromCamera(new THREE.Vector2(this.cursor.x, this.cursor.y), cam);
    const p = new THREE.Vector3();
    if (this.mode === 'top' && this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.95 - at[1]), p)) this.floor = [p.x, p.z];
    this.touch.aimed();
    const plane = this.mode === 'top' ? new THREE.Plane(new THREE.Vector3(0, 1, 0), -at[1]) : new THREE.Plane(new THREE.Vector3(0, 0, 1), -at[2]);
    if (!this.ray.ray.intersectPlane(plane, p)) return;
    // A car is steered, whatever one points at.
    if (this.wheels !== null) return;
    if (this.mode === 'side') this.yaw = p.x < at[0] ? Math.PI / 2 : -Math.PI / 2;
    else if (Math.hypot(p.x - at[0], p.z - at[2]) > 0.2) this.yaw = Math.atan2(at[0] - p.x, at[2] - p.z);
    this.pitch = 0;
  }

  dispose() {
    this.off.abort();
    clearTimeout(this.again);
    this.unlock();
  }
}
