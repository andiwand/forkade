<script lang="ts">
  import type { Idea } from '../../../shared/protocol.ts';
  import { api, app, rank, say } from '../lib/store.svelte.ts';
  /** With a job or a game: only its ideas, and a line to add one. */
  let { job = null, game = null }: { job?: string | null; game?: string | null } = $props();
  let text = $state('');
  let busy = $state(false);
  const one = $derived(!!(job || game));
  const list = $derived(
    [...app.ideas]
      .reverse()
      .sort((a, b) => ORDER[a.state] - ORDER[b.state])
      .filter((i) => !one || (job && i.job === job) || (game && i.game === game)),
  );
  const decides = $derived(!!app.me && rank(app.me.role) >= 1);
  const takes = $derived(decides && app.ai && rank(app.me!.role) >= rank(app.aiRole));
  const ORDER = { open: 0, passed: 1, done: 2 };
  const title = (i: Idea) => app.games.find((g) => g.id === i.game)?.title ?? 'a new game';

  async function run(path: string, o: object) {
    if (busy) return;
    busy = true;
    try {
      await api(path, o);
      if (path === 'ideas') text = '';
    } catch (e) {
      say(e);
    }
    busy = false;
  }
</script>

<div class="col">
  {#each list as i (i.id)}
    <div class="idea">
      <p>
        <b>{i.userName}</b>{#if !one}<span class="dim">{' for ' + title(i)}</span>{/if}<br />{i.text}
        {#if i.reply}<br /><span class="reply">{i.takerName} & Claude: {i.reply}</span>
        {:else if i.state === 'passed'}<br /><span class="small dim">{i.takerName}’s Claude has it</span>{/if}
      </p>
      <div class="row">
        {#if i.state === 'done'}{#if i.game}<button class="soft" onclick={() => (app.panel = { kind: 'game', id: i.game! })}>Look</button>{/if}
        {:else if i.state === 'passed'}{#if i.taker === app.me?.id || app.me?.role === 'admin'}<button
              class="soft"
              disabled={busy}
              onclick={() => run('ideas/' + i.id + '/back', {})}
            >
              Take away
            </button>{/if}
        {:else}{#if decides}<button class:soft={takes} disabled={busy} onclick={() => run('ideas/' + i.id + '/pass', {})}>
              For my Claude
            </button>{/if}{#if takes}<button disabled={busy} onclick={() => run('ideas/' + i.id + '/take', {})}>Take it</button>{/if}
          {#if decides || i.user === app.me?.id}<button class="soft" disabled={busy} onclick={() => run('ideas/' + i.id + '/drop', {})}>
              {i.user === app.me?.id ? 'Take back' : 'No'}
            </button>{/if}{/if}
      </div>
    </div>
  {:else}
    {#if !one}<p class="dim">No ideas are waiting. For a change, open a game and choose “History”.</p>{/if}
  {/each}
  <form
    class="row"
    onsubmit={(e) => {
      e.preventDefault();
      void run('ideas', { text, job, game });
    }}
  >
    <input
      data-bwignore
      data-1p-ignore
      data-lpignore="true"
      bind:value={text}
      maxlength="500"
      placeholder={one ? 'What would make it better?' : 'A new game where …'}
      aria-label="Your idea"
    />
    <button class="soft" disabled={busy || text.trim().length < 3}>Suggest</button>
  </form>
</div>

<style>
  .idea {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 12px;
    align-items: center;
    padding: 9px 13px;
    border-radius: 12px;
    background: #0003;
  }
  @media (max-width: 600px) {
    .idea {
      grid-template-columns: 1fr;
    }
  }
  .idea p {
    overflow-wrap: anywhere;
  }
  .reply {
    color: var(--sky);
  }
  .idea b {
    color: var(--sun);
  }
  button {
    white-space: nowrap;
  }
</style>
