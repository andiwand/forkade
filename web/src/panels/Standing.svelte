<script lang="ts">
  import type { Night } from '../../../shared/protocol.ts';
  /** Who is ahead in a game night: everybody, or the two teams of it. */
  let { night, me = null }: { night: Night; me?: string | null } = $props();
  const over = $derived(night.played >= night.of);
  const most = $derived(Math.max(...night.sides.map((s) => s.wins)));
  const draw = $derived(night.sides.every((s) => s.wins === most));
</script>

<div class="card">
  <h3>{over ? 'After ' + night.played + ' games' : 'Game night: ' + night.played + ' of ' + night.of + ' games'}</h3>
  {#if night.sides.length}
    <div class="sides">
      {#each night.sides as s, i (i)}
        <div style:border-color={s.color}>
          <b>{over && !draw && s.wins === most ? '👑 ' : ''}{s.name}</b><strong>{s.wins}</strong>
          <span class="small dim">
            {night.rows
              .filter((r) => r.team === i)
              .map((r) => r.name)
              .join(', ') || 'Bots'}
          </span>
        </div>
      {/each}
    </div>
    <p class="small dim">One point for each game that a team wins.</p>
  {:else}
    <ol>
      {#each night.rows as r, i (r.id)}{@const first = over && r.points === night.rows[0]!.points}
        <li class:won={first} class:me={r.id === me}>
          <span>{first ? '👑' : i + 1}</span><span class="grow">{r.name}</span><span class="dim small">
            {r.wins ? '🏆'.repeat(Math.min(5, r.wins)) : ''}
          </span><b>{r.points}</b>
        </li>{/each}
    </ol>
    <p class="small dim">5 points for a win, then 3, 2 and 1. Bots don’t count.</p>
  {/if}
</div>

<style>
  .sides {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    margin: 8px 0;
  }
  .sides div {
    display: grid;
    gap: 2px;
    padding: 8px 12px;
    border-left: 5px solid;
    border-radius: 8px;
    background: #0003;
    overflow-wrap: anywhere;
  }
  strong {
    font-size: 30px;
    line-height: 1;
  }
  ol {
    list-style: none;
    margin: 6px 0;
    padding: 0;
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
  .grow {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .won {
    color: var(--sun);
  }
  .me {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
</style>
