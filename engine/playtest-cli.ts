// npm run playtest -- games/bad-manners.ts [players] [seconds] [seed] [--seeds=6]
// With --seeds it plays so many matches side by side, each with another seed, and compares them.
import { fork } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { playtest, type PlaytestReport } from './playtest.ts';
import { compared, type Tale } from './tale.ts';

const args = process.argv.slice(2);
const many = Number(args.find((a) => a.startsWith('--seeds='))?.slice(8) ?? 0);
const [file, players, seconds, seed] = args.filter((a) => !a.startsWith('--'));
if (!file) {
  console.error('usage: npm run playtest -- <game.ts> [players] [seconds] [seed] [--seeds=6]');
  process.exit(2);
}
const from = Number(seed || 1);

/** One match in a process of its own, so that several run at the same time. */
const apart = (n: number) =>
  new Promise<PlaytestReport>((done, fail) => {
    const child = fork(import.meta.filename, [file, players ?? '', seconds ?? '', String(n)], { env: { ...process.env, PLAYTEST_CHILD: '1' } });
    child.on('message', (m) => done(m as PlaytestReport));
    // Unlike 'exit', this comes after the last message.
    child.on('disconnect', () => fail(new Error('The playtest with seed ' + n + ' has stopped')));
  });

if (many > 1 && !process.env.PLAYTEST_CHILD) {
  const reports: PlaytestReport[] = [];
  const left = Array.from({ length: Math.min(50, many) }, (_, i) => from + i);
  // Half of the computer stays free: a busy one makes scripts late.
  const lanes = Math.max(1, Math.floor(availableParallelism() / 2));
  await Promise.all(
    Array.from({ length: Math.min(lanes, left.length) }, async () => {
      for (let n = left.shift(); n !== undefined; n = left.shift()) reports[n - from] = await apart(n);
    }),
  );
  const tales = reports.flatMap((r): Tale[] => (r.tale ? [r.tale] : []));
  console.log(reports[0]!.text.split('\n')[0] + '\n' + (tales.length ? compared(tales) : 'There is nothing to compare.'));
  const errors = new Set(reports.flatMap((r) => r.errors));
  console.log(errors.size ? 'Errors:\n' + [...errors].map((e) => '  ' + e).join('\n') : 'No errors.');
  process.exit(reports.every((r) => r.ok) ? 0 : 1);
}

const report = await playtest(readFileSync(file, 'utf8'), {
  ...(players ? { players: Number(players) } : {}),
  ...(seconds ? { seconds: Number(seconds) } : {}),
  ...(seed ? { seed: Number(seed) } : {}),
});
if (process.send) await new Promise((done) => process.send!(report, undefined, {}, done));
else {
  console.log(report.text);
  if (report.ok) console.log(report.story ? '\nThe story, to compare with the code and with what happened:\n' + report.story : '\nIt has no story yet.');
}
process.exit(report.ok ? 0 : 1);
