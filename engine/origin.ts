// Which numbers of a script put a thing where it is? Nobody can read that from the text: they go through loops, tables and
// helpers. So the script runs again with every number a tiny bit larger, each by an amount of its own. How far a thing has
// moved then says which numbers it hangs on, and how much.
import { parse, type AnyNode } from 'acorn';

/** A number in the text: where it stands, and what it is. A minus before it belongs to it. */
export interface Num {
  from: number;
  to: number;
  value: number;
  line: number;
}
/** A thing when it was made. calls: line and column of each call in the script, from the inside out. */
export interface Birth {
  id: number;
  kind: string;
  pos: [number, number, number];
  turn: number;
  size: [number, number, number];
  calls: [number, number][];
  /** What the script has said about it. */
  how: Record<string, unknown>;
  /** What the list handmade calls it: its kind and the place that the script has given it. */
  was: string;
  hidden: boolean;
}
/** This number, and how much further the value goes when the number is one more. */
export interface Pull {
  num: number;
  by: number;
}

/** What only whole numbers are good for. */
const COUNTS = new Set(['length', 'count', 'laps', 'rounds', 'players', 'min', 'max', 'fill', 'duration', 'counts', 'seed', 'most', 'every']);
const COMPARES = new Set(['%', '===', '!==', '==', '!=', '<', '>', '<=', '>=', '|', '&', '^', '<<', '>>', '>>>']);

