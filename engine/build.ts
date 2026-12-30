// Building by hand in the workshop: somebody moves a thing, and the script says so from then on. There are three ways, and the
// first one that does it and nothing else is taken: the call that makes just this thing, the numbers that put it there, and
// the list handmade of the game. Whether a way is right is not guessed: the changed script plays once, and nobody sees it.
import { parse, type AnyNode, type CallExpression, type ObjectExpression, type Property } from 'acorn';
import type { BuildChange, BuildThing } from '../shared/protocol.ts';
import { changed, origins, type Birth } from './origin.ts';
import { withoutTypes } from './types.ts';

/** What comes into the world with this script, up to the moment that somebody looks at. null: it goes wrong. */
export type Play = (code: string, other?: boolean) => Promise<Birth[] | null>;
type Hand = Record<string, unknown>;
type Edit = { from: number; to: number; text: string };
/** What can't be done, in words for who builds. */
export class Refused extends Error {}

const CHANCE = 'It stands somewhere else in each match, because the game places it by chance';
const round = (v: number, n = 100) => Math.round(v * n) / n + 0;

/** As somebody would write it. */
export function written(v: unknown): string {
  if (typeof v === 'number') return String(round(v, 1000));
  if (typeof v === 'string') return "'" + v.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n') + "'";
  if (Array.isArray(v)) return '[' + v.map(written).join(', ') + ']';
  if (v && typeof v === 'object') {
    const all = Object.entries(v).filter(([, x]) => x !== undefined);
    return all.length ? '{ ' + all.map(([k, x]) => (/^[a-z_$][\w$]*$/i.test(k) ? k : written(k)) + ': ' + written(x)).join(', ') + ' }' : '{}';
  }
  return String(v);
}
/** What a text of plain values stands for, or undefined when it is more than that. */
function plain(n: AnyNode | null | undefined): unknown {
  if (!n) return undefined;
  if (n.type === 'Literal') return n.value;
  if (n.type === 'UnaryExpression' && n.operator === '-') {
    const v = plain(n.argument);
    return typeof v === 'number' ? -v : undefined;
  }
  if (n.type === 'ArrayExpression') {
    const all = n.elements.map(plain);
    return all.includes(undefined) ? undefined : all;
  }
  if (n.type !== 'ObjectExpression') return undefined;
  const out: Hand = {};
  for (const p of n.properties) {
    const v = p.type === 'Property' && !p.computed ? plain(p.value) : undefined;
    if (v === undefined) return undefined;
    out[keyOf(p as Property)] = v;
  }
  return out;
}
const keyOf = (p: Property) => String('name' in p.key ? p.key.name : 'value' in p.key ? p.key.value : '');
const prop = (o: ObjectExpression, name: string) => o.properties.find((p): p is Property => p.type === 'Property' && !p.computed && keyOf(p) === name);

/** Every node with the ones around it, the nearest first. */
function visit(n: AnyNode, f: (n: AnyNode, around: AnyNode[]) => void, around: AnyNode[] = []) {
  f(n, around);
  const inner = [n, ...around];
  for (const v of Object.values(n) as unknown[])
    for (const x of Array.isArray(v) ? v : [v]) if (x && typeof x === 'object' && 'type' in x) visit(x as AnyNode, f, inner);
}

