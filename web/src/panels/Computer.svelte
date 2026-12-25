<script lang="ts">
  import { api, app, say, STATUS } from '../lib/store.svelte.ts';
  import Panel from './Panel.svelte';

  let { tab = 'make' }: { tab?: 'games' | 'make' } = $props();
  // svelte-ignore state_referenced_locally
  let now = $state(app.me?.kid ? 'games' : tab);
  let wish = $state('');
  let picked = $state<string[]>([]);
  let change = $state(false);
  let busy = $state(false);
  let log = $state<HTMLElement>();
  const job = $derived([...app.jobs].reverse().find((j) => j.user === app.me?.id) ?? null);
  const others = $derived(app.jobs.filter((j) => j.user !== app.me?.id && j.state === 'working'));
  let fresh = $state(false);
  const going = $derived(job && !fresh ? job : null);
  const ideas = [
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
      else await api('ai', { prompt: wish, games: picked, change: change && picked.length === 1 });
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
        </button><button class="soft" onclick={() => (app.panel = { kind: 'code', id: null })}>Write code</button>
      </div>{/if}
  {/snippet}
  {#if now === 'games'}
    <div class="games">
      {#each app.games as g (g.id)}
        <article class="card">
          <h3>{g.title}</h3>
          <p class="small dim">{g.manifest?.about ?? 'Does not load'}</p>
          <p class="small dim">v{g.version} · {STATUS[g.status]}{g.ownerName ? ' · ' + g.ownerName : ''}{g.manifest?.rating === '12' ? ' · 12+' : ''}</p>
          <div class="row">
            <button onclick={() => (app.panel = { kind: 'game', id: g.id })}>Play</button>{#if !app.me?.kid}<button
                class="soft"
                onclick={() => (app.panel = { kind: 'code', id: g.id })}
              >
                Code
              </button>{/if}
          </div>
        </article>
      {/each}
    </div>
  {:else if !app.ai}
    <div class="card col">
      <h3>The computer is off</h3>
      <p>The server has no Claude key. An admin sets <code>ANTHROPIC_API_KEY</code> and restarts it. You can still write games yourself.</p>
      <div><button onclick={() => (app.panel = { kind: 'code', id: null })}>Write code</button></div>
    </div>
  {:else}
    <div class="make">
      <div class="log card" bind:this={log} aria-live="polite">
        {#if going}
          {#each going.log as l, i (i)}<p class={l.kind}>{l.text}</p>{/each}
          {#if going.state === 'working'}<p class="do pulse">…</p>{/if}
        {:else}
          <p class="say">What shall we play? Say it in a sentence or two. Pick up to three games to change or to mix.</p>
          {#each ideas as i (i)}<button class="soft idea" onclick={() => (wish = i)}>{i}</button>{/each}
        {/if}
      </div>
      <div class="col side">
        {#if going}
          <p class="small dim">{going.costUsd.toFixed(2)} $ so far</p>
          {#if going.state === 'working'}<button class="soft" onclick={() => api('ai/' + going.id + '/stop', {}).catch(say)}>Stop</button>
          {:else}
            {#if going.game}<button onclick={() => (app.panel = { kind: 'game', id: going.game! })}>Play it</button><button
                class="soft"
                onclick={() => (app.panel = { kind: 'code', id: going.game })}
              >
                Look at the code
              </button>{/if}
            <button class="soft" onclick={() => (fresh = true)}>Something else</button>
          {/if}
        {:else}
          <h3>{picked.length > 1 ? 'Mix these' : 'Start from'}</h3>
          <div class="picks">
            {#each app.games as g (g.id)}<label class="row">
                <input type="checkbox" checked={picked.includes(g.id)} onchange={() => pick(g.id)} />{g.title}
              </label>{/each}
          </div>
          {#if picked.length === 1}<label class="row small"><input type="checkbox" bind:checked={change} />Change this game itself, if I may</label>{/if}
        {/if}
        {#each others as o (o.id)}<p class="small dim">Also at work for {o.userName}: {o.prompt.slice(0, 60)}</p>{/each}
      </div>
      <form
        class="row ask"
        onsubmit={(e) => {
          e.preventDefault();
          void ask();
        }}
      >
        <textarea
          rows="2"
          bind:value={wish}
          placeholder={going ? 'What should be different?' : 'A game where …'}
          onkeydown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void ask();
            }
          }}></textarea>
        <button disabled={busy || wish.trim().length < 3 || going?.state === 'working'}>Go</button>
      </form>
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
    grid-template: 1fr auto / 1fr 260px;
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
  .log p {
    white-space: pre-wrap;
  }
  .you {
    align-self: flex-end;
    background: var(--line);
    padding: 7px 12px;
    border-radius: 12px 12px 3px;
    max-width: 80%;
  }
  .say {
    color: var(--sky);
    max-width: 80ch;
  }
  .do {
    font:
      500 13px/1.5 ui-monospace,
      Menlo,
      monospace;
    color: var(--dim);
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
  .pulse {
    animation: p 1s infinite alternate;
  }
  @keyframes p {
    from {
      opacity: 0.2;
    }
  }
</style>
