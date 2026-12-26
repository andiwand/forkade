<script lang="ts">
  import { onMount } from 'svelte';
  import type { editor as M } from 'monaco-editor';
  import { api, app, drafts } from '../lib/store.svelte.ts';
  import Panel from './Panel.svelte';

  let { id }: { id: string | null } = $props();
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
  let ed: M.IStandaloneCodeEditor | null = null;
  let info = $state.raw<Loaded | null>(null);
  let shown = $state(0);
  let note = $state('');
  let changed = $state(false);
  /** The changes from last time are here again. */
  let back = $state(false);
  let busy = $state('');
  let report = $state.raw<Report | null>(null);
  let error = $state('');
  let last: Loaded | null = null;
  const title = $derived(app.games.find((g) => g.id === id)?.title ?? 'A new game');

  onMount(() => {
    let gone = false;
    void (async () => {
      const [lib, c] = await Promise.all([import('../lib/editor.ts'), id ? api<Loaded>('games/' + id + '/code') : null]);
      if (gone) return;
      info = last = c;
      shown = c?.version ?? 0;
      const d = drafts.get(id);
      ed = lib.open(
        el,
        d?.code ?? c?.code ?? START,
        () => (changed = true),
        () => void save(),
      );
      changed = !c || !!d;
      if (d) {
        note = d.note;
        // Somebody may have saved since: then the server says so, instead of losing their version.
        if (info) info = { ...info, version: d.base };
        back = true;
      }
    })().catch((e: Error) => (error = e.message));
    const keep = () => {
      if (!ed) return;
      const code = ed.getValue();
      const mine = changed && code !== START;
      drafts.set(id, mine ? { code, note, base: info?.version ?? 0 } : null);
      return mine;
    };
    addEventListener('pagehide', keep);
    return () => {
      gone = true;
      removeEventListener('pagehide', keep);
      if (keep()) app.note('Your changes are kept for when you open the code again');
      ed?.dispose();
    };
  });

  async function version(v: number, el: HTMLSelectElement) {
    if (changed && !confirm('Throw away your changes?')) {
      el.value = String(shown);
      return;
    }
    try {
      const c = await api<Loaded>('games/' + id + '/code?v=' + v);
      ed?.setValue(c.code);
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
      error = (e as Error).message;
    }
    busy = '';
  }
  const test = () =>
    run('Bots are playing …', async () => {
      report = await api<Report>('playtest', { code: ed!.getValue() });
    });
  const save = () =>
    id && info?.edit
      ? run('Saving, then bots play it …', async () => {
          const r = await api<{ version: number; report: Report | null }>('games/' + id + '/code', { code: ed!.getValue(), base: info!.version, note });
          report = r.report;
          if (!r.version) return;
          const c = await api<Loaded>('games/' + id + '/code');
          info = last = c;
          shown = c.version;
          changed = ed!.getValue() !== c.code;
          note = '';
        })
      : fork();
  const fork = () =>
    run('Bots are playing …', async () => {
      const code = ed!.getValue();
      const r = await api<{ id: string; report: Report | null }>(id ? 'games/' + id + '/fork' : 'new', { code, note, version: shown });
      report = r.report;
      if (!r.id) return;
      // What was typed in the meantime goes along.
      if (ed && ed.getValue() !== code) drafts.set(r.id, { code: ed.getValue(), note: '', base: 1 });
      changed = false;
      app.note('Saved as your own game');
      app.panel = { kind: 'code', id: r.id };
    });
</script>

<Panel {title} wide>
  {#snippet extra()}
    {#if info}
      <select value={shown} onchange={(e) => void version(+e.currentTarget.value, e.currentTarget)} aria-label="Version" style="width: 300px">
        {#each info.history as h (h.n)}<option value={h.n}>v{h.n} · {h.author} · {h.note}</option>{/each}
      </select>
    {/if}
  {/snippet}
  <div class="all">
    <div class="ed" bind:this={el}></div>
    {#if error}<pre class="card out error">{error}</pre>{/if}
    {#if report}<pre class="card out" class:error={!report.ok}>{report.text}</pre>{/if}
    <div class="row">
      <input data-bwignore data-1p-ignore data-lpignore="true" bind:value={note} placeholder="What did you change?" maxlength="200" />
      <button class="soft" disabled={!!busy} onclick={test}>Test with bots</button>
      {#if id && info?.edit}<button disabled={!!busy || !changed} onclick={save}>Save v{info.version + 1}</button>{/if}
      <button class:soft={id && info?.edit} disabled={!!busy || (!!id && !changed)} onclick={fork}>{id ? 'Save as my fork' : 'Create'}</button>
      {#if id}<button class="soft" onclick={() => (app.panel = { kind: 'game', id: id! })}>Play</button>{/if}
    </div>
    {#if busy}<p class="small dim">{busy}</p>{:else if back}<p class="small dim">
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
  .out {
    max-height: 190px;
    overflow: auto;
  }
  .row > button {
    white-space: nowrap;
  }
</style>
