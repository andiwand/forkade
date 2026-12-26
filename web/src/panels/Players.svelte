<script lang="ts">
  import { DEVICE, WITH } from '../lib/device.svelte.ts';
  import { app } from '../lib/store.svelte.ts';
  import Devices from './Devices.svelte';
  import Panel from './Panel.svelte';
  const list = $derived([...app.online].sort((a, b) => a.where.localeCompare(b.where) || a.name.localeCompare(b.name)));
  /** The own lobby first. */
  const places = $derived([app.here, ...app.lobbies.filter((l) => l.id !== app.here.id)]);
  const many = $derived(app.lobbies.length > 1);
  function go(id: string) {
    app.send({ t: 'lobby', id });
    app.panel = null;
  }
</script>

<Panel title={list.length === 1 ? 'Only you are here' : list.length + ' players are here'}>
  {#each places as l (l.id)}
    {@const people = list.filter((o) => o.lobby === l.id)}
    {#if many}<div class="row head">
        <h3 class="grow">{l.name}</h3>
        {#if l.id === app.here.id}<span class="small dim">You are here</span>{:else}<button class="soft" onclick={() => go(l.id)}>
            {app.match ? 'Leave the game and go there' : 'Go there'}
          </button>{/if}
      </div>{/if}
    {#if people.length}<ul class="card">
        {#each people as o (o.id)}<li class:me={o.id === app.me?.id}>
            <b class="grow">{o.name}</b>
            <span class="small dim where">{o.where}</span>
            <span class="with"><Devices plays={o.plays} /> <span class="small dim">{DEVICE[o.plays.on].split(' ')[0]}, {WITH[o.plays.with]}</span></span>
          </li>{/each}
      </ul>{:else if many}<p class="small dim">Nobody is there now</p>{/if}
  {/each}
</Panel>

<style>
  ul {
    list-style: none;
    margin: 0;
    display: grid;
    gap: 11px;
  }
  .head {
    margin: 14px 0 8px;
  }
  .head:first-child {
    margin-top: 0;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 14px;
  }
  @media (max-width: 600px) {
    b {
      flex: 1 1 55%;
    }
  }
  .me b {
    color: var(--sun);
  }
  .with {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 245px;
  }
</style>
