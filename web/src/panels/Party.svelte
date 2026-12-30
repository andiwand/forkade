<script lang="ts">
  import { deviceOf } from '../../../shared/devices.ts';
  import { harder } from '../lib/device.svelte.ts';
  import { scoreText } from '../lib/score.ts';
  import { app } from '../lib/store.svelte.ts';
  import About from './About.svelte';
  import Answers from './Answers.svelte';
  import Devices from './Devices.svelte';
  import Games from './Games.svelte';
  import Panel from './Panel.svelte';
  import Settings from './Settings.svelte';
  import Standing from './Standing.svelte';
  /** id: what somebody else proposes, to look at before one joins. */
  let { id }: { id?: string } = $props();
  let look = $state<string | null>(null);
  const p = $derived(id ? (app.matches.find((m) => m.id === id) ?? null) : app.match);
  const inside = $derived(!!p && p.id === app.mine);
  const hostName = $derived(p?.members.find((m) => m.id === p.host)?.name ?? '');
  const awkward = $derived(p?.members.filter((m) => harder(g?.manifest?.devices, [deviceOf(m.plays)]).length) ?? []);
  const host = $derived(p?.host === app.me?.id);
  const g = $derived(app.games.find((x) => x.id === p?.game));
  let other = $state(false);
  /** Who may say something about a team: the host, and above them an admin. */
  const power = $derived(app.me?.role === 'admin' ? 2 : host ? 1 : 0);
  const team = (id: string, n: number | null) => app.send({ t: 'match.team', id, team: n });
  /** What one can vote for: the same again, and some others. In a night no game comes twice. */
  const choices = $derived(!p?.next.length ? [] : p.state === 'results' && !p.night ? [{ game: p.game, title: 'Again' }, ...p.next] : p.next);
  const votes = (game: string) => Object.entries(p?.votes ?? {}).flatMap(([id, g]) => (g === game ? (p!.members.find((m) => m.id === id)?.name ?? []) : []));
  const most = $derived(Math.max(0, ...choices.map((c) => votes(c.game).length)));
  const ahead = $derived(choices.filter((c) => most && votes(c.game).length === most));
  const over = $derived(!!p?.night && p.night.played >= p.night.of);
  /** The seconds go on between two messages. */
  let wait = $state<number | null>(null);
  $effect(() => {
    const secs = p?.night?.wait ?? null;
    const from = Date.now();
    const tell = () => (wait = secs === null ? null : Math.max(0, secs - Math.round((Date.now() - from) / 1000)));
    tell();
    const t = setInterval(tell, 500);
    return () => clearInterval(t);
  });
  /** What the game is about stands beside who plays it. */
  const about = $derived(!!g && !!p && p.state !== 'results' && !(p.night && inside));
  const start = $derived(
    p?.night && !p.night.played
      ? 'Start the night'
      : p?.state !== 'results'
        ? 'Start'
        : ahead.length === 1
          ? ahead[0]!.title === 'Again'
            ? 'Again!'
            : 'Play ' + ahead[0]!.title
          : ahead.length
            ? 'Play one of them'
            : p.night && !over
              ? 'Next game'
              : 'Again!',
  );
  const rows = $derived([...(p?.results?.rows ?? [])].sort((a, b) => Number(b.won) - Number(a.won) || b.score - a.score));
</script>

