<script lang="ts">
  import { app } from '../lib/store.svelte.ts';
  let { now }: { now: 'you' | 'pet' | 'horse' } = $props();
  const TABS = [
    ['you', 'You'],
    ['pet', 'Pet'],
    ['horse', 'Horse'],
  ] as const;
</script>

<div class="row">
  {#each TABS as [tab, label] (tab)}<button class:soft={now !== tab} aria-pressed={now === tab} onclick={() => (app.panel = { kind: 'wardrobe', tab })}>
      {label}
    </button>{/each}
</div>