/** A script, as somebody who builds sees it. */
class Text {
  readonly code: string;
  readonly js: string;
  readonly def: ObjectExpression;
  private ast: AnyNode;
  constructor(code: string) {
    this.code = code;
    const { code: js, wrong } = withoutTypes(code);
    if (wrong) throw new Refused('First the mistake in the code has to go: ' + wrong);
    this.js = js;
    try {
      this.ast = parse(js, { ecmaVersion: 'latest', sourceType: 'script', locations: true });
    } catch (e) {
      throw new Refused('First the mistake in the code has to go: ' + (e as Error).message);
    }
    let def: ObjectExpression | null = null;
    visit(this.ast, (n) => {
      if (n.type === 'CallExpression' && n.callee.type === 'Identifier' && n.callee.name === 'defineGame' && n.arguments[0]?.type === 'ObjectExpression')
        def ??= n.arguments[0];
    });
    if (!def) throw new Refused('This only works when the game stands right in defineGame({ ... })');
    this.def = def;
  }
  /** The list handmade: each entry with its place in the text. */
  hands(): { from: number; to: number; hand: Hand }[] {
    const list = prop(this.def, 'handmade')?.value;
    if (list?.type !== 'ArrayExpression') return [];
    return list.elements.flatMap((e) => {
      const hand = plain(e) as Hand | undefined;
      return e && hand && typeof hand === 'object' ? [{ from: e.start, to: e.end, hand }] : [];
    });
  }
  /** One more entry, or the list with its first one. */
  append(hand: Hand): string {
    const p = prop(this.def, 'handmade');
    if (p) {
      if (p.value.type !== 'ArrayExpression') throw new Refused('handmade has to be a plain list in the code');
      const last = p.value.elements.at(-1);
      const at = last ? last.end : p.value.start + 1;
      return changed(this.code, [{ from: at, to: at, text: (last ? ',' : '') + '\n    ' + written(hand) + (last ? '' : ',\n  ') }]);
    }
    const last = this.def.properties.at(-1);
    const at = last ? last.end : this.def.start + 1;
    // A comma in a comment is none.
    const comma = last ? /^(?:\s|\/\/[^\n]*\n|\/\*[^]*?\*\/)*,/.exec(this.js.slice(at, this.def.end)) : null;
    const from = at + (comma?.[0].length ?? 0);
    const text = '\n\n  /** Built by hand in the workshop. */\n  handmade: [\n    ' + written(hand) + ',\n  ],';
    return changed(this.code, [{ from, to: from, text: (last && from === at ? ',' : '') + text }]);
  }
  /** Without what stands there, and without the empty line that would stay. */
  without(from: number, to: number, comma = false): string {
    if (comma) {
      const next = /^\s*,/.exec(this.js.slice(to));
      if (next) to += next[0].length;
    }
    const line = this.code.lastIndexOf('\n', from - 1) + 1;
    const end = this.code.indexOf('\n', to);
    if (end >= 0 && !this.code.slice(line, from).trim() && !this.code.slice(to, end).trim()) [from, to] = [line, end + 1];
    return changed(this.code, [{ from, to, text: '' }]);
  }
  /** The call at a line and column, with the text around it. */
  call([line, column]: [number, number]): { call: CallExpression; around: AnyNode[] } | null {
    let at = 0;
    for (let l = 1; l < line; l++) at = this.js.indexOf('\n', at) + 1;
    at += column - 1;
    let best: { call: CallExpression; around: AnyNode[]; far: number } | null = null;
    visit(this.ast, (n, around) => {
      if (n.type !== 'CallExpression' || at < n.start || at > n.end) return;
      const name = n.callee.type === 'MemberExpression' && 'name' in n.callee.property ? n.callee.property.name : '';
      if (name !== 'spawn') return;
      const far = Math.abs(n.callee.end - at);
      if (far < (best?.far ?? 30)) best = { call: n, around, far };
    });
    return best;
  }
}

const near = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]!) < 0.02);
const look = (b: Birth) => [b.kind, ...b.pos.map((v) => round(v)), round(b.turn), ...b.size.map((v) => round(v)), b.hidden].join(' ');

export class Builder {
  private play: Play;
  private code = '';
  private births: Birth[] = [];
  /** What stands at the same place in another match as well. */
  private sure = new Set<string>();
  private traces: Awaited<ReturnType<typeof origins>> | null = null;
  /** Numbers that count something, although nobody could tell from the text. */
  private bad = new Set<number>();

  constructor(play: Play) {
    this.play = play;
  }

  /** Looks at a script once. */
  private async read(code: string) {
    if (this.code === code) return;
    const [births, other] = [await this.play(code), await this.play(code, true)];
    if (!births || !other) throw new Refused('The game has to run without mistakes first');
    this.births = births;
    this.sure = new Set(other.map((b) => b.was));
    this.traces = null;
    this.code = code;
  }
  private find(id: number): Birth {
    const b = this.births.find((x) => x.id === id);
    if (!b) throw new Refused('The game makes this while it is played, so it has no place of its own');
    return b;
  }
  private fixed = (b: Birth) => this.sure.has(b.was);
  private entry(text: Text, b: Birth) {
    const mine = b.calls.length ? undefined : b.how;
    return text.hands().find(({ hand }) => (hand.was === undefined ? !!mine && written(hand) === written(mine) : hand.was === b.was));
  }