{#if p && other && host && p.state !== 'playing'}
  <Panel title="Play something else" large onback={() => (look ? (look = null) : (other = false))}>
    <Games
      now={p.game}
      bind:look
      choose={(game) => {
        other = false;
        look = null;
        app.send({ t: 'match.game', game });
      }}
    />
  </Panel>
{:else if p}
  <Panel
    title={p.night && (over || p.state === 'gathering')
      ? over
        ? 'The game night is over'
        : inside
          ? 'Game night'
          : hostName + ' starts a game night'
      : inside || p.state !== 'gathering'
        ? p.title
        : hostName + ' proposes ' + p.title}
    mid={about}
  >
    <div class:halves={about}>
      {#if about && g}<div class="col"><About {g} /></div>{/if}
      <div class="col">
        {#if p.night && p.night.rows.length && p.state !== 'playing'}
          <Standing night={p.night} me={app.me?.id} />
        {/if}
        {#if p.state === 'results' && p.results}
          {#if p.results.error}<p class="error">The game crashed.</p>
            <pre class="card">{p.results.error}</pre>
          {:else}<p>{p.results.reason}</p>{/if}
          <ol class="card">
            {#each rows as r, i (i)}<li class:won={r.won} class:me={r.pid === app.me?.id}>
                <span>{r.won ? '🏆' : ''}</span><span class="grow">{r.name}{r.bot && !r.name.endsWith('(bot)') ? ' (bot)' : ''}</span><b>
                  {scoreText(r.score, p.results.scores)}
                </b>
              </li>{/each}
          </ol>
        {/if}
        {#if inside && choices.length}
          <div class="card">
            <h3>What do we play {p.state === 'results' ? 'next' : 'first'}?</h3>
            <div class="choices">
              {#each choices as c (c.game)}
                {@const who = votes(c.game)}
                <button
                  class:soft={p.votes[app.me?.id ?? ''] !== c.game}
                  aria-pressed={p.votes[app.me?.id ?? ''] === c.game}
                  onclick={() => app.send({ t: 'match.vote', game: c.game })}
                >
                  <b>{c.title}</b>
                  <span class="small">{who.length ? who.join(', ') : 'No votes yet'}</span>
                </button>
              {/each}
            </div>
            {#if wait !== null}<p class="small dim">It goes on in {wait} s, or as soon as everybody has chosen.</p>{/if}
          </div>
        {/if}
        {#if inside && p.night?.teams === 'new' && !over && p.state !== 'playing'}<p class="card small dim">
            New teams come out of the hat before each game.
          </p>{/if}
        {#if inside && p.teams.length && p.night?.teams !== 'new' && !over && p.state !== 'playing'}
          <div class="card">
            <h3>{p.night?.teams === 'same' ? 'Teams for the whole night' : 'Teams'}</h3>
            {#each p.members as m (m.id)}
              {@const may = (m.id === app.me?.id || power > 0) && power >= m.fixed}
              <div class="row wrap member">
                <span class="grow">{m.name}{m.id === p.host ? ' (host)' : ''}{m.fixed ? ' 🔒' : ''}</span>
                <div class="row pick" role="group" aria-label={'Team of ' + m.name}>
                  <button
                    class:soft={m.team !== null}
                    aria-pressed={m.team === null}
                    disabled={!may && m.team !== null}
                    onclick={() => may && team(m.id, null)}
                  >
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
            {#if wait !== null && p.state === 'gathering'}<p class="small dim">It starts in {wait} s.</p>{/if}
            <p class="small dim">
              {power ? 'You can also set the team of others: 🔒 means only you, or an admin, can change it.' : 'Choose your team, or leave it to chance.'} Bots and
              everybody on “Any” even out the teams.
            </p>
          </div>
        {/if}
        <div class="card">
          <h3>{p.state === 'playing' ? 'Playing' : inside && p.members.length === 1 ? 'You are alone so far. Everybody can see it and join.' : 'Who plays'}</h3>
          <p class="row wrap people">
            {#each p.members as m (m.id)}<span>{m.name}{m.id === p.host ? ' (host)' : ''} <Devices plays={m.plays} /></span>{/each}
          </p>
          {#if p.state === 'gathering'}<Answers m={p} yes={false} />{/if}
          {#if awkward.length}<p class="small dim">It takes more practice on the device of {awkward.map((m) => m.name).join(', ')}.</p>{/if}
        </div>
        {#if g?.manifest && !p.night}<details class="card" open={p.state === 'gathering'}>
            <summary>Settings</summary><Settings
              manifest={g.manifest}
              settings={p.settings}
              bots={p.bots}
              disabled={!host || !inside}
              onset={(settings, bots) => app.send({ t: 'match.set', settings, bots })}
            />
          </details>{/if}
      </div>
    </div>
    {#if !inside}<div class="row wrap actions">
        <button onclick={() => app.send({ t: 'match.join', id: p.id })}>{p.state === 'playing' ? 'Join the match' : 'I’m in'}</button>
        {#if p.state === 'playing'}<button
            class="soft"
            onclick={() => {
              app.send({ t: 'see', id: p.id });
              app.panel = null;
            }}
          >
            Watch
          </button>{/if}
        {#if app.match}<span class="small dim">You leave {app.match.title} then.</span>{/if}
        <span class="grow"></span>
        {#if p.state === 'gathering' && !p.against.some((m) => m.id === app.me?.id)}<button
            class="soft"
            onclick={() => {
              app.send({ t: 'match.no', id: p.id, game: p.game });
              app.panel = null;
            }}
          >
            Not this one
          </button>{:else}<button class="soft" onclick={() => (app.panel = null)}>Close</button>{/if}
      </div>{:else}<div class="row wrap actions">
        {#if host}<button onclick={() => app.send({ t: 'match.start' })}>{start}</button>{:else}<span class="dim">
            {wait !== null ? 'It goes on by itself' : 'Waiting for the host'}
          </span>{/if}
        {#if host && p.state !== 'playing'}<button class="soft" onclick={() => (other = true)}>Play something else</button>{/if}
        <button class="soft" onclick={() => (app.panel = null)}>Walk around</button>
        <span class="grow"></span>
        <button
          class="plain"
          onclick={() => {
            // Who leaves before it starts has answered, and is not asked the same again.
            app.send(p.state === 'gathering' ? { t: 'match.no', id: p.id } : { t: 'match.leave' });
            app.panel = null;
          }}
        >
          Leave
        </button>
      </div>{/if}
  </Panel>
{:else}
  <Panel title={id ? 'Too late' : 'One moment'}><p>{id ? 'This one is over.' : 'Joining …'}</p></Panel>
{/if}

<style>
  .people {
    gap: 6px 18px;
  }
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
  .choices {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 10px;
    margin: 8px 0;
  }
  .choices button {
    display: grid;
    gap: 3px;
    align-content: start;
    text-align: left;
    overflow-wrap: anywhere;
  }
  .choices span {
    font-weight: 500;
  }
  ol {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: 4px;
  }
  ol.card {
    padding: 13px 15px;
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
