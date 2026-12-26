<script lang="ts">
  import { REALMS } from '../../../shared/realms.ts';
  import type { GameRecords, Settings as S } from '../../../shared/protocol.ts';
  import { app, rank, say, api, about, STATUS } from '../lib/store.svelte.ts';
  import Panel from './Panel.svelte';
  import Settings from './Settings.svelte';

  let { id }: { id: string } = $props();
  const g = $derived(app.games.find((x) => x.id === id));
  const m = $derived(g?.manifest ?? null);
  let settings = $state.raw<S>({});
  let bots = $state<number | null>(null);
  const fill = $derived(bots ?? m?.players.fill ?? 0);
  const open = $derived(app.matches.filter((x) => x.game === id && x.id !== app.mine));
  const canEdit = $derived(!!g && !!app.me && (app.me.role === 'admin' || g.owner === app.me.id || (app.me.role === 'dev' && g.status !== 'draft')));

  let records = $state.raw<GameRecords | null>(null);
  // svelte-ignore state_referenced_locally
  api<GameRecords>('records/' + id).then(
    (r) => (records = r),
    () => undefined,
  );
  const useAsLobby = () => api('admin/lobby', { id }).then(() => ((app.panel = null), say('This is the lobby now')), say);
  function create(start: boolean) {
    app.send({ t: 'match.create', game: id, settings, bots: m?.lobby ? 0 : fill });
    if (start) app.send({ t: 'match.start' });
    app.panel = start ? null : { kind: 'party' };
  }
  const status = (s: string) => api('games/' + id + '/status', { status: s, version: g?.version }).catch(say);
</script>

<Panel title={g?.title ?? (app.me?.kid ? 'This one is not for you yet' : 'This game is gone')}>
  {#if g && m}
    <div class="col">
      <p>{m.about}</p>
      <div class="row wrap small dim">
        <span class="chip">{REALMS[m.realm].name}</span>
        {#if g.secs}<span class="chip">{about(g.secs)}</span>{/if}
        <span class="chip">{m.lobby ? 'Lobby' : m.players.min + '–' + m.players.max + ' players'}</span>
        <span class="chip">{m.rating === 'everyone' ? 'For everyone' : '12+'}</span>
        {#each m.tags as t, i (i)}<span class="chip">{t}</span>{/each}
        <span class="chip">v{g.version} · {STATUS[g.status]}</span>
        {#if g.ownerName}<span class="chip">by {g.ownerName}</span>{/if}
        {#if g.from.length}<span class="chip">from {g.from.join(' + ')}</span>{/if}
        <span class="chip">{g.plays} plays</span>
      </div>
      {#each open as x (x.id)}
        <div class="card row">
          <span class="grow">{x.members.map((p) => p.name).join(', ')} {x.state === 'playing' ? 'are playing' : 'wait for players'}</span><button
            onclick={() => {
              app.send({ t: 'match.join', id: x.id });
              app.panel = x.state === 'playing' ? null : { kind: 'party' };
            }}
          >
            Join
          </button>
        </div>
      {/each}
      {#if m.lobby}
        <p class="small dim">
          {app.lobby === id ? 'This is the lobby now.' : 'A place to meet. An admin can make it the lobby for everybody.'} Fork it in the code to build your own.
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
      <div class="row wrap">
        {#if m.lobby}<button onclick={() => create(true)}>Look around</button>
          {#if app.me?.role === 'admin' && app.lobby !== id && g.status === 'published'}<button class="soft" onclick={useAsLobby}>Use as the lobby</button>{/if}
        {:else}<button onclick={() => create(true)}>Play now</button>
          <button class="soft" onclick={() => create(false)}>Wait for friends</button>{/if}
        <span class="grow"></span>
        <button class="plain" onclick={() => api('games/' + id + '/like', {}).catch(say)} aria-pressed={g.liked}>{g.liked ? '♥' : '♡'} {g.likes}</button>
        {#if !app.me?.kid}<button class="soft" onclick={() => (app.panel = { kind: 'story', id })}>History</button><button
            class="soft"
            onclick={() => (app.panel = { kind: 'code', id })}
          >
            Code
          </button>{/if}
      </div>
      {#if records?.best.length || records?.wins.length}<div class="card records">
          {#if records.best.length}<div>
              <h3>Best scores</h3>
              {#each records.best as r (r.name)}<p class="row"><span class="grow">{r.name}</span><b>{r.score}</b></p>{/each}
            </div>{/if}
          {#if records.wins.length}<div>
              <h3>Most wins</h3>
              {#each records.wins as r (r.name)}<p class="row">
                  <span class="grow">{r.name}</span><b>{r.wins}</b><span class="small dim">of {r.played}</span>
                </p>{/each}
            </div>{/if}
        </div>{/if}
      {#if m.controls.length}<dl class="keylist">
          {#each m.controls as c, i (i)}<dt><kbd>{c.key}</kbd></dt>
            <dd>{c.label}</dd>{/each}
        </dl>{/if}
      {#if canEdit && app.me}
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
          {#if app.me.role === 'admin' && g.status === 'published' && g.approved >= g.version}<span class="dim grow">Published: everybody sees it.</span><button
              class="soft"
              onclick={() => status('beta')}
            >
              Back to beta
            </button>{/if}
        </div>
      {/if}
    </div>
  {:else if g}
    <p class="error">This version does not load. Look at its code.</p>
    <button class="soft" onclick={() => (app.panel = { kind: 'code', id })}>Code</button>
  {/if}
</Panel>

<style>
  .records {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 22px;
  }
</style>
