<script lang="ts">
  import { DEVICE, WITH } from '../lib/device.svelte.ts';
  import { app } from '../lib/store.svelte.ts';
  import Devices from './Devices.svelte';
  import Panel from './Panel.svelte';
  const list = $derived([...app.online].sort((a, b) => a.where.localeCompare(b.where) || a.name.localeCompare(b.name)));
</script>

<Panel title={list.length === 1 ? 'Only you are here' : list.length + ' players are here'}>
  <ul class="card">
    {#each list as o (o.id)}<li class:me={o.id === app.me?.id}>
        <b class="grow">{o.name}</b>
        <span class="small dim where">{o.where}</span>
        <span class="with"><Devices plays={o.plays} /> <span class="small dim">{DEVICE[o.plays.on].split(' ')[0]}, {WITH[o.plays.with]}</span></span>
      </li>{/each}
  </ul>
</Panel>

<style>
  ul {
    list-style: none;
    margin: 0;
    display: grid;
    gap: 11px;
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
