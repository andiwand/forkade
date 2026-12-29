<script lang="ts">
  import { ACTIONS, bind, choose, keyOf } from '../game/binds.ts';
  import { playing } from '../lib/device.svelte.ts';
  /** The action that waits for its new key. */
  let asks = $state<string | null>(null);
  let problem = $state('');
  // Before the panel and the game: here Esc and the arrows are only keys.
  $effect(() => {
    if (!asks) return;
    const action = asks;
    const off = new AbortController();
    const o = { capture: true, signal: off.signal };
    const swallow = (e: Event) => {
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    addEventListener(
      'keydown',
      (e) => {
        swallow(e);
        if (e.repeat) return;
        const key = e.key === 'Escape' ? null : choose(e);
        if (typeof key === 'string') return void (problem = key);
        if (key) playing.choose(bind(playing.binds, action, key));
        problem = '';
        asks = null;
        // Space on a button counts when it goes up.
        const up = new AbortController();
        const once = { capture: true, signal: up.signal };
        addEventListener(
          'keyup',
          (x) => {
            if (x.code !== e.code) return;
            swallow(x);
            up.abort();
          },
          once,
        );
        addEventListener('blur', () => up.abort(), once);
      },
      o,
    );
    addEventListener(
      'pointerdown',
      () => {
        asks = null;
        problem = '';
      },
      o,
    );
    return () => off.abort();
  });
</script>

<div class="binds">
  {#each ACTIONS as a (a.code)}<button class="soft" class:asks={asks === a.code} onclick={() => (asks = a.code)}>
      <span>{a.label}</span><kbd>{asks === a.code ? 'Press a key' : keyOf(playing.binds, a.code).name}</kbd>
    </button>{/each}
</div>
<div class="row wrap">
  <p class="small dim grow" aria-live="polite">{problem || 'Click on one, then press its new key. A key that is taken changes places.'}</p>
  {#if Object.keys(playing.binds).length}<button class="plain" onclick={() => playing.choose({})}>Normal keys again</button>{/if}
</div>

<style>
  .binds {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(165px, 1fr));
    gap: 6px;
  }
  .binds button {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 6px 10px;
    font-size: 14px;
  }
  .binds + .row {
    margin-top: 10px;
  }
  .asks {
    outline: 2px solid var(--sun);
  }
</style>
