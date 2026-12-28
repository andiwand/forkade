<script lang="ts">
  import { deviceOf } from '../../../shared/devices.ts';
  import { DEVICE, playing } from '../lib/device.svelte.ts';
  import { app, warm } from '../lib/store.svelte.ts';
  import Facts from './Facts.svelte';
  /** choose: for people who are together already, instead of opening the card of a game. */
  let { choose, now }: { choose?: (id: string) => void; now?: string } = $props();
  const SORT = { liked: 'Most liked', played: 'Most played', fresh: 'New first', short: 'Short first', name: 'By name' } as const;
  let sort = $state<keyof typeof SORT>('liked');
  let short = $state(false);
  let teams = $state(false);
  let endless = $state(false);
  let handy = $state(false);
  /** What we play on: all of us when we choose together. */
  const devices = $derived(choose && app.match ? [...new Set(app.match.members.map((m) => deviceOf(m.plays)))] : [playing.device]);
  // svelte-ignore state_referenced_locally
  let fits = $state(!!choose);
  const people = $derived(app.match?.members.length ?? Math.max(1, app.online.filter((o) => o.where === 'Lobby' && o.lobby === app.here.id).length));
  const list = $derived(
    app.games
      .filter((g) => {
        const m = g.manifest;
        if (choose && (!m || m.lobby || g.id === now)) return false;
        if (fits && (!m || m.lobby || m.players.max < people)) return false;
        if (handy && !devices.every((d) => m?.devices[d] === 'good')) return false;
        return !(short && !(g.secs && g.secs < 200)) && !(teams && !m?.teams.length) && !(endless && !m?.endless);
      })
      .sort(
        (a, b) =>
          Number(a.manifest?.lobby ?? false) - Number(b.manifest?.lobby ?? false) ||
          {
            liked: b.likes - a.likes || b.plays - a.plays,
            played: b.plays - a.plays,
            fresh: b.created - a.created,
            short: (a.secs ?? 9999) - (b.secs ?? 9999),
            name: 0,
          }[sort] ||
          a.title.localeCompare(b.title),
      ),
  );
  const open = (id: string) => (choose ? choose(id) : (app.panel = { kind: 'game', id }));
  const surprise = $derived(list.filter((g) => g.manifest && !g.manifest.lobby));
</script>

<div class="row wrap filters">
  <select bind:value={sort} aria-label="Order">
    {#each Object.entries(SORT) as [k, v] (k)}<option value={k}>{v}</option>{/each}
  </select>
  <button class:soft={!fits} aria-pressed={fits} onclick={() => (fits = !fits)}>{people > 1 ? 'Fits the ' + people + ' of us' : 'Fits just me'}</button>
  <button class:soft={!short} aria-pressed={short} onclick={() => (short = !short)}>Short</button>
  <button class:soft={!teams} aria-pressed={teams} onclick={() => (teams = !teams)}>Teams</button>
  <button class:soft={!endless} aria-pressed={endless} onclick={() => (endless = !endless)}>Endless</button>
  <button class:soft={!handy} aria-pressed={handy} onclick={() => (handy = !handy)}>
    {devices.length > 1
      ? 'Good on all our devices'
      : 'Good on a ' + DEVICE[devices[0]!].split(' ')[0]!.replace('Phone', 'phone').replace('Tablet', 'tablet').replace('Gamepad', 'gamepad')}
  </button>
  <span class="grow"></span>
  {#if !choose && !app.scene?.match}<button class="soft" onclick={() => (app.panel = { kind: 'night' })}>Game night</button>{/if}
  <button class="soft" disabled={!surprise.length} onclick={() => open(surprise[Math.floor(Math.random() * surprise.length)]!.id)}>Surprise us</button>
</div>
<div class="games">
  {#each list as g (g.id)}
    {@const m = g.manifest}
    <article class="card">
      {#if g.pictures[0]}<img src={'/api/picture/' + g.id + '/' + g.pictures[0]} alt="" loading="lazy" />{/if}
      <h3>{g.title}</h3>
      <p class="small dim about">{m?.about ?? 'Does not load'}</p>
      <Facts {g} />
      {#if g.likes || g.ownerName}<p class="small dim">
          {[g.likes ? '♥ ' + g.likes : '', g.ownerName ? 'by ' + g.ownerName : ''].filter(Boolean).join(' · ')}
        </p>{/if}
      <div class="row">
        <button onclick={() => open(g.id)}>{choose ? 'Choose' : m?.lobby ? 'Look' : 'Play'}</button>
        {#if !choose && !app.me?.kid}<button class="soft" onpointerenter={warm} onclick={() => (app.panel = { kind: 'code', id: g.id })}>Code</button>{/if}
      </div>
    </article>
  {:else}<p class="dim">No game is like that. Take a filter away.</p>{/each}
</div>

<style>
  .filters {
    margin-bottom: 14px;
  }
  select {
    width: 150px;
  }
  .games {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
    gap: 14px;
  }
  article {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  article {
    overflow: hidden;
  }
  img {
    width: calc(100% + 30px);
    margin: -13px -15px 2px;
    aspect-ratio: 16 / 9;
    object-fit: cover;
    background: #0003;
  }
  .about {
    flex: 1;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    overflow: hidden;
  }
</style>
