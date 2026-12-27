<script lang="ts">
  import type { GameInfo } from '../../../shared/protocol.ts';
  import { keyName, playing } from '../lib/device.svelte.ts';
  import { api, app, say } from '../lib/store.svelte.ts';
  import Facts from './Facts.svelte';
  /** What one wants to know before one plays: pictures, what it needs, and how it goes. */
  let { g }: { g: GameInfo } = $props();
  const m = $derived(g.manifest);
  let chosen = $state<string | null>(null);
  const shown = $derived(chosen && g.pictures.includes(chosen) ? chosen : g.pictures[0]);
  const src = (name: string) => '/api/picture/' + g.id + '/' + name;
  const mayRemove = $derived(!!app.me && !app.me.kid && shown !== '0' && (app.me.role !== 'user' || g.owner === app.me.id));
</script>

{#if shown}
  <div class="pictures">
    <img class="large" src={src(shown)} alt={'A match of ' + g.title} />
    {#if mayRemove}<button class="plain away" onclick={() => api('games/' + g.id + '/picture', { remove: shown }).catch(say)}>Remove</button>{/if}
    {#if g.pictures.length > 1}<div class="row">
        {#each g.pictures as p, i (p)}<button
            class="thumb"
            class:on={p === shown}
            aria-label={'Picture ' + (i + 1)}
            aria-pressed={p === shown}
            onclick={() => (chosen = p)}
          >
            <img src={src(p)} alt="" />
          </button>{/each}
      </div>{/if}
  </div>
{/if}
{#if m}
  <p>{m.about}</p>
  <Facts {g} words />
  {#if m.controls.length}<dl class="keylist">
      {#each m.controls as c, i (i)}<dt><kbd>{keyName(c, playing.how, m.camera)}</kbd></dt>
        <dd>{c.label}</dd>{/each}
    </dl>{/if}
{/if}

<style>
  .pictures {
    position: relative;
    display: grid;
    gap: 8px;
  }
  .large {
    width: 100%;
    aspect-ratio: 16 / 9;
    max-height: 42dvh;
    object-fit: cover;
    border-radius: 14px;
    background: var(--bg2);
  }
  .thumb {
    padding: 0;
    width: 84px;
    height: 48px;
    overflow: hidden;
    background: none;
    box-shadow: none;
    opacity: 0.6;
  }
  .thumb.on {
    opacity: 1;
    outline: 2px solid var(--sun);
  }
  .thumb img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .away {
    position: absolute;
    top: 6px;
    right: 6px;
    background: #140a28b0;
    font-size: 13px;
  }
</style>
