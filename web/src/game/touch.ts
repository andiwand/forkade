// Fingers on the picture: the left thumb walks, the right one looks around. From above, a finger points at
// the place itself. The round buttons are in panels/Touch.svelte.
import { BTN } from '../../../shared/protocol.ts';
import type { Input } from './input.ts';

/** Where the stick stands and where the thumb is, in pixels. */
export interface Stick {
  x: number;
  y: number;
  dx: number;
  dy: number;
  run: boolean;
}
const REACH = 54;
/** Pulled this much further out, one runs. */
const RUN = 1.45;

export class Touches {
  /** Buttons that are down. */
  held = 0;
  walk: [number, number] = [0, 0];
  private input: Input;
  private stick: { id: number; x: number; y: number } | null = null;
  private look: { id: number; x: number; y: number; far: number } | null = null;
  private point: number | null = null;
  /** A tap waits until the place under the finger is known. */
  private waiting = 0;
  private last = -1e9;

  constructor(input: Input) {
    this.input = input;
  }

  /** Browsers repeat a touch as a mouse, a moment later. */
  recent = () => performance.now() - this.last < 900;

  listen(el: HTMLElement, o: AddEventListenerOptions) {
    const touch = (f: (e: PointerEvent) => void) => (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return;
      this.last = performance.now();
      f(e);
    };
    addEventListener(
      'pointerdown',
      touch(() => this.input.uses('touch')),
      { ...o, capture: true },
    );
    el.addEventListener(
      'pointerdown',
      touch((e) => this.start(e)),
      o,
    );
    el.addEventListener(
      'pointermove',
      touch((e) => this.move(e)),
      o,
    );
    for (const t of ['pointerup', 'pointercancel'] as const)
      addEventListener(
        t,
        touch((e) => this.end(e)),
        o,
      );
  }

  press(bit: number, on: boolean) {
    this.held = on ? this.held | bit : this.held & ~bit;
  }

  release() {
    this.held = this.waiting = 0;
    this.walk = [0, 0];
    this.stick = this.look = this.point = null;
    this.input.onStick(null);
  }

  private start(e: PointerEvent) {
    const { input } = this;
    if (input.blocked) return;
    const { clientX: x, clientY: y } = e;
    const above = input.mode === 'top';
    // From above, most of the picture is for pointing, so the stick has only its corner.
    const corner = above
      ? x < Math.min(190, innerWidth * 0.32) && y > innerHeight - Math.min(230, innerHeight * 0.5)
      : x < innerWidth * 0.42 && y > innerHeight * 0.2;
    if (corner && !this.stick) {
      this.stick = { id: e.pointerId, x, y };
      input.onStick({ x, y, dx: 0, dy: 0, run: false });
    } else if (above) {
      if (this.point !== null) return;
      this.point = e.pointerId;
      this.aim(x, y);
      this.waiting = input.second ? BTN.secondary : BTN.primary;
    } else if (!this.look) this.look = { id: e.pointerId, x, y, far: 0 };
  }

  private move(e: PointerEvent) {
    const { clientX: x, clientY: y } = e;
    const { stick, look, input } = this;
    if (stick?.id === e.pointerId) {
      const far = Math.hypot(x - stick.x, y - stick.y);
      const k = Math.min(1, far / REACH) / (far || 1);
      const run = far > REACH * RUN;
      this.walk = far < 7 ? [0, 0] : [(x - stick.x) * k, (y - stick.y) * k];
      this.press(BTN.sprint, run);
      // Who doesn't point anywhere looks where they go.
      const [wx, wy] = this.walk;
      if (input.mode === 'side' && Math.abs(wx) > 0.2) input.cursor = { x: Math.sign(wx), y: 0 };
      else if (input.mode === 'top' && this.point === null && Math.hypot(wx, wy) > 0.2) input.cursor = { x: wx * 0.4, y: -wy * 0.4 };
      input.onStick({ x: stick.x, y: stick.y, dx: (x - stick.x) * k * REACH, dy: (y - stick.y) * k * REACH, run });
    } else if (look?.id === e.pointerId) {
      this.turn(x - look.x, y - look.y);
      look.far += Math.hypot(x - look.x, y - look.y);
      [look.x, look.y] = [x, y];
    } else if (this.point === e.pointerId) this.aim(x, y);
  }

  private end(e: PointerEvent) {
    if (this.stick?.id === e.pointerId) {
      this.stick = null;
      this.walk = [0, 0];
      this.press(BTN.sprint, false);
      this.input.onStick(null);
    } else if (this.look?.id === e.pointerId) {
      // A short tap: the next one to watch, for whoever is out.
      if (this.look.far < 8) this.input.watchNext();
      this.look = null;
    } else if (this.point === e.pointerId) {
      this.point = null;
      this.press(BTN.primary | BTN.secondary, false);
    }
  }

  /** Also from a button: who shoots can still aim. */
  turn(dx: number, dy: number) {
    if (this.input.needsLock) this.input.turn(-dx * 0.0055, -dy * 0.0042);
  }
  private aim(x: number, y: number) {
    const { w, h } = this.input.size;
    this.input.cursor = { x: (x / w) * 2 - 1, y: 1 - (y / h) * 2 };
  }
  /** The place under the finger is known now. */
  aimed() {
    if (!this.waiting) return;
    this.input.tap(this.waiting);
    if (this.point !== null) this.press(this.waiting, true);
    this.waiting = 0;
  }
}
