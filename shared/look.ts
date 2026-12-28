// What a character looks like. A look is a small object of names and colours, so it can be stored,
// checked and drawn in every realm.

/** What somebody is, in every realm and in every costume. */
export const KINDS = ['person', 'cat', 'bear', 'bunny', 'fox', 'mouse', 'dragon', 'ghost'] as const;
export type Kind = (typeof KINDS)[number];
/** What people and bots can be for now. The others are still drawn, for the characters of a game: name them here, and
 *  they are back in the wardrobe. */
export const PLAYABLE: readonly Kind[] = ['person'];
/** The fur, scales or sheet that they begin with. */
export const KIND_SKIN: Record<Kind, string> = {
  person: '#ffd9b8',
  cat: '#f2a54a',
  bear: '#8a5a3c',
  bunny: '#f4f1ea',
  fox: '#e8743b',
  mouse: '#a9afbd',
  dragon: '#63b864',
  ghost: '#eef2ff',
};
export const FURS = ['#f4f1ea', '#eef2ff', '#a9afbd', '#4a4d5a', '#f2a54a', '#e8743b', '#e6c08a', '#8a5a3c', '#63b864', '#8ec5ff', '#c9a6ff', '#ffb3c7'];

export const HATS = [
  'none',
  'cap',
  'tophat',
  'beanie',
  'cowboy',
  'crown',
  'viking',
  'chef',
  'party',
  'headphones',
  'flower',
  'propeller',
  'antenna',
  'hood',
  'helmet',
  'knight',
  'goggles',
  'bubble',
] as const;
export const FACES = ['smile', 'happy', 'cool', 'grumpy', 'surprised', 'sleepy', 'monocle', 'cat'] as const;
export const BACKS = ['none', 'cape', 'backpack', 'wings', 'jetpack', 'tail'] as const;
export const HAIRS = ['none', 'short', 'bob', 'long', 'ponytail', 'bun', 'spiky', 'curly', 'mohawk'] as const;
export const OUTFITS = ['plain', 'stripes', 'overalls', 'hoodie', 'suit', 'badge', 'dress', 'fur', 'robot', 'ranger', 'knight', 'diver', 'space'] as const;
export const SHAPES = ['normal', 'round', 'tall', 'small'] as const;

export interface Look {
  kind: Kind;
  skin: string;
  shirt: string;
  pants: string;
  accent: string;
  hair: (typeof HAIRS)[number];
  hairColor: string;
  outfit: (typeof OUTFITS)[number];
  hat: (typeof HATS)[number];
  face: (typeof FACES)[number];
  back: (typeof BACKS)[number];
  shape: (typeof SHAPES)[number];
}

export const SKINS = ['#ffd9b8', '#f0b98d', '#c98a5b', '#8d5a3a', '#5b3a29', '#9be37a', '#8ec5ff', '#d7a4ff', '#f4f1ea', '#ffb3c7'];
export const COLORS = ['#ff5d5d', '#ff9b42', '#ffd23f', '#63c74d', '#2fb8a6', '#3f8cff', '#7a5cff', '#e05cc8', '#f5efe6', '#6b7280', '#30343f', '#8a5a3c'];

export const HAIR_COLORS = ['#2b2028', '#5a3825', '#8a5a3c', '#c8843c', '#f2c14e', '#d9482b', '#d9d4e0', '#ff7ab8', '#3f8cff', '#2fb8a6', '#7a5cff'];

export const DEFAULT_LOOK: Look = {
  kind: 'person',
  skin: '#ffd9b8',
  shirt: '#3f8cff',
  pants: '#30343f',
  accent: '#ffd23f',
  hair: 'short',
  hairColor: '#5a3825',
  outfit: 'plain',
  hat: 'none',
  face: 'smile',
  back: 'none',
  shape: 'normal',
};

export const isColor = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

