<script lang="ts">
  import { deviceOf } from '../../../shared/devices.ts';
  import type { GameInfo } from '../../../shared/protocol.ts';
  import { DEVICE, playing } from '../lib/device.svelte.ts';
  import { app } from '../lib/store.svelte.ts';
  import About from './About.svelte';
  import Facts from './Facts.svelte';
  /** choose: for people who are together already, instead of opening the card of a game. look: which one they read about.
   *  tag: the filter that it begins with. */
  let { choose, now, look = $bindable(null), tag: first = '' }: { choose?: (id: string) => void; now?: string; look?: string | null; tag?: string } = $props();
  const seen = $derived(choose && look ? app.games.find((g) => g.id === look && g.manifest) : null);
  const SORT = { liked: 'Most liked', played: 'Most played', fresh: 'New first', short: 'Short first', name: 'By name' } as const;
  /** Everything but the prototypes. */
  const BUT = '-prototype';
  let sort = $state<keyof typeof SORT>('liked');
  let short = $state(false);
  let teams = $state(false);
  let endless = $state(false);
  let handy = $state(false);
  // svelte-ignore state_referenced_locally
  let tag = $state(first);
  /** What several games have, and what is chosen already. For teams there is a button. */
  const tags = $derived.by(() => {
    const n = new Map<string, number>();
    for (const g of app.games) for (const t of new Set(g.manifest?.tags)) n.set(t, (n.get(t) ?? 0) + 1);
    return [...n].filter(([t, k]) => (k > 1 && t !== 'teams') || t === tag).sort((a, b) => a[0].localeCompare(b[0]));
  });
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
        if (tag && !(tag === BUT ? !m?.tags.includes('prototype') : m?.tags.includes(tag))) return false;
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
  const open = (id: string) => (choose ? (look = id) : (app.panel = { kind: 'game', id }));
  function play(g: GameInfo) {
    if (choose) return choose(g.id);
    app.send({ t: 'match.create', game: g.id, settings: {}, bots: g.manifest?.players.fill ?? 0 });
    app.send({ t: 'match.start' });
    app.panel = null;
  }
  const surprise = $derived(list.filter((g) => g.manifest && !g.manifest.lobby));

  /** How long a text goes until its end, so that a long one is not faster than a short one: a line takes a second and a half. */
  function pace(box: HTMLElement) {
    const text = box.firstElementChild as HTMLElement;
    const size = new ResizeObserver(() => {
      const line = box.clientHeight / 3;
      if (line) box.style.setProperty('--long', Math.max(0, (text.scrollHeight / line - 3) * 1.5).toFixed(2) + 's');
    });
    size.observe(text);
    return { destroy: () => size.disconnect() };
  }
</script>

{#if seen}
  <div class="col one">
    <h3>{seen.title}</h3>
    <About g={seen} />
    <div class="row wrap actions">
      <button class="grow" onclick={() => play(seen)}>Choose this one</button>
      <button class="soft" onclick={() => (look = null)}>Other games</button>
    </div>
  </div>
{:else}
  <div class="row wrap filters">
    <select bind:value={sort} aria-label="Order">
      {#each Object.entries(SORT) as [k, v] (k)}<option value={k}>{v}</option>{/each}
    </select>
    <select bind:value={tag} aria-label="Tag">
      <option value="">All tags</option>
      {#each tags as [t, n] (t)}<option value={t}>{t} ({n})</option>{/each}
      {#if tags.some(([t]) => t === 'prototype')}<option value={BUT}>No prototypes</option>{/if}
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
        <button class="look" onclick={() => open(g.id)}>
          {#if g.pictures[0]}<img src={'/api/picture/' + g.id + '/' + g.pictures[0]} alt="" loading="lazy" />{/if}
          {#if m?.tags.includes('prototype')}<span class="chip proto">Prototype</span>{/if}
          <h3>{g.title}</h3>
        </button>
        <div class="small dim about" use:pace><p>{m?.about ?? 'Does not load'}</p></div>
        <Facts {g} />
        {#if g.likes || g.ownerName}<p class="small dim">
            {[g.likes ? '♥ ' + g.likes : '', g.ownerName ? 'by ' + g.ownerName : ''].filter(Boolean).join(' · ')}
          </p>{/if}
        <div class="row">
          {#if m && !m.lobby}<button onclick={() => play(g)}>{choose ? 'Choose' : 'Play'}</button>{/if}
          <button class="soft" onclick={() => open(g.id)}>Details</button>
        </div>
      </article>
    {:else}<p class="dim">No game is like that. Take a filter away.</p>{/each}
  </div>
{/if}

<style>
  .filters {
    margin-bottom: 14px;
  }
  select {
    width: 128px;
  }
  select + select {
    width: 146px;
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
  .look {
    position: relative;
    display: block;
    margin: -13px -15px 0;
    padding: 0 15px;
    text-align: left;
    color: inherit;
    background: none;
    border-radius: 14px 14px 0 0;
    box-shadow: none;
  }
  .look:active:not(:disabled) {
    transform: none;
    box-shadow: none;
  }
  .look:focus-visible {
    outline-offset: -3px;
  }
  .look h3 {
    padding-top: 10px;
  }
  .proto {
    margin-top: 12px;
    color: var(--sun);
  }
  /* In the corner of the picture, so that the name has its line for itself. */
  img + .proto {
    position: absolute;
    top: 10px;
    left: 10px;
    margin: 0;
    background: #1a1430e0;
  }
  .one {
    max-width: 760px;
    margin: auto;
  }
  img {
    display: block;
    width: calc(100% + 30px);
    margin: 0 -15px;
    aspect-ratio: 16 / 9;
    object-fit: cover;
    background: #0003;
  }
  /* Three lines. With the pointer on the card a longer text goes slowly to its end, always at the same speed; a scrollbar would take the wheel from the list. */
  .about {
    height: 3lh;
    margin-bottom: auto;
    overflow: hidden;
  }
  .about p {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    overflow: hidden;
    margin: 0;
    transition: transform 0.3s;
  }
  article:hover .about p,
  article:focus-within .about p {
    display: block;
    transform: translateY(min(0px, 3lh - 100%));
    transition: transform var(--long, 3s) linear 0.7s;
  }
  @media (prefers-reduced-motion: reduce) {
    .about {
      overflow-y: auto;
    }
    article .about p {
      display: block !important;
      transform: none !important;
    }
  }
</style>
