// What one plays with, how the keys are called there, and which games fit.
import { acts, deviceOf, DEVICES, short, type Control, type Device, type Fits, type How, type Plays } from '../../../shared/devices.ts';
import type { CameraMode } from '../../../shared/physics.ts';
import { readBinds, rename, type Binds } from '../game/binds.ts';
import { save, saved } from './saved.ts';

export const DEVICE: Record<Device, string> = { phone: 'Phone', tablet: 'Tablet', laptop: 'Laptop with a trackpad', pc: 'PC with a mouse', gamepad: 'Gamepad' };
export const WITH: Record<How, string> = { touch: 'touch screen', keys: 'keyboard and mouse', pad: 'gamepad' };
export const FIT = { good: 'plays well', ok: 'works, but takes some practice', hard: 'works, but is hard' } as const;

class Playing {
  how = $state<How>(matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys');
  /** A computer with a touch screen has a mouse, too. */
  plays = $derived<Plays>({
    on: !matchMedia('(pointer: coarse)').matches ? 'pc' : Math.min(screen.width, screen.height) < 600 ? 'phone' : 'tablet',
    with: this.how,
  });
  device = $derived(deviceOf(this.plays));
  /** The keys that somebody chose for themselves. */
  binds = $state.raw<Binds>(readBinds(saved('binds')));
  choose(b: Binds) {
    this.binds = b;
    save('binds', JSON.stringify(b));
  }
}
export const playing = new Playing();

/** The devices that are not at their best with a game. */
export const harder = (f: Fits | undefined, among: readonly Device[] = DEVICES) => among.filter((d) => f && f[d] !== 'good');

const PAD: Record<string, string> = {
  ...{
    move: 'Left stick',
    jump: 'A',
    sprint: 'RB',
    crouch: 'B',
    use: 'X',
    primary: 'RT',
    secondary: 'LT',
    drag: 'Hold RT',
    ability: 'Y',
    reload: 'LB',
    emote: 'Back',
    pick: '← →',
  },
  ...{ 1: '↑', 2: '→', 3: '↓', 4: '←' },
};
const TOUCH: Record<string, string> = { move: 'Stick', jump: 'Jump', sprint: 'Stick, far', use: 'Use', drag: 'Drag', emote: '☺', pick: 'Tap' };

/** The name of a key from `controls` on what one plays with. */
export function keyName(c: Control, how: How, mode: CameraMode): string {
  const does = acts(c.key);
  if (how === 'keys' && does.length) return rename(c.key, playing.binds);
  if (!does.length) return c.key;
  const hold = /hold/i.test(c.key) ? 'Hold ' : '';
  if (how === 'pad') return /^f$/i.test(c.key.trim()) ? 'R3' : hold + does.map((a) => PAD[a] ?? a).join(' ');
  if (does[0] === 'primary') return mode === 'top' ? 'Tap' : 'Big button';
  if (does.length > 1 && /^\d$/.test(does[0]!)) return 'Buttons';
  if (c.key.trim().length === 1 && does[0] === 'emote') return short(c.label);
  return hold + (TOUCH[does[0]!] ?? short(c.label));
}
