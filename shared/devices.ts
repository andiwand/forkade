// What people play on, what the keys in the controls of a game mean, and how well a game fits each device.
import type { CameraMode } from './physics.ts';

export const DEVICES = ['phone', 'tablet', 'laptop', 'pc', 'gamepad'] as const;
export type Device = (typeof DEVICES)[number];
/** hard: it works, but others have it much easier. */
const FITS = ['hard', 'ok', 'good'] as const;
type Fit = (typeof FITS)[number];
export type Fits = Record<Device, Fit>;

/** What somebody sits at, and plays with. A browser can't tell a laptop from a PC. */
const MACHINES = ['phone', 'tablet', 'pc'] as const;
const HOWS = ['touch', 'keys', 'pad'] as const;
export type How = (typeof HOWS)[number];
export interface Plays {
  on: (typeof MACHINES)[number];
  with: How;
}
/** Checks what a browser says. */
export function cleanPlays(o: { on?: unknown; with?: unknown }): Plays | null {
  const on = MACHINES.find((v) => v === o.on);
  const how = HOWS.find((v) => v === o.with);
  return on && how ? { on, with: how } : null;
}
/** Which rating of a game counts for somebody. */
export const deviceOf = (p: Plays): Device => (p.with === 'pad' ? 'gamepad' : p.with === 'keys' ? 'pc' : p.on === 'pc' ? 'tablet' : p.on);

export interface Control {
  key: string;
  label: string;
}
export type Act = 'move' | 'jump' | 'sprint' | 'crouch' | 'use' | 'primary' | 'secondary' | 'drag' | 'ability' | 'reload' | 'emote' | 'pick' | `${number}`;
const NAMES: Record<string, Act> = {
  ...{ w: 'move', a: 'move', s: 'move', d: 'move', wasd: 'move', space: 'jump', shift: 'sprint', c: 'crouch', e: 'use', q: 'ability', r: 'reload' },
  ...{ f: 'emote', g: 'emote', h: 'emote', j: 'emote', click: 'primary', drag: 'drag', wheel: 'pick' },
};

/** What a key in `controls` stands for: "Hold E", "Right click", "1 2 3 4". Nothing for words such as "Walk". */
export function acts(key: string): Act[] {
  const k = key.toLowerCase();
  if (/right.?(click|mouse)/.test(k)) return ['secondary'];
  const found = k.split(/[^a-z0-9]+/).flatMap((w) => (/^[1-9]$/.test(w) ? (w as Act) : Object.hasOwn(NAMES, w) ? NAMES[w]! : []));
  return [...new Set(found)];
}

/** A guess from the controls. A game that knows better says so in `devices`. */
export function fits(camera: CameraMode, controls: Control[], own: unknown): Fits {
  const all = new Set(controls.flatMap((c) => acts(c.key)));
  const aims =
    (camera === 'third' || camera === 'first') &&
    controls.some((c) => acts(c.key).some((a) => a === 'primary' || a === 'secondary') && /\b(shoot|fire|aim|paint|splash)/i.test(c.label));
  const drags = all.has('drag');
  const buttons = [...all].filter((a) => a !== 'move' && a !== 'use').length;
  const guess: Fits = {
    phone: drags && buttons > 4 ? 'hard' : aims || drags || buttons > 4 ? 'ok' : 'good',
    tablet: aims || buttons > 6 ? 'ok' : 'good',
    laptop: aims || drags ? 'ok' : 'good',
    pc: 'good',
    gamepad: aims || drags || buttons > 6 ? 'ok' : 'good',
  };
  const said = (typeof own === 'object' && own ? own : {}) as Record<string, unknown>;
  for (const d of DEVICES) if (Object.hasOwn(said, d) && FITS.includes(said[d] as Fit)) guess[d] = said[d] as Fit;
  return guess;
}

/** One or two words for a round button. */
export function short(label: string): string {
  const s = label.split(/[,.:(]| or | the /)[0]!.trim();
  return s.length <= 10 ? s : s.split(' ')[0]!.slice(0, 10);
}

interface TouchButton {
  act: Act;
  text: string;
}
/** The buttons that a game needs on a touch screen. Walking, looking and things to use have their own place. jump: false when
 *  nobody can: then there is only a button for it when the game uses the key for something else. */
export function touchButtons(camera: CameraMode, controls: Control[], has: { gun: boolean; slots: boolean; jump?: boolean }): TouchButton[] {
  const out = new Map<Act, string>();
  for (const c of controls) {
    const does = acts(c.key);
    const parts = c.label.split(/,\s*/);
    does.forEach((a, i) => {
      if (['move', 'use', 'drag', 'sprint', 'jump', 'emote', 'pick'].includes(a) || out.has(a)) return;
      if (/^\d$/.test(a) && has.slots) return;
      out.set(a, does.length > 1 ? short(parts.length === does.length ? parts[i]! : a) : short(c.label));
    });
    // One emote alone is part of the game, such as a bow. The others are behind their own button.
    if (does.length === 1 && does[0] === 'emote' && c.key.trim().length === 1) out.set('emote', short(c.label));
  }
  if (has.gun) {
    if (!out.has('primary')) out.set('primary', 'Shoot');
    if (!out.has('reload')) out.set('reload', 'Reload');
  }
  // From above, a tap on the place itself is the click.
  if (camera === 'top') out.delete('primary');
  const jumps = (camera !== 'top' && has.jump !== false) || controls.some((c) => acts(c.key).includes('jump'));
  const order: Act[] = ['primary', 'jump', 'secondary', 'ability', 'emote', 'reload', 'crouch'];
  // A button that only this game has gets its own word: a helicopter goes "Up" with it.
  const jump = controls.find((c) => acts(c.key).join() === 'jump');
  if (jumps) out.set('jump', jump ? short(jump.label) : 'Jump');
  const rank = (a: Act) => (order.includes(a) ? order.indexOf(a) : 9);
  return [...out].map(([act, text]) => ({ act, text })).sort((a, b) => rank(a.act) - rank(b.act));
}

/** Why a button does nothing right now, for those that would do nothing. Each stays in its place, so that a thumb finds it again. */
export function idle(
  controls: Control[],
  hud: { off?: Record<string, string>; slots?: (Control & { active?: boolean; count?: number })[] },
  now: { near: boolean; ammo: number | null },
) {
  const why: { [act in Act]?: string } = {};
  const say = (key: string, text: string) => acts(key).forEach((a) => (why[a] ??= text));
  for (const [key, text] of Object.entries(hud.off ?? {})) say(key, text);
  // What one chooses from is only not chosen.
  for (const s of hud.slots ?? []) if (s.active === false && !/^\d$/.test(s.key)) say(s.key, s.count === 0 ? 'You have none left' : 'Not ready yet');
  if (now.ammo === 0) say('Click', 'Empty! No shots left');
  const use = controls.find((c) => acts(c.key).includes('use'));
  if (use && !now.near) say('E', 'Get closer first: ' + use.label[0]!.toLowerCase() + use.label.slice(1));
  return why;
}
