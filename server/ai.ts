// The computer in the lobby: Claude writes and changes games. It works with a few tools only (read a
// game, write and edit the draft, playtest it with bots), so the loop and the tests stay on this
// server, and what it writes runs only in the sandbox.
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import type { AiJob, Role, Chapter, Idea, TalkLine } from '../shared/protocol.ts';
import { isRole, rank, type User } from './auth.ts';
import type { Db } from './db.ts';
import { z } from 'zod';
import { GUIDE, TOOLS, read, tool, useTool, type Answer } from './desk.ts';
import type { Games } from './games.ts';
import type { Bench } from './matches.ts';
import { Conflict } from './library.ts';
import { HttpError } from './http.ts';
import { playtestOf } from './rooms.ts';

type Message = Anthropic.Beta.Messages.BetaMessageParam;
const DEFAULT_MODEL = 'claude-opus-5-6';
const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;
type Effort = (typeof EFFORTS)[number];
const MAX_TURNS = 40;
/** Dollars per million tokens: input, output, cache read. Writing the cache costs 1.25 times the input. */
const PRICES: Record<string, [number, number, number]> = {
  'claude-opus-5-6': [4, 20, 0.2],
  'claude-sonnet-5-6': [2, 10, 0.1],
  'claude-haiku-5-5': [0.1, 0.5, 0.01],
  'claude-fable-5-2': [8, 40, 0.2],
};

/** Models that may take over when a filter stops the chosen one. */
const OTHERS: typeof PRICES = {
  'claude-opus-5-5': [4, 20, 0.2],
  'claude-opus-4-8': [5, 25, 0.5],
  'claude-sonnet-5-5': [2, 10, 0.1],
  'claude-sonnet-5': [2, 10, 0.2],
};
const KEEP_JOBS = 20;
const CLOSED = 'The workshop is closed';

interface Job extends AiJob {
  log: TalkLine[];
  /** The game that is changed; null makes a new one. */
  target: string | null;
  /** The newest version of it when Claude read it. */
  base: number;
  from: string[];
  draft: string;
  /** What is saved already, or what it began with. */
  start: string;
  /** The draft as it was when a playtest found nothing wrong. */
  good: string;
  messages: Message[];
  /** Fixed for a whole conversation: what Claude has thought, and the cache, belong to one model. */
  model: string;
  effort: Effort;
  abort: AbortController;
  /** Where the talk about the version in the making begins in the log. */
  chapter: number;
  /** Ideas that were taken while it works. They wait for the next place where Claude listens. */
  queue: Idea[];
  note: string;
  /** Whose ideas go into the next version. */
  credit: string[];
  /** What somebody in the workshop has said while it works. */
  asides: string[];
}
const DRAFT = tool('read_draft', 'Shows the draft as it is now. In a workshop the player changes it, too.');
const MATCH = tool(
  'look_at_match',
  'Only in a workshop: how the match of the player stands right now, which runs the draft beside the editor. The time, game.state, the players, and the last lines of the console with their places in the script.',
);
const BENCH = `You sit beside this player in the workshop. On one side there is the editor with the draft, on the other a match that runs it, and each of your changes goes into both at once, while they play. So:
- Change the draft in small steps with edit_game, each of which leaves a game that works. Use write_game only for a new game.
- The player types in the same draft. When an old text is not there any more, use read_draft.
- When something is wrong in the match, begin with look_at_match.
- Nothing is saved by you: the player does that. Playtest once when you are done with something larger.
- Answer in one to three short sentences. Here you may name lines and functions, because they see the code. When they only ask something, answer and change nothing.`;
const inWords = (b: Bench): string => {
  const n = b.now;
  const match = n
    ? [
        `Second ${Math.round(n.frame / 30)}${n.over ? ', the match is over' : n.still ? ', the time stands still' : ''}. ${n.things} things, the script takes ${n.ms} ms a step.`,
        ...n.state.map(([k, v]) => 'game.state.' + k + ' = ' + v),
        ...n.players.map(([k, v]) => k + ': ' + v),
      ]
    : ['The match has not begun yet.'];
  return [
    ...match,
    'Console:',
    ...(b.lines
      .slice(-30)
      .map((l) => (l.kind === 'error' ? 'ERROR ' : '') + (l.line ? 'line ' + l.line + ': ' : '') + l.text + (l.n > 1 ? ' (' + l.n + ' times)' : '')) || []),
    ...(b.lines.length ? [] : ['nothing']),
  ].join('\n');
};
const IDEAS =
  'SELECT i.id, i.job, i.game, i.user, u.name userName, i.text, i.state, i.taker, t.name takerName, i.reply FROM ideas i JOIN users u ON u.id = i.user LEFT JOIN users t ON t.id = i.taker WHERE i.state = ';

