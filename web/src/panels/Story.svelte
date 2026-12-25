<script lang="ts">
  import type { Chapter } from '../../../shared/protocol.ts';
  import { api, app } from '../lib/store.svelte.ts';
  import Ideas from './Ideas.svelte';
  import Panel from './Panel.svelte';
  import Talk from './Talk.svelte';

  let { id }: { id: string } = $props();
  let chapters = $state.raw<Chapter[]>([]);
  let error = $state('');
  const g = $derived(app.games.find((x) => x.id === id));
  const job = $derived(app.jobs.find((j) => j.game === id && j.state === 'working'));
  // Again when there is a new version.
  $effect(() => {
    void g?.version;
    api<{ chapters: Chapter[] }>('games/' + id + '/story').then(
      (r) => (chapters = r.chapters),
      (e: Error) => (error = e.message),
    );
  });
  const day = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
</script>

<Panel title={'History of ' + (g?.title ?? id)} wide>
  {#snippet extra()}<button class="soft" onclick={() => (app.panel = { kind: 'game', id })}>Back</button>{/snippet}
  <div class="col">
    {#if error}<p class="error">{error}</p>{/if}
    <section class="card col">
      <h3>Ideas</h3>
      <Ideas game={id} />
    </section>
    {#if job}<section class="card col">
        <div class="row">
          <h3 class="grow">{job.userName} and Claude are working on it</h3>
          <button class="soft" onclick={() => (app.panel = { kind: 'computer', tab: 'make', job: job.id })}>Watch</button>
        </div>
      </section>{/if}
    {#each chapters as c, i (c.version)}
      <details class="card" open={i === 0}>
        <summary>
          <b>v{c.version}</b> <span>{c.note}</span>
          <small class="dim">
            by {c.author}{c.ideas.length ? ' · idea: ' + c.ideas.join(', ') : ''}{c.from.length ? ' · from ' + c.from.join(' + ') : ''} · {day(c.at)}
          </small>
        </summary>
        <div class="log">
          {#if c.log}<Talk log={c.log} />{:else}<p class="small dim">Written by hand, so there is no conversation.</p>{/if}
        </div>
      </details>
    {/each}
  </div>
</Panel>

<style>
  summary {
    cursor: pointer;
  }
  summary b {
    color: var(--sun);
  }
  small {
    display: block;
    margin: 2px 0 0 18px;
    font-size: 13px;
  }
  .log {
    margin-top: 10px;
    padding: 12px;
    border-radius: 12px;
    background: #120e22;
  }
</style>
