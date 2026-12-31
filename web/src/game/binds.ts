// Which key does what. A game and the code of the input know only the normal keys: a key that somebody chose is turned into
// the normal one as soon as it is pressed, and into its own name where it is shown.

/** What one can put on another key, by its normal key. */
export const ACTIONS = [
  { code: 'KeyW', name: 'W', label: 'Forward' },
  { code: 'KeyS', name: 'S', label: 'Back' },
  { code: 'KeyA', name: 'A', label: 'Left' },
  { code: 'KeyD', name: 'D', label: 'Right' },
  { code: 'Space', name: 'Space', label: 'Jump' },
  { code: 'ShiftLeft', name: 'Shift', label: 'Run' },
  { code: 'KeyC', name: 'C', label: 'Crouch' },
  { code: 'KeyE', name: 'E', label: 'Use, pick up' },
  { code: 'KeyQ', name: 'Q', label: 'Special' },
  { code: 'KeyR', name: 'R', label: 'Reload' },
  { code: 'KeyV', name: 'V', label: 'Look around (hold)' },
  { code: 'KeyF', name: 'F', label: 'Bow' },
  { code: 'KeyG', name: 'G', label: 'Wave' },
  { code: 'KeyH', name: 'H', label: 'Laugh' },
  { code: 'KeyJ', name: 'J', label: 'Dance' },
] as const;

export interface Key {
  code: string;
  /** What is written on it: that differs between keyboards. */
  name: string;
}
/** Only the actions that are not on their normal key. */
export type Binds = Readonly<Record<string, Key>>;

export const keyOf = (b: Binds, code: string): Key => (Object.hasOwn(b, code) ? b[code]! : ACTIONS.find((a) => a.code === code)!);

/** Letters that open something, everywhere. */
const TAKEN: Record<string, string> = {
  t: 'the chat',
  b: 'the emotes',
  o: 'the whole screen',
  l: 'who is here',
  m: 'the menu',
  p: 'your party and the pause',
  y: 'what others propose',
  n: 'what others propose',
  i: 'what others propose',
};
const NAMES: Record<string, string> = {
  Space: 'Space',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  ShiftLeft: 'Shift',
  ShiftRight: 'Right Shift',
};
const USABLE =
  /^(Key[A-Z]|Space|Shift(Left|Right)|Arrow(Up|Down|Left|Right)|Numpad\w+|Minus|Equal|Bracket(Left|Right)|Semicolon|Quote|Backquote|Backslash|IntlBackslash|Comma|Period|Slash)$/;

/** The letter that a key counts as. A keyboard without Latin letters goes by the place of the key. */
export const letterOf = (e: { code: string; key: string }): string =>
  /^[a-z]$/i.test(e.key) ? e.key.toLowerCase() : /^Key[A-Z]$/.test(e.code) ? e.code.slice(3).toLowerCase() : '';

/** The key that somebody pressed, or why it can't be chosen. */
export function choose(e: { code: string; key: string }): Key | string {
  const letter = letterOf(e);
  if (Object.hasOwn(TAKEN, letter)) return e.key.toUpperCase() + ' is for ' + TAKEN[letter];
  if (!USABLE.test(e.code)) return 'This key can’t be used here';
  const name = NAMES[e.code] ?? (e.code.startsWith('Numpad') ? 'Num ' + e.key : e.key.length === 1 ? e.key.toUpperCase() : e.code.replace(/^Key/, ''));
  return { code: e.code, name };
}

/** Puts an action on a key. What was there before gets the key that is free now. */
export function bind(b: Binds, action: string, key: Key): Binds {
  const old = keyOf(b, action);
  const other = ACTIONS.find((a) => a.code !== action && keyOf(b, a.code).code === key.code);
  const out: Record<string, Key> = { ...b, [action]: key };
  if (other) out[other.code] = { code: old.code, name: old.name };
  for (const a of ACTIONS) if (out[a.code]?.code === a.code) delete out[a.code];
  return out;
}

/** The normal key for one that was pressed. Nothing for a normal key whose action is somewhere else now. */
export function normal(b: Binds, code: string, letter = ''): { code: string; letter: string } {
  for (const a of ACTIONS)
    if (Object.hasOwn(b, a.code) && b[a.code]!.code === code) return { code: a.code, letter: a.name.length === 1 ? a.name.toLowerCase() : '' };
  // Reload goes by the letter, wherever that is on a keyboard.
  const l = letter === 'r' && Object.hasOwn(b, 'KeyR') ? '' : letter;
  return { code: Object.hasOwn(b, code) ? '' : code, letter: l };
}

/** "Hold E" with the key that E is now. */
export function rename(text: string, b: Binds): string {
  if (!Object.keys(b).length) return text;
  return text.replace(/\b(WASD|[WASDCEQRVFGHJ]|Space|Shift)\b/g, (w) =>
    w === 'WASD' ? [...w].map((c) => keyOf(b, 'Key' + c).name).join(' ') : keyOf(b, ACTIONS.find((a) => a.name === w)!.code).name,
  );
}

/** Reads what the browser kept. Anything odd in there is as if nobody had chosen it. */
export function readBinds(text: string | null): Binds {
  let b: Binds = {};
  try {
    const o = JSON.parse(text ?? '{}') as Record<string, Partial<Key> | null>;
    for (const { code } of ACTIONS) {
      const k = Object.hasOwn(o, code) ? o[code] : null;
      if (k && typeof k.code === 'string' && USABLE.test(k.code) && typeof k.name === 'string')
        b = { ...b, [code]: { code: k.code, name: k.name.slice(0, 14) } };
    }
  } catch {
    return {};
  }
  // Looking around came later. Who had already put something else on its key keeps that, and it gets a key that is free.
  if (!Object.hasOwn(b, 'KeyV') && Object.values(b).some((k) => k.code === 'KeyV')) {
    const free = ACTIONS.find((a) => a.code !== 'KeyV' && !ACTIONS.some((x) => keyOf(b, x.code).code === a.code));
    if (free) b = { ...b, KeyV: { code: free.code, name: free.name } };
  }
  // Two actions on one key: then none of it counts.
  return new Set(ACTIONS.map((a) => keyOf(b, a.code).code)).size === ACTIONS.length ? b : {};
}
