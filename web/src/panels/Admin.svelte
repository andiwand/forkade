<script lang="ts">
  import type { Role } from '../../../shared/protocol.ts';
  import { api, app, say } from '../lib/store.svelte.ts';
  import Panel from './Panel.svelte';
  interface Data {
    users: { id: string; name: string; role: Role; kid: number; stars: number }[];
    invites: { code: string; role: Role; kid: number; uses: number; expires: number }[];
    ai: { budget: number; role: Role; spent: number; ready: boolean };
  }
  let d = $state<Data | null>(null);
  let role = $state('user');
  let uses = $state(1);
  let link = $state('');
  const load = () => api<Data>('admin').then((x) => (d = x), say);
  void load();
  const run = (path: string, o: unknown) => api(path, o).then(load, say);
  async function invite() {
    try {
      const { code } = await api<{ code: string }>('admin/invite', { ...who(role), uses });
      link = location.origin + '/?invite=' + code;
      await navigator.clipboard?.writeText(link).catch(() => undefined);
      await load();
    } catch (e) {
      say(e);
    }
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
          <select bind:value={role} aria-label="Role">
            {#each PEOPLE as r (r)}<option>{r}</option>{/each}
          </select><input
            data-bwignore
            data-1p-ignore
            data-lpignore="true"
            type="number"
            min="1"
            max="50"
            bind:value={uses}
            aria-label="How many people"
          /><button onclick={invite}> Make&nbsp;a&nbsp;link </button>
        </div>
        {#if link}<input
            data-bwignore
            data-1p-ignore
            data-lpignore="true"
            readonly
            value={link}
            onfocus={(e) => e.currentTarget.select()}
            aria-label="Invite link"
          />{/if}
        {#each d.invites as i (i.code)}<div class="row small">
            <span class="grow dim">{i.code} · {i.kid ? 'child' : i.role} · {i.uses} left · until {new Date(i.expires).toLocaleDateString()}</span><button
              class="plain"
              onclick={() => run('admin/uninvite', { code: i.code })}
            >
              Take back
            </button>
          </div>{/each}
      </section>
      <section class="card col">
        <h3>Players</h3>
        <p class="small dim">
          A child sees only published games for everyone, in the version that an admin has published. Phrases replace the chat, and there is no code and no
          computer.
        </p>
        {#each d.users as u (u.id)}<div class="row">
            <span class="grow">{u.name} <span class="dim small">★ {u.stars}</span></span><select
              style="width: 110px"
              value={u.kid ? 'child' : u.role}
              disabled={u.id === app.me?.id}
              onchange={(e) => run('admin/role', { id: u.id, ...who(e.currentTarget.value) })}
            >
              {#each PEOPLE as r (r)}<option>{r}</option>{/each}
            </select>
          </div>{/each}
      </section>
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
        <div><button class="soft" onclick={() => run('admin/ai', { role: d!.ai.role, budget: d!.ai.budget })}>Save</button></div>
      </section>
    </div>
  {/if}
</Panel>
