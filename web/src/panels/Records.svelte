<script lang="ts">
  import type { PlayerRecords } from '../../../shared/protocol.ts';
  import { api, app, say } from '../lib/store.svelte.ts';
  import Panel from './Panel.svelte';
  let d = $state.raw<PlayerRecords | null>(null);
  api<PlayerRecords>('records').then((x) => (d = x), say);
</script>

<Panel title="Records">
  {#if d?.players.length}
    <div class="col">
      <div class="card">
        <table>
          <thead><tr><th>Player</th><th>Won</th><th>Played</th><th>Plays most</th></tr></thead>
          <tbody>
            {#each d.players as p (p.id)}<tr class:me={p.id === app.me?.id}>
                <td>{p.name}</td><td>{p.wins}</td><td>{p.played}</td><td class="dim">{p.favourite ?? ''}</td>
              </tr>{/each}
          </tbody>
        </table>
      </div>
      {#if d.against.length}
        <div class="card">
          <h3>You and the others</h3>
          <table>
            <thead><tr><th>With</th><th>You won</th><th>They won</th><th>Won together</th></tr></thead>
            <tbody>
              {#each d.against as a (a.name)}<tr>
                  <td>{a.name}</td><td class:good={a.ahead > a.behind}>{a.ahead}</td><td class:good={a.behind > a.ahead}>{a.behind}</td><td>{a.together}</td>
                </tr>{/each}
            </tbody>
          </table>
        </div>
      {/if}
    </div>
  {:else if d}<p>Nobody has finished a match yet. The first record is easy.</p>{/if}
</Panel>

<style>
  table {
    width: 100%;
    border-collapse: collapse;
  }
  th {
    font-size: 13px;
    color: var(--dim);
  }
  th,
  td {
    padding: 5px 8px;
    text-align: right;
  }
  th:first-child,
  td:first-child {
    text-align: left;
  }
  .me td:first-child {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .good {
    color: var(--good);
  }
</style>
