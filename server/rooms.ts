// Starts the processes in which games run, and talks to them.
import { fork, type ChildProcess } from 'node:child_process';
import { join } from 'node:path';
import type { Manifest } from '../shared/protocol.ts';
import type { FromRoom, ToRoom } from '../engine/room-process.ts';
import type { PlaytestReport } from '../engine/playtest.ts';

const ROOT = join(import.meta.dirname, '..');

export class RoomProcess {
  private child: ChildProcess;
  private on: (m: FromRoom) => void;
  dead = false;

  constructor(on: (m: FromRoom) => void) {
    this.on = on;
    const read = ['engine', 'shared', 'node_modules', 'package.json'].map((p) => '--allow-fs-read=' + join(ROOT, p));
    this.child = fork(join(ROOT, 'engine/room-process.ts'), [], {
      // No keys and no settings of the server: the process runs code that players wrote.
      env: {},
      execArgv: ['--permission', ...read, '--max-old-space-size=256', '--disable-warning=ExperimentalWarning'],
      stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
    });
    this.child.on('message', (m) => this.on(m as FromRoom));
    this.child.on('error', () => this.gone());
    this.child.on('exit', () => this.gone());
  }
  private gone() {
    if (this.dead) return;
    this.dead = true;
    this.on({ t: 'failed', error: 'The process of the game has stopped' });
  }
  send(m: ToRoom) {
    if (!this.dead && this.child.connected) this.child.send(m, () => undefined);
  }
  stop() {
    this.dead = true;
    this.child.kill('SIGKILL');
  }
}

/** Asks a fresh process one question. */
function once<T>(ask: ToRoom, ms: number, read: (m: FromRoom) => T | undefined): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      p.stop();
      reject(new Error('It took too long'));
    }, ms);
    const p = new RoomProcess((m) => {
      const v = read(m);
      if (v === undefined && m.t !== 'failed') return;
      clearTimeout(timer);
      p.stop();
      if (v !== undefined) resolve(v);
      else reject(new Error(m.t === 'failed' ? m.error : ''));
    });
    p.send(ask);
  });
}

export async function manifestOf(code: string): Promise<{ manifest: Manifest } | { error: string }> {
  try {
    return await once({ t: 'manifest', code }, 8000, (m) =>
      m.t === 'manifest' ? (m.manifest ? { manifest: m.manifest as Manifest } : { error: m.error ?? 'It does not load' }) : undefined,
    );
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function playtestOf(
  code: string,
  options: { seconds?: number; players?: number; settings?: unknown; seed?: number } = {},
): Promise<PlaytestReport> {
  try {
    return await once({ t: 'playtest', code, options: { ...options, realMs: 45_000 } }, 60_000, (m) => (m.t === 'report' ? m.report : undefined));
  } catch (e) {
    const text = (e as Error).message;
    return { ok: false, text, errors: [text], seconds: 0, ended: false };
  }
}
