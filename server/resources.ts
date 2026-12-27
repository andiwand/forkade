// What the computer has, what the games use of it, and how much they may use.
import { readFileSync } from 'node:fs';
import { statfs } from 'node:fs/promises';
import { availableParallelism, cpus, freemem, loadavg, totalmem } from 'node:os';
import { setTimeout as wait } from 'node:timers/promises';
import type { Db } from './db.ts';
import { HttpError } from './http.ts';

const MB = 1024 * 1024;

/** What a game uses. */
export interface Usage {
  /** Percent of one processor core, over the last seconds. */
  cpu: number;
  mb: number;
  /** Milliseconds that a step of the game takes, and the slowest one of the last minute. A step has 33. */
  step: number;
  worst: number;
}
export interface Limits {
  /** How many matches may run at once. The lobbies are not counted. */
  games: number;
  /** What one match may use: megabytes, and percent of a processor core. */
  mb: number;
  cpu: number;
}
const RANGE: Record<keyof Limits, [number, number]> = { games: [1, 200], mb: [200, 4000], cpu: [10, 400] };

/** One after the other, or a few at once. Each question starts a process: not a hundred at once. */
export class Lane {
  private most: number;
  running = 0;
  private line: (() => void)[] = [];
  constructor(most: number) {
    this.most = most;
  }
  get waiting(): number {
    return this.line.length;
  }
  async run<T>(f: () => Promise<T>): Promise<T> {
    if (this.running >= this.most) await new Promise<void>((r) => this.line.push(r));
    else this.running++;
    try {
      return await f();
    } finally {
      const next = this.line.shift();
      if (next) next();
      else this.running--;
    }
  }
}

/** The memory that is there for Forkade: a container may have less than the computer. */
const memory = () => Math.min(totalmem(), process.constrainedMemory() || Infinity);
/** How many matches this computer is good for. Each is a process with about 150 MB and nine threads. */
export function advised(): number {
  let threads = Infinity;
  try {
    threads = Number(readFileSync('/sys/fs/cgroup/pids.max', 'utf8')) || Infinity;
  } catch {
    // Not in a container.
  }
  const fits = Math.min((memory() / MB) * 0.9 - 300, 60 * 150) / 150;
  return Math.max(1, Math.floor(Math.min(fits, (threads - 30) / 9, availableParallelism() * 4)));
}

export class Resources {
  private db: Db;
  private data: string;
  private last = { at: 0, busy: 0, all: 0, own: process.cpuUsage() };
  private load = { cpu: 0, own: 0 };

  constructor(db: Db, data: string) {
    this.db = db;
    this.data = data;
  }

  limits(): Limits {
    return { games: advised(), mb: 500, cpu: 100, ...this.db.config<Partial<Limits>>('limits', {}) };
  }
  configure(o: Record<string, unknown>) {
    const next: Record<string, number> = {};
    for (const [k, [least, most]] of Object.entries(RANGE)) {
      const v = Number(o[k]);
      if (o[k] === '' || o[k] === null || !(v >= least && v <= most)) throw new HttpError(400, 'The limits go from ' + least + ' to ' + most);
      next[k] = Math.round(v);
    }
    this.db.setConfig('limits', next);
  }

  /** How busy the processors are since the last time somebody asked. */
  private sample() {
    const now = Date.now();
    if (now - this.last.at < 250) return;
    let busy = 0;
    let all = 0;
    for (const { times } of cpus()) {
      const sum = times.user + times.nice + times.sys + times.irq + times.idle;
      all += sum;
      busy += sum - times.idle;
    }
    const own = process.cpuUsage();
    const { last } = this;
    if (last.at && all > last.all) {
      this.load = {
        cpu: Math.round(((busy - last.busy) / (all - last.all)) * 100),
        own: Math.round((own.user + own.system - last.own.user - last.own.system) / 10 / (now - last.at)),
      };
    }
    this.last = { at: now, busy, all, own };
  }
  async computer() {
    // What was long ago says nothing about now.
    if (Date.now() - this.last.at > 15_000) {
      this.sample();
      await wait(400);
    }
    this.sample();
    const disk = await statfs(this.data).catch(() => null);
    return {
      cores: availableParallelism(),
      cpu: this.load.cpu,
      /** How many tasks want a core, on average over 1, 5 and 15 minutes. */
      load: loadavg().map((l) => Math.round(l * 100) / 100),
      memory: { used: Math.round((totalmem() - freemem()) / MB), all: Math.round(totalmem() / MB), ours: Math.round(memory() / MB) },
      disk: disk && { free: Math.round((disk.bavail * disk.bsize) / MB), all: Math.round((disk.blocks * disk.bsize) / MB) },
      server: { cpu: this.load.own, mb: Math.round(process.memoryUsage.rss() / MB) },
    };
  }
}
