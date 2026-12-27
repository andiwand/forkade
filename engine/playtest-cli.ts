// npm run playtest -- games/bad-manners.ts [players] [seconds] [seed]
import { readFileSync } from 'node:fs';
import { playtest } from './playtest.ts';

const [file, players, seconds, seed] = process.argv.slice(2);
if (!file) {
  console.error('usage: npm run playtest -- <game.ts> [players] [seconds] [seed]');
  process.exit(2);
}
const report = await playtest(readFileSync(file, 'utf8'), {
  ...(players ? { players: Number(players) } : {}),
  ...(seconds ? { seconds: Number(seconds) } : {}),
  ...(seed ? { seed: Number(seed) } : {}),
});
console.log(report.text);
process.exit(report.ok ? 0 : 1);
