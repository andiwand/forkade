// The loop of the computer in the lobby, with a client that plays Claude.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Anthropic from '@anthropic-ai/sdk';
import { afterAll, beforeAll, expect, describe, test } from 'vitest';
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

test('asks for the story, and whether it is still true', { timeout: 30_000 }, async () => {
  const told = GOOD.replace('Duck Race', 'Duck Tale').replace("about: 'x',", "about: 'x', story: 'Ducks look for five stars.',");
  await wish([
    { tools: [['write_game', { code: GOOD.replace('Duck Race', 'Duck Tale') }]] },
    { tools: [['write_game', { code: told }]] },
    { tools: [['edit_game', { old: 'count: 5', new: 'count: 6' }]] },
    { tools: [['edit_game', { old: 'five stars', new: 'six stars' }]] },
    { tools: [['playtest', {}]] },
    { say: 'Quack.' },
  ]);
  const said = requests.slice(1).map((r) => JSON.stringify(r.messages.at(-1)));
  expect(said[0]).toContain('no story yet');
  expect(said[1]).not.toMatch(/story/);
  expect(said[2]).toContain('story is as it was');
  expect(said[3]).not.toMatch(/story is/);
  expect(said[4]).toContain('Ducks look for six stars.');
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

describe('ideas and history', () => {
  const user = (name: string, role = 'user') => {
    db.run("INSERT INTO users (id, name, password, role, look, created) VALUES (?, ?, 'x', ?, '{}', 0)", name, name, role);
    return db.get<User>('SELECT * FROM users WHERE id = ?', name)!;
  };
  test('every version keeps its own talk, and who had the idea', { timeout: 60_000 }, async () => {
    const code = GOOD.replace('Duck Race', 'Duck Pond');
    const { job, ai } = await wish([{ say: 'A pond.', tools: [['write_game', { code }]] }, { say: 'Ready.' }]);
    expect(job.state).toBe('done');
    const kim = user('Kim');
    ai.suggest(kim, 'More stars please', null, 'duck-pond');
    const idea = ai.ideas().at(-1)!;
    expect([idea.userName, idea.text]).toEqual(['Kim', 'More stars please']);
    await expect(ai.decide(kim, idea.id, true)).rejects.toThrow('devs');
    // Another dev than the one who made it takes it.
    const dan = user('Dan', 'dev');
    const steps = claude([{ say: 'More it is.', tools: [['write_game', { code: code.replace('count: ', 'count: 1') }]] }]);
    const ai2 = new Ai(db, games, steps);
    await ai2.decide(dan, idea.id, true);
    while (ai2.list().at(-1)!.state === 'working') await new Promise((r) => setTimeout(r, 20));
    expect(ai2.talk(ai2.list().at(-1)!.id).filter((l) => l.kind === 'error')).toEqual([]);
    expect(ai2.ideas()).toEqual([]);
    const [two, one] = ai2.story(kim, 'duck-pond');
    expect([one!.version, one!.author, one!.ideas]).toEqual([1, 'Dora & Claude', []]);
    expect([two!.version, two!.author, two!.ideas]).toEqual([2, 'Dan & Claude', ['Kim']]);
    expect(one!.log![0]).toEqual({ kind: 'you', text: 'a race of ducks', by: 'Dora' });
    expect(two!.log![0]).toEqual({ kind: 'you', text: 'More stars please', by: 'Kim' });
    expect(two!.log!.some((l) => l.text === 'A pond.')).toBe(false);
    // The author, the origin and the idea survive in git alone.
    const again = new Library(join(dir, 'games'));
    await again.open();
    expect(again.history('duck-pond').at(-1)!.ideas).toEqual(['Kim']);
  });
  test('an idea that is taken in the middle of the work reaches Claude', { timeout: 60_000 }, async () => {
    requests.length = 0;
    const code = GOOD.replace('Duck Race', 'Duck Lake');
    const ai = new Ai(db, games, claude([{ tools: [['write_game', { code }]] }, { tools: [['playtest', {}]] }, { say: 'Fine.' }, { say: 'Hats, too.' }]));
    const id = await ai.start(dev, 'a lake', [], false);
    ai.suggest(user('Lou'), 'Ducks wear hats', id, null);
    await ai.decide(dev, ai.ideas().at(-1)!.id, true);
    while (ai.list().at(-1)!.state === 'working') await new Promise((r) => setTimeout(r, 20));
    expect(ai.list().at(-1)!.state).toBe('done');
    expect(JSON.stringify(requests.at(-1)!.messages)).toContain('Ducks wear hats');
    expect(ai.story(dev, 'duck-lake')[0]!.ideas).toEqual(['Lou']);
    for (let i = 1; i < requests.length; i++) expect(requests[i]!.messages.slice(0, requests[i - 1]!.messages.length)).toEqual(requests[i - 1]!.messages);
  });
  test('whoever may no longer use it is stopped at the next step', { timeout: 60_000 }, async () => {
    const eva = user('Eva', 'dev');
    const steps = claude([{ tools: [['list_games', {}]] }, { tools: [['write_game', { code: GOOD.replace('Duck Race', 'Late Duck') }]] }, { say: 'Done.' }]);
    const messages = steps.beta.messages as unknown as { stream: (o: unknown) => unknown };
    const inner = messages.stream;
    let n = 0;
    messages.stream = (o) => {
      if (n++ === 1) db.run("UPDATE users SET role = 'user' WHERE id = 'Eva'");
      return inner(o);
    };
    const ai = new Ai(db, games, steps);
    await ai.start(eva, 'a late duck', [], false);
    while (ai.list()[0]!.state === 'working') await new Promise((r) => setTimeout(r, 20));
    expect([ai.list()[0]!.state, ai.list()[0]!.game]).toEqual(['failed', null]);
    expect(games.library.latest('late-duck')).toBeFalsy();
    expect(n).toBe(2);
  });
  test('a talk that broke off before its tools ran can go on', { timeout: 60_000 }, async () => {
    const ida = user('Ida', 'dev');
    const steps = claude([{ tools: [['list_games', {}]] }, { say: 'Here I am again.' }]);
    const messages = steps.beta.messages as unknown as { stream: (o: unknown) => { finalMessage: () => Promise<unknown> } };
    const inner = messages.stream;
    let n = 0;
    messages.stream = (o) => {
      const s = inner(o);
      const answer = s.finalMessage;
      if (!n++)
        s.finalMessage = () => {
          db.run("UPDATE users SET role = 'user' WHERE id = 'Ida'");
          return answer();
        };
      return s;
    };
    const ai = new Ai(db, games, steps);
    const id = await ai.start(ida, 'an early duck', [], false);
    const ready = async () => {
      while (ai.list()[0]!.state === 'working') await new Promise((r) => setTimeout(r, 20));
      return ai.list()[0]!.state;
    };
    expect(await ready()).toBe('failed');
    db.run("UPDATE users SET role = 'dev' WHERE id = 'Ida'");
    ai.more(db.get<User>("SELECT * FROM users WHERE id = 'Ida'")!, id, 'go on');
    expect(await ready()).toBe('done');
    // Each tool that was asked for has its answer, or is not there.
    expect(JSON.stringify(requests.at(-1)!.messages)).not.toContain('tool_use');
  });
  test('an idea that was taken and not heard is open again after a restart', () => {
    const ai = new Ai(db, games, claude([]));
    ai.suggest(user('Ned'), 'Ducks can fly', null, 'longship');
    const { id } = ai.ideas().at(-1)!;
    db.run("UPDATE ideas SET state = 'queued', job = 'gone' WHERE id = ?", id);
    expect(ai.ideas().some((i) => i.id === id)).toBe(false);
    expect(new Ai(db, games, claude([])).ideas().find((i) => i.id === id)).toMatchObject({ text: 'Ducks can fly', userName: 'Ned' });
  });
  test('children can not suggest, and nobody can flood', () => {
    const ai = new Ai(db, games, claude([]));
    expect(() => ai.suggest({ ...dev, kid: 1 }, 'more ducks', null, 'longship')).toThrow('grown-up');
    const max = user('Max');
    for (let i = 0; i < 5; i++) ai.suggest(max, 'idea ' + i, null, 'longship');
    expect(() => ai.suggest(max, 'one more', null, 'longship')).toThrow('Five');
  });
});

test('each try of a request that another model finished has its price', { timeout: 30_000 }, async () => {
  const one = { input_tokens: 1000, output_tokens: 1000, cache_creation: null, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 };
  const m = {
    model: 'claude-opus-4-8',
    content: [{ type: 'text', text: 'No game today.' }],
    stop_reason: 'end_turn',
    usage: {
      ...one,
      iterations: [
        { ...one, type: 'message', model: 'claude-opus-5-6' },
        { ...one, type: 'fallback_message', model: 'claude-opus-4-8' },
      ],
    },
  };
  const ai = new Ai(db, games, { beta: { messages: { stream: () => ({ on() {}, finalMessage: async () => m }) } } } as unknown as Anthropic);
  await ai.start(dev, 'a quiet evening', [], false);
  while (ai.list()[0]!.state === 'working') await new Promise((r) => setTimeout(r, 10));
  expect(ai.list()[0]!.costUsd).toBeCloseTo(0.024 + 0.03, 5);
});

test('what was stopped in the middle still counts for the budget', { timeout: 30_000 }, async () => {
  const usage = { input_tokens: 100_000, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 };
  let fail = (_: Error) => {};
  const stream = () => ({
    on() {},
    currentMessage: { model: 'claude-opus-5-6', content: [{ type: 'text', text: 'x'.repeat(3000) }], usage },
    finalMessage: () => new Promise((_, no) => (fail = no)),
  });
  const ai = new Ai(db, games, { beta: { messages: { stream } } } as unknown as Anthropic);
  const id = await ai.start(dev, 'something long', [], false);
  await new Promise((r) => setTimeout(r, 30));
  ai.stop(dev, id);
  fail(new Error('Stopped'));
  while (ai.list()[0]!.state === 'working') await new Promise((r) => setTimeout(r, 10));
  expect(ai.list()[0]!.costUsd).toBeGreaterThan(0.4);
});

test('a change that somebody else was faster with becomes a game of its own', { timeout: 60_000 }, async () => {
  const { id } = await games.create(dev, GOOD.replace('Duck Race', 'Goose Race'), { from: [], note: '', tested: true });
  const mine = GOOD.replace('Duck Race', 'Goose Race').replace('count: 5', 'count: 7');
  requests.length = 0;
  let n = 0;
  const steps = claude([{ tools: [['write_game', { code: mine }]] }, { tools: [['playtest', {}]] }, { say: 'There.' }]);
  const inner = (steps.beta.messages as unknown as { stream: (o: unknown) => unknown }).stream;
  (steps.beta.messages as unknown as { stream: (o: unknown) => unknown }).stream = (o) => {
    if (n++ === 1) void games.library.save(id, mine.replace('count: 7', 'count: 9'), { author: 'Uwe', note: 'faster', base: 1 });
    return inner(o);
  };
  const ai = new Ai(db, games, steps);
  await ai.start(dev, 'more ducks', [id], true);
  while (ai.list()[0]!.state === 'working') await new Promise((r) => setTimeout(r, 20));
  const job = ai.list()[0]!;
  expect([job.state, job.game]).toEqual(['done', id + '-2']);
  expect(games.library.history(id).map((v) => v.author)).toEqual(['Dora', 'Uwe']);
  expect(games.library.history(id + '-2')[0]!.from).toEqual([id + '/v1']);
});

test('finds the games of a wish by itself, and knows which it may change', { timeout: 60_000 }, async () => {
  const { id } = await games.create(dev, GOOD.replace('Duck Race', 'Swan Race'), { from: [], note: '', tested: true });
  const work: Answer[] = [{ tools: [['edit_game', { old: 'count: 5', new: 'count: 6' }]] }, { say: 'One more swan.' }];
  const { job, ai } = await wish([{ tools: [['take_games', { ids: [id], change: true }]] }, ...work]);
  expect([job.state, job.game, games.library.latest(id)]).toEqual(['done', id, 2]);
  expect(JSON.stringify(requests[0]!.messages)).toContain('swan-race: Swan Race');
  expect(ai.talk(job.id).some((l) => l.text === 'Changes “Swan Race”')).toBe(true);
  // Once the work has begun, another game can only be read.
  const late = await wish([
    { tools: [['write_game', { code: GOOD.replace('Duck Race', 'Swan Song') }]] },
    { tools: [['take_games', { ids: [id], change: true }]] },
  ]);
  expect([late.job.game, games.library.latest(id)]).toEqual(['swan-song', 2]);

  // Not everybody's game: a player gets a copy, and a mix knows where it comes from.
  const auth = new Auth(db);
  await auth.register(auth.invite(dev, 'user', false, 1, 1), 'Pia', 'only for this test', 'local');
  const pia = db.get<User>("SELECT * FROM users WHERE name = 'Pia'")!;
  db.setConfig('ai.role', 'user');
  const run = async (steps: Answer[]) => {
    const ai = new Ai(db, games, claude(steps));
    await ai.start(pia, 'swans', [], false);
    while (ai.list()[0]!.state === 'working') await new Promise((r) => setTimeout(r, 20));
    return { job: ai.list()[0]!, ai };
  };
  const copy = await run([
    { tools: [['take_games', { ids: [id], change: true }]] },
    { tools: [['edit_game', { old: 'Swan Race', new: 'Pia Race' }]] },
    { say: 'Yours.' },
  ]);
  expect([copy.job.game, games.library.latest(id)]).toEqual(['pia-race', 2]);
  expect(games.library.history('pia-race')[0]!.from).toEqual([id + '/v2']);
  // A draft of somebody else is no game for it.
  const { id: secret } = await games.create(pia, GOOD.replace('Duck Race', 'Hidden Race'), { from: [], note: '', tested: true });
  const { ai: other, job: none } = await wish([{ tools: [['take_games', { ids: [secret], change: false }]] }, { say: 'Sorry.' }]);
  expect(JSON.stringify(requests)).not.toContain('Hidden Race');
  expect(other.talk(none.id).some((l) => l.text.includes('Hidden'))).toBe(false);
  db.run("DELETE FROM config WHERE key = 'ai.role'");
});

test('Claude helps in the workshop: on the text of the editor, and it saves nothing', async () => {
  requests.length = 0;
  const place = { id: 'w1', text: GOOD, lines: [{ kind: 'error' as const, text: 'tick: oops', line: 3, at: 2, n: 4 }], now: null };
  const ai = new Ai(
    db,
    games,
    claude([
      { tools: [['look_at_match', {}]] },
      { tools: [['edit_game', { old: 'count: 5', new: 'count: 6' }]] },
      { tools: [['edit_game', { old: 'area: 6', new: 'area: 7' }]] },
    ]),
  );
  await expect(ai.start(dev, 'more stars', [], false, dev.name, true)).rejects.toThrow('beside its code');
  ai.bench = () => place;
  const drafts: string[] = [];
  ai.onDraft = (user, before, code) => {
    expect([user, before]).toEqual([dev.id, drafts.at(-1) ?? GOOD]);
    drafts.push(code);
    // The player types at the same time.
    if (drafts.length === 1) drafts.push((place.text = code.replace("'x'", "'Catch them'")));
  };
  const many = games.list(dev).length;
  const id = await ai.start(dev, 'more stars', [], false, dev.name, true);
  while (ai.list().find((j) => j.id === id)!.state === 'working') await new Promise((r) => setTimeout(r, 20));
  expect(ai.list().find((j) => j.id === id)).toMatchObject({ state: 'done', bench: 'w1', game: null });
  expect(place.text).toBe(GOOD.replace('count: 5', 'count: 6').replace('area: 6', 'area: 7').replace("'x'", "'Catch them'"));
  expect(games.list(dev).length).toBe(many);
  const said = JSON.stringify(requests.at(-1)!.messages);
  expect(said).toContain('ERROR line 3: tick: oops (4 times)');
  expect(said).toContain('The player has changed the draft in the meantime');
});
