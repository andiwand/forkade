<script lang="ts">
  import { api, app, say } from '../lib/store.svelte.ts';
  let old = $state('');
  let password = $state('');
  let busy = $state(false);
  async function save(e: SubmitEvent) {
    e.preventDefault();
    if (!old) return say('Please enter the password that you have now');
    if (password.length < 8) return say('The new password needs at least 8 characters');
    busy = true;
    try {
      await api('password', { old, password });
      old = password = '';
      say('Your new password is saved. Other devices have to sign in again.');
    } catch (err) {
      say(err);
    }
    busy = false;
  }
</script>

<details class="card">
  <summary>Change my password</summary>
  <form class="col" onsubmit={save} novalidate>
    <input class="gone" name="username" autocomplete="username" value={app.me?.name} readonly tabindex="-1" aria-hidden="true" />
    <label>Password now<input type="password" bind:value={old} required autocomplete="current-password" /></label>
    <label>New password<input type="password" bind:value={password} required minlength="8" autocomplete="new-password" /></label>
    <div><button class="soft" disabled={busy}>Save</button></div>
  </form>
</details>

<style>
  summary {
    cursor: pointer;
    font-weight: 800;
  }
  form {
    margin-top: 10px;
  }
  .gone {
    display: none;
  }
</style>
