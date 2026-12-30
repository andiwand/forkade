<script lang="ts">
  import type { TalkLine } from '../../../shared/protocol.ts';
  import { NO_FILL, api, app, rank, say, warm } from '../lib/store.svelte.ts';
  import Games from './Games.svelte';
  import Ideas from './Ideas.svelte';
  import Panel from './Panel.svelte';
  import Talk from './Talk.svelte';

  /** about: what a new wish begins with. tag: only the games with it. */
  let { tab = 'make', job, about = '', tag }: { tab?: 'games' | 'make' | 'ideas'; job?: string; about?: string; tag?: string } = $props();
  const now = $derived(app.me?.kid ? 'games' : tab);
  // svelte-ignore state_referenced_locally
  let wish = $state(about);
  let busy = $state(false);
  let log = $state<HTMLElement>();
  /** The work that one watches: the chosen one, one's own, or what goes on right now. */
  // svelte-ignore state_referenced_locally
  let chosen = $state(job);
  // svelte-ignore state_referenced_locally
  let fresh = $state(!!about);
  const newest = $derived(app.jobs.filter((j) => !j.bench).reverse());
  const going = $derived(
    fresh ? null : (newest.find((j) => j.id === chosen) ?? newest.find((j) => j.user === app.me?.id) ?? newest.find((j) => j.state === 'working') ?? null),
  );
  const open = $derived(app.ideas.filter((i) => i.state === 'open').length);
  const mine = $derived(going?.user === app.me?.id);
  const may = $derived(!!app.me && rank(app.me.role) >= rank(app.aiRole));
  /** Speaks to Claude directly. Everybody else, and everybody while it works, leaves an idea. */
  const asks = $derived(may && (!going || (mine && going.state !== 'working')));
  const known = app.games.filter((g) => g.status === 'published' && g.manifest && !g.manifest.lobby && !g.manifest.arcade);
  const some = Math.floor(Math.random() * known.length);
  const [one, two] = [known[some]?.title, known[(some + 7) % known.length]?.title];
  const hints = [
    ...(one && two && one !== two ? ['A mix of ' + one + ' and ' + two, one + ', but with more wind'] : []),
    'Musical chairs on a sinking iceberg',
    'A stealth game where the guard is one of us',
    'Tag, but whoever is caught becomes furniture',
    'Cook pancakes and defend them from seagulls',
  ];

  /** The beginning of a long talk: only its end comes by itself. */
  let whole = $state.raw<{ id: string; log: TalkLine[] }>({ id: '', log: [] });
  const end = $derived(going ? app.talks[going.id] : undefined);
  const lines = $derived(!going || !end ? [] : end.before && whole.id === going.id ? [...whole.log.slice(0, end.before), ...end.lines] : end.lines);
  const missing = $derived(going && end?.before && whole.id !== going.id ? going.id : null);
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
  const show = (t: typeof now) => (app.panel = { kind: 'computer', tab: t, ...(job ? { job } : {}) });

  async function ask() {
    if (busy || wish.trim().length < 3) return;
    busy = true;
    try {
      if (going && going.state !== 'working') await api('ai/' + going.id, { prompt: wish });
      else chosen = (await api<{ id: string }>('ai', { prompt: wish })).id;
      wish = '';
      fresh = false;
    } catch (e) {
      say(e);
    }
    busy = false;
  }
</script>

<Panel
  title={fresh ? 'A new game' : now === 'games' ? 'Games' : now === 'ideas' ? 'Ideas for games' : 'Make a game'}
  large
  onback={fresh ? () => (fresh = false) : undefined}
>
  {#snippet extra()}
    {#if !app.me?.kid}<div class="row">
        <button class:soft={now !== 'games'} onclick={() => show('games')}>Games</button><button class:soft={now !== 'make'} onclick={() => show('make')}>
          Make
        </button><button class:soft={now !== 'ideas'} onclick={() => show('ideas')}>
          Ideas{open ? ' (' + open + ')' : ''}
        </button><button class="soft" onpointerenter={warm} onclick={() => (app.panel = { kind: 'code', id: null })}>Write code</button>
      </div>{/if}
  {/snippet}
  {#if now === 'games'}
    <Games {tag} />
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
    <div class="make" class:full={!!going}>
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
          <p class="say">What shall we play? Say it in a sentence or two. To change a game or to mix a few, just name or describe them: I know them all.</p>
          {#each hints as i (i)}<button class="soft idea" onclick={() => (wish = i)}>{i}</button>{/each}
        {:else}<p class="say">
            Only {app.aiRole}s can ask the computer for a game. You can watch it work here, and suggest things for a game that is in the making or already
            there.
          </p>{/if}
      </div>
      {#if going || newest.length}<div class="col side">
          {#if newest.length}
            <h3>Watch</h3>
            <div class="col watch">
              {#each newest as j (j.id)}<button class:soft={going?.id !== j.id} onclick={() => ((chosen = j.id), (fresh = false))}>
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
          {/if}
        </div>{/if}
      {#if asks}<form
          class="row ask"
          onsubmit={(e) => {
            e.preventDefault();
            void ask();
          }}
        >
          <textarea
            {...NO_FILL}
            rows="2"
            bind:value={wish}
            placeholder={going ? 'What should be different?' : 'A game where …'}
            onkeydown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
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
  /* What the computer says gets longer and longer, so the window has its size from the beginning. */
  .full {
    height: min(620px, calc(100dvh - 200px));
  }
  .make {
    display: grid;
    grid-template: minmax(0, 1fr) / 1fr auto;
    gap: 14px 0;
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
    width: 260px;
    margin-left: 14px;
    overflow: auto;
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
  @media (max-width: 700px) {
    .make {
      grid-template: auto minmax(0, 1fr) / 1fr;
    }
    .side {
      order: -1;
      width: auto;
      max-height: 30vh;
      margin: 0;
    }
  }
</style>
