<script lang="ts">
  import { encode } from 'uqr';
  import { app, say } from '../lib/store.svelte.ts';
  import Panel from './Panel.svelte';
  /** The link with which others watch this lobby without an account. */
  const w = $derived(app.watched);
  const link = $derived(w.code ? location.origin + '/#watch=' + w.code : '');
  const code = $derived(link ? encode(link, { border: 3 }) : null);
  const dots = $derived(code?.data.flatMap((row, y) => row.flatMap((on, x) => (on ? ['M' + x + ' ' + y + 'h1v1h-1z'] : []))).join('') ?? '');
  const until = $derived(new Date(w.until).toLocaleString([], { weekday: 'long', hour: '2-digit', minute: '2-digit' }));
  const copy = () => navigator.clipboard.writeText(link).then(() => say('The link is copied'), say);
</script>

<Panel title="Spectators">
  <div class="col">
    {#if w.on}
      <p>
        {w.count === 1 ? 'One is watching' : w.count ? w.count + ' are watching' : 'Nobody is watching yet'}. They see <b>{app.here.name}</b> and the games in
        it, and they see you as <b>{w.nick}</b>.
      </p>
      {#if code}
        <div class="card link">
          <svg viewBox="0 0 {code.size} {code.size}" role="img" aria-label="The link as a QR code"><path d={dots} /></svg>
          <div class="col">
            <p class="small dim">Scan it, or send the link. It works until {until}.</p>
            <button onclick={copy}>Copy the link</button>
            <button class="soft" onclick={() => app.send({ t: 'watch.link', on: false })}>End it now</button>
          </div>
        </div>
      {/if}
    {:else}
      <p>With a link, others can watch without an account: on a television, or from far away.</p>
      <ul class="card small">
        <li>They see <b>{app.here.name}</b> and the games in it, and nothing else.</li>
        <li>They see nicknames instead of names, and no chat.</li>
        <li>They see the characters, and the names of pets.</li>
        <li>Everybody here sees how many are watching.</li>
        <li>The link ends after 12 hours, or when you end it.</li>
      </ul>
      {#if app.me?.kid}<p class="dim">A grown-up can make the link.</p>
      {:else}<button onclick={() => app.send({ t: 'watch.link', on: true })}>Make a link</button>{/if}
    {/if}
  </div>
</Panel>

<style>
  .link {
    display: grid;
    grid-template-columns: minmax(150px, 220px) 1fr;
    gap: 18px;
    align-items: center;
  }
  svg {
    width: 100%;
    background: #fff;
    border-radius: 10px;
    shape-rendering: crispEdges;
  }
  ul {
    margin: 0;
    padding-left: 30px;
    line-height: 1.7;
  }
  @media (max-width: 460px) {
    .link {
      grid-template-columns: 1fr;
      justify-items: center;
    }
  }
</style>
