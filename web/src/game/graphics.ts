// What the player chose for the picture. Kept in the browser, because it depends on the machine.
export interface Graphics {
  glow: 'off' | 'soft' | 'full';
  shadows: 'off' | 'simple' | 'fine';
  /** auto draws fewer pixels when frames take too long. */
  sharp: 'auto' | 'full' | 'less' | 'half';
  /** At most so many pictures a second: cooler, quieter, and easier on the battery. */
  rate: 'off' | '30' | '60' | '120';
  smooth: 'off' | 'on';
  style: 'off' | 'on';
  shake: 'off' | 'on';
  /** Mirrors show the world in them, for which it is drawn once more. */
  mirrors: 'off' | 'on';
}
type Choice = { [K in keyof Graphics]: { key: K; label: string; options: [Graphics[K], string][] } }[keyof Graphics];

const ON_OFF: ['off' | 'on', string][] = [
  ['off', 'Off'],
  ['on', 'On'],
];
export const CHOICES: Choice[] = [
  {
    key: 'glow',
    label: 'Glow (bloom)',
    options: [
      ['off', 'Off'],
      ['soft', 'Soft'],
      ['full', 'Full'],
    ],
  },
  {
    key: 'shadows',
    label: 'Shadows',
    options: [
      ['off', 'Off'],
      ['simple', 'Simple'],
      ['fine', 'Fine'],
    ],
  },
  {
    key: 'sharp',
    label: 'Sharpness',
    options: [
      ['auto', 'Auto'],
      ['full', 'Full'],
      ['less', '75 %'],
      ['half', '50 %'],
    ],
  },
  {
    key: 'rate',
    label: 'Frames per second, at most',
    options: [
      ['30', '30'],
      ['60', '60'],
      ['120', '120'],
      ['off', 'No limit'],
    ],
  },
  { key: 'smooth', label: 'Smooth edges', options: ON_OFF },
  { key: 'style', label: 'Drawing styles of the realms', options: ON_OFF },
  { key: 'mirrors', label: 'Real mirrors', options: ON_OFF },
  { key: 'shake', label: 'Camera shake', options: ON_OFF },
];
const coarse = (globalThis as { matchMedia?: (q: string) => { matches: boolean } }).matchMedia?.('(pointer: coarse)').matches;
const DEFAULTS: Graphics = {
  ...{ glow: 'soft', shadows: 'fine', sharp: 'auto', rate: 'off', smooth: 'on', style: 'on', shake: 'on', mirrors: 'on' },
  // Phones and tablets: easy on the battery, and still pretty.
  ...(coarse ? { glow: 'off', shadows: 'simple', rate: '60', mirrors: 'off' } : {}),
} as Graphics;
const KEY = 'forkade.graphics';

export function loadGraphics(): Graphics {
  let saved: Record<string, unknown> = {};
  try {
    saved = (JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}) as Record<string, unknown>;
  } catch {
    // Broken: the defaults.
  }
  const known = CHOICES.filter((c) => c.options.some(([v]) => v === saved[c.key])).map((c) => [c.key, saved[c.key]]);
  return { ...DEFAULTS, ...(Object.fromEntries(known) as Partial<Graphics>) };
}
export const saveGraphics = (g: Graphics) => localStorage.setItem(KEY, JSON.stringify(g));

/** Says which pictures of the screen to draw, so that on average there are no more than wanted. */
export class Pace {
  private due = 0;
  /** t in milliseconds, from requestAnimationFrame. */
  draws(t: number, rate: Graphics['rate']): boolean {
    if (rate === 'off') return true;
    const each = 1000 / Number(rate);
    // Pictures of the screen don't come at exactly the same distance.
    if (t < this.due - 2) return false;
    // After a pause it starts over, instead of catching up.
    this.due = t - this.due > each ? t + each : this.due + each;
    return true;
  }
}
