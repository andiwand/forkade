// The facts about a game that its script gives to defineGame: read once in a sandbox, and checked.
import type { Manifest, SettingDef, Settings } from '../shared/protocol.ts';
import { fits } from '../shared/devices.ts';
import { REALMS, isRealm } from '../shared/realms.ts';
import { TWO } from '../shared/teams.ts';
import { isColor, isCostume, randomLook } from '../shared/look.ts';
import { MODELS } from '../shared/models.ts';
import { Sandbox, ScriptError } from './sandbox.ts';

const text = (v: unknown, max: number, d = '') => (typeof v === 'string' ? v.trim().slice(0, max) : d);
const int = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.max(lo, Math.min(hi, v))) : d);
const TEAM_COLORS = ['#ff5d5d', '#3f8cff', '#63c74d', '#ffd23f'];
/** What one can choose in the settings of a game that can be played in several ways. */
export const SIDES = { alone: 'Everybody for themselves', together: 'All together', teams: 'In teams' };
type Mode = keyof typeof SIDES;

export function cleanManifest(raw: Record<string, unknown>): Manifest {
  const name = text(raw.name, 40);
  if (!name) throw new ScriptError('defineGame needs a name');
  if (!isRealm(raw.realm)) throw new ScriptError(`unknown realm "${String(raw.realm)}"; there are: ${Object.keys(REALMS).join(', ')}`);
  const players = (raw.players ?? {}) as Record<string, unknown>;
  const max = int(players.max, 1, 32, 8);
  const min = int(players.min, 1, max, 1);
  const own: Record<string, SettingDef> = {};
  for (const [k, v] of Object.entries((raw.settings ?? {}) as Record<string, SettingDef>).slice(0, 16)) {
    if (!v || !['number', 'boolean', 'choice'].includes(v.type) || v.default === undefined)
      throw new ScriptError(`setting "${k}" needs a type (number, boolean or choice) and a default`);
    if (v.type === 'choice' && !(Array.isArray(v.options) && v.options.includes(String(v.default))))
      throw new ScriptError(`setting "${k}" needs options that contain its default`);
    const n = (x: unknown) => typeof x === 'number' && Number.isFinite(x);
    if (typeof v.default !== (v.type === 'choice' ? 'string' : v.type) || (v.type === 'number' && !n(v.default)))
      throw new ScriptError(`the default of setting "${k}" is not a ${v.type}`);
    own[k.slice(0, 30)] = {
      type: v.type,
      label: text(v.label, 60, k),
      default: typeof v.default === 'string' ? v.default.slice(0, 40) : v.default,
      ...(v.type === 'choice' ? { options: v.options!.slice(0, 20).map((x) => String(x).slice(0, 40)) } : {}),
      ...(n(v.min) ? { min: v.min } : {}),
      ...(n(v.max) ? { max: v.max } : {}),
      ...(n(v.step) ? { step: v.step } : {}),
    };
  }
  const camera = ['third', 'first', 'top', 'side'].includes(raw.camera as string) ? (raw.camera as Manifest['camera']) : REALMS[raw.realm].camera;
  const named = (Array.isArray(raw.teams) ? raw.teams : []).slice(0, 4).map((t: Record<string, unknown>, i) => ({
    name: text(t?.name, 24, 'Team ' + (i + 1)),
    color: isColor(t?.color) ? (t.color as string) : TEAM_COLORS[i]!,
  }));
  const said = (Array.isArray(raw.modes) ? raw.modes : []).filter((x): x is Mode => typeof x === 'string' && Object.hasOwn(SIDES, x));
  const modes = said.length ? [...new Set(said)] : ([named.length ? ('teams' as const) : ('alone' as const)] as Mode[]);
  const teams = !modes.includes('teams') ? [] : named.length > 1 ? named : TWO;
  const controls = (Array.isArray(raw.controls) ? raw.controls : [])
    .slice(0, 10)
    .map((c: Record<string, unknown>) => ({ key: text(c?.key, 16), label: text(c?.label, 60) }))
    .filter((c) => c.key && c.label);
  return {
    name,
    about: text(raw.about, 400),
    realm: raw.realm,
    camera,
    costume: isCostume(raw.costume) ? raw.costume : REALMS[raw.realm].costume,
    players: { min, max, fill: int(players.fill, 0, max, Math.min(max, 6)) },
    duration: int(raw.duration, 0, 3600, 180),
    teams,
    modes,
    settings:
      modes.length > 1
        ? { sides: { type: 'choice', label: 'Who plays together', default: SIDES[modes[0]!], options: modes.map((x) => SIDES[x]) }, ...own }
        : own,
    controls,
    devices: fits(camera, controls, raw.devices),
    rating: raw.rating === 'everyone' ? 'everyone' : '12',
    lobby: raw.lobby === true,
    counts: int(raw.counts, 0, 60, 0),
    arcade: raw.arcade === true && raw.lobby !== true,
    endless: (raw.endless === true || raw.arcade === true) && raw.lobby !== true,
    scores: raw.scores === 'time' ? 'time' : 'points',
    tags: (Array.isArray(raw.tags) ? raw.tags : [])
      .slice(0, 6)
      .map((t) => text(t, 20))
      .filter(Boolean),
    author: text(raw.author, 24),
  };
}

/** The teams of a match: none when everybody plays for themselves, or all together. */
export function teamsOf(m: Manifest, s: Settings): Manifest['teams'] {
  return m.modes.length > 1 && s.sides !== SIDES.teams ? [] : m.teams;
}

/** The settings of a match: what was chosen where it is valid, and the defaults. */
export function cleanSettings(m: Manifest, chosen: unknown): Settings {
  const o = (typeof chosen === 'object' && chosen ? chosen : {}) as Record<string, unknown>;
  const out: Settings = {};
  for (const [k, d] of Object.entries(m.settings)) {
    const v = o[k];
    out[k] = d.default;
    if (d.type === 'number' && typeof v === 'number' && Number.isFinite(v)) out[k] = Math.max(d.min ?? -1e6, Math.min(d.max ?? 1e6, v));
    if (d.type === 'boolean' && typeof v === 'boolean') out[k] = v;
    if (d.type === 'choice' && typeof v === 'string' && d.options!.includes(v)) out[k] = v;
  }
  return out;
}

function askWithoutWorld(what: string, args: unknown[]): unknown {
  if (what === 'model') return aboutModel(String(args[0]));
  if (what === 'look') return randomLook();
  return null;
}

/** The size of a model, and whether it has a body. */
export function aboutModel(name: string): { size: [number, number, number]; solid: boolean } {
  const d = Object.hasOwn(MODELS, name) ? MODELS[name] : undefined;
  if (d) return { size: d.size, solid: !!d.solid };
  const like = Object.keys(MODELS).filter((k) => k.includes(name.slice(0, 3).toLowerCase()));
  throw new Error(`unknown model "${name}"` + (like.length ? `; similar: ${like.join(', ')}` : ''));
}

/** Loads a script and reads its manifest. Throws a ScriptError when it doesn't load. The story is for who works on the game, so it
 *  is not in the manifest, which every browser gets. */
export async function readManifest(code: string): Promise<{ manifest: Manifest; story: string; hooks: string[] }> {
  const box = await Sandbox.open(code, askWithoutWorld);
  try {
    const raw = JSON.parse(box.call('__manifest', '', 500)) as Record<string, unknown>;
    const story = text(raw.story, 4000)
      .split('\n')
      .map((l) => l.trim())
      .join('\n');
    return { manifest: cleanManifest(raw), story, hooks: raw.hooks as string[] };
  } finally {
    box.close();
  }
}
