// Starts the processes in which games run, and talks to them.
import { fork, type ChildProcess } from 'node:child_process';
import { join } from 'node:path';
import type { Manifest } from '../shared/protocol.ts';
import type { FromRoom, ToRoom } from '../engine/room-process.ts';
import type { PlaytestReport } from '../engine/playtest.ts';
import { setPriority } from 'node:os';
import { Lane, type Limits, type Usage } from './resources.ts';

const ROOT = join(import.meta.dirname, '..');

/** So many seconds without a word mean that it hangs. To open takes longer, on a busy computer above all. */
const SILENT = { open: 20, run: 8 };
/** So many seconds count as now. */
const RECENT = 10;

export class RoomProcess {
  private child: ChildProcess;
  private on: (m: FromRoom) => void;
  dead = false;
  private missed = 0;
  private patience = SILENT.open;
  private watch: ReturnType<typeof setInterval> | null = null;
  /** What it has used in each second of the last minute. */
  private used: Usage[] = [];
  private limits: (() => Limits) | null;

  /** limits: a match that needs more than that is stopped. */
  constructor(on: (m: FromRoom) => void, limits: (() => Limits) | null = null) {
    this.on = on;
    this.limits = limits;
    const read = ['engine', 'shared', 'node_modules', 'package.json'].map((p) => '--allow-fs-read=' + join(ROOT, p));
    this.child = fork(join(ROOT, 'engine/room-process.ts'), [], {
      // No keys and no settings of the server: the process runs code that players wrote.
      env: {},
      execArgv: ['--permission', ...read, '--max-old-space-size=256', '--disable-warning=ExperimentalWarning'],
      stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
    });
    this.child.on('message', (raw) => {
      const m = raw as FromRoom;
      this.missed = 0;
      // From now on it says every second that it is alive.
      if (m.t === 'opened') this.patience = SILENT.run;
      if (m.t === 'beat') this.beat(m);
      if (m.t === 'beat' || this.dead) return;
      try {
        this.on(m);
      } catch (e) {
        console.error('room:', e);
        this.child.kill('SIGKILL');
        this.gone('The game crashed');
      }
    });
    this.child.on('error', () => this.gone());
    this.child.on('exit', () => this.gone());
  }
  /** Its usage over the last seconds. null: it has just begun. */
  get usage(): Usage | null {
    const now = this.used.slice(-RECENT);
    if (!now.length) return null;
    const mean = (k: keyof Usage) => now.reduce((a, u) => a + u[k], 0) / now.length;
    return {
      cpu: Math.round(mean('cpu')),
      mb: now.at(-1)!.mb,
      step: Math.round(mean('step') * 10) / 10,
      worst: Math.round(Math.max(...this.used.map((u) => u.worst))),
    };
  }
  private beat({ cpu, mb, step, worst }: Usage) {
    this.used.push({ cpu, mb, step, worst });
    if (this.used.length > 60) this.used.shift();
    // The first seconds are always busy.
    if (!this.limits || this.dead || this.used.length < RECENT * 2) return;
    const most = this.limits();
    const now = this.usage!;
    const what = now.mb > most.mb ? 'memory' : now.cpu > most.cpu ? 'time of the processor' : null;
    if (!what) return;
    this.child.kill('SIGKILL');
    this.gone('The game needed too much ' + what);
  }
  /** Games that people play go first. */
  back() {
    try {
      if (this.child.pid) setPriority(this.child.pid, 10);
    } catch {
      // Not every system lets us.
    }
  }
  private gone(error = 'The process of the game has stopped') {
    if (this.watch) clearInterval(this.watch);
    if (this.dead) return;
    this.dead = true;
    this.on({ t: 'failed', error });
  }
  send(m: ToRoom) {
    // A script can hang as soon as it is there. The count, not the clock: the computer may sleep.
    if (m.t === 'open' && !this.dead)
      this.watch ??= setInterval(() => {
        if (++this.missed < this.patience) return;
        this.child.kill('SIGKILL');
        this.gone('The game hung');
      }, 1000);
    if (!this.dead && this.child.connected) this.child.send(m, () => undefined);
  }
  stop() {
    this.dead = true;
    if (this.watch) clearInterval(this.watch);
    this.child.kill('SIGKILL');
  }
}

/** Playtests wait for their turn, and so do questions about what a game is. */
export const tests = new Lane(2);
const looks = new Lane(4);

const LATE = 'It took too long';
/** Asks a fresh process one question. */
function once<T>(ask: ToRoom, ms: number, read: (m: FromRoom) => T | undefined): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      p.stop();
      reject(new Error(LATE));
    }, ms);
    const p = new RoomProcess((m) => {
      const v = read(m);
      if (v === undefined && m.t !== 'failed') return;
      clearTimeout(timer);
      p.stop();
      if (v !== undefined) resolve(v);
      else reject(new Error(m.t === 'failed' ? m.error : ''));
    });
    p.back();
    p.send(ask);
  });
}

export async function manifestOf(code: string): Promise<{ manifest: Manifest; story: string } | { error: string; line?: number; late?: boolean }> {
  try {
    return await looks.run(() =>
      once({ t: 'manifest', code }, 8000, (m) =>
        m.t === 'manifest'
          ? m.manifest
            ? { manifest: m.manifest as Manifest, story: m.story ?? '' }
            : { error: m.error ?? 'It does not load', line: m.line }
          : undefined,
      ),
    );
  } catch (e) {
    const error = (e as Error).message;
    return { error, late: error === LATE };
  }
}

export async function playtestOf(
  code: string,
  options: { seconds?: number; players?: number; settings?: unknown; seed?: number } = {},
): Promise<PlaytestReport> {
  try {
    return await tests.run(() =>
      once({ t: 'playtest', code, options: { ...options, realMs: 45_000 } }, 60_000, (m) => (m.t === 'report' ? m.report : undefined)),
    );
  } catch (e) {
    const text = (e as Error).message;
    return { ok: false, text, errors: [text], seconds: 0, ended: false, late: text === LATE };
  }
}
