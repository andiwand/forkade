<script lang="ts">
  /** One of a few words. */
  let { label, list, now, set }: { label: string; list: readonly string[]; now: string; set: (v: string) => void } = $props();
</script>

<div>
  <h3>{label}</h3>
  <div class="row wrap">
    {#each list as v (v)}<button class:soft={now !== v} aria-pressed={now === v} onclick={() => set(v)}>{v}</button>{/each}
  </div>
</div>

<style>
  .row {
    gap: 6px;
    margin-top: 5px;
  }
  button {
    padding: 5px 12px;
    font-size: 14px;
    text-transform: capitalize;
  }
</style>
