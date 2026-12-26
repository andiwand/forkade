// The pet and the horse of a person. Stored with the account, and shown in the lobby and in games with animals.
import { isColor } from './look.ts';

export const PETS = ['dog', 'husky', 'cat'] as const;
/** Everybody sees the names, also children. So one picks a name, and nobody types one. */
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

export interface Animal {
  name: string;
  /** What a game can give to spawn or mount. color3 is the collar, the harness or the blanket. */
  look: { model: 'horse' | (typeof PETS)[number]; color: string; color2: string; color3: string };
}
export interface Animals {
  pet: Animal | null;
  horse: Animal | null;
}

export const FURS = ['#a9673c', '#c98a4b', '#e3b778', '#f1ece2', '#8d99ae', '#5f6b7d', '#5b4038', '#3a3340', '#e8893c', '#ffb3c7', '#8ec5ff', '#b79bff'];
export const DEFAULT_ANIMALS: { pet: Animal; horse: Animal } = {
  pet: { name: 'Biscuit', look: { model: 'dog', color: '#c98a4b', color2: '#fff3e0', color3: '#e4572e' } },
  horse: { name: 'Comet', look: { model: 'horse', color: '#a9673c', color2: '#f3e2c0', color3: '#3f8cff' } },
};

const clean = (v: unknown, kind: 'pet' | 'horse'): Animal | null => {
  if (typeof v !== 'object' || !v) return null;
  const base = DEFAULT_ANIMALS[kind];
  const o = v as { name?: unknown; look?: unknown };
  const l = (typeof o.look === 'object' && o.look ? o.look : {}) as Record<string, unknown>;
  const color = (k: 'color' | 'color2' | 'color3') => (isColor(l[k]) ? (l[k] as string) : base.look[k]);
  return {
    name: PET_NAMES.includes(o.name as (typeof PET_NAMES)[number]) ? (o.name as string) : base.name,
    look: {
      model: kind === 'horse' ? 'horse' : PETS.includes(l.model as (typeof PETS)[number]) ? (l.model as (typeof PETS)[number]) : 'dog',
      color: color('color'),
      color2: color('color2'),
      color3: color('color3'),
    },
  };
};
/** Valid animals from anything. Who has none gets null. */
export function cleanAnimals(v: unknown): Animals {
  const o = (typeof v === 'object' && v ? v : {}) as Record<string, unknown>;
  return { pet: clean(o.pet, 'pet'), horse: clean(o.horse, 'horse') };
}
