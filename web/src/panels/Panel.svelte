<script lang="ts">
  import type { Snippet } from 'svelte';
  import { app } from '../lib/store.svelte.ts';
  /** Each is as high as what is in it. wide: the whole screen, for the editor. large: a big window for pages with tabs. mid: room for two columns, in a .halves.
   *  dock: beside the world, which goes on. onclose: closes it when it is no panel of the store.
   *  onback: for a page inside a panel. Otherwise it goes to the panel before this one. */
  let {
    title,
    wide = false,
    large = false,
    mid = false,
    dock = false,
    onclose,
    children,
    extra,
    onback,
  }: {
    title: string;
    wide?: boolean;
    large?: boolean;
    mid?: boolean;
    dock?: boolean;
    onclose?: () => void;
    children: Snippet;
    extra?: Snippet;
    onback?: () => void;
  } = $props();
  const back = () => (onback ? onback() : app.back());
  let box = $state<HTMLElement>();
  const close = () => (onclose ? onclose() : (app.panel = null));
  $effect(() => {
    if (!dock) box?.focus();
  });
  /** Esc goes back also from a field. In the editor it belongs to the editor. */
  function esc(e: KeyboardEvent) {
    if (dock || e.key !== 'Escape' || (e.target as HTMLElement).closest('.monaco-editor')) return;
    e.stopPropagation();
    e.preventDefault();
    back();
  }
</script>

{#snippet inside()}
  <header class="row">
    {#if onback || (!dock && app.deep)}<button class="soft step" onclick={back} aria-label="Back">←<span>&nbsp;Back</span></button>{/if}
    <h2 class="grow">{title}</h2>
    {#if extra}<div class="extra">{@render extra()}</div>{/if}<button class="plain" onclick={close} aria-label="Close">✕</button>
  </header>
  <div class="body">{@render children()}</div>
{/snippet}

{#if dock}
  <section
    class="panel dock"
    aria-label={title}
    bind:this={box}
    onfocusin={() => (app.coding = true)}
    onfocusout={(e) => !box?.contains(e.relatedTarget as Node | null) && (app.coding = false)}
  >
    {@render inside()}
  </section>
{:else}
  <div class="back" role="presentation" onmousedown={(e) => e.target === e.currentTarget && (app.panel = null)}>
    <div class="panel" class:wide class:large class:mid role="dialog" aria-modal="true" aria-label={title} tabindex="-1" bind:this={box} onkeydown={esc}>
      {@render inside()}
    </div>
  </div>
{/if}

<style>
  .back {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 24px;
    background: #140a2866;
    z-index: 20;
  }
  .panel {
    width: min(560px, 100%);
    max-height: 100%;
    display: flex;
    flex-direction: column;
    background: var(--bg);
    border-radius: 22px;
    box-shadow: 0 20px 70px #000a;
    overflow: hidden;
    outline: none;
    animation: in 0.16s ease-out;
  }
  .dock {
    position: fixed;
    inset: 0 0 0 auto;
    width: var(--dock);
    border-radius: 0;
    box-shadow: none;
    zoom: 1 !important;
  }
  .dock .body {
    --pad: 12px;
  }
  .dock header {
    padding: 10px 10px 8px 14px;
  }
  @media (max-width: 900px) {
    .dock {
      inset: auto 0 0;
      width: 100%;
      height: var(--dock-low);
    }
  }
  .mid {
    width: min(840px, 100%);
  }
  .large {
    width: min(1160px, 100%);
    /* Its top stays where it is, so that the tabs don't jump away from the mouse. */
    align-self: start;
    margin-top: min(3dvh, 50px);
    max-height: calc(100% - 2 * min(3dvh, 50px));
  }
  .wide {
    width: min(1560px, 100%);
    height: 100%;
  }
  /* A large screen is further away, or has more room: everything grows with it. */
  @media (min-width: 1700px) and (min-height: 900px) {
    .panel {
      zoom: 1.12;
    }
  }
  @media (min-width: 2300px) and (min-height: 1200px) {
    .panel {
      zoom: 1.35;
    }
  }
  header {
    padding: 16px 14px 12px 22px;
  }
  .step,
  .extra :global(button) {
    white-space: nowrap;
  }
  .body {
    --pad: 22px;
    padding: 4px var(--pad) var(--pad);
    overflow: auto;
    flex: 1;
    min-height: 0;
  }
  @media (max-width: 600px), (max-height: 520px) {
    .back {
      padding: max(6px, env(safe-area-inset-top)) max(6px, env(safe-area-inset-right)) max(6px, env(safe-area-inset-bottom)) max(6px, env(safe-area-inset-left));
    }
    .large {
      margin-top: 0;
      max-height: 100%;
    }
    .panel {
      border-radius: 14px;
      width: min(720px, 100%);
    }
    header {
      padding: 8px 8px 6px 14px;
      flex-wrap: wrap;
    }
    .extra {
      order: 1;
      width: 100%;
      overflow-x: auto;
    }
    .step span {
      display: none;
    }
    .body {
      --pad: 14px;
    }
  }
  @keyframes in {
    from {
      transform: translateY(14px) scale(0.98);
      opacity: 0;
    }
  }
</style>
