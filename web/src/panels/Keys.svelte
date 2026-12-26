<script lang="ts">
  import type { AccessKey } from '../../../shared/protocol.ts';
  import { api, app, rank, say } from '../lib/store.svelte.ts';
  let list = $state.raw<AccessKey[]>([]);
  let name = $state('');
  let key = $state('');
  let busy = $state(false);
  const load = () =>
    api<AccessKey[]>('keys')
      .then((l) => (list = l))
      .catch(say);
  const address = location.origin + '/mcp';
  const command = $derived('claude mcp add --transport http --scope user forkade ' + address + ' --header "Authorization: Bearer ' + key + '"');
  const day = (t: number) => new Date(t).toLocaleDateString();

  async function make(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    try {
      key = (await api<{ key: string }>('keys', { name })).key;
      name = '';
      await load();
    } catch (err) {
      say(err);
    }
    busy = false;
  }
  async function remove(k: AccessKey) {
    await api('keys/' + k.id, {}).catch(say);
    key = '';
    await load();
  }
  async function copy(text: string) {
    await navigator.clipboard.writeText(text).then(
      () => say('Copied'),
      () => say('Your browser does not allow copying: select the text instead'),
    );
  }
</script>

<details class="card" ontoggle={(e) => e.currentTarget.open && void load()}>
  <summary>Connect your own Claude</summary>
  <div class="col">
    <p class="small">
      Claude Code, and other programs that speak MCP, can read, write, test and save games here in your name, with your own Claude account.
      {#if app.me && rank(app.me.role) >= 1}Players’ ideas reach it only when you choose “For my Claude” at an idea.{/if}
    </p>
    {#each list as k (k.id)}<div class="row">
        <span class="grow"><b>{k.name}</b> <span class="small dim">since {day(k.created)}, {k.used ? 'last used ' + day(k.used) : 'never used'}</span></span>
        <button class="soft" onclick={() => remove(k)}>Remove</button>
      </div>{/each}
    {#if key}
      <div class="fresh col">
        <p class="small"><b>This is shown only once.</b> Whoever has the key can change games as you. Run this in a terminal on your computer:</p>
        <code>{command}</code>
        <div class="row">
          <button onclick={() => copy(command)}>Copy the command</button><button class="soft" onclick={() => copy(key)}>Copy only the key</button>
        </div>
        <p class="small dim">Then ask your Claude, for example: “Look at the wishes in Forkade and make the first one.”</p>
      </div>
    {:else}
      <form class="row" onsubmit={make}>
        <input
          class="grow"
          data-bwignore
          data-1p-ignore
          data-lpignore="true"
          bind:value={name}
          maxlength="30"
          placeholder="Which computer is it for?"
          aria-label="A name for the key"
        />
        <button class="soft" disabled={busy}>Make a key</button>
      </form>
    {/if}
  </div>
</details>

<style>
  summary {
    cursor: pointer;
    font-weight: 800;
  }
  .col {
    margin-top: 10px;
  }
  .fresh {
    padding: 12px;
    border-radius: 12px;
    background: #0003;
  }
  code {
    overflow-wrap: anywhere;
    user-select: all;
    font-size: 13px;
  }
  .grow {
    min-width: 0;
  }
</style>
