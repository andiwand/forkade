<script lang="ts">
  import type { Role } from '../../../shared/protocol.ts';
  import { NO_FILL, api, app, say } from '../lib/store.svelte.ts';
  import Log from './Log.svelte';
  import Panel from './Panel.svelte';
  import Resources from './Resources.svelte';
  interface Data {
    users: { id: string; name: string; role: Role; kid: number; blocked: number; stars: number; lobbies: string }[];
    lobbies: { id: string; name: string; game: string; watch: { code: string; until: number; count: number } | null }[];
    invites: { code: string; role: Role; kid: number; uses: number; expires: number; lobby: string }[];
    ai: { budget: number; role: Role; spent: number; ready: boolean; source: 'game' | 'server' | null; model: string; effort: string; models: string[] };
    proxy: boolean;
    shadowed: { id: string; title: string; by: string }[];
    sync: { url: string; at: number; commit: string; notes: string[]; error: string };
  }
  let d = $state<Data | null>(null);
  let role = $state('user');
  let uses = $state(1);
  /** Where whoever takes the invite may go. Empty: the first lobby. */
  let into = $state('');
  let fresh = $state('');
  let link = $state('');
  /** Reads again only what has changed, so that what is being typed elsewhere stays. */
  const load = (...parts: (keyof Data)[]) =>
    api<Data>('admin').then((x) => (d = d && parts.length ? { ...d, ...Object.fromEntries(parts.map((k) => [k, x[k]])) } : x), say);
  void load();
  const run = (path: string, o: unknown, ...parts: (keyof Data)[]) => api(path, o).then(() => load(...parts), say);
  async function change(u: Data['users'][0], el: HTMLSelectElement) {
    try {
      await api('admin/role', { id: u.id, ...who(el.value) });
      await load('users');
    } catch (e) {
      say(e);
      el.value = u.kid ? 'child' : u.role;
    }
  }
  /** A child begins in a lobby for children when there is one. */
  function forChild() {
    into = role === 'child' ? (d!.lobbies.find((l) => l.id !== 'main' && l.game === 'kids-lobby')?.id ?? into) : '';
  }
  async function invite() {
    try {
      const { code } = await api<{ code: string }>('admin/invite', { ...who(role), uses, lobby: into });
      link = location.origin + '/#invite=' + code;
      await navigator.clipboard?.writeText(link).catch(() => undefined);
      await load('invites');
    } catch (e) {
      say(e);
    }
  }
  let reset = $state.raw<{ id: string; link: string } | null>(null);
  /** The person whose line is open. */
  let more = $state('');
  async function forgot(id: string) {
    try {
      const { code } = await api<{ code: string }>('admin/reset', { id });
      reset = { id, link: location.origin + '/#reset=' + code };
      await navigator.clipboard?.writeText(reset.link).catch(() => undefined);
    } catch (e) {
      say(e);
    }
  }
  const lobbyName = (id: string) => d?.lobbies.find((l) => l.id === id)?.name ?? '';
  const worlds = $derived(app.games.filter((g) => g.manifest?.lobby && g.status === 'published'));
  /** Nothing ticked is the first lobby. */
  const may = (u: Data['users'][0]) => {
    const own = JSON.parse(u.lobbies) as string[];
    return own.length ? own : ['main'];
  };
  async function allow(u: Data['users'][0], id: string, box: HTMLInputElement) {
    const next = box.checked ? [...may(u), id] : may(u).filter((x) => x !== id);
    if (!next.length) {
      box.checked = true;
      return say(u.name + ' needs at least one lobby');
    }
    await run('admin/lobbies', { id: u.id, lobbies: next }, 'users');
  }
  async function newLobby() {
    try {
      await api('admin/lobby', { name: fresh });
      fresh = '';
      await load('lobbies');
    } catch (e) {
      say(e);
    }
  }
  const save = (path: string, o: unknown, part: keyof Data) => api(path, o).then(() => (say('Saved'), load(part)), say);
  let key = $state('');
  let trying = $state(false);
  async function setKey(to: string) {
    trying = true;
    try {
      await api('admin/key', { key: to });
      key = '';
      say(to ? 'The key works and is saved' : 'The key is removed');
      const x = await api<Data>('admin');
      // What is being changed above, and not saved yet, stays.
      if (d) Object.assign(d.ai, { ready: x.ai.ready, source: x.ai.source });
    } catch (e) {
      say(e);
    }
    trying = false;
  }
  const open = location.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  let looking = $state(false);
  async function look() {
    looking = true;
    await run('admin/sync', { url: d!.sync.url }, 'sync');
    looking = false;
  }
  const ROLES: Role[] = ['user', 'dev', 'admin'];
  /** A child is a user with less. */
  const PEOPLE = ['child', ...ROLES];
  const WHAT: Record<string, string> = {
    child: 'Sees only published games for everyone. Phrases instead of the chat, no code and no computer.',
    user: 'Plays everything that is published or a beta.',
    dev: 'Also writes and changes games.',
    admin: 'May do everything, also what is in this panel.',
  };
  const TABS = [
    ['people', 'People'],
    ['lobbies', 'Lobbies'],
    ['games', 'Games'],
    ['computer', 'Computer'],
    ['server', 'Server'],
    ['log', 'Mistakes'],
  ] as const;
  let tab = $state<(typeof TABS)[number][0]>('people');
  let find = $state('');
  const found = $derived((d?.users ?? []).filter((u) => u.name.toLowerCase().includes(find.trim().toLowerCase())));
  const who = (v: string) => ({ role: v === 'child' ? 'user' : v, kid: v === 'child' });
