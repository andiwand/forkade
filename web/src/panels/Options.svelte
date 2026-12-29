<script lang="ts">
  import { CHOICES, loadGraphics, type Graphics } from '../game/graphics.ts';
  import type { Input } from '../game/input.ts';
  import type { View } from '../game/view.ts';
  import { playing } from '../lib/device.svelte.ts';
  import { save } from '../lib/saved.ts';
  import { app } from '../lib/store.svelte.ts';
  import Binds from './Binds.svelte';
  import Keys from './Keys.svelte';
  import Panel from './Panel.svelte';
  import Password from './Password.svelte';

  let {
    view,
    input,
    showKeys = $bindable(),
    showStats = $bindable(),
  }: { view: View | null; input: Input | null; showKeys: boolean; showStats: boolean } = $props();
  // svelte-ignore state_referenced_locally
  let [volume, tunes] = $state([view?.sound.volume ?? 0.7, view?.sound.music.volume ?? 0.5]);
  // svelte-ignore state_referenced_locally
  let speeds = $state({ ...(input?.speeds ?? { keys: 1, pad: 1, touch: 1 }) });
  // svelte-ignore state_referenced_locally
  let invert = $state(input?.invert ?? false);
  const LOOK = { keys: ['Mouse sensitivity', 'mouse'], pad: ['Stick sensitivity', 'look-pad'], touch: ['Touch sensitivity', 'look-touch'] } as const;
  let graphics = $state.raw<Graphics>(loadGraphics());
  function draw(key: keyof Graphics, value: string) {
    graphics = { ...graphics, [key]: value };
    view?.setGraphics(graphics);
  }
</script>

<Panel title="Settings" mid>
  <div class="halves">
    <div class="col">
      <div class="card options">
        <h3>Sound and view</h3>
        <label>
          <span>Sounds</span><input type="range" min="0" max="1" step="0.05" bind:value={volume} oninput={() => view?.sound.setVolume(volume)} />
        </label>
        <label>
          <span>Music</span><input type="range" min="0" max="1" step="0.05" bind:value={tunes} oninput={() => view?.sound.music.setVolume(tunes)} />
        </label>
      </div>
      <div class="card options">
        <h3>Graphics</h3>
        {#each CHOICES as c (c.key)}<div class="option" role="group" aria-label={c.label}>
            <span>{c.label}</span>
            <div class="picks">
              {#each c.options as [v, name] (v)}<button class:soft={graphics[c.key] !== v} aria-pressed={graphics[c.key] === v} onclick={() => draw(c.key, v)}>
                  {name}
                </button>{/each}
            </div>
          </div>{/each}
        <label class="option">
          <span>Show the keys of a game</span><input type="checkbox" bind:checked={showKeys} onchange={() => save('keys', showKeys ? '1' : '0')} />
        </label>
        <label class="option">
          <span>Show frame rate</span><input type="checkbox" bind:checked={showStats} onchange={() => save('stats', showStats ? '1' : '0')} />
        </label>
      </div>
    </div>
    <div class="col">
      <div class="card options">
        <h3>Controls</h3>
        <label>
          <span>{LOOK[playing.how][0]}</span>
          <span class="row">
            <input
              class="grow"
              type="range"
              min="0.1"
              max="3"
              step="0.1"
              bind:value={speeds[playing.how]}
              oninput={() => {
                if (input) input.speeds = { ...speeds };
                save(LOOK[playing.how][1], String(speeds[playing.how]));
              }}
            /><b class="value">{speeds[playing.how].toFixed(1)}</b>
          </span>
        </label>
        <label class="option">
          <span>Invert up and down</span><input
            type="checkbox"
            bind:checked={invert}
            onchange={() => {
              if (input) input.invert = invert;
              save('invert', invert ? '1' : '0');
            }}
          />
        </label>
        {#if playing.how === 'keys'}<details open={innerWidth >= 820}>
            <summary>Change the keys</summary>
            <Binds />
          </details>{/if}
      </div>
      {#if !app.me?.kid}<Keys />{/if}
      <Password />
    </div>
  </div>
</Panel>

<style>
  .options {
    display: grid;
    gap: 12px;
  }
  .options label,
  .option {
    display: grid;
    grid-template-columns: 130px 1fr;
    align-items: center;
    gap: 14px;
  }
  summary {
    cursor: pointer;
    font-weight: 800;
    margin-bottom: 8px;
  }
  .value {
    min-width: 32px;
    text-align: right;
  }
  .grow {
    min-width: 0;
  }
  .picks {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    gap: 8px;
  }
  .picks button {
    padding: 6px 4px;
    font-size: 14px;
  }
  @media (max-width: 600px) {
    .options label,
    .option {
      grid-template-columns: 1fr;
      gap: 5px;
    }
  }
</style>
