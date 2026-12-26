<script lang="ts">
  import { app, about } from '../lib/store.svelte.ts';
  import Games from './Games.svelte';
  import Panel from './Panel.svelte';
  import Settings from './Settings.svelte';
  const p = $derived(app.match);
  const host = $derived(p?.host === app.me?.id);
  const g = $derived(app.games.find((x) => x.id === p?.game));
  let other = $state(false);
  /** Who may say something about a team: the host, and above them an admin. */
  const power = $derived(app.me?.role === 'admin' ? 2 : host ? 1 : 0);
  const team = (id: string, n: number | null) => app.send({ t: 'match.team', id, team: n });
  const rows = $derived([...(p?.results?.rows ?? [])].sort((a, b) => Number(b.won) - Number(a.won) || b.score - a.score));
</script>

{#if p && other && host && p.state !== 'playing'}
  <Panel title="Play something else">
    {#snippet extra()}<button class="soft" onclick={() => (other = false)}>Back</button>{/snippet}
    <Games
      now={p.game}
      choose={(game) => {
        other = false;
        app.send({ t: 'match.game', game });
      }}
    />
  </Panel>
{:else if p}
  <Panel title={p.title}>
    <div class="col">
      {#if p.state === 'results' && p.results}
        {#if p.results.error}<p class="error">The game crashed.</p>
          <pre class="card">{p.results.error}</pre>
        {:else}<p>{p.results.reason}</p>{/if}
        <ol class="card">
          {#each rows as r, i (i)}<li class:won={r.won} class:me={r.pid === app.me?.id}>
              <span>{r.won ? '🏆' : ''}</span><span class="grow">{r.name}{r.bot && !r.name.endsWith('(bot)') ? ' (bot)' : ''}</span><b>{r.score}</b>
            </li>{/each}
        </ol>
      {/if}
      {#if p.teams.length && p.state !== 'playing'}
        <div class="card">
          <h3>Teams</h3>
          {#each p.members as m (m.id)}
            {@const may = (m.id === app.me?.id || power > 0) && power >= m.fixed}
            <div class="row wrap member">
              <span class="grow">{m.name}{m.id === p.host ? ' (host)' : ''}{m.fixed ? ' 🔒' : ''}</span>
              <div class="row pick" role="group" aria-label={'Team of ' + m.name}>
                <button class:soft={m.team !== null} aria-pressed={m.team === null} disabled={!may && m.team !== null} onclick={() => may && team(m.id, null)}>
                  Any
                </button>
                {#each p.teams as t, n (n)}<button
                    class:soft={m.team !== n}
                    aria-pressed={m.team === n}
                    disabled={!may && m.team !== n}
                    style:background={m.team === n ? t.color : null}
                    style:box-shadow={'inset 0 -3px 0 ' + (m.team === n ? '#0004' : t.color)}
                    onclick={() => may && team(m.id, n)}
                  >
                    {t.name}
                  </button>{/each}
              </div>
            </div>
          {/each}
          <p class="small dim">
            {power ? 'You can also set the team of others: 🔒 means only you, or an admin, can change it.' : 'Choose your team, or leave it to chance.'} Bots and
            everybody on “Any” even out the teams.
          </p>
        </div>
      {/if}
      <div class="card">
        <h3>{p.members.length === 1 ? 'You are alone so far' : 'Here'}</h3>
        <p>{p.members.map((m) => m.name + (m.id === p.host ? ' (host)' : '')).join(', ')}</p>
        {#if g?.secs}<p class="small dim">One match takes {about(g.secs)}</p>{/if}
      </div>
      {#if g?.manifest}<details class="card" open={p.state === 'gathering'}>
          <summary>Settings</summary><Settings
            manifest={g.manifest}
            settings={p.settings}
            bots={p.bots}
            disabled={!host}
            onset={(settings, bots) => app.send({ t: 'match.set', settings, bots })}
          />
        </details>{/if}
      <div class="row">
        {#if host}<button onclick={() => app.send({ t: 'match.start' })}>{p.state === 'results' ? 'Again!' : 'Start'}</button>{:else}<span class="dim">
            Waiting for the host
          </span>{/if}
        {#if host && p.state !== 'playing'}<button class="soft" onclick={() => (other = true)}>Play something else</button>{/if}
        <button class="soft" onclick={() => (app.panel = null)}>Walk around</button>
        <span class="grow"></span>
        <button class="plain" onclick={() => app.send({ t: 'match.leave' })}>Leave</button>
      </div>
    </div>
  </Panel>
{:else}
  <Panel title="One moment"><p>Joining …</p></Panel>
{/if}

<style>
  .member {
    margin: 7px 0;
  }
  .pick {
    gap: 5px;
  }
  .pick button {
    padding: 5px 11px;
    font-size: 14px;
  }
  ol {
    list-style: none;
    margin: 0;
    display: grid;
    gap: 4px;
  }
  li {
    display: flex;
    gap: 8px;
  }
  li > :first-child {
    width: 22px;
  }
  .won {
    color: var(--sun);
  }
  .me {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  summary {
    cursor: pointer;
    margin-bottom: 6px;
  }
</style>
