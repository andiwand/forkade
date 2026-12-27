<script module lang="ts">
  import * as THREE from 'three';
  /** One for all of them: browsers allow few of these at once, and the shapes and colours that they share remember each. */
  let renderer: THREE.WebGLRenderer | null = null;
</script>

<script lang="ts">
  import { onMount, type Snippet } from 'svelte';

  interface Props {
    height: number;
    /** Where the camera stands and looks, and how wide it sees. */
    eye: [up: number, back: number, to: number, angle: number];
    spin?: number;
    /** What to do for each picture. snap makes a small one of what is on the stage. */
    frame: (o: { scene: THREE.Scene; dt: number; now: number; turn: number; snap: () => string }) => void;
    children: Snippet;
  }
  let { height, eye, spin = 0, frame, children }: Props = $props();
  let box: HTMLElement;
  // svelte-ignore state_referenced_locally
  let turn = spin;
  let dragged = -9999;

  onMount(() => {
    const r = (renderer ??= new THREE.WebGLRenderer({ antialias: true, alpha: true }));
    const [up, back, to, angle] = eye;
    r.setPixelRatio(Math.min(2, devicePixelRatio));
    r.setSize(300, height, false);
    const canvas = r.domElement;
    canvas.style.setProperty('--high', height + 'px');
    box.append(canvas);
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(angle, 300 / height, 0.1, 30);
    cam.position.set(0, up, -back);
    cam.lookAt(0, to, 0);
    const sun = new THREE.DirectionalLight('#fff0d8', 2.4);
    sun.position.set(-2, 3, -4);
    scene.add(new THREE.HemisphereLight('#fff', '#7a5c8a', 2.2), sun);
    const snap = () => {
      r.render(scene, cam);
      const small = document.createElement('canvas');
      [small.width, small.height] = [150, height / 2];
      small.getContext('2d')!.drawImage(canvas, 0, 0, small.width, small.height);
      return small.toDataURL();
    };
    let last = performance.now();
    let id = 0;
    const loop = (now: number) => {
      id = requestAnimationFrame(loop);
      const dt = Math.min(0.1, Math.max(0, now - last) / 1000);
      last = now;
      // It turns by itself until somebody takes hold of it.
      frame({ scene, dt, now, turn: turn + (now - dragged > 4000 ? Math.sin(now / 2200) * 0.6 : 0), snap });
      r.render(scene, cam);
    };
    id = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(id);
      canvas.remove();
    };
  });
</script>

<div class="col stage">
  <div
    class="show"
    role="presentation"
    bind:this={box}
    onpointerdown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
    onpointermove={(e) => {
      if (!e.buttons) return;
      turn -= e.movementX * 0.012;
      dragged = performance.now();
    }}
  ></div>
  {@render children()}
</div>

<style>
  .stage {
    position: sticky;
    top: 0;
    align-self: start;
  }
  .show {
    cursor: grab;
    touch-action: none;
  }
  .show :global(canvas) {
    display: block;
    width: 300px;
    height: max(170px, min(var(--high), 100dvh - 330px));
    object-fit: contain;
    background: radial-gradient(circle at 50% 80%, #8a6bc4, #3a2f63 70%);
    border-radius: 18px;
  }
  .stage :global(.both > *) {
    flex: 1;
    min-width: 0;
    white-space: nowrap;
    padding-inline: 10px;
  }
  @media (max-width: 700px) {
    .stage {
      position: static;
      justify-self: center;
    }
    .show :global(canvas) {
      height: min(var(--high), 260px);
    }
  }
</style>