/** A valid look from anything, with the defaults for what is wrong. */
export function cleanLook(v: unknown, base: Look = DEFAULT_LOOK): Look {
  const o = (typeof v === 'object' && v ? v : {}) as Record<string, unknown>;
  const color = (k: 'skin' | 'shirt' | 'pants' | 'accent' | 'hairColor') => (isColor(o[k]) ? (o[k] as string) : base[k]);
  const one = <T extends string>(k: string, list: readonly T[], d: T): T => (list.includes(o[k] as T) ? (o[k] as T) : d);
  return {
    kind: one('kind', KINDS, base.kind),
    skin: color('skin'),
    shirt: color('shirt'),
    pants: color('pants'),
    accent: color('accent'),
    hair: one('hair', HAIRS, base.hair),
    hairColor: color('hairColor'),
    outfit: one('outfit', OUTFITS, base.outfit),
    hat: one('hat', HATS, base.hat),
    face: one('face', FACES, base.face),
    back: one('back', BACKS, base.back),
    shape: one('shape', SHAPES, base.shape),
  };
}

/** The look of a person or a bot: whoever was something that one can't be now is a person with the same clothes. */
export function ownLook(v: unknown): Look {
  const look = cleanLook(v);
  if (PLAYABLE.includes(look.kind)) return look;
  return { ...look, kind: 'person', skin: SKINS.includes(look.skin) ? look.skin : KIND_SKIN.person, hair: look.hair === 'none' ? 'short' : look.hair };
}

/** A look that somebody has put aside under a name, to wear it again. */
export interface Outfit {
  name: string;
  look: Look;
}
export const MAX_OUTFITS = 24;

export function randomLook(rnd: () => number = Math.random): Look {
  const pick = <T>(l: readonly T[]): T => l[Math.floor(rnd() * l.length)]!;
  const look: Look = {
    kind: 'person',
    skin: pick(SKINS.slice(0, 5)),
    shirt: pick(COLORS),
    pants: pick(COLORS),
    accent: pick(COLORS),
    hair: rnd() < 0.06 ? 'none' : pick(HAIRS),
    hairColor: pick(rnd() < 0.75 ? HAIR_COLORS.slice(0, 7) : HAIR_COLORS),
    outfit: pick(OUTFITS.slice(0, 7)),
    hat: rnd() < 0.55 ? 'none' : pick(HATS.slice(0, 12)),
    face: pick(FACES),
    back: rnd() < 0.7 ? 'none' : pick(BACKS),
    shape: pick(SHAPES),
  };
  const others = PLAYABLE.filter((k) => k !== 'person');
  if (!others.length) return look;
  const kind = pick(others);
  return rnd() < 0.15 ? { ...look, kind, skin: KIND_SKIN[kind], hair: 'none' } : look;
}

/** What a realm makes of a character: the same person, or bear, dressed for the place. Colours, face and build
 *  stay, so friends still know each other. */
const COSTUMES = {
  own: () => ({}),
  viking: () => ({ outfit: 'fur', hat: 'viking', back: 'cape' }),
  winter: () => ({ outfit: 'fur', hat: 'beanie' }),
  robot: () => ({ outfit: 'robot', hat: 'antenna', hair: 'none', skin: '#c3ccda' }),
  ranger: () => ({ outfit: 'ranger', hat: 'hood' }),
  worker: () => ({ outfit: 'overalls', hat: 'helmet' }),
  racer: () => ({ outfit: 'overalls', hat: 'helmet', back: 'none' }),
  pilot: () => ({ outfit: 'badge', hat: 'headphones', back: 'none' }),
  astronaut: () => ({ outfit: 'space', hat: 'bubble', back: 'backpack' }),
  knight: () => ({ outfit: 'knight', hat: 'knight' }),
  diver: () => ({ outfit: 'diver', hat: 'goggles', back: 'none' }),
  baker: () => ({ outfit: 'stripes', hat: 'chef' }),
  guest: (l) => ({ outfit: l.outfit === 'dress' ? 'dress' : 'suit' }),
} satisfies Record<string, (l: Look) => Partial<Look>>;
export type Costume = keyof typeof COSTUMES;
export const isCostume = (v: unknown): v is Costume => typeof v === 'string' && Object.hasOwn(COSTUMES, v);
export const dressed = (l: Look, c: Costume): Look => ({ ...l, ...(COSTUMES[c] as (l: Look) => Partial<Look>)(l) });

export const BOT_NAMES = [
  'Biscuit',
  'Professor Oats',
  'Turnip',
  'Sir Wobble',
  'Pixel',
  'Noodle',
  'Captain Beige',
  'Mochi',
  'Gizmo',
  'Pretzel',
  'Lady Static',
  'Waffles',
  'Bolt',
  'Pickle',
  'Dr. Maybe',
  'Zucchini',
];
