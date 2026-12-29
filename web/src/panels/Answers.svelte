<script lang="ts">
  import type { MatchInfo } from '../../../shared/protocol.ts';
  import { app } from '../lib/store.svelte.ts';
  /** Who agrees, who doesn't, and who has not said anything yet. */
  let { m, yes = true }: { m: MatchInfo; yes?: boolean } = $props();
  const names = (list: { name: string }[]) => list.map((x) => x.name).join(', ');
  // Who plays or only watches is not waited for.
  const open = $derived(app.online.filter((o) => o.lobby === app.here.id && o.where === 'Lobby' && ![...m.members, ...m.against].some((x) => x.id === o.id)));
</script>

<ul class="small">
  {#if yes}<li><b class="yes">✓</b> {names(m.members)}</li>{/if}
  {#if m.against.length}<li><b class="no">✗</b> {names(m.against)}</li>{/if}
  {#if open.length}<li class="dim"><b>?</b> {names(open)}</li>
  {:else if m.members.length + m.against.length > 1}<li class="dim">Everybody has answered</li>{/if}
</ul>

<style>
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    overflow-wrap: anywhere;
  }
  b {
    display: inline-block;
    width: 16px;
  }
  .yes {
    color: #7be08a;
  }
  .no {
    color: var(--bad);
  }
</style>
