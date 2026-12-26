<script lang="ts">
  import { DEVICES, type Device, type Fits, type Plays } from '../../../shared/devices.ts';
  import { DEVICE, FIT, WITH } from '../lib/device.svelte.ts';
  /** fits: how well a game plays on each device. plays: what somebody sits at, and plays with. */
  let { fits, plays }: { fits?: Fits; plays?: Plays } = $props();
  const PATH: Record<Device | 'touch' | 'keys', string> = {
    touch:
      'M9 12V5.500a1.500 1.500 0 0 1 3 0V11l5 1.300a2 2 0 0 1 1.500 2.300l-.8 4.400a2.500 2.500 0 0 1-2.500 2H12a3 3 0 0 1-2.400-1.200L6 15.200a1.500 1.500 0 0 1 2.200-2zM6 7a4.500 4.500 0 0 1 9 0',
    keys: 'M3 7h18v10H3zM6.500 10.200h.1M10 10.200h.1M13.500 10.200h.1M17 10.200h.1M8 13.800h8',
    phone: 'M8 2.5h8a1.5 1.5 0 0 1 1.5 1.5v16a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.500 20V4A1.5 1.5 0 0 1 8 2.500zM11 18.500h2',
    tablet: 'M4.500 3h15A1.500 1.500 0 0 1 21 4.500v15a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 19.500v-15A1.500 1.500 0 0 1 4.500 3zM10.500 18h3',
    laptop: 'M5 5h14v10H5zM2 19h20l-2-4H4zM10 17.200h4',
    pc: 'M2.500 4h13v10h-13zM9 14v4M5.500 18.500h7M20 10.500a2 2 0 0 1 2 2v4a2 2 0 0 1-4 0v-4a2 2 0 0 1 2-2zM20 12.500v1.500',
    gamepad:
      'M7.500 7h9a5 5 0 0 1 4.800 4l1 5a2.300 2.300 0 0 1-4 2L16 15.500H8L5.700 18a2.300 2.300 0 0 1-4-2l1-5a5 5 0 0 1 4.800-4zM8 9.500v3.500M6.250 11.250h3.500M15.500 10h.1M17.500 12.500h.1',
  };
</script>

{#snippet icon(what: keyof typeof PATH, text: string, fit?: string)}
  <svg class={fit} viewBox="0 0 24 24" role="img" aria-label={text}><title>{text}</title><path d={PATH[what]} /></svg>
{/snippet}

<span class="devices">
  {#if plays}
    {@render icon(plays.on, DEVICE[plays.on].split(' ')[0]!)}
    {@render icon(plays.with === 'pad' ? 'gamepad' : plays.with, WITH[plays.with])}
  {:else}{#each DEVICES as d (d)}{@render icon(d, DEVICE[d] + (fits ? ': ' + FIT[fits[d]] : ''), fits?.[d])}{/each}{/if}
</span>

<style>
  .devices {
    display: inline-flex;
    gap: 7px;
    vertical-align: -4px;
  }
  svg {
    width: 20px;
    height: 20px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .good {
    color: var(--good);
  }
  .ok {
    color: var(--sun);
  }
  .hard {
    color: var(--dim);
    opacity: 0.55;
  }
</style>
