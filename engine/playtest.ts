// Plays a game with bots only, as fast as it goes, and says what happened. The LLM and the editor
// use it before a version goes live.
import { TICK_HZ } from '../shared/physics.ts';
import type { MatchResult } from '../shared/protocol.ts';
import { BOT_NAMES, randomLook } from '../shared/look.ts';
import { REALMS } from '../shared/realms.ts';
import { cleanSettings, readManifest, teamsOf } from './manifest.ts';
import { Room, dice, type RoomOptions } from './room.ts';
import { Raw } from './view.ts';
import { ScriptError } from './sandbox.ts';
import { Teller, told, type Tale } from './tale.ts';

export interface PlaytestReport {
  ok: boolean;
  /** What a person or the LLM reads. */
  text: string;
  errors: string[];
  seconds: number;
  ended: boolean;
  /** What the game is meant to be, to compare it with what happened. */
  story?: string;
  /** The computer was too busy, which says nothing about the game. */
  late?: boolean;
  /** What the match was like, in numbers. */
  tale?: Tale;
}

/** What a lobby finds in game.games while it is tested. */
const DOORS = Object.entries(REALMS).map(([realm, r], i) => ({
  id: 'game-' + i,
  title: 'Game ' + i,
  status: i ? 'published' : 'beta',
  color: r.palette[0],
  color2: r.palette[1],
  realm,
}));

export interface TestOptions {
  seconds?: number;
  players?: number;
  settings?: unknown;
  seed?: number;
  realMs?: number;
}

/** A match with bots only. With the same seed it always goes the same way, so one can play it again and look closer. */
export async function testRoom(code: string, o: TestOptions, on: Pick<RoomOptions, 'send' | 'onEnd' | 'onLog'>) {
  const { manifest, story, hooks } = await readManifest(code);
  // In teams of the same size, as the server does it.
  const teams = Math.max(1, teamsOf(manifest, cleanSettings(manifest, o.settings)).length);
  const some = Math.ceil((o.players ?? Math.max(4, manifest.players.fill)) / teams) * teams;
  const n = Math.max(manifest.players.min, Math.min(manifest.players.max, some));
  const rnd = dice(o.seed ?? 1);
  const room = await Room.open({
    code,
    match: 'test',
    settings: o.settings,
    seed: o.seed ?? 1,
    huds: true,
    games: manifest.lobby ? DOORS : [],
    seats: Array.from({ length: n }, (_, i) => ({ pid: null, name: BOT_NAMES[i % BOT_NAMES.length]!, look: randomLook(rnd) })),
    ...on,
  });
  const seconds = o.seconds ?? (manifest.lobby ? 60 : manifest.duration ? Math.min(600, manifest.duration + 30) : 1200);
  return { room, manifest, story, hooks, n, seconds };
}

export async function playtest(code: string, o: TestOptions = {}): Promise<PlaytestReport> {
  const errors = new Map<string, number>();
  const logs: string[] = [];
  const fail = (e: unknown): PlaytestReport => {
    const text = e instanceof ScriptError ? e.message + (e.where ? '\n  ' + e.where : '') : String(e);
    return { ok: false, text: 'The script does not load:\n' + text, errors: [text], seconds: 0, ended: false };
  };
  let room: Room | null = null;
  try {
    let result: MatchResult | null = null;
    let first = 0;
    let teller: Teller | null = null;
    const test = await testRoom(code, o, {
      send: (_pid, m) => {
        if (!(m instanceof Raw)) return;
        if (!first) first = m.json.length;
        teller?.hear(m.json);
      },
      onEnd: (r) => (result = r),
      onLog: (kind, t) => {
        if (kind === 'error') errors.set(t, (errors.get(t) ?? 0) + 1);
        else if (logs.length < 40) logs.push(t);
      },
    });
    const { manifest, story, hooks, n, seconds } = test;
    room = test.room;
    teller = new Teller(room);
    room.eyes('watcher', 0);
    const until = performance.now() + (o.realMs ?? 40_000);
    const paths = new Map<string, { x: number; z: number; d: number }>();
    let t = 0;
    while (!result && t < seconds * TICK_HZ && performance.now() < until) {
      room.tick();
      teller.tick();
      t++;
      if (t % 10 === 0)
        for (const p of room.peek()) {
          const old = paths.get(p.name) ?? { x: p.x, z: p.z, d: 0 };
          const d = Math.hypot(p.x - old.x, p.z - old.z);
          paths.set(p.name, { x: p.x, z: p.z, d: old.d + (d < 6 ? d : 0) });
        }
    }
    const end = result as MatchResult | null;
    const crashed = end?.error;
    const tale = manifest.lobby ? null : teller.tell(end);
    const list = [...errors].map(([k, v]) => (v > 1 ? v + 'x ' : '') + k);
    const still = [...paths].filter(([, p]) => p.d < 3).map(([k]) => k);
    const rows = end?.rows ?? room.scores();
    const lines = [
      `${manifest.name}: ${n} bots, ${Math.round(t / TICK_HZ)} s of play, realm ${manifest.realm}, camera ${manifest.camera}`,
      end
        ? `Ended: ${end.reason || '(no reason given)'}. Winners: ${
            rows
              .filter((r) => 'won' in r && r.won)
              .map((r) => r.name)
              .join(', ') || 'nobody'
          }`
        : manifest.lobby
          ? 'A lobby: it has no end.'
          : 'The match was still running when the test stopped.',
      'Scores: ' + rows.map((r) => `${r.name} ${r.score}${r.alive ? '' : ' (dead)'}`).join(', '),
      'Things that happened: ' +
        (Object.entries(room.counts)
          .map(([k, v]) => k + ' ' + v)
          .join(', ') || 'nothing at all'),
      ...(tale ? told(tale) : []),
      `Things: ${room.things}. Script: ${(room.scriptMs / Math.max(1, t)).toFixed(2)} ms per tick, worst ${room.worstMs.toFixed(1)} ms (budget 10 ms). First snapshot ${Math.round(first / 1024)} kB.`,
    ];
    if (!hooks.includes('bot')) lines.push('Note: there is no bot() hook, so the engine plays for the bots.');
    if (manifest.rating !== 'everyone') lines.push('Rating: 12. Children do not see this game.');
    if (still.length) lines.push('Warning: these bots hardly moved: ' + still.join(', '));
    if (logs.length) lines.push('Log:', ...logs.map((l) => '  ' + l));
    if (list.length) lines.push('Errors:', ...list.slice(0, 15).map((l) => '  ' + l));
    else lines.push('No errors.');
    return { ok: !list.length && !crashed, text: lines.join('\n'), errors: list, seconds: t / TICK_HZ, ended: !!end, story, ...(tale ? { tale } : {}) };
  } catch (e) {
    return fail(e);
  } finally {
    room?.close();
  }
}