/** People name or describe the games that they mean, and Claude finds them. */
const TAKE = tool(
  'take_games',
  'Begins from games that there are already, before anything is written, and shows their scripts. Use it when the wish names or describes a game to change, to vary or to mix with others. With one game the draft is a copy of it.',
  {
    ids: z.array(z.string()).min(1).max(3).describe('Their ids from the list'),
    change: z
      .boolean()
      .describe(
        'true: the wish asks for this one game itself to be different, so it gets a new version. false: a new game with a name of its own comes out of it, also when the wish leaves it open',
      ),
  },
);
const ALL = [TAKE, ...TOOLS, DRAFT, MATCH];

/** Only this key, whatever else the environment says. */
const withKey = (apiKey: string) => new Anthropic({ apiKey, authToken: null });

export class Ai {
  private db: Db;
  private games: Games;
  private client: Anthropic | null = null;
  /** The one from the environment, or from a sign-in on this machine. */
  private own: Anthropic | null = null;
  private jobs = new Map<string, Job>();
  private system: Anthropic.Beta.Messages.BetaTextBlockParam[];
  onChange: () => void = () => undefined;
  /** The workshop that somebody has open, and what tells it of new code. */
  bench: (user: string) => Bench | null = () => null;
  onDraft: (user: string, before: string, code: string) => void = () => undefined;
  onDone: (job: AiJob) => void = () => undefined;
  /** News, and the games and people that they tell about: whoever can't see one of them must not hear it. */
  onIdea: (text: string, about: string[], from: string[]) => void = () => undefined;

  constructor(db: Db, games: Games, client?: Anthropic) {
    this.db = db;
    this.games = games;
    // The work of before is gone: what it had not heard can be taken again, and belongs to no job.
    db.run("UPDATE ideas SET state = 'open' WHERE state = 'queued'");
    db.run("UPDATE ideas SET job = NULL WHERE state = 'open' AND game IS NULL");
    const env = process.env;
    if (client) this.own = client;
    else if (env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN || env.ANTHROPIC_PROFILE || existsSync(join(homedir(), '.config/anthropic')))
      this.own = new Anthropic();
    const key = db.config<string>('ai.key', '');
    this.client = key ? withKey(key) : this.own;
    // It never changes while the server runs, so it is read from the cache after the first request.
    this.system = [
      { type: 'text', text: GUIDE },
      { type: 'text', text: '<api file="forkade.d.ts">\n' + read('forkade.d.ts') + '</api>' },
      {
        type: 'text',
        text: ['last-circle.ts', 'bad-manners.ts', 'last-light.ts'].map((f) => '<example file="' + f + '">\n' + read(f) + '</example>').join('\n'),
        cache_control: { type: 'ephemeral', ttl: '1h' },
      },
    ];
  }

