<script lang="ts">
  import type { Manifest, Settings } from '../../../shared/protocol.ts';
  let {
    manifest,
    settings,
    bots,
    disabled = false,
    onset,
  }: { manifest: Manifest; settings: Settings; bots: number; disabled?: boolean; onset: (s: Settings, bots: number) => void } = $props();
  /** What a slider shows while it is dragged. It counts when one lets go. */
  let drag = $state<Record<string, number>>({});
  $effect(() => {
    void settings;
    void bots;
    drag = {};
  });
  const set = (k: string, v: number | boolean | string) => onset({ ...settings, [k]: v }, bots);
</script>

<div class="grid">
  <label>
    <span>Fill up with bots to</span>
    <span class="row">
      <input
        type="range"
        min="0"
        max={manifest.players.max}
        value={bots}
        {disabled}
        oninput={(e) => (drag[''] = +e.currentTarget.value)}
        onchange={(e) => onset(settings, +e.currentTarget.value)}
      /><b>
        {(drag[''] ?? bots) || 'no bots'}
      </b>
    </span>
  </label>
  {#each Object.entries(manifest.settings) as [k, d] (k)}
    {@const v = settings[k] ?? d.default}
    <label>
      <span>{d.label}</span>
      {#if d.type === 'boolean'}
        <input type="checkbox" checked={!!v} {disabled} onchange={(e) => set(k, e.currentTarget.checked)} />
      {:else if d.type === 'choice'}
        <select value={v} {disabled} onchange={(e) => set(k, e.currentTarget.value)}>
          {#each d.options ?? [] as o (o)}<option>{o}</option>{/each}
        </select>
      {:else}
        <span class="row">
          <input
            type="range"
            min={d.min}
            max={d.max}
            step={d.step ?? 1}
            value={Number(v)}
            {disabled}
            oninput={(e) => (drag[k] = +e.currentTarget.value)}
            onchange={(e) => set(k, +e.currentTarget.value)}
          /><b>
            {drag[k] ?? v}
          </b>
        </span>
      {/if}
    </label>
  {/each}
</div>

<style>
  .grid {
    display: grid;
    gap: 9px;
  }
  label {
    display: grid;
    grid-template-columns: 1fr 1fr;
    align-items: center;
    gap: 12px;
  }
  b {
    min-width: 52px;
    text-align: right;
  }
</style>