  /** Finds out beforehand what takes long. */
  async ready(code: string) {
    await this.read(code);
    await this.trace();
  }
  private trace = async () => (this.traces ??= await origins(new Text(this.code).js, (c) => this.play(c), this.births, this.bad));

  /** What there is to say about a thing. all: what else goes along when its numbers change. */
  async about(code: string, id: number): Promise<BuildThing> {
    await this.read(code);
    const b = this.find(id);
    const text = new Text(code);
    const hand = this.entry(text, b);
    const line = hand ? text.code.slice(0, hand.from).split('\n').length : (b.calls[0]?.[0] ?? 0);
    const chance = !this.fixed(b) && !hand;
    let all: number[] = [];
    if (!hand && !chance) {
      for (const list of await this.numbers(b, [b.pos[0] + 0.37, b.pos[1], b.pos[2] + 0.41], b.turn, b.size)) {
        const now = await this.play(changed(code, list));
        if (!now) continue;
        const ids = this.differ(now);
        if (ids.includes(id)) all = !all.length || ids.length < all.length ? ids : all;
      }
    }
    return { id, line, chance, all, new: !b.calls.length && !!hand };
  }

  /** The script with all these changes, or with none of them. */
  async all(code: string, list: BuildChange[]): Promise<string> {
    await this.read(code);
    // A line that goes takes its number with it, so the names count.
    const named = list.map((c) => ({ c, b: 'id' in c ? this.find(c.id) : null }));
    for (const { c, b } of named) {
      await this.read(code);
      const same = b && (this.births.find((x) => x.id === b.id && x.was === b.was) ?? this.births.find((x) => x.was === b.was && x.kind === b.kind));
      if (b && !same) continue;
      code = await this.change(code, 'id' in c ? { ...c, id: same!.id } : c);
    }
    return code;
  }

  /** The script with this change. */
  private async change(code: string, c: BuildChange): Promise<string> {
    if ('add' in c) {
      let add = c.add as Hand;
      if (c.like !== undefined) {
        await this.read(code);
        const b = this.find(c.like);
        const { was: _, ...hand } = this.entry(new Text(code), b)?.hand ?? {};
        add = { ...b.how, ...hand, ...add };
      }
      const next = new Text(code).append(add);
      if (!(await this.play(next))) throw new Refused('That can not stand there');
      return next;
    }
    await this.read(code);
    const b = this.find(c.id);
    const text = new Text(code);
    const pos = c.pos ? c.pos.map((v) => round(v)) : b.pos;
    const turn = c.turn === undefined ? b.turn : round(c.turn);
    const size = c.size ? c.size.map((v) => round(v)) : b.size;
    const set: Hand = {
      ...(c.pos ? { pos } : {}),
      ...(c.turn === undefined ? {} : { turn }),
      ...(c.size ? { size } : {}),
      ...(c.color === undefined ? {} : { color: c.color }),
    };
    /** Does it do what it shall, and leaves alone what always stands at the same place? */
    const right = async (next: string, alone = true) => {
      const now = await this.play(next);
      if (!now) return false;
      if (c.gone) {
        const there = now.filter((x) => !x.hidden && x.kind === b.kind && near(x.pos, b.pos)).length;
        const before = this.births.filter((x) => !x.hidden && x.kind === b.kind && near(x.pos, b.pos)).length;
        return there < before && (!alone || this.others(now, b) === 0);
      }
      const done = now.some((x) => x.kind === b.kind && near(x.pos, pos) && near(x.size, size) && Math.abs(((x.turn - turn + 540) % 360) - 180) < 0.1);
      return done && (!alone || this.others(now, b) === 0);
    };
    const hand = this.entry(text, b);
    if (hand) {
      const { from, to } = hand;
      const next =
        c.gone && hand.hand.was === undefined
          ? text.without(from, to, true)
          : changed(code, [{ from, to, text: written(c.gone ? { was: b.was, gone: true } : { ...hand.hand, ...set }) }]);
      if (await right(next, false)) return next;
      throw new Refused('The game puts it back');
    }
    if (c.all && (c.pos || c.turn !== undefined || c.size))
      for (const list of await this.numbers(b, pos, turn, size)) {
        const next = changed(code, list);
        if (await right(next, false)) return next;
      }
    const call = this.births.filter((x) => String(x.calls[0]) === String(b.calls[0])).length === 1 && b.calls[0] ? text.call(b.calls[0]) : null;
    const direct = call && this.direct(text, call.call, call.around, set, !!c.gone);
    if (direct && (await right(direct))) return direct;
    if (!this.fixed(b)) throw new Refused(CHANCE);
    if (!c.gone && c.color === undefined)
      for (const list of await this.numbers(b, pos, turn, size)) {
        const next = changed(code, list);
        if (await right(next)) return next;
      }
    const next = text.append(c.gone ? { was: b.was, gone: true } : { was: b.was, ...set });
    if (await right(next, false)) return next;
    throw new Refused('The game puts it back');
  }

