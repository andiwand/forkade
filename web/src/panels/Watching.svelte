<script lang="ts">
  import { fullscreen } from '../lib/fullscreen.svelte.ts';
  import { app } from '../lib/store.svelte.ts';
  /** What a spectator has instead of a menu: whom and what to look at, and who is ahead. */
  let { name, above, next, onabove }: { name: string | null; above: boolean; next: () => void; onabove: () => void } = $props();
  const { now, games, night, last } = $derived(app.seen);
  const rows = $derived([...(last?.result.rows ?? [])].sort((a, b) => Number(b.won) - Number(a.won) || b.score - a.score));
  const over = $derived(!!night && night.played >= night.of);
</script>

{#if !now && (last || night?.rows.length)}
  <div class="results">
    {#if last}
      <div class="card">
        <h3>{last.title}</h3>
        <p class="small dim">{last.result.reason}</p>
        <ol>
          {#each rows.slice(0, 8) as r, i (i)}<li class:won={r.won}>
              <span>{r.won ? '🏆' : ''}</span><span class="grow">{r.name}</span><b>{r.score}</b>
            </li>{/each}
        </ol>
      </div>
    {/if}
    {#if night?.rows.length}
      <div class="card">
        <h3>{over ? 'After ' + night.played + ' games' : 'Game night: ' + night.played + ' of ' + night.of + ' games'}</h3>
        <ol>
          {#each night.rows as r, i (r.id)}{@const first = over && r.points === night.rows[0]!.points}
            <li class:won={first}>
              <span>{first ? '👑' : i + 1}</span><span class="grow">{r.name}</span><b>{r.points}</b>
            </li>{/each}
        </ol>
      </div>
    {/if}
  </div>
{/if}

<div class="bar">
  {#if !above && name !== null}<button class="soft" onclick={next}>{name || 'Somebody'} ›</button>{/if}
  <button class="soft" aria-pressed={above} onclick={onabove}>{above ? 'From close by' : 'From above'}</button>
  {#if now}<button class="soft" onclick={() => app.send({ t: 'see', id: null })}>Lobby</button>{/if}
  {#each games.filter((g) => g.id !== now).slice(0, 3) as g (g.id)}<button onclick={() => app.send({ t: 'see', id: g.id })}>Watch {g.title}</button>{/each}
  {#if !app.guest}<button onclick={() => app.send({ t: 'play' })}>Play again</button>{/if}
  {#if fullscreen.can && !fullscreen.on}<button class="soft" aria-label="Fullscreen" onclick={() => void fullscreen.toggle()}>⛶</button>{/if}
</div>

<style>
  .bar {
    position: fixed;
    left: 50%;
    bottom: calc(16px + env(safe-area-inset-bottom));
    translate: -50%;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
    width: max-content;
    max-width: calc(100vw - 24px);
  }
  .results {
    position: fixed;
    right: 20px;
    top: 16px;
    width: min(300px, 44vw);
    display: grid;
    gap: 10px;
  }
  .results .card {
    background: #241c3dd9;
  }
  ol {
    list-style: none;
    margin: 6px 0 0;
    padding: 0;
  }
  li {
    display: flex;
    gap: 8px;
  }
  li > span:first-child {
    width: 22px;
  }
  .grow {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .won {
    color: var(--sun);
  }
  @media (max-width: 600px) {
    .results {
      font-size: 13px;
      right: 10px;
      top: 10px;
    }
  }
</style>
