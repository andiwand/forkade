<script lang="ts">
  import { api, app, linked } from '../lib/store.svelte.ts';

  const reset = linked('reset');
  const invite = linked('invite');
  let fresh = $state(!!invite || app.setup);
  let code = $state(invite);
  let name = $state('');
  let password = $state('');
  let again = $state('');
  let error = $state('');
  let busy = $state(false);
  let shown = $state(false);
  /** A new password is typed twice, unless one can read it. */
  const twice = $derived((fresh || !!reset) && !shown);
  function turn() {
    fresh = !fresh;
    password = again = error = '';
  }
  // With the name in the form, a password manager replaces the old password instead of keeping it.
  if (reset)
    api<{ name: string }>('reset/name', { code: reset }).then(
      (r) => (name = r.name),
      (e: Error) => (error = e.message),
    );

  async function go(e: SubmitEvent) {
    e.preventDefault();
    if (twice && password !== again) return void (error = 'The two passwords are not the same');
    busy = true;
    error = '';
    try {
      if (reset) await api('reset', { code: reset, password });
      else await api(fresh ? 'register' : 'login', { code, name, password });
      if (reset) return location.replace('/');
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
    {#if reset}<p>Choose a new password. Then you are signed in here, and signed out everywhere else.</p>
    {:else if fresh}
      <h2>{app.setup ? 'Create the first account' : 'Create your account'}</h2>
      <p>
        {app.setup
          ? 'It will be the admin of this server. Choose a name and a password for it.'
          : 'You are new here, so choose a name and a password. Next time you sign in with them.'}
      </p>
      <label>{app.setup ? 'Setup code (from the log of the server)' : 'Invite'}<input bind:value={code} required autocomplete="off" /></label>
    {:else}<h2>Sign in</h2>{/if}
    <label>
      {fresh && !reset ? 'Choose a name' : 'Name'}<input
        bind:value={name}
        required
        readonly={!!reset}
        minlength="2"
        maxlength="20"
        name="username"
        autocomplete="username"
        autocapitalize="none"
        spellcheck="false"
      />
    </label>
    <label>
      {reset ? 'New password, at least 8 characters' : fresh ? 'Choose a password, at least 8 characters' : 'Password'}<input
        type={shown ? 'text' : 'password'}
        autocapitalize="none"
        spellcheck="false"
        name="password"
        bind:value={password}
        required
        minlength={fresh || reset ? 8 : 1}
        autocomplete={fresh || reset ? 'new-password' : 'current-password'}
      />
    </label>
    {#if twice}<label>
        The same password again<input type="password" bind:value={again} required minlength="8" autocomplete="new-password" />
      </label>{/if}
    <label class="row small show"><input type="checkbox" bind:checked={shown} />Show the password</label>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <button disabled={busy || (!!reset && !name)}>{reset ? 'Save and sign in' : fresh ? 'Create account' : 'Sign in'}</button>
    {#if !reset}<button type="button" class="plain" onclick={turn}>{fresh ? 'I already have an account: sign in' : 'I am new: create an account'}</button>
      {#if !fresh}<p class="small dim">Password forgotten? An admin can make you a link for a new one.</p>{/if}
    {:else if error && !name}<a href="/">To the game</a>{/if}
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
  .show {
    display: flex;
    gap: 8px;
  }
</style>