  /** In the call that makes only this thing. */
  private direct(text: Text, call: CallExpression, around: AnyNode[], set: Hand, gone: boolean): string | null {
    if (gone) {
      const [line, block] = around;
      return line?.type === 'ExpressionStatement' && block?.type === 'BlockStatement' ? text.without(line.start, line.end) : null;
    }
    const o = call.arguments[0];
    if (o?.type !== 'ObjectExpression' || call.arguments.length !== 1) return null;
    const list: Edit[] = [];
    for (const [k, v] of Object.entries(set)) {
      const p = prop(o, k);
      if (p && plain(p.value) === undefined) return null;
      const last = o.properties.at(-1);
      // What comes in with three dots may say something else about it.
      if (!p && (!last || o.properties.some((x) => x.type === 'SpreadElement'))) return null;
      list.push(p ? { from: p.value.start, to: p.value.end, text: written(v) } : { from: last!.end, to: last!.end, text: ', ' + k + ': ' + written(v) });
      if (p?.shorthand) return null;
    }
    // At the same place they stay in their order.
    const ends = list.filter((e) => e.from === e.to);
    return changed(text.code, [...list.filter((e) => e.from !== e.to), ...(ends[0] ? [{ ...ends[0], text: ends.map((e) => e.text).join('') }] : [])]);
  }

  /** Other numbers, with which it would stand there. Several ways, when more than one number has to do with it. */
  private async numbers(b: Birth, pos: number[], turn: number, size: number[]): Promise<Edit[][]> {
    const { nums, pulls } = await this.trace();
    let ways: Edit[][] = [[]];
    const want = [...pos, turn, ...size];
    const is = [...b.pos, b.turn, ...b.size];
    const at = this.births.indexOf(b);
    for (let k = 0; k < 7; k++) {
      const more = want[k]! - is[k]!;
      if (Math.abs(more) < 0.005) continue;
      const list = pulls(at, k);
      ways = ways.flatMap((w) =>
        list.flatMap(({ num, by }) => {
          const n = nums[num]!;
          // One number can't go two ways.
          if (w.some((e) => e.from === n.from)) return [];
          return [[...w, { from: n.from, to: n.to, text: String(round(n.value + more / by, Math.abs(Math.abs(by) - 1) < 1e-3 ? 100 : 1000)) }]];
        }),
      );
    }
    return ways[0]?.length ? ways.slice(0, 4) : [];
  }

  /** The things that are not as before, of those that always stand at the same place. */
  private differ(now: Birth[]): number[] {
    const left = new Map<string, number>();
    for (const x of now) left.set(look(x), (left.get(look(x)) ?? 0) + 1);
    return this.births.flatMap((x) => {
      const n = left.get(look(x)) ?? 0;
      left.set(look(x), n - 1);
      return n > 0 || !this.fixed(x) ? [] : [x.id];
    });
  }
  /** How many others are not as before. What is made with the same words at the same place is the same for who builds. */
  private others = (now: Birth[], b: Birth) => this.differ(now).filter((id) => id !== b.id && this.find(id).was !== b.was).length;
}
