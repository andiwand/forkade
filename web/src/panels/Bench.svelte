<script lang="ts">
  import type { Editor, Problem } from '../lib/editor.ts';
  import type { JournalLine } from '../../../shared/protocol.ts';
  import { NO_FILL, api, app, edits, rank, say } from '../lib/store.svelte.ts';
  import { time } from '../lib/score.ts';
  import Talk from './Talk.svelte';

  /** What stands below the code in the workshop: the time of the match, and what the script says and does. */
  let {
    id,
    ed,
    problems,
    busy,
    dirty,
    run,
  }: { id: string | null; ed: Editor | null; problems: Problem[]; busy: boolean; dirty: boolean; run: (fresh: boolean) => void } = $props();
  type Tab = 'log' | 'state' | 'steps' | 'claude';
  let tab = $state<Tab>('log');
  const now = $derived(app.labNow);
  const steps = $derived(app.labSteps);
  let at = $state(0);
  let list = $state<HTMLElement>();
  let log = $state<HTMLElement>();
  let end = true;
  /** While somebody holds the slider, it doesn't run away. */
  let held = $state<number | null>(null);

  // What a new step brings: its beginning, or the line where it has stopped.
  $effect(() => {
    if (!steps) return;
    at = steps.stop;
    if (steps.stop || now?.stops.length) tab = 'steps';
  });
  const line = $derived(tab === 'steps' && now?.still && steps ? (steps.steps[at]?.[0] ?? 0) : 0);
  $effect(() => ed?.step(line));
  $effect(() => {
    void at;
    void steps;
    list?.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  });
  $effect(() => {
    void app.labLines;
    if (log && end) log.scrollTop = log.scrollHeight;
  });
  const names = $derived(Object.entries(steps?.steps[at]?.[1] ?? {}));
  const before = $derived(steps?.steps[at - 1]?.[1] ?? {});
  /** Steps through the lines, and at the end on to the next step of the world. */
  function next(by: 1 | -1) {
    if (!steps || (by > 0 ? at + 1 >= steps.steps.length : at === 0)) app.order({ do: 'step', n: by });
    else at += by;
  }
  function open(t: Tab) {
    tab = t;
    if (t === 'steps' && now && (!steps || steps.frame !== now.frame - 1)) {
      app.order({ do: 'still', on: true });
      app.order({ do: 'steps' });
    }
  }
  function keys(e: KeyboardEvent) {
    const by = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
    if (!by) return;
    e.preventDefault();
    next(by);
  }
  const mayAsk = $derived(app.ai && !!app.me && rank(app.me.role) >= rank(app.aiRole));
  const job = $derived(app.jobs.filter((j) => j.bench).at(-1));
  const talk = $derived(job ? (app.talks[job.id]?.lines ?? []) : []);
  let wish = $state('');
  let asking = $state(false);
  let box = $state<HTMLElement>();
  $effect(() => {
    void talk.length;
    void talk.at(-1)?.text;
    if (box) box.scrollTop = box.scrollHeight;
  });
  async function ask(text = wish) {
    if (text.trim().length < 3 || asking) return;
    asking = true;
    tab = 'claude';
    try {
      // What was typed last goes first.
      if (ed) await api('try/text', { code: ed.get() });
      await api(job && job.state !== 'failed' ? 'ai/' + job.id : 'ai', { prompt: text, bench: true });
      if (text === wish) wish = '';
    } catch (e) {
      say(e);
    }
    asking = false;
  }
  // Who builds by hand has a wish.
  $effect(() => {
    if (!app.wish || asking) return;
    const text = app.wish;
    app.wish = '';
    void ask(text);
  });
  const last = $derived(app.labLines.findLast((l) => l.kind === 'error'));
  /** Mistakes in real matches with this game. */
  let real = $state.raw<JournalLine[]>([]);
  $effect(() => {
    if (id && edits(app.games.find((g) => g.id === id))) api<{ lines: JournalLine[] }>('games/' + id + '/log').then((r) => (real = r.lines.slice(0, 8)), say);
  });
  const wrong = $derived(problems.filter((p) => p.from === 'types'));
</script>

