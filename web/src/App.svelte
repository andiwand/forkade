<script lang="ts">
  import Game from './Game.svelte';
  import Login from './panels/Login.svelte';
  import { reveal } from './lib/splash.ts';
  import { app, linked } from './lib/store.svelte.ts';

  /** A link for a new password counts also when somebody is signed in. */
  const reset = !!linked('reset');
  let failed = $state('');
  // The game does it by itself, when its world is there.
  $effect(() => {
    if (failed || (app.loaded && (!app.me || reset))) reveal();
  });
  if (!app.guest) app.load().catch((e: Error) => (failed = e.message));
</script>

<!-- In a tab that is open already, such a link only changes the end of the address. -->
<svelte:window onhashchange={() => (linked('reset') || linked('invite') || linked('watch')) && location.reload()} />

{#if app.guest || (app.me && !reset)}
  <Game />
{:else if app.loaded}
  <Login />
{:else if failed}
  <p style="padding: 40px">{failed}</p>
{/if}
