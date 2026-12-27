<script lang="ts">
  import type { NightTeams } from '../../../shared/protocol.ts';
  import { app } from '../lib/store.svelte.ts';
  import Panel from './Panel.svelte';
  /** The planning table: how many games, and with whom. */
  const p = $derived(app.match);
  // What the night is now, until one chooses something else.
  let of = $derived(p?.night?.of ?? 4);
  let teams = $derived<NightTeams>(p?.night?.teams ?? 'own');
  const TEAMS: [NightTeams, string, string][] = [
    ['own', 'As each game has it', 'Everybody collects points for themselves.'],
    ['new', 'New teams each game', 'In teams wherever that is possible. Everybody collects points for themselves.'],
    ['same', 'Same teams all night', 'Red against blue. You make the teams next, and there are only games with two teams.'],
  ];
  const over = $derived(!!p?.night && p.night.played >= p.night.of);
  const mine = $derived(!!p?.night && !over);
  const others = $derived(app.matches.filter((m) => m.night && m.id !== app.mine && m.night.played < m.night.of));
  const host = $derived(!p || p.host === app.me?.id);
  const name = (m: { host: string; members: { id: string; name: string }[] }) => m.members.find((x) => x.id === m.host)?.name ?? '';
  /** What a game takes, and a minute to vote and to come together. */
  const each = $derived.by(() => {
    const all = app.games.flatMap((g) => (g.secs && g.status === 'published' && !g.manifest?.lobby ? [g.secs] : []));
    return all.length ? all.reduce((a, b) => a + b, 0) / all.length + 60 : 0;
  });
  const minutes = $derived(Math.max(5, Math.round((each * of) / 300) * 5));
</script>

<Panel title="Game night">
  <div class="col">
    <p>Several games in a row for the same people, with points over all of them. Before each game everybody votes for the next one.</p>
    {#each others as m (m.id)}
      <div class="card row wrap">
        <span class="grow">
          <b>{name(m)} {m.state === 'gathering' ? 'starts a game night' : 'has a game night'}</b><br /><span class="small dim">
            {m.night!.played ? m.night!.played + ' of ' + m.night!.of : m.night!.of} games · {m.members.map((x) => x.name).join(', ')}
          </span>
        </span>
        <button class:soft={mine} onclick={() => (app.panel = { kind: 'party', id: m.id })}>Look</button>
      </div>
    {/each}
    {#if mine}
      <div class="card row wrap">
        <span class="grow">
          <b>{host ? 'Your game night' : 'You are in the game night of ' + name(p!)}</b><br /><span class="small dim">
            {p!.night!.played ? p!.night!.played + ' of ' + p!.night!.of : p!.night!.of} games · {p!.members.map((x) => x.name).join(', ')}
          </span>
        </span>
        <button onclick={() => (app.panel = { kind: 'party' })}>Go on</button>
      </div>
    {:else if !host}
      <p class="card">You are together with {name(p!)}. Only {name(p!)} can make a game night of it.</p>
    {/if}
    <div class="card row wrap">
      <span class="grow">
        <b>Spectators</b><br /><span class="small dim">
          {app.watched.on
            ? 'The link is open. ' + (app.watched.count || 'Nobody') + (app.watched.count > 1 ? ' are' : ' is') + ' watching'
            : 'Let others watch without an account'}
        </span>
      </span>
      <button class="soft" onclick={() => (app.panel = { kind: 'watch' })}>{app.watched.on ? 'Show the link' : 'Open'}</button>
    </div>
    {#if (host && !p?.night?.played && p?.state !== 'playing') || (host && over)}
      <div class="card col">
        <h3>How many games?</h3>
        <div class="numbers" role="group" aria-label="Number of games">
          {#each [2, 3, 4, 5, 6, 8] as n (n)}<button class:soft={of !== n} aria-pressed={of === n} onclick={() => (of = n)}>{n}</button>{/each}
        </div>
        {#if each}<p class="small dim">About {minutes} minutes</p>{/if}
      </div>
      <div class="card col">
        <h3>Who plays together?</h3>
        <div class="numbers teams" role="group" aria-label="Teams">
          {#each TEAMS as [k, text] (k)}<button class:soft={teams !== k} aria-pressed={teams === k} onclick={() => (teams = k)}>{text}</button>{/each}
        </div>
        <p class="small dim">{TEAMS.find(([k]) => k === teams)![2]}</p>
      </div>
      <div class="row wrap actions">
        <button
          onclick={() => {
            app.send({ t: 'match.night', of, teams });
            app.panel = { kind: 'party' };
          }}
        >
          {mine ? 'Change it' : p && p.members.length > 1 ? 'Plan it with the ' + p.members.length + ' of us' : 'Plan it and invite everybody'}
        </button>
        {#if mine}<button
            class="soft"
            onclick={() => {
              app.send({ t: 'match.night', of: 0 });
              app.panel = { kind: 'party' };
            }}
          >
            Only one game
          </button>{/if}
      </div>
    {/if}
  </div>
</Panel>

<style>
  .numbers {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    gap: 8px;
  }
  .numbers button {
    padding: 10px 4px;
    font-size: 18px;
  }
  .teams button {
    font-size: 15px;
    line-height: 1.2;
  }
</style>
