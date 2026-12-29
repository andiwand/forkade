<script lang="ts">
  import type { MatchInfo } from '../../../shared/protocol.ts';
  import { playing } from '../lib/device.svelte.ts';
  import { app } from '../lib/store.svelte.ts';
  import Answers from './Answers.svelte';
  /** What somebody proposes, in the middle where nobody overlooks it. */
  let { m, more, answer }: { m: MatchInfo; more: number; answer: (what: 'yes' | 'no' | 'look') => void } = $props();
  const g = $derived(app.games.find((x) => x.id === m.game));
  const host = $derived(m.members.find((x) => x.id === m.host)?.name ?? '');
  const KEYS = { keys: ['Y', 'N', 'I'], pad: ['→', '←', '↑'], touch: ['', '', ''] };
  const keys = $derived(KEYS[playing.how]);
</script>

<section aria-label="Proposal">
  {#if g?.pictures[0] && !m.night}<img src={'/api/picture/' + g.id + '/' + g.pictures[0]} alt="" />{/if}
  <div class="what">
    <p class="small dim">{host} {m.night ? 'starts a' : 'proposes'}</p>
    <h3>{m.night ? 'Game night' : m.title}</h3>
    <Answers {m} />
    {#if app.match}<p class="small dim">You leave {app.match.title} when you join.</p>{/if}
    <div class="row wrap">
      <button onclick={() => answer('yes')}>
        {#if keys[0]}<kbd>{keys[0]}</kbd>{/if} I’m in
      </button>
      <button class="soft" onclick={() => answer('no')}>
        {#if keys[1]}<kbd>{keys[1]}</kbd>{/if} Not this one
      </button>
      <button class="soft" onclick={() => answer('look')}>
        {#if keys[2]}<kbd>{keys[2]}</kbd>{/if} Details
      </button>
    </div>
    {#if more}<p class="small dim">And {more} more after this</p>{/if}
  </div>
</section>

<style>
  section {
    position: absolute;
    z-index: 1;
    top: 9%;
    left: 50%;
    translate: -50%;
    width: max-content;
    max-width: min(620px, 44vw);
    display: flex;
    overflow: hidden;
    pointer-events: auto;
    background: #241c3df2;
    border-radius: 18px;
    box-shadow:
      0 0 0 3px var(--sun),
      0 12px 40px #0008;
    text-shadow: none;
    animation: ask 0.3s ease-out;
  }
  img {
    width: 200px;
    object-fit: cover;
  }
  .what {
    display: grid;
    gap: 6px;
    align-content: center;
    padding: 14px 18px;
  }
  h3 {
    font-size: 24px;
    line-height: 1.15;
  }
  .row {
    gap: 8px;
    margin-top: 4px;
  }
  button {
    padding: 8px 13px;
  }
  @keyframes ask {
    from {
      transform: translateY(-24px) scale(0.94);
      opacity: 0;
    }
  }
  @media (max-width: 1100px), (max-height: 640px) {
    img {
      display: none;
    }
  }
  :global(.touch) section {
    top: calc(62px + env(safe-area-inset-top));
  }
  /* A phone held sideways: the lists on both sides stay free. */
  @media (max-height: 480px) {
    :global(.touch) section {
      max-width: 31vw;
    }
  }
  @media (max-width: 600px) {
    section,
    :global(.touch) section {
      top: calc(66px + env(safe-area-inset-top));
      width: 92vw;
      max-width: 92vw;
    }
  }
</style>