<div class="bench">
  <div class="row bar">
    {#if !app.trial}
      <button disabled={busy} onclick={() => run(true)}>Play it</button>
      <span class="small dim">The match begins with the code as it is now</span>
    {:else if now}
      <button
        class="soft icon"
        onclick={() => app.order({ do: 'still', on: !now.still })}
        aria-label={now.still ? 'Go on' : 'Stop the time'}
        title={now.still ? 'Go on' : 'Stop the time'}
      >
        {now.still ? '▶' : '❚❚'}
      </button>
      <button class="soft icon" onclick={() => app.order({ do: 'step', n: -1 })} aria-label="One step back" title="One step back">‹</button>
      <button class="soft icon" onclick={() => app.order({ do: 'step', n: 1 })} aria-label="One step on" title="One step on">›</button>
      <input
        type="range"
        min="0"
        max={now.end}
        value={held ?? now.frame}
        aria-label="The moment of the match"
        oninput={(e) => (held = +e.currentTarget.value)}
        onchange={(e) => {
          app.order({ do: 'go', frame: +e.currentTarget.value });
          held = null;
        }}
      />
      {#if !now.over}<button class="soft" onclick={() => (app.building = true)} title="Move, turn and add things by hand. The code changes with them">
          Build
        </button>{/if}
      <span class="small time">{time(Math.floor((held ?? now.frame) / 30))}</span>
      {#if now.again}<button onclick={() => app.order({ do: 'still', on: false, mine: true })} title="Forget what came after, and play">
          Play from here
        </button>{/if}
      <button class:soft={!dirty} disabled={busy} onclick={() => run(false)} title="Runs the code as it is now, from the same moment on (Ctrl or Cmd and S)">
        {busy ? '…' : 'Run'}
      </button>
      <button class="soft" disabled={busy} onclick={() => run(true)}>Restart</button>
    {/if}
  </div>
  <div class="row tabs" role="tablist">
    <button class="tab" role="tab" aria-selected={tab === 'log'} onclick={() => open('log')}>
      Console{#if wrong.length}<b class="n">{wrong.length}</b>{/if}
    </button>
    <button class="tab" role="tab" aria-selected={tab === 'state'} onclick={() => open('state')}>State</button>
    <button class="tab" role="tab" aria-selected={tab === 'steps'} onclick={() => open('steps')}>Line by line</button>
    {#if mayAsk}<button class="tab" role="tab" aria-selected={tab === 'claude'} onclick={() => open('claude')}>
        Claude{#if job?.state === 'working'}&nbsp;…{/if}
      </button>{/if}
    <span class="grow"></span>
    {#if tab === 'log'}
      {#if last && mayAsk && app.trial}<button
          class="plain small"
          onclick={() =>
            void ask(
              'What is wrong here, and can you repair it?\n' + (last.line ? 'Line ' + last.line + ': ' + (ed?.line(last.line) ?? '') + '\n' : '') + last.text,
            )}
        >
          Ask Claude
        </button>{/if}
      <button class="plain small" onclick={() => (app.labLines = [])}>Clear</button>
    {/if}
    {#if now}<span class="small dim far">{now.things} things · {now.ms.toFixed(1)} ms</span>{/if}
  </div>
  {#if tab === 'log'}
    <div
      class="page"
      bind:this={log}
      onscroll={(e) => {
        const l = e.currentTarget;
        end = l.scrollHeight - l.scrollTop - l.clientHeight < 30;
      }}
    >
      {#each wrong as p, i (i)}<button class="line" class:error={p.bad} class:warn={!p.bad} onclick={() => ed?.show(p.line)}>
          <i>line {p.line}</i><span>{p.text}</span>
        </button>{/each}
      {#each real as l, i (i)}<button class="line warn" disabled={!l.line} onclick={() => ed?.show(l.line)}>
          <i>real match, v{l.version}{l.line ? ', line ' + l.line : ''}</i><span>{l.text}</span>{#if l.n > 1}<b class="n">{l.n}</b>{/if}
        </button>{/each}
      {#each app.labLines as l, i (i)}<button class="line {l.kind}" disabled={!l.line} onclick={() => ed?.show(l.line)}>
          <i>{l.at === null ? '' : time(Math.floor(l.at))}{l.line ? ' line ' + l.line : ''}</i><span>{l.text}</span>{#if l.n > 1}<b class="n">{l.n}</b>{/if}
        </button>{/each}
      {#if !wrong.length && !real.length && !app.labLines.length}<p class="small dim">
          What the game says with console.log, and every mistake, stands here with its line.
        </p>{/if}
    </div>
  {:else if tab === 'state'}
    <dl class="page">
      {#each [...(now?.state ?? []).map(([k, v]) => ['game.state.' + k, v]), ...(now?.players ?? [])] as [k, v], i (i)}<dt>{k}</dt>
        <dd>{v}</dd>{:else}<p class="small dim">Nothing yet. What the game keeps in game.state, and the players, stand here while it runs.</p>{/each}
    </dl>
  {:else if tab === 'claude'}
    <div class="page say" bind:this={box}>
      {#if talk.length}<Talk log={talk} working={job?.state === 'working'} />{:else}<p class="small dim">
          Say what should be different, or ask how something works. Claude sees the code and the match, and its changes run at once, while you play and type.
        </p>{/if}
    </div>
    <form
      class="row"
      onsubmit={(e) => {
        e.preventDefault();
        void ask();
      }}
    >
      <input
        {...NO_FILL}
        bind:value={wish}
        maxlength="4000"
        placeholder={app.trial ? 'The trees should fall more slowly' : 'Play it first'}
        disabled={!app.trial}
      />
      {#if job?.state === 'working'}<button type="button" class="soft" onclick={() => api('ai/' + job.id + '/stop', {}).catch(say)}>Stop</button>{/if}
      <button disabled={asking || !app.trial}>Say</button>
    </form>
  {:else}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
    <div class="page two" tabindex="0" role="group" aria-label="The lines of this step" onkeydown={keys}>
      {#if steps?.steps.length}
        <div class="way" bind:this={list}>
          {#each steps.steps as [n], i (i)}<button class="line" class:on={i === at} onclick={() => (at = i)}>
              <i>{n}</i><code>{ed?.line(n)}</code>
            </button>{/each}
          {#if steps.cut}<p class="small dim">And many more</p>{/if}
        </div>
        <div>
          <div class="row"><button class="soft" onclick={() => next(-1)}>↑ Back</button><button class="soft" onclick={() => next(1)}>↓ Next line</button></div>
          <dl>
            {#each names as [k, v] (k)}<dt>{k}</dt>
              <dd class:new={before[k] !== v}>{v}</dd>{/each}
          </dl>
        </div>
      {:else}<p class="small dim">
          {steps ? 'The script did nothing in this step.' : 'Each line that ran in one step of the match, with its values.'} Click to the left of a line number in
          the code, and the match stops when it gets there.
        </p>{/if}
    </div>
  {/if}
</div>

<style>
  .bench {
    flex: none;
    height: 38%;
    min-height: 190px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .bar {
    gap: 6px;
    flex-wrap: wrap;
  }
  .bar button {
    padding: 6px 12px;
    white-space: nowrap;
  }
  .bar .icon {
    width: 36px;
    padding: 6px 0;
  }
  .bar input {
    flex: 1;
    min-width: 90px;
    padding: 0;
    accent-color: var(--sun);
  }
  .time {
    min-width: 36px;
    font-variant-numeric: tabular-nums;
  }
  .tabs {
    gap: 4px;
  }
  .tab {
    background: none;
    box-shadow: none;
    color: var(--dim);
    padding: 4px 10px;
    font-size: 14px;
  }
  .tab[aria-selected='true'] {
    color: var(--ink);
    background: var(--bg2);
  }
  @media (max-width: 900px) {
    .bench {
      height: 52%;
    }
    .far {
      display: none;
    }
    .tab {
      padding: 4px 8px;
      font-size: 13px;
    }
    .bar button {
      padding: 6px 9px;
    }
    .bar input {
      min-width: 60px;
    }
  }
  .tab {
    white-space: nowrap;
  }
  .n {
    flex: none;
    align-self: start;
    margin-left: 6px;
    padding: 0 7px;
    border-radius: 99px;
    font-size: 12px;
    color: #2a1a16;
    background: var(--hot);
  }
  .page {
    flex: 1;
    min-height: 0;
    overflow: auto;
    margin: 0;
    padding: 8px 10px;
    border-radius: 12px;
    background: #17122a;
    font:
      12.5px/1.5 Menlo,
      Monaco,
      monospace;
  }
  .say {
    font: inherit;
    font-size: 14px;
  }
  form {
    gap: 6px;
  }
  form input {
    flex: 1;
    min-width: 0;
  }
  form button {
    padding: 6px 14px;
  }
  .page p {
    font-family: inherit;
    margin: 0;
  }
  .line {
    display: flex;
    gap: 10px;
    width: 100%;
    padding: 1px 4px;
    font: inherit;
    text-align: left;
    color: var(--ink);
    background: none;
    box-shadow: none;
    border-radius: 5px;
    opacity: 1;
  }
  .line:not(:disabled):hover,
  .line.on {
    background: var(--bg2);
  }
  .line span {
    flex: 1;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .line i {
    flex: none;
    font-style: normal;
    color: var(--dim);
  }
  .line.error span {
    color: var(--bad);
  }
  .line.warn span {
    color: var(--sun);
  }
  .line.note span {
    color: var(--sky);
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 2px 14px;
    align-content: start;
  }
  dt {
    color: var(--sky);
  }
  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
  dd.new {
    color: var(--sun);
  }
  .two {
    display: grid;
    grid-template-columns: 3fr 2fr;
    gap: 12px;
  }
  .way {
    overflow: auto;
    min-width: 0;
  }
  .way code {
    white-space: pre;
  }
  .two dl {
    margin: 8px 0 0;
  }
  .two .row button {
    padding: 4px 10px;
    font: inherit;
  }
</style>
