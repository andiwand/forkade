<script lang="ts">
  import type { Role } from '../../../shared/protocol.ts';
  import { NO_FILL, api, app, say } from '../lib/store.svelte.ts';
  import Panel from './Panel.svelte';
  import Resources from './Resources.svelte';
  interface Data {
    users: { id: string; name: string; role: Role; kid: number; blocked: number; stars: number; lobbies: string }[];
    lobbies: { id: string; name: string; game: string; watch: { code: string; until: number; count: number } | null }[];
    invites: { code: string; role: Role; kid: number; uses: number; expires: number; lobby: string }[];
    ai: { budget: number; role: Role; spent: number; ready: boolean; source: 'game' | 'server' | null; model: string; effort: string; models: string[] };
    proxy: boolean;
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
  /** A child is a user with less: see the note below. */
  const PEOPLE = ['child', ...ROLES];
  const who = (v: string) => ({ role: v === 'child' ? 'user' : v, kid: v === 'child' });
</script>

<Panel title="Admin">
  {#if d}
    <div class="col">
      <section class="card col">
        <h3>Invite somebody</h3>
        <p class="small dim">Their role, and how many people can use the link</p>
        <div class="row">
          <select bind:value={role} onchange={forChild} aria-label="Role">
            {#each PEOPLE as r (r)}<option>{r}</option>{/each}
          </select><input
            {...NO_FILL}
            type="number"
            min="1"
            max="50"
            bind:value={uses}
            style="flex: 0 0 5rem; width: 5rem"
            aria-label="How many people"
          />{#if d.lobbies.length > 1}<select bind:value={into} style="flex: 1 1 8rem; min-width: 8rem" aria-label="Lobby">
              {#each d.lobbies as l (l.id)}<option value={l.id === 'main' ? '' : l.id}>{l.name}</option>{/each}
            </select>{/if}<button onclick={invite}> Make&nbsp;a&nbsp;link </button>
        </div>
        {#if link}<input {...NO_FILL} readonly value={link} onfocus={(e) => e.currentTarget.select()} aria-label="Invite link" />{/if}
        {#each d.invites as i (i.code)}<div class="row small">
            <span class="grow dim">
              {i.code} · {i.kid ? 'child' : i.role}{i.lobby ? ' · ' + lobbyName(i.lobby) : ''} · {i.uses} left · until {new Date(
                i.expires,
              ).toLocaleDateString()}
            </span><button class="plain" onclick={() => run('admin/uninvite', { code: i.code }, 'invites')}> Take back </button>
          </div>{/each}
      </section>
      <section class="card col">
        <h3>Let somebody watch</h3>
        <p class="small dim">
          With such a link one sees a lobby and the games in it, without an account. Players have nicknames there, and there is no chat. Who is in that lobby
          sees how many are watching.
        </p>
        {#each d.lobbies as l (l.id)}<div class="row wrap">
            <span class="grow">
              {l.name}
              <span class="dim small">
                {l.watch
                  ? 'until ' + new Date(l.watch.until).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) + ' · ' + l.watch.count + ' watching'
                  : ''}
              </span>
            </span>{#if l.watch}<button class="plain small" onclick={() => void run('admin/watch', { id: l.id, on: false }, 'lobbies')}>
                End it
              </button>{:else}<button class="soft small" onclick={() => void run('admin/watch', { id: l.id, on: true }, 'lobbies')}>For 12 hours</button><button
                class="soft small"
                onclick={() => void run('admin/watch', { id: l.id, on: true, week: true }, 'lobbies')}
              >
                For a week
              </button>{/if}
          </div>
          {#if l.watch}<input
              {...NO_FILL}
              readonly
              value={location.origin + '/#watch=' + l.watch.code}
              onfocus={(e) => e.currentTarget.select()}
              aria-label="Link to watch {l.name}"
            />{/if}{/each}
      </section>
      <section class="card col">
        <h3>Lobbies</h3>
        <p class="small dim">
          People in one lobby don’t see the chat, the matches or the players of another one that is closed to them. Under “Players” you choose who may go where.
          The world of a lobby is a game too: fork “Forkade” in its code, change it, publish it, and choose it here.
        </p>
        {#each d.lobbies as l (l.id)}<div class="row">
            <input
              {...NO_FILL}
              style="flex: 1; min-width: 0"
              maxlength="24"
              value={l.name}
              aria-label="Name of the lobby"
              onchange={(e) => void run('admin/lobby', { id: l.id, name: e.currentTarget.value }, 'lobbies')}
            /><select
              style="width: 42%"
              aria-label="The world of {l.name}"
              value={l.game}
              onchange={(e) => void run('admin/lobby', { id: l.id, game: e.currentTarget.value }, 'lobbies')}
            >
              {#each worlds as g (g.id)}<option value={g.id}>{g.title}{g.ownerName ? ', by ' + g.ownerName : ''}</option>{/each}
            </select>{#if l.id !== 'main'}<button class="plain small" onclick={() => void run('admin/unlobby', { id: l.id }, 'lobbies', 'users', 'invites')}>
                Remove
              </button>{/if}
          </div>{/each}
        <div class="row">
          <input
            {...NO_FILL}
            style="flex: 1; min-width: 0"
            maxlength="24"
            placeholder="Another lobby, for example Kids"
            bind:value={fresh}
            aria-label="Name of a new lobby"
          /><button disabled={!fresh.trim()} onclick={() => void newLobby()}>Add</button>
        </div>
      </section>
      <section class="card col">
        <h3>Players</h3>
        <p class="small dim">
          A child sees only published games for everyone, in the version that an admin has published. Phrases replace the chat, and there is no code and no
          computer.
        </p>
        <div class="people">
          {#each d.users as u (u.id)}{@const me = u.id === app.me?.id}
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
                  <button class="soft" onclick={() => void run('admin/block', { id: u.id, on: !u.blocked }, 'users')}>{u.blocked ? 'Unblock' : 'Block'}</button>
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
      <Resources />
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
      <section class="card col">
        <h3>The server</h3>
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
      <section class="card col">
        <h3>Games from GitHub</h3>
        <p class="small dim">
          Every five minutes the server looks for new versions in the folder games/ of this repository. They must pass the playtest. A game that was changed on
          this server stays as it is, and children wait until you publish a new version.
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
    </div>
  {/if}
</Panel>

<style>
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
