<script lang="ts">
  import { onMount } from 'svelte';
  import * as THREE from 'three';
  import { BACKS, COLORS, FACES, HAIRS, HAIR_COLORS, HATS, OUTFITS, SHAPES, SKINS, cleanLook, randomLook, type Look } from '../../../shared/look.ts';
  import { Character } from '../game/character.ts';
  import { api, app, say } from '../lib/store.svelte.ts';
  import Panel from './Panel.svelte';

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

<Panel title="Wardrobe" wide>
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
      <button onclick={save}>Wear this</button>
      <button class="soft" onclick={() => (look = randomLook())}>Surprise me</button>
    </div>
    <div class="col">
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
    height: 440px;
    background: radial-gradient(circle at 50% 82%, #8a6bc4, #3a2f63 70%);
    border-radius: 18px;
    cursor: grab;
    touch-action: none;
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
</style>
