<script module lang="ts">
  import type { Animal, Pet } from '../../../shared/animals.ts';
  import type { Look } from '../../../shared/look.ts';
  /** What was changed and not saved yet. It stays while one looks at the other tabs. */
  export interface Kept {
    you?: Look;
    pet?: Pet;
    horse?: Animal;
  }
</script>

<script lang="ts">
  import { app } from '../lib/store.svelte.ts';
  import Animals from './Animals.svelte';
  import Panel from './Panel.svelte';
  import Person from './Person.svelte';

  let { tab }: { tab: 'you' | 'pet' | 'horse' } = $props();
  const kept: Kept = {};
  const TABS = [
    ['you', 'You'],
    ['pet', 'Pet'],
    ['horse', 'Horse'],
  ] as const;
</script>

<Panel title="Wardrobe" large>
  {#snippet extra()}
    <div class="row">
      {#each TABS as [t, label] (t)}<button class:soft={tab !== t} aria-pressed={tab === t} onclick={() => (app.panel = { kind: 'wardrobe', tab: t })}>
          {label}
        </button>{/each}
    </div>
  {/snippet}
  <div class="two">
    {#if tab === 'you'}<Person {kept} />{:else}{#key tab}<Animals kind={tab} {kept} />{/key}{/if}
  </div>
</Panel>

<style>
  .two {
    display: grid;
    grid-template-columns: 300px 1fr;
    gap: 26px;
  }
  @media (max-width: 700px) {
    .two {
      grid-template-columns: 1fr;
    }
  }
</style>
