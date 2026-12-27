<script lang="ts">
  import type { GameInfo } from '../../../shared/protocol.ts';
  import { STATUS } from '../lib/store.svelte.ts';
  import Devices from './Devices.svelte';
  /** What a game needs and offers, as icons. words: with a few words beside them. */
  let { g, words = false }: { g: GameInfo; words?: boolean } = $props();
  const m = $derived(g.manifest);
  const LOOK = { third: '3D', first: '3D', side: 'From the side', top: 'From above' } as const;
  const PATH = {
    people:
      'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 20c0-4 2.500-6.500 6.500-6.500s6.500 2.500 6.500 6.500M16 4.500a3.200 3.200 0 0 1 0 6.200M18 14c2.300.8 3.500 3 3.500 6',
    bot: 'M5 9h14v10H5zM12 9V5M12 4.500v.1M9 13.500v1M15 13.500v1M2.500 12.500v3M21.500 12.500v3',
    time: 'M12 21a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17zM12 8v4.700l3 2',
    endless:
      'M12 12c-2-3-3.700-4.500-6-4.500a4.500 4.500 0 0 0 0 9c2.300 0 4-1.500 6-4.500s3.700-4.500 6-4.500a4.500 4.500 0 0 1 0 9c-2.300 0-4-1.500-6-4.500z',
    teams: 'M5 21V4M5 4.500c5-2.500 8 2.500 14 0v9c-6 2.500-9-2.500-14 0',
    view: 'M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9',
    everyone: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8.500 14c1.800 2.600 5.200 2.600 7 0M9 9.500v.1M15 9.500v.1',
    lobby: 'M4 11l8-7 8 7v9h-5.500v-5h-5v5H4z',
  };
  const facts = $derived.by(() => {
    if (!m) return [];
    const { min, max, fill } = m.players;
    const out: { icon: keyof typeof PATH | null; text: string; what: string }[] = [];
    if (m.lobby) out.push({ icon: 'lobby', text: 'Lobby', what: 'A place to meet' });
    else {
      out.push({ icon: 'people', text: min === max ? '' + max : min + '–' + max, what: (min === max ? max : min + ' to ' + max) + ' players' });
      if (fill) out.push({ icon: 'bot', text: words ? 'Bots' : '', what: 'Bots take the free places' });
      if (m.endless) out.push({ icon: 'endless', text: 'Endless', what: 'It goes on until you lose' });
      if (g.secs) out.push({ icon: 'time', text: Math.max(1, Math.round(g.secs / 60)) + ' min', what: 'How long a match takes' });
      if (m.teams.length) {
        const both = m.modes.length > 1;
        const what =
          m.teams.map((t) => t.name).join(' against ') +
          (m.modes.includes('together') ? ', or all together' : '') +
          (m.modes.includes('alone') ? ', or everybody for themselves' : '');
        out.push({ icon: 'teams', text: words ? (both ? 'With or without teams' : m.teams.length + ' teams') : '' + m.teams.length, what });
      }
    }
    if (words) out.push({ icon: 'view', text: LOOK[m.camera], what: 'How one sees the game' });
    if (m.rating === 'everyone') out.push({ icon: 'everyone', text: words ? 'For everyone' : '', what: 'For everyone, also for children' });
    else out.push({ icon: null, text: '12+', what: 'From 12 years on' });
    if (g.status !== 'published') out.push({ icon: null, text: STATUS[g.status]!, what: 'Not published' });
    return out;
  });
</script>

<div class="facts" class:words>
  {#each facts as f (f.what)}<span title={f.what}>
      {#if f.icon}<svg viewBox="0 0 24 24" role="img" aria-label={f.what}><path d={PATH[f.icon]} /></svg>{/if}{f.text}
    </span>{/each}
  {#if m}<Devices fits={m.devices} />{/if}
</div>

<style>
  .facts {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 13px;
    font-size: 13px;
  }
  .words {
    gap: 9px 17px;
    font-size: 14px;
  }
  span {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    white-space: nowrap;
  }
  svg {
    width: 19px;
    height: 19px;
    fill: none;
    stroke: var(--sun);
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
