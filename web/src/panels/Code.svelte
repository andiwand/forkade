<script lang="ts">
  import { onMount } from 'svelte';
  import type { Editor, Problem } from '../lib/editor.ts';
  import { NO_FILL, api, app, drafts, say } from '../lib/store.svelte.ts';
  import Bench from './Bench.svelte';
  import Panel from './Panel.svelte';

  /** since: opens with what has changed since that version. */
  /** docked: beside a match that runs what stands here. */
  let { id, version: want, since: from, docked = false }: { id: string | null; version?: number; since?: number; docked?: boolean } = $props();
  let problems = $state.raw<Problem[]>([]);
  /** What the match runs. */
  let runs = $state('');
  let shownCode = $state('');
  interface Report {
    ok: boolean;
    text: string;
    errors: string[];
  }
  interface Loaded {
    version: number;
    code: string;
    edit: boolean;
    status: string;
    history: { n: number; author: string; note: string }[];
  }
  const START = `// Everything that defineGame and game can do pops up while you type.
defineGame({
  name: 'My Game',
  about: 'Touch the most stars.',
  realm: 'plaza',
  rating: 'everyone',
  players: { min: 1, max: 8, fill: 4 },
  duration: 60,
  use: [collect({ model: 'star', count: 8, area: 12 }), bounds({ radius: 20 })],

  setup(game) {
    game.scatter(['bush', 'rock'], 14, { radius: 18, inner: 5, gap: 2 });
  },
});
`;
  let el: HTMLElement;
  let both = $state<HTMLElement>();
  let ed = $state.raw<Editor | null>(null);
  /** The text that is there before the editor is. */
  let text = $state('');
  let info = $state.raw<Loaded | null>(null);
  let shown = $state(0);
  let note = $state('');
  let changed = $state(false);
  /** Something was typed, so it is no version as it was any more. */
  let typed = $state(false);
  /** What it is compared with: a version, or 0 for not at all. */
  let since = $state(0);
  /** The changes from last time are here again. */
  let back = $state(false);
  let busy = $state('');
  let report = $state.raw<Report | null>(null);
  let error = $state('');
  let last: Loaded | null = null;
  /** The panel is closed, but what was sent off comes back. */
  let gone = false;
  const older = $derived(!!info && !typed && shown < (info.history[0]?.n ?? 0));
  const title = $derived(app.games.find((g) => g.id === id)?.title ?? 'A new game');

  onMount(() => {
    void (async () => {
      const loading = import('../lib/editor.ts');
      const c = id ? await api<Loaded>('games/' + id + '/code' + (want ? '?v=' + want : '')) : null;
      if (gone) return;
      const newest = c?.history[0]?.n ?? 0;
      info = last = c && { ...c, version: newest };
      shown = c?.version ?? 0;
      // Who looks at an old version doesn't mean what they have typed last.
      const d = want ? null : drafts.get(id);
      text = d?.code ?? c?.code ?? START;
      const lib = await loading;
      if (gone) return;
      const e = lib.open(
        el,
        text,
        () => {
          changed = typed = true;
          shownCode = e.get();
        },
        () => void (docked ? play(false) : save()),
        docked ? (lines) => app.order({ do: 'stops', lines }) : undefined,
      );
      ed = e;
      shownCode = text;
      e.onProblems = (p) => (problems = p);
      if (docked)
        app.onDraft = (before, code) => {
          if (!e.merge(code, before)) {
            say('You and Claude have changed the same lines. Yours stay');
            void send();
          } else void play(false);
        };
      if (docked) {
        app.onBuilt = ({ before, code, why }) => {
          if (why) return say(why);
          // The match runs it already. What was typed meanwhile and has not run yet comes with it.
          if (!e.merge(code, before)) say('You have changed the same lines in the code. That stays, and the world goes back');
          else runs = code;
          if (e.get() === code) void send();
          else void play(false);
        };
        app.onLine = (line) => e.show(line);
        app.onUndo = (again) => {
          const old = e.get();
          e.undo(again);
          if (e.get() !== old) void play(false);
        };
      }
      changed = !c || !!d || shown !== newest;
      typed = !!d;
      since = from ?? 0;
      if (d) {
        note = d.note;
        // Somebody may have saved since: then the server says so, instead of losing their version.
        if (info) info = { ...info, version: d.base };
        back = true;
      }
      if (docked && !app.trial) void play(true);
      else if (docked) runs = text;
    })().catch((e: Error) => (error = e.message));
    const keep = () => {
      if (!ed) return;
      const code = ed.get();
      const mine = typed && changed && code !== START;
      if (!mine && want) return false;
      drafts.set(id, mine ? { code, note, base: info?.version ?? 0 } : null);
      return mine;
    };
    addEventListener('pagehide', keep);
    return () => {
      gone = true;
      removeEventListener('pagehide', keep);
      // What comes too late meets no editor any more.
      app.onDraft = () => undefined;
      if (docked) app.onBuilt = app.onUndo = app.onLine = () => undefined;
      if (keep() && !app.lab) app.note('Your changes are kept for when you open the code again');
      ed?.close();
      ed = null;
    };
  });

  // What has changed, next to each other or below on a small screen.
  $effect(() => {
    const [e, box, v] = [ed, both, since];
    if (!e || !box || !v) return;
    let close: (() => void) | undefined;
    let over = false;
    api<Loaded>('games/' + id + '/code?v=' + v).then(
      (c) => (over ? undefined : (close = e.compare(box, c.code))),
      (x: Error) => (error = x.message),
    );
    return () => {
      over = true;
      close?.();
    };
  });
  /** The version before the one that is shown, or with changes of one's own the one that they are made to. */
  const before = $derived(typed ? shown : (info?.history.find((h) => h.n < shown)?.n ?? 0));

  async function version(v: number, el: HTMLSelectElement) {
    if (typed && !confirm('Throw away your changes?')) {
      el.value = String(shown);
      return;
    }
    try {
      const c = await api<Loaded>('games/' + id + '/code?v=' + v);
      ed?.set(c.code);
      typed = false;
      if (since >= v) since = 0;
      shown = v;
      changed = last!.version !== v;
      info = last;
      back = false;
    } catch (e) {
      el.value = String(shown);
      error = (e as Error).message;
    }
  }

  async function run(what: string, f: () => Promise<void>) {
    if (busy || !ed) return;
    busy = what;
    error = '';
    report = null;
    try {
      await f();
    } catch (e) {
      if (gone) say(e);
      else error = (e as Error).message;
    }
    busy = '';
  }
  /** Into the match beside it: from its beginning, or from the same moment on. */
  let again = false;
  const play = (fresh: boolean): Promise<void> => {
    // Another change came while the last one is on its way.
    if (busy && ed) {
      again = true;
      return Promise.resolve();
    }
    return start(fresh).then(() => {
      if (!again || gone) return;
      again = false;
      return play(false);
    });
  };
  const start = (fresh: boolean) =>
    run(fresh ? 'It begins …' : 'The new code …', async () => {
      const code = ed!.get();
      // What the code before this one said would only mislead.
      app.labLines = [];
      ed!.wrong([]);
      const r = await api<{ ok?: true; error?: string; line?: number }>('try', { code, id, fresh });
      if (r.error) app.labSay([{ kind: 'error', text: r.error, line: r.line ?? 0, at: null, n: 1 }]);
      else {
        runs = code;
        const stops = ed?.stops() ?? [];
        if (fresh && stops.length) app.order({ do: 'stops', lines: stops });
      }
    });
  /** Claude reads what stands here, also while somebody types. */
  const send = () => api('try/text', { code: ed!.get() }).catch(() => undefined);
  $effect(() => {
    if (!docked || !shownCode || !app.trial) return;
    const t = setTimeout(send, 500);
    return () => clearTimeout(t);
  });
  // Mistakes show at their line.
  $effect(() => {
    const e = ed;
    if (!e) return;
    const lines = docked
      ? app.labLines.filter((l) => l.kind === 'error' && l.line)
      : (report?.errors ?? []).map((t) => ({ text: t, line: Number(/game\.ts:(\d+)/.exec(t)?.[1] ?? 0) })).filter((l) => l.line);
    e.wrong(lines);
  });
  /** To the code beside a match, or back to the code alone. What is typed goes along as a draft. */
  function workshop() {
    app.labLines = [];
    app.labSteps = null;
    app.coding = false;
    app.lab = { id, ...(typed ? {} : { version: shown || undefined }) };
    app.panel = null;
  }
  function leave() {
    app.send({ t: 'match.leave' });
    app.lab = null;
    app.coding = false;
  }
  const failed = () => gone && say('Not saved: the bots found a mistake. Your changes are still there.');
  const test = () =>
    run('Bots are playing …', async () => {
      report = await api<Report>('playtest', { code: ed!.get() });
    });
  const save = () =>
    id && info?.edit
      ? run('Saving, then bots play it …', async () => {
          const code = ed!.get();
          const said = note || (older ? 'Back to v' + shown : '');
          const r = await api<{ version: number; report: Report | null }>('games/' + id + '/code', { code, base: info!.version, note: said });
          report = r.report;
          if (!r.version) return void failed();
          if (gone) {
            const d = drafts.get(id);
            drafts.set(id, d && d.code !== code ? { ...d, base: r.version } : null);
            return say('Saved as version ' + r.version);
          }
          const c = await api<Loaded>('games/' + id + '/code');
          if (!ed) return drafts.set(id, null);
          info = last = c;
          shown = c.version;
          changed = typed = ed.get() !== c.code;
          since = 0;
          note = '';
        })
      : fork();
  const fork = () =>
    run('Bots are playing …', async () => {
      const code = ed!.get();
      const r = await api<{ id: string; report: Report | null }>(id ? 'games/' + id + '/fork' : 'new', { code, note, version: shown });
      report = r.report;
      if (!r.id) return void failed();
      // What was typed in the meantime goes along.
      const now = gone ? drafts.get(id)?.code : ed?.get();
      if (now && now !== code) drafts.set(r.id, { code: now, note: '', base: 1 });
      changed = typed = false;
      say('Saved as your own game');
      if (gone) return drafts.set(id, null);
      if (docked) app.lab = { id: r.id };
      else app.panel = { kind: 'code', id: r.id };
    });