  get ready(): boolean {
    return this.client !== null;
  }
  /** Where the key comes from. The key itself never leaves the server, not even in part. */
  get source(): 'game' | 'server' | null {
    return this.client === null ? null : this.client === this.own ? 'server' : 'game';
  }
  /** A key from the admin panel, once Claude has accepted it. An empty one takes it away again. */
  async setKey(key: string) {
    if (!key) {
      this.db.run("DELETE FROM config WHERE key = 'ai.key'");
      this.client = this.own;
      return;
    }
    if (!/^sk-ant-[\w-]{10,300}$/.test(key)) throw new HttpError(400, 'A Claude key begins with sk-ant-');
    const client = withKey(key);
    try {
      // Costs nothing.
      await client.models.list({ limit: 1 }, { timeout: 15_000, maxRetries: 1 });
    } catch (e) {
      // Only our own words: the error of the library knows the request.
      if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError)
        throw new HttpError(400, 'Claude does not accept this key');
      throw new HttpError(502, 'Claude does not answer right now, so the key was not saved. Try again.');
    }
    this.db.setConfig('ai.key', key);
    this.client = client;
  }

  /** All of a talk. */
  talk(id: string): TalkLine[] {
    return this.jobs.get(id)?.log ?? [];
  }

  list(): AiJob[] {
    return [...this.jobs.values()].map(({ id, user, userName, game, about, state, bench, prompt, costUsd }) => ({
      bench,
      id,
      user,
      userName,
      game,
      about,
      state,
      prompt: prompt.slice(0, 200),
      costUsd,
    }));
  }

  /** The ideas that wait for a dev or for the Claude of one, and what was answered last. The newest last. */
  ideas(): Idea[] {
    const some = (state: string, n: number) => this.db.all<Idea>(IDEAS + '? ORDER BY i.id DESC LIMIT ?', state, n).reverse();
    return [...some('done', 10), ...some('passed', 40), ...some('open', 60)];
  }

  /** Whose idea it is, also when it is too old for the list. */
  ideaBy(id: number): string | undefined {
    return this.db.get<{ user: string }>('SELECT user FROM ideas WHERE id = ?', id)?.user;
  }

  /** Anybody but a child may suggest something: for the work of now, for a game, or a new game. */
  suggest(u: User, text: string, job: string | null, game: string | null) {
    if (u.kid) throw new HttpError(403, 'Ask a grown-up for this');
    if (text.length < 3) throw new HttpError(400, 'What is your idea?');
    if (job && !this.jobs.has(job)) throw new HttpError(404, 'The computer does not remember this');
    if (!job && game) this.games.need(u, game);
    const open = this.db.get<{ n: number }>("SELECT count(*) n FROM ideas WHERE user = ? AND state = 'open'", u.id)!.n;
    if (open >= 5) throw new HttpError(429, 'Five of your ideas are still waiting. Take one back first.');
    this.db.run('INSERT INTO ideas (job, game, user, text, at) VALUES (?, ?, ?, ?, ?)', job, job ? this.jobs.get(job)!.game : game, u.id, text, Date.now());
    this.onChange();
  }

  /** Takes an idea or turns it down. Devs and admins decide; one can take back an idea of one's own. */
  async decide(u: User, id: number, yes: boolean) {
    const idea = this.db.get<Idea>(IDEAS + "'open' AND i.id = ?", id);
    if (!idea) throw new HttpError(404, 'This idea is gone');
    if (rank(u.role) < 1 && (yes || idea.user !== u.id)) throw new HttpError(403, 'Only for devs');
    if (!yes) return this.settle(idea, 'declined');
    this.mayUse(u);
    const job = idea.job ? this.jobs.get(idea.job) : undefined;
    // Two people may press the button at the same time.
    if (!this.settle(idea, job?.state === 'working' ? 'queued' : 'taken')) throw new HttpError(404, 'This idea is gone');
    try {
      if (job?.state === 'working') {
        job.queue.push(idea);
        this.say(job, 'do', u.name + ' takes an idea of ' + idea.userName);
      } else if (job && job.user === u.id) this.more(u, job.id, idea.text, idea.userName);
      else {
        const game = idea.game ?? job?.game;
        if (!game && idea.job) throw new HttpError(409, 'There is no game yet that this belongs to');
        await this.start(u, idea.text, game ? [game] : [], !!game, idea.userName);
      }
    } catch (e) {
      this.db.run("UPDATE ideas SET state = 'open' WHERE id = ?", id);
      this.onChange();
      throw e;
    }
    const about = [idea.game, job?.game, ...(job?.about ?? [])].filter((id) => typeof id === 'string');
    this.onIdea(u.name + ' takes the idea of ' + idea.userName + ': ' + idea.text.slice(0, 80), about, [u.id, idea.user]);
  }
  /** A dev lets an idea through to their own Claude, or takes it back from there. Nobody else's Claude reads it. */
  pass(u: User, id: number, on: boolean) {
    if (u.kid || rank(u.role) < 1) throw new HttpError(403, 'Only for devs');
    // An admin helps when that dev is gone.
    const done = on
      ? this.db.run("UPDATE ideas SET state = 'passed', taker = ? WHERE id = ? AND state = 'open'", u.id, id)
      : this.db.run(
          "UPDATE ideas SET state = 'open', taker = NULL WHERE id = ? AND state = 'passed' AND (taker = ? OR ?)",
          id,
          u.id,
          rank(u.role) >= 2 ? 1 : 0,
        );
    if (!done) throw new HttpError(404, 'This idea is gone');
    this.onChange();
  }
  passed(u: User): Idea[] {
    return rank(u.role) < 1 ? [] : this.db.all<Idea>(IDEAS + "'passed' AND i.taker = ? ORDER BY i.id", u.id);
  }
  /** The answer of that Claude. With a game the wish has come true. */
  reply(u: User, id: number, text: string, done: boolean, made?: { game: string; version: number }) {
    const idea = this.passed(u).find((i) => i.id === id);
    if (!idea) throw new HttpError(404, 'This wish was not let through to you');
    this.db.run('UPDATE ideas SET reply = ?, state = ?, game = coalesce(?, game) WHERE id = ?', text, done ? 'done' : 'passed', made?.game ?? null, id);
    if (made) {
      const log: TalkLine[] = [
        { kind: 'you', text: idea.text, by: idea.userName },
        { kind: 'say', text },
      ];
      // The same code again is the same version, and keeps the talk that led to it.
      this.db.run('INSERT OR IGNORE INTO talks VALUES (?, ?, ?)', made.game, made.version, JSON.stringify(log));
    }
    this.onChange();
    const about = made?.game ?? idea.game;
    this.onIdea('An answer for ' + idea.userName + ': ' + text.slice(0, 120), about ? [about] : [], [u.id, idea.user]);
  }
  private settle(idea: Idea, state: 'taken' | 'queued' | 'declined'): boolean {
    const ok = this.db.run("UPDATE ideas SET state = ? WHERE id = ? AND state = 'open'", state, idea.id) > 0;
    this.onChange();
    return ok;
  }
  /** Tells Claude about the ideas that were taken in the meantime. */
  private listen(job: Job): string {
    const said = job.asides.splice(0);
    if (said.length) return 'The player says:\n' + said.join('\n');
    const ideas = job.queue.splice(0);
    for (const i of ideas) {
      this.db.run("UPDATE ideas SET state = 'taken' WHERE id = ?", i.id);
      this.log(job, { kind: 'you', text: i.text, by: i.userName });
    }
    for (const i of ideas) {
      job.note += ' + ' + i.text.slice(0, 60);
      if (i.user !== job.user && !job.credit.includes(i.userName)) job.credit.push(i.userName);
    }
    return ideas.length ? 'Another wish for the draft came in. Work it in, and playtest again:\n' + ideas.map((i) => i.text).join('\n') : '';
  }

  /** How the versions of a game came to be, the newest first. */
  story(u: User, id: string): Chapter[] {
    const g = this.games.need(u, id);
    const talks = new Map(this.db.all<{ version: number; log: string }>('SELECT version, log FROM talks WHERE game = ?', g.id).map((t) => [t.version, t.log]));
    return this.games.library
      .history(g.id)
      .map((h) => ({
        version: h.n,
        author: h.author,
        note: h.note,
        at: h.at,
        from: h.from,
        ideas: h.ideas,
        log: talks.has(h.n) ? (JSON.parse(talks.get(h.n)!) as TalkLine[]) : null,
      }))
      .reverse();
  }
  /** Keeps the talk with the version that came out of it. */
  private keep(job: Job, game: string, version: number) {
    this.db.run('INSERT OR REPLACE INTO talks VALUES (?, ?, ?)', game, version, JSON.stringify(job.log.slice(job.chapter).slice(-3000)));
    job.chapter = job.log.length;
  }

  /** What an admin has set in the game comes before the environment. All of it counts at once. */
  settings(): { budget: number; role: Role; model: string; effort: Effort } {
    const env = process.env;
    const effort = EFFORTS.find((e) => e === env.FORKADE_EFFORT) ?? 'medium';
    return {
      budget: this.db.config('ai.budget', env.FORKADE_AI_BUDGET && Number(env.FORKADE_AI_BUDGET) >= 0 ? Number(env.FORKADE_AI_BUDGET) : 10),
      role: this.db.config<Role>('ai.role', 'dev'),
      model: this.db.config('ai.model', env.FORKADE_MODEL || DEFAULT_MODEL),
      effort: this.db.config<Effort>('ai.effort', effort),
    };
  }
  configure(o: { budget?: unknown; role?: unknown; model?: unknown; effort?: unknown }) {
    const budget = Number(o.budget);
    if (!isRole(o.role) || o.budget === '' || o.budget === null || !(budget >= 0 && budget <= 1000)) throw new HttpError(400, 'A role and a budget');
    const { model } = this.settings();
    // Only models with a known price: the budget depends on it. The one from the environment may stay.
    if (typeof o.model !== 'string' || !(o.model === model || Object.hasOwn(PRICES, o.model))) throw new HttpError(400, 'Which model?');
    if (!EFFORTS.includes(o.effort as Effort)) throw new HttpError(400, 'Which effort?');
    for (const [k, v] of Object.entries({ budget, role: o.role, model: o.model, effort: o.effort })) this.db.setConfig('ai.' + k, v);
    this.onChange();
  }
  get models(): string[] {
    return [...new Set([...Object.keys(PRICES), this.settings().model])];
  }
  spent(): number {
    return this.db.get<{ usd: number | null }>('SELECT sum(usd) usd FROM ai_usage WHERE at > ?', Date.now() - 86_400_000)?.usd ?? 0;
  }

  private mayUse(u: User) {
    const { role } = this.settings();
    if (u.kid) throw new HttpError(403, 'Ask a grown-up for this');
    if (rank(u.role) < rank(role)) throw new HttpError(403, 'Only ' + role + 's can use the computer');
  }
  /** Whose job it is, with the rights of this moment: an admin may have changed them while it works. */
  private owner(job: Job): User {
    const u = this.db.get<User>('SELECT * FROM users WHERE id = ?', job.user);
    if (!u) throw new Error('Stopped');
    this.mayUse(u);
    if (job.target && !this.games.edits(u, this.games.need(u, job.target))) throw new Error('You can’t change this game any more');
    return u;
  }

  private check(u: User) {
    if (!this.client) throw new HttpError(503, 'The computer has no key. An admin can set one in the admin panel.');
    this.mayUse(u);
    if (this.spent() >= this.settings().budget) throw new HttpError(429, 'The budget for today is used up');
    if ([...this.jobs.values()].some((j) => j.user === u.id && j.state === 'working'))
      throw new HttpError(409, 'The computer is still working on your last wish');
    if ([...this.jobs.values()].filter((j) => j.state === 'working').length >= 3) throw new HttpError(429, 'The computer is busy. Try again in a minute.');
  }

  /** The games that Claude may look at for somebody: what everybody may see, and their own. Others can read along. */
  private open(u: User) {
    return this.games.list(u).filter((g) => g.status === 'published' || g.status === 'beta' || g.owner === u.id);
  }

  /** Claude has found out which games the wish is about. */
  private async take(job: Job, input: unknown): Promise<Answer> {
    const o = TAKE.schema.safeParse(input);
    if (!o.success) return { text: 'The input is not valid: ' + o.error.message, error: true };
    const { ids, change } = o.data as { ids: string[]; change: boolean };
    if (job.game || job.draft !== job.start || job.from.length)
      return { text: 'The work has begun already. Use read_game to look at another game.', error: true };
    const u = this.owner(job);
    const open = this.open(u);
    const list = [...new Set(ids)].map((id) => open.find((g) => g.id === id));
    if (!list.every((g) => !!g)) return { text: 'There is no such game: ' + ids.filter((id) => !open.some((g) => g.id === id)).join(', '), error: true };
    const text = await this.begin(
      job,
      u,
      list.map((g) => g.id),
      change,
    );
    this.say(job, 'do', (job.target ? 'Changes ' : 'Starts from ') + list.map((g) => '“' + g.title + '”').join(' and '));
    return { text };
  }

  /** Puts games under a job, and says to Claude what they are for. */
  private async begin(job: Job, u: User, ids: string[], change: boolean): Promise<string> {
    const lib = this.games.library;
    const rows = ids.map((id) => ({ ...this.games.need(u, id), version: lib.latest(id) }));
    const codes = await Promise.all(rows.map((r) => lib.code(r.id, r.version)));
    const one = rows.length === 1 ? rows[0]! : null;
    const mine = !!one && change && this.games.edits(u, one);
    if (one) job.draft = job.start = codes[0]!;
    // Who can't see one of them doesn't see this work either.
    job.about = [...new Set([...job.about, ...ids])];
    if (mine) {
      job.target = job.game = one.id;
      job.base = one.version;
    } else job.from = rows.map((r) => r.id + '/v' + r.version);
    return (
      codes.map((c, i) => '<game id="' + rows[i]!.id + '">\n' + c + '</game>\n').join('') +
      (mine
        ? 'The draft is this game. Change it as it was wished for, and keep what isn’t mentioned.'
        : one
          ? (change ? 'This player may not change the game itself. ' : '') + 'The draft is a copy of it. Make a new version of it under a name of its own.'
          : 'Make a new game that combines these, with a name of its own.')
    );
  }

  /** Starts on a wish. ids: the games that it is about, when that is known already. Otherwise Claude finds out. */
  async start(u: User, prompt: string, ids: string[], change: boolean, by = u.name, bench = false): Promise<string> {
    this.check(u);
    const place = bench ? this.bench(u.id) : null;
    if (bench && !place) throw new HttpError(409, 'Play the game first, beside its code');
    const job: Job = {
      id: randomUUID().slice(0, 8),
      user: u.id,
      userName: u.name,
      bench: place?.id ?? null,
      asides: [],
      game: null,
      about: [],
      state: 'working',
      prompt,
      log: [{ kind: 'you', text: prompt, by }],
      chapter: 0,
      queue: [],
      note: prompt.slice(0, 120),
      credit: by === u.name ? [] : [by],
      costUsd: 0,
      target: null,
      base: 0,
      from: [],
      draft: place?.text ?? '',
      start: place?.text ?? '',
      good: '',
      messages: [],
      model: this.settings().model,
      effort: this.settings().effort,
      abort: new AbortController(),
    };
    const about = place
      ? BENCH + '\n\nThe draft:\n' + place.text
      : ids.length
        ? await this.begin(job, u, ids.slice(0, 3), change)
        : 'The games there are:\n' +
          this.open(u)
            .map((g) => g.id + ': ' + g.title + (g.manifest ? '. ' + g.manifest.about : '') + (g.owner === u.id ? ' (by this player)' : ''))
            .join('\n') +
          '\n\nWhen the wish is about one or more of them, begin with take_games. Otherwise make a new game.';
    job.messages.push({ role: 'user', content: about + '\n\nThe wish:\n' + prompt });
    // Again: reading the code took a moment.
    this.check(u);
    this.jobs.set(job.id, job);
    const old = [...this.jobs.values()].filter((j) => j.state !== 'working');
    for (const j of old.slice(0, Math.max(0, old.length - KEEP_JOBS))) this.jobs.delete(j.id);
    void this.work(job);
    return job.id;
  }

  /** Goes on with a job that is done: "make it faster". */
  more(u: User, id: string, prompt: string, by = u.name) {
    const job = this.jobs.get(id);
    if (!job || job.user !== u.id) throw new HttpError(404, 'The computer does not remember this');
    if (job.bench && job.state === 'working') {
      job.asides.push(prompt);
      return this.log(job, { kind: 'you', text: prompt, by });
    }
    this.check(u);
    if (job.bench && !this.place(job)) throw new HttpError(409, 'Play the game first, beside its code');
    if (job.game && this.games.library.latest(job.game) !== job.base)
      throw new HttpError(409, 'Somebody has changed ' + job.game + ' since then. Start again from the game as it is now.');
    job.state = 'working';
    job.abort = new AbortController();
    job.prompt = prompt;
    job.chapter = job.log.length;
    job.note = prompt.slice(0, 120);
    job.credit = by === u.name ? [] : [by];
    job.log.push({ kind: 'you', text: prompt, by });
    // From here on it changes the game that it has made.
    if (job.game) job.target = job.game;
    const changed = this.catchUp(job) ? 'The player has changed the draft since then.\n\n' : '';
    job.start = job.draft;
    job.messages.push({ role: 'user', content: changed + prompt });
    void this.work(job);
  }

  stop(u: User, id: string) {
    const job = this.jobs.get(id);
    if (job && (job.user === u.id || u.role === 'admin')) job.abort.abort();
  }

  /** Ends everything that somebody has running. */
  stopAll(user: string) {
    for (const job of this.jobs.values()) if (job.user === user) job.abort.abort();
  }

  private log(job: Job, line: TalkLine) {
    job.log.push({ ...line, text: line.text.slice(0, 12_000) });
    this.onChange();
  }
  private say(job: Job, kind: TalkLine['kind'], text: string) {
    this.log(job, { kind, text });
  }

  private async work(job: Job): Promise<void> {
    this.onChange();
    try {
      let repairs = 0;
      for (;;) {
        await this.converse(job);
        const more = this.listen(job);
        if (more) {
          job.messages.push({ role: 'user', content: more });
          continue;
        }
        // It said no to the wish, or only answered a question: there is nothing to save.
        if (job.draft === job.start) {
          job.state = 'done';
          return this.onChange();
        }
        // In the workshop the player saves, and sees in the match whether it works.
        if (job.bench) {
          job.state = 'done';
          return this.onChange();
        }
        if (job.good !== job.draft) {
          this.say(job, 'do', 'Last check with bots');
          const r = await playtestOf(job.draft);
          if (r.ok) job.good = job.draft;
          else if (repairs++ < 2) {
            job.messages.push({ role: 'user', content: 'The last check found problems. Fix them and playtest again.\n' + r.text });
            continue;
          } else throw new Error('It still has errors: ' + r.errors[0]);
        }
        break;
      }
      // Ideas that came during the last check still belong to this version.
      const late = this.listen(job);
      if (late) {
        job.messages.push({ role: 'user', content: late });
        return await this.work(job);
      }
      if (job.abort.signal.aborted) throw new Error('Stopped');
      const u = this.owner(job);
      const note = job.note.slice(0, 200);
      const saved = job.target ? await this.change(job, u, note) : 0;
      if (job.target && saved) {
        const version = saved;
        job.game = job.target;
        job.base = version;
        this.say(job, 'do', 'Saved as ' + job.target + '/v' + version);
        this.keep(job, job.target, version);
      } else {
        const { id } = await this.games.create({ ...u, name: u.name + ' & Claude' }, job.draft, { from: job.from, note, tested: true, ideas: job.credit });
        job.game = id;
        job.base = 1;
        this.say(job, 'do', 'Saved as ' + id + '/v1');
        this.keep(job, id, 1);
        // Ideas for the work are now ideas for the game.
        this.db.run('UPDATE ideas SET game = ? WHERE job = ? AND game IS NULL', id, job.id);
      }
      job.start = job.draft;
      job.state = 'done';
      this.onDone(job);
    } catch (e) {
      job.state = 'failed';
      // Tools that were asked for and never ran would make every later request of this talk invalid.
      const last = job.messages.at(-1);
      if (last?.role === 'assistant' && Array.isArray(last.content) && last.content.some((b) => b.type === 'tool_use')) job.messages.pop();
      this.say(job, 'error', explain(e));
    }
    // What Claude has not heard, also because it came while the game was saved, can be taken again.
    for (const i of job.queue.splice(0)) this.db.run("UPDATE ideas SET state = 'open' WHERE id = ?", i.id);
    this.onChange();
  }

  /** Saves a new version of the game. 0 when somebody else was faster: then it becomes a game of its own. */
  private async change(job: Job, u: User, note: string): Promise<number> {
    try {
      const { version } = await this.games.save({ id: u.id, name: u.name + ' & Claude' }, job.target!, job.draft, note, job.base, true, job.credit);
      return version;
    } catch (e) {
      if (!(e instanceof Conflict)) throw e;
      this.say(job, 'do', 'Somebody has changed ' + job.target + ' in the meantime, so this becomes a game of its own');
      job.from = [job.target + '/v' + job.base];
      return 0;
    }
  }

  /** The workshop that it was asked in, as long as that is open. */
  private place(job: Job): Bench | null {
    const now = job.bench ? this.bench(job.user) : null;
    return now?.id === job.bench ? now : null;
  }
  /** What the player has typed in the workshop counts for Claude, too. true: there was something. */
  private catchUp(job: Job): boolean {
    const text = this.place(job)?.text;
    if (text === undefined || text === job.draft) return false;
    job.draft = text;
    return true;
  }
  private see(job: Job): Answer {
    const place = this.place(job);
    if (!place) return { text: 'There is no match to look at', error: true };
    this.say(job, 'do', 'Looks at the match');
    return { text: inWords(place) };
  }

  /** The loop: Claude answers, tools run, until it has nothing more to do. */
  private async converse(job: Job) {
    let broken = 0;
    for (let turn = 0; turn < MAX_TURNS; turn++) {
      if (job.abort.signal.aborted) throw new Error('Stopped');
      this.owner(job);
      if (job.bench && !this.place(job)) throw new Error(CLOSED);
      if (this.spent() >= this.settings().budget) throw new Error('The budget for today is used up');
      if (!this.client) throw new Error('The computer has no key any more');
      const stream = this.client.beta.messages.stream(
        {
          model: job.model,
          max_tokens: 64_000,
          thinking: { type: 'adaptive' },
          output_config: { effort: job.effort },
          system: this.system,
          tools: ALL.map(({ name, description, input_schema }) => ({ name, description, input_schema, eager_input_streaming: true })),
          // The conversation grows only at its end, so each request reads the last one from the cache.
          cache_control: { type: 'ephemeral' },
          messages: job.messages,
          // When a safety filter stops the model by mistake, another one takes over.
          // Haiku has none.
          ...(job.model.includes('haiku') ? {} : { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }),
        },
        { signal: job.abort.signal },
      );
      let typed = 0;
      let line: TalkLine | null = null;
      stream.on('inputJson', (part) => {
        typed += part.length;
        if (typed < 400) return;
        const text = 'Writing … ' + (typed / 1000).toFixed(1) + 'k characters';
        if (!line) job.log.push((line = { kind: 'do', text }));
        else line.text = text;
        this.onChange();
      });
      let m: Anthropic.Beta.Messages.BetaMessage;
      try {
        m = await stream.finalMessage();
        broken = 0;
      } catch (e) {
        // What came until here costs money too. How long it is, is only known at the end.
        const part = stream.currentMessage;
        if (part) {
          const chars = JSON.stringify(part.content).length;
          this.bill(job, { ...part, usage: { ...part.usage, output_tokens: Math.max(part.usage.output_tokens, Math.round(chars / 3)), iterations: null } });
        }
        // An input that is not JSON, or a lost connection: the same request again.
        if (e instanceof Anthropic.APIError || job.abort.signal.aborted || broken++ >= 2) throw e;
        continue;
      }
      this.bill(job, m);
      if (m.stop_reason === 'refusal') throw new Error('The computer does not want to make this one');
      if (m.stop_reason === 'max_tokens') {
        if (broken++ >= 2) throw new Error('The game became too long');
        job.messages.push({
          role: 'user',
          content: 'Your last answer was cut off because it was too long. Write a shorter script, or change the draft in smaller steps.',
        });
        continue;
      }
      job.messages.push({ role: 'assistant', content: m.content as Anthropic.Beta.Messages.BetaContentBlockParam[] });
      for (const b of m.content) if (b.type === 'text' && b.text.trim()) this.say(job, 'say', b.text.trim());
      if (m.stop_reason === 'pause_turn') continue;
      if (m.stop_reason !== 'tool_use') return;
      const results: Anthropic.Beta.Messages.BetaToolResultBlockParam[] = [];
      for (const b of m.content) {
        if (b.type !== 'tool_use') continue;
        const typed = this.catchUp(job);
        const before = job.draft;
        const r: Answer =
          b.name === TAKE.name
            ? job.bench
              ? { text: 'In the workshop there is one draft. Use read_game to look at another game.', error: true }
              : await this.take(job, b.input)
            : b.name === DRAFT.name
              ? { text: job.draft || 'There is no draft yet' }
              : b.name === MATCH.name
                ? this.see(job)
                : await useTool(this.games, job, b.name, b.input, this.open(this.owner(job)), (what) => this.say(job, 'do', what));
        if (job.bench && job.draft !== before) {
          const place = this.place(job);
          if (!place) throw new Error(CLOSED);
          place.text = job.draft;
          this.onDraft(job.user, before, job.draft);
        }
        if (typed && b.name !== DRAFT.name) r.text += '\nThe player has changed the draft in the meantime. read_draft shows it.';
        // Who can't open a draft doesn't see the work of somebody who has read it either.
        const read = b.name === 'read_game' && !r.error ? this.games.row(String((b.input as { id?: unknown }).id)) : undefined;
        if (read && read.status !== 'published' && read.status !== 'beta' && !job.about.includes(read.id)) job.about.push(read.id);
        results.push({ type: 'tool_result', tool_use_id: b.id, content: r.text, ...(r.error ? { is_error: true } : {}) });
      }
      const more = this.listen(job);
      job.messages.push({ role: 'user', content: more ? [...results, { type: 'text', text: more }] : results });
    }
    throw new Error('It took too many steps');
  }

  private bill(job: Job, m: Anthropic.Beta.Messages.BetaMessage) {
    // When another model took over, each try has its own line and its own price.
    const tries = (m.usage.iterations ?? []).filter((t) => t.type === 'message' || t.type === 'fallback_message');
    let usd = 0;
    for (const t of tries.length > 1 ? tries : [{ ...m.usage, model: m.model }]) {
      const model = t.model ?? m.model;
      const [i, o, r] = PRICES[model] ?? OTHERS[model] ?? PRICES[job.model] ?? PRICES[DEFAULT_MODEL]!;
      const long = t.cache_creation?.ephemeral_1h_input_tokens ?? 0;
      const made = t.cache_creation_input_tokens ?? 0;
      const kept = t.cache_read_input_tokens ?? 0;
      // Haiku costs five times as much when the request is long.
      const times = model.includes('haiku') && t.input_tokens + made + kept > 100_000 ? 5 : 1;
      usd += (times * (t.input_tokens * i + (made - long) * i * 1.25 + long * i * 2 + kept * r + t.output_tokens * o)) / 1e6;
    }
    job.costUsd += usd;
    this.db.run('INSERT INTO ai_usage VALUES (?, ?, ?)', Date.now(), job.user, usd);
    this.onChange();
  }
}

function explain(e: unknown): string {
  if (e instanceof Anthropic.APIUserAbortError) return 'Stopped';
  if (e instanceof Anthropic.AuthenticationError) return 'The key of the server is not valid';
  if (e instanceof Anthropic.RateLimitError) return 'Too much at once. Try again in a minute.';
  if (e instanceof Anthropic.APIConnectionError) return 'The computer can’t reach the network';
  if (e instanceof Anthropic.APIError) {
    console.error('Claude API:', e.status, e.message);
    return 'The API answered with an error (' + e.status + ')';
  }
  return e instanceof Error ? e.message : String(e);
}
