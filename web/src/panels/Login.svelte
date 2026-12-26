<script lang="ts">
  import { api, app } from '../lib/store.svelte.ts';

  const invite = new URL(location.href).searchParams.get('invite') ?? '';
  let fresh = $state(!!invite || app.setup);
  let code = $state(invite);
  let name = $state('');
  let password = $state('');
  let error = $state('');
  let busy = $state(false);

  async function go(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    error = '';
    try {
      await api(fresh ? 'register' : 'login', { code, name, password });
      if (invite) history.replaceState(null, '', '/');
      await app.load();
    } catch (err) {
      error = (err as Error).message;
    }
    busy = false;
  }
</script>

<main>
  <form onsubmit={go} class="col">
    <div class="row">
      <img src="/icon.svg" alt="" width="54" />
      <div>
        <h1>Forkade</h1>
        <p class="dim">Play it. Fork it. Play that.</p>
      </div>
    </div>
    {#if fresh}
      <label>{app.setup ? 'Setup code (from the log of the server)' : 'Invite'}<input bind:value={code} required autocomplete="off" /></label>
    {/if}
    <label>Name<input bind:value={name} required minlength="2" maxlength="20" name="username" autocomplete="username" /></label>
    <label>
      Password<input
        type="password"
        name="password"
        bind:value={password}
        required
        minlength={fresh ? 8 : 1}
        autocomplete={fresh ? 'new-password' : 'current-password'}
      />
    </label>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <button disabled={busy}>{fresh ? 'Come in' : 'Sign in'}</button>
    <button type="button" class="plain" onclick={() => (fresh = !fresh)}>{fresh ? 'I have an account' : 'I have an invite'}</button>
  </form>
</main>

<style>
  main {
    height: 100dvh;
    box-sizing: border-box;
    overflow: auto;
    display: grid;
    place-items: center;
    padding: 20px;
    background: radial-gradient(circle at 50% 110%, #ff7a59 0, #8a4a7c 32%, #2b2350 68%, #1a1430);
  }
  form {
    width: min(370px, 100%);
    background: var(--bg);
    padding: 26px;
    border-radius: 22px;
    box-shadow: 0 18px 60px #0008;
  }
  label {
    display: grid;
    gap: 4px;
  }
</style>
