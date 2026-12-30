<script lang="ts">
  import { REALMS } from '../../../shared/realms.ts';
  import type { GameRecords, Settings as S } from '../../../shared/protocol.ts';
  import { scoreText } from '../lib/score.ts';
  import { app, rank, say, api, edits, warm } from '../lib/store.svelte.ts';
  import About from './About.svelte';
  import Panel from './Panel.svelte';
  import Settings from './Settings.svelte';

  let { id }: { id: string } = $props();
  const g = $derived(app.games.find((x) => x.id === id));
  const m = $derived(g?.manifest ?? null);
  let settings = $state.raw<S>({});
  let bots = $state<number | null>(null);
  const fill = $derived(bots ?? m?.players.fill ?? 0);
  const open = $derived(app.matches.filter((x) => x.game === id && x.id !== app.mine));

  let records = $state.raw<GameRecords | null>(null);
  // svelte-ignore state_referenced_locally
  api<GameRecords>('records/' + id).then(
    (r) => (records = r),
    () => undefined,
  );
  const useAsLobby = () =>
    api('admin/lobby', { id: app.here.id, game: id }).then(() => ((app.panel = null), say('This is the lobby “' + app.here.name + '” now')), say);
  function create(start: boolean) {
    app.send({ t: 'match.create', game: id, settings, bots: m?.lobby ? 0 : fill });
    if (start) app.send({ t: 'match.start' });
    app.panel = start ? null : { kind: 'party' };
  }
  const status = (s: string) => api('games/' + id + '/status', { status: s, version: g?.version, pictures: g?.pictures }).catch(say);
</script>

<Panel title={g?.title ?? (app.me?.kid ? 'This one is not for you yet' : 'This game is gone')} mid>
  {#if g && m}
    <div class="halves">
      <div class="col"><About {g} /></div>
      <div class="col">
        <div class="row wrap small dim">
          {#each m.tags as t, i (i)}<button
              class="chip"
              title={'All games with “' + t + '”'}
              onclick={() => (app.panel = { kind: 'computer', tab: 'games', tag: t })}
            >
              {t}
            </button>{/each}
          <span class="chip">{REALMS[m.realm].name}</span>
          <span class="chip">v{g.version}</span>
          {#if g.ownerName}<span class="chip">by {g.ownerName}</span>{/if}
          {#if g.from.length}<span class="chip">from {g.from.join(' + ')}</span>{/if}
          <span class="chip">{g.plays} plays</span>
        </div>
        <div class="row wrap more">
          <button class="soft" onclick={() => api('games/' + id + '/like', {}).catch(say)} aria-pressed={g.liked}>{g.liked ? '♥' : '♡'} {g.likes}</button>
          {#if !app.me?.kid}<button class="soft" onclick={() => (app.panel = { kind: 'story', id })}>History</button>
            <button class="soft" onpointerenter={warm} onclick={() => (app.panel = { kind: 'code', id })}>Code</button>
            {#if app.ai && app.me && rank(app.me.role) >= rank(app.aiRole)}<button
                class="soft"
                onclick={() => (app.panel = { kind: 'computer', wish: (g.manifest?.name ?? id) + ': ' })}
              >
                Ask for a change
              </button>{/if}{/if}
        </div>
        {#each open as x (x.id)}
          <div class="card row">
            <span class="grow">{x.members.map((p) => p.name).join(', ')} {x.state === 'playing' ? 'are playing' : 'propose this'}</span><button
              onclick={() => (app.panel = { kind: 'party', id: x.id })}
            >
              Look
            </button>
          </div>
        {/each}
        {#if m.lobby}
          <p class="small dim">
            {app.here.game === id ? 'You are in it now.' : 'A place to meet. An admin can make it the world of a lobby.'} Fork it in the code to build your own.
          </p>
        {:else}<div class="card">
            <Settings
              manifest={m}
              {settings}
              bots={fill}
              onset={(s, b) => {
                settings = s;
                bots = b;
              }}
            />
          </div>{/if}
        {#if records?.best.length || records?.wins.length}<div class="card records">
            {#if records.best.length}<div>
                <h3>Best scores</h3>
                {#each records.best as r (r.name)}<p class="row"><span class="grow">{r.name}</span><b>{scoreText(r.score, m.scores)}</b></p>{/each}
              </div>{/if}
            {#if records.wins.length}<div>
                <h3>Most wins</h3>
                {#each records.wins as r (r.name)}<p class="row">
                    <span class="grow">{r.name}</span><b>{r.wins}</b><span class="small dim">of {r.played}</span>
                  </p>{/each}
              </div>{/if}
          </div>{/if}
        {#if edits(g) && app.me}
          <div class="row wrap small">
            {#if g.status === 'draft'}<span class="dim grow">Only you and the devs see a draft.</span><button class="soft" onclick={() => status('review')}>
                Ask for a review
              </button>{/if}
            {#if rank(app.me.role) >= 1 && g.status !== 'beta' && g.status !== 'published'}<button class="soft" onclick={() => status('beta')}>
                Make it a beta
              </button>{/if}
            {#if app.me.role === 'admin' && g.status !== 'published'}<button class="soft" onclick={() => status('published')}>Publish</button>{/if}
            {#if app.me.role === 'admin' && g.status === 'published' && g.approved < g.version}<span class="dim grow">
                {m.lobby ? 'The lobby is' : 'Children still get'} v{g.approved}.
              </span><button class="soft" onclick={() => status('published')}>Publish v{g.version}</button>{/if}
            {#if app.me.role === 'admin' && g.status === 'published' && g.approved >= g.version}<span class="dim grow">
                Published: everybody sees it.
              </span><button class="soft" onclick={() => status('beta')}> Back to beta </button>{/if}
          </div>
        {/if}
      </div>
    </div>
    <div class="row wrap actions">
      {#if m.lobby}<button onclick={() => create(true)}>Look around</button>
        {#if app.me?.role === 'admin' && app.here.game !== id && g.status === 'published'}<button class="soft" onclick={useAsLobby}>
            Use for this lobby
          </button>{/if}
      {:else}<button onclick={() => create(true)}>Play now</button>
        <button class="soft" onclick={() => create(false)}>Propose it to everybody</button>{/if}
    </div>
  {:else if g}
    <p class="error">This version does not load. Look at its code.</p>
    <button class="soft" onpointerenter={warm} onclick={() => (app.panel = { kind: 'code', id })}>Code</button>
  {/if}
</Panel>

<style>
  /* These don't start anything, so they are smaller, and what starts the game has the whole row below. */
  .more button {
    white-space: nowrap;
    font-size: 14px;
    padding: 5px 12px;
  }
  .actions button {
    flex: 1 1 auto;
  }
  .records {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 22px;
  }
</style>