</script>

<Panel {title} wide dock={docked} onclose={docked ? leave : undefined}>
  {#snippet extra()}
    {#if info}<div class="row">
        {#if before || since}<button class:soft={!since} disabled={!ed} aria-pressed={!!since} onclick={() => (since = since ? 0 : before)}>
            Changes
          </button>{/if}
        <select value={shown} onchange={(e) => void version(+e.currentTarget.value, e.currentTarget)} aria-label="Version" class="versions">
          {#each info.history as h (h.n)}<option value={h.n}>v{h.n} · {h.author} · {h.note}</option>{/each}
        </select>
      </div>
    {/if}
  {/snippet}
  <div class="all">
    {#if since && info}<p class="row small dim">
        What is different since
        <select value={since} onchange={(e) => (since = +e.currentTarget.value)} aria-label="Compare with">
          {#each info.history.filter((h) => h.n <= shown) as h (h.n)}<option value={h.n}>v{h.n} · {h.note}</option>{/each}
        </select>
      </p>{/if}
    <div class="ed" class:away={!!since} bind:this={el}>
      {#if !ed}<pre>{text}</pre>{/if}
    </div>
    {#if since}<div class="ed" bind:this={both}></div>{/if}
    {#if docked}<Bench {id} {ed} {problems} busy={!!busy} dirty={shownCode !== runs} run={(fresh) => void play(fresh)} />{/if}
    {#if error}<pre class="card out error">{error}</pre>{/if}
    {#if report}<pre class="card out" class:error={!report.ok}>{report.text}</pre>{/if}
    <div class="row wrap">
      {#if !docked || changed}<input {...NO_FILL} bind:value={note} placeholder="What did you change?" maxlength="200" />{:else}<span class="grow"></span>{/if}
      {#if !docked}<button class="soft" disabled={!!busy || !ed} onclick={workshop}>Play it here</button>{/if}
      <button class="soft" disabled={!!busy} onclick={test}>Test with bots</button>
      {#if id && info?.edit && (!docked || changed)}<button disabled={!!busy || !changed} onclick={save}>
          {older ? 'Go back to v' + shown : 'Save v' + (info.version + 1)}
        </button>{/if}
      {#if !docked || changed}<button class:soft={id && info?.edit} disabled={!!busy || (!!id && !changed)} onclick={fork}>
          {id ? (docked && info?.edit ? 'Fork' : 'Save as my fork') : 'Create'}
        </button>{/if}
      {#if id && !docked}<button class="soft" onclick={() => (app.panel = { kind: 'game', id: id! })}>Play</button>{/if}
    </div>
    {#if busy}<p class="small dim">{busy}</p>{:else if older && info?.edit}<p class="small dim">
        An older version. Going back to it makes it the newest one again, and nothing is lost.
      </p>{:else if back}<p class="small dim">
        These are your changes from last time. They are not saved yet. Choose a version above to start from that instead.
      </p>{:else if id && info && !info.edit}<p class="small dim">This isn’t your game, so your changes become a fork. A dev can make it public.</p>{/if}
  </div>
</Panel>

<style>
  .all {
    height: 100%;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .ed {
    flex: 1;
    min-height: 0;
    border-radius: 12px;
    overflow: hidden;
  }
  .away {
    display: none;
  }
  .ed pre {
    margin: 0;
    padding: 0 0 0 62px;
    height: 100%;
    overflow: hidden;
    font:
      13.5px/18px Menlo,
      Monaco,
      monospace;
    color: #d4d4d4;
    background: #17122a;
  }
  .ed :global(.stop) {
    background: radial-gradient(circle, var(--bad) 5px, transparent 6px);
    cursor: pointer;
  }
  .ed :global(.now) {
    background: linear-gradient(90deg, transparent 6px, var(--sun) 6px, var(--sun) 11px, transparent 11px);
  }
  .ed :global(.here) {
    background: #ffd23f2e;
  }
  .ed :global(.fresh) {
    background: #7ddc6b2b;
  }
  .versions {
    width: 300px;
    min-width: 0;
  }
  p select {
    width: auto;
    min-width: 0;
    max-width: 320px;
  }
  .out {
    max-height: 190px;
    overflow: auto;
  }
  .row > input {
    flex: 1 1 200px;
  }
  .row > button {
    white-space: nowrap;
  }
</style>