/** The numbers that can be a little larger without anything else happening. Types have to be out already. */
export function numbers(code: string): Num[] {
  const ast = parse(code, { ecmaVersion: 'latest', sourceType: 'script', locations: true });
  const out: Num[] = [];
  const named = new Map<string, Num[]>();
  const counted = new Set<string>();
  const add = (n: AnyNode, value: number, counts: boolean) => {
    if (!counts) out.push({ from: n.start, to: n.end, value, line: n.loc!.start.line });
  };
  /** counts: here it counts something, or chooses. */
  const walk = (n: AnyNode, counts: boolean): void => {
    if (n.type === 'Literal') return void (typeof n.value === 'number' && add(n, n.value, counts));
    if (n.type === 'UnaryExpression' && n.operator === '-' && n.argument.type === 'Literal' && typeof n.argument.value === 'number')
      return add(n, -n.argument.value, counts);
    if (n.type === 'Identifier' && counts) counted.add(n.name);
    const before = out.length;
    for (const [k, v] of Object.entries(n) as [string, unknown][]) {
      if (k === 'loc') continue;
      let c = counts;
      if (n.type === 'MemberExpression') c = k === 'property' && n.computed;
      else if (n.type === 'ForStatement') c = k !== 'body';
      else if (n.type === 'BinaryExpression' && COMPARES.has(n.operator)) c = true;
      else if (n.type === 'UpdateExpression' || (n.type === 'SwitchCase' && k === 'test')) c = true;
      else if (n.type === 'Property') c = k === 'key' ? n.computed : 'name' in n.key && COUNTS.has(n.key.name);
      else if (n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression' || n.type === 'BlockStatement') c = false;
      for (const [i, x] of (Array.isArray(v) ? v : [v]).entries()) {
        if (!x || typeof x !== 'object' || !('type' in x)) continue;
        let own = c;
        if (n.type === 'CallExpression' && k === 'arguments') {
          const f = n.callee.type === 'MemberExpression' && 'name' in n.callee.property ? n.callee.property.name : 'name' in n.callee ? n.callee.name : '';
          own = (f === 'scatter' && i === 1) || ['randInt', 'Array', 'slice', 'splice', 'repeat', 'at', 'toFixed', 'padStart'].includes(f);
        }
        walk(x as AnyNode, own);
      }
    }
    if (n.type === 'VariableDeclarator' && n.id.type === 'Identifier' && n.init?.type !== 'FunctionExpression' && n.init?.type !== 'ArrowFunctionExpression')
      named.set(n.id.name, [...(named.get(n.id.name) ?? []), ...out.slice(before)]);
  };
  walk(ast, false);
  const not = new Set([...counted].flatMap((name) => (named.get(name) ?? []).filter((_, __, all) => all.length === 1)));
  return out.filter((n) => !not.has(n));
}

/** The text with other numbers in some places. */
export function changed(code: string, list: { from: number; to: number; text: string }[]): string {
  let out = '';
  let at = 0;
  for (const c of [...list].sort((a, b) => a.from - b.from)) {
    out += code.slice(at, c.from) + c.text;
    at = c.to;
  }
  return out + code.slice(at);
}

/** So many milliseconds it looks for numbers that count. Without all of them there are other ways to build. */
const LONGEST = 500;
/** So much larger is a number at most: far more than what counting loses, and far too little for anything to happen. */
const BIT = 1e-6;
/** Always more and never less, so that Math.floor still gives the same. */
const bits = (n: number, seed: number) =>
  Array.from({ length: n }, () => {
    seed = (seed * 48271) % 2147483647;
    return BIT * (0.2 + 0.8 * (seed / 2147483647));
  });

const same = (a: Birth, b: Birth | undefined) => !!b && a.id === b.id && a.kind === b.kind && Math.hypot(...a.pos.map((v, i) => v - b.pos[i]!)) < 0.01;

/** Tells the numbers behind the place of a thing, its turn and its size: pulls(which, k), with k 0 to 2 for the place, 3 for the turn and 4 to 6
 *  for the size. births: what the script makes as it is. run: what it makes with another text, or null when that goes wrong. bad: numbers, by
 *  their order in the text, that count something. What is found out about them is put there, for the next time. */
export async function origins(
  code: string,
  run: (code: string) => Promise<Birth[] | null>,
  births: Birth[],
  bad: Set<number>,
): Promise<{ nums: Num[]; pulls: (which: number, k: number) => Pull[] }> {
  const all = numbers(code);
  let nums = all.filter((_, i) => !bad.has(i));
  const [one, two] = [bits(all.length, 11), bits(all.length, 4242)];
  const at = new Map(all.map((n, i) => [n, i]));
  const attempt = async (list: Num[], by: number[]) => {
    const got = await run(
      changed(
        code,
        list.map((n) => ({ ...n, text: String(n.value + by[at.get(n)!]!) })),
      ),
    );
    return got && births.every((b, i) => same(b, got[i])) ? got : null;
  };
  // Some numbers do count, and nobody sees it from outside. They are looked for, and left out.
  const until = Date.now() + LONGEST;
  const good = async (list: Num[]): Promise<Num[]> => {
    if (!list.length || Date.now() > until) return [];
    if (await attempt(list, one)) return list;
    if (list.length === 1) return [];
    const half = list.length >> 1;
    return [...(await good(list.slice(0, half))), ...(await good(list.slice(half)))];
  };
  let a = await attempt(nums, one);
  if (!a) {
    nums = await good(nums);
    for (const n of all) if (!nums.includes(n)) bad.add(at.get(n)!);
    a = await attempt(nums, one);
  }
  const b = a && (await attempt(nums, two));
  if (!a || !b) return { nums: all, pulls: () => [] };
  const list = nums.map((n) => ({ i: at.get(n)!, x: one[at.get(n)!]!, y: two[at.get(n)!]! })).map((n) => ({ ...n, r: n.x / n.y }));
  const sorted = [...list].sort((p, q) => p.r - q.r);
  const value = (t: Birth, k: number) => (k < 3 ? t.pos[k]! : k === 3 ? t.turn : t.size[k - 4]!);
  const find = (x: number, y: number, near: typeof list): Pull[] => {
    if (Math.abs(x) < 1e-10 && Math.abs(y) < 1e-10) return [];
    const r = x / y;
    const fits = (n: (typeof list)[number]) => Math.abs(n.r - r) < 3e-5 * Math.abs(r);
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (sorted[m]!.r < r - 3e-5 * Math.abs(r)) lo = m + 1;
      else hi = m;
    }
    const one = sorted.slice(lo, lo + 40).filter(fits);
    if (one.length) {
      const best = one
        .map((n) => ({ num: n.i, by: x / n.x, near: near.includes(n) }))
        .sort((p, q) => Number(q.near) - Number(p.near) || Math.abs(Math.abs(p.by) - 1) - Math.abs(Math.abs(q.by) - 1))[0]!;
      return [{ num: best.num, by: best.by }];
    }
    // Two of them together, of those that stand where it was made.
    let found: { fit: number; pulls: Pull[] } | null = null;
    for (let i = 0; i < near.length; i++)
      for (let j = i + 1; j < near.length; j++) {
        const [p, q] = [near[i]!, near[j]!];
        const d = p.x * q.y - q.x * p.y;
        const [u, v] = [(x * q.y - q.x * y) / d, (p.x * y - x * p.y) / d];
        const fit = Math.abs(u - Math.round(u)) + Math.abs(v - Math.round(v));
        if (fit < 2e-3 && Math.abs(u) > 0.5 && Math.abs(v) > 0.5 && Math.abs(u) < 3.5 && Math.abs(v) < 3.5 && (!found || fit < found.fit))
          found = {
            fit,
            pulls: [
              { num: p.i, by: Math.round(u) },
              { num: q.i, by: Math.round(v) },
            ],
          };
      }
    return found?.pulls ?? [];
  };
  return {
    nums: all,
    pulls(which, k) {
      const t = births[which]!;
      const near = list.filter((n) => t.calls.some(([l]) => Math.abs(l - all[n.i]!.line) < 2)).slice(0, 160);
      return find(value(a[which]!, k) - value(t, k), value(b[which]!, k) - value(t, k), near);
    },
  };
}
