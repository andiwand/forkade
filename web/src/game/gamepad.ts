// A gamepad with the standard layout, for playing and for the panels.
const DEAD = 0.18;
/** Outside a small dead middle, a stick goes from 0 to 1. */
const stick = (x = 0, y = 0): [number, number] => {
  const d = Math.hypot(x, y);
  if (d < DEAD) return [0, 0];
  const k = (Math.min(1, d) - DEAD) / (1 - DEAD) / d;
  return [x * k, y * k];
};

export const PAD = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, back: 8, start: 9, l3: 10, r3: 11, up: 12, down: 13, left: 14, right: 15 } as const;

export class Gamepads {
  left: [number, number] = [0, 0];
  right: [number, number] = [0, 0];
  /** Buttons that are down, and those that went down since the last look. */
  down = new Set<number>();
  pressed = new Set<number>();

  /** Reads the pad that is used. Returns whether somebody uses it: a worn stick that rests a little off doesn't count. */
  read(): boolean {
    const was = this.down;
    this.down = new Set();
    this.left = this.right = [0, 0];
    for (const p of navigator.getGamepads?.() ?? []) {
      if (!p?.connected || p.mapping !== 'standard') continue;
      p.buttons.forEach((b, i) => (b.pressed || b.value > 0.4) && this.down.add(i));
      const [l, r] = [stick(p.axes[0], p.axes[1]), stick(p.axes[2], p.axes[3])];
      if (Math.hypot(...l) > Math.hypot(...this.left)) this.left = l;
      if (Math.hypot(...r) > Math.hypot(...this.right)) this.right = r;
    }
    this.pressed = new Set([...this.down].filter((b) => !was.has(b)));
    return this.down.size > 0 || Math.hypot(...this.left) > 0.4 || Math.hypot(...this.right) > 0.4;
  }
}

const FOCUS = 'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea, summary, a[href]';

/** Moves through a panel: the arrows go to the next thing in that direction, A presses it. */
export class PadMenu {
  private wait = 0;
  private held = '';

  update(pad: Gamepads, dt: number, close: () => void) {
    if (pad.pressed.has(PAD.b) || pad.pressed.has(PAD.start)) return close();
    const box = document.querySelector<HTMLElement>('[role=dialog]');
    if (!box) return;
    // A long page moves with the right stick.
    if (pad.right[1]) box.querySelector('.body')?.scrollBy(0, pad.right[1] * dt * 900);
    const [x, y] = pad.left;
    const has = (b: number) => pad.down.has(b);
    const way =
      has(PAD.up) || y < -0.6 ? 'up' : has(PAD.down) || y > 0.6 ? 'down' : has(PAD.left) || x < -0.6 ? 'left' : has(PAD.right) || x > 0.6 ? 'right' : '';
    this.wait -= dt;
    if (way && (way !== this.held || this.wait <= 0)) {
      this.wait = way === this.held ? 0.12 : 0.35;
      this.move(box, way);
    }
    this.held = way;
    if (pad.pressed.has(PAD.a) && box.contains(document.activeElement)) (document.activeElement as HTMLElement).click();
  }

  private move(box: HTMLElement, way: string) {
    const now = document.activeElement as HTMLElement | null;
    const side = way === 'left' || way === 'right';
    const sign = way === 'left' || way === 'up' ? -1 : 1;
    if (side && now instanceof HTMLInputElement && now.type === 'range') {
      if (sign > 0) now.stepUp();
      else now.stepDown();
      for (const e of ['input', 'change']) now.dispatchEvent(new Event(e, { bubbles: true }));
      return;
    }
    if (side && now instanceof HTMLSelectElement) {
      now.selectedIndex = Math.max(0, Math.min(now.options.length - 1, now.selectedIndex + sign));
      now.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    const all = [...box.querySelectorAll<HTMLElement>(FOCUS)].filter((e) => e.offsetParent);
    if (!now || !all.includes(now)) return all.find((e) => !e.closest('header'))?.focus();
    const a = now.getBoundingClientRect();
    let best: HTMLElement | null = null;
    let least = Infinity;
    for (const e of all) {
      if (e === now) continue;
      const b = e.getBoundingClientRect();
      const dx = b.x + b.width / 2 - a.x - a.width / 2;
      const dy = b.y + b.height / 2 - a.y - a.height / 2;
      const [along, off] = side ? [dx * sign, Math.abs(dy)] : [dy * sign, Math.abs(dx)];
      // Wide things count as near when they overlap.
      const gap = side ? off : Math.max(0, off - (a.width + b.width) / 2 + 10);
      if (along < 4 || (side && off > (a.height + b.height) / 2)) continue;
      const far = along + gap * 2.2;
      if (far < least) [least, best] = [far, e];
    }
    best?.focus();
    best?.scrollIntoView({ block: 'nearest' });
  }
}
