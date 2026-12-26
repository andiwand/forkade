<script lang="ts">
  import { app, about } from '../lib/store.svelte.ts';
  import Panel from './Panel.svelte';
  import Settings from './Settings.svelte';
  const p = $derived(app.match);
  const host = $derived(p?.host === app.me?.id);
  const g = $derived(app.games.find((x) => x.id === p?.game));
  const rows = $derived([...(p?.results?.rows ?? [])].sort((a, b) => Number(b.won) - Number(a.won) || b.score - a.score));
</script>

{#if p}
  <Panel title={p.title}>
    <div class="col">
      {#if p.state === 'results' && p.results}
        {#if p.results.error}<p class="error">The game crashed.</p>
          <pre class="card">{p.results.error}</pre>
        {:else}<p>{p.results.reason}</p>{/if}
        <ol class="card">
          {#each rows as r, i (i)}<li class:won={r.won} class:me={r.pid === app.me?.id}>
              <span>{r.won ? '🏆' : ''}</span><span class="grow">{r.name}{r.bot && !r.name.endsWith('(bot)') ? ' (bot)' : ''}</span><b>{r.score}</b>
            </li>{/each}
        </ol>
      {/if}
      <div class="card">
        <h3>{p.members.length === 1 ? 'You are alone so far' : 'Here'}</h3>
        <p>{p.members.map((m) => m.name + (m.id === p.host ? ' (host)' : '')).join(', ')}</p>
        {#if g?.secs}<p class="small dim">One match takes {about(g.secs)}</p>{/if}
      </div>
      {#if g?.manifest}<details class="card" open={p.state === 'gathering'}>
          <summary>Settings</summary><Settings
            manifest={g.manifest}
            settings={p.settings}
            bots={p.bots}
            disabled={!host}
            onset={(settings, bots) => app.send({ t: 'match.set', settings, bots })}
          />
        </details>{/if}
      <div class="row">
        {#if host}<button onclick={() => app.send({ t: 'match.start' })}>{p.state === 'results' ? 'Again!' : 'Start'}</button>{:else}<span class="dim">
            Waiting for the host
          </span>{/if}
        <button class="soft" onclick={() => (app.panel = null)}>Walk around</button>
        <span class="grow"></span>
        <button class="plain" onclick={() => app.send({ t: 'match.leave' })}>Leave</button>
      </div>
    </div>
  </Panel>
{:else}
  <Panel title="One moment"><p>Joining …</p></Panel>
{/if}

<style>
  ol {
    list-style: none;
    margin: 0;
    display: grid;
    gap: 4px;
  }
  li {
    display: flex;
    gap: 8px;
  }
  li > :first-child {
    width: 22px;
  }
  .won {
    color: var(--sun);
  }
  .me {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  summary {
    cursor: pointer;
    margin-bottom: 6px;
  }
</style>
