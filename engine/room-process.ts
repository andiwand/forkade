// A process of its own for one match, the lobby or one playtest. The server starts it without its
// environment (no keys), and with Node's permission model: it can only read the code.
import type { ClientMsg, LabNews, Manifest, MatchResult, ServerMsg } from '../shared/protocol.ts';
import type { Animals } from '../shared/animals.ts';
import type { Look } from '../shared/look.ts';
import { TICK } from '../shared/physics.ts';
import { Lab } from './lab.ts';
import { playtest, type PlaytestReport } from './playtest.ts';
import { readManifest } from './manifest.ts';
import { Room, type RoomOptions, type Seat } from './room.ts';
import { lineOf } from './sandbox.ts';
import { Raw } from './view.ts';

export type ToRoom =
  | {
      t: 'open';
      code: string;
      match: string | null;
      settings: unknown;
      seats: Seat[];
      lobby: boolean;
      teams?: Manifest['teams'] | null;
      games?: unknown;
      lab?: boolean;
    }
  /** Other code for the match of a workshop. */
  | { t: 'change'; code: string }
  | { t: 'connect'; pid: string; name: string; look: Look; animals: Animals; saved: Record<string, unknown>; watch?: boolean }
  | { t: 'disconnect'; pid: string }
  | { t: 'look'; pid: string; look: Look; name: string; animals: Animals }
  | { t: 'msg'; pid: string; m: ClientMsg }
  | { t: 'tell'; what: string; value: unknown }
  | { t: 'playtest'; code: string; options: Parameters<typeof playtest>[1] }
  | { t: 'manifest'; code: string };

export type FromRoom =
  | { t: 'ready' }
  | { t: 'opened' }
  /** Still alive, and what it has used in the last second: percent of a core, megabytes, and milliseconds for a step.
   *  A script can hang in a way that no time limit inside the process sees. */
  | { t: 'beat'; cpu: number; mb: number; step: number; worst: number }
  | { t: 'failed'; error: string }
  | { t: 'send'; pid: string; json: string }
  | { t: 'end'; result: MatchResult }
  | { t: 'save'; pid: string; data: Record<string, unknown> }
  | { t: 'log'; kind: 'log' | 'error'; text: string; line: number }
  | { t: 'lab'; news: LabNews }
  | { t: 'report'; report: PlaytestReport }
  | { t: 'manifest'; manifest?: unknown; story?: string; error?: string; line?: number };

// The server may be gone already. Then nobody waits for it.
const post = (m: FromRoom) => void process.send?.(m, undefined, undefined, () => undefined);
let room: Room | null = null;
/** In a workshop it has the room, and may take another one. */
let lab: Lab | null = null;
const early: ToRoom[] = [];

function run() {
  let used = process.cpuUsage();
  let at = performance.now();
  let [steps, took, worst] = [0, 0, 0];
  setInterval(() => {
    const now = performance.now();
    const cpu = process.cpuUsage();
    const percent = (cpu.user + cpu.system - used.user - used.system) / 10 / (now - at);
    post({ t: 'beat', cpu: percent, mb: Math.round(process.memoryUsage.rss() / 1048576), step: steps ? took / steps : 0, worst });
    [used, at, steps, took, worst] = [cpu, now, 0, 0, 0];
  }, 1000);
  let next = performance.now();
  const loop = () => {
    if (!lab && (!room || room.finished)) return;
    const now = performance.now();
    // After a long pause it goes on from now and doesn't hurry after.
    if (now - next > 250) next = now;
    while (next <= now && (lab || !room!.finished)) {
      const from = performance.now();
      (lab ?? room!).tick();
      const ms = performance.now() - from;
      steps++;
      took += ms;
      worst = Math.max(worst, ms);
      next += TICK * 1000;
    }
    setTimeout(loop, Math.max(0, next - performance.now()));
  };
  loop();
}

function handle(m: ToRoom) {
  if (!room && !lab) {
    early.push(m);
    return;
  }
  const to = lab ?? room!;
  if (m.t === 'change') return void lab?.change(m.code);
  if (m.t === 'connect') to.connect(m.pid, m.name, m.look, m.saved, !!m.watch, m.animals);
  else if (m.t === 'disconnect') to.disconnect(m.pid);
  else if (m.t === 'look') room?.setLook(m.pid, m.look, m.name, m.animals);
  else if (m.t === 'msg') to.message(m.pid, m.m);
  else if (m.t === 'tell') room?.tell(m.what, m.value);
}

process.on('message', async (m: ToRoom) => {
  if (m.t === 'playtest') {
    post({ t: 'report', report: await playtest(m.code, m.options) });
  } else if (m.t === 'manifest') {
    try {
      const { manifest, story } = await readManifest(m.code);
      post({ t: 'manifest', manifest, story });
    } catch (e) {
      post({ t: 'manifest', error: String((e as Error).message), line: lineOf(String((e as { where?: string }).where ?? '')) });
    }
  } else if (m.t === 'open') {
    try {
      const o: RoomOptions = {
        code: m.code,
        match: m.match,
        settings: m.settings,
        seats: m.seats,
        lobby: m.lobby,
        teams: m.teams ?? null,
        games: m.games,
        send: (pid, msg: ServerMsg) => post({ t: 'send', pid, json: msg instanceof Raw ? msg.json : JSON.stringify(msg) }),
        onEnd: (result) => post({ t: 'end', result }),
        onSave: (pid, data) => post({ t: 'save', pid, data }),
        onLog: (kind, text, line) => post({ t: 'log', kind, text, line }),
      };
      if (m.lab) lab = await Lab.open(o, (news) => post({ t: 'lab', news }));
      else room = await Room.open(o);
      post({ t: 'opened' });
      for (const e of early.splice(0)) handle(e);
      run();
    } catch (e) {
      const where = (e as { where?: string }).where;
      post({ t: 'failed', error: (e as Error).message + (where ? '\n' + where : '') });
    }
  } else {
    try {
      handle(m);
    } catch (e) {
      // One bad message is the trouble of its sender, not of everybody in the room.
      post({ t: 'log', kind: 'error', text: 'message: ' + String((e as Error)?.message), line: 0 });
    }
  }
});
process.on('disconnect', () => process.exit(0));
post({ t: 'ready' });