</script>

<Panel title="Admin" large>
  {#if d}
    <div class="admin">
      <nav aria-label="Parts of the admin panel">
        {#each TABS as [k, name] (k)}<button class="tab" class:on={tab === k} aria-current={tab === k} onclick={() => (tab = k)}>
            {name}{#if k === 'games' && d.shadowed.length}<span class="chip">{d.shadowed.length}</span>{/if}
          </button>{/each}
      </nav>
      <div class="page">
        {#if tab === 'people'}
          <div class="two">
            <section class="card col">
              <div class="row">
                <h3 class="grow">Players <span class="dim">{d.users.length}</span></h3>
                {#if d.users.length > 8}<input
                    {...NO_FILL}
                    class="find"
                    type="search"
                    placeholder="Find somebody"
                    bind:value={find}
                    aria-label="Find somebody"
                  />{/if}
              </div>
              <div class="people">
                {#each found as u (u.id)}{@const me = u.id === app.me?.id}
                  <div class="person">
                    <div class="row">
                      <div class="grow who">
                        {u.name} <span class="dim small">{u.blocked ? 'blocked' : '★ ' + u.stars}</span>
                        {#if d.lobbies.length > 1}<div class="small dim">{u.role === 'admin' ? 'Every lobby' : may(u).map(lobbyName).join(', ')}</div>{/if}
                      </div>
                      <select
                        value={u.kid ? 'child' : u.role}
                        aria-label={'What ' + u.name + ' may do'}
                        disabled={me}
                        onchange={(e) => void change(u, e.currentTarget)}
                      >
                        {#each PEOPLE as r (r)}<option>{r}</option>{/each}
                      </select>
                      <button
                        class="plain dots"
                        disabled={me}
                        aria-label={'More about ' + u.name}
                        aria-expanded={more === u.id}
                        onclick={() => ((more = more === u.id ? '' : u.id), (reset = null))}
                      >
                        ⋯
                      </button>
                    </div>
                    {#if more === u.id}
                      {#if d.lobbies.length > 1 && u.role !== 'admin'}<div class="row small may">
                          {#each d.lobbies as l (l.id)}<label>
                              <input type="checkbox" checked={may(u).includes(l.id)} onchange={(e) => void allow(u, l.id, e.currentTarget)} />
                              {l.name}
                            </label>{/each}
                        </div>{/if}
                      <div class="row small acts">
                        {#if !u.blocked}<button class="soft" onclick={() => void forgot(u.id)}>Password forgotten</button>{/if}
                        <button class="soft" onclick={() => void run('admin/block', { id: u.id, on: !u.blocked }, 'users')}>
                          {u.blocked ? 'Unblock' : 'Block'}
                        </button>
                      </div>
                      {#if reset?.id === u.id}<p class="small dim">Send this to {u.name}, and to nobody else. It works once, for a day:</p>
                        <input {...NO_FILL} readonly value={reset.link} onfocus={(e) => e.currentTarget.select()} aria-label="Link for a new password" />
                      {:else}<p class="small dim">
                          {u.blocked ? 'Nobody can sign in with this account.' : 'Blocking signs ' + u.name + ' out everywhere, until you take it back.'}
                        </p>{/if}
                    {/if}
                  </div>
                {/each}
              </div>
            </section>

            <section class="card col">
              <h3>Invite somebody</h3>
              <label class="field">
                <span>As</span><select bind:value={role} onchange={forChild}>
                  {#each PEOPLE as r (r)}<option>{r}</option>{/each}
                </select>
              </label>
              <p class="small dim">{WHAT[role]}</p>
              {#if d.lobbies.length > 1}<label class="field">
                  <span>Into the lobby</span><select bind:value={into}>
                    {#each d.lobbies as l (l.id)}<option value={l.id === 'main' ? '' : l.id}>{l.name}</option>{/each}
                  </select>
                </label>{/if}
              <label class="field"><span>For how many people</span><input {...NO_FILL} type="number" min="1" max="50" bind:value={uses} /></label>
              <button onclick={invite}>Make a link</button>
              {#if link}<input {...NO_FILL} readonly value={link} onfocus={(e) => e.currentTarget.select()} aria-label="Invite link" />{/if}

              {#if d.invites.length}<h3>Open invites</h3>{/if}
              {#each d.invites as i (i.code)}<div class="row small">
                  <span class="grow dim">
                    {i.code} · {i.kid ? 'child' : i.role}{i.lobby ? ' · ' + lobbyName(i.lobby) : ''} · {i.uses} left · until {new Date(
                      i.expires,
                    ).toLocaleDateString()}
                  </span><button class="plain" onclick={() => run('admin/uninvite', { code: i.code }, 'invites')}> Take back </button>
                </div>{/each}
            </section>
          </div>
        {:else if tab === 'lobbies'}
          <p class="dim">Each lobby has its own chat, matches and players. Under “People” you choose who may go where.</p>
          <div class="cards">
            {#each d.lobbies as l (l.id)}<section class="card col">
                <label class="field">
                  <span>Name</span><input
                    {...NO_FILL}
                    maxlength="24"
                    value={l.name}
                    onchange={(e) => void run('admin/lobby', { id: l.id, name: e.currentTarget.value }, 'lobbies')}
                  />
                </label>
                <label class="field">
                  <span>World</span><select
                    aria-label="The world of {l.name}"
                    value={l.game}
                    onchange={(e) => void run('admin/lobby', { id: l.id, game: e.currentTarget.value }, 'lobbies')}
                  >
                    {#each worlds as g (g.id)}<option value={g.id}>{g.title}{g.ownerName ? ', by ' + g.ownerName : ''}</option>{/each}
                  </select>
                </label>
                <div class="row wrap">
                  <span class="grow">
                    Watching without an account
                    <span class="dim small block">
                      {l.watch
                        ? 'Until ' +
                          new Date(l.watch.until).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) +
                          ' · ' +
                          l.watch.count +
                          ' watching'
                        : 'Off'}
                    </span>
                  </span>{#if l.watch}<button class="plain small" onclick={() => void run('admin/watch', { id: l.id, on: false }, 'lobbies')}>
                      End it
                    </button>{:else}<button class="soft small" onclick={() => void run('admin/watch', { id: l.id, on: true }, 'lobbies')}>
                      For 12 hours
                    </button><button class="soft small" onclick={() => void run('admin/watch', { id: l.id, on: true, week: true }, 'lobbies')}>
                      For a week
                    </button>{/if}
                </div>
                {#if l.watch}<input
                    {...NO_FILL}
                    readonly
                    value={location.origin + '/#watch=' + l.watch.code}
                    onfocus={(e) => e.currentTarget.select()}
                    aria-label="Link to watch {l.name}"
                  />{/if}
                {#if l.id !== 'main'}<div>
                    <button class="plain" onclick={() => void run('admin/unlobby', { id: l.id }, 'lobbies', 'users', 'invites')}>Remove this lobby</button>
                  </div>{/if}
              </section>{/each}
            <section class="card col">
              <h3>Another lobby</h3>
              <input {...NO_FILL} maxlength="24" placeholder="For example Kids" bind:value={fresh} aria-label="Name of a new lobby" />
              <div><button disabled={!fresh.trim()} onclick={() => void newLobby()}>Add</button></div>
            </section>
          </div>
          <details class="card">
            <summary>More about lobbies</summary>
            <p class="dim">
              With a link to watch, one sees a lobby and the games in it. Players have nicknames there, there is no chat, and who is in that lobby sees how many
              are watching.
            </p>
            <p class="dim">The world of a lobby is a game too: fork “Forkade” in its code, change it, publish it, and choose it here.</p>
          </details>
        {:else if tab === 'games'}
          {#if d.shadowed.length}<section class="card col">
              <h3>Changed here</h3>
              <p class="dim">
                Forkade has its own version of these. If you take ours, the one from here stays in the history of the game, and one can go back to it.
              </p>
              {#each d.shadowed as g (g.id)}<div class="row">
                  <span class="grow">{g.title} <small class="dim">by {g.by}</small></span>
                  <button class="soft" onclick={() => run('admin/ours', { id: g.id }, 'shadowed')}>Take ours</button>
                </div>{/each}
            </section>
          {/if}
          <section class="card col">
            <h3>New versions from GitHub</h3>
            <p class="dim">
              The server looks every five minutes. A game that was changed here stays as it is, and children wait until you publish a new version.
            </p>
            <div class="row">
              <input {...NO_FILL} bind:value={d.sync.url} placeholder="https://github.com/andiwand/forkade" aria-label="Address of the repository" /><button
                class="soft"
                style="white-space: nowrap"
                onclick={look}
                disabled={looking}
              >
                {looking ? 'Looking …' : 'Look now'}
              </button>
            </div>
            {#if d.sync.error}<p class="error small">{d.sync.error}</p>
            {:else if d.sync.at}<p class="small dim">
                Last look at {new Date(d.sync.at).toLocaleTimeString()}, commit {d.sync.commit.slice(0, 7)}{d.sync.notes.length ? '' : '. Nothing new.'}
              </p>{/if}
            {#each d.sync.notes as n (n)}<p class="small">{n}</p>{/each}
          </section>
        {:else if tab === 'computer'}
          <div class="two even">
            <section class="card col">
              <h3>The computer {d.ai.ready ? '' : '(off: no key)'}</h3>
              <div class="row">
                <span class="grow">Who may use it</span><select style="width: 110px" bind:value={d.ai.role}>
                  {#each ROLES as r (r)}<option>{r}</option>{/each}
                </select>
              </div>
              <div class="row">
                <span class="grow">Dollars a day (used: {d.ai.spent.toFixed(2)})</span><input
                  style="width: 110px"
                  type="number"
                  min="0"
                  max="1000"
                  bind:value={d.ai.budget}
                />
              </div>
              <div class="row">
                <span class="grow">Model</span><select style="width: 210px" bind:value={d.ai.model}>
                  {#each d.ai.models as m (m)}<option>{m}</option>{/each}
                </select>
              </div>
              <div class="row">
                <span class="grow">Effort</span><select style="width: 110px" bind:value={d.ai.effort}>
                  {#each ['low', 'medium', 'high', 'xhigh', 'max'] as e (e)}<option>{e}</option>{/each}
                </select>
              </div>
              <p class="small dim">More effort is slower and costs more. Model and effort count for new conversations, the rest at once.</p>
              <div><button class="soft" onclick={() => save('admin/ai', { ...d!.ai }, 'ai')}>Save</button></div>
            </section>

            <section class="card col">
              <form
                class="col"
                autocomplete="off"
                onsubmit={(e) => {
                  e.preventDefault();
                  void setKey(key);
                }}
              >
                <h3>Claude key</h3>
                <p class="small dim">
                  {d.ai.source === 'game'
                    ? 'A key is set here.'
                    : d.ai.source === 'server'
                      ? 'The server has a key of its own. One that you set here comes before it.'
                      : 'There is none yet. You make one in the Claude Console, under API keys.'} Nobody can read it here again, only replace or remove it.
                </p>
                <p class="small dim">
                  A Claude subscription can’t be used here, but Max, Ultra and Team plans include monthly API credits. Claim them on claude.ai under Settings,
                  Billing, and link the Console organization that this key belongs to.
                </p>
                {#if open}<p class="error small">This page has no HTTPS, so others in the network could read the key on its way.</p>{/if}
                <div class="row">
                  <input type="password" autocomplete="off" {...NO_FILL} bind:value={key} required placeholder="sk-ant-…" aria-label="Claude key" /><button
                    class="soft"
                    style="white-space: nowrap"
                    disabled={trying}
                  >
                    {trying ? 'Trying …' : d.ai.source === 'game' ? 'Replace' : 'Set'}
                  </button>
                  {#if d.ai.source === 'game'}<button type="button" class="plain" disabled={trying} onclick={() => void setKey('')}>Remove</button>{/if}
                </div>
              </form>
            </section>
          </div>
        {:else if tab === 'log'}<Log />
        {:else}
          <Resources />
          <section class="card col">
            <h3>Network</h3>
            <label class="row">
              <span class="grow">Behind a reverse proxy with HTTPS</span><input
                type="checkbox"
                checked={d.proxy}
                onchange={(e) => {
                  const box = e.currentTarget;
                  void run('admin/proxy', { on: box.checked }, 'proxy').then(() => (box.checked = d!.proxy));
                }}
              />
            </label>
            <p class="small dim">Turn it on only when every visitor comes through the proxy. Otherwise people can fake their address.</p>
          </section>
        {/if}
      </div>
    </div>
  {/if}
</Panel>

<style>
  .admin {
    display: grid;
    grid-template-columns: 170px minmax(0, 1fr);
    gap: 20px;
    align-items: start;
    font-size: 16px;
  }
  .admin :global(h3) {
    font-size: 18px;
  }
  .admin :global(.small) {
    font-size: 14px;
  }
  nav {
    position: sticky;
    top: 0;
    display: grid;
    gap: 6px;
  }
  .tab {
    text-align: left;
    padding: 11px 14px;
    color: var(--dim);
    background: none;
    box-shadow: none;
  }
  .tab:hover,
  .tab.on {
    color: var(--ink);
    background: var(--line);
  }
  .tab .chip {
    margin-left: 8px;
    color: var(--sun);
  }
  .page {
    display: grid;
    gap: 16px;
    min-width: 0;
  }
  .page .card {
    padding: 18px 20px;
  }
  .two {
    display: grid;
    grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
    gap: 16px;
    align-items: start;
  }
  .even {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(330px, 1fr));
    gap: 16px;
    align-items: start;
  }
  .field {
    display: grid;
    gap: 4px;
  }
  .find {
    width: 180px;
  }
  .block {
    display: block;
  }
  summary {
    cursor: pointer;
  }
  details p {
    margin-top: 10px;
  }
  @media (max-width: 900px) {
    .admin,
    .two,
    .even {
      grid-template-columns: minmax(0, 1fr);
    }
    .cards {
      grid-template-columns: minmax(0, 1fr);
    }
    nav {
      display: flex;
      overflow-x: auto;
      background: var(--bg);
      z-index: 1;
    }
    .tab {
      flex: none;
      padding: 8px 12px;
    }
  }
  .person {
    display: grid;
    gap: 10px;
    padding: 9px 0;
  }
  .person + .person {
    border-top: 1px solid var(--line);
  }
  .person select {
    flex: none;
    width: 104px;
  }
  .who {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .dots {
    flex: none;
    padding: 4px 8px;
    font-size: 20px;
    line-height: 1;
  }
  .dots:disabled {
    visibility: hidden;
  }
  .acts button {
    font-size: 14px;
    padding: 5px 12px;
  }
  .may {
    flex-wrap: wrap;
    gap: 4px 14px;
  }
  .may label {
    display: flex;
    align-items: center;
    gap: 6px;
  }
</style>
