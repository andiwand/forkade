<script lang="ts">
  import type { TalkLine } from '../../../shared/protocol.ts';
  let { log, working = false }: { log: TalkLine[]; working?: boolean } = $props();
</script>

<!-- What people asked for, and what Claude said and did. -->
<div class="talk">
  {#each log as l, i (i)}
    <div class={l.kind}>
      {#if l.by}<b class="small">{l.by}</b>{/if}
      <p>{l.text}</p>
    </div>
  {/each}
  {#if working}<div class="do pulse"><p>…</p></div>{/if}
</div>

<style>
  .talk {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 8px;
    align-items: flex-start;
  }
  p {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .you {
    align-self: flex-end;
    max-width: 80%;
    padding: 7px 12px;
    border-radius: 12px 12px 3px;
    background: var(--line);
  }
  .you b {
    color: var(--sun);
  }
  .say {
    max-width: 80ch;
    color: var(--sky);
  }
  .do {
    font:
      500 13px/1.5 ui-monospace,
      Menlo,
      monospace;
    color: var(--dim);
  }
  .error {
    color: var(--bad);
  }
  .pulse {
    animation: p 1s infinite alternate;
  }
  @keyframes p {
    from {
      opacity: 0.2;
    }
  }
</style>
