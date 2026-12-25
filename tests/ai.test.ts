// The loop of the computer in the lobby, with a client that plays Claude.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Anthropic from '@anthropic-ai/sdk';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { Ai } from '../server/ai.ts';
import { Auth, type User } from '../server/auth.ts';
import { Db } from '../server/db.ts';
import { Games } from '../server/games.ts';
import { Library } from '../server/library.ts';

const dir = mkdtempSync(join(tmpdir(), 'forkade-ai-'));
const db = new Db(join(dir, 'forkade.db'));
const games = new Games(db, new Library(join(dir, 'games')));
const GOOD = "defineGame({ name: 'Duck Race', about: 'x', realm: 'plaza', rating: 'everyone', duration: 5, use: [collect({ count: 5, area: 6 })] });";
const BAD = GOOD.replace('duration: 5', 'duration: 5, setup() { quack(); }');
const requests: { messages: { role: string; content: unknown }[] }[] = [];
let dev: User;

type Answer = { say?: string; tools?: [string, unknown][]; stop?: string };
/** Answers with a script, one step per request. */
function claude(steps: Answer[]): Anthropic {
  let n = 0;
  const stream = (o: (typeof requests)[0]) => {
    requests.push(structuredClone({ messages: o.messages }));
    const s = steps[n++] ?? { say: 'Done.' };
    const content = [
      ...(s.say ? [{ type: 'text', text: s.say }] : []),
      ...(s.tools ?? []).map(([name, input], i) => ({ type: 'tool_use', id: 't' + n + '_' + i, name, input })),
    ];
    const m = {
      model: 'claude-opus-5-6',
      content,
      stop_reason: s.stop ?? (s.tools ? 'tool_use' : 'end_turn'),
      usage: { input_tokens: 1000, output_tokens: 1000 },
    };
    return { on: () => undefined, finalMessage: async () => m };
  };
  return { beta: { messages: { stream } } } as unknown as Anthropic;
}
async function wish(steps: Answer[], ids: string[] = [], change = false) {
  requests.length = 0;
  const ai = new Ai(db, games, claude(steps));
  const id = await ai.start(dev, 'a race of ducks', ids, change);
  for (;;) {
    const job = ai.list().find((j) => j.id === id)!;
    if (job.state !== 'working') return { job, ai };
    await new Promise((r) => setTimeout(r, 20));
  }
}

beforeAll(async () => {
  await games.open('games');
  const auth = new Auth(db);
  await auth.register(auth.setupCode!, 'Dora', 'only for this test', 'local');
  dev = db.get<User>('SELECT * FROM users')!;
}, 60_000);
afterAll(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

test('writes, sees its mistake, repairs, and saves', { timeout: 30_000 }, async () => {
  const { job } = await wish([
    { say: 'Ducks it is.', tools: [['write_game', { code: BAD }]] },
    { tools: [['playtest', { seconds: 5 }]] },
    { tools: [['edit_game', { old: ', setup() { quack(); }', new: '' }]] },
    { tools: [['playtest', {}]] },
    { say: 'Collect the stars!' },
  ]);
  expect([job.state, job.game]).toEqual(['done', 'duck-race']);
  expect(await games.library.code('duck-race')).toBe(GOOD);
  expect(JSON.stringify(requests[2]!.messages.at(-1))).toContain('quack');
  // 5 requests at 1000 tokens in and out.
  expect(job.costUsd).toBeCloseTo(5 * 0.024, 5);
  // The conversation only grows: every request begins with the one before.
  for (let i = 1; i < requests.length; i++) expect(requests[i]!.messages.slice(0, requests[i - 1]!.messages.length)).toEqual(requests[i - 1]!.messages);
});

test('mixes games: gets the code of both, and remembers where it comes from', { timeout: 30_000 }, async () => {
  const { job } = await wish([{ tools: [['write_game', { code: GOOD.replace('Duck Race', 'Duck Ship') }]] }, { say: 'Quack.' }], ['longship', 'bad-manners']);
  expect(job.state).toBe('done');
  const first = JSON.stringify(requests[0]!.messages[0]);
  expect(first).toContain("name: 'Longship'");
  expect(first).toContain("name: 'Bad Manners'");
  expect(games.library.history('duck-ship')[0]!.from).toEqual(['longship/v1', 'bad-manners/v1']);
});

test('a wrong input is an answer to Claude, not a crash', { timeout: 30_000 }, async () => {
  const { job } = await wish([
    {
      tools: [
        ['write_game', { text: 1 }],
        ['nonsense', {}],
        ['read_game', { id: '../../etc' }],
      ],
    },
    { tools: [['write_game', { code: GOOD.replace('Duck Race', 'Duck Three') }]] },
  ]);
  const results = requests[1]!.messages.at(-1)!.content as { is_error?: boolean }[];
  expect(results.map((r) => r.is_error)).toEqual([true, true, true]);
  expect(job.state).toBe('done');
});

test('a no is an answer and saves nothing', async () => {
  const before = games.library.list().length;
  const { job } = await wish([{ say: 'Not this one. How about ducks with hats?' }]);
  expect([job.state, job.game]).toEqual(['done', null]);
  expect(games.library.list()).toHaveLength(before);
});

test('a refusal and a used up budget end it', async () => {
  expect((await wish([{ stop: 'refusal' }])).job.state).toBe('failed');
  db.setConfig('ai.budget', 0);
  await expect(wish([])).rejects.toThrow('budget');
  db.setConfig('ai.budget', 10);
});

test('children can not use it', async () => {
  const ai = new Ai(db, games, claude([]));
  await expect(ai.start({ ...dev, kid: 1 }, 'a game', [], false)).rejects.toThrow('grown-up');
});
