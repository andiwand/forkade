<script lang="ts">
  import { onMount } from 'svelte';
  import * as THREE from 'three';
  import { DEFAULT_ANIMALS, FURS, PETS, PET_NAMES, type Animal } from '../../../shared/animals.ts';
  import { COLORS } from '../../../shared/look.ts';
  import { Beast } from '../game/beast.ts';
  import { api, app, say } from '../lib/store.svelte.ts';
  import Panel from './Panel.svelte';
  import WardrobeTabs from './WardrobeTabs.svelte';

  let { kind }: { kind: 'pet' | 'horse' } = $props();
  // svelte-ignore state_referenced_locally
  const mine = app.me?.animals[kind] ?? null;
  // svelte-ignore state_referenced_locally
  let animal = $state.raw<Animal>(mine ?? DEFAULT_ANIMALS[kind]);
  let canvas: HTMLCanvasElement;
  const set = (o: Partial<Animal['look']>) => (animal = { ...animal, look: { ...animal.look, ...o } });
  const colors = $derived([
    ['color', 'Fur', FURS],
    ['color2', kind === 'horse' ? 'Mane' : 'Second colour', FURS],
    ['color3', kind === 'horse' ? 'Blanket' : animal.look.model === 'husky' ? 'Harness' : 'Collar', COLORS],
  ] as const);
  const pick = <T,>(l: readonly T[]): T => l[Math.floor(Math.random() * l.length)]!;
  const surprise = () =>
    (animal = {
      name: pick(PET_NAMES),
      look: { model: kind === 'horse' ? 'horse' : pick(PETS), color: pick(FURS), color2: pick(FURS), color3: pick(COLORS) },
    });
  const save = (a: Animal | null) => api('animals', { animals: { ...app.me?.animals, [kind]: a } }).then(() => (app.panel = null), say);

  let spin = 0.7;
  let dragged = -9999;
  onMount(() => {
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    r.setPixelRatio(Math.min(2, devicePixelRatio));
    r.setSize(300, 300, false);
    const s = new THREE.Scene();
    const horse = kind === 'horse';
    const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 30);
    cam.position.set(0, horse ? 1.9 : 0.85, horse ? -8.2 : -3.7);
    cam.lookAt(0, horse ? 1.2 : 0.44, 0);
    s.add(new THREE.HemisphereLight('#fff', '#7a5c8a', 2.2));
    const l = new THREE.DirectionalLight('#fff0d8', 2.4);
    l.position.set(-2, 3, -4);
    s.add(l);
    let beast: Beast | null = null;
    let shown = '';
    let last = performance.now();
    let id = 0;
    const loop = (t: number) => {
      id = requestAnimationFrame(loop);
      const { model, color, color2, color3 } = animal.look;
      const now = model + color + color2 + color3;
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      if (now !== shown) {
        const next = new Beast(model, color, color2, color3);
        // The same step goes on in the new colours.
        if (beast) {
          next.phase = beast.phase;
          s.remove(beast.root);
          beast.dispose();
        }
        beast = next;
        s.add(beast.root);
        shown = now;
      }
      // It walks for a while, and then it rests: a dog sits down.
      beast!.move(dt, t % 12_000 < 5000 ? 2.2 : 0, 0);
      beast!.root.rotation.y = spin + (t - dragged > 4000 ? Math.sin(t / 2600) * 0.6 : 0);
      r.render(s, cam);
    };
    id = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(id);
      beast?.dispose();
      r.dispose();
      // Browsers allow few of these at once, and close the oldest: that would be the game itself.
      r.forceContextLoss();
    };
  });
</script>

<Panel title="Wardrobe" wide>
  {#snippet extra()}<WardrobeTabs now={kind} />{/snippet}
  <div class="two">
    <div class="col stage">
      <canvas
        bind:this={canvas}
        width="300"
        height="300"
        onpointerdown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onpointermove={(e) => {
          if (!e.buttons) return;
          spin -= e.movementX * 0.012;
          dragged = performance.now();
        }}
      ></canvas>
      <div class="row both">
        <button onclick={() => save(animal)}>{mine ? 'Save' : kind === 'pet' ? 'Take it home' : 'This is my horse'}</button>
        <button class="soft" onclick={surprise}>Surprise me</button>
      </div>
      {#if mine}<button class="soft" onclick={() => save(null)}>{kind === 'pet' ? 'No pet' : 'No horse of my own'}</button>{/if}
    </div>
    <div class="col">
      <p class="dim">
        {kind === 'pet'
          ? 'Your pet follows you through the lobby, and is the first dog at your sled in Snow Paws.'
          : 'You ride this horse in the lobby and in Giddy Up, and in every other game that has room for it.'}
      </p>
      {#if kind === 'pet'}<div>
          <h3>Animal</h3>
          <div class="row wrap chips">
            {#each PETS as m (m)}<button class:soft={animal.look.model !== m} aria-pressed={animal.look.model === m} onclick={() => set({ model: m })}>
                {m}
              </button>{/each}
          </div>
        </div>{/if}
      <div class="colors">
        {#each colors as [k, label, list] (k)}
          <h3>{label}</h3>
          <div class="row wrap dots">
            {#each list as c (c)}<button style:background={c} class:on={animal.look[k] === c} onclick={() => set({ [k]: c })} aria-label={label + ' ' + c}
              ></button>{/each}<input type="color" value={animal.look[k]} oninput={(e) => set({ [k]: e.currentTarget.value })} aria-label={label} />
          </div>
        {/each}
      </div>
      <div>
        <h3>Name</h3>
        <div class="row wrap chips">
          {#each PET_NAMES as n (n)}<button class:soft={animal.name !== n} aria-pressed={animal.name === n} onclick={() => (animal = { ...animal, name: n })}>
              {n}
            </button>{/each}
        </div>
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
    height: 300px;
    background: radial-gradient(circle at 50% 78%, #8a6bc4, #3a2f63 70%);
    border-radius: 18px;
    cursor: grab;
    touch-action: none;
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
    grid-template-columns: 130px 1fr;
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
    .colors {
      grid-template-columns: 90px 1fr;
    }
  }
</style>
