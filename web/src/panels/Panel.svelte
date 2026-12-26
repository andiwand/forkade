<script lang="ts">
  import type { Snippet } from 'svelte';
  import { app } from '../lib/store.svelte.ts';
  let { title, wide = false, children, extra }: { title: string; wide?: boolean; children: Snippet; extra?: Snippet } = $props();
  let box: HTMLElement;
  $effect(() => box.focus());
  /** Esc closes it also from a field. In the editor it belongs to the editor. */
  function esc(e: KeyboardEvent) {
    if (e.key !== 'Escape' || (e.target as HTMLElement).closest('.monaco-editor')) return;
    e.stopPropagation();
    e.preventDefault();
    app.panel = null;
  }
</script>

<div class="back" role="presentation" onmousedown={(e) => e.target === e.currentTarget && (app.panel = null)}>
  <div class="panel" class:wide role="dialog" aria-label={title} tabindex="-1" bind:this={box} onkeydown={esc}>
    <header class="row">
      <h2 class="grow">{title}</h2>
      {@render extra?.()}<button class="plain" onclick={() => (app.panel = null)} aria-label="Close">✕</button>
    </header>
    <div class="body">{@render children()}</div>
  </div>
</div>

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
  .wide {
    width: min(1240px, 100%);
    height: 100%;
  }
  header {
    padding: 16px 14px 12px 22px;
  }
  .body {
    padding: 4px 22px 22px;
    overflow: auto;
    flex: 1;
    min-height: 0;
  }
  @media (max-width: 600px), (max-height: 520px) {
    .back {
      padding: max(6px, env(safe-area-inset-top)) max(6px, env(safe-area-inset-right)) max(6px, env(safe-area-inset-bottom)) max(6px, env(safe-area-inset-left));
    }
    .panel {
      border-radius: 14px;
      width: min(720px, 100%);
    }
    header {
      padding: 8px 8px 6px 14px;
    }
    .body {
      padding: 4px 14px 14px;
    }
  }
  @keyframes in {
    from {
      transform: translateY(14px) scale(0.98);
      opacity: 0;
    }
  }
</style>
