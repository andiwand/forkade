// The sandbox of a game's script: QuickJS in WebAssembly. A script sees only the prelude's objects.
// It has no files, no network, no timers, a memory limit and a time limit per call.
import { readFileSync } from 'node:fs';
import { traced } from './trace.ts';
import { withoutTypes } from './types.ts';
import { getQuickJS, type QuickJSContext, type QuickJSRuntime } from 'quickjs-emscripten';

/** One of the engine's own scripts, for the sandbox. */
function script(name: string): string {
  const { code, wrong } = withoutTypes(readFileSync(new URL('./script/' + name, import.meta.url), 'utf8'));
  if (wrong) throw new Error(name + ': ' + wrong);
  return code;
}
const PRELUDE = script('prelude.ts');
const KITS = script('kits.ts');
const LAB = script('lab.ts');

export const MAX_ERROR = 2000;
/** So long is what a script may tell a workshop. */
const MAX_LOOK = 4_000_000;
/** What a script is called in its errors. */
const GAME = 'game.ts';

export class ScriptError extends Error {
  where: string;
  constructor(message: string, where = '') {
    // A script can throw a whole book, and this goes to browsers and to Claude.
    super(message.slice(0, MAX_ERROR));
    this.name = 'ScriptError';
    this.where = where.slice(0, 200);
  }
}

type Ask = (what: string, args: unknown[]) => unknown;

export class Sandbox {
  private runtime: QuickJSRuntime;
  private context: QuickJSContext;
  private deadline = 0;
  private spent = 0;
  private limit = 0;
  closed = false;

  private constructor(runtime: QuickJSRuntime, context: QuickJSContext) {
    this.runtime = runtime;
    this.context = context;
  }

  /** lab: for a workshop, which looks into the script. trace: and the script says at each line where it is. births: and
   *  each thing knows where it was made. now: where a clock begins that goes with the steps, and not with the real time. */
  static async open(code: string, ask: Ask, { lab = false, trace = false, births = false, now = undefined as number | undefined } = {}): Promise<Sandbox> {
    const quick = await getQuickJS();
    const runtime = quick.newRuntime();
    runtime.setMemoryLimit(64 * 1024 * 1024);
    runtime.setMaxStackSize(512 * 1024);
    const context = runtime.newContext();
    const box = new Sandbox(runtime, context);
    runtime.setInterruptHandler(() => box.late());
    const f = context.newFunction('__askHost', (what, args) => {
      const answer = ask(context.getString(what), JSON.parse(context.getString(args)) as unknown[]);
      return context.newString(JSON.stringify(answer ?? null));
    });
    context.setProp(context.global, '__askHost', f);
    f.dispose();
    try {
      box.run('globalThis.__ask = ((h) => (w, a) => JSON.parse(h(w, JSON.stringify(a))))(__askHost); delete globalThis.__askHost;', 'bridge.js', 1000);
      if (now !== undefined) box.run('globalThis.__now = ' + Number(now) + ';', 'bridge.js', 1000);
      box.run(PRELUDE, 'prelude.ts', 1000);
      box.run(KITS, 'kits.ts', 1000);
      if (lab) box.run(LAB, 'lab.ts', 1000);
      if (births) box.call('__lab', '{"do":"watch"}', 1000);
      box.run('delete globalThis.__game;', 'bridge.js', 1000);
      box.game(code, trace);
    } catch (e) {
      box.close();
      throw e;
    }
    return box;
  }

  private game(text: string, trace: boolean) {
    const { code, wrong } = withoutTypes(text);
    try {
      this.run(trace ? traced(code) : code, GAME, 1500);
    } catch (e) {
      // What JavaScript says about a type helps nobody.
      if (wrong && e instanceof ScriptError && e.message.startsWith('SyntaxError')) throw new ScriptError('SyntaxError: ' + wrong, e.where);
      throw e;
    }
  }

  /** Milliseconds of work that this process has done. */
  private static work(): number {
    const { user, system } = process.cpuUsage();
    return (user + system) / 1000;
  }
  private begin(ms: number) {
    this.limit = ms;
    this.deadline = Date.now() + ms;
    this.spent = Sandbox.work();
  }
  /** Only its own work counts: on a busy computer it may just have had to wait. But nobody waits for it forever. */
  private late(): boolean {
    const over = Date.now() - this.deadline;
    return over > 0 && (over > this.limit * 9 || Sandbox.work() - this.spent > this.limit);
  }

  /** Runs source text and drops its value. */
  private run(source: string, file: string, ms: number): void {
    this.begin(ms);
    const r = this.context.evalCode(source, file, { type: 'global' });
    if (r.error) throw this.failure(r.error);
    r.value.dispose();
  }

  /** Calls one of the prelude's functions with a text, and returns the text it answers. */
  call(name: '__setup' | '__frame' | '__manifest' | '__lab', arg: string, ms: number): string {
    this.begin(ms);
    const c = this.context;
    const f = c.getProp(c.global, name);
    const a = c.newString(arg);
    const r = c.callFunction(f, c.undefined, a);
    f.dispose();
    a.dispose();
    if (r.error) throw this.failure(r.error);
    if (name === '__lab') {
      const n = c.getProp(r.value, 'length');
      const long = c.getNumber(n);
      n.dispose();
      if (!(long <= MAX_LOOK)) {
        r.value.dispose();
        throw new ScriptError('There is too much to look at');
      }
    }
    const out = c.getString(r.value);
    r.value.dispose();
    return out;
  }

  private failure(handle: Parameters<QuickJSContext['dump']>[0]): ScriptError {
    // A script can throw anything.
    const e: unknown = this.context.dump(handle);
    handle.dispose();
    if (typeof e !== 'object' || !e) return new ScriptError(String(e));
    const { name, message, stack } = e as Record<string, unknown>;
    const text = message === 'interrupted' ? 'The script took too long (an endless loop?)' : String(name ?? 'Error') + ': ' + String(message ?? '');
    return new ScriptError(text, place(String(stack ?? '')));
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    try {
      this.context.dispose();
      this.runtime.dispose();
    } catch {
      // A handle that is still open keeps the memory until the process ends.
    }
  }
}

/** The line that such a place names first, or 0. */
export const lineOf = (where: string): number => Number(/game\.ts:(\d+)/.exec(where)?.[1] ?? 0);

/** The lines of a stack that are in the script itself. */
export function place(stack: string): string {
  return stack
    .split('\n')
    .filter((l) => l.includes(GAME))
    .map((l) => l.trim())
    .slice(0, 4)
    .join(' ');
}
