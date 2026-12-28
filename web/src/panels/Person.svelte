<script lang="ts">
  import type { ComponentProps } from 'svelte';
  import {
    BACKS,
    COLORS,
    FACES,
    FURS,
    HAIRS,
    HAIR_COLORS,
    HATS,
    KIND_SKIN,
    MAX_OUTFITS,
    OUTFITS,
    PLAYABLE,
    SHAPES,
    SKINS,
    ownLook,
    randomLook,
    type Kind,
    type Look,
  } from '../../../shared/look.ts';
  import { Character } from '../game/character.ts';
  import { api, app, say } from '../lib/store.svelte.ts';
  import Chips from './Chips.svelte';
  import Colors from './Colors.svelte';
  import Stage from './Stage.svelte';
  import type { Kept } from './Wardrobe.svelte';

  let { kept }: { kept: Kept } = $props();
  // svelte-ignore state_referenced_locally
  let look = $state.raw<Look>(kept.you ?? ownLook(app.me?.look));
  $effect(() => {
    kept.you = look;
  });
  const set = (o: Partial<Look>) => (look = { ...look, ...o });
  /** Somebody else begins with the colour that they are known for, and with their ears free. */
  const be = (kind: Kind) => kind !== look.kind && set({ kind, skin: KIND_SKIN[kind], hair: kind === 'person' ? 'short' : 'none' });
  const COLOR = $derived([
    ['skin', { person: 'Skin', ghost: 'Sheet', dragon: 'Scales' }[look.kind as string] ?? 'Fur', look.kind === 'person' ? SKINS : FURS],
    ['hairColor', 'Hair', HAIR_COLORS],
    ['shirt', 'Shirt', COLORS],
    ['pants', 'Trousers', COLORS],
    ['accent', 'Extras', COLORS],
  ] as const);
  const PART = [
    ['shape', 'Shape', SHAPES],
    ['face', 'Face', FACES],
    ['hair', 'Hair', HAIRS],
    ['outfit', 'Outfit', OUTFITS],
    ['hat', 'Hat', HATS],
    ['back', 'Back', BACKS],
  ] as const;
  // Outfits: looks that were put aside. A click tries one on, "Wear this" wears it.
  const outfits = $derived(app.me?.outfits ?? []);
  const same = (a: Look, b: Look) => (Object.keys(a) as (keyof Look)[]).every((k) => a[k] === b[k]);
  let pictures = $state.raw<Record<string, string>>({});
  /** The outfit that was tried on last: changes to it can be saved under its name. */
  let from = $state<string | null>(null);
  let name = $state('');
  let sure = $state<string | null>(null);
  const origin = $derived(outfits.find((o) => o.name === from));
  const taken = $derived(outfits.find((o) => o.name.toLowerCase() === name.trim().toLowerCase()));
  const free = $derived.by(() => {
    for (let n = 1; ; n++) if (!outfits.some((o) => o.name.toLowerCase() === 'outfit ' + n)) return 'Outfit ' + n;
  });
  const keep = (as: string) =>
    api('outfit', { name: as, look }).then(() => {
      from = as;
      name = '';
    }, say);
  function remove(as: string) {
    if (sure !== as) return void (sure = as);
    sure = null;
    api('outfit', { name: as, look: null }).catch(say);
  }

  const person = new Character();
  const frame: ComponentProps<typeof Stage>['frame'] = ({ scene, dt, now, turn, snap }) => {
    scene.add(person.root);
    // One new picture of an outfit in each frame.
    const next = [app.me?.look, ...outfits.map((o) => o.look)].find((l) => l && !(JSON.stringify(l) in pictures));
    if (next) {
      person.dress(next, null, null, null);
      person.root.rotation.y = 0.35;
      person.animate(0, { f: 1, emote: null }, 0, 0, false, 0);
      pictures = { ...pictures, [JSON.stringify(next)]: snap() };
    }
    person.dress(look, null, null, null);
    person.root.rotation.y = turn;
    person.animate(dt, { f: 1, emote: [null, null, 'wave', null, null, 'dance'][Math.floor(now / 2500) % 6] ?? null }, 0, 0, false, 0);
  };
  const save = () => api('look', { look }).then(() => (app.panel = null), say);
</script>

{#snippet card(title: string, l: Look, own: boolean)}
  <div class="card" class:on={same(l, look)}>
    <button
      class="plain try"
      aria-pressed={same(l, look)}
      onclick={() => {
        look = l;
        from = own ? title : null;
        sure = null;
      }}
    >
      <img src={pictures[JSON.stringify(l)] ?? 'data:,'} alt="" />
      <span>{title}</span>
      {#if own && app.me && same(l, app.me.look)}<small class="dim">worn now</small>{/if}
    </button>
    {#if own}
      <button class="plain x" class:sure={sure === title} onclick={() => remove(title)} aria-label={'Remove ' + title}>
        {sure === title ? 'Remove?' : '✕'}
      </button>
    {/if}
  </div>
{/snippet}

<Stage height={440} eye={[1.3, 5, 0.98, 26]} {frame}>
  <div class="row both">
    <button onclick={save}>Wear this</button>
    <button class="soft" onclick={() => (look = randomLook())}>Surprise me</button>
  </div>
  <form
    class="row both"
    onsubmit={(e) => {
      e.preventDefault();
      void keep(name.trim() || free);
    }}
  >
    <input bind:value={name} maxlength="24" placeholder={free} aria-label="Name of the outfit" />
    <button class="soft" disabled={!taken && outfits.length >= MAX_OUTFITS}>{taken ? 'Replace' : 'Save outfit'}</button>
  </form>
  {#if origin && !same(origin.look, look)}
    <button class="soft" onclick={() => keep(origin.name)}>Update “{origin.name}”</button>
  {/if}
</Stage>
<div class="col">
  <div>
    <h3>My outfits</h3>
    <div class="outfits">
      {#if app.me && !outfits.some((o) => same(o.look, app.me!.look))}
        {@render card('Worn now', app.me.look, false)}
      {/if}
      {#each outfits as o (o.name)}{@render card(o.name, o.look, true)}{/each}
    </div>
  </div>
  {#if PLAYABLE.length > 1}<Chips label="Character" list={PLAYABLE} now={look.kind} set={(v) => be(v as Kind)} />{/if}
  {#each PART as [k, label, list] (k)}<Chips {label} {list} now={look[k]} set={(v) => set({ [k]: v })} />{/each}
  <Colors rows={COLOR} now={look} set={(k, c) => set({ [k]: c })} />
</div>

<style>
  .outfits {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
    gap: 10px;
    margin: 8px 0 12px;
  }
  .card {
    position: relative;
    background: var(--bg2);
    border-radius: 14px;
    outline: 3px solid transparent;
  }
  .card.on {
    outline-color: var(--sun);
  }
  .try {
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 100%;
    height: 100%;
    padding: 6px;
    color: var(--ink);
    font-size: 13px;
    line-height: 1.25;
  }
  .try img {
    width: 75px;
    height: 110px;
  }
  .try span {
    max-width: 100%;
    overflow-wrap: anywhere;
  }
  .x {
    position: absolute;
    top: 0;
    right: 0;
    padding: 5px 9px;
    font-size: 13px;
  }
  .x.sure {
    color: #2a1a16;
    background: var(--bad);
  }
</style>
