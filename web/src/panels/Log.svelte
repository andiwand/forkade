<script lang="ts">
  import type { JournalLine } from '../../../shared/protocol.ts';
  import { api, app, say } from '../lib/store.svelte.ts';

  /** What went wrong on the server and in real matches, for an admin. */
  let lines = $state.raw<JournalLine[] | null>(null);
  let only = $state('');
  const load = () => api<{ lines: JournalLine[] }>('admin/log').then((r) => (lines = r.lines), say);
  void load();
  const sources = $derived([...new Set(lines?.map((l) => l.source))].sort());
  const shown = $derived((lines ?? []).filter((l) => !only || l.source === only));
  const name = (s: string) => (s === 'server' ? 'Server' : s === 'lobby' ? 'Lobby' : (app.games.find((g) => g.id === s)?.title ?? s));
  const when = (at: number) => new Date(at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
</script>

<div class="row">
  <p class="grow small dim">Mistakes of games in real matches, and what the server complains about. The same again is only counted.</p>
  <select bind:value={only} aria-label="From where">
    <option value="">Everything</option>
    {#each sources as s (s)}<option value={s}>{name(s)}</option>{/each}
  </select>
  <button class="soft" onclick={load}>Again</button>
</div>
{#each shown as l, i (i)}
  <div class="card">
    <p class="row small">
      <b>{name(l.source)}{l.version ? ' v' + l.version : ''}</b>
      <span class="dim grow">{when(l.at)}{l.n > 1 ? ' · ' + l.n + ' times' : ''}</span>
      {#if app.games.some((g) => g.id === l.source)}<button class="soft small" onclick={() => (app.panel = { kind: 'code', id: l.source, version: l.version })}>
          Code{l.line ? ', line ' + l.line : ''}
        </button>{/if}
    </p>
    <pre>{l.text}</pre>
  </div>
{:else}
  {#if lines}<p class="dim">Nothing has gone wrong.</p>{/if}
{/each}

<style>
  pre {
    margin: 6px 0 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .card {
    margin-top: 8px;
  }
</style>
