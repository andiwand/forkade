<script lang="ts">
  import { onMount } from 'svelte';
  import * as THREE from 'three';
  import {
    BACKS,
    COLORS,
    FACES,
    HAIRS,
    HAIR_COLORS,
    HATS,
    MAX_OUTFITS,
    OUTFITS,
    SHAPES,
    SKINS,
    cleanLook,
    randomLook,
    type Look,
  } from '../../../shared/look.ts';
  import { Character } from '../game/character.ts';
  import { api, app, say } from '../lib/store.svelte.ts';
  import Panel from './Panel.svelte';
  import WardrobeTabs from './WardrobeTabs.svelte';

  let look = $state.raw<Look>(cleanLook(app.me?.look));
  let canvas: HTMLCanvasElement;
  const set = (o: Partial<Look>) => (look = { ...look, ...o });
  const COLOR = [
    ['skin', 'Skin', SKINS],
    ['hairColor', 'Hair', HAIR_COLORS],
    ['shirt', 'Shirt', COLORS],
    ['pants', 'Trousers', COLORS],
    ['accent', 'Extras', COLORS],
  ] as const;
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

  let spin = 0;
  let dragged = 0;

  onMount(() => {
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    r.setPixelRatio(Math.min(2, devicePixelRatio));
    r.setSize(300, 440, false);
    const s = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(26, 300 / 440, 0.1, 20);
    cam.position.set(0, 1.3, -5);
    cam.lookAt(0, 0.98, 0);
    s.add(new THREE.HemisphereLight('#fff', '#7a5c8a', 2.2));
    const l = new THREE.DirectionalLight('#fff0d8', 2.4);
    l.position.set(-2, 3, -4);
    s.add(l);
    const c = new Character();
    s.add(c.root);
    let last = performance.now();
    let id = 0;
    const loop = (t: number) => {
      id = requestAnimationFrame(loop);
      // One new picture in each frame, with the same renderer: browsers allow only a few.
      const next = [app.me?.look, ...outfits.map((o) => o.look)].find((l) => l && !(JSON.stringify(l) in pictures));
      if (next) {
        c.dress(next, null, null, null);
        c.root.rotation.y = 0.35;
        c.animate(0, { f: 1, emote: null }, 0, 0, false, 0);
        r.render(s, cam);
        const small = document.createElement('canvas');
        [small.width, small.height] = [150, 220];
        small.getContext('2d')!.drawImage(canvas, 0, 0, 150, 220);
        pictures = { ...pictures, [JSON.stringify(next)]: small.toDataURL() };
      }
      c.dress(look, null, null, null);
      c.root.rotation.y = spin + (t - dragged > 4000 ? Math.sin(t / 1800) * 0.55 : 0);
      c.animate(Math.min(0.1, (t - last) / 1000), { f: 1, emote: [null, null, 'wave', null, null, 'dance'][Math.floor(t / 2500) % 6] ?? null }, 0, 0, false, 0);
      last = t;
      r.render(s, cam);
    };
    id = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(id);
      r.dispose();
      // Browsers allow few of these at once, and close the oldest: that would be the game itself.
      r.forceContextLoss();
    };
  });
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

<Panel title="Wardrobe" wide>
  {#snippet extra()}<WardrobeTabs now="you" />{/snippet}
  <div class="two">
    <div class="col stage">
      <canvas
        bind:this={canvas}
        width="300"
        height="440"
        onpointerdown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onpointermove={(e) => {
          if (!e.buttons) return;
          spin -= e.movementX * 0.012;
          dragged = performance.now();
        }}
      ></canvas>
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
    </div>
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
      {#each PART as [k, label, list] (k)}<div>
          <h3>{label}</h3>
          <div class="row wrap chips">
            {#each list as o (o)}<button class:soft={look[k] !== o} aria-pressed={look[k] === o} onclick={() => set({ [k]: o })}>{o}</button>{/each}
          </div>
        </div>{/each}
      <div class="colors">
        {#each COLOR as [k, label, list] (k)}
          <h3>{label}</h3>
          <div class="row wrap dots">
            {#each list as c (c)}<button style:background={c} class:on={look[k] === c} onclick={() => set({ [k]: c })} aria-label={label + ' ' + c}
              ></button>{/each}<input type="color" value={look[k]} oninput={(e) => set({ [k]: e.currentTarget.value })} aria-label={label} />
          </div>
        {/each}
      </div>
    </div>
  </div>
</Panel>

<style>
  .two {
    display: grid;
    grid-template-columns: 300px 1fr;
    gap: 26px;
  }
  .stage {
    position: sticky;
    top: 0;
    align-self: start;
  }
  canvas {
    width: 300px;
    height: max(170px, min(440px, 100vh - 330px));
    object-fit: contain;
    background: radial-gradient(circle at 50% 82%, #8a6bc4, #3a2f63 70%);
    border-radius: 18px;
    cursor: grab;
    touch-action: none;
  }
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
  .both > * {
    flex: 1;
    min-width: 0;
    white-space: nowrap;
    padding-inline: 10px;
  }
  .chips {
    gap: 6px;
    margin-top: 5px;
  }
  .chips button {
    padding: 5px 12px;
    font-size: 14px;
    text-transform: capitalize;
  }
  .colors {
    display: grid;
    grid-template-columns: 80px 1fr;
    gap: 9px;
    align-items: center;
  }
  .dots {
    gap: 6px;
  }
  .dots button {
    width: 26px;
    height: 26px;
    padding: 0;
    border-radius: 50%;
    box-shadow: none;
  }
  .dots .on {
    outline: 3px solid #fff;
  }
  .dots input {
    width: 34px;
    height: 28px;
    padding: 1px;
  }
  @media (max-width: 700px) {
    .two {
      grid-template-columns: 1fr;
    }
    .stage {
      position: static;
      justify-self: center;
    }
    canvas {
      height: 260px;
    }
  }
</style>
