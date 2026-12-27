// The pet and the horse of a person. Stored with the account, and shown in the lobby and in games with animals.
import { isColor } from './look.ts';

export const PETS = ['dog', 'cat'] as const;
/** What there is of an animal to choose. A cat has its own ears and tail. Horn and mane are for horses: with a horn it is a
 *  unicorn, and with 'rainbow' its tail is one too. */
export const STYLE = {
  ears: ['hanging', 'pointed'],
  tail: ['straight', 'curled'],
  wears: ['collar', 'harness', 'nothing'],
  horn: ['none', 'gold', 'silver', 'pink'],
  mane: ['plain', 'rainbow'],
} as const;
export type Style = { [K in keyof typeof STYLE]: (typeof STYLE)[K][number] };
const PLAIN: Style = { ears: 'hanging', tail: 'straight', wears: 'collar', horn: 'none', mane: 'plain' };
const HUSKY: Style = { ...PLAIN, ears: 'pointed', tail: 'curled', wears: 'harness' };
/** The style of a model, with what somebody wants to have changed. A husky is a dog with a style of its own. */
export function styleOf(model: unknown, own?: unknown): Style {
  const o = (typeof own === 'object' && own ? own : {}) as Record<string, unknown>;
  const style: Record<string, string> = { ...(model === 'husky' ? HUSKY : PLAIN) };
  for (const [k, words] of Object.entries(STYLE)) if ((words as readonly unknown[]).includes(o[k])) style[k] = o[k] as string;
  return style as Style;
}

/** Names to pick from. A child picks one of these, and everybody else can also type one. */
export const PET_NAMES = [
  'Biscuit',
  'Pickles',
  'Bandit',
  'Cookie',
  'Pepper',
  'Mango',
  'Cloud',
  'Rocket',
  'Waffle',
  'Ziggy',
  'Maple',
  'Socks',
  'Bubbles',
  'Storm',
  'Olive',
  'Nugget',
  'Shadow',
  'Peanut',
  'Ginger',
  'Comet',
  'Muffin',
  'Luna',
  'Domino',
  'Tofu',
  'Sunny',
  'Truffle',
  'Dash',
  'Button',
  'Clover',
  'Moose',
] as const;

/** Children read these names too: so they are short, and have only letters. */
export const NAME_LENGTH = 16;
export const lettersOf = (s: string) =>
  [
    ...s
      .normalize('NFC')
      .replace(/[^\p{L} '-]/gu, '')
      .replace(/ +/g, ' '),
  ]
    .slice(0, NAME_LENGTH)
    .join('');

export interface Animal {
  name: string;
  /** What a game can give to spawn or mount. color3 is the collar, the harness or the blanket. */
  look: { model: 'horse' | (typeof PETS)[number]; color: string; color2: string; color3: string; style: Style };
}
export interface Pet extends Animal {
  /** Whether it runs behind its person in the lobby. */
  follows: boolean;
}
export interface Animals {
  pet: Pet | null;
  horse: Animal | null;
}

export const FURS = ['#a9673c', '#c98a4b', '#e3b778', '#f1ece2', '#8d99ae', '#5f6b7d', '#5b4038', '#3a3340', '#e8893c', '#ffb3c7', '#8ec5ff', '#b79bff'];
export const DEFAULT_ANIMALS: { pet: Pet; horse: Animal } = {
  pet: { name: 'Biscuit', follows: true, look: { model: 'dog', color: '#c98a4b', color2: '#fff3e0', color3: '#e4572e', style: PLAIN } },
  horse: { name: 'Comet', look: { model: 'horse', color: '#a9673c', color2: '#f3e2c0', color3: '#3f8cff', style: PLAIN } },
};

const clean = (v: unknown, kind: 'pet' | 'horse', typed: boolean): Animal | null => {
  if (typeof v !== 'object' || !v) return null;
  const base = DEFAULT_ANIMALS[kind];
  const o = v as { name?: unknown; look?: unknown };
  const l = (typeof o.look === 'object' && o.look ? o.look : {}) as Record<string, unknown>;
  const color = (k: 'color' | 'color2' | 'color3') => (isColor(l[k]) ? (l[k] as string) : base.look[k]);
  const name = typeof o.name === 'string' ? lettersOf(o.name).trim() : '';
  return {
    name: name && (typed || (PET_NAMES as readonly string[]).includes(name)) ? name : base.name,
    look: {
      model: kind === 'horse' ? 'horse' : PETS.includes(l.model as (typeof PETS)[number]) ? (l.model as (typeof PETS)[number]) : 'dog',
      color: color('color'),
      color2: color('color2'),
      color3: color('color3'),
      style: styleOf(l.model, l.style),
    },
  };
};
/** Valid animals from anything. Who has none gets null. typed: names may be other ones than those in the list. */
export function cleanAnimals(v: unknown, typed: boolean): Animals {
  const o = (typeof v === 'object' && v ? v : {}) as Record<string, unknown>;
  const pet = clean(o.pet, 'pet', typed);
  return { pet: pet && { ...pet, follows: (o.pet as { follows?: unknown }).follows !== false }, horse: clean(o.horse, 'horse', typed) };
}
