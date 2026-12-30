// What a script says to the players is copied field by field: only what the browsers know, with the
// right types and in a sensible size. Nothing else of a script's objects gets out of the room.
import { isColor } from '../shared/look.ts';
import { ACTS, type Act } from '../shared/protocol.ts';
import type { GameEvent, GreyView, Hud, Tone, WorldView } from '../shared/protocol.ts';
import { MUSIC, PATTERNS, TUNES } from '../shared/models.ts';
import { STYLES } from '../shared/realms.ts';
import type { CameraMode, Vec3 } from '../shared/physics.ts';
import type { Weapon } from './actors.ts';

type Raw = Record<string, unknown>;
const LIMIT = 1e5;
/** A number to calculate with, kept in the size of a world. */
export const finite = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-LIMIT, Math.min(LIMIT, v)) : d);
/** A number that counts or names something. It must never be cut: -1 is none. */
export const count = (v: unknown) => (Number.isSafeInteger(v) && (v as number) >= 0 ? (v as number) : -1);
export const vec = (v: unknown): Vec3 => {
  const a = Array.isArray(v) ? v : [];
  return [finite(a[0]), finite(a[1]), finite(a[2])];
};
/** Rounded, so that messages stay short. */
export const r2 = (v: number) => Math.round(v * 100) / 100;
export const r3 = (v: number) => Math.round(v * 1000) / 1000;
export const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
const within = (v: unknown, lo: number, hi: number, d: number) => Math.max(lo, Math.min(hi, finite(v, d)));
/** Text out of whatever a script gives, also when it can't be made into text. */
export const words = (v: unknown, max: number): string => (['string', 'number', 'boolean'].includes(typeof v) ? String(v).slice(0, max) : '');
const isMode = (v: unknown): v is CameraMode => ['third', 'first', 'top', 'side'].includes(v as string);
const plain = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});

export function cleanEvent(raw: unknown): GameEvent | null {
  const o = plain(raw);
  const color = isColor(o.color) ? { color: o.color } : {};
  switch (o.e) {
    case 'sound':
      return { e: 'sound', n: words(o.n, 24), ...(o.p ? { p: vec(o.p) } : {}), v: within(o.v, 0, 2, 1) };
    case 'fx':
      return { e: 'fx', n: words(o.n, 24), p: vec(o.p), size: within(o.size, 0.05, 30, 1), ...color, ...(o.to ? { to: vec(o.to) } : {}) };
    case 'banner':
      return { e: 'banner', text: words(o.text, 120), sub: words(o.sub, 200), secs: within(o.secs, 0.3, 20, 2.5), ...color };
    case 'feed':
      return { e: 'feed', text: words(o.text, 200) };
    case 'tip':
      return { e: 'tip', text: words(o.text, 200) };
    case 'shake':
      return { e: 'shake', v: within(o.v, 0, 2, 0.4) };
    case 'act':
      return ACTS.includes(o.n as Act) && Number.isInteger(o.id)
        ? { e: 'act', id: o.id as number, n: o.n as Act, ...(o.secs ? { secs: within(o.secs, 0.05, 10, 0.5) } : {}) }
        : null;
    case 'ui':
      return { e: 'ui', panel: words(o.panel, 20), arg: words(o.arg, 100) };
    case 'camera': {
      if (!o.cam) return { e: 'camera', cam: null };
      const c = plain(o.cam);
      return {
        e: 'camera',
        cam: {
          ...(isMode(c.mode) ? { mode: c.mode } : {}),
          ...(c.at ? { at: vec(c.at) } : {}),
          ...(c.to ? { to: vec(c.to) } : {}),
          ...(c.fov ? { fov: within(c.fov, 15, 110, 62) } : {}),
          ...(Number.isInteger(c.follow) ? { follow: c.follow as number, back: within(c.back, 0.5, 30, 3), up: within(c.up, 0, 30, 0) } : {}),
        },
      };
    }
    case 'synth':
      return {
        e: 'synth',
        ...(o.p ? { p: vec(o.p) } : {}),
        v: within(o.v, 0, 2, 1),
        tones: (Array.isArray(o.tones) ? o.tones : []).slice(0, 24).map((t: unknown): Tone => {
          const x = plain(t);
          return {
            from: within(x.from, 20, 12000, 440),
            ...(x.to !== undefined ? { to: within(x.to, 20, 12000, 440) } : {}),
            ...(x.secs !== undefined ? { secs: within(x.secs, 0.01, 6, 0.2) } : {}),
            ...(x.at !== undefined ? { at: within(x.at, 0, 10, 0) } : {}),
            ...(x.volume !== undefined ? { volume: within(x.volume, 0, 2, 1) } : {}),
            ...(['sine', 'square', 'triangle', 'sawtooth', 'noise'].includes(x.type as string) ? { type: x.type as Tone['type'] } : {}),
            ...(x.hold ? { hold: true } : {}),
          };
        }),
      };
  }
  return null;
}

/** The world without colour. The cells begin with 0. */
export function cleanGrey(raw: unknown): Omit<GreyView, 'cells'> | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = plain(raw);
  const side = (v: unknown) => Math.floor(within(v, 1, 64, 1));
  return {
    at: vec(o.at),
    nx: side(o.nx),
    nz: side(o.nz),
    cell: within(o.cell, 0.5, 8, 2),
    flowers: (Array.isArray(o.flowers) ? o.flowers : []).filter(isColor).slice(0, 12) as string[],
    bare: (Array.isArray(o.bare) ? o.bare : []).slice(0, 200).map((b: unknown) => vec(b).map((x) => Math.round(x * 10) / 10) as Vec3),
  };
}

