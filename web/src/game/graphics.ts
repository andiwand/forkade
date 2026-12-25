// What the player chose for the picture. Kept in the browser, because it depends on the machine.
export interface Graphics {
  glow: 'off' | 'soft' | 'full';
  shadows: 'off' | 'simple' | 'fine';
  /** auto draws fewer pixels when frames take too long. */
  sharp: 'auto' | 'full' | 'less' | 'half';
  smooth: 'off' | 'on';
  style: 'off' | 'on';
  shake: 'off' | 'on';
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
  { key: 'smooth', label: 'Smooth edges', options: ON_OFF },
  { key: 'style', label: 'Drawing styles of the realms', options: ON_OFF },
  { key: 'shake', label: 'Camera shake', options: ON_OFF },
];
const DEFAULTS: Graphics = { glow: 'soft', shadows: 'fine', sharp: 'auto', smooth: 'on', style: 'on', shake: 'on' };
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
