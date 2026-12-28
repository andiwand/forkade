<script lang="ts">
  import type { Chapter } from '../../../shared/protocol.ts';
  import { api, app, edits, say } from '../lib/store.svelte.ts';
  import Ideas from './Ideas.svelte';
  import Panel from './Panel.svelte';
  import Talk from './Talk.svelte';

  let { id }: { id: string } = $props();
  let chapters = $state.raw<Chapter[]>([]);
  let error = $state('');
  const g = $derived(app.games.find((x) => x.id === id));
  const job = $derived(app.jobs.find((j) => j.game === id && j.state === 'working'));
  const version = $derived(g?.version);
  // Again when there is a new version.
  $effect(() => {
    void version;
    api<{ chapters: Chapter[] }>('games/' + id + '/story').then(
      (r) => ((chapters = r.chapters), (error = '')),
      (e: Error) => (error = e.message),
    );
  });
  let busy = $state(0);
  /** The code of then becomes the newest version. Those in between stay in the history. */
  async function back(n: number) {
    busy = n;
    try {
      const { code } = await api<{ code: string }>('games/' + id + '/code?v=' + n);
      const r = await api<{ version: number; report: { errors: string[] } | null }>('games/' + id + '/code', {
        code,
        base: chapters[0]!.version,
        note: 'Back to v' + n,
      });
      say(r.version ? 'v' + r.version + ' is v' + n + ' again' : 'v' + n + ' does not run any more: ' + (r.report?.errors[0] ?? ''));
    } catch (e) {
      say(e);
    }
    busy = 0;
  }
  const day = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
</script>

<Panel title={'History of ' + (g?.title ?? id)} wide>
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
        <div class="row wrap acts">
          <button class="soft" onclick={() => (app.panel = { kind: 'code', id, version: c.version, since: chapters[i + 1]?.version ?? 0 })}>
            {chapters[i + 1] ? 'What changed' : 'Code'}
          </button>
          {#if i > 0 && edits(g)}<button class="soft" disabled={!!busy} onclick={() => back(c.version)}>
              {busy === c.version ? 'Bots are playing it …' : 'Go back to this'}
            </button>{/if}
        </div>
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
  .acts {
    margin-top: 10px;
  }
  .acts button {
    font-size: 14px;
    padding: 5px 12px;
  }
  .log {
    margin-top: 10px;
    padding: 12px;
    border-radius: 12px;
    background: #120e22;
  }
</style>
