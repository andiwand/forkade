<script lang="ts">
  import { app, about, STATUS } from '../lib/store.svelte.ts';
  /** choose: for people who are together already, instead of opening the card of a game. */
  let { choose, now }: { choose?: (id: string) => void; now?: string } = $props();
  const SORT = { liked: 'Most liked', played: 'Most played', fresh: 'New first', short: 'Short first', name: 'By name' } as const;
  let sort = $state<keyof typeof SORT>('liked');
  let short = $state(false);
  let teams = $state(false);
  // svelte-ignore state_referenced_locally
  let fits = $state(!!choose);
  const people = $derived(app.match?.members.length ?? Math.max(1, app.online.filter((o) => o.where === 'Lobby').length));
  const list = $derived(
    app.games
      .filter((g) => {
        const m = g.manifest;
        if (choose && (!m || m.lobby || g.id === now)) return false;
        if (fits && (!m || m.lobby || m.players.max < people)) return false;
        return !(short && !(g.secs && g.secs < 200)) && !(teams && !m?.teams.length);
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
  <span class="grow"></span>
  <button class="soft" disabled={!surprise.length} onclick={() => open(surprise[Math.floor(Math.random() * surprise.length)]!.id)}>Surprise us</button>
</div>
<div class="games">
  {#each list as g (g.id)}
    {@const m = g.manifest}
    <article class="card">
      <h3>{g.title}</h3>
      <p class="small dim about">{m?.about ?? 'Does not load'}</p>
      <p class="small dim">
        {[
          m && !m.lobby ? (m.players.min === m.players.max ? m.players.max : m.players.min + '–' + m.players.max) + ' players' : m ? 'Lobby' : '',
          m?.lobby ? '' : about(g.secs),
          m?.teams.length ? m.teams.length + ' teams' : '',
          m?.rating === '12' ? '12+' : '',
          g.likes ? '♥ ' + g.likes : '',
          g.status === 'published' ? '' : STATUS[g.status],
          g.ownerName ? 'by ' + g.ownerName : '',
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <div class="row">
        <button onclick={() => open(g.id)}>{choose ? 'Choose' : m?.lobby ? 'Look' : 'Play'}</button>
        {#if !choose && !app.me?.kid}<button class="soft" onclick={() => (app.panel = { kind: 'code', id: g.id })}>Code</button>{/if}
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
  .about {
    flex: 1;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 4;
    line-clamp: 4;
    overflow: hidden;
  }
</style>
