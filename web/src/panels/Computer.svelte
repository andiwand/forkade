<script lang="ts">
  import type { TalkLine } from '../../../shared/protocol.ts';
  import { api, app, rank, say, about, STATUS } from '../lib/store.svelte.ts';
  import Games from './Games.svelte';
  import Ideas from './Ideas.svelte';
  import Panel from './Panel.svelte';
  import Talk from './Talk.svelte';

  let { tab = 'make', job }: { tab?: 'games' | 'make' | 'ideas'; job?: string } = $props();
  // svelte-ignore state_referenced_locally
  let now = $state(app.me?.kid ? 'games' : tab);
  let wish = $state('');
  let picked = $state<string[]>([]);
  let change = $state(false);
  let busy = $state(false);
  let log = $state<HTMLElement>();
  /** The work that one watches: the chosen one, one's own, or what goes on right now. */
  // svelte-ignore state_referenced_locally
  let chosen = $state(job);
  let fresh = $state(false);
  const newest = $derived([...app.jobs].reverse());
  const going = $derived(
    fresh ? null : (newest.find((j) => j.id === chosen) ?? newest.find((j) => j.user === app.me?.id) ?? newest.find((j) => j.state === 'working') ?? null),
  );
  const open = $derived(app.ideas.filter((i) => i.state === 'open').length);
  const mine = $derived(going?.user === app.me?.id);
  const may = $derived(!!app.me && rank(app.me.role) >= rank(app.aiRole));
  /** Speaks to Claude directly. Everybody else, and everybody while it works, leaves an idea. */
  const asks = $derived(may && (!going || (mine && going.state !== 'working')));
  const hints = [
    'Musical chairs on a sinking iceberg',
    'A stealth game where the guard is one of us',
    'Tag, but whoever is caught becomes furniture',
    'Cook pancakes and defend them from seagulls',
  ];

  /** The beginning of a long talk: only its end comes by itself. */
  let whole = $state.raw<{ id: string; log: TalkLine[] }>({ id: '', log: [] });
  const lines = $derived(
    !going ? [] : whole.id === going.id && whole.log.length >= going.before ? [...whole.log.slice(0, going.before), ...going.log] : going.log,
  );
  const missing = $derived(going && lines.length < going.before + going.log.length ? going.id : null);
  $effect(() => {
    const id = missing;
    if (id) api<{ log: TalkLine[] }>('ai/' + id).then((r) => (whole = { id, log: r.log }), say);
  });
  /** It follows the talk, unless one has scrolled up to read. */
  let follow = true;
  $effect(() => {
    void going?.id;
    follow = true;
  });
  $effect(() => {
    void lines;
    if (follow) log?.scrollTo(0, log.scrollHeight);
  });
  /** The tab stays when one comes back from a game or the editor. */
  const show = (t: typeof now) => {
    now = t;
    app.panel = { kind: 'computer', tab: t };
  };
  const pick = (id: string) => (picked = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked.slice(-2), id]);

  async function ask() {
    busy = true;
    try {
      if (going && going.state !== 'working') await api('ai/' + going.id, { prompt: wish });
      else chosen = (await api<{ id: string }>('ai', { prompt: wish, games: picked, change: change && picked.length === 1 })).id;
      wish = '';
      fresh = false;
    } catch (e) {
      say(e);
    }
    busy = false;
  }
</script>

