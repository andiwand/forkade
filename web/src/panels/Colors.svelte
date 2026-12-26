<script lang="ts">
  /** For each part some colours, and any other one. */
  let {
    rows,
    now,
    set,
  }: { rows: readonly (readonly [key: string, label: string, list: readonly string[]])[]; now: object; set: (key: string, color: string) => void } = $props();
  const of = (key: string) => (now as Record<string, string>)[key];
</script>

<div class="colors">
  {#each rows as [k, label, list] (k)}
    <h3>{label}</h3>
    <div class="row wrap">
      {#each list as c (c)}<button style:background={c} class:on={of(k) === c} onclick={() => set(k, c)} aria-label={label + ' ' + c}></button>{/each}<input
        type="color"
        value={of(k)}
        oninput={(e) => set(k, e.currentTarget.value)}
        aria-label={label}
      />
    </div>
  {/each}
</div>

<style>
  .colors {
    display: grid;
    grid-template-columns: fit-content(130px) 1fr;
    gap: 9px 14px;
    align-items: center;
  }
  .row {
    gap: 6px;
  }
  button {
    width: 26px;
    height: 26px;
    padding: 0;
    border-radius: 50%;
    box-shadow: none;
  }
  .on {
    outline: 3px solid #fff;
  }
  input {
    width: 34px;
    height: 28px;
    padding: 1px;
  }
</style>
