<script lang="ts">
  import Game from './Game.svelte';
  import Login from './panels/Login.svelte';
  import { app } from './lib/store.svelte.ts';

  let failed = $state('');
  app.load().catch((e: Error) => (failed = e.message));
</script>

{#if app.me}
  <Game />
{:else if app.loaded}
  <Login />
{:else if failed}
  <p style="padding: 40px">{failed}</p>
{/if}
