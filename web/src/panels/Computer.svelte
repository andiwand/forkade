<script lang="ts">
  import { api, app, rank, say, about, STATUS } from '../lib/store.svelte.ts';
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

  $effect(() => {
    void going?.log.length;
    log?.scrollTo(0, log.scrollHeight);
  });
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

<Panel title="The Computer" wide>
  {#snippet extra()}
    {#if !app.me?.kid}<div class="row">
        <button class:soft={now !== 'make'} onclick={() => (now = 'make')}>Make</button><button class:soft={now !== 'games'} onclick={() => (now = 'games')}>
          All games
        </button><button class:soft={now !== 'ideas'} onclick={() => (now = 'ideas')}>
          Ideas{app.ideas.length ? ' (' + app.ideas.length + ')' : ''}
        </button><button class="soft" onclick={() => (app.panel = { kind: 'code', id: null })}>Write code</button>
      </div>{/if}
  {/snippet}
  {#if now === 'games'}
    <div class="games">
      {#each app.games as g (g.id)}
        <article class="card">
          <h3>{g.title}</h3>
          <p class="small dim">{g.manifest?.about ?? 'Does not load'}</p>
          <p class="small dim">
            {g.secs ? about(g.secs) + ' · ' : ''}v{g.version} · {STATUS[g.status]}{g.ownerName ? ' · ' + g.ownerName : ''}{g.manifest?.rating === '12'
              ? ' · 12+'
              : ''}
          </p>
          <div class="row">
            <button onclick={() => (app.panel = { kind: 'game', id: g.id })}>{g.manifest?.lobby ? 'Look' : 'Play'}</button>{#if !app.me?.kid}<button
                class="soft"
                onclick={() => (app.panel = { kind: 'code', id: g.id })}
              >
                Code
              </button>{/if}
          </div>
        </article>
      {/each}
    </div>
  {:else if now === 'ideas'}<Ideas />
  {:else if !app.ai}
    <div class="card col">
      <h3>The computer is off</h3>
      <p>The server has no Claude key. An admin sets <code>ANTHROPIC_API_KEY</code> and restarts it. You can still write games yourself.</p>
      <div><button onclick={() => (app.panel = { kind: 'code', id: null })}>Write code</button></div>
    </div>
  {:else}
    <div class="make">
      <div class="log card" bind:this={log} aria-live="polite">
        {#if going}<Talk log={going.log} working={going.state === 'working'} />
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
  .games {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
    gap: 14px;
  }
  article {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  article .row {
    margin-top: auto;
    padding-top: 6px;
  }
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