<Panel title={fresh ? 'A new game' : 'The Computer'} wide onback={fresh ? () => (fresh = false) : undefined}>
  {#snippet extra()}
    {#if !app.me?.kid}<div class="row">
        <button class:soft={now !== 'make'} onclick={() => show('make')}>Make</button><button class:soft={now !== 'games'} onclick={() => show('games')}>
          All games
        </button><button class:soft={now !== 'ideas'} onclick={() => show('ideas')}>
          Ideas{open ? ' (' + open + ')' : ''}
        </button><button class="soft" onclick={() => (app.panel = { kind: 'code', id: null })}>Write code</button>
      </div>{/if}
  {/snippet}
  {#if now === 'games'}
    <Games />
  {:else if now === 'ideas'}<Ideas />
  {:else if !app.ai}
    <div class="card col">
      <h3>The computer is off</h3>
      <p>
        It has no Claude key yet. {app.me?.role === 'admin' ? 'You can' : 'An admin can'} set one in the admin panel. You can still write games yourself, connect
        your own Claude in the settings, or leave a wish for the devs.
      </p>
      <div class="row">
        {#if app.me?.role === 'admin'}<button onclick={() => (app.panel = { kind: 'admin' })}>Admin panel</button>{/if}<button
          class:soft={app.me?.role === 'admin'}
          onclick={() => (app.panel = { kind: 'code', id: null })}
        >
          Write code
        </button><button class="soft" onclick={() => (app.panel = { kind: 'options' })}>Settings</button>
      </div>
      <Ideas />
    </div>
  {:else}
    <div class="make">
      <div
        class="log card"
        bind:this={log}
        aria-live="polite"
        onscroll={(e) => {
          const l = e.currentTarget;
          follow = l.scrollHeight - l.scrollTop - l.clientHeight < 40;
        }}
      >
        {#if going}<Talk log={lines} working={going.state === 'working'} />
        {:else if may}
          <p class="say">What shall we play? Say it in a sentence or two. Pick up to three games to change or to mix.</p>
          {#each hints as i (i)}<button class="soft idea" onclick={() => (wish = i)}>{i}</button>{/each}
        {:else}<p class="say">
            Only {app.aiRole}s can ask the computer for a game. You can watch it work here, and suggest things for a game that is in the making or already
            there.
          </p>{/if}
      </div>
      <div class="col side">
        {#if app.jobs.length}
          <h3>Watch</h3>
          <div class="col watch">
            {#each [...app.jobs].reverse() as j (j.id)}<button class:soft={going?.id !== j.id} onclick={() => ((chosen = j.id), (fresh = false))}>
                <span>{j.state === 'working' ? '● ' : ''}{j.userName}: {j.prompt}</span>
              </button>{/each}
          </div>
        {/if}
        {#if going}
          <p class="small dim">${going.costUsd.toFixed(2)} so far</p>
          {#if going.state === 'working'}
            {#if mine || app.me?.role === 'admin'}<button class="soft" onclick={() => api('ai/' + going.id + '/stop', {}).catch(say)}>Stop</button>{/if}
          {:else}
            {#if going.game}<button onclick={() => (app.panel = { kind: 'game', id: going.game! })}>Play it</button><button
                class="soft"
                onclick={() => (app.panel = { kind: 'story', id: going.game! })}
              >
                History
              </button>{/if}
          {/if}
          {#if may}<button class="soft" onclick={() => (fresh = true)}>Make something else</button>{/if}
        {:else if may}
          <h3>{picked.length > 1 ? 'Mix these' : 'Start from'}</h3>
          <div class="picks">
            {#each app.games as g (g.id)}<label class="row">
                <input type="checkbox" checked={picked.includes(g.id)} onchange={() => pick(g.id)} />{g.title}
              </label>{/each}
          </div>
          {#if picked.length === 1}<label class="row small"><input type="checkbox" bind:checked={change} />Change this game itself, if I may</label>{/if}
        {/if}
      </div>
      {#if asks}<form
          class="row ask"
          onsubmit={(e) => {
            e.preventDefault();
            void ask();
          }}
        >
          <textarea
            data-bwignore
            data-1p-ignore
            data-lpignore="true"
            rows="2"
            bind:value={wish}
            placeholder={going ? 'What should be different?' : 'A game where …'}
            onkeydown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void ask();
              }
            }}></textarea>
          <button disabled={busy || wish.trim().length < 3}>Go</button>
        </form>{/if}
      {#if going && (!asks || app.ideas.some((i) => i.job === going.id))}<div class="ask"><Ideas job={going.id} /></div>{/if}
    </div>
  {/if}
</Panel>

<style>
  .make {
    height: 100%;
    display: grid;
    grid-template: minmax(0, 1fr) / 1fr 260px;
    gap: 14px;
  }
  .log {
    overflow: auto;
    background: #120e22;
    display: flex;
    flex-direction: column;
    gap: 8px;
    align-items: flex-start;
  }
  .say {
    color: var(--sky);
    max-width: 80ch;
  }
  .side {
    overflow: auto;
  }
  .picks {
    display: grid;
    gap: 4px;
  }
  .ask {
    grid-column: 1 / -1;
    align-items: stretch;
  }
  .idea {
    font-size: 13px;
  }
  .watch {
    gap: 6px;
  }
  .watch button {
    flex: none;
    text-align: left;
    font-size: 13px;
  }
  .watch span {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
</style>