type Check = (v: unknown) => boolean;
const num: Check = (v) => typeof v === 'number' && Math.abs(v) <= LIMIT;
const bool: Check = (v) => typeof v === 'boolean';
const oneOf =
  (list: readonly unknown[]): Check =>
  (v) =>
    list.includes(v);
const place: Check = (v) => Array.isArray(v) && v.length === 3 && v.every(num);
const WORLD: Record<string, Check | Record<string, Check>> = {
  fog: { color: isColor, near: num, far: num },
  sky: { top: isColor, bottom: isColor, stars: bool, clouds: bool, aurora: bool },
  sun: { color: isColor, intensity: num, dir: place },
  ambient: { sky: isColor, ground: isColor, intensity: num },
  ground: { color: isColor, pattern: oneOf(PATTERNS), on: bool },
  water: { on: bool, color: isColor, level: num, waves: num, flow: num },
  music: { style: oneOf(MUSIC), tune: oneOf(TUNES), tempo: num, energy: num, key: num },
  air: oneOf(['none', 'dust', 'fireflies', 'rain', 'snow', 'leaves', 'bubbles']),
  style: oneOf(STYLES),
  camera: isMode,
  exposure: num,
  wind: place,
  rock: num,
  height: num,
  // Radians a second.
  follow: (v) => num(v) && (v as number) >= 0 && (v as number) <= 6,
  // Seconds.
  fade: (v) => num(v) && (v as number) >= 0 && (v as number) <= 300,
};

/** The parts of a world that a script may change. What is wrong is left out and told. */
export function cleanWorld(raw: unknown, wrong: (text: string) => void): WorldView {
  const out: Raw = {};
  for (const [k, v] of Object.entries(plain(raw))) {
    const check = Object.hasOwn(WORLD, k) ? WORLD[k]! : null;
    if (!check) wrong('unknown property "' + k.slice(0, 30) + '"');
    else if (typeof check === 'function') {
      if (check(v)) out[k] = v;
      else wrong(k === 'style' ? 'the styles are ' + STYLES.join(', ') : k + ' has a wrong value');
    } else if (k === 'music' && v === null) out[k] = null;
    else {
      const part: Raw = {};
      for (const [x, y] of Object.entries(plain(v))) {
        if (y === undefined || y === null) continue;
        if (Object.hasOwn(check, x) && check[x]!(y)) part[x] = y;
        else wrong(k + '.' + x.slice(0, 30) + ' is unknown or has a wrong value');
      }
      out[k] = part;
    }
  }
  return out as WorldView;
}

export function cleanWeapon(v: unknown): Weapon | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  return {
    ...o,
    kind: o.kind === 'gun' || o.kind === 'bow' ? o.kind : 'melee',
    model: typeof o.model === 'string' ? o.model.slice(0, 40) : null,
    damage: finite(o.damage),
    range: Math.max(0.5, Math.min(200, finite(o.range, 2))),
    cooldown: Math.max(0.05, finite(o.cooldown, 0.5)),
    spread: Math.max(0, finite(o.spread)),
    pellets: Math.max(1, Math.min(16, Math.round(finite(o.pellets, 1)))),
    push: finite(o.push),
    stun: finite(o.stun),
    auto: !!o.auto,
  };
}

export function cleanHud(v: unknown): Hud {
  if (!v || typeof v !== 'object') return {};
  const o = v as Hud;
  const h: Hud = {};
  if (typeof o.objective === 'string') h.objective = o.objective.slice(0, 200);
  if (Array.isArray(o.lines)) h.lines = o.lines.slice(0, 12).map((l) => words(l, 100));
  if (Array.isArray(o.bars))
    h.bars = o.bars.slice(0, 6).map((b) => ({
      label: words(b?.label, 30),
      value: finite(b?.value),
      max: finite(b?.max, 100) || 1,
      color: isColor(b?.color) ? b.color : '#63c74d',
    }));
  if (Array.isArray(o.slots))
    h.slots = o.slots.slice(0, 9).map((s) => ({
      key: words(s?.key, 12),
      label: words(s?.label, 20),
      ...(typeof s?.active === 'boolean' ? { active: s.active } : {}),
      ...(isColor(s?.color) ? { color: s.color } : {}),
      ...(typeof s?.count === 'number' ? { count: s.count } : {}),
    }));
  if (Array.isArray(o.keys)) h.keys = o.keys.slice(0, 8).map((k) => ({ key: words(k?.key, 12), label: words(k?.label, 40) }));
  if (o.off && typeof o.off === 'object')
    h.off = Object.fromEntries(
      Object.entries(o.off)
        .filter(([, why]) => why)
        .slice(0, 8)
        .map(([key, why]) => [words(key, 12), words(why, 80)]),
    );
  if (typeof o.crosshair === 'boolean') h.crosshair = o.crosshair;
  if (Array.isArray(o.draw))
    h.draw = o.draw.slice(0, 40).map((d) => ({
      kind: d?.kind === 'box' || d?.kind === 'circle' ? d.kind : 'text',
      x: r2(finite(d?.x)),
      y: r2(finite(d?.y)),
      ...(typeof d?.w === 'number' ? { w: r2(d.w) } : {}),
      ...(typeof d?.h === 'number' ? { h: r2(d.h) } : {}),
      ...(typeof d?.size === 'number' ? { size: r2(d.size) } : {}),
      ...(d?.text !== undefined ? { text: words(d.text, 200) } : {}),
      ...(isColor(d?.color) ? { color: d.color } : {}),
      ...(d?.align === 'left' || d?.align === 'right' ? { align: d.align } : {}),
    }));
  if (typeof o.dark === 'number') h.dark = Math.max(0, Math.min(1, o.dark));
  return h;
}
